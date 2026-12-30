/**
 * Odpowiedź przekroju na zginanie z jednej strony: od fazy niezarysowanej, przez rysę, do zniszczenia.
 * Tu mieszka cała wiedza o tym, kiedy przekrój pęka, kiedy stal płynie i ile sztywności dodaje beton między rysami.
 *
 * Układ jest zawsze zwrócony tak, że rozciągany jest dół: `y` liczymy od krawędzi rozciąganej. N, mm, MPa.
 */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import { fcd, fyd, type Strona } from '../sgn/wspolne.ts';
import {
  betonLiniowy, betonNieliniowy, betonParabolaProstokat, odwroc, odwrocPlaszczyzne, rownowaga, stalDwuliniowa, stalLiniowa,
  type Granica, type Plaszczyzna, type Prawa, type PrzekrojZelbetowy, type PunktRownowagi,
} from './rownowaga.ts';

/**
 * Z jakich materiałów liczymy przekrój.
 * `liniowe` to użytkowalność z betonem o module Es/alfaE, `obliczeniowe` to nośność wg 3.1.7 i 3.2.7,
 * a `srednie` to zachowanie prawdziwej belki: beton o wytrzymałości fcm wg (3.14) i stal ze wzmocnieniem.
 */
export type PrawoMaterialu =
  | { rodzaj: 'liniowe'; /** Es / Ec,eff. */ alfaE: number }
  | { rodzaj: 'obliczeniowe' }
  | { rodzaj: 'srednie' };

export const prawaMaterialow = (model: Model, prawo: PrawoMaterialu): Prawa => {
  const { beton: b, stal: s } = model;
  switch (prawo.rodzaj) {
    case 'liniowe':
      return { beton: betonLiniowy(s.Es / prawo.alfaE), stal: stalLiniowa(s.Es) };
    case 'obliczeniowe':
      // Pozioma gałąź stali wg 3.2.7(2)b nie ma granicy wydłużenia.
      return {
        beton: betonParabolaProstokat(fcd(model), b.epsC2, b.epsCu2, b.n),
        stal: stalDwuliniowa(s.Es, fyd(model), fyd(model), s.epsUk, Infinity),
      };
    case 'srednie':
      return {
        beton: betonNieliniowy(b.fcm, b.Ecm, b.epsC1, b.epsCu1),
        stal: stalDwuliniowa(s.Es, s.fyk, s.k * s.fyk, s.epsUk, s.epsUk),
      };
    default:
      return prawo satisfies never;
  }
};

export const alfaPrawa = (model: Model, prawo: PrawoMaterialu): number =>
  prawo.rodzaj === 'liniowe' ? prawo.alfaE : model.stal.Es / model.beton.Ecm;

/** Przekrój sprowadzony do betonu, cały pracuje. */
export interface FazaI {
  A: number;
  /** Środek ciężkości od spodu. */
  yc: number;
  I: number;
}

export function fazaI({ pasma, prety }: PrzekrojZelbetowy, alfaE: number): FazaI {
  let A = 0;
  let S = 0;
  let I0 = 0;
  for (const { y0, y1, b } of pasma) {
    A += b * (y1 - y0);
    S += (b * (y1 * y1 - y0 * y0)) / 2;
    I0 += (b * (y1 ** 3 - y0 ** 3)) / 3;
  }
  // Pręt zastępuje beton, więc dokłada tylko nadwyżkę sztywności.
  for (const { y, As } of prety) {
    const a = (alfaE - 1) * As;
    A += a;
    S += a * y;
    I0 += a * y * y;
  }
  const yc = S / A;
  return { A, yc, I: I0 - A * yc * yc };
}

/** Przekrój przez rysę przy materiałach liniowych: beton tylko ściskany. */
export interface FazaII {
  /** Oś obojętna od spodu. */
  yOsi: number;
  I: number;
}

/** @param przekroj rozciągany od dołu, z prętami */
export function fazaII(przekroj: PrzekrojZelbetowy, alfaE: number): FazaII {
  // Położenie osi nie zależy od momentu, więc wystarczy jeden stan przy betonie o module 1.
  const { eps0, kappa, M } = rownowaga(przekroj, { beton: betonLiniowy(1), stal: stalLiniowa(alfaE) }).dlaKrzywizny(1);
  return { yOsi: eps0 / kappa, I: M / kappa };
}

/** @param rozciagana po przeciwnej stronie leży ściskana półka, z której pracuje tylko szerokość współpracująca */
export function przekrojSekcji(model: Model, sekcja: Sekcja, rozciagana: Strona): PrzekrojZelbetowy {
  const { pasma, h } = pracujacy(model, sekcja, rozciagana);
  return { pasma, h, prety: sekcja.prety };
}

export interface Odpowiedz {
  strona: Strona;
  /** Obrócony tak, że rozciągany jest dół. */
  przekroj: PrzekrojZelbetowy;
  /** Es / Ec w tym prawie. */
  alfaE: number;
  Ec: number;
  fazaI: FazaI;
  /** Tylko dla praw liniowych, w których oś obojętna nie zależy od momentu. */
  fazaII: FazaII | null;
  /** Przekrój sprowadzony w chwili pękania: moduł betonu jest doraźny, bo rysa powstaje zaraz po obciążeniu, a nie po latach. */
  wChwiliRysy: FazaI;
  /** Moment rysujący, Nmm. Ten sam w każdym stanie, więc pełzanie go nie podnosi i nie zasklepia rys. */
  Mcr: number;
  /** Największy moment przekroju przez rysę, Nmm. Nieskończony dla praw liniowych, zero bez zbrojenia. */
  Mu: number;
  granica: Granica | null;
  /** Początek płynięcia skrajnych prętów. null, gdy beton miażdży się wcześniej albo prawo jest liniowe. */
  plyniecie: PunktRownowagi | null;
  /** Stan w rysie pod momentem `M` ≥ 0. Powyżej nośności zwraca ostatni stan, który przekrój jeszcze przenosi. */
  wRysie(M: number): PunktRownowagi;
  /** Stan w rysie przy zadanej krzywiźnie, 1/mm. */
  przyKrzywiznie(kappa: number): PunktRownowagi;
}

export function odpowiedz(model: Model, sekcja: Sekcja, strona: Strona, prawo: PrawoMaterialu): Odpowiedz {
  const prosto = przekrojSekcji(model, sekcja, strona);
  const przekroj = strona === 'dol' ? prosto : odwroc(prosto);
  const alfaE = alfaPrawa(model, prawo);
  const Ec = model.stal.Es / alfaE;
  const I = fazaI(przekroj, alfaE);
  const wChwiliRysy = fazaI(przekroj, model.stal.Es / model.beton.Ecm);
  const Mcr = (model.beton.fctm * wChwiliRysy.I) / wChwiliRysy.yc;
  const wspolne = { strona, przekroj, alfaE, Ec, fazaI: I, wChwiliRysy, Mcr, fazaII: null, granica: null, plyniecie: null };

  if (przekroj.prety.length === 0) {
    // Po pęknięciu nic nie przenosi rozciągania, więc ostatni stan belki to chwila tuż przed rysą.
    const kappa = Mcr / (Ec * I.I);
    const pekniecie: PunktRownowagi = { eps0: kappa * I.yc, kappa, M: Mcr };
    return { ...wspolne, Mu: 0, wRysie: () => pekniecie, przyKrzywiznie: () => pekniecie };
  }

  if (prawo.rodzaj === 'liniowe') {
    const II = fazaII(przekroj, alfaE);
    const przyKrzywiznie = (kappa: number): PunktRownowagi => ({ eps0: kappa * II.yOsi, kappa, M: kappa * Ec * II.I });
    return { ...wspolne, fazaII: II, Mu: Infinity, wRysie: (M) => przyKrzywiznie(M / (Ec * II.I)), przyKrzywiznie };
  }

  const r = rownowaga(przekroj, prawaMaterialow(model, prawo));
  const granica = r.granica()!;
  const { szczyt, koniec } = granica;
  return {
    ...wspolne, Mu: szczyt.M, granica, plyniecie: r.uplastycznienie(),
    wRysie: (M) => (M >= szczyt.M ? szczyt : r.dlaMomentu(M)),
    przyKrzywiznie: (kappa) => (kappa >= koniec.kappa ? koniec : r.dlaKrzywizny(kappa)),
  };
}

/** Rozkład odkształceń przekroju niezarysowanego, w układzie strony rozciąganej. */
export const plaszczyznaFazyI = ({ Ec, fazaI: { yc, I } }: Odpowiedz, M: number): Plaszczyzna => {
  const kappa = M / (Ec * I);
  return { eps0: kappa * yc, kappa };
};

/** Z układu strony rozciąganej do układu przekroju, w którym `y` rośnie od spodu, a krzywizna ma znak momentu. */
export const doUkladuPrzekroju = ({ strona, przekroj }: Odpowiedz, p: Plaszczyzna): Plaszczyzna =>
  strona === 'dol' ? p : odwrocPlaszczyzne(p, przekroj.h);
