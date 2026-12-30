/** Kolory ze stylów dla kodu, który nie czyta CSS: karty graficznej i plików z rysunkiem. */

const policzone = new Map<string, string>();

/** Dowolny kolor CSS, także `var()` i `color-mix()`, jako #rrggbb. Tokeny się nie zmieniają, więc każdy liczymy raz. */
export function naHex(kolor: string): string {
  let hex = policzone.get(kolor);
  if (hex === undefined) {
    const probka = document.body.appendChild(document.createElement('i'));
    probka.style.color = kolor;
    const plotno = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    plotno.fillStyle = getComputedStyle(probka).color;
    probka.remove();
    plotno.fillRect(0, 0, 1, 1);
    hex = `#${[...plotno.getImageData(0, 0, 1, 1).data.subarray(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    policzone.set(kolor, hex);
  }
  return hex;
}
