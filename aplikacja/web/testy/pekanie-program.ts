import { nowyProjekt, type Proba, type Projekt } from '@strzemie/silnik';
import { expect, vi } from 'vitest';

import type { CoWiadomo } from '../src/stan/pekanie.ts';
import type { ZWatku } from '../src/stan/pracownik.ts';
import type { KawalekProby, Zlecenie } from '../src/stan/zniszczenie.worker.ts';
import { pracownikWTescie, reczneWatki } from './reczny-watek.ts';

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

const watki = reczneWatki<Zlecenie, KawalekProby>();

const pracownik = pracownikWTescie<Zlecenie, KawalekProby>();

const oddane = new WeakMap<Zlecenie, number>();

const schowek = new Map<string, string>();

vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });

vi.stubGlobal('localStorage', { getItem: (klucz: string) => schowek.get(klucz) ?? null, setItem: (klucz: string, wartosc: string) => void schowek.set(klucz, wartosc), removeItem: (klucz: string) => void schowek.delete(klucz) });

await import('../src/stan/zniszczenie.worker.ts');

const znakZlecenia = (nazwa: Nazwa, zlecenie: Zlecenie): string => `${nazwa} ${zlecenie.co === 'proba' ? zlecenie.ruch : 'nosnosc'}`;

const policzone = new Map<string, readonly ZWatku<KawalekProby>[]>();

const czyjaProba = new Map<Proba, Nazwa>();

async function policzPrawdziwymKodem(nazwa: Nazwa, zlecenie: Zlecenie): Promise<void> {
  const przed = pracownik.wyslane.length;
  pracownik.zlec({ co: 'policz', pytanie: zlecenie });
  await vi.waitFor(() => expect(pracownik.wyslane.slice(przed).at(-1)?.co).toBe('calosc'), { timeout: 20_000 });
  const odpowiedzi = pracownik.wyslane.slice(przed);

  for (const w of odpowiedzi) {
    if ('wynik' in w && w.wynik.co === 'proba' && w.wynik.proba) czyjaProba.set(w.wynik.proba, nazwa);
  }

  policzone.set(znakZlecenia(nazwa, zlecenie), odpowiedzi);
}

for (const nazwa of NAZWY) {
  const projekt = BELKI[nazwa];
  await policzPrawdziwymKodem(nazwa, { co: 'nosnosc', projekt });
  await policzPrawdziwymKodem(nazwa, { co: 'proba', projekt, materialy: 'srednie', ruch: 'gdyPeka', nosnoscScinaniaRazy: 1 });
  await policzPrawdziwymKodem(nazwa, { co: 'proba', projekt, materialy: 'srednie', ruch: 'zawsze', nosnoscScinaniaRazy: 1 });
}

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

const { NAJDLUZEJ_MS, zbadaj } = await import('../src/stan/liczydlo.ts');

const { odwolajGestBelki, otworzProjekt, useProjekt, zakonczGest, zmienProjekt } = await import('../src/stan/projekt.ts');

const { useWidok } = await import('../src/stan/widok.ts');

const { cofnijNaEkranie, migawka, ponowNaEkranie } = await import('../src/stan/dokument.ts');

const { analizaProjektu } = await import('../src/stan/analiza.ts');

const { odpowiedz } = await import('../src/powloka/werdykt.ts');

const { mowiZeNiesie, moznaZgadywac, probaTej } = await import('../src/stan/pekanie.ts');

const { coWiadomoO, obejrzyjOdPoczatku, odpowiedzNaPytanie, zdanieBezFilmu, zdanieKoncowe, zdanieOPeknieciu, zgadnij } = await import('../src/stan/zniszczenie.ts');

const nazwaBelki = (projekt: Projekt): Nazwa => {
  const nazwa = NAZWY.find((n) => BELKI[n] === projekt);

  if (nazwa === undefined) throw new Error('Na ekranie jest belka spoza testu.');

  return nazwa;
};

const naStole = (): Zlecenie | null => watki.czekaja()[0] ?? null;

function oddaj(wiadomosc: ZWatku<KawalekProby>): void {
  const zlecenie = naStole();

  if (!zlecenie || !('wynik' in wiadomosc)) throw new Error('Wątek nie ma czego oddać.');
  oddane.set(zlecenie, (oddane.get(zlecenie) ?? 0) + 1);

  if (wiadomosc.co === 'calosc') watki.liczacy().oddaj(() => wiadomosc.wynik);
  else watki.liczacy().oddajKawalek(() => wiadomosc.wynik);
}

export function przychodzi(co: KawalekProby['co']): void {
  const zlecenie = naStole();
  const wiadomosc = zlecenie && policzone.get(znakZlecenia(nazwaBelki(zlecenie.projekt), zlecenie))?.[oddane.get(zlecenie) ?? 0];

  if (!wiadomosc || !('wynik' in wiadomosc) || wiadomosc.wynik.co !== co) throw new Error(`Wątek nie ma teraz wiadomości „${co}”.`);
  oddaj(wiadomosc);
}

function coPrzyjdzie(): KawalekProby['co'] | null {
  const zlecenie = naStole();

  if (!zlecenie) return null;

  if (zlecenie.co === 'nosnosc') return 'nosnosc';

  return (oddane.get(zlecenie) ?? 0) === 0 ? 'proba' : 'ruch';
}

export function wszystkoPrzychodzi(): void {
  for (let co = coPrzyjdzie(); co !== null; co = coPrzyjdzie()) przychodzi(co);
}

export const mija5Sekund = (): void => void vi.advanceTimersByTime(NAJDLUZEJ_MS);

function odPoczatku(awaria: () => void): void {
  const zlecenie = naStole();

  if (zlecenie) oddane.delete(zlecenie);
  awaria();
}

export const probaSieWywraca = (): void => odPoczatku(() => watki.liczacy().wywrocSie());

export function obliczeniaSieWykladaja(): void {
  probaSieWywraca();
  probaSieWywraca();
}

export function kodWatkuSieNieWczytuje(): void {
  odPoczatku(() => watki.liczacy().niePobierzKodu());
  odPoczatku(() => watki.liczacy().niePobierzKodu());
}

export const watekUstepuje = (): void => watki.liczacy().skonczPoKawalku();

export const zmien = (nazwa: Nazwa): void => zmienProjekt(() => BELKI[nazwa]);

export const otworz = (nazwa: Nazwa): void => otworzProjekt(BELKI[nazwa], null);

export const ciagnij = (nazwa: Nazwa): void => zmienProjekt(() => BELKI[nazwa], GEST);

export const pusc = zakonczGest;

export const odwolaj = (): void => odwolajGestBelki(GEST);

export const cofnij = cofnijNaEkranie;

export const ponow = ponowNaEkranie;

export const wskaz = (): void => odpowiedzNaPytanie(MIEJSCE_WYBORU[nazwaBelki(useProjekt.getState().projekt)]);

export const pokazOdRazu = (): void => odpowiedzNaPytanie(null);

export { migawka, zgadnij };

const wiadomo = () => coWiadomoO(useProjekt.getState().projekt);

const film = () => {
  const w = wiadomo();

  if (w.stan !== 'film') throw new Error('Na ekranie nie ma filmu.');

  return w.pokaz;
};

const KLATKA_S = 0.25;

const NAJDLUZSZY_FILM_S = 60;

export function filmDobiegaKonca(): void {
  if (!film().gra) throw new Error('Film stoi.');

  for (let s = 0; film().gra; s += KLATKA_S) {
    if (s > NAJDLUZSZY_FILM_S) throw new Error(`Film gra dłużej niż ${NAJDLUZSZY_FILM_S} s i nie dochodzi do końca.`);
    film().krok(KLATKA_S);
  }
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
  readonly liczy: { readonly co: KawalekProby['co']; readonly belka: Nazwa; readonly ustepuje: boolean } | null;
}

const czyja = (proba: Proba): Nazwa | '?' => czyjaProba.get(proba) ?? '?';

export function ekran(): Ekran {
  const [{ projekt, gest }, w, co] = [useProjekt.getState(), wiadomo(), coPrzyjdzie()];
  const [proba, zlecenie] = [probaTej(w), naStole()];

  return {
    belka: nazwaBelki(projekt), gest: gest !== null, gdzie: gdzie(), bezPytan: schowek.size > 0, stan: w.stan, mowiZeNiesie: mowiZeNiesie(w),
    wynik: proba && czyja(proba),
    wybor: !('wybor' in w) || w.wybor === null ? null : (NAZWY.find((n) => MIEJSCE_WYBORU[n] === w.wybor) ?? '?'),
    film: 'pokaz' in w ? { belka: czyja(w.pokaz.proba), koniec: w.pokaz.miejsce >= 1 } : null,
    dlaczegoBezFilmu: w.stan === 'bezFilmu' ? w.dlaczego : null, moznaZgadywac: moznaZgadywac(w),
    liczy: co && zlecenie && { co, belka: nazwaBelki(zlecenie.projekt), ustepuje: watki.liczacy().przerywany },
  };
}

function policzona() {
  const wynik = analizaProjektu(useProjekt.getState().projekt);

  if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');

  return wynik;
}

export function zdanieNaGorze(): string {
  const { model, pominiete, analiza: { sprawdzenia, zapas } } = policzona();

  return zdanieOPeknieciu(model, wiadomo()) ?? odpowiedz({ sprawdzenia, zapas, pominiete, niePeka: mowiZeNiesie(wiadomo()) }).zdanie;
}

export function zdaniePodBelka(): string | null {
  const [w, { model }] = [wiadomo(), policzona()];
  const zdanie = w.stan === 'film' ? zdanieKoncowe(model, w.pokaz, w.wybor) : zdanieBezFilmu(model, w);

  return zdanie?.replaceAll('\u202F', ' ') ?? null;
}

const ILE_WYPYCHA_Z_PAMIECI = 6;

const NIE_DO_ZBADANIA: ZWatku<KawalekProby> = { co: 'calosc', wynik: { co: 'proba', proba: null, powod: 'Belka na niby.' } };

export function zacznijOdNowa(nazwa: Nazwa): void {
  zakonczGest();

  while (naStole()) oddaj(NIE_DO_ZBADANIA);

  for (let i = 0; i < ILE_WYPYCHA_Z_PAMIECI; i += 1) {
    zbadaj('sprzatanie', { ...BELKI.mocna }, 'srednie', 'gdyPeka', () => {});
    oddaj(NIE_DO_ZBADANIA);
  }

  schowek.clear();
  useWidok.setState({ ...WIDOK.belka, x: null });
  otworz(nazwa);
}
