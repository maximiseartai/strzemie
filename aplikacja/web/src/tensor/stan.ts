import { create } from 'zustand';
import {
  naprezeniaZOdksztalcen,
  najblizszeOsieGlowne,
  osiePomiedzy,
  OSIE_UKLADU,
  type Macierz3,
  type Material3D,
  type Skladowa,
  type Tensor,
  type Wektor3,
} from '@strzemie/silnik';

export type Zadanie = 'naprezenie' | 'przemieszczenia' | 'rownowaga';

export type Wpisane = 'naprezenia' | 'odksztalcenia';

export type TrzyZapisy = readonly [string, string, string];

export interface StanTensora {
  zadanie: Zadanie;
  wpisane: Wpisane;
  naprezeniaMPa: Tensor;
  odksztalceniaPromile: Tensor;
  EGPa: number;
  nu: number;
  granicaMPa: number;
  spojrzenie: 'kostka' | 'plaszczyzna';
  normalna: Wektor3;
  drogaDoGlownych: number | null;
  osieZReki: Macierz3;
  przemieszczenia: TrzyZapisy;
  punkt: Wektor3;
  poleNaprezen: Readonly<Record<Skladowa, string>>;
  silyObjetosciowe: TrzyZapisy;
}

export const useTensor = create<StanTensora>(() => ({
  zadanie: 'naprezenie',
  wpisane: 'naprezenia',
  naprezeniaMPa: { 11: 100, 22: -40, 33: 60, 12: 50, 13: -30, 23: 20 },
  odksztalceniaPromile: { 11: 0.4, 22: -0.2, 33: 0.1, 12: 0.15, 13: 0, 23: -0.05 },
  EGPa: 210,
  nu: 0.3,
  granicaMPa: 235,
  spojrzenie: 'kostka',
  normalna: [1, 1, 1],
  drogaDoGlownych: 0,
  osieZReki: OSIE_UKLADU,
  przemieszczenia: ['2x1² - 3x2', 'x1 + x2² - 2x3', 'x3² + 2x3'],
  punkt: [1, 1, 1],
  poleNaprezen: { 11: '2x1', 22: '2x2', 33: '-x3', 12: 'x1x3', 13: '-x3', 23: '-x2' },
  silyObjetosciowe: ['-1', '-x3 - 2', '2'],
}));

export const ustawTensor = useTensor.setState;

export const materialTensora = ({ EGPa, nu }: Pick<StanTensora, 'EGPa' | 'nu'>): Material3D => ({ EMPa: 1000 * EGPa, nu });

export const razyKazda = (t: Tensor, k: number): Tensor => ({ 11: t['11'] * k, 22: t['22'] * k, 33: t['33'] * k, 12: t['12'] * k, 13: t['13'] * k, 23: t['23'] * k });

export const naprezeniaZeStanu = (s: Pick<StanTensora, 'wpisane' | 'naprezeniaMPa' | 'odksztalceniaPromile' | 'EGPa' | 'nu'>): Tensor =>
  s.wpisane === 'naprezenia' ? s.naprezeniaMPa : naprezeniaZOdksztalcen(razyKazda(s.odksztalceniaPromile, 1e-3), materialTensora(s));

export const osieKostki = (t: Tensor, { drogaDoGlownych, osieZReki }: Pick<StanTensora, 'drogaDoGlownych' | 'osieZReki'>): Macierz3 =>
  drogaDoGlownych === null ? osieZReki : osiePomiedzy(OSIE_UKLADU, najblizszeOsieGlowne(t, OSIE_UKLADU), drogaDoGlownych);
