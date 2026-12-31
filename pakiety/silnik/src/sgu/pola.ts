/** Pola wzdłuż belki dla jednego stanu: naprężenia, krzywizna, ugięcie i rysy. Z nich powstają mapy na bryle. */
import type { Model } from '../model.ts';
import { HSU_MO, prawoSkrecania, type PrawoSkrecania } from '../nieliniowa/skrecanie.ts';
import { calkujKrzywizne, przygotujUgiecie } from '../statyka/belka.ts';
import { katSkrecenia } from '../statyka/skrecanie.ts';
import { polePretow, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import type { IdStanu, PolaStanu, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { modelSredni, stanScinania, type StanScinania } from './kratownica.ts';
import { BETA, krzywiznaSrednia, podatnoscSrednia } from './krzywizna.ts';
import {
  alfaPrawa, doUkladuPrzekroju, odpowiedz, plaszczyznaFazyI, prawaMaterialow, type Odpowiedz, type PrawoMaterialu,
} from './odpowiedz.ts';
import { polaPrzestrzenne } from './pola-przestrzenne.ts';
import { dlugotrwale } from './reologia.ts';
import { przekrojPelzajacy } from './pelzanie-nieliniowe.ts';
import { odksztalcenie, type PunktRownowagi } from './rownowaga.ts';
import { geometriaRys, KT, ROZSTAW_MAX_DO_SREDNIEGO, szerokoscRysy, type GeometriaRys } from './rysy.ts';

/** Założenia, które odróżniają jeden stan od drugiego. */
export interface Warunki {
  prawo: PrawoMaterialu;
  beta: number;
  kt: number;
  epsCs: number;
  /** Współczynnik pełzania do poprawki (3.7). Brak = pełzanie proporcjonalne do naprężenia. */
  phi?: number;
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
      const { alfaE, epsCs, phi } = dlugotrwale(model);
      return { prawo: { rodzaj: 'liniowe', alfaE }, beta: BETA.dlugotrwale, kt: KT.dlugotrwale, epsCs, ...(model.pelzanieNieliniowe && { phi }) };
    }
    default:
      return stan satisfies never;
  }
}

/** Prawo materiałów, którym trzeba policzyć `stanPrzekroju`, żeby zgadzał się z polami tego stanu. */
export const prawoStanu = (model: Model, stan: IdStanu): PrawoMaterialu => warunkiStanu(model, stan).prawo;

export interface Opcje {
  /**
   * Momenty z historii belki, które zarysowały ją najmocniej (kNm, ze znakiem), np. obie strony obwiedni charakterystycznej
   * dla stanu prawie stałego. Rysa po odciążeniu zostaje. Bez tego pola o zarysowaniu decydują same siły.
   */
  Mrys?: readonly Tablica[];
  /** 1 = stacja popękała ukośnie wcześniej, przy większych siłach. Taka rysa też zostaje. */
  ukosne?: Uint8Array;
  /** Krzywizna, która nie wynika z momentu, 1/m. Liczy ją `krzywiznaTemperatury`. */
  wymuszona?: number;
  /** To samo w bok. */
  wymuszonaBok?: number;
  /**
   * Jak mocno każda stacja była już zarysowana, jako stosunek naprężenia w najgorszym narożu do wytrzymałości betonu. Zastępuje `Mrys`
   * w belce zginanej ukośnie, bo tam sam moment w pionie nic o tym nie mówi.
   */
  rysowanie?: Tablica;
  /**
   * Co policzyć. `ugiecie` pomija ścinanie i skręcanie, od których ugięcie nie zależy. `przekroje` to same naprężenia i rysy prostopadłe:
   * wystarcza, gdy każda stacja ma moment z innego układu obciążeń. Brak = wszystko.
   */
  zakres?: 'ugiecie' | 'przekroje';
}

/**
 * Jak mocno przekrój jest zarysowany: decyduje największy moment w jego historii, po obu stronach.
 * @param M obecny moment, Nmm, nieujemny
 * @param dawne momenty z historii, kNm, ze znakiem
 * @param McrStrony moment rysujący danej strony, Nmm
 * @returns `Mrys`: największy moment, przeliczony na stronę rozciąganą teraz w proporcji do momentów rysujących, Nmm
 */
export function historiaRys(o: Pick<Odpowiedz, 'strona' | 'Mcr'>, M: number, dawne: readonly number[], McrStrony: (s: Strona) => number): { Mrys: number; zarysowany: boolean } {
  let Mrys = M;
  let zarysowany = M > o.Mcr;
  for (const dawny of dawne) {
    const modul = Math.abs(dawny) * 1e6;
    if (modul === 0) continue;
    const strona = dawny < 0 ? 'gora' : 'dol';
    const Mcr = strona === o.strona ? o.Mcr : McrStrony(strona);
    if (modul > Mcr) zarysowany = true;
    Mrys = Math.max(Mrys, strona === o.strona ? modul : (modul * o.Mcr) / Mcr);
  }
  return { Mrys, zarysowany };
}

/** Pola dla sił z jednego stanu. Ponad nośność naprężenia już nie rosną: pokazujemy ostatni stan, który przekrój przenosi. */
export const polaStanu = (model: Model, sily: SilyWewnetrzne, stan: IdStanu, opcje?: Opcje): PolaStanu =>
  polaWarunkow(model, warunkiStanu(model, stan))(sily, opcje);

/** Współczynnik rozszerzalności cieplnej betonu wg 3.1.3(5), 1/°C. */
const ALFA_T = 10e-6;

/** Krzywizna od obciążeń temperaturą, 1/m. Cieplejsza góra wygina belkę w górę. `mnoznik` podaje udział obciążenia o danym id. */
export const krzywiznaTemperatury = ({ projekt, geometria: { h } }: Model, mnoznik: (idObciazenia: string) => number): number =>
  projekt.obciazenia.reduce((s, o) => (o.rodzaj === 'temperatura' ? s - (ALFA_T * o.roznica * mnoznik(o.id)) / (h / 1000) : s), 0);

/** To samo w bok: cieplejszy przód wygina belkę ku patrzącemu. */
export const krzywiznaTemperaturyWBok = ({ projekt, geometria: { szerokoscCalkowita: { od, do: dokad } } }: Model, mnoznik: (idObciazenia: string) => number): number =>
  projekt.obciazenia.reduce((s, o) => (o.rodzaj === 'temperatura' ? s + (ALFA_T * (o.roznicaBok ?? 0) * mnoznik(o.id)) / ((dokad - od) / 1000) : s), 0);

interface PrzekrojStrony {
  o: Odpowiedz;
  rysy: GeometriaRys;
}

export interface OpcjeProby extends Opcje {
  /** Krzywizna w rysie, gdy wyznaczyła ją już zgodność przemieszczeń, 1/mm, bez znaku. */
  kappaRysy?: Tablica;
  /** Krzywizna, którą trzeba dodać do policzonej z `kappaRysy`, 1/m. */
  dodatkowa?: Tablica;
  /** Stan ścinania, gdy policzył go już inny model. */
  scinanie?: StanScinania;
}

/** Rozstaw rys ukośnych względem d: 15 odcinków, research/02, 7.3. Rozstaw rys spiralnych względem h: filmy, research/08, 3.6. */
const ROZSTAW_UKOSNYCH = 0.38;
const ROZSTAW_SPIRALNYCH = 0.6;

/** Stacje popękane ukośnie albo spiralnie, do przekazania następnemu stanowi. */
export const popekaneUkosnie = ({ rozstawRysSkosnych }: PolaStanu): Uint8Array => Uint8Array.from(rozstawRysSkosnych, (s) => (s > 0 ? 1 : 0));

/** Przygotowuje przekroje raz i zwraca funkcję, która liczy pola dla kolejnych układów sił. */
export function polaWarunkow(model: Model, warunki: Warunki): (sily: SilyWewnetrzne, opcje?: OpcjeProby) => PolaStanu {
  if (model.przestrzen) return polaPrzestrzenne(model, warunki);
  const { prawo, beta, kt, epsCs, phi } = warunki;
  const { x, sekcje, sekcjaStacji, projekt, geometria: { h } } = model;
  const n = x.length;
  const { stal, beton } = prawaMaterialow(model, prawo);
  const doScinania = prawo.rodzaj === 'obliczeniowe' ? model : modelSredni(model);
  const gotowe = sekcje.map((): Partial<Record<Strona, PrzekrojStrony>> => ({}));
  const strona = (sekcja: number, s: Strona): PrzekrojStrony =>
    (gotowe[sekcja]![s] ??= { o: odpowiedz(model, sekcje[sekcja]!, s, prawo), rysy: geometriaRys(model, sekcje[sekcja]!, s) });
  const doKrzywizny = phi === undefined ? null : przekrojPelzajacy(model, phi);
  const skrecanie: PrawoSkrecania[] = [];
  const Ec = model.stal.Es / alfaPrawa(model, prawo);
  const skret = (i: number, T: number): number => {
    const s = sekcjaStacji[i]!;
    return Math.sign(T) * (skrecanie[s] ??= prawoSkrecania(model, sekcje[s]!, Ec, HSU_MO)).skret(Math.abs(T));
  };
  // Pręty grupy leżące na jednej wysokości mają to samo naprężenie.
  const poziomyGrup = sekcje.map((s) => {
    const poziomy = new Map(s.prety.map((p) => [`${p.indeksGrupy}/${p.y}`, { grupa: p.indeksGrupy, y: p.y }]));
    return [...poziomy.values()];
  });

  let ugiecie: ReturnType<typeof przygotujUgiecie> | undefined;
  /** Podatność przekroju z ostatniego wywołania `zgieta`, 1/m na kNm. */
  let podatnosc = 0;
  /** Średnia krzywizna przekroju, 1/m, ze znakiem momentu. */
  const zgieta = (Mi: number, s: number, o: Odpowiedz, Mrys: number, zarysowany: boolean, punkt: PunktRownowagi): number => {
    const p = doKrzywizny?.(sekcje[s]!, o, Math.abs(Mi) * 1e6, zarysowany) ?? { o, punkt };
    const srednia = krzywiznaSrednia(p.o, p.punkt, { beta, Mrys, epsCs });
    podatnosc = podatnoscSrednia(p.o, p.punkt, { beta, Mrys }) * 1e9;
    return (Mi < 0 ? -srednia : srednia) * 1000;
  };

  return (sily, { Mrys: historia = [], kappaRysy, dodatkowa, scinanie, ukosne, wymuszona = 0, zakres } = {}) => {
    const nowa = () => new Float64Array(n);
    const pola: PolaStanu = {
      x: model.x, sily, krzywizna: nowa(), ugiecie: nowa(), zarysowany: new Uint8Array(n),
      sigmaBetonuGora: nowa(), sigmaBetonuDol: nowa(),
      sigmaPretow: projekt.zbrojenie.prety.map(() => nowa().fill(NaN)),
      sigmaStrzemion: nowa(), rysa: nowa(), rozstawRys: nowa(), rozstawRysSkosnych: nowa(), rysaSkosna: nowa(), yOsi: nowa().fill(NaN),
      katSkrecenia: zakres ? nowa() : katSkrecenia(model, sily.T, skret),
    };
    const nosnoscM = nowa();
    const podatnosci = nowa();
    for (let i = 0; i < n; i++) {
      const Mi = sily.M[i]!;
      const s = sekcjaStacji[i]!;
      const { o, rysy } = strona(s, Mi < 0 ? 'gora' : 'dol');
      const M = Math.abs(Mi) * 1e6;
      const { Mrys, zarysowany } = historiaRys(o, M, historia.map((t) => t[i]!), (st) => strona(s, st).o.Mcr);
      nosnoscM[i] = Math.max(o.Mu, o.Mcr) / 1e6;

      const punkt = !zarysowany ? { ...plaszczyznaFazyI(o, M), M } : kappaRysy ? o.przyKrzywiznie(kappaRysy[i]!) : o.wRysie(M);
      const p = doUkladuPrzekroju(o, punkt);
      const betonRozciagany = !zarysowany || o.Mu === 0;
      const yOsi = p.eps0 / p.kappa;
      if (yOsi >= 0 && yOsi <= h) pola.yOsi[i] = yOsi;
      pola.sigmaBetonuDol[i] = naprezenieKrawedzi(odksztalcenie(p, 0));
      pola.sigmaBetonuGora[i] = naprezenieKrawedzi(odksztalcenie(p, h));
      for (const { grupa, y } of poziomyGrup[s]!) {
        const sigma = stal.s(odksztalcenie(p, y));
        const t = pola.sigmaPretow[grupa]!;
        if (!(Math.abs(sigma) <= Math.abs(t[i]!))) t[i] = sigma;
      }
      if (zakres !== 'przekroje') {
        const k = zgieta(Mi, s, o, Mrys, zarysowany, punkt);
        pola.krzywizna[i] = k + wymuszona + (dodatkowa?.[i] ?? 0);
        podatnosci[i] = podatnosc;
      }
      if (zarysowany) {
        pola.zarysowany[i] = 1;
        const odRozciaganej = punkt.kappa > 0 ? punkt.eps0 / punkt.kappa : o.fazaI.yc;
        const { w, srMax } = szerokoscRysy(rysy, odRozciaganej, (y) => odksztalcenie(punkt, y), kt);
        pola.rysa[i] = w;
        pola.rozstawRys[i] = srMax / ROZSTAW_MAX_DO_SREDNIEGO;
      }

      function naprezenieKrawedzi(eps: number): number {
        if (betonRozciagany) return o.Ec * eps;
        return eps < 0 ? -beton.s(-eps) : 0;
      }
    }
    if (zakres !== 'przekroje') {
      // W próbie momenty są już zgodne z prawem przekrojów, więc krzywizna pasuje do podpór.
      pola.ugiecie = kappaRysy ? calkujKrzywizne(model, pola.krzywizna, 1, 'pion', sily.podatne) : (ugiecie ??= przygotujUgiecie(model))(sily.M, { krzywizna: pola.krzywizna, podatnosc: podatnosci }, (i, Mi) => {
        const s = sekcjaStacji[i]!;
        const { o } = strona(s, Mi < 0 ? 'gora' : 'dol');
        const M = Math.abs(Mi) * 1e6;
        const { Mrys, zarysowany } = historiaRys(o, M, historia.map((t) => t[i]!), (st) => strona(s, st).o.Mcr);
        const krzywizna = zgieta(Mi, s, o, Mrys, zarysowany, zarysowany ? o.wRysie(M) : { ...plaszczyznaFazyI(o, M), M }) + wymuszona;
        return { krzywizna, podatnosc };
      }, sily.podatne);
    }
    if (zakres) return pola;
    const s = scinanie ?? stanScinania(doScinania, sily, (i) => nosnoscM[i]!);
    zapiszScinanie(model, pola, s, ukosne);
    return pola;
  };
}

/** Naprężenie w strzemionach i rysy ukośne w każdej stacji. */
export function zapiszScinanie(model: Model, pola: PolaStanu, s: StanScinania, ukosne: Uint8Array | undefined): void {
  const { sekcje, sekcjaStacji } = model;
  const strefy = sekcje.map((sekcja) => {
    const pas = (strona: Strona) => ({ d: wysokoscUzyteczna(model, sekcja, strona), As: polePretow(model, sekcja, strona) });
    return { dol: pas('dol'), gora: pas('gora') };
  });
  pola.sigmaStrzemion = s.sigma;
  for (let i = 0; i < sekcjaStacji.length; i++) {
    if (s.zarysowanie[i]! > 1 || ukosne?.[i] === 1) zapiszRyseSkosna(model, pola, s, i, strefy[sekcjaStacji[i]!]![pola.sily.M[i]! < 0 ? 'gora' : 'dol']);
  }
}

/** Szerokość to odkształcenie główne razy rozstaw: Bentz, Vecchio, Collins 2006, wzory (7) i (9). Bez strzemion oba kierunki rozciągają się podobnie. */
function zapiszRyseSkosna(model: Model, pola: PolaStanu, s: StanScinania, i: number, { d, As }: { d: number; As: number }): void {
  const { M, V, bok } = pola.sily;
  const { h } = model.geometria;
  if (pola.zarysowany[i] === 0) pola.zarysowany[i] = 2;
  // Bez nośności na skręcanie oba składniki są nieskończone i rysa jest w całości spiralna.
  const odT = s.odSkrecania[i] === Infinity ? 1 : s.zarysowanie[i]! > 0 ? s.odSkrecania[i]! / s.zarysowanie[i]! : 0;
  const rozstaw = (1 - odT) * ROZSTAW_UKOSNYCH * (d || h) + odT * ROZSTAW_SPIRALNYCH * h;
  const wPoprzek = (s.sigma[i]! || 0) / model.stal.Es;
  const Vi = bok ? Math.hypot(V[i]!, bok.V[i]!) : Math.abs(V[i]!);
  const odSil = d > 0 ? ((Math.abs(M[i]!) * 1e3) / (0.9 * d) + Vi) / (2 * model.stal.Es * As) * 1e3 : 0;
  const wzdluz = Math.max(odSil, odT * wPoprzek);
  pola.rozstawRysSkosnych[i] = rozstaw;
  pola.rysaSkosna[i] = rozstaw * (wzdluz + (wPoprzek || wzdluz));
}
