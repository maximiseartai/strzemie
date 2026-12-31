import { PISMO, PLYTKA, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import type { KtoraWartosc } from './gest.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Napis {
  id: string;
  ktora: KtoraWartosc;
  nazwyOdNajdluzszej: readonly (string | null)[];
  wartosc: string;
  dopisek: string | null;
  kotwica: number;
  waznosc: number;
  aktywny: boolean;
}

export interface Punkt {
  x: number;
  y: number;
}

interface Zajete {
  od: number;
  do: number;
}

export interface NapisNadSilami {
  napis: Napis;
  nazwa: string | null;
  szerokosc: number;
  x: number;
  rzad: number;
  przejsciaPrzezNizszeRzedy: readonly number[];
}

const MIEDZY_PODPISAMI = 8;

const PRZEJSCIE_LINII = 6;

const NAJWIECEJ_RZEDOW = 3;

const PRZERWA_RZEDOW = 6;

const CZESC_NA_NAZWY = 0.8;

export const WYS_RZEDU_PODPISOW = PLYTKA.wysokosc + PRZERWA_RZEDOW;

export const szerokoscPodpisu = (nazwa: string | null, tekst: string, dopisek: string | null): number =>
  Math.ceil([nazwa, tekst, dopisek].reduce((s, t) => (t ? s + szerokoscTekstu(t, PISMO) + 5 : s), 0) + 9);

export function wolneMiejsce(srodek: number, szerokosc: number, od: number, doo: number, zajete: readonly Zajete[]): number | null {
  const [min, max] = [od + szerokosc / 2, doo - szerokosc / 2];

  if (min > max) return null;
  const wZakresie = (x: number) => Math.min(Math.max(x, min), max);
  const wolny = (x: number) => zajete.every((z) => x + szerokosc / 2 <= z.od + 0.01 || x - szerokosc / 2 >= z.do - 0.01);

  return [srodek, ...zajete.flatMap((z) => [z.od - szerokosc / 2, z.do + szerokosc / 2])]
    .map(wZakresie)
    .toSorted((a, b) => Math.abs(a - srodek) - Math.abs(b - srodek))
    .find(wolny) ?? null;
}

const odNajwazniejszych = (a: Napis, b: Napis): number => Number(b.aktywny) - Number(a.aktywny) || b.waznosc - a.waznosc;

export function rozlozNadSilami(napisy: readonly Napis[], szerokosc: number, najwiecejRzedow = NAJWIECEJ_RZEDOW): NapisNadSilami[] {
  if (napisy.length === 0) return [];
  const odLewej = napisy.toSorted((a, b) => a.kotwica - b.kotwica);

  const zNazwa = (lista: readonly Napis[], stopien: number) => lista.map((napis) => {
    const nazwa = napis.nazwyOdNajdluzszej[Math.min(stopien, napis.nazwyOdNajdluzszej.length - 1)] ?? null;


    return { napis, nazwa, szerokosc: szerokoscPodpisu(nazwa, napis.wartosc, napis.dopisek) };
  });

  type Zmierzony = ReturnType<typeof zNazwa>[number];

  const mieszczaSie = (lista: readonly Zmierzony[], rzedow: number, miejsce: number) => Array.from({ length: rzedow }, (_, r) =>
    lista.reduce((s, v, i) => (i % rzedow < r ? s : s + (i % rzedow === r ? v.szerokosc : PRZEJSCIE_LINII) + MIEDZY_PODPISAMI), 0)).every((s) => s <= miejsce);

  const najdluzszaLista = Math.max(...napisy.map((n) => n.nazwyOdNajdluzszej.length));

  for (let stopien = 0; stopien < najdluzszaLista - 1; stopien++) {
    const nazwane = zNazwa(odLewej, stopien);

    if (mieszczaSie(nazwane, 1, szerokosc * CZESC_NA_NAZWY)) return ustawWRzedach(nazwane, 1, szerokosc);
  }

  const wedlugWaznosci = napisy.toSorted(odNajwazniejszych);

  for (let ile = napisy.length; ile > 0; ile--) {
    const zostaja = new Set(wedlugWaznosci.slice(0, ile));
    const krotkie = zNazwa(odLewej.filter((n) => zostaja.has(n)), najdluzszaLista);

    for (let rzedow = 1; rzedow <= najwiecejRzedow; rzedow++) {
      if (mieszczaSie(krotkie, rzedow, szerokosc - MIEDZY_PODPISAMI)) return ustawWRzedach(krotkie, rzedow, szerokosc);
    }
  }

  return [];
}

type NapisWRzedzie = Omit<NapisNadSilami, 'przejsciaPrzezNizszeRzedy'> & { readonly przejsciaPrzezNizszeRzedy: number[] };

function ustawWRzedach(lista: readonly { napis: Napis; nazwa: string | null; szerokosc: number }[], rzedow: number, szerokosc: number): NapisNadSilami[] {
  const wynik = lista.map((v, i): NapisWRzedzie => ({ ...v, x: v.napis.kotwica, rzad: i % rzedow, przejsciaPrzezNizszeRzedy: [] }));

  for (let r = 0; r < rzedow; r++) {
    const wTymRzedzie = wynik.filter((v) => v.rzad >= r);

    const x = rozsun(
      wTymRzedzie.map((v) => ({ srodek: v.x, rozmiar: v.rzad === r ? v.szerokosc : PRZEJSCIE_LINII, waga: v.napis.aktywny ? 1000 : 1 })),
      2, szerokosc - 2, MIEDZY_PODPISAMI,
    );

    wTymRzedzie.forEach((v, i) => {
      v.x = wymagane(x[i], 'położenie');

      if (v.rzad > r) v.przejsciaPrzezNizszeRzedy.push(wymagane(x[i], 'położenie'));
    });
  }

  return wynik;
}

export function drogaDoPodpisu(p: NapisNadSilami, koniec: Punkt, ySpoduRzedu: (rzad: number) => number, wachlarz: number): Punkt[] {
  const przystanki = [...p.przejsciaPrzezNizszeRzedy, p.x];

  return [
    koniec,
    { x: koniec.x, y: Math.min(ySpoduRzedu(0) + wachlarz, koniec.y) },
    ...przystanki.flatMap((x, r) => [{ x, y: ySpoduRzedu(r) }, ...(r < przystanki.length - 1 ? [{ x, y: ySpoduRzedu(r) - PLYTKA.wysokosc }] : [])]),
  ];
}
