/** Wzór potęgowy y = C·∏ xᵢ^aᵢ, dopasowany regresją liniową na logarytmach do tych samych belek, które widzi LLM. */
import type { Rekord } from './rekord.ts';
import { WEJSCIA, WIELKOSCI, type NazwaWejscia, type Wielkosc } from './umowa.ts';
import { cyframiZKropka, zKropka } from '@strzemie/silnik/zapis';

/** Średnica strzemion wynika z ich pola, liczby cięć i rozstawu, więc w logarytmach byłaby kombinacją tamtych kolumn. */
const ZMIENNE = WEJSCIA.filter((n) => n !== 'fi_strz_mm');
/** Nośność przekroju nie zależy od rozpiętości ani obciążenia. */
const zmienneWielkosci = (w: Wielkosc): readonly NazwaWejscia[] =>
  (w === 'w_k_mm' || w === 'f_mm' ? ZMIENNE : ZMIENNE.filter((n) => n !== 'l_eff_mm' && n !== 'm_qp_knm'));

/** Kod zgodny z umową, żeby wzór przeszedł tę samą ocenę co algorytmy od LLM. */
export function kodPotegowy(rekordy: readonly Rekord[]): string {
  const pola = WIELKOSCI.map((wielkosc) => {
    const zmienne = zmienneWielkosci(wielkosc);
    const belki = rekordy.filter((r) => r[wielkosc] > 0);
    const [stala, ...potegi] = najmniejszeKwadraty(
      belki.map((r) => [1, ...zmienne.map((n) => Math.log(r[n]))]), belki.map((r) => Math.log(r[wielkosc])));
    const czynniki = zmienne.map((n, i) => `b.${n} ** ${nawias(zKropka(potegi[i]!, 5))}`);
    return `    ${wielkosc}: ${[cyframiZKropka(Math.exp(stala!), 8), ...czynniki].join(' * ')},`;
  });
  return `export function oblicz(b) {\n  return {\n${pola.join('\n')}\n  };\n}\n`;
}

const nawias = (v: string): string => (v.startsWith('-') ? `(${v})` : v);

/** Równania normalne rozwiązane eliminacją Gaussa z wyborem elementu. Kolumny są najpierw wyśrodkowane, co poprawia uwarunkowanie. */
export function najmniejszeKwadraty(X: readonly (readonly number[])[], y: readonly number[]): number[] {
  const n = X[0]!.length;
  const sr = Array.from({ length: n }, (_, j) => (j === 0 ? 0 : X.reduce((s, w) => s + w[j]!, 0) / X.length));
  const A = Array.from({ length: n }, (_, i) => [
    ...Array.from({ length: n }, (_, j) => X.reduce((s, w) => s + (w[i]! - sr[i]!) * (w[j]! - sr[j]!), 0)),
    X.reduce((s, w, r) => s + (w[i]! - sr[i]!) * y[r]!, 0),
  ]);
  for (let k = 0; k < n; k++) {
    const p = A.reduce((naj, w, i) => (i >= k && Math.abs(w[k]!) > Math.abs(A[naj]![k]!) ? i : naj), k);
    [A[k], A[p]] = [A[p]!, A[k]!];
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const c = A[i]![k]! / A[k]![k]!;
      for (let j = k; j <= n; j++) A[i]![j]! -= c * A[k]![j]!;
    }
  }
  const wynik = A.map((w, i) => w[n]! / w[i]!);
  wynik[0]! -= wynik.reduce((s, v, j) => s + v * sr[j]!, 0);
  return wynik;
}
