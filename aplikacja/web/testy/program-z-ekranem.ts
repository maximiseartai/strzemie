import { createRoot, flushSync } from '@react-three/fiber';
import { createElement } from 'react';
import { vi } from 'vitest';
import { z } from 'zod';
import { zJson, type Json } from '@strzemie/edycja/json';
import { zObwiednia } from '@strzemie/edycja/schematy';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { pustyUklad } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Tresc } from '@strzemie/dokumenty';
import { idStopy, type Polecenie as PolecenieAgenta } from '@strzemie/narzedzia/okno';
import type { Miejsce } from '@strzemie/obrona';
import { projektStartowy } from '@strzemie/silnik';
import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import { ID_SLUPA, ramaWKombinacjach, zestawienieRygli, type Uklad } from '@strzemie/uklady';
import { ustawEkran } from '../src/agent/ekran.ts';
import { wykonaj } from '../src/agent/okno.ts';
import type { Polecenie, Pulpit, Wiadomosc } from '../src/api/pulpit-umowa.ts';
import { nowaKonstrukcja, otworzPlik, rozwiazKonflikt, useZapis, zapisz } from '../src/api/zapis.ts';
import { drukuj, useGotowosc } from '../src/druk/gotowosc.ts';
import { pokazWObliczeniach } from '../src/obrona/otworz.ts';
import { silyNaStope } from '../src/slup/na-stope.ts';
import { otworzSlupRamy, usePowrot, wrocDoRamy } from '../src/slup/otworz.ts';
import { wynikSlupa } from '../src/slup/wynik.ts';
import { otworzSlupPodpory } from '../src/slup/z-belki.ts';
import { analizaProjektu } from '../src/stan/analiza.ts';
import { cofnijNaEkranie, dokument, migawka, otworzTresc } from '../src/stan/dokument.ts';
import { useProjekt } from '../src/stan/projekt.ts';
import { jestSamymSlupem, otworzUklad, useUklad, zakonczGestUkladu, zamknijPret, zmienUklad } from '../src/stan/uklad.ts';
import { otworzZakladke, useWidok, type WidokBelki } from '../src/stan/widok.ts';
import { wydruk, type Wydruk } from '../src/stan/wydruk.ts';
import { otworzStopeRamy, otworzZeSlupa, wroc } from '../src/stopa/otworz.ts';
import { stanStopy } from '../src/stopa/stan.ts';
import { otworzPretRamy, otworzRygielZKombinacja } from '../src/uklad/otworz.ts';
import { ustaw } from '../src/uklad/stan.ts';
import { ustawMiejsce } from '../src/uklad/widok.ts';

export const RYGIEL = 'DE';

export const SLUP = 'BE';

export const WEZEL_STOPY = 'B';

export const RAMA: Uklad = zeStopaRamy(zObwiednia(zbudujZaczatek('projekt')), WEZEL_STOPY);

export const Z_PLIKU = 'Z pliku';

const KLATKA_MS = 16;

const NAJWIECEJ_KLATEK = 2000;

const OKNO_RYSUNKU = { szer: 1400, wys: 800, lewo: 320, prawo: 0, dol: 0 } as const;

export function wymagany<T>(wartosc: T | null | undefined, co: string): T {
  if (wartosc === null || wartosc === undefined) throw new Error(`Brakuje: ${co}.`);

  return wartosc;
}

const zWyslane = z.object({ projekt: zJson, rewizja: z.number().optional() });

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

  brama: Promise<void> | null = null;

  readonly odpowiedz = async (adres: string, { method = 'GET', body }: RequestInit = {}): Promise<Response> => {
    await this.brama;

    if (this.siec === 'nie odpowiada') throw new TypeError('fetch failed');
    const id = adres.split('/')[3];

    if (method === 'GET') return Response.json(id === undefined ? [...this.wpisy.values()].map(this.pokaz) : this.pokaz(wymagany(this.wpisy.get(id), 'projekt na liście')));
    const wyslane = odczytajJson(zWyslane, zBody.parse(body));

    if (!wyslane.ok) return Response.json({}, { status: 400 });
    const stary = id === undefined ? undefined : this.wpisy.get(id);

    if (stary && stary.rewizja !== wyslane.dane.rewizja) return Response.json({ aktualny: this.pokaz(stary) }, { status: 409 });
    const nowy: Wpis = { id: id ?? `p${this.wpisy.size + 1}`, rewizja: (stary?.rewizja ?? 0) + 1, projekt: wyslane.dane.projekt };
    this.wpisy.set(nowy.id, nowy);

    return Response.json(this.pokaz(nowy), { status: stary ? 200 : 201 });
  };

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

const Podglad = ({ gotowy }: { gotowy: boolean }): null => {
  useGotowosc(gotowy);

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
  readonly kartki: StanKartek;
  readonly wybieraPdf: string;
  readonly konflikt: boolean;
  readonly skutek: string;
}

const NIC = 'nic';

const DZIAL = 'zginanie';

const ODLOZONE = 'strzemie.czeka.';

const trescKartek = (): Tresc => (wydruk() === null || wydruk() === 'notka' ? useProjekt.getState().projekt : dokument().tresc);

export class Program {
  readonly serwer = new Serwer();

  readonly pamiec = new PamiecKarty();

  private readonly klatki: FrameRequestCallback[] = [];

  private czas = 0;

  private readonly react = createRoot(new EventTarget());

  private polecenia: (w: Wiadomosc) => void = () => undefined;

  private wybrana = false;

  private ulozone: Tresc | null = null;

  private otwarteOkno: Wydruk | null = null;

  private pdf: { readonly tresc: Tresc; zmieniony: boolean } | null = null;

  private moje: { readonly co: 'slup' | 'stopa'; readonly nazwa: string } | null = null;

  private nrZmiany = 0;

  private skutek = NIC;

  private zlecone: string[] = [];

  private powrotStopy: { readonly koniec: Promise<void>; readonly pusc: () => void } | null = null;

  async uruchom(): Promise<void> {
    const pulpit: Pulpit = {
      sluchaj: (odbierz) => { this.polecenia = odbierz; },
      zapiszPdf: () => {
        this.zlecone = this.zlecone.filter((co) => co !== 'pdf');
        this.pdf ??= { tresc: trescKartek(), zmieniony: false };
      },
      zapisane: () => undefined,
    };

    await this.react.configure({ gl: BEZ_KARTY_GRAFICZNEJ, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
    vi.stubGlobal('pulpit', pulpit);
    const { sluchajPulpitu } = await import('../src/api/pulpit.ts');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), addEventListener: () => undefined, print: () => this.drukarka() });
    vi.stubGlobal('document', { visibilityState: 'visible', activeElement: null, querySelector: () => (useWidok.getState().notka ? {} : null) });

    for (const pole of ['HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement']) vi.stubGlobal(pole, EventTarget);
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => this.klatki.push(f));
    vi.stubGlobal('fetch', this.serwer.odpowiedz);
    vi.stubGlobal('localStorage', this.pamiec);
    vi.stubGlobal('sessionStorage', new PamiecKarty());
    sluchajPulpitu(() => useWidok.setState({ notka: true }));
    this.odNowa();
  }

  odNowa(): void {
    useWidok.setState({ notka: false });
    this.pokazKartki();
    vi.clearAllTimers();
    this.klatki.length = 0;
    this.serwer.wpisy.clear();
    this.serwer.siec = 'działa';
    this.serwer.brama = null;
    this.pamiec.clear();
    this.skutek = NIC;
    [this.wybrana, this.ulozone, this.pdf, this.moje, this.zlecone, this.powrotStopy] = [false, null, null, null, [], null];
    useZapis.setState({ okno: null, lista: null, brak: null, odrzucony: false, konflikt: null });
    ustaw({ otwierany: null });
    otworzUklad(RAMA);
    useWidok.setState({ strona: 'belka', widok: '3d' });
    otworzSlupRamy(SLUP);
    wrocDoRamy();
    otworzTresc(projektStartowy(), null);
    useWidok.setState({ strona: 'nowa', widok: '3d', panel: null, zaznaczenie: null, otwarte: null });
  }

  zamknij(): void {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }

  async krok(akcja: Akcja, cel: Pick<Widac, 'widok' | 'konflikt'>): Promise<Widac> {
    this.skutek = NIC;
    const przed = trescKartek();
    const trwa = KROKI[akcja](this, cel);

    if (trwa) await trwa;

    if (this.pdf && trescKartek() !== przed) this.pdf.zmieniony = true;
    this.pokazKartki();
    this.sprawdzMojaZmiane();
    const po = this.widac();

    return this.kartki() === 'ukladaja' && this.zlecone.length > 1 && vi.getTimerCount() === 0 ? { ...po, skutek: this.poUlozeniuKartek() } : po;
  }

  widac(): Widac {
    const { uklad, pret, slup, stopa } = useUklad.getState();
    const { strona, widok } = useWidok.getState();
    const belka = dokument().tresc.nazwa === Z_PLIKU ? 'z pliku' : this.wybrana ? 'belka' : 'startowa';
    const zPretow = uklad && (uklad.prety.length === 0 ? 'pusta' : jestSamymSlupem(uklad) ? 'slup' : uklad.prety.length > 1 ? 'rama' : stanStopy().powrot?.sesja === dokument().sesja ? 'stopa' : 'stopa bez powrotu');

    return {
      dok: pret ? 'rama' : (zPretow ?? belka), strona: strona === 'belka' ? 'dokument' : strona, widok, pret: pret !== null, slup: slup !== null, stopa: stopa !== null,
      kartki: this.kartki(), wybieraPdf: this.pdf === null ? 'nie' : this.pdf.zmieniony ? 'po zmianie' : 'tak', konflikt: useZapis.getState().konflikt !== null, skutek: this.skutek,
    };
  }

  wybierasz(): void {
    this.wybrana = true;
    useWidok.setState({ strona: 'belka' });
  }

  menu(polecenie: Polecenie): void {
    this.polecenia({ polecenie });
  }

  zlec(co: 'druk' | 'pdf'): void {
    this.zlecone.push(co);

    if (co === 'druk') drukuj();
    else this.menu('zapiszPdf');

  }

  ulozKartki(): void {
    this.ulozone = trescKartek();
  }

  zmienZakres(): void {
    this.ulozone = null;
  }

  wybierzMiejsceNaPdf(): void {
    const { tresc, zmieniony } = wymagany(this.pdf, 'okno zapisu PDF');
    this.skutek = !zmieniony && this.kartki() === 'gotowe' && tresc === trescKartek() ? 'pdf' : 'pdf inny niz podglad';
    this.pdf = null;
  }

  zrezygnujZPdf(): void {
    this.pdf = null;
  }

  stanObraz(): void {
    ustawMiejsce(OKNO_RYSUNKU, false, { pierwszyRaz: true, krawedzWReku: false });
    this.przewinKlatki();
  }

  przewinKlatki(): void {
    for (let i = 0; i < NAJWIECEJ_KLATEK && this.klatki.length > 0; i++) {
      this.czas += KLATKA_MS;

      for (const f of this.klatki.splice(0)) f(this.czas);
    }
  }

  nazwijPoSwojemu(co: 'slup' | 'stopa'): void {
    this.nrZmiany += 1;
    this.moje = { co, nazwa: `Moja zmiana ${this.nrZmiany}` };
    const { nazwa: nowa } = this.moje;
    zmienUklad((u) => ({ ...u, nazwa: nowa }));
    zakonczGestUkladu();
  }

  zapiszStopeWInnymOknie(): void {
    const { id } = wymagany(dokument().zrodlo, 'stopa na liście');
    this.serwer.zapiszZInnegoOkna(id, zNazwa(uklad(), 'Stopa z innego okna'));
  }

  wracajZeStopy(): void {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.serwer.brama = promise;
    this.powrotStopy = { koniec: wroc(), pusc: resolve };
  }

  async dokonczPowrotZeStopy(): Promise<void> {
    const { koniec, pusc } = wymagany(this.powrotStopy, 'powrót ze stopy w toku');
    pusc();
    await koniec;
    this.powrotStopy = null;
    this.serwer.brama = null;
    this.serwer.siec = 'działa';
  }

  porzucasz(): void {
    this.moje = null;
  }

  private kartki(): StanKartek {
    return useWidok.getState().notka ? (this.ulozone === trescKartek() ? 'gotowe' : 'ukladaja') : 'brak';
  }

  private pokazKartki(): void {
    const { notka } = useWidok.getState();

    const okno = notka ? (wydruk() ?? 'notka') : null;

    if (!notka) this.ulozone = null;

    if (okno !== this.otwarteOkno && vi.getTimerCount() === 0) this.zlecone = [];
    this.otwarteOkno = okno;
    flushSync(() => this.react.render(okno === null ? null : createElement(Podglad, { key: okno, gotowy: this.kartki() === 'gotowe' })));
  }

  private drukarka(): void {
    this.zlecone = this.zlecone.filter((co) => co !== 'druk');
    this.skutek = { gotowe: 'druk', ukladaja: 'druk nieulozony', brak: 'druk bez kartek' }[this.kartki()];
  }

  private poUlozeniuKartek(): string {
    this.ulozKartki();
    this.pokazKartki();
    vi.runAllTimers();

    return this.zlecone.length === 0 ? NIC : 'zgubione zlecenie';
  }

  private sprawdzMojaZmiane(): void {
    if (!this.moje || this.powrotStopy || useZapis.getState().konflikt) return;
    const { co, nazwa: szukana } = this.moje;
    const zostala = [dokument().tresc.nazwa, ...this.serwer.nazwy()].includes(szukana) || [...this.pamiec.wpisy].some(([klucz, praca]) => klucz.startsWith(ODLOZONE) && praca.includes(szukana));

    if (zostala) return;
    this.skutek = co === 'slup' ? 'slup zginal' : 'stopa zginela';
    this.moje = null;
  }
}

function cofaszDoPustejKartki(cofnij: () => void): void {
  while (uklad().prety.length > 0) cofnij();
}

const uklad = (): Uklad => wymagany(useUklad.getState().uklad, 'układ na ekranie');

const zObrony = (element: Miejsce['element'], idElementu: string): void => pokazWObliczeniach(uklad(), { element, idElementu, nazwaElementu: idElementu, dzial: DZIAL, tytul: '', symbol: '', wObliczeniach: DZIAL }, DZIAL);

async function agentOtwiera(otworz: string): Promise<void> {
  const blad = await ustawEkran({ otworz });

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

function slupPodBelka(): void {
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);
  const podpora = wymagany(projekt.belka.podpory[0], 'podpora');

  if (!wynik.ok) throw new Error('Belka się nie liczy.');
  otworzSlupPodpory(podpora, wymagany(wynik.analiza.obwiednieReakcji.sgn.find((r) => r.idPodpory === podpora.id), 'reakcja'));
}

async function stopaPodSlupem(): Promise<void> {
  const w = wynikSlupa(uklad(), ID_SLUPA);

  if (!w.ok) throw new Error('Słup się nie liczy.');
  await otworzZeSlupa(wymagany(silyNaStope(w, dokument().tresc.nazwa, migawka()), 'siły na stopę'));
  await zapisz();
}

function slupPodRyglem(): void {
  const { projekt } = useProjekt.getState();
  const wynik = analizaProjektu(projekt);
  const podpora = wymagany(projekt.belka.podpory.find((p) => p.id === SLUP.at(-1)), 'podpora rygla na słupie');

  if (!wynik.ok) throw new Error('Rygiel się nie liczy.');
  otworzSlupPodpory(podpora, wymagany(wynik.analiza.obwiednieReakcji.sgn.find((r) => r.idPodpory === podpora.id), 'reakcja'));
}

function rygielZTabeli(): void {
  const r = ramaWKombinacjach(uklad());

  if (!r.ok) throw new Error('Rama się nie liczy.');
  otworzRygielZKombinacja(uklad(), RYGIEL, wymagany(zestawienieRygli(r).find((w) => w.pret === RYGIEL), 'rygiel w zestawieniu').Mmax, 'największy moment');
}

type Krok = (p: Program, cel: Pick<Widac, 'widok' | 'konflikt'>) => void | Promise<void>;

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
  OtwieraszPlik: () => otworzPlik(new File([JSON.stringify({ ...projektStartowy(), nazwa: Z_PLIKU })], 'z-pliku.json')),
  ZmieniaszZakladke: (_, { widok }) => otworzZakladke(wymagany(ZAKLADKI.get(widok), 'zakładka')),
  OtwieraszRygielZRysunku: (p) => {
    p.stanObraz();
    otworzPretRamy(RYGIEL);
  },
  KameraDojezdza: (p) => p.przewinKlatki(),
  OtwieraszRygielZTabeli: () => rygielZTabeli(),
  OtwieraszSlupZRamy: () => otworzSlupRamy(SLUP),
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
  WracaszZRygla: () => zamknijPret(),
  WracaszZeSlupa: () => wrocDoRamy(),
  WracaszZeStopy: () => wroc(),
  OtwieraszKartki: () => useWidok.setState({ notka: true }),
  MenuOtwieraKartki: (p) => p.menu('drukuj'),
  KlikaszDrukuj: (p) => p.zlec('druk'),
  MenuZapisujePdf: (p) => p.zlec('pdf'),
  KartkiUlozone: (p) => p.ulozKartki(),
  RuszaZlecenie: () => void vi.advanceTimersToNextTimer(),
  ZmieniaszZakres: (p) => p.zmienZakres(),
  AgentZmieniaDokument: () => agentZmienia(),
  ZamykaszKartki: () => useWidok.setState({ notka: false }),
  WybieraszMiejsceNaPdf: (p) => p.wybierzMiejsceNaPdf(),
  RezygnujeszZPdf: (p) => p.zrezygnujZPdf(),
  OtwieraszSlupPodBelka: () => slupPodBelka(),
  ZmieniaszSlup: (p) => p.nazwijPoSwojemu('slup'),
  SlupZapisujeSieWTle: () => zapisz(),
  WracaszDoBelki: () => wymagany(usePowrot.getState().powrot, 'powrót do belki').wroc(uklad()),
  OtwieraszStopePodSlupem: () => stopaPodSlupem(),
  ZmieniaszStope: (p) => p.nazwijPoSwojemu('stopa'),
  StopaZapisujeSieWTle: (p, { konflikt }) => {
    if (konflikt) p.zapiszStopeWInnymOknie();

    return zapisz();
  },
  WracaszDoSlupa: (p) => p.wracajZeStopy(),
  StopaZapisanaPrzedPowrotem: (p) => p.dokonczPowrotZeStopy(),
  StopyNieMaDokadZapisac: (p) => {
    p.serwer.siec = 'nie odpowiada';

    return p.dokonczPowrotZeStopy();
  },
  StopaMaNowszaWersje: (p) => {
    p.zapiszStopeWInnymOknie();

    return p.dokonczPowrotZeStopy();
  },
  ZostawiaszSwoja: () => rozwiazKonflikt('moja'),
  BierzeszNowsza: (p) => {
    p.porzucasz();

    return rozwiazKonflikt('nowsza');
  },
} as const satisfies Readonly<Record<string, Krok>>;

export type Akcja = keyof typeof KROKI;

export const jestAkcja = (nazwaAkcji: string): nazwaAkcji is Akcja => Object.hasOwn(KROKI, nazwaAkcji);
