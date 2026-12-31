import { describe, expect, it } from 'vitest';
import { Liczba, nowyProjekt, type Obciazenie, type Projekt } from '../src/index.ts';
import { liniowe, losowe, przegubowe, sila } from './pomoc.ts';
import { policzTex } from './policz-tex.ts';
import { miejsceZginania, sladZginania, type SladZginania } from './slad-zginania.ts';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from './sprawdz-droge.ts';

function losowaBelka(ziarno: number): Projekt {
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

function krokiBelki(projekt: Projekt): SladZginania['kroki'] {
  const slad = sladZginania(projekt);

  if (!slad) throw new Error('Tej belki nie da się policzyć.');

  return slad.kroki;
}

function obraz(projekt: Projekt): Obraz | null {
  const slad = sladZginania(projekt);
  const miejsce = slad && miejsceZginania(slad);

  return miejsce ? { liczby: wszystkieZDrogi(slad.kroki.map(Liczba.zKroku)), miejsce } : null;
}

const NAD_PODPORA_BEZ_ZRODEL: ReadonlySet<string> = new Set(['oś', 'lico', 'podp'].map((gdzie) => String.raw`M_{\text{${gdzie}}}`));

function szerokiSlup(): Projekt {
  const p = losowaBelka(2);

  return {
    ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((s, i) => (i === 1 ? { ...s, szerokosc: 1200, zespolona: true } : s)) },
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, ...(g.polozenie === 'gora' ? { liczba: 2, srednica: 10 } : { liczba: 6, srednica: 25 }) })) },
  };
}

const PRZYPADKI: readonly (readonly [string, Projekt, readonly string[]])[] = [
  ['w przęśle', losowaBelka(17), ['Przekrój w przęśle']],
  ['pod siłą, z półką szerszą niż współpracująca', losowaBelka(29), ['Przekrój pod obciążeniem', 'b_{eff}']],
  ['w licu słupa', losowaBelka(2), ['Przekrój w lewym licu podpory B']],
  ['w licu szerokiego słupa, z 65% pełnego utwierdzenia', szerokiSlup(), ['Przekrój w prawym licu podpory B, przy pełnym utwierdzeniu']],
  ['nad podporą, z prętem zakotwionym w części', losowaBelka(39), ['Przekrój nad podporą B', 'Pole pręta zakotwionego']],
  ['między osią a licem podpory', losowaBelka(14), ['Przekrój między lewym licem a osią podpory B']],
];

const DO_POLICZENIA: ReadonlySet<string> = new Set(['M_{Ed}', 'f_{cd}', 'f_{yd}', 'b_{eff}', 'A_{s1}', 'd', 'F_{s1}', 'z', 'M_{Rd}', String.raw`\frac{M_{Ed}}{M_{Rd}}`]);

const ZAOKRAGLENIA = 0.005;

describe('droga zginania belki, od wykorzystania do danych', () => {
  it.each(PRZYPADKI)('moment %s: zmienia się dokładnie to, co świeci', (_, projekt, maByc) => {
    const { par, urwane, zapomniane, naDarmo } = sprawdzDroge(projekt, obraz);
    const nazwy = [...(obraz(projekt)?.liczby.keys() ?? [])];

    expect({ zapomniane, naDarmo }).toEqual({ zapomniane: [], naDarmo: [] });
    expect(urwane.filter((symbol) => !NAD_PODPORA_BEZ_ZRODEL.has(symbol))).toEqual([]);
    expect(maByc.filter((nazwa) => !nazwy.some((n) => n.startsWith(nazwa)))).toEqual([]);
    expect(par).toBeGreaterThan(500);
  });

  it.each(PRZYPADKI)('moment %s: podstawienie policzone z tekstu daje wynik kroku', (_, projekt) => {
    const policzalne = krokiBelki(projekt).filter((k) => DO_POLICZENIA.has(k.symbol));

    expect(policzalne.map((k) => k.symbol)).toEqual(expect.arrayContaining(['M_{Ed}', 'F_{s1}', 'z', 'M_{Rd}']));

    for (const { symbol, podstawienie, wynik } of policzalne) expect(Math.abs(policzTex(podstawienie) / wynik - 1), `${symbol} = ${podstawienie}`).toBeLessThan(ZAOKRAGLENIA);
  });

  it('rozkłada się na współczynniki i momenty charakterystyczne: belka swobodna, 1,35 · g·l²/8 + 1,5 · q·l²/8', () => {
    const wzor = nowyProjekt();
    const L = 6;
    const [g, q] = [10, 8];
    const projekt: Projekt = { ...wzor, ciezarWlasny: false, parametry: { ...wzor.parametry, kombinacja: '6.10' }, belka: { dlugosc: L, podpory: przegubowe([0, L]) }, obciazenia: [liniowe('g', 'G', g, 0, L), liniowe('q', 'B', q, 0, L)] };
    const MEd = krokiBelki(projekt).find((k) => k.symbol === 'M_{Ed}');

    expect(MEd?.wynik).toBeCloseTo(((1.35 * g + 1.5 * q) * L ** 2) / 8, 6);
    expect(MEd?.podstawienie).toBe(String.raw`1{,}35 \cdot 45{,}00 + 1{,}50 \cdot 36{,}00`);
    expect(MEd?.opis).toContain('Wypada w przęśle, w x = 3,00 m.');
  });
});
