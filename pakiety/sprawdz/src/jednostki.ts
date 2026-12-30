/** Mnożnik do układu SI i wymiar: siła, długość, masa, czas. */
export interface Jednostka { s: string; m: number; wym: readonly [number, number, number, number] }

const PROSTE: Record<string, Jednostka> = {};
const dodaj = (s: string, m: number, wym: Jednostka['wym']): void => { PROSTE[s] = { s, m, wym }; };
for (const [s, m] of [['mm', 1e-3], ['cm', 1e-2], ['dm', 0.1], ['m', 1], ['mb', 1], ['km', 1e3]] as const) dodaj(s, m, [0, 1, 0, 0]);
for (const [s, m] of [['N', 1], ['kN', 1e3], ['KN', 1e3], ['MN', 1e6]] as const) {
  dodaj(s, m, [1, 0, 0, 0]);
  for (const [l, k] of [['mm', 1e-3], ['cm', 1e-2], ['m', 1]] as const) dodaj(s + l, m * k, [1, 1, 0, 0]);
}
for (const [s, m] of [['Pa', 1], ['hPa', 100], ['kPa', 1e3], ['KPa', 1e3], ['MPa', 1e6], ['Mpa', 1e6], ['GPa', 1e9], ['Gpa', 1e9]] as const) dodaj(s, m, [1, -2, 0, 0]);
for (const [s, m] of [['g', 1e-3], ['kg', 1], ['t', 1e3]] as const) dodaj(s, m, [0, 0, 1, 0]);
for (const [s, m] of [['dni', 86400]] as const) dodaj(s, m, [0, 0, 0, 1]);
for (const [s, m] of [['%', 1e-2], ['‰', 1e-3], ['rad', 1], ['szt', 1]] as const) dodaj(s, m, [0, 0, 0, 0]);

export const jednostka = (s: string): Jednostka | undefined => PROSTE[s];
export const razy = (a: Jednostka, b: Jednostka, znak: 1 | -1): Jednostka => ({
  s: `${a.s}${znak === 1 ? '·' : '/'}${b.s}`, m: a.m * b.m ** znak,
  wym: [a.wym[0] + znak * b.wym[0], a.wym[1] + znak * b.wym[1], a.wym[2] + znak * b.wym[2], a.wym[3] + znak * b.wym[3]],
});
export const potega = (a: Jednostka, n: number): Jednostka => ({ s: `${a.s}${n}`, m: a.m ** n, wym: [a.wym[0] * n, a.wym[1] * n, a.wym[2] * n, a.wym[3] * n] });
