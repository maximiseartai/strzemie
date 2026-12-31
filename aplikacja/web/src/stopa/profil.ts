import { domyslnaGrupa, GRUNTY, maTablice, odczytajZTablic, type Grunt, type ProfilGruntu, type RodzajGruntu, type WarstwaGruntu } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

import { metry } from './opis.ts';
import { stopaZ, zmienElement } from './model.ts';

const NAJCIENSZA = 0.1;

const NAJGLEBIEJ = 50;

const DO_SETNYCH = 100;

const zaokraglij = (v: number): number => Math.round(v * DO_SETNYCH) / DO_SETNYCH;

type Cechy = Pick<WarstwaGruntu, 'ciezar' | 'fi' | 'c' | 'M0' | 'M'>;

const BEZ_TABLIC = {
  nasyp: { ciezar: 17, fi: 25, c: 0, M0: 20, M: 25 },
  torf: { ciezar: 11, fi: 8, c: 8, M0: 0.5, M: 1 },
  namul: { ciezar: 15, fi: 8, c: 8, M0: 1, M: 2 },
} as const satisfies Partial<Record<RodzajGruntu, Cechy>>;

const DO_ZASTAPIENIA: Cechy = { ciezar: 18, fi: 20, c: 0 };

const STAN_NA_POCZATEK = { sypki: 0.5, spoisty: 0.3 } as const;

export function nowaWarstwa(rodzaj: RodzajGruntu, strop: number): WarstwaGruntu {
  if (!maTablice(rodzaj)) return { rodzaj, strop, ...(rodzaj in BEZ_TABLIC ? BEZ_TABLIC[rodzaj as keyof typeof BEZ_TABLIC] : DO_ZASTAPIENIA) };

  const cecha = GRUNTY[rodzaj].spoisty ? { stan: STAN_NA_POCZATEK.spoisty, konsolidacja: domyslnaGrupa(rodzaj) } : { stan: STAN_NA_POCZATEK.sypki, wilgotnosc: 'wilgotny' as const };

  return odczytajZTablic({ rodzaj, strop, ...DO_ZASTAPIENIA, ...cecha });
}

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
