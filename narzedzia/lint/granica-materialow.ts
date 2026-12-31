import { posix } from 'node:path';

import type { Uwaga } from './reszta.ts';

export const GRANICA_MATERIALOW = 'repo/granica-materialow';

export const WEJSCIE = 'pakiety/silnik/src/wspolne.ts';

const SPECYFIKATOR_WEJSCIA = '@strzemie/silnik/wspolne';

const SILNIK = 'pakiety/silnik/src/';

const WSPOLNE: readonly RegExp[] = [/^(?:dane|przekroj|statyka)\//u, /^(?:co-zmienia|krotki|liczba|normy|sprawdzenie|wspolne|wymagane|zapis)\.ts$/u];

const NOWY_MATERIAL = /^pakiety\/(?:stal|drewno)\//u;

const IMPORT = /^(?:import|export)\s+(?!type\s)(?:[^;'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gmu;

const IMPORT_W_BIEGU = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/gu;

const KAZDY_IMPORT = /(?:\sfrom\s+|^import\s+|\bimport\(\s*)['"](@strzemie\/[^'"]+)['"]/gmu;

interface Import {
  readonly linia: number;
  readonly skad: string;
}

type Czytaj = (plik: string) => string;

function importy(tresc: string, wzory: readonly RegExp[]): Import[] {
  return wzory.flatMap((wzor) => [...tresc.matchAll(wzor)].map((m) => ({ linia: tresc.slice(0, m.index + m[0].length).split('\n').length, skad: m[1]! })));
}

const jestWspolny = (plik: string): boolean => plik.startsWith(SILNIK) && WSPOLNE.some((wzor) => wzor.test(plik.slice(SILNIK.length)));

function zWejscia(czytaj: Czytaj): Uwaga[] {
  const uwagi: Uwaga[] = [];
  const doPrzejscia = [WEJSCIE];
  const znane = new Set(doPrzejscia);

  for (const plik of doPrzejscia) {
    for (const { linia, skad } of importy(czytaj(plik), [IMPORT, IMPORT_W_BIEGU])) {
      const cel = skad.startsWith('.') ? posix.join(posix.dirname(plik), skad) : null;

      if (cel === null || znane.has(cel)) continue;

      znane.add(cel);

      if (jestWspolny(cel)) doPrzejscia.push(cel);
      else uwagi.push({ plik, linia, regula: GRANICA_MATERIALOW, powod: `${cel} zna żelbet, a sięga po niego wspólna część. Przenieś wspólny kawałek do statyka/, przekroj/ albo dane/, albo weź go tylko jako typ (import type).`, wartosc: 1 });
    }
  }

  return uwagi;
}

function zNowegoMaterialu(plik: string, czytaj: Czytaj): Uwaga[] {
  return importy(czytaj(plik), [KAZDY_IMPORT]).flatMap(({ linia, skad }) =>
    skad === SPECYFIKATOR_WEJSCIA ? [] : [{ plik, linia, regula: GRANICA_MATERIALOW, powod: `Pakiet jednego materiału bierze z programu tylko ${SPECYFIKATOR_WEJSCIA}, a tu jest ${skad}.`, wartosc: 1 }]);
}

export function pozaGranica(pliki: readonly string[], czytaj: Czytaj): Uwaga[] {
  return [
    ...(pliki.includes(WEJSCIE) ? zWejscia(czytaj) : []),
    ...pliki.filter((plik) => NOWY_MATERIAL.test(plik) && /\.tsx?$/u.test(plik)).flatMap((plik) => zNowegoMaterialu(plik, czytaj)),
  ];
}
