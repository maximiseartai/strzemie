import { z } from 'zod';
import type { Tresc } from '@strzemie/dokumenty';
import { zmienDlugosc } from '@strzemie/edycja/belka';
import { belkaStalowaNaStart, ustawRozpietoscBelki } from '@strzemie/edycja/belka-stalowa';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { slupStartowy, ustawWysokosc } from '@strzemie/edycja/slup';
import { startowaStopa } from '@strzemie/edycja/stopa';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { GRANICE, projektStartowy } from '@strzemie/silnik';
import { ciezarPodlogi, dwaWarianty, jednaLiczba, teczkaZRzutu, zalozeniaDomyslne } from '@strzemie/strop';
import { GRANICE_BELKI_STALOWEJ, type WartosciParametrow } from '@strzemie/uklady';
import { klucze } from '@strzemie/silnik/krotki';
import { cel } from './cel.ts';
import { poprawnaTresc } from './czytnik.ts';
import { jakoTekst } from './rodzaje/typ.ts';
import { BladNarzedzia } from './typ.ts';
import { cudze, idy, zdanie } from './zdanie.ts';

type Wymiary = Record<string, number | string>;

interface Zaczatek {
  parametry: readonly { klucz: string; opis: string }[];
  zbuduj(w: Wymiary): Tresc;
}

const liczbaZ = (w: Wymiary, klucz: string, domyslnie: number, od: number, dokad: number): number => {
  const v = z.number().min(od).max(dokad).safeParse(w[klucz] ?? domyslnie);

  if (!v.success) throw new BladNarzedzia(zdanie`${cudze(klucz)} to liczba od ${od} do ${dokad}.`);

  return v.data;
};

const zPrzesuwania = (id: IdZaczatku): Zaczatek => ({
  parametry: ZACZATKI[id].parametry.map((p) => ({ klucz: p.klucz, opis: 'opcje' in p ? `${p.nazwa}: ${p.opcje.map((o) => o.wartosc).join('|')}` : `${p.nazwa}, ${p.jednostka || 'sztuki'}, od ${p.min} do ${p.max}` })),
  zbuduj: (w) => {
    const wartosci: WartosciParametrow = { ...ZACZATKI[id].start };

    for (const p of ZACZATKI[id].parametry) if (w[p.klucz] !== undefined) wartosci[p.klucz] = 'min' in p ? liczbaZ(w, p.klucz, 0, p.min, p.max) : jakoTekst(w[p.klucz], p.klucz, p.opcje.map((o) => o.wartosc));

    return zbudujZaczatek(id, wartosci);
  },
});

function strop(w: Wymiary): Tresc {
  const [a, b] = [liczbaZ(w, 'dlugosc', 18, 3, 60), liczbaZ(w, 'szerokosc', 12, 3, 60)];
  const brzeg = w.brzeg ?? 'sciany';

  if (brzeg !== 'sciany' && brzeg !== 'slupy') throw new BladNarzedzia(zdanie`„brzeg” to sciany albo slupy.`);
  const [wzdluz, wPoprzek] = dwaWarianty({ dlugosc: Math.max(a, b), szerokosc: Math.min(a, b), brzeg });
  const zalozenia = zalozeniaDomyslne();

  return teczkaZRzutu(w.podciagi === 'szerokosc' ? wPoprzek : wzdluz, { ...zalozenia, warstwy: jednaLiczba(liczbaZ(w, 'obciazenieStale', ciezarPodlogi(zalozenia.warstwy), 0, 50)), q: liczbaZ(w, 'obciazenieZmienne', zalozenia.q, 0, 50), oporGruntu: liczbaZ(w, 'oporGruntu', zalozenia.oporGruntu, 20, 2000), wysokoscSlupa: liczbaZ(w, 'wysokoscSlupa', zalozenia.wysokoscSlupa, 2, 12) });
}

export const ZACZATKI_NOWEGO = {
  belka: { parametry: [{ klucz: 'dlugosc', opis: 'm, od 0,2 do 60' }], zbuduj: (w) => zmienDlugosc(projektStartowy(), liczbaZ(w, 'dlugosc', 6, ...GRANICE.dlugoscBelki.zakres)) },
  belka_stalowa: { parametry: [{ klucz: 'rozpietosc', opis: `m, od ${GRANICE_BELKI_STALOWEJ.rozpietosc.join(' do ')}` }], zbuduj: (w) => ustawRozpietoscBelki(belkaStalowaNaStart(), liczbaZ(w, 'rozpietosc', 6, ...GRANICE_BELKI_STALOWEJ.rozpietosc)) },
  rama: zPrzesuwania('rama'),
  rama_pietrowa: zPrzesuwania('pietra'),
  rama_projektu: zPrzesuwania('projekt'),
  rama_3d: zPrzesuwania('rama3d'),
  kratownica: zPrzesuwania('kratownica'),
  luk: zPrzesuwania('luk'),
  ruszt: zPrzesuwania('ruszt'),
  slup: { parametry: [{ klucz: 'wysokosc', opis: 'm, od 1 do 20' }], zbuduj: (w) => ustawWysokosc(slupStartowy(), liczbaZ(w, 'wysokosc', 5, 1, 20)) },
  stopa: { parametry: [], zbuduj: () => startowaStopa() },
  strop: {
    parametry: [
      { klucz: 'dlugosc', opis: 'm' }, { klucz: 'szerokosc', opis: 'm' }, { klucz: 'brzeg', opis: 'sciany|slupy' }, { klucz: 'podciagi', opis: 'wzdłuż którego boku: dlugosc|szerokosc' }, { klucz: 'obciazenieStale', opis: 'kN/m², warstwy podłogi' },
      { klucz: 'obciazenieZmienne', opis: 'kN/m²' }, { klucz: 'oporGruntu', opis: 'kPa' }, { klucz: 'wysokoscSlupa', opis: 'm' },
    ],
    zbuduj: strop,
  },
  sciana: { parametry: [], zbuduj: () => scianaZOknem() },
  plyta: { parametry: [], zbuduj: () => plytaKwadratowa() },
} as const satisfies Record<string, Zaczatek>;

export type RodzajNowego = keyof typeof ZACZATKI_NOWEGO;

export const RODZAJE_NOWEGO = klucze(ZACZATKI_NOWEGO);

export function nowyDokument(rodzaj: RodzajNowego, wymiary: Wymiary, nazwa: string | undefined): Tresc {
  const wzor: Zaczatek = ZACZATKI_NOWEGO[rodzaj];
  const obce = Object.keys(wymiary).filter((k) => !wzor.parametry.some((p) => p.klucz === k));

  if (obce.length > 0) throw new BladNarzedzia(zdanie`${rodzaj} nie ma wymiarów: ${idy(obce)}. ${wzor.parametry.length > 0 ? zdanie`Są: ${idy(wzor.parametry.map((p) => p.klucz))}.` : 'Zmień je po otwarciu przez zmien.'}`);
  const tresc = wzor.zbuduj(wymiary);

  return poprawnaTresc(nazwa === undefined ? tresc : { ...tresc, nazwa });
}

export const rodzajNowego = (t: Tresc): string => cel(t).rodzaj;
