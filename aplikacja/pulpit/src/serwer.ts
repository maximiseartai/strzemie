/** Serwer widziany z okna: gdzie odpowiada, z jakim tokenem i co zrobić, gdy przestanie. */
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { utilityProcess, type UtilityProcess } from 'electron';
import { agentPulpitu } from './agent.ts';
import type { DoSerwera, OdSerwera, PowodAwarii } from './umowa-serwera.ts';

export class BladSerwera extends Error {
  readonly powod: PowodAwarii;
  constructor(powod: PowodAwarii, tresc: string) {
    super(tresc);
    this.powod = powod;
  }
}

export interface Polaczenie {
  adres: string;
  token: string;
}

export interface Serwer {
  /** Czeka na start. Po awarii to już adres nowego procesu. Odrzuca z `BladSerwera`. */
  polaczenie(): Promise<Polaczenie>;
  ileNowych(sciezka: string): Promise<number>;
  przenies(sciezka: string): Promise<number>;
  zamknij(): Promise<void>;
}

/** Tyle nagłych końców w minucie znaczy, że kolejny start nic nie da. */
const NAJWIECEJ_WZNOWIEN = 3;
const NAJDLUZSZE_ZAMYKANIE = 1500;

/** @param onAwaria serwer pada raz za razem albo po awarii nie wstał */
export function uruchomSerwer(plikBazy: string, dawnaBaza: string, port: number, onAdres: (p: Polaczenie) => void, onAwaria: () => void): Serwer {
  const token = randomBytes(32).toString('base64url');
  const wznowienia: number[] = [];
  const pytania = new Map<number, PromiseWithResolvers<number>>();
  let zamykany = false;
  let [proces, polaczenie] = wystartuj();
  let nr = 0;

  function wystartuj(): [UtilityProcess, Promise<Polaczenie>] {
    const nowy = utilityProcess.fork(join(import.meta.dirname, 'proces-serwera.mjs'), [], { serviceName: 'Strzemię, zapis' });
    const start = Promise.withResolvers<Polaczenie>();
    // Odrzucony start obsługuje ten, kto pyta o połączenie. Bez tego Node uznałby go za błąd, którego nikt nie widział.
    start.promise.catch(() => {});
    nowy.on('message', (w: OdSerwera) => {
      if (w.typ === 'gotowy') {
        const gotowe = { adres: `http://127.0.0.1:${w.port}`, token };
        onAdres(gotowe);
        start.resolve(gotowe);
      } else if (w.typ === 'niepowodzenie') {
        start.reject(new BladSerwera(w.powod, w.tresc));
        // Na pierwszy start czeka okno i samo się dowie. O wznowionym w tle nikt by nie wiedział.
        if (wznowienia.length > 0) onAwaria();
      } else {
        const pytanie = pytania.get(w.nr);
        pytania.delete(w.nr);
        if (w.typ === 'wynik') pytanie?.resolve(w.ile);
        else pytanie?.reject(new Error(w.tresc));
      }
    });
    nowy.once('exit', () => {
      for (const p of pytania.values()) p.reject(new Error('Serwer przestał działać.'));
      pytania.clear();
      if (zamykany) return;
      wznow();
      // Kto jeszcze czekał na ten start, czeka na następny.
      start.resolve(polaczenie);
    });
    nowy.postMessage({ typ: 'start', plikBazy, dawnaBaza, port, token, agent: agentPulpitu({ program: process.execPath, kod: import.meta.dirname, plikBazy, env: process.env }) } satisfies DoSerwera);
    return [nowy, start.promise];
  }

  function wznow(): void {
    const teraz = Date.now();
    wznowienia.push(teraz);
    if (wznowienia.filter((t) => teraz - t < 60_000).length <= NAJWIECEJ_WZNOWIEN) {
      [proces, polaczenie] = wystartuj();
      return;
    }
    polaczenie = Promise.reject(new BladSerwera('port', 'Serwer kończy pracę raz za razem.'));
    polaczenie.catch(() => {});
    onAwaria();
  }

  const zapytaj = (typ: 'ileNowych' | 'przenies', sciezka: string): Promise<number> => {
    const pytanie = Promise.withResolvers<number>();
    pytania.set(++nr, pytanie);
    proces.postMessage({ typ, nr, sciezka } satisfies DoSerwera);
    return pytanie.promise;
  };

  return {
    polaczenie: () => polaczenie,
    ileNowych: (sciezka) => zapytaj('ileNowych', sciezka),
    przenies: (sciezka) => zapytaj('przenies', sciezka),
    zamknij: () => {
      zamykany = true;
      return new Promise((gotowe) => {
        const zegar = setTimeout(() => { proces.kill(); gotowe(); }, NAJDLUZSZE_ZAMYKANIE);
        proces.once('exit', () => { clearTimeout(zegar); gotowe(); });
        proces.postMessage({ typ: 'zamknij' } satisfies DoSerwera);
      });
    },
  };
}
