import {
  ciag, czlon, dlugoscKawalka, K_MAX_PRZEBICIA, Liczba, podstaw, potrzebneAswMm2, udzialMomentuPrzebicia, wgNormy, wpisz, wpiszKrotko, type Czlon, type Dane, type Krok, type KrokRachunku, type Podstawione, type WynikPrzebicia, type ZbrojenieNaPrzebicie, type ZrodloLiczby,
} from '@strzemie/silnik';
import { plKrotko, zapis } from '@strzemie/silnik/zapis';
import { stopienKierunku, type DociskNadPodpora, type Przebicie, type PrzebicieWMiejscu } from './przebicie.ts';
import type { Plyta } from './schemat.ts';
import { wysokosciUzyteczne, wytrzymalosci } from './zbrojenie.ts';

const NORMA = 'EC2-1-1:2008';

const zNormy = (wartosc: number, punkt: string): Liczba => Liczba.zNormy(wartosc, { norma: NORMA, punkt });

type Opis = Omit<KrokRachunku, 'podstawienie' | 'z' | 'nazwa'> & { readonly nazwa: string };

const zapisany = (opis: Opis, zLiczbami: Podstawione): KrokRachunku => ({ ...opis, ...zLiczbami });

interface Rachunek<M extends PrzebicieWMiejscu = Przebicie> {
  readonly p: Plyta;
  readonly dane: Dane<Plyta>;
  readonly m: M;
  readonly kroki: KrokRachunku[];
}

function dopisz({ kroki }: Pick<Rachunek, 'kroki'>, opis: Opis, zLiczbami: Podstawione): Liczba {
  const krok = zapisany(opis, zLiczbami);
  kroki.push(krok);

  return Liczba.zKroku(krok);
}

const wielkosciObciazen = ({ obciazenia, grubosc, materialy: { ciezar } }: Dane<Plyta>): ZrodloLiczby[] => [...obciazenia.map((o) => (o.rodzaj === 'sila' ? o.P : o.q)), grubosc, ciezar];

function silaPrzebijajaca(r: Rachunek<PrzebicieWMiejscu>): Liczba {
  const { p, dane, m } = r;
  const { co, mnozniki } = m;
  const [VEd, wprost] = m.rodzaj === 'docisk' ? [m.V, true] : [m.wynik.dane.sila.VEd, false];
  const wspolne = { symbol: 'V_{Ed}', nazwa: wprost ? 'Siła nad podporą' : 'Siła przebijająca', jednostka: 'kN', wynik: Math.abs(VEd), punkt: wprost ? '6.7(2)' : '6.4.3(1)' };

  if (co.rodzaj === 'slup') {
    const reakcja = Liczba.zRachunku('Reakcja słupa z rachunku płyty', Math.abs(VEd), 'kN', wielkosciObciazen(dane));

    return dopisz(r, { ...wspolne, opis: 'Największa reakcja tego słupa ze wszystkich kombinacji. Obciążenie tuż przy słupie nie jest odjęte, więc wynik jest po bezpiecznej stronie.', wzor: String.raw`V_{Ed} = \max \left| R \right|` }, podstaw`${wpisz(reakcja)}`);
  }

  const { parametry: { gammaQ, gammaGsup, ksi } } = dane;
  const wspolczynnik = Liczba.zRachunku('Współczynnik obciążenia w tej kombinacji', mnozniki[p.przypadki.findIndex((q) => q.id === co.obciazenie.przypadek)] ?? 0, '', [gammaQ, gammaGsup, ksi]);
  const P = Liczba.zRachunku('Siła', Math.abs(co.obciazenie.P), 'kN', dane.obciazenia.flatMap((o, i) => (o.rodzaj === 'sila' && p.obciazenia[i]?.id === co.obciazenie.id ? [o.P] : [])));

  return dopisz(r, { ...wspolne, opis: 'Siła razy współczynnik z kombinacji, w której jest największa.', wzor: String.raw`V_{Ed} = \gamma \cdot P` }, podstaw`${wpisz(wspolczynnik, 3)} \cdot ${wpisz(P)}`);
}

interface Wymiary {
  readonly d: Liczba;
  readonly c1: Liczba;
  readonly c2: Liczba;
}

function bokiPola({ p, dane: { podpory, obciazenia }, m }: Rachunek<PrzebicieWMiejscu>): Pick<Wymiary, 'c1' | 'c2'> {
  const { co } = m;
  const { bok } = m.rodzaj === 'docisk' ? m.pole : m.wynik.dane.pole;
  const slup = podpory.flatMap((v, i) => (co.rodzaj === 'slup' && v.rodzaj === 'slup' && p.podpory[i]?.id === co.podpora.id ? [v] : []))[0];
  const sila = obciazenia.flatMap((o, i) => (co.rodzaj === 'sila' && o.rodzaj === 'sila' && p.obciazenia[i]?.id === co.obciazenie.id ? [o] : []))[0];
  const zRysunku = slup ?? sila?.slad;
  const szerokosc = (os: 'x' | 'y', wartosc: number): Liczba => (zRysunku ? Liczba.zRachunku(`Bok pola wzdłuż ${os}`, wartosc, 'm', [os === 'x' ? zRysunku.a : zRysunku.b]) : Liczba.przyjeta('Najmniejsze pole, na którym beton pod siłą się nie zmiażdży', wartosc, 'm'));

  return { c1: szerokosc('x', bok.L), c2: szerokosc('y', bok.B) };
}

function wymiary(r: Rachunek): Wymiary {
  const { p, dane: { grubosc, zbrojenie: { otulina, srednica } }, m: { wynik: { dane: { d } } } } = r;
  const kierunki = wysokosciUzyteczne(p);
  const kierunek = (os: 'x' | 'y'): Liczba => Liczba.zRachunku(`Wysokość użyteczna prętów wzdłuż ${os}`, kierunki[os], 'mm', [grubosc, otulina, srednica]);

  return {
    ...bokiPola(r),
    d: dopisz(r, { symbol: 'd', nazwa: 'Średnia wysokość użyteczna', opis: 'Średnia z obu kierunków prętów.', jednostka: 'mm', wynik: d, punkt: '6.4.2(1) (6.32)', wzor: String.raw`d = \frac{d_x + d_y}{2}` }, podstaw`\frac{${wpisz(kierunek('x'))} + ${wpisz(kierunek('y'))}}{2}`),
  };
}

const GDZIE = {
  srodek: 'Rysa obiega słup ze wszystkich stron.',
  krawedz: 'Krawędź płyty jest blisko, więc obwód dochodzi do niej pod kątem prostym, zamiast obiec całe pole. Tak wychodzi krótszy.',
  naroze: 'Naroże płyty jest blisko, więc obwód dochodzi do obu krawędzi pod kątem prostym, zamiast obiec całe pole. Tak wychodzi krótszy.',
} as const;

const OTWOR = ' Od środka pola do brzegów otworu biegną dwie linie, a kawałek obwodu między nimi nie pracuje.';

const zKawalkow = (dlugosci: readonly number[], z: readonly ZrodloLiczby[]): Czlon | null => {
  const [pierwszy, ...reszta] = dlugosci.map((l) => wpisz(Liczba.zRachunku('Kawałek obwodu', l, 'm', z), 3));

  return pierwszy ? ciag([pierwszy, ...reszta], ' + ') : null;
};

interface Obwody {
  readonly u0: Liczba;
  readonly u1: Liczba;
}

function obwody(r: Rachunek, { d, c1, c2 }: Wymiary): Obwody {
  const { obwod: { a, polozenie, u, bezOtworow, przyLicu, kawalki } } = r.m.wynik;
  const daleko = a > (2 * d.wartosc) / 1e3 - 1e-9;
  const caly = polozenie === 'srodek' && Math.abs(2 * (c1.wartosc + c2.wartosc) + (4 * Math.PI * d.wartosc) / 1e3 - u) < 1e-6;
  const zOtworem = bezOtworow - u > 1e-6;
  const boki = czlon`2 \cdot (${wpisz(c1, 3)} + ${wpisz(c2, 3)})`;
  const [przyPolu, wKawalkach] = [Liczba.zRachunku('Obwód przy samym polu', przyLicu, 'm', [c1, c2, d]), zKawalkow(kawalki.map(dlugoscKawalka), [c1, c2, d])];
  const wspolne0 = { symbol: 'u_0', nazwa: 'Obwód przy licu', jednostka: 'm', wynik: przyLicu, punkt: '6.4.5(3)' };
  const wspolne1 = { symbol: 'u_1', nazwa: 'Obwód kontrolny', jednostka: 'm', wynik: u, punkt: '6.4.2, rys. 6.13 do 6.15', opis: `Leży w odległości ${daleko ? '2d' : `${zapis(1e3 * a, 0)} mm`} od pola, na które działa siła. ${daleko ? GDZIE[polozenie] : 'Dalej wychodzi już z płyty albo zasłaniają go otwory, więc program sprawdza bliższe i bierze najgorszy.'}${zOtworem ? OTWOR : ''}` };

  return {
    u0: caly
      ? dopisz(r, { ...wspolne0, opis: 'Najkrótszy możliwy obwód: cztery boki pola, na które działa siła.', wzor: String.raw`u_0 = 2 \cdot (c_1 + c_2)` }, podstaw`${boki}`)
      : dopisz(r, { ...wspolne0, opis: `Boki pola, na które działa siła, bez ${zOtworem ? 'części zasłoniętej otworem i ' : ''}boków od strony krawędzi. Od krawędzi liczy się najwyżej 1,5d każdego boku.`, wzor: String.raw`u_0 = \sum l_i` }, podstaw`${wpisz(przyPolu, 3)}`),
    u1: caly
      ? dopisz(r, { ...wspolne1, wzor: String.raw`u_1 = 2 \cdot (c_1 + c_2) + 2 \cdot \pi \cdot 2d` }, podstaw`${boki} + 2 \cdot \pi \cdot 2 \cdot ${wpisz(d, 4, 1e-3)}`)
      : dopisz(r, { ...wspolne1, wzor: String.raw`u_1 = \sum l_i` }, podstaw`${wKawalkach ?? wpisz(przyPolu, 3)}`),
  };
}

const POLOZENIE_SLUPA = { srodek: 'w środku płyty', krawedz: 'przy krawędzi', naroze: 'w narożu' } as const;

function wplywMomentu(r: Rachunek, { u1, d, c1, c2 }: Wymiary & { readonly u1: Liczba }): Liczba {
  const { moment: { beta, zTablicy, zMomentu, mimosrod, W }, obwod: { polozenie, zredukowany }, dane: { pole } } = r.m.wynik;
  const wspolne = { symbol: String.raw`\beta`, nazwa: 'Nierówny rozkład ścinania', jednostka: '', wynik: beta };

  if (zTablicy >= zMomentu) {
    const zeSlupa = zTablicy > 1;

    return dopisz(r, {
      ...wspolne, punkt: zeSlupa ? '6.4.3(6), rys. 6.21N' : '6.4.3(3) (6.39)', wzor: String.raw`\beta`,
      opis: zeSlupa ? `Moment w słupie dociska jedną stronę obwodu mocniej. Tyle norma daje dla słupa ${POLOZENIE_SLUPA[polozenie]}, gdy budynku nie usztywniają same słupy, a sąsiednie przęsła różnią się najwyżej o jedną czwartą.` : 'Siła stoi równo w środku obwodu i nie przekazuje momentu, więc ścinanie rozkłada się równo.',
    }, podstaw`${wpiszKrotko(zeSlupa ? zNormy(zTablicy, '6.4.3(6)') : zNormy(1, '6.4.3(3)'))}`);
  }

  const z = [d, c1, c2];
  const kierunki = ([['x', 'L'], ['y', 'B']] as const).filter(([, k]) => W[k] > 0 && Math.abs(mimosrod[k]) > 1e-6);
  const poczatek = polozenie === 'srodek' ? czlon`${wpiszKrotko(zNormy(1, '6.4.3(3)'))}` : czlon`\frac{${wpisz(u1, 3)}}{${wpisz(Liczba.zRachunku('Zmniejszony obwód kontrolny', zredukowany, 'm', z), 3)}}`;

  const skladniki = kierunki.map(([os, k]) =>
    czlon`${wpisz(zNormy(udzialMomentuPrzebicia(pole, k), '6.4.3(3), tabl. 6.1'), 3)} \cdot \frac{${wpisz(Liczba.zRachunku(`Mimośród wzdłuż ${os}`, Math.abs(mimosrod[k]), 'm', z), 3)} \cdot ${wpisz(u1, 3)}}{${wpisz(Liczba.zRachunku(`Wskaźnik obwodu wzdłuż ${os}`, W[k], 'm²', z), 3)}}`);

  return dopisz(r, {
    ...wspolne, punkt: polozenie === 'srodek' ? '6.4.3(3) (6.39)' : '6.4.3(4) (6.44)',
    wzor: `${polozenie === 'srodek' ? '1' : String.raw`\frac{u_1}{u_1^*}`}${kierunki.length > 0 ? String.raw` + \sum k \cdot \frac{e \cdot u_1}{W_1}` : ''}`,
    opis: polozenie === 'srodek' ? 'Otwór albo krawędź zabiera kawałek obwodu z jednej strony, więc siła stoi obok jego środka i z tej strony ścinanie jest większe. k mówi, jaka część momentu idzie w ścinanie.' : 'Przy krawędzi ścinanie skupia się bliżej pola, dlatego u₁* bierze z boków prostopadłych do krawędzi najwyżej 1,5d albo pół boku pola.',
  }, podstaw`${ciag([poczatek, ...skladniki], ' + ')}`);
}

interface Naprezenia {
  readonly V: Liczba;
  readonly beta: Liczba;
  readonly d: Liczba;
}

const betonPrzyLicu = (r: Rachunek, { V, beta, d, u0 }: Naprezenia & { readonly u0: Liczba }): readonly [Liczba, Liczba] => {
  const { p, dane: { materialy, parametry: { alfaCC, gammaC } }, m: { wynik: { vEd0, nosnosc: { vRdMax } } } } = r;
  const { beton: { fck }, fcd } = wytrzymalosci(p);
  const obliczeniowa = Liczba.zRachunku('Obliczeniowa wytrzymałość betonu', fcd, 'MPa', [alfaCC, gammaC]);
  const klasa = Liczba.zNormy(fck, { norma: NORMA, punkt: `tabl. 3.1, ${materialy.beton}`, jednostka: 'MPa' });

  return [
    dopisz(r, { symbol: 'v_{Ed,0}', nazwa: 'Naprężenie przy licu', opis: 'Cała siła na najkrótszym obwodzie.', jednostka: 'MPa', wynik: vEd0, punkt: '6.4.5(3) (6.53)', wzor: String.raw`v_{Ed,0} = \frac{\beta \cdot V_{Ed}}{u_0 \cdot d}` }, podstaw`\frac{${wpisz(beta, 3)} \cdot ${wpisz(V)}}{${wpisz(u0, 3)} \cdot ${wpisz(d)}}`),
    dopisz(r, { symbol: 'v_{Rd,max}', nazwa: 'Nośność przy licu', opis: 'Przy samym polu beton miażdży się na ukos. Pręty tego nie zmienią, pomaga tylko mocniejszy beton, grubsza płyta albo większe pole.', jednostka: 'MPa', wynik: vRdMax, punkt: '6.4.5(3)', wzor: String.raw`v_{Rd,max} = 0{,}4 \cdot 0{,}6 \cdot \left(1 - \frac{f_{ck}}{250}\right) \cdot f_{cd}` },
      podstaw`${wpiszKrotko(zNormy(0.4, '6.4.5(3)'))} \cdot ${wpiszKrotko(zNormy(0.6, '6.2.2(6) (6.6N)'))} \cdot \left(1 - \frac{${wpiszKrotko(klasa)}}{${wpiszKrotko(zNormy(250, '6.2.2(6) (6.6N)'))}}\right) \cdot ${wpisz(obliczeniowa, 2)}`),
  ];
};

function betonNaObwodzie(r: Rachunek, { V, beta, d, u1 }: Naprezenia & { readonly u1: Liczba }): readonly [Liczba, Liczba] {
  const { p, dane, m: { As, rozciagane, wynik: { vEd, vRd, czescSily, obwod: { a }, dane: { ro }, nosnosc: { k, vMin, vRdc } } } } = r;
  const [{ beton: { fck } }, wysokosci] = [wytrzymalosci(p), wysokosciUzyteczne(p)];
  const klasa = Liczba.zNormy(fck, { norma: NORMA, punkt: `tabl. 3.1, ${dane.materialy.beton}`, jednostka: 'MPa' });
  const zPretow = [...wielkosciObciazen(dane), dane.zbrojenie.srednica];
  const wKierunku = (os: 'x' | 'y'): Liczba => Liczba.zRachunku(`Stopień zbrojenia wzdłuż ${os}`, stopienKierunku(As[os], wysokosci[os]), '', zPretow);

  const [przelozona, blizej] = [czescSily < 1, vRd > vRdc * (1 + 1e-9)];
  const zmniejszona = przelozona ? dopisz(r, { symbol: 'V_{Ed,red}', nazwa: 'Siła, która przechodzi przez obwód', opis: 'Obciążenie wewnątrz obwodu idzie wprost w słup. Zostaje część z betonu poza obwodem, w stosunku pól.', jednostka: 'kN', wynik: czescSily * V.wartosc, punkt: '6.4.4(2) (6.48)', wzor: String.raw`V_{Ed,red} = V_{Ed} \cdot \frac{A_{poza}}{A}` }, podstaw`${wpisz(V)} \cdot ${wpisz(Liczba.zRachunku('Część płyty poza obwodem', czescSily, '', [u1, d]), 4)}`) : V;

  const naprezenie = dopisz(r, { symbol: 'v_{Ed}', nazwa: 'Naprężenie na obwodzie kontrolnym', opis: 'Siła podzielona przez obwód i wysokość, powiększona o nierówny rozkład.', jednostka: 'MPa', wynik: vEd, punkt: '6.4.3(3) (6.38)', wzor: String.raw`v_{Ed} = \frac{\beta \cdot V_{Ed}}{u_1 \cdot d}` }, podstaw`\frac{${wpisz(beta, 3)} \cdot ${wpisz(zmniejszona)}}{${wpisz(u1, 3)} \cdot ${wpisz(d)}}`);
  const skala = dopisz(r, { symbol: 'k', nazwa: 'Wpływ grubości', opis: 'Im grubsza płyta, tym mniejsze naprężenie przenosi beton.', jednostka: '', wynik: k, punkt: '6.4.4(1)', wzor: String.raw`k = \min\left(1 + \sqrt{\frac{200}{d}}; 2\right)` }, podstaw`\min\left(1 + \sqrt{\frac{200}{${wpisz(d)}}}; 2\right)`);
  const stopien = dopisz(r, { symbol: String.raw`\rho_l`, nazwa: 'Stopień zbrojenia', opis: ro === 0 ? `Pręty ${rozciagane === 'gora' ? 'górne' : 'dolne'} nie biegną tu w obu kierunkach, więc program liczy tak, jakby ich nie było.` : `Średnia geometryczna z obu kierunków prętów ${rozciagane === 'gora' ? 'górnych' : 'dolnych'}, bo te są tu rozciągane. Norma pozwala liczyć najwyżej 2%.`, jednostka: '%', wynik: 100 * ro, punkt: '6.4.4(1)', wzor: String.raw`\rho_l = \min\left(\sqrt{\rho_x \cdot \rho_y}; 0{,}02\right) \cdot 100` }, podstaw`\min\left(\sqrt{${wpisz(wKierunku('x'), 5)} \cdot ${wpisz(wKierunku('y'), 5)}}; ${wpiszKrotko(zNormy(0.02, '6.4.4(1)'))}\right) \cdot 100`);
  const najmniej = dopisz(r, { symbol: 'v_{min}', nazwa: 'Najmniejsza nośność betonu', opis: 'Tyle beton przenosi nawet z małą liczbą prętów.', jednostka: 'MPa', wynik: vMin, punkt: '6.4.4(1)', wzor: String.raw`v_{min} = 0{,}035 \cdot k^{3/2} \cdot \sqrt{f_{ck}}` }, podstaw`${wpiszKrotko(zNormy(0.035, '6.4.4(1)'), 3)} \cdot ${wpisz(skala, 3)}^{3/2} \cdot \sqrt{${wpiszKrotko(klasa)}}`);

  const przy2d = dopisz(r, { symbol: 'v_{Rd,c}', nazwa: 'Nośność betonu na przebicie', opis: 'Bez prętów na przebicie.', jednostka: 'MPa', wynik: vRdc, punkt: '6.4.4(1) (6.47)', wzor: String.raw`v_{Rd,c} = \max\left(\frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3}; v_{min}\right)` },
    podstaw`\max\left(\frac{${wpiszKrotko(zNormy(0.18, '6.4.4(1)'))}}{${wpiszKrotko(dane.parametry.gammaC)}} \cdot ${wpisz(skala, 3)} \cdot (${wpisz(stopien, 3)} \cdot ${wpiszKrotko(klasa)})^{1/3}; ${wpisz(najmniej, 3)}\right)`);

  if (!blizej) return [naprezenie, przy2d];

  return [naprezenie, dopisz(r, { symbol: 'v_{Rd}', nazwa: 'Nośność na bliższym obwodzie', opis: 'Im bliżej słupa, tym bardziej stromo musiałby pęknąć beton, więc tym więcej przenosi.', jednostka: 'MPa', wynik: vRd, punkt: '6.4.4(2) (6.50)', wzor: String.raw`v_{Rd} = v_{Rd,c} \cdot \frac{2 \cdot d}{a}` }, podstaw`${wpisz(przy2d, 3)} \cdot \frac{2 \cdot ${wpisz(d, 4, 1e-3)}}{${wpisz(Liczba.zRachunku('Odległość obwodu od pola', a, 'm', [d, u1]), 4)}}`)];
}

const wykorzystane = (r: Pick<Rachunek, 'kroki'>, { ile, granica, opis, punkt = '6.4.3(2)' }: { readonly ile: readonly [Liczba, Liczba]; readonly granica: string; readonly opis: string; readonly punkt?: string }): Liczba =>
  dopisz(r, { symbol: String.raw`\frac{${ile[0].krok?.symbol ?? 'v_{Ed}'}}{${granica}}`, nazwa: 'Wykorzystanie', opis, jednostka: '%', wynik: (100 * ile[0].wartosc) / ile[1].wartosc, punkt, wzor: String.raw`\frac{${ile[0].krok?.symbol ?? 'v_{Ed}'}}{${granica}} \cdot 100` }, podstaw`\frac{${wpisz(ile[0], 3)}}{${wpisz(ile[1], 3)}} \cdot 100`);

function prety(r: Rachunek, z: ZbrojenieNaPrzebicie, { V, beta, d, u1, vEd, vRdc }: Naprezenia & { readonly u1: Liczba; readonly vEd: Liczba; readonly vRdc: Liczba }): void {
  const { p, dane: { parametry: { gammaS }, materialy: { stal } } } = r;
  const fywd = Liczba.zNormy(wytrzymalosci(p).fyd, { norma: NORMA, punkt: `3.2.7, ${stal}`, jednostka: 'MPa' }, gammaS);
  const ramion = Math.min(...z.obwody.map((o) => o.ramion));

  const efektywna = dopisz(r, { symbol: 'f_{ywd,ef}', nazwa: 'Naprężenie w prętach na przebicie', opis: 'W cienkiej płycie krótkie pręty nie zakotwią się na tyle, żeby popłynąć.', jednostka: 'MPa', wynik: z.fywdEf, punkt: '6.4.5(1)', wzor: String.raw`f_{ywd,ef} = \min(f_{ywd}; 250 + 0{,}25 \cdot d)` }, podstaw`\min(${wpisz(fywd)}; 250 + ${wpiszKrotko(zNormy(0.25, '6.4.5(1)'))} \cdot ${wpisz(d)})`);
  const rozstaw = dopisz(r, { symbol: 's_r', nazwa: 'Odstęp między obwodami prętów', opis: 'W dół do 5 mm.', jednostka: 'mm', wynik: z.srMm, punkt: '9.4.3(1)', wzor: String.raw`s_r \le 0{,}75 \cdot d` }, podstaw`${wpiszKrotko(zNormy(0.75, '9.4.3(1)'))} \cdot ${wpisz(d)}`);

  dopisz(r, { symbol: 'A_{sw}', nazwa: 'Potrzebne pręty na jednym obwodzie', opis: 'Trzy czwarte nośności betonu zostaje, resztę przejmują pręty.', jednostka: 'mm²', wynik: potrzebne(r.m.wynik, z), punkt: '6.4.5(1) (6.52)', wzor: String.raw`A_{sw} = \frac{(v_{Ed} - 0{,}75 \cdot v_{Rd,c}) \cdot u_1 \cdot s_r}{1{,}5 \cdot f_{ywd,ef}}` },
    podstaw`\frac{(${wpisz(vEd, 3)} - ${wpiszKrotko(zNormy(0.75, '6.4.5(1)'))} \cdot ${wpisz(vRdc, 3)}) \cdot ${wpisz(u1, 0, 1e3)} \cdot ${wpisz(rozstaw, 0)}}{${wpiszKrotko(zNormy(1.5, '6.4.5(1)'))} \cdot ${wpisz(efektywna)}}`);

  const przyjete = dopisz(r, { symbol: 'A_{sw}', nazwa: 'Przyjęte pręty na jednym obwodzie', opis: 'Najmniej ramion ma pierwszy obwód. Ramiona stoją wzdłuż obwodu nie rzadziej niż co 1,5d, a dalej niż 2d od pola co 2d, i żadne nie jest cieńsze, niż każe wzór (9.11).', jednostka: 'mm²', wynik: z.AswNaObwodMm2, punkt: '9.4.3(2) (9.11)', wzor: String.raw`A_{sw} = n \cdot \frac{\pi \cdot \phi^2}{4}` },
    podstaw`${wpisz(Liczba.zRachunku('Liczba ramion', ramion, '', [u1, d, vEd, vRdc]), 0)} \cdot \frac{\pi \cdot ${wpisz(Liczba.zRachunku('Średnica ramienia', z.srednicaMm, 'mm', [u1, d, vEd, vRdc]), 0)}^2}{4}`);

  const zPretami = dopisz(r, { symbol: 'v_{Rd,cs}', nazwa: 'Nośność z prętami na przebicie', opis: `Norma pozwala dojść najwyżej do ${plKrotko(K_MAX_PRZEBICIA, 1)} nośności samego betonu.`, jednostka: 'MPa', wynik: z.vRdcs, punkt: '6.4.5(1) (6.52)', wzor: String.raw`v_{Rd,cs} = \min\left(0{,}75 \cdot v_{Rd,c} + \frac{1{,}5 \cdot A_{sw} \cdot f_{ywd,ef}}{s_r \cdot u_1}; k_{max} \cdot v_{Rd,c}\right)` },
    podstaw`\min\left(${wpiszKrotko(zNormy(0.75, '6.4.5(1)'))} \cdot ${wpisz(vRdc, 3)} + \frac{${wpiszKrotko(zNormy(1.5, '6.4.5(1)'))} \cdot ${wpisz(przyjete)} \cdot ${wpisz(efektywna)}}{${wpisz(rozstaw, 0)} \cdot ${wpisz(u1, 0, 1e3)}}; ${wpiszKrotko(zNormy(K_MAX_PRZEBICIA, '6.4.5(1)'))} \cdot ${wpisz(vRdc, 3)}\right)`);

  wykorzystane(r, { ile: [vEd, zPretami], granica: 'v_{Rd,cs}', opis: 'Z prętami na przebicie.' });

  dopisz(r, { symbol: 'u_{out}', nazwa: 'Obwód, za którym pręty nie są potrzebne', opis: `Taki obwód leży ${Math.round(1e3 * z.aOut)} mm od pola. Ostatnie pręty stoją nie dalej niż 1,5d przed nim.`, jednostka: 'm', wynik: z.uOut, punkt: '6.4.5(4) (6.54)', wzor: String.raw`u_{out} = \frac{\beta \cdot V_{Ed}}{v_{Rd,c} \cdot d}` }, podstaw`\frac{${wpisz(beta, 3)} \cdot ${wpisz(V)}}{${wpisz(vRdc, 3)} \cdot ${wpisz(d)}}`);
}

const potrzebne = ({ dane, vEd, nosnosc: { vRdc }, obwod: { u } }: WynikPrzebicia, { srMm }: ZbrojenieNaPrzebicie): number => potrzebneAswMm2(dane, { vEd, vRdc, u1: u, srMm });

function krokiDocisku(p: Plyta, m: DociskNadPodpora): KrokRachunku[] {
  const r: Rachunek<DociskNadPodpora> = { p, dane: Liczba.dane(p), m, kroki: [] };
  const { parametry: { alfaCC, gammaC } } = r.dane;
  const [V, { c1, c2 }] = [silaPrzebijajaca(r), bokiPola(r)];
  const nacisk = dopisz(r, { symbol: String.raw`\sigma_{Ed}`, nazwa: 'Nacisk siły', opis: 'Siła stoi wprost na podporze, więc idzie w nią prosto przez płytę i jej nie przebija. Zostaje ściśnięty beton pod siłą.', jednostka: 'MPa', wynik: m.sigma, punkt: '6.7(2)', wzor: String.raw`\sigma_{Ed} = \frac{V_{Ed}}{c_1 \cdot c_2}` }, podstaw`\frac{${wpisz(V)} \cdot 10^{-3}}{${wpisz(c1, 3)} \cdot ${wpisz(c2, 3)}}`);
  const { beton: { fck } } = wytrzymalosci(p);
  const klasa = Liczba.zNormy(fck, { norma: NORMA, punkt: `tabl. 3.1, ${r.dane.materialy.beton}`, jednostka: 'MPa' });
  const granica = dopisz(r, { symbol: 'f_{cd}', nazwa: 'Wytrzymałość betonu na docisk', opis: 'Nacisk rozchodzi się w płycie na boki i norma pozwala wtedy na więcej. Program tego nie dolicza, więc jest po bezpiecznej stronie.', jednostka: 'MPa', wynik: m.fcd, punkt: '6.7(2)', wzor: String.raw`f_{cd} = \frac{\alpha_{cc} \cdot f_{ck}}{\gamma_C}` }, podstaw`\frac{${wpiszKrotko(alfaCC)} \cdot ${wpiszKrotko(klasa)}}{${wpiszKrotko(gammaC)}}`);
  wykorzystane(r, { ile: [nacisk, granica], granica: 'f_{cd}', opis: 'Docisk pod siłą.', punkt: '6.7(2)' });

  return r.kroki;
}

function krokiPrzebijania(p: Plyta, m: Przebicie): KrokRachunku[] {
  const r: Rachunek = { p, dane: Liczba.dane(p), m, kroki: [] };
  const V = silaPrzebijajaca(r);
  const w = wymiary(r);
  const { u0, u1 } = obwody(r, w);
  const beta = wplywMomentu(r, { ...w, u1 });
  const wspolne = { V, beta, d: w.d };
  const przyLicu = betonPrzyLicu(r, { ...wspolne, u0 });
  wykorzystane(r, { ile: przyLicu, granica: 'v_{Rd,max}', opis: 'Przy samym polu.' });
  const [vEd, vRdc] = betonNaObwodzie(r, { ...wspolne, u1 });
  wykorzystane(r, { ile: [vEd, vRdc], granica: vRdc.krok?.symbol ?? 'v_{Rd,c}', opis: 'Sam beton, bez prętów na przebicie.' });

  if (m.wynik.zbrojenie.rodzaj === 'dobrane') prety(r, m.wynik.zbrojenie.prety, { ...wspolne, u1, vEd, vRdc });

  return r.kroki;
}

export const krokiPrzebicia = (p: Plyta, m: PrzebicieWMiejscu): Krok[] => wgNormy<KrokRachunku>(NORMA, m.rodzaj === 'docisk' ? krokiDocisku(p, m) : krokiPrzebijania(p, m));
