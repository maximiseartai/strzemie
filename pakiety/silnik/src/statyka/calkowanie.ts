/** Ugięcie odcinka belki z krzywizny. Wspólne dla układu zwykłego i ogólnego. */
import { element } from '../krotki.ts';
import type { Tablica } from '../wyniki.ts';
import type { Odcinek } from './uklad.ts';

/** Belka bez obciążenia: stacje i podatność na zginanie, 1/(kNm²), i na ścinanie, 1/kN. Zero = przekroje zostają prostopadłe do osi. */
export interface Os {
  x: Tablica;
  podatnosc: Tablica;
  naScinanie: number;
}

/**
 * Całkuje krzywiznę od lewego końca odcinka przy zerowym ugięciu i obrocie na początku.
 * Obrót i ugięcie końca trafiają do `koniec`. Krzywizna między stacjami jest liniowa, a wybrzuszenie
 * momentu od obciążenia liniowego na elemencie dochodzi z wzoru zamkniętego.
 */
export function calkujOdcinek({ x, podatnosc: f, naScinanie }: Os, o: Odcinek, M: Tablica, qa: Tablica, qb: Tablica, wymuszona: number, w: Tablica, koniec: Float64Array): void {
  let obrot = 0;
  let ugiecie = 0;
  let xa = x[o.od]!;
  let fa = f[o.od]!;
  let ka = M[o.od]! * fa + wymuszona;
  w[o.od] = 0;
  for (let i = o.od; i < o.do; i++) {
    const xb = x[i + 1]!;
    const fb = f[i + 1]!;
    const kb = M[i + 1]! * fb + wymuszona;
    const h = xb - xa;
    const wybrzuszenie = (h * h * (fa + fb)) / 2;
    ugiecie += h * (obrot - h * ((2 * ka + kb) / 6 + (wybrzuszenie * (8 * qa[i]! + 7 * qb[i]!)) / 360));
    obrot -= h * ((ka + kb) / 2 + (wybrzuszenie * (qa[i]! + qb[i]!)) / 24);
    w[i + 1] = ugiecie;
    xa = xb;
    fa = fb;
    ka = kb;
  }
  koniec[0] = obrot;
  koniec[1] = ugiecie + (naScinanie > 0 ? dodajSciecie({ x, naScinanie }, o, M, w) : 0);
}

function dodajSciecie({ x, naScinanie }: Pick<Os, 'x' | 'naScinanie'>, o: Odcinek, M: Tablica, w: Tablica): number {
  let sciecie = 0;

  for (let i = o.od; i < o.do; i++) {
    const podwojona = element(x, i + 1) === element(x, i);

    if (!podwojona) sciecie += naScinanie * (element(M, i + 1) - element(M, i));
    w[i + 1] = element(w, i + 1) + sciecie;
  }

  return sciecie;
}

export function przesunSztywno(x: Tablica, o: Odcinek, w: Tablica, w0: number, obrot: number): void {
  const x0 = x[o.od]!;
  for (let i = o.od; i <= o.do; i++) w[i]! += w0 + obrot * (x[i]! - x0);
}

/**
 * Obroty końców odcinka od jednostkowych momentów na jego końcach: cztery liczby od `cel`, najpierw lewy koniec od lewego i prawego momentu,
 * potem prawy. `ksztalt`, `zera` i `w` to bufory długości belki.
 */
export function podatnoscKoncow(os: Os, o: Odcinek, F: Float64Array, cel: number, { ksztalt, zera, w, koniec }: { ksztalt: Tablica; zera: Tablica; w: Tablica; koniec: Float64Array }): void {
  for (const strona of [0, 1]) {
    for (let i = o.od; i <= o.do; i++) {
      const s = (os.x[i]! - os.x[o.od]!) / o.dlugosc;
      ksztalt[i] = strona === 0 ? 1 - s : s;
    }
    calkujOdcinek(os, o, ksztalt, zera, zera, 0, w, koniec);
    const obrotLewy = -koniec[1]! / o.dlugosc;
    F[cel + strona] = obrotLewy;
    F[cel + 2 + strona] = -koniec[0]! - obrotLewy;
  }
}
