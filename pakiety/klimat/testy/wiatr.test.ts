import { losowe } from '../../silnik/testy/pomoc.ts';
import { describe, expect, test } from 'vitest';
import { cisnienieSzczytowe, policzKlimat, type DaneHali, type Schemat } from '../src/index.ts';
import { hala, pasmo, schemat, suma, wiatr, wynikKroku } from './pomoc.ts';

const { z, miedzy } = losowe(20261230);
/** Hale, które mieszczą się w zakresie, ze wszystkimi strefami, terenami i spadkami. */
const losowaHala = (): DaneHali => {
  const rozpietosc = miedzy(8, 36);
  const spadek = z([0, 3, miedzy(5, 15), miedzy(15, 45), miedzy(45, 60)]);
  const okap = miedzy(3, Math.max(3.1, 14 - (rozpietosc / 2) * Math.tan((spadek * Math.PI) / 180)));
  const dlugosc = miedzy(12, 100);
  return hala({
    wysokoscNpm: miedzy(0, 1200),
    wiatr: { strefa: z([1, 2, 3]), teren: z(['0', 'I', 'II', 'III', 'IV']), cisnienie: z(['tablica', 'wzor']), brakKorelacji: z([true, false]) },
    hala: { rozpietosc, dlugosc, okap, dach: spadek === 0 ? { rodzaj: 'plaski' } : { rodzaj: 'dwuspadowy', spadek }, rozstaw: miedzy(3, 10), odSzczytu: z([0, miedzy(0, dlugosc / 2), dlugosc / 2]) },
  });
};
const hale = Array.from({ length: 200 }, losowaHala).flatMap((dane) => { const { wiatr: w } = policzKlimat(dane); return w.ok ? [{ dane, w }] : []; });

describe('ciśnienie szczytowe', () => {
  test.each([
    // Liczby z tablic NA.1 i NA.3: 0,3025 · 2,3 · 0,8^0,24 i 0,4225 · 3.
    ['strefa 1, teren II, 8 m', { strefa: 1, teren: 'II' }, 200, 8, 0.3025 * 2.3 * 0.8 ** 0.24],
    ['strefa 2, teren 0, 10 m', { strefa: 2, teren: '0' }, 900, 10, 0.4225 * 3],
    ['strefa 3 na 500 m', { strefa: 3, teren: 'I' }, 500, 10, 0.3025 * 1.12 ** 2 * (19500 / 20500) * 2.8],
    ['strefa 1 na 500 m, powietrze bez zmian', { strefa: 1, teren: 'I' }, 500, 10, 0.3025 * 1.12 ** 2 * 2.8],
    ['teren IV, niżej niż 10 m jak na 10 m', { strefa: 1, teren: 'IV' }, 0, 4, 0.3025 * 1.5],
  ] as const)('%s', (_, dane, A, ze, q) => expect(cisnienieSzczytowe(dane, A, ze)).toBeCloseTo(q, 5));
});

describe('pola', () => {
  test('dach płaski: F, G, H i I z rysunku 7.6', () => {
    const w = wiatr({ hala: { rozpietosc: 24, okap: 8, dach: { rodzaj: 'plaski' }, odSzczytu: 0 } });
    // e = min(60; 16) = 16: pas 1,6 m, potem do 8 m. Rama skrajna zbiera z 3 m, a F sięga 4 m od szczytu.
    expect(schemat(w, /z lewej, pole I ssane, c_pi = \+0,2/).pasma.filter((p) => p.powierzchnia === 'dach').map((p) => [p.pole, p.od, p.do])).toEqual([['F', 0, 1.6], ['H', 1.6, 8], ['I', 8, 24]]);
    // Druga rama zbiera od 3 do 9 m, więc metr z pola F i pięć z G.
    const druga = wiatr({ wiatr: { wewnetrzne: [0] }, hala: { rozpietosc: 24, okap: 8, dach: { rodzaj: 'plaski' }, odSzczytu: 6 } });
    const [pas] = schemat(druga, /z lewej, pole I ssane/).pasma.filter((p) => p.powierzchnia === 'dach');
    expect(pas!.pole).toBe('F i G');
    expect(pas!.q1).toBeCloseTo((-1.8 * 1 - 1.2 * 5) * wynikKroku(druga, 'q_p(z_e)'), 9);
  });

  test('attyka zmniejsza ssanie przy krawędzi, a poniżej 2,5% wysokości nie', () => {
    const G = (attyka?: number) => wynikKroku(wiatr({ hala: { okap: 10, dach: { rodzaj: 'plaski' }, ...(attyka && { attyka }) } }), 'c_{pe,G}');
    expect([G(), G(0.2), G(0.25), G(0.75), G(1), G(2)]).toEqual([-1.2, -1.2, -1.1, -0.85, -0.8, -0.8].map((v) => expect.closeTo(v, 9)));
  });

  test('spadek 10°: środek między wierszami 5° i 15° tablicy 7.4a, każdy znak osobno', () => {
    const w = wiatr({ wiatr: { wewnetrzne: [0] }, hala: { dach: { rodzaj: 'dwuspadowy', spadek: 10 } } });
    const c = (s: Schemat, pole: string) => pasmo(s, 'dach', pole).q1 / (wynikKroku(w, 'q_p(z_e)') * 6);
    const ssane = schemat(w, /z lewej, nawietrzna ssana, zawietrzna ssana/);
    const docisk = schemat(w, /z lewej, nawietrzna dociskana, zawietrzna bez/);
    expect(['G', 'H', 'J', 'I'].map((p) => c(ssane, p))).toEqual([-1, -0.45, -0.8, -0.5].map((v) => expect.closeTo(v, 9)));
    expect(['G', 'H', 'J', 'I'].map((p) => c(docisk, p))).toEqual([0.1, 0.1, 0.1, 0].map((v) => expect.closeTo(v, 9)));
  });

  test('powyżej 45° z przodu jest samo parcie, a z tyłu samo ssanie', () => {
    const w = wiatr({ hala: { rozpietosc: 10, okap: 4, dach: { rodzaj: 'dwuspadowy', spadek: 50 } } });
    expect(w.schematy.filter((s) => s.nazwa.includes('z lewej'))).toHaveLength(2);
    expect(w.schematy.some((s) => s.nazwa.includes('nawietrzna ssana'))).toBe(false);
  });

  test('brak korelacji zmniejsza tylko ściany D i E, a ciśnienia w środku nie rusza', () => {
    const [pelny, mniejszy] = [false, true].map((brakKorelacji) => schemat(wiatr({ wiatr: { brakKorelacji } }), /z lewej, nawietrzna ssana, zawietrzna ssana, c_pi = \+0,2/));
    const wypadkowa = (s: Schemat) => pasmo(s, 'scianaLewa').q1 - pasmo(s, 'scianaPrawa').q1;
    expect(wypadkowa(mniejszy!) / wypadkowa(pelny!)).toBeCloseTo(0.85, 9);
    expect(mniejszy!.pasma.filter((p) => p.powierzchnia === 'dach')).toEqual(pelny!.pasma.filter((p) => p.powierzchnia === 'dach'));
  });
});

describe('własności na 200 losowych halach', () => {
  test('większość hal jest policzona', () => expect(hale.length).toBeGreaterThan(150));

  test('wiatr z prawej jest lustrem wiatru z lewej', () => {
    for (const { dane, w } of hale) {
      const zLewej = w.schematy.filter((s) => s.nazwa.includes(': z lewej'));
      const zPrawej = w.schematy.filter((s) => s.nazwa.includes(': z prawej'));
      expect(zPrawej).toHaveLength(zLewej.length);
      const d = dane.hala.rozpietosc;
      zLewej.forEach((s, i) => {
        const lustro = zPrawej[i]!;
        expect(pasmo(lustro, 'scianaPrawa').q1).toBeCloseTo(pasmo(s, 'scianaLewa').q1, 9);
        expect(pasmo(lustro, 'scianaLewa').q1).toBeCloseTo(pasmo(s, 'scianaPrawa').q1, 9);
        const [a, b] = [s, lustro].map((q) => q.pasma.filter((p) => p.powierzchnia === 'dach'));
        expect(b!.toReversed().map((p) => [p.pole, d - p.do, d - p.od, p.q1])).toEqual(a!.map((p) => [p.pole, expect.closeTo(p.od, 9), expect.closeTo(p.do, 9), expect.closeTo(p.q1, 9)]));
      });
    }
  });

  test('pasma dachu pokrywają go od okapu do okapu, bez dziur i zakładek', () => {
    for (const { dane, w } of hale) {
      for (const s of w.schematy) {
        const dach = s.pasma.filter((p) => p.powierzchnia === 'dach');
        expect(dach[0]!.od).toBe(0);
        expect(dach.at(-1)!.do).toBeCloseTo(dane.hala.rozpietosc, 9);
        dach.slice(1).forEach((p, i) => expect(p.od).toBeCloseTo(dach[i]!.do, 9));
      }
    }
  });

  test('ciśnienie w środku przesuwa cały schemat o tyle samo i nie zmienia wypadkowej ścian', () => {
    for (const { w } of hale) {
      const [plus, minus] = w.schematy;
      expect(new Set(plus!.pasma.map((p, i) => (minus!.pasma[i]!.q1 - p.q1).toFixed(9))).size).toBe(1);
      expect(pasmo(plus!, 'scianaLewa').q1 - pasmo(plus!, 'scianaPrawa').q1).toBeCloseTo(pasmo(minus!, 'scianaLewa').q1 - pasmo(minus!, 'scianaPrawa').q1, 9);
    }
  });

  test('ostatnia liczba każdego kroku to obciążenie, które trafia na ramę', () => {
    for (const { w } of hale.slice(0, 40)) for (const s of w.schematy) expect(s.kroki.map((k) => k.wynik)).toEqual(s.pasma.map((p) => p.q1));
  });
});

test('ramy razem zbierają dokładnie to, co pola na całym dachu: ciśnienie razy pole', () => {
  const [d, L, okap, s] = [24, 60, 8, 6];
  const wspolne = { wiatr: { wewnetrzne: [0] }, hala: { rozpietosc: d, dlugosc: L, okap, dach: { rodzaj: 'plaski' as const }, rozstaw: s } };
  const q = wynikKroku(wiatr(wspolne), 'q_p(z_e)');
  // Ramy od szczytu do szczytu. Druga połowa hali jest lustrem pierwszej.
  const ramy = Array.from({ length: L / s + 1 }, (_, i) => Math.min(i * s, L - i * s));
  const razem = ramy.reduce((r, odSzczytu) => r + suma(schemat(wiatr({ ...wspolne, hala: { ...wspolne.hala, odSzczytu } }), /z lewej, pole I ssane/).pasma.filter((p) => p.powierzchnia === 'dach')), 0);
  const e = 16;
  const [F, G, H, I] = [2 * (e / 10) * (e / 4), (e / 10) * (L - e / 2), (e / 2 - e / 10) * L, (d - e / 2) * L];
  expect(F + G + H + I).toBeCloseTo(d * L, 9);
  expect(razem).toBeCloseTo(q * (-1.8 * F - 1.2 * G - 0.7 * H - 0.2 * I), 6);
});

describe('czego program nie liczy i mówi dlaczego', () => {
  test.each([
    [{ hala: { okap: 14, dach: { rodzaj: 'dwuspadowy', spadek: 15 } } }, 'Od 15 m'],
    [{ hala: { okap: 14.5, dach: { rodzaj: 'plaski' }, attyka: 0.5 } }, 'Od 15 m'],
    [{ hala: { dach: { rodzaj: 'jednospadowy', spadek: 10, wyzej: 'lewa' } } }, 'jednospadowy'],
    [{ hala: { rozpietosc: 2, okap: 11, dach: { rodzaj: 'plaski' } } }, 'pięć razy'],
    [{ hala: { rozpietosc: 4, okap: 3, dach: { rodzaj: 'dwuspadowy', spadek: 76 } } }, '75°'],
  ] as const)('%j', (zmiany, slowa) => {
    const { snieg, wiatr: w } = policzKlimat(hala(zmiany));
    expect(w).toMatchObject({ ok: false, powod: expect.stringContaining(slowa) });
    expect(snieg.ok).toBe(true);
  });

  test('dach jednospadowy do 5° liczy się jak płaski, z wyższą ścianą po właściwej stronie', () => {
    const w = wiatr({ hala: { dach: { rodzaj: 'jednospadowy', spadek: 3, wyzej: 'prawa' } } });
    expect(pasmo(w.schematy[0]!, 'scianaLewa').do).toBe(6);
    expect(pasmo(w.schematy[0]!, 'scianaPrawa').do).toBeCloseTo(6 + 18 * Math.tan(Math.PI / 60), 9);
  });

  test('tarcie o bardzo szeroki dach i parcie na attykę są w uwagach', () => {
    expect(wiatr({ hala: { rozpietosc: 60, okap: 5, dach: { rodzaj: 'plaski' } } }).uwagi.join()).toContain('trze');
    expect(wiatr({ hala: { attyka: 0.5 } }).uwagi.join()).toContain('attykę');
    expect(wiatr().uwagi).toEqual([]);
  });
});
