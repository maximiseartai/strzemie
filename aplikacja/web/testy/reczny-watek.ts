import { expect, vi } from 'vitest';

import type { DoWatku, ZWatku } from '../src/stan/pracownik.ts';

export class RecznyWatek<Pytanie, Kawalek> extends EventTarget {
  readonly skrzynka: Pytanie[] = [];

  readonly dostarczone: Pytanie[] = [];

  dziala = true;

  przerywany = false;

  postMessage(wiadomosc: DoWatku<Pytanie>): void {
    if (!this.dziala) return;
    this.przerywany = wiadomosc.co === 'przerwij';

    if (wiadomosc.co === 'przerwij') return;
    this.skrzynka.push(wiadomosc.pytanie);
    this.dostarczone.push(wiadomosc.pytanie);
  }

  terminate(): void {
    this.dziala = false;
    this.skrzynka.length = 0;
  }

  oddajKawalek(policz: (pytanie: Pytanie) => Kawalek): void {
    const [pytanie] = this.skrzynka;
    this.wyslij({ co: 'kawalek', wynik: policz(pytanie ?? expect.fail('wątek nie ma czego liczyć')) });
  }

  oddaj(policz: (pytanie: Pytanie) => Kawalek): void {
    this.wyslij({ co: 'calosc', wynik: policz(this.wez()) });
  }

  dajZnak(): void {
    this.wyslij({ co: 'liczyDalej' });
  }

  skonczPoKawalku(): void {
    this.wez();
    this.wyslij({ co: 'koniec' });
  }

  zglosBlad(): void {
    this.wez();
    this.wyslij({ co: 'blad' });
  }

  wywrocSie(): void {
    this.wez();
    this.dispatchEvent(new Event('error'));
  }

  niePobierzKodu(): void {
    this.skrzynka.length = 0;
    this.dispatchEvent(new Event('error'));
  }

  private wez(): Pytanie {
    return this.skrzynka.shift() ?? expect.fail('wątek nie ma czego liczyć');
  }

  private wyslij(data: ZWatku<Kawalek>): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

export interface ReczneWatki<Pytanie, Kawalek> {
  readonly podstaw: () => void;
  readonly wszystkie: readonly RecznyWatek<Pytanie, Kawalek>[];
  readonly zywe: () => readonly RecznyWatek<Pytanie, Kawalek>[];
  readonly ostatni: () => RecznyWatek<Pytanie, Kawalek>;
  readonly liczacy: () => RecznyWatek<Pytanie, Kawalek>;
  readonly czekaja: () => Pytanie[];
}

export function reczneWatki<Pytanie, Kawalek>(): ReczneWatki<Pytanie, Kawalek> {
  const wszystkie: RecznyWatek<Pytanie, Kawalek>[] = [];

  class Zapamietany extends RecznyWatek<Pytanie, Kawalek> {
    constructor() {
      super();
      wszystkie.push(this);
    }
  }

  const podstaw = (): void => void vi.stubGlobal('Worker', Zapamietany);
  podstaw();

  return {
    podstaw,
    wszystkie,
    zywe: () => wszystkie.filter((w) => w.dziala),
    ostatni: () => wszystkie.at(-1) ?? expect.fail('nie ma żadnego wątku'),
    liczacy: () => wszystkie.find((w) => w.skrzynka.length > 0) ?? expect.fail('żaden wątek nie liczy'),
    czekaja: () => wszystkie.flatMap((w) => w.skrzynka),
  };
}

export interface PracownikWTescie<Pytanie, Kawalek> {
  readonly zlec: (wiadomosc: DoWatku<Pytanie>) => void;
  readonly wyslane: ZWatku<Kawalek>[];
  readonly nasluchow: () => number;
}

export function pracownikWTescie<Pytanie, Kawalek>(): PracownikWTescie<Pytanie, Kawalek> {
  const wyslane: ZWatku<Kawalek>[] = [];
  const nasluchy: ((zdarzenie: MessageEvent<DoWatku<Pytanie>>) => void)[] = [];

  vi.stubGlobal('self', {
    addEventListener: (_: 'message', odbierz: (zdarzenie: MessageEvent<DoWatku<Pytanie>>) => void) => void nasluchy.push(odbierz),
    postMessage: (w: ZWatku<Kawalek>) => void wyslane.push(w),
  });

  return {
    wyslane,
    nasluchow: () => nasluchy.length,
    zlec: (data) => {
      for (const odbierz of nasluchy) odbierz(new MessageEvent('message', { data }));
    },
  };
}
