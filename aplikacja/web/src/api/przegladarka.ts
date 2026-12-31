/** Zapis w pamięci tej przeglądarki (IndexedDB). Nic stąd nie wychodzi z komputera. */
import type { Json } from '@strzemie/edycja/json';
import { slowa } from '@strzemie/edycja/slowa';
import { idTakzeBezHttps } from './nowe-id.ts';
import { dopiszRownowazna, ocenZapis, zPochodzenieAlboBrak, polaczPochodzenie, taSamaTresc, type Pochodzenie } from '@strzemie/dokumenty';
import type { Tresc } from '../stan/dokument.ts';
import { zKluczSzuflady } from './klucz-szuflady.ts';
import { sprawdzTresc, type Magazyn, type Odpowiedz, type WpisZOdmiana, type ZapisanyProjekt } from './klient.ts';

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

const wynik = <T>(z: IDBRequest<T>): Promise<T> => new Promise((ok, zle) => {
  z.onsuccess = () => ok(z.result);
  z.onerror = () => zle(z.error);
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

type Rekord = Omit<ZapisanyProjekt, 'projekt' | 'odmiana'> & { projekt: Json; pochodzenie?: Pochodzenie };

const wpis = ({ id, nazwa, rewizja, zmieniono }: Rekord) => ({ id, nazwa, rewizja, zmieniono });

const zOdmiana = (r: Rekord): WpisZOdmiana => {
  const p = zPochodzenieAlboBrak.parse(r.pochodzenie);

  return { ...wpis(r), ...(p && { odmiana: p.odmiana }) };
};

/** Zapis mógł zostawić nowszy program w innej karcie albo ktoś zmienił go ręcznie. Nieczytelnego nie kasujemy ani nie nadpisujemy. */
function odczytany(r: Rekord): { stan: 'ok'; dane: ZapisanyProjekt } | { stan: 'odmowa'; tresc: string } {
  const wynik = sprawdzTresc(r.projekt);
  return wynik.ok
    ? { stan: 'ok', dane: { ...zOdmiana(r), projekt: wynik.tresc } }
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
    const rekordy = await wynik<Rekord[]>(s.getAll());
    return { stan: 'ok', dane: rekordy.map(wpis).sort((a, b) => b.zmieniono.localeCompare(a.zmieniono)) };
  }),
  odczytaj: (id) => wykonaj(BELKI, 'readonly', async (s) => {
    const r = await wynik<Rekord | undefined>(s.get(id));
    return r ? odczytany(r) : { stan: 'brakProjektu' };
  }),
  dodaj: (projekt, id = idTakzeBezHttps(), pochodzenie) => wykonaj(BELKI, 'readwrite', async (s) => {
    const jest = await wynik<Rekord | undefined>(s.get(id));

    if (jest) return wobecZapisanego(s, jest, null, projekt, pochodzenie);
    const r: Rekord = { id, nazwa: projekt.nazwa, rewizja: 1, zmieniono: new Date().toISOString(), projekt, ...(pochodzenie && { pochodzenie }) };
    await wynik(s.add(r));

    return { stan: 'ok', dane: zOdmiana(r) };
  }),
  zapisz: (id, rewizja, projekt, pochodzenie) => wykonaj(BELKI, 'readwrite', async (s) => {
    const stary = await wynik<Rekord | undefined>(s.get(id));
    return stary ? wobecZapisanego(s, stary, rewizja, projekt, pochodzenie) : { stan: 'brakProjektu' };
  }),
  usun: (id) => wykonaj(BELKI, 'readwrite', async (s) => {
    const r = await wynik<Rekord | undefined>(s.get(id));
    if (!r) return { stan: 'brakProjektu' };
    await wynik(s.delete(id));
    usuniete.set(id, r);
    return { stan: 'ok', dane: undefined };
  }),
  przywroc: (id) => wykonaj(BELKI, 'readwrite', async (s) => {
    const r = usuniete.get(id);
    if (!r) return { stan: 'brakProjektu' };
    const zajete = await wynik<Rekord | undefined>(s.get(id));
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
export function szuflada<T>(nazwa: string, sprawdz: (surowe: unknown) => T | null): Szuflada<T> {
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
  return {
    odczytaj: async (klucz) => {
      const o = await wSzufladzie('readonly', (s) => wynik<unknown>(s.get([nazwa, klucz])));

      if (o.stan !== 'ok') return { stan: 'nieczytelne' };

      if (o.dane === undefined) return { stan: 'brak' };
      const wartosc = sprawdz(o.dane);

      return wartosc === null ? { stan: 'nieczytelne' } : { stan: 'jest', wartosc };
    },
    zapisz: (klucz, wartosc) => zmien((s) => s.put(wartosc, [nazwa, klucz])),
    usun: (klucz) => zmien((s) => s.delete([nazwa, klucz])),
    wszystkie: async (poczatekKlucza = '') => {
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
