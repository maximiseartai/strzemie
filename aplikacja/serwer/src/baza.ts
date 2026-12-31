/** Zapis projektów i zestawów przykładów w SQLite. Jedyny właściciel bazy, reszta serwera widzi tylko funkcje `Magazyn`. */
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { dopiszRownowazna, ocenZapis, zPochodzenieAlboBrak, polaczPochodzenie, taSamaTresc, wczytajTresc, type Pochodzenie, type Tresc } from '@strzemie/dokumenty';
import { jsonNaZestaw, FORMATY, type IdZakresu, type Zestaw } from '@strzemie/zestaw';

export interface WpisListy {
  id: string;
  nazwa: string;
  rewizja: number;
  zmieniono: string;
}

/** Wszystkie dokumenty leżą w jednej tabeli, a rozpoznaje je `wczytajTresc`. */
export { wczytajTresc, type Tresc };

export interface WpisZOdmiana extends WpisListy {
  odmiana?: string;
}

export interface ZapisanyProjekt extends WpisZOdmiana {
  projekt: Tresc;
}

/** `konflikt` = ktoś zapisał nowszą wersję, odsyłamy ją, żeby interfejs mógł pokazać wybór. */
export type WynikZapisu =
  | { stan: 'zapisano'; wpis: WpisZOdmiana }
  | { stan: 'konflikt' | 'jestWNowszej'; aktualny: ZapisanyProjekt }
  | { stan: 'brak' };

/** Zestaw przykładów na liście. Liczba, ziarno, zakres i silnik jednoznacznie wyznaczają jego treść. */
export interface WpisZestawu {
  id: string;
  liczba: number;
  ziarno: number;
  zakres: IdZakresu;
  silnik: string;
  utworzono: string;
}

export interface Magazyn {
  lista(): WpisListy[];
  odczytaj(id: string): ZapisanyProjekt | null;
  dodaj(projekt: Tresc): WpisListy;
  dodajRaz(id: string, projekt: Tresc, pochodzenie?: Pochodzenie): WynikZapisu;
  zapisz(id: string, rewizja: number, projekt: Tresc, pochodzenie?: Pochodzenie): WynikZapisu;
  /** Usunięcie jest odwracalne, wpis tylko znika z listy. */
  usun(id: string): boolean;
  przywroc(id: string): boolean;
  /** Ile projektów z innej bazy Strzemienia jeszcze tu nie ma. Rzuca zdanie dla człowieka, gdy tamten plik się nie nadaje. */
  ileNowych(sciezka: string): number;
  /** Kopiuje je tutaj. Tamta baza zostaje bez zmian, a projekt, który już tu jest, nie zmienia się. Zwraca, ile doszło. */
  przenies(sciezka: string): number;
  zestawy(): WpisZestawu[];
  odczytajZestaw(id: string): Zestaw | null;
  dodajZestaw(zlecenie: Pick<WpisZestawu, 'liczba' | 'ziarno' | 'zakres'>, zestaw: Zestaw): WpisZestawu;
  zamknij(): void;
}

/** Każda migracja działa raz, w kolejności. Numer ostatniej trzyma `user_version`. */
const MIGRACJE = [
  `create table projekty (
     id text primary key,
     nazwa text not null,
     rewizja integer not null,
     tresc text not null,
     utworzono text not null,
     zmieniono text not null,
     usunieto text
   ) strict;
   create index projekty_zmieniono on projekty (zmieniono desc) where usunieto is null;`,
  `create table zestawy (
     id text primary key,
     liczba integer not null,
     ziarno integer not null,
     zakres text not null,
     silnik text not null,
     utworzono text not null,
     tresc text not null,
     unique (liczba, ziarno, zakres, silnik)
   ) strict;`,
];

const TABELA_KTOREJ_STARSZY_PROGRAM_NIE_MUSI_ZNAC = `create table if not exists pochodzenie (
  id text primary key,
  rewizja integer not null,
  dane text not null
) strict;`;

const zOdmiana = (w: WpisListy, p: Pochodzenie | null): WpisZOdmiana => ({ ...w, ...(p && { odmiana: p.odmiana }) });

export function otworzMagazyn(sciezka: string): Magazyn {
  const db = new DatabaseSync(sciezka);

  try {
    db.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 2000;');
    migruj(db);
    db.exec(TABELA_KTOREJ_STARSZY_PROGRAM_NIE_MUSI_ZNAC);
  } catch (blad) {
    db.close();
    throw blad;
  }

  const KOLUMNY = 'id, nazwa, rewizja, zmieniono';
  const qLista = db.prepare(`select ${KOLUMNY} from projekty where usunieto is null order by zmieniono desc, rowid desc`);
  const qJeden = db.prepare(`select ${KOLUMNY}, tresc from projekty where id = ? and usunieto is null`);
  const qDodaj = db.prepare(
    `insert into projekty (id, nazwa, rewizja, tresc, utworzono, zmieniono) values (?, ?, 1, ?, ?, ?) returning ${KOLUMNY}`);
  const qZapisz = db.prepare(
    `update projekty set nazwa = ?, tresc = ?, zmieniono = ?, rewizja = rewizja + 1
     where id = ? and rewizja = ? and usunieto is null returning ${KOLUMNY}`);
  const qUsun = db.prepare('update projekty set usunieto = ? where id = ? and usunieto is null');
  const qPrzywroc = db.prepare('update projekty set usunieto = null where id = ? and usunieto is not null');
  const KOLUMNY_ZESTAWU = 'id, liczba, ziarno, zakres, silnik, utworzono';
  const qZestawy = db.prepare(`select ${KOLUMNY_ZESTAWU} from zestawy order by utworzono desc, rowid desc`);
  const qZestaw = db.prepare('select tresc from zestawy where id = ?');
  const qDodajZestaw = db.prepare(
    `insert into zestawy (id, liczba, ziarno, zakres, silnik, utworzono, tresc) values (?, ?, ?, ?, ?, ?, ?) returning ${KOLUMNY_ZESTAWU}`);
  const qJest = db.prepare('select 1 from projekty where id = ?');
  const qPrzenies = db.prepare('insert into projekty (id, nazwa, rewizja, tresc, utworzono, zmieniono) values (?, ?, ?, ?, ?, ?)');
  const qWpis = db.prepare(`select ${KOLUMNY} from projekty where id = ? and usunieto is null`);
  const qTaSama = db.prepare('select 1 from projekty where id = ? and rewizja = ? and tresc = ?');
  const qPochodzenie = db.prepare('select dane from pochodzenie where id = ? and rewizja = ?');
  const qZapiszPochodzenie = db.prepare('insert or replace into pochodzenie (id, rewizja, dane) values (?, ?, ?)');
  const noweZ = (zrodlo: string) => projektyZ(zrodlo).filter((w) => qJest.get(w.id) === undefined);
  const teraz = () => new Date().toISOString();

  const pochodzenieWersji = (id: string, rewizja: number): Pochodzenie | null => {
    const w = qPochodzenie.get(id, rewizja) as { dane: string } | undefined;

    try {
      return w ? zPochodzenieAlboBrak.parse(JSON.parse(w.dane)) : null;
    } catch {
      return null;
    }
  };

  const wTransakcji = <T>(praca: () => T): T => {
    db.exec('begin immediate');

    try {
      const wynik = praca();
      db.exec('commit');

      return wynik;
    } catch (blad) {
      db.exec('rollback');
      throw blad;
    }
  };

  const odczytaj = (id: string): ZapisanyProjekt | null => {
    const w = qJeden.get(id) as (WpisListy & { tresc: string }) | undefined;
    if (!w) return null;
    const { tresc, ...wpis } = w;
    return { ...zOdmiana(wpis, pochodzenieWersji(id, wpis.rewizja)), projekt: wczytajTresc(JSON.parse(tresc)) };
  };

  const zPochodzeniem = (w: WpisListy, stare: Pochodzenie | null, nowe: Pochodzenie | undefined): WpisZOdmiana => {
    if (nowe) qZapiszPochodzenie.run(w.id, w.rewizja, JSON.stringify(polaczPochodzenie(stare, nowe)));

    return zOdmiana(w, nowe ?? null);
  };

  const wstaw = (id: string, projekt: Tresc, pochodzenie?: Pochodzenie): WpisZOdmiana => {
    const t = teraz();

    return zPochodzeniem(qDodaj.get(id, projekt.nazwa, JSON.stringify(projekt), t, t) as unknown as WpisListy, null, pochodzenie);
  };

  const wobecZapisanego = (wpis: WpisListy, rewizja: number | null, projekt: Tresc, nowe?: Pochodzenie): WynikZapisu => {
    const stare = pochodzenieWersji(wpis.id, wpis.rewizja);
    const ocena = ocenZapis({ rewizja: wpis.rewizja, pochodzenie: stare }, { rewizja, pochodzenie: nowe ?? null });

    if (ocena === 'jestJuzZapisana') return { stan: 'zapisano', wpis: zOdmiana(wpis, stare) };
    const tekst = JSON.stringify(projekt);

    if (ocena === 'zapisz' && qTaSama.get(wpis.id, wpis.rewizja, tekst)) return { stan: 'zapisano', wpis: zPochodzeniem(wpis, stare, nowe) };
    const w = ocena === 'zapisz' ? qZapisz.get(projekt.nazwa, tekst, teraz(), wpis.id, wpis.rewizja) as WpisListy | undefined : undefined;

    if (w) return { stan: 'zapisano', wpis: zPochodzeniem(w, stare, nowe) };
    const aktualny = odczytaj(wpis.id);

    if (!aktualny) return { stan: 'brak' };

    if (ocena === 'konflikt' && taSamaTresc(aktualny.projekt, projekt)) {
      if (stare && nowe) qZapiszPochodzenie.run(wpis.id, wpis.rewizja, JSON.stringify(dopiszRownowazna(stare, nowe)));

      return { stan: 'zapisano', wpis: zOdmiana(wpis, stare) };
    }

    return { stan: ocena === 'jestWNowszej' ? ocena : 'konflikt', aktualny };
  };

  return {
    lista: () => (qLista.all() as unknown as WpisListy[]).map((w) => ({ ...w })),
    odczytaj,
    dodaj: (projekt) => wstaw(randomUUID(), projekt),
    dodajRaz: (id, projekt, pochodzenie) => wTransakcji(() => {
      const wpis = qWpis.get(id) as WpisListy | undefined;

      if (wpis) return wobecZapisanego(wpis, null, projekt, pochodzenie);
      const usuniety = qJest.get(id) !== undefined;

      return { stan: 'zapisano', wpis: wstaw(usuniety ? randomUUID() : id, projekt, pochodzenie) };
    }),
    zapisz: (id, rewizja, projekt, pochodzenie) => wTransakcji(() => {
      const wpis = qWpis.get(id) as WpisListy | undefined;

      return wpis ? wobecZapisanego(wpis, rewizja, projekt, pochodzenie) : { stan: 'brak' };
    }),
    usun: (id) => qUsun.run(teraz(), id).changes > 0,
    przywroc: (id) => qPrzywroc.run(id).changes > 0,
    ileNowych: (zrodlo) => noweZ(zrodlo).length,
    przenies: (zrodlo) => {
      const nowe = noweZ(zrodlo);

      wTransakcji(() => { for (const w of nowe) qPrzenies.run(w.id, w.nazwa, w.rewizja, w.tresc, w.utworzono, w.zmieniono); });

      return nowe.length;
    },
    zestawy: () => (qZestawy.all() as unknown as WpisZestawu[]).map((w) => ({ ...w })),
    odczytajZestaw: (id) => {
      const w = qZestaw.get(id) as { tresc: string } | undefined;
      return w ? jsonNaZestaw(w.tresc) : null;
    },
    dodajZestaw: ({ liczba, ziarno, zakres }, zestaw) => ({
      ...(qDodajZestaw.get(randomUUID(), liczba, ziarno, zakres, zestaw.silnik, teraz(), FORMATY.json.zapisz(zestaw)) as unknown as WpisZestawu),
    }),
    zamknij: () => db.close(),
  };
}

interface SurowyProjekt extends WpisListy {
  tresc: string;
  utworzono: string;
}

/** Projekty z obcej bazy, otwartej tylko do odczytu, bo może z niej właśnie korzystać `npm start`. */
function projektyZ(sciezka: string): SurowyProjekt[] {
  const obca = new DatabaseSync(sciezka, { readOnly: true });
  try {
    if (wersjaBazy(obca) > MIGRACJE.length) throw new Error('Ta baza pochodzi z nowszej wersji Strzemienia.');
    if (!obca.prepare(`select 1 from sqlite_schema where type = 'table' and name = 'projekty'`).get()) throw new Error('W tym pliku nie ma projektów Strzemienia.');
    return obca.prepare('select id, nazwa, rewizja, tresc, utworzono, zmieniono from projekty where usunieto is null order by rowid').all() as unknown as SurowyProjekt[];
  } finally {
    obca.close();
  }
}

const wersjaBazy = (db: DatabaseSync): number => (db.prepare('pragma user_version').get() as { user_version: number }).user_version;

function migruj(db: DatabaseSync): void {
  const wersja = wersjaBazy(db);
  if (wersja > MIGRACJE.length) {
    throw new Error(`Baza pochodzi z nowszej wersji programu (${wersja}). Zaktualizuj Strzemię.`);
  }
  MIGRACJE.slice(wersja).forEach((sql, i) => {
    db.exec(`begin; ${sql} pragma user_version = ${wersja + i + 1}; commit;`);
  });
}
