import { zacznijZmieniac, zmienne, zmienParametr, noweZadanie } from '@strzemie/edycja/zadanie';
import { projektStartowy } from '@strzemie/silnik';
import { kolejka, odciskBelki, type Wariant, type Zadanie } from '@strzemie/zadania';
import { vi } from 'vitest';
import { z } from 'zod';
import type { PamiecPrzegladarki } from './pamiec-przegladarki.ts';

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

  const [stan, { otworzZadanie }, { wykonaj }, { useWidok }, { nowaBelka, otworzPrzyklad, uruchomZapis }, { dokument }, powiadomienia, { useStanPamieci }] = await Promise.all([
    import('../../src/zadania/stan.ts'), import('../../src/zadania/otworz.ts'), import('../../src/agent/okno.ts'), import('../../src/stan/widok.ts'), import('../../src/api/zapis.ts'), import('../../src/stan/dokument.ts'), import('../../src/api/powiadomienia.tsx'), import('../../src/zadania/pamiec.ts'),
  ]);

  const powiedziano = vi.spyOn(powiadomienia, 'powiadom').mockReturnValue({ bezPrzycisku: () => undefined });

  return {
    ...stan, otworzZadanie, wykonaj, useWidok, nowaBelka, otworzPrzyklad, uruchomZapis, dokument, powiedziano, useStanPamieci,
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

const zNaglowek = z.object({ zadanie: zWersja, numer: z.number().nullable() }).transform(({ zadanie, numer }) => ({ wersja: zadanie, numer: numer ?? 0 }));

const zLiczba = z.object({ wielkosc: z.string(), wartosc: z.number() }).transform(({ wielkosc, wartosc }) => `${LITERY.get(wielkosc)} ${Math.floor(wartosc / 10)} ${wartosc % 10}`);

const zLiczby = z.array(zLiczba).transform((l) => l.toSorted());

export interface Kartka {
  readonly wersja: number;
  readonly numer: number;
  readonly liczby: string[];
}

interface Zapisane {
  readonly naglowek: Omit<Kartka, 'liczby'> | null;
  readonly pamiec: string[];
}

export function zapisane(pamiec: PamiecPrzegladarki): Zapisane {
  const [naglowek] = pamiec.wSzufladzie('rozwiazania');

  return { naglowek: naglowek === undefined ? null : zNaglowek.parse(naglowek), pamiec: zLiczby.parse(pamiec.wSzufladzie('odpowiedzi')) };
}

export function naKartce({ useZadania }: Okno): Kartka | null {
  const { tryb, rozwiazywane } = useZadania.getState();

  return tryb === 'rozwiazuje' && rozwiazywane ? { ...zNaglowek.parse(rozwiazywane), liczby: zLiczby.parse(rozwiazywane.odpowiedzi) } : null;
}

interface KlopotOkna {
  readonly zapis: boolean;
  readonly odczyt: boolean;
}

export function klopot({ useStanPamieci }: Okno): KlopotOkna {
  const { nieZapisano, nieOdczytano } = useStanPamieci.getState();

  return { zapis: nieZapisano !== null, odczyt: nieOdczytano };
}

const belki = new Map<string, Wariant>();

export function belkaNumeru(wersja: Wersja, numer: number): Wariant {
  const gotowa = belki.get(`${wersja} ${numer}`);

  if (gotowa) return gotowa;
  const k = kolejka(WERSJE[wersja]);
  k.doNumeru(numer);
  const wariant = k.warianty[numer - 1];

  if (!wariant) throw new Error(`Nie ma numeru ${numer}.`);
  belki.set(`${wersja} ${numer}`, wariant);

  return wariant;
}

export function wpiszLiczbe(okno: Okno, litera: Litera): void {
  const { rozwiazywane } = okno.useZadania.getState();
  const wersja = zWersja.safeParse(rozwiazywane?.zadanie);

  if (!rozwiazywane?.numer || !wersja.success) throw new Error('Na ekranie nie ma belki.');
  okno.odpowiedz({ wielkosc: PYTANIA[litera], wartosc: 10 * rozwiazywane.numer + wersja.data, belka: odciskBelki(belkaNumeru(wersja.data, rozwiazywane.numer).dane) });
}
