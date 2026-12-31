import { describe, expect, it } from 'vitest';
import { Liczba, nowyProjekt, zbudujModel, type Model, type Obciazenie, type Projekt } from '../src/index.ts';
import { sladSprawdzenia } from '../src/sgn/index.ts';
import { przypadkiPodstawowe } from '../src/statyka/belka.ts';
import { obwiedniaSgn } from '../src/statyka/kombinacje.ts';
import { zmniejszNadPodporami } from '../src/statyka/moment-podporowy.ts';
import type { Krok } from '../src/wyniki.ts';
import { jakPracuje } from './jak-pracuje.ts';
import { liniowe, losowe, przegubowe, sila } from './pomoc.ts';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from './sprawdz-droge.ts';

function losowaBelka(ziarno: number): Projekt {
  const { miedzy, z } = losowe(ziarno * 104_729);
  const wzor = nowyProjekt();
  const [b, h] = [miedzy(250, 400), miedzy(450, 800)];
  const przesla = z([[miedzy(4, 8)], [miedzy(4, 7), miedzy(4, 7)], [miedzy(4, 6), miedzy(5, 7), miedzy(4, 6)]]);
  const wspornik = z([0, 0, miedzy(1, 2)]);
  const osie = [0, ...przesla.map((_, i) => przesla.slice(0, i + 1).reduce((suma, l) => suma + l, 0))];
  const L = osie.at(-1)! + wspornik;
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

interface SladZginania {
  readonly model: Model;
  readonly kroki: readonly Krok[];
}

function sladZginania(projekt: Projekt): SladZginania | null {
  if (!analizowalny(projekt)) return null;
  const model = zbudujModel(projekt);
  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) return null;

  return { model, kroki: sladSprawdzenia(model, zmniejszNadPodporami(model, przypadki.wartosc, obwiedniaSgn(model, przypadki.wartosc)), 'zginanie', przypadki.wartosc) };
}

const analizowalny = ({ belka: { dlugosc, podpory } }: Projekt): boolean => podpory.every((p) => p.x <= dlugosc);

const krok = ({ kroki }: SladZginania, symbol: string): Liczba => Liczba.zKroku(kroki.find((k) => k.symbol === symbol)!);

const moment = (projekt: Projekt): Liczba => krok(sladZginania(projekt)!, 'M_{Ed}');

function obraz(projekt: Projekt): Obraz | null {
  const slad = sladZginania(projekt);

  if (!slad) return null;
  const { model, kroki } = slad;
  const liczby = wszystkieZDrogi(kroki.map(Liczba.zKroku));
  const przekroje = [...liczby].filter(([nazwa]) => nazwa.startsWith('Przekrój'));

  if (przekroje.length !== 1) return null;
  const [[gdzie, { wartosc: x }]] = przekroje as [[string, Liczba]];
  const wPolu = /(?:w przęśle|na wsporniku)$/u.test(gdzie) ? ((x / projekt.belka.dlugosc) * 1e4).toFixed(0) : '';
  const strona = kroki.some((k) => k.symbol === 'A_{s1}' && k.opis.includes('(dół')) ? 'dol' : 'gora';
  const sekcja = model.sekcje.find((s) => s.odX <= x && x <= s.doX)!;

  return { liczby, miejsce: JSON.stringify([gdzie, wPolu, strona, jakPracuje(model, sekcja, strona), [...liczby.keys()].map((k) => k.replace(/ w x = .*$/u, '')).toSorted()]) };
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

describe('droga zginania belki, od wykorzystania do danych', () => {
  it.each(PRZYPADKI)('moment %s: zmienia się dokładnie to, co świeci', (_, projekt, maByc) => {
    const { par, urwane, zapomniane, naDarmo } = sprawdzDroge(projekt, obraz);
    const nazwy = [...obraz(projekt)!.liczby.keys()];

    expect({ zapomniane, naDarmo }).toEqual({ zapomniane: [], naDarmo: [] });
    expect(urwane.filter((symbol) => !NAD_PODPORA_BEZ_ZRODEL.has(symbol))).toEqual([]);
    expect(maByc.filter((nazwa) => !nazwy.some((n) => n.startsWith(nazwa)))).toEqual([]);
    expect(par).toBeGreaterThan(500);
  });

  it('rozkłada się na współczynniki i momenty charakterystyczne: belka swobodna, 1,35 · g·l²/8 + 1,5 · q·l²/8', () => {
    const wzor = nowyProjekt();
    const L = 6;
    const [g, q] = [10, 8];
    const projekt: Projekt = { ...wzor, ciezarWlasny: false, parametry: { ...wzor.parametry, kombinacja: '6.10' }, belka: { dlugosc: L, podpory: przegubowe([0, L]) }, obciazenia: [liniowe('g', 'G', g, 0, L), liniowe('q', 'B', q, 0, L)] };
    const MEd = moment(projekt);

    expect(MEd.wartosc).toBeCloseTo(((1.35 * g + 1.5 * q) * L ** 2) / 8, 6);
    expect(MEd.krok!.podstawienie).toBe(String.raw`1{,}35 \cdot 45{,}00 + 1{,}50 \cdot 36{,}00`);
    expect(MEd.krok!.opis).toContain('Wypada w przęśle, w x = 3,00 m.');
  });
});
