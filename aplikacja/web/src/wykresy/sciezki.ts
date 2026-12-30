/** Ścieżki SVG z tablic stacyjnych. Podwojona stacja ma to samo x, więc skok wychodzi pionowy bez osobnej obsługi. */
import type { Tablica } from '@strzemie/silnik';

export type Skala = (v: number) => number;

const f = (v: number): string => (Math.round(v * 10) / 10).toString();

/** Linia. Wartość nieskończona lub NaN przerywa ją. */
export function linia(x: Tablica, y: Tablica, px: Skala, py: Skala): string {
  let d = '';
  let rysuje = false;
  for (let i = 0; i < x.length; i++) {
    const v = y[i]!;
    if (!Number.isFinite(v)) {
      rysuje = false;
      continue;
    }
    d += `${rysuje ? 'L' : 'M'}${f(px(x[i]!))} ${f(py(v))}`;
    rysuje = true;
  }
  return d;
}

/** Pole między dwiema liniami. Bez `dol` sięga do zera. */
export function pole(x: Tablica, gora: Tablica, dol: Tablica | null, px: Skala, py: Skala): string {
  let d = '';
  let od = 0;
  const zamknij = (doo: number) => {
    if (doo - od < 2) return;
    d += `M${f(px(x[od]!))} ${f(py(gora[od]!))}`;
    for (let i = od + 1; i < doo; i++) d += `L${f(px(x[i]!))} ${f(py(gora[i]!))}`;
    for (let i = doo - 1; i >= od; i--) d += `L${f(px(x[i]!))} ${f(py(dol ? dol[i]! : 0))}`;
    d += 'Z';
  };
  for (let i = 0; i <= x.length; i++) {
    if (i < x.length && Number.isFinite(gora[i]!) && (!dol || Number.isFinite(dol[i]!))) continue;
    zamknij(i);
    od = i + 1;
  }
  return d;
}

export interface Przekroczenie {
  od: number;
  do: number;
  /** Wierzchołki linii skutku i granicy na tym odcinku, [x, wartość]. */
  skutek: [number, number][];
  granica: [number, number][];
}

/**
 * Odcinki, na których skutek wychodzi poza granicę. `znak` mówi, po której stronie zera liczymy.
 * Początek i koniec leżą dokładnie w przecięciu linii, nie w najbliższej stacji.
 */
export function przekroczenia(x: Tablica, skutek: Tablica, granica: Tablica, znak: 1 | -1): Przekroczenie[] {
  const wynik: Przekroczenie[] = [];
  let biezace: Przekroczenie | null = null;
  const dodaj = (px: number, e: number, r: number) => {
    biezace ??= { od: px, do: px, skutek: [], granica: [] };
    biezace.skutek.push([px, e * znak]);
    biezace.granica.push([px, r * znak]);
    biezace.do = px;
  };
  const zamknij = () => {
    if (biezace && biezace.do > biezace.od) wynik.push(biezace);
    biezace = null;
  };
  for (let i = 0; i < x.length; i++) {
    const [e, r] = [skutek[i]! * znak, granica[i]!];
    const nad = e - r;
    if (!Number.isFinite(nad)) {
      zamknij();
      continue;
    }
    if (i > 0) {
      const [e0, r0] = [skutek[i - 1]! * znak, granica[i - 1]!];
      const nad0 = e0 - r0;
      if (Number.isFinite(nad0) && nad0 > 0 !== nad > 0) {
        const t = nad0 / (nad0 - nad);
        dodaj(x[i - 1]! + t * (x[i]! - x[i - 1]!), e0 + t * (e - e0), r0 + t * (r - r0));
        if (nad <= 0) zamknij();
      }
    }
    if (nad > 0) dodaj(x[i]!, e, r);
  }
  zamknij();
  return wynik;
}

export function sciezkaPrzekroczenia({ skutek, granica }: Przekroczenie, px: Skala, py: Skala): string {
  const punkt = ([x, v]: [number, number]) => `${f(px(x))} ${f(py(v))}`;
  return `M${skutek.map(punkt).join('L')}L${[...granica].reverse().map(punkt).join('L')}Z`;
}

export const sciezkaSkutku = ({ skutek }: Przekroczenie, px: Skala, py: Skala): string =>
  `M${skutek.map(([x, v]) => `${f(px(x))} ${f(py(v))}`).join('L')}`;

/** Odcinki, na których granica jest stała. Na nich stoi jej podpis. */
export function staleOdcinki(x: Tablica, y: Tablica): { od: number; do: number; wartosc: number }[] {
  const wynik: { od: number; do: number; wartosc: number }[] = [];
  for (let i = 0; i < x.length; i++) {
    const v = y[i]!;
    if (!Number.isFinite(v)) continue;
    const ostatni = wynik.at(-1);
    if (ostatni && Math.abs(v - ostatni.wartosc) <= 0.002 * Math.abs(ostatni.wartosc)) ostatni.do = x[i]!;
    else wynik.push({ od: x[i]!, do: x[i]!, wartosc: v });
  }
  return wynik.filter((o) => o.do > o.od);
}

type Punkt = readonly [number, number];

/** Pierwszy odcinek łamanej o podanej długości w poziomie, na którym jej kierunek zmienia się o mniej niż 0,25 rad. null, gdy takiego nie ma. */
export function prostyOdcinek(punkty: readonly Punkt[], dlugosc: number): [Punkt, Punkt] | null {
  for (let i = 0; i < punkty.length; i++) {
    let [min, max] = [Infinity, -Infinity];
    for (let k = i + 1; k < punkty.length; k++) {
      const [a, b] = [punkty[k - 1]!, punkty[k]!];
      if (!Number.isFinite(b[1]) || !Number.isFinite(a[1])) break;
      if (b[0] > a[0]) {
        const kat = Math.atan2(b[1] - a[1], b[0] - a[0]);
        [min, max] = [Math.min(min, kat), Math.max(max, kat)];
      } else if (b[1] !== a[1]) break;
      if (max - min >= 0.25) break;
      if (b[0] - punkty[i]![0] >= dlugosc) return [punkty[i]!, b];
    }
  }
  return null;
}
