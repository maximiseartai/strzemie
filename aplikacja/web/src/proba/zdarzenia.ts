/** Co wydarzyło się w próbie, krótko i po kolei. */
import type { Proba, RodzajZdarzenia, ZdarzenieProby } from '@strzemie/silnik';

const NAZWA: Record<RodzajZdarzenia, string> = {
  zarysowanie: 'Pierwsza rysa', rysaUkosna: 'Rysa ukośna', uplastycznienie: 'Dolne pręty płyną', uplastycznienieGora: 'Górne pręty płyną',
  uplastycznienieStrzemion: 'Strzemiona płyną', zmiazdzenie: 'Pęka', zerwaniePreta: 'Pęka', scinanie: 'Pęka', skrecanie: 'Pęka', utrataRownowagi: 'Pęka',
};

export interface Zdarzenie extends ZdarzenieProby {
  nazwa: string;
  /** Największe ugięcie w tej chwili, mm. */
  ugiecie: number;
}

/** Każdy rodzaj raz, bo druga rysa po drugiej stronie belki niczego nie zmienia. To, co dzieje się w chwili zniszczenia, zastępuje samo zniszczenie. */
export function zdarzeniaProby({ zdarzenia, kroki, mnoznikGraniczny }: Proba): Zdarzenie[] {
  const koniec = zdarzenia.at(-1)!;
  const wczesniejsze = zdarzenia.slice(0, -1).filter((z, i) => z.mnoznik < 0.995 * mnoznikGraniczny && zdarzenia.findIndex((q) => q.rodzaj === z.rodzaj) === i);
  return [...wczesniejsze, koniec].map((z) => ({ ...z, nazwa: NAZWA[z.rodzaj], ugiecie: kroki[z.krok]!.ugiecieMax }));
}

/** Wartość wzdłuż próby przy dowolnym mnożniku, liniowo między krokami. */
export function przyMnozniku({ kroki }: Proba, mnoznik: number, wartosc: (krok: Proba['kroki'][number]) => number): number {
  const b = Math.max(kroki.findIndex((k) => k.mnoznik >= mnoznik), 0) || (mnoznik <= 0 ? 0 : kroki.length - 1);
  if (b === 0) return wartosc(kroki[0]!);
  const [p, q] = [kroki[b - 1]!, kroki[b]!];
  const u = Math.min(Math.max((mnoznik - p.mnoznik) / Math.max(q.mnoznik - p.mnoznik, 1e-12), 0), 1);
  return wartosc(p) + (wartosc(q) - wartosc(p)) * u;
}
