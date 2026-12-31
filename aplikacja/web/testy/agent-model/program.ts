import { CZEKAJ_NA_GEST_MS, NARZEDZIA, nowePropozycje, zOdpowiedz, zPolecenie, type ZdarzenieOkna } from '@strzemie/narzedzia';
import type { Json, PolaJson } from '@strzemie/edycja/json';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { vi } from 'vitest';
import { z as zod } from 'zod';
import { dowodZnajomosciTokenu, SCIEZKA_DOWODU, zPytanieODowod } from '../../../serwer/src/agent/dowod.ts';
import { nowyMost } from '../../../serwer/src/agent/most.ts';
import { oknoProgramu } from '../../../serwer/src/agent/okno-programu.ts';
import { utworzApi } from '../../../serwer/src/api.ts';
import { otworzMagazyn } from '../../../serwer/src/baza.ts';
import { wykonaj } from '../../src/agent/okno.ts';
import { polacz, rozlacz } from '../../src/agent/polaczenie.ts';
import * as powiadomienia from '../../src/api/powiadomienia.tsx';
import { pytanieZTerminem, type Przyciski } from '../../src/api/pytanie.ts';
import { otworzZapisany, useZapis, zapisz } from '../../src/api/zapis.ts';
import { otwartePole, zajete } from '../../src/gest/w-reku.ts';
import { dokument, jestBelka } from '../../src/stan/dokument.ts';
import { otworzProjekt, useProjekt, zakonczGest, zmienProjekt } from '../../src/stan/projekt.ts';
import { useWidok } from '../../src/stan/widok.ts';
import { ulozZBelki, useZadania, zmienZadanie } from '../../src/zadania/stan.ts';
import { trescZapytania } from '../tresc-zapytania.ts';
import { jsonZ, rozdziel, type Start } from './drogi.ts';

const ADRES = 'http://localhost:4310';

const TOKEN = 'token-z-modelu';

const WERSJA = 'z modelu';

const PIERWSZA_PRZERWA_MS = 1000;

const TWOJE = /^c-\d+$/;

const zZlecenie = zod.object({ kto: zod.string(), polecenie: zPolecenie });

interface Zapytanie {
  readonly metoda: string;
  readonly adres: string;
  readonly tresc: string | undefined;
  oddaj(odpowiedz: Response): void;
  zgub(): void;
}

interface DoSerwera {
  rusz(): void;
}

interface Kroki {
  readonly [akcja: string]: (dopisek: string) => void | Promise<void>;
}

interface Wywolania {
  readonly [co: string]: { readonly nazwa: string; readonly argumenty: PolaJson };
}

let ostatniZegar = 0;

const nicNieRob = (): void => undefined;

export const poKolei = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await new Promise((ok) => { setImmediate(ok); });
};

const zerwane = (code: 'ECONNREFUSED' | 'ECONNRESET'): TypeError => new TypeError('fetch failed', { cause: { code } });

const zeZnakiem = (p: Projekt, id: string): Projekt => ({ ...p, obciazenia: [...p.obciazenia, { id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x: 1, P: 1, mimosrod: 0 }] });

const belka = (nazwa: string, ...znaki: string[]): Projekt => znaki.reduce(zeZnakiem, { ...nowyProjekt(), nazwa });

const SLOWA: readonly (readonly [RegExp, string])[] = [
  [/Dokument ma już wersję/, 'konflikt'], [/właśnie coś przesuwa/, 'zajete'], [/nie potwierdził tego.*Nic nie zrobiono/, 'niePotwierdzono'], [/^Serwer nie usunął/, 'nieUsunieto'], [/^Niczego nie otwarto/, 'nieOtwarto'], [/^Nie zapisano kopii/, 'nieZapisanoKopii'],
  [/^Tego okna już nie ma.*Nic nie zrobiono/, 'oknaJuzNieMa'], [/zostało zamknięte.*nic nie zmieniono/, 'programZamkniety'], [/Nie wiadomo, czy zmiana doszła|^To polecenie jest wykonane.*Wywołaj stan i sprawdź/, 'nieWiadomo'], [/żadne jego okno nie jest otwarte/, 'bezOkna'],
];

const slowoOdpowiedzi = (tekst: string): string => SLOWA.find(([wzor]) => wzor.test(tekst))?.[1] ?? `nieznane: ${tekst}`;

export class Program {
  private readonly magazyn = otworzMagazyn(':memory:');
  private readonly api = utworzApi(this.magazyn);
  private readonly inna = this.magazyn.dodaj(belka('Inna', 'druga'));
  private readonly stara = this.magazyn.dodaj(belka('Stary', 'stara'));
  private readonly zegary = new Set<{ ms: number; f: () => void }>();
  private readonly most = nowyMost(() => ADRES, { teraz: () => Date.now(), zaplanuj: (f, ms) => {
    const z = { ms, f };
    this.zegary.add(z);

    return () => { this.zegary.delete(z); };
  } });
  private readonly stdio = oknoProgramu({ plik: () => ({ token: TOKEN, adres: this.dziala ? ADRES : null, wersja: WERSJA }), wyslij: (adres, o) => this.odAgenta(adres, o) }, WERSJA);
  private zapytania: Zapytanie[] = [];
  private odpowiedzi: { readonly nr: number; dorecz(): void; zgub(): void; readonly tresc: Json }[] = [];
  private doSerwera: DoSerwera[] = [];
  private wLocie = new Set<() => void>();
  private readonly czekaniaNaGest = new Set<number>();
  private zdarzenia: ZdarzenieOkna[] = [];
  private powiedzOknu: (co: string, data: string) => void = nicNieRob;
  private odlacz: () => void = nicNieRob;
  private pytanie: Przyciski | null = null;
  private zamknijPole: () => void = nicNieRob;
  private samo: Zapytanie | null = null;
  private dziala = true;
  private polaczenie = 'jest';
  private polecenie = '';
  private nrPolecenia = -1;
  private wykonuje = false;
  private znana = '';
  private agent = 'mysli';
  private twoichZmian = 0;
  private zmianyAgenta = 0;
  private zmienioneZadanie = false;
  private oknoNieWieOKopii = false;
  private zamkniety = false;
  private readonly sprzataj: (() => void)[] = [];

  tekst = '';

  private readonly kroki: Kroki = {
    AgentZleca: (co) => this.zlec(co),
    PolecenieDochodzi: () => {
      this.wykonuje = true;
      this.dostarcz();
    },
    GestTrwaZaDlugo: () => { vi.advanceTimersByTime(CZEKAJ_NA_GEST_MS); },
    PoprzedniZapisany: (jak) => (jak === 'nieudany' ? this.wezZapis().zgub() : this.zalatw(this.wezZapis())),
    NoweGotowe: () => this.zalatw(this.wez('GET', '/api/projekty')),
    KopiaZapisana: () => this.zalatw(this.wezZapis()),
    KopiaNieZapisana: async (jak) => {
      const z = this.wezZapis();

      if (jak === 'odmowa') return z.oddaj(Response.json({ blad: 'Nie wolno.' }, { status: 400 }));

      if (jak === 'dotarla') await this.naSerwerze(z);
      this.oknoNieWieOKopii = true;
      z.zgub();
    },
    ListaPrzyszla: () => this.zalatw(this.wez('GET', '/api/projekty')),
    KlikaszUsun: () => this.odpowiedzNaPytanie('tak'),
    PytanieZnika: () => this.odpowiedzNaPytanie('nie'),
    ProjektUsuniety: () => this.zalatw(this.wez('DELETE')),
    ProjektNieUsuniety: async (jak) => {
      const z = this.wez('DELETE');

      if (jak === 'odmowa') return z.oddaj(Response.json({ blad: 'Nie wolno.' }, { status: 400 }));

      if (jak === 'dotarlo') await this.naSerwerze(z);
      z.zgub();
    },
    OdpowiedzDochodzi: () => this.doreczOdpowiedz(),
    OdpowiedzGinie: () => { for (const o of this.odpowiedzi.splice(0)) o.zgub(); },
    SerwerMaDosc: () => {
      for (const z of this.zegary) {
        vi.setSystemTime(Date.now() + z.ms + 1);
        z.f();
      }
    },
    AgentDoczytuje: () => { for (const z of this.doSerwera.splice(0)) z.rusz(); },
    OdczytDochodzi: async () => {
      this.dostarcz();
      await poKolei();
      this.doreczOdpowiedz();
    },
    PolaczenieSieZrywa: () => {
      this.polaczenie = 'zerwane';
      this.zdarzenia = [];
      this.odlacz();

      for (const o of this.odpowiedzi.splice(0)) o.zgub();
      this.powiedzOknu('error', '');
    },
    OknoLaczySieOdNowa: async () => {
      vi.advanceTimersByTime(PIERWSZA_PRZERWA_MS);
      await poKolei();

      if (this.most.ile() === 0) throw new Error('Okno nie połączyło się od nowa.');
      this.polaczenie = 'nowe';
    },
    ProgramPada: () => {
      this.dziala = false;

      for (const zerwij of this.wLocie) zerwij();
      this.oknoZnika('wylaczone');
    },
    ZamykaszAlboOdswiezasz: async (jak) => {
      if (jak === 'wylaczone') this.dziala = false;
      this.oknoZnika(jak);

      if (jak === 'nowe') await polacz();
    },
    ZmieniaszCos: () => {
      this.dopisz(null);
      zakonczGest();
    },
    Przesuwasz: () => this.dopisz('przesun:c'),
    Chwytasz: () => { this.zamknijPole = otwartePole(); },
    ZmieniaszPole: () => {
      this.zamknijPole();
      this.zamknijPole = otwartePole();
    },
    Puszczasz: () => this.pusc(),
    OtwieraszInny: async () => {
      void otworzZapisany(this.inna.id);
      await this.zapiszPrzedOtwarciem();
    },
    InnySieOtwiera: async () => {
      await this.zalatw(this.wez('GET', `/api/projekty/${this.inna.id}`));
      await poKolei();

      if (dokument().tresc.nazwa === 'Inna') this.pusc();
      else await this.zapiszPrzedOtwarciem();
    },
    ZapisujeSieSamo: async () => {
      void zapisz();
      await poKolei();
      this.samo = this.wezZapis();
    },
    SamoSieZapisalo: async () => {
      const { samo } = this;
      this.samo = null;

      if (samo) await this.zalatw(samo);
    },
    ZmieniaszZadanie: () => {
      this.zmienioneZadanie = true;
      zmienZadanie((q) => ({ ...q, zapis: { ...q.zapis, cyfry: 5 } }));
    },
  };

  async otworz({ znaOkno, gest }: Start, polecenie: string): Promise<void> {
    vi.stubGlobal('fetch', (adres: string, o?: RequestInit) => this.zOkna(adres, o));
    vi.stubGlobal('document', { visibilityState: 'visible' });
    vi.stubGlobal('EventSource', this.zrodloZdarzen());
    this.podgladajCzekanieNaGest();

    const powiadom = vi.spyOn(powiadomienia, 'powiadom').mockReturnValue({ bezPrzycisku: nicNieRob });

    const zapytaj = vi.spyOn(powiadomienia, 'zapytaj').mockImplementation(({ doKiedy }) => pytanieZTerminem(doKiedy, (przyciski) => {
      this.pytanie = przyciski;

      return () => this.odpowiedzNaPytanie('nie');
    }));

    this.sprzataj.push(() => powiadom.mockRestore(), () => zapytaj.mockRestore());
    useZapis.setState({ konflikt: null, brak: null, lista: null, okno: null });
    otworzProjekt(belka('Moja', 'moja'), null, true);
    this.dopisz(null);
    zakonczGest();
    zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 300, h: 620 } }), gest ? 'przesun:start' : null);
    useZadania.setState({ tryb: 'start', ukladane: null, rozwiazywane: null });

    if (polecenie === 'uloz') {
      ulozZBelki();
      useWidok.setState({ strona: 'zadania' });
    }

    this.sprzataj.push(useProjekt.subscribe((po, przed) => {
      if (po.projekt === przed.projekt) return;
      const nowyWpis = po.projekt.agent !== przed.projekt.agent && po.projekt.agent !== undefined;

      if (po.sesja === przed.sesja ? nowyWpis || po.przyszlosc.length > przed.przyszlosc.length : po.projekt.nazwa === 'Od agenta') this.zmianyAgenta++;
    }), useZadania.subscribe((po, przed) => {
      if (po.ukladane?.zadanie.tytul === 'Od agenta' && przed.ukladane?.zadanie.tytul !== 'Od agenta') this.zmianyAgenta++;
    }));
    await polacz();
    this.znana = await this.wersjaTeraz();

    if (znaOkno) {
      const odczyt = this.stdio.wykonaj({ co: 'migawka' }, { kto: 'Próba', przerwij: new AbortController().signal });
      await this.przepuscOdczyty();
      await odczyt;
    }
  }

  async krok(akcja: string, dopisek: string): Promise<void> {
    const zrob = this.kroki[akcja];

    if (!zrob) throw new Error(`Stanowisko nie zna kroku ${akcja}.`);
    await zrob(dopisek);
    await poKolei();

    if (this.agent !== 'mysli' && this.tekst !== '') this.agent = 'wie';

    if (this.odpowiedzi.length > 0) this.wykonuje = false;

    if (this.agent === 'wie') for (const o of this.odpowiedzi.splice(0)) o.dorecz();
    await poKolei();
  }

  async obraz(): Promise<string> {
    const { tresc } = dokument();
    const znaki = jestBelka(tresc) ? tresc.obciazenia.map((o) => o.id) : [];
    const co = ['moja', 'druga'].find((q) => znaki.includes(q)) ?? 'agenta';
    const twoje = znaki.filter((id) => TWOJE.test(id)).length;

    return [
      `agent ${this.stanAgenta()}`, `okno ${this.krokOkna()}`, `weszło ${this.skutek()}`,
      ...(this.polaczenie === 'jest' ? [`ekran ${co}${tresc.nazwa === 'Kopia' ? ' jako kopia' : ''} +${twoje}${useProjekt.getState().gest !== null || zajete() ? ' w ręku' : ''}`, (await this.wersjaTeraz()) === this.znana ? 'wersja znana' : 'wersja nowsza', `zapisane ${this.zapisaneZmiany()}`] : [`połączenie ${this.polaczenie}`]),
      ...(this.polecenie === 'uloz' ? [`zadanie ${this.stanZadania()}`] : []),
    ].join(', ');
  }

  naLiscie = (): string[] => this.magazyn.lista().map((w) => w.nazwa).toSorted();

  async zamknij(): Promise<void> {
    this.zamkniety = true;
    this.odpowiedzNaPytanie('nie');
    this.pusc();
    rozlacz();

    for (const z of [...this.zapytania.splice(0), ...this.odpowiedzi.splice(0), ...(this.samo ? [this.samo] : [])]) z.zgub();

    for (const f of this.sprzataj) f();
    await poKolei();
    vi.advanceTimersByTime(CZEKAJ_NA_GEST_MS);
    await poKolei();
    rozlacz();
    vi.clearAllTimers();
    this.magazyn.zamknij();
  }

  private wywolania(wersja: string): Wywolania {
    return {
      zapisz: { nazwa: 'zmien', argumenty: { wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.b', wartosc: 450 }] } },
      cofnij: { nazwa: 'zmien', argumenty: { wersja, dzialania: [{ co: 'cofnij' }] } },
      otworz: { nazwa: 'dokument', argumenty: { wersja, zrob: { co: 'nowy', rodzaj: 'belka', nazwa: 'Od agenta' } } },
      kopia: { nazwa: 'dokument', argumenty: { wersja, zrob: { co: 'kopia', nazwa: 'Kopia' } } },
      usun: { nazwa: 'dokument', argumenty: { wersja, zrob: { co: 'usun', id: this.stara.id } } },
      uloz: { nazwa: 'zadanie', argumenty: { wersja, tytul: 'Od agenta' } },
    };
  }

  private async zlec(co: string): Promise<void> {
    const { znana: wersja } = this;
    this.polecenie = co;
    this.agent = 'czeka';

    const wywolanie = this.wywolania(wersja)[co];
    const narzedzie = NARZEDZIA.find((n) => n.nazwa === wywolanie?.nazwa);

    if (!narzedzie || !wywolanie) throw new Error(`Model zleca ${co}, a stanowisko nie wie, jakim narzędziem.`);
    void narzedzie.wykonaj(wywolanie.argumenty, { okno: this.stdio, propozycje: nowePropozycje(), kto: 'Próba', przerwij: new AbortController().signal }).then(() => 'zrobiono').catch((e: Error) => e.message).then((tekst) => { this.tekst = tekst; });
    await this.przepuscOdczyty();
  }

  private async przepuscOdczyty(): Promise<void> {
    for (let i = 0; i < 6; i++) {
      await poKolei();

      for (const z of this.doSerwera.splice(0)) z.rusz();
      await poKolei();

      while (this.zdarzenia[0]?.co === 'polecenie' && this.zdarzenia[0].zlecenie.polecenie.co === 'migawka') {
        this.dostarcz();
        await poKolei();
        this.doreczOdpowiedz();
      }
    }
  }

  private dostarcz(): void {
    const z = this.zdarzenia.shift();

    if (z) this.powiedzOknu('message', JSON.stringify(z));
  }

  private doreczOdpowiedz(): void {
    const o = this.odpowiedzi.shift();

    if (!o) throw new Error('Okno nie wysłało odpowiedzi.');
    const tresc = zOdpowiedz.parse(o.tresc);

    if (o.nr === this.nrPolecenia && tresc.stan === 'zrobiono') this.znana = tresc.wersja;

    if (o.nr === this.nrPolecenia) this.agent = 'doczytuje';
    o.dorecz();
  }

  private pusc(): void {
    this.zamknijPole();
    this.zamknijPole = nicNieRob;
    zakonczGest();
  }

  private oknoZnika(polaczenie: string): void {
    this.polaczenie = polaczenie;
    this.zdarzenia = [];
    this.wykonuje = false;
    this.pytanie = null;
    rozlacz();
    this.odlacz();
    const zostawione = [...this.zapytania.splice(0), ...this.odpowiedzi.splice(0), ...(this.samo ? [this.samo] : [])];
    this.samo = null;
    this.sprzataj.push(() => { for (const z of zostawione) z.zgub(); });
  }

  private dopisz(gest: string | null): void {
    const id = `c-${++this.twoichZmian}`;
    zmienProjekt((p) => zeZnakiem(p, id), gest);
  }

  private async zapiszPrzedOtwarciem(): Promise<void> {
    await poKolei();
    const zapis = this.zapytania.find((z) => z.metoda === 'POST' || z.metoda === 'PUT');

    if (zapis) await this.zalatw(this.wezZapis());
  }

  private odpowiedzNaPytanie(jak: keyof Przyciski): void {
    this.pytanie?.[jak]();
    this.pytanie = null;
  }

  private wez(metoda: string, adres?: string): Zapytanie {
    const i = this.zapytania.findIndex((z) => z.metoda === metoda && (adres === undefined || z.adres === adres));
    const [z] = i === -1 ? [] : this.zapytania.splice(i, 1);

    if (!z) throw new Error(`Okno nie pyta o ${metoda} ${adres ?? ''}. Pyta o: ${this.zapytania.map((q) => `${q.metoda} ${q.adres}`).join(', ') || 'nic'}.`);

    return z;
  }

  private wezZapis(): Zapytanie {
    return this.wez(this.zapytania.some((z) => z.metoda === 'PUT') ? 'PUT' : 'POST');
  }

  private naSerwerze({ metoda, adres, tresc }: Zapytanie): Promise<Response> {
    return Promise.resolve(this.api.fetch(new Request(`${ADRES}${adres.replace(/^\/api/, '')}`, { method: metoda, ...(tresc !== undefined && { body: tresc, headers: { 'content-type': 'application/json' } }) })));
  }

  private async zalatw(z: Zapytanie): Promise<void> {
    z.oddaj(await this.naSerwerze(z));
  }

  private zOkna(adres: string, { method = 'GET', body }: RequestInit = {}): Promise<Response> {
    if (this.zamkniety) return Promise.reject(zerwane('ECONNREFUSED'));
    const tresc = body === undefined || body === null ? undefined : trescZapytania(body);
    const [, klucz, co, nr] = /^\/api\/agent\/okna(?:\/([^/]+)\/(\w+)(?:\/(\d+))?)?$/.exec(adres) ?? [];

    if (co === 'odpowiedzi' && klucz !== undefined) {
      return new Promise((ok, zle) => {
        const zJsona = jsonZ(tresc ?? 'null');
        this.odpowiedzi.push({ nr: Number(nr), tresc: zJsona, dorecz: () => ok(Response.json({ przyjeto: this.most.odpowiedz(klucz, Number(nr), zOdpowiedz.parse(zJsona)) })), zgub: () => zle(zerwane('ECONNRESET')) });
      });
    }

    if (co === 'uzyte') return Promise.resolve(Response.json({ jest: true }));

    if (adres.startsWith('/api/agent')) return Promise.resolve(Response.json({ wlaczony: true, ...this.most.zglos('Okno') }));

    return new Promise((ok, zle) => { this.zapytania.push({ metoda: method, adres, tresc, oddaj: ok, zgub: () => zle(zerwane('ECONNRESET')) }); });
  }

  private async odAgenta(adres: string, { body }: RequestInit): Promise<Response> {
    if (!this.dziala) throw zerwane('ECONNREFUSED');
    const tresc = jsonZ(trescZapytania(body));

    if (adres.endsWith(SCIEZKA_DOWODU)) return Response.json({ dowod: dowodZnajomosciTokenu({ token: TOKEN, port: 4310, liczba: zPytanieODowod.parse(tresc).liczba }) });
    const { kto, polecenie } = zZlecenie.parse(tresc);

    return new Promise((ok, zle) => {
      const rusz = (): void => {
        if (!this.dziala) return zle(zerwane('ECONNREFUSED'));
        this.wLocie.add(() => zle(zerwane('ECONNRESET')));
        void this.most.wykonaj(polecenie, { kto, przerwij: new AbortController().signal }).then((odpowiedz) => ok(Response.json({ wersja: WERSJA, odpowiedz })));
      };

      this.doSerwera.push({ rusz });
    });
  }

  private zrodloZdarzen() {
    const podlacz = (adres: string, powiedz: (co: string, data: string) => void): (() => void) => {
      const odlacz = this.most.podlacz(adres.split('/')[4] ?? '', (z) => {
        this.zdarzenia.push(z);

        if (z.co === 'polecenie' && z.zlecenie.polecenie.co !== 'migawka') this.nrPolecenia = z.zlecenie.nr;
      }) ?? nicNieRob;

      this.odlacz = odlacz;
      this.powiedzOknu = powiedz;

      return odlacz;
    };

    return class {
      private readonly sluchacze = new Map<string, (e: { data: string }) => void>();
      private readonly odlacz: () => void;
      constructor(adres: string) {
        this.odlacz = podlacz(adres, (co, data) => this.sluchacze.get(co)?.({ data }));
        queueMicrotask(() => this.sluchacze.get('open')?.({ data: '' }));
      }
      addEventListener(co: string, f: (e: { data: string }) => void): void {
        this.sluchacze.set(co, f);
      }
      close(): void {
        this.odlacz();
      }
    };
  }

  private async wersjaTeraz(): Promise<string> {
    const m = await wykonaj({ kto: 'Próba', wazneDo: Date.now(), polecenie: { co: 'migawka' } });

    return m.stan === 'migawka' ? m.wersja : m.stan;
  }

  private stanAgenta(): string {
    if (this.agent === 'wie') return this.tekst === 'zrobiono' ? 'zrobiono' : slowoOdpowiedzi(this.tekst);

    return this.agent === 'doczytuje' && this.zdarzenia.length > 0 ? 'czyta' : this.agent;
  }

  private krokOkna(): string {
    const pyta = (metoda: string, adres = ''): boolean => this.zapytania.some((z) => z.metoda === metoda && (adres === '' || z.adres === adres));

    if (this.zdarzenia.some((z) => z.co === 'polecenie' && z.zlecenie.polecenie.co !== 'migawka')) return 'wDrodze';

    if (this.odpowiedzi.length > 0) return 'odpowiada';

    const tylkoCzlowiekPyta = this.zapytania.every((z) => z.metoda === 'GET' && z.adres.endsWith(this.inna.id));

    if (!this.wykonuje) return tylkoCzlowiekPyta ? 'brak' : 'robi coś, choć już odpowiedziało';

    if (this.pytanie) return 'pyta';

    if (pyta('DELETE')) return 'usuwa';

    if (pyta('POST') || pyta('PUT')) return this.polecenie === 'kopia' ? 'kopiuje' : 'zapisujePoprzedni';

    if (pyta('GET', '/api/projekty')) return this.polecenie === 'usun' ? 'szukaNaLiscie' : 'przygotowuje';

    if (this.czekaniaNaGest.size > 0) return 'czekaNaGest';

    if (this.samo) return this.polecenie === 'kopia' ? 'czekaNaZapis' : 'zapisujePoprzedni';

    return 'nie wiadomo, na co czeka';
  }

  private podgladajCzekanieNaGest(): void {
    const { setTimeout: zaplanuj, clearTimeout: odwolaj } = globalThis;
    const zegary = new Map<number, ReturnType<typeof setTimeout>>();

    const koniec = (id: number): void => {
      zegary.delete(id);
      this.czekaniaNaGest.delete(id);
    };

    vi.stubGlobal('setTimeout', (f: () => void, ms: number) => {
      const id = ++ostatniZegar;

      if (ms === CZEKAJ_NA_GEST_MS) this.czekaniaNaGest.add(id);
      zegary.set(id, zaplanuj(() => {
        koniec(id);
        f();
      }, ms));

      return id;
    });
    vi.stubGlobal('clearTimeout', (id: number | undefined) => {
      if (id === undefined) return;
      odwolaj(zegary.get(id));
      koniec(id);
    });
  }

  private skutek(): number {
    if (this.polecenie === 'kopia') return this.naLiscie().filter((n) => n === 'Kopia').length;

    return this.polecenie === 'usun' ? Number(!this.naLiscie().includes('Stary')) : this.zmianyAgenta;
  }

  private zapisaneZmiany(): number {
    return Math.max(0, ...this.magazyn.lista().map(({ id, nazwa }) => {
      if (this.oknoNieWieOKopii && nazwa === 'Kopia') return 0;
      const znaki = this.magazyn.odczytaj(id)?.projekt;
      const obciazenia = znaki && jestBelka(znaki) ? znaki.obciazenia.map((o) => o.id) : [];

      return obciazenia.includes('moja') ? obciazenia.filter((q) => TWOJE.test(q)).length : 0;
    }));
  }

  private stanZadania(): string {
    const zadanie = useZadania.getState().ukladane?.zadanie;
    const jestTwoja = zadanie?.zapis.cyfry === 5;

    if (zadanie?.tytul === 'Od agenta') return this.zmienioneZadanie && !jestTwoja ? 'bezTwojejZmiany' : 'odAgenta';

    return jestTwoja ? 'zTwojaZmiana' : 'wspolne';
  }
}

export async function przejdz(program: Program, start: Start, kroki: readonly string[]): Promise<{ krok: string; model: string; program: string }[]> {
  const { dopisek } = rozdziel(kroki.find((k) => k.startsWith('AgentZleca')) ?? '');
  await program.otworz(start, dopisek);
  const przebieg: { krok: string; model: string; program: string }[] = [];

  for (const krok of kroki) {
    const { akcja, dopisek: jak, obraz: model } = rozdziel(krok);
    const obraz = await program.krok(akcja, jak).then(() => program.obraz()).catch(String);
    przebieg.push({ krok: `${akcja} ${jak}`.trim(), model, program: obraz });

    if (przebieg.at(-1)?.program !== model) break;
  }

  return przebieg;
}
