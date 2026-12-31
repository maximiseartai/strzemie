import { expect, it } from 'vitest';

import type { ParametrKrajowy } from '../src/index.ts';
import { PARAMETRY_EN1997_1, POMINIETE_EN1997_1 } from '../src/dane/parametry-krajowe-en1997-1.ts';
import { krokiStopy, policzStope, type SilyStopy, type WarstwaGruntu } from '../src/stopa/index.ts';

import { porownajPomiary, type Pomiar } from './parametry-krajowe-pomoc.ts';
import { sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const LISTA = '2.1(8)P 2.4.6.1(4)P 2.4.6.2(2)P 2.4.7.1(2)P 2.4.7.1(3) 2.4.7.2(2)P 2.4.7.3.2(3)P 2.4.7.3.3(2)P 2.4.7.3.4.1(1)P 2.4.7.4(3)P 2.4.7.5(2)P 2.4.8(2) 2.4.9(1)P 2.5(1) 7.6.2.2(8)P 7.6.2.2(14)P 7.6.2.3(4)P 7.6.2.3(5)P 7.6.2.3(8) 7.6.2.4(4)P 7.6.3.2(2)P 7.6.3.2(5)P 7.6.3.3(3)P 7.6.3.3(4)P 7.6.3.3(6) 8.5.2(2)P 8.5.2(3) 8.6(4) 11.5.1(1)P A.2 A.3.1 A.3.2 A.3.3.1 A.3.3.2 A.3.3.3 A.3.3.4 A.3.3.5 A.3.3.6 A.4 A.5';

const [B, H, D, SLUP, CIEZAR, CU] = [2, 0.5, 1.2, 0.4, 18, 60];

const RADIAN = Math.PI / 180;

const FI = 30 * RADIAN;

const WLASNY = 25 * B * B * H + CIEZAR * (B * B - SLUP ** 2) * (D - H);

const GRUNT = { rodzaj: 'parametry', ciezar: CIEZAR, fi: 30, c: 8, cu: CU } as const;

const dane = (stale: SilyStopy, zmienne?: SilyStopy, zmiany: Partial<Zadanie> = {}) => stopa({
  L: B, B, h: H, slup: { ksztalt: 'prostokat', L: SLUP * 1e3, B: SLUP * 1e3 }, glebokosc: D, zasypka: CIEZAR, grunt: GRUNT, zestawy: [zestaw(stale, zmienne)], ...zmiany,
});

const policz = (...a: Parameters<typeof dane>) => policzStope(dane(...a));

const warunek = (w: ReturnType<typeof policz>, id: string) => w.sprawdzenia.find((s) => s.id === id) ?? { wartosc: Number.NaN, granica: Number.NaN };

const nq = (fi: number): number => Math.exp(Math.PI * Math.tan(fi)) * Math.tan(Math.PI / 4 + fi / 2) ** 2;

function tangensZNq(wynik: number): number {
  let [od, dokad] = [0, 45 * RADIAN];

  for (let i = 0; i < 60; i++) {
    const srodek = (od + dokad) / 2;

    if (nq(srodek) < wynik) od = srodek;
    else dokad = srodek;
  }

  return Math.tan(od);
}

const NC = (nq(FI) - 1) / Math.tan(FI);

const SC = ((1 + Math.sin(FI)) * nq(FI) - 1) / (nq(FI) - 1);

const PIASEK: WarstwaGruntu = { rodzaj: 'piasekSredni', strop: 0, ciezar: CIEZAR, ciezarPodWoda: 10, fi: 33, c: 0, M0: 80, M: 100 };

const naPiasku = (...warstwy: WarstwaGruntu[]): Partial<Zadanie> => ({ grunt: { rodzaj: 'profil', warstwy: [PIASEK, ...warstwy] } });

const POMIARY: Readonly<Record<Exclude<keyof typeof PARAMETRY_EN1997_1, 'podejscie'>, Pomiar>> = {
  uzytkowalnosc: () => ({ stopa: ((policz(sily(500), sily(200), naPiasku()).osiadanie?.nacisk ?? Number.NaN) * B * B) / (700 + WLASNY) }),
  najwiekszeOsiadanie: () => ({ stopa: warunek(policz(sily(500), undefined, naPiasku()), 'osiadanieStopy').granica }),
  obrot: () => {
    const [staly, zmienny] = [warunek(policz(sily(0, { MB: 40 })), 'obrotStopy'), warunek(policz(sily(0), sily(0, { MB: 40 })), 'obrotStopy')];

    return { stopa: [staly.wartosc / 40, staly.granica / (WLASNY * B / 2), zmienny.wartosc / 40] };
  },
  obciazenia: () => {
    const [bez, ze] = [policz(sily(500)), policz(sily(500), sily(200))].map((w) => w.grunt.zOdplywem?.Vd ?? Number.NaN);

    return { stopa: [(bez ?? Number.NaN) / (500 + WLASNY), ((ze ?? Number.NaN) - (bez ?? Number.NaN)) / 200] };
  },
  grunt: () => {
    const zadanie = dane(sily(500));

    const { grunt } = policzStope(zadanie);

    const bezSpojnosci = policz(sily(500), undefined, { grunt: { ...GRUNT, c: 0 } }).grunt;

    const krokNq = krokiStopy(zadanie, policzStope(zadanie)).flatMap(({ czesci }) => czesci.flatMap(({ kroki }) => kroki)).find(({ symbol }) => symbol === 'N_q');

    const odSpojnosci = ((grunt.zOdplywem?.Rk ?? Number.NaN) - (bezSpojnosci.zOdplywem?.Rk ?? Number.NaN)) / (B * B);

    const odCu = (grunt.bezOdplywu?.Rk ?? Number.NaN) / (B * B) - CIEZAR * D;

    return { stopa: [Math.tan(FI) / tangensZNq(krokNq?.wynik ?? Number.NaN), (8 * NC * SC) / odSpojnosci, ((Math.PI + 2) * CU * 1.2) / odCu] };
  },
  opor: () => {
    const { zOdplywem, przesuw } = policz(sily(500, { HB: 20 }), undefined, { grunt: { rodzaj: 'parametry', ciezar: CIEZAR, fi: 30, c: 8 } }).grunt;

    return { stopa: [(zOdplywem?.Rk ?? Number.NaN) / (zOdplywem?.Rd ?? Number.NaN), ((500 + WLASNY) * Math.tan((2 / 3) * FI)) / (przesuw?.Rd ?? Number.NaN)] };
  },
  wyparcie: () => {
    const { wartosc, granica } = warunek(policz(sily(500), undefined, naPiasku({ ...PIASEK, strop: 4, wodaUstabilizowana: 3.2 })), 'wyparcieDna');

    return { stopa: [wartosc / (9.81 * 0.8), granica / (CIEZAR * 2 + (10 + 9.81) * 0.8)] };
  },
};

it('tabela ma każdy punkt, w którym PN-EN 1997-1 pozwala krajowi wybrać, i żadnego innego', () => {
  const punkty = [...Object.values(PARAMETRY_EN1997_1), ...POMINIETE_EN1997_1.flatMap(({ parametry }) => parametry)].map(({ punkt }) => punkt);

  expect([...new Set(punkty)].toSorted()).toEqual(LISTA.split(' ').toSorted());
});

it.each(Object.entries(POMIARY))('stopa liczy się z polską wartością: %s', (id, pomiar) => {
  const parametr = Object.entries<ParametrKrajowy>(PARAMETRY_EN1997_1).find(([klucz]) => klucz === id)?.[1];

  porownajPomiary(pomiar, parametr?.polska ?? Number.NaN);
});

it('pole pod siłą skraca się od sił charakterystycznych, a nie obliczeniowych, 2.4.7.3.4.1(1)P', () => {
  const { pole } = policz(sily(500), sily(0, { MB: 60 })).grunt.zOdplywem ?? {};

  expect(pole?.A).toBeCloseTo(B * (B - (2 * 60) / (500 + WLASNY)), 9);
});
