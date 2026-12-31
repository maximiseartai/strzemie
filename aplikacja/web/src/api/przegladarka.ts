/** Zapis w pamięci tej przeglądarki (IndexedDB). Nic stąd nie wychodzi z komputera. */
import { zJson } from '@strzemie/edycja/json';
import { slowa } from '@strzemie/edycja/slowa';
import { idTakzeBezHttps } from './nowe-id.ts';
import { dopiszRownowazna, ocenZapis, zPochodzenieAlboBrak, polaczPochodzenie, taSamaTresc, type Pochodzenie } from '@strzemie/dokumenty';
import type { Tresc } from '../stan/dokument.ts';
import { odczytaj, pewne } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { zKluczSzuflady } from './klucz-szuflady.ts';
import { odlozoneWpisy, zapisWDrodze } from './odlozone-w-szufladzie.ts';
import { sprawdzTresc, zWpisListy, type Magazyn, type Odpowiedz, type WpisListy, type WpisZOdmiana, type ZapisanyProjekt } from './klient.ts';

const BELKI = 'belki';
const SZUFLADY = 'szuflady';

let polaczenie: Promise<IDBDatabase> | null = null;
const zapomnijPolaczenie = () => { polaczenie = null; };

function polacz(): Promise<IDBDatabase> {
  polaczenie ??= new Promise((ok, zle) => {
    const p = indexedDB.open('strzemie', 1);
    p.onupgradeneeded = () => {
      p.result.createObjectStore(BELKI, { keyPath: 'id' });
      p.result.createObjectStore(SZUFLADY);
    };
    p.onerror = () => zle(p.error);
    p.onsuccess = () => {
      p.result.onclose = zapomnijPolaczenie;
      // Nowsza wersja programu w innej karcie nie zmieni bazy, dopóki ta karta trzyma ją otwartą.
      p.result.onversionchange = () => {
        p.result.close();
        zapomnijPolaczenie();
      };
      ok(p.result);
    };
  });
  return polaczenie;
}

const wynik = <T>(zlecone: IDBRequest<T>): Promise<T> => new Promise((ok, zle) => {
  zlecone.onsuccess = () => ok(zlecone.result);
  zlecone.onerror = () => zle(zlecone.error);
});

type Praca<T> = (sklad: IDBObjectStore) => Promise<T>;

/** Kończy się dopiero po zatwierdzeniu, bo brak miejsca przeglądarka zgłasza na samym końcu. */
async function transakcja<T>(sklad: string, tryb: IDBTransactionMode, praca: Praca<T>): Promise<T> {
  const t = (await polacz()).transaction(sklad, tryb);
  const zatwierdzona = new Promise<void>((ok, zle) => {
    t.oncomplete = () => ok();
    t.onabort = () => zle(t.error);
  });
  const [dane] = await Promise.all([praca(t.objectStore(sklad)), zatwierdzona]);
  return dane;
}

async function wykonaj<T>(sklad: string, tryb: IDBTransactionMode, praca: Praca<Odpowiedz<T>>): Promise<Odpowiedz<T>> {
  for (let proba = 1; ; proba++) {
    try {
      return await transakcja(sklad, tryb, praca);
    } catch (e) {
      if (e instanceof Error && e.name === 'QuotaExceededError') return { stan: 'brakZapisu', powod: 'miejsce' };
      // Przeglądarka bywa, że zrywa połączenie z bazą, gdy karta długo leży w tle. Nowe zwykle działa.
      zapomnijPolaczenie();
      if (proba === 2) return { stan: 'brakZapisu', powod: 'pamiec' };
    }
  }
}

// ---------------------------------------------------------------- belki

const zRekord = z.looseObject({ ...zWpisListy.shape, projekt: zJson, pochodzenie: zJson.optional() });

type Rekord = z.infer<typeof zRekord>;

const wpis = ({ id, nazwa, rewizja, zmieniono }: Rekord): WpisListy => ({ id, nazwa, rewizja, zmieniono });

const rekord = async (s: IDBObjectStore, id: string): Promise<Rekord | null> => {
  const w = await wynik<unknown>(s.get(id));

  return w === undefined ? null : pewne(odczytaj(zRekord, w));
};

const zOdmiana = (r: Rekord): WpisZOdmiana => {
  const p = zPochodzenieAlboBrak.parse(r.pochodzenie);

  return { ...wpis(r), ...(p && { odmiana: p.odmiana }) };
};

/** Zapis mógł zostawić nowszy program w innej karcie albo ktoś zmienił go ręcznie. Nieczytelnego nie kasujemy ani nie nadpisujemy. */
function odczytany(r: Rekord): { stan: 'ok'; dane: ZapisanyProjekt } | { stan: 'odmowa'; tresc: string } {
  const wynik = sprawdzTresc(r.projekt);
  const pochodzenie = zPochodzenieAlboBrak.parse(r.pochodzenie);

  return wynik.ok
    ? { stan: 'ok', dane: { ...zOdmiana(r), ...(pochodzenie && { przodkowie: pochodzenie.przodkowie }), projekt: wynik.tresc, zmiany: [...wynik.zmiany] } }
    : { stan: 'odmowa', tresc: `${slowa(r.projekt).uszkodzony} albo pochodzi z nowszej wersji programu. ${wynik.powod}` };
}

async function wobecZapisanego(s: IDBObjectStore, stary: Rekord, rewizja: number | null, projekt: Tresc, nowe?: Pochodzenie): Promise<Odpowiedz<WpisZOdmiana>> {
  const stare = zPochodzenieAlboBrak.parse(stary.pochodzenie);
  const ocena = ocenZapis({ rewizja: stary.rewizja, pochodzenie: stare }, { rewizja, pochodzenie: nowe ?? null });

  if (ocena === 'jestJuzZapisana') return { stan: 'ok', dane: zOdmiana(stary) };

  if (ocena === 'zapisz') {
    const r: Rekord = { id: stary.id, nazwa: projekt.nazwa, rewizja: stary.rewizja + 1, zmieniono: new Date().toISOString(), projekt, ...(nowe && { pochodzenie: polaczPochodzenie(stare, nowe) }) };
    await wynik(s.put(r));

    return { stan: 'ok', dane: zOdmiana(r) };
  }

  const nowszy = odczytany(stary);

  if (nowszy.stan !== 'ok') return nowszy;

  if (ocena === 'konflikt' && taSamaTresc(nowszy.dane.projekt, projekt)) {
    if (stare && nowe) await wynik(s.put({ ...stary, pochodzenie: dopiszRownowazna(stare, nowe) }));

    return { stan: 'ok', dane: zOdmiana(stary) };
  }

  return { stan: ocena, aktualny: nowszy.dane };
}

/** Usunięte w tej karcie, do cofnięcia. */
const usuniete = new Map<string, Rekord>();

export const przegladarka: Magazyn = {
  lista: () => wykonaj(BELKI, 'readonly', async (s) => {
    const czytelne = (await wynik<unknown[]>(s.getAll())).flatMap((w) => {
      const r = odczytaj(zRekord, w);

      return r.ok ? [wpis(r.dane)] : [];
    });

    return { stan: 'ok', dane: czytelne.toSorted((a, b) => b.zmieniono.localeCompare(a.zmieniono)) };
  }),
  odczytaj: (id) => wykonaj(BELKI, 'readonly', async (s) => {
    const r = await rekord(s, id);

    return r ? odczytany(r) : { stan: 'brakProjektu' };
  }),
  dodaj: (projekt, id = idTakzeBezHttps(), pochodzenie) => wykonaj(BELKI, 'readwrite', async (s) => {
    const jest = await rekord(s, id);

    if (jest) return wobecZapisanego(s, jest, null, projekt, pochodzenie);
    const r: Rekord = { id, nazwa: projekt.nazwa, rewizja: 1, zmieniono: new Date().toISOString(), projekt, ...(pochodzenie && { pochodzenie }) };
    await wynik(s.add(r));

    return { stan: 'ok', dane: zOdmiana(r) };
  }),
  zapisz: (id, rewizja, projekt, pochodzenie) => wykonaj(BELKI, 'readwrite', async (s) => {
    const stary = await rekord(s, id);

    return stary ? wobecZapisanego(s, stary, rewizja, projekt, pochodzenie) : { stan: 'brakProjektu' };
  }),
  usun: (id) => wykonaj(BELKI, 'readwrite', async (s) => {
    const r = await rekord(s, id);

    if (!r) return { stan: 'brakProjektu' };
    await wynik(s.delete(id));
    usuniete.set(id, r);
    return { stan: 'ok', dane: undefined };
  }),
  przywroc: (id) => wykonaj(BELKI, 'readwrite', async (s) => {
    const r = usuniete.get(id);
    if (!r) return { stan: 'brakProjektu' };
    const zajete = await rekord(s, id);
    await wynik(s.put(zajete ? { ...r, id: idTakzeBezHttps() } : r));
    usuniete.delete(id);
    return { stan: 'ok', dane: undefined };
  }),
};

// ---------------------------------------------------------------- szuflady

/** `pamiec` = przeglądarka nie daje zapisywać, `miejsce` = nie ma już miejsca. */
export type Zapisano = 'ok' | 'pamiec' | 'miejsce';

export type OdczytZSzuflady<T> = { readonly stan: 'jest'; readonly wartosc: T } | { readonly stan: 'brak' } | { readonly stan: 'nieczytelne' };

interface WpisWSzufladzie<T> {
  readonly klucz: string;
  readonly wartosc: T;
}

export interface Szuflada<T> {
  odczytaj(klucz: string): Promise<OdczytZSzuflady<T>>;
  zapisz(klucz: string, wartosc: T): Promise<Zapisano>;
  usun(klucz: string): Promise<Zapisano>;
  /** Uszkodzone są pominięte, ale zostają w pamięci. null = przeglądarka nie oddała niczego. */
  wszystkie(poczatekKlucza?: string): Promise<WpisWSzufladzie<T>[] | null>;
}

const PO_KAZDYM_TEKSCIE = '\uffff';

/**
 * Miejsce na dane inne niż belki, na przykład odpowiedzi do zadania. Działa tak samo po `npm start` i w wersji ze strony.
 * `sprawdz` zwraca null dla danych, których nie rozumie. Dwóch kart nie pilnuje: zostaje ostatni zapis.
 */
export function szuflada<T>(nazwa: string, sprawdz: (surowe: unknown) => T | null, kiedy: (wartosc: T) => number): Szuflada<T> {
  const wSzufladzie = <W>(tryb: IDBTransactionMode, praca: (s: IDBObjectStore) => Promise<W>) =>
    wykonaj<W>(SZUFLADY, tryb, async (s) => ({ stan: 'ok', dane: await praca(s) }));
  const zmien = async (praca: (s: IDBObjectStore) => IDBRequest): Promise<Zapisano> => {
    const o = await wSzufladzie('readwrite', (s) => {
      const zlecone = wynik(praca(s));
      s.transaction.commit();

      return zlecone;
    });
    return o.stan === 'brakZapisu' && o.powod === 'miejsce' ? 'miejsce' : o.stan === 'ok' ? 'ok' : 'pamiec';
  };

  const jestJuzNowszy = (jest: T | null, odlozony: T | null): boolean => jest !== null && odlozony !== null && kiedy(jest) >= kiedy(odlozony);

  async function przeniesOdlozone(): Promise<void> {
    for (const { klucz, wartosc, zabierz } of odlozoneWpisy(nazwa)) {
      const o = await wSzufladzie('readwrite', async (s) => {
        if (!jestJuzNowszy(sprawdz(await wynik<unknown>(s.get([nazwa, klucz]))), sprawdz(wartosc))) await wynik(s.put(wartosc, [nazwa, klucz]));
      });

      if (o.stan === 'ok') zabierz();
    }
  }

  return {
    odczytaj: async (klucz) => {
      await przeniesOdlozone();
      const o = await wSzufladzie('readonly', (s) => wynik<unknown>(s.get([nazwa, klucz])));

      if (o.stan !== 'ok') return { stan: 'nieczytelne' };

      if (o.dane === undefined) return { stan: 'brak' };
      const wartosc = sprawdz(o.dane);

      return wartosc === null ? { stan: 'nieczytelne' } : { stan: 'jest', wartosc };
    },
    zapisz: async (klucz, wartosc) => {
      const { doszedl, nieDoszedl } = zapisWDrodze({ szuflada: nazwa, klucz, wartosc });
      const zapisano = await zmien((s) => s.put(wartosc, [nazwa, klucz]));

      if (zapisano === 'ok') doszedl();
      else nieDoszedl();

      return zapisano;
    },
    usun: (klucz) => zmien((s) => s.delete([nazwa, klucz])),
    wszystkie: async (poczatekKlucza = '') => {
      await przeniesOdlozone();
      const zakres = IDBKeyRange.bound([nazwa, poczatekKlucza], [nazwa, `${poczatekKlucza}${PO_KAZDYM_TEKSCIE}`]);
      const o = await wSzufladzie('readonly', (s) => Promise.all([wynik(s.getAllKeys(zakres)), wynik<unknown[]>(s.getAll(zakres))]));

      if (o.stan !== 'ok') return null;
      const [klucze, wartosci] = o.dane;

      return klucze.flatMap((klucz, i) => {
        const wartosc = sprawdz(wartosci[i]);

        return wartosc === null ? [] : [{ klucz: zKluczSzuflady.parse(klucz), wartosc }];
      });
    },
  };
}
