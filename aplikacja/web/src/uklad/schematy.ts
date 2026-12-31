/**
 * Schematy obciążeń ramy: ciężar, stałe, użytkowe, układy śniegu i wiatru. Czyste funkcje na dokumencie i nazwy, które widać na ekranie.
 * Schemat to przypadek dokumentu, a relacja między schematami to jego `grupa`.
 */
import { TABELA_ODDZIALYWAN, type IdOddzialywania } from '@strzemie/silnik';
import type { KombinacjaRamy, ObciazenieUkladu, PrzypadekUkladu, SkladnikKombinacji, Uklad } from '@strzemie/uklady';
import { nowyId, uporzadkuj } from './model.ts';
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

/** Śnieg i wiatr mają kilka układów, z których działa jeden. Użytkowe na dwóch ryglach mogą działać razem albo osobno. */
const domyslnieJeden = (d: IdOddzialywania): boolean => ['snieg', 'wiatr'].includes(grupaPochodzenia(d));

/** Nowy schemat wchodzi w taką relację, jaką ma już jego pochodzenie. */
function zRelacja({ przypadki }: Pick<Uklad, 'przypadki'>, p: PrzypadekUkladu): PrzypadekUkladu {
  const { grupa: _, ...bez } = p;

  if (p.dzialanie === 'G') return bez;
  const brat = przypadki.find((q) => q.dzialanie === p.dzialanie && q.id !== p.id);
  const jeden = brat ? brat.grupa !== undefined : domyslnieJeden(p.dzialanie);

  return jeden ? { ...bez, grupa: brat?.grupa ?? p.dzialanie } : bez;
}

export interface Relacja {
  dzialanie: IdOddzialywania;
  symbole: string[];
  jedenNaraz: boolean;
}

/** Po jednej na pochodzenie, tak jak w tabeli relacji na zajęciach. */
export function relacje(u: Pick<Uklad, 'przypadki'>): Relacja[] {
  const wynik = new Map<IdOddzialywania, Relacja>();

  for (const { p, symbol } of schematy(u)) {
    const r = wynik.get(p.dzialanie);

    if (r) r.symbole.push(symbol);
    else wynik.set(p.dzialanie, { dzialanie: p.dzialanie, symbole: [symbol], jedenNaraz: p.grupa !== undefined });
  }

  return [...wynik.values()];
}

export const ustawRelacje = (u: Uklad, dzialanie: IdOddzialywania, jedenNaraz: boolean): Uklad => ({
  ...u, przypadki: u.przypadki.map((p) => {
    if (p.dzialanie !== dzialanie) return p;
    const { grupa: _, ...bez } = p;

    return jedenNaraz ? { ...bez, grupa: dzialanie } : bez;
  }),
});

// ---------------------------------------------------------------- zmiany

/** Od tej chwili rama ma obwiednię: relacje z pochodzenia i przechył z normy. Kto je zmienił, zostaje przy swoich. */
export function zObwiednia(u: Uklad): Uklad {
  if (u.obwiednia) return u;

  return { ...u, obwiednia: { przechyl: 'norma' }, przypadki: u.przypadki.map((p) => (p.grupa === undefined && domyslnieJeden(p.dzialanie) ? { ...p, grupa: p.dzialanie } : p)) };
}

export function dodajSchemat(u0: Uklad, dzialanie: IdOddzialywania): { u: Uklad; id: string } {
  const u = zObwiednia(u0);
  const id = nowyId(u.przypadki, `${dzialanie}-`);

  return { u: { ...u, przypadki: [...u.przypadki, zRelacja(u, { id, nazwa: '', dzialanie })] }, id };
}

/** Drugi układ śniegu różni się od pierwszego kilkoma liczbami, więc szybciej go poprawić niż narysować od nowa. */
export function powielSchemat(u0: Uklad, idWzoru: string): { u: Uklad; id: string } {
  const wzor = u0.przypadki.find((p) => p.id === idWzoru)!;
  const { u, id } = dodajSchemat(u0, wzor.dzialanie);
  const obciazenia = u.obciazenia.filter((o) => o.przypadek === idWzoru).reduce<ObciazenieUkladu[]>((lista, o) => [...lista, { ...o, id: nowyId([...u.obciazenia, ...lista], o.id.replace(/\d+$/, '') || 'q'), przypadek: id }], []);

  return { u: { ...u, przypadki: u.przypadki.map((p) => (p.id === id ? { ...p, nazwa: wzor.nazwa } : p)), obciazenia: [...u.obciazenia, ...obciazenia] }, id };
}

export const usunSchemat = (u: Uklad, id: string): Uklad => uporzadkuj({ ...u, przypadki: u.przypadki.filter((p) => p.id !== id), obciazenia: u.obciazenia.filter((o) => o.przypadek !== id) });

export const nazwijSchemat = (u: Uklad, id: string, nazwa: string): Uklad => ({ ...u, przypadki: u.przypadki.map((p) => (p.id === id ? { ...p, nazwa } : p)) });

export const zmienPochodzenie = (u: Uklad, id: string, dzialanie: IdOddzialywania): Uklad => ({ ...u, przypadki: u.przypadki.map((p) => (p.id === id ? zRelacja(u, { ...p, dzialanie }) : p)) });

// ---------------------------------------------------------------- kombinacja słowami

const STRONA: Record<KombinacjaRamy['strona'], string> = { prosta: '', prawo: 'rama krzywa w prawo', lewo: 'rama krzywa w lewo', przod: 'rama krzywa do przodu', tyl: 'rama krzywa do tyłu' };

export const slowemStrona = (strona: KombinacjaRamy['strona']): string => STRONA[strona];

export const mnoznikSlownie = (v: number): string => bezZer(Math.abs(v), 4);

/** Tyle nazw prętów da się jeszcze przeczytać w jednym wierszu. */
const PRETOW_W_NAWIASIE = 3;

const gdzieDziala = ({ prety, mnoznik }: SkladnikKombinacji): string => [
  ...(prety === null ? [] : [prety.length <= PRETOW_W_NAWIASIE ? prety.join(', ') : `na ${prety.length} prętach`]), ...(mnoznik < 0 ? ['w drugą stronę'] : []),
].join(', ');

/** Schematy, w których coś jest. Pusty niczego do kombinacji nie wnosi. */
export const czynne = (u: Uklad, sklad: readonly SkladnikKombinacji[]): SkladnikKombinacji[] => {
  const pelne = new Set(u.przypadki.filter((p) => !jestPusty(u, p)).map((p) => p.id));

  return sklad.filter((s) => pelne.has(s.przypadek));
};

/** „1,35·STA1 + 1,5·EKSP1 (BC) + 0,75·SN2”, w kolejności listy schematów. */
export function opisKombinacji(u: Uklad, sklad: readonly SkladnikKombinacji[], strona: KombinacjaRamy['strona'] = 'prosta'): string {
  const wgPrzypadku = new Map(czynne(u, sklad).map((s) => [s.przypadek, s]));

  const wyrazy = schematy(u).flatMap(({ p, symbol }) => {
    const s = wgPrzypadku.get(p.id);

    if (!s) return [];
    const gdzie = gdzieDziala(s);

    return [`${mnoznikSlownie(s.mnoznik)}·${symbol}${gdzie ? ` (${gdzie})` : ''}`];
  });

  return [wyrazy.join(' + ') || 'bez obciążeń', STRONA[strona]].filter(Boolean).join(', ');
}
