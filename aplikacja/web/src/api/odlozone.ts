import { zPochodzenie } from '@strzemie/dokumenty';
import { zJson, type Json } from '@strzemie/edycja/json';
import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { zZrodlo, type Zrodlo } from '../stan/projekt.ts';
import type { Praca } from './praca.ts';

const PRZEDROSTEK = 'strzemie.czeka.';

const MOJE = 'strzemie.moje-czeka';

const ZAMEK = 'strzemie.czeka';

export const NA_POWROT_KARTY_MS = 3000;

export interface Odlozone {
  projekt: Json;
  zrodlo: Zrodlo | null;
  praca: Praca | null;
}

const zKluczCzekajacej = z.string().startsWith(PRZEDROSTEK);

export const zPraca = zPochodzenie.extend({ id: z.string() });

function wPamieci<T>(f: () => T, bezPamieci: T): T {
  try {
    return f();
  } catch {
    return bezPamieci;
  }
}

const klucze = (): string[] => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '').filter((k) => k.startsWith(PRZEDROSTEK));

export const cosCzekaNaZapis = (): boolean => wPamieci(() => klucze().length > 0, true);

export function zabierzSwoje(): void {
  wPamieci(() => {
    const moje = odczytaj(zKluczCzekajacej, sessionStorage.getItem(MOJE));

    if (!moje.ok) return;
    localStorage.removeItem(moje.dane);
    sessionStorage.removeItem(MOJE);
  }, undefined);
}

function dopiszDoCzekajacych(o: Odlozone): string {
  const klucz = `${PRZEDROSTEK}${crypto.randomUUID()}`;
  localStorage.setItem(klucz, JSON.stringify({ ...o, kiedy: Date.now() }));

  return klucz;
}

export function odlozDoPowrotuKarty(o: Odlozone): void {
  zabierzSwoje();
  wPamieci(() => sessionStorage.setItem(MOJE, dopiszDoCzekajacych(o)), undefined);
}

export const odlozPrzyZmianieBelki = (o: Odlozone): void => wPamieci(() => void dopiszDoCzekajacych(o), undefined);

const zZapisaneOdlozone = z.object({ projekt: zJson, zrodlo: zZrodlo.nullable().catch(null), praca: zPraca.nullable().catch(null), kiedy: z.number() });

function czekajaca(klucz: string): z.infer<typeof zZapisaneOdlozone> | null {
  const w = odczytajJson(zZapisaneOdlozone, wPamieci(() => localStorage.getItem(klucz), null) ?? 'null');

  return w.ok ? w.dane : null;
}

export async function zapiszOdlozone(zapisz: (o: Odlozone) => Promise<boolean>): Promise<void> {
  const kolejno = async (): Promise<void> => {
    for (const klucz of wPamieci(klucze, [])) {
      const o = czekajaca(klucz);

      if (o && Date.now() - o.kiedy < NA_POWROT_KARTY_MS) continue;

      if (o === null || (await zapisz(o))) wPamieci(() => localStorage.removeItem(klucz), undefined);
    }
  };

  if (!('locks' in navigator)) return kolejno();

  await navigator.locks.request(ZAMEK, { ifAvailable: true }, async (zamek) => {
    if (zamek) await kolejno();
  });
}

export function pilnujOdlozonych(zapisz: (o: Odlozone) => Promise<boolean>): void {
  const zaChwile = (): void => void setTimeout(() => void zapiszOdlozone(zapisz), NA_POWROT_KARTY_MS + 100);

  zaChwile();
  window.addEventListener('storage', ({ key }) => { if (key?.startsWith(PRZEDROSTEK)) zaChwile(); });
  window.addEventListener('focus', () => void zapiszOdlozone(zapisz));
}
