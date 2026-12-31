import { pierwszy, wymagane } from '@strzemie/silnik/wspolne';
import { naHex, rozdzielKrycie } from '../ui/kolor.ts';

const STYLE = [
  'fill-opacity', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'opacity', 'paint-order', 'text-anchor', 'dominant-baseline', 'font-family', 'font-size', 'font-weight', 'font-variant-numeric',
] as const;

const SVG = 'http://www.w3.org/2000/svg';

const SKALA_PNG = 4;

export const PIKSELI_NA_METR = Math.round((SKALA_PNG * 96) / 0.0254);

export interface Ramka {
  readonly margines: number;
  readonly podpis: string | null;
  readonly tlo: string;
  readonly os?: SVGSVGElement | null;
}

const PODPIS_PX = 22;

const dlaKazdegoProgramu = (wartosc: string): string => (/^(oklab|oklch|color)\(/.test(wartosc) ? naHex(wartosc) : wartosc);

function pomaluj(el: Element, styl: CSSStyleDeclaration): void {
  for (const co of ['fill', 'stroke'] as const) {
    const { kolor, krycie } = rozdzielKrycie(styl.getPropertyValue(co));
    el.setAttribute(co, dlaKazdegoProgramu(kolor));

    if (krycie < 1) el.setAttribute(`${co}-opacity`, String(krycie * Number(styl.getPropertyValue(`${co}-opacity`))));
  }
}

function element(nazwa: string, atrybuty: Readonly<Record<string, string | number>>, tresc = ''): SVGElement {
  const el = document.createElementNS(SVG, nazwa);

  for (const [k, v] of Object.entries(atrybuty)) el.setAttribute(k, String(v));
  el.textContent = tresc;

  return el;
}

function jakoAdresDanych(plik: Blob): Promise<string> {
  return new Promise((gotowe, blad) => {
    const czytnik = new FileReader();
    const nieudane = (): void => blad(new Error('Nie udało się odczytać obrazu.'));

    czytnik.addEventListener('load', () => {
      const { result } = czytnik;

      if (result === null || result instanceof ArrayBuffer) nieudane();
      else gotowe(result);
    }, { once: true });
    czytnik.addEventListener('error', nieudane, { once: true });
    czytnik.readAsDataURL(plik);
  });
}

const bezCudzyslowow = (t: string): string => t.replaceAll(/["']/g, '').trim();

const bezOdstepow = (t: string): string => t.replaceAll(/\s/g, '').toLowerCase();

async function regulyKroju(kroj: string): Promise<string> {
  const uzyte = new Set([...document.fonts].flatMap((f) => (f.status === 'loaded' && bezCudzyslowow(f.family) === kroj ? [bezOdstepow(f.unicodeRange)] : [])));

  const reguly = [...document.styleSheets].flatMap((arkusz) => [...arkusz.cssRules]).filter((r): r is CSSFontFaceRule =>
    r instanceof CSSFontFaceRule && bezCudzyslowow(r.style.getPropertyValue('font-family')) === kroj && uzyte.has(bezOdstepow(r.style.getPropertyValue('unicode-range'))));

  const osadzone = await Promise.all(reguly.map(async (r) => {
    const adres = /url\("?([^")]+)"?\)/.exec(r.style.getPropertyValue('src'))?.[1];

    if (!adres) return '';
    const plik = await (await fetch(new URL(adres, r.parentStyleSheet?.href ?? document.baseURI))).blob();

    return `@font-face{font-family:"${kroj}";font-weight:1 1000;unicode-range:${r.style.getPropertyValue('unicode-range')};src:url(${await jakoAdresDanych(plik)}) format("woff2")}`;
  }));

  return osadzone.join('');
}

const krojeRysunku = (svg: SVGSVGElement): string[] => [...new Set([svg, ...svg.querySelectorAll('text')].map((e) => bezCudzyslowow(pierwszy(getComputedStyle(e).fontFamily.split(','), 'krój'))))];

export type PamiecKrojow = Map<string, Promise<string>>;

async function osadzoneKroje(svg: SVGSVGElement, pamiec: PamiecKrojow): Promise<string> {
  const reguly = krojeRysunku(svg).map((kroj) => {
    const jest = pamiec.get(kroj) ?? regulyKroju(kroj);
    pamiec.set(kroj, jest);

    return jest;
  });

  return (await Promise.all(reguly)).join('');
}

function polozenie(svg: SVGSVGElement): readonly [x: number, y: number, szerokosc: number, wysokosc: number] {
  if (svg.hasAttribute('viewBox')) {
    const { x, y, width, height } = svg.viewBox.baseVal;

    if (width > 0 && height > 0) return [x, y, width, height];
  }

  return [0, 0, svg.width.baseVal.value, svg.height.baseVal.value];
}

function kopiaZeStylami(zrodlo: SVGSVGElement): SVGSVGElement {
  const kopia = document.importNode(zrodlo, true);
  const oryginaly = zrodlo.querySelectorAll('*');

  for (const [i, el] of [...kopia.querySelectorAll('*')].entries()) {
    const styl = getComputedStyle(wymagane(oryginaly[i], 'element rysunku'));

    for (const nazwa of STYLE) el.setAttribute(nazwa, styl.getPropertyValue(nazwa));
    pomaluj(el, styl);

    for (const nazwa of el.getAttributeNames()) if (/^(class|style|role|tabindex|aria-|data-(?!pomocnicze))/.test(nazwa)) el.removeAttribute(nazwa);
  }

  for (const el of kopia.querySelectorAll('[data-pomocnicze]')) el.remove();

  for (const nazwa of kopia.getAttributeNames()) if (/^(class|style|role|tabindex|aria-|data-)/.test(nazwa)) kopia.removeAttribute(nazwa);

  return kopia;
}

function osPodSpodem(os: SVGSVGElement, { x, y, naX, naY }: { readonly x: number; readonly y: number; readonly naX: number; readonly naY: number }): SVGSVGElement {
  const kopia = kopiaZeStylami(os);
  const [w, h] = [os.width.baseVal.value, os.height.baseVal.value];

  for (const [nazwa, wartosc] of Object.entries({ x, y, width: w * naX, height: h * naY, viewBox: polozenie(os).join(' ') })) kopia.setAttribute(nazwa, String(wartosc));

  return kopia;
}

export async function samodzielnySvg(zrodlo: SVGSVGElement, { margines, podpis, tlo, os = null }: Ramka, pamiec: PamiecKrojow = new Map()): Promise<Blob> {
  const kopia = kopiaZeStylami(zrodlo);
  const [x, y, wUkladzie, hUkladzie] = polozenie(zrodlo);
  const [w, h] = [zrodlo.width.baseVal.value, zrodlo.height.baseVal.value];
  const [naX, naY] = [wUkladzie / w, hUkladzie / h];
  const pasek = podpis === null ? 0 : PODPIS_PX;
  const podSpodem = os?.height.baseVal.value ?? 0;
  const [szer, wys] = [w + 2 * margines, h + podSpodem + 2 * margines + pasek];
  const pole = { x: x - margines * naX, y: y - (margines + pasek) * naY, width: szer * naX, height: wys * naY };

  for (const [nazwa, wartosc] of Object.entries({ xmlns: SVG, width: szer, height: wys, viewBox: `${pole.x} ${pole.y} ${pole.width} ${pole.height}` })) kopia.setAttribute(nazwa, String(wartosc));
  const podpisOsi = os && osPodSpodem(os, { x, y: y + hUkladzie, naX, naY });
  const styl = getComputedStyle(zrodlo);
  const tytul = podpis === null ? [] : [element('text', { x, y: y - (PODPIS_PX - 8) * naY, fill: dlaKazdegoProgramu(styl.color), 'font-family': styl.fontFamily, 'font-size': styl.fontSize, 'font-weight': 600 }, podpis)];
  kopia.prepend(element('style', {}, await osadzoneKroje(zrodlo, pamiec)), element('rect', { ...pole, fill: tlo }), ...tytul);

  if (podpisOsi) kopia.append(podpisOsi);

  return new Blob([new XMLSerializer().serializeToString(kopia)], { type: 'image/svg+xml' });
}

export async function naPng(svg: Blob): Promise<Blob> {
  const obraz = new Image();
  obraz.src = await jakoAdresDanych(svg);
  await obraz.decode();
  const plotno = document.createElement('canvas');
  plotno.width = obraz.naturalWidth * SKALA_PNG;
  plotno.height = obraz.naturalHeight * SKALA_PNG;
  wymagane(plotno.getContext('2d'), 'rysowanie na płótnie').drawImage(obraz, 0, 0, plotno.width, plotno.height);

  return new Promise((gotowe, blad) => {
    plotno.toBlob((b) => (b ? gotowe(b) : blad(new Error('Przeglądarka nie utworzyła obrazu PNG.'))), 'image/png');
  });
}
