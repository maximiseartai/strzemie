/** Zapytania do serwera Strzemienia. Każda odpowiedź to zwykła wartość, brak serwera też, więc nic tu nie rzuca wyjątku. */
import { zProjekt, type Projekt } from '@strzemie/silnik';

export interface WpisListy {
  id: string;
  nazwa: string;
  rewizja: number;
  /** ISO 8601. */
  zmieniono: string;
}

export interface ZapisanyProjekt extends WpisListy {
  projekt: Projekt;
}

export type Odpowiedz<T> =
  | { stan: 'ok'; dane: T }
  | { stan: 'brakSerwera' }
  | { stan: 'brakProjektu' }
  | { stan: 'konflikt'; aktualny: ZapisanyProjekt }
  | { stan: 'odmowa'; tresc: string };

async function zapytaj<T>(sciezka: string, metoda = 'GET', cialo?: unknown): Promise<Odpowiedz<T>> {
  let odp: Response;
  try {
    odp = await fetch(`/api${sciezka}`, {
      method: metoda,
      signal: AbortSignal.timeout(8000),
      ...(cialo === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(cialo) }),
    });
  } catch {
    return { stan: 'brakSerwera' };
  }
  if (odp.status === 204) return { stan: 'ok', dane: undefined as T };
  const tresc: unknown = await odp.json().catch(() => null);
  // Pośrednik, który nie doczekał się serwera, odpowiada sam, bez treści JSON.
  if (tresc === null) return { stan: 'brakSerwera' };
  if (odp.ok) return { stan: 'ok', dane: tresc as T };
  if (odp.status === 404) return { stan: 'brakProjektu' };
  if (odp.status === 409) return { stan: 'konflikt', aktualny: (tresc as { aktualny: ZapisanyProjekt }).aktualny };
  return { stan: 'odmowa', tresc: (tresc as { blad?: string }).blad ?? 'Serwer nie przyjął danych.' };
}

const adres = (id: string) => `/projekty/${encodeURIComponent(id)}`;

export const pobierzListe = () => zapytaj<WpisListy[]>('/projekty');
export const pobierzProjekt = (id: string) => zapytaj<ZapisanyProjekt>(adres(id));
export const dodajProjekt = (projekt: Projekt) => zapytaj<WpisListy>('/projekty', 'POST', { projekt });
export const zapiszProjekt = (id: string, rewizja: number, projekt: Projekt) =>
  zapytaj<WpisListy>(adres(id), 'PUT', { rewizja, projekt });
export const usunProjekt = (id: string) => zapytaj<undefined>(adres(id), 'DELETE');
export const przywrocProjekt = (id: string) => zapytaj<undefined>(`${adres(id)}/przywroc`, 'POST');

/** Odczyt projektu z tekstu pliku. Błąd mówi, które pole jest złe. */
export function projektZTekstu(tekst: string): { ok: true; projekt: Projekt } | { ok: false; powod: string } {
  let surowe: unknown;
  try {
    surowe = JSON.parse(tekst);
  } catch {
    return { ok: false, powod: 'To nie jest plik JSON.' };
  }
  const wynik = zProjekt.safeParse(surowe);
  if (wynik.success) return { ok: true, projekt: wynik.data };
  const pola = [...new Set(wynik.error.issues.map((i) => i.path.join('.')).filter(Boolean))];
  if (pola.length === 0) return { ok: false, powod: 'To nie jest projekt Strzemienia.' };
  return { ok: false, powod: `Brakujące lub błędne pola: ${pola.slice(0, 3).join(', ')}${pola.length > 3 ? ` i ${pola.length - 3} więcej` : ''}.` };
}

/** Nazwa pliku bez znaków, których nie przyjmie Windows. */
export const nazwaPliku = (nazwa: string, rozszerzenie: 'json' | 'csv' | 'dxf'): string =>
  `${nazwa.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'belka'}.${rozszerzenie}`;
