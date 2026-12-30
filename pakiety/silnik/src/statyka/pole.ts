/**
 * Równowaga odcinków. `Pole` zbiera obciążenia i trzyma V oraz M policzone wprost z równowagi, bez udziału sztywności.
 * Dlatego siły w belkach statycznie wyznaczalnych są dokładne do błędu zaokrągleń.
 *
 * Skręcanie to ta sama arytmetyka: przy stałej sztywności skrętnej moment skręcający między dwiema podporami
 * rozkłada się jak siła poprzeczna w belce swobodnie podpartej, więc korzysta z tego samego pola.
 */
import type { Tablica } from '../wyniki.ts';
import type { Podzial } from './uklad.ts';

export interface Pole {
  podzial: Podzial;
  x: Tablica;
  V: Tablica;
  M: Tablica;
  /** Obciążenie liniowe na elemencie od stacji `i` do `i + 1`: wartość na jego początku i końcu. */
  qa: Tablica;
  qb: Tablica;
  /** Siły i momenty przyłożone dokładnie w węzłach. */
  silaWezla: Tablica;
  momentWezla: Tablica;
}

/**
 * Wydaje wyzerowane tablice po `n` liczb, wycięte z większych kawałków pamięci. Przejazd potrzebuje ich tysięcy, a osobna tablica
 * kosztuje więcej niż jej wypełnienie.
 */
export function pulaTablic(n: number): () => Tablica {
  const NARAZ = 128;
  let kawalek = new Float64Array(0);
  let zajete = 0;
  return () => {
    if (zajete === kawalek.length) [kawalek, zajete] = [new Float64Array(NARAZ * n), 0];
    return kawalek.subarray(zajete, (zajete += n));
  };
}

/** @param gotowe wyzerowane tablice do użycia zamiast nowych  @param nowa skąd brać pozostałe */
export function nowePole(podzial: Podzial, x: Tablica, gotowe: Partial<Pick<Pole, 'M' | 'qa' | 'qb'>> = {}, nowa: () => Tablica = () => new Float64Array(x.length)): Pole {
  const w = podzial.wezly.length;
  return {
    podzial, x,
    V: nowa(), M: gotowe.M ?? nowa(), qa: gotowe.qa ?? nowa(), qb: gotowe.qb ?? nowa(),
    silaWezla: new Float64Array(w), momentWezla: new Float64Array(w),
  };
}

/** Siła `P` w położeniu `a`, skok przed stacją `skok`. */
export function dodajSile(p: Pole, skok: number, a: number, P: number): void {
  const { x, V, M, podzial } = p;
  const miejsce = podzial.miejsceSkoku[skok]!;
  if (miejsce < 0) {
    p.silaWezla[~miejsce]! += P;
    return;
  }
  const koniec = podzial.odcinki[miejsce]!.do;
  for (let i = skok; i <= koniec; i++) {
    V[i]! -= P;
    M[i]! -= P * (x[i]! - a);
  }
}

/** Moment skupiony, dodatni podnosi wykres M przy przejściu w prawo. */
export function dodajMoment(p: Pole, skok: number, M0: number): void {
  const miejsce = p.podzial.miejsceSkoku[skok]!;
  if (miejsce < 0) {
    p.momentWezla[~miejsce]! += M0;
    return;
  }
  const koniec = p.podzial.odcinki[miejsce]!.do;
  for (let i = skok; i <= koniec; i++) p.M[i]! += M0;
}

/**
 * Moment rozłożony `m(x) = m0 + nachylenie·(x - x0)` na metr belki, między stacjami `od` i `do`. Daje go siła wzdłuż belki przyłożona poza
 * jej środkiem. Równanie to M' = V + m, więc wygięcie wykresu M między stacjami jest takie, jakby obciążenie zmalało o nachylenie.
 */
export function dodajMomentRozlozony(p: Pole, od: number, do_: number, x0: number, m0: number, nachylenie: number): void {
  const { x, M, qa, qb } = p;
  for (const o of p.podzial.odcinki) {
    const a = Math.max(od, o.od);
    const b = Math.min(do_, o.do);
    if (a >= b) continue;
    const m = m0 + nachylenie * (x[a]! - x0);
    for (let i = a; i < b; i++) {
      qa[i]! -= nachylenie;
      qb[i]! -= nachylenie;
    }
    for (let i = a + 1; i <= o.do; i++) {
      const t = x[Math.min(i, b)]! - x[a]!;
      M[i]! += t * (m + (nachylenie * t) / 2);
    }
  }
}

/** Obciążenie `q(x) = q0 + nachylenie·(x - x0)` między stacjami `od` i `do`. */
export function dodajLiniowe(p: Pole, od: number, do_: number, x0: number, q0: number, nachylenie: number): void {
  const { x, V, M, qa, qb } = p;
  for (const o of p.podzial.odcinki) {
    const a = Math.max(od, o.od);
    const b = Math.min(do_, o.do);
    if (a >= b) continue;
    const xa = x[a]!;
    const q = q0 + nachylenie * (xa - x0);
    for (let i = a; i < b; i++) {
      qa[i]! += q + nachylenie * (x[i]! - xa);
      qb[i]! += q + nachylenie * (x[i + 1]! - xa);
    }
    for (let i = a + 1; i <= b; i++) {
      const t = x[i]! - xa;
      V[i]! -= t * (q + (nachylenie * t) / 2);
      M[i]! -= t * t * (q / 2 + (nachylenie * t) / 6);
    }
    const t = x[b]! - xa;
    const Q = t * (q + (nachylenie * t) / 2);
    const S = t * t * (q / 2 + (nachylenie * t) / 6);
    for (let i = b + 1; i <= o.do; i++) {
      V[i]! -= Q;
      M[i]! -= S + Q * (x[i]! - x[b]!);
    }
  }
}

/** Dodaje do odcinka funkcję liniową momentu, czyli reakcję na jego lewym końcu. */
export function dodajReakcje(p: Pole, odcinek: number, V0: number, M0: number): void {
  const { od, do: koniec } = p.podzial.odcinki[odcinek]!;
  const x0 = p.x[od]!;
  for (let i = od; i <= koniec; i++) {
    p.V[i]! += V0;
    p.M[i]! += M0 + V0 * (p.x[i]! - x0);
  }
}

/**
 * Domyka równowagę po dodaniu wszystkich obciążeń: wsporniki mają na wolnym końcu siły z węzła,
 * przęsła są swobodnie podparte (M = 0 na obu końcach).
 */
export function domknij(p: Pole): void {
  const { V, M, x, silaWezla, momentWezla } = p;
  p.podzial.odcinki.forEach((o, k) => {
    switch (o.rodzaj) {
      case 'wspornikLewy':
        dodajReakcje(p, k, -silaWezla[k]!, momentWezla[k]!);
        break;
      case 'wspornikPrawy': {
        const V0 = silaWezla[k + 1]! - V[o.do]!;
        dodajReakcje(p, k, V0, -momentWezla[k + 1]! - M[o.do]! - V0 * (x[o.do]! - x[o.od]!));
        break;
      }
      case 'przeslo':
        dodajReakcje(p, k, -M[o.do]! / o.dlugosc, 0);
        M[o.do] = 0;
        break;
      default:
        o.rodzaj satisfies never;
    }
  });
}
