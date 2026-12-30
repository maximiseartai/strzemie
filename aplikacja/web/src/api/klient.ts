/** Belki w bazie na dysku, przez serwer z `npm start`, i belki w plikach. Każda odpowiedź to zwykła wartość, brak serwera też, więc nic tu nie rzuca wyjątku. */
import { zProjekt, type Projekt } from '@strzemie/silnik';
import { wczytajDokument } from '@strzemie/strop';
import { config, ZodError } from 'zod';
import type { Tresc } from '../stan/dokument.ts';

// Polityka treści strony zabrania tworzenia kodu z tekstu, a zod bez tego sprawdza, czy wolno, i zostawia błąd w konsoli.
config({ jitless: true });

export interface WpisListy {
  id: string;
  nazwa: string;
  rewizja: number;
  /** ISO 8601. */
  zmieniono: string;
}

export interface ZapisanyProjekt extends WpisListy {
  /** Belka, konstrukcja z prętów albo strop. */
  projekt: Tresc;
}

/** Dlaczego nie ma dokąd zapisać: serwer nie odpowiada, przeglądarka nie daje pamięci albo skończyło się w niej miejsce. */
export type PowodBraku = 'serwer' | 'pamiec' | 'miejsce';

export type Odpowiedz<T> =
  | { stan: 'ok'; dane: T }
  | { stan: 'brakZapisu'; powod: PowodBraku }
  | { stan: 'brakProjektu' }
  | { stan: 'konflikt'; aktualny: ZapisanyProjekt }
  | { stan: 'odmowa'; tresc: string };

/** Miejsce na belki. Są dwa: baza na dysku tutaj i pamięć przeglądarki w `przegladarka.ts`. */
export interface Magazyn {
  /** Od ostatnio zmienionej. */
  lista(): Promise<Odpowiedz<WpisListy[]>>;
  odczytaj(id: string): Promise<Odpowiedz<ZapisanyProjekt>>;
  dodaj(projekt: Tresc): Promise<Odpowiedz<WpisListy>>;
  /** Zapisuje tylko wtedy, gdy nikt nie zmienił belki od `rewizja`. Inaczej oddaje nowszą wersję. */
  zapisz(id: string, rewizja: number, projekt: Tresc): Promise<Odpowiedz<WpisListy>>;
  usun(id: string): Promise<Odpowiedz<undefined>>;
  przywroc(id: string): Promise<Odpowiedz<undefined>>;
}

async function zapytaj<T>(sciezka: string, metoda = 'GET', cialo?: unknown): Promise<Odpowiedz<T>> {
  let odp: Response;
  try {
    odp = await fetch(`/api${sciezka}`, {
      method: metoda,
      signal: AbortSignal.timeout(8000),
      ...(cialo === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(cialo) }),
    });
  } catch {
    return { stan: 'brakZapisu', powod: 'serwer' };
  }
  if (odp.status === 204) return { stan: 'ok', dane: undefined as T };
  const tresc: unknown = await odp.json().catch(() => null);
  // Pośrednik, który nie doczekał się serwera, odpowiada sam, bez treści JSON.
  if (tresc === null) return { stan: 'brakZapisu', powod: 'serwer' };
  if (odp.ok) return { stan: 'ok', dane: tresc as T };
  if (odp.status === 404) return { stan: 'brakProjektu' };
  if (odp.status === 409) return { stan: 'konflikt', aktualny: (tresc as { aktualny: ZapisanyProjekt }).aktualny };
  return { stan: 'odmowa', tresc: (tresc as { blad?: string }).blad ?? 'Serwer nie przyjął danych.' };
}

const adres = (id: string) => `/projekty/${encodeURIComponent(id)}`;

export const serwer: Magazyn = {
  lista: () => zapytaj('/projekty'),
  odczytaj: (id) => zapytaj(adres(id)),
  dodaj: (projekt) => zapytaj('/projekty', 'POST', { projekt }),
  zapisz: (id, rewizja, projekt) => zapytaj(adres(id), 'PUT', { rewizja, projekt }),
  usun: (id) => zapytaj(adres(id), 'DELETE'),
  przywroc: (id) => zapytaj(`${adres(id)}/przywroc`, 'POST'),
};

type Sprawdzony = { ok: true; projekt: Projekt } | { ok: false; powod: string };

export function projektZTekstu(tekst: string): Sprawdzony {
  try {
    return sprawdzProjekt(JSON.parse(tekst));
  } catch {
    return { ok: false, powod: 'To nie jest plik JSON.' };
  }
}

/** Belka z pliku, z linku albo z pamięci przeglądarki. Błąd mówi, które pole jest złe. */
export function sprawdzProjekt(surowe: unknown): Sprawdzony {
  const wynik = zProjekt.safeParse(surowe);
  if (wynik.success) return { ok: true, projekt: wynik.data };
  const pola = [...new Set(wynik.error.issues.map((i) => i.path.join('.')).filter(Boolean))];
  if (pola.length === 0) return { ok: false, powod: 'To nie jest projekt Strzemienia.' };
  return { ok: false, powod: `Brakujące lub błędne pola: ${pola.slice(0, 3).join(', ')}${pola.length > 3 ? ` i ${pola.length - 3} więcej` : ''}.` };
}

/** Zdanie o zapisie, którego nie da się wczytać. */
export function uszkodzony(surowe: unknown): string {
  const rodzaj = typeof surowe === 'object' && surowe !== null && 'rodzaj' in surowe ? surowe.rodzaj : null;
  return `${rodzaj === null ? 'Zapisana belka jest uszkodzona' : rodzaj === 'teczka' ? 'Zapisany strop jest uszkodzony' : 'Zapisana konstrukcja jest uszkodzona'} albo pochodzi z nowszej wersji programu.`;
}

type SprawdzonaTresc = { ok: true; tresc: Tresc } | { ok: false; powod: string };

/** Belka, konstrukcja albo strop. Rozpoznaje je pole `rodzaj`, którego belka nigdy nie miała. */
export function sprawdzTresc(surowe: unknown): SprawdzonaTresc {
  if (typeof surowe !== 'object' || surowe === null || !('rodzaj' in surowe)) {
    const belka = sprawdzProjekt(surowe);
    return belka.ok ? { ok: true, tresc: belka.projekt } : belka;
  }
  try {
    const d = wczytajDokument(surowe);
    return { ok: true, tresc: d.rodzaj === 'uklad' ? d.uklad : d.rodzaj === 'teczka' ? d.teczka : d.projekt };
  } catch (e) {
    const obcy = surowe.rodzaj === 'teczka' ? 'To nie jest strop ze Strzemienia.' : 'To nie jest konstrukcja ze Strzemienia.';
    if (e instanceof ZodError) return { ok: false, powod: e.issues.find((i) => i.code === 'custom')?.message ?? obcy };
    return { ok: false, powod: e instanceof Error ? e.message : obcy };
  }
}

export function trescZTekstu(tekst: string): SprawdzonaTresc {
  try {
    return sprawdzTresc(JSON.parse(tekst));
  } catch {
    return { ok: false, powod: 'To nie jest plik JSON.' };
  }
}

/** Nazwa pliku bez znaków, których nie przyjmie Windows. */
export const nazwaPliku = (nazwa: string, rozszerzenie: 'json' | 'csv' | 'dxf'): string =>
  `${nazwa.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'belka'}.${rozszerzenie}`;
