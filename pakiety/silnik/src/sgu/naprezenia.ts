/**
 * Ograniczenie naprężeń, 7.2. Polski załącznik podnosi k1 z 0,6 na 1,0, pozostałe współczynniki są zalecane.
 * Naprężenie w betonie sprawdzamy bez pełzania, bo wtedy jest największe, a w stali po pełzaniu,
 * bo miękki beton skraca ramię sił i dociąża pręty.
 */
import type { Model, Sekcja } from '../model.ts';
import { opiszZwezenie, tex } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { odpowiedz, plaszczyznaFazyI } from './odpowiedz.ts';
import { odksztalcenie } from './rownowaga.ts';

export const K_NAPREZEN = {
  /** Beton, kombinacja charakterystyczna, klasy XD, XF i XS. */
  k1: 1,
  /** Beton, kombinacja prawie stała: do tej granicy pełzanie jest liniowe. */
  k2: 0.45,
  /** Stal, kombinacja charakterystyczna. */
  k3: 0.8,
} as const;

export interface NaprezeniaUzytkowe {
  /** Największe ściskanie betonu, MPa, dodatnie. */
  sigmaC: number;
  /** Rozciąganie skrajnego pręta, MPa. */
  sigmaS: number;
}

/**
 * Naprężenia w przekroju przez rysę, a przed zarysowaniem w przekroju sprowadzonym.
 * @param M kNm
 * @param zarysowany decyduje największy moment w historii, nie `M`
 */
export function naprezeniaUzytkowe(
  model: Model, sekcja: Sekcja, M: number, alfaE: number, zarysowany: boolean, slad?: Krok[],
): NaprezeniaUzytkowe {
  const o = odpowiedz(model, sekcja, M < 0 ? 'gora' : 'dol', { rodzaj: 'liniowe', alfaE });
  const moment = Math.abs(M) * 1e6;
  const { h, prety } = o.przekroj;
  const p = zarysowany ? o.wRysie(moment) : plaszczyznaFazyI(o, moment);
  const yPreta = prety.reduce((m, { y }) => Math.min(m, y), Infinity);
  const sigmaC = Math.max(0, -odksztalcenie(p, h) * o.Ec);
  const sigmaS = prety.length > 0 ? Math.max(0, odksztalcenie(p, yPreta) * o.Ec * alfaE) : 0;
  if (slad && p.kappa > 0) {
    opiszZwezenie(sekcja, o.strona, slad, model);
    const [x, d] = [h - p.eps0 / p.kappa, h - yPreta];
    const I = moment / (o.Ec * p.kappa);
    const faza = zarysowany ? 'II' : 'I';
    slad.push(
      {
        symbol: String.raw`\alpha_e`, punkt: '7.4.3(5)', jednostka: '', wynik: alfaE,
        opis: 'Ile razy stal jest sztywniejsza od betonu.',
        wzor: String.raw`\alpha_e = \frac{E_s}{E_{c}}`, podstawienie: String.raw`\frac{${tex(model.stal.Es, 0)}}{${tex(o.Ec, 0)}}`,
      },
      {
        symbol: `x_{${faza}}`, punkt: '7.2', jednostka: 'mm', wynik: x,
        opis: zarysowany
          ? 'Wysokość strefy ściskanej w przekroju przez rysę: moment statyczny ściskanego betonu i prętów względem osi obojętnej jest zerem.'
          : 'Położenie osi obojętnej w przekroju niezarysowanym, od krawędzi ściskanej.',
        wzor: String.raw`S_c(x) + \sum \alpha_e \cdot A_{s} \cdot (x - d_{s}) = 0`,
        podstawienie: String.raw`x = ${tex(x)}`,
      },
      {
        symbol: `I_{${faza}}`, punkt: '7.2', jednostka: 'cm⁴', wynik: I / 1e4,
        opis: zarysowany ? 'Moment bezwładności przekroju przez rysę.' : 'Moment bezwładności przekroju niezarysowanego.',
        wzor: String.raw`I = I_c + \sum \alpha_e \cdot A_{s} \cdot (x - d_{s})^2`,
        podstawienie: String.raw`I = ${tex(I / 1e4, 0)} \cdot 10^4\ \mathrm{mm^4}`,
      },
      {
        symbol: String.raw`\sigma_c`, punkt: '7.2(2)', jednostka: 'MPa', wynik: sigmaC,
        opis: 'Największe ściskanie betonu, na krawędzi.',
        wzor: String.raw`\sigma_c = \frac{M \cdot x}{I}`,
        podstawienie: String.raw`\frac{${tex(Math.abs(M), 2)} \cdot 10^6 \cdot ${tex(x)}}{${tex(I / 1e4, 0)} \cdot 10^4}`,
      },
    );
    if (prety.length > 0) {
      slad.push({
        symbol: String.raw`\sigma_s`, punkt: '7.2(5)', jednostka: 'MPa', wynik: sigmaS,
        opis: 'Rozciąganie prętów najbliższych krawędzi.',
        wzor: String.raw`\sigma_s = \alpha_e \cdot \frac{M \cdot (d_1 - x)}{I}`,
        podstawienie: String.raw`${tex(alfaE, 2)} \cdot \frac{${tex(Math.abs(M), 2)} \cdot 10^6 \cdot (${tex(d)} - ${tex(x)})}{${tex(I / 1e4, 0)} \cdot 10^4}`,
      });
    }
  }
  return { sigmaC, sigmaS };
}
