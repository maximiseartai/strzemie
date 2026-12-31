/** Ścieżki SVG z tablic stacyjnych. Podwojona stacja ma to samo x, więc skok wychodzi pionowy bez osobnej obsługi. */
import type { Tablica } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';

export type Skala = (v: number) => number;

const f = (v: number): string => (Math.round(v * 10) / 10).toString();

/** Linia. Wartość nieskończona lub NaN przerywa ją. */
export function linia(x: Tablica, y: Tablica, px: Skala, py: Skala): string {
  let d = '';
  let rysuje = false;
  for (let i = 0; i < x.length; i++) {
    const v = wymagane(y[i], 'rzędna');
    if (!Number.isFinite(v)) {
      rysuje = false;
      continue;
    }
    d += `${rysuje ? 'L' : 'M'}${f(px(wymagane(x[i], 'położenie')))} ${f(py(v))}`;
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
    d += `M${f(px(wymagane(x[od], 'położenie')))} ${f(py(wymagane(gora[od], 'góra')))}`;
    for (let i = od + 1; i < doo; i++) d += `L${f(px(wymagane(x[i], 'położenie')))} ${f(py(wymagane(gora[i], 'góra')))}`;
    for (let i = doo - 1; i >= od; i--) d += `L${f(px(wymagane(x[i], 'położenie')))} ${f(py(dol ? wymagane(dol[i], 'dół') : 0))}`;
    d += 'Z';
  };
  for (let i = 0; i <= x.length; i++) {
    if (i < x.length && Number.isFinite(wymagane(gora[i], 'góra')) && (!dol || Number.isFinite(wymagane(dol[i], 'dół')))) continue;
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
    const [e, r] = [wymagane(skutek[i], 'skutek') * znak, wymagane(granica[i], 'granica')];
    const nad = e - r;
    if (!Number.isFinite(nad)) {
      zamknij();
      continue;
    }
    if (i > 0) {
      const [e0, r0] = [wymagane(skutek[i - 1], 'skutek') * znak, wymagane(granica[i - 1], 'granica')];
      const nad0 = e0 - r0;
      if (Number.isFinite(nad0) && nad0 > 0 !== nad > 0) {
        const t = nad0 / (nad0 - nad);
        dodaj(wymagane(x[i - 1], 'położenie') + t * (wymagane(x[i], 'położenie') - wymagane(x[i - 1], 'położenie')), e0 + t * (e - e0), r0 + t * (r - r0));
        if (nad <= 0) zamknij();
      }
    }
    if (nad > 0) dodaj(wymagane(x[i], 'położenie'), e, r);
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
    const v = wymagane(y[i], 'rzędna');
    if (!Number.isFinite(v)) continue;
    const ostatni = wynik.at(-1);
    if (ostatni && Math.abs(v - ostatni.wartosc) <= 0.002 * Math.abs(ostatni.wartosc)) ostatni.do = wymagane(x[i], 'położenie');
    else wynik.push({ od: wymagane(x[i], 'położenie'), do: wymagane(x[i], 'położenie'), wartosc: v });
  }
  return wynik.filter((o) => o.do > o.od);
}

type Punkt = readonly [number, number];

/** Pierwszy odcinek łamanej o podanej długości w poziomie, na którym jej kierunek zmienia się o mniej niż 0,25 rad. null, gdy takiego nie ma. */
export function prostyOdcinek(punkty: readonly Punkt[], dlugosc: number): [Punkt, Punkt] | null {
  for (let i = 0; i < punkty.length; i++) {
    let [min, max] = [Infinity, -Infinity];
    for (let k = i + 1; k < punkty.length; k++) {
      const [a, b] = [wymagane(punkty[k - 1], 'punkt wykresu'), wymagane(punkty[k], 'punkt wykresu')];
      if (!Number.isFinite(b[1]) || !Number.isFinite(a[1])) break;
      if (b[0] > a[0]) {
        const kat = Math.atan2(b[1] - a[1], b[0] - a[0]);
        [min, max] = [Math.min(min, kat), Math.max(max, kat)];
      } else if (b[1] !== a[1]) break;
      if (max - min >= 0.25) break;
      if (b[0] - wymagane(punkty[i], 'punkt wykresu')[0] >= dlugosc) return [wymagane(punkty[i], 'punkt wykresu'), b];
    }
  }
  return null;
}
