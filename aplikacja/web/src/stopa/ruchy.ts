/** Co znaczy pociągnięcie każdej rzeczy na stopie, niezależnie od tego, na którym rysunku się ją chwyta. Odległości w metrach od miejsca chwycenia. */
import type { KierunekStopy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { ktoreSily, policzona, stopaZ, ustawBok, ustawGlebokosc, ustawMimosrod, ustawPrzesuniecie, ustawWysokosc, wysokosc } from './model.ts';
import type { Przed } from './Uchwyt.tsx';
import { wymagane } from '@strzemie/silnik/krotki';

/** Wymiary na budowie idą co 5 cm. Z Alt co 1 cm. */
const MODUL = 0.05;
const DROBNO = 0.01;
const co = (v: number, drobno: boolean): number => { const m = drobno ? DROBNO : MODUL; return Math.round(v / m) * m; };
type Wektor = { L: number; B: number };

/** Obie krawędzie odsuwają się naraz, więc słup zostaje tam, gdzie stał. `d` to ruch jednej z nich na zewnątrz. */
export const rozciagnij = ({ u }: Przed, k: KierunekStopy, d: number, drobno: boolean): Uklad => ustawBok(u, k, co(wymagane(stopaZ(u).stopa.stopnie[0], 'stopień swobody')[k] + 2 * d, drobno));
export const podnies = ({ u }: Przed, d: number, drobno: boolean): Uklad => ustawWysokosc(u, co(wymagane(stopaZ(u).stopa.stopnie.at(-1), 'stopień swobody').h + d, drobno));
export const poglebiaj = ({ u }: Przed, d: number, drobno: boolean): Uklad => ustawGlebokosc(u, co(stopaZ(u).stopa.glebokosc + d, drobno));

/** @param prog z tylu metrów siła przeskakuje na oś stopy, 0 = wcale */
export function przesunSile({ u }: Przed, nr: number, d: Wektor, prog: number): Uklad {
  const r = policzona(u);
  const k = r.ok ? r.wynik.kombinacje[nr] : undefined;
  if (!k) return u;
  const { e } = k[ktoreSily(stopaZ(u))].efektywne;
  const cel = (q: KierunekStopy) => { const v = e[q] + d[q]; return Math.abs(v) < prog ? 0 : v; };
  return ustawMimosrod(u, nr, { L: cel('L'), B: cel('B') });
}

/** Miejsce słupa, przy którym siła trafia w środek podstawy i nacisk jest wszędzie równy. Mimośród zależy od niego liniowo. null = nie ma takiego. */
export function podSila(u: Uklad, nr: number): Wektor | null {
  const mimosrod = (v: Uklad): Wektor | null => { const r = policzona(v); const s = r.ok ? r.wynik.kombinacje[nr]?.[ktoreSily(stopaZ(v))].efektywne : undefined; return s && s.V > 0 ? s.e : null; };
  const p = stopaZ(u).stopa.przesuniecie;
  const D = 0.01;
  // Próbny krok idzie do środka, bo dalej od niego słup mógłby już nie zmieścić się na stopie.
  const krok = { L: p.L > 0 ? -D : D, B: p.B > 0 ? -D : D };
  const [a, b] = [mimosrod(u), mimosrod(ustawPrzesuniecie(u, { L: p.L + krok.L, B: p.B + krok.B }))];
  if (!a || !b) return null;
  const w = (k: KierunekStopy) => { const nachylenie = (b[k] - a[k]) / krok[k]; return nachylenie > 1e-6 ? p[k] - a[k] / nachylenie : 0; };
  return { L: w('L'), B: w('B') };
}

/** Słup przyciągają dwa miejsca: środek stopy i to, w którym nacisk się wyrównuje. */
export function przesunSlup({ u }: Przed, nr: number, d: Wektor, prog: number, drobno: boolean): Uklad {
  const p = stopaZ(u).stopa.przesuniecie;
  const rowno = podSila(u, nr);
  const cel = (k: KierunekStopy) => {
    const v = p[k] + d[k];
    const magnes = [0, ...(rowno ? [rowno[k]] : [])].filter((m) => Math.abs(v - m) < prog).sort((a, b) => Math.abs(v - a) - Math.abs(v - b))[0];
    return magnes ?? co(v, drobno);
  };
  return ustawPrzesuniecie(u, { L: cel('L'), B: cel('B') });
}

export const KROK = { bok: MODUL, sila: 0.01, drobno: DROBNO } as const;
export const calkowita = (u: Uklad): number => wysokosc(stopaZ(u).stopa);
