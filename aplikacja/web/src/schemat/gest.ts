/** Zamiana ruchu na zmianę projektu. Czyste funkcje: zawsze liczą od projektu sprzed gestu, więc błąd się nie sumuje. */
import type { Obciazenie, Podpora, Projekt } from '@strzemie/silnik';
import { usun, ustawPodpore, ustawPrzegub, zakresPodpory, zakresPrzegubu, zmienPrety } from '../dane/edycja.ts';
import type { Rzut } from '@strzemie/edycja/kierunki';
import { wymagane } from '@strzemie/silnik/krotki';

/** Rzecz, którą można przesunąć wzdłuż belki. */
export type Cel =
  | { co: 'obciazenie'; id: string; czesc: 'calosc' | 'poczatek' | 'koniec' }
  | { co: 'podpora'; id: string }
  | { co: 'przegub'; id: string }
  /** Granica stref strzemion, numer od lewej wśród granic wewnątrz belki. */
  | { co: 'granica'; nr: number }
  /** Koniec grupy prętów na arkuszu z wyciągniętymi prętami. */
  | { co: 'pret'; id: string; koniec: 'odX' | 'doX' };

/** Obciążenie o dwóch różnych wartościach na końcach ma dwie osobne liczby. */
export type KtoraWartosc = 'cala' | 'poczatek' | 'koniec';

export interface Magnes {
  x: number;
  opis: string;
}

/** Najkrótszy odcinek obciążenia i strefy, m. */
const MIN_ODCINEK_M = 0.05;
/** Krótszego pręta nikt nie wkłada do belki, a na rysunku oba jego końce by się zlały, m. */
const MIN_PRET = 0.3;
/** Tyle pikseli ruchu w pionie zmienia wartość o jeden krok. */
const PX_NA_KROK = 3;

const doMm = (x: number): number => Math.round(x * 1000) / 1000;
const ogranicz = (x: number, min: number, max: number): number => Math.min(Math.max(x, min), max);

export const podporyOdLewej = (p: Projekt): Podpora[] => [...p.belka.podpory].sort((a, b) => a.x - b.x);

export function graniceStref(p: Projekt): number[] {
  const { strzemiona } = p.zbrojenie;
  const L = p.belka.dlugosc;
  return [...new Set(strzemiona.flatMap((s) => [s.odX, s.doX]))].filter((x) => x > 0 && x < L).sort((a, b) => a - b);
}

// ---------------------------------------------------------------- położenie

/** Położenie punktu, za który trzymamy. null, gdy rzeczy już nie ma albo nie ma ona położenia (temperatura). */
export function polozenie(p: Projekt, cel: Cel): number | null {
  if (cel.co === 'podpora') return p.belka.podpory.find((s) => s.id === cel.id)?.x ?? null;
  if (cel.co === 'przegub') return p.belka.przeguby?.find((g) => g.id === cel.id)?.x ?? null;
  if (cel.co === 'granica') return graniceStref(p)[cel.nr] ?? null;
  if (cel.co === 'pret') return p.zbrojenie.prety.find((g) => g.id === cel.id)?.[cel.koniec] ?? null;
  const o = p.obciazenia.find((v) => v.id === cel.id);
  if (!o || o.rodzaj === 'temperatura') return null;
  if ('x1' in o) return cel.czesc === 'koniec' ? o.x2 : o.x1;
  return o.x;
}

export function zakresPolozenia(p: Projekt, cel: Cel): { min: number; max: number } {
  const L = p.belka.dlugosc;
  const miedzy = (miejsca: number[], x: number, odstep: number) => ({
    min: Math.max(...miejsca.filter((m) => m < x).map((m) => m + odstep), 0),
    max: Math.min(...miejsca.filter((m) => m > x).map((m) => m - odstep), L),
  });
  const x = polozenie(p, cel);
  if (x === null) return { min: 0, max: L };
  if (cel.co === 'podpora') return zakresPodpory(p, cel.id);
  if (cel.co === 'przegub') return zakresPrzegubu(p, cel.id);
  if (cel.co === 'granica') return miedzy([0, ...graniceStref(p), L], x, MIN_ODCINEK_M);
  if (cel.co === 'pret') {
    const g = wymagane(p.zbrojenie.prety.find((q) => q.id === cel.id), 'pręt');
    return cel.koniec === 'odX' ? { min: 0, max: g.doX - MIN_PRET } : { min: g.odX + MIN_PRET, max: L };
  }
  const o = wymagane(p.obciazenia.find((v) => v.id === cel.id), 'obciążenie');
  if (o.rodzaj === 'pojazd') return { min: -Math.max(...o.osie.map((os) => os.dx)), max: L };
  if (!('x1' in o)) return { min: 0, max: L };
  if (cel.czesc === 'poczatek') return { min: 0, max: o.x2 - MIN_ODCINEK_M };
  if (cel.czesc === 'koniec') return { min: o.x1 + MIN_ODCINEK_M, max: L };
  return { min: 0, max: Math.max(L - (o.x2 - o.x1), 0) };
}

const zmienObciazenie = (p: Projekt, id: string, zmiana: (o: Obciazenie) => Obciazenie): Projekt => ({
  ...p,
  obciazenia: p.obciazenia.map((o) => (o.id === id ? zmiana(o) : o)),
});

/** Zwraca ten sam projekt, gdy nic się nie zmienia. */
export function ustawPolozenie(p: Projekt, cel: Cel, xNowe: number): Projekt {
  const stare = polozenie(p, cel);
  if (stare === null) return p;
  const { min, max } = zakresPolozenia(p, cel);
  const x = doMm(ogranicz(xNowe, min, max));
  if (x === doMm(stare)) return p;
  if (cel.co === 'podpora') return ustawPodpore(p, cel.id, x);
  if (cel.co === 'przegub') return ustawPrzegub(p, cel.id, x);
  if (cel.co === 'granica') {
    // Sąsiednie strefy dzielą granicę, więc przesuwają się obie i nie powstaje przerwa bez strzemion.
    const strzemiona = p.zbrojenie.strzemiona.map((s) => ({
      ...s,
      odX: s.odX === stare ? x : s.odX,
      doX: s.doX === stare ? x : s.doX,
    }));
    return { ...p, zbrojenie: { ...p.zbrojenie, strzemiona } };
  }
  if (cel.co === 'pret') return zmienPrety(cel.id, { [cel.koniec]: x })(p);
  return zmienObciazenie(p, cel.id, (o) => {
    if (o.rodzaj === 'temperatura') return o;
    if (!('x1' in o)) return { ...o, x };
    if (cel.czesc === 'poczatek') return { ...o, x1: x };
    if (cel.czesc === 'koniec') return { ...o, x2: x };
    return { ...o, x1: x, x2: doMm(x + o.x2 - o.x1) };
  });
}

// ---------------------------------------------------------------- przyciąganie

/** Miejsca, które przyciągają przesuwaną rzecz. */
export function magnesy(p: Projekt, pomin: Cel | null): Magnes[] {
  const wynik: Magnes[] = [];
  const podpory = podporyOdLewej(p);
  podpory.forEach((s, i) => {
    const pominieta = (id: string) => pomin?.co === 'podpora' && pomin.id === id;
    if (!pominieta(s.id)) wynik.push({ x: s.x, opis: `podpora ${s.id}` });
    const nastepna = podpory[i + 1];
    if (nastepna && !pominieta(s.id) && !pominieta(nastepna.id)) {
      wynik.push({ x: (s.x + nastepna.x) / 2, opis: 'środek przęsła' });
    }
  });
  wynik.push({ x: 0, opis: 'koniec belki' }, { x: p.belka.dlugosc, opis: 'koniec belki' });
  for (const g of p.belka.przeguby ?? []) if (pomin?.co !== 'przegub' || pomin.id !== g.id) wynik.push({ x: g.x, opis: `przegub ${g.id}` });
  for (const o of p.obciazenia) {
    if (o.rodzaj === 'temperatura' || (pomin?.co === 'obciazenie' && pomin.id === o.id)) continue;
    if ('x1' in o) wynik.push({ x: o.x1, opis: `początek, ${o.nazwa}` }, { x: o.x2, opis: `koniec, ${o.nazwa}` });
    else if (o.rodzaj === 'pojazd') wynik.push(...o.osie.map((os) => ({ x: o.x + os.dx, opis: o.nazwa })));
    else wynik.push({ x: o.x, opis: o.nazwa });
  }
  return wynik;
}

/** Punkty przesuwanej rzeczy, które mogą się przyciągnąć, liczone od punktu trzymanego. */
export function punktyZaczepienia(p: Projekt, cel: Cel): number[] {
  if (cel.co !== 'obciazenie' || cel.czesc !== 'calosc') return [0];
  const o = p.obciazenia.find((v) => v.id === cel.id);
  if (o && 'x1' in o) return [0, o.x2 - o.x1];
  return o?.rodzaj === 'pojazd' ? o.osie.map((os) => os.dx) : [0];
}

export interface Przyciaganie {
  siatka: number;
  /** Zasięg magnesów, m. 0 = wyłączone. */
  zasieg: number;
}

/**
 * Siatka 50 mm (100 mm na dotyku) i magnesy z 8 px. Zasięg magnesu jest ograniczony do 3/4 oczka siatki,
 * bo przy 5,6 px na oczko pełne 8 px połknęłoby sąsiednie położenia i nie dałoby się postawić siły 50 mm od podpory.
 */
export function przyciaganieDla(pxNaMetr: number, dotyk: boolean, alt: boolean): Przyciaganie {
  if (alt) return { siatka: 0.01, zasieg: 0 };
  const siatka = dotyk ? 0.1 : 0.05;
  return { siatka, zasieg: Math.min(8 / pxNaMetr, 0.75 * siatka) };
}

export function przyciagnij(
  x: number, zaczepienia: readonly number[], cele: readonly Magnes[], { siatka, zasieg }: Przyciaganie,
): { x: number; magnes: Magnes | null } {
  let najlepszy: { magnes: Magnes; dx: number } | null = null;
  for (const dx of zaczepienia) {
    for (const magnes of cele) {
      const d = Math.abs(magnes.x - (x + dx));
      if (d <= zasieg && (!najlepszy || d < Math.abs(najlepszy.magnes.x - (x + najlepszy.dx)))) najlepszy = { magnes, dx };
    }
  }
  if (najlepszy) return { x: doMm(najlepszy.magnes.x - najlepszy.dx), magnes: najlepszy.magnes };
  return { x: doMm(Math.round(x / siatka) * siatka), magnes: null };
}

// ---------------------------------------------------------------- wartość

export function wartosc(o: Obciazenie, ktora: KtoraWartosc): number {
  switch (o.rodzaj) {
    case 'sila': return o.P;
    case 'liniowe': return ktora === 'koniec' ? o.q2 : o.q1;
    case 'moment': return o.M;
    case 'skrecajacy': return o.T;
    case 'skrecajace_liniowe': return ktora === 'koniec' ? o.t2 : o.t1;
    case 'pojazd': return o.osie.reduce((s, os) => s + os.P, 0);
    case 'temperatura': return o.roznica;
    default: return o satisfies never;
  }
}

/** `cala` zmienia obie wartości obciążenia rozłożonego. Pojazd zachowuje proporcje nacisków osi. */
export function ustawWartosc(p: Projekt, id: string, ktora: KtoraWartosc, nowa: number): Projekt {
  const v = doMm(nowa);
  const stare = p.obciazenia.find((o) => o.id === id);
  if (!stare || !Number.isFinite(v) || wartosc(stare, ktora) === v) return p;
  return zmienObciazenie(p, id, (o) => {
    switch (o.rodzaj) {
      case 'sila': return { ...o, P: v };
      case 'liniowe': return { ...o, q1: ktora === 'koniec' ? o.q1 : v, q2: ktora === 'poczatek' ? o.q2 : v };
      case 'moment': return { ...o, M: v };
      case 'skrecajacy': return { ...o, T: v };
      case 'skrecajace_liniowe': return { ...o, t1: ktora === 'koniec' ? o.t1 : v, t2: ktora === 'poczatek' ? o.t2 : v };
      case 'pojazd': {
        const razem = Math.max(v, 1);
        const suma = wartosc(o, 'cala');
        return { ...o, osie: o.osie.map((os) => ({ ...os, P: Math.max(doMm((os.P * razem) / suma), 0.001) })) };
      }
      case 'temperatura': return { ...o, roznica: v };
      default: return o satisfies never;
    }
  });
}

/** W górę rośnie. Krok 1, z Shift 10, z Alt 0,1, a dla wartości od tysiąca w górę dziesięć razy więcej na każdy rząd. */
export function wartoscZRuchu(start: number, dyPx: number, duzy: boolean, dokladny: boolean): number {
  const rzad = 10 ** Math.max(Math.floor(Math.log10(Math.max(Math.abs(start), 1))) - 2, 0);
  const krok = rzad * (dokladny ? 0.1 : duzy ? 10 : 1);
  return doMm(start + Math.round(-dyPx / PX_NA_KROK) * krok);
}

// ---------------------------------------------------------------- dodawanie i usuwanie

/** Siła staje tak, jak ją widać: z boku działa w dół, a z góry w bok. */
export function dodajSile(p: Projekt, x: number, rzut: Rzut = 'boku'): { projekt: Projekt; id: string } {
  let nr = 1;
  while (p.obciazenia.some((o) => o.nazwa === `P${nr}` || o.id === `P${nr}`)) nr++;
  const id = `P${nr}`;
  const sila: Obciazenie = { id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x: doMm(ogranicz(x, 0, p.belka.dlugosc)), P: 10, mimosrod: 0, ...(rzut === 'gory' ? { kat: 90 } : {}) };
  return { projekt: { ...p, obciazenia: [...p.obciazenia, sila] }, id };
}

export const usunObciazenie = (p: Projekt, id: string): Projekt => ({
  ...p,
  obciazenia: p.obciazenia.filter((o) => o.id !== id),
});

/** Ostatniej podpory nie da się usunąć. */
export const usunZBelki = (p: Projekt, { co, id }: Extract<Cel, { co: 'podpora' | 'przegub' }>): Projekt => usun(p, { rodzaj: co, id });

/** Kolejne punkty wymiarowania podczas ruchu: podpora z lewej, przesuwana rzecz, podpora z prawej. Bez podpory liczy się koniec belki. */
export function punktyWymiarowania(p: Projekt, cel: Cel): number[] {
  const x = polozenie(p, cel);
  if (x === null) return [];
  const L = p.belka.dlugosc;
  const wlasne = [...new Set(punktyZaczepienia(p, cel).map((dx) => x + dx))];
  if (cel.co === 'obciazenie' && cel.czesc !== 'calosc') {
    const o = p.obciazenia.find((v) => v.id === cel.id);
    if (o && 'x1' in o) wlasne.splice(0, 1, o.x1, o.x2);
  }
  const [od, doo] = [Math.min(...wlasne), Math.max(...wlasne)];
  const podpory = p.belka.podpory.filter((s) => cel.co !== 'podpora' || s.id !== cel.id).map((s) => s.x);
  const lewa = Math.max(...podpory.filter((s) => s <= od), 0);
  const prawa = Math.min(...podpory.filter((s) => s >= doo), L);
  return [...new Set([lewa, ...wlasne, prawa])].filter((v) => v >= 0 && v <= L).sort((a, b) => a - b);
}
