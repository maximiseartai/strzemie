import type { Json } from '@strzemie/edycja/json';
import { zacznijZmieniac, zmienne, zmienParametr, noweZadanie } from '@strzemie/edycja/zadanie';
import { projektStartowy } from '@strzemie/silnik';
import type { Zadanie } from '@strzemie/zadania';
import { vi } from 'vitest';
import { z } from 'zod';
import type { Rozwiazywane } from '../../src/zadania/stan.ts';

export const TYTUL = 'Belka z zajęć';

export const NA_CISZE_MS = 500;

const DLUGOSC_DO = { 1: 7, 2: 9 } as const;

export type Wersja = keyof typeof DLUGOSC_DO;

function ulozone(): Zadanie {
  const puste = noweZadanie({ ...projektStartowy(), nazwa: TYTUL }, 7);
  const dlugosc = zmienne(puste).pola.find((p) => p.nazwa === 'Rozpiętość AB');

  if (!dlugosc) throw new Error('Belka startowa nie ma już przęsła AB.');

  return zacznijZmieniac(puste, dlugosc);
}

const BAZA = ulozone();

const wersjaZadania = (w: Wersja): Zadanie => zmienParametr('L', { do: DLUGOSC_DO[w] })(BAZA);

export const WERSJE = { 1: wersjaZadania(1), 2: wersjaZadania(2) } as const;

export const zWersja = z.object({ parametry: z.object({ L: z.object({ do: z.literal([DLUGOSC_DO[1], DLUGOSC_DO[2]]) }) }) }).transform(({ parametry }): Wersja => (parametry.L.do === DLUGOSC_DO[1] ? 1 : 2));

export const chwila = (): Promise<void> => new Promise((gotowe) => { setImmediate(gotowe); });

class Schowek {
  private readonly wpisy = new Map<string, string>();

  get length(): number {
    return this.wpisy.size;
  }

  readonly key = (nr: number): string | null => [...this.wpisy.keys()][nr] ?? null;

  readonly getItem = (klucz: string): string | null => this.wpisy.get(klucz) ?? null;

  readonly setItem = (klucz: string, wartosc: string): void => void this.wpisy.set(klucz, wartosc);

  readonly removeItem = (klucz: string): void => void this.wpisy.delete(klucz);
}

export interface Karta {
  readonly sesja: Schowek;
}

export const nowaKarta = (): Karta => ({ sesja: new Schowek() });

export async function noweOkno({ sesja }: Karta = nowaKarta()) {
  const zdarzenia = new EventTarget();
  vi.stubGlobal('window', zdarzenia);
  vi.stubGlobal('sessionStorage', sesja);
  vi.stubGlobal('localStorage', new Schowek());
  vi.stubGlobal('location', { hash: '', hostname: 'localhost', pathname: '/', search: '' });
  vi.stubGlobal('document', { visibilityState: 'visible' });
  vi.resetModules();

  const [stan, { otworzZadanie }, { wykonaj }, { useWidok }, { otworzPrzyklad, uruchomZapis }, { dokument }, powiadomienia] = await Promise.all([
    import('../../src/zadania/stan.ts'), import('../../src/zadania/otworz.ts'), import('../../src/agent/okno.ts'), import('../../src/stan/widok.ts'), import('../../src/api/zapis.ts'), import('../../src/stan/dokument.ts'), import('../../src/api/powiadomienia.tsx'),
  ]);

  const powiedziano = vi.spyOn(powiadomienia, 'powiadom').mockReturnValue({ bezPrzycisku: () => undefined });

  return {
    ...stan, otworzZadanie, wykonaj, useWidok, otworzPrzyklad, uruchomZapis, dokument, powiedziano,
    zniknij: async (): Promise<void> => {
      vi.stubGlobal('sessionStorage', sesja);
      zdarzenia.dispatchEvent(new Event('pagehide'));
      await chwila();
    },
  };
}

export type Okno = Awaited<ReturnType<typeof noweOkno>>;

const zNazwany = z.object({ nazwa: z.string() });

export async function coWidziAgent(okno: Okno): Promise<{ readonly stan: string; readonly nazwa: string | null }> {
  const odpowiedz = await okno.wykonaj({ kto: 'Agent', wazneDo: Date.now() + 15_000, polecenie: { co: 'migawka' } });

  return { stan: odpowiedz.stan, nazwa: odpowiedz.stan === 'migawka' ? zNazwany.parse(odpowiedz.tresc).nazwa : null };
}

export async function wersjaDlaAgenta(okno: Okno): Promise<string> {
  const odpowiedz = await okno.wykonaj({ kto: 'Agent', wazneDo: Date.now() + 15_000, polecenie: { co: 'migawka' } });

  if (odpowiedz.stan !== 'migawka') throw new Error('Agent dostał odmowę.');

  return odpowiedz.wersja;
}

const PYTANIA = { M: 'M_Ed', A: 'ksi' } as const;

export type Litera = keyof typeof PYTANIA;

const LITERY = new Map<string, Litera>([[PYTANIA.M, 'M'], [PYTANIA.A, 'A']]);

const zRozwiazanie = z.object({ zadanie: zWersja, numer: z.number().nullable(), odpowiedzi: z.record(z.string(), z.number()) });

export interface Kartka {
  readonly wersja: number;
  readonly numer: number;
  readonly liczby: string[];
}

export function kartka(rozwiazywane: Rozwiazywane | Json): Kartka {
  const { zadanie, numer, odpowiedzi } = zRozwiazanie.parse(rozwiazywane);

  return { wersja: zadanie, numer: numer ?? 0, liczby: Object.entries(odpowiedzi).map(([wielkosc, liczba]) => `${LITERY.get(wielkosc)} ${Math.floor(liczba / 10)} ${liczba % 10}`).toSorted() };
}

export function naKartce({ useZadania }: Okno): Kartka | null {
  const { tryb, rozwiazywane } = useZadania.getState();

  return tryb === 'rozwiazuje' && rozwiazywane ? kartka(rozwiazywane) : null;
}

export function wpiszLiczbe(okno: Okno, litera: Litera): void {
  const teraz = naKartce(okno);

  if (!teraz) throw new Error('Na ekranie nie ma zadania.');
  okno.odpowiedz(PYTANIA[litera], 10 * teraz.numer + teraz.wersja);
}
