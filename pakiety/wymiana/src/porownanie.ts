import { policzBezOstrzezen, reakcjaWezla, ruchWezla, skrajne, stanTeraz, type Uklad } from '@strzemie/uklady';
import { naZwPionie } from './osie.ts';

export interface LiczbyDoPorownania {
  sumaReakcjiKN: number;
  sila: { wielkosc: 'M' | 'N'; pret: string; odWezla: string; xM: number; wartosc: number };
  ruch: { wezel: string; os: 'UX' | 'UY' | 'UZ'; mm: number };
}

const OSIE = ['UX', 'UY', 'UZ'] as const;

const MOMENT_Z_ZAOKRAGLEN = 1e-9;

const wieksza = <T>(ile: (v: T) => number) => (a: T, b: T): T => (ile(b) > ile(a) * (1 + 1e-9) ? b : a);

export function liczbyDoPorownania(uklad: Uklad): LiczbyDoPorownania | null {
  const wynik = policzBezOstrzezen(uklad);

  if (!wynik.ok) return null;
  const teraz = stanTeraz(wynik);

  const najwieksza = (wielkosc: 'M' | 'N') => uklad.prety.flatMap((p, nr) => {
    const { min, max } = skrajne(wynik, teraz, nr, wielkosc);

    return [min, max].map((v) => ({ wielkosc, pret: p.id, odWezla: p.od, xM: v.x, wartosc: v.wartosc }) as const);
  }).reduce(wieksza((v) => Math.abs(v.wartosc)));

  const [M, N] = [najwieksza('M'), najwieksza('N')];

  const ruchy = uklad.wezly.flatMap((w, nr) => naZwPionie(ruchWezla(teraz, nr).przesuniecie).map((mm, i) => ({ wezel: w.id, os: OSIE[i as 0], mm })));
  const podparte = uklad.wezly.flatMap((w, nr) => (w.podpora ? [reakcjaWezla(teraz, nr).sila[1]] : []));

  return {
    sumaReakcjiKN: podparte.reduce((s, v) => s + v, 0),
    sila: Math.abs(M.wartosc) > MOMENT_Z_ZAOKRAGLEN * Math.abs(N.wartosc) ? M : N,
    ruch: ruchy.reduce(wieksza((v) => Math.abs(v.mm))),
  };
}
