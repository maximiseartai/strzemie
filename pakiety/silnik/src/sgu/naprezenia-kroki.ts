import { Liczba, liczbyW, podstaw, takze, wpisz } from '../wspolne.ts';
import type { Model } from '../model.ts';
import type { Projekt } from '../schemat.ts';
import { danePrzekroju, przebuduj } from '../sgn/miejsce.ts';
import { przekrojWStacji } from '../sgn/stan-ukosny-liczby.ts';
import { opiszZwezenie } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { LiczbyZPrzeliczenia } from '../z-przeliczenia.ts';
import { naprezeniaUzytkowe } from './naprezenia.ts';

const OPISY = {
  x: ['Oś obojętna od ściskanej krawędzi', 'mm'],
  I: ['Bezwładność z wymiarów i prętów', 'cm⁴'],
  d1: ['Pręty najbliższe krawędzi, od ściskanej krawędzi', 'mm'],
} as const;

type Wielkosc = keyof typeof OPISY;

interface Stan {
  readonly model: Model;
  readonly alfaE: number;
}

export interface NaprezeniaWPionie {
  readonly model: Model;
  readonly i: number;
  readonly alfaE: number;
  readonly zarysowany: boolean;
  readonly modul: Liczba;
}

export function krokiNaprezen({ model, i, alfaE, zarysowany, modul }: NaprezeniaWPionie, M_kNm: number, slad: Krok[]): void {
  const { projekt } = model;
  const { belka } = Liczba.dane(projekt);
  const miejsce = przekrojWStacji(model, i);
  const teraz: Stan = { model, alfaE };
  const stan = ({ model: m, alfaE: alfa }: Stan) => naprezeniaUzytkowe(m, miejsce(m).sekcja, M_kNm, alfa, zarysowany);
  const wynik = stan(teraz);

  if (!wynik.faza) return;
  opiszZwezenie(miejsce(model).sekcja, M_kNm < 0 ? 'gora' : 'dol', slad, model);

  const l = new LiczbyZPrzeliczenia<Wielkosc, Stan, Projekt>({
    opisy: OPISY, klucze: ['x', 'I', 'd1'], teraz, dokument: projekt, kandydaci: [...danePrzekroju(projekt), ...liczbyW(belka)], zDokumentu: (p) => ({ ...teraz, model: przebuduj(model, p) }),
    gdyStala: { I: Liczba.przyjeta('Po rozciąganej stronie nie ma prętów, więc pęknięty przekrój nie ma sztywności', 0, 'cm⁴') },
    wejscia: [{ zrodlo: modul, razy: (ile) => ({ ...teraz, alfaE: alfaE / ile }) }],
    policz: (s) => stan(s).faza ?? { x: Number.NaN, I: Number.NaN, d1: Number.NaN },
  });

  const faza = zarysowany ? 'II' : 'I';
  const krokM = slad.findLast((k) => k.symbol === 'M');
  const M = krokM ? Liczba.zKroku(krokM) : Liczba.przyjeta('Obciążenia nie zginają belki', 0, 'kNm');
  const moment = wpisz(M, 2, M.wartosc < 0 ? -1 : 1);

  const alfa: Krok = {
    symbol: String.raw`\alpha_e`, punkt: '7.4.3(5)', jednostka: '', wynik: alfaE, opis: 'Ile razy stal jest sztywniejsza od betonu.', wzor: String.raw`\alpha_e = \frac{E_s}{E_{c}}`,
    ...podstaw`\frac{${wpisz(Liczba.zNormy(model.stal.Es, { norma: 'EC2-1-1:2008', punkt: '3.2.7(4)', jednostka: 'MPa' }), 0)}}{${wpisz(modul, 0)}}`,
  };

  const os: Krok = {
    symbol: `x_{${faza}}`, punkt: '7.2', jednostka: 'mm', wynik: wynik.faza.x,
    opis: zarysowany ? 'Wysokość strefy ściskanej w przekroju przez rysę: moment statyczny ściskanego betonu i prętów względem osi obojętnej jest zerem.' : 'Położenie osi obojętnej w przekroju niezarysowanym, od krawędzi ściskanej.',
    wzor: String.raw`S_c(x) + \sum \alpha_e \cdot A_{s} \cdot (x - d_{s}) = 0`, ...podstaw`x = ${l.liczba('x')}${takze([Liczba.zKroku(alfa)])}`,
  };

  const bezwladnosc: Krok = {
    symbol: `I_{${faza}}`, punkt: '7.2', jednostka: 'cm⁴', wynik: wynik.faza.I, opis: zarysowany ? 'Moment bezwładności przekroju przez rysę.' : 'Moment bezwładności przekroju niezarysowanego.',
    wzor: String.raw`I = I_c + \sum \alpha_e \cdot A_{s} \cdot (x - d_{s})^2`, ...podstaw`I = ${wpisz(l.liczba('I'), 0)} \cdot 10^4\ \mathrm{mm^4}${takze([Liczba.zKroku(alfa), Liczba.zKroku(os)])}`,
  };

  const [x, I] = [Liczba.zKroku(os), wpisz(Liczba.zKroku(bezwladnosc), 0)];

  slad.push(alfa, os, bezwladnosc, {
    symbol: String.raw`\sigma_c`, punkt: '7.2(2)', jednostka: 'MPa', wynik: wynik.sigmaC, opis: 'Największe ściskanie betonu, na krawędzi.', wzor: String.raw`\sigma_c = \frac{M \cdot x}{I}`,
    ...podstaw`\frac{${moment} \cdot 10^6 \cdot ${x}}{${I} \cdot 10^4}`,
  });

  if (wynik.faza.saPrety) {
    slad.push({
      symbol: String.raw`\sigma_s`, punkt: '7.2(5)', jednostka: 'MPa', wynik: wynik.sigmaS, opis: 'Rozciąganie prętów najbliższych krawędzi.', wzor: String.raw`\sigma_s = \alpha_e \cdot \frac{M \cdot (d_1 - x)}{I}`,
      ...podstaw`${wpisz(Liczba.zKroku(alfa), 2)} \cdot \frac{${moment} \cdot 10^6 \cdot (${l.liczba('d1')} - ${x})}{${I} \cdot 10^4}`,
    });
  }
}
