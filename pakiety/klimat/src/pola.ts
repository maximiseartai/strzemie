/**
 * Pola ciśnienia na ścianach i dachu, PN-EN 1991-1-4, rysunki 7.5, 7.6 i 7.8. Pole to prostokąt na rzucie hali: x w poprzek od lewego okapu,
 * y wzdłuż od szczytu, przy którym stoi rama. Dzięki temu wiatr z lewej, z prawej i wzdłuż to te same prostokąty, tylko odbite.
 */
import type { Wiersze } from './interpolacja.ts';

export interface Pole {
  nazwa: string;
  x: readonly [number, number];
  y: readonly [number, number];
  /** c_pe,10. */
  c: number;
}

/** Tablica 7.1, kolumny c_pe,10 zależnie od h/d. Boki A, B i C mają zawsze te same wartości. */
export const SCIANA: { D: Wiersze; E: Wiersze; A: number; B: number; C: number } = {
  D: [[0.25, 0.7], [1, 0.8], [5, 0.8]],
  E: [[0.25, -0.3], [1, -0.5], [5, -0.7]],
  A: -1.2, B: -0.8, C: -0.5,
};

/** 7.2.2(3): ile zostaje z wypadkowej ścian D i E. */
export const KORELACJA: Wiersze = [[1, 0.85], [5, 1]];

/** Tablica 7.2: ostre krawędzie, a z attyką zależnie od h_p/h. Pole I ma obie wartości ±0,2. */
export const DACH_PLASKI = { ostre: { F: -1.8, G: -1.2, H: -0.7 }, attyka: { F: [[0.025, -1.6], [0.05, -1.4], [0.1, -1.2]], G: [[0.025, -1.1], [0.05, -0.9], [0.1, -0.8]], H: [[0.025, -0.7], [0.1, -0.7]] } } as const satisfies
  { ostre: Record<string, number>; attyka: Record<string, Wiersze> };

/**
 * Tablica 7.4a, wiatr w poprzek kalenicy. Połać nawietrzna to F, G i H, zawietrzna I i J. Na każdej wszystkie wartości są najmniejsze albo wszystkie
 * największe. Powyżej 45° zostaje na połaci nawietrznej samo parcie, a na zawietrznej samo ssanie.
 *
 * Przy 5° tablica ma dla pola I tylko −0,6, a dla J także +0,2. Na jednej połaci nie wolno mieszać znaków, więc w parze z J = +0,2 bierzemy I = 0,
 * tak jak tablica przy 15°. Schemat ze ssaniem i tak jest liczony osobno.
 */
export const DWUSPADOWY_W_POPRZEK = {
  nawietrzna: {
    ssanie: { F: [[5, -1.7], [15, -0.9], [30, -0.5], [45, 0]], G: [[5, -1.2], [15, -0.8], [30, -0.5], [45, 0]], H: [[5, -0.6], [15, -0.3], [30, -0.2], [45, 0]] },
    parcie: {
      F: [[5, 0], [15, 0.2], [30, 0.7], [45, 0.7], [60, 0.7], [75, 0.8]], G: [[5, 0], [15, 0.2], [30, 0.7], [45, 0.7], [60, 0.7], [75, 0.8]],
      H: [[5, 0], [15, 0.2], [30, 0.4], [45, 0.6], [60, 0.7], [75, 0.8]],
    },
  },
  zawietrzna: {
    ssanie: { J: [[5, -0.6], [15, -1], [30, -0.5], [45, -0.3], [60, -0.3], [75, -0.3]], I: [[5, -0.6], [15, -0.4], [30, -0.4], [45, -0.2], [60, -0.2], [75, -0.2]] },
    parcie: { J: [[5, 0.2], [15, 0], [30, 0], [45, 0]], I: [[5, 0], [15, 0], [30, 0], [45, 0]] },
  },
} as const satisfies Record<string, Record<'ssanie' | 'parcie', Record<string, Wiersze>>>;

/** Tablica 7.4b, wiatr wzdłuż kalenicy. */
export const DWUSPADOWY_WZDLUZ = {
  F: [[5, -1.6], [15, -1.3], [30, -1.1], [45, -1.1], [60, -1.1], [75, -1.1]], G: [[5, -1.3], [15, -1.3], [30, -1.4], [45, -1.4], [60, -1.2], [75, -1.2]],
  H: [[5, -0.7], [15, -0.6], [30, -0.8], [45, -0.9], [60, -0.8], [75, -0.8]], I: [[5, -0.6], [15, -0.5], [30, -0.5], [45, -0.5], [60, -0.5], [75, -0.5]],
} as const satisfies Record<string, Wiersze>;

const przytnij = (pola: Pole[], d: number, L: number): Pole[] => pola
  .map((p): Pole => ({ ...p, x: [Math.max(0, p.x[0]), Math.min(d, p.x[1])], y: [Math.max(0, p.y[0]), Math.min(L, p.y[1])] }))
  .filter(({ x, y }) => x[1] - x[0] > 1e-9 && y[1] - y[0] > 1e-9);

/** Rysunek 7.6, wiatr z lewej. @param c współczynniki pól */
export function polaPlaskiego(d: number, L: number, e: number, c: Record<'F' | 'G' | 'H' | 'I', number>): Pole[] {
  return przytnij([
    { nazwa: 'F', x: [0, e / 10], y: [0, e / 4], c: c.F }, { nazwa: 'G', x: [0, e / 10], y: [e / 4, L - e / 4], c: c.G }, { nazwa: 'F', x: [0, e / 10], y: [L - e / 4, L], c: c.F },
    { nazwa: 'H', x: [e / 10, e / 2], y: [0, L], c: c.H }, { nazwa: 'I', x: [e / 2, d], y: [0, L], c: c.I },
  ], d, L);
}

/** Rysunek 7.8b, wiatr z lewej. Na wąskiej hali pas przy okapie kończy się najdalej na kalenicy. */
export function polaDwuspadowego(d: number, L: number, e: number, c: Record<'F' | 'G' | 'H' | 'I' | 'J', number>): Pole[] {
  const [k, pas] = [d / 2, Math.min(e / 10, d / 2)];
  return przytnij([
    { nazwa: 'F', x: [0, pas], y: [0, e / 4], c: c.F }, { nazwa: 'G', x: [0, pas], y: [e / 4, L - e / 4], c: c.G }, { nazwa: 'F', x: [0, pas], y: [L - e / 4, L], c: c.F },
    { nazwa: 'H', x: [pas, k], y: [0, L], c: c.H }, { nazwa: 'J', x: [k, k + pas], y: [0, L], c: c.J }, { nazwa: 'I', x: [k + pas, d], y: [0, L], c: c.I },
  ], d, L);
}

/** Wiatr wzdłuż hali, rysunki 7.6 i 7.8c. Pas F, G, H, I biegnie wtedy od szczytu, a układ jest ten sam dla dachu płaskiego i dwuspadowego. */
export const polaWzdluz = (d: number, L: number, e: number, c: Record<'F' | 'G' | 'H' | 'I', number>): Pole[] =>
  polaPlaskiego(L, d, e, c).map((p) => ({ ...p, x: p.y, y: p.x }));

/** Rysunek 7.5: ściana równoległa do wiatru. */
export const polaBoku = (L: number, e: number): Pole[] => przytnij([
  { nazwa: 'A', x: [0, 1], y: [0, e / 5], c: SCIANA.A }, { nazwa: 'B', x: [0, 1], y: [e / 5, e], c: SCIANA.B }, { nazwa: 'C', x: [0, 1], y: [e, L], c: SCIANA.C },
], 1, L);

export const odbijX = (pola: readonly Pole[], d: number): Pole[] => pola.map((p) => ({ ...p, x: [d - p.x[1], d - p.x[0]] }));
export const odbijY = (pola: readonly Pole[], L: number): Pole[] => pola.map((p) => ({ ...p, y: [L - p.y[1], L - p.y[0]] }));

/** Kawałek ramy, na którym c_pe jest stałe, i pola, z których się składa. */
export interface Kawalek {
  od: number;
  do: number;
  /** Średnia ważona szerokością, z której rama zbiera z każdego pola. */
  c: number;
  skladniki: { nazwa: string; c: number; b: number }[];
}

/** Co rama zbiera z pasma `y1` do `y2`, kolejno wzdłuż dachu. */
export function zbierz(pola: readonly Pole[], [y1, y2]: readonly [number, number]): Kawalek[] {
  const wPasmie = pola.map((p) => ({ ...p, b: Math.min(y2, p.y[1]) - Math.max(y1, p.y[0]) })).filter((p) => p.b > 1e-9);
  const granice = [...new Set(wPasmie.flatMap((p) => p.x))].sort((a, b) => a - b).filter((x, i, t) => i === 0 || x - t[i - 1]! > 1e-9);
  const kawalki: Kawalek[] = [];
  for (let i = 1; i < granice.length; i++) {
    const [od, dokad] = [granice[i - 1]!, granice[i]!];
    const srodek = (od + dokad) / 2;
    const tutaj = wPasmie.filter((p) => p.x[0] < srodek && srodek < p.x[1]);
    // Dwa pasy pola F po obu stronach hali to dla rachunku jedno pole.
    const skladniki = [...new Set(tutaj.map((p) => p.nazwa))].map((nazwa) => {
      const swoje = tutaj.filter((p) => p.nazwa === nazwa);
      return { nazwa, c: swoje[0]!.c, b: swoje.reduce((s, p) => s + p.b, 0) };
    });
    const c = skladniki.reduce((s, p) => s + p.c * p.b, 0) / (y2 - y1);
    const poprzedni = kawalki.at(-1);
    const nazwy = (k: Kawalek['skladniki']) => k.map((p) => p.nazwa).join();
    if (poprzedni && Math.abs(poprzedni.c - c) < 1e-12 && nazwy(poprzedni.skladniki) === nazwy(skladniki)) poprzedni.do = dokad;
    else kawalki.push({ od, do: dokad, c, skladniki });
  }
  return kawalki;
}
