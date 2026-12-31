/**
 * Nośność na zginanie wg 6.1, metoda odkształceń.
 *
 * Przekrój zostaje płaski, beton pracuje tylko na ściskanie wg wykresu paraboliczno-prostokątnego (3.17), a stal wg wykresu
 * z odcinkiem poziomym, więc bez granicy odkształcenia. Wyczerpanie wyznacza zawsze ε_cu2 na krawędzi ściskanej.
 * Każda warstwa prętów ma własne odkształcenie. Pręt ściskany zajmuje miejsce betonu, więc naprężenie betonu w tym miejscu odejmujemy.
 */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import { kawalkiW, type KawalekPreta } from '../przekroj/kawalki.ts';
import type { PretWPrzekroju } from '../przekroj/prety.ts';
import type { Krok } from '../wyniki.ts';
import { fcd, fyd, opiszZwezenie, polePretow, wysokoscUzyteczna, type Strona } from './wspolne.ts';
import { opiszZginanie } from './zginanie-kroki.ts';

/**
 * `stalPlynie`: skrajny pręt osiąga f_yd, zanim beton się zmiażdży, więc belka ostrzega ugięciem i rysami.
 * `przezbrojony`: beton miażdży się pierwszy, nagle.
 * `brakZbrojenia`: po stronie rozciąganej nie ma głównych prętów. Nośność dają wtedy najwyżej pręty boczne i z drugiej strony.
 */
export type PostacWyczerpania = 'stalPlynie' | 'przezbrojony' | 'brakZbrojenia';

export interface NosnoscZginania {
  /** kNm. */
  MRd: number;
  /** Wysokość strefy ściskanej od krawędzi ściskanej, mm. */
  x: number;
  /** Od krawędzi ściskanej do środka ciężkości głównych prętów rozciąganych, mm. */
  d: number;
  /** Ramię sił wewnętrznych: odległość wypadkowej rozciągania od wypadkowej ściskania, mm. */
  z: number;
  /** Odkształcenie krawędzi ściskanej, promile, ujemne. */
  epsBetonu: number;
  /** Odkształcenie najdalszego pręta, promile, dodatnie przy rozciąganiu. */
  epsStali: number;
  postac: PostacWyczerpania;
}

const BRAK: NosnoscZginania = { MRd: 0, x: 0, d: 0, z: 0, epsBetonu: 0, epsStali: 0, postac: 'brakZbrojenia' };

/** Pręty o tym samym położeniu liczone razem. */
interface Warstwa {
  /** Odległość od krawędzi ściskanej, mm. */
  t: number;
  As: number;
  /** Czy pręt wolno liczyć w ściskaniu, 9.2.1.2(3): strzemiona trzymają go co najwyżej co 15 średnic. */
  trzymany: boolean;
}

export function nosnoscZginania(model: Model, sekcja: Sekcja, strona: Strona, slad?: Krok[]): NosnoscZginania {
  const { beton, stal } = model;
  const geometria = pracujacy(model, sekcja, strona);
  const warstwy = zbierzWarstwy(sekcja, strona, geometria.h);
  if (warstwy.length === 0) return BRAK;

  const fc = fcd(model, slad);
  const fy = fyd(model, slad);
  opiszZwezenie(sekcja, strona, slad, model);
  const { epsC2, epsCu2: epsCu, n } = beton;
  const pasy = geometria.pasma.map(({ y0, y1, b }) =>
    (strona === 'dol' ? { t0: geometria.h - y1, t1: geometria.h - y0, b } : { t0: y0, t1: y1, b }));

  const sigmaBetonu = (eps: number) => (eps >= epsC2 ? fc : fc * (1 - (1 - eps / epsC2) ** n));
  /** Naprężenie, które warstwa wnosi do równowagi. Dodatnie = rozciąganie. */
  const sigmaWarstwy = (w: Warstwa, x: number) => {
    const eps = (epsCu * (w.t - x)) / x;
    if (eps >= 0) return Math.min(stal.Es * eps, fy);
    return w.trzymany ? sigmaBetonu(-eps) - Math.min(-stal.Es * eps, fy) : 0;
  };
  // Całki wykresu paraboliczno-prostokątnego od 0 do ε, z siły i z momentu względem osi obojętnej.
  const u = (eps: number) => Math.max(0, 1 - eps / epsC2);
  const G0 = (eps: number) => eps - (epsC2 / (n + 1)) * (1 - u(eps) ** (n + 1));
  const G1 = (eps: number) => {
    const v = u(eps) ** (n + 1);
    return eps ** 2 / 2 - epsC2 ** 2 * ((1 - v) / (n + 1) - (1 - v * u(eps)) / (n + 2));
  };
  const calkaBetonu = (x: number, G: (eps: number) => number) => {
    let suma = 0;
    for (const { t0, t1, b } of pasy) {
      if (t0 < x) suma += b * (G(epsCu * (1 - t0 / x)) - G(epsCu * (1 - Math.min(t1, x) / x)));
    }
    return suma;
  };
  const silaBetonu = (x: number) => fc * (x / epsCu) * calkaBetonu(x, G0);
  const niezrownowazenie = (x: number) => warstwy.reduce((s, w) => s - w.As * sigmaWarstwy(w, x), silaBetonu(x));

  // Przy osi na skrajnym pręcie nic nie jest rozciągane, a przy x → 0 nic nie jest ściskane, więc zero leży pomiędzy.
  const tMax = Math.max(...warstwy.map((w) => w.t));
  const x = znajdzZero(niezrownowazenie, warstwy.reduce((s, w) => s - w.As * fy, 0), tMax);

  const Fc = silaBetonu(x);
  let M = fc * (x / epsCu) ** 2 * calkaBetonu(x, G1);
  let Fs1 = 0;
  let Fs2 = 0;
  for (const w of warstwy) {
    const F = w.As * sigmaWarstwy(w, x);
    M += F * (w.t - x);
    if (F > 0) Fs1 += F;
    else Fs2 -= F;
  }
  const d = wysokoscUzyteczna(model, sekcja, strona);
  const z = M / Fs1;
  const epsStali = (epsCu * (tMax - x)) / x;
  const postac = d === 0 ? 'brakZbrojenia' : epsStali >= fy / stal.Es ? 'stalPlynie' : 'przezbrojony';

  if (slad) {
    opiszZginanie({
      model, sekcja, strona, x, d, z, tMax, epsStali, postac, As: polePretow(model, sekcja, strona), silaBetonu: Fc, silaRozciaganych: Fs1, silaSciskanych: Fs2,
      srodekRozciaganych: srodekSil(warstwy, x, sigmaWarstwy, Fs1), MRd: M / 1e6, trzymany: (pret) => jestTrzymany(sekcja.strzemiona, pret),
    }, slad);
  }

  return { MRd: M / 1e6, x, d, z, epsBetonu: -epsCu * 1e3, epsStali: epsStali * 1e3, postac };
}

/**
 * Jaka część pręta pracuje w miejscu `x`, od 0 do 1. Siła narasta liniowo na długości zakotwienia od końca pręta, 9.2.1.3(3).
 * Koniec pręta na końcu belki i przy przegubie uważamy za zakotwiony, bo tam pręt się odgina, a jego długość sprawdza osobny warunek.
 * @param lbd mm
 */
export function udzialZakotwienia(kawalki: readonly KawalekPreta[], lbd: number, x: number): number {
  const tutaj = kawalkiW(kawalki, x);
  if (tutaj.length === 0) return 0;
  const doKonca = Math.min(...tutaj.map((k) => Math.min(k.lewy === 'wBelce' ? x - k.od : Infinity, k.prawy === 'wBelce' ? k.do - x : Infinity)));
  return Math.min(1, Math.max(0, (doKonca * 1000) / lbd));
}

/** Sekcja, w której każdy pręt ma pole zmniejszone tak jak jego siła. Gdy wszystkie są zakotwione, oddaje tę samą sekcję. */
export function zakotwioneWMiejscu(model: Model, sekcja: Sekcja, lbd: readonly number[], x: number): Sekcja {
  const udzialy = model.kawalki.map((k, i) => udzialZakotwienia(k, lbd[i]!, x));
  if (sekcja.prety.every((p) => udzialy[p.indeksGrupy] === 1)) return sekcja;
  return {
    ...sekcja, zakotwieniaW_m: x,
    prety: sekcja.prety.flatMap((p) => {
      const udzial = udzialy[p.indeksGrupy]!;
      return udzial > 0 ? [{ ...p, As: p.As * udzial }] : [];
    }),
  };
}

const jestTrzymany = (strzemiona: Sekcja['strzemiona'], { srednica }: Pick<PretWPrzekroju, 'srednica'>): boolean => strzemiona !== null && strzemiona.rozstaw <= 15 * srednica;

function zbierzWarstwy({ prety, strzemiona }: Sekcja, strona: Strona, h: number): Warstwa[] {
  const warstwy: Warstwa[] = [];
  for (const p of prety) {
    const t = strona === 'dol' ? h - p.y : p.y;
    const trzymany = jestTrzymany(strzemiona, p);
    const w = warstwy.find((v) => v.t === t && v.trzymany === trzymany);
    if (w) w.As += p.As;
    else warstwy.push({ t, As: p.As, trzymany });
  }
  return warstwy;
}

/** Metoda siecznych z połowieniem wagi (Illinois). `f` rośnie, f(0) = `f0` < 0, f(b) > 0. */
function znajdzZero(f: (x: number) => number, f0: number, b: number): number {
  let a = 0;
  let fa = f0;
  let fb = f(b);
  let strona = 0;
  const tolerancja = -f0 * 1e-12;
  for (let i = 0; i < 100; i++) {
    const c = (a * fb - b * fa) / (fb - fa);
    const fx = f(c);
    if (Math.abs(fx) <= tolerancja || b - a < 1e-11 * b) return c;
    if (fx < 0) {
      a = c;
      fa = fx;
      if (strona === -1) fb /= 2;
      strona = -1;
    } else {
      b = c;
      fb = fx;
      if (strona === 1) fa /= 2;
      strona = 1;
    }
  }
  return (a + b) / 2;
}

const srodekSil = (warstwy: Warstwa[], x: number, sigma: (w: Warstwa, x: number) => number, Fs1: number): number =>
  warstwy.reduce((s, w) => s + Math.max(0, w.As * sigma(w, x)) * w.t, 0) / Fs1;
