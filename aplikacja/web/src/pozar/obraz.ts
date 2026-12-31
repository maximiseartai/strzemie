/**
 * Pole temperatury z silnika jako obraz o stałej liczbie punktów. Rysunek przekroju i karta graficzna biorą ten sam,
 * więc na panelu i na bryle zawsze jest to samo. Czysta matematyka, bez przeglądarki.
 */
import { KROK_KLATKI, klatkaPola, type Geometria, type PoleTemperatury, type Tablica } from '@strzemie/silnik';
import { element, wymagane } from '@strzemie/silnik/krotki';

/** Punktów w wierszu i w kolumnie. Skrajne leżą dokładnie na krawędziach przekroju. */
export const PUNKTY = 128;
/** Zakres kolorów, °C. Stały, żeby dało się porównać dwie chwile i dwie belki. */
export const ZAKRES = { od: 20, do: 1200 } as const;

export interface ObrazTemperatury {
  /** Krawędzie obrazu, mm. */
  z: readonly [number, number];
  y: readonly [number, number];
  /** Wpisuje temperatury z danej minuty, °C, wiersz po wierszu od spodu, w wierszu od najmniejszego z. */
  wpisz: (minuta: number, cel: Float32Array) => void;
}

/** Dla każdego punktu obrazu numer linii siatki po jego lewej i odległość od niej, od 0 do 1. */
function rzutNaSiatke(linie: Tablica, od: number, dokad: number, symetrycznie: boolean): { nr: Uint16Array; u: Float32Array } {
  const nr = new Uint16Array(PUNKTY);
  const u = new Float32Array(PUNKTY);
  for (let i = 0; i < PUNKTY; i++) {
    const v = od + ((dokad - od) * i) / (PUNKTY - 1);
    const w = symetrycznie ? Math.abs(v) : v;
    let k = 0;
    while (k < linie.length - 2 && wymagane(linie[k + 1], 'linia') < w) k++;
    nr[i] = k;
    u[i] = Math.min(Math.max((w - wymagane(linie[k], 'linia')) / (wymagane(linie[k + 1], 'linia') - wymagane(linie[k], 'linia')), 0), 1);
  }
  return { nr, u };
}

export function obrazTemperatury({ szerokoscCalkowita: { od, do: dokad }, h }: Geometria, pole: PoleTemperatury): ObrazTemperatury {
  const [nz, ny] = [pole.z.length, pole.y.length];
  const wPoprzek = rzutNaSiatke(pole.z, od, dokad, pole.symetryczne);
  const wGore = rzutNaSiatke(pole.y, 0, h, false);
  const najblizszy = uzupelnij(pole);
  return {
    z: [od, dokad], y: [0, h],
    wpisz(minuta, cel) {
      const k = Math.min(Math.floor(minuta / KROK_KLATKI), pole.czasy.length - 2);
      const t = minuta / KROK_KLATKI - k;
      const [a, b] = [klatkaPola(pole, k), klatkaPola(pole, k + 1)];
      const wezel = new Float32Array(nz * ny);
      for (let w = 0; w < wezel.length; w++) {
        const q = wymagane(najblizszy[w], 'najbliższy punkt');
        wezel[w] = wymagane(a[q], 'wartość') + t * (wymagane(b[q], 'wartość') - wymagane(a[q], 'wartość'));
      }
      for (let j = 0; j < PUNKTY; j++) {
        const dol = wymagane(wGore.nr[j], 'numer') * nz;
        const v = wymagane(wGore.u[j], 'wartość');
        for (let i = 0; i < PUNKTY; i++) {
          const w = dol + wymagane(wPoprzek.nr[i], 'numer');
          const u = wymagane(wPoprzek.u[i], 'wartość');
          cel[j * PUNKTY + i] = (1 - v) * ((1 - u) * wymagane(wezel[w], 'węzeł') + u * wymagane(wezel[w + 1], 'węzeł')) + v * ((1 - u) * wymagane(wezel[w + nz], 'węzeł') + u * wymagane(wezel[w + nz + 1], 'węzeł'));
        }
      }
    },
  };
}

/** Poza betonem silnik nie podaje temperatury. Pochyły bok ma w siatce schodki, więc te miejsca dostają numer najbliższego punktu z betonem. */
function uzupelnij({ z, y, T }: PoleTemperatury): Uint32Array {
  const nz = z.length;
  const wynik = Uint32Array.from({ length: nz * y.length }, (_, w) => w);
  const beton = [...wynik].filter((w) => !Number.isNaN(element(T, w)));
  for (const w of wynik) {
    if (!Number.isNaN(element(T, w))) continue;
    let naj = Infinity;
    for (const q of beton) {
      const d = (wymagane(z[w % nz], 'niewiadoma') - wymagane(z[q % nz], 'niewiadoma')) ** 2 + (wymagane(y[Math.floor(w / nz)], 'rzędna') - wymagane(y[Math.floor(q / nz)], 'rzędna')) ** 2;
      if (d < naj) [naj, wynik[w]] = [d, q];
    }
  }
  return wynik;
}

/** Odcinki linii stałej temperatury, w punktach obrazu: x1, y1, x2, y2 po kolei. */
export function izoterma(obraz: Float32Array, T: number): number[] {
  const odcinki: number[] = [];
  const w = (i: number, j: number) => wymagane(obraz[j * PUNKTY + i], 'obraz');
  for (let j = 0; j < PUNKTY - 1; j++) {
    for (let i = 0; i < PUNKTY - 1; i++) {
      const naroza = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
      const przeciecia = naroza.flatMap(([x1, y1], k) => {
        const [x2, y2] = wymagane(naroza[(k + 1) % 4], 'naroże');
        const [a, b] = [w(x1, y1), w(x2, y2)];
        if (a > T === b > T) return [];
        const u = (T - a) / (b - a);
        return [x1 + u * (x2 - x1), y1 + u * (y2 - y1)];
      });
      odcinki.push(...przeciecia);
    }
  }
  return odcinki;
}

// ---------------------------------------------------------------- kolory

const liniowo = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const nieliniowo = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

type Trojka = readonly [number, number, number];

function naOklab(hex: string): Trojka {
  const [r, g, b] = [1, 3, 5].map((i) => liniowo(Number.parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function zOklab([L, a, b]: Trojka): Trojka {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ].map((v) => Math.round(255 * nieliniowo(Math.min(Math.max(v, 0), 1)))) as unknown as Trojka;
}

const STOPNI = 256;

/** Rampa z trzech kolorów jako tabela RGB, mieszana tak samo jak w shaderze i w legendzie. */
export function tablicaKolorow(kolory: readonly [string, string, string]): Uint8Array {
  const k = kolory.map(naOklab);
  const wynik = new Uint8Array(STOPNI * 3);
  for (let i = 0; i < STOPNI; i++) {
    const u = (2 * i) / (STOPNI - 1);
    const [a, b] = u < 1 ? [wymagane(k[0], 'wartość'), wymagane(k[1], 'wartość')] : [wymagane(k[1], 'wartość'), wymagane(k[2], 'wartość')];
    const t = u < 1 ? u : u - 1;
    wynik.set(zOklab([0, 1, 2].map((q) => wymagane(a[q], 'wartość') + t * (wymagane(b[q], 'wartość') - wymagane(a[q], 'wartość'))) as unknown as Trojka), 3 * i);
  }
  return wynik;
}

/** Zapisuje temperatury jako piksele RGBA. Obraz na ekranie zaczyna się od góry, a pole od spodu. */
export function pokoloruj(obraz: Float32Array, kolory: Uint8Array, piksele: Uint8ClampedArray): void {
  const skala = (STOPNI - 1) / (ZAKRES.do - ZAKRES.od);
  for (let j = 0; j < PUNKTY; j++) {
    for (let i = 0; i < PUNKTY; i++) {
      const k = 3 * Math.round(Math.min(Math.max((wymagane(obraz[j * PUNKTY + i], 'obraz') - ZAKRES.od) * skala, 0), STOPNI - 1));
      const p = 4 * ((PUNKTY - 1 - j) * PUNKTY + i);
      piksele[p] = wymagane(kolory[k], 'kolor');
      piksele[p + 1] = wymagane(kolory[k + 1], 'kolor');
      piksele[p + 2] = wymagane(kolory[k + 2], 'kolor');
      piksele[p + 3] = 255;
    }
  }
}
