import { describe, expect, it } from 'vitest';

import { kolejkaWatku } from '../src/stan/kolejka-watku.ts';

class WatekPuszczanyRecznie extends EventTarget {
  static readonly uruchomione: WatekPuszczanyRecznie[] = [];

  readonly doZrobienia: string[] = [];

  constructor() {
    super();
    WatekPuszczanyRecznie.uruchomione.push(this);
  }

  postMessage(pytanie: string): void {
    this.doZrobienia.push(pytanie);
  }

  skoncz(): void {
    const pytanie = this.doZrobienia.shift();

    if (pytanie !== undefined) this.dispatchEvent(new MessageEvent('message', { data: `wynik ${pytanie}` }));
  }

  padnij(): void {
    this.doZrobienia.length = 0;
    this.dispatchEvent(new Event('error'));
  }
}

function nowaKolejka() {
  WatekPuszczanyRecznie.uruchomione.length = 0;
  const kolejka = kolejkaWatku<string, string>(() => new WatekPuszczanyRecznie());

  return { kolejka, watek: () => WatekPuszczanyRecznie.uruchomione.at(-1) };
}

function losy(ziarno: number): (ponizej: number) => number {
  let stan = ziarno;

  return (ponizej) => {
    stan = (stan * 48_271) % 2_147_483_647;

    return stan % ponizej;
  };
}

describe('jedna kolejka do wątku', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('przy losowej kolejności %i każdy dostaje odpowiedź na swoje ostatnie pytanie i żadnej cudzej', (ziarno) => {
    const { kolejka, watek } = nowaKolejka();
    const los = losy(ziarno);
    const pytajacy = Array.from({ length: 2 + los(3) }, (_, nr) => ({ nr, id: Symbol(nr), ostatnie: '', odpowiedzi: [] as (string | null)[] }));

    for (let krok = 0; krok < 30; krok++) {
      const kto = pytajacy[los(pytajacy.length)]!;

      if (los(3) > 0) {
        kto.ostatnie = `${kto.nr}/${krok}`;
        kolejka.zapytaj(kto.id, kto.ostatnie, (wynik) => void kto.odpowiedzi.push(wynik));
      } else {
        watek()?.skoncz();
      }
    }

    for (let i = 0; i <= pytajacy.length; i++) watek()?.skoncz();

    for (const { nr, ostatnie, odpowiedzi } of pytajacy) {
      expect(odpowiedzi.at(-1)).toBe(ostatnie ? `wynik ${ostatnie}` : undefined);
      expect(odpowiedzi.every((o) => o?.startsWith(`wynik ${nr}/`))).toBe(true);
    }
  });

  it('w trakcie ruchu ręki liczy pierwsze i ostatnie pytanie, a te po drodze przepadają', () => {
    const { kolejka, watek } = nowaKolejka();
    const odpowiedzi: (string | null)[] = [];
    const reka = Symbol('ręka');

    for (const pytanie of ['a', 'b', 'c', 'd']) kolejka.zapytaj(reka, pytanie, (wynik) => void odpowiedzi.push(wynik));

    for (let i = 0; i < 4; i++) watek()?.skoncz();

    expect(odpowiedzi).toEqual(['wynik a', 'wynik d']);
  });

  it('wątek, który padł, oddaje brak wyniku, a następne pytanie dostaje nowy', () => {
    const { kolejka, watek } = nowaKolejka();
    const odpowiedzi: (string | null)[] = [];

    kolejka.zapytaj(Symbol('a'), 'a', (wynik) => void odpowiedzi.push(wynik));
    kolejka.zapytaj(Symbol('b'), 'b', (wynik) => void odpowiedzi.push(wynik));
    watek()?.padnij();
    watek()?.skoncz();

    expect(odpowiedzi).toEqual([null, 'wynik b']);
    expect(WatekPuszczanyRecznie.uruchomione).toHaveLength(2);
  });

  it('kto zniknął z ekranu, nie dostaje już niczego i nie zatrzymuje innych', () => {
    const { kolejka, watek } = nowaKolejka();
    const odpowiedzi: (string | null)[] = [];
    const zamkniety = Symbol('zamknięty');

    kolejka.zapytaj(zamkniety, 'a', () => void odpowiedzi.push('cudze'));
    kolejka.zapytaj(Symbol('b'), 'b', (wynik) => void odpowiedzi.push(wynik));
    kolejka.odwolaj(zamkniety);
    watek()?.skoncz();
    watek()?.skoncz();

    expect(odpowiedzi).toEqual(['wynik b']);
  });
});
