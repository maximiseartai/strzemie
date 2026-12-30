/**
 * Dodatkowe momenty przy ściskaniu: najmniejszy mimośród (6.1(4)), odchyłka wykonania (5.2(7)) i drugi rząd, czyli moment, który siła
 * ściskająca wywołuje na ugiętej belce (5.8). Drugi rząd liczymy metodą nominalnej krzywizny (5.8.8), osobno w pionie i w bok.
 * Tutaj mimośrody w metrach, więc razy siła w kN dają kNm.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { podzialZginania, podzialZginaniaWBok, type Odcinek, type Podzial } from '../statyka/uklad.ts';
import { wyboczenie } from '../statyka/wyboczenie.ts';
import type { Krok, Tablica } from '../wyniki.ts';
import { pasBoczny } from './scinanie-bok.ts';
import { najmniejszeD, fcd, fyd, tex } from './wspolne.ts';

/** A i B dla nieznanego pełzania i zbrojenia oraz C dla elementu z obciążeniem poprzecznym, czyli dla belki, 5.8.3.1(1). */
const [A, B, C] = [0.7, 1.1, 0.7];
/** Rozkład krzywizny zbliżony do sinusa, 5.8.8.2(4). */
const ROZKLAD_KRZYWIZNY = 10;
/** Względna siła, przy której przekrój przenosi największy moment, 5.8.8.3(3). */
const N_BAL = 0.4;

/** Smukłość jednego przęsła albo wspornika w jednej płaszczyźnie. */
export interface Smuklosc {
  plaszczyzna: Plaszczyzna;
  /** Długość wyboczeniowa, m. */
  l0: number;
  lambda: number;
  granica: number;
  /** Względna siła ściskająca N/(A_c·f_cd). */
  n: number;
  /** Mimośród drugiego rzędu, m. 0 = smukłość jest poniżej granicy, więc wolno go pominąć. */
  e2: number;
  Kr: number;
  Kfi: number;
  d: number;
  ei: number;
}

export interface MimosrodyPlaszczyzny {
  /** Najmniejszy mimośród, m. Dolna granica momentu, a nie dodatek. */
  e0: number;
  /** Odchyłka i drugi rząd w każdej stacji, m. */
  ei: Tablica;
  e2: Tablica;
  odcinki: { od: number; do: number; smuklosc: Smuklosc }[];
}

export interface Sciskanie {
  pion: MimosrodyPlaszczyzny;
  /** null = strop trzyma belkę z boku, więc w bok się nie wygnie. */
  bok: MimosrodyPlaszczyzny | null;
}

/**
 * @param N najbardziej ściskająca siła w każdej stacji, kN, ujemna = ściskanie
 * @param fiEf efektywny współczynnik pełzania (5.19)
 * @returns null, gdy nic nie ściska belki
 */
export function mimosrodySciskania(model: Model, N: Tablica, fiEf: number): Sciskanie | null {
  if (!N.some((v) => v < 0)) return null;
  const pion = podzialZginania(model);
  if (!pion.ok) return null;
  // Podpory, które nie trzymają belki w bok, wykryła już statyka. Belka bez obciążeń bocznych bierze wtedy podział z pionu.
  const wBok = podzialZginaniaWBok(model);
  return {
    pion: wPlaszczyznie(model, N, fiEf, 'pion', pion.wartosc),
    bok: model.przestrzen?.trzymana ? null : wPlaszczyznie(model, N, fiEf, 'bok', wBok.ok ? wBok.wartosc : pion.wartosc),
  };
}

function wPlaszczyznie(model: Model, N: Tablica, fiEf: number, plaszczyzna: Plaszczyzna, podzial: Podzial): MimosrodyPlaszczyzny {
  const { x, geometria: g } = model;
  const { odcinki, wezly } = podzial;
  const wymiar = plaszczyzna === 'pion' ? g.h : g.szerokoscCalkowita.do - g.szerokoscCalkowita.od;
  const wynik: MimosrodyPlaszczyzny = { e0: Math.max(wymiar / 30, 20) / 1000, ei: new Float64Array(x.length), e2: new Float64Array(x.length), odcinki: [] };
  if (podzial.ogolny) {
    const { l0, ksztalt } = wyboczenie(podzial, x, model.beton.Ecm * (plaszczyzna === 'pion' ? g.I : g.Ibok) * 1e-9);
    for (const o of podzial.przesla) {
      const smuklosc = smukloscOdcinka(model, N, fiEf, plaszczyzna, o, l0);
      wynik.odcinki.push({ od: o.od, do: o.do, smuklosc });
      for (let i = o.od; i <= o.do; i++) [wynik.ei[i], wynik.e2[i]] = [ksztalt[i]! * smuklosc.ei, ksztalt[i]! * smuklosc.e2];
    }
    return wynik;
  }
  odcinki.forEach((o, k) => {
    const utwierdzony = [wezly[k]!, wezly[k + 1]!].map((w) => w.rodzaj === 'utwierdzenie') as [boolean, boolean];
    const smuklosc = smukloscOdcinka(model, N, fiEf, plaszczyzna, o, wyboczeniowa(o, utwierdzony) * o.dlugosc);
    wynik.odcinki.push({ od: o.od, do: o.do, smuklosc });
    for (let i = o.od; i <= o.do; i++) {
      const f = ksztaltWygiecia(o, utwierdzony, (x[i]! - x[o.od]!) / o.dlugosc);
      wynik.ei[i] = Math.max(wynik.ei[i]!, f * smuklosc.ei);
      wynik.e2[i] = Math.max(wynik.e2[i]!, f * smuklosc.e2);
    }
  });
  return wynik;
}

/** Tablica z rysunku 5.7: swobodne oba końce, jeden utwierdzony, oba utwierdzone, wspornik. Nad podporą pośrednią przyjmujemy przegub. */
const wyboczeniowa = ({ rodzaj }: Odcinek, utwierdzony: readonly [boolean, boolean]): number =>
  (rodzaj !== 'przeslo' ? 2 : [1, 0.7, 0.5][Number(utwierdzony[0]) + Number(utwierdzony[1])]!);

/** Wygięcie jak sinus od przegubu do środka przęsła. Przy utwierdzeniu moment jest taki sam jak w środku, a na wsporniku maleje do końca. */
function ksztaltWygiecia({ rodzaj }: Odcinek, utwierdzony: readonly [boolean, boolean], t: number): number {
  if (rodzaj === 'wspornikPrawy') return Math.cos((Math.PI * t) / 2);
  if (rodzaj === 'wspornikLewy') return Math.sin((Math.PI * t) / 2);
  return utwierdzony[t < 0.5 ? 0 : 1] ? 1 : Math.sin(Math.PI * t);
}

function smukloscOdcinka(
  model: Model, N: Tablica, fiEf: number, plaszczyzna: Plaszczyzna, o: Odcinek, l0: number,
): Smuklosc {
  const { geometria: g, beton: { fck }, stal: { Es } } = model;
  let sila = 0;
  let stacja = o.od;
  for (let i = o.od; i <= o.do; i++) if (-N[i]! > sila) [sila, stacja] = [-N[i]!, i];
  const n = (sila * 1e3) / (g.A * fcd(model));
  const lambda = (l0 * 1000) / Math.sqrt((plaszczyzna === 'pion' ? g.I : g.Ibok) / g.A);
  const granica = n > 0 ? (20 * A * B * C) / Math.sqrt(n) : Infinity;
  const sekcja: Sekcja = model.sekcje[model.sekcjaStacji[Math.round((o.od + o.do) / 2)]!]!;
  const d = plaszczyzna === 'pion' ? najmniejszeD(model, sekcja)
    : Math.min(...(['przod', 'tyl'] as const).map((s) => pasBoczny(model, sekcja, s).d).filter((v) => v > 0), Infinity);
  const wysokosc = Number.isFinite(d) && d > 0 ? d : 0.9 * (plaszczyzna === 'pion' ? g.h : g.bw);
  const omega = (model.sekcje[model.sekcjaStacji[stacja]!]!.prety.reduce((s, p) => s + p.As, 0) * fyd(model)) / (g.A * fcd(model));
  const Kr = Math.min(1, Math.max(0, (1 + omega - n) / (1 + omega - N_BAL)));
  const Kfi = Math.max(1, 1 + (0.35 + fck / 200 - lambda / 150) * fiEf);
  const e2 = lambda > granica ? (Kr * Kfi * (fyd(model) / Es) * (l0 * 1000) ** 2) / (0.45 * wysokosc * ROZKLAD_KRZYWIZNY) / 1000 : 0;
  return { plaszczyzna, l0, lambda, granica, n, e2, Kr, Kfi, d: wysokosc, ei: sila > 0 ? l0 / 400 : 0 };
}

/** Smukłość odcinka, w którym leży stacja. */
export const smukloscW = ({ odcinki }: MimosrodyPlaszczyzny, i: number): Smuklosc =>
  (odcinki.find((o) => i >= o.od && i <= o.do) ?? odcinki[0]!).smuklosc;

const GDZIE: Record<Plaszczyzna, string> = { pion: 'w pionie', bok: 'w bok' };
const LITERA: Record<Plaszczyzna, string> = { pion: 'y', bok: 'z' };

/** @param N siła ściskająca w tym miejscu, kN, dodatnia */
export function opiszMimosrody(model: Model, p: MimosrodyPlaszczyzny, i: number, N: number, slad: Krok[]): void {
  const s = smukloscW(p, i);
  const os = LITERA[s.plaszczyzna];
  slad.push({
    symbol: String.raw`\lambda_${os}`, punkt: '5.8.3.2(1) (5.14)', jednostka: '', wynik: s.lambda,
    opis: `Smukłość przy wyginaniu ${GDZIE[s.plaszczyzna]}: długość ${tex(s.l0, 2).replace('{,}', ',')} m, na której ściskana belka mogłaby się wygiąć, względem promienia bezwładności.`,
    wzor: String.raw`\lambda = \frac{l_0}{i}`, podstawienie: String.raw`\frac{${tex(s.l0 * 1000, 0)}}{${tex((s.l0 * 1000) / s.lambda)}}`,
  }, {
    symbol: String.raw`\lambda_{lim,${os}}`, punkt: '5.8.3.1(1) (5.13N)', jednostka: '', wynik: s.granica,
    opis: s.e2 > 0 ? 'Smukłość jest większa od granicznej, więc trzeba doliczyć moment, który siła wywołuje na ugiętej belce.'
      : 'Smukłość jest mniejsza od granicznej, więc wpływ ugięcia na moment wolno pominąć.',
    wzor: String.raw`\lambda_{lim} = \frac{20 \cdot A \cdot B \cdot C}{\sqrt{n}}`, podstawienie: String.raw`\frac{20 \cdot ${tex(A)} \cdot ${tex(B)} \cdot ${tex(C)}}{\sqrt{${tex(s.n, 4)}}}`,
  });
  if (p.e2[i]! > 0) {
    slad.push({
      symbol: String.raw`M_{2,${os}}`, punkt: '5.8.8.2(3) (5.33), 5.8.8.3 (5.34)', jednostka: 'kNm', wynik: N * p.e2[i]!,
      opis: `Moment drugiego rzędu ${GDZIE[s.plaszczyzna]}: siła podłużna razy ugięcie, przy którym pręty zaczynają płynąć.`,
      wzor: String.raw`M_2 = N_{Ed} \cdot K_r \cdot K_\varphi \cdot \frac{\varepsilon_{yd}}{0{,}45 \cdot d} \cdot \frac{l_0^2}{10} \cdot f(x)`,
      podstawienie: String.raw`${tex(N, 2)} \cdot ${tex(s.Kr, 3)} \cdot ${tex(s.Kfi, 3)} \cdot \frac{${tex((fyd(model) / model.stal.Es) * 1e3, 3)}}{0{,}45 \cdot ${tex(s.d)}} \cdot \frac{${tex(s.l0, 2)}^2}{10} \cdot ${tex(p.e2[i]! / s.e2, 3)}`,
    });
  }
}
