/** Skąd patrzy kamera na stopę. Cała bryła z siłą i naciskiem mieści się w wolnym miejscu, a w trakcie ruchu obraz stoi. */
import type { IdWidoku } from '../scena/kadr.ts';
import { useUklad } from '../stan/uklad.ts';
import { obrazUstawionyRecznie, patrzZ, stanObraz, ustawNoweMiejsce, ustawObraz, useKamera } from '../kamera/ekran.ts';
import type { Ogladane, Okno } from '../kamera/prawo.ts';
import { rownolegle, trojkatyPudla, type OgladaneRownolegle } from '../kamera/rownolegla.ts';
import { katyKamery, KIERUNKI_KAMERY, rzut } from '../kamera/rzut.ts';
import { poleTekstu } from '../ui/etykiety.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import { POBOCZE } from './bryla.ts';
import { podpisyNacisku } from './podpisy.ts';
import { glebokoscNacisku, nadStopa, nowaSkala, obraz, type Obraz } from './przestrzen.ts';
import { stanStopy, ustaw } from './stan.ts';

let okno: Okno = { szer: 800, wys: 600, lewo: 0, prawo: 0, dol: 0 };

let telefon = false;

/** Strzałka siły i jej wartość stoją nad słupem, a liczba nacisku pod wykresem, px. Na telefonie każdy piksel wysokości należy do stopy. */
const STRZALKA = { duza: 72, mala: 40 } as const;

export const strzalka = (t: boolean): number => (t ? STRZALKA.mala : STRZALKA.duza);

/** Niżej jest tylko obok otwartej listy warunków na telefonie, a tam czyta się listę, px. */
export const NAJNIZSZY_RYSUNEK = 240;

function rogi(o: Obraz, skala: number): Punkt[] {
  const [p] = o.stopa.stopnie as [Obraz['stopa']['stopnie'][number]];
  const m = 0.6 * POBOCZE * Math.max(p.L, p.B);
  const naOkolo = (a: number, b: number, y: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => ({ x: s! * a, y, z: t! * b }));
  const gleboko = glebokoscNacisku(o, skala)(Math.min(nowaSkala(o), skala));
  const s = o.stopa.przesuniecie;

  return [...naOkolo(p.L / 2 + m, p.B / 2 + m, 0), ...naOkolo(p.L / 2, p.B / 2, -gleboko), ...naOkolo(p.L / 2, p.B / 2, o.h), { x: s.L, y: o.h + nadStopa(o), z: s.B }];
}

export function ogladanaStopa(o: Obraz, skala: number, naTelefonie: boolean): OgladaneRownolegle {
  const [p] = o.stopa.stopnie as [Obraz['stopa']['stopnie'][number]];
  const { przesuniecie: s } = o.stopa;
  const boki = naTelefonie ? 28 : 56;

  return rownolegle({
    punkty: rogi(o, skala),
    czesci: [
      ...trojkatyPudla({ x: -p.L / 2, y: 0, z: -p.B / 2 }, { x: p.L / 2, y: o.h, z: p.B / 2 }),
      ...trojkatyPudla({ x: s.L - o.c.L / 2, y: o.h, z: s.B - o.c.B / 2 }, { x: s.L + o.c.L / 2, y: o.h + nadStopa(o), z: s.B + o.c.B / 2 }),
    ],
    marginesy: { lewo: boki, prawo: boki, gora: strzalka(naTelefonie) + (naTelefonie ? 24 : 40), dol: naTelefonie ? 20 : 28 },
    znacznik: { telefon: naTelefonie, nadDolemRysunku: 0, napisy: (k) => podpisyNacisku({ o, k, skala, E: (x, y, z) => rzut(k)({ x, y, z }) }).map(poleTekstu) },
    naciagniecie: naTelefonie ? 10 : 20, najwiecejPxNaMetr: 420, najmniejszyWycinek: 0.3,
  });
}

function rzeczNaEkranie(): Ogladane | null {
  const { uklad } = useUklad.getState();
  const { kombinacja, skala } = stanStopy();

  return uklad && ogladanaStopa(obraz(uklad, kombinacja), skala, telefon);
}

const strona = () => {
  const { widok } = stanStopy();

  return katyKamery(widok ? KIERUNKI_KAMERY[widok] : useKamera.getState());
};

export function ustawMiejsce(nowe: Okno, naTelefonie: boolean, { pierwszyRaz, krawedzWReku }: { pierwszyRaz: boolean; krawedzWReku: boolean }): void {
  okno = nowe;
  telefon = naTelefonie;
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawNoweMiejsce(okno, rzecz, { krawedzWReku: krawedzWReku || pierwszyRaz });

  if (pierwszyRaz) stanObraz(strona());
}

export function pokazCalosc(): void {
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawObraz(okno, rzecz, { obrazStoi: true });
  patrzZ(strona());
}

export function patrz(widok: IdWidoku): void {
  ustaw({ widok });
  pokazCalosc();
}

export function podjedzGdyTrzeba(): void {
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawObraz(okno, rzecz, { obrazStoi: true });

  if (useKamera.getState().czesc && !obrazUstawionyRecznie()) pokazCalosc();
}
