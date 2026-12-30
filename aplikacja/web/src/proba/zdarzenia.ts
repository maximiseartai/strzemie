/** Co wydarzyło się w próbie, krótko i po kolei. */
import type { Proba, RodzajZdarzenia, ZdarzenieProby } from '@strzemie/silnik';

/** Trzy rzeczy, które warto zobaczyć w każdej próbie. Resztę mówi zdanie, gdy obciążenie do niej dojdzie. */
export type RodzajPrzystanku = 'rysa' | 'plyniecie' | 'pekniecie';

const RODZAJ: Record<RodzajZdarzenia, RodzajPrzystanku> = {
  zarysowanie: 'rysa', rysaUkosna: 'rysa', uplastycznienie: 'plyniecie', uplastycznienieGora: 'plyniecie', uplastycznienieStrzemion: 'plyniecie',
  zmiazdzenie: 'pekniecie', zerwaniePreta: 'pekniecie', scinanie: 'pekniecie', skrecanie: 'pekniecie', utrataRownowagi: 'pekniecie',
};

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
  const koniec = zdarzenia.at(-1)!;
  const wczesniejsze = zdarzenia.slice(0, -1).filter((z, i) => z.mnoznik < 0.995 * mnoznikGraniczny && zdarzenia.findIndex((q) => RODZAJ[q.rodzaj] === RODZAJ[z.rodzaj]) === i);
  return [...wczesniejsze, koniec].map((z) => ({ rodzaj: RODZAJ[z.rodzaj], nazwa: nazwa(z), mnoznik: z.mnoznik, ugiecie: kroki[z.krok]!.ugiecieMax }));
}

/** Co się stało ostatnio, zanim belka pękła. */
export const opisPrzed = ({ zdarzenia }: Proba, mnoznik: number): string =>
  zdarzenia.slice(0, -1).findLast((z) => z.mnoznik <= mnoznik)?.opis ?? 'Belka jest cała, bez rys.';

/** Wartość wzdłuż próby przy dowolnym mnożniku, liniowo między krokami. */
export function przyMnozniku({ kroki }: Proba, mnoznik: number, wartosc: (krok: Proba['kroki'][number]) => number): number {
  const b = Math.max(kroki.findIndex((k) => k.mnoznik >= mnoznik), 0) || (mnoznik <= 0 ? 0 : kroki.length - 1);
  if (b === 0) return wartosc(kroki[0]!);
  const [p, q] = [kroki[b - 1]!, kroki[b]!];
  const u = Math.min(Math.max((mnoznik - p.mnoznik) / Math.max(q.mnoznik - p.mnoznik, 1e-12), 0), 1);
  return wartosc(p) + (wartosc(q) - wartosc(p)) * u;
}
