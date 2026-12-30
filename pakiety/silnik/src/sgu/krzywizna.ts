/**
 * Krzywizna średnia belki zarysowanej, 7.4.3. W rysie pracuje sama stal, a między rysami pomaga jej beton,
 * więc prawdziwa krzywizna leży między fazą I (beton cały) a fazą II (beton pęknięty). N, mm, MPa.
 */
import { tex } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import type { Odpowiedz } from './odpowiedz.ts';
import type { PunktRownowagi } from './rownowaga.ts';

/** Współczynnik β ze wzoru (7.19): ile z pomocy betonu zostaje. */
export const BETA = { krotkotrwale: 1, dlugotrwale: 0.5 } as const;

/** Udział fazy II (7.19). Dla przekroju niezarysowanego zero. */
export const zeta = (M: number, Mcr: number, beta: number): number => (M <= Mcr ? 0 : 1 - beta * (Mcr / M) ** 2);

/** Krzywizna od skurczu (7.21), 1/mm. `yOsi` i `I` opisują fazę, w której liczymy. */
export function krzywiznaSkurczu(
  { przekroj: { prety }, alfaE }: Pick<Odpowiedz, 'przekroj' | 'alfaE'>, epsCs: number, faza: { yOsi: number; I: number },
): number {
  const S = prety.reduce((s, p) => s + p.As * (faza.yOsi - p.y), 0);
  return (epsCs * alfaE * S) / faza.I;
}

export interface Obciazenie {
  beta: number;
  /** Największy moment w historii, Nmm. Rysa po odciążeniu zostaje, więc to on mówi, jak bardzo przekrój jest zarysowany. */
  Mrys: number;
  /** Skurcz, który zdążył zajść. Uwzględniamy go tylko przy prawach liniowych. */
  epsCs: number;
}

/**
 * Krzywizna średnia, 1/mm, w układzie strony rozciąganej. Po uplastycznieniu stali beton między rysami pomaga
 * już tylko tyle, ile pomagał w chwili jego rozpoczęcia.
 * @param punkt stan w rysie
 */
export function krzywiznaSrednia(o: Odpowiedz, punkt: PunktRownowagi, { beta, Mrys, epsCs }: Obciazenie, slad?: Krok[]): number {
  const EI1 = o.Ec * o.fazaI.I;
  const { plyniecie, Mcr } = o;
  if (plyniecie && punkt.kappa >= plyniecie.kappa) {
    const pomoc = (1 - zeta(plyniecie.M, Mcr, beta)) * (plyniecie.kappa - plyniecie.M / EI1);
    return punkt.kappa - pomoc;
  }
  const { M } = punkt;
  let k1 = M / EI1;
  let k2 = punkt.kappa;
  if (epsCs !== 0 && o.fazaII) {
    k1 += krzywiznaSkurczu(o, epsCs, { yOsi: o.fazaI.yc, I: o.fazaI.I });
    k2 += krzywiznaSkurczu(o, epsCs, o.fazaII);
  }
  const z = zeta(Mrys, Mcr, beta);
  const wynik = z * k2 + (1 - z) * k1;
  if (slad) {
    const h = o.przekroj.h;
    slad.push(
      {
        symbol: 'I_I', punkt: '7.4.3(3)', jednostka: 'cm⁴', wynik: o.fazaI.I / 1e4,
        opis: 'Moment bezwładności przekroju niezarysowanego. Stal zamieniamy na równoważną ilość betonu.',
        wzor: String.raw`I_I = I_c + \sum (\alpha_e - 1) \cdot A_{s} \cdot (y_s - y_I)^2`,
        podstawienie: String.raw`x_I = ${tex(h - o.fazaI.yc)}\ \mathrm{mm},\quad \alpha_e = ${tex(o.alfaE, 2)}`,
      },
      {
        symbol: 'M_{cr}', punkt: '7.4.3(3)', jednostka: 'kNm', wynik: Mcr / 1e6,
        opis: 'Moment rysujący: przy nim naprężenie na krawędzi rozciąganej osiąga wytrzymałość betonu na rozciąganie. Beton pęka zaraz po obciążeniu, więc przekrój liczymy tu bez pełzania.',
        wzor: String.raw`M_{cr} = \frac{f_{ctm} \cdot I_{I,0}}{h - x_{I,0}}`,
        podstawienie: String.raw`\frac{${tex((Mcr * o.wChwiliRysy.yc) / o.wChwiliRysy.I, 2)} \cdot ${tex(o.wChwiliRysy.I / 1e4, 0)} \cdot 10^4}{${tex(o.wChwiliRysy.yc)}} \cdot 10^{-6}`,
      },
      {
        symbol: 'I_{II}', punkt: '7.4.3(3)', jednostka: 'cm⁴', wynik: M / (o.Ec * punkt.kappa) / 1e4,
        opis: 'Moment bezwładności przekroju przez rysę: ściskany beton (I_cc) i pręty, bez betonu rozciąganego.',
        wzor: String.raw`I_{II} = I_{cc} + \sum \alpha_e \cdot A_{s} \cdot (y_s - y_{II})^2`,
        podstawienie: String.raw`x_{II} = ${tex(h - punkt.eps0 / punkt.kappa)}\ \mathrm{mm}`,
      },
      {
        symbol: String.raw`\zeta`, punkt: '7.4.3(3) (7.19)', jednostka: '', wynik: z,
        opis: z === 0
          ? 'Moment jest mniejszy od rysującego, więc przekrój pracuje cały.'
          : 'Ta część krzywizny pochodzi z przekroju zarysowanego, reszta z betonu, który między rysami jest jeszcze cały.',
        wzor: String.raw`\zeta = 1 - \beta \cdot \left(\frac{M_{cr}}{M}\right)^2`,
        podstawienie: z === 0 ? '0' : String.raw`1 - ${tex(beta)} \cdot \left(\frac{${tex(Mcr / 1e6)}}{${tex(Mrys / 1e6)}}\right)^2`,
      },
      {
        symbol: String.raw`\kappa`, punkt: '7.4.3(3) (7.18)', jednostka: '1/km', wynik: wynik * 1e6,
        opis: 'Średnia krzywizna w najbardziej wygiętym miejscu, razem ze skurczem.',
        wzor: String.raw`\kappa = \zeta \cdot \kappa_{II} + (1-\zeta) \cdot \kappa_I`,
        podstawienie: String.raw`${tex(z, 3)} \cdot ${tex(k2 * 1e6, 3)} + (1 - ${tex(z, 3)}) \cdot ${tex(k1 * 1e6, 3)}`,
      },
    );
  }
  return wynik;
}

/**
 * O ile rośnie krzywizna średnia, gdy moment rośnie o 1 Nmm, a rysy zostają takie, jakie są, 1/(N·mm²). Zarysowany przekrój jest
 * kilka razy bardziej podatny od całego. Po uplastycznieniu to podatność sieczna.
 */
export function podatnoscSrednia({ Ec, fazaI, fazaII, Mcr, plyniecie }: Odpowiedz, { M, kappa }: PunktRownowagi, { beta, Mrys }: Pick<Obciazenie, 'beta' | 'Mrys'>): number {
  const k1 = 1 / (Ec * fazaI.I);
  const wRysie = fazaII ? 1 / (Ec * fazaII.I) : M > 0 ? kappa / M : k1;
  if (plyniecie && kappa >= plyniecie.kappa) return wRysie;
  const z = zeta(Mrys, Mcr, beta);
  return z * wRysie + (1 - z) * k1;
}
