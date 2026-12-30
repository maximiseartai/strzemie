/** Gotowe układy: stoją przy każdym ustawieniu suwaków i dają siły, które da się policzyć na kartce. */
import { describe, expect, it } from 'vitest';
import { GOTOWE, policzUklad, wartosciStartowe, zbudujGotowy, type IdGotowego, type ParametrUkladu, type RodzajKratownicy } from '../src/index.ts';
import { losowe, stoi } from './pomoc.ts';

const wszystkie = Object.keys(GOTOWE) as IdGotowego[];

it.each(wszystkie)('%s stoi przy wartościach startowych, skrajnych i losowych', (id) => {
  const parametry = GOTOWE[id].parametry as readonly ParametrUkladu[];
  const r = losowe(7);
  const ustaw = (f: (p: ParametrUkladu) => number | string) => Object.fromEntries(parametry.map((p) => [p.klucz, f(p)]));
  const proby = [
    wartosciStartowe(id), ustaw((p) => ('opcje' in p ? p.opcje.at(-1)!.wartosc : p.min)),
    ...Array.from({ length: 25 }, () => ustaw((p) => ('opcje' in p ? r.z(p.opcje).wartosc : p.min + (Math.min(p.max, p.min + 12 * p.krok) - p.min) * r.los()))),
  ];
  for (const w of proby) {
    const wynik = policzUklad(zbudujGotowy(id, w));
    expect(wynik.ok || wynik.uwagi[0]!.tresc, JSON.stringify(w)).toBe(true);
    if (wynik.ok) { expect(wynik.uwagi).toEqual([]); expect(wynik.niedokladnosc).toBeLessThan(1e-8); }
  }
});

describe('kratownice', () => {
  it.each(['pratt', 'howe', 'warren', 'trojkatna'] as RodzajKratownicy[])('%s jest statycznie wyznaczalna, a pas w środku ma siłę M/h', (rodzaj) => {
    for (const pola of [4, 5, 6, 9]) {
      const s = stoi(zbudujGotowy('kratownica', { rodzaj, pola, rozpietosc: 18, wysokosc: 2.5, sila: 20 }));
      expect(s.wynik.wyznaczalnosc.stopien).toBe(0);
      const { uklad } = s.wynik.model;
      const wezel = (id: string) => uklad.wezly.find((w) => w.id === id)!;
      const R = s.reakcja('1', 'y');
      // Moment od reakcji i sił na lewo od węzła, względem którego przecina się pas dolny.
      const moment = (x: number) => R * x - uklad.obciazenia.reduce((m, o) => (o.rodzaj === 'silaWezla' && wezel(o.wezel).x < x ? m + o.P * (x - wezel(o.wezel).x) : m), 0);
      // W pasach równoległych najmocniej pracuje pas naprzeciw węzła z największym momentem, a w dachowej pas dolny, z ramieniem w tym węźle.
      const [pasy, wezly] = rodzaj === 'trojkatna' ? ['D', uklad.wezly.filter((w) => w.y > 0)] as const : ['DG', uklad.wezly] as const;
      const naj = uklad.prety.filter((p) => pasy.includes(p.id[0]!)).reduce((m, p) => Math.max(m, Math.abs(s.od(p.id, 'N'))), 0);
      const M = Math.max(...wezly.map((w) => moment(w.x) / (rodzaj === 'trojkatna' ? w.y : 2.5)));
      expect(naj).toBeCloseTo(M, 6);
    }
  });
  it('w Pratta krzyżulce są rozciągane, a w Howe’a ściskane', () => {
    const krzyzulce = (rodzaj: string) => { const s = stoi(zbudujGotowy('kratownica', { rodzaj })); return s.wynik.model.uklad.prety.filter((p) => p.id.startsWith('K')).map((p) => s.od(p.id, 'N')); };
    expect(krzyzulce('pratt').every((N) => N > 0)).toBe(true);
    expect(krzyzulce('howe').every((N) => N < 0)).toBe(true);
  });
});

it('rama: suma reakcji równa się obciążeniom, a układ symetryczny ma symetryczne siły', () => {
  const s = stoi(zbudujGotowy('ramaPortalowa', { rozpietosc: 12, kalenica: 2, snieg: 6, wiatr: 0 }));
  expect(s.reakcja('A0', 'y')).toBeCloseTo(s.reakcja('B0', 'y'), 6);
  const beton = 25 * (2 * 5 * 0.3 * 0.5 + 2 * Math.hypot(6, 2) * 0.3 * 0.7);
  expect(s.reakcja('A0', 'y') + s.reakcja('B0', 'y')).toBeCloseTo(6 * 12 + beton, 6);
});

it('ruszt: belki leżące na sobie nie skręcają się, a zespolone tak', () => {
  const skrecanie = (skrzyzowania: string) => { const s = stoi(zbudujGotowy('ruszt', { skrzyzowania })); return Math.max(...s.wynik.model.uklad.prety.map((p) => Math.abs(s.od(p.id, 'T')))); };
  expect(skrecanie('oparte')).toBeLessThan(1e-9);
  expect(skrecanie('zespolone')).toBeGreaterThan(0.1);
});
