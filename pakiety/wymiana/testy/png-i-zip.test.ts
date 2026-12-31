import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { rozpakuj, spakuj, zGestoscia } from '../src/index.ts';

function kawalek(typ: string, dane: Uint8Array): Uint8Array {
  const tresc = Buffer.concat([Buffer.from(typ, 'latin1'), dane]);
  const [dlugosc, suma] = [Buffer.alloc(4), Buffer.alloc(4)];
  dlugosc.writeUInt32BE(dane.length);
  suma.writeUInt32BE(crc32(tresc));

  return Buffer.concat([dlugosc, tresc, suma]);
}

const JEDEN_PIKSEL = new Uint8Array(Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), kawalek('IHDR', Uint8Array.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0])), kawalek('IDAT', deflateSync(Uint8Array.from([0, 255]))), kawalek('IEND', new Uint8Array()),
]));

function kawalki(png: Uint8Array): { typ: string; dane: Uint8Array; sumaZgodna: boolean }[] {
  const w = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const wynik = [];

  for (let i = 8; i < png.length;) {
    const ile = w.getUint32(i);
    wynik.push({ typ: Buffer.from(png.subarray(i + 4, i + 8)).toString('latin1'), dane: png.subarray(i + 8, i + 8 + ile), sumaZgodna: w.getUint32(i + 8 + ile) === crc32(png.subarray(i + 4, i + 8 + ile)) });
    i += 12 + ile;
  }

  return wynik;
}

describe('gęstość obrazu PNG, żeby Word wstawił go w prawdziwym rozmiarze', () => {
  it('kawałek pHYs stoi za nagłówkiem, ma poprawną sumę, a reszta pliku się nie zmienia', () => {
    const wynik = kawalki(zGestoscia(JEDEN_PIKSEL, 15_118));
    expect(wynik.map((k) => k.typ)).toEqual(['IHDR', 'pHYs', 'IDAT', 'IEND']);
    expect(wynik.every((k) => k.sumaZgodna)).toBe(true);
    expect([...wynik[1]!.dane]).toEqual([0, 0, 0x3b, 0x0e, 0, 0, 0x3b, 0x0e, 1]);
    expect(wynik.filter((k) => k.typ !== 'pHYs')).toEqual(kawalki(JEDEN_PIKSEL));
  });
});

const FLAGA_UTF8 = 0x0800;

describe('nazwy w zipie', () => {
  it('polska nazwa ma znacznik UTF-8, a zwykła zostaje bez niego', async () => {
    const zip = await spakuj([['Żebro, siła poprzeczna.png', 'a'], ['word/document.xml', 'b']]);
    const katalog = Buffer.from(zip).toString('latin1').split(`PK${String.fromCodePoint(1, 2)}`).slice(1);
    const wpisy = katalog.map((wpis) => Buffer.from(wpis, 'latin1').readUInt16LE(4) & FLAGA_UTF8);
    expect(wpisy).toEqual([FLAGA_UTF8, 0]);
    expect(await (await rozpakuj(zip, 'zip'))('Żebro, siła poprzeczna.png')).toBe('a');
  });
});
