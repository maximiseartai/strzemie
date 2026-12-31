import { expect, it } from 'vitest';

import { analizuj, analizujPlyte, nowaPlyta, type Analiza, type Model, type Plyta, type Projekt } from '../src/index.ts';

import { cicheElementy, innaSztywnosc, listaElementow, mocniejszeObciazenie, type Badanie } from './ciche-elementy.ts';
import { losowyProjekt } from './losowy-projekt.ts';
import { liniowe, losowe, przegubowe, sila } from './pomoc.ts';

type PretyBelki = Projekt['zbrojenie']['prety'][number];

type PretyPlyty = Plyta['zbrojenie']['prety'][number];

const wiecejPretow = (prety: PretyBelki): PretyBelki => ({ ...prety, liczba: 2 * prety.liczba });

const grubszePrety = (prety: PretyPlyty): PretyPlyty => ({ ...prety, srednica: 1.5 * prety.srednica });

const liczby = ({ stany: { teraz: { sily, ugiecie } }, reakcje, nosnosci, sprawdzenia }: Analiza): number[] => [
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

const LISTY_PLYTY: Badanie<Plyta>['listy'] = [
  listaElementow('obciazenia', (p) => p.obciazenia, mocniejszeObciazenie),
  listaElementow('belka.podpory', (p) => p.belka.podpory, innaSztywnosc),
  listaElementow('zbrojenie.prety', (p) => p.zbrojenie.prety, grubszePrety),
];

const policzBelke: Badanie<Projekt>['policz'] = (projekt) => {
  const w = analizuj(projekt);

  return w.ok ? { liczby: [...liczby(w.analiza), ...strzemionaWStacjach(w.model)], uwagi: w.analiza.uwagi } : null;
};

const policzPlyte: Badanie<Plyta>['policz'] = (plyta) => {
  const w = analizujPlyte(plyta);

  return w.ok ? { liczby: liczby(w.analiza), uwagi: w.analiza.uwagi } : null;
};

it.each([[1, false], [2, false], [3, true]] as const)('belka: każde obciążenie, podpora, pręt i strzemię wchodzi do rachunku albo program o nim mówi, zestaw %s', (nr, male) => {
  for (let k = 0; k < 10; k++) {
    const ziarno = 1000 * nr + k;
    const { pozar: _pozar, ...dokument } = losowyProjekt(ziarno, male);
    dokument.obciazenia = [liniowe('zawsze', 'G', 10, 0, dokument.belka.dlugosc), ...dokument.obciazenia.map((o) => (o.rodzaj === 'pojazd' ? { ...o, przejazd: false } : o))];

    expect(cicheElementy({ dokument, listy: LISTY_BELKI, policz: policzBelke }), `ziarno ${ziarno}`).toEqual([]);
  }
});

it('płyta: tak samo', () => {
  const r = losowe(4);

  for (let k = 0; k < 15; k++) {
    const p = nowaPlyta();
    const L = p.belka.dlugosc;
    p.belka.podpory = przegubowe([0, 2.4, r.z([4, L])], { szerokosc: 200 });
    p.obciazenia.push(sila('P', 'A', r.miedzy(0, 1.3) * L, 5), liniowe('l', 'A', 3, r.miedzy(0, 1.1) * L, 1.5 * L));
    p.zbrojenie.prety.push({ id: 'x', polozenie: r.z(['dol', 'gora']), srednica: 10, rozstaw: 200, odX: r.miedzy(0, 1.2) * L, doX: 1.4 * L });

    expect(cicheElementy({ dokument: p, listy: LISTY_PLYTY, policz: policzPlyte }), `płyta ${k}`).toEqual([]);
  }
});
