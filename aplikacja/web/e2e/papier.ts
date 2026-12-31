/** Kartki w pliku PDF z Chromium: rozmiar każdej strony, mm. Rozmiar jest w pliku zapisany wprost, w punktach po 1/72 cala. */
import type { Locator, Page } from '@playwright/test';

export async function kartki(page: Page): Promise<{ szerokosc: number; wysokosc: number }[]> {
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map(([, w, h]) => ({
    szerokosc: Math.round((Number(w) * 25.4) / 72), wysokosc: Math.round((Number(h) * 25.4) / 72),
  }));
}

const TRESC = 'td, th, p, dt, dd, h1, h2, h3, svg, svg text, .katex-html';

export const pozaKartka = (strony: Locator): Promise<string[]> => strony.evaluateAll((artykuly, tresc) => artykuly.flatMap((kartka, nr) => {
  const pole = kartka.children[1]!.getBoundingClientRect();
  const zapas = 9;

  return [...kartka.children[1]!.querySelectorAll(tresc)].flatMap((e) => {
    const r = e.getBoundingClientRect();
    const miesciSie = r.width === 0 || (r.bottom <= pole.bottom + zapas && r.right <= pole.right + zapas && r.left >= pole.left - zapas && r.top >= pole.top - zapas);

    return miesciSie ? [] : [`strona ${nr + 1}: ${(e.textContent ?? '').slice(0, 60)}`];
  });
}), TRESC);
