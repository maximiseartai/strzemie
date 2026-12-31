import { expect, it } from 'vitest';

import type { Obciazenie } from '../src/index.ts';

import { liniowe, policz, sila, swobodna } from './pomoc.ts';

const L = 6;

const odRownomiernego = (q: number): number => (q * L ** 2) / 8;

const [G, UDERZENIE] = [odRownomiernego(10), (300 * L) / 4];

const [Q, S] = [odRownomiernego(12), odRownomiernego(20)];

const PSI = { biura: { psi1: 0.5, psi2: 0.3 }, snieg: { psi1: 0.2, psi2: 0 } } as const;

const zUderzeniem = (zmienne: readonly Obciazenie[]): number => policz(swobodna(L, [liniowe('g', 'G', 10, 0, L), ...zmienne, sila('a', 'wyjatkowe', L / 2, 300)])).jedno('zginanie').wartosc;

it.each([
  ['samo stałe i uderzenie', [], G + UDERZENIE],
  ['jedno zmienne ma wartość częstą, ψ₁', [liniowe('q', 'B', 12, 0, L)], G + UDERZENIE + PSI.biura.psi1 * Q],
  ['z dwóch zmiennych jedno ma ψ₁, a drugie ψ₂', [liniowe('q', 'B', 12, 0, L), liniowe('s', 'snieg', 20, 0, L)], G + UDERZENIE + Math.max(PSI.biura.psi1 * Q + PSI.snieg.psi2 * S, PSI.biura.psi2 * Q + PSI.snieg.psi1 * S)],
] as const)('kombinacja wyjątkowa bez współczynników obciążenia, EN 1990, 6.4.3.3 (6.11b): %s', (_, zmienne, M) => {
  expect(zUderzeniem(zmienne)).toBeCloseTo(M, 6);
});
