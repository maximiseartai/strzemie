/** Kartki w pliku PDF z Chromium: rozmiar każdej strony, mm. Rozmiar jest w pliku zapisany wprost, w punktach po 1/72 cala. */
import type { Locator, Page } from '@playwright/test';
import { expect } from './zaplecze.ts';

export const podglad = (page: Page): Locator => page.getByRole('region', { name: /^Podgląd (opisu|notki|kartek)$/ });

export const poUlozeniu = (page: Page): Promise<void> => expect(podglad(page)).toHaveAttribute('aria-busy', 'false', { timeout: 20_000 });

export async function kartki(page: Page): Promise<{ szerokosc: number; wysokosc: number }[]> {
  await poUlozeniu(page);
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');

  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map(([, w, h]) => ({
    szerokosc: Math.round((Number(w) * 25.4) / 72), wysokosc: Math.round((Number(h) * 25.4) / 72),
  }));
}

export function wystajace(): string[] {
  const TRESC = 'td, th, p, dt, dd, h1, h2, h3, svg, svg text, .katex-html';
  const NA_DOLE_PX = 9;

  return [...document.querySelectorAll<HTMLElement>('[role="region"][aria-label^="Podgląd"] article')].flatMap((kartka, nr) => {
    const pole = kartka.children[1]!.getBoundingClientRect();
    const zapas = (NA_DOLE_PX * kartka.getBoundingClientRect().width) / kartka.offsetWidth;

    const zaMarginesem = [...kartka.querySelectorAll(':scope > :is(header, footer) > *')].flatMap((e) => (e.getBoundingClientRect().right > pole.right + zapas ? [`margines strony ${nr + 1}: ${e.textContent ?? ''}`] : []));

    const pozaTrescia = [...kartka.children[1]!.querySelectorAll(TRESC)].flatMap((e) => {
      const r = e.getBoundingClientRect();
      const miesciSie = r.width === 0 || (r.bottom <= pole.bottom + zapas && r.right <= pole.right + zapas && r.left >= pole.left - zapas && r.top >= pole.top - zapas);

      return miesciSie ? [] : [`strona ${nr + 1}: ${(e.textContent ?? '').slice(0, 60)}`];
    });

    return [...zaMarginesem, ...pozaTrescia];
  });
}

export async function pozaKartka(strony: Locator): Promise<string[]> {
  await poUlozeniu(strony.page());

  return strony.page().evaluate(wystajace);
}
