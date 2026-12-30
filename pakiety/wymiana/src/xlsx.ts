/**
 * Arkusze Excela bez biblioteki: tekst i liczby, tyle ile potrzebują SAF i tabele sił. Działa w przeglądarce i w Node, bo kompresję daje
 * samo środowisko. Formuł nie liczymy, bierzemy wartość zapisaną w pliku.
 */

export type Komorka = string | number;
export interface Arkusz {
  nazwa: string;
  wiersze: (Komorka | undefined)[][];
}

const [LOKALNY, KATALOG, KONIEC] = [0x04034b50, 0x02014b50, 0x06054b50];
const DEFLATE = 8;
/** Rozpakowany plik większy od tego to pomyłka albo bomba, bajty. */
const NAJWIEKSZY = 300e6;

async function przez(dane: Uint8Array<ArrayBuffer>, strumien: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const czytnik = new Blob([dane]).stream().pipeThrough(strumien).getReader();
  const kawalki: Uint8Array[] = [];
  let ile = 0;
  for (let k = await czytnik.read(); !k.done; k = await czytnik.read()) {
    ile += k.value.length;
    if (ile > NAJWIEKSZY) throw new Error('Plik jest za duży.');
    kawalki.push(k.value);
  }
  const wynik = new Uint8Array(ile);
  let i = 0;
  for (const k of kawalki) { wynik.set(k, i); i += k.length; }
  return wynik;
}

const TABLICA_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (d: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of d) c = TABLICA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

// --- ZIP ---

async function rozpakuj(bajty: Uint8Array<ArrayBuffer>): Promise<(nazwa: string) => Promise<string | null>> {
  const w = new DataView(bajty.buffer, bajty.byteOffset, bajty.byteLength);
  let k = bajty.length - 22;
  while (k >= 0 && w.getUint32(k, true) !== KONIEC) k--;
  if (k < 0) throw new Error('To nie jest plik Excela.');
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
    return new TextDecoder().decode(e.metoda === DEFLATE ? await przez(surowe, new DecompressionStream('deflate-raw')) : surowe);
  };
}

async function spakuj(pliki: readonly (readonly [nazwa: string, tresc: string])[]): Promise<Uint8Array<ArrayBuffer>> {
  const wyjscie: Uint8Array[] = [];
  const katalog: Uint8Array[] = [];
  let od = 0;
  const naglowek = (podpis: number, dl: number, nazwa: Uint8Array): [Uint8Array, DataView] => {
    const b = new Uint8Array(dl + nazwa.length);
    b.set(nazwa, dl);
    const v = new DataView(b.buffer);
    v.setUint32(0, podpis, true);
    return [b, v];
  };
  for (const [nazwa, tresc] of pliki) {
    const n = new TextEncoder().encode(nazwa);
    const surowe = new TextEncoder().encode(tresc);
    const dane = await przez(surowe, new CompressionStream('deflate-raw'));
    const wspolne = (v: DataView, i: number) => {
      v.setUint16(i, 20, true);
      v.setUint16(i + 4, DEFLATE, true);
      // Stała data, żeby ten sam układ dawał ten sam plik.
      v.setUint16(i + 8, 0x21, true);
      v.setUint32(i + 10, crc32(surowe), true);
      v.setUint32(i + 14, dane.length, true);
      v.setUint32(i + 18, surowe.length, true);
      v.setUint16(i + 22, n.length, true);
    };
    const [l, vl] = naglowek(LOKALNY, 30, n);
    wspolne(vl, 4);
    const [c, vc] = naglowek(KATALOG, 46, n);
    vc.setUint16(4, 20, true);
    wspolne(vc, 6);
    vc.setUint32(42, od, true);
    wyjscie.push(l, dane);
    katalog.push(c);
    od += l.length + dane.length;
  }
  const dlKatalogu = katalog.reduce((s, c) => s + c.length, 0);
  const [k, vk] = naglowek(KONIEC, 22, new Uint8Array());
  vk.setUint16(8, pliki.length, true);
  vk.setUint16(10, pliki.length, true);
  vk.setUint32(12, dlKatalogu, true);
  vk.setUint32(16, od, true);
  const wynik = new Uint8Array(od + dlKatalogu + 22);
  let i = 0;
  for (const b of [...wyjscie, ...katalog, k]) { wynik.set(b, i); i += b.length; }
  return wynik;
}

// --- XML ---

const ENCJE: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const zXml = (t: string): string => t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (cale, e: string) => (
  e.startsWith('#') ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENCJE[e] ?? cale));
// Znaków sterujących XML nie przyjmuje.
// oxlint-disable-next-line no-control-regex
const doXml = (t: string): string => t.replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (z) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[z]!};`);

/** Znaczniki jednej nazwy, z przedrostkiem przestrzeni nazw albo bez: raz [atrybuty, wnętrze]. */
function* znaczniki(xml: string, nazwa: string): Generator<[atrybuty: string, wnetrze: string]> {
  for (const m of xml.matchAll(new RegExp(`<((?:\\w+:)?${nazwa})(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</\\1>)`, 'g'))) yield [m[2] ?? '', m[3] ?? ''];
}
const atrybut = (a: string, nazwa: string): string | undefined => { const m = new RegExp(`(?:^|\\s)${nazwa}="([^"]*)"`).exec(a); return m ? zXml(m[1]!) : undefined; };
const tekst = (xml: string): string => [...znaczniki(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map(([, t]) => zXml(t)).join('');

const kolumna = (adres: string): number => [...adres.replace(/\d+$/, '')].reduce((s, z) => 26 * s + z.charCodeAt(0) - 64, 0) - 1;
const litery = (k: number): string => (k < 26 ? '' : litery(Math.floor(k / 26) - 1)) + String.fromCharCode(65 + (k % 26));

export async function czytajXlsx(bajty: Uint8Array<ArrayBuffer>): Promise<Arkusz[]> {
  const plik = await rozpakuj(bajty);
  const skoroszyt = await plik('xl/workbook.xml');
  if (skoroszyt === null) throw new Error('To nie jest plik Excela.');
  const cele = new Map([...znaczniki((await plik('xl/_rels/workbook.xml.rels')) ?? '', 'Relationship')].map(([a]) => [atrybut(a, 'Id'), atrybut(a, 'Target')!]));
  const wspolne = [...znaczniki((await plik('xl/sharedStrings.xml')) ?? '', 'si')].map(([, w]) => tekst(w));
  const arkusze: Arkusz[] = [];
  for (const [a] of znaczniki(skoroszyt, 'sheet')) {
    const cel = cele.get(atrybut(a, '(?:\\w+:)?id'));
    const xml = cel === undefined ? null : await plik(cel.startsWith('/') ? cel.slice(1) : `xl/${cel}`);
    if (xml === null) continue;
    const wiersze: Arkusz['wiersze'] = [];
    for (const [, w] of znaczniki(xml, 'row')) {
      const wiersz: Arkusz['wiersze'][number] = [];
      for (const [c, wnetrze] of znaczniki(w, 'c')) {
        const typ = atrybut(c, 't');
        const surowa = typ === 'inlineStr' ? tekst(wnetrze) : [...znaczniki(wnetrze, 'v')][0]?.[1];
        if (surowa === undefined || surowa === '') continue;
        const adres = atrybut(c, 'r');
        wiersz[adres === undefined ? wiersz.length : kolumna(adres)] = typ === 's' ? wspolne[+surowa] ?? '' : typ === undefined || typ === 'n' ? Number(surowa) : zXml(surowa);
      }
      if (wiersz.length > 0) wiersze.push(wiersz);
    }
    arkusze.push({ nazwa: atrybut(a, 'name') ?? '', wiersze });
  }
  return arkusze;
}

export async function zapiszXlsx(arkusze: readonly Arkusz[]): Promise<Uint8Array<ArrayBuffer>> {
  const numer = new Map<string, number>();
  const napis = (t: string): number => { if (!numer.has(t)) numer.set(t, numer.size); return numer.get(t)!; };
  const karty = arkusze.map(({ wiersze }) => wiersze.map((w, i) => `<row r="${i + 1}">${Array.from(w, (v, k) => {
    if (v === undefined || v === '') return '';
    const r = `r="${litery(k)}${i + 1}"`;
    if (typeof v === 'string') return `<c ${r} t="s"><v>${napis(v)}</v></c>`;
    if (!Number.isFinite(v)) throw new Error(`Arkusz nie przyjmie liczby ${v}.`);
    return `<c ${r}><v>${v}</v></c>`;
  }).join('')}</row>`).join(''));
  const GLOWA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const [S, R, P] = ['http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'http://schemas.openxmlformats.org/package/2006'];
  const T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return spakuj([
    ['[Content_Types].xml', `${GLOWA}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/>${karty.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}.worksheet+xml"/>`).join('')}<Override PartName="/xl/sharedStrings.xml" ContentType="${T}.sharedStrings+xml"/></Types>`],
    ['_rels/.rels', `${GLOWA}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${GLOWA}<workbook xmlns="${S}" xmlns:r="${R}"><sheets>${arkusze.map((a, i) => `<sheet name="${doXml(a.nazwa)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${GLOWA}<Relationships xmlns="${P}/relationships">${karty.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${karty.length + 1}" Type="${R}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ...karty.map((k, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${GLOWA}<worksheet xmlns="${S}"><sheetData>${k}</sheetData></worksheet>`] as const),
    ['xl/sharedStrings.xml', `${GLOWA}<sst xmlns="${S}" uniqueCount="${numer.size}">${[...numer.keys()].map((t) => `<si><t xml:space="preserve">${doXml(t)}</t></si>`).join('')}</sst>`],
  ]);
}
