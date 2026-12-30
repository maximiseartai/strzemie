/** Belki, dla których błąd szybkiego algorytmu jest zmierzony. Granice pochodzą z losowania w `eksperyment/wersja-2`. */
import { policzSzybko, type Belka } from './szybki.ts';

const PROSTOKAT = {
  szerokosc: { od: 150, do: 1000 },
  wysokosc: { od: 200, do: 1500 },
  /** Powyżej C50/60 norma zmienia wykres naprężeń (tablica 3.1), a z nim stałe 17/21, 99/238 i 0,0035. */
  beton: { od: 12, do: 50 },
  otulina: { od: 15, do: 60 },
  liczbaPretow: { od: 2, do: 10 },
  srednicaPretow: { od: 8, do: 40 },
  srednicaStrzemion: { od: 6, do: 16 },
  ramiona: { od: 2, do: 6 },
  rozstaw: { od: 50, do: 400 },
  /** L/d. */
  smuklosc: { od: 5, do: 30 },
  /** Moment prawie stały przez nośność. */
  obciazenie: { od: 0.05, do: 0.95 },
} as const;
export type CechaSzybkiego = keyof typeof PROSTOKAT | 'gruboscPolki' | 'wysiegPolki';
type Zakres = Partial<Record<CechaSzybkiego, { od: number; do: number }>>;

/** Rozszerzenia mierzyliśmy w węższym zakresie niż prostokąt. */
const ROZSZERZENIE = {
  szerokosc: { od: 200, do: 400 },
  wysokosc: { od: 300, do: 800 },
  beton: { od: 20, do: 50 },
  otulina: { od: 25, do: 40 },
  liczbaPretow: { od: 2, do: 6 },
  srednicaPretow: { od: 10, do: 32 },
  srednicaStrzemion: { od: 6, do: 12 },
  ramiona: { od: 2, do: 4 },
  rozstaw: { od: 75, do: 300 },
  smuklosc: { od: 8, do: 22 },
  obciazenie: { od: 0.35, do: 0.7 },
} as const;

export const ZAKRES_SZYBKIEGO = {
  prostokat: PROSTOKAT,
  teowy: { ...ROZSZERZENIE, gruboscPolki: { od: 80, do: 200 }, wysiegPolki: { od: 100, do: 800 } },
  dwieWarstwy: ROZSZERZENIE,
  wspornik: { ...ROZSZERZENIE, smuklosc: { od: 3, do: 9 } },
  utwierdzona: { ...ROZSZERZENIE, smuklosc: { od: 12, do: 30 } },
} as const satisfies Record<string, Zakres>;
export type UkladSzybkiego = keyof typeof ZAKRES_SZYBKIEGO;

export type PowodSzybkiego =
  | { rodzaj: 'niezmierzone'; cecha: CechaSzybkiego; wartosc: number; od: number; do: number }
  /** Tego układu nie mierzyliśmy: półka i druga warstwa prętów razem albo któraś z nich poza belką swobodnie podpartą. */
  | { rodzaj: 'uklad'; co: 'polka' | 'drugaWarstwa' };

const LUZ = 1e-3;

const uklad = (b: Belka): UkladSzybkiego => (b.schemat !== 'swobodna' ? b.schemat : b.bf !== b.b ? 'teowy' : b.nDol2 > 0 ? 'dwieWarstwy' : 'prostokat');

/** Wszystko, czym belka wychodzi poza zakres. Pusta lista znaczy, że błąd algorytmu dla takich belek jest znany. */
export function pozaZakresemSzybkiego(b: Belka): PowodSzybkiego[] {
  const u = uklad(b);
  const zakres: Zakres = ZAKRES_SZYBKIEGO[u];
  const powody: PowodSzybkiego[] = [];
  const sprawdz = (cecha: CechaSzybkiego, wartosc: number): void => {
    const granice = zakres[cecha];
    if (granice && !(wartosc >= granice.od * (1 - LUZ) && wartosc <= granice.do * (1 + LUZ))) powody.push({ rodzaj: 'niezmierzone', cecha, wartosc, ...granice });
  };
  const rozciagane = b.schemat === 'swobodna' ? b.fiDol : b.fiGora;
  sprawdz('szerokosc', b.b);
  sprawdz('wysokosc', b.h);
  sprawdz('beton', b.fck);
  sprawdz('otulina', b.c);
  for (const n of [b.nDol, b.nGora]) sprawdz('liczbaPretow', n);
  for (const fi of [b.fiDol, b.fiGora]) sprawdz('srednicaPretow', fi);
  sprawdz('srednicaStrzemion', b.fiStrz);
  sprawdz('ramiona', b.ramiona);
  sprawdz('rozstaw', b.rozstaw);
  sprawdz('smuklosc', b.L / (b.h - b.c - b.fiStrz - rozciagane / 2));
  sprawdz('obciazenie', b.Mqp / policzSzybko(b).MRd);
  sprawdz('gruboscPolki', b.hf);
  sprawdz('wysiegPolki', (b.bf - b.b) / 2);
  if (b.bf !== b.b && u !== 'teowy') powody.push({ rodzaj: 'uklad', co: 'polka' });
  if (b.nDol2 > 0 && (u !== 'dwieWarstwy' || b.nDol2 > b.nDol)) powody.push({ rodzaj: 'uklad', co: 'drugaWarstwa' });
  return powody;
}
