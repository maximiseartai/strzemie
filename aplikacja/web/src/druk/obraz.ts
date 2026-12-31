import { naHex } from '../ui/kolor.ts';

const STYLE = [
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'opacity', 'paint-order', 'text-anchor', 'dominant-baseline', 'font-family', 'font-size', 'font-weight', 'font-variant-numeric',
] as const;

const SVG = 'http://www.w3.org/2000/svg';

const SKALA_PNG = 4;

export interface Ramka {
  readonly margines: number;
  readonly podpis: string | null;
  readonly tlo: string;
}

const PODPIS_PX = 22;

const dlaKazdegoProgramu = (wartosc: string): string => (/^(oklab|color)\(/.test(wartosc) ? naHex(wartosc) : wartosc);

function element(nazwa: string, atrybuty: Readonly<Record<string, string | number>>, tresc = ''): SVGElement {
  const el = document.createElementNS(SVG, nazwa);

  for (const [k, v] of Object.entries(atrybuty)) el.setAttribute(k, String(v));
  el.textContent = tresc;

  return el;
}

function jakoAdresDanych(plik: Blob): Promise<string> {
  return new Promise((gotowe, blad) => {
    const czytnik = new FileReader();
    czytnik.addEventListener('load', () => gotowe(String(czytnik.result)), { once: true });
    czytnik.addEventListener('error', () => blad(new Error('Nie udało się odczytać obrazu.')), { once: true });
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

const krojeRysunku = (svg: SVGSVGElement): string[] => [...new Set([svg, ...svg.querySelectorAll('text')].map((e) => bezCudzyslowow(getComputedStyle(e).fontFamily.split(',')[0]!)))];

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
  const { x, y, width, height } = svg.viewBox.baseVal ?? { x: 0, y: 0, width: 0, height: 0 };

  return width > 0 && height > 0 ? [x, y, width, height] : [0, 0, svg.width.baseVal.value, svg.height.baseVal.value];
}

export async function samodzielnySvg(zrodlo: SVGSVGElement, { margines, podpis, tlo }: Ramka, pamiec: PamiecKrojow = new Map()): Promise<Blob> {
  const kopia = zrodlo.cloneNode(true) as SVGSVGElement;
  const oryginaly = zrodlo.querySelectorAll('*');

  for (const [i, el] of [...kopia.querySelectorAll('*')].entries()) {
    const styl = getComputedStyle(oryginaly[i]!);

    for (const nazwa of STYLE) el.setAttribute(nazwa, dlaKazdegoProgramu(styl.getPropertyValue(nazwa)));

    for (const nazwa of el.getAttributeNames()) if (/^(class|style|role|tabindex|aria-|data-(?!pomocnicze))/.test(nazwa)) el.removeAttribute(nazwa);
  }

  for (const el of kopia.querySelectorAll('[data-pomocnicze]')) el.remove();
  const [x, y, wUkladzie, hUkladzie] = polozenie(zrodlo);
  const [w, h] = [zrodlo.width.baseVal.value, zrodlo.height.baseVal.value];
  const [naX, naY] = [wUkladzie / w, hUkladzie / h];
  const pasek = podpis === null ? 0 : PODPIS_PX;
  const pole = { x: x - margines * naX, y: y - (margines + pasek) * naY, width: (w + 2 * margines) * naX, height: (h + 2 * margines + pasek) * naY };

  for (const nazwa of ['class', 'role', 'style']) kopia.removeAttribute(nazwa);
  kopia.setAttribute('xmlns', SVG);
  kopia.setAttribute('width', String(w + 2 * margines));
  kopia.setAttribute('height', String(h + 2 * margines + pasek));
  kopia.setAttribute('viewBox', `${pole.x} ${pole.y} ${pole.width} ${pole.height}`);
  const styl = getComputedStyle(zrodlo);
  const tytul = podpis === null ? [] : [element('text', { x, y: y - (PODPIS_PX - 8) * naY, fill: dlaKazdegoProgramu(styl.color), 'font-family': styl.fontFamily, 'font-size': styl.fontSize, 'font-weight': 600 }, podpis)];
  kopia.prepend(element('style', {}, await osadzoneKroje(zrodlo, pamiec)), element('rect', { ...pole, fill: tlo }), ...tytul);

  return new Blob([new XMLSerializer().serializeToString(kopia)], { type: 'image/svg+xml' });
}

export async function naPng(svg: Blob): Promise<Blob> {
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
