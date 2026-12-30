/** Kartki w pliku PDF z Chromium: rozmiar każdej strony, mm. Rozmiar jest w pliku zapisany wprost, w punktach po 1/72 cala. */
import type { Page } from '@playwright/test';

export async function kartki(page: Page): Promise<{ szerokosc: number; wysokosc: number }[]> {
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map(([, w, h]) => ({
    szerokosc: Math.round((Number(w) * 25.4) / 72), wysokosc: Math.round((Number(h) * 25.4) / 72),
  }));
}
