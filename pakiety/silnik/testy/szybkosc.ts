/**
 * Limity czasu w testach. Podajemy je dla spokojnego komputera, na którym powstał silnik, a tu mierzymy, ile razy wolniej liczy
 * ten komputer w tej chwili. Bez tego test padał nie wtedy, gdy zwolnił kod, tylko gdy obok działał inny program.
 */
const WZORZEC_MS = 1.6;

export interface PracaDoZmierzenia {
  readonly przed?: (nr: number) => void;
  readonly praca: (nr: number) => void;
}

export interface Pomiar {
  readonly nazwa: string;
  readonly granicaMs: number;
  readonly przypadki?: number;
  readonly grupy?: number;
  readonly przygotuj: (grupa: number) => PracaDoZmierzenia;
}

function najkrocej(ile: number, f: () => unknown): number {
  let naj = Infinity;
  for (let i = 0; i < ile; i++) {
    const t = performance.now();
    f();
    naj = Math.min(naj, performance.now() - t);
  }
  return naj;
}

/** Stała praca podobna do silnika: tablice liczb, dzielenie i potęgi. */
function praca(): number {
  const t = new Float64Array(200_000);
  let suma = 0;
  for (let i = 1; i < t.length; i++) t[i] = Math.cbrt(i) / (1 + t[i - 1]!);
  for (const v of t) suma += v * v;
  return suma;
}

/** Limit `ms` przeliczony na szybkość komputera w tej chwili. */
export const limitCzasu = (ms: number): number => ms * Math.max(1, najkrocej(15, praca) / WZORZEC_MS);
