import { z } from 'zod';

const [LOKALNY, KATALOG, KONIEC] = [0x04034b50, 0x02014b50, 0x06054b50];

const DEFLATE = 8;

const zKawalek = z.instanceof(Uint8Array);

const NAJWIEKSZY_ROZPAKOWANY_B = 300e6;

export type Bajty = Uint8Array<ArrayBuffer>;

async function przez(dane: Bajty, strumien: CompressionStream | DecompressionStream): Promise<Bajty> {
  const czytnik = new Blob([dane]).stream().pipeThrough(strumien).getReader();
  const kawalki: Uint8Array[] = [];
  let ile = 0;

  for (let k = await czytnik.read(); !k.done; k = await czytnik.read()) {
    const kawalek = zKawalek.parse(k.value);
    ile += kawalek.length;

    if (ile > NAJWIEKSZY_ROZPAKOWANY_B) throw new Error('Plik jest za duży.');
    kawalki.push(kawalek);
  }

  return sklej(kawalki);
}

function sklej(kawalki: readonly Uint8Array[]): Bajty {
  const wynik = new Uint8Array(kawalki.reduce((s, k) => s + k.length, 0));
  let i = 0;

  for (const k of kawalki) {
    wynik.set(k, i);
    i += k.length;
  }

  return wynik;
}

const TABLICA_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;

  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;

  return c;
});

export function crc32(dane: Uint8Array): number {
  let c = 0xffffffff;

  for (const b of dane) c = TABLICA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8);

  return (c ^ 0xffffffff) >>> 0;
}

export async function rozpakujBajty(bajty: Bajty, coTo: string): Promise<(nazwa: string) => Promise<Bajty | null>> {
  const w = new DataView(bajty.buffer, bajty.byteOffset, bajty.byteLength);
  let k = bajty.length - 22;

  while (k >= 0 && w.getUint32(k, true) !== KONIEC) k--;

  if (k < 0) throw new Error(`To nie jest ${coTo}.`);
  const wpisy = new Map<string, { od: number; metoda: number; ile: number }>();
  let p = w.getUint32(k + 16, true);

  for (let i = w.getUint16(k + 10, true); i > 0; i--) {
    if (w.getUint32(p, true) !== KATALOG) throw new Error('Plik jest uszkodzony.');
    const [dlNazwy, dlDodatku, dlUwagi] = [w.getUint16(p + 28, true), w.getUint16(p + 30, true), w.getUint16(p + 32, true)];
    const nazwa = new TextDecoder().decode(bajty.subarray(p + 46, p + 46 + dlNazwy)).replaceAll('\\', '/');
    wpisy.set(nazwa.toLowerCase(), { od: w.getUint32(p + 42, true), metoda: w.getUint16(p + 10, true), ile: w.getUint32(p + 20, true) });
    p += 46 + dlNazwy + dlDodatku + dlUwagi;
  }

  return async (nazwa) => {
    const e = wpisy.get(nazwa.toLowerCase());

    if (!e) return null;
    const od = e.od + 30 + w.getUint16(e.od + 26, true) + w.getUint16(e.od + 28, true);
    const surowe = bajty.slice(od, od + e.ile);

    return e.metoda === DEFLATE ? przez(surowe, new DecompressionStream('deflate-raw')) : surowe;
  };
}

export async function rozpakuj(bajty: Bajty, coTo: string): Promise<(nazwa: string) => Promise<string | null>> {
  const plik = await rozpakujBajty(bajty, coTo);

  return async (nazwa) => {
    const tresc = await plik(nazwa);

    return tresc && new TextDecoder().decode(tresc);
  };
}

function naglowek(podpis: number, dlugosc: number, nazwa: Uint8Array): readonly [Bajty, DataView] {
  const b = new Uint8Array(dlugosc + nazwa.length);
  b.set(nazwa, dlugosc);
  const v = new DataView(b.buffer);
  v.setUint32(0, podpis, true);

  return [b, v];
}

const PIERWSZY_STYCZNIA_1980 = 0x21;

const WERSJA_ZIP = 20;

const NAZWA_W_UTF8 = 0x0800;

export async function spakuj(pliki: readonly (readonly [nazwa: string, tresc: string | Bajty])[]): Promise<Bajty> {
  const wyjscie: Uint8Array[] = [];
  const katalog: Uint8Array[] = [];
  let od = 0;

  for (const [nazwa, tresc] of pliki) {
    const n = new TextEncoder().encode(nazwa);
    const surowe = tresc instanceof Uint8Array ? tresc : new TextEncoder().encode(tresc);
    const dane = await przez(surowe, new CompressionStream('deflate-raw'));
    const crc = crc32(surowe);

    const wspolne = (v: DataView, i: number): void => {
      v.setUint16(i, WERSJA_ZIP, true);
      v.setUint16(i + 2, n.length > nazwa.length ? NAZWA_W_UTF8 : 0, true);
      v.setUint16(i + 4, DEFLATE, true);
      v.setUint16(i + 8, PIERWSZY_STYCZNIA_1980, true);
      v.setUint32(i + 10, crc, true);
      v.setUint32(i + 14, dane.length, true);
      v.setUint32(i + 18, surowe.length, true);
      v.setUint16(i + 22, n.length, true);
    };

    const [l, vl] = naglowek(LOKALNY, 30, n);
    wspolne(vl, 4);
    const [c, vc] = naglowek(KATALOG, 46, n);
    vc.setUint16(4, WERSJA_ZIP, true);
    wspolne(vc, 6);
    vc.setUint32(42, od, true);
    wyjscie.push(l, dane);
    katalog.push(c);
    od += l.length + dane.length;
  }

  const [k, vk] = naglowek(KONIEC, 22, new Uint8Array());
  vk.setUint16(8, pliki.length, true);
  vk.setUint16(10, pliki.length, true);
  vk.setUint32(12, katalog.reduce((s, c) => s + c.length, 0), true);
  vk.setUint32(16, od, true);

  return sklej([...wyjscie, ...katalog, k]);
}

const ENCJE: ReadonlyMap<string, string> = new Map([['&', 'amp'], ['<', 'lt'], ['>', 'gt'], ['"', 'quot']]);

export const doXml = (t: string): string => t.replaceAll(/\p{Cc}/gu, (znak) => (znak === '\n' || znak === '\t' || znak === '\r' ? znak : '')).replaceAll(/[&<>"]/g, (znak) => `&${ENCJE.get(znak) ?? znak};`);
