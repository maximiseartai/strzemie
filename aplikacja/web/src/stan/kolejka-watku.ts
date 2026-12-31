import { useEffect, useState } from 'react';

import { zNaszegoWatku } from './watek.ts';

type Watek = Pick<Worker, 'postMessage' | 'addEventListener'>;

type Pytajacy = symbol;

type Odbior<W> = (wynik: W | null) => void;

export interface KolejkaWatku<P, W> {
  readonly rozgrzej: () => void;
  readonly zapytaj: (kto: Pytajacy, pytanie: P, odbierz: Odbior<W>) => void;
  readonly odwolaj: (kto: Pytajacy) => void;
}

interface Zlecenie<P, W> {
  readonly kto: Pytajacy;
  readonly pytanie: P;
  readonly odbierz: Odbior<W>;
}

export function kolejkaWatku<P, W>(nowyWatek: () => Watek): KolejkaWatku<P, W> {
  const czekaja = new Map<Pytajacy, Zlecenie<P, W>>();
  let watek: Watek | null = null;
  let liczone: Zlecenie<P, W> | null = null;

  function wezNastepne(): void {
    const [nastepne] = czekaja.values();

    if (liczone || !nastepne) return;
    czekaja.delete(nastepne.kto);
    liczone = nastepne;
    dajWatek().postMessage(nastepne.pytanie);
  }

  function oddaj(wynik: W | null): void {
    const gotowe = liczone;
    liczone = null;
    gotowe?.odbierz(wynik);
    wezNastepne();
  }

  function dajWatek(): Watek {
    if (watek) return watek;
    const nowy = nowyWatek();

    nowy.addEventListener('message', zNaszegoWatku<W>(oddaj));
    nowy.addEventListener('error', () => {
      watek = null;
      oddaj(null);
    });

    watek = nowy;

    return nowy;
  }

  return {
    rozgrzej: () => void dajWatek(),
    zapytaj(kto, pytanie, odbierz) {
      czekaja.set(kto, { kto, pytanie, odbierz });
      wezNastepne();
    },
    odwolaj(kto) {
      czekaja.delete(kto);

      if (liczone?.kto === kto) liczone = { ...liczone, odbierz: () => undefined };
    },
  };
}

export function rozgrzejPoBryle({ rozgrzej }: Pick<KolejkaWatku<never, never>, 'rozgrzej'>): void {
  if (typeof Worker === 'undefined') return;
  const poBryle = () => void import('../scena/index.tsx').catch(() => undefined).then(rozgrzej);

  if (document.readyState === 'complete') poBryle();
  else window.addEventListener('load', poBryle, { once: true });
}

export interface Gotowe<P, W> {
  readonly pytanie: P;
  readonly wynik: W | null;
}

export function useWynikZWatku<P, W>(kolejka: KolejkaWatku<P, W>, pytanie: P | null): Gotowe<P, W> | null {
  const [gotowe, ustaw] = useState<Gotowe<P, W> | null>(null);
  const [kto] = useState(() => Symbol('część ekranu'));

  useEffect(() => {
    if (pytanie !== null) kolejka.zapytaj(kto, pytanie, (wynik) => ustaw({ pytanie, wynik }));
  }, [kolejka, kto, pytanie]);

  useEffect(() => () => kolejka.odwolaj(kto), [kolejka, kto]);

  return gotowe;
}
