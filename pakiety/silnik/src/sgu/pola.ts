/** Pola wzdłuż belki dla jednego stanu: naprężenia, krzywizna, ugięcie i rysy. Z nich powstają mapy na bryle. */
import type { Model } from '../model.ts';
import { calkujKrzywizne } from '../statyka/belka.ts';
import type { Strona } from '../sgn/wspolne.ts';
import type { IdStanu, PolaStanu, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { modelSredni, stanScinania } from './kratownica.ts';
import { BETA, krzywiznaSrednia } from './krzywizna.ts';
import {
  alfaPrawa, doUkladuPrzekroju, odpowiedz, plaszczyznaFazyI, prawaMaterialow, type Odpowiedz, type PrawoMaterialu,
} from './odpowiedz.ts';
import { dlugotrwale } from './reologia.ts';
import { odksztalcenie } from './rownowaga.ts';
import { geometriaRys, KT, ROZSTAW_MAX_DO_SREDNIEGO, szerokoscRysy, type GeometriaRys } from './rysy.ts';

/** Założenia, które odróżniają jeden stan od drugiego. */
export interface Warunki {
  prawo: PrawoMaterialu;
  beta: number;
  kt: number;
  epsCs: number;
}

/** Próba i stan `teraz`: jedno krótkie obciążenie prawdziwej belki. */
export const WARUNKI_DORAZNE: Warunki = { prawo: { rodzaj: 'srednie' }, beta: BETA.krotkotrwale, kt: KT.krotkotrwale, epsCs: 0 };

/**
 * `teraz` to belka obciążona na chwilę, więc liczymy ją jak w próbie. `charakterystyczna` powtarza się, ale nie trwa,
 * więc β jest jak dla obciążeń powtarzalnych, a moduł betonu bez pełzania. `quasiStala` działa latami: pełzanie i skurcz są końcowe.
 */
export function warunkiStanu(model: Model, stan: IdStanu): Warunki {
  switch (stan) {
    case 'teraz':
      return WARUNKI_DORAZNE;
    case 'sgn':
      return { ...WARUNKI_DORAZNE, prawo: { rodzaj: 'obliczeniowe' } };
    case 'charakterystyczna': {
      const prawo: PrawoMaterialu = { rodzaj: 'liniowe', alfaE: alfaPrawa(model, { rodzaj: 'srednie' }) };
      return { prawo, beta: BETA.dlugotrwale, kt: KT.krotkotrwale, epsCs: 0 };
    }
    case 'quasiStala': {
      const { alfaE, epsCs } = dlugotrwale(model);
      return { prawo: { rodzaj: 'liniowe', alfaE }, beta: BETA.dlugotrwale, kt: KT.dlugotrwale, epsCs };
    }
    default:
      return stan satisfies never;
  }
}

/** Prawo materiałów, którym trzeba policzyć `stanPrzekroju`, żeby zgadzał się z polami tego stanu. */
export const prawoStanu = (model: Model, stan: IdStanu): PrawoMaterialu => warunkiStanu(model, stan).prawo;

export interface Opcje {
  /**
   * Momenty z historii belki, które zarysowały ją najmocniej (kNm, ze znakiem), np. z kombinacji charakterystycznej
   * dla stanu prawie stałego. Rysa po odciążeniu zostaje. Bez tego pola o zarysowaniu decydują same siły.
   */
  Mrys?: Tablica;
  /** Krzywizna, która nie wynika z momentu, 1/m. Liczy ją `krzywiznaTemperatury`. */
  wymuszona?: number;
}

/** Pola dla sił z jednego stanu. Ponad nośność naprężenia już nie rosną: pokazujemy ostatni stan, który przekrój przenosi. */
export const polaStanu = (model: Model, sily: SilyWewnetrzne, stan: IdStanu, opcje?: Opcje): PolaStanu =>
  polaWarunkow(model, warunkiStanu(model, stan))(sily, opcje);

/** Współczynnik rozszerzalności cieplnej betonu wg 3.1.3(5), 1/°C. */
const ALFA_T = 10e-6;

/** Krzywizna od obciążeń temperaturą, 1/m. Cieplejsza góra wygina belkę w górę. `mnoznik` podaje udział obciążenia o danym id. */
export const krzywiznaTemperatury = ({ projekt, geometria: { h } }: Model, mnoznik: (idObciazenia: string) => number): number =>
  projekt.obciazenia.reduce((s, o) => (o.rodzaj === 'temperatura' ? s - (ALFA_T * o.roznica * mnoznik(o.id)) / (h / 1000) : s), 0);

interface PrzekrojStrony {
  o: Odpowiedz;
  rysy: GeometriaRys;
}

interface OpcjeProby extends Opcje {
  /** Krzywizna w rysie, gdy wyznaczyła ją już zgodność przemieszczeń, 1/mm, bez znaku. */
  kappaRysy?: Tablica;
}

/** Przygotowuje przekroje raz i zwraca funkcję, która liczy pola dla kolejnych układów sił. */
export function polaWarunkow(model: Model, { prawo, beta, kt, epsCs }: Warunki): (sily: SilyWewnetrzne, opcje?: OpcjeProby) => PolaStanu {
  const { x, sekcje, sekcjaStacji, projekt, geometria: { h } } = model;
  const n = x.length;
  const { stal, beton } = prawaMaterialow(model, prawo);
  const doScinania = prawo.rodzaj === 'obliczeniowe' ? model : modelSredni(model);
  const gotowe = sekcje.map((): Partial<Record<Strona, PrzekrojStrony>> => ({}));
  const strona = (sekcja: number, s: Strona): PrzekrojStrony =>
    (gotowe[sekcja]![s] ??= { o: odpowiedz(model, sekcje[sekcja]!, s, prawo), rysy: geometriaRys(model, sekcje[sekcja]!, s) });
  // Pręty grupy leżące na jednej wysokości mają to samo naprężenie.
  const poziomyGrup = sekcje.map((s) => {
    const poziomy = new Map(s.prety.map((p) => [`${p.indeksGrupy}/${p.y}`, { grupa: p.indeksGrupy, y: p.y }]));
    return [...poziomy.values()];
  });

  return (sily, { Mrys, kappaRysy, wymuszona = 0 } = {}) => {
    const nowa = () => new Float64Array(n);
    const pola: PolaStanu = {
      sily, krzywizna: nowa(), ugiecie: nowa(), zarysowany: new Uint8Array(n),
      sigmaBetonuGora: nowa(), sigmaBetonuDol: nowa(),
      sigmaPretow: projekt.zbrojenie.prety.map(() => nowa().fill(NaN)),
      sigmaStrzemion: nowa(), rysa: nowa(), rozstawRys: nowa(),
    };
    const nosnoscM = nowa();
    for (let i = 0; i < n; i++) {
      const Mi = sily.M[i]!;
      const s = sekcjaStacji[i]!;
      const { o, rysy } = strona(s, Mi < 0 ? 'gora' : 'dol');
      const M = Math.abs(Mi) * 1e6;
      const Mdawny = Mrys?.[i] ?? 0;
      const zarysowany = M > o.Mcr || Math.abs(Mdawny) * 1e6 > strona(s, Mdawny < 0 ? 'gora' : 'dol').o.Mcr;
      nosnoscM[i] = Math.max(o.Mu, o.Mcr) / 1e6;

      const punkt = !zarysowany ? { ...plaszczyznaFazyI(o, M), M } : kappaRysy ? o.przyKrzywiznie(kappaRysy[i]!) : o.wRysie(M);
      const p = doUkladuPrzekroju(o, punkt);
      const betonRozciagany = !zarysowany || o.Mu === 0;
      pola.sigmaBetonuDol[i] = naprezenieKrawedzi(odksztalcenie(p, 0));
      pola.sigmaBetonuGora[i] = naprezenieKrawedzi(odksztalcenie(p, h));
      for (const { grupa, y } of poziomyGrup[s]!) {
        const sigma = stal.s(odksztalcenie(p, y));
        const t = pola.sigmaPretow[grupa]!;
        if (!(Math.abs(sigma) <= Math.abs(t[i]!))) t[i] = sigma;
      }
      const srednia = krzywiznaSrednia(o, punkt, { beta, Mrys: Math.max(M, Math.abs(Mdawny) * 1e6), epsCs });
      pola.krzywizna[i] = (Mi < 0 ? -srednia : srednia) * 1000 + wymuszona;
      if (zarysowany) {
        pola.zarysowany[i] = 1;
        const yOsi = punkt.kappa > 0 ? punkt.eps0 / punkt.kappa : o.fazaI.yc;
        const { w, srMax } = szerokoscRysy(rysy, yOsi, (y) => odksztalcenie(punkt, y), kt);
        pola.rysa[i] = w;
        pola.rozstawRys[i] = srMax / ROZSTAW_MAX_DO_SREDNIEGO;
      }

      function naprezenieKrawedzi(eps: number): number {
        if (betonRozciagany) return o.Ec * eps;
        return eps < 0 ? -beton.s(-eps) : 0;
      }
    }
    pola.sigmaStrzemion = stanScinania(doScinania, sily, (i) => nosnoscM[i]!).sigma;
    pola.ugiecie = calkujKrzywizne(model, pola.krzywizna);
    return pola;
  };
}
