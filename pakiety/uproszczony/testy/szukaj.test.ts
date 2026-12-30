/** Przegląd wariantów: podział na porcje niczego nie zmienia, silnik potwierdza wybór, a tańszej dobrej belki nie ma. */
import { describe, expect, it } from 'vitest';
import { potwierdz } from '@strzemie/zestaw';
import { losowe32 } from '../../zestaw/src/sobol.ts';
import { podziel, polacz, przeszukaj, type Belka, type Zadanie } from '../src/index.ts';

const co = (od: number, do_: number, krok: number): number[] => Array.from({ length: (do_ - od) / krok + 1 }, (_, i) => od + i * krok);
const Z: Zadanie = {
  L: 6200, g: 14, q: 9, psi0: 0.7, psi2: 0.3, betony: [25, 30], otulina: 25, szerokosci: co(200, 350, 50), wysokosci: co(350, 700, 50), podpora: 250, wMax: 0.3, ugiecie: 250,
  ceny: { beton: { 25: 430, 30: 450 }, stal: 6, deskowanie: 90 },
};
const wynik = polacz(podziel(Z, 7).map((p) => przeszukaj(Z, p)));

describe('przegląd wariantów', () => {
  it('daje to samo w jednej porcji, w wielu i w innej kolejności', () => {
    expect(polacz([przeszukaj(Z, podziel(Z, 1)[0]!)])).toEqual(wynik);
    expect(polacz(podziel(Z, 1000).toReversed().map((p) => przeszukaj(Z, p)))).toEqual(wynik);
  });

  it('każdy wariant jest dobry albo ma powód odrzucenia, a listy są posortowane', () => {
    expect(wynik.dobre + Object.values(wynik.odrzucone).reduce((s, v) => s + v, 0)).toBe(wynik.przejrzane);
    expect(wynik.przejrzane).toBeGreaterThan(500_000);
    for (const [lista, klucz] of [['najtansze', 'koszt'], ['najlzejsze', 'stal']] as const) {
      const wartosci = wynik[lista].map((w) => w[klucz]);
      expect(wartosci).toEqual(wartosci.toSorted((a, b) => a - b));
    }
    const wysokosci = wynik.najnizsze.map((w) => w.belka.h);
    expect(wysokosci).toEqual(wysokosci.toSorted((a, b) => a - b));
  });

  it('silnik potwierdza pierwszą belkę z każdej listy, a szacunek kosztu i stali jest bliski wykazowi', () => {
    for (const lista of ['najtansze', 'najlzejsze', 'najnizsze'] as const) {
      const [w] = wynik[lista];
      const p = potwierdz(Z, w!, 'B');
      expect(p.przekroczone.map((s) => s.id), lista).toEqual([]);
      expect(Math.abs(w!.koszt / p.koszt - 1)).toBeLessThan(0.03);
      expect(Math.abs(w!.stal / p.stal - 1)).toBeLessThan(0.05);
    }
  });

  it('wśród 300 losowych tańszych belek silnik nie znajduje dobrej', () => {
    const najtansza = potwierdz(Z, wynik.najtansze[0]!, 'B').koszt;
    const los = losowe32(7);
    const z = <T>(t: readonly T[]): T => t[Math.floor((los() / 2 ** 32) * t.length)]!;
    const dobre: Belka[] = [];
    for (let ile = 0; ile < 300;) {
      const b = z(Z.szerokosci);
      const belka: Belka = {
        b, h: z(Z.wysokosci), bf: b, hf: 0, fck: z(Z.betony), c: 25, nDol: z([2, 3, 4, 5]), fiDol: z([12, 14, 16, 20, 25]), nDol2: 0, nGora: 2, fiGora: z([10, 12, 16]),
        fiStrz: z([6, 8]), ramiona: 2, rozstaw: z([150, 200, 250, 300]), L: Z.L, Mqp: 1, schemat: 'swobodna',
      };
      const p = potwierdz(Z, { belka }, 'B');
      if (p.koszt >= 0.995 * najtansza) continue;
      ile++;
      if (p.przekroczone.length === 0) dobre.push(belka);
    }
    expect(dobre).toEqual([]);
  });

  it('nie liczy betonu bez ceny', () => {
    expect(() => przeszukaj({ ...Z, betony: [40] }, { od: 0, do: 1 })).toThrow('Brakuje ceny');
  });
});
