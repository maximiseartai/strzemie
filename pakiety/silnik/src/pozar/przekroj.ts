/**
 * Przekrój w ogniu: temperatury prętów i strzemion oraz beton, który jeszcze nośnie pracuje.
 * Wszystko tutaj zależy od przekroju, prętów i ognia, a nie od obciążenia.
 */
import type { Model, Sekcja } from '../model.ts';
import { zakresSrodnika, type Geometria } from '../przekroj/geometria.ts';
import type { Strona } from '../sgn/index.ts';
import type { Tablica } from '../wyniki.ts';
import { czyNaZimno, krzywaBetonu, krzyweStali, KS_STRZEMION, odczytaj, type Krzywa, type KrzyweStali } from './materialy.ts';
import { poleTemperatury, przebiegTemperatury, type PoleTemperatury } from './pole.ts';
import type { UstawieniaPozaru } from './ustawienia.ts';

export type Pret = Sekcja['prety'][number];

/** Temperatura stali i część wytrzymałości, która jej została, w każdej klatce. */
export interface PrzebiegStali {
  /** °C. */
  T: Tablica;
  /** Od 0 do 1. */
  reszta: Tablica;
}

export interface PrzekrojWOgniu {
  model: Model;
  ustawienia: UstawieniaPozaru;
  pole: PoleTemperatury;
  krzywaBetonu: Krzywa;
  krzyweStali: KrzyweStali;
  pret(p: Pick<Pret, 'y' | 'z'>): PrzebiegStali;
}

export function przekrojWOgniu(model: Model, ustawienia: UstawieniaPozaru): PrzekrojWOgniu {
  const pole = poleTemperatury(model.geometria, ustawienia);
  const krzywe = krzyweStali(czyNaZimno(model.stal, ustawienia));
  const policzone = new Map<string, PrzebiegStali>();
  return {
    model, ustawienia, pole, krzyweStali: krzywe, krzywaBetonu: krzywaBetonu(model.beton, ustawienia.kruszywo),
    pret({ y, z }) {
      const klucz = `${y}/${z}`;
      let p = policzone.get(klucz);
      if (!p) policzone.set(klucz, (p = przebiegStali(pole, z, y, krzywe.sy)));
      return p;
    },
  };
}

function przebiegStali(pole: PoleTemperatury, z: number, y: number, krzywa: Krzywa): PrzebiegStali {
  const T = przebiegTemperatury(pole, z, y);
  return { T, reszta: T.map((t) => odczytaj(krzywa, t)) };
}

// --- Strzemiona ---

export interface RamieStrzemienia extends PrzebiegStali {
  /** Położenie w poprzek belki, mm. */
  z: number;
}

/** Wszystkie ramiona strzemion sekcji na wysokości `y`, w kolejności od lewej. W skrzynce każda ścianka ma własne. */
export function ramionaStrzemion({ model, pole }: PrzekrojWOgniu, { srednica, ramiona }: { srednica: number; ramiona: number }, y: number): RamieStrzemienia[] {
  const { h, srodniki } = model.geometria;
  const odBoku = model.projekt.zbrojenie.otulina + srednica / 2;
  return srodniki.flatMap((s) => {
    const { od, do: dokad } = zakresSrodnika(s, h, y, odBoku);
    return Array.from({ length: ramiona }, (_, i) => {
      const z = od + ((dokad - od) * i) / (ramiona - 1);
      return { z, ...przebiegStali(pole, z, y, KS_STRZEMION) };
    });
  });
}

// --- Beton ---

/** Beton zsumowany od spodu do każdej linii siatki, w każdej klatce: `[klatka·y.length + j]`. */
export interface SumaBetonu {
  /** Pole, w którym każda komórka liczy się tyle, ile zostało z jej wytrzymałości, mm². */
  A: Tablica;
  /** Moment statyczny tego pola względem spodu, mm³. */
  S: Tablica;
}

/**
 * @param waga ile liczy się beton o danej temperaturze, od 0 do 1
 * @param dziel na ile części dzielić bok komórki. Ostra granica (izoterma) potrzebuje drobniejszego podziału niż łagodna krzywa.
 * @param tylko gdy podane, liczy jedną klatkę, a resztę zostawia zerową
 */
export function zsumujBeton({ z, y, czasy, T, szerokosci }: PoleTemperatury, waga: (T: number) => number, dziel = 1, tylko?: number): SumaBetonu {
  const [nz, ny] = [z.length, y.length];
  const A = new Float64Array(czasy.length * ny);
  const S = new Float64Array(czasy.length * ny);
  for (let klatka = tylko ?? 0; klatka < (tylko === undefined ? czasy.length : tylko + 1); klatka++) {
    for (let j = 0; j < ny - 1; j++) {
      const w = klatka * ny + j;
      const dy = (y[j + 1]! - y[j]!) / dziel;
      A[w + 1] = A[w]!;
      S[w + 1] = S[w]!;
      for (let q = 0; q < dziel; q++) {
        const b = (q + 0.5) / dziel;
        let szerokosc = 0;
        for (let i = 0; i < nz - 1; i++) {
          const s = szerokosci[j * (nz - 1) + i]!;
          if (s === 0) continue;
          const a = (klatka * ny + j) * nz + i;
          const lewa = T[a]! + b * (T[a + nz]! - T[a]!);
          const prawa = T[a + 1]! + b * (T[a + nz + 1]! - T[a + 1]!);
          for (let p = 0; p < dziel; p++) szerokosc += (s / dziel) * waga(lewa + ((p + 0.5) / dziel) * (prawa - lewa));
        }
        A[w + 1]! += szerokosc * dy;
        S[w + 1]! += szerokosc * dy * (y[j]! + (q + 0.5) * dy);
      }
    }
  }
  return { A, S };
}

const sumy = new WeakMap<PoleTemperatury, Map<Krzywa, SumaBetonu>>();

/** Beton ważony krzywą k_c(θ), zapamiętany razem z polem. */
export function betonWOgniu({ pole, krzywaBetonu: k }: PrzekrojWOgniu): SumaBetonu {
  let dlaPola = sumy.get(pole);
  if (!dlaPola) sumy.set(pole, (dlaPola = new Map()));
  let suma = dlaPola.get(k);
  if (!suma) dlaPola.set(k, (suma = zsumujBeton(pole, (T) => odczytaj(k, T))));
  return suma;
}

/** Granica, przy której metoda izotermy odrzuca beton, 4.2.3 i załącznik B.1. */
export const IZOTERMA = 500;

export interface PrzekrojZredukowany {
  /** Szerokość środnika chłodniejsza niż 500°C, mm. W skrzynce suma obu ścianek. */
  b: number;
  /** Ile milimetrów betonu odpada od spodu i od góry. */
  dol: number;
  gora: number;
}

/** Środek wysokości środnika. W prostokącie i trapezie to połowa wysokości belki. */
export function srodekSrodnika({ pasma, srodniki, h }: Geometria): number {
  const srodnika = srodniki.reduce((suma, s) => suma + (s.bDol + s.bGora) / 2, 0);
  if (pasma.find((p) => h / 2 >= p.y0 && h / 2 <= p.y1)!.b <= 1.5 * srodnika) return h / 2;
  const najwezsze = pasma.reduce((a, p) => (p.b < a.b ? p : a));
  return (najwezsze.y0 + najwezsze.y1) / 2;
}

/** Przekrój wewnątrz izotermy 500°C w każdej klatce. Do ścinania i skręcania, załącznik D. */
export function przekrojeZredukowane({ model, pole }: PrzekrojWOgniu): PrzekrojZredukowany[] {
  const { bw, h } = model.geometria;
  const yBoku = srodekSrodnika(model.geometria);
  const { z, y, czasy, T, szerokosci } = pole;
  const nz = z.length;
  const wiersz = y.findLastIndex((v, j) => j < y.length - 1 && v <= yBoku);
  const u = (yBoku - y[wiersz]!) / (y[wiersz + 1]! - y[wiersz]!);
  const zOsi = pole.symetryczne ? 0 : z.findLastIndex((v, i) => i < nz - 1 && v <= 0);
  return Array.from(czasy, (_, klatka) => {
    const t = (j: number, i: number) => T[(klatka * y.length + j) * nz + i]!;
    let chlodne = 0;
    let cale = 0;
    for (let i = 0; i < nz - 1; i++) {
      const s = szerokosci[wiersz * (nz - 1) + i]!;
      if (s === 0) continue;
      const [a, b] = [i, i + 1].map((k) => (1 - u) * t(wiersz, k) + u * t(wiersz + 1, k)) as [number, number];
      cale += s;
      chlodne += s * (a <= IZOTERMA && b <= IZOTERMA ? 1 : a > IZOTERMA && b > IZOTERMA ? 0 : Math.abs((IZOTERMA - Math.min(a, b)) / (b - a)));
    }
    /** Głębokość izotermy w osi, licząc od krawędzi betonu nośnego. Płyta skrzynki kończy się otworem i wtedy odpada cała. */
    const glebokosc = (od: number, krok: 1 | -1) => {
      for (let j = od; j >= 0 && j < y.length; j += krok) {
        if (Number.isNaN(t(j, zOsi))) return Math.abs(y[j - krok]! - y[od]!);
        if (!(t(j, zOsi) > IZOTERMA)) {
          if (j === od) return 0;
          const [goraca, chlodna] = [t(j - krok, zOsi), t(j, zOsi)];
          return Math.abs(y[j - krok]! - y[od]!) + (Math.abs(y[j]! - y[j - krok]!) * (goraca - IZOTERMA)) / (goraca - chlodna);
        }
      }
      return h;
    };
    return { b: Math.max(0, bw - (cale - chlodne)), dol: glebokosc(y.findIndex((v) => v >= -1e-9), 1), gora: glebokosc(y.findLastIndex((v) => v <= h + 1e-9), -1) };
  });
}

export const czyRozciagany = (h: number, strona: Strona) => (p: { y: number }): boolean => (strona === 'dol' ? p.y < h / 2 : p.y > h / 2);
