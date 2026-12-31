import { resolve } from 'node:path';
import vm from 'node:vm';
import { build } from 'vite';
import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia';
import type { Projekt } from '@strzemie/silnik';
import { nowyMost, type MostOkien, type ZdarzenieOkna } from '../../../serwer/src/agent/most.ts';
import { utworzApi } from '../../../serwer/src/api.ts';
import { otworzMagazyn, type Magazyn } from '../../../serwer/src/baza.ts';
import type { Strona } from './wejscie.ts';

const ADRES = 'http://localhost:4310';

const PRZEKROCZONY_CZAS_MS = 8000;

const NAJWIECEJ_ZDARZEN = 20_000;

export async function zbudujStrone(): Promise<vm.Script> {
  const wynik = await build({
    configFile: false, logLevel: 'error', mode: 'production', define: { 'process.env.NODE_ENV': '"production"' }, root: resolve(import.meta.dirname, '../..'),
    build: { write: false, minify: false, lib: { entry: resolve(import.meta.dirname, 'wejscie.ts'), formats: ['iife'], name: 'okno' }, rolldownOptions: { external: [/\/(teczka|slup|stopa|powierzchnia)\/(otworz|widok|stan|kadr)\.ts$/, /\/uklad\/widok\.ts$/] } },
  });

  const [paczka] = Array.isArray(wynik) ? wynik : [wynik];

  if (!paczka || !('output' in paczka)) throw new Error('Strona się nie zbudowała.');
  const kod = paczka.output.find((p) => p.type === 'chunk')!;

  return new vm.Script(kod.type === 'chunk' ? kod.code : '', { filename: 'okno.js' });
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
  f: () => unknown;
  okno: Okno | null;
}

export interface Siec {
  zgubioneZapytania: number;
  zgubioneOdpowiedzi: number;
  najwolniej: number;
}

export interface Okno {
  nr: number;
  strona: Strona;
  zyje: boolean;
  zamrozoneDo: number;
  sesja: Map<string, string>;
  sluchacze: Map<string, Set<() => void>>;
  gest: boolean;
}

const pamiec = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } });

export class Swiat {
  teraz = 1_800_000_000_000;
  readonly los: () => number;
  readonly magazyn: Magazyn = otworzMagazyn(':memory:');
  readonly most: MostOkien;
  readonly okna: Okno[] = [];
  readonly bledy: unknown[] = [];
  private readonly api = utworzApi(this.magazyn);
  private readonly wspolna = new Map<string, string>([['strzemie.roboczy', 'null']]);
  private readonly siec: Siec;
  private readonly skrypt: vm.Script;
  private kolejka: Zaplanowane[] = [];
  private nr = 0;

  constructor(skrypt: vm.Script, ziarno: number, siec: Siec) {
    this.skrypt = skrypt;
    this.los = losowe(ziarno);
    this.siec = siec;
    this.most = nowyMost(() => ADRES, { teraz: () => this.teraz, zaplanuj: (f, ms) => this.zaplanuj(ms, f) });
  }

  zaplanuj(ms: number, f: () => unknown, okno: Okno | null = null): () => void {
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

  private fetch(okno: Okno, adres: string, { method = 'GET', body }: RequestInit = {}): Promise<unknown> {
    return new Promise((ok, zle) => {
      const [bezZapytania, bezOdpowiedzi] = [this.los() < this.siec.zgubioneZapytania, this.los() < this.siec.zgubioneOdpowiedzi];

      if (bezZapytania || bezOdpowiedzi) this.zaplanuj(PRZEKROCZONY_CZAS_MS, () => zle(new Error('Przekroczony czas.')), okno);

      if (bezZapytania) return;
      this.zaplanuj(this.opoznienie(), async () => {
        const { status, tekst } = await this.serwer(adres, method, body as string | undefined);

        if (!bezOdpowiedzi) this.zaplanuj(this.opoznienie(), () => ok({ ok: status < 300, status, json: async () => (tekst === '' ? null : this.wOknie(okno, tekst)) }), okno);
      });
    });
  }

  private wOknie(okno: Okno, tekst: string): unknown {
    return (okno.strona as unknown as { JSON: JSON }).JSON.parse(tekst);
  }

  private async serwer(adres: string, method: string, body: string | undefined): Promise<{ status: number; tekst: string }> {
    const sciezka = adres.replace(/^\/api/, '');
    const [, klucz, co, nr] = /^\/agent\/okna(?:\/([^/]+)\/(\w+)(?:\/(\d+))?)?$/.exec(sciezka) ?? [];

    if (sciezka.startsWith('/agent')) {
      const tresc = body === undefined ? {} : JSON.parse(body) as { nazwa?: string };

      if (co === 'odpowiedzi') return { status: 200, tekst: JSON.stringify({ przyjeto: this.most.odpowiedz(klucz!, Number(nr), tresc) }) };

      if (co === 'uzyte') return { status: 200, tekst: JSON.stringify({ jest: this.most.uzyte(klucz!, tresc.nazwa ?? '') }) };

      return { status: 200, tekst: JSON.stringify({ wlaczony: true, ...this.most.zglos(tresc.nazwa ?? '') }) };
    }

    const odp = await this.api.fetch(new Request(`${ADRES}${sciezka}`, { method, ...(body !== undefined && { body, headers: { 'content-type': 'application/json' } }) }));

    return { status: odp.status, tekst: await odp.text() };
  }

  private zrodloZdarzen(okno: Okno) {
    const { most, zerwania } = this;
    const [zaplanuj, opoznienie, teraz] = [this.zaplanuj.bind(this), this.opoznienie.bind(this), () => this.teraz];

    return class {
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      private odlacz: (() => void) | null = null;
      private otwarte = true;
      private ostatnie = 0;
      constructor(adres: string) {
        const klucz = adres.split('/')[4]!;
        zaplanuj(opoznienie(), () => {
          if (!this.otwarte || !okno.zyje) return;
          this.odlacz = most.podlacz(klucz, (z: ZdarzenieOkna) => {
            const data = JSON.stringify(z);
            this.ostatnie = Math.max(this.ostatnie, teraz() + opoznienie());
            zaplanuj(this.ostatnie - teraz(), () => { if (this.otwarte) this.onmessage?.({ data }); }, okno);
          });
          zaplanuj(opoznienie(), () => (this.odlacz ? this.onopen?.() : this.onerror?.()), okno);
        });
        zerwania.push({ okno, zerwij: () => {
          this.odlacz?.();
          this.odlacz = null;

          if (this.otwarte && okno.zyje) this.onerror?.();
        } });
      }
      close(): void {
        this.otwarte = false;
        zaplanuj(opoznienie(), () => this.odlacz?.());
      }
    };
  }
  readonly zerwania: { okno: Okno; zerwij: () => void }[] = [];

  otworz(sesja = new Map<string, string>()): Okno {
    const okno = { nr: this.okna.length, zyje: true, zamrozoneDo: 0, sesja, sluchacze: new Map(), gest: false } as unknown as Okno;
    const nasluchuj = { addEventListener: (co: string, f: () => void) => { okno.sluchacze.set(co, (okno.sluchacze.get(co) ?? new Set()).add(f)); }, removeEventListener: (co: string, f: () => void) => { okno.sluchacze.get(co)?.delete(f); } };
    const zegary = new Map<number, () => void>();
    const lokacja = { hash: '', hostname: 'localhost', pathname: '/', search: '', href: `${ADRES}/` };

    const globalne: Record<string, unknown> = {
      ...nasluchuj, location: lokacja, history: { replaceState: () => undefined }, navigator: { hardwareConcurrency: 2 }, sessionStorage: pamiec(sesja), localStorage: pamiec(this.wspolna), console: { ...console, error: (...a: unknown[]) => this.bledy.push(a) },
      document: { ...nasluchuj, visibilityState: 'visible', querySelectorAll: () => [], documentElement: { style: {} }, createElement: () => ({ style: {} }) }, matchMedia: () => ({ matches: false, ...nasluchuj }), crypto, performance, URL, TextEncoder, TextDecoder, Blob, structuredClone,
      requestAnimationFrame: (f: () => void) => {
        this.zaplanuj(16, f, okno);

        return 1;
      }, cancelAnimationFrame: () => undefined, queueMicrotask,
      setTimeout: (f: () => void, ms = 0) => {
        const id = ++this.nr;
        zegary.set(id, this.zaplanuj(ms, () => {
          zegary.delete(id);
          f();
        }, okno));

        return id;
      }, clearTimeout: (id: number) => {
        zegary.get(id)?.();
        zegary.delete(id);
      },
      AbortSignal: { timeout: () => undefined }, fetch: (a: string, o?: RequestInit) => this.fetch(okno, a, o), EventSource: this.zrodloZdarzen(okno), swiatTeraz: () => this.teraz,
    };

    const kontekst = vm.createContext(globalne);
    Object.assign(globalne, { window: kontekst, self: kontekst });
    vm.runInContext('Date.now = swiatTeraz;', kontekst);
    this.skrypt.runInContext(kontekst);
    okno.strona = globalne.strona as Strona;
    Object.defineProperty(okno.strona, 'JSON', { value: vm.runInContext('JSON', kontekst) });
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

  odswiez(okno: Okno): Okno {
    this.zamknij(okno);

    return this.otworz(okno.sesja);
  }

  zlec(polecenie: Polecenie, kto = 'Agent'): Promise<Odpowiedz> {
    return this.most.wykonaj(polecenie, { kto, przerwij: new AbortController().signal });
  }

  projekty(): Projekt[] {
    return this.magazyn.lista().flatMap((w) => {
      const z = this.magazyn.odczytaj(w.id);

      return z ? [z.projekt as Projekt] : [];
    });
  }
}
