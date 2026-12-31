/** Wejście do serwera: odczyt treści zapytania przez schemat i jednolite odpowiedzi o błędzie. */
import type { Context } from 'hono';
import type { z } from 'zod';

export class BladDanych extends Error {
  readonly pola: { sciezka: string; tresc: string }[];
  constructor(tresc: string, pola: { sciezka: string; tresc: string }[] = []) {
    super(tresc);
    this.pola = pola;
  }
}

export async function cialo<S extends z.ZodType>(c: Context, schemat: S, opis = 'Dane projektu są niepoprawne.'): Promise<z.infer<S>> {
  // Bez tego obca strona mogłaby wysłać formularz jako text/plain z pominięciem kontroli przeglądarki.
  if (!c.req.header('content-type')?.startsWith('application/json')) throw new BladDanych('Wyślij dane jako application/json.');
  const surowe: unknown = await c.req.json().catch(() => {
    throw new BladDanych('Treść nie jest poprawnym JSON.');
  });
  const wynik = schemat.safeParse(surowe);
  if (wynik.success) return wynik.data;
  throw new BladDanych(opis, wynik.error.issues.map((i) => ({ sciezka: i.path.join('.'), tresc: i.message })));
}

export const blad = (c: Context, status: 401 | 403 | 404 | 413 | 500, tresc: string) => c.json({ blad: tresc }, status);
