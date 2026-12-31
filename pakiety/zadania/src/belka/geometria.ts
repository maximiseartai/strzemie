/**
 * Położenia rzeczy na belce, gdy zmienia się rozpiętość. Zmienna długość jednego przęsła przesuwa wszystko, co leży dalej, więc wzory na
 * położenia powstają razem, z listy wybranych długości.
 *
 * Zasada: rzecz stojąca na podporze albo na końcu belki tam zostaje, rzecz w środku przęsła zostaje w środku, a każda inna trzyma swoją
 * odległość od bliższej podpory.
 */
import type { Projekt } from '@strzemie/silnik';
import { MIEJSCA } from '../wzor.ts';
import { doMiejsc } from '@strzemie/silnik/zapis';

const DOKLADNOSC = 1e-6;
const rowne = (a: number, b: number): boolean => Math.abs(a - b) < DOKLADNOSC;

/** Suma liczby i symboli, każdy razy swój współczynnik. */
interface Liniowa {
  stala: number;
  symbole: ReadonlyMap<string, number>;
}
const stala = (v: number): Liniowa => ({ stala: v, symbole: new Map() });
const symbol = (s: string): Liniowa => ({ stala: 0, symbole: new Map([[s, 1]]) });
function suma(a: Liniowa, b: Liniowa, razy = 1): Liniowa {
  const symbole = new Map(a.symbole);
  for (const [s, v] of b.symbole) symbole.set(s, (symbole.get(s) ?? 0) + razy * v);
  return { stala: a.stala + razy * b.stala, symbole };
}
const polowa = (a: Liniowa): Liniowa => ({ stala: a.stala / 2, symbole: new Map([...a.symbole].map(([s, v]) => [s, v / 2])) });

/** Na przykład `=L1+L2-1.5`. null = nic tu nie zależy od parametrów. */
function zapis({ stala: c, symbole }: Liniowa): string | null {
  const wyrazy = [...symbole].filter(([, v]) => !rowne(v, 0)).map(([s, v]) => ({ znak: v < 0 ? '-' : '+', tekst: rowne(Math.abs(v), 1) ? s : `${liczba(Math.abs(v))}*${s}` }));
  if (wyrazy.length === 0) return null;
  if (!rowne(c, 0)) wyrazy.push({ znak: c < 0 ? '-' : '+', tekst: liczba(Math.abs(c)) });
  return `=${wyrazy.map(({ znak, tekst }, i) => (i === 0 && znak === '+' ? tekst : znak + tekst)).join('')}`;
}
const liczba = (v: number): string => String(doMiejsc(v, 6));

/** Długość, którą da się kliknąć: przęsło, wspornik albo odległość siły lub przegubu od podpory. */
export interface Dlugosc {
  id: string;
  nazwa: string;
  wartosc: number;
  /** Końce wymiaru na belce, m. */
  od: number;
  do: number;
  rodzaj: 'przeslo' | 'miejsce';
}

interface Miejsce {
  sciezka: string;
  x: number;
  /** Nazwa rzeczy, której odległość od podpory wolno zmieniać. Brak = położenie tylko idzie za przęsłem. */
  nazwa?: string;
}

/** Wszystkie położenia na belce, w kolejności pól projektu. */
function miejsca({ belka, zbrojenie, obciazenia }: Projekt): Miejsce[] {
  return [
    ...belka.podpory.map((p, i) => ({ sciezka: `belka.podpory.${i}.x`, x: p.x })),
    ...(belka.przeguby ?? []).map((g, i) => ({ sciezka: `belka.przeguby.${i}.x`, x: g.x, nazwa: `Przegub ${g.id}` })),
    ...obciazenia.flatMap((o, i): Miejsce[] => {
      if (o.rodzaj === 'temperatura' || o.rodzaj === 'pojazd') return [];
      if ('x' in o) return [{ sciezka: `obciazenia.${i}.x`, x: o.x, nazwa: o.nazwa || 'Siła' }];
      return [
        { sciezka: `obciazenia.${i}.x1`, x: o.x1, nazwa: `${o.nazwa || 'Obciążenie'}, początek` },
        { sciezka: `obciazenia.${i}.x2`, x: o.x2, nazwa: `${o.nazwa || 'Obciążenie'}, koniec` },
      ];
    }),
    ...zbrojenie.prety.flatMap((g, i) => [{ sciezka: `zbrojenie.prety.${i}.odX`, x: g.odX }, { sciezka: `zbrojenie.prety.${i}.doX`, x: g.doX }]),
    ...zbrojenie.strzemiona.flatMap((s, i) => [{ sciezka: `zbrojenie.strzemiona.${i}.odX`, x: s.odX }, { sciezka: `zbrojenie.strzemiona.${i}.doX`, x: s.doX }]),
  ];
}

/** Końce belki i podpory, od lewej, każde miejsce raz. */
function stale({ belka: { dlugosc, podpory } }: Projekt): { x: number; id: string | null }[] {
  const wynik: { x: number; id: string | null }[] = [];
  for (const p of [...podpory.map(({ x, id }) => ({ x, id })), { x: 0, id: null }, { x: dlugosc, id: null }]) {
    if (!wynik.some((w) => rowne(w.x, p.x))) wynik.push(p);
  }
  return wynik.sort((a, b) => a.x - b.x);
}

/** Bliższa podpora albo koniec belki. */
function najblizsze(x: number, punkty: readonly { x: number; id: string | null }[]): { k: number; odLewej: boolean } {
  const k = Math.max(punkty.findLastIndex((p) => p.x < x), 0);
  return { k, odLewej: k + 1 >= punkty.length || x - punkty[k]!.x <= punkty[k + 1]!.x - x + DOKLADNOSC };
}

export function dlugosci(projekt: Projekt): Dlugosc[] {
  const punkty = stale(projekt);
  const przesla = punkty.slice(1).map((b, i): Dlugosc => {
    const a = punkty[i]!;
    const nazwa = a.id !== null && b.id !== null ? `Rozpiętość ${a.id}${b.id}` : a.id === null && b.id === null ? 'Długość belki' : a.id === null ? 'Wspornik z lewej' : 'Wspornik z prawej';
    return { id: `przeslo:${i}`, nazwa, wartosc: doMiejsc(b.x - a.x, MIEJSCA), od: a.x, do: b.x, rodzaj: 'przeslo' };
  });
  const odleglosci = miejsca(projekt).flatMap(({ sciezka, x, nazwa }): Dlugosc[] => {
    if (!nazwa || punkty.some((p) => rowne(p.x, x)) || x > projekt.belka.dlugosc) return [];
    const { k, odLewej } = najblizsze(x, punkty);
    const p = punkty[odLewej ? k : k + 1]!;
    return [{
      id: `miejsce:${sciezka}`, rodzaj: 'miejsce', wartosc: doMiejsc(Math.abs(x - p.x), MIEJSCA), od: Math.min(x, p.x), do: Math.max(x, p.x),
      nazwa: `${nazwa}, od ${p.id === null ? 'końca belki' : `podpory ${p.id}`}`,
    }];
  });
  return [...przesla, ...odleglosci];
}

/** Wzory na wszystkie położenia, które zależą od wybranych długości. `wybrane` to symbol po nazwie długości. */
export function wzoryPolozen(projekt: Projekt, wybrane: Readonly<Record<string, string>>): Record<string, string> {
  const punkty = stale(projekt);
  const X: Liniowa[] = [stala(punkty[0]!.x)];
  punkty.slice(1).forEach((p, i) => {
    const s = wybrane[`przeslo:${i}`];
    X.push(suma(X[i]!, s ? symbol(s) : stala(p.x - punkty[i]!.x)));
  });
  const wynik: Record<string, string> = {};
  const dopisz = (sciezka: string, l: Liniowa) => {
    const wzor = zapis(l);
    if (wzor) wynik[sciezka] = wzor;
  };
  dopisz('belka.dlugosc', X.at(-1)!);
  for (const { sciezka, x } of miejsca(projekt)) {
    const nr = punkty.findIndex((p) => rowne(p.x, x));
    if (nr >= 0) {
      dopisz(sciezka, X[nr]!);
      continue;
    }
    if (x > projekt.belka.dlugosc) continue;
    const { k, odLewej } = najblizsze(x, punkty);
    const s = wybrane[`miejsce:${sciezka}`];
    const [a, b] = [punkty[k]!, punkty[k + 1]!];
    if (!s && rowne(x, (a.x + b.x) / 2)) dopisz(sciezka, polowa(suma(X[k]!, X[k + 1]!)));
    else if (odLewej) dopisz(sciezka, suma(X[k]!, s ? symbol(s) : stala(x - a.x)));
    else dopisz(sciezka, suma(X[k + 1]!, s ? symbol(s) : stala(b.x - x), -1));
  }
  return wynik;
}

/** Czy wszystko stoi na belce w tej samej kolejności co we wzorze. Inaczej student dostałby inny schemat niż reszta grupy. */
export function tenSamUklad(wzor: Projekt, wariant: Projekt): boolean {
  const punkty = (p: Projekt) => [0, p.belka.dlugosc, ...miejsca(p).map((m) => m.x)];
  const [a, b] = [punkty(wzor), punkty(wariant)];
  if (a.length !== b.length) return false;
  const kolejnosc = a.map((_, i) => i).sort((i, k) => a[i]! - a[k]!);
  return kolejnosc.slice(1).every((i, n) => {
    const poprzedni = kolejnosc[n]!;
    return rowne(a[i]!, a[poprzedni]!) ? rowne(b[i]!, b[poprzedni]!) : b[i]! - b[poprzedni]! > DOKLADNOSC;
  });
}
