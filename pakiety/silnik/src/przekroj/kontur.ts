/**
 * Brzeg figury z odcinków i łuków okręgu. Osie jak na rysunku: x w prawo, y w górę, mm. Materiał leży po lewej stronie kierunku ruchu,
 * więc obrys biegnie przeciwnie do wskazówek zegara, a brzeg otworu zgodnie z nimi.
 */
import { kolejnePary, paryWKolo } from '../krotki.ts';

export interface XY {
  x: number;
  y: number;
}

/** Łuk okręgu: środek, promień, kąt początku i kąt obrotu w radianach. Dodatni obrót biegnie przeciwnie do wskazówek zegara. */
export interface Luk {
  s: XY;
  r: number;
  od: number;
  kat: number;
}

export interface Krawedz {
  a: XY;
  b: XY;
  luk?: Luk;
}

export interface KrawedzLuku extends Krawedz {
  luk: Luk;
}

export type Kontur = Krawedz[];

export const odcinek = (a: XY, b: XY): Krawedz => ({ a, b });
export const naLuku = ({ s, r, od, kat }: Luk, t: number): XY => ({ x: s.x + r * Math.cos(od + kat * t), y: s.y + r * Math.sin(od + kat * t) });

export const luk = (s: XY, r: number, od: number, kat: number): KrawedzLuku => {
  const l = { s, r, od, kat };
  return { a: naLuku(l, 0), b: naLuku(l, 1), luk: l };
};

/** Zamknięta łamana. */
export const wielokatZ = (punkty: readonly XY[]): Kontur => paryWKolo(punkty).map(([a, b]) => odcinek(a, b));

/** Łączy krawędzie odcinkami, a zerowe pomija. */
export function zamknij(krawedzie: readonly (Krawedz | XY)[]): Kontur {
  const wynik: Kontur = [];
  let ostatni: XY | null = null;
  const doPunktu = (p: XY) => {
    if (ostatni && Math.hypot(p.x - ostatni.x, p.y - ostatni.y) > 1e-9) wynik.push(odcinek(ostatni, p));
    ostatni = p;
  };
  for (const k of krawedzie) {
    if ('a' in k) {
      if (k.luk && k.luk.r <= 1e-9) {
        doPunktu(k.a);
        continue;
      }
      doPunktu(k.a);
      wynik.push(k);
      ostatni = k.b;
    } else doPunktu(k);
  }

  const [pierwszy] = krawedzie;

  if (pierwszy) doPunktu('a' in pierwszy ? pierwszy.a : pierwszy);

  return wynik;
}

/** Przesunięcie, obrót i odbicie w poziomie, w tej kolejności: najpierw odbicie, potem obrót. */
export interface Ulozenie {
  x: number;
  y: number;
  /** Stopnie, przeciwnie do wskazówek zegara. */
  obrot: number;
  odbity: boolean;
}

/** Dokładne wartości dla wielokrotności 90°, żeby krawędzie obróconych klocków stykały się co do bitu. */
function sinCos(stopnie: number): [number, number] {
  const cwiartka = ((stopnie % 360) + 360) % 360;

  switch (cwiartka) {
    case 0: return [0, 1];
    case 90: return [1, 0];
    case 180: return [0, -1];
    case 270: return [-1, 0];
    default: {
      const a = (stopnie * Math.PI) / 180;

      return [Math.sin(a), Math.cos(a)];
    }
  }
}

export function ulozPunkt(u: Ulozenie, p: XY): XY {
  const [s, c] = sinCos(u.obrot);
  const x = u.odbity ? -p.x : p.x;
  return { x: u.x + x * c - p.y * s, y: u.y + x * s + p.y * c };
}

export function ulozKontur(u: Ulozenie, kontur: Kontur): Kontur {
  const obrot = (u.obrot * Math.PI) / 180;
  const przenies = (k: Krawedz): Krawedz => {
    const [a, b] = [ulozPunkt(u, k.a), ulozPunkt(u, k.b)];
    if (!k.luk) return { a, b };
    const { r, od, kat } = k.luk;
    return { a, b, luk: { s: ulozPunkt(u, k.luk.s), r, od: (u.odbity ? Math.PI - od : od) + obrot, kat: u.odbity ? -kat : kat } };
  };
  const wynik = kontur.map(przenies);
  // Odbicie odwraca kierunek obiegu, a materiał ma zostać po lewej.
  return u.odbity ? wynik.reverse().map(odwrocona) : wynik;
}

export const odwroconyLuk = ({ a, b, luk: l }: KrawedzLuku): KrawedzLuku => ({ a: b, b: a, luk: { ...l, od: l.od + l.kat, kat: -l.kat } });

export const odwrocona = ({ a, b, luk: l }: Krawedz): Krawedz => (l ? odwroconyLuk({ a, b, luk: l }) : { a: b, b: a });

// ---------------------------------------------------------------- całki po polu

/** Pole i momenty względem początku układu: ∫x, ∫y, ∫x², ∫y², ∫xy. */
export interface Calki {
  A: number;
  Sx: number;
  Sy: number;
  Ixx: number;
  Iyy: number;
  Ixy: number;
}

export const ZERO: Calki = { A: 0, Sx: 0, Sy: 0, Ixx: 0, Iyy: 0, Ixy: 0 };
export const suma = (a: Calki, b: Calki, znak = 1): Calki =>
  ({ A: a.A + znak * b.A, Sx: a.Sx + znak * b.Sx, Sy: a.Sy + znak * b.Sy, Ixx: a.Ixx + znak * b.Ixx, Iyy: a.Iyy + znak * b.Iyy, Ixy: a.Ixy + znak * b.Ixy });

/** Węzły i wagi Gaussa na [0, 1]. Trzy są ścisłe dla odcinka (stopień 4), a osiem na ćwiartce okręgu daje błąd na poziomie zaokrągleń. */
const GAUSS_3 = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]] as const;

const GAUSS_8 = ([[0.1834346424956498, 0.362683783378362], [0.525532409916329, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]] as const)
  .flatMap(([t, w]): [number, number][] => [[(1 - t) / 2, w / 2], [(1 + t) / 2, w / 2]]);

/**
 * Udział krawędzi w całkach po polu, z twierdzenia Greena: każda całka jest obiegiem ∮ f(x, y) dy. Poziomy odcinek nie wnosi nic.
 * Łuk nie jest zamieniany na wielokąt.
 */
export function calkiKrawedzi({ a, b, luk: l }: Krawedz): Calki {
  const w = { ...ZERO };
  const dodaj = (x: number, y: number, dy: number) => {
    w.A += x * dy;
    w.Sx += (x * x * dy) / 2;
    w.Sy += x * y * dy;
    w.Ixx += (x * x * x * dy) / 3;
    w.Iyy += x * y * y * dy;
    w.Ixy += (x * x * y * dy) / 2;
  };
  if (!l) {
    for (const [t, waga] of GAUSS_3) dodaj(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, (b.y - a.y) * waga);
    return w;
  }
  const n = Math.ceil(Math.abs(l.kat) / (Math.PI / 2) - 1e-9);
  for (let i = 0; i < n; i++) for (const [t, waga] of GAUSS_8) {
    const u = (i + t) / n;
    const p = naLuku(l, u);
    dodaj(p.x, p.y, ((l.r * Math.cos(l.od + l.kat * u) * l.kat) / n) * waga);
  }
  return w;
}

export const calkiKonturow = (kontury: readonly Kontur[]): Calki => kontury.reduce((s, k) => k.reduce((t, q) => suma(t, calkiKrawedzi(q)), s), ZERO);

/** Prostokąt opisany na figurze. */
export interface Ramka {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function ramkaKonturow(kontury: readonly Kontur[]): Ramka {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const dodaj = ({ x, y }: XY) => {
    r.x0 = Math.min(r.x0, x);
    r.y0 = Math.min(r.y0, y);
    r.x1 = Math.max(r.x1, x);
    r.y1 = Math.max(r.y1, y);
  };
  for (const kontur of kontury) for (const k of kontur) for (const q of monotoniczne(k)) {
    dodaj(q.a);
    dodaj(q.b);
  }
  return r;
}

/** Dzieli łuk tam, gdzie jego styczna jest pozioma albo pionowa. Każda część idzie wtedy stale w jedną stronę i w x, i w y. */
export function monotoniczne(k: Krawedz): Krawedz[] {
  if (!k.luk) return [k];
  const { s, r, od, kat } = k.luk;
  const [min, max] = kat > 0 ? [od, od + kat] : [od + kat, od];
  const ciecia: number[] = [];
  for (let i = Math.ceil(min / (Math.PI / 2) - 1e-9); i * (Math.PI / 2) <= max + 1e-9; i++) {
    const c = i * (Math.PI / 2);
    if (c > min + 1e-9 && c < max - 1e-9) ciecia.push(c);
  }
  const katy = [min, ...ciecia, max];
  if (kat < 0) katy.reverse();
  // Na końcach zostają te same punkty co w sąsiednich krawędziach, a w miejscach podziału współrzędna skrajna jest dokładna.
  const podzial = katy.map((q, i) => ({ q, punkt: i === 0 ? k.a : i === katy.length - 1 ? k.b : skrajny(s, r, Math.round(q / (Math.PI / 2))) }));

  return kolejnePary(podzial).map(([p1, p2]) => ({ a: p1.punkt, b: p2.punkt, luk: { s, r, od: p1.q, kat: p2.q - p1.q } }));
}

const skrajny = (s: XY, r: number, cwiartka: number): XY => {
  const [dy, dx] = sinCos(90 * cwiartka);

  return { x: s.x + dx * r, y: s.y + dy * r };
};
