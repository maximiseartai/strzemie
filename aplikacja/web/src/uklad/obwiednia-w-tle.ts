import type { StanKombinacji } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import type { Obwiednie } from './obwiednia.ts';

export interface PytanieOObwiednie {
  readonly u: Uklad;
  readonly stan: StanKombinacji;
  readonly sesja: number;
}

type Licz = (pytanie: PytanieOObwiednie, oddaj: (obwiednie: Obwiednie | null) => void) => void;

interface ObwiedniaWTle {
  readonly zapytaj: (pytanie: PytanieOObwiednie) => void;
  readonly sluchaj: (sluchacz: () => void) => () => void;
  readonly numerWyniku: () => number;
}

function toSamo(a: PytanieOObwiednie, b: PytanieOObwiednie): boolean {
  return a.u === b.u && a.stan === b.stan && a.sesja === b.sesja;
}

export function obwiedniaWTle(licz: Licz, zapisz: (pytanie: PytanieOObwiednie, obwiednie: Obwiednie | null) => void): ObwiedniaWTle {
  const sluchacze = new Set<() => void>();

  let liczone: PytanieOObwiednie | null = null;
  let najnowsze: PytanieOObwiednie | null = null;
  let numer = 0;

  function zacznij(pytanie: PytanieOObwiednie): void {
    liczone = pytanie;

    licz(pytanie, (obwiednie) => {
      const dalej = najnowsze;

      zapisz(pytanie, obwiednie);
      liczone = null;
      najnowsze = null;
      numer += 1;

      if (dalej) {
        zacznij(dalej);
      }

      for (const sluchacz of sluchacze) {
        sluchacz();
      }
    });
  }

  return {
    zapytaj(pytanie) {
      if (!liczone) {
        zacznij(pytanie);
      } else {
        najnowsze = toSamo(liczone, pytanie) ? null : pytanie;
      }
    },
    sluchaj(sluchacz) {
      sluchacze.add(sluchacz);

      return () => void sluchacze.delete(sluchacz);
    },
    numerWyniku: () => numer,
  };
}
