/** Naprężenia, rysy i ugięcia do sprawdzenia i do notki, gdy przekrój zgina się w dwóch płaszczyznach albo ma siłę podłużną. */
import type { Model, Sekcja } from '../model.ts';
import type { Obciazenie } from '../przekroj/ukosnie.ts';
import type { PolaStanu, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import type { NaprezeniaUzytkowe } from './naprezenia.ts';
import { najwiekszeRozciaganie, najwiekszeSciskanie, przekrojUzytkowy, type PrzekrojUzytkowy, type StanUkosny } from './przekroj-ukosny.ts';
import type { Sciana } from './rysy-ukosne.ts';

/** Siły w stacji w N i Nmm. */
export const obciazenieStacji = ({ N, M, bok }: SilyWewnetrzne, i: number): Obciazenie =>
  ({ N: (N?.[i] ?? 0) * 1e3, M: M[i]! * 1e6, Mbok: (bok?.M[i] ?? 0) * 1e6 });

/** Największe ściskanie betonu w każdej stacji po wszystkich narożach, MPa. @param Ec moduł betonu w tym stanie */
export function sciskanieNarozy(model: Model, { plaszczyzna }: PolaStanu, Ec: number): Tablica {
  const { obrys } = model.geometria;
  return plaszczyzna!.eps0.map((e0, i) => obrys.reduce((m, { y, z }) => Math.max(m, (-(e0 + plaszczyzna!.ky[i]! * y + plaszczyzna!.kz[i]! * z) * Ec) / 1e3), 0));
}

export const NAZWA_SCIANY: Record<Sciana, string> = { dol: 'na spodzie belki', gora: 'na górze belki', przod: 'na przedniej ścianie', tyl: 'na tylnej ścianie' };

/** Naprężenia w narożach i w prętach przy danym stosunku sztywności stali do betonu. */
export function naprezeniaUkosne(
  model: Model, sekcja: Sekcja, o: Obciazenie, alfaE: number, zarysowany: boolean,
): NaprezeniaUzytkowe & { stan: StanUkosny; przekroj: PrzekrojUzytkowy } {
  const q = przekrojUzytkowy(model, sekcja, { rodzaj: 'liniowe', alfaE });
  const stan = q.stan(o, 0, null, zarysowany);
  const wynik = { sigmaC: najwiekszeSciskanie(q, stan), sigmaS: najwiekszeRozciaganie(q, stan), stan, przekroj: q };

  return wynik;
}
