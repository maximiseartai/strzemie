/** Zapis projektów i zestawów przykładów w SQLite. Jedyny właściciel bazy, reszta serwera widzi tylko funkcje `Magazyn`. */
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { Projekt } from '@strzemie/silnik';
import { wczytajDokument, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { jsonNaZestaw, FORMATY, type IdZakresu, type Zestaw } from '@strzemie/zestaw';

export interface WpisListy {
  id: string;
  nazwa: string;
  rewizja: number;
  zmieniono: string;
}

/** Belka, konstrukcja z prętów albo strop. Leżą w jednej tabeli, a rozpoznaje je `wczytajDokument`. */
export type Tresc = Projekt | Uklad | Teczka;
export const wczytajTresc = (json: unknown): Tresc => {
  const d = wczytajDokument(json);
  return d.rodzaj === 'uklad' ? d.uklad : d.rodzaj === 'teczka' ? d.teczka : d.projekt;
};

export interface ZapisanyProjekt extends WpisListy {
  projekt: Tresc;
}

/** `konflikt` = ktoś zapisał nowszą wersję, odsyłamy ją, żeby interfejs mógł pokazać wybór. */
export type WynikZapisu =
  | { stan: 'zapisano'; wpis: WpisListy }
  | { stan: 'konflikt'; aktualny: ZapisanyProjekt }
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
  zapisz(id: string, rewizja: number, projekt: Tresc): WynikZapisu;
  /** Usunięcie jest odwracalne, wpis tylko znika z listy. */
  usun(id: string): boolean;
  przywroc(id: string): boolean;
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

export function otworzMagazyn(sciezka: string): Magazyn {
  const db = new DatabaseSync(sciezka);
  db.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 2000;');
  migruj(db);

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
  const teraz = () => new Date().toISOString();

  const odczytaj = (id: string): ZapisanyProjekt | null => {
    const w = qJeden.get(id) as (WpisListy & { tresc: string }) | undefined;
    if (!w) return null;
    const { tresc, ...wpis } = w;
    return { ...wpis, projekt: wczytajTresc(JSON.parse(tresc)) };
  };

  return {
    lista: () => (qLista.all() as unknown as WpisListy[]).map((w) => ({ ...w })),
    odczytaj,
    dodaj: (projekt) => {
      const t = teraz();
      return { ...(qDodaj.get(randomUUID(), projekt.nazwa, JSON.stringify(projekt), t, t) as unknown as WpisListy) };
    },
    zapisz: (id, rewizja, projekt) => {
      const w = qZapisz.get(projekt.nazwa, JSON.stringify(projekt), teraz(), id, rewizja) as WpisListy | undefined;
      if (w) return { stan: 'zapisano', wpis: { ...w } };
      const aktualny = odczytaj(id);
      return aktualny ? { stan: 'konflikt', aktualny } : { stan: 'brak' };
    },
    usun: (id) => qUsun.run(teraz(), id).changes > 0,
    przywroc: (id) => qPrzywroc.run(id).changes > 0,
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

function migruj(db: DatabaseSync): void {
  const { user_version: wersja } = db.prepare('pragma user_version').get() as { user_version: number };
  if (wersja > MIGRACJE.length) {
    throw new Error(`Baza pochodzi z nowszej wersji programu (${wersja}). Zaktualizuj Strzemię.`);
  }
  MIGRACJE.slice(wersja).forEach((sql, i) => {
    db.exec(`begin; ${sql} pragma user_version = ${wersja + i + 1}; commit;`);
  });
}
