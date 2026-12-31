import { useEffect, useRef, useState } from 'react';

import type { Umowa, UmowaKawalkow } from './pracownik.ts';
import { jedenWatek, pulaWatkow, type Podzial, type PowodPorazki, type Watek, type Wiesc, type Wykonawca } from './wykonawcy.ts';

type Pytajacy = symbol;

export type Udana<W> = { readonly stan: 'gotowe' | 'zaDlugo'; readonly wynik: W; readonly ms: number };

export type Odpowiedz<W> = Udana<W> | { readonly stan: 'liczy'; readonly wynik: W } | { readonly stan: 'nieudane'; readonly wynik: W | null; readonly powod: PowodPorazki };

type Odbior<W> = (odpowiedz: Odpowiedz<W>) => void;

export interface KolejkaWatku<P, W> {
  readonly rozgrzej: () => void;
  readonly zapytaj: (kto: Pytajacy, pytanie: P, odbierz: Odbior<W>) => void;
  readonly odwolaj: (kto: Pytajacy) => void;
}

export interface Zasady<P, W> {
  readonly toSamo?: (a: P, b: P) => boolean;
  readonly zapamietaj?: (pytanie: P, odpowiedz: Udana<W>) => void;
}

export interface ZasadyKawalkow<P, W> extends Zasady<P, W> {
  readonly gdyNiktNieCzeka?: (pytanie: P) => 'doliczDoKonca' | 'przerwijPoKawalku' | 'zatrzymajWatek';
  readonly najdluzejPoKawalkuMs?: number;
}

interface Zlecenie<P, W> {
  readonly pytanie: P;
  readonly odbierz: Odbior<W>;
}

interface Liczone<P, W> {
  readonly pytanie: P;
  readonly odbiorcy: Map<Pytajacy, Odbior<W>>;
  readonly ponowione: boolean;
  readonly od: number;
  przerywane: boolean;
  dotad: W | null;
}

function zbudujKolejke<P, W, K>(wykonawca: Wykonawca<P, K>, dolacz: (dotad: W | null, kawalek: K) => W, zasady: ZasadyKawalkow<P, W>): KolejkaWatku<P, W> {
  const { zapamietaj, gdyNiktNieCzeka, najdluzejPoKawalkuMs } = zasady;
  const toSamo = (a: P, b: P): boolean => Object.is(a, b) || (zasady.toSamo?.(a, b) ?? false);
  const czekaja = new Map<Pytajacy, Zlecenie<P, W>>();
  let liczone: Liczone<P, W> | null = null;
  let zegar: ReturnType<typeof setTimeout> | undefined;

  const czekaNaTo = ({ odbiorcy }: Liczone<P, W>): boolean => [...odbiorcy.keys()].some((kto) => !czekaja.has(kto));

  function zacznij(pytanie: P, odbiorcy: Map<Pytajacy, Odbior<W>>, ponowione: boolean): void {
    const nowe: Liczone<P, W> = { pytanie, odbiorcy, ponowione, od: performance.now(), przerywane: false, dotad: null };
    liczone = nowe;
    wykonawca.policz(pytanie, (w) => odWatku(nowe, w));
  }

  function dolaczCzekajacychNaToSamo(szukane: P, odbiorcy: Map<Pytajacy, Odbior<W>>): void {
    for (const [kto, { pytanie, odbierz }] of czekaja) {
      if (!toSamo(pytanie, szukane)) continue;
      odbiorcy.set(kto, odbierz);
      czekaja.delete(kto);
    }
  }

  function wezNastepne(): void {
    const [pierwsze] = czekaja.values();

    if (liczone || !pierwsze) return;
    const odbiorcy = new Map<Pytajacy, Odbior<W>>();
    dolaczCzekajacychNaToSamo(pierwsze.pytanie, odbiorcy);
    zacznij(pierwsze.pytanie, odbiorcy, false);
  }

  const udana = (to: Liczone<P, W>, stan: Udana<W>['stan'], wynik: W): Udana<W> => ({ stan, wynik, ms: performance.now() - to.od });

  function powiedz({ odbiorcy }: Liczone<P, W>, odpowiedz: Odpowiedz<W>): void {
    for (const odbierz of odbiorcy.values()) odbierz(odpowiedz);
  }

  function zakoncz(to: Liczone<P, W>, odpowiedz: Odpowiedz<W> | null): void {
    clearTimeout(zegar);
    liczone = null;

    if (odpowiedz?.stan === 'gotowe' || odpowiedz?.stan === 'zaDlugo') {
      dolaczCzekajacychNaToSamo(to.pytanie, to.odbiorcy);
      zapamietaj?.(to.pytanie, odpowiedz);
    }

    try {
      if (odpowiedz) powiedz(to, odpowiedz);
    } finally {
      wezNastepne();
    }
  }

  function poAwarii(to: Liczone<P, W>, powod: PowodPorazki): void {
    if (!czekaNaTo(to)) zakoncz(to, null);
    else if (to.ponowione) {
      for (const kto of czekaja.keys()) to.odbiorcy.delete(kto);
      zakoncz(to, { stan: 'nieudane', wynik: to.dotad, powod });
    } else {
      clearTimeout(zegar);
      zacznij(to.pytanie, to.odbiorcy, true);
    }
  }

  function odWatku(to: Liczone<P, W>, w: Wiesc<K>): void {
    if (liczone !== to) return;

    switch (w.co) {
      case 'kawalek':
        to.dotad = dolacz(to.dotad, w.wynik);
        clearTimeout(zegar);

        if (najdluzejPoKawalkuMs !== undefined) zegar = setTimeout(() => zaDlugo(to), najdluzejPoKawalkuMs);
        powiedz(to, { stan: 'liczy', wynik: to.dotad });

        return;
      case 'calosc': return zakoncz(to, udana(to, 'gotowe', dolacz(to.dotad, w.wynik)));
      case 'koniec':
        if (to.przerywane) return zakoncz(to, null);

        return to.dotad === null ? poAwarii(to, 'awaria') : zakoncz(to, udana(to, 'gotowe', to.dotad));
      case 'blad': return poAwarii(to, w.powod);
      default: return w satisfies never;
    }
  }

  function zaDlugo(to: Liczone<P, W>): void {
    wykonawca.zatrzymaj();
    zakoncz(to, to.dotad === null ? null : udana(to, 'zaDlugo', to.dotad));
  }

  function ustapNowszym(): void {
    if (!liczone || czekaNaTo(liczone)) return;

    switch (gdyNiktNieCzeka?.(liczone.pytanie)) {
      case undefined:
      case 'doliczDoKonca': return;
      case 'przerwijPoKawalku':
        if (!liczone.przerywane) wykonawca.przerwijPoKawalku();
        liczone.przerywane = true;

        return;
      case 'zatrzymajWatek':
        wykonawca.zatrzymaj();

        return zakoncz(liczone, null);
      default: throw new Error('Kolejka nie zna tej zasady.');
    }
  }

  return {
    rozgrzej: wykonawca.rozgrzej,
    zapytaj(kto, pytanie, odbierz) {
      if (liczone && !liczone.przerywane && toSamo(liczone.pytanie, pytanie)) {
        czekaja.delete(kto);
        liczone.odbiorcy.set(kto, odbierz);

        if (liczone.dotad !== null) odbierz({ stan: 'liczy', wynik: liczone.dotad });

        return;
      }

      czekaja.set(kto, { pytanie, odbierz });
      ustapNowszym();
      wezNastepne();
    },
    odwolaj(kto) {
      czekaja.delete(kto);
      liczone?.odbiorcy.delete(kto);
      ustapNowszym();
    },
  };
}

export const kolejkaWatku = <U extends Umowa = never>(nowyWatek: () => Watek, zasady: NoInfer<Zasady<U['pytanie'], U['odpowiedz']>> = {}): KolejkaWatku<U['pytanie'], U['odpowiedz']> =>
  zbudujKolejke(jedenWatek<U['pytanie'], U['odpowiedz']>(nowyWatek), (_, wynik) => wynik, zasady);

export const kolejkaKawalkow = <U extends UmowaKawalkow = never>(nowyWatek: () => Watek, dolacz: (dotad: NoInfer<U['odpowiedz']> | null, kawalek: NoInfer<U['kawalek']>) => NoInfer<U['odpowiedz']>, zasady: NoInfer<ZasadyKawalkow<U['pytanie'], U['odpowiedz']>> = {}): KolejkaWatku<U['pytanie'], U['odpowiedz']> =>
  zbudujKolejke(jedenWatek<U['pytanie'], U['kawalek']>(nowyWatek), dolacz, zasady);

export const kolejkaPuli = <Pytanie, Porcja extends Umowa = never>(nowyWatek: () => Watek, podzial: NoInfer<Podzial<Pytanie, Porcja['pytanie']>>): KolejkaWatku<Pytanie, Porcja['odpowiedz'][]> =>
  zbudujKolejke(pulaWatkow<Pytanie, Porcja['pytanie'], Porcja['odpowiedz']>(nowyWatek, podzial), (_, wyniki) => wyniki, {});

export function rozgrzejPoBryle({ rozgrzej }: Pick<KolejkaWatku<never, never>, 'rozgrzej'>): void {
  if (typeof Worker === 'undefined') return;
  const poBryle = () => void import('../scena/index.tsx').catch(() => undefined).then(rozgrzej);

  if (document.readyState === 'complete') poBryle();
  else window.addEventListener('load', poBryle, { once: true });
}

export type Gotowe<P, W> = Odpowiedz<W> & { readonly pytanie: P };

export function useWynikZWatku<P, W>(kolejka: KolejkaWatku<P, W>, pytanie: P | null): Gotowe<P, W> | null {
  const [gotowe, ustaw] = useState<Gotowe<P, W> | null>(null);
  const [kto] = useState(() => Symbol('część ekranu'));
  const naEkranie = useRef<Gotowe<P, W> | null>(null);

  useEffect(() => {
    const juzStoi = naEkranie.current?.stan === 'gotowe' && naEkranie.current.pytanie === pytanie;

    if (naEkranie.current?.stan === 'nieudane') {
      naEkranie.current = null;
      ustaw(null);
    }

    if (pytanie === null || juzStoi) return kolejka.odwolaj(kto);

    kolejka.zapytaj(kto, pytanie, (odpowiedz) => {
      naEkranie.current = { ...odpowiedz, pytanie };
      ustaw(naEkranie.current);
    });
  }, [kolejka, kto, pytanie]);

  useEffect(() => () => kolejka.odwolaj(kto), [kolejka, kto]);

  return gotowe;
}
