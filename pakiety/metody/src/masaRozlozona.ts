import { wymagane } from '@strzemie/silnik/wspolne';
import { najwiekszyModul, type Uklad, type ZUwagami } from '@strzemie/uklady';
import { problemWlasny } from './drgania.ts';
import { iloczynMacierzy, iloczynSkalarny, macierzRazyWektor, mnozenieRzadkiej, odwrotna, rozkladSymetryczny, transponowana, wOsiach, wybraneWyrazy, type Macierz } from '@strzemie/uklady/macierze';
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

    return wymagane(wyrazy[numer(a)]?.[numer(b)], `wyraz macierzy mas ${a.co}, ${b.co}`);
  }));
}

const KG_W_T = 1000;

const MIANOWNIK = 420;

export interface MasaElementu {
  element: Element;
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
  postacie: readonly [PostacDrgan, ...PostacDrgan[]];
}

export type WynikDrganZMasa = { ok: true; drgania: DrganiaZMasa } | { ok: false; powod: string };

const ZAPAS_POSTACI = 6;

const NAJWIECEJ_OBIEGOW = 60;

const ZBIEGLO = 1e-10;

const naPrzekatnej = (A: Macierz, i: number): number => wymagane(A[i]?.[i], 'wyraz przekątnej');

function startowe(K: Macierz, MW: Macierz, ile: number): number[][] {
  const najpodatniejsze = K.map((_, i) => ({ i, stosunek: naPrzekatnej(MW, i) / naPrzekatnej(K, i) })).toSorted((a, b) => b.stosunek - a.stosunek);

  return [K.map((_, i) => naPrzekatnej(MW, i)), ...najpodatniejsze.slice(0, ile - 1).map(({ i: ruszany }) => K.map((_, i) => Number(i === ruszany)))];
}

const zNajwiekszaJeden = (v: readonly number[]): number[] => {
  const naj = najwiekszyModul(v);

  return v.map((q) => q / naj);
};

const zlozenie = (wektory: Macierz, wspolczynniki: readonly number[]): number[] => zNajwiekszaJeden(macierzRazyWektor(transponowana(wektory), wspolczynniki));

function postacieWlasne(K: Macierz, MW: Macierz, ile: number): ReturnType<typeof problemWlasny> {
  const wPodprzestrzeni = ile + ZAPAS_POSTACI;

  if (wPodprzestrzeni >= K.length) return problemWlasny(odwrotna(K), MW);

  const rozwiaz = rozkladSymetryczny(K);
  const razyMasa = mnozenieRzadkiej(MW);
  let wektory = startowe(K, MW, wPodprzestrzeni);
  let poprzednie: number[] = [];

  for (let obieg = 0; obieg < NAJWIECEJ_OBIEGOW; obieg++) {
    const sily = wektory.map(razyMasa);
    const ugiete = sily.map(rozwiaz);
    const male = problemWlasny(odwrotna(iloczynMacierzy(ugiete, transponowana(sily))), iloczynMacierzy(ugiete, transponowana(ugiete.map(razyMasa))));
    const omegi2 = male.slice(0, ile).map(({ omega2 }) => omega2);

    wektory = male.map(({ A }) => zlozenie(ugiete, A));

    if (obieg > 0 && omegi2.every((v, i) => Math.abs(v - wymagane(poprzednie[i], 'poprzednie przybliżenie')) <= ZBIEGLO * v)) return omegi2.map((omega2, i) => ({ omega2, A: wymagane(wektory[i], 'postać') }));
    poprzednie = omegi2;
  }

  return problemWlasny(odwrotna(K), MW).slice(0, ile);
}

function zlozona(n: number, elementy: readonly { numery: readonly number[]; M: Macierz }[]): number[][] {
  const suma = Array.from({ length: n }, () => new Map<number, number>());

  for (const { numery, M: elementu } of elementy) {
    const kolumny = numery.map((j, b) => ({ j, b }));

    for (const [a, i] of numery.entries()) for (const { j, b } of kolumny) {
      const wiersz = wymagane(suma[i], 'wiersz macierzy układu');
      wiersz.set(j, (wiersz.get(j) ?? 0) + wymagane(elementu[a]?.[b], 'wyraz macierzy elementu'));
    }
  }

  return suma.map((wiersz) => Array.from({ length: n }, (_, j) => wiersz.get(j) ?? 0));
}

export function drganiaZMasa(zadany: Uklad, miKgM: (pret: string) => number, ilePostaci = Infinity): WynikDrganZMasa {
  const wynik = metodaMacierzowa({ ...zadany, obciazenia: [] });

  if (!wynik.ok) return wynik;
  const { metoda } = wynik;

  const elementy = metoda.elementy.map((e): MasaElementu & { numery: number[]; masaT: number } => {
    const mi = miKgM(e.id);
    const wyrazy = wyrazyMasy(e);
    const lokalna = wyrazy.map((w) => w.map((q) => (q ? (mi * e.L * q.k * e.L ** q.potegaL) / MIANOWNIK / KG_W_T : 0)));

    return { element: e, miKgM: mi, wyrazy, lokalna, M: wOsiach(lokalna, e.T), numery: e.numery, masaT: (mi * e.L) / KG_W_T };
  });

  const { wolne } = metoda;

  if (wolne.length === 0) return { ok: false, powod: 'Każdy węzeł jest tu utwierdzony. Przy jednym elemencie na pręt nie ma wtedy czego liczyć, więc postaw węzeł w środku pręta.' };
  const [K, MW] = [wybraneWyrazy(metoda.K, wolne), wybraneWyrazy(zlozona(metoda.przemieszczenia.length, elementy), wolne)];

  const [pierwsza, ...dalsze] = postacieWlasne(K, MW, ilePostaci).map(({ omega2, A }): PostacDrgan => {
    const amplitudy = new Map(wolne.map((i, k) => [i, wymagane(A[k], 'amplituda')]));
    const przesuwy = metoda.przemieszczenia.map(({ co }, i) => (co === 'fi' ? 0 : amplitudy.get(i) ?? 0));
    const najwiekszyPrzesuw = przesuwy.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
    const przez = Math.abs(najwiekszyPrzesuw) > PRAWIE_ZERO ? najwiekszyPrzesuw : 1;

    return { omega: Math.sqrt(omega2), q: metoda.przemieszczenia.map((_, i) => (amplitudy.get(i) ?? 0) / przez) };
  });

  if (!pierwsza) return { ok: false, powod: 'Problem własny nie ma tu rozwiązania.' };

  return { ok: true, drgania: { metoda, uwagi: metoda.uwagi, elementy, K, M: MW, masaT: elementy.reduce((s, e) => s + e.masaT, 0), postacie: [pierwsza, ...dalsze] } };
}

const PRAWIE_ZERO = 1e-6;

export interface RuchPunktu {
  u: number;
  v: number;
}

export function ruchElementu({ typ, L, T, numery, swoje }: Element, q: readonly number[]): (x: number) => RuchPunktu {
  const swojeQ = numery.map((i) => wymagane(q[i], 'przemieszczenie węzła'));
  const lokalne = T.map((wiersz) => iloczynSkalarny(wiersz, swojeQ));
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

interface Podzielony {
  wezly: Uklad['wezly'];
  prety: Uklad['prety'];
}

function podzielony(p: Uklad['prety'][number], ile: number, wezel: (id: string) => Uklad['wezly'][number]): Podzielony {
  const [a, b] = [wezel(p.od), wezel(p.do)];
  const { koniecOd, koniecDo, ...reszta } = p;
  const nazwa = (k: number): string => (k === 0 ? p.od : k === ile ? p.do : `${p.id}~${k}`);
  const kolejne = Array.from({ length: ile }, (_, i) => i + 1);

  return {
    wezly: kolejne.slice(0, -1).map((k) => ({ id: nazwa(k), x: a.x + ((b.x - a.x) * k) / ile, y: a.y + ((b.y - a.y) * k) / ile, z: a.z + ((b.z - a.z) * k) / ile })),
    prety: kolejne.map((k) => ({ ...reszta, id: `${p.id}~${k}`, od: nazwa(k - 1), do: nazwa(k), ...(k === 1 && koniecOd && { koniecOd }), ...(k === ile && koniecDo && { koniecDo }) })),
  };
}

export function podzielPrety(uklad: Uklad, ile: number): Uklad {
  const wezly = new Map(uklad.wezly.map((w) => [w.id, w]));
  const nowe = uklad.prety.map((p) => podzielony(p, ile, (id) => wymagane(wezly.get(id), `węzeł ${id}`)));

  return { ...uklad, obciazenia: [], wezly: [...uklad.wezly, ...nowe.flatMap((n) => n.wezly)], prety: nowe.flatMap((n) => n.prety) };
}
