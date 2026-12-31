import type { PolaJson } from '@strzemie/edycja/json';
import { Worker } from 'node:worker_threads';
import { BladNarzedzia, NARZEDZIA, nowePropozycje, odmowa, KOMUNIKATY, type Odpowiedz, type Okno, type Polecenie, type WynikNarzedzia } from '@strzemie/narzedzia';
import type { Wykonawca } from './mcp.ts';
import { cudze, zdanie, zZdania, type Zdanie } from '@strzemie/narzedzia/zdanie';

export type DoWatku = { co: 'zlecenie'; nr: number; nazwa: string; argumenty: PolaJson; kto: string } | { co: 'okno'; nr: number; odpowiedz: Odpowiedz };

export type ZWatku = { co: 'wynik'; nr: number; wynik: WynikNarzedzia } | { co: 'blad'; nr: number; tresc: string; dlaAgenta: boolean } | { co: 'okno'; nr: number; zlecenie: number; polecenie: Polecenie };

const NAJDLUZEJ_MS = 90_000;

export function wykonawcaNaMiejscu(okno: Okno): Wykonawca {
  const propozycje = nowePropozycje();

  return {
    wykonaj: async (nazwa, argumenty, zlecajacy) => {
      const n = NARZEDZIA.find((q) => q.nazwa === nazwa);

      if (!n) throw new BladNarzedzia(zdanie`Nie ma narzędzia ${cudze(nazwa)}.`);

      return n.wykonaj(argumenty, { ...zlecajacy, okno, propozycje });
    },
  };
}

interface Zlecone {
  kto: string;
  przerwij: AbortSignal;
  ok(w: WynikNarzedzia): void;
  zle(e: Error): void;
}

export function wykonawcaWWatku(okno: Okno): Wykonawca & { zamknij(): void } {
  const zlecone = new Map<number, Zlecone>();
  let watek: Worker | null = null;
  let nr = 0;

  const przerwijWszystko = (tresc: Zdanie): void => {
    const dawny = watek;
    watek = null;
    void dawny?.terminate();

    for (const z of zlecone.values()) z.zle(new BladNarzedzia(tresc));
    zlecone.clear();
  };

  const uruchom = (): Worker => {
    const w = new Worker(new URL('./watek.ts', import.meta.url));
    w.unref();
    w.on('message', (m: ZWatku) => {
      const z = zlecone.get(m.co === 'okno' ? m.zlecenie : m.nr);

      if (m.co === 'okno') {
        const wykonane = z ? okno.wykonaj(m.polecenie, z) : Promise.resolve(odmowa(KOMUNIKATY.nieOdpowiada));
        void wykonane.then((odpowiedz) => w.postMessage({ co: 'okno', nr: m.nr, odpowiedz } satisfies DoWatku));

        return;
      }

      zlecone.delete(m.nr);

      if (m.co === 'wynik') z?.ok(m.wynik);
      else z?.zle(m.dlaAgenta ? new BladNarzedzia(zZdania.parse(m.tresc)) : new Error(m.tresc));
    });
    w.on('error', () => { if (watek === w) przerwijWszystko(zdanie`Obliczenie się nie powiodło. Spróbuj jeszcze raz.`); });

    return w;
  };

  return {
    wykonaj: (nazwa, argumenty, { kto, przerwij }) => new Promise((ok, zle) => {
      const numer = ++nr;
      const zegar = setTimeout(() => przerwijWszystko(zdanie`Obliczenie trwało za długo i zostało przerwane.`), NAJDLUZEJ_MS);
      zegar.unref();
      zlecone.set(numer, { kto, przerwij, ok: (w) => {
        clearTimeout(zegar);
        ok(w);
      }, zle: (e) => {
        clearTimeout(zegar);
        zle(e);
      } });
      watek ??= uruchom();
      watek.postMessage({ co: 'zlecenie', nr: numer, nazwa, argumenty, kto } satisfies DoWatku);
    }),
    zamknij: () => przerwijWszystko(zdanie`Strzemię się zamyka.`),
  };
}
