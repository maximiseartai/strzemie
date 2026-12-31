import { expect, it } from 'vitest';
import { NORMA_MATERIALU, type Drewno, type RodzajMaterialu, type StalKonstrukcyjna, type Zelbet } from '@strzemie/silnik';
import { materialPrzechylu, PRZECHYL } from '../src/przechyl-wg-normy.ts';

type Pasuje<A, B> = A extends B ? true : false;

const materialy: readonly RodzajMaterialu[] = ['zelbet', 'stal', 'drewno'];

const mianownik = (m: RodzajMaterialu, H: number, slupy: number): number => 1 / PRZECHYL[m].kat({ H, m: slupy }).theta;

it('stal i żelbet mają ten sam kąt, a drewno nie zmniejsza go ani za słupy, ani do 5 m wysokości', () => {
  expect(mianownik('zelbet', 4, 2)).toBeCloseTo(200 / Math.sqrt(0.75), 9);
  expect(mianownik('stal', 9, 3)).toBeCloseTo(200 / ((2 / 3) * Math.sqrt(2 / 3)), 9);
  expect(mianownik('stal', 9, 3)).toBe(mianownik('zelbet', 9, 3));
  expect(mianownik('drewno', 4, 2)).toBeCloseTo(200, 9);
  expect(mianownik('drewno', 20, 6)).toBeCloseTo(400, 9);
});

it('rama z kilku materiałów bierze największy z ich przechyłów, a z nieznanych żaden', () => {
  expect(materialPrzechylu(new Set(['zelbet', 'drewno']), { H: 4, m: 2 })).toBe('drewno');
  expect(materialPrzechylu(new Set(['zelbet', 'stal']), { H: 4, m: 2 })).toBe('zelbet');
  expect(materialPrzechylu(new Set(), { H: 4, m: 2 })).toBeNull();
});

it('punkt przechyłu jest z tej normy, według której liczy się materiał', () => {
  for (const m of materialy) expect(PRZECHYL[m].norma).toBe(NORMA_MATERIALU[m]);
});

it('stali ani drewna nie da się podać tam, gdzie funkcja chce żelbetu', () => {
  const odrzucone: readonly [Pasuje<StalKonstrukcyjna, Zelbet>, Pasuje<Drewno, Zelbet>, Pasuje<Drewno, StalKonstrukcyjna>] = [false, false, false];

  expect(odrzucone).not.toContain(true);
});
