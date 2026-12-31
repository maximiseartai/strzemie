import { describe, expect, it } from 'vitest';

import { PARAMETRY_EN1990, POMINIETE_EN1990, type IdParametruEn1990 } from '../src/dane/parametry-krajowe-en1990.ts';
import type { ParametrKrajowy, WartoscKrajowa } from '../src/dane/parametry-krajowe.ts';
import { DOMYSLNE } from '../src/domyslne.ts';
import { przypadkiPodstawowe, przypadkiRownowagi, zbudujModel, type IdOddzialywania, type Obciazenie } from '../src/index.ts';
import { obwiedniaMomentow, obwiedniaRownowagi } from '../src/statyka/kombinacje.ts';

import { porownajPomiary, type Pomiar } from './parametry-krajowe-pomoc.ts';
import { belkaNaPodporach, liniowe, swobodna } from './pomoc.ts';

const L = 6;

const STALE = 10;

const naJednostke = (q: number): number => (q * L ** 2) / 8;

type Stan = Parameters<typeof obwiedniaMomentow>[2];

function wPrzesle(obciazenia: readonly Obciazenie[], stan: Stan, sytuacja: 'trwala' | 'wyjatkowa' = 'trwala') {
  const model = zbudujModel(swobodna(L, [...obciazenia]));

  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) throw new Error(przypadki.blad.opis);

  const { min, max } = obwiedniaMomentow({ ...model, sytuacja }, przypadki.wartosc, stan);

  return { min: Math.min(...min), max: Math.max(...max) };
}

const rownomierne = (dzialanie: IdOddzialywania, q: number): Obciazenie => liniowe(`o-${dzialanie}-${q}`, dzialanie, q, 0, L);

const WIELKIE = 1000;

function psi(dzialanie: IdOddzialywania): number[] {
  const wiodace = dzialanie === 'wiatr' ? 'temperatura' : 'wiatr';

  const jedno = [rownomierne(dzialanie, 10)];

  const zWiodacym = wPrzesle([rownomierne(wiodace, WIELKIE), ...jedno], 'charakterystyczna').max - naJednostke(WIELKIE);

  return [zWiodacym, wPrzesle(jedno, 'sgn', 'wyjatkowa').max, wPrzesle(jedno, 'quasiStala').max].map((M) => M / naJednostke(10));
}

const zWieloma = (dzialanie: IdOddzialywania): Pomiar => () => ({ belka: psi(dzialanie) });

interface NaBelceZWspornikiem {
  readonly wPrzesle: number;
  readonly naWsporniku: number;
  readonly zmienne: number;
}

const [PRZESLO, WSPORNIK] = [6, 3];

const [dociska, unosi] = [PRZESLO / 2, WSPORNIK ** 2 / 2 / PRZESLO];

function najmniejszaReakcja({ wPrzesle: naSrodku, naWsporniku, zmienne }: NaBelceZWspornikiem): number {
  const koniec = PRZESLO + WSPORNIK;

  const model = zbudujModel(belkaNaPodporach([0, PRZESLO], koniec, [
    liniowe('p', 'G', naSrodku, 0, PRZESLO), liniowe('w', 'G', naWsporniku, PRZESLO, koniec), ...(zmienne > 0 ? [liniowe('q', 'B', zmienne, PRZESLO, koniec)] : []),
  ]));

  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) throw new Error(przypadki.blad.opis);

  const [lewa] = obwiedniaRownowagi(model, przypadkiRownowagi(model, przypadki.wartosc));

  return lewa?.Rmin ?? Number.NaN;
}

const PODSTAWA: NaBelceZWspornikiem = { wPrzesle: 10, naWsporniku: 10, zmienne: 40 };

const zmianaReakcji = (zmiana: Partial<NaBelceZWspornikiem>): number => najmniejszaReakcja({ ...PODSTAWA, ...zmiana }) - najmniejszaReakcja(PODSTAWA);

const POMIARY: Readonly<Record<IdParametruEn1990, Pomiar | null>> = {
  okresUzytkowania: () => ({ projekt: DOMYSLNE.okresUzytkowania }),
  psiA: zWieloma('A'), psiB: zWieloma('B'), psiC: zWieloma('C'), psiD: zWieloma('D'), psiE: zWieloma('E'), psiF: zWieloma('F'), psiGp: zWieloma('Gp'), psiH: zWieloma('H'),
  psiSnieg: zWieloma('snieg'), psiSniegGory: zWieloma('sniegGory'), psiWiatr: zWieloma('wiatr'), psiTemperatura: zWieloma('temperatura'),
  gammaGsup: () => ({ belka: wPrzesle([rownomierne('G', STALE)], 'sgn').max / naJednostke(STALE) }),
  gammaGinf: () => ({ belka: (wPrzesle([rownomierne('G', STALE), rownomierne('wiatr', -40)], 'sgn').min + 1.5 * naJednostke(40)) / naJednostke(STALE) }),
  gammaQ: () => ({ belka: wPrzesle([rownomierne('B', 10)], 'sgn').max / naJednostke(10) }),
  ksi: () => ({ belka: (wPrzesle([rownomierne('G', STALE), rownomierne('B', WIELKIE)], 'sgn').max - 1.5 * naJednostke(WIELKIE)) / naJednostke(STALE) / 1.35 }),
  gorszaZDwoch: null,
  rownowagaPrzewraca: () => ({ belka: -zmianaReakcji({ naWsporniku: 20 }) / (10 * unosi) }),
  rownowagaTrzyma: () => ({ belka: zmianaReakcji({ wPrzesle: 20 }) / (10 * dociska) }),
  rownowagaZmienne: () => ({ belka: -zmianaReakcji({ zmienne: 50 }) / (10 * unosi) }),
  wyjatkowe: () => ({ belka: [wPrzesle([rownomierne('G', STALE)], 'sgn', 'wyjatkowa').max / naJednostke(STALE), wPrzesle([rownomierne('wyjatkowe', STALE)], 'sgn', 'wyjatkowa').max / naJednostke(STALE)] }),
};

const wszystkie: readonly ParametrKrajowy[] = [...Object.values(PARAMETRY_EN1990), ...POMINIETE_EN1990.flatMap(({ parametry }) => parametry)];

const LISTA_Z_NORMY = ['A1.1(1)', 'A1.2.1(1)', 'A1.2.2', 'A1.3.1(1)', 'A1.3.1(5)', 'A1.3.2', 'A1.4.2(2)'];

describe('parametry krajowe PN-EN 1990', () => {
  it('tabela ma każdy z 7 punktów, w których norma pozwala krajowi wybrać, i żadnego innego: A1.1(1), A1.2.1(1), A1.2.2, A1.3.1(1), A1.3.1(5), A1.3.2 i A1.4.2(2)', () => {
    expect([...new Set(wszystkie.map(({ punkt }) => punkt.replace(/, tabl.*$/u, '')))].toSorted()).toEqual(LISTA_Z_NORMY);
  });

  it('załącznik NB nie zmienia żadnej wartości, a z dwóch dróg do nośności zaleca gorsze z (6.10a) i (6.10b)', () => {
    const inne = wszystkie.filter(({ zalecana, polska }) => String(zalecana) !== String(polska));

    expect(inne).toEqual([PARAMETRY_EN1990.gorszaZDwoch]);
  });

  it.each([[10, 2], [10, 30]])('g = %s i q = %s kN/m: nośność liczy się z gorszego wyrażenia, tabl. A1.2(B)', (g, q) => {
    const [zPelnymStalym, zPelnymZmiennym] = [1.35 * g + 1.5 * 0.7 * q, 0.85 * 1.35 * g + 1.5 * q];

    expect(wPrzesle([rownomierne('G', g), rownomierne('B', q)], 'sgn').max).toBeCloseTo(naJednostke(Math.max(zPelnymStalym, zPelnymZmiennym)), 6);
  });
});

describe('silnik liczy z polskimi parametrami PN-EN 1990', () => {
  const tabela = new Map<string, WartoscKrajowa>(Object.entries(PARAMETRY_EN1990).map(([id, { polska }]) => [id, polska]));

  it.each(Object.entries(POMIARY).flatMap(([id, pomiar]) => (pomiar ? [[id, pomiar] as const] : [])))('%s', (id, pomiar) => {
    porownajPomiary(pomiar, tabela.get(id) ?? Number.NaN);
  });
});
