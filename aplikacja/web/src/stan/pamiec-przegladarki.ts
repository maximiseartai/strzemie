import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import type { z } from 'zod';

function wPamieci<T>(zrob: (pamiec: Storage) => T): T | null {
  try {
    return 'localStorage' in globalThis ? zrob(localStorage) : null;
  } catch {
    return null;
  }
}

export function zPamieci<Schemat extends z.ZodType>(klucz: string, schemat: Schemat): z.output<Schemat> | null {
  const w = wPamieci((pamiec) => odczytaj(schemat, pamiec.getItem(klucz)));

  return w?.ok ? w.dane : null;
}

export function jsonZPamieci<Schemat extends z.ZodType>(klucz: string, schemat: Schemat): z.output<Schemat> | null {
  const w = wPamieci((pamiec) => odczytajJson(schemat, pamiec.getItem(klucz) ?? ''));

  return w?.ok ? w.dane : null;
}

export function doPamieci(klucz: string, tekst: string): boolean {
  return wPamieci((pamiec) => {
    pamiec.setItem(klucz, tekst);

    return true;
  }) ?? false;
}
