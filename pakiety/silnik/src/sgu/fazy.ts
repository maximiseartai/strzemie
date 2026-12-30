/**
 * Faza I i faza II pod tym samym momentem: przekrój cały i przekrój przez rysę, oba przy materiałach liniowych, tak jak na zajęciach.
 * Liczy je `odpowiedz`, więc oś obojętna, moment bezwładności i moment rysujący są te same, co w ugięciu i w rysach.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Strona } from '../sgn/wspolne.ts';
import { alfaPrawa, odpowiedz, type PrawoMaterialu } from './odpowiedz.ts';

export interface Faza {
  /** Oś obojętna od spodu przekroju, mm. */
  yOsi: number;
  /** Wysokość strefy ściskanej, mm. */
  x: number;
  /** Moment bezwładności przekroju sprowadzonego do betonu, mm⁴. */
  I: number;
  /** Naprężenie na ściskanej krawędzi betonu, MPa, ujemne. */
  sigmaC: number;
  /** Naprężenie na rozciąganej krawędzi betonu, MPa. W fazie II zero, bo beton tam pękł. */
  sigmaCt: number;
  /** Naprężenie w skrajnym pręcie po stronie rozciąganej, MPa. Bez prętów NaN. */
  sigmaS: number;
  /** Naprężenie w betonie na wysokości `y`, MPa. */
  beton(y: number): number;
  /** Naprężenie w pręcie na wysokości `y`, MPa. */
  stal(y: number): number;
}

export interface Fazy {
  rozciagana: Strona;
  /** Ile razy stal jest sztywniejsza od betonu w tym stanie. */
  alfaE: number;
  /** kNm, bez znaku. */
  Mcr: number;
  I: Faza;
  /** null = bez prętów. Belka po rysie od razu pęka, więc drugiej fazy nie ma. */
  II: Faza | null;
}

/** @param M kNm. Znak wskazuje stronę rozciąganą. */
export function fazyPrzekroju(model: Model, sekcja: Sekcja, M: number, prawo: PrawoMaterialu): Fazy {
  const rozciagana = M < 0 ? 'gora' : 'dol';
  const alfaE = alfaPrawa(model, prawo);
  const o = odpowiedz(model, sekcja, rozciagana, { rodzaj: 'liniowe', alfaE });
  const { h, prety } = o.przekroj;
  const modul = Math.abs(M) * 1e6;
  const skrajny = Math.min(...prety.map((p) => p.y));
  /** `odpowiedz` patrzy na przekrój tak, żeby rozciągany był dół. */
  const odRozciaganej = (y: number) => (rozciagana === 'dol' ? y : h - y);
  const faza = (os: number, I: number, calyBeton: boolean): Faza => {
    const sigma = (od: number) => (modul * (os - od)) / I;
    const beton = (od: number) => (calyBeton ? sigma(od) : Math.min(0, sigma(od)));
    return {
      yOsi: odRozciaganej(os), x: h - os, I, sigmaC: sigma(h), sigmaCt: beton(0), sigmaS: prety.length > 0 ? alfaE * sigma(skrajny) : NaN,
      beton: (y) => beton(odRozciaganej(y)), stal: (y) => alfaE * sigma(odRozciaganej(y)),
    };
  };
  return {
    rozciagana, alfaE, Mcr: o.Mcr / 1e6,
    I: faza(o.fazaI.yc, o.fazaI.I, true),
    II: o.fazaII ? faza(o.fazaII.yOsi, o.fazaII.I, false) : null,
  };
}
