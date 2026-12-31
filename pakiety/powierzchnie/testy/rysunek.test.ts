import { describe, expect, it } from 'vitest';
import { pasmaPretow, rysunekPlytyZSiatki, wewnatrz, type Naroze, type Plyta, type PretyNaMetr, type Punkt } from '../src/index.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { elementyRysunku, kgNaMetr, masaPodpisow, podpisyPretow } from '../../silnik/testy/rysunek-pomoc.ts';
import { plyta, prostokat } from './pomoc.ts';

const prety = (rozstaw: number, srednica = 10): PretyNaMetr => ({ srednica, rozstaw, As: 1 });

const naroza = (nazwa: string, punkty: readonly (readonly [number, number])[]): Naroze[] => punkty.map(([x, y], i) => ({ id: `${nazwa}${i}`, x, y }));

const plytaZ = (obrys: Naroze[], otwory: Plyta['otwory'] = []): Plyta => plyta({ obrys, otwory, podpory: [], obciazenia: [] });

const razem = (pasma: ReturnType<typeof pasmaPretow>): number => pasma.reduce((s, p) => s + p.liczba, 0);

describe('pręty płyty prostokątnej 6 × 5 m, otulina 30, ⌀10 co 180', () => {
  const p = plytaZ(prostokat(6, 5));

  it('wzdłuż x: 29 prętów po 5 940, bo między skrajnymi jest 4 930 mm, czyli 28 oczek po najwyżej 180', () => {
    expect(pasmaPretow(p, 'x', prety(180)).map((q) => [q.liczba, q.sztuka.ksztalt.odcinki, q.pierwszy, q.ostatni])).toEqual([[29, [5940], 35, 4965]]);
  });

  it('dłuższe niż 12 m dzieli na pręty z hurtowni z zakładem 1,5 · l_b', () => {
    const [caly, reszta] = pasmaPretow(plytaZ(prostokat(20, 3)), 'x', prety(200));
    const [fbd, fyd] = [(2.25 * 2) / 1.4, 500 / 1.15];
    const zaklad = Math.ceil((1.5 * 2.5 * fyd) / fbd / 10) * 10;

    expect([caly!.sztuka.ksztalt.odcinki, reszta!.sztuka.ksztalt.odcinki]).toEqual([[12_000], [19_940 - 12_000 + zaklad]]);
    expect(caly!.do - reszta!.od).toBeCloseTo(zaklad, 6);
  });
});

describe('skośna krawędź', () => {
  const trojkat = plytaZ(naroza('t', [[0, 0], [8, 0], [0, 6]]));

  it('to jedna pozycja o zmiennej długości, a w wykazie stoi średnia', () => {
    const pasma = pasmaPretow(trojkat, 'x', prety(150));
    const skosna = pasma.find((q) => q.sztuka.zmienna)!;
    const [najkrotszy, najdluzszy] = skosna.sztuka.zmienna!;

    expect(skosna.liczba).toBeGreaterThan(0.9 * razem(pasma));
    expect(Math.abs(skosna.sztuka.ksztalt.odcinki[0]! - (najkrotszy + najdluzszy) / 2)).toBeLessThan(10);
  });
});

function losowaPlyta(ziarno: number): Plyta {
  const { los } = losowe(ziarno);
  const [L, H] = [4 + Math.round(80 * los()) / 10, 3 + Math.round(60 * los()) / 10];
  const [a, b] = [L * (0.4 + 0.3 * los()), H * (0.4 + 0.3 * los())];
  const skos = ziarno % 3 === 0 ? 0.25 * H : 0;
  const obrys = naroza('n', ziarno % 2 === 0 ? [[0, 0], [L, 0], [L, b - skos], [a, b], [a, H], [0, H]] : [[0, 0], [L, 0], [L, H - skos], [0, H]]);
  const [x, y] = [0.15 * L, 0.15 * H];
  const otwor: Plyta['otwory'][number] = ziarno % 4 === 0 ? { id: 'o', ksztalt: 'kolo', x: 2 * x, y: 1.6 * y, r: 0.8 * y } : { id: 'o', ksztalt: 'wielokat', naroza: naroza('w', [[x, y], [2 * x, y], [2 * x, 2 * y], [x, 2 * y]]) };

  return plytaZ(obrys, ziarno % 5 === 0 ? [] : [otwor]);
}

const wBetonie = ({ obrys, otwory }: Plyta, q: Punkt): boolean => wewnatrz(obrys, q) && !otwory.some((o) => (o.ksztalt === 'kolo' ? Math.hypot(q.x - o.x, q.y - o.y) < o.r : wewnatrz(o.naroza, q)));

function polePlyty(p: Plyta, krok = 0.02): number {
  const [L, H] = [Math.max(...p.obrys.map((v) => v.x)), Math.max(...p.obrys.map((v) => v.y))];
  let ile = 0;

  for (let x = krok / 2; x < L; x += krok) for (let y = krok / 2; y < H; y += krok) if (wBetonie(p, { x, y })) ile++;

  return ile * krok ** 2;
}

const PLYTY = Array.from({ length: 24 }, (_, i) => ({ ziarno: i + 1, p: losowaPlyta(i + 1) }));

describe('losowa płyta', () => {
  it.each(PLYTY)('$ziarno: żaden pręt nie wychodzi w otwór ani za krawędź i ma przy nich otulinę', ({ p }) => {
    for (const os of ['x', 'y'] as const) {
      for (const q of pasmaPretow(p, os, prety(170))) {
        const gdzie = q.wspolne ? q.pierwszy + ((q.liczba - 1) >> 1) * ((q.ostatni - q.pierwszy) / Math.max(1, q.liczba - 1)) : q.pierwszy;

        for (let s = q.od - 25; s <= q.do + 25; s += 50) for (const bok of [-29, 29]) {
          const [wzdluz, wPoprzek] = [s / 1000, (gdzie + bok) / 1000];
          expect(wBetonie(p, os === 'x' ? { x: wzdluz, y: wPoprzek } : { x: wPoprzek, y: wzdluz }), `${os} ${s} ${gdzie}`).toBe(true);
        }
      }
    }
  });

  it.each(PLYTY)('$ziarno: długość prętów razy ich rozstaw to pole płyty bez pasków otuliny', ({ p }) => {
    const pole = polePlyty(p);

    const obwod = p.obrys.reduce((s, a, i) => { const b = p.obrys[(i + 1) % p.obrys.length]!;

      return s + Math.hypot(b.x - a.x, b.y - a.y); }, 0) + 8;

    for (const os of ['x', 'y'] as const) {
      const pasma = pasmaPretow(p, os, prety(100)).filter((q) => q.sztuka.ksztalt.odcinki[0]! < 12_000);
      const zPretow = pasma.reduce((s, q) => s + (q.liczba * q.sztuka.ksztalt.odcinki[0]! * 100) / 1e6, 0);
      expect(Math.abs(zPretow - pole)).toBeLessThan(0.1 * obwod + 0.02 * pole);
    }
  });

  it.each(PLYTY)('$ziarno: wykaz waży tyle, co pasma na rysunku', ({ p }) => {
    const warstwy = { dolX: prety(180, 12), dolY: prety(170), goraX: prety(200), goraY: null };
    const r = rysunekPlytyZSiatki(p, warstwy);
    const zPasm = [['x', warstwy.dolX], ['y', warstwy.dolY], ['x', warstwy.goraX]] as const;
    const masa = zPasm.reduce((s, [os, w]) => s + pasmaPretow(p, os, w).reduce((m, q) => m + (q.liczba * Math.round(q.sztuka.ksztalt.odcinki[0]! / 10) * kgNaMetr(q.sztuka.srednica)) / 100, 0), 0);

    expect(r.spis.masa).toBeCloseTo(masa, 6);
    expect(masaPodpisow(podpisyPretow(elementyRysunku(r)))).toBeLessThanOrEqual(r.spis.masa + 1e-6);
  });
});
