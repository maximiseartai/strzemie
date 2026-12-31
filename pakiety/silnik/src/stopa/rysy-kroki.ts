import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Krok } from '../wyniki.ts';

import { drugi, type DaneStopy } from './dane.ts';
import { rysaPodStopa, type RysyStopy } from './rysy.ts';

const NAZWY = new Map([
  ['h_{c,ef}', 'Pas betonu przy prętach'],
  [String.raw`\rho_{p,eff}`, 'Zbrojenie tego pasa'],
  ['s_{r,max}', 'Największy rozstaw rys'],
  [String.raw`\varepsilon_{sm}-\varepsilon_{cm}`, 'O ile stal wydłuża się bardziej'],
  ['w_k', 'Szerokość rysy'],
]);

function rysaBezPretowPrzyKrawedzi({ przekroj: { h, d }, rysa, w }: RysyStopy, x: Liczba, sigmaS: Liczba, Es: Liczba): Krok {
  const os = Liczba.zRachunku('Wysokość rozciąganej części przekroju', h - (rysa?.faza.x ?? 0), 'mm', [x]);

  const a = Liczba.zRachunku('Od spodu do osi prętów', h - d, 'mm', [x]);

  return {
    symbol: 'w_k', nazwa: 'Szerokość rysy', opis: 'Pręty tego kierunku leżą wysoko, ponad pasem betonu, który miałyby trzymać. Rysy przy spodzie są więc rzadkie i szerokie.', wynik: w, jednostka: 'mm', punkt: '7.3.4(3) (7.14)',
    wzor: String.raw`w_k = 1{,}3 \cdot (h - x) \cdot \frac{\sigma_s}{E_s} \cdot \frac{h - x}{h - x - a}`,
    ...podstaw`${wpisz(Liczba.zNormy(1.3, { norma: 'EC2-1-1:2008', punkt: '7.3.4(3) (7.14)' }), 1)} \cdot ${wpisz(os)} \cdot \frac{${wpisz(sigmaS)}}{${wpisz(Es, 0)}} \cdot \frac{${wpisz(os)}}{${wpisz(os)} - ${wpisz(a)}}`,
  };
}

export function krokiRys(dane: DaneStopy, r: RysyStopy): Krok[] {
  const { kierunek, przekroj, MRys, M, podparcie, rysa } = r;

  const { stopa, zestawy, beton, stal } = Liczba.dane(dane);

  const sily = zestawy.flatMap(({ sily: s }) => (s.rodzaj === 'charakterystyczne' ? [s.stale.V, s.zmienne.V] : [s.razem.V]));

  const wymiary = stopa.stopnie.slice(0, podparcie.stopien + 1).flatMap((s) => [s.h, s[drugi(kierunek)]]);

  const wskaznik = Liczba.zRachunku('Wskaźnik przekroju bez rys', przekroj.I / przekroj.srodek, 'mm³', wymiary);

  const rysujacy: Krok = {
    symbol: 'M_{cr}', nazwa: 'Moment, przy którym beton pęka', opis: 'Beton od spodu pęka, gdy naprężenie dochodzi do średniej wytrzymałości na rozciąganie. Prętów się tu nie liczy, bo pomagają mało.', wynik: przekroj.Mcr, jednostka: 'kNm', punkt: '7.1(2)',
    wzor: String.raw`M_{cr} = f_{ctm} \cdot W`, ...podstaw`${wpisz(beton.fctm, 2)} \cdot ${wpisz(wskaznik, 0)} \cdot 10^{-6}`,
  };

  const najwiekszy: Krok = {
    symbol: 'M_{Ek}', nazwa: 'Największy moment w użytkowaniu', opis: rysa ? 'Większy od momentu, przy którym beton pęka, więc stopa jest od spodu zarysowana.' : 'Mniejszy od momentu, przy którym beton pęka, więc rys nie ma.', wynik: MRys, jednostka: 'kNm', punkt: '7.1(2)',
    wzor: 'M_{Ek}', ...podstaw`${wpisz(Liczba.zRachunku('Moment od obciążeń charakterystycznych', MRys, 'kNm', [...sily, stopa.stopnie[0]?.[kierunek] ?? beton.fctm]))}`,
  };

  if (!rysa) return [rysujacy, najwiekszy];

  const { faza, phi, sigmaS } = rysa;

  const moment: Krok = {
    symbol: 'M_{Eqp}', nazwa: 'Moment, który działa stale', opis: 'Od obciążeń stałych i tej części zmiennych, która działa przez większość czasu.', wynik: M, jednostka: 'kNm', punkt: '7.3.1(5)',
    wzor: 'M_{Eqp}', ...podstaw`${wpisz(Liczba.zRachunku('Moment od obciążeń prawie stałych', M, 'kNm', sily))}`,
  };

  const slad: Krok[] = [];

  rysaPodStopa(dane, kierunek, przekroj, M, slad);

  const pelzanie = Liczba.zRachunku('Współczynnik pełzania', phi, '', [beton.fcm, ...wymiary]);

  const ileRazy: Krok = {
    symbol: String.raw`\alpha_e`, nazwa: 'Ile razy stal jest sztywniejsza', opis: `Beton z czasem mięknie, bo pełza. Przyjęto suche powietrze i obciążenie po 28 dniach, co daje rysy najszersze.`, wynik: faza.alfaE, jednostka: '', punkt: '7.4.3(5) (7.20)',
    wzor: String.raw`\alpha_e = \frac{E_s \cdot (1 + \varphi)}{E_{cm}}`, ...podstaw`\frac{${wpisz(stal.Es, 0)} \cdot (1 + ${wpisz(pelzanie, 2)})}{${wpisz(beton.Ecm, 0)}}`,
  };

  const prety = stopa.zbrojenie[kierunek];

  const strefa: Krok = {
    symbol: 'x', nazwa: 'Wysokość ściskanego betonu', opis: 'Po zarysowaniu dół betonu nie pracuje. Beton u góry i pręty równoważą się przy tej wysokości.', wynik: faza.x, jednostka: 'mm', punkt: '7.1(2)',
    wzor: String.raw`S_{c}(x) = \alpha_e \cdot A_s \cdot (d - x)`,
    ...podstaw`x = ${wpisz(Liczba.zRachunku('Równowaga przekroju z rysą', faza.x, 'mm', [Liczba.zKroku(ileRazy), prety.liczba, prety.srednica, ...wymiary]))}`,
  };

  const bezwladnosc = Liczba.zRachunku('Moment bezwładności przekroju z rysą', faza.I, 'mm⁴', [Liczba.zKroku(strefa)]);

  const naprezenie: Krok = {
    symbol: String.raw`\sigma_s`, nazwa: 'Naprężenie w prętach', opis: 'W rysie całe rozciąganie niosą pręty.', wynik: sigmaS, jednostka: 'MPa', punkt: '7.3.4(2)',
    wzor: String.raw`\sigma_s = \alpha_e \cdot \frac{M_{Eqp} \cdot (d - x)}{I}`,
    ...podstaw`${wpisz(Liczba.zKroku(ileRazy), 2)} \cdot \frac{${wpisz(Liczba.zKroku(moment))} \cdot 10^6 \cdot (${wpisz(Liczba.zRachunku('Wysokość użyteczna', przekroj.d, 'mm', [...wymiary, stopa.zbrojenie.otulina, prety.srednica]))} - ${wpisz(Liczba.zKroku(strefa))})}{${wpisz(bezwladnosc, 0)}}`,
  };

  const wzoryRysy = slad.some((k) => k.symbol === 'w_k') ? slad : [rysaBezPretowPrzyKrawedzi(r, Liczba.zKroku(strefa), Liczba.zKroku(naprezenie), stal.Es)];

  return [rysujacy, najwiekszy, moment, ileRazy, strefa, naprezenie, ...wzoryRysy.map((k) => ({ ...k, nazwa: k.nazwa ?? NAZWY.get(k.symbol) ?? k.symbol }))];
}

