/** Co wydarzyło się w próbie, krótko i po kolei. */
import type { Proba, RodzajZdarzenia, ZdarzenieProby } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';

type KrokProby = Proba['kroki'][number];

/** Trzy rzeczy, które warto zobaczyć w każdej próbie. Resztę mówi zdanie, gdy obciążenie do niej dojdzie. */
export type RodzajPrzystanku = 'rysa' | 'plyniecie' | 'pekniecie';

const RODZAJ: Record<RodzajZdarzenia, RodzajPrzystanku> = {
  zarysowanie: 'rysa', rysaUkosna: 'rysa', uplastycznienie: 'plyniecie', uplastycznienieGora: 'plyniecie', uplastycznienieStrzemion: 'plyniecie',
  zmiazdzenie: 'pekniecie', zerwaniePreta: 'pekniecie', scinanie: 'pekniecie', skrecanie: 'pekniecie', utrataRownowagi: 'pekniecie',
};

export const pierwszyKrok = ({ kroki }: Proba): KrokProby => wymagane(kroki[0], 'pierwszy krok próby');

export const ostatniKrok = ({ kroki }: Proba): KrokProby => wymagane(kroki.at(-1), 'ostatni krok próby');

export interface Przystanek {
  rodzaj: RodzajPrzystanku;
  nazwa: string;
  mnoznik: number;
  /** Największe ugięcie w tej chwili, mm. */
  ugiecie: number;
}

const nazwa = ({ rodzaj }: ZdarzenieProby): string =>
  ({ rysa: 'Pierwsza rysa', plyniecie: rodzaj === 'uplastycznienieStrzemion' ? 'Strzemiona płyną' : 'Pręty płyną', pekniecie: 'Pęka' })[RODZAJ[rodzaj]];

/** Pierwsze zdarzenie każdego rodzaju. To, co dzieje się w chwili zniszczenia, zastępuje samo zniszczenie. */
export function przystankiProby({ zdarzenia, kroki, mnoznikGraniczny }: Proba): Przystanek[] {
  const koniec = wymagane(zdarzenia.at(-1), 'koniec próby');
  const wczesniejsze = zdarzenia.slice(0, -1).filter((z, i) => z.mnoznik < 0.995 * mnoznikGraniczny && zdarzenia.findIndex((q) => RODZAJ[q.rodzaj] === RODZAJ[z.rodzaj]) === i);
  return [...wczesniejsze, koniec].map((z) => ({ rodzaj: RODZAJ[z.rodzaj], nazwa: nazwa(z), mnoznik: z.mnoznik, ugiecie: wymagane(kroki[z.krok], 'krok zdarzenia').ugiecieMax }));
}

/** Co się stało ostatnio, zanim belka pękła. */
export const opisPrzed = ({ zdarzenia }: Proba, mnoznik: number): string =>
  zdarzenia.slice(0, -1).findLast((z) => z.mnoznik <= mnoznik)?.opis ?? 'Belka jest cała, bez rys.';

/** Wartość wzdłuż próby przy dowolnym mnożniku, liniowo między krokami. */
export function przyMnozniku(proba: Proba, mnoznik: number, wartosc: (krok: KrokProby) => number): number {
  const { kroki } = proba;
  const b = Math.max(kroki.findIndex((k) => k.mnoznik >= mnoznik), 0) || (mnoznik <= 0 ? 0 : kroki.length - 1);

  if (b === 0) return wartosc(pierwszyKrok(proba));
  const [p, q] = [wymagane(kroki[b - 1], 'krok próby'), wymagane(kroki[b], 'krok próby')];
  const u = Math.min(Math.max((mnoznik - p.mnoznik) / Math.max(q.mnoznik - p.mnoznik, 1e-12), 0), 1);
  return wartosc(p) + (wartosc(q) - wartosc(p)) * u;
}
