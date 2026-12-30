/**
 * Zakotwienie dolnych prętów przy krawędzi stopy, 9.8.2.2. Stopa pęka od spodu w dowolnym miejscu, a pręt musi mieć za każdą rysą dość
 * długości, żeby przenieść siłę, która tam w nim jest. Najgorzej bywa przy samej krawędzi, bo tam pręta jest najmniej.
 */
import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { drugi, type DaneStopy, type KierunekStopy } from './dane.ts';
import type { CiezarStopy, KombinacjaStopy } from './obciazenia.ts';
import { materialyStopy, odporNetto, podparcia, pretyStopy } from './przekroje.ts';
import { prostokat } from './pole.ts';
import { wsporniki } from './zginanie.ts';

export interface ZakotwienieStopy {
  kierunek: KierunekStopy;
  strona: 1 | -1;
  /** Odległość najgorszej rysy od krawędzi, m. */
  x: number;
  /** Odpór na tym odcinku, kN, i jego ramię do słupa, m. */
  R: number;
  ze: number;
  /** Ramię sił w przekroju, mm. */
  zi: number;
  /** Siła w prętach przy rysie, kN, i naprężenie, MPa. */
  Fs: number;
  sigma: number;
  fbd: number;
  lbrqd: number;
  /** Potrzebna i dostępna długość zakotwienia, mm. */
  lbd: number;
  dostepne: number;
  wytezenie: number;
}

const PODZIAL = 12;

export function zakotwienieStopy(dane: DaneStopy, ciezar: CiezarStopy, k: KombinacjaStopy, kierunek: KierunekStopy, slad?: Krok[]): ZakotwienieStopy | null {
  const netto = odporNetto(dane, ciezar, k);
  if (!netto) return null;
  const { stopa: { stopnie, przesuniecie: p, zbrojenie: { otulina, zagiecie = 0 } }, beton, parametry } = dane;
  const a = stopnie[0]!;
  const w = drugi(kierunek);
  const pret = pretyStopy(dane)[kierunek];
  const fi = pret.srednica;
  const { gammaC } = materialyStopy(dane, k.sytuacja);
  // Dolne pręty mają dobre warunki przyczepności, a beton mocniejszy od C60/75 już ich nie poprawia, 8.4.2.
  const fbd = (2.25 * (fi <= 32 ? 1 : (132 - fi) / 100) * parametry.alfaCT * Math.min(beton.fctk005, 3.1)) / gammaC;
  const cd = Math.min(otulina, (pret.rozstaw - fi) / 2);
  const prog = zagiecie > 0 ? 3 * fi : fi;
  const alfa = (zagiecie > 0 && cd > prog ? 0.7 : 1) * Math.min(1, Math.max(0.7, 1 - (0.15 * (cd - prog)) / fi));
  let naj: ZakotwienieStopy | null = null;
  // Przekrój 0,15 szerokości za licem słupa, jak na rys. 9.13.
  for (const wsp of wsporniki(dane, kierunek, podparcia(dane.stopa)[0]!, 'wGlebi', 'prostokatne')) {
    const krawedz = (wsp.strona * a[kierunek]) / 2;
    const od = Math.min(a.h / 2, wsp.dlugosc);
    for (let i = 0; i <= PODZIAL; i++) {
      const x = od + ((wsp.dlugosc - od) * i) / PODZIAL;
      const rysa = krawedz - wsp.strona * x;
      const zakres = [Math.min(rysa, krawedz), Math.max(rysa, krawedz)] as const;
      const szer = [-a[w] / 2, a[w] / 2] as const;
      const { R, M } = netto.na(kierunek === 'L' ? prostokat(zakres, szer) : prostokat(szer, zakres));
      if (R <= 0) continue;
      const ze = wsp.strona * (M[kierunek] / R - wsp.x);
      // Wysokość stopy w miejscu rysy: pod wyższym stopniem beton jest grubszy.
      const h = stopnie.reduce((s, st, nr) => (nr === 0 || wsp.strona * (p[kierunek] + (wsp.strona * st[kierunek]) / 2 - rysa) >= 0 ? s + st.h : s), 0) * 1e3;
      const zi = 0.9 * (h - pret.a);
      const Fs = (R * ze * 1e3) / zi;
      const sigma = (Fs * 1e3) / pret.As;
      const lbrqd = (fi * sigma) / (4 * fbd);
      const lbd = Math.max(alfa * lbrqd, 0.3 * lbrqd, 10 * fi, 100);
      const dostepne = x * 1e3 - otulina + zagiecie;
      const wytezenie = lbd / dostepne;
      if (!naj || wytezenie > naj.wytezenie) naj = { kierunek, strona: wsp.strona, x, R, ze, zi, Fs, sigma, fbd, lbrqd, lbd, dostepne, wytezenie };
    }
  }
  if (naj) slad?.push(...opisz(naj, dane, pret.As, alfa));
  return naj;
}

function opisz(r: ZakotwienieStopy, { stopa: { stopnie, zbrojenie }, parametry, beton }: DaneStopy, As: number, alfa: number): Krok[] {
  const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt = ''): Krok =>
    ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });
  const fi = zbrojenie[r.kierunek].srednica;
  const z = zbrojenie.zagiecie;
  return [
    krok('x', 'Najgorsza rysa', r.x <= stopnie[0]!.h / 2 + 1e-9 ? 'Pół wysokości stopy od krawędzi. Bliżej rysa nie powstanie, a tu pręta jest najmniej.' : 'Tu pręt ma najmniejszy zapas długości.', r.x, 'm', String.raw`x \ge \frac{h}{2}`, r.x <= stopnie[0]!.h / 2 + 1e-9 ? String.raw`\frac{${t(stopnie[0]!.h)}}{2}` : tex(r.x, 3), '9.8.2.2(5)'),
    krok('R', 'Odpór gruntu za rysą', 'Na odcinku od rysy do krawędzi, na całej szerokości stopy.', r.R, 'kN', String.raw`R = \int_0^x (q - q_G)\,dA`, tex(r.R, 1), '9.8.2.2(2)'),
    krok('z_e', 'Ramię odporu', 'Od wypadkowej odporu do miejsca 0,15 szerokości słupa za jego licem.', r.ze, 'm', String.raw`z_e`, tex(r.ze, 3), '9.8.2.2(3)'),
    krok('F_s', 'Siła w prętach', 'Tyle trzeba zakotwić między rysą a krawędzią.', r.Fs, 'kN', String.raw`F_s = \frac{R \cdot z_e}{z_i},\quad z_i = 0{,}9 \cdot d`, String.raw`\frac{${tex(r.R, 1)} \cdot ${tex(r.ze, 3)}}{${tex(r.zi / 1e3, 3)}}`, '9.8.2.2(2) (9.13)'),
    krok('f_{bd}', 'Przyczepność', 'Dolne pręty leżą w dobrze zagęszczonym betonie.', r.fbd, 'MPa', String.raw`f_{bd} = 2{,}25 \cdot \eta_1 \cdot \eta_2 \cdot \frac{\alpha_{ct} \cdot f_{ctk,0{,}05}}{\gamma_C}`,
      String.raw`2{,}25 \cdot \frac{${t(parametry.alfaCT)} \cdot ${tex(Math.min(beton.fctk005, 3.1), 2)}}{${t((2.25 * (fi <= 32 ? 1 : (132 - fi) / 100) * parametry.alfaCT * Math.min(beton.fctk005, 3.1)) / r.fbd)}}`, '8.4.2(2) (8.2)'),
    krok('l_{bd}', 'Potrzebna długość', `Przy naprężeniu ${pl(r.sigma)} MPa, a nie przy pełnej granicy plastyczności.`, r.lbd, 'mm', String.raw`l_{bd} = \max\left(\alpha \cdot \frac{\phi}{4} \cdot \frac{\sigma_{sd}}{f_{bd}}; 10 \cdot \phi; 100\right),\quad \sigma_{sd} = \frac{F_s}{A_s}`,
      String.raw`\max(${tex(alfa, 3)} \cdot \frac{${t(fi)}}{4} \cdot \frac{${tex(r.Fs, 1)} \cdot 10^3 / ${tex(As, 0)}}{${tex(r.fbd, 2)}}; ${t(10 * fi)}; 100)`, '8.4.4(1) (8.4)'),
    krok('l_b', 'Dostępna długość', z ? 'Od rysy do otuliny i dalej zagięciem w górę.' : 'Od rysy do otuliny przy krawędzi.', r.dostepne, 'mm', z ? 'l_b = x - c_{nom} + l_z' : 'l_b = x - c_{nom}', `${tex(r.x * 1e3, 0)} - ${t(zbrojenie.otulina)}${z ? ` + ${t(z)}` : ''}`, '9.8.2.2(4)'),
    krok(String.raw`\frac{l_{bd}}{l_b}`, 'Wykorzystanie', r.wytezenie <= 1 ? 'Pręt się nie wyciągnie.' : 'Pręt się wyciągnie. Weź cieńsze pręty gęściej albo zagnij końce w górę.', 100 * r.wytezenie, '%', 'l_{bd} \\le l_b', String.raw`\frac{${tex(r.lbd)}}{${tex(r.dostepne)}}`, '9.8.2.2(4)'),
  ];
}
