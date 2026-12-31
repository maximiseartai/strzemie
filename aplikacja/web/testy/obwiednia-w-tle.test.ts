import { describe, expect, it } from 'vitest';
import type { Obwiednie } from '../src/uklad/obwiednia.ts';
import { obwiedniaWTle, type PytanieOObwiednie } from '../src/uklad/obwiednia-w-tle.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const WYNIK: Obwiednie = { stan: 'sgn', prety: [], skrajne: [], podpisy: { M: [], V: [], N: [] } };

function pytanie(): PytanieOObwiednie {
  return { u: zbudujZaczatek('projekt'), stan: 'sgn', sesja: 1 };
}

function zReczniePuszczanymWatkiem() {
  const policzone: PytanieOObwiednie[] = [];
  const zapisane: PytanieOObwiednie[] = [];

  let oddajWynik: ((obwiednie: Obwiednie | null) => void) | undefined;

  const tlo = obwiedniaWTle(
    (p, oddaj) => {
      policzone.push(p);
      oddajWynik = oddaj;
    },
    (p) => void zapisane.push(p),
  );

  return { tlo, policzone, zapisane, watekKonczy: () => oddajWynik?.(WYNIK) };
}

describe('obwiednia liczona w tle', () => {
  it.each([1, 2, 3, 7])('każda z %i części ekranu, które pytają o tę samą ramę, dowiaduje się o wyniku', (ile) => {
    const { tlo, policzone, watekKonczy } = zReczniePuszczanymWatkiem();
    const wspolne = pytanie();
    const powiadomienia = Array.from({ length: ile }, () => 0);

    for (const i of powiadomienia.keys()) {
      tlo.sluchaj(() => void (powiadomienia[i] = (powiadomienia[i] ?? 0) + 1));
      tlo.zapytaj(wspolne);
    }

    watekKonczy();

    expect(powiadomienia).toEqual(powiadomienia.map(() => 1));
    expect(policzone).toEqual([wspolne]);
  });

  it('w trakcie ruchu ręki liczy się pierwsza i ostatnia rama, a te po drodze nie', () => {
    const { tlo, zapisane, watekKonczy } = zReczniePuszczanymWatkiem();
    const ramy = Array.from({ length: 5 }, pytanie);

    for (const p of ramy) {
      tlo.zapytaj(p);
    }

    watekKonczy();
    watekKonczy();

    expect(zapisane).toEqual([ramy[0], ramy[4]]);
    expect(tlo.numerWyniku()).toBe(2);
  });

  it('część zdjęta z ekranu nie dostaje już powiadomień', () => {
    const { tlo, watekKonczy } = zReczniePuszczanymWatkiem();
    let powiadomien = 0;

    tlo.sluchaj(() => void (powiadomien += 1))();
    tlo.zapytaj(pytanie());
    watekKonczy();

    expect(powiadomien).toBe(0);
  });
});
