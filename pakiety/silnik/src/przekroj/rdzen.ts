/**
 * Rdzeń przekroju: wszystkie punkty, w których siła podłużna daje w całym przekroju naprężenia jednego znaku.
 *
 * Materiał jest tu liniowy i cały pracuje, jak w fazie I. Siła N w punkcie e, liczonym od środka ciężkości, daje w punkcie r
 * naprężenie σ = (N/A)·(1 + g·r), gdzie g = A·J⁻¹·e, a J to macierz momentów bezwładności. Punktowi odpowiada więc prosta g·r = -1,
 * czyli oś obojętna, i odwrotnie. To biegunowość względem elipsy bezwładności. Prosta wzdłuż boku otoczki wypukłej wyznacza wierzchołek
 * rdzenia, a naroże otoczki jego bok, dlatego rdzeń jest dokładnym wielokątem. Osi głównych nie trzeba szukać, bo J ma też moment dewiacji.
 *
 * Wymiary w mm, osie jak w `geometria.ts`. Naprężenia dodatnie przy rozciąganiu.
 */
import { paryWKolo } from '../krotki.ts';
import type { Geometria, Punkt } from './geometria.ts';
import type { PretWPrzekroju } from './prety.ts';

/** Punkt obrysu. `luk` to promień łuku, gdy punkt leży w jego środku, a nie w narożu, mm. */
export interface PunktObrysu extends Punkt {
  luk?: number;
}

/** Przekrój, który cały pracuje: sam beton albo beton z prętami zamienionymi na beton. */
export interface PrzekrojSprezysty {
  A: number;
  yc: number;
  zc: number;
  /** ∫y² dA, ∫z² dA i ∫y·z dA względem środka ciężkości. */
  I: number;
  Ibok: number;
  D: number;
  /** Otoczka wypukła betonu, przeciwnie do ruchu wskazówek, gdy z rośnie w prawo. Na niej leżą największe i najmniejsze naprężenia. */
  otoczka: readonly PunktObrysu[];
}

/** Pręty, które wchodzą do przekroju sprowadzonego. */
export interface Sprowadzenie {
  prety: readonly Pick<PretWPrzekroju, 'y' | 'z' | 'As'>[];
  /** Ile razy stal jest sztywniejsza od betonu, E_s / E_c. */
  alfaE: number;
}

/** @param sprowadzenie brak = sam beton, tak jak liczy się rdzeń w zadaniach */
export function przekrojSprezysty(g: Pick<Geometria, 'A' | 'yc' | 'zc' | 'I' | 'Ibok' | 'D' | 'obrys'>, sprowadzenie?: Sprowadzenie): PrzekrojSprezysty {
  const otoczka = otoczkaWypukla(g.obrys);
  if (!sprowadzenie) return { A: g.A, yc: g.yc, zc: g.zc, I: g.I, Ibok: g.Ibok, D: g.D, otoczka };
  // Pręt zastępuje beton, więc dokłada tylko nadwyżkę sztywności.
  const dodatki = sprowadzenie.prety.map(({ y, z, As }) => ({ a: (sprowadzenie.alfaE - 1) * As, y: y - g.yc, z: z - g.zc }));
  const suma = (f: (d: (typeof dodatki)[number]) => number) => dodatki.reduce((s, d) => s + d.a * f(d), 0);
  const A = g.A + suma(() => 1);
  const [dy, dz] = [suma((d) => d.y) / A, suma((d) => d.z) / A];
  return {
    A, yc: g.yc + dy, zc: g.zc + dz,
    I: g.I + suma((d) => d.y * d.y) - A * dy * dy,
    Ibok: g.Ibok + suma((d) => d.z * d.z) - A * dz * dz,
    D: g.D + suma((d) => d.y * d.z) - A * dy * dz,
    otoczka,
  };
}

/** Algorytm Andrew. Punkty leżące na boku odpadają, bo dałyby dwa razy ten sam wierzchołek rdzenia. */
export function otoczkaWypukla<P extends Punkt>(punkty: readonly P[]): P[] {
  const p = [...punkty].sort((a, b) => a.z - b.z || a.y - b.y);
  const rozmiar = Math.max(...p.map((q) => Math.abs(q.y)), ...p.map((q) => Math.abs(q.z)));

  const polowa = (lista: readonly P[]): P[] => {
    const h: P[] = [];

    const zawadza = (q: P): boolean => {
      const [a, b] = [h.at(-2), h.at(-1)];

      return a !== undefined && b !== undefined && skret(a, b, q) <= 1e-12 * rozmiar * rozmiar;
    };

    for (const q of lista) {
      while (zawadza(q)) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return [...polowa(p), ...polowa(p.toReversed())];
}

const skret = (a: Punkt, b: Punkt, c: Punkt): number => (b.z - a.z) * (c.y - a.y) - (b.y - a.y) * (c.z - a.z);

export interface WierzcholekRdzenia {
  readonly wierzcholek: Punkt;
  readonly a: PunktObrysu;
  readonly b: PunktObrysu;
}

export function rdzenZBokami({ A, yc, zc, I, Ibok, D, otoczka }: PrzekrojSprezysty): WierzcholekRdzenia[] {
  return paryWKolo(otoczka).map(([a, b]) => {
    // Normalna na zewnątrz i odległość boku od środka ciężkości, obie razy długość boku.
    const [ny, nz] = [a.z - b.z, b.y - a.y];
    const c = ny * (a.y - yc) + nz * (a.z - zc);

    return { a, b, wierzcholek: { y: yc - (I * ny + D * nz) / (A * c), z: zc - (D * ny + Ibok * nz) / (A * c) } };
  });
}

export const rdzenPrzekroju = (p: PrzekrojSprezysty): Punkt[] => rdzenZBokami(p).map(({ wierzcholek }) => wierzcholek);

/** Prosta, na której naprężenie jest zerem. */
export interface OsZerowa {
  /** Punkt osi najbliższy środka ciężkości. */
  punkt: Punkt;
  /** Stopnie od poziomu, dodatnie, gdy oś wznosi się ku dodatniemu z. Od -90 do 90. */
  kat: number;
}

export interface StanOdSily {
  /** Naprężenie w dowolnym punkcie, MPa. */
  sigma(p: Punkt): number;
  /** null = siła działa w środku ciężkości, więc naprężenie jest wszędzie takie samo. */
  os: OsZerowa | null;
  /** W narożach otoczki, w tej samej kolejności. */
  naroza: (Punkt & { sigma: number })[];
  min: number;
  max: number;
}

/**
 * Naprężenia od siły podłużnej w wybranym punkcie.
 * @param N newtony, dodatnia rozciąga
 */
export function stanOdSily({ A, yc, zc, I, Ibok, D, otoczka }: PrzekrojSprezysty, N: number, punkt: Punkt): StanOdSily {
  const [ey, ez] = [punkt.y - yc, punkt.z - zc];
  const wyznacznik = I * Ibok - D * D;
  const gy = (A * (Ibok * ey - D * ez)) / wyznacznik;
  const gz = (A * (I * ez - D * ey)) / wyznacznik;
  const sigma = ({ y, z }: Punkt) => (N / A) * (1 + gy * (y - yc) + gz * (z - zc));
  const naroza = otoczka.map((q) => ({ ...q, sigma: sigma(q) }));
  const g2 = gy * gy + gz * gz;
  // Oś jest prostopadła do g. Jej kierunek obracamy tak, żeby szedł w stronę dodatniego z.
  const zwrot = gy < 0 ? -1 : 1;
  return {
    sigma, naroza,
    os: g2 === 0 ? null : { punkt: { y: yc - gy / g2, z: zc - gz / g2 }, kat: (Math.atan2(-gz * zwrot, gy * zwrot) * 180) / Math.PI },
    min: Math.min(...naroza.map((n) => n.sigma)),
    max: Math.max(...naroza.map((n) => n.sigma)),
  };
}

/**
 * Punkt, w którym sama siła podłużna działa tak samo jak siła razem z momentami. null = nie ma siły, więc nie ma takiego punktu.
 * @param sily N i Nmm, znaki jak w całym silniku: dodatnie N rozciąga, M rozciąga dół, a M w bok stronę dodatniego z
 */
export const punktSily = ({ yc, zc }: Pick<PrzekrojSprezysty, 'yc' | 'zc'>, { N, M, Mbok = 0 }: { N: number; M: number; Mbok?: number }): Punkt | null =>
  (N === 0 ? null : { y: yc - M / N, z: zc + Mbok / N });

/** Czy punkt leży w rdzeniu. Na brzegu też, bo naprężenie jest tam zerem, a nie rozciąganiem. */
export function wRdzeniu(p: PrzekrojSprezysty, punkt: Punkt): boolean {
  return stanOdSily(p, p.A, punkt).min >= -1e-9;
}

/**
 * Najmniejsza siła ściskająca w środku ciężkości, przy której zginany przekrój nigdzie nie jest rozciągany, N. Zmienia ona sam moment
 * w siłę na mimośrodzie, a ta musi trafić w rdzeń.
 * @param M Nmm  @param Mbok Nmm
 */
export function silaBezRozciagania(p: PrzekrojSprezysty, M: number, Mbok = 0): number {
  if (M === 0 && Mbok === 0) return 0;
  // Naprężenia od samych momentów: siła 1 N na mimośrodzie równym momentowi minus ta sama siła w środku ciężkości.
  const odMomentow = stanOdSily(p, -1, { y: p.yc + M, z: p.zc - Mbok });
  return Math.max(0, (odMomentow.max + 1 / p.A) * p.A);
}
