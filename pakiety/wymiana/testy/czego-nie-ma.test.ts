import type { Uwaga } from '@strzemie/silnik';
import { policzUklad, RUCHY, type ObciazenieUkladu, type PrzekrojUkladu, type PrzypadekUkladu, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { p, uklad, UTWIERDZENIE, w, type Skladniki } from '../../uklady/testy/pomoc.ts';
import { LOS_POLA, LOS_PRZYPADKU } from '../src/czego-nie-ma.ts';
import { silyUkladu, sprawdzSily, wczytajSaf, wczytajStr, zapiszSaf, zapiszStr } from '../src/index.ts';

type Oczekiwane = 'przechodzi' | RegExp;

interface Przypadek<T> {
  jest: T;
  saf: Oczekiwane;
  str: Oczekiwane;
}

const RYGIEL = { prety: ['BC'] };

const OBCIAZENIA = {
  sila: { jest: { ...RYGIEL, x: 2, P: 30 }, saf: 'przechodzi', str: 'przechodzi' },
  liniowe: { jest: { ...RYGIEL, x1: 1, x2: 5, q1: 12, q2: 4, pochylenie: 20 }, saf: 'przechodzi', str: 'przechodzi' },
  moment: { jest: { ...RYGIEL, x: 2, M: 15 }, saf: 'przechodzi', str: 'przechodzi' },
  skrecajacy: { jest: { ...RYGIEL, x: 2, T: 7 }, saf: 'przechodzi', str: 'przechodzi' },
  skrecajace_liniowe: { jest: { ...RYGIEL, x1: 0, x2: 6, t1: 3, t2: 3 }, saf: 'przechodzi', str: /^Rozłożonego momentu/ },
  pojazd: { jest: { ...RYGIEL, x: 1, przejazd: false, osie: [{ dx: 0, P: 20 }, { dx: 2, P: 30 }] }, saf: 'przechodzi', str: 'przechodzi' },
  temperatura: { jest: { ...RYGIEL, rownomierna: 20, roznica: 15 }, saf: 'przechodzi', str: /^temperatura$/ },
  silaWezla: { jest: { wezel: 'B', P: 9, pochylenie: 90 }, saf: 'przechodzi', str: 'przechodzi' },
  momentWezla: { jest: { wezel: 'B', M: 9 }, saf: 'przechodzi', str: 'przechodzi' },
  osiadanie: { jest: { wezel: 'A', ruch: { y: -10 } }, saf: 'przechodzi', str: /^osiadanie$/ },
} satisfies { [R in ObciazenieUkladu['rodzaj']]: Przypadek<Omit<Extract<ObciazenieUkladu, { rodzaj: R }>, 'id' | 'przypadek' | 'rodzaj'>> };

const PRZEKROJE = {
  ksztalt: { jest: { ksztalt: { ksztalt: 'teowy', bw: 250, h: 500, bf: 900, hf: 120, polka: 'gora' } }, saf: 'przechodzi', str: /^Beton jest w pliku bez kształtu/ },
  kolo: { jest: { srednica: 400 }, saf: /^Przekrój jest w pliku zastępczym/, str: /^Beton jest w pliku bez kształtu/ },
  wlasny: { jest: { A: 80, I: 9000, Ibok: 700, J: 60 }, saf: /^Przekrój jest w pliku zastępczym/, str: /^Przekrój jest w pliku zastępczy/ },
  sztywnosc: { jest: { EI: 40_000, EIbok: 9000, EA: 2e6, GJ: 5000 }, saf: /^Przekrój jest w pliku zastępczym/, str: /^Przekrój jest w pliku zastępczy/ },
} satisfies { [R in PrzekrojUkladu['rodzaj']]: Przypadek<Omit<Extract<PrzekrojUkladu, { rodzaj: R }>, 'id' | 'rodzaj'>> };

const wPrzestrzeni = (s: Skladniki): Uklad => uklad({ ...s, reszta: { ruchy: [...RUCHY] } });

const rama = (zmiana: Partial<Uklad> = {}): Uklad => ({
  ...wPrzestrzeni({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 5), w('D', 6, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: 'C', P: 5, pochylenie: 90 }],
  }), ...zmiana,
});

function zObciazeniem(rodzaj: ObciazenieUkladu['rodzaj']): Uklad {
  const u = rama();

  return { ...u, obciazenia: [{ id: 'q', przypadek: u.przypadki[0]!.id, rodzaj, ...OBCIAZENIA[rodzaj].jest } as ObciazenieUkladu] };
}

function zPrzekrojem(rodzaj: PrzekrojUkladu['rodzaj']): Uklad {
  const u = rama();
  const material = rodzaj === 'wlasny' ? { id: 'aluminium', rodzaj: 'wlasny' as const, E: 70_000, G: 27_000, ciezar: 27 } : { id: 'zelbet', rodzaj: 'beton' as const, beton: 'C30/37' as const, kruszywo: 16, ciezar: 25 };

  return {
    ...u, materialy: [material], przekroje: [{ id: 'nowy', rodzaj, ...PRZEKROJE[rodzaj].jest } as PrzekrojUkladu],
    prety: u.prety.map((q) => ({ ...q, przekroj: 'nowy', ...(rodzaj !== 'sztywnosc' && { material: material.id }) })),
  };
}

const tresci = (uwagi: readonly Uwaga[]): string[] => uwagi.map((q) => q.tresc);

function najwieksza(u: Uklad, sily: ReturnType<typeof silyUkladu>): number {
  return Math.max(...sprawdzSily(u, sily)!.map((z) => (z.odwrotnyZnak ? Infinity : z.roznica)));
}

function silyTu(u: Uklad) {
  const wynik = policzUklad(u);

  if (!wynik.ok) throw new Error(tresci(wynik.uwagi).join(' '));

  return silyUkladu(wynik);
}

interface Przeniesione {
  roznica: number;
  zdania: string[];
}

async function przezSaf(u: Uklad): Promise<Przeniesione> {
  const zapis = await zapiszSaf(u);

  if (!zapis.ok) return { roznica: Infinity, zdania: tresci(zapis.uwagi) };
  const odczyt = await wczytajSaf(zapis.wartosc.bajty);

  return { roznica: odczyt.ok ? najwieksza(odczyt.wartosc.uklad, silyTu(u)) : Infinity, zdania: tresci(zapis.uwagi) };
}

function przezStr(u: Uklad): Przeniesione {
  const zapis = zapiszStr(u);

  if (!zapis.ok) return { roznica: Infinity, zdania: tresci(zapis.uwagi) };
  const { prety, przypadki, bajty, recznie } = zapis.wartosc;
  const odczyt = wczytajStr(bajty);
  const sily = silyTu(u).map((s) => ({ ...s, pret: String(prety.get(s.pret)), przypadek: String(przypadki.get(s.przypadek)) }));

  return { roznica: odczyt.ok ? najwieksza(odczyt.wartosc.uklad, sily) : Infinity, zdania: [...tresci(zapis.uwagi), ...recznie.map((r) => r.co)] };
}

const ZGODNE = 1e-6;

function sprawdz(oczekiwane: Oczekiwane, { roznica, zdania }: Przeniesione): void {
  if (oczekiwane === 'przechodzi') expect(roznica, zdania.join(' ')).toBeLessThan(ZGODNE);
  else expect(zdania.filter((z) => oczekiwane.test(z))).toHaveLength(1);
}

describe('każda rzecz albo przechodzi z tymi samymi siłami, albo zapis mówi o niej zdaniem', () => {
  it.each(Object.keys(OBCIAZENIA) as (keyof typeof OBCIAZENIA)[])('obciążenie: %s', async (rodzaj) => {
    const u = zObciazeniem(rodzaj);

    sprawdz(OBCIAZENIA[rodzaj].saf, await przezSaf(u));
    sprawdz(OBCIAZENIA[rodzaj].str, przezStr(u));
  });

  it.each(Object.keys(PRZEKROJE) as (keyof typeof PRZEKROJE)[])('przekrój: %s, a siły i tak są te same', async (rodzaj) => {
    const u = zPrzekrojem(rodzaj);
    const [saf, str] = [await przezSaf(u), przezStr(u)];

    sprawdz(PRZEKROJE[rodzaj].saf, saf);
    sprawdz(PRZEKROJE[rodzaj].str, str);
    expect(saf.roznica).toBeLessThan(ZGODNE);
    expect(str.roznica).toBeLessThan(ZGODNE);
  });
});

const ELEMENT = { id: 'e' } as NonNullable<Uklad['elementy']>[number];

const ZOSTAJE_U_NAS = {
  laczniki: { laczniki: [{ id: 'l', a: 'A', b: 'D', wiezy: { y: 'zablokowany' } }] },
  scinanie: { scinanie: true },
  elementy: { elementy: [ELEMENT] },
  obwiednia: { obwiednia: {} },
  agent: { agent: [{ kto: 'Agent', kiedy: '2026-12-31T08:00:00Z', co: 'dodano pręt' }] },
  klimat: { klimat: {} as NonNullable<Uklad['klimat']> },
} satisfies { [K in keyof typeof LOS_POLA]?: Partial<Uklad> };

const zPrzypadkami = (zmiany: Partial<PrzypadekUkladu>): Uklad => {
  const u = rama();

  return { ...u, przypadki: [u.przypadki[0]!, ...['S1', 'S2'].map((id) => ({ id, nazwa: id, dzialanie: 'A', ...zmiany }))] as Uklad['przypadki'] };
};

const ZOSTAJE_W_PRZYPADKU = {
  dzialanie: zPrzypadkami({ dzialanie: 'E' }), obustronny: zPrzypadkami({ obustronny: true }), grupa: zPrzypadkami({ dzialanie: 'snieg', grupa: 'snieg' }),
} satisfies { [K in keyof typeof LOS_PRZYPADKU]?: Uklad };

const zeZdaniem = (losy: typeof LOS_POLA | typeof LOS_PRZYPADKU): string[] => Object.entries(losy).flatMap(([k, los]) => (los === 'przechodzi' || los === 'bezWplywu' ? [] : [k])).toSorted();

describe('spis rzeczy, które zostają u nas', () => {
  it('ma przykład na każde pole, które nie przechodzi, i żadnego na pozostałe', () => {
    expect(Object.keys(ZOSTAJE_U_NAS).toSorted()).toEqual(zeZdaniem(LOS_POLA));
    expect(Object.keys(ZOSTAJE_W_PRZYPADKU).toSorted()).toEqual(zeZdaniem(LOS_PRZYPADKU));
  });

  it.each([...Object.entries(ZOSTAJE_U_NAS).map(([k, zmiana]) => ({ k, los: LOS_POLA[k as 'klimat'], u: rama(zmiana) })), ...Object.entries(ZOSTAJE_W_PRZYPADKU).map(([k, u]) => ({ k, los: LOS_PRZYPADKU[k as 'grupa'], u }))])('$k: zdanie w chwili zapisu', async ({ los, u }) => {
    if (los === 'przechodzi' || los === 'bezWplywu') throw new Error('To pole przechodzi.');
    const zdania = { saf: (await przezSaf(u)).zdania, robot: przezStr(u).zdania };

    for (const program of ['saf', 'robot'] as const) {
      const tresc = los.tresc[program];

      if (tresc) expect(zdania[program].filter((z) => z.startsWith(tresc))).toHaveLength(1);
    }

    expect(tresci((await zapiszSaf(rama())).uwagi).filter((z) => Object.values(los.tresc).some((t) => z.startsWith(t)))).toEqual([]);
  });
});
