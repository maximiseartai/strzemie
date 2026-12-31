/** Belki w bazie na dysku, przez serwer z `npm start`, i belki w plikach. Każda odpowiedź to zwykła wartość, brak serwera też, więc nic tu nie rzuca wyjątku. */
import { zProjekt, type Projekt } from '@strzemie/silnik';
import { otworzZapisana, wczytajTresc, type OtwartaTresc, type Pochodzenie } from '@strzemie/dokumenty';
import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import { config, z, ZodError } from 'zod';
import type { Tresc } from '../stan/dokument.ts';
import { jestPolami, zJson, type Json } from '@strzemie/edycja/json';
import { nazwaPliku, slowa } from '@strzemie/edycja/slowa';

// Polityka treści strony zabrania tworzenia kodu z tekstu, a zod bez tego sprawdza, czy wolno, i zostawia błąd w konsoli.
config({ jitless: true });

export const zWpisListy = z.object({ id: z.string(), nazwa: z.string(), rewizja: z.number(), zmieniono: z.string() });

export type WpisListy = z.infer<typeof zWpisListy>;

const zWpisZOdmiana = zWpisListy.extend({ odmiana: z.string().exactOptional() });

export type WpisZOdmiana = z.infer<typeof zWpisZOdmiana>;

const zTresc = zJson.transform((surowe, ctx): OtwartaTresc => {
  const w = sprawdzTresc(surowe);

  if (w.ok) return w;
  ctx.addIssue({ code: 'custom', message: w.powod });

  return z.NEVER;
});

const zZapisany = zWpisZOdmiana.extend({ przodkowie: z.array(z.string()).exactOptional(), projekt: zTresc, zmiany: z.array(z.string()).default([]) }).transform(({ projekt, zmiany, ...wpis }) => ({
  ...wpis, projekt: projekt.tresc, zmiany: [...zmiany, ...projekt.zmiany],
}));

export type ZapisanyProjekt = z.infer<typeof zZapisany>;

const zKonflikt = z.object({ aktualny: zZapisany });

const zNowszy = z.object({ nowszy: zZapisany });

const zOdmowa = z.object({ blad: z.string() });

const zNic = z.undefined();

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

const INNA_WERSJA_SERWERA = 'Strona i serwer Strzemienia są w różnych wersjach. Odśwież stronę.';

interface Zlecenie {
  readonly metoda?: 'POST' | 'PUT' | 'DELETE';
  readonly cialo?: Json;
}

async function zapytaj<Schemat extends z.ZodType>(schemat: Schemat, sciezka: string, { metoda, cialo }: Zlecenie = {}): Promise<Odpowiedz<z.output<Schemat>>> {
  let odp: Response;
  try {
    odp = await fetch(`/api${sciezka}`, {
      method: metoda ?? 'GET',
      signal: AbortSignal.timeout(8000),
      ...(cialo === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(cialo) }),
    });
  } catch {
    return { stan: 'brakZapisu', powod: 'serwer' };
  }
  const json = odczytaj(zJson, odp.status === 204 ? undefined : await odp.json().catch(() => null));

  if (!json.ok || json.dane === null) return { stan: 'brakZapisu', powod: 'serwer' };
  const tresc = json.dane;

  if (odp.ok) {
    const nowszy = odczytaj(zNowszy, tresc);

    if (nowszy.ok) return { stan: 'jestWNowszej', aktualny: nowszy.dane.nowszy };
    const dane = odczytaj(schemat, tresc);

    return dane.ok ? { stan: 'ok', dane: dane.dane } : { stan: 'odmowa', tresc: INNA_WERSJA_SERWERA };
  }

  if (odp.status === 404) return { stan: 'brakProjektu' };

  if (odp.status === 409) {
    const konflikt = odczytaj(zKonflikt, tresc);

    return konflikt.ok ? { stan: 'konflikt', aktualny: konflikt.dane.aktualny } : { stan: 'odmowa', tresc: INNA_WERSJA_SERWERA };
  }

  const odmowa = odczytaj(zOdmowa, tresc);

  return { stan: 'odmowa', tresc: odmowa.ok ? odmowa.dane.blad : 'Serwer nie przyjął danych.' };
}

const adres = (id: string) => `/projekty/${encodeURIComponent(id)}`;

export const serwer: Magazyn = {
  lista: () => zapytaj(z.array(zWpisListy), '/projekty'),
  odczytaj: (id) => zapytaj(zZapisany, adres(id)),
  dodaj: (projekt, id, pochodzenie) => zapytaj(zWpisZOdmiana, '/projekty', { metoda: 'POST', cialo: { projekt, id, pochodzenie } }),
  zapisz: (id, rewizja, projekt, pochodzenie) => zapytaj(zWpisZOdmiana, adres(id), { metoda: 'PUT', cialo: { rewizja, projekt, pochodzenie } }),
  usun: (id) => zapytaj(zNic, adres(id), { metoda: 'DELETE' }),
  przywroc: (id) => zapytaj(zNic, `${adres(id)}/przywroc`, { metoda: 'POST' }),
};

const NIE_JEST_JSON = { ok: false, powod: 'To nie jest plik JSON.' } as const;

type Sprawdzony = { ok: true; projekt: Projekt } | { ok: false; powod: string };

export function projektZTekstu(tekst: string): Sprawdzony {
  const json = odczytajJson(zJson, tekst);

  return json.ok ? sprawdzProjekt(json.dane) : NIE_JEST_JSON;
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

type SprawdzonaTresc = { ok: true; tresc: Tresc; zmiany: readonly string[] } | { ok: false; powod: string };

/** Każdy zapisany dokument. Rozpoznaje je pole `rodzaj`, którego belka nigdy nie miała. */
export const sprawdzTresc = (surowe: Json): SprawdzonaTresc => sprawdz(surowe, otworzZapisana);

export const sprawdzNowaTresc = (surowe: Json): SprawdzonaTresc => sprawdz(surowe, (json) => ({ tresc: wczytajTresc(json), zmiany: [] }));

function sprawdz(surowe: Json, wczytaj: (json: Json) => OtwartaTresc): SprawdzonaTresc {
  if (!jestPolami(surowe) || surowe.rodzaj === undefined) {
    const belka = sprawdzProjekt(surowe);

    return belka.ok ? { ok: true, tresc: belka.projekt, zmiany: [] } : belka;
  }

  try {
    return { ok: true, ...wczytaj(surowe) };
  } catch (e) {
    const obcy = `To nie jest ${slowa(surowe).mianownik} ze Strzemienia.`;
    if (e instanceof ZodError) return { ok: false, powod: coWpisac(e) ?? obcy };
    return { ok: false, powod: e instanceof Error ? e.message : obcy };
  }
}

export function trescZTekstu(tekst: string): SprawdzonaTresc {
  const json = odczytajJson(zJson, tekst);

  return json.ok ? sprawdzTresc(json.dane) : NIE_JEST_JSON;
}

export { nazwaPliku };
