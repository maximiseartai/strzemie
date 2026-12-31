/** Skąd biorą się wykresy porównania i kiedy siły w obu belkach są te same. */
import { przekrojW, type StanPrzekroju, type Tablica, type WynikAnalizy } from '@strzemie/silnik';
import { element, wymagane } from '@strzemie/silnik/krotki';

type Ok = Extract<WynikAnalizy, { ok: true }>;

/** Obciążenie, pod którym porównujemy naprężenia i siły. To samo wybiera silnik w `LiczbyPorownania`. */
export const STAN = 'charakterystyczna';

/** Przekrój w miejscu największego momentu i w miejscu największej siły poprzecznej. */
export function najmocniejObciazone({ model, analiza }: Ok): { zginanie: StanPrzekroju; scinanie: StanPrzekroju } {
  const { sgn } = analiza;
  const miejsce = (max: Tablica, min: Tablica): number => {
    let k = 0;
    for (let i = 1; i < max.length; i++) if (Math.max(element(max, i), -element(min, i)) > Math.max(element(max, k), -element(min, k))) k = i;
    return wymagane(model.x[k], 'położenie');
  };
  const wynik = { ok: true as const, model, analiza };
  return { zginanie: przekrojW(wynik, STAN, miejsce(sgn.Mmax, sgn.Mmin)), scinanie: przekrojW(wynik, STAN, miejsce(sgn.Vmax, sgn.Vmin)) };
}

export type Sila = 'M' | 'V' | 'T';
export const SILY: readonly Sila[] = ['M', 'V', 'T'];

const PROBKI = 60;
/** Taką różnicę daje już sam ciężar własny zaokrąglonych wymiarów, a na wykresie jej nie widać. */
const TO_SAMO = 0.01;

/** Czy wykres siły jest w obu belkach ten sam. Stacje mogą leżeć gdzie indziej, więc porównujemy wartości w stałych miejscach. */
export function teSameSily(a: Ok, b: Ok, sila: Sila): boolean {
  const [xa, xb] = [a.analiza.x, b.analiza.x];
  if (Math.abs(wymagane(xa.at(-1), 'położenie') - wymagane(xb.at(-1), 'położenie')) > 1e-6) return false;
  const [ya, yb] = [a.analiza.stany[STAN].sily[sila], b.analiza.stany[STAN].sily[sila]];
  const naj = Math.max(...[ya, yb].map(najwieksza));
  for (let i = 0; i <= PROBKI; i++) {
    // Trochę obok równych części belki, żeby nie trafić w skok pod siłą, który ma dwie wartości.
    const x = (wymagane(xa.at(-1), 'położenie') * (i + 0.37)) / (PROBKI + 1);
    if (Math.abs(wartosc(xa, ya, x) - wartosc(xb, yb, x)) > TO_SAMO * naj) return false;
  }
  return true;
}

export const najwieksza = (t: Tablica): number => t.reduce((m, v) => (Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0);

function wartosc(xs: Tablica, t: Tablica, x: number): number {
  let i = 1;
  while (i < xs.length - 1 && element(xs, i) < x) i++;
  const [a, b] = [element(xs, i - 1), element(xs, i)];
  return b > a ? wymagane(t[i - 1], 'wartość') + ((wymagane(t[i], 'wartość') - wymagane(t[i - 1], 'wartość')) * (x - a)) / (b - a) : wymagane(t[i], 'wartość');
}
