/** Pełny obraz jednego przekroju pod zadanym momentem: odkształcenia, naprężenia, siły w prętach i ramię sił. */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import { wysokoscUzyteczna } from '../sgn/wspolne.ts';
import type { StanPrzekroju, StanPreta } from '../wyniki.ts';
import { doUkladuPrzekroju, odpowiedz, plaszczyznaFazyI, prawaMaterialow, type PrawoMaterialu } from './odpowiedz.ts';
import { betonLiniowy, odksztalcenie, sciskanyBeton, type PrawoStali } from './rownowaga.ts';

export type { PrawoMaterialu } from './odpowiedz.ts';

/** Sam skutek zginania. Naprężenia styczne zależą też od V i T, więc dokłada je `przekrojW`. */
export type StanZginania = Omit<StanPrzekroju, 'tau'>;

/** Punkty wykresu po wysokości oprócz krawędzi pasów i osi obojętnej. */
const PODZIAL_WYSOKOSCI = 24;

/**
 * Stan przekroju w rysie, a przed zarysowaniem w dowolnym miejscu. Krzywizna jest tu lokalna, z tego samego rozkładu
 * odkształceń, a nie średnia jak w `PolaStanu`. Pole `x` to środek sekcji.
 *
 * Gdy moment przekracza nośność, równowagi nie ma. Wynik to wtedy ostatni stan, który przekrój przenosi,
 * a jego pole `M` jest mniejsze od zadanego.
 * @param M kNm
 * @param zarysowany gdy pominięte, decyduje sam moment. Rysa z wcześniejszego, większego obciążenia zostaje, więc wtedy trzeba ją podać.
 */
export function stanPrzekroju(model: Model, sekcja: Sekcja, M: number, prawo: PrawoMaterialu, zarysowany?: boolean): StanZginania {
  const { pasma, h } = pracujacy(model, sekcja, M < 0 ? 'gora' : 'dol');
  const o = odpowiedz(model, sekcja, M < 0 ? 'gora' : 'dol', prawo);
  const modul = Math.abs(M) * 1e6;
  const rysa = zarysowany ?? modul > o.Mcr;
  const punkt = rysa ? o.wRysie(modul) : { ...plaszczyznaFazyI(o, modul), M: modul };
  const p = doUkladuPrzekroju(o, punkt);

  const { stal, beton: betonRysy } = prawaMaterialow(model, prawo);
  // Bez prętów stan to chwila tuż przed pęknięciem, kiedy beton jeszcze pracuje na całej wysokości.
  const calyPracuje = !rysa || o.Mu === 0;
  const beton = calyPracuje ? betonLiniowy(o.Ec) : betonRysy;
  const sigmaBetonu = (eps: number) => (eps < 0 ? -beton.s(-eps) : calyPracuje ? o.Ec * eps : 0);

  const yOsi = p.eps0 / p.kappa;
  const osWPrzekroju = yOsi > 0 && yOsi < h ? yOsi : null;
  const wysokosci = new Set(Array.from({ length: PODZIAL_WYSOKOSCI + 1 }, (_, i) => (h * i) / PODZIAL_WYSOKOSCI));
  for (const { y1 } of pasma) wysokosci.add(y1);
  if (osWPrzekroju !== null) wysokosci.add(osWPrzekroju);

  const wypadkowa = p.kappa === 0 ? { F: 0, S: 0 } : sciskanyBeton(o.przekroj.pasma, beton, punkt);
  let sciskanePrety = 0;
  const prety = sekcja.prety.map((pret): StanPreta => {
    const eps = odksztalcenie(p, pret.y);
    const sigma = stal.s(eps);
    if (eps < 0) {
      // Beton nie pracuje tam, gdzie jest pręt.
      const wyparty = beton.s(-eps) * pret.As;
      wypadkowa.F -= wyparty;
      wypadkowa.S -= wyparty * (o.strona === 'dol' ? pret.y : h - pret.y);
      sciskanePrety -= sigma * pret.As;
    }
    return {
      idGrupy: model.projekt.zbrojenie.prety[pret.indeksGrupy]!.id,
      nr: pret.nr, y: pret.y, z: pret.z, srednica: pret.srednica,
      epsilon: eps * 1000, sigma, sila: (sigma * pret.As) / 1000,
      stan: stanPreta(eps, stal, model.stal.fyk / model.stal.Es),
    };
  });
  const yWypadkowej = wypadkowa.F > 0 ? wypadkowa.S / wypadkowa.F : 0;
  const sciskanie = wypadkowa.F + sciskanePrety;
  return {
    x: (sekcja.odX + sekcja.doX) / 2,
    M: (Math.sign(M) * punkt.M) / 1e6,
    zarysowany: rysa,
    yOsi: osWPrzekroju,
    krzywizna: p.kappa * 1000,
    beton: [...wysokosci].sort((a, b) => a - b).map((y) => {
      const eps = odksztalcenie(p, y);
      return { y, epsilon: eps * 1000, sigma: sigmaBetonu(eps) };
    }),
    prety,
    silaBetonu: wypadkowa.F / 1000,
    yBetonu: o.strona === 'dol' ? yWypadkowej : h - yWypadkowej,
    // Siła rozciągająca równa się ściskającej, więc moment to ich para.
    ramie: sciskanie > 0 ? punkt.M / sciskanie : 0,
    d: wysokoscUzyteczna(model, sekcja, o.strona),
  };
}

function stanPreta(eps: number, stal: PrawoStali, epsYk: number): StanPreta['stan'] {
  if (eps > stal.epsGr) return 'zerwany';
  if (Math.abs(eps) >= Math.min(stal.epsY, epsYk)) return 'uplastyczniony';
  return eps < 0 ? 'sciskany' : 'rozciagany';
}
