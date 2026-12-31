import { resolve } from 'node:path';
import vm from 'node:vm';
import { build } from 'vite';
import { zJson, type Json } from '@strzemie/edycja/json';
import { KOMUNIKATY, niepewna, odmowa, zOdpowiedz, zPolecenie, type Odpowiedz, type Polecenie } from '@strzemie/narzedzia';
import type { Projekt } from '@strzemie/silnik';
import { odczytajJson, pewne } from '@strzemie/silnik/granica';
import type { ZdarzenieOkna } from '@strzemie/narzedzia/okno';
import { nowyMost, type MostOkien } from '../../../serwer/src/agent/most.ts';
import { dowodZnajomosciTokenu, SCIEZKA_DOWODU, zPytanieODowod } from '../../../serwer/src/agent/dowod.ts';
import { oknoProgramu, type OknoProgramu } from '../../../serwer/src/agent/okno-programu.ts';
import { utworzApi } from '../../../serwer/src/api.ts';
import { otworzMagazyn, type Magazyn } from '../../../serwer/src/baza.ts';
import { trescZapytania, zNazwany } from '../tresc-zapytania.ts';
import type { Strona } from './wejscie.ts';

const ADRES = 'http://localhost:4310';

const CHWILA_MS = 10;

const PRZEKROCZONY_CZAS_MS = 8000;

const WERSJA = 'z symulacji';

const TOKEN = 'token-z-symulacji';

const jakoOdpowiedz = (tresc: Json) => {
  const tekst = JSON.stringify(tresc);

  return { ok: true, status: 200, text: async () => tekst, json: async () => zJson.parse(JSON.parse(tekst)) };
};

const brakPolaczenia = (code: 'ECONNREFUSED' | 'ECONNRESET'): TypeError => new TypeError('fetch failed', { cause: { code } });

const NAJWIECEJ_ZDARZEN = 20_000;

export async function zbudujStrone(): Promise<vm.Script> {
  const wynik = await build({
    configFile: false, logLevel: 'error', mode: 'production', define: { 'process.env.NODE_ENV': '"production"' }, root: resolve(import.meta.dirname, '../..'), resolve: { alias: { '@base-ui/react/toast': resolve(import.meta.dirname, 'powiadomienia.ts') } },
    build: { write: false, minify: false, lib: { entry: resolve(import.meta.dirname, 'wejscie.ts'), formats: ['iife'], name: 'okno' }, rolldownOptions: { external: [/\/(teczka|slup|stopa|powierzchnia)\/(otworz|widok|stan|kadr)\.ts$/, /\/uklad\/(otworz|widok)\.ts$/] } },
  });

  const [paczka] = Array.isArray(wynik) ? wynik : [wynik];

  if (!('output' in paczka)) throw new Error('Strona się nie zbudowała.');
  const kod = paczka.output.find((p) => p.type === 'chunk')!;

  return new vm.Script(kod.code, { filename: 'okno.js' });
}

export function losowe(ziarno: number): () => number {
  let s = ziarno;

  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

interface Zaplanowane {
  kiedy: number;
  nr: number;
  f: () => void | Promise<void>;
  okno: Karta | null;
}

export interface Siec {
  zgubioneZapytania: number;
  zgubioneOdpowiedzi: number;
  najwolniej: number;
  gubiOdpowiedziNa?: string;
}

interface Karta {
  nr: number;
  zyje: boolean;
  zamrozoneDo: number;
  sesja: Map<string, string>;
  sluchacze: Map<string, Set<(e?: { key: string }) => void>>;
  gest: boolean;
}

export interface Okno extends Karta {
  strona: Strona;
}

export interface ZapisNaSerwerze {
  readonly okno: number;
  readonly id: string;
  readonly rewizja: number;
  readonly projekt: Json;
  readonly odmiana: string | undefined;
}

export interface Podgladacz {
  zapisano(z: ZapisNaSerwerze): void;
  odmowiono(okno: number): void;
  odlozono(okno: number, klucz: string, tekst: string): void;
}

interface OdpowiedzSieci {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<Json>;
}

const pamiec = (m: Map<string, string>, zmieniono: (klucz: string, wartosc: string) => void) => ({
  get length() { return m.size; },
  key: (i: number) => [...m.keys()][i] ?? null,
  getItem: (k: string) => m.get(k) ?? null,
  setItem: (k: string, v: string) => {
    m.set(k, v);
    zmieniono(k, v);
  },
  removeItem: (k: string) => { m.delete(k); },
});

export class Swiat {
  teraz = 1_800_000_000_000;
  readonly los: () => number;
  magazyn: Magazyn;
  most: MostOkien;
  dziala = true;
  readonly okna: Okno[] = [];
  readonly bledy: unknown[] = [];
  podglada: Podgladacz | null = null;
  private api: ReturnType<typeof utworzApi>;
  private readonly wspolna = new Map<string, string>([['strzemie.roboczy', 'null']]);
  private siec: Siec;
  private readonly skrypt: vm.Script;
  private readonly wToku = new Set<() => void>();
  private adresWPliku: string | null = ADRES;
  private kolejka: Zaplanowane[] = [];
  wDrodze = 0;
  private nr = 0;

  constructor(skrypt: vm.Script, ziarno: number, siec: Siec, plikBazy = ':memory:') {
    this.magazyn = otworzMagazyn(plikBazy);
    this.api = utworzApi(this.magazyn);
    this.skrypt = skrypt;
    this.los = losowe(ziarno);
    this.siec = siec;
    this.most = this.nowyMost();
  }

  ustawSiec(siec: Siec): void {
    this.siec = siec;
  }

  async przyZamknietejBazie(plikBazy: string, praca: () => void): Promise<void> {
    while (this.wDrodze > 0) await this.biegnij(CHWILA_MS);
    this.magazyn.zamknij();
    praca();
    this.magazyn = otworzMagazyn(plikBazy);
    this.api = utworzApi(this.magazyn);
  }

  private nowyMost(): MostOkien {
    return nowyMost(() => ADRES, { teraz: () => this.teraz, zaplanuj: (f, ms) => this.zaplanuj(ms, f) });
  }

  zatrzymajSerwer(jak: 'zamknięty' | 'zabity'): void {
    this.dziala = false;

    if (jak === 'zamknięty') {
      this.adresWPliku = null;
      this.most.zamknij();
    } else for (const z of this.zerwania) this.zaplanuj(this.opoznienie(), z.zerwij);

    for (const zerwij of this.wToku) zerwij();
    this.wToku.clear();
  }

  uruchomSerwer(): void {
    this.dziala = true;
    this.adresWPliku = ADRES;
    this.most = this.nowyMost();
  }

  private polacz<T>(naKogoCzeka: 'serwer' | 'okno', praca: () => Promise<T>): Promise<T> {
    return new Promise((ok, zle) => {
      this.zaplanuj(this.opoznienie(), () => {
        if (!this.dziala) return zle(brakPolaczenia('ECONNREFUSED'));
        const zerwij = () => zle(brakPolaczenia('ECONNRESET'));
        this.wToku.add(zerwij);

        const gotowe = praca().then((wynik) => {
          this.zaplanuj(this.opoznienie(), () => {
            this.wToku.delete(zerwij);
            ok(wynik);
          });
        });

        return naKogoCzeka === 'serwer' ? gotowe : undefined;
      });
    });
  }

  agentStdio(): OknoProgramu {
    return oknoProgramu({
      plik: () => ({ token: TOKEN, adres: this.adresWPliku, wersja: WERSJA }),
      wyslij: (adres, { body, signal }) => this.polacz('okno', async () => {
        if (adres.endsWith(SCIEZKA_DOWODU)) {
          const { liczba } = pewne(odczytajJson(zPytanieODowod, trescZapytania(body)));

          return jakoOdpowiedz({ dowod: dowodZnajomosciTokenu({ token: TOKEN, port: Number(new URL(adres).port), liczba }) });
        }

        const { kto, polecenie } = JSON.parse(trescZapytania(body)) as { kto: string; polecenie: Json };
        const odpowiedz = await this.most.wykonaj(zPolecenie.parse(polecenie), { kto, przerwij: signal ?? new AbortController().signal });

        return jakoOdpowiedz({ wersja: WERSJA, odpowiedz });
      }),
    }, WERSJA);
  }

  zaplanuj(ms: number, f: () => void | Promise<void>, okno: Karta | null = null): () => void {
    const z: Zaplanowane = { kiedy: this.teraz + Math.max(ms, 0), nr: ++this.nr, f, okno };
    this.kolejka.push(z);

    return () => { this.kolejka = this.kolejka.filter((q) => q !== z); };
  }

  async biegnij(ms: number): Promise<void> {
    const koniec = this.teraz + ms;

    for (let i = 0; ; i++) {
      if (i > NAJWIECEJ_ZDARZEN) throw new Error('Symulacja się nie kończy.');
      await new Promise((ok) => { setImmediate(ok); });
      const z = this.kolejka.reduce<Zaplanowane | null>((a, b) => (!a || b.kiedy < a.kiedy || (b.kiedy === a.kiedy && b.nr < a.nr) ? b : a), null);

      if (!z || z.kiedy > koniec) break;
      this.kolejka = this.kolejka.filter((q) => q !== z);
      this.teraz = Math.max(this.teraz, z.kiedy);

      if (z.okno && !z.okno.zyje) continue;

      if (z.okno && z.okno.zamrozoneDo > this.teraz) {
        this.kolejka.push({ ...z, kiedy: z.okno.zamrozoneDo });
        continue;
      }

      try { await z.f(); } catch (e) { this.bledy.push(e); }
    }

    this.teraz = koniec;
  }

  private opoznienie(): number {
    return 1 + Math.floor(this.los() ** 3 * this.siec.najwolniej);
  }

  private fetch(okno: Karta, jsonOkna: JSON, adres: string, { method = 'GET', body }: RequestInit = {}): Promise<OdpowiedzSieci> {
    return new Promise((ok, zle) => {
      const [bezZapytania, zgubiona] = [this.los() < this.siec.zgubioneZapytania, this.los() < this.siec.zgubioneOdpowiedzi];
      const bezOdpowiedzi = zgubiona || (this.siec.gubiOdpowiedziNa !== undefined && `${method} ${adres}` === this.siec.gubiOdpowiedziNa);

      if (bezZapytania || bezOdpowiedzi) this.zaplanuj(PRZEKROCZONY_CZAS_MS, () => zle(new Error('Przekroczony czas.')), okno);

      if (bezZapytania) return;
      this.wDrodze++;
      this.polacz('serwer', () => this.serwer(okno.nr, adres, method, body as string | undefined)).then(({ status, tekst }) => {
        this.zaplanuj(0, () => { this.wDrodze--; });

        if (!bezOdpowiedzi) this.zaplanuj(0, () => ok({ ok: status < 300, status, json: async () => (tekst === '' ? null : zJson.parse(jsonOkna.parse(tekst))) }), okno);
      }, (e: Error) => {
        this.zaplanuj(0, () => { this.wDrodze--; });
        this.zaplanuj(0, () => zle(e), okno);
      });
    });
  }

  private async serwer(okno: number, adres: string, method: string, body: string | undefined): Promise<{ status: number; tekst: string }> {
    const sciezka = adres.replace(/^\/api/, '');
    const [, klucz, co, nr] = /^\/agent\/okna(?:\/([^/]+)\/(\w+)(?:\/(\d+))?)?$/.exec(sciezka) ?? [];

    if (sciezka.startsWith('/agent')) {
      if (co === 'odpowiedzi') return { status: 200, tekst: JSON.stringify({ przyjeto: this.most.odpowiedz(klucz!, Number(nr), pewne(odczytajJson(zOdpowiedz, body ?? 'null'))) }) };
      const { nazwa } = pewne(odczytajJson(zNazwany, body ?? '{}'));

      if (co === 'uzyte') return { status: 200, tekst: JSON.stringify({ jest: this.most.uzyte(klucz!, nazwa) }) };

      return { status: 200, tekst: JSON.stringify({ wlaczony: true, ...this.most.zglos(nazwa) }) };
    }

    const odp = await this.api.fetch(new Request(`${ADRES}${sciezka}`, { method, ...(body !== undefined && { body, headers: { 'content-type': 'application/json' } }) }));

    const tekst = await odp.text();

    if (odp.status === 409) this.podglada?.odmowiono(okno);

    if (odp.ok && body !== undefined && sciezka.startsWith('/projekty')) {
      const wyslane = JSON.parse(body) as { projekt: Json; pochodzenie?: { odmiana: string } };
      const { id, rewizja } = JSON.parse(tekst) as { id?: string; rewizja: number };

      if (id !== undefined) this.podglada?.zapisano({ okno, id, rewizja, projekt: wyslane.projekt, odmiana: wyslane.pochodzenie?.odmiana });
    }

    return { status: odp.status, tekst };
  }

  private zrodloZdarzen(okno: Karta) {
    const { zerwania } = this;
    const [zaplanuj, opoznienie, teraz] = [this.zaplanuj.bind(this), this.opoznienie.bind(this), () => this.teraz];
    const podlacz: MostOkien['podlacz'] = (klucz, nadaj) => (this.dziala ? this.most.podlacz(klucz, nadaj) : null);

    return class {
      private readonly sluchacze = new Map<string, (e: { data: string }) => void>();
      private odlacz: (() => void) | null = null;
      private otwarte = true;
      private ostatnie = 0;
      constructor(adres: string) {
        const klucz = adres.split('/')[4]!;
        zaplanuj(opoznienie(), () => {
          if (!this.otwarte || !okno.zyje) return;
          this.odlacz = podlacz(klucz, (z: ZdarzenieOkna) => {
            const data = JSON.stringify(z);
            this.ostatnie = Math.max(this.ostatnie, teraz() + opoznienie());
            zaplanuj(this.ostatnie - teraz(), () => { if (this.otwarte) this.powiedz('message', data); }, okno);
          });
          zaplanuj(opoznienie(), () => this.powiedz(this.odlacz ? 'open' : 'error'), okno);
        });
        zerwania.push({ okno, zerwij: () => {
          this.odlacz?.();
          this.odlacz = null;

          if (this.otwarte && okno.zyje) this.powiedz('error');
        } });
      }
      addEventListener(co: string, f: (e: { data: string }) => void): void {
        this.sluchacze.set(co, f);
      }
      private powiedz(co: string, data = ''): void {
        this.sluchacze.get(co)?.({ data });
      }
      close(): void {
        this.otwarte = false;
        zaplanuj(opoznienie(), () => this.odlacz?.());
      }
    };
  }
  readonly zerwania: { okno: Karta; zerwij: () => void }[] = [];

  private readonly trzymane = new Map<string, Karta>();

  private zamki(okno: Karta) {
    return {
      request: async (nazwa: string, _: { ifAvailable: true }, praca: (zamek: { name: string } | null) => Promise<void>): Promise<void> => {
        if (this.trzymane.get(nazwa)?.zyje) return praca(null);
        this.trzymane.set(nazwa, okno);

        try { await praca({ name: nazwa }); } finally { this.trzymane.delete(nazwa); }
      },
    };
  }

  private powiedzInnym(nadawca: Karta, key: string): void {
    for (const okno of this.okna) if (okno !== nadawca && okno.zyje) this.zaplanuj(1, () => { for (const f of okno.sluchacze.get('storage') ?? []) f({ key }); }, okno);
  }

  kopiaDla(sesja: ReadonlyMap<string, string>): string | undefined {
    return sesja.get('strzemie.roboczy') ?? this.wspolna.get('strzemie.roboczy');
  }

  otworz(sesja = new Map<string, string>()): Okno {
    const karta: Karta = { nr: this.okna.length, zyje: true, zamrozoneDo: 0, sesja, sluchacze: new Map(), gest: false };
    const nasluchuj = { addEventListener: (co: string, f: () => void) => { karta.sluchacze.set(co, (karta.sluchacze.get(co) ?? new Set()).add(f)); }, removeEventListener: (co: string, f: () => void) => { karta.sluchacze.get(co)?.delete(f); } };
    let jsonOkna: JSON = JSON;
    const zegary = new Map<number, () => void>();
    const lokacja = { hash: '', hostname: 'localhost', pathname: '/', search: '', href: `${ADRES}/` };

    const globalne = {
      ...nasluchuj, location: lokacja, history: { replaceState: () => undefined }, navigator: { hardwareConcurrency: 2, locks: this.zamki(karta) }, sessionStorage: pamiec(sesja, (key, v) => this.podglada?.odlozono(karta.nr, key, v)), localStorage: pamiec(this.wspolna, (key, v) => {
        this.podglada?.odlozono(karta.nr, key, v);
        this.powiedzInnym(karta, key);
      }), console: { ...console, error: (...a: unknown[]) => this.bledy.push(a) },
      document: { ...nasluchuj, visibilityState: 'visible', querySelectorAll: () => [], documentElement: { style: {} }, createElement: () => ({ style: {} }) }, matchMedia: () => ({ matches: false, ...nasluchuj }), crypto, performance, URL, TextEncoder, TextDecoder, Blob, structuredClone,
      requestAnimationFrame: (f: () => void) => {
        this.zaplanuj(16, f, karta);

        return 1;
      }, cancelAnimationFrame: () => undefined, queueMicrotask,
      setTimeout: (f: () => void, ms = 0) => {
        const id = ++this.nr;
        zegary.set(id, this.zaplanuj(ms, () => {
          zegary.delete(id);
          f();
        }, karta));

        return id;
      }, clearTimeout: (id: number) => {
        zegary.get(id)?.();
        zegary.delete(id);
      },
      AbortSignal: { timeout: () => undefined }, fetch: (a: string, o?: RequestInit) => this.fetch(karta, jsonOkna, a, o), EventSource: this.zrodloZdarzen(karta), swiatTeraz: () => this.teraz,
    };

    const kontekst = vm.createContext(globalne);
    Object.assign(globalne, { window: kontekst, self: kontekst });
    vm.runInContext('Date.now = swiatTeraz;', kontekst);
    jsonOkna = vm.runInContext('JSON', kontekst);
    this.skrypt.runInContext(kontekst);
    const strona: Strona = vm.runInContext('strona', kontekst);
    const okno: Okno = Object.assign(karta, { strona });
    this.okna.push(okno);
    okno.strona.uruchomZapis();
    void okno.strona.polacz();

    return okno;
  }

  zamknij(okno: Okno): void {
    for (const f of okno.sluchacze.get('pagehide') ?? []) f();
    okno.zyje = false;

    for (const z of this.zerwania) if (z.okno === okno) this.zaplanuj(this.opoznienie(), z.zerwij);
  }

  pamiecNaDysku(): ReadonlyMap<string, string> {
    return new Map(this.wspolna);
  }

  wyrwijWtyczke(pamiecNaDysku: ReadonlyMap<string, string>): void {
    for (const okno of this.okna) {
      okno.zyje = false;
    }

    this.wspolna.clear();

    for (const [klucz, wartosc] of pamiecNaDysku) {
      this.wspolna.set(klucz, wartosc);
    }
  }

  odswiez(okno: Okno): Okno {
    this.zamknij(okno);

    return this.otworz(okno.sesja);
  }

  zlec(polecenie: Polecenie, kto = 'Agent'): Promise<Odpowiedz> {
    if (!this.dziala) return Promise.resolve(odmowa(KOMUNIKATY.programZamkniety));
    const zerwane = Promise.withResolvers<Odpowiedz>();
    const zerwij = () => zerwane.resolve(niepewna(KOMUNIKATY.zamknietoWTrakcie));
    this.wToku.add(zerwij);

    return Promise.race([zerwane.promise, this.most.wykonaj(polecenie, { kto, przerwij: new AbortController().signal })]).finally(() => this.wToku.delete(zerwij));
  }

  projekty(): Projekt[] {
    return this.magazyn.lista().flatMap((w) => {
      const z = this.magazyn.odczytaj(w.id);

      return z ? [z.projekt as Projekt] : [];
    });
  }
}
