import { describe, expect, test } from 'vitest';
import { obciazenieGruntu, zDaneHali } from '../src/index.ts';
import { wspolczynnikTermiczny, ksztaltDachu, zaspa } from '../src/snieg.ts';
import { hala, snieg, suma } from './pomoc.ts';

describe('śnieg na gruncie, tabl. NB.1', () => {
  test.each([
    [1, 100, 0.7], [1, 300, 0.7], [1, 400, 1.4], [2, 700, 0.9], [3, 300, 1.2], [3, 350, 1.5], [4, 200, 1.6], [5, 400, 2], [5, 800, 0.93 * Math.exp(1.072)],
  ] as const)('strefa %i na %i m n.p.m.: %f kN/m²', (strefa, A, sk) => expect(obciazenieGruntu(strefa, A)).toBeCloseTo(sk, 9));

  test('z wysokością nigdy nie maleje', () => {
    for (const strefa of [1, 2, 3, 4, 5] as const) for (let A = 0; A < 2000; A += 25) expect(obciazenieGruntu(strefa, A + 25)).toBeGreaterThanOrEqual(obciazenieGruntu(strefa, A));
  });

  test('do 325 m n.p.m. wyższy numer strefy to nie mniej śniegu, a wyżej wzory to odwracają', () => {
    for (let A = 0; A <= 325; A += 5) for (const strefa of [1, 2, 3, 4] as const) expect(obciazenieGruntu((strefa + 1) as 2 | 3 | 4 | 5, A)).toBeGreaterThanOrEqual(obciazenieGruntu(strefa, A));
    // 0,007·400 − 1,4 = 1,4 w strefie 1, a w strefie 2 zawsze 0,9. Strefa 1 sięga Sudetów, a strefa 2 nie.
    expect(obciazenieGruntu(1, 400)).toBeGreaterThan(obciazenieGruntu(2, 400));
  });
});

describe('współczynniki', () => {
  test.each([[0, 0.8], [30, 0.8], [45, 0.4], [60, 0], [75, 0]])('μ₁ przy %i° to %f', (spadek, mi) => expect(ksztaltDachu(spadek, false)).toBeCloseTo(mi, 9));
  test('attyka nie pozwala zejść poniżej 0,8', () => expect(ksztaltDachu(50, true)).toBe(0.8));

  test('dach ocieplony ma C_t = 1, a przez szklany ucieka ciepło', () => {
    expect(wspolczynnikTermiczny(0.9)).toBe(1);
    expect(wspolczynnikTermiczny(0.9, { U: 0.2, temperatura: 20 })).toBe(1);
    expect(wspolczynnikTermiczny(0.9, { U: 3, temperatura: 5 })).toBe(1);
    expect(wspolczynnikTermiczny(0.9, { U: 6, temperatura: 20 })).toBe(1);
    // sin(57,3·1,1°) = 0,891, więc 1 − 0,054 · 0,7121 · 13 · 0,9716 = 0,514.
    expect(wspolczynnikTermiczny(0.9, { U: 3, temperatura: 25 })).toBeCloseTo(0.514, 3);
  });

  test('zaspa: 2·h/s_k między 0,8 i 2 na długości od 5 do 15 m', () => {
    expect(zaspa(0.6, 0.9, 0.8)).toEqual({ mi2: 1.2 / 0.9, ls: 5 });
    expect(zaspa(3, 0.9, 0.8)).toEqual({ mi2: 2, ls: 6 });
    expect(zaspa(0.3, 0.9, 0.8)).toBeNull();
  });
});

describe('schematy', () => {
  test('dach płaski i jednospadowy mają jeden układ, dwuspadowy trzy wykluczające się', () => {
    expect(snieg({ hala: { dach: { rodzaj: 'plaski' } } }).schematy).toHaveLength(1);
    expect(snieg({ hala: { dach: { rodzaj: 'jednospadowy', spadek: 10, wyzej: 'lewa' } } }).schematy).toHaveLength(1);
    const { schematy } = snieg();
    expect(schematy.map((s) => s.id)).toEqual(['SN1', 'SN2', 'SN3']);
    expect(schematy.every((s) => s.grupa === 'snieg')).toBe(true);
    // 0,8 · 0,9 · 6 = 4,32 kN/m
    expect(schematy.map((s) => s.pasma.map((p) => p.q1))).toEqual([[4.32, 4.32], [2.16, 4.32], [4.32, 2.16]].map((q) => q.map((v) => expect.closeTo(v, 9))));
  });

  test('SN2 i SN3 są swoim lustrem i mają trzy czwarte pełnego śniegu', () => {
    const [s1, s2, s3] = snieg().schematy;
    expect(suma(s2!.pasma)).toBeCloseTo(0.75 * suma(s1!.pasma), 9);
    expect(s3!.pasma.map((p) => p.q1)).toEqual(s2!.pasma.map((p) => p.q1).reverse());
  });

  test('zaspa przy attyce opada do zwykłego śniegu, a na wąskim dachu spotyka się z drugą', () => {
    const szeroki = snieg({ hala: { dach: { rodzaj: 'plaski' }, attyka: 0.9 } }).schematy[1]!;
    // μ₂ = 2·0,9/0,9 = 2: 2·0,9·6 = 10,8 kN/m, a dalej 4,32.
    expect(szeroki.pasma).toMatchObject([{ od: 0, do: 5, q1: 10.8, q2: 4.32 }, { od: 5, do: 13, q1: 4.32 }, { od: 13, do: 18, q2: 10.8 }].map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, expect.closeTo(v, 9)]))));
    const waski = snieg({ hala: { rozpietosc: 8, dach: { rodzaj: 'plaski' }, attyka: 0.9 } }).schematy[1]!;
    expect(waski.pasma).toHaveLength(2);
    expect(waski.pasma[0]!.q2).toBeCloseTo((2 - (1.2 * 4) / 5) * 0.9 * 6, 9);
  });

  test('rama przy szczycie stoi w zaspie na całej długości, a środkowa nie', () => {
    const dach = { rodzaj: 'plaski' } as const;
    expect(snieg({ hala: { dach, attyka: 0.9 } }).schematy.map((s) => s.nazwa)).not.toContainEqual(expect.stringContaining('szczytowej'));
    const skrajna = snieg({ hala: { dach, attyka: 0.9, odSzczytu: 0 } }).schematy.at(-1)!;
    // Pasmo 0 do 3 m: średnio μ = 2 − 1,2 · 1,5/5 = 1,64.
    expect(skrajna.nazwa).toContain('szczytowej');
    expect(skrajna.pasma[0]!.q1).toBeCloseTo(1.64 * 0.9 * 3, 9);
  });

  test('stromy dach bez śniegu i zaspa, której nie policzono, są powiedziane wprost', () => {
    const stromy = snieg({ hala: { dach: { rodzaj: 'dwuspadowy', spadek: 62 } } });
    expect(stromy.schematy).toEqual([]);
    expect(stromy.uwagi.join()).toContain('śnieg się zsuwa');
    expect(snieg({ hala: { attyka: 1 } }).uwagi.join()).toContain('Zaspy przy attyce nie policzono');
    expect(snieg({ snieg: { strefa: 4 } }).uwagi.join()).toContain('Nawisu');
  });

  test('powyżej 1000 m n.p.m. śnieg ma inne współczynniki kombinacji', () => {
    expect(snieg({ wysokoscNpm: 1000 }).schematy[0]!.dzialanie).toBe('snieg');
    expect(snieg({ wysokoscNpm: 1001 }).schematy[0]!.dzialanie).toBe('sniegGory');
  });
});

test('dane sprawdzają, czy rama stoi w hali', () => {
  expect(zDaneHali.safeParse(hala()).success).toBe(true);
  expect(zDaneHali.safeParse(hala({ hala: { rozstaw: 61 } })).success).toBe(false);
  expect(zDaneHali.safeParse(hala({ hala: { odSzczytu: 31 } })).success).toBe(false);
});
