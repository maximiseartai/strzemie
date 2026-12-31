/**
 * Arkusze Excela bez biblioteki: tekst i liczby, tyle ile potrzebują SAF i tabele sił. Działa w przeglądarce i w Node, bo kompresję daje
 * samo środowisko. Formuł nie liczymy, bierzemy wartość zapisaną w pliku.
 */

import { doXml, rozpakuj, spakuj } from './zip.ts';

export type Komorka = string | number;
export interface Arkusz {
  nazwa: string;
  wiersze: (Komorka | undefined)[][];
}

// --- XML ---

const ENCJE: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const zXml = (t: string): string => t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (cale, e: string) => (
  e.startsWith('#') ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENCJE[e] ?? cale));
/** Znaczniki jednej nazwy, z przedrostkiem przestrzeni nazw albo bez: raz [atrybuty, wnętrze]. */
function* znaczniki(xml: string, nazwa: string): Generator<[atrybuty: string, wnetrze: string]> {
  for (const m of xml.matchAll(new RegExp(`<((?:\\w+:)?${nazwa})(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</\\1>)`, 'g'))) yield [m[2] ?? '', m[3] ?? ''];
}
const atrybut = (a: string, nazwa: string): string | undefined => { const m = new RegExp(`(?:^|\\s)${nazwa}="([^"]*)"`).exec(a); return m ? zXml(m[1]!) : undefined; };
const tekst = (xml: string): string => [...znaczniki(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map(([, t]) => zXml(t)).join('');

const kolumna = (adres: string): number => Array.from(adres.replace(/\d+$/, '')).reduce((s, z) => 26 * s + z.charCodeAt(0) - 64, 0) - 1;
const litery = (k: number): string => (k < 26 ? '' : litery(Math.floor(k / 26) - 1)) + String.fromCharCode(65 + (k % 26));

export async function czytajXlsx(bajty: Uint8Array<ArrayBuffer>): Promise<Arkusz[]> {
  const plik = await rozpakuj(bajty, 'plik Excela');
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
