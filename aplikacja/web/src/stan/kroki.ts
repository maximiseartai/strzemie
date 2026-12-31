import type { Json } from '@strzemie/edycja/json';
import { teSame } from '@strzemie/edycja/slad';
import type { StoreApi } from 'zustand';

const LIMIT_HISTORII = 200;

export type Kierunek = 'cofnij' | 'ponow';

export type OdKiedy = 'teraz' | 'sprzedGestu';

interface Stan<T> {
  readonly teraz: T;
  readonly przeszlosc: readonly T[];
  readonly przyszlosc: readonly T[];
}

interface Historia<T> extends Stan<T> {
  readonly gest: string | null;
  readonly przedGestem: Stan<T> | null;
}

export type PolaHistorii<T> = Omit<Historia<T>, 'teraz'>;

export const BEZ_HISTORII = { przeszlosc: [], przyszlosc: [], gest: null, przedGestem: null } satisfies PolaHistorii<never>;

export const samaHistoria = <T>({ przeszlosc, przyszlosc, gest, przedGestem }: PolaHistorii<T>): PolaHistorii<T> => ({ przeszlosc, przyszlosc, gest, przedGestem });

export const historiaZ = <T>(teraz: T, pola: PolaHistorii<T>): Historia<T> => ({ teraz, ...samaHistoria(pola) });

const bezGestu = <T>({ teraz, przeszlosc, przyszlosc }: Stan<T>): Historia<T> => ({ ...BEZ_HISTORII, teraz, przeszlosc, przyszlosc });

type TaSama<T> = (przed: T, teraz: T) => boolean;

const zakonczona = <T extends Json>(h: Historia<T>, taSama: TaSama<T> = teSame): Historia<T> => {
  if (h.gest === null) return h;

  return bezGestu(h.przedGestem && taSama(h.przedGestem.teraz, h.teraz) ? h.przedGestem : h);
};

interface Zmiana<T> {
  readonly zmiana: (t: T) => T;
  readonly gest: string | null;
  readonly od: OdKiedy;
}

function zmieniona<T extends Json>(byla: Historia<T>, { zmiana, gest, od }: Zmiana<T>): Historia<T> {
  const dalej = gest !== null && gest === byla.gest;
  const h = dalej ? byla : zakonczona(byla);
  const teraz = zmiana(dalej && od === 'sprzedGestu' && h.przedGestem ? h.przedGestem.teraz : h.teraz);

  if (teraz === h.teraz || (gest === null && teSame(h.teraz, teraz))) return h;

  if (dalej) return { ...h, teraz };
  const przedGestem = gest === null ? null : { teraz: h.teraz, przeszlosc: h.przeszlosc, przyszlosc: h.przyszlosc };

  return { teraz, przeszlosc: [...h.przeszlosc, h.teraz].slice(-LIMIT_HISTORII), przyszlosc: [], gest, przedGestem };
}

function cofnieta<T extends Json>(byla: Historia<T>): Historia<T> {
  const h = zakonczona(byla);
  const teraz = h.przeszlosc.at(-1);

  return teraz === undefined ? h : bezGestu({ teraz, przeszlosc: h.przeszlosc.slice(0, -1), przyszlosc: [h.teraz, ...h.przyszlosc] });
}

function ponowiona<T extends Json>(byla: Historia<T>): Historia<T> {
  const h = zakonczona(byla);
  const [teraz, ...przyszlosc] = h.przyszlosc;

  return teraz === undefined ? h : bezGestu({ teraz, przeszlosc: [...h.przeszlosc, h.teraz], przyszlosc });
}

const zPodmiana = <T>({ teraz, przeszlosc, przyszlosc }: Stan<T>, zmiana: (t: T) => T): Stan<T> => ({ teraz: zmiana(teraz), przeszlosc: przeszlosc.map(zmiana), przyszlosc: przyszlosc.map(zmiana) });

export interface Nawigacja {
  readonly zakoncz: () => void;
  readonly przerwij: (gest?: string) => void;
  readonly powrotSprzedGestu: () => (() => void) | null;
  readonly cofnij: () => void;
  readonly ponow: () => void;
}

export type Zmien<T> = (zmiana: (t: T) => T, gest?: string | null, od?: OdKiedy) => void;

export interface Edycja<T> extends Nawigacja {
  readonly zmien: Zmien<T>;
}

export interface Kroki<T> extends Edycja<T> {
  readonly zakoncz: (taSama?: TaSama<T>) => void;
  readonly teraz: () => T | null;
  readonly naPoczatku: () => T | null;
  readonly podmienWszedzie: (zmiana: (t: T) => T) => void;
}

export function krokiW<S, T extends Json>(store: Pick<StoreApi<S>, 'getState' | 'setState'>, czytaj: (s: S) => Historia<T> | null, zapisz: (h: Historia<T>, s: S) => Partial<S>): Kroki<T> {
  const krok = (nastepna: (h: Historia<T>) => Historia<T>): void => {
    const s = store.getState();
    const h = czytaj(s);
    const po = h && nastepna(h);

    if (po && po !== h) store.setState(zapisz(po, s));
  };

  const powrotSprzedGestu = (): (() => void) | null => {
    const przed = czytaj(store.getState())?.przedGestem;

    return przed ? () => krok(() => bezGestu(przed)) : null;
  };

  return {
    teraz: () => czytaj(store.getState())?.teraz ?? null,
    naPoczatku: () => czytaj(store.getState())?.przeszlosc[0] ?? null,
    zmien: (zmiana, gest = null, od = 'teraz') => krok((h) => zmieniona(h, { zmiana, gest, od })),
    zakoncz: (taSama) => krok((h) => zakonczona(h, taSama)),
    powrotSprzedGestu,
    przerwij: (gest) => { if (gest === undefined || gest === czytaj(store.getState())?.gest) powrotSprzedGestu()?.(); },
    cofnij: () => krok(cofnieta),
    ponow: () => krok(ponowiona),
    podmienWszedzie: (zmiana) => krok((h) => ({ ...zPodmiana(h, zmiana), gest: h.gest, przedGestem: h.przedGestem && zPodmiana(h.przedGestem, zmiana) })),
  };
}

export interface Soczewka<D, W> {
  readonly widok: (dokument: D) => W | null;
  readonly wpisz: (dokument: D, przed: W, po: W) => D;
}

export interface Okno<W> extends Edycja<W> {
  readonly widok: () => W | null;
  readonly naPoczatku: () => W | null;
}

export function oknoNa<D extends Json & object, W extends Json>(kroki: Kroki<D>, { widok, wpisz }: Soczewka<D, W>): Okno<W> {
  const widoki = new WeakMap<D, { readonly widok: W | null }>();

  const zPamieci = (dokument: D): W | null => {
    const gotowy = widoki.get(dokument) ?? { widok: widok(dokument) };
    widoki.set(dokument, gotowy);

    return gotowy.widok;
  };

  const widokZ = (dokument: D | null): W | null => dokument && zPamieci(dokument);

  return {
    ...kroki,
    zakoncz: () => kroki.zakoncz((przed, teraz) => teSame(zPamieci(przed), zPamieci(teraz))),
    widok: () => widokZ(kroki.teraz()),
    naPoczatku: () => {
      const poczatek = widokZ(kroki.naPoczatku());

      return teSame(poczatek, widokZ(kroki.teraz())) ? null : poczatek;
    },
    zmien: (zmiana, gest, od) => kroki.zmien((dokument) => {
      const przed = zPamieci(dokument);
      const po = przed && zmiana(przed);

      return przed === null || po === null || po === przed ? dokument : wpisz(dokument, przed, po);
    }, gest, od),
  };
}
