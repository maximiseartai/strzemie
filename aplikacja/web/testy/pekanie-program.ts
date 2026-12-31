import { nowyProjekt, type Proba, type Projekt } from '@strzemie/silnik';
import { vi } from 'vitest';

import type { Wiadomosc, Zlecenie } from '../src/stan/zniszczenie.worker.ts';

const NAZWY = ['mocna', 'slaba', 'krucha'] as const;

export type Nazwa = (typeof NAZWY)[number];

export type Miejsce = 'belka' | 'panel' | 'inny';

const GEST = 'przesun:sila';

function zSila(x: number, P: number, zmiana: Partial<Projekt['zbrojenie']> = {}, srednica?: number): Projekt {
  const projekt = nowyProjekt();
  const prety = projekt.zbrojenie.prety.map((p) => (srednica === undefined ? p : { ...p, srednica }));

  return { ...projekt, zbrojenie: { ...projekt.zbrojenie, prety, ...zmiana }, obciazenia: [{ id: 'sila', nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x, P, mimosrod: 0 }] };
}

export const BELKI: Readonly<Record<Nazwa, Projekt>> = {
  mocna: zSila(3, 2, {}, 6),
  slaba: zSila(3, 300),
  krucha: zSila(1.6, 200, { strzemiona: [] }, 25),
};

export const MIEJSCE_WYBORU: Readonly<Record<Nazwa, number>> = { mocna: 1, slaba: 2, krucha: 3 };

export const ZDANIE_O: Readonly<Record<Nazwa, string>> = {
  mocna: 'Belka pęka: prętów jest za mało',
  slaba: 'Belka pęka: beton się kruszy',
  krucha: 'Belka pęka: ścina się, bo nie ma strzemion',
};

export const ZA_CIENKA = 'Belka pęka, ale jest za cienka, żeby pokazać jak';

interface Zlecone {
  readonly watek: Watek;
  readonly zlecenie: Zlecenie;
  readonly oddane: number;
}

let zlecone: Zlecone | null = null;

class Watek {
  onmessage: ((zdarzenie: { readonly data: Wiadomosc }) => void) | null = null;

  onerror: (() => void) | null = null;

  postMessage(zlecenie: Zlecenie): void {
    zlecone = { watek: this, zlecenie, oddane: 0 };
  }

  terminate(): void {
    if (zlecone?.watek === this) zlecone = null;
  }
}

interface WnetrzeWatku {
  onmessage: ((zdarzenie: { readonly data: Zlecenie }) => void) | null;
  postMessage: (wiadomosc: Wiadomosc) => void;
}

const wyslane: Wiadomosc[] = [];

const wnetrze: WnetrzeWatku = { onmessage: null, postMessage: (wiadomosc) => void wyslane.push(wiadomosc) };

const schowek = new Map<string, string>();

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

vi.stubGlobal('Worker', Watek);

vi.stubGlobal('self', wnetrze);

vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });

vi.stubGlobal('localStorage', { getItem: (klucz: string) => schowek.get(klucz) ?? null, setItem: (klucz: string, wartosc: string) => void schowek.set(klucz, wartosc), removeItem: (klucz: string) => void schowek.delete(klucz) });

await import('../src/stan/zniszczenie.worker.ts');

const { NAJDLUZEJ_MS, zbadaj } = await import('../src/stan/liczydlo.ts');

const { otworzProjekt, useProjekt, zakonczGest, zmienProjekt } = await import('../src/stan/projekt.ts');

const { useWidok } = await import('../src/stan/widok.ts');

const { migawka } = await import('../src/stan/dokument.ts');

const { analizaProjektu } = await import('../src/stan/analiza.ts');

const { odpowiedz } = await import('../src/powloka/werdykt.ts');

const { odpowiedzNaPytanie, useZniszczenie, zdanieKoncowe, zgadnij } = await import('../src/stan/zniszczenie.ts');

const policzone = new Map<string, readonly Wiadomosc[]>();

const czyjaProba = new Map<Proba, Nazwa>();

const czyjMnoznik = new Map<number, Nazwa>();

const nazwaBelki = (projekt: Projekt): Nazwa => {
  const nazwa = NAZWY.find((n) => BELKI[n] === projekt);

  if (nazwa === undefined) throw new Error('Na ekranie jest belka spoza testu.');

  return nazwa;
};

function odpowiedziWatku(zlecenie: Zlecenie): readonly Wiadomosc[] {
  const nazwa = nazwaBelki(zlecenie.projekt);
  const klucz = `${nazwa} ${zlecenie.co === 'proba' ? zlecenie.ruch : 'nosnosc'}`;
  const gotowe = policzone.get(klucz);

  if (gotowe) return gotowe;
  wyslane.length = 0;
  wnetrze.onmessage?.({ data: zlecenie });
  const odpowiedzi = [...wyslane];

  for (const w of odpowiedzi) {
    if (w.co === 'proba' && w.proba) {
      czyjaProba.set(w.proba, nazwa);
      czyjMnoznik.set(w.proba.mnoznikGraniczny, nazwa);
    } else if (w.co === 'nosnosc' && w.mnoznik !== null) czyjMnoznik.set(w.mnoznik, nazwa);
  }

  policzone.set(klucz, odpowiedzi);

  return odpowiedzi;
}

function liczone(): Zlecone {
  if (!zlecone) throw new Error('Wątek niczego nie liczy.');

  return zlecone;
}

function oddaj(wiadomosc: Wiadomosc): void {
  const { watek, zlecenie, oddane } = liczone();
  zlecone = wiadomosc.koniec ? null : { watek, zlecenie, oddane: oddane + 1 };
  watek.onmessage?.({ data: wiadomosc });
}

export function przychodzi(co: Wiadomosc['co']): void {
  const { zlecenie, oddane } = liczone();
  const wiadomosc = odpowiedziWatku(zlecenie)[oddane];

  if (wiadomosc?.co !== co) throw new Error(`Wątek ma teraz wiadomość „${wiadomosc?.co ?? 'żadną'}”, a nie „${co}”.`);
  oddaj(wiadomosc);
}

function coPrzyjdzie(): Wiadomosc['co'] | null {
  if (!zlecone) return null;

  if (zlecone.zlecenie.co === 'nosnosc') return 'nosnosc';

  return zlecone.oddane === 0 ? 'proba' : 'ruch';
}

export function wszystkoPrzychodzi(): void {
  for (let co = coPrzyjdzie(); co !== null; co = coPrzyjdzie()) przychodzi(co);
}

export const mija5Sekund = (): void => void vi.advanceTimersByTime(NAJDLUZEJ_MS);

export function obliczeniaSieWykladaja(): void {
  const { watek } = liczone();
  zlecone = null;
  watek.onerror?.();
}

export const zmien = (nazwa: Nazwa): void => zmienProjekt(() => BELKI[nazwa]);

export const otworz = (nazwa: Nazwa): void => otworzProjekt(BELKI[nazwa], null);

export const ciagnij = (nazwa: Nazwa): void => zmienProjekt(() => BELKI[nazwa], GEST);

export const pusc = zakonczGest;

export const wskaz = (): void => odpowiedzNaPytanie(MIEJSCE_WYBORU[nazwaBelki(useProjekt.getState().projekt)]);

export const pokazOdRazu = (): void => odpowiedzNaPytanie(null);

export { migawka, zgadnij };

const film = () => {
  const { pokaz } = useZniszczenie.getState();

  if (!pokaz) throw new Error('Na ekranie nie ma filmu.');

  return pokaz;
};

export function filmDobiegaKonca(): void {
  if (!film().gra) throw new Error('Film stoi.');

  do film().krok(0.25); while (film().gra);
}

export function ogladajOdNowa(): void {
  if (useWidok.getState().widok === '3d') film().graj();
  else useWidok.getState().pekniecie?.odtworz?.();
}

const WIDOK = {
  belka: { strona: 'belka', widok: '3d', panel: null },
  panel: { strona: 'belka', widok: '3d', panel: 'przekroj' },
  inny: { strona: 'belka', widok: 'wykresy', panel: null },
} as const;

export const przejdz = (miejsce: Miejsce): void => useWidok.setState(WIDOK[miejsce]);

function gdzie(): Miejsce {
  const { strona, widok, panel } = useWidok.getState();

  if (strona !== 'belka' || widok !== '3d') return 'inny';

  return panel === null ? 'belka' : 'panel';
}

export interface Ekran {
  readonly belka: Nazwa;
  readonly gest: boolean;
  readonly gdzie: Miejsce;
  readonly bezPytan: boolean;
  readonly pytanie: boolean;
  readonly film: { readonly belka: Nazwa | '?'; readonly koniec: boolean } | null;
  readonly zdanie: string | null;
  readonly wybor: Nazwa | '?' | null;
  readonly wynik: Nazwa | '?' | null;
  readonly liczy: { readonly co: Wiadomosc['co']; readonly belka: Nazwa } | null;
}

export function ekran(): Ekran {
  const [{ projekt, gest }, { pytanie, pekniecie }, { pokaz, wybor, mnoznik }] = [useProjekt.getState(), useWidok.getState(), useZniszczenie.getState()];
  const co = coPrzyjdzie();

  return {
    belka: nazwaBelki(projekt), gest: gest !== null, gdzie: gdzie(), bezPytan: schowek.size > 0, pytanie: pytanie !== null,
    film: pokaz && { belka: czyjaProba.get(pokaz.proba) ?? '?', koniec: pokaz.miejsce >= 1 },
    zdanie: pekniecie?.zdanie ?? null,
    wybor: wybor === null ? null : (NAZWY.find((n) => MIEJSCE_WYBORU[n] === wybor) ?? '?'),
    wynik: mnoznik === null ? null : (czyjMnoznik.get(mnoznik) ?? '?'),
    liczy: co && { co, belka: nazwaBelki(liczone().zlecenie.projekt) },
  };
}

function policzona() {
  const wynik = analizaProjektu(useProjekt.getState().projekt);

  if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');

  return wynik;
}

export function zdanieOWytrzymalosci(): string {
  const { sprawdzenia, zapas } = policzona().analiza;

  return odpowiedz({ sprawdzenia, zapas, niePeka: (useZniszczenie.getState().mnoznik ?? 0) > 1 }).zdanie;
}

export const zdaniePodFilmem = (): string => zdanieKoncowe(policzona().model, film(), useZniszczenie.getState().wybor).replaceAll('\u202F', ' ');

const ILE_WYPYCHA_Z_PAMIECI = 6;

const NIE_DO_ZBADANIA: Wiadomosc = { co: 'proba', proba: null, powod: null, koniec: true };

export function zacznijOdNowa(nazwa: Nazwa): void {
  zakonczGest();

  while (coPrzyjdzie() !== null) oddaj(NIE_DO_ZBADANIA);

  for (let i = 0; i < ILE_WYPYCHA_Z_PAMIECI; i += 1) {
    zbadaj('sprzatanie', { ...BELKI.mocna }, 'srednie', 'gdyPeka', () => {});
    oddaj(NIE_DO_ZBADANIA);
  }

  otworzProjekt({ ...BELKI.mocna }, null);
  oddaj(NIE_DO_ZBADANIA);
  schowek.clear();
  useWidok.setState({ ...WIDOK.belka, pytanie: null, pekniecie: null, x: null });
  useZniszczenie.setState({ mnoznik: null, zbadana: null, pokaz: null, wybor: null });
  otworz(nazwa);
}
