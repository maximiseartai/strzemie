import type { PolowyPlyty } from '@strzemie/silnik';
import type { Element, Teczka } from './schemat.ts';

const podporyElementu = (e: Element | undefined): readonly { readonly id: string; readonly x: number }[] => (e?.rodzaj === 'plyta' ? e.plyta.belka.podpory : e?.rodzaj === 'belka' ? e.projekt.belka.podpory : []).toSorted((a, b) => a.x - b.x);

const najmniejsza = (dlugosci: readonly number[]): number | null => (dlugosci.length > 0 ? Math.min(...dlugosci) : null);

export function polowyPlyty({ elementy, polaczenia }: Teczka, id: string, nr = 0): PolowyPlyty | null {
  const e = elementy.find((q) => q.id === id);

  if (e?.rodzaj !== 'belka' || e.projekt.przekroj.ksztalt !== 'teowy') return null;
  const { bw } = e.projekt.przekroj;

  const przesla = polaczenia.filter((p) => p.do.element === id && (p.do.nr ?? 0) === nr).map((p) => {
    const podpory = podporyElementu(elementy.find((q) => q.id === p.z.element));
    const i = podpory.findIndex((s) => s.id === p.z.podpora);
    const [przed, tu, za] = [podpory[i - 1], podpory[i], podpory[i + 1]];

    return { lewe: tu && przed ? tu.x - przed.x : null, prawe: tu && za ? za.x - tu.x : null };
  });

  const [lewe, prawe] = [najmniejsza(przesla.flatMap((q) => (q.lewe === null ? [] : [q.lewe]))), najmniejsza(przesla.flatMap((q) => (q.prawe === null ? [] : [q.prawe])))];
  const polowa = (l: number | null): number => (l === null ? 0 : Math.max(0, (l * 1000 - bw) / 2));

  return lewe === null && prawe === null ? null : { lewa: polowa(lewe), prawa: polowa(prawe) };
}
