/** Zapis projektów i zestawów przykładów w SQLite. Jedyny właściciel bazy, reszta serwera widzi tylko funkcje `Magazyn`. */
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { dopiszRownowazna, ocenZapis, zPochodzenieAlboBrak, polaczPochodzenie, taSamaTresc, wczytajTresc, otworzZapisanaZTekstu, type Pochodzenie, type Tresc } from '@strzemie/dokumenty';
import { jsonNaZestaw, FORMATY, IDY_ZAKRESOW, type IdZakresu, type Zestaw } from '@strzemie/zestaw';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { zapytanie } from './zapytanie.ts';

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
  readonly zmiany?: readonly string[];
  przodkowie?: readonly string[];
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

const zWpis = z.object({ id: z.string(), nazwa: z.string(), rewizja: z.number(), zmieniono: z.string() });

const zWpisZTrescia = zWpis.extend({ tresc: z.string() });

const zSurowyProjekt = zWpisZTrescia.extend({ utworzono: z.string() });

const zWpisZestawu = z.object({ id: z.string(), liczba: z.number(), ziarno: z.number(), zakres: z.enum(IDY_ZAKRESOW), silnik: z.string(), utworzono: z.string() });

const zJest = z.object({ 1: z.literal(1) });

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
  const qLista = zapytanie(db, `select ${KOLUMNY} from projekty where usunieto is null order by zmieniono desc, rowid desc`, zWpis);
  const qJeden = zapytanie(db, `select ${KOLUMNY}, tresc from projekty where id = ? and usunieto is null`, zWpisZTrescia);
  const qDodaj = zapytanie(db, `insert into projekty (id, nazwa, rewizja, tresc, utworzono, zmieniono) values (?, ?, 1, ?, ?, ?) returning ${KOLUMNY}`, zWpis);
  const qZapisz = zapytanie(db, `update projekty set nazwa = ?, tresc = ?, zmieniono = ?, rewizja = rewizja + 1
     where id = ? and rewizja = ? and usunieto is null returning ${KOLUMNY}`, zWpis);
  const qUsun = db.prepare('update projekty set usunieto = ? where id = ? and usunieto is null');
  const qPrzywroc = db.prepare('update projekty set usunieto = null where id = ? and usunieto is not null');
  const KOLUMNY_ZESTAWU = 'id, liczba, ziarno, zakres, silnik, utworzono';
  const qZestawy = zapytanie(db, `select ${KOLUMNY_ZESTAWU} from zestawy order by utworzono desc, rowid desc`, zWpisZestawu);
  const qZestaw = zapytanie(db, 'select tresc from zestawy where id = ?', z.object({ tresc: z.string() }));
  const qDodajZestaw = zapytanie(db, `insert into zestawy (id, liczba, ziarno, zakres, silnik, utworzono, tresc) values (?, ?, ?, ?, ?, ?, ?) returning ${KOLUMNY_ZESTAWU}`, zWpisZestawu);
  const qJest = zapytanie(db, 'select 1 from projekty where id = ?', zJest);
  const qPrzenies = db.prepare('insert into projekty (id, nazwa, rewizja, tresc, utworzono, zmieniono) values (?, ?, ?, ?, ?, ?)');
  const qWpis = zapytanie(db, `select ${KOLUMNY} from projekty where id = ? and usunieto is null`, zWpis);
  const qTaSama = zapytanie(db, 'select 1 from projekty where id = ? and rewizja = ? and tresc = ?', zJest);
  const qPochodzenie = zapytanie(db, 'select dane from pochodzenie where id = ? and rewizja = ?', z.object({ dane: z.string() }));
  const qZapiszPochodzenie = db.prepare('insert or replace into pochodzenie (id, rewizja, dane) values (?, ?, ?)');
  const noweZ = (zrodlo: string) => projektyZ(zrodlo).filter((w) => qJest.jeden(w.id) === null);
  const teraz = () => new Date().toISOString();

  const pochodzenieWersji = (id: string, rewizja: number): Pochodzenie | null => {
    const zapisane = odczytajJson(zPochodzenieAlboBrak, qPochodzenie.jeden(id, rewizja)?.dane ?? 'null');

    return zapisane.ok ? zapisane.dane : null;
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
    const w = qJeden.jeden(id);

    if (!w) return null;
    const { tresc, ...wpis } = w;

    const { tresc: projekt, zmiany } = otworzZapisanaZTekstu(tresc);
    const pochodzenie = pochodzenieWersji(id, wpis.rewizja);

    return { ...zOdmiana(wpis, pochodzenie), ...(pochodzenie && { przodkowie: pochodzenie.przodkowie }), projekt, ...(zmiany.length > 0 && { zmiany }) };
  };

  const zPochodzeniem = (w: WpisListy, stare: Pochodzenie | null, nowe: Pochodzenie | undefined): WpisZOdmiana => {
    if (nowe) qZapiszPochodzenie.run(w.id, w.rewizja, JSON.stringify(polaczPochodzenie(stare, nowe)));

    return zOdmiana(w, nowe ?? null);
  };

  const wstaw = (id: string, projekt: Tresc, pochodzenie?: Pochodzenie): WpisZOdmiana => {
    const t = teraz();

    return zPochodzeniem(qDodaj.zawszeJeden(id, projekt.nazwa, JSON.stringify(projekt), t, t), null, pochodzenie);
  };

  const wobecZapisanego = (wpis: WpisListy, rewizja: number | null, projekt: Tresc, nowe?: Pochodzenie): WynikZapisu => {
    const stare = pochodzenieWersji(wpis.id, wpis.rewizja);
    const ocena = ocenZapis({ rewizja: wpis.rewizja, pochodzenie: stare }, { rewizja, pochodzenie: nowe ?? null });

    if (ocena === 'jestJuzZapisana') return { stan: 'zapisano', wpis: zOdmiana(wpis, stare) };
    const tekst = JSON.stringify(projekt);

    if (ocena === 'zapisz' && qTaSama.jeden(wpis.id, wpis.rewizja, tekst)) return { stan: 'zapisano', wpis: zPochodzeniem(wpis, stare, nowe) };
    const w = ocena === 'zapisz' ? qZapisz.jeden(projekt.nazwa, tekst, teraz(), wpis.id, wpis.rewizja) : null;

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
    lista: () => qLista.wszystkie(),
    odczytaj,
    dodaj: (projekt) => wstaw(randomUUID(), projekt),
    dodajRaz: (id, projekt, pochodzenie) => wTransakcji(() => {
      const wpis = qWpis.jeden(id);

      if (wpis) return wobecZapisanego(wpis, null, projekt, pochodzenie);
      const usuniety = qJest.jeden(id) !== null;

      return { stan: 'zapisano', wpis: wstaw(usuniety ? randomUUID() : id, projekt, pochodzenie) };
    }),
    zapisz: (id, rewizja, projekt, pochodzenie) => wTransakcji(() => {
      const wpis = qWpis.jeden(id);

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
    zestawy: () => qZestawy.wszystkie(),
    odczytajZestaw: (id) => {
      const w = qZestaw.jeden(id);

      return w && jsonNaZestaw(w.tresc);
    },
    dodajZestaw: ({ liczba, ziarno, zakres }, zestaw) => qDodajZestaw.zawszeJeden(randomUUID(), liczba, ziarno, zakres, zestaw.silnik, teraz(), FORMATY.json.zapisz(zestaw)),
    zamknij: () => db.close(),
  };
}

/** Projekty z obcej bazy, otwartej tylko do odczytu, bo może z niej właśnie korzystać `npm start`. */
function projektyZ(sciezka: string): z.output<typeof zSurowyProjekt>[] {
  const obca = new DatabaseSync(sciezka, { readOnly: true });
  try {
    if (wersjaBazy(obca) > MIGRACJE.length) throw new Error('Ta baza pochodzi z nowszej wersji Strzemienia.');
    if (!obca.prepare(`select 1 from sqlite_schema where type = 'table' and name = 'projekty'`).get()) throw new Error('W tym pliku nie ma projektów Strzemienia.');
    return zapytanie(obca, 'select id, nazwa, rewizja, tresc, utworzono, zmieniono from projekty where usunieto is null order by rowid', zSurowyProjekt).wszystkie();
  } finally {
    obca.close();
  }
}

const wersjaBazy = (db: DatabaseSync): number => zapytanie(db, 'pragma user_version', z.object({ user_version: z.number() })).zawszeJeden().user_version;

function migruj(db: DatabaseSync): void {
  const wersja = wersjaBazy(db);
  if (wersja > MIGRACJE.length) {
    throw new Error(`Baza pochodzi z nowszej wersji programu (${wersja}). Zaktualizuj Strzemię.`);
  }
  MIGRACJE.slice(wersja).forEach((sql, i) => {
    db.exec(`begin; ${sql} pragma user_version = ${wersja + i + 1}; commit;`);
  });
}
