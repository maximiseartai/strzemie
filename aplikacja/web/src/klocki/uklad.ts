/** Układanie klocków: gdzie staje nowy, do czego się przykleja i co jedzie za krawędzią, gdy zmienia się wymiar. Bez Reacta. */
import {
  geometriaPrzekroju, PROFILE, ramkaCalosci, ramkaKlocka, SERIE, konturyKlocka, wymiaryKlocka, zlozKlocki,
  type Klocek, type KsztaltKlocka, type Przekroj, type Ramka, type XY,
} from '@strzemie/silnik';
import { zapis } from '../format.ts';

/** Bliżej niż tyle milimetrów to styk. */
const STYK = 0.01;

/** Wymiar w milimetrach, z dziesiątą tylko wtedy, gdy coś mówi. */
export const mm = (v: number): string => zapis(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1);

export function nazwaKlocka(k: KsztaltKlocka): string {
  switch (k.rodzaj) {
    case 'prostokat': return `Prostokąt ${mm(k.b)} × ${mm(k.h)}`;
    case 'trojkat': return `Trójkąt ${mm(k.b)} × ${mm(k.h)}`;
    case 'kolo': return `Koło ⌀ ${mm(k.d)}`;
    case 'polkole': return `Półkole r ${mm(k.r)}`;
    case 'cwiercKole': return `Ćwierćkole r ${mm(k.r)}`;
    case 'wielokat': return `Wielokąt, ${k.punkty.length} boków`;
    case 'profil': return `${k.polowa ? 'Połowa ' : ''}${nazwaProfilu(k.nazwa)}`;
    default: return k satisfies never;
  }
}
export const nazwaProfilu = (nazwa: string): string => nazwa.replaceAll('x', ' × ').replaceAll('.', ',');

let ostatni = 0;
/** Krótki i różny od wszystkich, które już są, także z poprzedniej sesji. */
export function noweId(klocki: readonly Klocek[]): string {
  let id: string;
  do id = `k${++ostatni}`; while (klocki.some((k) => k.id === id));
  return id;
}

const srodek = ({ x0, x1 }: Ramka): number => (x0 + x1) / 2;
const przesuniety = (k: Klocek, dx: number, dy: number): Klocek => (dx === 0 && dy === 0 ? k : { ...k, x: k.x + dx, y: k.y + dy });

/** Klocek, którego opisany prostokąt ma lewy dolny róg w tym miejscu. */
export function wRogu(k: Klocek, lewo: number, dol: number): Klocek {
  const { x0, y0 } = ramkaKlocka(k);
  return przesuniety(k, lewo - x0, dol - y0);
}

/**
 * Nowy klocek staje na górze i na środku tego, przy którym się pracuje, więc teownik powstaje bez przesuwania. Wycięcie zaczyna od spodu
 * całego przekroju: zaznaczony jest zwykle ten klocek, który ktoś przed chwilą dołożył, a nie ten, który chce przeciąć.
 * @param przy id zaznaczonego klocka
 */
export function doloz(klocki: readonly Klocek[], ksztalt: KsztaltKlocka, odjety: boolean, przy: string | null): Klocek {
  const nowy: Klocek = { id: noweId(klocki), ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety };
  const { b } = wymiaryKlocka(ksztalt);
  const pelne = klocki.filter((k) => !k.odjety);
  if (pelne.length === 0) return wRogu(nowy, 0, 0);
  const calosc = ramkaCalosci(pelne);
  const wybrany = pelne.find((k) => k.id === przy);
  const cel = !odjety && wybrany && Math.abs(ramkaKlocka(wybrany).y1 - calosc.y1) < STYK ? ramkaKlocka(wybrany) : calosc;
  return wRogu(nowy, srodek(cel) - b / 2, odjety ? cel.y0 : cel.y1);
}

/** Klocek odbity względem pionowej osi pozostałych. Dwa takie same profile po obu stronach to najczęstszy układ w projektach. */
export function lustrzany(klocki: readonly Klocek[], k: Klocek): Klocek {
  const inne = klocki.filter((q) => q.id !== k.id && !q.odjety);
  const { x0, x1 } = ramkaKlocka(k);
  let os = inne.length > 0 ? srodek(ramkaCalosci(inne)) : x1;
  // Klocek, który już stoi na osi, odbiłby się na siebie, więc staje obok.
  if (Math.abs((x0 + x1) / 2 - os) < STYK) os = x1;
  return { ...k, id: noweId(klocki), x: 2 * os - k.x, odbity: !k.odbity, obrot: -k.obrot || 0 };
}

export const obrocony = (k: Klocek, stopnie: number): Klocek => ({ ...k, obrot: ((k.obrot + stopnie + 540) % 360) - 180 });

// ---------------------------------------------------------------- styki

const zachodzaNaSiebie = (a0: number, a1: number, b0: number, b1: number): boolean => Math.min(a1, b1) - Math.max(a0, b0) > STYK;
const naGorze = (a: Ramka, b: Ramka): boolean => Math.abs(b.y0 - a.y1) < STYK && zachodzaNaSiebie(a.x0, a.x1, b.x0, b.x1);
const poPrawej = (a: Ramka, b: Ramka): boolean => Math.abs(b.x0 - a.x1) < STYK && zachodzaNaSiebie(a.y0, a.y1, b.y0, b.y1);
const stykaja = (a: Ramka, b: Ramka): boolean => naGorze(a, b) || naGorze(b, a) || poPrawej(a, b) || poPrawej(b, a);

/** Który brzeg klocka stoi w miejscu, gdy zmienia się jego wymiar. */
export interface Kotwica {
  x: 'lewo' | 'srodek' | 'prawo';
  y: 'dol' | 'gora';
}

/**
 * Stoi ten brzeg, którym klocek do czegoś przylega. Klocek ustawiony na wspólnej osi rośnie w obie strony, bo inaczej pierwsza zmiana
 * szerokości psułaby symetrię.
 */
export function kotwica(klocki: readonly Klocek[], id: string): Kotwica {
  const k = klocki.find((q) => q.id === id)!;
  const r = ramkaKlocka(k);
  const inne = klocki.filter((q) => q.id !== id).map((q) => ({ q, r: ramkaKlocka(q) }));
  // Wycięcie leży w środku, więc przylega wspólną krawędzią, a nie stykiem z zewnątrz.
  const wspolna = (krawedz: keyof Ramka) => k.odjety && inne.some(({ q, r: o }) => !q.odjety && Math.abs(o[krawedz] - r[krawedz]) < STYK);
  const y = !wspolna('y0') && (wspolna('y1') || (inne.some(({ r: o }) => naGorze(r, o)) && !inne.some(({ r: o }) => naGorze(o, r)))) ? 'gora' : 'dol';
  const naOsi = inne.length === 0 || inne.some(({ r: o }) => Math.abs(srodek(o) - srodek(r)) < STYK && (k.odjety || naGorze(r, o) || naGorze(o, r)));
  const zLewej = inne.some(({ r: o }) => poPrawej(o, r)) || wspolna('x0') || inne.some(({ r: o }) => Math.abs(o.x0 - r.x0) < STYK);
  return { y, x: naOsi ? 'srodek' : zLewej || !(inne.some(({ r: o }) => poPrawej(r, o) || Math.abs(o.x1 - r.x1) < STYK)) ? 'lewo' : 'prawo' };
}

/** Czy pod klockiem coś leży, a nad nim nic. Wymiar jego szerokości stoi wtedy na górze, żeby nie wchodził na sąsiada. */
export function wolnaGora(klocki: readonly Klocek[], k: Klocek): boolean {
  const r = ramkaKlocka(k);
  const inne = klocki.filter((q) => q.id !== k.id).map(ramkaKlocka);
  return inne.some((o) => naGorze(o, r)) && !inne.some((o) => naGorze(r, o));
}

/** Klocki po jednej stronie krawędzi, które się z nią łączą, także przez inne. Jadą razem z nią. */
function zaKrawedzia(klocki: readonly Klocek[], id: string, start: (r: Ramka) => boolean, poStronie: (r: Ramka) => boolean): Set<string> {
  const wynik = new Set<string>();
  const kandydaci = klocki.filter((k) => k.id !== id && poStronie(ramkaKlocka(k)));
  const stos = kandydaci.filter((k) => start(ramkaKlocka(k)));
  while (stos.length > 0) {
    const k = stos.pop()!;
    if (wynik.has(k.id)) continue;
    wynik.add(k.id);
    stos.push(...kandydaci.filter((q) => !wynik.has(q.id) && stykaja(ramkaKlocka(k), ramkaKlocka(q))));
  }
  return wynik;
}

/** Nowy kształt klocka. Przyklejone klocki zostają przyklejone. */
export function zmienKsztalt(klocki: readonly Klocek[], id: string, ksztalt: KsztaltKlocka): Klocek[] {
  const stary = klocki.find((k) => k.id === id)!;
  const a = ramkaKlocka(stary);
  const surowy = { ...stary, ksztalt };
  const b = ramkaKlocka(surowy);
  const prosty = stary.obrot % 90 === 0;
  const { x, y } = kotwica(klocki, id);
  const nowy = prosty ? przesuniety(surowy, x === 'srodek' ? 0 : x === 'lewo' ? a.x0 - b.x0 : a.x1 - b.x1, y === 'dol' ? a.y0 - b.y0 : a.y1 - b.y1) : surowy;
  if (stary.odjety || !prosty) return klocki.map((k) => (k.id === id ? nowy : k));
  const c = ramkaKlocka(nowy);
  const ruchy = [
    { dx: 0, dy: c.y1 - a.y1, kto: zaKrawedzia(klocki, id, (r) => naGorze(a, r), (r) => r.y0 >= a.y1 - STYK) },
    { dx: 0, dy: c.y0 - a.y0, kto: zaKrawedzia(klocki, id, (r) => naGorze(r, a), (r) => r.y1 <= a.y0 + STYK) },
    { dx: c.x1 - a.x1, dy: 0, kto: zaKrawedzia(klocki, id, (r) => poPrawej(a, r), (r) => r.x0 >= a.x1 - STYK) },
    { dx: c.x0 - a.x0, dy: 0, kto: zaKrawedzia(klocki, id, (r) => poPrawej(r, a), (r) => r.x1 <= a.x0 + STYK) },
  ].filter((r) => Math.abs(r.dx) + Math.abs(r.dy) > 1e-9);
  // Wycięcie przy krawędzi, która się rusza, zostaje przy niej.
  const wyciecie = (k: Klocek): Klocek => {
    const r = ramkaKlocka(k);
    if (!k.odjety || r.x1 < a.x0 || r.x0 > a.x1 || Math.abs(r.y1 - a.y1) >= STYK || Math.abs(r.y0 - a.y0) < STYK) return k;
    return przesuniety(k, 0, c.y1 - a.y1);
  };
  return klocki.map((k) => {
    if (k.id === id) return nowy;
    const ruch = ruchy.find((r) => r.kto.has(k.id));
    return ruch ? przesuniety(k, ruch.dx, ruch.dy) : wyciecie(k);
  });
}

/** Cały przekrój powiększony tyle razy. Profile z tablic mają stałe wymiary, więc z nimi się nie da. */
export function powieksz(klocki: readonly Klocek[], razy: number): Klocek[] | null {
  if (klocki.some((k) => k.ksztalt.rodzaj === 'profil')) return null;
  return klocki.map((k) => ({ ...k, x: k.x * razy, y: k.y * razy, ksztalt: pomnozony(k.ksztalt, razy) }));
}

function pomnozony(k: KsztaltKlocka, c: number): KsztaltKlocka {
  switch (k.rodzaj) {
    case 'prostokat': return { ...k, b: k.b * c, h: k.h * c };
    case 'trojkat': return { ...k, b: k.b * c, h: k.h * c, wierzcholek: k.wierzcholek * c };
    case 'kolo': return { ...k, d: k.d * c };
    case 'polkole': case 'cwiercKole': return { ...k, r: k.r * c };
    case 'wielokat': return { ...k, punkty: k.punkty.map((p) => ({ x: p.x * c, y: p.y * c })) };
    case 'profil': return k;
    default: return k satisfies never;
  }
}

// ---------------------------------------------------------------- wymiary

export type KluczWymiaru = 'b' | 'h' | 'd' | 'r' | 'wierzcholek';
export const WYMIARY: Record<Exclude<KsztaltKlocka['rodzaj'], 'profil' | 'wielokat'>, readonly { klucz: KluczWymiaru; nazwa: string }[]> = {
  prostokat: [{ klucz: 'b', nazwa: 'Szerokość' }, { klucz: 'h', nazwa: 'Wysokość' }],
  trojkat: [{ klucz: 'b', nazwa: 'Podstawa' }, { klucz: 'h', nazwa: 'Wysokość' }, { klucz: 'wierzcholek', nazwa: 'Wierzchołek od lewej' }],
  kolo: [{ klucz: 'd', nazwa: 'Średnica' }],
  polkole: [{ klucz: 'r', nazwa: 'Promień' }],
  cwiercKole: [{ klucz: 'r', nazwa: 'Promień' }],
};
export const wymiaryDoZmiany = (k: KsztaltKlocka) => (k.rodzaj === 'profil' || k.rodzaj === 'wielokat' ? [] : WYMIARY[k.rodzaj]);
export const wymiar = (k: KsztaltKlocka, klucz: KluczWymiaru): number => (k as unknown as Record<KluczWymiaru, number>)[klucz];

/** Szerszy trójkąt zostaje równoramienny albo prostokątny, jeżeli taki był. */
export function zWymiarem(k: KsztaltKlocka, klucz: KluczWymiaru, wartosc: number): KsztaltKlocka {
  if (k.rodzaj === 'trojkat' && klucz === 'b') return { ...k, b: wartosc, wierzcholek: (k.wierzcholek / k.b) * wartosc };
  return { ...k, [klucz]: wartosc } as KsztaltKlocka;
}

// ---------------------------------------------------------------- przyklejanie

/** Linia, na której coś się zrównało: `w` to jej położenie, a `od` i `do` jej zasięg w drugim kierunku. */
export interface Prowadnica {
  os: 'x' | 'y';
  w: number;
  od: number;
  do: number;
}

interface Linie {
  krawedzie: readonly number[];
  srodki: readonly number[];
}

/** Proste krawędzie klocka, także ścianki profilu, i jego osie: środek i środek ciężkości. */
function linie(k: Klocek, os: 'x' | 'y'): Linie {
  const r = ramkaKlocka(k);
  const [a, b] = os === 'x' ? [r.x0, r.x1] : [r.y0, r.y1];
  const proste = konturyKlocka(k).flatMap((q) => q.filter((e) => !e.luk && Math.abs(e.a[os] - e.b[os]) < 1e-6).map((e) => e.a[os]));
  const ciezkosci = zlozKlocki([{ ...k, odjety: false }])![os];
  return { krawedzie: [...new Set([a, b, ...proste])], srodki: [...new Set([(a + b) / 2, ciezkosci])] };
}

/** Krawędź przy osi drugiego klocka trafia się rzadziej, więc musi być wyraźnie bliżej. */
const OBCA = 1.6;

function najblizsza(ruchomy: Linie, stale: readonly Linie[], d: number, prog: number): number | null {
  let naj: { koszt: number; d: number } | null = null;
  const sprawdz = (a: readonly number[], b: readonly number[], mnoznik: number) => {
    for (const p of a) for (const q of b) {
      const roznica = q - (p + d);
      const koszt = Math.abs(roznica) * mnoznik;
      if (koszt <= prog && (naj === null || koszt < naj.koszt - 1e-9)) naj = { koszt, d: d + roznica };
    }
  };
  for (const s of stale) {
    sprawdz(ruchomy.krawedzie, s.krawedzie, 1);
    sprawdz(ruchomy.srodki, s.srodki, 1);
    sprawdz(ruchomy.srodki, s.krawedzie, OBCA);
    sprawdz(ruchomy.krawedzie, s.srodki, OBCA);
  }
  return (naj as { d: number } | null)?.d ?? null;
}

export interface Przyklejony {
  klocek: Klocek;
  prowadnice: Prowadnica[];
}

/**
 * Klocek przesunięty o (dx, dy). W pobliżu cudzej krawędzi albo osi przeskakuje dokładnie na nią, a gdzie indziej staje na pełnych milimetrach.
 * @param prog odległość, z której się przykleja, mm. 0 = nigdy
 */
export function przyklej(klocek: Klocek, inne: readonly Klocek[], dx: number, dy: number, prog: number): Przyklejony {
  const r = ramkaKlocka(klocek);
  const naSiatce = (poczatek: number, d: number) => Math.round((poczatek + d) * (prog > 0 ? 1 : 10)) / (prog > 0 ? 1 : 10) - poczatek;
  const wOsi = (os: 'x' | 'y', d: number, poczatek: number) => {
    const znaleziona = prog > 0 ? najblizsza(linie(klocek, os), inne.map((k) => linie(k, os)), d, prog) : null;
    return { d: znaleziona ?? naSiatce(poczatek, d), przyklejony: znaleziona !== null };
  };
  const [x, y] = [wOsi('x', dx, r.x0), wOsi('y', dy, r.y0)];
  const nowy = przesuniety(klocek, x.d, y.d);
  return { klocek: nowy, prowadnice: [...(x.przyklejony ? prowadnice(nowy, inne, 'x') : []), ...(y.przyklejony ? prowadnice(nowy, inne, 'y') : [])] };
}

function prowadnice(k: Klocek, inne: readonly Klocek[], os: 'x' | 'y'): Prowadnica[] {
  const zasieg = (r: Ramka) => (os === 'x' ? [r.y0, r.y1] : [r.x0, r.x1]) as [number, number];
  const moje = linie(k, os);
  const wynik = new Map<number, Prowadnica>();
  for (const q of inne) {
    const jego = linie(q, os);
    const wspolne = [...moje.krawedzie, ...moje.srodki].filter((a) => [...jego.krawedzie, ...jego.srodki].some((b) => Math.abs(a - b) < 1e-6));
    for (const w of wspolne) {
      const [a, b] = [zasieg(ramkaKlocka(k)), zasieg(ramkaKlocka(q))];
      const klucz = Math.round(w * 1e4);
      const stara = wynik.get(klucz);
      wynik.set(klucz, { os, w, od: Math.min(a[0], b[0], stara?.od ?? Infinity), do: Math.max(a[1], b[1], stara?.do ?? -Infinity) });
    }
  }
  return [...wynik.values()];
}

/** Wymiar, przy którym ruchoma krawędź trafia dokładnie w cudzą. @param krawedz jej położenie, @param znak o ile się rusza, gdy wymiar rośnie o 1 mm */
export function przyklejonyWymiar(wartosc: number, krawedz: number, znak: number, os: 'x' | 'y', inne: readonly Klocek[], prog: number): number {
  let naj = { d: prog, v: Math.max(1, Math.round(wartosc)) };
  for (const k of inne) for (const w of linie(k, os).krawedzie) {
    const d = Math.abs(w - krawedz);
    const v = wartosc + (w - krawedz) / znak;
    if (d < naj.d && v > 0.1) naj = { d, v };
  }
  return Math.round(naj.v * 1e6) / 1e6;
}

// ---------------------------------------------------------------- osie początkowe i kształt belki

/**
 * Te same klocki w osiach, które zaczynają się w lewym dolnym rogu przekroju. Tak ustawia się je na zajęciach, żeby wszystkie odległości były
 * dodatnie. Zapisane położenia się nie zmieniają, bo rysunek pod palcem ma stać.
 */
export function odRogu(klocki: readonly Klocek[]): Klocek[] {
  if (klocki.length === 0) return [];
  const { x0, y0 } = ramkaCalosci(klocki);
  return klocki.map((k) => przesuniety(k, -x0, -y0));
}

/** Przekrój belki żelbetowej rozłożony na klocki. Pręty zostają w belce. */
export function zBelki(p: Przekroj): Klocek[] {
  const { kawalki } = geometriaPrzekroju(p);
  const klocki: Klocek[] = [];
  for (const { y0, y1, dol, gora } of kawalki) {
    const prosty = dol.od === gora.od && dol.do === gora.do;
    // Dodatnie z leży na rysunku po lewej.
    const punkty: XY[] = [{ x: -dol.do, y: y0 }, { x: -dol.od, y: y0 }, { x: -gora.od, y: y1 }, { x: -gora.do, y: y1 }];
    const ksztalt: KsztaltKlocka = prosty ? { rodzaj: 'prostokat', b: dol.do - dol.od, h: y1 - y0 } : { rodzaj: 'wielokat', punkty };
    klocki.push(wRogu({ id: noweId(klocki), ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety: false }, Math.min(...punkty.map((q) => q.x)), y0));
  }
  return odRogu(klocki);
}

// ---------------------------------------------------------------- gotowe układy

const profil = (nazwa: string, polowa = false): KsztaltKlocka => ({ rodzaj: 'profil', nazwa, polowa });

/** Układy, które wracają w tematach projektów. Każdy z okrągłymi wymiarami, do podmiany. */
export const GOTOWE: readonly { id: string; nazwa: string; klocki: () => Klocek[] }[] = [
  { id: 'teownik', nazwa: 'Teownik', klocki: () => uloz([{ rodzaj: 'prostokat', b: 20, h: 60 }, 20, 0], [{ rodzaj: 'prostokat', b: 60, h: 20 }, 0, 60]) },
  { id: 'dwuteownik', nazwa: 'Trzy blachy', klocki: () => uloz([{ rodzaj: 'prostokat', b: 6, h: 300 }, 57, 6], [{ rodzaj: 'prostokat', b: 120, h: 6 }, 0, 0], [{ rodzaj: 'prostokat', b: 120, h: 6 }, 0, 306]) },
  { id: 'skrzynka', nazwa: 'Skrzynka', klocki: () => uloz([{ rodzaj: 'prostokat', b: 150, h: 200 }, 0, 0], [{ rodzaj: 'prostokat', b: 130, h: 176 }, 10, 12, { odjety: true }]) },
  { id: 'wyciecia', nazwa: 'Dwa wycięcia', klocki: () => uloz([{ rodzaj: 'prostokat', b: 100, h: 100 }, 0, 0], [{ rodzaj: 'polkole', r: 30 }, 20, 0, { odjety: true }], [{ rodzaj: 'trojkat', b: 40, h: 20, wierzcholek: 20 }, 30, 60, { odjety: true }]) },
  { id: 'strzalka', nazwa: 'Strzałka', klocki: () => uloz([{ rodzaj: 'prostokat', b: 60, h: 80 }, 20, 0], [{ rodzaj: 'trojkat', b: 100, h: 40, wierzcholek: 50 }, 0, 80], [{ rodzaj: 'polkole', r: 30 }, 20, 0, { odjety: true }]) },
  { id: 'ceowniki', nazwa: 'Dwa ceowniki', klocki: () => uloz([{ rodzaj: 'prostokat', b: 200, h: 12 }, 0, 200], [profil('C 200'), 0, 0], [profil('C 200'), 125, 0, { odbity: true }]) },
  { id: 'dwuteowniki', nazwa: 'Dwa I z blachą', klocki: () => uloz([{ rodzaj: 'prostokat', b: 250, h: 20 }, 0, 200], [profil('I 200'), 0, 0], [profil('I 200'), 160, 0]) },
  { id: 'niesymetryczny', nazwa: 'C, L i I', klocki: () => uloz([profil('C 220'), 0, 200, { obrot: 90 }], [profil('L 90x60x8'), 0, 140, { obrot: -90 }], [profil('I 200'), 130, 0]) },
];

function uloz(...opis: [KsztaltKlocka, number, number, Partial<Klocek>?][]): Klocek[] {
  const klocki: Klocek[] = [];
  for (const [ksztalt, lewo, dol, reszta] of opis) klocki.push(wRogu({ id: noweId(klocki), ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety: false, ...reszta }, lewo, dol));
  return klocki;
}

/** Następny co do wielkości profil tej samej serii, który spełnia warunek. */
export function profileOdNajmniejszego(nazwa: string): string[] {
  const { seria } = PROFILE.get(nazwa)!;
  const waga = (n: string) => zlozKlocki([{ id: '', ksztalt: profil(n), x: 0, y: 0, obrot: 0, odbity: false, odjety: false }])!.A;
  return [...PROFILE.values()].filter((p) => p.seria === seria).map((p) => p.nazwa).sort((a, b) => waga(a) - waga(b));
}
export const nazwaSerii = (nazwa: string): string => SERIE[PROFILE.get(nazwa)!.seria].nazwa;
