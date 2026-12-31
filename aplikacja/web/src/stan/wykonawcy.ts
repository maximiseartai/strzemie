import type { DoWatku, ZWatku } from './pracownik.ts';
import { zNaszegoWatku } from './watek.ts';

export type Watek = Pick<Worker, 'postMessage' | 'addEventListener' | 'terminate'>;

export type PowodPorazki = 'awaria' | 'zaDlugo';

export type Wiesc<Kawalek> = { readonly co: 'kawalek' | 'calosc'; readonly wynik: Kawalek } | { readonly co: 'koniec' } | { readonly co: 'blad'; readonly powod: PowodPorazki };

export const NAJDLUZSZA_CISZA_MS = 30_000;

export interface Wykonawca<Pytanie, Kawalek> {
  readonly rozgrzej: () => void;
  readonly policz: (pytanie: Pytanie, odbierz: (w: Wiesc<Kawalek>) => void) => void;
  readonly przerwijPoKawalku: () => void;
  readonly zatrzymaj: () => void;
}

export function jedenWatek<Pytanie, Kawalek>(nowyWatek: () => Watek): Wykonawca<Pytanie, Kawalek> {
  let watek: Watek | null = null;
  let odbiorca: ((w: Wiesc<Kawalek>) => void) | null = null;
  let cisza: ReturnType<typeof setTimeout> | undefined;

  const zatrzymaj = (): void => {
    clearTimeout(cisza);
    watek?.terminate();
    watek = null;
    odbiorca = null;
  };

  const przerwane = (powod: PowodPorazki): void => {
    const pytajacy = odbiorca;
    zatrzymaj();
    pytajacy?.({ co: 'blad', powod });
  };

  const mierzCisze = (): void => {
    clearTimeout(cisza);
    cisza = setTimeout(() => przerwane('zaDlugo'), NAJDLUZSZA_CISZA_MS);
  };

  const dajWatek = (): Watek => {
    if (watek) return watek;
    const nowy = nowyWatek();

    const odWatku = (w: ZWatku<Kawalek>): void => {
      if (watek !== nowy) return;

      switch (w.co) {
        case 'liczyDalej': return mierzCisze();
        case 'blad': return przerwane('awaria');
        case 'kawalek': {
          mierzCisze();

          return odbiorca?.(w);
        }

        case 'calosc': {
          clearTimeout(cisza);

          return odbiorca?.(w);
        }

        case 'koniec': {
          clearTimeout(cisza);

          return odbiorca?.({ co: 'koniec' });
        }

        default: return w satisfies never;
      }
    };

    nowy.addEventListener('message', zNaszegoWatku<ZWatku<Kawalek>>(odWatku));

    for (const awaria of ['error', 'messageerror'] as const) nowy.addEventListener(awaria, () => odWatku({ co: 'blad' }));
    watek = nowy;

    return nowy;
  };

  const wyslij = (w: DoWatku<Pytanie>): void => dajWatek().postMessage(w);

  return {
    rozgrzej: () => void dajWatek(),
    policz(pytanie, odbierz) {
      odbiorca = odbierz;
      mierzCisze();
      wyslij({ co: 'policz', pytanie });
    },
    przerwijPoKawalku: () => wyslij({ co: 'przerwij' }),
    zatrzymaj,
  };
}

export interface Podzial<Pytanie, Porcja> {
  readonly ile: () => number;
  readonly podziel: (pytanie: Pytanie, watkow: number) => readonly Porcja[];
}

export function pulaWatkow<Pytanie, Porcja, Wynik>(nowyWatek: () => Watek, { ile, podziel }: Podzial<Pytanie, Porcja>): Wykonawca<Pytanie, Wynik[]> {
  const watki: Wykonawca<Porcja, Wynik>[] = [];

  const zatrzymaj = (): void => {
    for (const w of watki) w.zatrzymaj();
  };

  return {
    rozgrzej: () => undefined,
    policz(pytanie, odbierz) {
      while (watki.length < ile()) watki.push(jedenWatek(nowyWatek));
      const porcje = podziel(pytanie, watki.length);
      const wyniki = new Map<number, Wynik>();
      const kolejne = porcje.entries();

      const wezPorcje = (watek: Wykonawca<Porcja, Wynik>): void => {
        const { value } = kolejne.next();

        if (!value) return;
        const [nr, porcja] = value;

        watek.policz(porcja, (w) => {
          if (w.co !== 'calosc') {
            zatrzymaj();
            odbierz({ co: 'blad', powod: w.co === 'blad' ? w.powod : 'awaria' });

            return;
          }

          wyniki.set(nr, w.wynik);

          if (wyniki.size === porcje.length) odbierz({ co: 'calosc', wynik: [...wyniki].toSorted(([a], [b]) => a - b).map(([, wynik]) => wynik) });
          else wezPorcje(watek);
        });
      };

      if (porcje.length === 0) odbierz({ co: 'calosc', wynik: [] });

      for (const w of watki) wezPorcje(w);
    },
    przerwijPoKawalku: () => undefined,
    zatrzymaj,
  };
}
