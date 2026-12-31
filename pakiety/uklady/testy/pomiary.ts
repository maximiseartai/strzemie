import { policzSlup, type ZbrojenieSlupa } from '@strzemie/silnik';

import type { Pomiar, PracaDoZmierzenia } from '../../silnik/testy/szybkosc.ts';
import {
  dobierzZbrojenieSlupa,
  drugiRzad,
  osOdksztalcona,
  policzSlupUkladu,
  policzUklad,
  slupZSilami,
  stanTeraz,
  wyboczenie,
  wykresPreta,
  zbudujGotowy,
  type Uklad,
} from '../src/index.ts';

function klatkaPrzeciagania(uklad: Uklad, pretow: number, idWezla: string): PracaDoZmierzenia {
  if (uklad.prety.length !== pretow) {
    throw new Error(`Układ ma ${uklad.prety.length} prętów, a miał mieć ${pretow}.`);
  }

  return {
    praca: (nr) => {
      const i = nr % 40;

      const wynik = policzUklad({ ...uklad, wezly: uklad.wezly.map((w) => (w.id === idWezla ? { ...w, x: w.x + 0.01 * i, y: w.y + 0.005 * i } : w)) });

      if (!wynik.ok) {
        throw new Error(wynik.uwagi[0]?.tresc);
      }

      const stan = stanTeraz(wynik);

      return uklad.prety.map((_, ktory) => [wykresPreta(wynik, stan, ktory), osOdksztalcona(wynik, stan, ktory)]);
    },
  };
}

const NIEZALEZNE_OD_DOMYSLNEGO: ZbrojenieSlupa = {
  otulina: 30,
  strzemiona: { srednica: 8, rozstaw: 350, rozstawPrzyKoncach: 210, spinki: false },
  prety: { uklad: 'boki', dol: { liczba: 2, srednica: 20 }, gora: { liczba: 2, srednica: 20 }, przod: { liczba: 0, srednica: 20 }, tyl: { liczba: 0, srednica: 20 } },
};

function slupTrzechZestawow() {
  const wpisany = slupZSilami({
    wysokosc: 3.5,
    przekroj: { ksztalt: 'prostokat', b: 350, h: 350 },
    zbrojenie: NIEZALEZNE_OD_DOMYSLNEGO,
    l0: 3,
    sily: [
      { nazwa: 'A', N: 1400, M: [90, -40], Mbok: [10, 5] },
      { nazwa: 'B', N: 700, M: [120, 60] },
      { nazwa: 'C', N: 500, M: [-60, 20] },
    ],
  });

  const slup = policzSlupUkladu(wpisany, 'slup');

  if (slup === null || !('dane' in slup)) {
    throw new Error('Słup ma się dać policzyć.');
  }

  return slup;
}

export const POMIARY: readonly Pomiar[] = [
  {
    nazwa: 'rama płaska 204 pręty z wykresami',
    granicaMs: 8,
    przygotuj: () => klatkaPrzeciagania(zbudujGotowy('ramaWielopietrowa', { przesla: 8, pietra: 12 }), 204, 'C5'),
  },
  {
    nazwa: 'szkielet przestrzenny 203 pręty z wykresami',
    granicaMs: 16,
    przygotuj: () => klatkaPrzeciagania(zbudujGotowy('ramaWielopietrowa', { przesla: 3, pietra: 7, ramy: 3 }), 203, 'C5/2'),
  },
  {
    nazwa: 'układ, który nie stoi, razem z poprawkami',
    granicaMs: 50,
    przygotuj: () => {
      const rama = zbudujGotowy('ramaWielopietrowa', { przesla: 8, pietra: 12 });

      const chwiejna: Uklad = {
        ...rama,
        prety: rama.prety.map((p) => (p.id.startsWith('Rygiel') ? { ...p, koniecOd: { obrot: 'wolny' }, koniecDo: { obrot: 'wolny' } } : p)),
        wezly: rama.wezly.map((w) => (w.podpora ? { ...w, podpora: { wiezy: { ...w.podpora.wiezy, wokolZ: 'wolny' } } } : w)),
      };

      return {
        praca: () => {
          const wynik = policzUklad(chwiejna);

          if (wynik.ok || !wynik.mechanizm?.poprawki.length) {
            throw new Error('Układ miał się chwiać i dostać poprawki.');
          }
        },
      };
    },
  },
  {
    nazwa: 'słup z trzema zestawami sił po zmianie zbrojenia',
    granicaMs: 1,
    przygotuj: () => {
      const { dane } = slupTrzechZestawow();

      return { praca: () => policzSlup(dane) };
    },
  },
  {
    nazwa: 'słup w ramie z 28 prętów razem z ramą',
    granicaMs: 25,
    przygotuj: () => {
      const { wyboczenie: _, udzialDlugotrwaly: __, zestawy: ___, ...element } = slupTrzechZestawow().element;

      const rama: Uklad = { ...zbudujGotowy('ramaWielopietrowa', { przesla: 3, pietra: 4 }), elementy: [{ ...element, id: 'S', prety: ['Słup B1'] }] };

      return { praca: () => policzSlupUkladu(rama, 'S') };
    },
  },
  {
    nazwa: 'siła krytyczna i drugi rząd tej ramy',
    granicaMs: 25,
    przygotuj: () => {
      const wynik = policzUklad(zbudujGotowy('ramaWielopietrowa', { przesla: 3, pietra: 4 }));

      if (!wynik.ok) {
        throw new Error('Rama ma stać.');
      }

      return { praca: () => [wyboczenie(wynik), drugiRzad(wynik)] };
    },
  },
  {
    nazwa: 'dobór prętów słupa',
    granicaMs: 150,
    przygotuj: () => {
      const slup = slupTrzechZestawow();

      return { praca: () => dobierzZbrojenieSlupa(slup) };
    },
  },
];
