import { Liczba, podstaw, wgNormy, wpisz, wpiszKrotko, type Dane, type Krok, type KrokRachunku, type Podstawione, type PretyNaScinanie } from '@strzemie/silnik';
import { zapis } from '@strzemie/silnik/zapis';
import { dopisz, NORMA, wielkosciObciazen, wykorzystane, zNormy } from './kroki-wspolne.ts';
import { stopienKierunku } from './przebicie.ts';
import type { Plyta } from './schemat.ts';
import type { ScinaniePrzyPodporze } from './scinanie.ts';
import { wysokosciUzyteczne, wytrzymalosci } from './zbrojenie.ts';

interface Rachunek {
  readonly p: Plyta;
  readonly dane: Dane<Plyta>;
  readonly m: ScinaniePrzyPodporze;
  readonly kroki: KrokRachunku[];
}

const NAZWA_PRETOW = { gora: 'górne', dol: 'dolne', obie: 'z tej strony płyty, po której jest ich mniej' } as const;

const WZDLUZ = 1 - 1e-6;

function stopien(r: Rachunek, d: Liczba): Liczba {
  const { p, dane, m: { As, udzial, rozciagane, wynik: { dane: { ro } } } } = r;
  const zPretow = [...wielkosciObciazen(dane), dane.zbrojenie.srednica];
  const os = udzial.x > WZDLUZ ? 'x' : udzial.y > WZDLUZ ? 'y' : null;
  const najwiecej = zNormy(0.02, '6.2.2(1)');
  const wspolne = { symbol: String.raw`\rho_l`, nazwa: 'Stopień zbrojenia', jednostka: '%', wynik: 100 * ro, punkt: '6.2.2(1)' };
  const oPretach = `Liczą się pręty ${NAZWA_PRETOW[rozciagane]}, prostopadłe do podpory. Muszą sięgać za przekrój na długość zakotwienia i jeszcze o d.`;

  if (os) {
    const pole = Liczba.zRachunku('Pole prętów na metr', As[os], 'cm²/m', zPretow);

    return dopisz(r, { ...wspolne, opis: As[os] === 0 ? 'Prostopadle do podpory nie ma tu prętów po rozciąganej stronie.' : oPretach, wzor: String.raw`\rho_l = \min\left(\frac{A_s}{b \cdot d}; 0{,}02\right) \cdot 100` }, podstaw`\min\left(\frac{${wpisz(pole, 1, 100)}}{1000 \cdot ${wpisz(d)}}; ${wpiszKrotko(najwiecej)}\right) \cdot 100`);
  }

  const wysokosci = wysokosciUzyteczne(p);
  const kierunek = (k: 'x' | 'y'): Liczba => Liczba.zRachunku(`Stopień zbrojenia wzdłuż ${k}`, stopienKierunku(As[k], wysokosci[k]), '', zPretow);
  const czesc = (k: 'x' | 'y'): Liczba => Liczba.zRachunku(`Udział prętów wzdłuż ${k}`, udzial[k], '', p.obrys.flatMap((_, i) => [dane.obrys[i]?.x, dane.obrys[i]?.y].filter((v) => v !== undefined)));

  return dopisz(r, { ...wspolne, opis: `${oPretach} Podpora biegnie ukośnie, więc pręty z obu kierunków liczą się tylko w części: cosinus i sinus kąta w czwartej potędze.`, wzor: String.raw`\rho_l = \min\left(\rho_x \cdot \cos^4\alpha + \rho_y \cdot \sin^4\alpha; 0{,}02\right) \cdot 100` },
    podstaw`\min\left(${wpisz(kierunek('x'), 5)} \cdot ${wpisz(czesc('x'), 3)} + ${wpisz(kierunek('y'), 5)} \cdot ${wpisz(czesc('y'), 3)}; ${wpiszKrotko(najwiecej)}\right) \cdot 100`);
}

function wysokosc(r: Rachunek): Podstawione {
  const { dane: { grubosc, zbrojenie: { otulina, srednica } }, p, m: { wynik: { dane: { d } } } } = r;
  const blizsze = Math.abs(p.grubosc - p.zbrojenie.otulina - p.zbrojenie.srednica / 2 - d) < 1e-6;

  return blizsze ? podstaw`${wpisz(grubosc, 0)} - ${wpisz(otulina, 0)} - ${wpiszKrotko(zNormy(0.5, 'rys. 5.3'))} \cdot ${wpisz(srednica, 0)}` : podstaw`${wpisz(grubosc, 0)} - ${wpisz(otulina, 0)} - ${wpiszKrotko(zNormy(1.5, 'rys. 5.3'))} \cdot ${wpisz(srednica, 0)}`;
}

function prety(r: Rachunek, { cotTheta, potrzebne, najmniej, aswCm2NaM2 }: PretyNaScinanie, { v, d }: { readonly v: Liczba; readonly d: Liczba }): void {
  const { p, dane: { parametry: { gammaS, gammaC, alfaCC }, materialy: { beton, stal } }, m: { wynik: { nosnoscKrzyzulcow } } } = r;
  const { beton: { fck }, fcd, fyd, fyk } = wytrzymalosci(p);
  const klasa = Liczba.zNormy(fck, { norma: NORMA, punkt: `tabl. 3.1, ${beton}`, jednostka: 'MPa' });
  const [obliczeniowa, fywd] = [Liczba.zRachunku('Obliczeniowa wytrzymałość betonu', fcd, 'MPa', [alfaCC, gammaC]), Liczba.zNormy(fyd, { norma: NORMA, punkt: `3.2.7, ${stal}`, jednostka: 'MPa' }, gammaS)];

  const z = dopisz(r, { symbol: 'z', nazwa: 'Ramię sił', opis: 'Dla pasma zginanego bez siły podłużnej norma pozwala przyjąć 0,9d.', jednostka: 'mm', wynik: 0.9 * d.wartosc, punkt: '6.2.3(1)', wzor: String.raw`z = 0{,}9 \cdot d` }, podstaw`${wpiszKrotko(zNormy(0.9, '6.2.3(1)'))} \cdot ${wpisz(d)}`);

  const cot = dopisz(r, { symbol: String.raw`\cot\theta`, nazwa: 'Pochylenie krzyżulców', opis: 'Najbardziej płaskie, przy którym beton między rysami wytrzyma. Załącznik krajowy pozwala najwyżej na 2.', jednostka: '', wynik: cotTheta, punkt: '6.2.3(2)', wzor: String.raw`\cot\theta = \min\left(\frac{1}{\tan\left(0{,}5 \cdot \arcsin \frac{v_{Ed}}{v_{Rd,max}(45°)}\right)}; 2\right)` },
    podstaw`${wpiszKrotko(Liczba.zRachunku('Pochylenie krzyżulców', cotTheta, '', [v, z, klasa, obliczeniowa]), 3)}`);

  const krzyzulce = dopisz(r, { symbol: 'v_{Rd,max}', nazwa: 'Nośność betonu między rysami', opis: 'Gdy beton się miażdży, więcej prętów nie pomoże.', jednostka: 'kN/m', wynik: (2 * nosnoscKrzyzulcow) / (cotTheta + 1 / cotTheta), punkt: '6.2.3(3) (6.9)', wzor: String.raw`v_{Rd,max} = \frac{z \cdot 0{,}6 \cdot \left(1 - \frac{f_{ck}}{250}\right) \cdot f_{cd}}{\cot\theta + \frac{1}{\cot\theta}}` },
    podstaw`\frac{${wpisz(z)} \cdot ${wpiszKrotko(zNormy(0.6, '6.2.2(6) (6.6N)'))} \cdot \left(1 - \frac{${wpiszKrotko(klasa)}}{${wpiszKrotko(zNormy(250, '6.2.2(6) (6.6N)'))}}\right) \cdot ${wpisz(obliczeniowa, 2)}}{${wpisz(cot, 3)} + \frac{1}{${wpisz(cot, 3)}}}`);

  const zNosnosci = dopisz(r, { symbol: 'a_{sw}', nazwa: 'Potrzebne pręty na ścinanie', opis: 'Na metr kwadratowy płyty.', jednostka: 'cm²/m²', wynik: potrzebne, punkt: '6.2.3(3) (6.8)', wzor: String.raw`a_{sw} = \frac{v_{Ed}}{z \cdot f_{ywd} \cdot \cot\theta} \cdot 10^4` }, podstaw`\frac{${wpisz(v)}}{${wpisz(z)} \cdot ${wpisz(fywd)} \cdot ${wpisz(cot, 3)}} \cdot 10^4`);
  const minimum = dopisz(r, { symbol: 'a_{sw,min}', nazwa: 'Najmniej prętów na ścinanie', opis: 'Mniej nie zatrzyma rysy ukośnej.', jednostka: 'cm²/m²', wynik: najmniej, punkt: '9.2.2(5) (9.5N)', wzor: String.raw`a_{sw,min} = \frac{0{,}08 \cdot \sqrt{f_{ck}}}{f_{yk}} \cdot 10^4` }, podstaw`\frac{${wpiszKrotko(zNormy(0.08, '9.2.2(5)'))} \cdot \sqrt{${wpiszKrotko(klasa)}}}{${wpisz(Liczba.zNormy(fyk, { norma: NORMA, punkt: `3.2, ${stal}`, jednostka: 'MPa' }), 0)}} \cdot 10^4`);
  dopisz(r, { symbol: 'a_{sw}', nazwa: 'Przyjęte pręty na ścinanie', opis: 'Większa z dwóch liczb.', jednostka: 'cm²/m²', wynik: aswCm2NaM2, punkt: '9.3.2(2)', wzor: String.raw`\max(a_{sw}; a_{sw,min})` }, podstaw`\max(${wpisz(zNosnosci, 2)}; ${wpisz(minimum, 2)})`);
  wykorzystane(r, { ile: [v, krzyzulce], granica: 'v_{Rd,max}', opis: 'Z prętami na ścinanie decyduje beton między rysami.', punkt: '6.2.1(3)' });
}

export function krokiScinania(p: Plyta, m: ScinaniePrzyPodporze): Krok[] {
  const r: Rachunek = { p, dane: Liczba.dane(p), m, kroki: [] };
  const { srednioNaM, strona, wynik: { dane: { v: vEd, d: dPasma }, k, vMin, vRdc, nosnoscBetonu, zbrojenie } } = m;
  const { beton: { fck } } = wytrzymalosci(p);
  const klasa = Liczba.zNormy(fck, { norma: NORMA, punkt: `tabl. 3.1, ${r.dane.materialy.beton}`, jednostka: 'MPa' });
  const naMetr = Liczba.zRachunku('Siła poprzeczna z rachunku płyty', Math.abs(vEd), 'kN/m', wielkosciObciazen(r.dane));

  const v = dopisz(r, {
    symbol: 'v_{Ed}', nazwa: 'Siła poprzeczna na metr podpory', jednostka: 'kN/m', wynik: Math.abs(vEd), punkt: '6.2.1(8)', wzor: String.raw`v_{Ed} = \max \frac{1}{b} \int_b q \, ds`,
    opis: `Największa ze wszystkich kombinacji, średnia na szerokości b = ${zapis(srednioNaM, 2)} m, bo szczyt rozchodzi się w płycie na boki na około 2d.${strona ? ' To siła z tej strony ściany, z której jest większa.' : ''} Obciążenia przy samej podporze program nie odejmuje, więc jest po bezpiecznej stronie.`,
  }, podstaw`${wpisz(naMetr)}`);

  const d = dopisz(r, { symbol: 'd', nazwa: 'Wysokość użyteczna', opis: 'Dla prętów prostopadłych do podpory. Gdy podpora biegnie ukośnie, mniejsza z dwóch.', jednostka: 'mm', wynik: dPasma, punkt: 'rys. 5.3', wzor: String.raw`d = h - c - n \cdot \phi` }, wysokosc(r));
  const skala = dopisz(r, { symbol: 'k', nazwa: 'Wpływ grubości', opis: 'Im grubsza płyta, tym mniejsze naprężenie przenosi beton.', jednostka: '', wynik: k, punkt: '6.2.2(1)', wzor: String.raw`k = \min\left(1 + \sqrt{\frac{200}{d}}; 2\right)` }, podstaw`\min\left(1 + \sqrt{\frac{200}{${wpisz(d)}}}; 2\right)`);
  const ro = stopien(r, d);
  const najmniej = dopisz(r, { symbol: 'v_{min}', nazwa: 'Najmniejsza nośność betonu', opis: 'Tyle beton przenosi nawet z małą liczbą prętów.', jednostka: 'MPa', wynik: vMin, punkt: '6.2.2(1) (6.3N)', wzor: String.raw`v_{min} = 0{,}035 \cdot k^{3/2} \cdot \sqrt{f_{ck}}` }, podstaw`${wpiszKrotko(zNormy(0.035, '6.2.2(1)'), 3)} \cdot ${wpisz(skala, 3)}^{3/2} \cdot \sqrt{${wpiszKrotko(klasa)}}`);

  const naprezenie = dopisz(r, { symbol: String.raw`\tau_{Rd,c}`, nazwa: 'Naprężenie, które przeniesie sam beton', opis: 'Bez prętów na ścinanie.', jednostka: 'MPa', wynik: vRdc, punkt: '6.2.2(1) (6.2.a), (6.2.b)', wzor: String.raw`\max\left(\frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3}; v_{min}\right)` },
    podstaw`\max\left(\frac{${wpiszKrotko(zNormy(0.18, '6.2.2(1)'))}}{${wpiszKrotko(r.dane.parametry.gammaC)}} \cdot ${wpisz(skala, 3)} \cdot (${wpisz(ro, 3)} \cdot ${wpiszKrotko(klasa)})^{1/3}; ${wpisz(najmniej, 3)}\right)`);

  const nosnosc = dopisz(r, { symbol: 'v_{Rd,c}', nazwa: 'Nośność na metr podpory', opis: 'Naprężenie razy wysokość użyteczna.', jednostka: 'kN/m', wynik: nosnoscBetonu, punkt: '6.2.2(1)', wzor: String.raw`v_{Rd,c} = \tau_{Rd,c} \cdot d` }, podstaw`${wpisz(naprezenie, 3)} \cdot ${wpisz(d)}`);
  wykorzystane(r, { ile: [v, nosnosc], granica: 'v_{Rd,c}', opis: 'Sam beton, bez prętów na ścinanie.', punkt: '6.2.1(3)' });

  if (zbrojenie.rodzaj === 'dobrane') prety(r, zbrojenie.prety, { v, d });

  return wgNormy<KrokRachunku>(NORMA, r.kroki);
}
