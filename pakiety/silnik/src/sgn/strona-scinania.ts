/**
 * Strona rozciągana przy ścinaniu. Od niej zależą wysokość użyteczna i pręty, więc i V_Rd. Musi pochodzić z tego samego układu obciążeń co
 * siła poprzeczna: w belce ciągłej największa siła przychodzi często z momentem o innym znaku niż większy moment z obwiedni.
 */
import type { Model } from '../model.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { wyszukiwarka, type Wyszukiwarka } from '../statyka/kombinacje.ts';
import type { Krok, Obwiednia } from '../wyniki.ts';
import { pl, przeciwna, tex, type Strona } from './wspolne.ts';

/** Moment na poziomie zaokrągleń nie robi z drugiej strony strefy rozciąganej. Część największego momentu na belce. */
const PROG = 1e-6;
/** Tyle razy zawężamy wagę momentu. Siła jest wtedy znana z dokładnością dużo lepszą niż 0,1%. */
const KROKI = 24;

export interface WyborStrony {
  strona: Strona;
  /** Jaka część największej siły poprzecznej w stacji działa wtedy, gdy rozciągana jest ta strona. */
  udzial: number;
}

/**
 * Oddaje funkcję, która dla stacji wybiera stronę z większym wykorzystaniem ścinania. null = momentu w tej stacji nie ma, więc rozstrzyga
 * sąsiedztwo.
 */
export function przygotujStrony(model: Model, { Mmin, Mmax, Vmin, Vmax }: Obwiednia, przypadki: () => readonly Przypadek[]):
(i: number, nosnosc: (strona: Strona) => number) => WyborStrony | null {
  let skala = 0;
  for (let i = 0; i < Mmax.length; i++) skala = Math.max(skala, Math.abs(Mmax[i]!), Math.abs(Mmin[i]!));
  let szukaj: { w: Wyszukiwarka; p: readonly Przypadek[]; skutki: Float64Array; mnozniki: Float64Array } | undefined;

  /** M i V w układzie, w którym `znakV·V + waga·M` jest największe. */
  const uklad = (i: number, znakV: 1 | -1, waga: number): { M: number; V: number } => {
    if (!szukaj) {
      const p = przypadki();
      szukaj = { p, w: wyszukiwarka(model, p, 'sgn'), skutki: new Float64Array(p.length), mnozniki: new Float64Array(p.length) };
    }
    const { p, w, skutki, mnozniki } = szukaj;
    for (let k = 0; k < p.length; k++) skutki[k] = znakV * p[k]!.sily.V[i]! + waga * p[k]!.sily.M[i]!;
    w.uklad(skutki, mnozniki);
    let [M, V] = [0, 0];
    for (let k = 0; k < p.length; k++) {
      if (mnozniki[k] === 0) continue;
      M += mnozniki[k]! * p[k]!.sily.M[i]!;
      V += mnozniki[k]! * p[k]!.sily.V[i]!;
    }
    return { M, V };
  };

  /**
   * Największa siła w kierunku `znakV`, gdy moment rozciąga podaną stronę. Zamiast przeglądać wszystkie układy dokładamy momentowi wagę: dla każdej
   * z osobna suma siły i ważonego momentu ogranicza szukaną siłę z góry, a najmniejsza z tych sum jest nią samą.
   * @param dosc poniżej tej siły strona na pewno nie decyduje, więc nie szukamy dokładniej
   */
  const najwiecej = (i: number, znakV: 1 | -1, strona: Strona, dosc: number): number => {
    const znakM = strona === 'dol' ? 1 : -1;
    const bezWagi = uklad(i, znakV, 0);
    if (znakM * bezWagi.M >= 0) return znakV * bezWagi.V;
    let granica = znakV * bezWagi.V;
    let [a, b] = [0, 1];
    const sprawdz = (waga: number): boolean => {
      const { M, V } = uklad(i, znakV, znakM * waga);
      granica = Math.min(granica, znakV * V + waga * znakM * M);
      return znakM * M >= 0;
    };
    // Waga w 1/m: przy dużej liczy się już tylko znak momentu.
    for (let k = 0; k < 20 && !sprawdz(b); k++) [a, b] = [b, 4 * b];
    for (let k = 0; k < KROKI && granica > dosc; k++) {
      const c = (a + b) / 2;
      if (sprawdz(c)) b = c;
      else a = c;
    }
    return granica;
  };

  return (i, nosnosc) => {
    const [dol, gora] = [Mmax[i]! > PROG * skala, -Mmin[i]! > PROG * skala];
    if (!dol && !gora) return null;
    if (dol !== gora) return { strona: dol ? 'dol' : 'gora', udzial: 1 };
    const V = Math.max(Vmax[i]!, -Vmin[i]!);
    if (V <= 0) return null;
    const znakV = Vmax[i]! >= -Vmin[i]! ? 1 : -1;
    const strona: Strona = uklad(i, znakV, 0).M >= 0 ? 'dol' : 'gora';
    const druga = przeciwna(strona);
    const [VRd, VRdDrugiej] = [nosnosc(strona), nosnosc(druga)];
    if (VRdDrugiej >= VRd) return { strona, udzial: 1 };
    // Druga strona jest słabsza, więc decyduje, gdy przy niej też może wystąpić prawie tak duża siła.
    const dosc = VRd > 0 ? (V * VRdDrugiej) / VRd : 0;
    const VDrugiej = Math.min(V, Math.max(najwiecej(i, 1, druga, dosc), najwiecej(i, -1, druga, dosc)));
    return VDrugiej > dosc ? { strona: druga, udzial: VDrugiej / V } : { strona, udzial: 1 };
  };
}

const ROZCIAGANA: Record<Strona, string> = { dol: 'rozciągany jest dół', gora: 'rozciągana jest góra' };

/** Krok śladu, gdy strona nie wynika wprost z większego momentu. */
export function opiszStrone({ strona, udzial }: WyborStrony, d: number, slad: Krok[]): void {
  slad.push({
    symbol: 'd', punkt: '6.2.2(1), 6.2.3(1)', jednostka: 'mm', wynik: d,
    opis: `Moment zmienia w pobliżu znak. W układzie obciążeń, który najbardziej wykorzystuje nośność na ścinanie, ${ROZCIAGANA[strona]} belki, więc liczy się wysokość użyteczna i pręty tej strony.${udzial < 1 ? ` Siła poprzeczna wynosi wtedy ${pl(udzial * 100, 1)}% największej.` : ''}`,
    wzor: 'd', podstawienie: tex(d),
  });
}
