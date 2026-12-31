import { wymagane } from '@strzemie/silnik/krotki';

/** Kolory ze stylów dla kodu, który nie czyta CSS: karty graficznej i plików z rysunkiem. */

const policzone = new Map<string, string>();

/** Dowolny kolor CSS, także `var()` i `color-mix()`, jako #rrggbb. Tokeny się nie zmieniają, więc każdy liczymy raz. */
export function naHex(kolor: string): string {
  let hex = policzone.get(kolor);
  if (hex === undefined) {
    const probka = document.body.appendChild(document.createElement('i'));
    probka.style.color = kolor;
    const plotno = wymagane(document.createElement('canvas').getContext('2d', { willReadFrequently: true }), 'płótno');
    plotno.fillStyle = getComputedStyle(probka).color;
    probka.remove();
    plotno.fillRect(0, 0, 1, 1);
    hex = `#${[...plotno.getImageData(0, 0, 1, 1).data.subarray(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    policzone.set(kolor, hex);
  }
  return hex;
}

export interface KolorIKrycie {
  readonly kolor: string;
  readonly krycie: number;
}

const Z_KRYCIEM = /^(\w+)\((.*?)\s*[/,]\s*([\d.]+)(%?)\)$/;

export function rozdzielKrycie(kolor: string): KolorIKrycie {
  const [, funkcja, skladowe, liczba, procent] = Z_KRYCIEM.exec(kolor) ?? [];

  return funkcja === 'rgba' || (funkcja && kolor.includes('/')) ? { kolor: `${funkcja === 'rgba' ? 'rgb' : funkcja}(${skladowe})`, krycie: Number(liczba) / (procent ? 100 : 1) } : { kolor, krycie: 1 };
}
