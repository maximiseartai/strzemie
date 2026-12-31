/**
 * Zbrojenie słupa prostokątnego od siły i momentu do pola prętów, metodą z zajęć: prostokątny wykres naprężeń 3.1.7(3), dwa rzędy prętów.
 * Pręty na bokach w tych wzorach nie istnieją, więc to przybliżenie. Słup z prawdziwymi prętami sprawdza metoda ogólna w `nosnosc.ts`.
 */
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { pl, tex } from '../sgn/wspolne.ts';
import type { Krok, Sytuacja } from '../wyniki.ts';
import type { DaneSlupa } from './dane.ts';
import { granicePretow } from './konstrukcja.ts';
import { geometriaSlupa, materialySlupa } from './przekroj.ts';

export interface WymiarowanieSlupa {
  kierunek: Plaszczyzna;
  zbrojenie: 'symetryczne' | 'niesymetryczne';
  /** Duży mimośród = pręty rozciągane płyną. */
  mimosrod: 'duzy' | 'maly';
  /** mm. */
  b: number;
  h: number;
  a1: number;
  a2: number;
  d: number;
  /** Mimośród siły względem środka przekroju i względem prętów rozciąganych, mm. */
  e: number;
  es1: number;
  NEd: number;
  MEd: number;
  fcd: number;
  fyd: number;
  xiEff: number;
  xiEffLim: number;
  /** Efektywna strefa ściskana, mm. */
  xEff: number;
  /** Naprężenia w prętach, MPa: As1 dodatnie = rozciąganie, As2 dodatnie = ściskanie. */
  sigma1: number;
  sigma2: number;
  /** Potrzebne pole prętów po stronie rozciąganej i ściskanej, mm². */
  As1: number;
  As2: number;
  /** Najmniejsze pole razem, 9.5.2(2), mm². */
  AsMin: number;
}

const POLOWIENIA = 100;

/** Miejsce, w którym `f` zmienia znak. null = nie zmienia. */
function zero(f: (x: number) => number, od: number, dokad: number): number | null {
  let [a, b] = [od, dokad];
  const fa = f(a);
  if (fa === 0) return a;
  if (fa * f(b) > 0) return null;
  for (let i = 0; i < POLOWIENIA && b - a > 1e-12 * dokad; i++) {
    const s = (a + b) / 2;
    if (f(s) * fa > 0) a = s;
    else b = s;
  }
  return (a + b) / 2;
}

/**
 * @param N ściskanie dodatnie, kN, @param M bez znaku, kNm
 * @returns null dla koła, przy rozciąganiu i wtedy, gdy żadna ilość prętów nie pomoże
 */
export function wymiarujSlup(dane: DaneSlupa, sytuacja: Sytuacja, kierunek: Plaszczyzna, N: number, M: number, zbrojenie: WymiarowanieSlupa['zbrojenie']): WymiarowanieSlupa | null {
  if (dane.przekroj.ksztalt !== 'prostokat' || N <= 0 || !Number.isFinite(M)) return null;
  const { beton: { eta, lambda, epsCu3 }, zbrojenie: { otulina, strzemiona, prety } } = dane;
  const m = materialySlupa(dane, sytuacja);
  const g = geometriaSlupa(dane);
  const [h, b] = kierunek === 'pion' ? [g.h, g.b] : [g.b, g.h];
  const srednica = prety.uklad === 'okrag' ? prety.srednica : kierunek === 'pion' ? Math.max(prety.dol.srednica, prety.gora.srednica) : Math.max(...g.prety.filter((p) => p.narozny || p.bok === 'przod' || p.bok === 'tyl').map((p) => p.srednica));
  const a1 = otulina + strzemiona.srednica + srednica / 2;
  const a2 = a1;
  const d = h - a1;
  const [fc, fy, Es] = [eta * m.fcd, m.fyd, m.Es];
  const [NN, MM] = [N * 1e3, M * 1e6];
  const e = MM / NN;
  const es1 = e + h / 2 - a1;
  const xiEffLim = (lambda * epsCu3) / (epsCu3 + fy / Es);
  const AsMin = granicePretow(dane, g, N).AsMin;
  const wspolne = { kierunek, zbrojenie, b, h, a1, a2, d, e, es1, NEd: N, MEd: M, fcd: fc, fyd: fy, xiEffLim, AsMin };

  const beton = (xEff: number) => fc * b * Math.min(xEff, h);
  const wzgledemAs1 = (xEff: number) => beton(xEff) * (d - Math.min(xEff, h) / 2);
  const sigma1 = (xEff: number) => Math.max(-fy, Math.min(fy, Es * epsCu3 * ((lambda * d) / xEff - 1)));
  const sigma2 = (xEff: number) => Math.max(-fy, Math.min(fy, Es * epsCu3 * (1 - (lambda * a2) / xEff)));
  const wynik = (xEff: number, As1: number, As2: number, s1 = sigma1(xEff), s2 = sigma2(xEff)): WymiarowanieSlupa =>
    ({ ...wspolne, mimosrod: xEff / d <= xiEffLim ? 'duzy' : 'maly', xEff, xiEff: xEff / d, sigma1: s1, sigma2: s2, As1: Math.max(0, As1), As2: Math.max(0, As2) });
  /** Pole prętów ściskanych z momentów względem prętów rozciąganych. */
  const As2z = (xEff: number) => (NN * es1 - wzgledemAs1(xEff)) / (sigma2(xEff) * (d - a2));

  // Tyle betonu wystarcza samej sile. Mniejsza strefa ściskana nie sięga prętów ściskanych, więc moment liczy się względem nich.
  const xSily = NN / (fc * b);
  if (xSily < 2 * a2) {
    const As1 = (NN * (e - h / 2 + a2)) / (fy * (d - a2));
    return zbrojenie === 'symetryczne' ? wynik(xSily, As1, As1, fy, fy) : wynik(xSily, As1, 0, fy, fy);
  }
  if (zbrojenie === 'symetryczne') {
    if (xSily / d <= xiEffLim) {
      const As = As2z(xSily);
      return wynik(xSily, As, As);
    }
    // Mały mimośród: oba warunki równowagi muszą dać to samo pole.
    const roznica = (x: number) => NN - beton(x) - As2z(x) * (sigma2(x) - sigma1(x));
    const x = zero(roznica, xiEffLim * d, 40 * h);
    if (x === null) return null;
    const As = As2z(x);
    return wynik(x, As, As);
  }
  // Najmniej stali razem wychodzi, gdy beton pracuje do granicy, a pręty rozciągane jeszcze płyną.
  const xLim = xiEffLim * d;
  const As2 = As2z(xLim);
  if (As2 > 0) {
    const As1 = (beton(xLim) + As2 * sigma2(xLim) - NN) / fy;
    if (As1 >= 0) return wynik(xLim, As1, As2);
    // Siła jest tak duża, że pręty po drugiej stronie nie muszą być rozciągane. Zostaje im połowa minimum.
    const minimum = AsMin / 2;
    const x = zero((q) => NN - beton(q) - As2z(q) * sigma2(q) + minimum * sigma1(q), xLim, 40 * h);
    return x === null ? null : wynik(x, minimum, As2z(x));
  }
  // Sam beton przenosi moment, więc ściskane pręty są tylko konstrukcyjne.
  const x = zero((q) => NN * es1 - wzgledemAs1(q), 1e-6 * d, xLim) ?? xLim;
  return wynik(x, (beton(x) - NN) / fy, 0);
}

export function opiszWymiarowanie(w: WymiarowanieSlupa): Krok[] {
  const N = String.raw`${tex(w.NEd)} \cdot 10^3`;
  const x = Math.min(w.xEff, w.h);
  const symetryczne = w.zbrojenie === 'symetryczne';
  const nieMniejNizZero = (ulamek: string): string => (w.As2 === 0 ? String.raw`\max\left(0; ${ulamek}\right)` : ulamek);
  return [{
    symbol: 'e', nazwa: 'Mimośród siły', punkt: '6.1', jednostka: 'mm', wynik: w.e, opis: 'Sama siła przesunięta o tyle od środka działa tak samo jak siła z momentem.',
    wzor: String.raw`e = \frac{M_{Ed}}{N_{Ed}}`, podstawienie: String.raw`\frac{${tex(w.MEd, 2)} \cdot 10^3}{${tex(w.NEd)}}`,
  }, {
    symbol: 'e_{s1}', nazwa: 'Mimośród względem prętów rozciąganych', punkt: '6.1', jednostka: 'mm', wynik: w.es1, opis: `Pręty leżą ${pl(w.a1, 1)} mm od krawędzi, więc d = ${pl(w.d, 1)} mm.`,
    wzor: String.raw`e_{s1} = e + \frac{h}{2} - a_1`, podstawienie: String.raw`${tex(w.e)} + \frac{${tex(w.h, 0)}}{2} - ${tex(w.a1)}`,
  }, {
    symbol: String.raw`\xi_{eff,lim}`, nazwa: 'Granica dużego mimośrodu', punkt: '3.1.7(3)', jednostka: '', wynik: w.xiEffLim, opis: 'Do tej wysokości strefy ściskanej pręty po drugiej stronie płyną.',
    wzor: String.raw`\xi_{eff,lim} = \lambda \cdot \frac{\varepsilon_{cu3}}{\varepsilon_{cu3} + \varepsilon_{yd}}`, podstawienie: tex(w.xiEffLim, 3),
  }, {
    symbol: String.raw`\xi_{eff}`, nazwa: w.mimosrod === 'duzy' ? 'Strefa ściskana, duży mimośród' : 'Strefa ściskana, mały mimośród', punkt: '3.1.7(3)', jednostka: '', wynik: w.xiEff,
    ...(symetryczne && w.mimosrod === 'duzy' ? {
      opis: 'Siły w obu rzędach prętów się znoszą, więc całą siłę niesie beton.', wzor: String.raw`\xi_{eff} = \frac{N_{Ed}}{f_{cd} \cdot b \cdot d}`, podstawienie: String.raw`\frac{${N}}{${tex(w.fcd, 2)} \cdot ${tex(w.b, 0)} \cdot ${tex(w.d)}}`,
    } : {
      opis: w.mimosrod === 'maly' ? `Pręty po drugiej stronie nie płyną. Ich naprężenie zależy od strefy ściskanej, więc szuka się jej próbami: σ_s1 = ${pl(w.sigma1, 1)} MPa.` : 'Najmniej stali wychodzi, gdy beton jest wykorzystany do granicy.',
      wzor: String.raw`N_{Ed} = f_{cd} \cdot b \cdot x_{eff} + A_{s2} \cdot \sigma_{s2} - A_{s1} \cdot \sigma_{s1}`, podstawienie: String.raw`x_{eff} = ${tex(w.xEff)}\ \text{mm}`,
    }),
  }, ...(w.As2 === 0 && !symetryczne ? [] : [{
    symbol: symetryczne ? 'A_{s1} = A_{s2}' : 'A_{s2}', nazwa: symetryczne ? 'Pręty z każdej strony' : 'Pręty ściskane', punkt: '6.1', jednostka: 'cm²', wynik: w.As2 / 100,
    ...(w.xEff < 2 * w.a2 ? {
      opis: 'Strefa ściskana jest węższa niż dwie odległości prętów od krawędzi, więc moment liczy się względem prętów ściskanych.',
      wzor: `A_s = ${nieMniejNizZero(String.raw`\frac{N_{Ed} \cdot (e - h/2 + a_2)}{f_{yd} \cdot (d - a_2)}`)}`, podstawienie: nieMniejNizZero(String.raw`\frac{${N} \cdot (${tex(w.e)} - ${tex(w.h / 2, 0)} + ${tex(w.a2)})}{${tex(w.fyd)} \cdot (${tex(w.d)} - ${tex(w.a2)})}`),
    } : {
      opis: w.As2 === 0 ? 'Sam beton wystarcza, więc decyduje minimum.' : 'Z momentów względem prętów rozciąganych.',
      wzor: `A_{s2} = ${nieMniejNizZero(String.raw`\frac{N_{Ed} \cdot e_{s1} - f_{cd} \cdot b \cdot x_{eff} \cdot (d - 0{,}5 \cdot x_{eff})}{\sigma_{s2} \cdot (d - a_2)}`)}`,
      podstawienie: nieMniejNizZero(String.raw`\frac{${N} \cdot ${tex(w.es1)} - ${tex(w.fcd, 2)} \cdot ${tex(w.b, 0)} \cdot ${tex(x)} \cdot (${tex(w.d)} - 0{,}5 \cdot ${tex(x)})}{${tex(w.sigma2)} \cdot (${tex(w.d)} - ${tex(w.a2)})}`),
    }),
  }]), ...(symetryczne ? [] : [{
    symbol: 'A_{s1}', nazwa: 'Pręty rozciągane', punkt: '6.1', jednostka: 'cm²', wynik: w.As1 / 100, opis: 'Z sumy sił podłużnych.',
    wzor: String.raw`A_{s1} = \frac{f_{cd} \cdot b \cdot x_{eff} + A_{s2} \cdot \sigma_{s2} - N_{Ed}}{\sigma_{s1}}`,
    podstawienie: String.raw`\frac{${tex(w.fcd, 2)} \cdot ${tex(w.b, 0)} \cdot ${tex(x)} + ${tex(w.As2, 0)} \cdot ${tex(w.sigma2)} - ${N}}{${tex(w.sigma1)}}`,
  }]), {
    symbol: 'A_{s,min}', nazwa: 'Najmniejsze zbrojenie razem', punkt: '9.5.2(2) (9.12N)', jednostka: 'cm²', wynik: w.AsMin / 100,
    opis: w.As1 + w.As2 < w.AsMin ? 'Jest większe od obliczonego, więc to ono decyduje.' : 'Jest mniejsze od obliczonego.',
    wzor: String.raw`A_{s,min} = \max\left(\frac{0{,}10 \cdot N_{Ed}}{f_{yd}}; 0{,}002 \cdot A_c\right)`, podstawienie: String.raw`\max\left(\frac{0{,}10 \cdot ${N}}{${tex(w.fyd)}}; 0{,}002 \cdot ${tex(w.b * w.h, 0)}\right)`,
  }];
}
