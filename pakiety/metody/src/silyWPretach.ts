/**
 * N, T i M każdego pręta zapisane wzorem w przedziałach, tak jak oddaje się je na kartce. Wielomiany są te same, z których powstaje wykres,
 * tylko x liczy się od wybranego końca, a siła poprzeczna ma znak z zajęć: dodatnia obraca kawałek pręta zgodnie z zegarem.
 */
import { wzorPrzedzialu } from '@strzemie/silnik';
import { miejscaZerowe, pochodna, przedzialyPreta, wartosc, type Rachunek } from '@strzemie/uklady';

export const SILY_PRETA = ['N', 'T', 'M'] as const;
export type SilaPreta = (typeof SILY_PRETA)[number];

export interface PunktPrzedzialu {
  x: number;
  N: number;
  T: number;
  M: number;
  /** Moment jest tu większy albo mniejszy niż tuż obok. */
  ekstremum: boolean;
}

export interface PrzedzialPreta {
  /** m od końca, od którego liczy się x. */
  od: number;
  do: number;
  /** Współczynniki przy potęgach (x − od), kN i kNm. */
  wspolczynniki: Record<SilaPreta, number[]>;
  /** Brzegi, miejsca zerowe T i ekstrema momentu. */
  punkty: PunktPrzedzialu[];
}

export interface WzoryPreta {
  nr: number;
  pret: string;
  L: number;
  /** Węzeł, od którego liczy się x, i ten na drugim końcu. */
  poczatek: string;
  koniec: string;
  /** Czy x biegnie przeciwnie do kierunku pręta w dokumencie. */
  odKonca: boolean;
  /** Największa siła w układzie, kN albo kNm. Od niej zależy, co jest już tylko zaokrągleniem. */
  skala: number;
  przedzialy: PrzedzialPreta[];
}

/** Mniejszy ułamek największej siły w układzie to zaokrąglenie. */
const SLAD = 1e-7;

/** Współczynniki a(s + znak·t) przy potęgach t. */
function przesun(a: ArrayLike<number>, s: number, znak: 1 | -1): number[] {
  return Array.from(a, (_, k) => {
    let suma = 0;
    for (let j = a.length - 1, dwumian; j >= k; j--) {
      dwumian = 1;
      for (let i = 0; i < k; i++) dwumian = (dwumian * (j - i)) / (i + 1);
      suma += dwumian * a[j]! * s ** (j - k);
    }
    return suma * (znak === -1 && k % 2 ? -1 : 1);
  });
}

/** Najwyższa potęga: obciążenie trapezowe daje moment trzeciego stopnia. */
const STOPIEN: Record<SilaPreta, number> = { N: 2, T: 2, M: 3 };

type Surowy = Pick<PrzedzialPreta, 'od' | 'do' | 'wspolczynniki'>;
const w = (p: Surowy, q: SilaPreta, x: number): number => wartosc(Float64Array.from(p.wspolczynniki[q]), x - p.od);
/** Tam, gdzie siła przechodzi przez zero, zostaje z rachunku resztka, która na ekranie wyglądałaby jak wynik. */
const bezResztek = (v: number, skala: number): number => (Math.abs(v) < SLAD * skala ? 0 : v);
const wszystkie = (p: Surowy, x: number, skala: number) => ({ N: bezResztek(w(p, 'N', x), skala), T: bezResztek(w(p, 'T', x), skala), M: bezResztek(w(p, 'M', x), skala) });

/** @param odwrocone pręty, na których ktoś woli liczyć x od drugiego końca */
export function silyWPretach(r: Rachunek, odwrocone: ReadonlySet<string> = new Set()): WzoryPreta[] {
  const { model } = r.wynik;
  const surowe = model.prety.map((p, nr) => {
    const zgodny = p.osie[0]! * p.osie[4]! - p.osie[1]! * p.osie[3]! > 0;
    // Od tego końca T jest pochodną momentu, tak jak w belce liczonej od lewej.
    const odKonca = zgodny === odwrocone.has(p.dane.id);
    const [N, V, M] = (['N', 'V', 'M'] as const).map((q) => przedzialyPreta(r.wynik, r.stan, nr, q)) as [ReturnType<typeof przedzialyPreta>, ReturnType<typeof przedzialyPreta>, ReturnType<typeof przedzialyPreta>];
    const przedzialy = M.map((m, j): Surowy => {
      const h = m.do - m.od;
      const wzor = (a: ArrayLike<number>, q: SilaPreta, znak = 1) => (odKonca ? przesun(a, h, -1) : Array.from(a)).slice(0, STOPIEN[q] + 1).map((v) => znak * v);
      return {
        ...(odKonca ? { od: p.L - m.do, do: p.L - m.od } : { od: m.od, do: m.do }),
        wspolczynniki: { N: wzor(N[j]!.a, 'N'), T: wzor(V[j]!.a, 'T', zgodny ? 1 : -1), M: wzor(m.a, 'M') },
      };
    });
    return { nr, p, odKonca, przedzialy: odKonca ? przedzialy.toReversed() : przedzialy };
  });
  const skala = surowe.reduce((s, { przedzialy }) => przedzialy.reduce((t, q) => SILY_PRETA.reduce((u, k) => Math.max(u, Math.abs(q.wspolczynniki[k][0]!), Math.abs(w(q, k, q.do))), t), s), 1e-9);
  return surowe.map(({ nr, p, odKonca, przedzialy }): WzoryPreta => {
    const gotowe = scal(przedzialy.map((q) => oczysc(q, skala)), skala);
    const [poczatek, koniec] = odKonca ? [p.dane.do, p.dane.od] : [p.dane.od, p.dane.do];
    return { nr, pret: p.dane.id, L: p.L, poczatek, koniec, odKonca, skala, przedzialy: gotowe.map((q, i) => ({ ...q, punkty: punkty(q, gotowe[i - 1], gotowe[i + 1], skala) })) };
  });
}

/** Wyraz, który na całym przedziale nic nie daje, jest zaokrągleniem i nie ma go we wzorze. */
const oczysc = (p: Surowy, skala: number): Surowy => ({
  ...p, wspolczynniki: Object.fromEntries(SILY_PRETA.map((q) => [q, p.wspolczynniki[q].map((v, k) => (Math.abs(v) * (p.do - p.od) ** k < SLAD * skala ? 0 : v))])) as Surowy['wspolczynniki'],
});

/** Granica, na której wzór się nie zmienia, pochodzi z obciążenia, którego teraz nie ma. */
function scal(przedzialy: readonly Surowy[], skala: number): Surowy[] {
  const wynik: Surowy[] = [];
  for (const p of przedzialy) {
    const a = wynik.at(-1);
    const ciagDalszy = a && SILY_PRETA.every((q) => przesun(a.wspolczynniki[q], a.do - a.od, 1).every((v, k) => Math.abs(v - p.wspolczynniki[q][k]!) * (p.do - p.od) ** k < 1e-7 * skala));
    if (ciagDalszy) wynik[wynik.length - 1] = { ...a, do: p.do };
    else wynik.push(p);
  }
  return wynik;
}

function punkty(p: Surowy, przed: Surowy | undefined, po: Surowy | undefined, skala: number): PunktPrzedzialu[] {
  const h = p.do - p.od;
  const [T, M] = [Float64Array.from(p.wspolczynniki.T), Float64Array.from(p.wspolczynniki.M)];
  const ekstrema = miejscaZerowe(pochodna(M), h).map((t) => p.od + t);
  const zera = miejscaZerowe(T, h).map((t) => p.od + t).filter((x) => !ekstrema.some((e) => Math.abs(e - x) < 1e-6 * h));
  const punkt = (x: number, ekstremum: boolean): PunktPrzedzialu => ({ x, ...wszystkie(p, x, skala), ekstremum });
  return [
    punkt(p.od, naGranicy(przed, p, skala)),
    ...[...ekstrema.map((x) => punkt(x, true)), ...zera.map((x) => punkt(x, false))].sort((a, b) => a.x - b.x),
    punkt(p.do, naGranicy(p, po, skala)),
  ];
}

/** Czy moment ma ekstremum tam, gdzie stykają się dwa przedziały: jego nachylenie zmienia tam znak, na przykład skokiem pod siłą. */
function naGranicy(a: Surowy | undefined, b: Surowy | undefined, skala: number): boolean {
  if (!a || !b) return false;
  const nachylenie = (p: Surowy, x: number) => wartosc(pochodna(Float64Array.from(p.wspolczynniki.M)), x - p.od);
  const zero = (v: number) => Math.abs(v) < 1e-7 * skala;
  const [na, nb] = [nachylenie(a, a.do), nachylenie(b, b.od)];
  return zero(w(a, 'M', a.do) - w(b, 'M', b.od)) && !zero(na) && !zero(nb) && na * nb < 0;
}

/** Prawa strona wzoru, na przykład 62,5 - 12(x - 2). Zapis i liczba cyfr są te same co w belce. */
export const wzorSily = ({ od, do: dokad, wspolczynniki: { N, T, M } }: PrzedzialPreta, q: SilaPreta): string =>
  wzorPrzedzialu({ od, do: dokad, V: q === 'N' ? N : T, M, zeraV: [], ekstrema: [] }, q === 'M' ? 'M' : 'V');

/** N, T i M w jednym miejscu pręta. @param x m od początku pręta w dokumencie. Na skoku liczy się strona bliżej końca, od którego biegnie x */
export function silyWPrzekroju(wzory: WzoryPreta, x: number): Omit<PunktPrzedzialu, 'ekstremum'> & { przedzial: number } {
  const s = Math.min(Math.max(wzory.odKonca ? wzory.L - x : x, 0), wzory.L);
  const nr = Math.max(wzory.przedzialy.findIndex((p) => s <= p.do + 1e-9), 0);
  const p = wzory.przedzialy[nr]!;
  return { x: s, przedzial: nr, ...wszystkie(p, s, wzory.skala) };
}

/** Największy moment co do wartości, a w układzie bez momentów największa siła podłużna. null = w prętach nie ma sił. */
export function najwiekszaSila(prety: readonly WzoryPreta[]): { co: 'M' | 'N'; wzory: WzoryPreta; punkt: PunktPrzedzialu } | null {
  for (const co of ['M', 'N'] as const) {
    const naj = prety.flatMap((q) => q.przedzialy.flatMap((p) => p.punkty.map((punkt) => ({ co, wzory: q, punkt })))).reduce<{ co: 'M' | 'N'; wzory: WzoryPreta; punkt: PunktPrzedzialu } | null>((a, b) => (!a || Math.abs(b.punkt[co]) > Math.abs(a.punkt[co]) + 1e-9 ? b : a), null);
    if (naj && Math.abs(naj.punkt[co]) > 1e-6) return naj;
  }
  return null;
}
