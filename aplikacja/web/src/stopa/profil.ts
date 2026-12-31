import { GRUNTY, type Grunt, type ProfilGruntu, type RodzajGruntu, type WarstwaGruntu } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

import { metry } from './opis.ts';
import { stopaZ, zmienElement } from './model.ts';

const NAJCIENSZA = 0.1;

const NAJGLEBIEJ = 50;

const DO_SETNYCH = 100;

const zaokraglij = (v: number): number => Math.round(v * DO_SETNYCH) / DO_SETNYCH;

type Cechy = Pick<WarstwaGruntu, 'ciezar' | 'fi' | 'c' | 'M0' | 'M'>;

const NA_POCZATEK = {
  zwirowy: { ciezar: 18.5, fi: 38, c: 0, M0: 160, M: 160 },
  piaszczysty: { ciezar: 17.5, fi: 32, c: 0, M0: 90, M: 100 },
  pylasty: { ciezar: 20.5, fi: 15, c: 15, M0: 25, M: 40 },
  gliniasty: { ciezar: 20.5, fi: 16, c: 18, M0: 28, M: 40 },
  ilasty: { ciezar: 19.5, fi: 10, c: 45, M0: 20, M: 25 },
  nasyp: { ciezar: 17, fi: 25, c: 0, M0: 20, M: 25 },
  organiczny: { ciezar: 14, fi: 8, c: 8, M0: 1, M: 2 },
} as const satisfies Readonly<Record<(typeof GRUNTY)[RodzajGruntu]['grupa'], Cechy>>;

export const nowaWarstwa = (rodzaj: RodzajGruntu, strop: number): WarstwaGruntu => ({ rodzaj, strop, ...NA_POCZATEK[GRUNTY[rodzaj].grupa] });

export function naProfil(grunt: Grunt, glebokosc: number): ProfilGruntu {
  if (grunt.rodzaj === 'profil') return grunt;

  const granica = zaokraglij(glebokosc + 1);

  if (grunt.rodzaj === 'opor') return { rodzaj: 'profil', warstwy: [nowaWarstwa('piasekSredni', 0), nowaWarstwa('glinaPiaszczysta', granica)] };

  const { ciezar, ciezarPod = ciezar, fi, c, cu, woda, tarcie, slabsza } = grunt;
  const nosna = { rodzaj: c > 0 ? 'glinaPiaszczysta' : 'piasekSredni', fi, c, ...(cu === undefined ? null : { cu }) } as const;
  const podStopa = ciezarPod === ciezar ? [] : [{ ...nosna, strop: glebokosc, ciezar: ciezarPod }];

  return {
    rodzaj: 'profil', ...(woda === undefined ? null : { woda }), ...(tarcie === undefined ? null : { tarcie }),
    warstwy: [{ ...nosna, strop: 0, ciezar }, ...podStopa, slabsza === undefined ? nowaWarstwa('glinaPiaszczysta', granica) : { rodzaj: 'glina', ...slabsza }],
  };
}

const zProfilem = (u: Uklad, zmiana: (profil: ProfilGruntu) => ProfilGruntu): Uklad => {
  const { grunt } = stopaZ(u);

  return grunt.rodzaj === 'profil' ? zmienElement(u, { grunt: zmiana(grunt) }) : u;
};

const naWarstwach = (u: Uklad, zmiana: (warstwy: readonly WarstwaGruntu[]) => WarstwaGruntu[]): Uklad => zProfilem(u, (profil) => ({ ...profil, warstwy: zmiana(profil.warstwy) }));

export const zmienWarstwe = (u: Uklad, nr: number, zmiana: (warstwa: WarstwaGruntu) => WarstwaGruntu): Uklad => naWarstwach(u, (warstwy) => warstwy.map((warstwa, i) => (i === nr ? zmiana(warstwa) : warstwa)));

export function zakresStropu({ warstwy }: ProfilGruntu, nr: number): readonly [number, number] {
  return [(warstwy[nr - 1]?.strop ?? 0) + NAJCIENSZA, (warstwy[nr + 1]?.strop ?? NAJGLEBIEJ + NAJCIENSZA) - NAJCIENSZA];
}

export function ustawStrop(u: Uklad, nr: number, strop: number): Uklad {
  return zProfilem(u, (profil) => {
    const [od, dokad] = zakresStropu(profil, nr);
    const nowy = zaokraglij(Math.min(dokad, Math.max(od, strop)));

    return { ...profil, warstwy: profil.warstwy.map((warstwa, i) => (i === nr && nr > 0 ? { ...warstwa, strop: nowy } : warstwa)) };
  });
}

export function ustawWode(u: Uklad, woda: number | undefined): Uklad {
  return zProfilem(u, (profil) => {
    const { woda: _, ...bezWody } = profil;

    return woda === undefined ? bezWody : { ...bezWody, woda: zaokraglij(Math.min(NAJGLEBIEJ, Math.max(0, woda))) };
  });
}

export const dodajWarstwe = (u: Uklad): Uklad => naWarstwach(u, (warstwy) => [...warstwy, nowaWarstwa(GRUNTY[warstwy.at(-1)!.rodzaj].spoisty ? 'piasekSredni' : 'glinaPiaszczysta', zaokraglij(warstwy.at(-1)!.strop + 1.5))]);

export const usunWarstwe = (u: Uklad, nr: number): Uklad => naWarstwach(u, (warstwy) => warstwy.filter((_, i) => i !== nr).map((warstwa, i) => (i === 0 ? { ...warstwa, strop: 0 } : warstwa)));

export function zasiegWarstwy({ warstwy }: ProfilGruntu, nr: number): string {
  const nizsza = warstwy[nr + 1];

  if (nr === 0 && nizsza !== undefined) return `do ${metry(nizsza.strop)}\u202Fm`;

  return nizsza === undefined ? `od ${metry(warstwy[nr]!.strop)}\u202Fm` : `${metry(warstwy[nr]!.strop)} do ${metry(nizsza.strop)}\u202Fm`;
}
