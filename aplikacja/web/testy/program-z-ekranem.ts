import { setImmediate as nastepnyObrot } from 'node:timers/promises';
import { createRoot, flushSync } from '@react-three/fiber';
import { createElement, type RefObject } from 'react';
import { vi } from 'vitest';
import { z } from 'zod';
import { zJson, type Json } from '@strzemie/edycja/json';
import { zObwiednia } from '@strzemie/edycja/schematy';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { pustyUklad } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Tresc } from '@strzemie/dokumenty';
import { idStopy } from '@strzemie/edycja/nazwy';
import type { Polecenie as PolecenieAgenta } from '@strzemie/narzedzia/okno';
import type { Miejsce } from '@strzemie/obrona';
import { projektStartowy } from '@strzemie/silnik';
import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import { ID_SLUPA, ramaWKombinacjach, zestawienieRygli, type Uklad } from '@strzemie/uklady';
import { ustawEkran } from '../src/agent/ekran.ts';
import { wykonaj } from '../src/agent/okno.ts';
import type { Polecenie, Pulpit, Wiadomosc } from '../src/api/pulpit-umowa.ts';
import { powrotStad } from '../src/api/obok.ts';
import { jestZapisany, nowaKonstrukcja, otworzPlik, rozwiazKonflikt, useZapis, zapisz } from '../src/api/zapis.ts';
import { otworzKartki, zamknijKartki } from '../src/druk/okno-kartek.ts';
import * as modulPowiadomien from '../src/api/powiadomienia.tsx';
import { drukuj, usePodglad, type Podglad, type Wyjscie } from '../src/druk/zlecenia.ts';
import { pokazWObliczeniach } from '../src/obrona/otworz.ts';
import { silyNaStope } from '../src/slup/na-stope.ts';
import { otworzSlupRamy } from '../src/slup/otworz.ts';
import { wynikSlupa } from '../src/slup/wynik.ts';
import { otworzSlupPodpory } from '../src/slup/z-belki.ts';
import { analizaProjektu } from '../src/stan/analiza.ts';
import { cofnijNaEkranie, dokument, otworzTresc, zakoncz, zmienNazwe } from '../src/stan/dokument.ts';
import { useProjekt } from '../src/stan/projekt.ts';
import { jestSamymSlupem, otworzUklad, useUklad, zakonczGestUkladu, zamknijElement, zmienUklad } from '../src/stan/uklad.ts';
import { otworzZakladke, useWidok, type WidokBelki } from '../src/stan/widok.ts';
import { wydruk, type Wydruk } from '../src/stan/wydruk.ts';
import { otworzStopeRamy, otworzZeSlupa, wroc } from '../src/stopa/otworz.ts';
import { otworzPretRamy, otworzRygielZKombinacja } from '../src/uklad/otworz.ts';
import { rysowanie, ustaw } from '../src/uklad/stan.ts';
import { ustawMiejsce } from '../src/uklad/widok.ts';

export const RYGIEL = 'DE';

export const SLUP = 'BE';

export const WEZEL_STOPY = 'B';

export const RAMA: Uklad = zeStopaRamy(zObwiednia(zbudujZaczatek('projekt')), WEZEL_STOPY);

export const Z_PLIKU = 'Z pliku';

const KLATKA_MS = 16;

const NAJWIECEJ_KLATEK = 2000;

const NAJWIECEJ_OBROTOW = 2000;

const NAJWIECEJ_KROKOW = 50;

const OKNO_RYSUNKU = { szer: 1400, wys: 800, lewo: 320, prawo: 0, dol: 0 } as const;

export function wymagany<T>(wartosc: T | null | undefined, co: string): T {
  if (wartosc === null || wartosc === undefined) throw new Error(`Brakuje: ${co}.`);

  return wartosc;
}

const zWyslane = z.object({ projekt: zJson, rewizja: z.number().optional(), id: z.string().optional() });

const zBody = z.string();

const zNazwane = z.looseObject({ nazwa: z.string() });

const BEZ_KARTY_GRAFICZNEJ = { render: () => undefined, setSize: () => undefined, setPixelRatio: () => undefined, dispose: () => undefined, shadowMap: {}, xr: { addEventListener: () => undefined, removeEventListener: () => undefined } };

const nazwa = (projekt: Json): string => {
  const o = odczytaj(zNazwane, projekt);

  return o.ok ? o.dane.nazwa : '';
};

function zNazwa(tresc: Tresc, nowa: string): Json {
  const o = odczytajJson(zJson, JSON.stringify({ ...tresc, nazwa: nowa }));

  if (!o.ok) throw new Error(o.powod);

  return o.dane;
}

interface Wpis {
  readonly id: string;
  readonly rewizja: number;
  readonly projekt: Json;
}

type Siec = 'działa' | 'nie odpowiada';

class Serwer {
  readonly wpisy = new Map<string, Wpis>();

  siec: Siec = 'działa';

  private przepustki = Number.POSITIVE_INFINITY;

  private readonly czekaja: (() => void)[] = [];

  readonly odpowiedz = async (adres: string, { method = 'GET', body }: RequestInit = {}): Promise<Response> => {
    await this.przejdz();

    if (this.siec === 'nie odpowiada') throw new TypeError('fetch failed');
    const id = adres.split('/')[3];

    if (method === 'GET') return Response.json(id === undefined ? [...this.wpisy.values()].map(this.pokaz) : this.pokaz(wymagany(this.wpisy.get(id), 'projekt na liście')));
    const wyslane = odczytajJson(zWyslane, zBody.parse(body));

    if (!wyslane.ok) return Response.json({}, { status: 400 });
    const stary = id === undefined ? undefined : this.wpisy.get(id);

    if (stary && stary.rewizja !== wyslane.dane.rewizja) return Response.json({ aktualny: this.pokaz(stary) }, { status: 409 });
    const nowy: Wpis = { id: id ?? wymagany(wyslane.dane.id, 'numer nowego projektu'), rewizja: (stary?.rewizja ?? 0) + 1, projekt: wyslane.dane.projekt };
    this.wpisy.set(nowy.id, nowy);

    return Response.json(this.pokaz(nowy), { status: stary ? 200 : 201 });
  };

  get ktosCzeka(): boolean { return this.czekaja.length > 0; }

  zatrzymaj(): void {
    this.przepustki = 0;
  }

  przepusc(ile = Number.POSITIVE_INFINITY): void {
    const wpuszczeni = this.czekaja.splice(0, ile);
    this.przepustki = ile - wpuszczeni.length;

    for (const dalej of wpuszczeni) dalej();
  }

  private async przejdz(): Promise<void> {
    if (this.przepustki > 0) this.przepustki -= 1;
    else await new Promise<void>((dalej) => { this.czekaja.push(dalej); });
  }

  zapiszZInnegoOkna(id: string, projekt: Json): void {
    const { rewizja } = wymagany(this.wpisy.get(id), 'projekt na liście');
    this.wpisy.set(id, { id, rewizja: rewizja + 1, projekt });
  }

  nazwy(): string[] {
    return [...this.wpisy.values()].map((w) => nazwa(w.projekt));
  }

  private readonly pokaz = ({ id, rewizja, projekt }: Wpis) => ({ id, rewizja, projekt, nazwa: nazwa(projekt), zmieniono: '2026-12-31T00:00:00Z' });
}

class PamiecKarty implements Storage {
  readonly wpisy = new Map<string, string>();

  get length(): number { return this.wpisy.size; }

  key(nr: number): string | null { return [...this.wpisy.keys()][nr] ?? null; }

  getItem(klucz: string): string | null { return this.wpisy.get(klucz) ?? null; }

  setItem(klucz: string, wartosc: string): void { this.wpisy.set(klucz, wartosc); }

  removeItem(klucz: string): void { this.wpisy.delete(klucz); }

  clear(): void { this.wpisy.clear(); }
}

const OtwartyPodglad = (podglad: Podglad): null => {
  usePodglad(podglad);

  return null;
};

type StanKartek = 'brak' | 'ukladaja' | 'gotowe';

export interface Widac {
  readonly dok: string;
  readonly strona: string;
  readonly widok: string;
  readonly pret: boolean;
  readonly slup: boolean;
  readonly stopa: boolean;
  readonly podjezdza: string;
  readonly kartki: StanKartek;
  readonly doZapisania: number;
  readonly pytanieO: string;
  readonly skutek: string;
  readonly wyszlo: readonly string[];
}

export type Cel = Pick<Widac, 'widok' | 'pytanieO'>;

interface Wersja {
  readonly tresc: Tresc;
  readonly okno: Wydruk | null;
  readonly zakres: number;
}

const ZDANIA = new Set(['Nic nie wydrukowano', 'Plik PDF nie powstał', 'Zamknięto podgląd', 'Najpierw wybierz, co chcesz policzyć', 'Najpierw coś narysuj']);

const NIC = 'nic';

const PODJAZD: ReadonlyMap<string | null, string> = new Map([[RYGIEL, 'rygiel'], [SLUP, 'slup']]);

const DZIAL = 'zginanie';

const ODLOZONE = 'strzemie.czeka.';

const elementNaNiby = () => ({ parentElement: null, append: () => undefined, setAttribute: () => undefined, remove: () => undefined });

const trescKartek = (): Tresc => (wydruk() === null || wydruk() === 'notka' ? useProjekt.getState().projekt : dokument().tresc);

export class Program {
  readonly serwer = new Serwer();

  readonly pamiec = new PamiecKarty();

  private readonly klatki: FrameRequestCallback[] = [];

  private czas = 0;

  private readonly react = createRoot(new EventTarget());

  private polecenia: (w: Wiadomosc) => void = () => undefined;

  private wybrana = false;

  private sesjaPliku: number | null = null;

  private ulozona: Wersja | null = null;

  private wersja: Wersja = { tresc: projektStartowy(), okno: null, zakres: 0 };

  private zakres = 0;

  private readonly klikniete: Record<Wyjscie, Wersja[]> = { druk: [], pdf: [] };

  private readonly wydania = new Set<Wersja>();

  private piszePdf: { readonly kliknieta: Wersja | undefined; readonly gotowe: () => void } | null = null;

  private readonly doZapisania: boolean[] = [];

  private readonly wyszlo = new Set<string>();

  private readonly kartkiNaStronie: RefObject<Element | null> = { current: null };

  private readonly moje = new Map<string, string>();

  private nrZmiany = 0;

  private skutek = NIC;

  private wDrodze: Promise<void> | null = null;

  private dokad: 'dalej' | 'z powrotem' | null = null;

  private zapytan = 0;

  async uruchom(): Promise<void> {
    const pulpit: Pulpit = {
      sluchaj: (odbierz) => { this.polecenia = odbierz; },
      zapiszPdf: () => new Promise((gotowe) => { this.piszePdf = { kliknieta: this.klikniete.pdf.shift(), gotowe }; }),
      zapisane: () => undefined,
    };

    await this.react.configure({ gl: BEZ_KARTY_GRAFICZNEJ, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
    vi.stubGlobal('window', { pulpit, matchMedia: () => ({ matches: false }), addEventListener: () => undefined, print: () => this.drukarka() });
    vi.spyOn(modulPowiadomien, 'powiadom').mockImplementation(({ tytul }) => {
      if (ZDANIA.has(tytul)) this.wyszlo.add('zdanie');

      if (tytul === 'Nic nie wydrukowano') this.klikniete.druk.pop();

      if (tytul === 'Plik PDF nie powstał') this.klikniete.pdf.pop();

      return { bezPrzycisku: () => undefined };
    });
    const { sluchajPulpitu } = await import('../src/api/pulpit.ts');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('document', this.strona());
    this.kartkiNaStronie.current = document.createElement('div');

    for (const pole of ['HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement']) vi.stubGlobal(pole, EventTarget);
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => this.klatki.push(f));
    vi.stubGlobal('fetch', this.serwer.odpowiedz);
    vi.stubGlobal('localStorage', this.pamiec);
    vi.stubGlobal('sessionStorage', new PamiecKarty());
    sluchajPulpitu();
    await this.odNowa();
  }

  async odNowa(): Promise<void> {
    await this.dokonczWszystko();
    useWidok.setState({ notka: false });
    this.pokazKartki();
    vi.clearAllTimers();
    this.przewinKlatki();
    this.serwer.wpisy.clear();
    this.serwer.siec = 'działa';
    this.serwer.przepusc();
    this.moje.clear();
    this.pamiec.clear();
    this.skutek = NIC;
    this.piszePdf?.gotowe();
    this.doZapisania.length = 0;
    [this.klikniete.druk, this.klikniete.pdf] = [[], []];
    this.wyszlo.clear();
    this.sesjaPliku = null;
    [this.wybrana, this.ulozona, this.piszePdf, this.wDrodze, this.dokad] = [false, null, null, null, null];
    useZapis.setState({ okno: null, lista: null, brak: null, odrzucony: false, konflikt: null });
    ustaw({ otwierany: null });
    otworzUklad(RAMA);
    useWidok.setState({ strona: 'belka', widok: '3d' });
    otworzSlupRamy(SLUP);
    zamknijElement();
    otworzTresc(projektStartowy(), null);
    useWidok.setState({ strona: 'nowa', widok: '3d', panel: null, zaznaczenie: null, otwarte: null });
  }

  private async dokonczWszystko(): Promise<void> {
    this.serwer.siec = 'działa';
    this.serwer.przepusc();

    if (useZapis.getState().konflikt) await rozwiazKonflikt('nowsza');
    await this.wDrodze;
  }

  zamknij(): void {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }

  async krok(akcja: Akcja, cel: Cel): Promise<Widac> {
    this.skutek = NIC;
    this.wyszlo.clear();
    const trwa = KROKI[akcja](this, cel);

    if (trwa) await trwa;

    this.pokazKartki();
    this.sprawdzMojeZmiany();

    return this.widac();
  }

  widac(): Widac {
    const { uklad, pret, slup, stopa } = useUklad.getState();
    const { strona, widok } = useWidok.getState();
    const belka = dokument().sesja === this.sesjaPliku ? 'z pliku' : this.wybrana ? 'belka' : 'startowa';
    const zPretow = uklad && (uklad.prety.length === 0 ? 'pusta' : jestSamymSlupem(uklad) ? 'slup' : uklad.prety.length > 1 ? 'rama' : powrotStad() ? 'stopa' : 'stopa bez powrotu');

    const dok = pret ? 'rama' : (zPretow ?? belka);

    return {
      dok, strona: strona === 'belka' ? 'dokument' : strona, widok, pret: pret !== null, slup: slup !== null, stopa: stopa !== null,
      podjezdza: PODJAZD.get(rysowanie().otwierany) ?? 'nic', kartki: this.kartki(), doZapisania: this.doZapisania.length, pytanieO: useZapis.getState().konflikt === null ? 'nic' : dok, skutek: this.skutek, wyszlo: [...this.wyszlo].toSorted(),
    };
  }

  async otwieraszPlik(): Promise<void> {
    await otworzPlik(new File([JSON.stringify({ ...projektStartowy(), nazwa: Z_PLIKU })], 'z-pliku.json'));
    this.sesjaPliku = dokument().sesja;
  }

  wybierasz(): void {
    this.wybrana = true;
    useWidok.setState({ strona: 'belka' });
  }

  menu(polecenie: Polecenie): void {
    this.polecenia({ polecenie });
  }

  zlec(co: Wyjscie): void {
    this.klikniete[co].push(this.wersja);

    if (co === 'druk') drukuj();
    else this.menu('zapiszPdf');
  }

  ulozKartki(): void {
    this.ulozona = this.wersja;
  }

  zmienZakres(): void {
    this.zakres += 1;
  }

  async pdfWPamieci(): Promise<void> {
    const wPliku = [...this.wydania].at(-1) ?? this.wersja;
    const { kliknieta, gotowe } = wymagany(this.piszePdf, 'PDF w toku');
    this.piszePdf = null;
    this.doZapisania.push(wPliku === kliknieta);
    gotowe();
    await nastepnyObrot();
  }

  wybierzMiejsceNaPdf(): void {
    this.wyszlo.add(this.doZapisania.shift() ? 'pdf' : 'pdf inny niz podglad');
  }

  zrezygnujZPdf(): void {
    this.doZapisania.shift();
  }

  podjedz(pret: string): void {
    ustawMiejsce(OKNO_RYSUNKU, false, { pierwszyRaz: true, krawedzWReku: false });
    this.przewinKlatki();
    otworzPretRamy(pret);
  }

  przewinKlatki(): void {
    for (let i = 0; i < NAJWIECEJ_KLATEK && this.klatki.length > 0; i++) {
      this.czas += KLATKA_MS;

      for (const f of this.klatki.splice(0)) f(this.czas);
    }
  }

  nazwijPoSwojemu(): void {
    this.nrZmiany += 1;
    const nazwaZmiany = `Moja zmiana ${this.nrZmiany}`;
    this.moje.set(this.widac().dok, nazwaZmiany);
    zmienNazwe(nazwaZmiany);
    zakoncz();
  }

  rusza(dokad: 'dalej' | 'z powrotem'): void {
    this.serwer.zatrzymaj();
    const { dok } = this.widac();
    const idzie = dokad === 'z powrotem' ? wymagany(powrotStad(), 'droga powrotu').wroc() : dok === 'belka' ? slupPodBelka() : stopaPodSlupem();
    this.dokad = dokad;
    this.zapytan = this.zapytanWProbie();
    this.wDrodze = Promise.all([this.wDrodze, idzie]).then(() => undefined);
  }

  async proba(siec: Siec): Promise<void> {
    this.serwer.siec = siec;
    this.serwer.przepusc(this.zapytan);

    if (await this.dopokiCosSieDzieje()) await this.poWejsciu(siec);
    else this.zapytan = this.zapytanWProbie();
  }

  async trafNaNowszaWersje(): Promise<void> {
    this.zapiszWInnymOknie();
    this.serwer.przepusc(1);
    await this.dopokiCosSieDzieje();

    if (this.dokad === 'dalej') await this.poWejsciu('nie odpowiada');
  }

  zostawiasz(): void {
    this.serwer.zatrzymaj();
    this.zapytan = 1;
    this.wDrodze = Promise.all([this.wDrodze, rozwiazKonflikt('moja')]).then(() => undefined);
  }

  async mojaDochodzi(pytanieO: string): Promise<void> {
    if (pytanieO !== NIC) this.zapiszWInnymOknie();
    this.serwer.przepusc(1);

    if (await this.dopokiCosSieDzieje()) await this.poWejsciu('działa');
    else this.zapytan = this.zapytanWProbie();
  }

  bierzesz(): void {
    this.moje.delete(this.widac().dok);
    this.zapytan = 0;
    void rozwiazKonflikt('nowsza');
  }

  async zapiszWTle(pytanieO: string): Promise<void> {
    if (pytanieO !== NIC) this.zapiszWInnymOknie();
    await zapisz();
  }

  private zapytanWProbie(): number {
    return (jestZapisany(dokument()) ? 0 : 1) + (this.dokad === 'dalej' ? 1 : 0);
  }

  private async dopokiCosSieDzieje(): Promise<boolean> {
    const wDrodze = { doszlo: false };
    void this.wDrodze?.then(() => { wDrodze.doszlo = true; });

    for (let i = 0; i < NAJWIECEJ_OBROTOW; i++) {
      await nastepnyObrot();

      if (wDrodze.doszlo || this.serwer.ktosCzeka || useZapis.getState().konflikt !== null) return wDrodze.doszlo;
    }

    throw new Error('Program na nic nie czeka i nie idzie dalej.');
  }

  private async poWejsciu(siec: Siec): Promise<void> {
    await this.wDrodze;
    [this.wDrodze, this.dokad] = [null, null];
    this.serwer.siec = 'działa';
    this.serwer.przepusc();

    if (siec === 'działa' && this.widac().dok === 'stopa') await zapisz();
  }

  private zapiszWInnymOknie(): void {
    const { tresc, zrodlo } = dokument();
    this.serwer.zapiszZInnegoOkna(wymagany(zrodlo, 'dokument na liście').id, zNazwa(tresc, 'Z innego okna'));
  }

  private kartki(): StanKartek {
    return useWidok.getState().notka ? (this.ulozona === this.wersja ? 'gotowe' : 'ukladaja') : 'brak';
  }

  private pokazKartki(): void {
    const okno = useWidok.getState().notka ? wydruk() : null;
    const tresc = trescKartek();

    if (tresc !== this.wersja.tresc || okno !== this.wersja.okno || this.zakres !== this.wersja.zakres) this.wersja = { tresc, okno, zakres: this.zakres };
    const { wersja, kartkiNaStronie: kartki } = this;
    flushSync(() => this.react.render(okno === null ? null : createElement(OtwartyPodglad, { key: okno, wersja, gotowy: this.kartki() === 'gotowe', kartki })));
  }

  private drukarka(): void {
    if (this.kartki() !== 'gotowe') this.wyszlo.add(`druk, a kartki: ${this.kartki()}`);
    else this.wyszlo.add(this.klikniete.druk.shift() === this.wersja ? 'druk' : 'druk innej wersji');
  }

  private strona() {
    return {
      visibilityState: 'visible', activeElement: null, createElement: elementNaNiby,
      importNode: elementNaNiby,
      body: {
        append: (korzen: { remove: () => void }) => {
          const { wersja } = this;
          this.wydania.add(wersja);
          korzen.remove = () => void this.wydania.delete(wersja);
        },
      },
    };
  }

  private sprawdzMojeZmiany(): void {
    const odlozone = [...this.pamiec.wpisy].flatMap(([klucz, praca]) => (klucz.startsWith(ODLOZONE) ? [praca] : []));
    const jest = (szukana: string): boolean => [dokument().tresc.nazwa, ...this.serwer.nazwy()].includes(szukana) || odlozone.some((praca) => praca.includes(szukana));

    for (const [co, szukana] of this.moje) if (!jest(szukana)) this.skutek = `zginela zmiana: ${co}`;
  }
}

function cofaszDoPustejKartki(cofnij: () => void): void {
  for (let i = 0; i < NAJWIECEJ_KROKOW && uklad().prety.length > 0; i++) cofnij();

  if (uklad().prety.length > 0) throw new Error('Cofanie nie doszło do pustej kartki.');
}

const uklad = (): Uklad => wymagany(useUklad.getState().uklad, 'układ na ekranie');

const zObrony = (element: Miejsce['element'], idElementu: string): void => pokazWObliczeniach(uklad(), { element, idElementu, nazwaElementu: idElementu, dzial: DZIAL, tytul: '', symbol: '', wObliczeniach: DZIAL }, DZIAL);

async function agentOtwiera(otworz: string): Promise<void> {
  const blad = await ustawEkran({ otworz }, () => false);

  if (blad) throw new Error(`Agent nie otworzył ${otworz}.`);
}

let nrZmianyAgenta = 0;

const zlecAgentowi = (polecenie: PolecenieAgenta) => wykonaj({ kto: 'Próba', wazneDo: Date.now() + 60_000, polecenie });

async function agentZmienia(): Promise<void> {
  const m = await zlecAgentowi({ co: 'migawka' });

  if (m.stan !== 'migawka') throw new Error('Okno nie oddało dokumentu.');
  nrZmianyAgenta += 1;
  const tresc = zNazwa(dokument().tresc, `Po zmianie agenta ${nrZmianyAgenta}`);
  const wynik = await zlecAgentowi({ co: 'zapisz', wersja: m.wersja, tresc, opis: 'nazwa' });

  if (wynik.stan !== 'zrobiono') throw new Error(`Agent nie zmienił dokumentu: ${wynik.stan}.`);
}

function slupPodBelka(): Promise<void> {
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);
  const podpora = wymagany(projekt.belka.podpory[0], 'podpora');

  if (!wynik.ok) throw new Error('Belka się nie liczy.');

  return otworzSlupPodpory(podpora, wymagany(wynik.analiza.obwiednieReakcji.sgn.find((r) => r.idPodpory === podpora.id), 'reakcja'));
}

async function stopaPodSlupem(): Promise<void> {
  const w = wynikSlupa(uklad(), ID_SLUPA);

  if (!w.ok) throw new Error('Słup się nie liczy.');
  await otworzZeSlupa(wymagany(silyNaStope(w, dokument().tresc.nazwa), 'siły na stopę'));
}

function slupPodRyglem(): Promise<void> {
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);
  const podpora = wymagany(projekt.belka.podpory.find((p) => p.id === SLUP.at(-1)), 'podpora rygla na słupie');

  if (!wynik.ok) throw new Error('Rygiel się nie liczy.');

  return otworzSlupPodpory(podpora, wymagany(wynik.analiza.obwiednieReakcji.sgn.find((r) => r.idPodpory === podpora.id), 'reakcja'));
}

function rygielZTabeli(): void {
  const r = ramaWKombinacjach(uklad());

  if (!r.ok) throw new Error('Rama się nie liczy.');
  otworzRygielZKombinacja(uklad(), RYGIEL, wymagany(zestawienieRygli(r).find((w) => w.pret === RYGIEL), 'rygiel w zestawieniu').Mmax, 'największy moment');
}

type Krok = (p: Program, cel: Cel) => void | Promise<void>;

const ZAKLADKI: ReadonlyMap<string, WidokBelki> = new Map([['3d', '3d'], ['wykresy', 'wykresy'], ['proba', 'proba'], ['obliczenia', 'obliczenia']] as const);

const KROKI = {
  ZaczynaszPustaKartke: () => nowaKonstrukcja(pustyUklad()),
  WybieraszBelke: (p) => p.wybierasz(),
  RysujeszPret: () => {
    zmienUklad(() => RAMA);
    zakonczGestUkladu();
  },
  Cofasz: () => cofaszDoPustejKartki(cofnijNaEkranie),
  CofaszPodKartkami: (p) => cofaszDoPustejKartki(() => p.menu('cofnij')),
  OtwieraszPlik: (p) => p.otwieraszPlik(),
  ZmieniaszZakladke: (_, { widok }) => otworzZakladke(wymagany(ZAKLADKI.get(widok), 'zakładka')),
  OtwieraszRygielZRysunku: (p) => p.podjedz(RYGIEL),
  OtwieraszSlupZRysunku: (p) => p.podjedz(SLUP),
  KameraDojezdza: (p) => p.przewinKlatki(),
  OtwieraszRygielZTabeli: () => rygielZTabeli(),
  OtwieraszSlupZTabeli: () => otworzSlupRamy(SLUP),
  OtwieraszSlupZRygla: () => slupPodRyglem(),
  OtwieraszStopeZTabeli: () => otworzStopeRamy(WEZEL_STOPY),
  OtwieraszStopeZeSlupa: () => otworzStopeRamy(WEZEL_STOPY),
  WchodziszDoObrony: () => useWidok.setState({ strona: 'obrona' }),
  WychodziszZObrony: () => useWidok.setState({ strona: 'belka' }),
  ZObronyDoRygla: () => zObrony('rygiel', RYGIEL),
  ZObronyDoSlupa: () => zObrony('slup', SLUP),
  ZObronyDoStopy: () => zObrony('stopa', WEZEL_STOPY),
  AgentOtwieraRygiel: () => agentOtwiera(RYGIEL),
  AgentOtwieraSlup: () => agentOtwiera(SLUP),
  AgentOtwieraStope: () => agentOtwiera(idStopy(WEZEL_STOPY)),
  AgentPokazujeOtwartaStope: () => agentOtwiera(idStopy(WEZEL_STOPY)),
  WracaszZRygla: () => zamknijElement(),
  WracaszZeSlupa: () => zamknijElement(),
  WracaszZeStopy: () => wroc(),
  KlikaszDrukujWNaglowku: () => otworzKartki(),
  MenuDrukuje: (p) => p.menu('drukuj'),
  KlikaszDrukuj: (p) => p.zlec('druk'),
  ZapisujeszPdf: (p) => p.zlec('pdf'),
  KartkiUlozone: (p) => p.ulozKartki(),
  RuszajaZlecenia: () => void vi.advanceTimersToNextTimer(),
  PdfWPamieci: (p) => p.pdfWPamieci(),
  ZmieniaszZakres: (p) => p.zmienZakres(),
  AgentZmieniaDokument: () => agentZmienia(),
  ZamykaszKartki: () => zamknijKartki(),
  WybieraszMiejsceNaPdf: (p) => p.wybierzMiejsceNaPdf(),
  RezygnujeszZPdf: (p) => p.zrezygnujZPdf(),
  ZmieniaszOsobny: (p) => p.nazwijPoSwojemu(),
  OsobnyZapisujeSieWTle: (p, { pytanieO }) => p.zapiszWTle(pytanieO),
  OtwieraszObok: (p) => p.rusza('dalej'),
  WracaszZOsobnego: (p) => p.rusza('z powrotem'),
  ZapisanyPrzedPrzejsciem: (p) => p.proba('działa'),
  NieMaDokadZapisac: (p) => p.proba('nie odpowiada'),
  MaNowszaWersje: (p) => p.trafNaNowszaWersje(),
  ZostawiaszSwoja: (p) => p.zostawiasz(),
  MojaZapisana: (p) => p.mojaDochodzi(NIC),
  MojaZnowuPrzegrywa: (p, { pytanieO }) => p.mojaDochodzi(pytanieO),
  BierzeszNowsza: (p) => p.bierzesz(),
} as const satisfies Readonly<Record<string, Krok>>;

export type Akcja = keyof typeof KROKI;

export const jestAkcja = (nazwaAkcji: string): nazwaAkcji is Akcja => Object.hasOwn(KROKI, nazwaAkcji);
