import { PROFILE, profileSerii, zlozKlocki, type IdSerii, type Klocek } from '@strzemie/silnik/wspolne';

export const SERIE_BELEK = ['IPE', 'HEA', 'HEB'] as const satisfies readonly IdSerii[];

export type SeriaBelek = (typeof SERIE_BELEK)[number];

export interface CechyPrzekroju {
  nazwa: string;
  h: number;
  b: number;
  A: number;
  Iy: number;
  Iz: number;
  WelY: number;
  WplY: number;
  WelZ: number;
  WplZ: number;
  It: number;
  Iw: number;
}

export interface PrzekrojDwuteowy extends CechyPrzekroju {
  rodzaj: 'dwuteownik';
  tw: number;
  tf: number;
  r: number;
}

const jestSeriaBelek = (seria: IdSerii): seria is SeriaBelek => SERIE_BELEK.some((s) => s === seria);

const klocek = (nazwa: string, polowa: boolean): Klocek => ({ id: nazwa, ksztalt: { rodzaj: 'profil', nazwa, polowa }, x: 0, y: 0, obrot: 0, odbity: false, odjety: false });

type Wymiary = Pick<PrzekrojDwuteowy, 'h' | 'b' | 'tw' | 'tf' | 'r'>;

export function skrecanieZWyokragleniami({ h, b, tw, tf, r }: Wymiary): number {
  const wezel = ((r + tw / 2) ** 2 + (r + tf) ** 2 - r ** 2) / (2 * r + tf);

  return (2 / 3) * (b - 0.63 * tf) * tf ** 3 + (1 / 3) * (h - 2 * tf) * tw ** 3 + 2 * (tw / tf) * (0.145 + (0.1 * r) / tf) * wezel ** 4;
}

export const wycinkowyZPasow = ({ h, b, tf }: Pick<Wymiary, 'h' | 'b' | 'tf'>): number => ((tf * b ** 3) / 24) * (h - tf) ** 2;

export function plastycznyWBok({ h, b, tw, tf, r }: Wymiary): number {
  const [poleNaroza, srodekNaroza] = [((4 - Math.PI) * r ** 2) / 4, (r * (10 - 3 * Math.PI)) / (12 - 3 * Math.PI)];

  return (tf * b ** 2) / 2 + ((h - 2 * tf) * tw ** 2) / 4 + 4 * poleNaroza * (tw / 2 + srodekNaroza);
}

function policz(nazwa: string, wymiary: Wymiary): PrzekrojDwuteowy {
  const { h, b } = wymiary;
  const [caly, gora] = [zlozKlocki([klocek(nazwa, false)])!, zlozKlocki([klocek(nazwa, true)])!];
  const statycznyPolowy = gora.A * (gora.y + h / 4);

  return {
    rodzaj: 'dwuteownik', nazwa, ...wymiary, A: caly.A, Iy: caly.Ix, Iz: caly.Iy, WelY: caly.Ix / (h / 2), WplY: 2 * statycznyPolowy, WelZ: caly.Iy / (b / 2), WplZ: plastycznyWBok(wymiary),
    It: skrecanieZWyokragleniami(wymiary), Iw: wycinkowyZPasow(wymiary),
  };
}

const policzone = new Map<string, PrzekrojDwuteowy>();

export function przekrojDwuteowy(nazwa: string): PrzekrojDwuteowy | null {
  const gotowy = policzone.get(nazwa);

  if (gotowy) return gotowy;
  const profil = PROFILE.get(nazwa);

  if (profil?.wymiary.rodzaj !== 'dwuteownik' || !jestSeriaBelek(profil.seria)) return null;
  const { h, b, tw, tf, r1: r } = profil.wymiary;
  const przekroj = policz(nazwa, { h, b, tw, tf, r });
  policzone.set(nazwa, przekroj);

  return przekroj;
}

export const przekrojeSerii = (seria: SeriaBelek): PrzekrojDwuteowy[] => profileSerii(seria).flatMap(({ nazwa }) => przekrojDwuteowy(nazwa) ?? []);
