/**
 * Strefa ściskana w chwili wyczerpania nośności, metodą uproszczoną z prostokątnym blokiem naprężeń, 3.1.7(3). Tak liczy się ją na studiach.
 * Nośność w programie pochodzi z metody ogólnej (`sgn/zginanie.ts`). Wysokość strefy różni się między nimi o około 1%.
 */
import { element } from '../krotki.ts';
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import { fcd, fyd, polePretow, tex, wysokoscUzyteczna } from '../sgn/wspolne.ts';
import { zakotwieniaGrup } from '../sgn/zakotwienie.ts';
import { zakotwioneWMiejscu } from '../sgn/zginanie.ts';
import type { Krok } from '../wyniki.ts';
import type { Strona } from './geometria.ts';
import { sekcjaWStacji } from './w-miejscu.ts';

export interface StrefaSciskana {
  /** Pole głównych prętów rozciąganych, mm², i wysokość użyteczna, mm. */
  As1: number;
  d: number;
  /** Stopień zbrojenia, A_s1 / (b_w·d). */
  ro: number;
  /** Efektywna wysokość strefy ściskanej, mm, i względna, x_eff / d. */
  xEff: number;
  xiEff: number;
  /** Największa względna wysokość, przy której stal płynie, zanim beton się zmiażdży. */
  xiEffLim: number;
  /** Ramię sił, mm, i względne, z / d. */
  z: number;
  zetaEff: number;
}

/** null = po stronie rozciąganej nie ma głównych prętów, więc nie ma też d. */
export function strefaSciskana(model: Model, sekcja: Sekcja, strona: Strona, slad?: Krok[]): StrefaSciskana | null {
  const { beton, stal } = model;
  const As1 = polePretow(model, sekcja, strona);
  if (As1 === 0) return null;
  const geometria = pracujacy(model, sekcja, strona);
  const { h, bw, pasy } = geometria;
  const d = wysokoscUzyteczna(model, sekcja, strona);
  const [fc, fy] = [beton.eta * fcd(model), fyd(model)];
  const { lambda, epsCu3 } = beton;
  // `t` to odległość od krawędzi ściskanej, `b0` i `b1` szerokości na początku i na końcu pasa.
  const odKrawedzi = pasy.map(({ y0, y1, b0, b1 }) => (strona === 'dol' ? { t0: h - y1, t1: h - y0, b0: b1, b1: b0 } : { t0: y0, t1: y1, b0, b1 }));
  // Uwaga do 3.1.7(3): przekrój, który zwęża się ku ściskanej krawędzi, ma tam wytrzymałość mniejszą o 10%.
  const [pierwszy] = odKrawedzi;
  const zwezany = model.projekt.przekroj.ksztalt === 'trapezowy' && pierwszy && pierwszy.b0 < pierwszy.b1 ? 0.9 : 1;

  /** Siły przy osi obojętnej w odległości `x` od krawędzi ściskanej i ich momenty względem tej krawędzi. */
  const sily = (x: number) => {
    let [Fc, Mc, Fs1, Ms1, Fs2, Ms2] = [0, 0, 0, 0, 0, 0];
    for (const { t0, t1, b0, b1 } of odKrawedzi) {
      const t = Math.min(t1, lambda * x);
      if (t <= t0) continue;
      const b = b0 + ((b1 - b0) * (t - t0)) / (t1 - t0);
      Fc += (zwezany * fc * (b0 + b) * (t - t0)) / 2;
      Mc += zwezany * fc * (((b0 + b) / 2) * t0 + ((b0 + 2 * b) / 6) * (t - t0)) * (t - t0);
    }
    for (const { y, As, srednica } of sekcja.prety) {
      const t = strona === 'dol' ? h - y : y;
      const F = As * Math.min(stal.Es * epsCu3 * Math.abs(t / x - 1), fy);
      if (t >= x) {
        Fs1 += F;
        Ms1 += F * t;
      } else if (sekcja.strzemiona && sekcja.strzemiona.rozstaw <= 15 * srednica) {
        // Pręt ściskany liczy się tylko wtedy, gdy trzymają go strzemiona, 9.2.1.2(3).
        Fs2 += F;
        Ms2 += F * t;
      }
    }
    return { Fc, Fs1, Fs2, z: Ms1 / Fs1 - (Mc + Ms2) / (Fc + Fs2) };
  };
  let [a, b] = [0, Math.max(...sekcja.prety.map((p) => (strona === 'dol' ? h - p.y : p.y)))];
  for (let i = 0; i < 60; i++) {
    const x = (a + b) / 2;
    const { Fc, Fs1, Fs2 } = sily(x);
    if (Fc + Fs2 < Fs1) a = x;
    else b = x;
  }
  const { Fc, Fs1, Fs2, z } = sily(a);
  const xEff = lambda * a;
  const wynik: StrefaSciskana = {
    As1, d, ro: As1 / (bw * d), xEff, xiEff: xEff / d, xiEffLim: (lambda * epsCu3) / (epsCu3 + fy / stal.Es), z, zetaEff: z / d,
  };
  slad?.push(
    {
      symbol: String.raw`\rho_l`, punkt: '6.2.2(1)', jednostka: '%', wynik: wynik.ro * 100,
      opis: 'Stopień zbrojenia: ile procent przekroju zajmują pręty rozciągane.',
      wzor: String.raw`\rho_l = \frac{A_{s1}}{b_w \cdot d}`, podstawienie: String.raw`\frac{${tex(As1)}}{${tex(bw)} \cdot ${tex(d)}}`,
    },
    {
      symbol: 'x_{eff}', punkt: '3.1.7(3)', jednostka: 'mm', wynik: xEff,
      opis: 'Efektywna wysokość strefy ściskanej w metodzie uproszczonej: beton w całej tej strefie ma jednakowe naprężenie. Siły w kN.',
      wzor: 'F_c(x_{eff}) + F_{s2} = F_{s1}', podstawienie: `${tex(Fc / 1e3)} + ${tex(Fs2 / 1e3)} = ${tex(Fs1 / 1e3)}`,
    },
    {
      symbol: String.raw`\xi_{eff}`, punkt: '3.1.7(3)', jednostka: '', wynik: wynik.xiEff,
      opis: 'Względna wysokość strefy ściskanej, litera ksi: jaka część wysokości użytecznej jest ściskana.',
      wzor: String.raw`\xi_{eff} = \frac{x_{eff}}{d}`, podstawienie: String.raw`\frac{${tex(xEff)}}{${tex(d)}}`,
    },
    {
      symbol: String.raw`\xi_{eff,lim}`, punkt: '3.1.7(3), 6.1(3)', jednostka: '', wynik: wynik.xiEffLim,
      opis: wynik.xiEff <= wynik.xiEffLim
        ? 'Granica względnej wysokości. Strefa ściskana jest niższa, więc stal zacznie płynąć, zanim beton się zmiażdży.'
        : 'Granica względnej wysokości. Strefa ściskana jest wyższa, więc beton zmiażdży się, zanim stal zacznie płynąć.',
      wzor: String.raw`\xi_{eff,lim} = \lambda \cdot \frac{\varepsilon_{cu3}}{\varepsilon_{cu3} + f_{yd} / E_s}`,
      podstawienie: String.raw`${tex(lambda, 2)} \cdot \frac{${tex(epsCu3 * 1e3, 2)}}{${tex(epsCu3 * 1e3, 2)} + ${tex((fy / stal.Es) * 1e3, 2)}}`,
    },
    {
      symbol: String.raw`\zeta_{eff}`, punkt: '6.1', jednostka: '', wynik: wynik.zetaEff,
      opis: 'Względne ramię sił, litera dzeta: ramię między siłą w prętach a siłą w betonie, podzielone przez wysokość użyteczną.',
      wzor: String.raw`\zeta_{eff} = \frac{z}{d}`, podstawienie: String.raw`\frac{${tex(z)}}{${tex(d)}}`,
    },
  );
  return wynik;
}

/** Strefa ściskana w stacji belki, z tymi samymi prętami co w M_Rd: niezakotwiony pręt liczy się tylko w części. */
export function strefaWStacji(model: Model, stacja: number, strona: Strona, slad?: Krok[]): StrefaSciskana | null {
  const sekcja = zakotwioneWMiejscu(model, sekcjaWStacji(model, stacja), zakotwieniaGrup(model), element(model.x, stacja));

  return strefaSciskana(model, sekcja, strona, slad);
}
