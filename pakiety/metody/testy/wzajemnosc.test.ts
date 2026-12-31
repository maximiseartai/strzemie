import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { wzajemnosc, type JednostkoweDzialanie, type Wzajemnosc } from '../src/index.ts';

const EI = 10_000;

function policz(u: Uklad, a: JednostkoweDzialanie, b: JednostkoweDzialanie): Wzajemnosc {
  const wynik = wzajemnosc(u, a, b);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.wzajemnosc;
}

describe('zadania z ćwiczeń', () => {
  const wspornikowa = uklad({ typy: [{ EI }], wezly: [w('0', 0, 0, UTWIERDZENIE), w('A', 5, 0, WALEK), w('B', 7, 0)], prety: [p('0A', '0', 'A'), p('AB', 'A', 'B')] });
  const trojpodporowa = uklad({ typy: [{ EI }], wezly: [w('C', 0, 0, PRZEGUB), w('A', 4, 0, WALEK), w('B', 7, 0, WALEK)], prety: [p('CA', 'C', 'A'), p('AB', 'A', 'B')] });

  it('ugięcie końca od momentu nad podporą i obrót nad podporą od siły na końcu: 2,5/EI', () => {
    const { stany, twierdzenie, znak } = policz(wspornikowa, { co: 'moment', pret: 'AB', x: 0 }, { co: 'sila', pret: 'AB', x: 2, kierunek: 'pionowo' });

    expect(twierdzenie).toBe('o wzajemności przemieszczeń');
    expect(znak).toBe(1);
    expect(stany.map((s) => s.odpowiedz * EI)).toEqual([expect.closeTo(2.5, 5), expect.closeTo(2.5, 5)]);
    expect(stany.map((s) => s.praca!.praca.razem * EI)).toEqual([expect.closeTo(2.5, 5), expect.closeTo(2.5, 5)]);
  });

  it('reakcja w B od momentu i obrót nad podporą od przesunięcia B: 4/21 z przeciwnym znakiem', () => {
    const { stany, twierdzenie, znak } = policz(trojpodporowa, { co: 'moment', pret: 'CA', x: 4 }, { co: 'podpora', wezel: 'B', ruch: 'y' });

    expect(twierdzenie).toBe('o wzajemności reakcji i przemieszczeń');
    expect(znak).toBe(-1);
    expect(stany.map((s) => Math.abs(s.odpowiedz))).toEqual([expect.closeTo(4 / 21, 6), expect.closeTo(4 / 21, 6)]);
    expect(stany[0].odpowiedz).toBeCloseTo(-stany[1].odpowiedz, 8);
    expect(stany.map((s) => s.praca === null)).toEqual([true, false]);
  });

  it('metoda sił w każdym stanie ma te same δ i zamyka równanie', () => {
    const { stany } = policz(wspornikowa, { co: 'moment', pret: 'AB', x: 0 }, { co: 'sila', pret: 'AB', x: 2, kierunek: 'pionowo' });
    const [pierwszy, drugi] = stany.map((s) => s.metodaSil!);

    expect(pierwszy!.delta).toEqual(drugi!.delta);

    for (const { delta, wolne, X } of [pierwszy!, drugi!]) delta.forEach((wiersz, i) => expect(wiersz.reduce((suma, d, k) => suma + d * X[k]!, wolne[i]!) * EI).toBeCloseTo(0, 6));
  });
});

it('na losowych ramach obie liczby są równe dla każdej pary działań', () => {
  const r = losowe(1864);
  const twierdzenia = new Set<string>();

  for (let proba = 0; proba < 150; proba++) {
    const [h, l] = [r.miedzy(3, 6), r.miedzy(4, 8)];

    const rama = uklad({
      typy: [{ EI }, { EI: r.miedzy(5000, 40_000) }],
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', r.miedzy(0, 1), h), w('C', l, h), w('D', l, 0, r.z([UTWIERDZENIE, PRZEGUB]))],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2' }), p('DC', 'D', 'C')],
    });

    const dzialanie = (): JednostkoweDzialanie => r.z<() => JednostkoweDzialanie>([
      () => ({ co: 'sila', pret: r.z(['AB', 'BC', 'DC']), x: r.miedzy(0.2, 2.8), kierunek: r.z(['poziomo', 'pionowo']) }),
      () => ({ co: 'moment', pret: r.z(['AB', 'BC', 'DC']), x: r.miedzy(0.2, 2.8) }),
      () => ({ co: 'podpora', wezel: r.z(['A', 'D']), ruch: r.z(['x', 'y']) }),
      () => ({ co: 'podpora', wezel: 'A', ruch: 'wokolZ' }),
    ])();

    const { stany: [a, b], znak, twierdzenie } = policz(rama, dzialanie(), dzialanie());
    twierdzenia.add(twierdzenie);

    expect(Math.abs(a.odpowiedz - znak * b.odpowiedz), `próba ${proba}, ${twierdzenie}`).toBeLessThan(1e-5 * Math.max(Math.abs(a.odpowiedz), Math.abs(b.odpowiedz)) + 1e-8);

    for (const s of [a, b]) if (s.praca) expect(Math.abs(s.praca.praca.razem - s.odpowiedz)).toBeLessThan(1e-4 * Math.abs(s.odpowiedz) + 5e-8);
  }

  expect(twierdzenia.size).toBe(3);
});
