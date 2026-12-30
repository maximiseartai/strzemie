// Strona PDF jako napisy z położeniem i kreski. Nic tu nie jest jeszcze wzorem.
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';

/** Napis: lewy brzeg, linia pisma, szerokość i stopień pisma, w punktach, oś y w górę. */
export interface Napis { x: number; y: number; w: number; r: number; t: string; font: string }
export interface Kreska { x0: number; x1: number; y: number }
/** Prostokąt opisany na krótkiej kresce, która nie jest pozioma. Niektóre programy rysują tak nawiasy i pierwiastki. */
export interface Rysa { x0: number; x1: number; y0: number; y1: number }
export interface Strona { nr: number; szerokosc: number; wysokosc: number; napisy: Napis[]; kreski: Kreska[]; rysy: Rysa[] }

/** Opcje, z którymi trzeba otworzyć plik w pdf.js: bez nich nazwy fontów są puste, a od nich zależy znaczenie części znaków. */
export const OPCJE_PDF = { fontExtraProperties: true, useSystemFonts: true, verbosity: 0 } as const;

/** Numery poleceń rysowania. Podaje je biblioteka pdf.js, którą wczytuje wywołujący. */
export interface Polecenia { save: number; restore: number; transform: number; constructPath: number; paintFormXObjectBegin: number; paintFormXObjectEnd: number }

type Macierz = [number, number, number, number, number, number];
const zloz = (p: Macierz, q: Macierz): Macierz => [
  p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
  p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5],
];
const NAJWIECEJ_RYS = 4000;

export async function czytajStrone(dok: PDFDocumentProxy, nr: number, polecenia: Polecenia): Promise<Strona> {
  const s = await dok.getPage(nr);
  const [tekst, lista] = await Promise.all([s.getTextContent({ disableNormalization: true }), s.getOperatorList()]);
  const fonty = new Map<string, string>();
  const font = (id: string): string => {
    if (!fonty.has(id)) {
      let nazwa = '';
      try { nazwa = String((s.commonObjs.get(id) as { name?: string }).name ?? '').replace(/^[A-Z]{6}\+/, ''); } catch { /* font bez nazwy */ }
      fonty.set(id, nazwa);
    }
    return fonty.get(id)!;
  };
  const napisy: Napis[] = [];
  for (const i of tekst.items as TextItem[]) {
    if (!i.str?.trim()) continue;
    const [a, b, c, d, x, y] = i.transform as Macierz;
    if (Math.abs(b) > 0.01 * Math.abs(a || 1)) continue; // napis obrócony
    napisy.push({ x, y, w: i.width, r: Math.hypot(c, d) || i.height, t: i.str, font: font(i.fontName) });
  }
  const kreski: Kreska[] = [];
  const rysy: Rysa[] = [];
  let m: Macierz = [1, 0, 0, 1, 0, 0];
  const stos: Macierz[] = [];
  lista.fnArray.forEach((f, k) => {
    const a = lista.argsArray[k];
    if (f === polecenia.save) stos.push(m);
    else if (f === polecenia.restore) m = stos.pop() ?? m;
    else if (f === polecenia.transform) m = zloz(m, a as Macierz);
    // wzór MathType bywa osadzonym rysunkiem z własnym układem współrzędnych
    else if (f === polecenia.paintFormXObjectBegin) { stos.push(m); if (a?.[0]) m = zloz(m, [...a[0]] as Macierz); }
    else if (f === polecenia.paintFormXObjectEnd) m = stos.pop() ?? m;
    else if (f === polecenia.constructPath && a[2]) {
      const [p0, q0, p1, q1] = a[2] as [number, number, number, number];
      const xs = [m[0] * p0 + m[2] * q0 + m[4], m[0] * p1 + m[2] * q1 + m[4]], ys = [m[1] * p0 + m[3] * q0 + m[5], m[1] * p1 + m[3] * q1 + m[5]];
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if (y1 - y0 < 1.6 && x1 - x0 > 1.8) { if (x1 - x0 < 330) kreski.push({ x0, x1, y: (y0 + y1) / 2 }); }
      else if ((x1 - x0 < 1.5 || (y1 - y0 < 90 && x1 - x0 < 30)) && rysy.length < NAJWIECEJ_RYS) rysy.push({ x0, x1, y0, y1 });
    }
  });
  const [, , szerokosc, wysokosc] = s.view as [number, number, number, number];
  return { nr, szerokosc, wysokosc, napisy, kreski, rysy };
}
