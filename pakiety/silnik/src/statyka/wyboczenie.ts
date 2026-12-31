/**
 * Siła krytyczna belki ściskanej, gdy nie pasuje do niej żaden schemat z rysunku 5.7, bo ma przegub, łyżwę albo sprężynę.
 * Norma każe wtedy wziąć długość wyboczeniową z siły krytycznej: l0 = π·√(EI/N_B), 5.8.3.2(6) (5.17).
 *
 * Szukamy jej metodą Vianella: siła na ugiętej belce daje moment, moment daje nowe ugięcie, aż kształt przestanie się zmieniać.
 */
import type { Tablica } from '../wyniki.ts';
import type { Podzial } from './uklad.ts';
import { przygotujZgodnosc, uzgodnij } from './zgodnosc.ts';

export interface Wyboczenie {
  /** Długość wyboczeniowa, m. */
  l0: number;
  /** Krzywizna przy wyboczeniu względem największej, w stacjach, od 0 do 1. */
  ksztalt: Tablica;
}

const POWTORZENIA = 200;
const DOKLADNOSC = 1e-7;

/** @param EI sztywność na zginanie w tej płaszczyźnie, kNm². Sprężyny mają swoją, więc wynik od niej zależy. */
export function wyboczenie(podzial: Podzial, x: Tablica, EI: number): Wyboczenie {
  const n = x.length;
  const { odcinki, wezly } = podzial;
  const z = przygotujZgodnosc(podzial, { x, podatnosc: new Float64Array(n).fill(1 / EI), naScinanie: 0 });
  const zera = new Float64Array(n);
  // Kształt na początek nie może być symetryczny, bo wtedy nie trafiłby na wyboczenie antysymetryczne.
  let w: Tablica = Float64Array.from(x, (v) => Math.sin(1 + (2.3 * v) / x[n - 1]!) + 0.3 * Math.sin((7.1 * v) / x[n - 1]!));
  let M: Tablica = zera;
  let N = 0;
  for (let k = 0; k < POWTORZENIA; k++) {
    const skala = w.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    M = new Float64Array(n);
    // Moment od siły 1 kN na ugięciu mierzonym od cięciwy odcinka. Załamanie cięciw w węźle działa jak siła w poprzek.
    const cieciwy = odcinki.map((o) => (w[o.do]! - w[o.od]!) / o.dlugosc / skala);
    odcinki.forEach((o, j) => { for (let i = o.od; i <= o.do; i++) M[i] = (w[i]! - w[o.od]!) / skala - cieciwy[j]! * (x[i]! - x[o.od]!); });
    const nowe = new Float64Array(n);
    uzgodnij(z, {
      M, V: new Float64Array(n), qa: zera, qb: zera, wymuszona: 0, momentyKoncow: new Float64Array(2 * odcinki.length), osiadania: new Float64Array(wezly.length),
      silaWezla: Float64Array.from(wezly, (_, j) => (cieciwy[j - 1] ?? 0) - (cieciwy[j] ?? 0)), momentWezla: new Float64Array(wezly.length),
    }, nowe);
    const poprzednia = N;
    N = 1 / nowe.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    w = nowe;
    if (Math.abs(N - poprzednia) <= DOKLADNOSC * N) break;
  }
  const najwieksza = M.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  return { l0: Math.PI * Math.sqrt(EI / N), ksztalt: M.map((v) => Math.abs(v) / najwieksza) };
}
