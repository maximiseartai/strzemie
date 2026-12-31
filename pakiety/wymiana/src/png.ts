import { crc32, type Bajty } from './zip.ts';

const PO_NAGLOWKU_OBRAZU = 33;

const W_METRACH = 1;

const DLUGOSC_GESTOSCI = 9;

export function zGestoscia(png: Bajty, pikseliNaMetr: number): Bajty {
  const kawalek = new Uint8Array(DLUGOSC_GESTOSCI + 12);
  const w = new DataView(kawalek.buffer);
  w.setUint32(0, DLUGOSC_GESTOSCI);
  kawalek.set(new TextEncoder().encode('pHYs'), 4);
  w.setUint32(8, pikseliNaMetr);
  w.setUint32(12, pikseliNaMetr);
  w.setUint8(16, W_METRACH);
  w.setUint32(17, crc32(kawalek.subarray(4, 17)));

  const wynik = new Uint8Array(png.length + kawalek.length);
  wynik.set(png.subarray(0, PO_NAGLOWKU_OBRAZU));
  wynik.set(kawalek, PO_NAGLOWKU_OBRAZU);
  wynik.set(png.subarray(PO_NAGLOWKU_OBRAZU), PO_NAGLOWKU_OBRAZU + kawalek.length);

  return wynik;
}
