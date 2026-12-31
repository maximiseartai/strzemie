import { Liczba, podstaw, wgNormy, wpisz, wpiszKrotko, type Dane, type Krok, type KrokRachunku } from '@strzemie/silnik';
import { pl } from '@strzemie/silnik/zapis';
import { dopisz, NORMA, wielkosciObciazen, wykorzystane, zNormy } from './kroki-wspolne.ts';
import { srodowiskoPlyty, type RysaWarstwy } from './rysy.ts';
import type { Plyta } from './schemat.ts';
import { kierunekWarstwy } from './zbrojenie.ts';

interface Rachunek {
  readonly p: Plyta;
  readonly dane: Dane<Plyta>;
  readonly m: RysaWarstwy;
  readonly kroki: KrokRachunku[];
}

interface Przekroj {
  readonly h: Liczba;
  readonly d: Liczba;
  readonly x: Liczba;
  readonly sigma: Liczba;
  readonly fctm: Liczba;
  readonly Es: Liczba;
}

function rozstawRys(r: Rachunek, { h, x, ro }: Pick<Przekroj, 'h' | 'x'> & { readonly ro: Liczba }): Liczba {
  const { dane: { zbrojenie: { otulina, srednica } }, m: { pasmo: { rozciagane: { c }, stal }, wynik: { srMax, rzadkie, zaGleboko } } } = r;
  const wspolne = { symbol: 's_{r,max}', nazwa: 'Największy odstęp rys', jednostka: 'mm', wynik: srMax };

  if (rzadkie || zaGleboko) {
    return dopisz(r, { ...wspolne, opis: zaGleboko ? 'Pręty leżą głębiej niż pas betonu, który wciągają do współpracy, więc rys nie zagęszczają.' : 'Pręty stoją rzadziej niż co 5(c + φ/2), więc rysy między nimi się rozchodzą.', punkt: '7.3.4(3) (7.14)', wzor: String.raw`s_{r,max} = 1{,}3 \cdot (h - x)` }, podstaw`${wpiszKrotko(zNormy(1.3, '7.3.4(3)'))} \cdot (${wpisz(h, 0)} - ${wpisz(x)})`);
  }

  return dopisz(r, { ...wspolne, opis: 'Im cieńsze pręty i im jest ich więcej, tym rysy są gęstsze i węższe. Otulina liczy się od powierzchni do tych prętów.', punkt: '7.3.4(3) (7.11)', wzor: String.raw`s_{r,max} = 3{,}4 \cdot c + 0{,}425 \cdot k_1 \cdot k_2 \cdot \frac{\phi}{\rho_{p,eff}}` },
    podstaw`${wpiszKrotko(zNormy(3.4, '7.3.4(3)'))} \cdot ${wpisz(Liczba.zRachunku('Otulina tych prętów', c, 'mm', [otulina, srednica]), 0)} + ${wpiszKrotko(zNormy(0.425, '7.3.4(3)'), 3)} \cdot ${wpiszKrotko(zNormy(stal.zebrowana ? 0.8 : 1.6, '7.3.4(3)'))} \cdot ${wpiszKrotko(zNormy(0.5, '7.3.4(3)'))} \cdot \frac{${wpisz(srednica, 0)}}{${wpisz(ro, 4)}}`);
}

function roznicaWydluzen(r: Rachunek, { h, d, x, sigma, fctm, Es, ro }: Przekroj & { readonly ro: Liczba }): Liczba {
  const { m: { pasmo: { beton }, wynik: { roznica, zaGleboko } } } = r;
  const wspolne = { symbol: String.raw`\varepsilon_{sm}-\varepsilon_{cm}`, nazwa: 'Wydłużenie, które zbiera się w rysie', jednostka: '‰', wynik: 1000 * roznica };

  if (zaGleboko) return dopisz(r, { ...wspolne, opis: 'Wydłużenie przy powierzchni płyty, bez pomocy betonu między rysami.', punkt: '7.3.4(2)', wzor: String.raw`\frac{\sigma_s}{E_s} \cdot \frac{h - x}{d - x}` }, podstaw`\frac{${wpisz(sigma)}}{${wpisz(Es, 0)}} \cdot \frac{${wpisz(h, 0)} - ${wpisz(x)}}{${wpisz(d)} - ${wpisz(x)}} \cdot 1000`);
  const [kt, alfa] = [zNormy(0.4, '7.3.4(2)'), Liczba.zRachunku('Stosunek modułów stali i betonu', Es.wartosc / beton.Ecm, '', [Es, fctm])];

  return dopisz(r, { ...wspolne, opis: 'O tyle bardziej wydłuża się stal niż beton między rysami. Obciążenie działa długo, więc k_t = 0,4.', punkt: '7.3.4(2) (7.9)', wzor: String.raw`\max\left(\frac{\sigma_s - k_t \cdot \frac{f_{ctm}}{\rho_{p,eff}} \cdot (1 + \alpha_e \cdot \rho_{p,eff})}{E_s}; 0{,}6 \cdot \frac{\sigma_s}{E_s}\right)` },
    podstaw`\max\left(\frac{${wpisz(sigma)} - ${wpiszKrotko(kt)} \cdot \frac{${wpisz(fctm, 2)}}{${wpisz(ro, 4)}} \cdot (1 + ${wpisz(alfa, 2)} \cdot ${wpisz(ro, 4)})}{${wpisz(Es, 0)}}; ${wpiszKrotko(zNormy(0.6, '7.3.4(2)'))} \cdot \frac{${wpisz(sigma)}}{${wpisz(Es, 0)}}\right) \cdot 1000`);
}

export function krokiRysy(p: Plyta, m: RysaWarstwy): Krok[] {
  const r: Rachunek = { p, dane: Liczba.dane(p), m, kroki: [] };
  const { dane } = r;
  const { warstwa, miejsce, M, prety, pasmo: { rozciagane: { As, d: dPretow }, beton, stal }, granica, wynik: { Mcr, x: xRysy, sigmaS, hcEf, ro: roEf, w, zarysowane, poLatach: { phi, alfaE }, faza } } = m;
  const zObciazen = wielkosciObciazen(dane);
  const { ekspozycja, wilgotnosc } = srodowiskoPlyty(p);
  const fctm = Liczba.zNormy(beton.fctm, { norma: NORMA, punkt: `tabl. 3.1, ${dane.materialy.beton}`, jednostka: 'MPa' });
  const h = Liczba.zRachunku('Grubość płyty', p.grubosc, 'mm', [dane.grubosc]);
  const d = Liczba.zRachunku('Wysokość użyteczna', dPretow, 'mm', [dane.grubosc, dane.zbrojenie.otulina, dane.zbrojenie.srednica]);
  const stala = dopisz(r, { symbol: 'm_{qp}', nazwa: 'Moment, który działa stale', opis: `Największy w kombinacji prawie stałej dla prętów wzdłuż ${kierunekWarstwy(warstwa)}, w miejscu x = ${pl(miejsce.x, 2)} m, y = ${pl(miejsce.y, 2)} m. Moment skręcający jest już doliczony, tak jak przy zbrojeniu.`, jednostka: 'kNm/m', wynik: M.prawieStaly, punkt: '7.3.1(5)', wzor: 'm_{qp}' }, podstaw`${wpisz(Liczba.zRachunku('Moment z rachunku płyty', M.prawieStaly, 'kNm/m', zObciazen), 2)}`);
  const rysujacy = dopisz(r, { symbol: 'm_{cr}', nazwa: 'Moment, przy którym beton pęka', opis: 'Przy nim naprężenie na rozciąganej krawędzi dochodzi do f_ctm. Pręty są zamienione na beton.', jednostka: 'kNm/m', wynik: Mcr, punkt: '7.1(2)', wzor: String.raw`m_{cr} = \frac{f_{ctm} \cdot I_I}{y_I}` }, podstaw`${wpisz(Liczba.zRachunku('Moment rysujący przekroju', Mcr, 'kNm/m', [fctm, h, d, dane.zbrojenie.srednica]), 2)}`);

  if (!zarysowane) {
    dopisz(r, { symbol: 'w_k', nazwa: 'Szerokość rysy', opis: `Nawet całe obciążenie naraz, bez współczynników, daje najwyżej ${pl(M.charakterystyczny, 2)} kNm/m, mniej niż moment, przy którym beton pęka. Rys tu nie ma.`, jednostka: 'mm', wynik: 0, punkt: '7.3.1(5)', wzor: String.raw`m \le m_{cr} \Rightarrow w_k = 0` }, podstaw`0 \cdot ${wpisz(rysujacy, 2)}`);

    return wgNormy<KrokRachunku>(NORMA, r.kroki);
  }

  const x = dopisz(r, { symbol: 'x_{II}', nazwa: 'Strefa ściskana w rysie', opis: `Pracuje ściskany beton i stal. Beton po latach pełza: φ = ${pl(phi, 2)} przy wilgotności ${pl(wilgotnosc)}%, więc stal liczy się ${pl(alfaE, 1)} razy.`, jednostka: 'mm', wynik: xRysy, punkt: '7.4.3(5) (7.20)', wzor: String.raw`\frac{b \cdot x^2}{2} = \alpha_e \cdot A_s \cdot (d - x)` }, podstaw`${wpisz(Liczba.zRachunku('Oś obojętna przekroju przez rysę', xRysy, 'mm', [h, d, dane.zbrojenie.srednica]))}`);
  const I = Liczba.zRachunku('Moment bezwładności przekroju przez rysę', faza.I / 1e4, 'cm⁴', [x, d, dane.zbrojenie.srednica]);
  const sigma = dopisz(r, { symbol: String.raw`\sigma_s`, nazwa: 'Naprężenie w prętach w rysie', opis: `Pręty ⌀${pl(prety.srednica)} co ${pl(prety.rozstaw)} mm.`, jednostka: 'MPa', wynik: sigmaS, punkt: '7.3.4(2)', wzor: String.raw`\sigma_s = \alpha_e \cdot \frac{m_{qp} \cdot (d - x)}{I_{II}}` }, podstaw`${wpisz(Liczba.zRachunku('Stosunek modułów po latach', alfaE, '', [fctm]), 2)} \cdot \frac{${wpisz(stala, 2)} \cdot 10^6 \cdot (${wpisz(d)} - ${wpisz(x)})}{${wpisz(I, 0)} \cdot 10^4}`);
  const Es = Liczba.zNormy(stal.Es, { norma: NORMA, punkt: '3.2.7(4)', jednostka: 'MPa' });
  const przekroj = { h, d, x, sigma, fctm, Es };
  const pas = dopisz(r, { symbol: 'h_{c,ef}', nazwa: 'Pas betonu wokół prętów', opis: 'Tyle betonu pręty wciągają do współpracy przy rozciąganiu.', jednostka: 'mm', wynik: hcEf, punkt: '7.3.2(3)', wzor: String.raw`\min\left(2{,}5 \cdot (h - d); \frac{h - x}{3}; \frac{h}{2}\right)` }, podstaw`\min\left(${wpiszKrotko(zNormy(2.5, '7.3.2(3)'))} \cdot (${wpisz(h, 0)} - ${wpisz(d)}); \frac{${wpisz(h, 0)} - ${wpisz(x)}}{3}; \frac{${wpisz(h, 0)}}{2}\right)`);
  const ro = dopisz(r, { symbol: String.raw`\rho_{p,eff}`, nazwa: 'Stopień zbrojenia tego pasa', opis: 'Na metr szerokości płyty.', jednostka: '', wynik: roEf, punkt: '7.3.4(2) (7.10)', wzor: String.raw`\rho_{p,eff} = \frac{A_s}{b \cdot h_{c,ef}}` }, podstaw`\frac{${wpisz(Liczba.zRachunku('Pole prętów na metr', As, 'mm²/m', [...zObciazen, dane.zbrojenie.srednica]), 0)}}{1000 \cdot ${wpisz(pas)}}`);
  const odstep = rozstawRys(r, { h, x, ro });
  const wydluzenie = roznicaWydluzen(r, { ...przekroj, ro });
  const szerokosc = dopisz(r, { symbol: 'w_k', nazwa: 'Szerokość rysy', opis: 'Przy powierzchni betonu.', jednostka: 'mm', wynik: w, punkt: '7.3.4(1) (7.8)', wzor: String.raw`w_k = s_{r,max} \cdot (\varepsilon_{sm} - \varepsilon_{cm})` }, podstaw`${wpisz(odstep)} \cdot ${wpisz(wydluzenie, 3)} \cdot 10^{-3}`);
  const dopuszczalna = dopisz(r, { symbol: 'w_{max}', nazwa: 'Dopuszczalna szerokość rysy', opis: `Dla klasy ekspozycji ${ekspozycja}.${p.srodowisko ? '' : ' Program przyjął ją sam. Inną wybierzesz w materiałach.'}`, jednostka: 'mm', wynik: granica, punkt: '7.3.1(5), tabl. 7.1N', wzor: 'w_{max}' }, podstaw`${wpiszKrotko(zNormy(granica, 'tabl. 7.1N'))}`);
  wykorzystane(r, { ile: [szerokosc, dopuszczalna], granica: 'w_{max}', opis: 'Szerokość rysy do dopuszczalnej.', punkt: '7.3.1(5)' });

  return wgNormy<KrokRachunku>(NORMA, r.kroki);
}
