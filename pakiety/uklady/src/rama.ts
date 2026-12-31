/**
 * Cała rama w kombinacjach normy. Jedno miejsce, z którego biorą siły obwiednia, rygiel, słup i stopa, więc wykres, tabela i sprawdzenie
 * nie mogą się rozejść.
 *
 * Kombinacji nie wypisujemy, bo w zwykłej ramie studenta są ich tysiące. Każdy skutek (moment w miejscu x, reakcja) jest liniowy, więc
 * dla każdego z osobna najgorszy układ wybiera się wprost z listy skutków przypadków. Regułę zna `kombinacje.ts` silnika.
 */
import {
  KOMBINACYJNE, NA_DACHU_OSOBNO, najgorszyUkladStanu, PARAMETRY_PL, uzytkoweDachuOsobno, type Parametry, type ParametryKombinacji, type Przypadek, type StanKombinacji, type Sytuacja, type Uwaga, type WarunkiKombinacji,
} from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { ciagPreta } from './ciagi.ts';
import { przechylRamy, stanyPrzechylu, type Przechyl } from './imperfekcje.ts';
import { ostrzezenia } from './ostrzezenia.ts';
import { policzKonstrukcje } from './policz.ts';
import { maUstawienia, ustawieniaPojazdu, type UstawieniePojazdu } from './przejazd.ts';
import { zRelacja, type ObciazenieUkladu, type PrzypadekUkladu, type Uklad } from './schemat.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { zlozStany, type Policzony } from './wyniki.ts';

/** W którą stronę rama wyszła krzywo. */
export type Strona = 'prosta' | 'prawo' | 'lewo' | 'przod' | 'tyl';

const SLOWNIE: Record<Strona, string> = { prosta: 'rama prosta', prawo: 'przechył w prawo', lewo: 'przechył w lewo', przod: 'przechył do przodu', tyl: 'przechył do tyłu' };

/** Bez przechyłu jest jedna rama, więc nie ma czego dopisywać. */
export const przechylSlownie = (strona: Strona): string | null => (strona === 'prosta' ? null : SLOWNIE[strona]);

export const zeStrona = ({ wersje }: Pick<RamaWKombinacjach, 'wersje'>, nazwa: string, strona: Strona): string => (wersje.length > 1 ? `${nazwa}, ${SLOWNIE[strona]}` : nazwa);

/** Rama w jednej wersji: siły prostej i `znak` razy odpowiedź na przechył. */
interface WersjaRamy {
  strona: Strona;
  /** Od samego przechyłu, po jednym na przypadek. null = rama prosta. */
  dodatek: readonly Stan[] | null;
  znak: 1 | -1;
}

export interface OpisPrzypadku {
  zrodlo: PrzypadekUkladu;
  /** Numer pierwszego pręta rygla, na którym leży ta część. null = cały przypadek naraz. */
  przeslo: number | null;
  prety: readonly string[] | null;
  zwrot: 1 | -1 | null;
  osiadanie: boolean;
  pozaDachem?: true;
  ustawienie?: UstawieniePojazdu;
}

export interface RamaWKombinacjach {
  /** Układ, w którym obciążenia zmienne są podzielone na części z `opis`. */
  rama: Policzony;
  opis: readonly OpisPrzypadku[];
  /** Pierwsza jest prosta. */
  wersje: readonly WersjaRamy[];
  przechyl: Przechyl | null;
  parametry: ParametryKombinacji;
  /** Rodzaj każdego przypadku, bez sił. */
  przypadki: readonly Przypadek[];
  uwagi: Uwaga[];
}

export type WynikRamy = ({ ok: true } & RamaWKombinacjach) | { ok: false; uwagi: Uwaga[] };

/** Jeden układ obciążeń: który przypadek działa, z jakim mnożnikiem i w której wersji ramy. */
export interface KombinacjaRamy {
  strona: Strona;
  /** Po jednym na `opis`, razem ze zwrotem, więc ujemny znaczy przeciwną stronę. */
  mnozniki: number[];
}

const tylkoKombinacyjne = (p: Partial<Parametry>): ParametryKombinacji => Object.fromEntries(KOMBINACYJNE.map((k) => [k, p[k] ?? PARAMETRY_PL[k]])) as ParametryKombinacji;

/** Współczynniki, z którymi liczy się element. Gdy rama ma własną obwiednię, decyduje ona, a z elementu zostają współczynniki materiałów. */
export const parametryWRamie = ({ obwiednia }: Pick<Uklad, 'obwiednia'>, parametry: Parametry = PARAMETRY_PL): Parametry =>
  (obwiednia ? { ...parametry, ...tylkoKombinacyjne(obwiednia as Partial<Parametry>) } : parametry);

/** To, od czego zależą siły w ramie. Zbrojenie i wymiary stopy do tego nie należą. */
const RAMOWE = ['ruchy', 'scinanie', 'wezly', 'materialy', 'przekroje', 'prety', 'laczniki', 'przypadki', 'obciazenia'] as const satisfies readonly (keyof Uklad)[];

export const taSamaRama = (a: Uklad, b: Uklad): boolean => a.obwiednia === b.obwiednia && RAMOWE.every((k) => a[k] === b[k]);

/** Obwiednia, rygiel, słup i stopa pytają o tę samą ramę jedno po drugim, a przy zmianie zbrojenia rama się nie zmienia. */
const PAMIETANE = 3;

let ostatnie: { uklad: Uklad; klucz: string; wynik: WynikRamy }[] = [];

/** @param przechyl brak = taki, jaki ma obwiednia dokumentu, null = tylko rama prosta */
export function ramaWKombinacjach(uklad: Uklad, parametry?: Parametry, przechyl: Przechyl['sposob'] | null = uklad.obwiednia?.przechyl ?? null): WynikRamy {
  const wspolczynniki = tylkoKombinacyjne(parametryWRamie(uklad, parametry));
  const klucz = JSON.stringify([wspolczynniki, przechyl]);
  const jest = ostatnie.find((o) => o.klucz === klucz && RAMOWE.every((k) => o.uklad[k] === uklad[k]));

  if (jest) return jest.wynik;
  const wynik = policzRame(uklad, wspolczynniki, przechyl);
  ostatnie = [{ uklad, klucz, wynik }, ...ostatnie].slice(0, PAMIETANE);

  return wynik;
}

function policzRame(uklad: Uklad, parametry: ParametryKombinacji, przechyl: Przechyl['sposob'] | null): WynikRamy {
  const { rozdzielony, opis } = rozdziel(uklad);
  const rama = policzKonstrukcje(rozdzielony);

  if (!rama.ok) return { ok: false, uwagi: rama.uwagi };
  const jaki = przechyl && przechylRamy(rama.model, przechyl);

  return {
    ok: true, rama, uwagi: ostrzezenia(rama), opis, przechyl: jaki, wersje: wersjeRamy(rama, jaki), parametry,
    przypadki: opis.map((o): Przypadek => ({ ...tozsamosc(o, o.przeslo), ...BEZ_SIL })),
  };
}

const PUSTA = new Float64Array(0);

const BEZ_SIL = { sily: { M: PUSTA, V: PUSTA, T: PUSTA }, ugiecie: PUSTA, reakcje: [] };

/** Pola, po których kombinacja poznaje, co z czym może działać. */
export const tozsamosc = ({ zrodlo, zwrot, osiadanie, pozaDachem, ustawienie }: Pick<OpisPrzypadku, 'zrodlo' | 'zwrot' | 'osiadanie' | 'pozaDachem' | 'ustawienie'>, przeslo: number | null) => ({
  idObciazenia: ustawienie?.osobneOddzialywanie ? JSON.stringify([zrodlo.id, ustawienie.pojazd]) : zrodlo.id, dzialanie: zrodlo.dzialanie, przeslo, polozenie: ustawienie?.polozenieM ?? null,
  ...((zwrot ?? ustawienie?.wBok) && { zwrot: zwrot ?? ustawienie?.wBok ?? 1 }), ...(zrodlo.grupa !== undefined && { grupa: zrodlo.grupa }), ...(osiadanie && { osiadanie }), ...(pozaDachem && { pozaDachem }),
});

const STRONY = { x: ['prawo', 'lewo'], z: ['przod', 'tyl'] } as const;

export function wersjeRamy(rama: Policzony, przechyl: Przechyl | null): WersjaRamy[] {
  const { ruchy } = rama.model;
  const osie = przechyl ? (['x', 'z'] as const).filter((os) => ruchy[os === 'x' ? 0 : 2]) : [];

  return [{ strona: 'prosta', dodatek: null, znak: 1 }, ...osie.flatMap((os): WersjaRamy[] => {
    const dodatek = stanyPrzechylu(rama, przechyl!, os);

    return ([1, -1] as const).map((znak, i) => ({ strona: STRONY[os][i]!, dodatek, znak }));
  })];
}

// --- Najgorszy układ ---

/** Wersje, które bierze dany stan. Odchyłek pionu nie bierze się do użytkowalności, 5.2(3). */
export const wersjeStanu = ({ wersje }: Pick<RamaWKombinacjach, 'wersje'>, stan: StanKombinacji): readonly WersjaRamy[] => (stan === 'sgn' ? wersje : wersje.slice(0, 1));

/** Skutek każdego przypadku w jednej wersji. Przypadek w przeciwną stronę ma go ze znakiem minus. @param f liniowa funkcja stanu */
export function skutki({ rama: { stany }, opis }: Pick<RamaWKombinacjach, 'rama' | 'opis'>, { dodatek, znak }: WersjaRamy, f: (stan: Stan) => number): Float64Array {
  return Float64Array.from(opis, ({ zwrot }, k) => (zwrot ?? 1) * (f(stany[k]!) + (dodatek ? znak * f(dodatek[k]!) : 0)));
}

export const warunkiRamy = ({ parametry }: Pick<RamaWKombinacjach, 'parametry'>, sytuacja?: Sytuacja): WarunkiKombinacji => ({ projekt: { parametry }, ...(sytuacja && { sytuacja }) });

/** Układ jednej wersji, w którym podany skutek jest największy. @param dzialajace z `skutki` */
export function najgorszaWWersji(r: RamaWKombinacjach, { strona }: WersjaRamy, stan: StanKombinacji, dzialajace: Float64Array, sytuacja?: Sytuacja): KombinacjaRamy & { skutek: number } {
  const { mnozniki, skutek } = najgorszyUkladStanu(warunkiRamy(r, sytuacja), r.przypadki, stan, dzialajace);

  return { strona, skutek, mnozniki: Array.from(mnozniki, (c, k) => c * (r.opis[k]!.zwrot ?? 1)) };
}

/** Układ, w którym skutek jest największy ze wszystkich wersji ramy. @param strony tylko te, brak = wszystkie */
export function najgorszaKombinacja(r: RamaWKombinacjach, stan: StanKombinacji, f: (stan: Stan) => number, strony?: readonly Strona[]): KombinacjaRamy & { skutek: number } {
  const lista = wersjeStanu(r, stan).filter((w) => !strony || strony.includes(w.strona)).map((w) => najgorszaWWersji(r, w, stan, skutki(r, w, f)));

  // Przy równych wygrywa rama prosta, bo różni je wtedy tylko zaokrąglenie.
  return lista.reduce((a, b) => (b.skutek > a.skutek + 1e-9 * Math.abs(a.skutek) ? b : a));
}

/** Wartość liniowej funkcji stanu w gotowym układzie. */
export function wKombinacji({ rama: { stany }, wersje }: Pick<RamaWKombinacjach, 'rama' | 'wersje'>, { strona, mnozniki }: KombinacjaRamy, f: (stan: Stan) => number): number {
  const { dodatek, znak } = wersje.find((w) => w.strona === strona)!;

  return mnozniki.reduce((s, c, k) => (c === 0 ? s : s + c * (f(stany[k]!) + (dodatek ? znak * f(dodatek[k]!) : 0))), 0);
}

/** Cały stan ramy w układzie, do wykresów i odkształcenia. */
export function stanKombinacjiRamy({ rama: { stany }, wersje }: Pick<RamaWKombinacjach, 'rama' | 'wersje'>, { strona, mnozniki }: KombinacjaRamy): Stan {
  const { dodatek, znak } = wersje.find((w) => w.strona === strona)!;
  const prosta = zlozStany(stany, mnozniki);

  return dodatek ? zlozStany([prosta, zlozStany(dodatek, mnozniki)], [1, znak]) : prosta;
}

// --- Słowami ---

export interface SkladnikKombinacji {
  /** Przypadek z dokumentu. */
  przypadek: string;
  nazwa: string;
  mnoznik: number;
  /** Pręty, na których działa w tym układzie. null = cały schemat. */
  prety: string[] | null;
  pojazdyM?: readonly number[];
}

/** Układ rozpisany na przypadki dokumentu, na przykład 1,35·STA1 + 1,5·EKSP1. Część schematu, która w tym miejscu odciąża, nie działa. */
export function skladKombinacji({ opis }: Pick<RamaWKombinacjach, 'opis'>, { mnozniki }: Pick<KombinacjaRamy, 'mnozniki'>): SkladnikKombinacji[] {
  const wynik = new Map<string, SkladnikKombinacji & { pojazdyM: number[]; czesci: number; wszystkie: number }>();
  const ile = new Map<string, number>();
  const jakoJeden = new Set<string>();

  for (const { zrodlo, zwrot, ustawienie } of opis) {
    const pojazd = ustawienie && JSON.stringify([zrodlo.id, ustawienie.pojazd]);

    if (zwrot === -1 || (pojazd !== undefined && jakoJeden.has(pojazd))) continue;

    if (pojazd !== undefined) jakoJeden.add(pojazd);
    ile.set(zrodlo.id, (ile.get(zrodlo.id) ?? 0) + 1);
  }

  opis.forEach(({ zrodlo, prety, ustawienie }, k) => {
    const mnoznik = mnozniki[k]!;

    if (mnoznik === 0) return;
    const klucz = `${zrodlo.id}\n${mnoznik}`;
    let s = wynik.get(klucz);

    if (!s) wynik.set(klucz, (s = { przypadek: zrodlo.id, nazwa: zrodlo.nazwa, mnoznik, prety: [], pojazdyM: [], czesci: 0, wszystkie: ile.get(zrodlo.id)! }));
    s.czesci++;

    if (ustawienie && ustawienie.polozenieM !== null) s.pojazdyM.push(ustawienie.polozenieM);

    if (prety !== null) s.prety!.push(...prety);
  });

  return [...wynik.values()].map(({ czesci, wszystkie, prety, pojazdyM, ...s }) => ({ ...s, prety: czesci === wszystkie ? null : prety, ...(pojazdyM.length > 0 && { pojazdyM }) }));
}

// --- Podział przypadków ---

const pretyPrzypadkow = ({ przypadki, obciazenia }: Pick<Uklad, 'przypadki' | 'obciazenia'>, pasuje: (p: PrzypadekUkladu) => boolean): ReadonlySet<string> => {
  const ids = new Set(przypadki.filter(pasuje).map((p) => p.id));

  return new Set(obciazenia.flatMap((o) => (ids.has(o.przypadek) && 'prety' in o ? o.prety : [])));
};

function wiejePozaDachem(u: Pick<Uklad, 'przypadki' | 'obciazenia'>, { id, dzialanie }: PrzypadekUkladu): boolean {
  if (dzialanie !== 'wiatr') return false;

  const dach = pretyPrzypadkow(u, (p) => p.dzialanie === NA_DACHU_OSOBNO.uzytkowe);

  return ![...pretyPrzypadkow(u, (p) => p.id === id)].some((pret) => dach.has(pret));
}

export const dachOsobno = (u: Pick<Uklad, 'przypadki' | 'obciazenia'>): boolean =>
  uzytkoweDachuOsobno(u.przypadki.map((p) => ({ dzialanie: p.dzialanie, ...(wiejePozaDachem(u, p) && { pozaDachem: true as const }) })));

/** Każda część obciążenia zmiennego, o której kombinacja decyduje osobno, dostaje własny przypadek. */
export function rozdziel(uklad: Uklad): { rozdzielony: Uklad; opis: OpisPrzypadku[] } {
  const numer = new Map(uklad.prety.map((p, i) => [p.id, i]));
  const opis: OpisPrzypadku[] = [];
  const przypadki: Uklad['przypadki'] = [];
  const obciazenia: ObciazenieUkladu[] = [];

  const dodaj = (zrodlo: OpisPrzypadku['zrodlo'], prety: readonly string[] | null, lista: readonly ObciazenieUkladu[], { osiadanie = false, ustawienie }: { osiadanie?: boolean; ustawienie?: UstawieniePojazdu } = {}) => {
    const przeslo = prety && numer.get(prety[0]!)!;

    for (const zwrot of zrodlo.obustronny ? ([1, -1] as const) : [null]) {
      const id = `c${przypadki.length}`;
      opis.push({ zrodlo, przeslo, prety, zwrot, osiadanie, ...(wiejePozaDachem(uklad, zrodlo) && { pozaDachem: true }), ...(ustawienie && { ustawienie }) });
      przypadki.push(zRelacja({ id, nazwa: '', ...(zrodlo.ciezarWlasny && !osiadanie && !ustawienie?.osobneOddzialywanie && { ciezarWlasny: true }) }, zrodlo.dzialanie, { dowolnie: true }));
      obciazenia.push(...lista.map((o) => ({ ...o, id: `${id}-${o.id}`, przypadek: id })));
    }
  };

  for (const c of uklad.przypadki) {
    const swoje = uklad.obciazenia.filter((o) => o.przypadek === c.id);
    // Wiatr z grupy to jeden schemat dla całej ramy: parcie na słup nie występuje bez ssania na dachu.
    const calosc = c.dzialanie === 'G' || c.ciezarWlasny || c.grupa !== undefined || swoje.some((o) => o.rodzaj === 'pojazd' || o.rodzaj === 'temperatura');
    const osiadania = c.dzialanie === 'G' ? swoje.filter((o) => o.rodzaj === 'osiadanie') : [];
    const samoOsiadanie = osiadania.length > 0 && osiadania.length === swoje.length && !c.ciezarWlasny;

    if (osiadania.length > 0) dodaj(c, null, osiadania, { osiadanie: true });

    if (samoOsiadanie) continue;

    if (calosc) {
      const bezOsiadan = osiadania.length > 0 ? swoje.filter((o) => o.rodzaj !== 'osiadanie') : swoje;
      const naZmiane = { wObieStrony: c.obustronny !== true };
      const pojazdy = bezOsiadan.filter((o) => maUstawienia(o, naZmiane));

      if (pojazdy.length === 0) dodaj(c, null, bezOsiadan);

      for (const [i, o] of pojazdy.entries()) {
        const reszta = i === 0 ? bezOsiadan.filter((q) => !pojazdy.some((v) => v === q)) : [];

        for (const { pojazd, polozenieM, wBok } of ustawieniaPojazdu(o, o.prety.map((id) => dlugoscPreta(uklad, id)), naZmiane)) {
          dodaj(c, null, [...reszta, pojazd], { ustawienie: { pojazd: o.id, polozenieM, wBok, osobneOddzialywanie: i > 0 } });
        }
      }

      continue;
    }

    const wezlowe = swoje.filter((o) => !('prety' in o));

    if (wezlowe.length > 0) dodaj(c, null, wezlowe);
    const zajete = [...new Set(swoje.flatMap((o) => ('prety' in o ? o.prety : [])))];

    const czesci = [...new Set(zajete.map((id) => ciagPreta(uklad, id)))].flatMap((prety) => {
      const naRyglu = prety.flatMap((id) => swoje.flatMap((o) => ('prety' in o ? wycinek(uklad, o, id).map((w) => ({ ...w, id: prety.length > 1 ? `${w.id}-${id}` : w.id })) : [])));

      return naRyglu.length > 0 ? [{ prety, naRyglu }] : [];
    });

    for (const { prety, naRyglu } of czesci) dodaj(c, prety, naRyglu);

    if (wezlowe.length + czesci.length === 0) dodaj(c, null, []);
  }

  return { rozdzielony: { ...uklad, przypadki, obciazenia, kombinacje: [], elementy: [] }, opis };
}

function dlugoscPreta({ prety, wezly }: Pick<Uklad, 'prety' | 'wezly'>, id: string): number {
  const p = wymagane(prety.find((q) => q.id === id), `pręt ${id}`);
  const wezel = (idWezla: string) => wymagane(wezly.find((w) => w.id === idWezla), `węzeł ${idWezla}`);
  const [a, b] = [wezel(p.od), wezel(p.do)];

  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

/** Część obciążenia, która leży na jednym pręcie ciągu. */
function wycinek(uklad: Uklad, o: Extract<ObciazenieUkladu, { prety: string[] }>, id: string): ObciazenieUkladu[] {
  const dlugosc = (nazwa: string) => dlugoscPreta(uklad, nazwa);

  const nr = o.prety.indexOf(id);

  if (nr < 0) return [];
  const od = o.prety.slice(0, nr).reduce((s, q) => s + dlugosc(q), 0);
  const dokad = od + dlugosc(id);
  const ostatni = nr === o.prety.length - 1;

  switch (o.rodzaj) {
    case 'sila':
    case 'moment':
    case 'skrecajacy': return o.x >= od - 1e-6 && (o.x < dokad - 1e-6 || ostatni) ? [{ ...o, prety: [id], x: Math.max(0, o.x - od) }] : [];
    case 'liniowe': {
      const c = ciecie(o.x1, o.x2, o.q1, o.q2, od, dokad);

      return c ? [{ ...o, prety: [id], x1: c.x1, x2: c.x2, q1: c.a, q2: c.b }] : [];
    }

    case 'skrecajace_liniowe': {
      const c = ciecie(o.x1, o.x2, o.t1, o.t2, od, dokad);

      return c ? [{ ...o, prety: [id], x1: c.x1, x2: c.x2, t1: c.a, t2: c.b }] : [];
    }

    case 'pojazd':
    case 'temperatura': return [o];
    default: return o satisfies never;
  }
}

function ciecie(xa: number, xb: number, qa: number, qb: number, od: number, dokad: number): { x1: number; x2: number; a: number; b: number } | null {
  const [x1, x2, q1, q2] = xa <= xb ? [xa, xb, qa, qb] : [xb, xa, qb, qa];
  const [p, k] = [Math.max(x1, od), Math.min(x2, dokad)];

  if (k - p < 1e-6) return null;
  const q = (x: number) => q1 + ((q2 - q1) * (x - x1)) / (x2 - x1);

  return { x1: p - od, x2: k - od, a: q(p), b: q(k) };
}
