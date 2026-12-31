import { expect, it } from 'vitest';

import { analizuj, type Analiza, type Model, type Projekt } from '../src/index.ts';

import { cicheElementy, innaSztywnosc, listaElementow, mocniejszeObciazenie, type Badanie } from './ciche-elementy.ts';
import { losowyProjekt } from './losowy-projekt.ts';
import { liniowe } from './pomoc.ts';

type PretyBelki = Projekt['zbrojenie']['prety'][number];

const wiecejPretow = (prety: PretyBelki): PretyBelki => ({ ...prety, liczba: 2 * prety.liczba });

export const liczby = ({ stany: { teraz: { sily, ugiecie } }, reakcje, nosnosci, sprawdzenia }: Analiza): number[] => [
  ...[sily.M, sily.V, sily.T, sily.N, sily.bok?.M, sily.bok?.V, ugiecie, nosnosci.MRdDol, nosnosci.MRdGora, nosnosci.VRds].flatMap((tablica) => [...(tablica ?? [])]),
  ...reakcje.teraz.flatMap(({ R, M, T, wzdluz, bok }) => [R, M, T, wzdluz ?? 0, bok?.R ?? 0]),
  ...sprawdzenia.flatMap(({ wartosc, granica }) => [wartosc, granica]),
];

const strzemionaWStacjach = ({ sekcje, sekcjaStacji }: Model): number[] => Array.from(sekcjaStacji, (nr) => sekcje[nr]!.strzemiona?.Asw ?? 0);

const LISTY_BELKI: Badanie<Projekt>['listy'] = [
  listaElementow('obciazenia', (p) => p.obciazenia, mocniejszeObciazenie),
  listaElementow('belka.podpory', (p) => p.belka.podpory, innaSztywnosc),
  listaElementow('zbrojenie.prety', (p) => p.zbrojenie.prety, wiecejPretow),
  listaElementow('zbrojenie.strzemiona', (p) => p.zbrojenie.strzemiona, (strefa) => ({ ...strefa, ramiona: strefa.ramiona + 2 })),
];

const policzBelke: Badanie<Projekt>['policz'] = (projekt) => {
  const w = analizuj(projekt);

  return w.ok ? { liczby: [...liczby(w.analiza), ...strzemionaWStacjach(w.model)], uwagi: w.analiza.uwagi } : null;
};

const BELEK_W_ZESTAWIE = 10;

export function belkiBezCichychElementow(nr: number, male: boolean): void {
  it(`belka: każde obciążenie, podpora, pręt i strzemię wchodzi do rachunku albo program o nim mówi, zestaw ${nr}`, () => {
    for (let k = 0; k < BELEK_W_ZESTAWIE; k++) {
      const ziarno = 1000 * nr + k;
      const { pozar: _pozar, ...dokument } = losowyProjekt(ziarno, male);
      dokument.obciazenia = [liniowe('zawsze', 'G', 10, 0, dokument.belka.dlugosc), ...dokument.obciazenia.map((o) => (o.rodzaj === 'pojazd' ? { ...o, przejazd: false } : o))];

      expect(cicheElementy({ dokument, listy: LISTY_BELKI, policz: policzBelke }), `ziarno ${ziarno}`).toEqual([]);
    }
  });
}

