import { zapiszDocx, type Blok, type Wezel } from '@strzemie/wymiana';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import { naPng, samodzielnySvg, type PamiecKrojow } from '../druk/obraz.ts';
import { MM } from '../prety/arkusz.ts';
import { blokiSekcji, type RysunekZTresci } from './z-tresci.ts';
import { wPare } from '@strzemie/silnik/krotki';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const NA_BIALYM = { margines: 2, podpis: null, tlo: 'white' } as const;

export interface DoWorda {
  readonly nazwa: string;
  readonly norma: string;
  readonly sekcje: readonly { readonly element: Element; readonly odNowejStrony: boolean }[];
}

function naEkranie(rysunek: Wezel): SVGSVGElement {
  if (!(rysunek instanceof SVGSVGElement)) throw new Error('Rysunek do Worda nie jest elementem SVG.');

  return rysunek;
}

async function obraz(rysunek: RysunekZTresci, pamiec: PamiecKrojow): Promise<Blok> {
  const { opis, nazwa, podpis } = rysunek;
  const [svg, os] = [naEkranie(rysunek.svg), rysunek.os && naEkranie(rysunek.os)];
  const png = await naPng(await samodzielnySvg(svg, { ...NA_BIALYM, os }, pamiec));
  const [szerokoscMm, wysokoscMm] = wPare([svg.width.baseVal.value, svg.height.baseVal.value + (os?.height.baseVal.value ?? 0)], (px) => (px + 2 * NA_BIALYM.margines) / MM);

  return { rodzaj: 'rysunek', png: new Uint8Array(await png.arrayBuffer()), szerokoscMm, wysokoscMm, opis, podpis: podpis ?? nazwa };
}

export async function pobierzDoWorda({ nazwa, norma, sekcje }: DoWorda): Promise<void> {
  const pamiec: PamiecKrojow = new Map();
  const bloki: Blok[] = [];

  for (const { element, odNowejStrony } of sekcje) {
    for (const b of blokiSekcji(element, odNowejStrony)) bloki.push(b.rodzaj === 'rysunek' ? await obraz(b, pamiec) : b);
  }

  pobierzPlik(await zapiszDocx({ tytul: nazwa, naglowek: nazwa, stopka: norma, bloki }), DOCX, nazwaPliku(nazwa, 'docx'));
}
