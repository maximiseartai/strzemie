import { konturyKlocka, PROFILE, zlozKlocki, wymagane, type IdSerii, type Klocek } from '@strzemie/silnik/wspolne';
import { wskaznikPlastyczny } from './plastyczny.ts';
import { przekrojDwuteowy, skrecanieZWyokragleniami, wycinkowyZPasow, type CechyPrzekroju, type PrzekrojDwuteowy } from './przekroj.ts';

export interface Ceownik extends CechyPrzekroju {
  rodzaj: 'ceownik';
  tw: number;
  tf: number;
  r: number;
  doSrodkaScinania: number;
  wycinkowa: number;
}

export interface Katownik extends CechyPrzekroju {
  rodzaj: 'katownik';
  t: number;
  doSrodkaScinania: number;
}

export interface RuraProstokatna extends CechyPrzekroju {
  rodzaj: 'ruraProstokatna';
  t: number;
  wskaznikSkrecania: number;
}

export interface RuraOkragla extends CechyPrzekroju {
  rodzaj: 'ruraOkragla';
  t: number;
}

export interface PrzekrojPelny extends CechyPrzekroju {
  rodzaj: 'pelny';
}

export interface PrzekrojPodany extends CechyPrzekroju {
  rodzaj: 'podany';
  AvZ: number;
  AvY: number;
}

export type PrzekrojStalowy = PrzekrojDwuteowy | Ceownik | Katownik | RuraProstokatna | RuraOkragla | PrzekrojPelny | PrzekrojPodany;

type CechyBezSkrecania = Omit<CechyPrzekroju, 'It' | 'Iw'>;

type Podstawowe = CechyBezSkrecania & { doBoku: number; doGory: number };

const klocek = (nazwa: string): Klocek => ({ id: nazwa, ksztalt: { rodzaj: 'profil', nazwa, polowa: false }, x: 0, y: 0, obrot: 0, odbity: false, odjety: false });

function podstawowe(nazwa: string, h: number, b: number): Podstawowe {
  const k = klocek(nazwa);
  const { A, x, y, Ix, Iy } = wymagane(zlozKlocki([k]) ?? undefined, `przekrój ${nazwa}`);
  const [doBoku, doGory] = [Math.max(b / 2 - x, b / 2 + x), Math.max(h / 2 - y, h / 2 + y)];
  const kontury = konturyKlocka(k);

  return { nazwa, h, b, A, Iy: Ix, Iz: Iy, WelY: Ix / doGory, WelZ: Iy / doBoku, WplY: wskaznikPlastyczny(kontury, 'x'), WplZ: wskaznikPlastyczny(kontury, 'y'), doBoku, doGory };
}

function dwuteownikZPochylonymiPasami(nazwa: string, [h, b, tw, tf, r]: Wymiary): PrzekrojDwuteowy {
  const { doBoku: _, doGory: __, ...p } = podstawowe(nazwa, h, b);
  const wymiary = { h, b, tw, tf, r };

  return { ...p, ...wymiary, rodzaj: 'dwuteownik', It: skrecanieZWyokragleniami(wymiary), Iw: wycinkowyZPasow(wymiary) * Math.min(1, (6 * p.Iz) / (tf * b ** 3)) };
}

function ceownik(nazwa: string, [h, b, tw, tf, r]: Wymiary): Ceownik {
  const { doBoku, doGory: _, ...p } = podstawowe(nazwa, h, b);
  const odSrodnika = b - doBoku;
  const [bOsi, hOsi] = [b - tw / 2, h - tf];
  const [polePasow, poleSrodnika] = [6 * bOsi * tf, hOsi * tw];
  const doScinania = (3 * bOsi ** 2 * tf) / (polePasow + poleSrodnika);
  const zRownejGrubosci = 2 * ((tf * b ** 3) / 12 + tf * b * (b / 2 - odSrodnika) ** 2) + (h - 2 * tf) * tw * (odSrodnika - tw / 2) ** 2;
  const wycinkowy = ((hOsi ** 2 * bOsi ** 3 * tf) / 12) * ((3 * bOsi * tf + 2 * poleSrodnika) / (polePasow + poleSrodnika));

  return {
    ...p, rodzaj: 'ceownik', h, b, tw, tf, r, It: (2 * bOsi * tf ** 3 + hOsi * tw ** 3) / 3, Iw: wycinkowy * Math.min(1, p.Iz / zRownejGrubosci),
    doSrodkaScinania: doScinania + odSrodnika - tw / 2, wycinkowa: (hOsi / 2) * Math.max(doScinania, bOsi - doScinania),
  };
}

function katownik(nazwa: string, { h, b, t }: { h: number; b: number; t: number }): Katownik {
  const k = klocek(nazwa);
  const { A, x, y, Ix, Iy, Ixy } = wymagane(zlozKlocki([k]) ?? undefined, `przekrój ${nazwa}`);
  const najmniejszy = (Ix + Iy) / 2 - Math.hypot((Ix - Iy) / 2, Ixy);
  const wyznacznik = Ix * Iy - Ixy ** 2;
  const punkty = konturyKlocka(k).flat().map(({ a }) => ({ x: a.x - x, y: a.y - y }));
  const wskaznik = (naprezenie: (q: { x: number; y: number }) => number): number => wyznacznik / Math.max(...punkty.map((q) => Math.abs(naprezenie(q))));
  const [WelY, WelZ] = [wskaznik((q) => Iy * q.y - Ixy * q.x), wskaznik((q) => Ix * q.x - Ixy * q.y)];

  return {
    rodzaj: 'katownik', nazwa, h, b, t, A, Iy: najmniejszy, Iz: najmniejszy, WelY, WelZ, WplY: WelY, WplZ: WelZ, It: ((h + b - t) * t ** 3) / 3, Iw: 0,
    doSrodkaScinania: Math.hypot(b / 2 + x - t / 2, h / 2 + y - t / 2),
  };
}

interface WymiaryRury {
  h: number;
  b: number;
  t: number;
}

function ruraProstokatna(p: CechyBezSkrecania, { h, b, t }: WymiaryRury): RuraProstokatna {
  const promien = 1.25 * t;
  const obwod = 2 * (b - t + (h - t)) - 2 * promien * (4 - Math.PI);
  const pole = (b - t) * (h - t) - promien ** 2 * (4 - Math.PI);

  const ramie = (2 * pole * t) / obwod;
  const It = (t ** 3 * obwod) / 3 + 2 * ramie * pole;

  const { nazwa, A, Iy, Iz, WelY, WelZ, WplY, WplZ } = p;

  return { nazwa, h, b, A, Iy, Iz, WelY, WelZ, WplY, WplZ, rodzaj: 'ruraProstokatna', t, It, Iw: 0, wskaznikSkrecania: It / (t + ramie / t) };
}

function ruraOkragla(nazwa: string, d: number, t: number): RuraOkragla {
  const { doBoku: _, doGory: __, ...p } = podstawowe(nazwa, d, d);

  const plastyczny = (d ** 3 - (d - 2 * t) ** 3) / 6;

  return { ...p, rodzaj: 'ruraOkragla', t, WplY: plastyczny, WplZ: plastyczny, It: 2 * p.Iy, Iw: 0 };
}

const NAROZE = { pole: 1 - Math.PI / 4, srodek: (10 - 3 * Math.PI) / (12 - 3 * Math.PI), bezwladnosc: 1 / 3 - Math.PI / 16 - 1 / (3 * (12 - 3 * Math.PI)) } as const;

function zaokraglonyProstokat({ h, b }: Pick<WymiaryRury, 'h' | 'b'>, promien: number) {
  const [A, ramie] = [NAROZE.pole * promien ** 2, h / 2 - NAROZE.srodek * promien];

  return { A: b * h - 4 * A, I: (b * h ** 3) / 12 - 4 * (NAROZE.bezwladnosc * promien ** 4 + A * ramie ** 2), Wpl: (b * h ** 2) / 4 - 4 * A * ramie };
}

function zgieciePusty({ h, b, t }: WymiaryRury) {
  const [caly, srodek] = [zaokraglonyProstokat({ h, b }, 1.5 * t), zaokraglonyProstokat({ h: h - 2 * t, b: b - 2 * t }, t)];
  const I = caly.I - srodek.I;

  return { A: caly.A - srodek.A, I, Wel: (2 * I) / h, Wpl: caly.Wpl - srodek.Wpl };
}

function cechyRury(nazwa: string, { h, b, t }: WymiaryRury): CechyBezSkrecania {
  const [y, z] = [zgieciePusty({ h, b, t }), zgieciePusty({ h: b, b: h, t })];

  return { nazwa, h, b, A: y.A, Iy: y.I, Iz: z.I, WelY: y.Wel, WelZ: z.Wel, WplY: y.Wpl, WplZ: z.Wpl };
}

export const ruraZWymiarow = (nazwa: string, w: WymiaryRury): RuraProstokatna => ruraProstokatna(cechyRury(nazwa, w), w);

type Wymiary = readonly [h: number, b: number, tw: number, tf: number, r: number];

const ZBUDUJ = {
  IPE: przekrojDwuteowy, HEA: przekrojDwuteowy, HEB: przekrojDwuteowy,
  IPN: (nazwa, [h = 0, b = 0, tw = 0, tf = 0, r = 0]) => dwuteownikZPochylonymiPasami(nazwa, [h, b, tw, tf, r]),
  UPN: (nazwa, [h = 0, b = 0, tw = 0, tf = 0, r = 0]) => ceownik(nazwa, [h, b, tw, tf, r]),
  UPE: (nazwa, [h = 0, b = 0, tw = 0, tf = 0, r = 0]) => ceownik(nazwa, [h, b, tw, tf, r]),
  LR: (nazwa, [a = 0, t = 0]) => katownik(nazwa, { h: a, b: a, t }),
  LN: (nazwa, [h = 0, b = 0, t = 0]) => katownik(nazwa, { h, b, t }),
  RO: (nazwa, [d = 0, t = 0]) => ruraOkragla(nazwa, d, t),
  RK: (nazwa, [a = 0, t = 0]) => ruraProstokatna(podstawowe(nazwa, a, a), { h: a, b: a, t }),
  RP: (nazwa, [h = 0, b = 0, t = 0]) => ruraProstokatna(podstawowe(nazwa, h, b), { h, b, t }),
} as const satisfies Record<IdSerii, (nazwa: string, wymiary: readonly number[]) => PrzekrojStalowy | null>;

const policzone = new Map<string, PrzekrojStalowy | null>();

export function przekrojStalowy(nazwa: string): PrzekrojStalowy | null {
  const jest = policzone.get(nazwa);

  if (jest !== undefined) return jest;
  const profil = PROFILE.get(nazwa);
  const przekroj = profil ? ZBUDUJ[profil.seria](nazwa, profil.wymiary) : null;
  policzone.set(nazwa, przekroj);

  return przekroj;
}

export function pelnyProstokat(b: number, h: number): PrzekrojPelny {
  const [dluzszy, krotszy] = [Math.max(b, h), Math.min(b, h)];
  const skrecanie = dluzszy * krotszy ** 3 * (1 / 3 - 0.21 * (krotszy / dluzszy) * (1 - krotszy ** 4 / (12 * dluzszy ** 4)));

  return { rodzaj: 'pelny', nazwa: `pręt ${b} × ${h}`, h, b, A: b * h, Iy: (b * h ** 3) / 12, Iz: (h * b ** 3) / 12, WelY: (b * h ** 2) / 6, WelZ: (h * b ** 2) / 6, WplY: (b * h ** 2) / 4, WplZ: (h * b ** 2) / 4, It: skrecanie, Iw: 0 };
}

export function pelneKolo(d: number): PrzekrojPelny {
  const I = (Math.PI * d ** 4) / 64;
  const [Wel, Wpl] = [(2 * I) / d, d ** 3 / 6];

  return { rodzaj: 'pelny', nazwa: `pręt ⌀${d}`, h: d, b: d, A: (Math.PI * d ** 2) / 4, Iy: I, Iz: I, WelY: Wel, WelZ: Wel, WplY: Wpl, WplZ: Wpl, It: 2 * I, Iw: 0 };
}

const CZYNNE_BEZ_WYMIAROW = 0.3;

export type DanePrzekroju = Pick<CechyPrzekroju, 'nazwa' | 'h' | 'b' | 'A' | 'Iy' | 'Iz' | 'It'> & { AvZ?: number | undefined; AvY?: number | undefined };

export function przekrojPodany({ AvZ, AvY, ...p }: DanePrzekroju): PrzekrojPodany {
  const [WelY, WelZ] = [(2 * p.Iy) / p.h, (2 * p.Iz) / p.b];

  return { ...p, rodzaj: 'podany', WelY, WelZ, WplY: WelY, WplZ: WelZ, Iw: 0, AvZ: AvZ ?? CZYNNE_BEZ_WYMIAROW * p.A, AvY: AvY ?? CZYNNE_BEZ_WYMIAROW * p.A };
}
