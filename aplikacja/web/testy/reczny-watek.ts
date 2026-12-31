import { expect, vi } from 'vitest';

export class RecznyWatek<Pytanie, Odpowiedz> extends EventTarget {
  onmessage: ((zdarzenie: MessageEvent<Odpowiedz>) => void) | null = null;

  onerror: (() => void) | null = null;

  readonly skrzynka: Pytanie[] = [];

  readonly dostarczone: Pytanie[] = [];

  dziala = true;

  postMessage(pytanie: Pytanie): void {
    if (!this.dziala) return;
    this.skrzynka.push(pytanie);
    this.dostarczone.push(pytanie);
  }

  terminate(): void {
    this.dziala = false;
    this.skrzynka.length = 0;
  }

  oddajKawalek(policz: (pytanie: Pytanie) => Odpowiedz): void {
    const [pytanie] = this.skrzynka;

    this.wyslij(policz(pytanie ?? expect.fail('wątek nie ma czego liczyć')));
  }

  oddaj(policz: (pytanie: Pytanie) => Odpowiedz): void {
    this.wyslij(policz(this.skrzynka.shift() ?? expect.fail('wątek nie ma czego liczyć')));
  }

  wywrocSie(): void {
    this.skrzynka.shift();
    this.zglosBlad();
  }

  niePobierzKodu(): void {
    this.terminate();
    this.zglosBlad();
  }

  private wyslij(data: Odpowiedz): void {
    const zdarzenie = new MessageEvent('message', { data });
    this.onmessage?.(zdarzenie);
    this.dispatchEvent(zdarzenie);
  }

  private zglosBlad(): void {
    this.onerror?.();
    this.dispatchEvent(new Event('error'));
  }
}

export interface ReczneWatki<Pytanie, Odpowiedz> {
  readonly podstaw: () => void;
  readonly wszystkie: readonly RecznyWatek<Pytanie, Odpowiedz>[];
  readonly ostatni: () => RecznyWatek<Pytanie, Odpowiedz>;
  readonly liczacy: () => RecznyWatek<Pytanie, Odpowiedz>;
  readonly czekaja: () => Pytanie[];
}

export function reczneWatki<Pytanie, Odpowiedz>(): ReczneWatki<Pytanie, Odpowiedz> {
  const wszystkie: RecznyWatek<Pytanie, Odpowiedz>[] = [];

  class Zapamietany extends RecznyWatek<Pytanie, Odpowiedz> {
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
    ostatni: () => wszystkie.at(-1) ?? expect.fail('nie ma żadnego wątku'),
    liczacy: () => wszystkie.find((w) => w.skrzynka.length > 0) ?? expect.fail('żaden wątek nie liczy'),
    czekaja: () => wszystkie.flatMap((w) => w.skrzynka),
  };
}
