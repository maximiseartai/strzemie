/** Belki w bazie na dysku, przez serwer z `npm start`, i belki w plikach. Każda odpowiedź to zwykła wartość, brak serwera też, więc nic tu nie rzuca wyjątku. */
import { zProjekt, type Projekt } from '@strzemie/silnik';
import { wczytajTresc, type Pochodzenie } from '@strzemie/dokumenty';
import { config, ZodError } from 'zod';
import type { Tresc } from '../stan/dokument.ts';
import { jestPolami, type Json } from '@strzemie/edycja/json';
import { nazwaPliku, slowa } from '@strzemie/edycja/slowa';

// Polityka treści strony zabrania tworzenia kodu z tekstu, a zod bez tego sprawdza, czy wolno, i zostawia błąd w konsoli.
config({ jitless: true });

export interface WpisListy {
  id: string;
  nazwa: string;
  rewizja: number;
  /** ISO 8601. */
  zmieniono: string;
}

export interface WpisZOdmiana extends WpisListy {
  odmiana?: string;
}

export interface ZapisanyProjekt extends WpisZOdmiana {
  /** Belka albo każdy inny dokument z `@strzemie/dokumenty`. */
  projekt: Tresc;
}

/** Dlaczego nie ma dokąd zapisać: serwer nie odpowiada, przeglądarka nie daje pamięci albo skończyło się w niej miejsce. */
export type PowodBraku = 'serwer' | 'pamiec' | 'miejsce';

export type Odpowiedz<T> =
  | { stan: 'ok'; dane: T }
  | { stan: 'brakZapisu'; powod: PowodBraku }
  | { stan: 'brakProjektu' }
  | { stan: 'konflikt' | 'jestWNowszej'; aktualny: ZapisanyProjekt }
  | { stan: 'odmowa'; tresc: string };

/** Miejsce na belki. Są dwa: baza na dysku tutaj i pamięć przeglądarki w `przegladarka.ts`. */
export interface Magazyn {
  /** Od ostatnio zmienionej. */
  lista(): Promise<Odpowiedz<WpisListy[]>>;
  odczytaj(id: string): Promise<Odpowiedz<ZapisanyProjekt>>;
  dodaj(projekt: Tresc, id?: string, pochodzenie?: Pochodzenie): Promise<Odpowiedz<WpisZOdmiana>>;
  /** Zapisuje tylko wtedy, gdy nikt nie zmienił belki od `rewizja`. Inaczej oddaje nowszą wersję. */
  zapisz(id: string, rewizja: number, projekt: Tresc, pochodzenie?: Pochodzenie): Promise<Odpowiedz<WpisZOdmiana>>;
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
  if (odp.ok) {
    const { nowszy } = tresc as { nowszy?: ZapisanyProjekt };

    return nowszy ? { stan: 'jestWNowszej', aktualny: nowszy } : { stan: 'ok', dane: tresc as T };
  }
  if (odp.status === 404) return { stan: 'brakProjektu' };
  if (odp.status === 409) return { stan: 'konflikt', aktualny: (tresc as { aktualny: ZapisanyProjekt }).aktualny };
  return { stan: 'odmowa', tresc: (tresc as { blad?: string }).blad ?? 'Serwer nie przyjął danych.' };
}

const adres = (id: string) => `/projekty/${encodeURIComponent(id)}`;

export const serwer: Magazyn = {
  lista: () => zapytaj('/projekty'),
  odczytaj: (id) => zapytaj(adres(id)),
  dodaj: (projekt, id, pochodzenie) => zapytaj('/projekty', 'POST', { projekt, id, pochodzenie }),
  zapisz: (id, rewizja, projekt, pochodzenie) => zapytaj(adres(id), 'PUT', { rewizja, projekt, pochodzenie }),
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

const MOWI_CO_WPISAC: ReadonlySet<string | undefined> = new Set(['custom', 'too_small', 'too_big']);

const coWpisac = ({ issues }: ZodError): string | undefined => issues.find(({ code }) => MOWI_CO_WPISAC.has(code))?.message;

/** Belka z pliku, z linku albo z pamięci przeglądarki. Błąd mówi, które pole jest złe. */
export function sprawdzProjekt(surowe: Json): Sprawdzony {
  const wynik = zProjekt.safeParse(surowe);
  if (wynik.success) return { ok: true, projekt: wynik.data };
  const granica = coWpisac(wynik.error);

  if (granica !== undefined) return { ok: false, powod: granica };
  const pola = [...new Set(wynik.error.issues.map((i) => i.path.join('.')).filter(Boolean))];
  if (pola.length === 0) return { ok: false, powod: 'To nie jest projekt Strzemienia.' };
  return { ok: false, powod: `Brakujące lub błędne pola: ${pola.slice(0, 3).join(', ')}${pola.length > 3 ? ` i ${pola.length - 3} więcej` : ''}.` };
}

type SprawdzonaTresc = { ok: true; tresc: Tresc } | { ok: false; powod: string };

/** Każdy zapisany dokument. Rozpoznaje je pole `rodzaj`, którego belka nigdy nie miała. */
export function sprawdzTresc(surowe: Json): SprawdzonaTresc {
  if (!jestPolami(surowe) || surowe.rodzaj === undefined) {
    const belka = sprawdzProjekt(surowe);
    return belka.ok ? { ok: true, tresc: belka.projekt } : belka;
  }
  try {
    return { ok: true, tresc: wczytajTresc(surowe) };
  } catch (e) {
    const obcy = `To nie jest ${slowa(surowe).mianownik} ze Strzemienia.`;
    if (e instanceof ZodError) return { ok: false, powod: coWpisac(e) ?? obcy };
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

export { nazwaPliku };
