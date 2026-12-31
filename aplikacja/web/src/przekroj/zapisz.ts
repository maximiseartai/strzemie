import { naPng, samodzielnySvg } from '../druk/obraz.ts';
import { naHex } from '../ui/kolor.ts';

const MARGINES = 12;

export type Format = 'svg' | 'png';

export async function zapiszRysunek(svg: SVGSVGElement, podpis: string, nazwa: string, format: Format): Promise<void> {
  const plik = await samodzielnySvg(svg, { margines: MARGINES, podpis, tlo: naHex('var(--tlo)') });
  pobierz(format === 'svg' ? plik : await naPng(plik), `${nazwa}.${format}`);
}

const PO_KLIKNIECIU_MS = 1000;

function pobierz(plik: Blob, nazwa: string): void {
  const adres = URL.createObjectURL(plik);
  const odsylacz = document.createElement('a');
  odsylacz.href = adres;
  odsylacz.download = nazwa;
  odsylacz.click();
  setTimeout(() => URL.revokeObjectURL(adres), PO_KLIKNIECIU_MS);
}
