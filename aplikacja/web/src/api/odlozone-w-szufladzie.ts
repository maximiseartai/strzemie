import { zJson } from '@strzemie/edycja/json';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { idTakzeBezHttps } from './nowe-id.ts';

const PRZEDROSTEK = 'strzemie.szuflada.';

const zWpis = z.object({ szuflada: z.string(), klucz: z.string(), wartosc: zJson });

export interface OdlozonyWpis extends z.infer<typeof zWpis> {
  readonly zabierz: () => void;
}

export interface WpisDoSzuflady<T> {
  readonly szuflada: string;
  readonly klucz: string;
  readonly wartosc: T;
}

const wDrodze = new Map<string, () => void>();

let oknoZnika = false;

function wPamieciOkna<T>(f: () => T, bezPamieci: T): T {
  try {
    return f();
  } catch {
    return bezPamieci;
  }
}

const zabierz = (id: string): void => wPamieciOkna(() => localStorage.removeItem(id), undefined);

export interface WDrodze {
  readonly doszedl: () => void;
  readonly nieDoszedl: () => void;
}

export function zapisWDrodze<T>(wpis: WpisDoSzuflady<T>): WDrodze {
  const id = `${PRZEDROSTEK}${idTakzeBezHttps()}`;
  const odloz = (): void => wPamieciOkna(() => localStorage.setItem(id, JSON.stringify(wpis)), undefined);
  wDrodze.set(id, odloz);

  if (oknoZnika) odloz();

  return {
    doszedl: () => {
      wDrodze.delete(id);
      zabierz(id);
    },
    nieDoszedl: () => void wDrodze.delete(id),
  };
}

export const odlozoneWpisy = (szuflada: string): OdlozonyWpis[] => wPamieciOkna(() => Array.from({ length: localStorage.length }, (_, nr) => localStorage.key(nr) ?? '').filter((id) => id.startsWith(PRZEDROSTEK)), []).flatMap((id) => {
  const w = odczytajJson(zWpis, wPamieciOkna(() => localStorage.getItem(id), null) ?? 'null');

  return w.ok && w.dane.szuflada === szuflada ? [{ ...w.dane, zabierz: () => zabierz(id) }] : [];
});

if ('window' in globalThis) {
  window.addEventListener('pagehide', () => {
    oknoZnika = true;
    wDrodze.forEach((odloz) => { odloz(); });
  });
  window.addEventListener('pageshow', () => { oknoZnika = false; });
}
