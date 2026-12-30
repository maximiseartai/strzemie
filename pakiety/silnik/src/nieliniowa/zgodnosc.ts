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
import { podzialZginania, type Odcinek } from '../statyka/uklad.ts';
import { przygotujZgodnosc } from '../statyka/zgodnosc.ts';
import type { SilyWewnetrzne, Tablica } from '../wyniki.ts';

/** Zapisuje krzywiznę średnią (1/m) każdej stacji pod momentami `M` (kNm) i jej pochodną. Krzywizna musi rosnąć z momentem. */
export type PrawoBelki = (M: Tablica, krzywizna: Tablica, pochodna: Tablica) => void;

/** Przęsło razem z numerami niewiadomych momentów na jego końcach, -1 = moment wynika z równowagi. */
interface Przeslo {
  odcinek: Odcinek;
  lewa: number;
  prawa: number;
}

/** Dopuszczalna niezgodność obrotu nad podporą, rad. Mniejsza ginie w zaokrągleniach przy stromym końcu prawa. */
const TOLERANCJA = 1e-9;
const MAKS_ITERACJI = 80;
const MAKS_POLOWIEN = 50;

/** Zwraca funkcję, która z rozwiązania sprężystego robi rozwiązanie zgodne z prawem przekrojów. */
export function przygotujRedystrybucje(model: Model, prawo: PrawoBelki): (sprezyste: Pick<StanSprezysty, 'sily'>) => SilyWewnetrzne {
  const { x } = model;
  const podzial = podzialZginania(model);
  if (!podzial.ok) throw new Error(podzial.blad.opis);
  const { niewiadoma, d: { length: ile } } = przygotujZgodnosc(podzial.wartosc, x, new Float64Array(x.length).fill(1));
  const przesla = podzial.wartosc.odcinki.flatMap((odcinek, k): Przeslo[] => {
    const [lewa, prawa] = [niewiadoma[2 * k]!, niewiadoma[2 * k + 1]!];
    return lewa < 0 && prawa < 0 ? [] : [{ odcinek, lewa, prawa }];
  });
  if (ile === 0) return ({ sily }) => sily;

  // Sztywność, z którą policzono rozwiązanie sprężyste: ono już spełnia zgodność z osiadaniem podpór i temperaturą.
  const EI0 = model.beton.Ecm * model.geometria.I * 1e-9;
  let X: Float64Array = new Float64Array(ile);
  const krzywizna = new Float64Array(x.length);
  const pochodna = new Float64Array(x.length);

  const zPoprawkami = (sprezyste: Tablica, poprawki: Float64Array): Tablica => {
    const M = sprezyste.slice();
    for (const { odcinek: { od, do: do_, dlugosc }, lewa, prawa } of przesla) {
      const XL = lewa < 0 ? 0 : poprawki[lewa]!;
      const XP = prawa < 0 ? 0 : poprawki[prawa]!;
      for (let i = od; i <= do_; i++) M[i]! += XL + ((XP - XL) * (x[i]! - x[od]!)) / dlugosc;
    }
    return M;
  };

  return ({ sily }) => {
    const reszta = new Float64Array(ile);
    const przekatna = new Float64Array(ile);
    const nad = new Float64Array(ile);
    /** Niezgodność obrotów przy poprawkach `proba` i macierz pochodnych. */
    const niezgodnosc = (proba: Float64Array): void => {
      reszta.fill(0);
      przekatna.fill(0);
      nad.fill(0);
      prawo(zPoprawkami(sily.M, proba), krzywizna, pochodna);
      for (const { odcinek: { od, do: do_, dlugosc }, lewa, prawa } of przesla) {
        for (let i = od; i <= do_; i++) {
          const s = (x[i]! - x[od]!) / dlugosc;
          const waga = (x[Math.min(i + 1, do_)]! - x[Math.max(i - 1, od)]!) / 2;
          const r = waga * (krzywizna[i]! - sily.M[i]! / EI0);
          const c = waga * pochodna[i]!;
          if (lewa >= 0) {
            reszta[lewa]! += r * (1 - s);
            przekatna[lewa]! += c * (1 - s) * (1 - s);
          }
          if (prawa >= 0) {
            reszta[prawa]! += r * s;
            przekatna[prawa]! += c * s * s;
            if (lewa >= 0) nad[lewa]! += c * s * (1 - s);
          }
        }
      }
    };

    niezgodnosc(X);
    for (let iteracja = 0; iteracja < MAKS_ITERACJI && Math.hypot(...reszta) > TOLERANCJA; iteracja++) {
      const krok = rozwiazTrojprzekatniowy(przekatna, nad, reszta);
      const start = X;
      /** Niezgodność rzutowana na kierunek kroku. Maleje wzdłuż niego, a w najlepszym punkcie jest zerem. */
      const poKroku = (czesc: number): number => {
        X = start.map((v, j) => v - czesc * krok[j]!);
        niezgodnosc(X);
        return reszta.reduce((s, r, j) => s + r * krok[j]!, 0);
      };
      const poczatkowa = reszta.reduce((s, r, j) => s + r * krok[j]!, 0);
      if (poKroku(1) >= 0) continue;
      // Prawo przekroju jest łamaną, więc pełny krok przeskoczył rozwiązanie. Szukamy najlepszej jego części.
      let [a, b] = [0, 1];
      for (let i = 0; i < MAKS_POLOWIEN; i++) {
        const srodek = (a + b) / 2;
        const g = poKroku(srodek);
        if (Math.abs(g) < 1e-3 * poczatkowa) break;
        if (g > 0) a = srodek;
        else b = srodek;
      }
    }

    const V = sily.V.slice();
    for (const { odcinek: { od, do: do_, dlugosc }, lewa, prawa } of przesla) {
      const przyrost = ((prawa < 0 ? 0 : X[prawa]!) - (lewa < 0 ? 0 : X[lewa]!)) / dlugosc;
      for (let i = od; i <= do_; i++) V[i]! += przyrost;
    }
    return { M: zPoprawkami(sily.M, X), V, T: sily.T };
  };
}

/** Macierz symetryczna: przęsło łączy tylko niewiadome na swoich końcach. */
function rozwiazTrojprzekatniowy(przekatna: Float64Array, nad: Float64Array, prawa: Float64Array): Float64Array {
  const d = przekatna.slice();
  const w = prawa.slice();
  for (let i = 1; i < d.length; i++) {
    const m = nad[i - 1]! / d[i - 1]!;
    d[i]! -= m * nad[i - 1]!;
    w[i]! -= m * w[i - 1]!;
  }
  for (let i = d.length - 1; i >= 0; i--) w[i] = (w[i]! - (i + 1 < d.length ? nad[i]! * w[i + 1]! : 0)) / d[i]!;
  return w;
}
