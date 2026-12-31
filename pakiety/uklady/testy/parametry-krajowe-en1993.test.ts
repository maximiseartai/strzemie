import { expect, it } from 'vitest';

import type { ParametrKrajowy } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { granicaPlastycznosci, policzBelke, policzPret, przekrojDwuteowy, wychyleniePasa, zwichrzenieUproszczone, type BelkaStalowa } from '@strzemie/stal';

import { porownajPomiary, type Pomiar } from '../../silnik/testy/parametry-krajowe-pomoc.ts';
import { nosnoscScinaniaN, nosnoscZginaniaNmm, poleScinania } from '../../stal/src/nosnosc.ts';
import { PARAMETRY_STALI, POMINIETE_STALI } from '../../stal/src/parametry-krajowe.ts';
import { sprawdzenieDrgan } from '../../stal/src/pret-sprawdzenia.ts';
import { wspolczynnikZwichrzenia } from '../../stal/src/zwichrzenie.ts';
import { potrzebaDrugiegoRzedu, zalozeniaBelki } from '../src/index.ts';

const LISTA = '2.3.1(1) 3.1(2) 3.2.1(1) 3.2.2(1) 3.2.3(1) 3.2.3(3)B 3.2.4(1) 5.2.1(3) 5.2.2(8) 5.3.2(3) 5.3.2(11) 5.3.4(3) 6.1(1) 6.3.2.2(2) 6.3.2.3(1) 6.3.2.3(2) 6.3.2.4(1)B 6.3.2.4(2)B 6.3.3(5) 6.3.4(1) 7.2.1(1)B 7.2.2(1)B 7.2.3(1)B BB.1.3(3)B';

const GATUNKI = ['S235', 'S275', 'S355', 'S420', 'S460'] as const;

const FY = 235;

const profil = (nazwa: string) => wymagane(przekrojDwuteowy(nazwa) ?? undefined, `profil ${nazwa}`);

const IPE = profil('IPE 300');

const belka = (zmiany: Partial<BelkaStalowa> = {}): BelkaStalowa => ({
  rozpietoscM: 8, przekroj: IPE, gatunek: 'S235', obliczenioweKNm: 10, charakterystyczneKNm: 7, ktoTrzyma: { rodzaj: 'nikt' },
  ...zalozeniaBelki({ rodzaj: 'belkaStalowa', id: 'B', prety: ['P'], gatunek: 'S235', gornyPas: { trzyma: 'nikt' } }), ...zmiany,
});

const policzona = (b: BelkaStalowa) => {
  const w = policzBelke(b);

  if (!w.ok) throw new Error(w.powod);

  return w.wynik;
};

const wynik = policzona(belka());

const zwichrzenie = wymagane(wynik.zwichrzenie ?? undefined, 'zwichrzenie belki bez stężeń');

const pas = wymagane(zwichrzenieUproszczone(belka(), wynik) ?? undefined, 'pas zastępczy');

const slup = policzPret({
  przekroj: IPE, gatunek: 'S235', dlugoscM: 4, ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'os', metoda: 'walcowane', wyboczenieWPionie: { dlugoscM: 4, przechylowe: false }, konce: ['widelki', 'widelki'],
  zestawy: [{ nazwa: 'Z', przedzialy: [{ odM: 0, dlugoscM: 4, sily: { N: [-150], Vz: [40, -20], Vy: [], My: [0, 40, -10], Mz: [], T: [] } }] }],
}).statecznosc;

const fiPodwojne = (lambda: number, metoda: BelkaStalowa['metoda'], krzywa: 'a' | 'b' | 'c' | 'd' = 'b'): number => 2 * wspolczynnikZwichrzenia(lambda, krzywa, metoda, 1).fi;

const beta = 2 * (fiPodwojne(2, 'walcowane') - 2 * fiPodwojne(1.5, 'walcowane') + fiPodwojne(1, 'walcowane'));

const granica = (prawda: (x: number) => boolean): number => {
  let [od, dokad] = [3, 100];

  for (let i = 0; i < 60; i++) {
    const srodek = (od + dokad) / 2;

    if (prawda(srodek)) dokad = srodek;
    else od = srodek;
  }

  return dokad;
};

const drga = (prawieStaleMm: number, dlugoscM: number) => sprawdzenieDrgan({ prawieStaleMm, publiczny: true }, dlugoscM)[0];

const trzebaDrgania = (prawieStaleMm: number, dlugoscM: number): boolean => drga(prawieStaleMm, dlugoscM)?.status !== 'nieDotyczy';

const luk = (nazwa: string): number => wychyleniePasa({ przekroj: profil(nazwa), gatunek: 'S235' }, { mnoznik: 2, odcinekM: [1, 5] }).lukMm / 4000;

const POMIARY: Readonly<Record<keyof typeof PARAMETRY_STALI, Pomiar>> = {
  granicaPlastycznosci: () => ({ belka: [40, 80].flatMap((t) => GATUNKI.map((g) => granicaPlastycznosci(g, t))) }),
  drugiRzad: () => ({ rama: granica((mnoznik) => potrzebaDrugiegoRzedu(mnoznik, false) === 'pomijalny') }),
  lukPrzyZwichrzeniu: () => ({ belka: [luk('IPE 300'), luk('HEA 200')] }),
  gammaM0: () => ({ zginanie: (1e6 * FY) / nosnoscZginaniaNmm(1e6, FY), scinanie: (poleScinania(IPE) * FY) / Math.sqrt(3) / nosnoscScinaniaN(IPE, FY) }),
  gammaM1: () => ({ belka: (zwichrzenie.chiMod * IPE.WplY * FY) / 1e6 / wynik.MbRdKNm, slup: (IPE.WplY * FY) / slup.nosnosci.MyRd }),
  alfaLT: () => ({ belka: (['a', 'b', 'c', 'd'] as const).map((k) => (fiPodwojne(1, 'ogolna', k) - 2) / 0.8) }),
  poczatekLT: () => ({ belka: 1 - (fiPodwojne(1, 'walcowane') - 1 - beta) / 0.34 }),
  betaLT: () => ({ belka: beta }),
  ksztaltMomentu: () => ({ belka: zwichrzenie.kc, slup: slup.zwichrzenie?.kc ?? Number.NaN }),
  smukloscPasa: () => ({ belka: (pas.granica * pas.najwiekszyKNm) / wynik.McRdKNm }),
  modyfikacjaPasa: () => ({ belka: pas.MbRdKNm / pas.chi / wynik.McRdKNm }),
  metodaInterakcji: () => ({ slup: [slup.metodaPierwsza, slup.metodaDruga].findIndex((metoda) => metoda?.wytezenie === slup.wytezenie) + 1 }),
  ugiecieBelki: () => ({ belka: 8000 / wynik.ugiecieGraniczneMm }),
  drgania: () => ({ strop: [granica((L) => trzebaDrgania(50, L)), granica((mm) => trzebaDrgania(mm, 20)), drga(50, 20)?.granica ?? Number.NaN] }),
};

it('tabela stali ma każdy punkt, w którym PN-EN 1993-1-1 pozwala krajowi wybrać, i żadnego innego', () => {
  const punkty = [...Object.values(PARAMETRY_STALI), ...POMINIETE_STALI.flatMap(({ parametry }) => parametry)].map(({ punkt }) => punkt);

  expect([...new Set(punkty)].toSorted()).toEqual(LISTA.split(' ').toSorted());
});

it.each(Object.entries(POMIARY))('program liczy stal z polską wartością: %s', (id, pomiar) => {
  const parametr = Object.entries<ParametrKrajowy>(PARAMETRY_STALI).find(([klucz]) => klucz === id)?.[1];

  porownajPomiary(pomiar, parametr?.polska ?? Number.NaN);
});
