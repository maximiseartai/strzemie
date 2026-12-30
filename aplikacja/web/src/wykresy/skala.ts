/** Skala pionowa z ładnymi liczbami, która nie skacze podczas przeciągania. */

export interface Zakres {
  min: number;
  max: number;
  krok: number;
}

/** Najmniejsza z liczb 1, 2, 2,5, 5, 10 razy potęga dziesięciu, nie mniejsza niż `v`. */
export function ladnaLiczba(v: number): number {
  const rzad = 10 ** Math.floor(Math.log10(v));
  const m = v / rzad;
  return (m <= 1.0001 ? 1 : m <= 2.0001 ? 2 : m <= 2.5001 ? 2.5 : m <= 5.0001 ? 5 : 10) * rzad;
}

/** Zakres zawsze zawiera zero, bo wykres stoi na belce. */
export function ladnyZakres(min: number, max: number, podzialek: number): Zakres {
  const [a, b] = [Math.min(min, 0), Math.max(max, 0)];
  if (!(b - a > 0)) return { min: 0, max: 1, krok: 0.5 };
  const krok = ladnaLiczba((b - a) / podzialek);
  // Brzeg co pół podziałki marnuje mniej wysokości niż co całą. Ułamek chroni przed błędem zaokrąglenia: 200,0000001 to nadal 200.
  const brzeg = (v: number) => (Math.ceil((2 * v) / krok - 1e-6) * krok) / 2;
  const dol = brzeg(-a);
  return { min: dol === 0 ? 0 : -dol, max: brzeg(b), krok };
}

/**
 * Zostawia poprzedni zakres, dopóki dane się w nim mieszczą i zajmują co najmniej połowę wysokości.
 * Dzięki temu wykres rośnie pod palcem, a nie zmienia podziałki co klatkę.
 */
export function utrzymajZakres(poprzedni: Zakres | null, min: number, max: number, podzialek: number): Zakres {
  const nowy = ladnyZakres(min, max, podzialek);
  if (!poprzedni) return nowy;
  const luz = (poprzedni.max - poprzedni.min) * 1e-5;
  const miesciSie = min >= poprzedni.min - luz && max <= poprzedni.max + luz;
  const zajmuje = (nowy.max - nowy.min) / (poprzedni.max - poprzedni.min);
  return miesciSie && zajmuje >= 0.5 ? poprzedni : nowy;
}

export function podzialki({ min, max, krok }: Zakres): number[] {
  const od = Math.ceil(min / krok - 1e-6);
  return Array.from({ length: Math.floor(max / krok + 1e-6) - od + 1 }, (_, i) => (od + i) * krok);
}
