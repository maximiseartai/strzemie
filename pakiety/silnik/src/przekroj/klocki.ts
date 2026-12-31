/**
 * Przekrój ułożony z klocków: figur i kształtowników z tablic, dodawanych albo odejmowanych, w dowolnym położeniu i obrocie.
 *
 * Osie jak na rysunku: x w prawo, y w górę, mm. Na ekranie i w krokach nazywają się y i z, tak jak w reszcie programu.
 * Każdy klocek liczy się osobno, dokładnie, także z łukami, a całość to suma, w której klocek odjęty ma minus. Tak samo liczy się to na kartce,
 * więc dwa klocki, które na siebie zachodzą, liczą wspólne pole dwa razy. Mówi o tym `uwagiKlockow`.
 */
import { z } from 'zod';
import {
  calkiKonturow, luk, ramkaKonturow, suma, ulozKontur, wielokatZ, zamknij, ZERO, type Calki, type Kontur, type Ramka, type XY,
} from './kontur.ts';
import { konturyProfilu, okrag, profil, PROFILE } from './profile.ts';

const wymiar = z.number().positive().max(1e5);
const polozenie = z.number().min(-1e6).max(1e6);

export const zKsztaltKlocka = z.discriminatedUnion('rodzaj', [
  z.object({ rodzaj: z.literal('prostokat'), b: wymiar, h: wymiar }),
  /** `wierzcholek` to odległość wierzchołka od lewego końca podstawy: 0 = kąt prosty z lewej, b/2 = trójkąt równoramienny. */
  z.object({ rodzaj: z.literal('trojkat'), b: wymiar, h: wymiar, wierzcholek: polozenie }),
  z.object({ rodzaj: z.literal('kolo'), d: wymiar }),
  /** Płaskim bokiem w dół. */
  z.object({ rodzaj: z.literal('polkole'), r: wymiar }),
  /** Z kątem prostym na dole z lewej. */
  z.object({ rodzaj: z.literal('cwiercKole'), r: wymiar }),
  z.object({ rodzaj: z.literal('wielokat'), punkty: z.array(z.object({ x: polozenie, y: polozenie })).min(3).max(60) }),
  z.object({ rodzaj: z.literal('profil'), nazwa: z.string().refine((n) => PROFILE.has(n), 'Nie ma takiego profilu.'), polowa: z.boolean() }),
]);

export const zKlocek = z.object({
  id: z.string().min(1).max(40),
  ksztalt: zKsztaltKlocka,
  /** Położenie środka prostokąta opisanego na nieobróconym klocku. */
  x: polozenie,
  y: polozenie,
  /** Stopnie, przeciwnie do wskazówek zegara. */
  obrot: z.number().min(-360).max(360),
  /** Odbity w poziomie, zanim się obróci. */
  odbity: z.boolean(),
  /** Otwór albo wycięcie. */
  odjety: z.boolean(),
});

const liczba = z.number().min(-1e9).max(1e9);

/** Cały dokument: przekrój z jednego materiału i to, co na niego działa. */
export const zPrzekrojZKlockow = z.object({
  klocki: z.array(zKlocek).max(60),
  /** kN i kNm, znaki jak w `SilyKlockow`. */
  sily: z.object({ N: liczba, M: liczba, Mbok: liczba, V: liczba, Vbok: liczba, Ms: liczba.optional() }),
  /** E w GPa, f w MPa. */
  material: z.object({ rodzaj: z.enum(['stal', 'drewno', 'wlasny']), E: z.number().positive().max(1e4), nu: z.number().min(0).max(0.5), f: z.number().positive().max(1e5) }),
  /** Punkty, w których sprawdza się naprężenia, w układzie klocków. null = dobrane przez program. */
  punkty: z.array(z.object({ x: liczba, y: liczba })).max(8).nullable(),
  /** Siła próbna do rdzenia: kN bez znaku i mimośród w mm. null = dobrana przez program. */
  proba: z.object({ P: z.number().min(0).max(1e9), wBok: liczba, wGore: liczba, tylkoSciskanie: z.boolean().optional() }).nullable(),
  dlugoscSkrecanaM: z.number().positive().max(1e3).optional(),
  /** Pręt ściskany osiowo: długość w m, współczynniki długości wyboczeniowej wokół y i z oraz granica proporcjonalności w MPa. E i f są z materiału. */
  slup: z.object({ L: z.number().positive().max(1e3), miY: z.number().positive().max(10), miZ: z.number().positive().max(10), RH: z.number().positive().max(1e5), podane: z.object({ poleCm2: z.number().positive().max(1e6), IyCm4: z.number().positive().max(1e10), IzCm4: z.number().positive().max(1e10) }).optional() }).optional(),
});

export type PrzekrojZKlockow = z.infer<typeof zPrzekrojZKlockow>;
export type KsztaltKlocka = z.infer<typeof zKsztaltKlocka>;
export type RodzajKlocka = KsztaltKlocka['rodzaj'];
export type Klocek = z.infer<typeof zKlocek>;

function surowyKontur(k: KsztaltKlocka): Kontur[] {
  switch (k.rodzaj) {
    case 'prostokat':
      return [wielokatZ([{ x: 0, y: 0 }, { x: k.b, y: 0 }, { x: k.b, y: k.h }, { x: 0, y: k.h }])];
    case 'trojkat':
      return [wielokatZ([{ x: 0, y: 0 }, { x: k.b, y: 0 }, { x: k.wierzcholek, y: k.h }])];
    case 'kolo':
      return [okrag(k.d / 2)];
    case 'polkole':
      return [zamknij([{ x: k.r, y: 0 }, luk({ x: 0, y: 0 }, k.r, 0, Math.PI), { x: -k.r, y: 0 }])];
    case 'cwiercKole':
      return [zamknij([{ x: 0, y: 0 }, { x: k.r, y: 0 }, luk({ x: 0, y: 0 }, k.r, 0, Math.PI / 2)])];
    case 'wielokat': {
      const kontur = wielokatZ(k.punkty);
      // Kto klika punkty zgodnie z zegarem, dostaje ten sam przekrój, a nie pole ujemne.
      return [calkiKonturow([kontur]).A < 0 ? wielokatZ(k.punkty.toReversed()) : kontur];
    }
    case 'profil':
      return konturyProfilu(profil(k.nazwa), k.polowa);
    default:
      return k satisfies never;
  }
}

const lokalne = new WeakMap<KsztaltKlocka, { kontury: Kontur[]; b: number; h: number; srodek: XY }>();

/** Brzeg klocka wokół środka prostokąta, który go opisuje. Zależy tylko od kształtu, więc w trakcie przesuwania nie liczy się od nowa. */
function lokalny(k: KsztaltKlocka) {
  let wynik = lokalne.get(k);
  if (!wynik) {
    const kontury = surowyKontur(k);
    const { x0, y0, x1, y1 } = ramkaKonturow(kontury);
    const srodek = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    wynik = { kontury: kontury.map((q) => ulozKontur({ x: -srodek.x, y: -srodek.y, obrot: 0, odbity: false }, q)), b: x1 - x0, h: y1 - y0, srodek };
    lokalne.set(k, wynik);
  }
  return wynik;
}

/** Szerokość i wysokość nieobróconego klocka, mm. */
export const wymiaryKlocka = (k: KsztaltKlocka): { b: number; h: number } => lokalny(k);
/** Środek opisanego prostokąta w układzie, w którym zapisane są punkty wielokąta. */
export const srodekWielokata = (k: KsztaltKlocka): XY => lokalny(k).srodek;

const ulozone = new WeakMap<Klocek, { kontury: Kontur[]; ramka: Ramka; calki: Calki }>();

function ulozony(k: Klocek) {
  let wynik = ulozone.get(k);
  if (!wynik) {
    const kontury = lokalny(k.ksztalt).kontury.map((q) => ulozKontur(k, q));
    wynik = { kontury, ramka: ramkaKonturow(kontury), calki: calkiKonturow(kontury) };
    ulozone.set(k, wynik);
  }
  return wynik;
}

/** Brzeg klocka na swoim miejscu. */
export const konturyKlocka = (k: Klocek): readonly Kontur[] => ulozony(k).kontury;
export const ramkaKlocka = (k: Klocek): Ramka => ulozony(k).ramka;

export function ramkaCalosci(klocki: readonly Klocek[]): Ramka {
  // Wycięcie nie poszerza przekroju. Dopóki nie ma niczego innego, pokazujemy choć je.
  const pelne = klocki.filter((k) => !k.odjety);
  return (pelne.length > 0 ? pelne : klocki).map(ramkaKlocka).reduce((a, b) =>
    ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
}

/** To, co jeden klocek wnosi do przekroju. Wszystkie wielkości mają już znak: w klocku odjętym są ujemne. */
export interface Wklad {
  klocek: Klocek;
  A: number;
  /** Środek ciężkości klocka. */
  x: number;
  y: number;
  /** Momenty statyczne względem osi początkowych: Sy = A·y, Sx = A·x. */
  Sx: number;
  Sy: number;
  /** Własne momenty względem osi przez środek klocka: ∫y², ∫x² i ∫xy. */
  wlasnyIx: number;
  wlasnyIy: number;
  wlasnyIxy: number;
  /** Odległość środka klocka od środka całości. */
  dx: number;
  dy: number;
  /** Część ze Steinera: A·dy², A·dx², A·dx·dy. */
  steinerIx: number;
  steinerIy: number;
  steinerIxy: number;
}

export interface Zlozony {
  wklady: Wklad[];
  A: number;
  /** Środek ciężkości. */
  x: number;
  y: number;
  /** ∫y² (zginanie w pionie), ∫x² (w bok) i ∫xy względem środka ciężkości. */
  Ix: number;
  Iy: number;
  Ixy: number;
}

/** null = nie ma klocków albo wycięcia zabrały całe pole. */
export function zlozKlocki(klocki: readonly Klocek[]): Zlozony | null {
  const calosc = klocki.reduce((s, k) => suma(s, ulozony(k).calki, k.odjety ? -1 : 1), ZERO);
  const { A } = calosc;
  if (!(A > 1e-6)) return null;
  const [x, y] = [calosc.Sx / A, calosc.Sy / A];
  const wklady = klocki.map((klocek): Wklad => {
    const c = ulozony(klocek).calki;
    const znak = klocek.odjety ? -1 : 1;
    const [xi, yi, Ai] = [c.Sx / c.A, c.Sy / c.A, znak * c.A];
    const [dx, dy] = [xi - x, yi - y];
    return {
      klocek, A: Ai, x: xi, y: yi, Sx: Ai * xi, Sy: Ai * yi, dx, dy,
      wlasnyIx: znak * (c.Iyy - c.A * yi * yi), wlasnyIy: znak * (c.Ixx - c.A * xi * xi), wlasnyIxy: znak * (c.Ixy - c.A * xi * yi),
      steinerIx: Ai * dy * dy, steinerIy: Ai * dx * dx, steinerIxy: Ai * dx * dy,
    };
  });
  const razem = (f: (w: Wklad) => number) => wklady.reduce((s, w) => s + f(w), 0);
  const [Ix, Iy, Ixy] = [razem((w) => w.wlasnyIx + w.steinerIx), razem((w) => w.wlasnyIy + w.steinerIy), razem((w) => w.wlasnyIxy + w.steinerIxy)];
  // Wycięcie większe niż przekrój, w którym leży, daje dodatnie pole, ale ujemny moment.
  if (!(Ix > 0 && Iy > 0 && Ix * Iy > Ixy * Ixy)) return null;
  return { wklady, A, x, y, Ix, Iy, Ixy: Math.abs(Ixy) < 1e-10 * (Ix + Iy) ? 0 : Ixy };
}
