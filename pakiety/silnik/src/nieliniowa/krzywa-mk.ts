/**
 * Krzywa moment-krzywizna jednego przekroju, sterowana krzywizną, więc pokazuje też to, co dzieje się za szczytem.
 * Nośność wynika z przekroju przez rysę. Beton między rysami zmienia tylko krzywiznę średnią.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Strona } from '../sgn/wspolne.ts';
import { BETA, krzywiznaSrednia } from '../sgu/krzywizna.ts';
import { odpowiedz, plaszczyznaFazyI, type Odpowiedz } from '../sgu/odpowiedz.ts';
import { odksztalcenie, type Plaszczyzna, type PunktRownowagi } from '../sgu/rownowaga.ts';
import type { KrzywaMK, Proba } from '../wyniki.ts';

export type Materialy = Proba['materialy'];

export interface KrzywaPrzekroju extends KrzywaMK {
  /** Po zarysowaniu przekrój niesie mniej niż tuż przed nim (Mu < Mcr), więc pęka i od razu traci nośność. */
  krucha: boolean;
}

/** Punkt po zarysowaniu: stan w rysie i krzywizna średnia, 1/mm. */
export interface PunktKrzywej extends PunktRownowagi {
  srednia: number;
}

const PUNKTY_SPREZYSTE = 16;
const PUNKTY_PLASTYCZNE = 24;
const PUNKTY_ZA_SZCZYTEM = 4;

/**
 * Stany przekroju zarysowanego od pierwszej rysy do wyczerpania odkształceń, z dokładnym punktem płynięcia i szczytem.
 * Przy przekroju kruchym zaczyna się od krzywizny, przy której beton pękł.
 */
export function galazZarysowana(o: Odpowiedz): PunktKrzywej[] {
  const { granica, plyniecie, Mcr, Mu } = o;
  if (!granica) return [];
  const { szczyt, koniec } = granica;
  const poczatek = Mu > Mcr ? o.wRysie(Mcr).kappa : Math.min(plaszczyznaFazyI(o, Mcr).kappa, koniec.kappa);
  const krzywizny = [poczatek];
  // Zagęszczenie w stronę początku odcinka: tam krzywa najszybciej zmienia nachylenie.
  const dodaj = (do_: number, ile: number, wykladnik: number) => {
    const od = krzywizny[krzywizny.length - 1]!;
    if (do_ <= od) return;
    for (let i = 1; i < ile; i++) krzywizny.push(od + (do_ - od) * (i / ile) ** wykladnik);
    krzywizny.push(do_);
  };
  if (plyniecie) dodaj(plyniecie.kappa, PUNKTY_SPREZYSTE, 1);
  dodaj(szczyt.kappa, PUNKTY_PLASTYCZNE, 2);
  dodaj(koniec.kappa, PUNKTY_ZA_SZCZYTEM, 1);
  return krzywizny.map((kappa) => {
    const p = kappa === szczyt.kappa ? szczyt : o.przyKrzywiznie(kappa);
    // Pojedyncza rysa w kruchym przekroju nie ma sąsiadek, między którymi beton mógłby pomagać.
    return { ...p, srednia: Mu > Mcr ? krzywiznaSrednia(o, p, { beta: BETA.krotkotrwale, Mrys: p.M, epsCs: 0 }) : kappa };
  });
}

/**
 * Krzywizna w 1/m, moment w kNm, odkształcenia w promilach (ściskanie betonu ujemne). Wszystkie momenty są dodatnie,
 * także dla rozciąganej góry. `krzywiznaU` to koniec odkształcalności, więc przy gałęzi opadającej leży za szczytem.
 * Gdy beton miażdży się przed płynięciem stali, `My` i `krzywiznaY` są NaN.
 */
export function krzywaMK(model: Model, sekcja: Sekcja, strona: Strona, materialy: Materialy): KrzywaPrzekroju {
  const o = odpowiedz(model, sekcja, strona, { rodzaj: materialy });
  const { h, prety } = o.przekroj;
  const yPreta = prety.reduce((m, p) => Math.min(m, p.y), Infinity);
  const punkt = (p: Plaszczyzna & { M: number }, krzywizna: number) => ({
    krzywizna: krzywizna * 1000,
    M: p.M / 1e6,
    epsilonBetonu: odksztalcenie(p, h) * 1000,
    epsilonStali: prety.length > 0 ? odksztalcenie(p, yPreta) * 1000 : 0,
  });
  const fazaPierwsza = [0, 0.5, 1].map((czesc) => {
    const M = czesc * o.Mcr;
    const p = plaszczyznaFazyI(o, M);
    return punkt({ ...p, M }, p.kappa);
  });
  const galaz = galazZarysowana(o);
  const srednia = (kappa: number) => (galaz.find((p) => p.kappa === kappa)?.srednia ?? NaN) * 1000;
  return {
    punkty: [...fazaPierwsza, ...galaz.map((p) => punkt(p, p.srednia))],
    Mcr: o.Mcr / 1e6,
    My: o.plyniecie ? o.plyniecie.M / 1e6 : NaN,
    Mu: o.Mu / 1e6,
    krzywiznaY: o.plyniecie ? srednia(o.plyniecie.kappa) : NaN,
    krzywiznaU: o.granica ? srednia(o.granica.koniec.kappa) : fazaPierwsza[2]!.krzywizna,
    postac: o.granica?.przyczyna === 'beton' ? 'zmiazdzenie' : 'zerwaniePreta',
    krucha: o.Mu < o.Mcr,
  };
}
