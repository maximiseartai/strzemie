import { poleNachodzi, type PoleTekstu } from '../ui/etykiety.ts';
import type { Katy, Okno } from './prawo.ts';

export const WYMIARY_ZNACZNIKA = { duzy: { pole: 104, os: 39, sciana: 20, kolo: 12 }, maly: { pole: 64, os: 18, sciana: 13, kolo: 8 } } as const;

export const OD_BRZEGU_PX = 8;

export const PRZYCISK_Z_UKOSA_WYSTAJE_PX = { prawo: 16, dol: 4 } as const;

const ODSTEP_OD_NAPISU_PX = 4;

export interface MiejsceZnacznika {
  nadDolemRysunku: number;
  duzyOd: { szer: number; wys: number };
}

export const W_ROGU_RYSUNKU: MiejsceZnacznika = { nadDolemRysunku: 0, duzyOd: { szer: 544, wys: 360 } };

export const rozmiarZnacznika = ({ szer, wys, lewo, prawo, dol }: Okno, { duzyOd }: MiejsceZnacznika = W_ROGU_RYSUNKU): keyof typeof WYMIARY_ZNACZNIKA =>
  szer - lewo - prawo < duzyOd.szer || wys - dol < duzyOd.wys ? 'maly' : 'duzy';

export function poleZnacznika(okno: Okno, miejsce: MiejsceZnacznika = W_ROGU_RYSUNKU): PoleTekstu {
  const rozmiar = rozmiarZnacznika(okno, miejsce);
  const { pole } = WYMIARY_ZNACZNIKA[rozmiar];
  const wystaje = rozmiar === 'maly' ? { prawo: 0, dol: 0 } : PRZYCISK_Z_UKOSA_WYSTAJE_PX;
  const [x, y] = [okno.lewo + OD_BRZEGU_PX, okno.wys - okno.dol - miejsce.nadDolemRysunku - OD_BRZEGU_PX];

  return { x0: x - ODSTEP_OD_NAPISU_PX, x1: x + pole + wystaje.prawo + ODSTEP_OD_NAPISU_PX, y0: y - pole - ODSTEP_OD_NAPISU_PX, y1: y + wystaje.dol + ODSTEP_OD_NAPISU_PX };
}

interface Narysowane {
  skala: number;
  napisy: readonly PoleTekstu[];
}

type Narysuj = (odsuniecie: Odsuniecie) => Narysowane;

const ODSUNIECIA = {
  lewo: (napis: PoleTekstu, znacznik: PoleTekstu) => znacznik.x1 - napis.x0,
  dol: (napis: PoleTekstu, znacznik: PoleTekstu) => napis.y1 - znacznik.y0,
} as const;

type Strona = keyof typeof ODSUNIECIA;

const NAJWYZEJ_PROB = 8;

const NAJWIEKSZY_SKOK = 4;

const LUZ_PX = 0.5;

const NAJWYZEJ_MNIEJSZY_RYSUNEK = 0.75;

function brakuje({ napisy }: Narysowane, znacznik: PoleTekstu, strona: Strona): number {
  const pod = napisy.filter((napis) => poleNachodzi(napis, znacznik));

  return pod.length === 0 ? 0 : LUZ_PX + Math.max(...pod.map((napis) => ODSUNIECIA[strona](napis, znacznik)));
}

export type Odsuniecie = Record<Strona, number>;

const NA_MIEJSCU: Odsuniecie = { lewo: 0, dol: 0 };

interface Proba {
  odsuniecie: Odsuniecie;
  skala: number;
}

function odsun(znacznik: PoleTekstu, przed: Narysowane, narysuj: Narysuj, strona: Strona): Proba | null {
  let brak = brakuje(przed, znacznik, strona);
  let [ile, dodaj] = [0, brak];

  for (let i = 0; i < NAJWYZEJ_PROB; i++) {
    ile += dodaj;
    const odsuniecie = { ...NA_MIEJSCU, [strona]: ile };
    const rysunek = narysuj(odsuniecie);
    const zostalo = brakuje(rysunek, znacznik, strona);

    if (zostalo === 0) return { odsuniecie, skala: rysunek.skala };
    const skutek = (brak - zostalo) / dodaj;
    dodaj = zostalo / Math.max(skutek, 1 / NAJWIEKSZY_SKOK);
    brak = zostalo;
  }

  return null;
}

export function odsuniecieOdZnacznika(znacznik: PoleTekstu, narysuj: Narysuj): Odsuniecie {
  const przed = narysuj(NA_MIEJSCU);

  if (!przed.napisy.some((napis) => poleNachodzi(napis, znacznik))) return NA_MIEJSCU;
  const [a, b] = [odsun(znacznik, przed, narysuj, 'dol'), odsun(znacznik, przed, narysuj, 'lewo')];
  const wiekszy = a && b ? (b.skala > a.skala ? b : a) : (a ?? b);

  return wiekszy && wiekszy.skala >= NAJWYZEJ_MNIEJSZY_RYSUNEK * przed.skala ? wiekszy.odsuniecie : NA_MIEJSCU;
}

const WIDOK_KONCZY_SIE_RAD = 0.35;

const PELNY_OBROT = 2 * Math.PI;

export function bliskoWidoku(katy: Katy, widok: Katy): number {
  const obrot = katy.obrot - widok.obrot;
  const d = Math.hypot(obrot - PELNY_OBROT * Math.round(obrot / PELNY_OBROT), katy.wzniesienie - widok.wzniesienie) / WIDOK_KONCZY_SIE_RAD;

  return d < 1 ? (1 - d * d) ** 2 : 0;
}
