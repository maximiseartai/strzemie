import type { Uklad, ZUwagami } from '@strzemie/uklady';
import { problemWlasny } from './drgania.ts';
import { ukladRownan } from './lancuch.ts';
import { metodaMacierzowa, type Element, type MetodaMacierzowa, type TypElementu } from './macierzowa.ts';

export interface WyrazMasy {
  k: number;
  potegaL: number;
}

type Zginana = 'v' | 'fi';

const M = (k: number, potegaL = 0): WyrazMasy => ({ k, potegaL });

const POPRZECZNIE: Record<TypElementu, { swoje: readonly (readonly [Zginana, 'od' | 'do'])[]; wyrazy: readonly (readonly WyrazMasy[])[] }> = {
  sztywny: {
    swoje: [['v', 'od'], ['fi', 'od'], ['v', 'do'], ['fi', 'do']],
    wyrazy: [[M(156), M(22, 1), M(54), M(-13, 1)], [M(22, 1), M(4, 2), M(13, 1), M(-3, 2)], [M(54), M(13, 1), M(156), M(-22, 1)], [M(-13, 1), M(-3, 2), M(-22, 1), M(4, 2)]],
  },
  przegubDo: { swoje: [['v', 'od'], ['fi', 'od'], ['v', 'do']], wyrazy: [[M(204), M(36, 1), M(58.5)], [M(36, 1), M(8, 2), M(16.5, 1)], [M(58.5), M(16.5, 1), M(99)]] },
  przegubOd: { swoje: [['v', 'od'], ['v', 'do'], ['fi', 'do']], wyrazy: [[M(99), M(58.5), M(-16.5, 1)], [M(58.5), M(204), M(-36, 1)], [M(-16.5, 1), M(-36, 1), M(8, 2)]] },
  przegubowy: { swoje: [['v', 'od'], ['v', 'do']], wyrazy: [[M(140), M(70)], [M(70), M(140)]] },
};

export function wyrazyMasy({ typ, swoje }: Pick<Element, 'typ' | 'swoje'>): (WyrazMasy | null)[][] {
  const { swoje: zginane, wyrazy } = POPRZECZNIE[typ];
  const numer = (q: Element['swoje'][number]): number => zginane.findIndex(([co, koniec]) => co === q.co && koniec === q.koniec);

  return swoje.map((a) => swoje.map((b) => {
    if (a.co === 'u' || b.co === 'u') return a.co === b.co ? M(a.koniec === b.koniec ? 140 : 70) : null;

    return wyrazy[numer(a)]![numer(b)]!;
  }));
}

const KG_W_T = 1000;

const MIANOWNIK = 420;

export interface MasaElementu {
  miKgM: number;
  wyrazy: (WyrazMasy | null)[][];
  lokalna: number[][];
  M: number[][];
}

export interface PostacDrgan {
  omega: number;
  q: number[];
}

export interface DrganiaZMasa extends ZUwagami {
  metoda: MetodaMacierzowa;
  elementy: MasaElementu[];
  K: number[][];
  M: number[][];
  masaT: number;
  postacie: PostacDrgan[];
}

export type WynikDrganZMasa = { ok: true; drgania: DrganiaZMasa } | { ok: false; powod: string };

const obrocona = (A: readonly (readonly number[])[], T: readonly (readonly number[])[]): number[][] => T.map((_, i) => T.map((_q, j) => A.reduce((s, wiersz, a) => s + wiersz.reduce((t, v, b) => t + T[a]![i]! * v * T[b]![j]!, 0), 0)));

function odwrotna(A: readonly (readonly number[])[]): number[][] {
  const kolumny = A.map((_, k) => {
    const r = ukladRownan(A.length);
    A.forEach((wiersz, i) => { r.dodaj({ wiersz: Float64Array.from(wiersz), prawa: Number(i === k) }); });

    return r.rozwiazanie();
  });

  return A.map((_, i) => A.map((_q, k) => (kolumny[k]![i]! + kolumny[i]![k]!) / 2));
}

export function drganiaZMasa(zadany: Uklad, miKgM: (pret: string) => number): WynikDrganZMasa {
  const wynik = metodaMacierzowa({ ...zadany, obciazenia: [] });

  if (!wynik.ok) return wynik;
  const { metoda } = wynik;

  const elementy = metoda.elementy.map((e): MasaElementu => {
    const mi = miKgM(e.id);
    const wyrazy = wyrazyMasy(e);
    const lokalna = wyrazy.map((w) => w.map((q) => (q ? (mi * e.L * q.k * e.L ** q.potegaL) / MIANOWNIK / KG_W_T : 0)));

    return { miKgM: mi, wyrazy, lokalna, M: obrocona(lokalna, e.T) };
  });

  const cala = metoda.K.map((w) => w.map(() => 0));

  for (const [nr, e] of metoda.elementy.entries()) e.numery.forEach((i, a) => { e.numery.forEach((j, b) => { cala[i]![j]! += elementy[nr]!.M[a]![b]!; }); });

  const { wolne } = metoda;

  if (wolne.length === 0) return { ok: false, powod: 'Każdy węzeł jest tu utwierdzony. Przy jednym elemencie na pręt nie ma wtedy czego liczyć, więc postaw węzeł w środku pręta.' };
  const wybrane = (A: readonly (readonly number[])[]): number[][] => wolne.map((i) => wolne.map((j) => A[i]![j]!));
  const [K, MW] = [wybrane(metoda.K), wybrane(cala)];

  const postacie = problemWlasny(odwrotna(K), MW).map(({ omega2, A }): PostacDrgan => {
    const q = metoda.przemieszczenia.map(() => 0);
    const najwiekszyPrzesuw = wolne.reduce((s, i, k) => (metoda.przemieszczenia[i]!.co !== 'fi' && Math.abs(A[k]!) > Math.abs(s) ? A[k]! : s), 0);
    const przez = Math.abs(najwiekszyPrzesuw) > PRAWIE_ZERO ? najwiekszyPrzesuw : 1;

    for (const [k, i] of wolne.entries()) q[i] = A[k]! / przez;

    return { omega: Math.sqrt(omega2), q };
  });

  return { ok: true, drgania: { metoda, uwagi: metoda.uwagi, elementy, K, M: MW, masaT: metoda.elementy.reduce((s, e, nr) => s + (elementy[nr]!.miKgM * e.L) / KG_W_T, 0), postacie } };
}

const PRAWIE_ZERO = 1e-6;

export interface RuchPunktu {
  u: number;
  v: number;
}

export function ruchElementu({ typ, L, T, numery, swoje }: Element, q: readonly number[]): (x: number) => RuchPunktu {
  const lokalne = T.map((w) => w.reduce((s, t, k) => s + t * q[numery[k]!]!, 0));
  const wartosc = (co: Element['swoje'][number]['co'], koniec: 'od' | 'do'): number => lokalne[swoje.findIndex((s) => s.co === co && s.koniec === koniec)] ?? 0;
  const [v1, v2, u1, u2] = [wartosc('v', 'od'), wartosc('v', 'do'), wartosc('u', 'od'), wartosc('u', 'do')];
  const cieciwa = (v2 - v1) / L;
  const fi1 = typ === 'przegubowy' ? cieciwa : typ === 'przegubOd' ? 1.5 * cieciwa - wartosc('fi', 'do') / 2 : wartosc('fi', 'od');
  const fi2 = typ === 'przegubowy' ? cieciwa : typ === 'przegubDo' ? 1.5 * cieciwa - wartosc('fi', 'od') / 2 : wartosc('fi', 'do');

  return (x) => {
    const s = x / L;

    return { u: u1 + (u2 - u1) * s, v: v1 * (1 - 3 * s ** 2 + 2 * s ** 3) + fi1 * x * (1 - s) ** 2 + v2 * (3 * s ** 2 - 2 * s ** 3) + fi2 * x * (s ** 2 - s) };
  };
}

const NAZWA_CZESCI = /~\d+$/;

export const pretCalosci = (id: string): string => id.replace(NAZWA_CZESCI, '');

export function podzielPrety(uklad: Uklad, ile: number): Uklad {
  const miejsce = new Map(uklad.wezly.map((w) => [w.id, w]));

  const nowe = uklad.prety.map((p) => {
    const [a, b] = [miejsce.get(p.od)!, miejsce.get(p.do)!];
    const miedzy = (od: number, dokad: number, k: number): number => od + ((dokad - od) * k) / ile;
    const wezly = Array.from({ length: ile - 1 }, (_, i) => i + 1).map((k) => ({ id: `${p.id}~${k}`, x: miedzy(a.x, b.x, k), y: miedzy(a.y, b.y, k), z: miedzy(a.z, b.z, k) }));
    const konce = [p.od, ...wezly.map((w) => w.id), p.do];
    const { koniecOd, koniecDo, ...reszta } = p;
    const prety = Array.from({ length: ile }, (_, k) => ({ ...reszta, id: `${p.id}~${k + 1}`, od: konce[k]!, do: konce[k + 1]!, ...(k === 0 && koniecOd && { koniecOd }), ...(k === ile - 1 && koniecDo && { koniecDo }) }));

    return { wezly, prety };
  });

  return { ...uklad, obciazenia: [], wezly: [...uklad.wezly, ...nowe.flatMap((n) => n.wezly)], prety: nowe.flatMap((n) => n.prety) };
}
