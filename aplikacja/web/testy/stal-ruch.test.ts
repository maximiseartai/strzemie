import { describe, expect, it } from 'vitest';
import { belkaStalowaNaStart, czescDlugosciZMetrow, elementStalowy, gdzieStezenieM, przesunStezenie, rozstawStezeniaRowno, ustawKtoTrzyma, zakresStezenia } from '@strzemie/edycja/belka-stalowa';
import type { Uklad } from '@strzemie/uklady';
import { bezObciazenia, ksztaltBelki, type KsztaltBelki, type PrzekrojBelki } from '../src/stal/ksztalt.ts';
import { RuchBelki, type Tryb } from '../src/stal/ruch.ts';
import { wynikBelki } from '../src/stal/wynik.ts';

const START = belkaStalowaNaStart();

const KLATKA_S = 1 / 60;

function ksztalt(u: Uklad, wReku = false): KsztaltBelki {
  const w = wynikBelki(u);

  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);

  return ksztaltBelki(w, wReku);
}

const [UCIEKA, TRZYMANA, POD_PLYTA] = [ksztalt(START), ksztalt(ustawKtoTrzyma(START, 'belki')), ksztalt(ustawKtoTrzyma(START, 'plyta'))];

const SRODEK = 24;

function klatki(ruch: RuchBelki, ile: number): PrzekrojBelki[] {
  return Array.from({ length: ile }, () => {
    ruch.krok(KLATKA_S);

    return ruch.przekroje[SRODEK]!;
  });
}

function doKonca(ruch: RuchBelki): number {
  for (let i = 1; i < 1000; i++) if (!ruch.krok(KLATKA_S)) return i * KLATKA_S;

  throw new Error('Ruch się nie skończył.');
}

const rozpoczety = (cel: KsztaltBelki, tryb: Tryb): RuchBelki => {
  const ruch = new RuchBelki(bezObciazenia(cel));
  ruch.prowadz(cel.przekroje, tryb);

  return ruch;
};

describe('ruch belki stalowej', () => {
  it('kończy się dokładnie na policzonym kształcie i trwa najwyżej trzy sekundy', () => {
    for (const [cel, tryb] of [[UCIEKA, 'ucieka'], [TRZYMANA, 'swobodnie'], [POD_PLYTA, 'swobodnie']] as const) {
      const ruch = rozpoczety(cel, tryb);

      expect(doKonca(ruch)).toBeLessThan(3);
      expect(ruch.przekroje).toEqual(cel.przekroje);
    }
  });

  it('ucieczka zaczyna się powoli i przyspiesza, a najdalej staje blisko policzonego miejsca', () => {
    const wBok = klatki(rozpoczety(UCIEKA, 'ucieka'), 180).map((p) => p.obrot);
    const cel = UCIEKA.przekroje[SRODEK]!.obrot;

    expect(wBok[18]!).toBeLessThan(0.1 * cel);
    expect(wBok[75]!).toBeGreaterThan(0.5 * cel);
    expect(Math.max(...wBok)).toBeLessThan(1.2 * cel);
  });

  it('przerwany w dowolnej klatce idzie dalej bez skoku, także w ręku', () => {
    for (const po of [5, 30, 60, 80]) {
      const ruch = rozpoczety(UCIEKA, 'ucieka');
      const [przed, ostatnia] = klatki(ruch, po + 1).slice(-2) as [PrzekrojBelki, PrzekrojBelki];
      ruch.prowadz(TRZYMANA.przekroje, 'swobodnie');
      const [nastepna] = klatki(ruch, 1) as [PrzekrojBelki];

      expect(Math.abs(nastepna.wBok - ostatnia.wBok - (ostatnia.wBok - przed.wBok))).toBeLessThan(0.02);
      doKonca(ruch);
      expect(ruch.przekroje).toEqual(TRZYMANA.przekroje);
    }
  });

  it('w ręku kształt dogania rękę w kilka klatek, a belka nie ucieka, dopóki ktoś jej nie puści', () => {
    const wReku = ksztalt(START, true);
    const ruch = rozpoczety(TRZYMANA, 'swobodnie');
    doKonca(ruch);
    ruch.prowadz(wReku.przekroje, 'wReku');
    klatki(ruch, 6);

    const [jest, cel] = [ruch.przekroje[SRODEK]!, wReku.przekroje[SRODEK]!];

    expect(Math.abs(jest.obrot - cel.obrot)).toBeLessThan(0.05 * cel.obrot);
    expect(cel.obrot).toBeLessThan(0.7 * UCIEKA.przekroje[SRODEK]!.obrot);
  });

  it('długa przerwa między klatkami nie rozrywa belki', () => {
    const ruch = rozpoczety(TRZYMANA, 'wReku');

    for (let i = 0; i < 200; i++) ruch.krok(5);
    expect(ruch.przekroje).toEqual(TRZYMANA.przekroje);
  });
});

describe('przeciąganie belki poprzecznej', () => {
  const trzy = rozstawStezeniaRowno(ustawKtoTrzyma(START, 'belki'), 3);

  it('nie przechodzi przez sąsiadkę ani za podporę', () => {
    expect(zakresStezenia(trzy, 1)).toEqual({ od: expect.closeTo(1.7, 9), do: expect.closeTo(4.3, 9) });

    for (const xM of [-3, 0, 2.2, 3.7, 9]) {
      const u = przesunStezenie(trzy, 1, czescDlugosciZMetrow(xM, 6));
      const gdzie = [0, 1, 2].map((nr) => gdzieStezenieM(u, nr));

      expect(gdzie).toEqual(gdzie.toSorted((a, b) => a - b));
      expect(gdzie[1]).toBeGreaterThanOrEqual(1.7 - 1e-9);
      expect(gdzie[1]).toBeLessThanOrEqual(4.3 + 1e-9);
    }
  });

  it('belki z pliku w innej kolejności liczą się od lewej', () => {
    const { gornyPas } = elementStalowy(trzy);
    const naOdwrot = { ...trzy, elementy: [{ ...elementStalowy(trzy), gornyPas: gornyPas.trzyma === 'belki' ? { ...gornyPas, czescDlugosci: gornyPas.czescDlugosci.toReversed() } : gornyPas }] };

    expect([0, 1, 2].map((nr) => gdzieStezenieM(naOdwrot, nr))).toEqual([1.5, 3, 4.5]);
  });
});
