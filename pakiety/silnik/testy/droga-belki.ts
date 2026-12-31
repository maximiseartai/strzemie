import { expect } from 'vitest';
import { droga, Liczba, nowyProjekt, type Obciazenie, type Projekt } from '../src/index.ts';
import { liniowe, losowe, przegubowe, sila } from './pomoc.ts';
import { policzTex } from './policz-tex.ts';
import { miejsceZginania, sladZginania, type SladZginania } from './slad-zginania.ts';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from './sprawdz-droge.ts';

export function losowaBelka(ziarno: number): Projekt {
  const { miedzy, z } = losowe(ziarno * 104_729);
  const wzor = nowyProjekt();
  const [b, h] = [miedzy(250, 400), miedzy(450, 800)];
  const przesla = z([[miedzy(4, 8)], [miedzy(4, 7), miedzy(4, 7)], [miedzy(4, 6), miedzy(5, 7), miedzy(4, 6)]]);
  const wspornik = z([0, 0, miedzy(1, 2)]);
  const osie = [0, ...przesla.map((_, i) => przesla.slice(0, i + 1).reduce((suma, l) => suma + l, 0))];
  const L = przesla.reduce((suma, l) => suma + l, wspornik);
  const kategoria = z(['B', 'E', 'snieg'] as const);
  const wMiejscu = (id: string, dzialanie: Obciazenie['dzialanie'], P: number): Obciazenie => sila(id, dzialanie, miedzy(0.15, 0.85) * L, P);

  return {
    ...wzor, ciezarWlasny: z([true, false]), przekroj: z([{ ksztalt: 'prostokat' as const, b, h }, { ksztalt: 'teowy' as const, bw: b, h, bf: b * miedzy(2, 9), hf: miedzy(90, 150), polka: 'gora' as const }]),
    belka: { dlugosc: L, podpory: przegubowe(osie, z([{}, { zespolona: true }])) },
    obciazenia: [liniowe('g', 'G', miedzy(5, 25), 0, L), liniowe('q', kategoria, miedzy(5, 25), 0, L), wMiejscu('P', 'G', miedzy(20, 120)), wMiejscu('Q', z([kategoria, 'wiatr'] as const), miedzy(20, 120))],
    zbrojenie: {
      ...wzor.zbrojenie, strzemiona: [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }],
      prety: [...(['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 3, srednica: 20, odX: 0, doX: L })), ...z([[], [{ id: 'krotkie', polozenie: 'dol' as const, warstwa: 2, liczba: 2, srednica: 20, odX: 0.3 * L, doX: 0.55 * L }]])],
    },
  };
}

export function krokiBelki(projekt: Projekt): SladZginania['kroki'] {
  const slad = sladZginania(projekt);

  if (!slad) throw new Error('Tej belki nie da się policzyć.');

  return slad.kroki;
}

export function obraz(projekt: Projekt): Obraz | null {
  const slad = sladZginania(projekt);
  const miejsce = slad && miejsceZginania(slad);

  return miejsce ? { liczby: wszystkieZDrogi(slad.kroki.map(Liczba.zKroku)), miejsce } : null;
}

export const [W_OSI, W_LICU, NAD_PODPORA] = [String.raw`M_{\text{oś}}`, String.raw`M_{\text{lico}}`, String.raw`M_{\text{podp}}`] as const;

export function szerokiSlup(): Projekt {
  const p = losowaBelka(2);

  return {
    ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((s, i) => (i === 1 ? { ...s, szerokosc: 1200, zespolona: true } : s)) },
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, ...(g.polozenie === 'gora' ? { liczba: 2, srednica: 10 } : { liczba: 6, srednica: 25 }) })) },
  };
}

export function zDodatkowymiPretami(projekt: Projekt): Projekt {
  const { belka: { dlugosc: L }, zbrojenie } = projekt;
  const dodatkowe = { id: 'dodatkowe', polozenie: 'dol' as const, warstwa: 2, liczba: 3, srednica: 20, odX: 0.35 * L, doX: 0.62 * L };

  return { ...projekt, zbrojenie: { ...zbrojenie, prety: [...zbrojenie.prety.flatMap((g) => (g.id === 'krotkie' ? [] : [g.id === 'dol' ? { ...g, liczba: 2 } : g])), dodatkowe] } };
}

const DO_POLICZENIA: ReadonlySet<string> = new Set([W_OSI, W_LICU, NAD_PODPORA, 'M_{Ed}', 'f_{cd}', 'f_{yd}', 'b_{eff}', 'A_{s1}', 'd', 'F_{s1}', 'z', 'M_{Rd}', String.raw`\frac{M_{Ed}}{M_{Rd}}`]);

const ZAOKRAGLENIA = 0.005;

export const [g, q] = [10, 8];

export const w = 1.35 * g + 1.5 * q;

export function rownomiernie(dlugosc: number, podpory: Projekt['belka']['podpory'], dalsze: readonly Obciazenie[] = []): Projekt {
  const wzor = nowyProjekt();

  return {
    ...wzor, ciezarWlasny: false, parametry: { ...wzor.parametry, kombinacja: '6.10' }, belka: { dlugosc, podpory }, obciazenia: [liniowe('g', 'G', g, 0, dlugosc), liniowe('q', 'B', q, 0, dlugosc), ...dalsze],
    zbrojenie: { ...wzor.zbrojenie, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: polozenie === 'dol' ? 6 : 2, srednica: 16, odX: 0, doX: dlugosc })) },
  };
}

export function krok(projekt: Projekt, symbol: string): SladZginania['kroki'][number] {
  const jest = krokiBelki(projekt).find((k) => k.symbol === symbol);

  if (!jest) throw new Error(`W śladzie nie ma kroku ${symbol}.`);

  return jest;
}

export function symboleDrogi(projekt: Projekt): readonly string[] {
  const naDrodze = new Set(droga(Liczba.zKroku(krok(projekt, 'M_{Ed}'))).liczby.map((l) => l.krok?.symbol));

  return [W_OSI, W_LICU, NAD_PODPORA, 'M_{Ed}'].filter((symbol) => naDrodze.has(symbol));
}

export function swieciTylkoToCoZmienia(projekt: Projekt, maByc: readonly string[]): void {
  const { par, urwane, zapomniane, naDarmo } = sprawdzDroge(projekt, obraz);
  const nazwy = [...(obraz(projekt)?.liczby.keys() ?? [])];

  expect({ zapomniane, naDarmo }).toEqual({ zapomniane: [], naDarmo: [] });
  expect(urwane).toEqual([]);
  expect(maByc.filter((nazwa) => !nazwy.some((n) => n.startsWith(nazwa)))).toEqual([]);
  expect(par).toBeGreaterThan(500);
}

export function tekstDajeWynik(projekt: Projekt): void {
  const policzalne = krokiBelki(projekt).filter((k) => DO_POLICZENIA.has(k.symbol));

  expect(policzalne.map((k) => k.symbol)).toEqual(expect.arrayContaining(['M_{Ed}', 'F_{s1}', 'z', 'M_{Rd}']));

  for (const { symbol, podstawienie, wynik } of policzalne) expect(Math.abs(policzTex(podstawienie) / wynik - 1), `${symbol} = ${podstawienie}`).toBeLessThan(ZAOKRAGLENIA);
}
