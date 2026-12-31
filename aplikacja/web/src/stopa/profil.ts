import { bezWarstwy, doCentymetra, naProfil, nowaWarstwa } from '@strzemie/edycja/profil-gruntu';
import { GRUNTY, type ProfilGruntu, type WarstwaGruntu } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

import { metry } from './opis.ts';
import { policzona, stopaZ, zmienElement } from './model.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJCIENSZA = 0.1;

const NAJGLEBIEJ = 50;

const zProfilem = (u: Uklad, zmiana: (profil: ProfilGruntu) => ProfilGruntu): Uklad => {
  const { grunt } = stopaZ(u);

  return grunt.rodzaj === 'profil' ? zmienElement(u, { grunt: zmiana(grunt) }) : u;
};

export function naWarstwy(u: Uklad): Uklad {
  const { grunt, stopa: { glebokosc } } = stopaZ(u);
  const policzone = policzona(u);

  return zmienElement(u, { grunt: naProfil({ grunt, glebokosc, przyjete: (policzone.ok && policzone.wynik.osiadanie?.przyjete) || [] }) });
}

const naWarstwach = (u: Uklad, zmiana: (warstwy: readonly WarstwaGruntu[]) => WarstwaGruntu[]): Uklad => zProfilem(u, (profil) => ({ ...profil, warstwy: zmiana(profil.warstwy) }));

export const zmienWarstwe = (u: Uklad, nr: number, zmiana: (warstwa: WarstwaGruntu) => WarstwaGruntu): Uklad => naWarstwach(u, (warstwy) => warstwy.map((warstwa, i) => (i === nr ? zmiana(warstwa) : warstwa)));

export function zakresStropu({ warstwy }: ProfilGruntu, nr: number): readonly [number, number] {
  return [(warstwy[nr - 1]?.strop ?? 0) + NAJCIENSZA, (warstwy[nr + 1]?.strop ?? NAJGLEBIEJ + NAJCIENSZA) - NAJCIENSZA];
}

export function ustawStrop(u: Uklad, nr: number, strop: number): Uklad {
  return zProfilem(u, (profil) => {
    const [od, dokad] = zakresStropu(profil, nr);
    const nowy = doCentymetra(Math.min(dokad, Math.max(od, strop)));

    return { ...profil, warstwy: profil.warstwy.map((warstwa, i) => (i === nr && nr > 0 ? { ...warstwa, strop: nowy } : warstwa)) };
  });
}

export function ustawWode(u: Uklad, woda: number | undefined): Uklad {
  return zProfilem(u, (profil) => {
    const { woda: _, ...bezWody } = profil;

    return woda === undefined ? bezWody : { ...bezWody, woda: doCentymetra(Math.min(NAJGLEBIEJ, Math.max(0, woda))) };
  });
}

export const dodajWarstwe = (u: Uklad): Uklad => naWarstwach(u, (warstwy) => [...warstwy, nowaWarstwa(GRUNTY[wymagane(warstwy.at(-1), 'warstwa').rodzaj].spoisty ? 'piasekSredni' : 'glinaPiaszczysta', doCentymetra(wymagane(warstwy.at(-1), 'warstwa').strop + 1.5))]);

export const usunWarstwe = (u: Uklad, nr: number): Uklad => naWarstwach(u, (warstwy) => bezWarstwy(warstwy, nr));

export function zasiegWarstwy({ warstwy }: ProfilGruntu, nr: number): string {
  const nizsza = warstwy[nr + 1];

  if (nr === 0 && nizsza !== undefined) return `do ${metry(nizsza.strop)}\u202Fm`;

  return nizsza === undefined ? `od ${metry(wymagane(warstwy[nr], 'warstwa').strop)}\u202Fm` : `${metry(wymagane(warstwy[nr], 'warstwa').strop)} do ${metry(nizsza.strop)}\u202Fm`;
}
