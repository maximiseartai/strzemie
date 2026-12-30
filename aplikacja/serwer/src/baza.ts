/** Zapis projektów w SQLite. Jedyny właściciel bazy, reszta serwera widzi tylko funkcje `Magazyn`. */
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { zProjekt, type Projekt } from '@strzemie/silnik';

export interface WpisListy {
  id: string;
  nazwa: string;
  rewizja: number;
  zmieniono: string;
}

export interface ZapisanyProjekt extends WpisListy {
  projekt: Projekt;
}

/** `konflikt` = ktoś zapisał nowszą wersję, odsyłamy ją, żeby interfejs mógł pokazać wybór. */
export type WynikZapisu =
  | { stan: 'zapisano'; wpis: WpisListy }
  | { stan: 'konflikt'; aktualny: ZapisanyProjekt }
  | { stan: 'brak' };

export interface Magazyn {
  lista(): WpisListy[];
  odczytaj(id: string): ZapisanyProjekt | null;
  dodaj(projekt: Projekt): WpisListy;
  zapisz(id: string, rewizja: number, projekt: Projekt): WynikZapisu;
  /** Usunięcie jest odwracalne, wpis tylko znika z listy. */
  usun(id: string): boolean;
  przywroc(id: string): boolean;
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
  const teraz = () => new Date().toISOString();

  const odczytaj = (id: string): ZapisanyProjekt | null => {
    const w = qJeden.get(id) as (WpisListy & { tresc: string }) | undefined;
    if (!w) return null;
    const { tresc, ...wpis } = w;
    return { ...wpis, projekt: zProjekt.parse(JSON.parse(tresc)) };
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
