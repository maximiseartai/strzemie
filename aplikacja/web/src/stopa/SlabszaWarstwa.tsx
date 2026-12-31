import { zGranic } from '@strzemie/silnik';
import type { Grunt } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

import { zmienUklad } from '../stan/uklad.ts';
import { PoleUkladu, ZaznacznikUkladu } from '../uklad/Pola.tsx';

import { stopaZ, zmienElement } from './model.ts';

type Parametry = Extract<Grunt, { rodzaj: 'parametry' }>;

type Slabsza = NonNullable<Parametry['slabsza']>;

const OD_SPODU = 1;

function ustaw(u: Uklad, grunt: Parametry, slabsza: Slabsza | null): Uklad {
  const { slabsza: _, ...bez } = grunt;

  return zmienElement(u, { grunt: slabsza ? { ...bez, slabsza } : bez });
}

function zmien(u: Uklad, zmiana: Partial<Slabsza>): Uklad {
  const { grunt } = stopaZ(u);

  return grunt.rodzaj === 'parametry' && grunt.slabsza ? ustaw(u, grunt, { ...grunt.slabsza, ...zmiana }) : u;
}

function bezOdplywu(u: Uklad, grunt: Parametry, slabsza: Slabsza, tak: boolean): Uklad {
  const { cu: _, ...bez } = slabsza;

  return ustaw(u, grunt, tak ? { ...bez, cu: 50 } : bez);
}

export function SlabszaWarstwa({ u, grunt }: { u: Uklad; grunt: Parametry }) {
  const { slabsza } = grunt;
  const { glebokosc } = stopaZ(u).stopa;

  return (
    <>
      <ZaznacznikUkladu nazwa="Słabsza warstwa głębiej" wartosc={slabsza !== undefined} onZmiana={(tak) => zmienUklad((q) => ustaw(q, grunt, tak ? { strop: Math.round((glebokosc + OD_SPODU) * 10) / 10, ciezar: 19, fi: 15, c: 10 } : null))} />
      {slabsza ? (
        <>
          <PoleUkladu nazwa="Od terenu do niej" jednostka="m" krok={0.1} miejsca={2} {...zGranic('glebokosc')} wartosc={slabsza.strop} zmien={(q, strop) => zmien(q, { strop })} />
          <PoleUkladu nazwa="Jej ciężar" jednostka="kN/m³" krok={0.5} miejsca={1} {...zGranic('ciezarGruntu')} wartosc={slabsza.ciezar} zmien={(q, ciezar) => zmien(q, { ciezar })} />
          <PoleUkladu nazwa="Jej kąt tarcia φ′" jednostka="°" krok={1} miejsca={1} {...zGranic('katTarcia')} wartosc={slabsza.fi} zmien={(q, fi) => zmien(q, { fi })} />
          <PoleUkladu nazwa="Jej spójność c′" jednostka="kPa" krok={1} miejsca={1} {...zGranic('spojnosc')} wartosc={slabsza.c} zmien={(q, c) => zmien(q, { c })} />
          <ZaznacznikUkladu nazwa="Sprawdź ją bez odpływu" wartosc={slabsza.cu !== undefined} onZmiana={(tak) => zmienUklad((q) => bezOdplywu(q, grunt, slabsza, tak))} />
          {slabsza.cu === undefined ? null : <PoleUkladu nazwa="Jej wytrzymałość bez odpływu" jednostka="kPa" krok={5} miejsca={1} {...zGranic('bezOdplywu')} wartosc={slabsza.cu} zmien={(q, cu) => zmien(q, { cu })} />}
        </>
      ) : null}
    </>
  );
}
