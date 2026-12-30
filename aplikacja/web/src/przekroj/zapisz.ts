/** Zapis rysunku przekroju do pliku. Plik ma wyglądać tak samo jak ekran, więc style i krój pisma trafiają do środka. */

import { naHex } from '../ui/kolor.ts';

const STYLE = [
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'opacity', 'paint-order', 'text-anchor', 'font-family', 'font-size', 'font-weight', 'font-variant-numeric',
] as const;

const MARGINES = 12;
const PODPIS = 22;
/** Powiększenie obrazu PNG, żeby był ostry w druku. */
const SKALA_PNG = 4;

export type Format = 'svg' | 'png';

export async function zapiszRysunek(svg: SVGSVGElement, podpis: string, nazwa: string, format: Format): Promise<void> {
  const tekst = await samodzielnySvg(svg, podpis);
  const plik = new Blob([tekst], { type: 'image/svg+xml' });
  pobierz(format === 'svg' ? plik : await naPng(plik), `${nazwa}.${format}`);
}

async function samodzielnySvg(zrodlo: SVGSVGElement, podpis: string): Promise<string> {
  const kopia = zrodlo.cloneNode(true) as SVGSVGElement;
  const oryginaly = zrodlo.querySelectorAll('*');
  kopia.querySelectorAll('*').forEach((el, i) => {
    const styl = getComputedStyle(oryginaly[i]!);
    for (const nazwa of STYLE) el.setAttribute(nazwa, dlaKazdegoProgramu(styl.getPropertyValue(nazwa)));
    for (const nazwa of el.getAttributeNames()) if (/^(class|role|tabindex|aria-|data-(?!pomocnicze))/.test(nazwa)) el.removeAttribute(nazwa);
  });
  // Pola chwytania i obwódki zaznaczenia należą do ekranu, nie do rysunku.
  kopia.querySelectorAll('[data-pomocnicze]').forEach((el) => el.remove());

  const w = zrodlo.width.baseVal.value + 2 * MARGINES;
  const h = zrodlo.height.baseVal.value + 2 * MARGINES + PODPIS;
  kopia.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  kopia.setAttribute('width', String(w));
  kopia.setAttribute('height', String(h));
  kopia.setAttribute('viewBox', `${-MARGINES} ${-MARGINES - PODPIS} ${w} ${h}`);
  for (const nazwa of ['class', 'role']) kopia.removeAttribute(nazwa);

  const krojTekstu = getComputedStyle(zrodlo).fontFamily;
  const styl = element('style', {}, await osadzonyKroj(krojTekstu));
  const tlo = element('rect', { x: -MARGINES, y: -MARGINES - PODPIS, width: w, height: h, fill: naHex('var(--tlo)') });
  const tytul = element('text', { x: 0, y: -PODPIS + 8, fill: naHex('var(--tekst)'), 'font-family': krojTekstu, 'font-size': getComputedStyle(zrodlo).fontSize, 'font-weight': 600 }, podpis);
  kopia.prepend(styl, tlo, tytul);
  return new XMLSerializer().serializeToString(kopia);
}

/** Odcień z `color-mix` przeglądarka podaje jako oklab(), którego edytory tekstu i grafiki nie znają. */
const dlaKazdegoProgramu = (wartosc: string): string => (/^(oklab|color)\(/.test(wartosc) ? naHex(wartosc) : wartosc);

function element(nazwa: string, atrybuty: Record<string, string | number>, tresc = ''): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', nazwa);
  for (const [k, v] of Object.entries(atrybuty)) el.setAttribute(k, String(v));
  el.textContent = tresc;
  return el;
}

/** Obraz SVG nie widzi krojów strony. Osadzamy te podzbiory, których strona już użyła. */
async function osadzonyKroj(rodziny: string): Promise<string> {
  const glowny = rodziny.split(',')[0]!.replaceAll(/["']/g, '').trim();
  const uzyte = new Set(
    [...document.fonts].filter((f) => f.status === 'loaded' && f.family.replaceAll(/["']/g, '') === glowny).map((f) => f.unicodeRange.replaceAll(/\s/g, '').toLowerCase()),
  );
  const reguly = [...document.styleSheets].flatMap((arkusz) => [...arkusz.cssRules]).filter((r): r is CSSFontFaceRule =>
    r instanceof CSSFontFaceRule
    && r.style.getPropertyValue('font-family').replaceAll(/["']/g, '') === glowny
    && uzyte.has(r.style.getPropertyValue('unicode-range').replaceAll(/\s/g, '').toLowerCase()));
  const osadzone = await Promise.all(reguly.map(async (r) => {
    const adres = /url\("?([^")]+)"?\)/.exec(r.style.getPropertyValue('src'))?.[1];
    if (!adres) return '';
    const plik = await (await fetch(new URL(adres, r.parentStyleSheet?.href ?? document.baseURI))).blob();
    return `@font-face{font-family:"${glowny}";font-weight:1 1000;unicode-range:${r.style.getPropertyValue('unicode-range')};src:url(${await jakoAdresDanych(plik)}) format("woff2")}`;
  }));
  return osadzone.join('');
}

function jakoAdresDanych(plik: Blob): Promise<string> {
  return new Promise((gotowe, blad) => {
    const czytnik = new FileReader();
    czytnik.onload = () => gotowe(czytnik.result as string);
    czytnik.onerror = () => blad(czytnik.error);
    czytnik.readAsDataURL(plik);
  });
}

async function naPng(svg: Blob): Promise<Blob> {
  const obraz = new Image();
  obraz.src = await jakoAdresDanych(svg);
  await obraz.decode();
  const plotno = document.createElement('canvas');
  plotno.width = obraz.naturalWidth * SKALA_PNG;
  plotno.height = obraz.naturalHeight * SKALA_PNG;
  plotno.getContext('2d')!.drawImage(obraz, 0, 0, plotno.width, plotno.height);
  return new Promise((gotowe, blad) => {
    plotno.toBlob((b) => (b ? gotowe(b) : blad(new Error('Przeglądarka nie utworzyła obrazu PNG.'))), 'image/png');
  });
}

function pobierz(plik: Blob, nazwa: string): void {
  const adres = URL.createObjectURL(plik);
  const odsylacz = document.createElement('a');
  odsylacz.href = adres;
  odsylacz.download = nazwa;
  odsylacz.click();
  // Safari zaczyna pobieranie dopiero po powrocie z obsługi kliknięcia.
  setTimeout(() => URL.revokeObjectURL(adres), 1000);
}
