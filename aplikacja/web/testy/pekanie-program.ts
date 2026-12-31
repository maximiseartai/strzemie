import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { nowyProjekt, type Proba, type Projekt, type PrzebiegZniszczenia } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import { expect, vi } from 'vitest';

import type { CoWiadomo } from '../src/stan/pekanie.ts';
import type { ZWatku } from '../src/stan/pracownik.ts';
import type { KawalekProby, Zlecenie } from '../src/stan/zniszczenie.worker.ts';
import { pracownikWTescie, reczneWatki } from './reczny-watek.ts';

export type Nazwa = (typeof NAZWY)[number];

export type Miejsce = 'belka' | 'panel' | 'inny';

export interface Wejscie {
  readonly otworz: (nazwa: Nazwa) => void;
  readonly zmien: (nazwa: Nazwa, gest?: string) => void;
  readonly ktora: (projekt: Projekt) => Nazwa | undefined;
}

const NAZWY = ['mocna', 'slaba', 'krucha'] as const;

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

vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), addEventListener: () => {} });

vi.stubGlobal('localStorage', { getItem: (klucz: string) => schowek.get(klucz) ?? null, setItem: (klucz: string, wartosc: string) => void schowek.set(klucz, wartosc), removeItem: (klucz: string) => void schowek.delete(klucz) });

await import('../src/stan/zniszczenie.worker.ts');

const { otworzTresc } = await import('../src/stan/dokument.ts');

const { odwolajGestBelki, otworzProjekt, useProjekt, zakonczGest, zmienProjekt } = await import('../src/stan/projekt.ts');

const { krokiTeczki } = await import('../src/stan/teczka.ts');

const { doProby, krokiUkladu } = await import('../src/stan/uklad.ts');

const { ostatniKrok } = await import('../src/proba/zdarzenia.ts');

const { utworzPola } = await import('../src/scena/pola.ts');

const { materialyRozpadu, utworzRozpad } = await import('../src/scena/rozpad.ts');

const { rysyZProby } = await import('../src/scena/rysy.ts');

const { utworzZasoby } = await import('../src/scena/shadery.ts');

const { otworzElement } = await import('../src/teczka/otworz.ts');

const { otworzRygiel } = await import('../src/uklad/otwarty-pret.ts');

const JAK_BELKA: Wejscie = {
  otworz: (nazwa) => otworzProjekt(BELKI[nazwa], null),
  zmien: (nazwa, gest) => zmienProjekt(() => BELKI[nazwa], gest),
  ktora: (projekt) => NAZWY.find((n) => BELKI[n] === projekt),
};

type Obciaz = (L: number) => { readonly x1: number; readonly x2: number; readonly q: number };

interface Element<D> {
  readonly dokument: D;
  readonly otworz: (dokument: D) => void;
  readonly podmien: (dokument: D, gest?: string) => void;
  readonly teraz: () => D | null;
  readonly przeciazenia: Readonly<Record<Exclude<Nazwa, 'mocna'>, Obciaz>>;
}

function jakElement<D>({ dokument, otworz, podmien, teraz, przeciazenia }: Element<D>): Wejscie {
  const znak = (nazwa: Nazwa): string => `za-duzo-${nazwa}`;

  const zPrzeciazeniem = (nazwa: Exclude<Nazwa, 'mocna'>): D => {
    otworz(dokument);
    const { x1, x2, q } = przeciazenia[nazwa](useProjekt.getState().projekt.belka.dlugosc);
    zmienProjekt((p) => ({ ...p, obciazenia: [...p.obciazenia, { id: znak(nazwa), nazwa: 'Za dużo', dzialanie: 'A', rodzaj: 'liniowe', x1, x2, q1: q, q2: q, mimosrod: 0 }] }));
    zakonczGest();

    return teraz() ?? expect.fail('Dokument zniknął z ekranu.');
  };

  const dokumenty: Readonly<Record<Nazwa, D>> = { mocna: dokument, slaba: zPrzeciazeniem('slaba'), krucha: zPrzeciazeniem('krucha') };

  return {
    otworz: (nazwa) => otworz(dokumenty[nazwa]),
    zmien: (nazwa, gest) => podmien(dokumenty[nazwa], gest),
    ktora: ({ obciazenia }) => NAZWY.find((n) => obciazenia.some((o) => o.id === znak(n))) ?? 'mocna',
  };
}

const naCalej = (q: number): Obciaz => (L) => ({ x1: 0, x2: L, q });

const naPierwszejPolowie = (q: number): Obciaz => (L) => ({ x1: 0, x2: L / 2, q });

const zeStropu = (id: string, q: number): Wejscie => jakElement({
  dokument: stropHali(), teraz: krokiTeczki.teraz, podmien: (t, gest) => krokiTeczki.zmien(() => t, gest),
  otworz: (t) => {
    otworzTresc(t, null);
    otworzElement(id);
  },
  przeciazenia: { slaba: naCalej(q), krucha: naPierwszejPolowie(2 * q) },
});

const WEJSCIA = {
  belka: () => JAK_BELKA,
  'płyta stropu': () => zeStropu('plyta', 60),
  'żebro stropu': () => zeStropu('zebro', 200),
  'podciąg stropu': () => zeStropu('podciag', 400),
  'rygiel ramy': () => jakElement({
    dokument: zbudujZaczatek('rama'), teraz: krokiUkladu.teraz, podmien: (u, gest) => krokiUkladu.zmien(() => u, gest),
    otworz: (u) => {
      otworzTresc(u, null);
      otworzRygiel('CD');
    },
    przeciazenia: { slaba: naCalej(400), krucha: naPierwszejPolowie(800) },
  }),
} satisfies Readonly<Record<string, () => Wejscie>>;

export type NazwaWejscia = keyof typeof WEJSCIA;

let wejscie: Wejscie = JAK_BELKA;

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

async function policzWszystkie(): Promise<void> {
  policzone.clear();

  for (const nazwa of NAZWY) {
    wejscie.otworz(nazwa);
    const projekt = doProby(useProjekt.getState().projekt);
    await policzPrawdziwymKodem(nazwa, { co: 'nosnosc', projekt });
    await policzPrawdziwymKodem(nazwa, { co: 'proba', projekt, materialy: 'srednie', ruch: 'gdyPeka', nosnoscScinaniaRazy: 1 });
    await policzPrawdziwymKodem(nazwa, { co: 'proba', projekt, materialy: 'srednie', ruch: 'zawsze', nosnoscScinaniaRazy: 1 });
  }
}

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

const { NAJDLUZEJ_MS, zbadaj } = await import('../src/stan/liczydlo.ts');

const { useWidok } = await import('../src/stan/widok.ts');

const { cofnijNaEkranie, migawka, ponowNaEkranie } = await import('../src/stan/dokument.ts');

const { analizaProjektu } = await import('../src/stan/analiza.ts');

const { odpowiedz } = await import('../src/powloka/werdykt.ts');

const { mowiZeNiesie, moznaZgadywac, probaTej } = await import('../src/stan/pekanie.ts');

const { coWiadomoO, obejrzyjOdPoczatku, odpowiedzNaPytanie, zdanieBezFilmu, zdanieKoncowe, zdanieOPeknieciu, zgadnij } = await import('../src/stan/zniszczenie.ts');

const nazwaBelki = (projekt: Projekt): Nazwa => {
  const nazwa = wejscie.ktora(projekt);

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

export const zmien = (nazwa: Nazwa): void => wejscie.zmien(nazwa);

export const otworz = (nazwa: Nazwa): void => wejscie.otworz(nazwa);

export const ciagnij = (nazwa: Nazwa): void => wejscie.zmien(nazwa, GEST);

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

const zasoby = utworzZasoby();

const materialy = materialyRozpadu(zasoby);

const narysowane = new WeakSet<Proba | PrzebiegZniszczenia>();

function razNaZawsze(co: Proba | PrzebiegZniszczenia, rysuj: () => void): void {
  if (narysowane.has(co)) return;
  rysuj();
  narysowane.add(co);
}

export function narysuj(): void {
  const w = wiadomo();

  if (w.stan !== 'pytanie' && w.stan !== 'film') return;
  const { model } = policzona();
  const pola = ostatniKrok(w.proba).pola;
  razNaZawsze(w.proba, () => void utworzPola(model, pola, null));

  if (w.stan === 'film') razNaZawsze(w.pokaz.przebieg, () => utworzRozpad(zasoby, materialy, model, w.pokaz.przebieg, w.pokaz.siatki, pola, rysyZProby(model, w.proba)).zwolnij());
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

function oddajResztki(): void {
  while (naStole()) oddaj(NIE_DO_ZBADANIA);
}

export async function wybierzWejscie(nazwa: NazwaWejscia): Promise<void> {
  oddajResztki();
  wejscie = WEJSCIA[nazwa]();
  oddajResztki();
  await policzWszystkie();
}

export function zacznijOdNowa(nazwa: Nazwa): void {
  zakonczGest();

  oddajResztki();

  for (let i = 0; i < ILE_WYPYCHA_Z_PAMIECI; i += 1) {
    zbadaj('sprzatanie', { ...BELKI.mocna }, 'srednie', 'gdyPeka', () => {});
    oddaj(NIE_DO_ZBADANIA);
  }

  schowek.clear();
  useWidok.setState({ ...WIDOK.belka, x: null });
  otworz(nazwa);
}

await policzWszystkie();
