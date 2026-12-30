/** Zebranie obciążeń ze stropu: warstwy i użytkowanie w kN/m², razy szerokość, daje obciążenia belki w kN/m. */
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import type { Obciazenie, Projekt } from '../schemat.ts';
import { OPIS_UZYTKOWANIA } from './dane.ts';
import type { Strop, Warstwa, ZeStropu } from './schemat.ts';

export * from './dane.ts';
export { UZYTKOWANIA, type Strop, type Uzytkowanie, type Warstwa, type ZeStropu } from './schemat.ts';

type Liniowe = Extract<Obciazenie, { rodzaj: 'liniowe' }>;
type Belka = Pick<Projekt['belka'], 'dlugosc' | 'podpory'>;

/** Odcinek belki i szerokość stropu, z której zbiera na jego początku i końcu, m. */
export interface OdcinekStropu {
  x1: number;
  x2: number;
  w1: number;
  w2: number;
}

export interface ZebranyStrop {
  /** Ciężar warstw, kN/m². */
  g: number;
  /** Użytkowe razem ze ściankami, po zmniejszeniu, kN/m². */
  q: number;
  /** Współczynnik zmniejszający z PN-EN 1991-1-1 p. 6.3.1.2(10). 1 = bez zmniejszenia. */
  alfaA: number;
  /** Największa szerokość, z której belka zbiera, m. */
  szerokosc: number;
  /** Największe obciążenie belki, kN/m. */
  stale: number;
  zmienne: number;
}

/** Krótszego odcinka nie przyjmie edycja obciążenia, m. */
const MIN_ODCINEK = 0.05;
/** Powierzchnia odniesienia A₀, m². */
const A0 = 10;

/** kN/m². */
export const ciezarWarstwy = (w: Warstwa): number => ('g' in w ? w.g : (w.grubosc / 1000) * w.ciezar);

/** Przęsła i wsporniki, od lewej. */
function czesciBelki({ dlugosc, podpory }: Belka): { od: number; do: number; przeslo: boolean }[] {
  const osie = podpory.map((p) => p.x).sort((a, b) => a - b);
  const granice = [0, ...osie, dlugosc];
  return granice.slice(1)
    .map((koniec, i) => ({ od: granice[i]!, do: koniec, przeslo: i > 0 && i < osie.length }))
    .filter((c) => c.do - c.od >= MIN_ODCINEK);
}

/**
 * Z jakiej szerokości zbiera belka. Płytę opartą na czterech bokach dzielą linie pod kątem 45° z narożników: na dłuższy bok
 * przypada trapez, na krótszy trójkąt (Concrete Centre, Economic Concrete Frame Elements to Eurocode 2, 8.3.4; IIT Kharagpur, Reinforced Concrete Slabs, lekcja 19).
 * Nad wspornikiem nie wiadomo, na czym płyta się kończy, więc przyjmujemy pełną połowę jej rozpiętości.
 */
export function rozkladStropu({ rozklad: r }: Pick<Strop, 'rozklad'>, belka: Belka): OdcinekStropu[] {
  if (r.rodzaj === 'pasmo') return [{ x1: 0, x2: belka.dlugosc, w1: r.szerokosc, w2: r.szerokosc }];
  const strony = r.obustronnie ? 2 : 1;
  return czesciBelki(belka).flatMap(({ od, do: dokad, przeslo }): OdcinekStropu[] => {
    const L = dokad - od;
    if (!przeslo) {
      const w = (strony * r.szerokosc) / 2;
      return [{ x1: od, x2: dokad, w1: w, w2: w }];
    }
    const trojkat = L - r.szerokosc < MIN_ODCINEK;
    const skos = trojkat ? L / 2 : r.szerokosc / 2;
    const w = strony * skos;
    return [
      { x1: od, x2: od + skos, w1: 0, w2: w },
      ...(trojkat ? [] : [{ x1: od + skos, x2: dokad - skos, w1: w, w2: w }]),
      { x1: dokad - skos, x2: dokad, w1: w, w2: 0 },
    ];
  });
}

/**
 * Współczynnik zmniejszający obciążenie użytkowe dużej powierzchni, wzór (6.1). Tylko dla kategorii A do D.
 * Polski załącznik przyjmuje ten wzór bez zmian (J. Pawlikowski, ITB 2010, p. 5.3).
 */
export function alfaA(uzytkowanie: Strop['uzytkowanie'], powierzchnia: number): number {
  const { dzialanie } = OPIS_UZYTKOWANIA[uzytkowanie];
  const { psi } = TABELA_ODDZIALYWAN[dzialanie];
  if (!psi || !['A', 'B', 'C', 'D'].includes(dzialanie)) return 1;
  const wzor = Math.min((5 / 7) * psi.psi0 + A0 / powierzchnia, 1);
  return dzialanie === 'C' || dzialanie === 'D' ? Math.max(wzor, 0.6) : wzor;
}

/** Powierzchnia stropu nad najkrótszym obciążonym przęsłem, m². Mniejsza powierzchnia to mniejsza redukcja, więc wystarcza dla całej belki. */
export function powierzchniaStropu(strop: Strop, belka: Belka, zakres: { x1: number; x2: number } = { x1: 0, x2: belka.dlugosc }): number {
  const odcinki = rozkladStropu(strop, belka);
  const pola = czesciBelki(belka).map(({ od, do: dokad }) => odcinki.reduce((suma, o) => {
    const [a, b] = [Math.max(o.x1, od, zakres.x1), Math.min(o.x2, dokad, zakres.x2)];
    if (b <= a) return suma;
    const w = (x: number) => o.w1 + ((o.w2 - o.w1) * (x - o.x1)) / (o.x2 - o.x1);
    return suma + ((w(a) + w(b)) / 2) * (b - a);
  }, 0));
  return Math.min(...pola.filter((A) => A > 0));
}

export function zbierzStrop(strop: Strop, belka: Belka, zakres?: { x1: number; x2: number }): ZebranyStrop {
  const g = strop.warstwy.reduce((suma, w) => suma + ciezarWarstwy(w), 0);
  const alfa = strop.redukcja ? alfaA(strop.uzytkowanie, powierzchniaStropu(strop, belka, zakres)) : 1;
  // Punkt 6.3.1.2(10) zmniejsza razem obciążenie z tablicy 6.2 i zastępcze od ścianek z ustępu (8).
  const q = alfa * (strop.q + strop.scianki);
  const szerokosc = Math.max(...rozkladStropu(strop, belka).flatMap((o) => [o.w1, o.w2]));
  return { g, q, alfaA: alfa, szerokosc, stale: g * szerokosc, zmienne: q * szerokosc };
}

/**
 * Obciążenia belki z jednego stropu: stałe i zmienne, a przy płycie na czterech bokach po kilka odcinków każde.
 * `dotychczasowe` to jego poprzednie obciążenia. Zostają po nich miejsce na belce, mimośród i to, od której strony działają.
 */
export function obciazeniaStropu(strop: Strop, belka: Belka, dotychczasowe: readonly Obciazenie[] = []): Liniowe[] {
  const czesc = (co: ZeStropu['czesc']): Liniowe[] => {
    const stare = dotychczasowe.find((o): o is Liniowe => o.rodzaj === 'liniowe' && o.zeStropu?.czesc === co);
    const zPasma = strop.rozklad.rodzaj === 'pasmo' && stare?.zeStropu?.strop.rozklad.rodzaj === 'pasmo';
    const zakres = zPasma ? { x1: stare.x1, x2: Math.min(stare.x2, belka.dlugosc) } : { x1: 0, x2: belka.dlugosc };
    const { g, q } = zbierzStrop(strop, belka, zakres);
    const naM2 = co === 'stale' ? g : q;
    return rozkladStropu(strop, belka).map((o, i): Liniowe => ({
      id: `${strop.id}-${co === 'stale' ? 'g' : 'q'}${i === 0 ? '' : `-${i + 1}`}`,
      nazwa: `${strop.nazwa.slice(0, 60)}, ${co === 'stale' ? 'stałe' : 'użytkowe'}`,
      dzialanie: co === 'stale' ? 'G' : OPIS_UZYTKOWANIA[strop.uzytkowanie].dzialanie,
      rodzaj: 'liniowe',
      ...(zPasma ? zakres : { x1: o.x1, x2: o.x2 }),
      q1: naM2 * o.w1,
      q2: naM2 * o.w2,
      mimosrod: stare?.mimosrod ?? 0,
      ...(stare?.poziom ? { poziom: stare.poziom } : {}),
      zeStropu: { czesc: co, strop },
    }));
  };
  return [...czesc('stale'), ...czesc('zmienne')];
}

/** Czy obciążenia mają nadal wartości wyliczone ze stropu. Nie mają, gdy ktoś zmienił je wprost, na przykład na rysunku. */
export function zgodneZeStropem(strop: Strop, belka: Belka, obciazenia: readonly Obciazenie[]): boolean {
  const wyliczone = obciazeniaStropu(strop, belka, obciazenia);
  const bliskie = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  return wyliczone.length === obciazenia.length && wyliczone.every((w) => {
    const o = obciazenia.find((v) => v.id === w.id);
    return o?.rodzaj === 'liniowe' && bliskie(o.x1, w.x1) && bliskie(o.x2, w.x2) && bliskie(o.q1, w.q1) && bliskie(o.q2, w.q2);
  });
}
