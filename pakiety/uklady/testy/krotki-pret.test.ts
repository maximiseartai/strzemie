/** Węzeł, który nic nie zmienia, nie może zmienić wyniku, także gdy stoi tuż przy końcu pręta. */
import { describe, expect, it } from 'vitest';
import { wstawWezel } from '../src/index.ts';
import { HAK, p, PRZEGUB, stoi, trzyma, uklad, w } from './pomoc.ts';

/** Podane jest samo EI, więc pręty są nierozciągliwe. Rama jest statycznie wyznaczalna: siły zna sama równowaga. */
const rama = uklad({
  wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 4), w('C', 6, 4), w('D', 10, 4), w('E', 10, 1, trzyma({ x: 4000, y: true }))],
  typy: [{ EI: 8000 }],
  prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { koniecDo: HAK }), p('CD', 'C', 'D'), p('DE', 'D', 'E')],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 15 }, { rodzaj: 'sila', prety: ['DE'], x: 1.5, P: 20, pochylenie: 90 }],
});

describe('węzeł wstawiony blisko końca pręta', () => {
  const wzor = stoi(rama);
  it.each([0.0011, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1])('%f m od przegubu niczego nie zmienia', (d) => {
    const s = stoi(wstawWezel(rama, 'BC', 2 - d, 'X1'));
    for (const pret of ['AB', 'CD', 'DE'] as const) {
      expect(s.do(pret, 'M')).toBeCloseTo(wzor.do(pret, 'M'), 3);
      expect(s.do(pret, 'N')).toBeCloseTo(wzor.do(pret, 'N'), 3);
    }
    // O kawałku krótszym niż 2 mm program może ostrzec, choć wynik jest jeszcze dobry.
    if (d >= 0.002) expect(s.wynik.uwagi).toEqual([]);
  });
});

/** Krótki pręt, który naprawdę jest osobny, wolno policzyć gorzej, ale nie wolno o tym milczeć. */
describe('krótki pręt pod kątem', () => {
  it.each([0.0015, 0.005, 0.01, 0.05, 0.2])('%f m: wynik jest dobry albo program mówi, że stracił dokładność', (d) => {
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 4), w('C', 6, 4), w('D', 6, 4 - d), w('E', 6 + d, 4 - d), w('F', 6 + d, 0, trzyma({ y: true }))],
      typy: [{ EI: 8000 }],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D'), p('DE', 'D', 'E'), p('EF', 'E', 'F')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 15, pochylenie: 90 }, { rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: 6, q1: 10, q2: 10 }],
    }));
    // Podpora F trzyma tylko w pionie, więc całą siłę poziomą bierze A, a moment w B zależy tylko od niej.
    const M = Math.abs(s.do('AB', 'M'));
    expect(Math.abs(M - 60) < 0.06 || s.wynik.uwagi.length > 0, `moment w B ${M.toFixed(3)} zamiast 60, bez uwagi`).toBe(true);
  });
});
