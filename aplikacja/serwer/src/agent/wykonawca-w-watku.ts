import { Worker } from 'node:worker_threads';
import { BladNarzedzia, KOMUNIKATY, NIE_POWTARZAJ, niepewna, tylkoCzyta, type Okno, type WynikNarzedzia } from '@strzemie/narzedzia';
import { nic, nieWiadomo, zdanie, zZdania, type Zdanie } from '@strzemie/narzedzia/zdanie';
import type { Wykonawca } from './mcp.ts';
import type { DoWatku, ZWatku } from './wykonawca.ts';

const NAJDLUZEJ_MS = 90_000;

interface Zlecone {
  kto: string;
  przerwij: AbortSignal;
  wyslaloZmiane: boolean;
  ok(w: WynikNarzedzia): void;
  zle(e: Error): void;
}

const przerwane = (czemu: Zdanie, { wyslaloZmiane }: Pick<Zlecone, 'wyslaloZmiane'>): BladNarzedzia => new BladNarzedzia(wyslaloZmiane ? nieWiadomo(zdanie`${czemu} ${NIE_POWTARZAJ}`) : nic`${czemu} Nic nie zmieniono.`);

export function wykonawcaWWatku(okno: Okno): Wykonawca & { zamknij(): void } {
  const zlecone = new Map<number, Zlecone>();
  let watek: Worker | null = null;
  let nr = 0;

  const przerwijWszystko = (czemu: Zdanie): void => {
    const dawny = watek;
    watek = null;
    void dawny?.terminate();

    for (const z of zlecone.values()) z.zle(przerwane(czemu, z));
    zlecone.clear();
  };

  const uruchom = (): Worker => {
    const w = new Worker(new URL('./watek.ts', import.meta.url));
    w.unref();
    w.on('message', (m: ZWatku) => {
      const z = zlecone.get(m.co === 'okno' ? m.zlecenie : m.nr);

      if (m.co === 'okno') {
        if (z && !tylkoCzyta(m.polecenie)) z.wyslaloZmiane = true;
        const wykonane = z ? okno.wykonaj(m.polecenie, z) : Promise.resolve(niepewna(KOMUNIKATY.nieOdpowiada));
        void wykonane.then((odpowiedz) => w.postMessage({ co: 'okno', nr: m.nr, odpowiedz } satisfies DoWatku));

        return;
      }

      zlecone.delete(m.nr);

      if (m.co === 'wynik') z?.ok(m.wynik);
      else z?.zle(m.dlaAgenta ? new BladNarzedzia(zZdania.parse(m.tresc)) : new Error(m.tresc));
    });
    w.on('error', () => { if (watek === w) przerwijWszystko(zdanie`Obliczenie się nie powiodło.`); });

    return w;
  };

  return {
    wykonaj: (nazwa, argumenty, { kto, przerwij }) => new Promise((ok, zle) => {
      const numer = ++nr;
      const zegar = setTimeout(() => przerwijWszystko(zdanie`Obliczenie trwało za długo i zostało przerwane.`), NAJDLUZEJ_MS);
      zegar.unref();
      zlecone.set(numer, { kto, przerwij, wyslaloZmiane: false, ok: (w) => {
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
