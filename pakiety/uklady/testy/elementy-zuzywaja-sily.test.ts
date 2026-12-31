import { describe, expect, expectTypeOf, it } from 'vitest';
import { ID_CIEZARU_WLASNEGO, nowyProjekt, SILY_ZEROWE, type MomentySlupa, type Wiez } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { ALFA_T_STALI, E_MPA, przekrojDwuteowy, type IdSprawdzeniaStali } from '@strzemie/stal';
import { OGRANICZENIA, nowaStopa, policzSlupUkladu, policzStopeUkladu, RACHUNKI_ELEMENTOW, ramaWKombinacjach, slupNaPodporach, STAL, zRelacja, zUklad, type ElementBelka, type ElementPretow, type ElementSlup, type ObciazenieUkladu, type PrzypadekUkladu, type SilaPreta, type Uklad, type WiezyWezla } from '../src/index.ts';
import { miejscePreta, silaW } from '../src/obwiednia.ts';
import { ZuzyteSily } from '../src/zuzycie-sil.ts';
import { losowe } from './pomoc.ts';

const L = 6;

const [ELEMENT, PRET, STALE, ZMIENNE, WIATR] = ['E', 'AB', ID_CIEZARU_WLASNEGO, 'Q', 'W'];

const SILY = ['N', 'V', 'M', 'T', 'Vbok', 'Mbok'] as const satisfies readonly SilaPreta[];

const przypadki: PrzypadekUkladu[] = [{ id: STALE, nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true }, { id: ZMIENNE, nazwa: 'Użytkowe', dzialanie: 'B' }, zRelacja({ id: WIATR, nazwa: 'Wiatr' }, 'wiatr', { dowolnie: true })];

const strop = (id: string, przypadek: string, q: number): ObciazenieUkladu => ({ id, przypadek, rodzaj: 'liniowe', prety: [PRET], x1: 0, x2: L, q1: q, q2: q });

function profil(nazwa: string): Uklad['przekroje'][number] {
  const { A, Iy, Iz, It, h, b } = wymagane(przekrojDwuteowy(nazwa) ?? undefined, `profil ${nazwa}`);

  return { id: nazwa, rodzaj: 'wlasny', nazwa, A: A / 100, I: Iy / 1e4, Ibok: Iz / 1e4, J: It / 1e4, h, b };
}

const wiezy = (przesuwna: boolean, trzymaSkrecanie: Wiez): WiezyWezla => ({ x: przesuwna ? 'wolny' : 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: trzymaSkrecanie, wokolY: 'wolny', wokolZ: 'wolny' });

const utwierdzenie = { x: 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: 'zablokowany', wokolY: 'zablokowany', wokolZ: 'zablokowany' } as const satisfies WiezyWezla;

type Ustawienie = 'plaska' | 'przestrzenna';

const belka = (ustawienie: Ustawienie): Uklad => zUklad.parse({
  rodzaj: 'uklad', wersja: 2, nazwa: 'Belka', ...(ustawienie === 'plaska' && { ruchy: [...OGRANICZENIA.plaski] }), materialy: [STAL], przekroje: [profil('IPE 400')],
  wezly: [{ id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: wiezy(false, 'zablokowany') } }, { id: 'B', x: L, y: 0, z: 0, podpora: { wiezy: wiezy(true, 'zablokowany') } }],
  prety: [{ id: PRET, od: 'A', do: 'B', przekroj: 'IPE 400', material: STAL.id }], przypadki, obciazenia: [strop('g', STALE, 10), strop('q', ZMIENNE, 7.5)],
  elementy: [{ id: ELEMENT, rodzaj: 'belkaStalowa', prety: [PRET], gatunek: 'S235', gornyPas: { trzyma: 'plyta' } }],
});

type Rodzaj = ElementPretow['rodzaj'];

type Zbrojony = Pick<ElementBelka, 'rodzaj' | 'zbrojenie'> | Pick<ElementSlup, 'rodzaj' | 'zbrojenie'>;

const RUCHY_USTAWIENIA = { plaska: { ruchy: [...OGRANICZENIA.plaski] }, przestrzenna: {} } as const;

const { srodowisko: { wiekObciazenia: _, ...srodowisko }, zbrojenie, materialy: { stalPodluzna, stalStrzemion }, parametry } = nowyProjekt();

const zelbetowy = (ustawienie: Ustawienie, [b, h]: readonly [number, number], poczatek: WiezyWezla, koniec: Pick<Uklad['wezly'][number], 'x' | 'y' | 'podpora'>, element: Zbrojony): Uklad => zUklad.parse({
  rodzaj: 'uklad', wersja: 2, nazwa: 'Żelbet', ...RUCHY_USTAWIENIA[ustawienie], materialy: [{ id: 'beton', rodzaj: 'beton', beton: 'C30/37', kruszywo: 16, ciezar: 25 }],
  przekroje: [{ id: 'p', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b, h } }], wezly: [{ id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: poczatek, szerokosc: 300 } }, { id: 'B', z: 0, ...koniec }],
  prety: [{ id: PRET, od: 'A', do: 'B', przekroj: 'p', material: 'beton' }], przypadki, obciazenia: [strop('g', STALE, 10), strop('q', ZMIENNE, 7.5)], elementy: [{ id: ELEMENT, prety: [PRET], srodowisko, parametry, stalPodluzna, stalStrzemion, ...element }],
});

const PRZYKLAD: Record<Rodzaj, (ustawienie: Ustawienie) => Uklad> = {
  belkaStalowa: belka,
  belka: (ustawienie) => zelbetowy(ustawienie, [300, 500], wiezy(false, 'zablokowany'), { x: L, y: 0, podpora: { wiezy: wiezy(true, 'zablokowany'), szerokosc: 300 } }, { rodzaj: 'belka', zbrojenie: { ...zbrojenie, prety: zbrojenie.prety.map((p) => ({ ...p, odX: 0, doX: L })), strzemiona: zbrojenie.strzemiona.slice(0, 1).map((s) => ({ ...s, odX: 0, doX: L })) } }),
  slup: (ustawienie) => {
    const [gotowy] = slupNaPodporach({ wysokosc: L, przekroj: { ksztalt: 'prostokat', b: 400, h: 500 }, dol: 'przegub', gora: 'przegub', sily: [{ nazwa: 'N', N: 500 }] }).elementy ?? [];

    if (gotowy?.rodzaj !== 'slup') throw new Error('Gotowy słup nie jest słupem.');

    return zelbetowy(ustawienie, [400, 500], { ...wiezy(false, 'wolny'), wokolY: 'zablokowany' }, { x: 0, y: L, podpora: { wiezy: { ...wiezy(false, 'wolny'), y: 'wolny' } } }, { rodzaj: 'slup', zbrojenie: gotowy.zbrojenie });
  },
};

const RODZAJE = ['belka', 'slup', 'belkaStalowa'] as const satisfies readonly Rodzaj[];

const ILE_LOSOWYCH = { belka: 100, slup: 200, belkaStalowa: 300 } as const satisfies Record<Rodzaj, number>;

const USTAWIENIA: readonly Ustawienie[] = ['plaska', 'przestrzenna'];

const kazdy = RODZAJE.flatMap((rodzaj) => USTAWIENIA.map((ustawienie) => [rodzaj, ustawienie] as const));

const zObciazeniem = (u: Uklad, ...o: readonly object[]): Uklad => zUklad.parse({ ...u, obciazenia: [...u.obciazenia, ...o] });

const wNastepnym = { id: 'n', przypadek: ZMIENNE } as const;

function najwieksze(u: Uklad): Record<SilaPreta, number> {
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error(r.uwagi.map((q) => q.tresc).join(' '));
  const miejsca = Array.from({ length: 41 }, (__, i) => miejscePreta(r, 0, (L * i) / 40));
  const naj = (sila: SilaPreta): number => Math.max(...r.rama.stany.flatMap((stan) => miejsca.map((m) => Math.abs(silaW(r, sila, m)(stan)))));

  return { N: naj('N'), V: naj('V'), M: naj('M'), T: naj('T'), Vbok: naj('Vbok'), Mbok: naj('Mbok') };
}

const policz = (rodzaj: Rodzaj, u: Uklad) => RACHUNKI_ELEMENTOW[rodzaj](u, ELEMENT);

const odcisk = (w: ReturnType<typeof policz>): string => (w.ok ? [...w.sprawdzenia.map((s) => `${s.id} ${s.wytezenie}`), ...w.sily.pominiete.map((q) => `pominięte: ${q.tresc}`)].join() : `odmowa: ${w.uwagi.map((q) => q.tresc).join(' ')}`);

const IPE_400 = wymagane(przekrojDwuteowy('IPE 400') ?? undefined, 'IPE 400');

const WLASNY = (IPE_400.A / 1e6) * 78.5;

const zRownego = (q: number): number => (Math.abs(q) * L ** 2) / 8;

const TYLKO_W_PRZESTRZENI = true;

interface Policzone {
  co: string;
  sprawdzenie: IdSprawdzeniaStali;
  wartosc: number;
  tylkoWPrzestrzeni: boolean;
  obciazenia: readonly object[];
}

const policzone = (co: string, [sprawdzenie, wartosc]: readonly [IdSprawdzeniaStali, number], obciazenia: readonly object[], tylkoWPrzestrzeni = false): Policzone => ({ co, sprawdzenie, wartosc, obciazenia, tylkoWPrzestrzeni });

const POLICZONE = [
  policzone('rozciąganie w osi', ['stal-sila', 1.5 * 3000], [{ ...wNastepnym, rodzaj: 'silaWezla', wezel: 'B', P: 3000, pochylenie: 90 }]),
  policzone('ściskanie w osi', ['stal-wyboczenie', 1.5 * 80], [{ ...wNastepnym, rodzaj: 'silaWezla', wezel: 'B', P: -80, pochylenie: 90 }]),
  policzone('siła wzdłuż w przęśle', ['stal-sila', 1.5 * 40], [{ ...wNastepnym, rodzaj: 'sila', prety: [PRET], x: 3, P: 40, pochylenie: 90 }]),
  policzone('zginanie w bok', ['stal-zginanie-bok', zRownego(1.5 * 100)], [{ ...wNastepnym, rodzaj: 'liniowe', prety: [PRET], x1: 0, x2: L, q1: 100, q2: 100, kat: 90 }], TYLKO_W_PRZESTRZENI),
  policzone('siła w bok przy podporze', ['stal-scinanie-bok', 1.5 * 100 * (L / 2)], [{ ...wNastepnym, rodzaj: 'liniowe', prety: [PRET], x1: 0, x2: L, q1: 100, q2: 100, kat: 90 }], TYLKO_W_PRZESTRZENI),
  policzone('dół cieplejszy niż góra', ['stal-ugiecie', (1000 * ALFA_T_STALI * 60 * L ** 2) / (8 * 0.4) + (5e12 * (17.5 + WLASNY) * L ** 4) / (384 * E_MPA * IPE_400.Iy)], [{ ...wNastepnym, rodzaj: 'temperatura', prety: [PRET], sredni: 0, roznica: -60 }]),
  policzone('trzy siły, które znoszą się poza swoim odcinkiem', ['stal-zginanie', 1.5 * 600 * 0.6 - ((10 + WLASNY + 1.5 * 7.5) * 4.2 * 1.8) / 2], [{ ...wNastepnym, rodzaj: 'sila', prety: [PRET], x: 3.6, P: 600 }, { ...wNastepnym, id: 'n2', rodzaj: 'sila', prety: [PRET], x: 4.2, P: -1200 }, { ...wNastepnym, id: 'n3', rodzaj: 'sila', prety: [PRET], x: 4.8, P: 600 }]),
  policzone('ssanie większe niż ciężar', ['stal-zginanie', zRownego(1.5 * 60 - 10 - WLASNY)], [strop('n', WIATR, -60)]),
];

const skrajneMomenty = ({ poczatek, koniec, miedzy }: MomentySlupa): number[] => [poczatek, koniec, miedzy?.min ?? 0, miedzy?.max ?? 0].map(Math.abs);

describe.each(kazdy)('%s, %s: każda siła jest policzona albo wynik mówi, której nie policzono', (rodzaj, ustawienie) => {
  const u = PRZYKLAD[rodzaj](ustawienie);

  it('zwykły przykład się liczy, a wynik ma siły, które przeszły przez bramkę', () => {
    const w = policz(rodzaj, u);

    expect(w.ok && w.sily).toBeInstanceOf(ZuzyteSily);
  });

  it.each(rodzaj === 'belkaStalowa' ? POLICZONE.filter((p) => ustawienie === 'przestrzenna' || !p.tylkoWPrzestrzeni) : [])('$co: skutek jak z ręcznego rachunku', ({ sprawdzenie, wartosc, obciazenia }) => {
    const w = policz(rodzaj, zObciazeniem(u, ...obciazenia));
    const s = w.ok ? w.sprawdzenia.find((q) => q.id === sprawdzenie) : undefined;

    expect(wymagane(s, odcisk(w)).wartosc / wartosc).toBeCloseTo(1, 2);
  });

  it('losowa siła albo moment zmienia wynik albo daje odmowę', () => {
    const r = losowe(ustawienie === 'plaska' ? 11 : 12);
    const bez = odcisk(policz(rodzaj, u));
    const sily = najwieksze(u);
    let ile = 0;

    for (let i = 0; i < ILE_LOSOWYCH[rodzaj]; i++) {
      const naPrecie = { ...wNastepnym, prety: [PRET], x: r.miedzy(0.05, L - 0.05) };
      const kierunek = { kat: r.z([0, 90, 180, r.miedzy(-180, 180)]), pochylenie: r.z([0, 0, 90, r.miedzy(-90, 90)]) };
      const ileKN = r.z([-1, 1]) * 10 ** r.miedzy(-1, 6);
      const [x1, x2] = [r.miedzy(0, 2.9), r.miedzy(3, L)];

      const dolozone = r.z<object>([
        { ...naPrecie, rodzaj: 'sila', P: ileKN, mimosrod: r.z([0, 150]), ...kierunek }, { ...naPrecie, rodzaj: 'moment', M: ileKN, ...kierunek }, { ...naPrecie, rodzaj: 'skrecajacy', T: ileKN },
        { ...wNastepnym, prety: [PRET], rodzaj: 'liniowe', x1, x2, q1: ileKN, q2: r.z([ileKN, 0]), mimosrod: r.z([0, 80]), ...kierunek }, { ...wNastepnym, prety: [PRET], rodzaj: 'skrecajace_liniowe', x1, x2, t1: ileKN, t2: ileKN },
        { ...wNastepnym, rodzaj: 'silaWezla', wezel: r.z(['A', 'B']), P: ileKN, ...kierunek }, { ...wNastepnym, rodzaj: 'momentWezla', wezel: r.z(['A', 'B']), M: ileKN, ...kierunek },
      ]);

      const po = zObciazeniem(u, dolozone);
      const rama = ramaWKombinacjach(po);

      if (!rama.ok) continue;
      const teraz = najwieksze(po);
      const cosDoszlo = rama.rama.obciazenia.pominiete.length > 0 || SILY.some((s) => Math.abs(teraz[s] - sily[s]) > 1e-4 * (1 + sily[s]));

      if (!cosDoszlo) continue;
      ile++;
      const w = policz(rodzaj, po);
      expect(odcisk(w), JSON.stringify(dolozone)).not.toBe(bez);

      if (rodzaj === 'belkaStalowa' && rama.rama.obciazenia.pominiete.length === 0) expect(w.ok && w.sprawdzenia.every((q) => Number.isFinite(q.wytezenie)), `${JSON.stringify(dolozone)}: ${odcisk(w)}`).toBe(true);
    }

    expect(ile).toBeGreaterThan(ILE_LOSOWYCH[rodzaj] / 2);
  });
});

it('każda z sześciu sił dojeżdża z ramy do słupa osobno, więc żadna nie chowa się za drugą', () => {
  const [wBok, ukosnie] = [{ kat: 90 }, { kat: 35 }];

  const u = zObciazeniem(PRZYKLAD.slup('przestrzenna'), { ...wNastepnym, rodzaj: 'silaWezla', wezel: 'B', P: 400 }, { ...wNastepnym, id: 'n2', rodzaj: 'sila', prety: [PRET], x: 2, P: 60, ...wBok, wzgledem: 'preta' },
    { ...wNastepnym, id: 'n3', rodzaj: 'liniowe', prety: [PRET], x1: 1, x2: 5, q1: 9, q2: 4, ...ukosnie, wzgledem: 'preta' }, { ...wNastepnym, id: 'n4', rodzaj: 'skrecajacy', prety: [PRET], x: 4, T: 12 });

  const w = policzSlupUkladu(u, ELEMENT);
  const r = ramaWKombinacjach(u);

  if (!w.ok || !r.ok) throw new Error('Słup się nie liczy.');
  const widziane = new Set<SilaPreta>();
  const miejsca = Array.from({ length: 601 }, (__, i) => miejscePreta(r, 0, (L * i) / 600));

  for (const [nr, z] of w.dane.zestawy.entries()) {
    const wykres = (sila: SilaPreta): number[] => miejsca.map((m) => r.rama.stany.reduce((suma, stan, k) => suma + (w.mnozniki[nr]?.[k] ?? 0) * silaW(r, sila, m)(stan), 0));
    const najwieksza = (sila: SilaPreta): number => Math.max(...wykres(sila).map(Math.abs));
    const zeSlupa: Record<SilaPreta, number> = { N: z.N, T: z.T, V: z.V?.pion ?? 0, Vbok: z.V?.bok ?? 0, M: Math.max(...skrajneMomenty(z.pion)), Mbok: Math.max(...skrajneMomenty(z.bok)) };

    for (const sila of SILY) {
      const zRamy = najwieksza(sila);

      if (zRamy > 1) widziane.add(sila);
      expect(Math.abs(zeSlupa[sila] - zRamy), `${z.nazwa}, ${sila}`).toBeLessThan(0.01 * Math.max(1, zRamy));
    }
  }

  expect([...widziane].toSorted()).toEqual(SILY.toSorted());
});

const wytezenia = (u: Uklad): number[] => {
  const w = policzStopeUkladu(u, 'S');

  if (!w.ok) throw new Error(w.uwagi.map((q) => q.tresc).join(' '));

  return w.wynik.sprawdzenia.map((s) => s.wytezenie);
};

const zeSwobodnaGora = (u: Uklad): Uklad => ({ ...u, wezly: u.wezly.map(({ podpora, ...w }) => (w.id === 'B' || !podpora ? w : { ...w, podpora })) });

describe('stopa pod słupem', () => {
  const [stopa] = nowaStopa({
    slup: { ksztalt: 'prostokat', L: 500, B: 400 }, grunt: { rodzaj: 'parametry', ciezar: 19, fi: 28, c: 0 }, sily: [{ id: 'z', nazwa: 'Z', sytuacja: 'trwala', sily: { rodzaj: 'obliczeniowe', razem: SILY_ZEROWE } }],
    stopa: { rodzaj: 'stopa', stopnie: [{ L: 2.4, B: 2, h: 0.6 }], przesuniecie: { L: 0, B: 0 }, glebokosc: 1.2, zasypka: 18, zbrojenie: { otulina: 50, dolem: 'L', L: { liczba: 12, srednica: 16 }, B: { liczba: 12, srednica: 16 } } },
  }).elementy ?? [];

  const { sily: __, ...zRamy } = stopa?.rodzaj === 'stopa' ? stopa : (() => { throw new Error('Gotowa stopa nie jest stopą.'); })();

  const zeStopa = (ustawienie: Ustawienie, ...o: readonly object[]): Uklad => {
    const u = zObciazeniem(PRZYKLAD.slup(ustawienie), ...o);

    return zUklad.parse({ ...u, wezly: u.wezly.map((w) => (w.id === 'A' ? { ...w, podpora: { wiezy: utwierdzenie } } : w)), elementy: [...(u.elementy ?? []), { ...zRamy, id: 'S', wezel: 'A' }] });
  };

  it('dostaje z ramy moment, który obraca ją w poziomie, i liczy go w przesuwie', () => {
    const w = policzStopeUkladu(zeStopa('przestrzenna', { ...wNastepnym, rodzaj: 'silaWezla', wezel: 'B', P: 300 }, { ...wNastepnym, id: 'n2', rodzaj: 'skrecajacy', prety: [PRET], x: 4, T: 20 }), 'S');

    if (!w.ok) throw new Error(w.uwagi.map((q) => q.tresc).join(' '));
    expect(Math.max(...w.wynik.kombinacje.map((k) => k.obliczeniowe.skrecanie?.T ?? 0))).toBeCloseTo(30, 6);
    expect(w.wynik.sprawdzenia.find((s) => s.id === 'przesuwStopy')?.wytezenie).toBeGreaterThan(0);
  });

  const wBokUGory = { ...wNastepnym, rodzaj: 'silaWezla', wezel: 'B', P: 500, kat: 90 };

  it('w ramie płaskiej siła w bok w podpartej górze słupa idzie w tamtą podporę, a stopa ma tyle, co bez niej', () => {
    const [bez, z] = [wytezenia(zeStopa('plaska')), wytezenia(zeStopa('plaska', wBokUGory))];

    expect(Math.max(...z.map((v, i) => Math.abs(v - (bez[i] ?? NaN))))).toBeLessThan(1e-9);
  });

  it('w ramie płaskiej siła w bok w swobodnej górze słupa dochodzi do stopy i ją przewraca, zamiast zniknąć', () => {
    expect(Math.max(...wytezenia(zeSwobodnaGora(zeStopa('plaska'))))).toBeLessThan(1);
    expect(Math.max(...wytezenia(zeSwobodnaGora(zeStopa('plaska', wBokUGory))))).toBeGreaterThan(1);
  });
});

describe('typ pilnuje, żeby nikt nie ominął bramki', () => {
  it('wyniku „ok” nie da się złożyć bez sił z bramki', () => {
    expectTypeOf<{ wynik: { N: null; V: null; M: null; T: null; Vbok: null; Mbok: null } }>().not.toExtend<ZuzyteSily>();
    expectTypeOf<Extract<ReturnType<typeof policz>, { ok: true }>['sily']>().toExtend<ZuzyteSily>();
  });
});

const zGranica = (ugiecieGraniczne: number) => () => {
  const u = belka('plaska');

  return zUklad.parse({ ...u, elementy: u.elementy?.map((e) => ({ ...e, ugiecieGraniczne })) });
};

describe('granica ugięcia', () => {
  it('spoza przedziału z ekranu nie da się zapisać, więc ani plik, ani agent nie zrobi z niej „spełnione”', () => {
    for (const zla of [0, 1, 99, 1001, 1e9]) expect(zGranica(zla), String(zla)).toThrow('od L/100 do L/1000');

    for (const dobra of [100, 250, 1000]) expect(zGranica(dobra), String(dobra)).not.toThrow();
  });
});
