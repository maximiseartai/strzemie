import { pelneKolo, pelnyProstokat, przekrojPodany, przekrojStalowy, ruraZWymiarow, type PrzekrojStalowy } from '@strzemie/stal';
import type { CechyPreta } from './cechy.ts';
import type { PrzekrojUkladu } from './schemat.ts';

const TABLICE_I_STATYKA = 0.01;

const NAROZA_RURY = 0.05;

const RURA_Z_NAZWY = /^Rura (\d+(?:[.,]\d+)?) × (\d+(?:[.,]\d+)?) × (\d+(?:[.,]\d+)?)$/u;

type Wlasny = Extract<PrzekrojUkladu, { rodzaj: 'wlasny' }>;

const zgadza = (stosunek: number, odchylka: number): boolean => Math.abs(stosunek - 1) < odchylka;

function zNazwy({ nazwa, A, I }: Wlasny): PrzekrojStalowy | null {
  if (nazwa === undefined) return null;
  const zTablic = przekrojStalowy(nazwa);

  if (zTablic) return zgadza((100 * A) / zTablic.A, TABLICE_I_STATYKA) && (zTablic.rodzaj === 'katownik' || zgadza((1e4 * I) / zTablic.Iy, TABLICE_I_STATYKA)) ? zTablic : null;
  const [h, b, t] = (RURA_Z_NAZWY.exec(nazwa)?.slice(1) ?? []).map((v) => Number(v.replace(',', '.')));

  if (h === undefined || b === undefined || t === undefined) return null;
  const rura = ruraZWymiarow(nazwa, { h, b, t });

  return zgadza((100 * A) / rura.A, NAROZA_RURY) ? rura : null;
}

const [MM, MM2, MM4] = [1e3, 1e6, 1e12];

const skonczone = (pole: number): number | undefined => (Number.isFinite(pole) ? pole * MM2 : undefined);

function zCech(nazwa: string, { A, I, Ibok, J, Av, AvBok, h, b }: CechyPreta): PrzekrojStalowy | null {
  if (h === null) return null;

  return przekrojPodany({ nazwa, h: h * MM, b: (b ?? h) * MM, A: A * MM2, Iy: I * MM4, Iz: Ibok * MM4, It: J * MM4, AvZ: skonczone(Av), AvY: skonczone(AvBok) });
}

export function przekrojDoSprawdzenia(p: PrzekrojUkladu, cechy: CechyPreta): PrzekrojStalowy | null {
  switch (p.rodzaj) {
    case 'wlasny': return zNazwy(p) ?? zCech(p.nazwa ?? 'Przekrój własny', cechy);
    case 'kolo': return pelneKolo(p.srednica);
    case 'ksztalt': return p.ksztalt.ksztalt === 'prostokat' ? pelnyProstokat(p.ksztalt.b, p.ksztalt.h) : zCech('Przekrój własny', cechy);
    case 'sztywnosc': return null;
    default: return p satisfies never;
  }
}
