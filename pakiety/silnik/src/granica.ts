import { z } from 'zod';

export type Odczytane<T> = { readonly ok: true; readonly dane: T } | { readonly ok: false; readonly powod: string };

const NIE_JEST_JSON = 'To nie jest poprawny zapis JSON.';

export function pewne<T>(w: Odczytane<T>): T {
  if (!w.ok) throw new Error(w.powod);

  return w.dane;
}

export function odczytaj<Schemat extends z.ZodType>(schemat: Schemat, surowe: unknown): Odczytane<z.output<Schemat>> {
  const wynik = schemat.safeParse(surowe);

  return wynik.success ? { ok: true, dane: wynik.data } : { ok: false, powod: z.prettifyError(wynik.error) };
}

export function odczytajJson<Schemat extends z.ZodType>(schemat: Schemat, tekst: string): Odczytane<z.output<Schemat>> {
  let surowe: unknown;

  try {
    surowe = JSON.parse(tekst);
  } catch {
    return { ok: false, powod: NIE_JEST_JSON };
  }

  return odczytaj(schemat, surowe);
}
