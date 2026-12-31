/**
 * Schematy obciążeń ramy: ciężar, stałe, użytkowe, układy śniegu i wiatru. Czyste funkcje na dokumencie i nazwy, które widać na ekranie.
 * Schemat to przypadek dokumentu, a relacja między schematami to jego `grupa`.
 */
import { TABELA_ODDZIALYWAN, type IdOddzialywania } from '@strzemie/silnik';
import { klimatRamy, zKlimatem } from '@strzemie/klimat';
import {
  JEDEN_NARAZ, jestKlimatyczne, jestZKlimatu, relacjaNaStart, relacjaPrzypadku, zRelacja, type KombinacjaRamy, type ObciazenieUkladu, type PrzypadekUkladu, type Relacja, type SkladnikKombinacji, type Uklad,
} from '@strzemie/uklady';
import { jakoWlasne, nazwaRygla, nowyId, pret, uporzadkuj } from './model.ts';
import { jestSchematemOsiadan } from './osiadanie.ts';
import { bezZer } from './rozmieszczenie.ts';

type Grupa = (typeof TABELA_ODDZIALYWAN)[IdOddzialywania]['grupa'];

/** Symbole z projektów na studiach. Numer idzie po kolei w obrębie pochodzenia. */
const PRZEDROSTEK: Record<Grupa, string> = { stale: 'STA', uzytkowe: 'EKSP', suwnica: 'SUW', snieg: 'SN', wiatr: 'WIATR', temperatura: 'TEMP', wyjatkowe: 'WYJ' };

const KOLEJNOSC = Object.keys(PRZEDROSTEK) as Grupa[];

export const grupaPochodzenia = (d: IdOddzialywania): Grupa => TABELA_ODDZIALYWAN[d].grupa;

export interface Schemat {
  p: PrzypadekUkladu;
  symbol: string;
  nazwa: string;
}

const spisy = new WeakMap<Uklad['przypadki'], Schemat[]>();

/** Od stałych do wiatru, a w obrębie pochodzenia tak, jak je dodawano. */
export function schematy({ przypadki }: Pick<Uklad, 'przypadki'>): Schemat[] {
  let spis = spisy.get(przypadki);

  if (!spis) {
    spis = KOLEJNOSC.flatMap((g) => przypadki.filter((p) => grupaPochodzenia(p.dzialanie) === g).map((p, i): Schemat => ({ p, symbol: `${PRZEDROSTEK[g]}${i + 1}`, nazwa: p.nazwa || (p.dzialanie === 'snieg' ? 'Śnieg' : TABELA_ODDZIALYWAN[p.dzialanie].nazwa) })));
    spisy.set(przypadki, spis);
  }

  return spis;
}

export const jestPusty = ({ obciazenia }: Uklad, p: PrzypadekUkladu): boolean => !p.ciezarWlasny && !obciazenia.some((o) => o.przypadek === p.id);

// ---------------------------------------------------------------- relacje

const rodzina = (d: IdOddzialywania) => (p: PrzypadekUkladu): boolean => jestKlimatyczne(d) && grupaPochodzenia(p.dzialanie) === grupaPochodzenia(d);

const wspolneZ = (d: IdOddzialywania) => (p: PrzypadekUkladu): boolean => p.dzialanie === d || rodzina(d)(p);

const JEDEN = (d: IdOddzialywania): Relacja => (jestKlimatyczne(d) ? JEDEN_NARAZ[d] : { grupa: d });

/** Nowy schemat wchodzi w taką relację, jaką ma już jego pochodzenie. */
function wRelacjiBraci({ przypadki }: Pick<Uklad, 'przypadki'>, p: Parameters<typeof zRelacja>[0], dzialanie: IdOddzialywania): PrzypadekUkladu {
  const brat = przypadki.find((q) => wspolneZ(dzialanie)(q) && q.id !== p.id);

  return zRelacja(p, dzialanie, brat ? relacjaPrzypadku(brat) : relacjaNaStart(dzialanie));
}

export interface RelacjaPochodzenia {
  dzialanie: IdOddzialywania;
  symbole: string[];
  jak: 'zawsze' | 'gdySzkodzi' | 'jedenNaraz' | 'dowolnie';
}

/** Po jednej na pochodzenie, tak jak w tabeli relacji na zajęciach. */
export function relacje(u: Pick<Uklad, 'przypadki' | 'obciazenia'>): RelacjaPochodzenia[] {
  const wynik = new Map<string, RelacjaPochodzenia>();

  for (const { p, symbol } of schematy(u)) {
    const jak = jestSchematemOsiadan(u, p) ? 'gdySzkodzi' : p.dzialanie === 'G' ? 'zawsze' : p.grupa === undefined ? 'dowolnie' : 'jedenNaraz';
    const klucz = jak === 'gdySzkodzi' ? jak : p.dzialanie;
    const r = wynik.get(klucz);

    if (r) r.symbole.push(symbol);
    else wynik.set(klucz, { dzialanie: p.dzialanie, symbole: [symbol], jak });
  }

  return [...wynik.values()];
}

export const ustawRelacje = (u: Uklad, dzialanie: IdOddzialywania, jedenNaraz: boolean): Uklad => ({
  ...u, przypadki: u.przypadki.map((p) => (wspolneZ(dzialanie)(p) ? zRelacja(p, p.dzialanie, jedenNaraz ? JEDEN(p.dzialanie) : { dowolnie: true }) : p)),
});

// ---------------------------------------------------------------- zmiany

/** Od tej chwili rama ma obwiednię: relacje z pochodzenia i przechył z normy. Kto je zmienił, zostaje przy swoich. */
export function zObwiednia(u: Uklad): Uklad {
  if (u.obwiednia) return u;

  return { ...u, obwiednia: { przechyl: 'norma' }, przypadki: u.przypadki.map((p) => (jestKlimatyczne(p.dzialanie) && p.grupa === undefined ? zRelacja(p, p.dzialanie, JEDEN_NARAZ[p.dzialanie]) : p)) };
}

export function dodajSchemat(u0: Uklad, dzialanie: IdOddzialywania): { u: Uklad; id: string } {
  const u = zObwiednia(u0);
  const wspolne = u.przypadki.find(rodzina(dzialanie))?.dzialanie ?? dzialanie;
  const id = nowyId(u.przypadki, `${wspolne}-`);

  return { u: { ...u, przypadki: [...u.przypadki, wRelacjiBraci(u, { id, nazwa: '' }, wspolne)] }, id };
}

/** Drugi układ śniegu różni się od pierwszego kilkoma liczbami, więc szybciej go poprawić niż narysować od nowa. */
export function powielSchemat(u0: Uklad, idWzoru: string): { u: Uklad; id: string } {
  const wzor = u0.przypadki.find((p) => p.id === idWzoru)!;
  const { u, id } = dodajSchemat(u0, wzor.dzialanie);
  const obciazenia = u.obciazenia.filter((o) => o.przypadek === idWzoru).map((o, i): ObciazenieUkladu => ({ ...o, id: `${id}-${i + 1}`, przypadek: id }));

  return { u: { ...u, przypadki: u.przypadki.map((p) => (p.id === id ? { ...p, nazwa: wzor.nazwa } : p)), obciazenia: [...u.obciazenia, ...obciazenia] }, id };
}

export function usunSchemat(u: Uklad, id: string): Uklad {
  const pominiete = u.klimat && u.przypadki.some((p) => p.id === id && jestZKlimatu(p)) ? { klimat: { ...u.klimat, pominiete: [...(u.klimat.pominiete ?? []), id] } } : {};

  return uporzadkuj({ ...u, ...pominiete, przypadki: u.przypadki.filter((p) => p.id !== id), obciazenia: u.obciazenia.filter((o) => o.przypadek !== id) });
}

export const nazwijSchemat = (u: Uklad, id: string, nazwa: string): Uklad => ({ ...u, przypadki: u.przypadki.map((p) => (p.id === id ? { ...p, nazwa } : p)) });

export function zmienPochodzenie(u0: Uklad, id: string, dzialanie: IdOddzialywania): Uklad {
  const u = jakoWlasne(u0, new Set([id]));
  const przypadki = u.przypadki.map((p) => (p.id === id ? wRelacjiBraci(u, p, dzialanie) : rodzina(dzialanie)(p) ? zRelacja(p, dzialanie, relacjaPrzypadku(p)) : p));

  return { ...u, przypadki };
}

const policzoneId = (u: Uklad): ReadonlySet<string> => {
  const k = u.klimat && klimatRamy(u, u.klimat);

  return new Set(k?.ok ? k.przypadki.map((p) => p.id) : []);
};

export const jestPoprawiony = (u: Uklad, p: PrzypadekUkladu): boolean => u.klimat !== undefined && !jestZKlimatu(p) && jestKlimatyczne(p.dzialanie) && policzoneId(u).has(p.id);

export const wrocDoPoliczonego = (u: Uklad, id: string): Uklad => zKlimatem({ ...u, przypadki: u.przypadki.map((p) => (p.id === id ? zRelacja({ ...p, zKlimatu: true }, p.dzialanie, relacjaPrzypadku(p)) : p)) });

export function powodNieaktualnegoKlimatu(u: Uklad): string | null {
  if (!u.klimat || !u.przypadki.some((p) => jestZKlimatu(p))) return null;
  const k = klimatRamy(u, u.klimat);

  if (!k.ok) return k.powod;

  for (const co of ['snieg', 'wiatr'] as const) {
    const czesc = k[co];

    if (!czesc.ok && u.przypadki.some((p) => jestZKlimatu(p) && grupaPochodzenia(p.dzialanie) === co)) return czesc.powod;
  }

  return null;
}

// ---------------------------------------------------------------- kombinacja słowami

const STRONA: Record<KombinacjaRamy['strona'], string> = { prosta: '', prawo: 'rama krzywa w prawo', lewo: 'rama krzywa w lewo', przod: 'rama krzywa do przodu', tyl: 'rama krzywa do tyłu' };

export const slowemStrona = (strona: KombinacjaRamy['strona']): string => STRONA[strona];

export const mnoznikSlownie = (v: number): string => bezZer(Math.abs(v), 4);

/** Tyle nazw prętów da się jeszcze przeczytać w jednym wierszu. */
const PRETOW_W_NAWIASIE = 3;

const gdzieDziala = (u: Uklad, { prety, mnoznik }: SkladnikKombinacji, najwyzejNazw: number): string => {
  const nazwy = prety && [...new Set(prety.map((id) => nazwaRygla(u, pret(u, id)).replace(/^\S+ /, '')))];

  return [...(nazwy === null ? [] : [nazwy.length <= najwyzejNazw ? nazwy.join(', ') : `na ${nazwy.length} prętach`]), ...(mnoznik < 0 ? ['w drugą stronę'] : [])].join(', ');
};

/** Schematy, w których coś jest. Pusty niczego do kombinacji nie wnosi. */
export const czynne = (u: Uklad, sklad: readonly SkladnikKombinacji[]): SkladnikKombinacji[] => {
  const pelne = new Set(u.przypadki.filter((p) => !jestPusty(u, p)).map((p) => p.id));

  return sklad.filter((s) => pelne.has(s.przypadek));
};

/** „1,35·STA1 + 1,5·EKSP1 (BC) + 0,75·SN2”, w kolejności listy schematów. */
export function opisKombinacji(u: Uklad, sklad: readonly SkladnikKombinacji[], strona: KombinacjaRamy['strona'] = 'prosta', najwyzejNazw = PRETOW_W_NAWIASIE): string {
  const wgPrzypadku = new Map(czynne(u, sklad).map((s) => [s.przypadek, s]));

  const wyrazy = schematy(u).flatMap(({ p, symbol }) => {
    const s = wgPrzypadku.get(p.id);

    if (!s) return [];
    const gdzie = gdzieDziala(u, s, najwyzejNazw);

    return [`${mnoznikSlownie(s.mnoznik)}·${symbol}${gdzie ? ` (${gdzie})` : ''}`];
  });

  const wyjatkowa = schematy(u).some(({ p }) => p.dzialanie === 'wyjatkowe' && wgPrzypadku.has(p.id)) ? 'kombinacja wyjątkowa' : '';

  return [wyrazy.join(' + ') || 'bez obciążeń', wyjatkowa, STRONA[strona]].filter(Boolean).join(', ');
}
