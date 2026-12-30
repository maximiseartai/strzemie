/**
 * Rozkład momentów w belce, której przekroje pękają i płyną. Niewiadome to poprawki momentów nad podporami pośrednimi
 * i w utwierdzeniach. Zgodność odkształceń zmusza je do takich wartości, przy których belka pasuje do podpór,
 * więc przekrój, który płynie, sam oddaje kolejne przyrosty momentu sąsiadom.
 *
 * To ten sam warunek, do którego dąży iteracja sztywności siecznej, ale rozwiązany metodą Newtona. Sztywność sieczna zbiega się
 * tym wolniej, im bardziej płaskie jest prawo przekroju, a przy przegubie plastycznym jest ono prawie poziome.
 */
import type { Model } from '../model.ts';
import type { StanSprezysty } from '../statyka/belka.ts';
import { podzialZginania } from '../statyka/uklad.ts';
import { przygotujZgodnosc } from '../statyka/zgodnosc.ts';
import type { SilyWewnetrzne, Tablica } from '../wyniki.ts';

/** Krzywizna średnia stacji, 1/m, i jej zależność od momentów. */
export interface Krzywizny {
  krzywizna: Tablica;
  /** Pochodna względem momentu w tej samej stacji. */
  pochodna: Tablica;
  /** Płynięcie prętów dolnych i górnych, które rozlało się na tę stację. */
  dol: Plyniecie;
  gora: Plyniecie;
}

export interface Plyniecie {
  /** Dodatkowa krzywizna, bez znaku. */
  krzywizna: Tablica;
  /** Stacja, z której się rozlała, i pochodna względem momentu w niej. */
  skad: Uint16Array;
  pochodna: Tablica;
}

const nowePlyniecie = (n: number): Plyniecie => ({ krzywizna: new Float64Array(n), skad: new Uint16Array(n), pochodna: new Float64Array(n) });
export const noweKrzywizny = (n: number): Krzywizny =>
  ({ krzywizna: new Float64Array(n), pochodna: new Float64Array(n), dol: nowePlyniecie(n), gora: nowePlyniecie(n) });

/** Zapisuje krzywizny belki pod momentami `M` (kNm). Krzywizna musi rosnąć z momentem. */
export type PrawoBelki = (M: Tablica, wynik: Krzywizny) => void;

/** Dopuszczalna niezgodność obrotu nad podporą, rad. Mniejsza ginie w zaokrągleniach przy stromym końcu prawa. */
const TOLERANCJA = 1e-9;
const MAKS_ITERACJI = 60;
/** Po tylu krokach bez poprawy zostajemy przy najlepszym rozwiązaniu: resztę niezgodności dają zaokrąglenia. */
const CIERPLIWOSC = 6;
const MAKS_PROB_KROKU = 20;

/** Zwraca funkcję, która z rozwiązania sprężystego robi rozwiązanie zgodne z prawem przekrojów. */
export function przygotujRedystrybucje(model: Model, prawo: PrawoBelki): (sprezyste: Pick<StanSprezysty, 'sily'>) => SilyWewnetrzne {
  const { x } = model;
  const n = x.length;
  const podzial = podzialZginania(model);
  if (!podzial.ok) throw new Error(podzial.blad.opis);
  const { niewiadoma, d: { length: ile } } = przygotujZgodnosc(podzial.wartosc, x, new Float64Array(n).fill(1));
  if (ile === 0) return ({ sily }) => sily;

  // Poprawka momentu w stacji `i` to udzialL·X[lewa] + udzialP·X[prawa], liniowo między końcami przęsła.
  const lewa = new Int16Array(n).fill(-1);
  const prawa = new Int16Array(n).fill(-1);
  const udzialL = new Float64Array(n);
  const udzialP = new Float64Array(n);
  const waga = new Float64Array(n);
  const przesla: { od: number; do: number; dlugosc: number }[] = [];
  podzial.wartosc.odcinki.forEach((o, k) => {
    const [l, p] = [niewiadoma[2 * k]!, niewiadoma[2 * k + 1]!];
    if (l < 0 && p < 0) return;
    przesla.push(o);
    for (let i = o.od; i <= o.do; i++) {
      const s = (x[i]! - x[o.od]!) / o.dlugosc;
      lewa[i] = l;
      prawa[i] = p;
      udzialL[i] = l < 0 ? 0 : 1 - s;
      udzialP[i] = p < 0 ? 0 : s;
      waga[i] = (x[Math.min(i + 1, o.do)]! - x[Math.max(i - 1, o.od)]!) / 2;
    }
  });

  // Sztywność, z którą policzono rozwiązanie sprężyste: ono już spełnia zgodność z osiadaniem podpór i temperaturą.
  const EI0 = model.beton.Ecm * model.geometria.I * 1e-9;
  let X: Float64Array = new Float64Array(ile);
  const stan = noweKrzywizny(n);
  const { krzywizna, pochodna, dol, gora } = stan;

  const zPoprawkami = (sprezyste: Tablica, poprawki: Float64Array): Tablica =>
    sprezyste.map((M, i) => M + udzialL[i]! * (poprawki[lewa[i]!] ?? 0) + udzialP[i]! * (poprawki[prawa[i]!] ?? 0));

  return ({ sily }) => {
    const reszta = new Float64Array(ile);
    /** Niezgodność obrotów przy poprawkach `proba`. */
    const niezgodnosc = (proba: Float64Array): void => {
      reszta.fill(0);
      prawo(zPoprawkami(sily.M, proba), stan);
      for (let i = 0; i < n; i++) {
        const r = waga[i]! * (krzywizna[i]! - sily.M[i]! / EI0);
        if (lewa[i]! >= 0) reszta[lewa[i]!]! += r * udzialL[i]!;
        if (prawa[i]! >= 0) reszta[prawa[i]!]! += r * udzialP[i]!;
      }
    };
    /** Pochodne niezgodności w ostatnio policzonym stanie, wierszami. */
    const macierz = (): Float64Array => {
      const K = new Float64Array(ile * ile);
      const dodaj = (wiersz: number, stacja: number, c: number): void => {
        if (lewa[stacja]! >= 0) K[wiersz * ile + lewa[stacja]!]! += c * udzialL[stacja]!;
        if (prawa[stacja]! >= 0) K[wiersz * ile + prawa[stacja]!]! += c * udzialP[stacja]!;
      };
      for (let i = 0; i < n; i++) {
        for (const [wiersz, udzial] of [[lewa[i]!, udzialL[i]!], [prawa[i]!, udzialP[i]!]] as const) {
          if (wiersz < 0) continue;
          dodaj(wiersz, i, waga[i]! * udzial * pochodna[i]!);
          for (const { pochodna: plynie, skad } of [dol, gora]) {
            if (plynie[i]! > 0) dodaj(wiersz, skad[i]!, waga[i]! * udzial * plynie[i]!);
          }
        }
      }
      return K;
    };

    niezgodnosc(X);
    let najlepsze = { X, norma: Math.hypot(...reszta), iteracja: 0 };
    for (let iteracja = 1; iteracja <= MAKS_ITERACJI && najlepsze.norma > TOLERANCJA && iteracja - najlepsze.iteracja <= CIERPLIWOSC; iteracja++) {
      const krok = rozwiazUklad(macierz(), reszta);
      const start = X;
      /** Niezgodność rzutowana na kierunek kroku. Maleje wzdłuż niego, a w najlepszym punkcie jest zerem. */
      const poKroku = (czesc: number): number => {
        X = start.map((v, j) => v - czesc * krok[j]!);
        niezgodnosc(X);
        return reszta.reduce((s, r, j) => s + r * krok[j]!, 0);
      };
      const poczatkowa = reszta.reduce((s, r, j) => s + r * krok[j]!, 0);
      const pelny = poKroku(1);
      // Prawo przekroju jest łamaną, więc pełny krok bywa za długi. Wtedy szukamy lepszej jego części metodą Illinois.
      let [a, ga, b, gb] = [0, poczatkowa, 1, pelny];
      for (let i = 0; i < MAKS_PROB_KROKU && ga * gb < 0 && Math.abs(pelny) > 0.5 * Math.abs(poczatkowa); i++) {
        const c = (a * gb - b * ga) / (gb - ga);
        const g = poKroku(c);
        if (Math.abs(g) < 0.1 * Math.abs(poczatkowa)) break;
        if (g * gb > 0) {
          [b, gb] = [c, g];
          ga /= 2;
        } else {
          [a, ga] = [c, g];
          gb /= 2;
        }
      }
      const norma = Math.hypot(...reszta);
      if (norma < 0.9 * najlepsze.norma) najlepsze = { X, norma, iteracja };
      else if (norma < najlepsze.norma) najlepsze = { ...najlepsze, X, norma };
    }
    X = najlepsze.X;

    const V = sily.V.slice();
    for (const { od, do: do_, dlugosc } of przesla) {
      const przyrost = ((X[prawa[od]!] ?? 0) - (X[lewa[od]!] ?? 0)) / dlugosc;
      for (let i = od; i <= do_; i++) V[i]! += przyrost;
    }
    return { M: zPoprawkami(sily.M, X), V, T: sily.T };
  };
}

/** Eliminacja Gaussa z wyborem wiersza. Niewiadomych jest najwyżej tyle, ile podpór. */
function rozwiazUklad(K: Float64Array, prawa: Float64Array): Float64Array {
  const n = prawa.length;
  const w = prawa.slice();
  for (let k = 0; k < n; k++) {
    let naj = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(K[i * n + k]!) > Math.abs(K[naj * n + k]!)) naj = i;
    if (naj !== k) {
      for (let j = k; j < n; j++) [K[k * n + j], K[naj * n + j]] = [K[naj * n + j]!, K[k * n + j]!];
      [w[k], w[naj]] = [w[naj]!, w[k]!];
    }
    for (let i = k + 1; i < n; i++) {
      const m = K[i * n + k]! / K[k * n + k]!;
      if (m === 0) continue;
      for (let j = k; j < n; j++) K[i * n + j]! -= m * K[k * n + j]!;
      w[i]! -= m * w[k]!;
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) w[i]! -= K[i * n + j]! * w[j]!;
    w[i]! /= K[i * n + i]!;
  }
  return w;
}
