import type { Bajty } from '@strzemie/wymiana';
import { nazwaPliku } from '../api/klient.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import { pobierzPlik } from '../api/zapis.ts';
import { naPng, PIKSELI_NA_METR, samodzielnySvg, type PamiecKrojow } from './obraz.ts';
import { pelnaNazwa, znajdzRysunki, type Znaleziony } from './rysunki.ts';
import type { Wydanie } from './wydanie.ts';

export type Format = 'png' | 'svg';

export type Sposob = Format | 'kopiuj';

export interface RysunekDoZapisu {
  readonly svg: SVGSVGElement;
  readonly os?: SVGSVGElement | null;
  readonly naglowek: string | null;
  readonly plik: string;
}

const TYP = { png: 'image/png', svg: 'image/svg+xml' } as const;

const MARGINES_PX = 12;

const NIE_POWSTAL = 'Obraz nie powstał';

export const rysunkiStrony = (korzen: Element, nazwa: string): Znaleziony<SVGSVGElement>[] => znajdzRysunki(korzen, nazwa, (w): w is SVGSVGElement => w instanceof SVGSVGElement);

export const rysunkiZWydania = ({ kopia }: Wydanie, nazwa: string): RysunekDoZapisu[] => rysunkiStrony(kopia, nazwa).map((r) => ({ svg: r.svg, os: r.os, naglowek: r.naglowek, plik: pelnaNazwa(r) }));

const jakoSvg = ({ svg, os = null, naglowek }: RysunekDoZapisu, pamiec?: PamiecKrojow): Promise<Blob> => samodzielnySvg(svg, { margines: MARGINES_PX, podpis: naglowek, tlo: 'white', os }, pamiec);

const bajty = async (plik: Blob): Promise<Bajty> => new Uint8Array(await plik.arrayBuffer());

const wczytajPliki = () => import('@strzemie/wymiana');

async function trescPliku(rysunek: RysunekDoZapisu, format: Format, pamiec?: PamiecKrojow): Promise<Bajty> {
  const svg = await jakoSvg(rysunek, pamiec);

  if (format === 'svg') return bajty(svg);
  const { zGestoscia } = await wczytajPliki();

  return zGestoscia(await bajty(await naPng(svg)), PIKSELI_NA_METR);
}

async function kopiuj(rysunek: RysunekDoZapisu): Promise<void> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [TYP.png]: jakoSvg(rysunek).then(naPng) })]);
    powiadom({ tytul: 'Obraz skopiowany', opis: `${rysunek.plik}. Wklej go w swoim dokumencie.` });
  } catch {
    powiadom({ tytul: 'Przeglądarka nie pozwoliła skopiować obrazu', opis: 'Zapisz go jako PNG i wstaw do dokumentu z pliku.' });
  }
}

export async function oddajRysunek(rysunek: RysunekDoZapisu | null, sposob: Sposob): Promise<void> {
  if (!rysunek) {
    powiadom({ tytul: NIE_POWSTAL, opis: 'Kartki zmieniły się i nie ma już na nich tego rysunku. Otwórz listę jeszcze raz.' });

    return;
  }

  if (sposob === 'kopiuj') {
    await kopiuj(rysunek);

    return;
  }

  try {
    pobierzPlik(await trescPliku(rysunek, sposob), TYP[sposob], nazwaPliku(rysunek.plik, sposob));
  } catch {
    powiadom({ tytul: NIE_POWSTAL, opis: 'Spróbuj jeszcze raz.' });
  }
}

export async function pobierzWszystkie(wydanie: Wydanie, format: Format, nazwa: string): Promise<void> {
  const pamiec: PamiecKrojow = new Map();
  const pliki: [string, Bajty][] = [];

  try {
    for (const r of rysunkiZWydania(wydanie, nazwa)) pliki.push([nazwaPliku(r.plik, format), await trescPliku(r, format, pamiec)]);
    const { spakuj } = await wczytajPliki();
    pobierzPlik(await spakuj(pliki), 'application/zip', nazwaPliku(`${nazwa}, rysunki`, 'zip'));
  } catch {
    powiadom({ tytul: NIE_POWSTAL, opis: 'Spróbuj zapisać rysunki pojedynczo.' });
  }
}
