/** EN 1990, tablica A1.2(B): obciążenie zmienne, które odciąża, ma współczynnik 0. Oczekiwane liczby są policzone tutaj, z tablicy. */
import { wyborSzkodliwych, type IdOddzialywania } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { kombinacjeSgn, policz, stanPlyty, WARSTWY, zbrojeniePlyty, type Plyta } from '../src/index.ts';
import { plyta, prostokat } from './pomoc.ts';

const PSI0: Partial<Record<IdOddzialywania, number>> = { A: 0.7, snieg: 0.5, wiatr: 0.6 };
const przypadki = (dzialania: readonly IdOddzialywania[]): Plyta['przypadki'] => dzialania.map((dzialanie, i) => ({ id: `p${i}`, nazwa: '', dzialanie }));
const pusta = (dzialania: readonly IdOddzialywania[], parametry: Partial<Plyta['parametry']> = {}): Plyta => {
  const p = plyta({ obrys: prostokat(1, 1), podpory: [], obciazenia: [], przypadki: przypadki(dzialania) });
  return { ...p, parametry: { ...p.parametry, ...parametry } };
};
/** Największy skutek ze wszystkich kombinacji. */
const naj = (p: Plyta, skutki: readonly number[]) => Math.max(...kombinacjeSgn(p).map((k) => k.mnozniki.reduce((s, m, i) => s + m * skutki[i]!, 0)));

describe('kombinacje płyty i tarczy', () => {
  it('stałe z większym współczynnikiem występuje też z jednym zmiennym i bez zmiennych', () => {
    // Moment w przęśle 1 płyty dwuprzęsłowej, jednostki q·l²: g i oba pola 0,0703, samo pole 1 0,0957, samo pole 2 -0,0254.
    const [g, q] = [6, 2];
    const [G, Q1, Q2] = [0.0703 * g, 0.0957 * q, -0.0254 * q];
    expect(naj(pusta(['G', 'A', 'A']), [G, Q1, Q2])).toBeCloseTo(Math.max(1.35 * G + 1.05 * Q1, 1.1475 * G + 1.5 * Q1), 6);
    // Obciążenie zmienne tylko pomaga: zostaje samo stałe z 1,35.
    expect(naj(pusta(['G', 'A', 'A']), [1, -0.5, 0])).toBeCloseTo(1.35, 6);
    expect(naj(pusta(['G', 'A', 'A'], { kombinacja: '6.10' }), [1, -0.5, 0])).toBeCloseTo(1.35, 6);
  });

  it('najgorszy skutek jest taki, jak każe tablica, także gdy stałe pomaga, a działania są z różnych grup', () => {
    const dzialania = ['G', 'A', 'A', 'snieg', 'wiatr'] as const;
    let z = 7;
    const liczba = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 1073741824 - 1; };
    for (const kombinacja of ['6.10', '6.10ab'] as const) for (let nr = 0; nr < 200; nr++) {
      const skutki = dzialania.map(liczba);
      const szkodzi = dzialania.map((d, i) => ({ d, s: skutki[i]! })).slice(1).filter((v) => v.s > 0);
      const zmienne = (wiodace: IdOddzialywania | null) => szkodzi.reduce((s, v) => s + 1.5 * v.s * (v.d === wiodace ? 1 : PSI0[v.d]!), 0);
      const G = skutki[0]!;
      const stale = (gamma: number) => (G > 0 ? gamma : 1) * G;
      const zWiodacym = Math.max(...[null, ...szkodzi.map((v) => v.d)].map(zmienne));
      const zTablicy = kombinacja === '6.10' ? stale(1.35) + zWiodacym : Math.max(stale(1.35) + zmienne(null), stale(0.85 * 1.35) + zWiodacym);
      expect(naj(pusta(dzialania, { kombinacja }), skutki)).toBeCloseTo(zTablicy, 9);
    }
  });

  it('wypisane układy i szukanie najgorszego w silniku dają to samo, także na dachu z użytkowym H, śniegiem i wiatrem', () => {
    const zestawy: (readonly IdOddzialywania[])[] = [['G', 'H', 'snieg'], ['G', 'H', 'wiatr', 'snieg'], ['G', 'B', 'H', 'snieg', 'wiatr'], ['G', 'H', 'H', 'temperatura', 'wiatr']];
    let z = 11;

    const liczba = () => {
      z = (z * 1103515245 + 12345) % 2147483648;

      return z / 1073741824 - 1;
    };

    for (const p of zestawy.flatMap((dzialania) => (['6.10', '6.10ab'] as const).map((kombinacja) => pusta(dzialania, { kombinacja })))) {
      const dzialania = p.przypadki.map((v) => v.dzialanie);
      const wybor = wyborSzkodliwych(dzialania, p.parametry);

      expect(kombinacjeSgn(p).some(({ mnozniki }) => dzialania.some((d, i) => d === 'H' && mnozniki[i]! > 0) && dzialania.some((d, i) => (d === 'snieg' || d === 'wiatr') && mnozniki[i]! > 0))).toBe(false);

      for (let nr = 0; nr < 100; nr++) {
        const skutki = dzialania.map(liczba);

        expect(naj(p, skutki)).toBeCloseTo(wybor(skutki).reduce((s, m, i) => s + m * skutki[i]!, 0), 9);
      }
    }
  });

  it('przy wielu przypadkach zostają układy, które szkodzą, i dają te same pręty co wszystkie razem', () => {
    const pol = 7;
    const dzialania: IdOddzialywania[] = ['G', ...Array.from({ length: pol }, () => 'A' as const)];
    const p = plyta({
      obrys: prostokat(4 * pol, 4), przypadki: przypadki(dzialania),
      podpory: Array.from({ length: pol + 1 }, (_, i) => ({ id: `s${i}`, rodzaj: 'linia', a: { x: 4 * i, y: 0 }, b: { x: 4 * i, y: 4 }, ugiecie: 'zablokowany' })),
      obciazenia: [
        { id: 'g', rodzaj: 'powierzchniowe', przypadek: 'p0', q: 6 },
        ...Array.from({ length: pol }, (_, i) => ({ id: `q${i}`, rodzaj: 'powierzchniowe' as const, przypadek: `p${i + 1}`, q: 5, obszar: [{ x: 4 * i, y: 0 }, { x: 4 * i + 4, y: 0 }, { x: 4 * i + 4, y: 4 }, { x: 4 * i, y: 4 }] })),
      ],
    });
    const w = policz(p, { gestosc: 0.5 });
    if (!w.ok) throw new Error();
    const uklady = kombinacjeSgn(p);
    const wszystkie = Array.from({ length: 2 ** pol }, (_, maska) => [[1.35, 1.05], [1.1475, 1.5], [1, 1.5]].map(([G, Q]) => dzialania.map((_, i) => (i === 0 ? G! : (maska >> (i - 1)) & 1 ? Q! : 0)))).flat();
    expect(uklady.length).toBeLessThan(wszystkie.length / 2);
    const [wybrane, pelne] = [uklady.map((k) => k.mnozniki), wszystkie].map((lista) => zbrojeniePlyty(w, lista.map((m) => stanPlyty(w, m))));
    for (const k of WARSTWY) expect(wybrane!.najwieksze[k].As / pelne!.najwieksze[k].As).toBeGreaterThan(0.99);
  });
});
