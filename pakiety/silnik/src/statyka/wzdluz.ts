/**
 * Siła podłużna, gdy podpory trzymają belkę wzdłuż sprężyście albo przegub ją przecina. Każdy odcinek ma tu stałą siłę ponad tę, którą
 * dają obciążenia przy nieruchomych końcach, a niewiadome to te siły i przesunięcia końców.
 * Gdy wszystkie podpory są sztywne, przesunięcia są zerowe i wystarcza prostsza droga w `belka.ts`.
 */
import type { Tablica } from '../wyniki.ts';
import { rozloz, rozwiaz } from './ogolny.ts';
import type { Pole } from './pole.ts';

export interface Podluzna {
  EA: number;
  /** Swobodne wydłużenie belki, bezwymiarowe. */
  wydluzenie: number;
  /** Rozciąganie, przy którym beton pęka i belka przestaje się opierać skróceniu, kN. */
  silaRysujaca: number;
}

/** @param pole obciążenia wzdłuż belki po `domknij`  @returns siła w stacjach, kN, dodatnia = rozciąganie */
export function silaPodluzna(pole: Pole, { EA, wydluzenie, silaRysujaca }: Podluzna): Tablica {
  const { podzial: { odcinki, wezly }, V, silaWezla } = pole;
  const m = odcinki.length;
  const n = 3 * m;
  const [C, UA, UB] = [(k: number) => 3 * k, (k: number) => 3 * k + 1, (k: number) => 3 * k + 2];
  /** Przesunięcia mierzymy tym, o ile wydłuża belkę 1 kN. */
  const skala = odcinki.reduce((s, o) => s + o.dlugosc, 0) / EA;
  const A = new Float64Array(n * n);
  const odObciazen = new Float64Array(n);
  const odTemperatury = new Float64Array(n);
  let r = 0;
  const rownanie = (wyrazy: readonly (readonly [number, number])[], obciazenie = 0, temperatura = 0) => {
    for (const [k, c] of wyrazy) A[r * n + k]! += c;
    [odObciazen[r], odTemperatury[r]] = [obciazenie, temperatura];
    r++;
  };
  odcinki.forEach((o, k) => rownanie([[UB(k), skala], [UA(k), -skala], [C(k), -o.dlugosc / EA]], 0, wydluzenie * o.dlugosc));
  wezly.forEach((w, i) => {
    const [l, p] = [i === 0 ? null : i - 1, i === m ? null : i];
    const [Nl, Np, P] = [l === null ? 0 : V[odcinki[l]!.do]!, p === null ? 0 : V[odcinki[p]!.od]!, silaWezla[i]!];
    if (w.bezSily) {
      rownanie([[C(l!), 1]], -Nl);
      rownanie([[C(p!), 1]], -Np - P);
      return;
    }
    if (l !== null && p !== null) rownanie([[UB(l), 1], [UA(p), -1]]);
    const u = p !== null ? UA(p) : UB(l!);
    if (w.sztywnosc === Infinity) rownanie([[u, 1]]);
    else rownanie([...(p === null ? [] : [[C(p), 1] as const]), ...(l === null ? [] : [[C(l), -1] as const]), ...(w.sztywnosc > 0 ? [[u, -w.sztywnosc * skala] as const] : [])], Nl - Np - P);
  });
  const rozklad = rozloz(A, n);
  const [X, T] = [rozwiaz(rozklad, odObciazen), rozwiaz(rozklad, odTemperatury)];
  const rozciaga = odcinki.reduce((naj, _, k) => Math.max(naj, T[C(k)]!), 0);
  // Pęknięty beton zwalnia całą belkę, więc siła od ochłodzenia maleje wszędzie w tym samym stosunku.
  const zostaje = rozciaga > silaRysujaca ? silaRysujaca / rozciaga : 1;
  const N = V.slice();
  odcinki.forEach((o, k) => { for (let i = o.od; i <= o.do; i++) N[i]! += X[C(k)]! + zostaje * T[C(k)]!; });
  return N;
}
