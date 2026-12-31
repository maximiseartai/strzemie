/**
 * Siła poprzeczna i moment zapisane wzorem w każdym przedziale między miejscami, w których coś się zmienia: podporami, przegubami
 * i obciążeniami. Tak jak na kartce: od lewego końca, z reakcji i obciążeń, bez odczytywania czegokolwiek z wykresu.
 *
 * Dotyczy obciążeń jak położone, czyli stanu `teraz`.
 */
import { zaokraglijX, type Model } from '../model.ts';
import { texKrotko } from '../sgn/wspolne.ts';
import type { Reakcja } from '../wyniki.ts';
import { obciazeniaPolozone } from './belka.ts';
import { doMiejsc } from '../zapis.ts';

export interface Przedzial {
  od: number;
  do: number;
  /** Współczynniki przy kolejnych potęgach `t = x - od`: V w kN, M w kNm. */
  V: readonly number[];
  M: readonly number[];
  /** Miejsca w środku przedziału, w których V = 0. */
  zeraV: number[];
  /** Miejsca w środku przedziału, w których moment jest większy albo mniejszy niż po obu stronach. Bez momentu rozłożonego to te same co `zeraV`. */
  ekstrema: { x: number; M: number }[];
}

export const wielomian = (a: readonly number[], t: number): number => a.reduceRight((s, v) => s * t + v, 0);

/** @param reakcje z tego samego stanu, `analiza.reakcje.teraz` */
export function silyWPrzedzialach(model: Model, reakcje: readonly Reakcja[]): Przedzial[] {
  const L = model.x[model.x.length - 1]!;
  const obciazenia = obciazeniaPolozone(model).filter((o) => o.kierunek === 'pion');
  const { podpory, przeguby = [] } = model.projekt.belka;
  const granice = [...new Set([0, L, ...podpory.map((p) => p.x), ...przeguby.map((g) => g.x), ...obciazenia.flatMap((o) => ('x' in o ? [o.x] : [o.x1, o.x2]))].map(zaokraglijX))]
    .sort((a, b) => a - b);
  // Suma wszystkiego, co stoi na lewo od przekroju.
  let [V0, M0] = [0, 0];
  return granice.slice(0, -1).map((od, i): Przedzial => {
    const dokad = granice[i + 1]!;
    for (const r of reakcje) if (zaokraglijX(r.x) === od) [V0, M0] = [V0 + r.R, M0 + r.M];
    let [q, k, m, n] = [0, 0, 0, 0];
    for (const o of obciazenia) {
      if ('x' in o) {
        if (o.x !== od) continue;
        if (o.typ === 'sila') V0 -= o.wartosc;
        else M0 += o.wartosc;
      } else if (o.x1 <= od && o.x2 >= dokad) {
        const nachylenie = (o.q2 - o.q1) / (o.x2 - o.x1);
        const wartosc = o.q1 + nachylenie * (od - o.x1);
        if (o.typ === 'liniowe') [q, k] = [q + wartosc, k + nachylenie];
        else [m, n] = [m + wartosc, n + nachylenie];
      }
    }
    const V = [V0, -q, -k / 2];
    const M = [M0, V0 + m, (n - q) / 2, -k / 6];
    const dl = dokad - od;
    const zeraV = zera(V, dl).map((t) => od + t);
    const ekstrema = zera([V0 + m, n - q, -k / 2], dl).map((t) => ({ x: od + t, M: wielomian(M, t) }));
    [V0, M0] = [wielomian(V, dl), wielomian(M, dl)];
    return { od, do: dokad, V, M, zeraV, ekstrema };
  });
}

/** Miejsca w (0, L), w których a + bt + ct² przechodzi przez zero. Dotknięcie zera bez zmiany znaku też się liczy. */
function zera([a, b, c]: readonly number[], L: number): number[] {
  const skala = Math.max(Math.abs(a!), Math.abs(b!) * L, Math.abs(c!) * L * L);
  if (skala < ZERO) return [];
  const maly = 1e-9 * skala;
  let t: number[];
  if (Math.abs(c!) * L * L < maly) t = Math.abs(b!) * L < maly ? [] : [-a! / b!];
  else {
    const d = b! * b! - 4 * a! * c!;
    if (d < 0) return [];
    // Druga postać wzoru nie odejmuje prawie równych liczb.
    const q = -(b! + (b! < 0 ? -1 : 1) * Math.sqrt(d)) / 2;
    t = q === 0 ? [0] : [q / c!, a! / q];
  }
  // Zero na samym końcu przedziału widać w wartościach na jego brzegach.
  return [...new Set(t)].filter((v) => v > 1e-6 * L && v < (1 - 1e-6) * L).sort((x, y) => x - y);
}

/** Mniejsza siła, kN, to zaokrąglenie. */
const ZERO = 1e-9;

// --- Zapis ---

/** O tyle zapisany wzór może się różnić od dokładnego na końcu przedziału, kN i kNm. To mniej niż połowa ostatniej cyfry na wykresie. */
export const DOKLADNOSC_ZAPISU = 0.02;

/** Wyrazy wzoru: V ma w mianownikach 1, 1 i 2, a M 1, 1, 2 i 6, bo tyle daje całkowanie. */
export const MIANOWNIKI = { V: [1, 1, 2], M: [1, 1, 2, 6] } as const;

/** Z tyloma miejscami trzeba zapisać liczbę przed (x - a)ⁿ, żeby cały wzór dał to samo co wykres. */
function miejscaPotrzebne(sila: 'V' | 'M', n: number, dl: number): number {
  const mianownik = MIANOWNIKI[sila][n];
  return mianownik === undefined ? 0 : Math.min(Math.max(Math.ceil(Math.log10((2 * dl ** n) / (mianownik * DOKLADNOSC_ZAPISU))), 0), 8);
}

/** Liczby stojące we wzorze. Siła i obciążenie wchodzą do obu wzorów, więc w obu mają tyle samo miejsc. */
export function wspolczynniki(p: Przedzial, sila: 'V' | 'M'): number[] {
  const dl = p.do - p.od;
  return p[sila].map((v, n) => {
    const [wV, wM] = sila === 'V' ? [n, n + 1] : [n - 1, n];
    return doMiejsc(v * MIANOWNIKI[sila][n]!, Math.max(miejscaPotrzebne('V', wV, dl), miejscaPotrzebne('M', wM, dl)));
  });
}

/** Prawa strona wzoru, na przykład 62,5 - 12(x - 2). */
export function wzorPrzedzialu(p: Przedzial, sila: 'V' | 'M'): string {
  const x = p.od === 0 ? 'x' : `(x - ${texKrotko(p.od, 3)})`;
  const wyrazy = wspolczynniki(p, sila).flatMap((c, n) => {
    if (c === 0) return [];
    const mianownik = MIANOWNIKI[sila][n]!;
    const liczba = texKrotko(Math.abs(c), 8);
    const wartosc = mianownik === 1 ? liczba : String.raw`\frac{${liczba}}{${mianownik}}`;
    return [{ znak: c < 0 ? '-' : '+', tekst: n === 0 ? wartosc : String.raw`${wartosc} \cdot ${x}${n > 1 ? `^${n}` : ''}` }];
  });
  if (wyrazy.length === 0) return '0';
  return wyrazy.map(({ znak, tekst }, i) => (i === 0 ? (znak === '-' ? `-${tekst}` : tekst) : ` ${znak} ${tekst}`)).join('');
}
