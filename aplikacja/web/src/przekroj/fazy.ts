/** Porównanie fazy I i II: zdanie, wiersze tabeli i wspólna skala wykresów. Bez Reacta. */
import type { Faza, Fazy } from '@strzemie/silnik';
import { liczba, zapis, zJednostka } from '../format.ts';

/** W której fazie jest przekrój naprawdę. W trzeciej stal już płynie i wzory obu pierwszych przestają działać. */
export type NumerFazy = 1 | 2 | 3;

export const fazaTeraz = ({ II }: Pick<Fazy, 'II'>, zarysowany: boolean, fy: number): NumerFazy => (!zarysowany || !II ? 1 : II.sigmaS >= fy ? 3 : 2);

/** Poniżej zaokrąglenia moment na ekranie jest zerem. */
const ZERO = 0.05;

/** Reszta zdania po „M_cr = 42,1 kNm”. @param M kNm, bez znaku */
export function opisFazy(M: number, Mcr: number, faza: NumerFazy): { poczatek: string; koniec: string } {
  const moment = zJednostka(M, 'moment');
  if (faza === 3) return { poczatek: 'Rysa powstała przy ', koniec: `, a przy ${moment} stal już płynie, więc to faza\u00a0III.` };
  if (M < ZERO) return { poczatek: 'Tu belka się nie zgina. Rysa powstałaby przy ', koniec: '.' };
  if (faza === 1) return { poczatek: `Moment ${moment} jest mniejszy od `, koniec: ', więc przekrój jest w fazie\u00a0I.' };
  return M > Mcr
    ? { poczatek: `Moment ${moment} jest większy od `, koniec: ', więc przekrój jest w fazie\u00a0II.' }
    : { poczatek: `Moment ${moment} jest mniejszy od `, koniec: ', ale rysa została po większym obciążeniu, więc to faza\u00a0II.' };
}

export interface WierszFaz {
  nazwa: string;
  symbol: readonly [string, string];
  jednostka: string;
  opis: string;
  I: string;
  II: string;
}

export function wierszeFaz({ I, II }: Fazy): WierszFaz[] {
  const para = (w: (f: Faza) => string) => ({ I: w(I), II: II ? w(II) : '–' });
  return [
    { nazwa: 'Strefa ściskana', symbol: ['x', ''], jednostka: 'cm', ...para((f) => zapis(f.x / 10, 1)), opis: 'Odległość osi obojętnej od ściskanej krawędzi, która po rysie maleje, bo dolna część betonu przestaje pracować.' },
    { nazwa: 'Moment bezwładności', symbol: ['I', ''], jednostka: 'cm⁴', ...para((f) => zapis(f.I / 1e4, 0)), opis: 'Mówi, jak sztywny jest przekrój z prętami zamienionymi na beton, więc im mniejszy, tym bardziej belka się ugina.' },
    { nazwa: 'Beton ściskany', symbol: ['σ', 'c'], jednostka: 'MPa', ...para((f) => liczba(f.sigmaC, 'sigmaBetonu')), opis: 'Naprężenie na ściskanej krawędzi, liczone jak w sprężystym betonie, które po rysie rośnie, bo pracuje mniejsza jego część.' },
    { nazwa: 'Beton rozciągany', symbol: ['σ', 'ct'], jednostka: 'MPa', ...para((f) => liczba(f.sigmaCt, 'sigmaBetonu')), opis: 'Naprężenie na rozciąganej krawędzi, które po rysie znika, bo pęknięty beton niczego nie przenosi.' },
    { nazwa: 'Stal', symbol: ['σ', 's'], jednostka: 'MPa', ...para((f) => liczba(f.sigmaS, 'sigmaStali')), opis: 'Naprężenie w skrajnym rozciąganym pręcie, który po rysie przejmuje siłę od betonu.' },
  ];
}
