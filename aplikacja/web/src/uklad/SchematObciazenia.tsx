import type { IdOddzialywania } from '@strzemie/silnik';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { OPCJE_POCHODZENIA } from '../dane/opisy.ts';
import { zmienUklad } from '../stan/uklad.ts';
import { pochodzenie, ustawPochodzenie, zmienObciazenie } from '@strzemie/edycja/uklad';
import { PoleWyboruUkladu } from './Pola.tsx';
import { schematy } from '@strzemie/edycja/schematy';
import { pokazObciazenie } from './stan.ts';
import { naTenSchemat, zWlasnymSchematem } from '@strzemie/edycja/wymuszenia';

export function SchematObciazenia({ u, o }: { u: Uklad; o: ObciazenieUkladu }) {
  const lista = schematy(u).filter(({ p }) => p.id === o.przypadek || naTenSchemat(u, o, p));

  if (zWlasnymSchematem(o) && lista.length < 2) return null;

  if (!u.obwiednia && !zWlasnymSchematem(o)) return <PoleWyboruUkladu<IdOddzialywania> nazwa="Pochodzenie" wartosc={pochodzenie(u, o)} opcje={OPCJE_POCHODZENIA} onZmiana={(d) => zmienUklad((s) => ustawPochodzenie(s, o.id, d))} />;

  const przenies = (przypadek: string) => {
    const nowy = zmienObciazenie(u, o.id, (q) => ({ ...q, przypadek }));
    zmienUklad(() => nowy);
    pokazObciazenie(nowy, o.id);
  };

  return <PoleWyboruUkladu nazwa="Schemat" wartosc={o.przypadek} opcje={lista.map((s) => ({ wartosc: s.p.id, etykieta: s.symbol, opis: s.nazwa }))} onZmiana={przenies} />;
}
