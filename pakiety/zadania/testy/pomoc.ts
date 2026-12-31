import { expect } from 'vitest';

export { NAZWY_TEMATOW, temat, warianty, type Temat } from './tematy.ts';

/** Względna zgodność z rachunkiem zrobionym osobno. */
export const zgodne = (v: number | undefined, wzorzec: number, dokladnosc = 0.002): void => expect(Math.abs(v! - wzorzec), `${v} zamiast ${wzorzec}`).toBeLessThanOrEqual(dokladnosc * Math.abs(wzorzec) + 1e-9);

export const trzyCyfry = (v: number): number => Number(v.toPrecision(3));
