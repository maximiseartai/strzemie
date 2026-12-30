// Mały pisarz PDF. Kładzie napisy i kreski dokładnie tam, gdzie kładą je LaTeX, Word, LibreOffice i Mathcad, więc testy nie potrzebują cudzych plików.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { czytajStrone, OPCJE_PDF, sprawdz, type Strona, type WynikSprawdzenia } from '../src/index.ts';

export interface Tekst { t: string; x: number; y: number; r?: number; font?: string; /** szerokość całego napisu w punktach */ w?: number }
export type Linia = [x0: number, y0: number, x1: number, y1: number];
export interface StronaWzoru { teksty: Tekst[]; linie?: Linia[] }

const szer = (z: string): number => (/[.,;: ()]/.test(z) ? 0.28 : 0.5);
export const szerokosc = (t: string, r = 12): number => [...t].reduce((s, z) => s + szer(z), 0) * r;
const hex = (n: number): string => n.toString(16).padStart(4, '0');
const utf16 = (z: string): string => [...Array(z.length).keys()].map((i) => hex(z.charCodeAt(i))).join('');

export function zapiszPdf(strony: StronaWzoru[]): Uint8Array {
  const ob: string[] = ['', ''];
  const dodaj = (s: string): number => ob.push(s);
  const fonty = new Map<string, number>();
  const zasoby: string[] = [];
  const kids = strony.map((s) => {
    let tresc = '';
    for (const q of s.teksty) {
      const znaki = [...q.t], r = q.r ?? 12, nazwa = q.font ?? 'TimesNewRoman', klucz = `${nazwa}|${q.t}|${q.w ?? ''}`;
      if (!fonty.has(klucz)) {
        // każdy napis dostaje własny font: kod znaku to jego numer w napisie, a mapa mówi, jaki znak widzi czytający
        const skala = q.w ? q.w / szerokosc(q.t, r) : 1;
        const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange ${znaki.length} beginbfchar ${znaki.map((z, i) => `<${hex(i + 1)}> <${utf16(z)}>`).join(' ')} endbfchar endcmap end end`;
        const m = dodaj(`<< /Length ${cmap.length} >> stream\n${cmap}\nendstream`);
        const d = dodaj(`<< /Type /FontDescriptor /FontName /ABCDEF+${nazwa} /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 750 /Descent -220 /CapHeight 700 /StemV 80 >>`);
        const c = dodaj(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /ABCDEF+${nazwa} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${d} 0 R /W [1 [${znaki.map((z) => Math.round(szer(z) * skala * 1000)).join(' ')}]] /CIDToGIDMap /Identity >>`);
        const f = dodaj(`<< /Type /Font /Subtype /Type0 /BaseFont /ABCDEF+${nazwa} /Encoding /Identity-H /DescendantFonts [${c} 0 R] /ToUnicode ${m} 0 R >>`);
        fonty.set(klucz, f);
        zasoby.push(`/F${f} ${f} 0 R`);
      }
      tresc += `BT /F${fonty.get(klucz)} ${r} Tf 1 0 0 1 ${q.x} ${q.y} Tm <${znaki.map((_z, i) => hex(i + 1)).join('')}> Tj ET\n`;
    }
    for (const [x0, y0, x1, y1] of s.linie ?? []) tresc += `0.5 w ${x0} ${y0} m ${x1} ${y1} l S\n`;
    return dodaj(`<< /Length ${tresc.length} >> stream\n${tresc}endstream`);
  }).map((c) => dodaj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${c} 0 R /Resources << /Font << ${zasoby.join(' ')} >> >> >>`));
  ob[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  ob[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let plik = '%PDF-1.7\n';
  const miejsca = ob.map((o, i) => { const m = plik.length; plik += `${i + 1} 0 obj\n${o}\nendobj\n`; return m; });
  const xref = plik.length;
  plik += `xref\n0 ${ob.length + 1}\n0000000000 65535 f \n${miejsca.map((m) => `${String(m).padStart(10, '0')} 00000 n \n`).join('')}trailer << /Size ${ob.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(plik);
}

export async function czytaj(strony: StronaWzoru[]): Promise<Strona[]> {
  const dok = await pdfjs.getDocument({ data: zapiszPdf(strony), ...OPCJE_PDF }).promise;
  return Promise.all(strony.map((_s, i) => czytajStrone(dok, i + 1, pdfjs.OPS)));
}
export const sprawdzPdf = async (...strony: StronaWzoru[]): Promise<WynikSprawdzenia> => sprawdz(await czytaj(strony));

/** Zwykłe wiersze tekstu, jeden pod drugim. */
export const tekst = (...wiersze: string[]): StronaWzoru => ({ teksty: wiersze.map((t, i) => ({ t, x: 72, y: 760 - 30 * i })) });

/** Układa kawałki wzoru od lewej do prawej na wspólnej linii: napis, ułamek [licznik, mianownik] albo pierwiastek. */
export type Kawalek = string | { nad: string; pod: string; r?: number } | { gora: string };
export function wzor(y: number, ...kawalki: Kawalek[]): StronaWzoru {
  const s = { teksty: [] as Tekst[], linie: [] as Linia[] };
  let x = 72;
  for (const k of kawalki) {
    if (typeof k === 'string') { s.teksty.push({ t: k, x, y }); x += szerokosc(k) + 2; }
    else if ('gora' in k) { s.teksty.push({ t: k.gora, x: x - 1.5, y: y + 4.5, r: 8 }); x += szerokosc(k.gora, 8) + 1; }
    else {
      const r = k.r ?? 12, w = Math.max(szerokosc(k.nad, r), szerokosc(k.pod, r));
      s.teksty.push({ t: k.nad, x: x + (w - szerokosc(k.nad, r)) / 2, y: y + 0.76 * r, r }, { t: k.pod, x: x + (w - szerokosc(k.pod, r)) / 2, y: y - 0.62 * r, r });
      s.linie.push([x, y + 3.2, x + w, y + 3.2]);
      x += w + 3;
    }
  }
  return s;
}
export const razem = (...s: StronaWzoru[]): StronaWzoru => ({ teksty: s.flatMap((q) => q.teksty), linie: s.flatMap((q) => q.linie ?? []) });
