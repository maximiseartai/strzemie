import { OSIE, skladowa, type Os, type Skladowa, type Tensor, type Wektor3 } from './tensor.ts';
import { pochodnaWielomianu, razyStala, stopienWielomianu, sumaWielomianow, wartoscWielomianu, type Wielomian } from './wielomian.ts';

export type PoleWektora = readonly [Wielomian, Wielomian, Wielomian];

export type PoleTensora = Readonly<Record<Skladowa, Wielomian>>;

export const OSIE_SKLADOWEJ: Record<Skladowa, readonly [Os, Os]> = { 11: [0, 0], 22: [1, 1], 33: [2, 2], 12: [0, 1], 13: [0, 2], 23: [1, 2] };

const dlaKazdej = <T>(f: (s: Skladowa) => T): Record<Skladowa, T> => ({ 11: f('11'), 22: f('22'), 33: f('33'), 12: f('12'), 13: f('13'), 23: f('23') });

export const odksztalceniaZPola = (u: PoleWektora): PoleTensora => dlaKazdej((s) => {
  const [i, j] = OSIE_SKLADOWEJ[s];

  return razyStala(sumaWielomianow(pochodnaWielomianu(u[i], j), pochodnaWielomianu(u[j], i)), 0.5);
});

export const tensorWPunkcie = (pole: PoleTensora, punkt: Wektor3): Tensor => dlaKazdej((s) => wartoscWielomianu(pole[s], punkt));

export interface RownanieRownowagi {
  pochodne: readonly [Wielomian, Wielomian, Wielomian];
  silaObjetosciowa: Wielomian;
  suma: Wielomian;
}

export function rownaniaRownowagi(sigma: PoleTensora, silyObjetosciowe: PoleWektora): [RownanieRownowagi, RownanieRownowagi, RownanieRownowagi] {
  const wKierunku = (i: Os): RownanieRownowagi => {
    const pochodna = (j: Os) => pochodnaWielomianu(sigma[skladowa(j, i)], j);
    const pochodne = [pochodna(0), pochodna(1), pochodna(2)] as const;

    return { pochodne, silaObjetosciowa: silyObjetosciowe[i], suma: sumaWielomianow(...pochodne, silyObjetosciowe[i]) };
  };

  return [wKierunku(0), wKierunku(1), wKierunku(2)];
}

export type MiejsceBezOdksztalcen =
  | { gdzie: 'punkt'; punkt: Wektor3 }
  | { gdzie: 'wszędzie' }
  | { gdzie: 'nigdzie' }
  | { gdzie: 'wiele punktów'; ustalone: { os: Os; wartosc: number }[] }
  | { gdzie: 'równania wyższego stopnia' };

function doSchodkow(rownania: readonly (readonly [number, number, number, number])[]): number[][] {
  const A = rownania.map((r) => [...r]);
  let wiersz = 0;

  for (const os of OSIE) {
    const glowny = A.slice(wiersz).reduce((naj, r, i) => (Math.abs(r[os]!) > Math.abs(A[naj]![os]!) ? wiersz + i : naj), wiersz);

    if (wiersz >= A.length || Math.abs(A[glowny]![os]!) < 1e-12) continue;

    [A[wiersz], A[glowny]] = [A[glowny]!, A[wiersz]!];
    const dzielnik = A[wiersz]![os]!;
    A[wiersz] = A[wiersz]!.map((v) => v / dzielnik);

    for (const [i, r] of A.entries()) if (i !== wiersz) A[i] = r.map((v, k) => v - r[os]! * A[wiersz]![k]!);

    wiersz++;
  }

  return A;
}

const wspolczynnik = (w: Wielomian, potegi: Wektor3): number => w.find((j) => j.potegi.every((p, i) => p === potegi[i]))?.wspolczynnik ?? 0;

export function gdzieZnikajaLiniowe(eps: PoleTensora): MiejsceBezOdksztalcen {
  const liniowe = [eps['11'], eps['22'], eps['33']];

  if (liniowe.some((w) => stopienWielomianu(w) > 1)) return { gdzie: 'równania wyższego stopnia' };

  const schodki = doSchodkow(liniowe.map((w) => [wspolczynnik(w, [1, 0, 0]), wspolczynnik(w, [0, 1, 0]), wspolczynnik(w, [0, 0, 1]), -wspolczynnik(w, [0, 0, 0])] as const));
  const niezerowe = schodki.filter((r) => r.slice(0, 3).some((v) => Math.abs(v) > 1e-12));

  if (schodki.some((r) => !niezerowe.includes(r) && Math.abs(r[3]!) > 1e-12)) return { gdzie: 'nigdzie' };

  if (niezerowe.length === 0) return { gdzie: 'wszędzie' };

  if (niezerowe.length === 3) return { gdzie: 'punkt', punkt: [niezerowe[0]![3]!, niezerowe[1]![3]!, niezerowe[2]![3]!] };

  const ustalone = niezerowe.flatMap((r) => {
    const osie = OSIE.filter((os) => Math.abs(r[os]!) > 1e-12);

    return osie.length === 1 ? [{ os: osie[0]!, wartosc: r[3]! }] : [];
  });

  return { gdzie: 'wiele punktów', ustalone };
}
