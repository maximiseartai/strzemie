import { describe, expect, it } from 'vitest';
import { geometriaPrzekroju, KSZTALTY, nowyProjekt, PRZEKROJE_DOMYSLNE, type Projekt } from '@strzemie/silnik';
import { czytnik, silaRozciagania, wierszePretow, wysokoscUzyteczna, type Wiersz } from '../src/przekroj/odczyt.ts';
import { obrysBetonu, poleWykresu, utworzUklad } from '../src/przekroj/uklad.ts';

const t = (...v: number[]) => Float64Array.from(v);

describe('odczyt w miejscu x', () => {
  // Skok w x = 1: z lewej 10, z prawej -5. Prawa strona jest bardziej wytężona.
  const xs = t(0, 1, 1, 2);
  const V = t(0, 10, -5, 0);
  const wytezenie = t(0, 0.2, 0.5, 0);
  it('interpoluje między stacjami, a na skoku bierze stronę bardziej wytężoną', () => {
    expect([0, 0.5, 1, 1.5, 2].map((x) => czytnik(xs, x, wytezenie)(V))).toEqual([0, 5, -5, -2.5, 0]);
  });
});

describe('pręty w przekroju', () => {
  const zDrugaWarstwa: Projekt = nowyProjekt();
  zDrugaWarstwa.zbrojenie.prety.push({ id: 'dol-2', polozenie: 'dol', warstwa: 2, liczba: 2, srednica: 20, odX: 1, doX: 5 });

  it('liczy d od krawędzi ściskanej do środka prętów rozciąganych', () => {
    // Warstwa 1: 25 + 8 + 10 = 43 mm. Warstwa 2: 33 + 20 + 21 (kruszywo 16 + 5) + 10 = 84 mm.
    const d = (x: number, gora = false) => wysokoscUzyteczna(zDrugaWarstwa, wierszePretow(zDrugaWarstwa, null, x), gora);
    expect(d(0.5)).toBeCloseTo(500 - 43, 9);
    expect(d(3)).toBeCloseTo(500 - (4 * 43 + 2 * 84) / 6, 9);
    expect(d(3, true)).toBeCloseTo(500 - (25 + 8 + 6), 9);
  });
  it('pomija grupy, których w tym miejscu nie ma, i dzieli pręty boczne na wysokości', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety.push({ id: 'bok', polozenie: 'bok', warstwa: 1, liczba: 4, srednica: 12, odX: 0, doX: 6 });
    expect(wierszePretow(p, null, 3).map((w) => [w.nazwa, w.prety.length])).toEqual([['Dół', 4], ['Góra', 2], ['Bok 1', 2], ['Bok 2', 2]]);
    expect(wierszePretow(zDrugaWarstwa, null, 0.5).map((w) => w.nazwa)).toEqual(['Dół', 'Góra']);
  });
  it('składa wypadkową tylko z prętów rozciąganych', () => {
    const w = (sila: number, y: number) => ({ sila, y }) as Wiersz;
    expect(silaRozciagania([w(300, 40), w(100, 80), w(-50, 460)])).toEqual({ sila: 400, y: 50 });
    expect(silaRozciagania([w(-10, 40)])).toBeNull();
  });
});

describe('układ rysunku', () => {
  it('zachowuje proporcje przekroju i mieści kolumny w panelu', () => {
    for (const szerokosc of [276, 308, 358]) {
      for (const p of [{ ksztalt: 'prostokat', b: 300, h: 500 }, { ksztalt: 'prostokat', b: 600, h: 300 }] as const) {
        const u = utworzUklad(p, szerokosc);
        // Dodatnie z leży po lewej, tak jak na powierzchni cięcia bryły.
        expect((u.z(-p.b / 2) - u.z(p.b / 2)) / (u.y(0) - u.y(p.h))).toBeCloseTo(p.b / p.h, 9);
        const granice = [u.przekroj, u.epsilon, u.sigma, u.tau, u.sily].flatMap((k) => [k.od, k.do]);
        expect(granice).toEqual(granice.toSorted((a, b) => a - b));
        expect(granice.at(-1)).toBeCloseTo(szerokosc, 6);
      }
    }
  });
  it('urywa tylko półkę, która się nie mieści, a środnik zostawia w skali', () => {
    const teowy = (bf: number) => ({ ksztalt: 'teowy', bw: 300, h: 500, bf, hf: 120, polka: 'gora' }) as const;
    const szeroki = utworzUklad(teowy(1200), 308);
    expect(szeroki.urwana).toBe(true);
    expect((2 * szeroki.polSrodnika) / (szeroki.dol - szeroki.gora)).toBeCloseTo(0.6, 9);
    expect(utworzUklad(teowy(320), 308).urwana).toBe(false);
    // Dolna półka teowego odwróconego nie jest stropem, więc widać ją całą, choćby była szeroka.
    expect(utworzUklad({ ...teowy(1200), polka: 'dol' }, 308).urwana).toBe(false);
    // Linia łamana dokłada po cztery punkty na każdym końcu półki.
    const punkty = (bf: number) => obrysBetonu(teowy(bf), utworzUklad(teowy(bf), 308)).match(/[ML]/g)!.length;
    expect(punkty(1200) - punkty(320)).toBe(8);
  });
  it.each(KSZTALTY.filter((id) => !id.startsWith('teowy')))('%s: rysunek zajmuje tyle, ile beton w skali, z pustym otworem', (id) => {
    const p = PRZEKROJE_DOMYSLNE[id];
    const u = utworzUklad(p, 308);
    const petle = obrysBetonu(p, u).split('M').slice(1);
    expect(petle).toHaveLength(id === 'skrzynkowy' ? 2 : 1);
    if (id === 'prostokat') return;
    const pole = petle.reduce((s, petla) => {
      const q = petla.replace('Z', '').split('L').map((w) => w.split(' ').map(Number) as [number, number]);
      return s + q.reduce((a, [x, y], i) => a + (x * q[(i + 1) % q.length]![1] - q[(i + 1) % q.length]![0] * y) / 2, 0);
    }, 0);
    expect(Math.abs(pole) / u.skala ** 2 / geometriaPrzekroju(p).A).toBeCloseTo(1, 2);
    expect(u.z(geometriaPrzekroju(p).szerokoscCalkowita.do)).toBeGreaterThanOrEqual(u.przekroj.od);
    expect(u.z(geometriaPrzekroju(p).szerokoscCalkowita.od)).toBeLessThanOrEqual(u.przekroj.do);
  });
  it('rysuje osobno stronę ściskaną i rozciąganą', () => {
    const p = { ksztalt: 'prostokat', b: 300, h: 500 } as const;
    const u = utworzUklad(p, 308);
    const punkty = [{ y: 0, v: 2 }, { y: 250, v: 0 }, { y: 500, v: -1 }];
    expect(poleWykresu(punkty, u, 100, 10, 1)).toMatch(/^M100 .*L120 .*L100 /);
    expect(poleWykresu(punkty, u, 100, 10, -1)).toContain('L90 ');
    expect(poleWykresu([{ y: 0, v: Number.NaN }, { y: 500, v: 0 }], u, 100, 10, 1)).toBe('');
  });
});
