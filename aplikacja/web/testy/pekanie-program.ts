import { nowyProjekt, type Proba, type Projekt } from '@strzemie/silnik';
import { vi } from 'vitest';

import type { CoWiadomo } from '../src/stan/pekanie.ts';
import type { Wiadomosc, Zlecenie } from '../src/stan/zniszczenie.worker.ts';
import { reczneWatki } from './reczny-watek.ts';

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

const watki = reczneWatki<Zlecenie, Wiadomosc>();

const oddane = new WeakMap<Zlecenie, number>();

interface WnetrzeWatku {
  onmessage: ((zdarzenie: { readonly data: Zlecenie }) => void) | null;
  postMessage: (wiadomosc: Wiadomosc) => void;
}

const wyslane: Wiadomosc[] = [];

const wnetrze: WnetrzeWatku = { onmessage: null, postMessage: (wiadomosc) => void wyslane.push(wiadomosc) };

const schowek = new Map<string, string>();

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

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

const { mowiZeNiesie, moznaZgadywac, probaTej } = await import('../src/stan/pekanie.ts');

const { coWiadomoO, obejrzyjOdPoczatku, odpowiedzNaPytanie, zdanieBezFilmu, zdanieKoncowe, zdanieOPeknieciu, zgadnij } = await import('../src/stan/zniszczenie.ts');

const policzone = new Map<string, readonly Wiadomosc[]>();

const czyjaProba = new Map<Proba, Nazwa>();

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
    if (w.co === 'proba' && w.proba) czyjaProba.set(w.proba, nazwa);
  }

  policzone.set(klucz, odpowiedzi);

  return odpowiedzi;
}

const naStole = (): Zlecenie | null => watki.czekaja()[0] ?? null;

function oddaj(policz: (zlecenie: Zlecenie) => Wiadomosc): void {
  const zlecenie = naStole();

  if (!zlecenie) throw new Error('Wątek niczego nie liczy.');
  const wiadomosc = policz(zlecenie);
  oddane.set(zlecenie, (oddane.get(zlecenie) ?? 0) + 1);

  if (wiadomosc.koniec) watki.liczacy().oddaj(() => wiadomosc);
  else watki.liczacy().oddajKawalek(() => wiadomosc);
}

export function przychodzi(co: Wiadomosc['co']): void {
  oddaj((zlecenie) => {
    const wiadomosc = odpowiedziWatku(zlecenie)[oddane.get(zlecenie) ?? 0];

    if (wiadomosc?.co !== co) throw new Error(`Wątek ma teraz wiadomość „${wiadomosc?.co ?? 'żadną'}”, a nie „${co}”.`);

    return wiadomosc;
  });
}

function coPrzyjdzie(): Wiadomosc['co'] | null {
  const zlecenie = naStole();

  if (!zlecenie) return null;

  if (zlecenie.co === 'nosnosc') return 'nosnosc';

  return (oddane.get(zlecenie) ?? 0) === 0 ? 'proba' : 'ruch';
}

export function wszystkoPrzychodzi(): void {
  for (let co = coPrzyjdzie(); co !== null; co = coPrzyjdzie()) przychodzi(co);
}

export const mija5Sekund = (): void => void vi.advanceTimersByTime(NAJDLUZEJ_MS);

export const obliczeniaSieWykladaja = (): void => watki.liczacy().wywrocSie();

export const kodWatkuSieNieWczytuje = (): void => watki.liczacy().niePobierzKodu();

export const zmien = (nazwa: Nazwa): void => zmienProjekt(() => BELKI[nazwa]);

export const otworz = (nazwa: Nazwa): void => otworzProjekt(BELKI[nazwa], null);

export const ciagnij = (nazwa: Nazwa): void => zmienProjekt(() => BELKI[nazwa], GEST);

export const pusc = zakonczGest;

export const wskaz = (): void => odpowiedzNaPytanie(MIEJSCE_WYBORU[nazwaBelki(useProjekt.getState().projekt)]);

export const pokazOdRazu = (): void => odpowiedzNaPytanie(null);

export { migawka, zgadnij };

const wiadomo = () => coWiadomoO(useProjekt.getState().projekt);

const film = () => {
  const w = wiadomo();

  if (w.stan !== 'film') throw new Error('Na ekranie nie ma filmu.');

  return w.pokaz;
};

export function filmDobiegaKonca(): void {
  if (!film().gra) throw new Error('Film stoi.');

  do film().krok(0.25); while (film().gra);
}

export function ogladajOdNowa(): void {
  if (useWidok.getState().widok === '3d') film().graj();
  else obejrzyjOdPoczatku(film());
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
  readonly stan: CoWiadomo['stan'];
  readonly mowiZeNiesie: boolean;
  readonly wynik: Nazwa | '?' | null;
  readonly wybor: Nazwa | '?' | null;
  readonly film: { readonly belka: Nazwa | '?'; readonly koniec: boolean } | null;
  readonly dlaczegoBezFilmu: string | null;
  readonly moznaZgadywac: boolean;
  readonly liczy: { readonly co: Wiadomosc['co']; readonly belka: Nazwa } | null;
}

const czyja = (proba: Proba): Nazwa | '?' => czyjaProba.get(proba) ?? '?';

export function ekran(): Ekran {
  const [{ projekt, gest }, w, co] = [useProjekt.getState(), wiadomo(), coPrzyjdzie()];
  const [proba, zlecenie] = [probaTej(w), naStole()];

  return {
    belka: nazwaBelki(projekt), gest: gest !== null, gdzie: gdzie(), bezPytan: schowek.size > 0, stan: w.stan, mowiZeNiesie: mowiZeNiesie(w),
    wynik: proba && czyja(proba),
    wybor: !('wybor' in w) || w.wybor === null ? null : (NAZWY.find((n) => MIEJSCE_WYBORU[n] === w.wybor) ?? '?'),
    film: w.stan === 'film' ? { belka: czyja(w.pokaz.proba), koniec: w.pokaz.miejsce >= 1 } : null,
    dlaczegoBezFilmu: w.stan === 'bezFilmu' ? w.dlaczego : null, moznaZgadywac: moznaZgadywac(w),
    liczy: co && zlecenie && { co, belka: nazwaBelki(zlecenie.projekt) },
  };
}

function policzona() {
  const wynik = analizaProjektu(useProjekt.getState().projekt);

  if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');

  return wynik;
}

export function zdanieNaGorze(): string {
  const { model, analiza: { sprawdzenia, zapas } } = policzona();

  return zdanieOPeknieciu(model, wiadomo()) ?? odpowiedz({ sprawdzenia, zapas, niePeka: mowiZeNiesie(wiadomo()) }).zdanie;
}

export function zdaniePodBelka(): string {
  const [w, { model }] = [wiadomo(), policzona()];
  const zdanie = w.stan === 'bezFilmu' ? zdanieBezFilmu(model, w) : zdanieKoncowe(model, film(), w.stan === 'film' ? w.wybor : null);

  return zdanie.replaceAll('\u202F', ' ');
}

const ILE_WYPYCHA_Z_PAMIECI = 6;

const NIE_DO_ZBADANIA: Wiadomosc = { co: 'proba', proba: null, powod: null, koniec: true };

export function zacznijOdNowa(nazwa: Nazwa): void {
  zakonczGest();

  while (naStole()) oddaj(() => NIE_DO_ZBADANIA);

  for (let i = 0; i < ILE_WYPYCHA_Z_PAMIECI; i += 1) {
    zbadaj('sprzatanie', { ...BELKI.mocna }, 'srednie', 'gdyPeka', () => {});
    oddaj(() => NIE_DO_ZBADANIA);
  }

  schowek.clear();
  useWidok.setState({ ...WIDOK.belka, x: null });
  otworz(nazwa);
}
