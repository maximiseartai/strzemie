import type { Naroze, Plyta, PodporaPlyty, Powierzchnia, Punkt } from './schemat.ts';

const NAJWIEKSZE_ZALAMANIE = (46 * Math.PI) / 180;

const NAJMNIEJ_KRAWEDZI = 4;

const PODOBNE = 1.3;

export interface Luk {
  krawedzie: string[];
  promien: number;
  caly: boolean;
}

export type PodporaNaLuku = Extract<PodporaPlyty, { rodzaj: 'krawedz' }> & { readonly ugiecie: 'zablokowany' };

interface Zalamanie {
  skret: number;
  promien: number;
}

const odleglosc = (a: Punkt, b: Punkt): number => Math.hypot(b.x - a.x, b.y - a.y);

const podobne = (a: number, b: number, ile: number): boolean => Math.max(a, b) <= ile * Math.min(a, b);

function zalamanie(a: Punkt, b: Punkt, c: Punkt): Zalamanie | null {
  const wektorowy = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const skret = Math.atan2(wektorowy, (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y));
  const naLuku = Math.abs(skret) > 1e-3 && Math.abs(skret) <= NAJWIEKSZE_ZALAMANIE && podobne(odleglosc(a, b), odleglosc(b, c), 2);

  return naLuku ? { skret, promien: (odleglosc(a, b) * odleglosc(b, c) * odleglosc(a, c)) / (2 * Math.abs(wektorowy)) } : null;
}

function lukiWPetli(naroza: readonly Naroze[]): Luk[] {
  const n = naroza.length;
  const zalamania = naroza.map((b, i) => zalamanie(naroza[(i + n - 1) % n]!, b, naroza[(i + 1) % n]!));

  const dalej = (i: number): boolean => {
    const [ten, nastepny] = [zalamania[i % n], zalamania[(i + 1) % n]];

    return Boolean(ten && nastepny && ten.skret * nastepny.skret > 0 && podobne(ten.promien, nastepny.promien, PODOBNE));
  };

  const lukZ = (pierwsze: number, ile: number): Luk => {
    const promienie = Array.from({ length: ile }, (_, k) => zalamania[(pierwsze + k) % n]!.promien);

    return {
      krawedzie: Array.from({ length: Math.min(ile + 1, n) }, (_, k) => naroza[(pierwsze + n - 1 + k) % n]!.id),
      promien: promienie.reduce((s, r) => s + r, 0) / ile,
      caly: ile === n,
    };
  };

  if (naroza.every((_, i) => dalej(i))) return [lukZ(0, n)];

  const luki: Luk[] = [];

  naroza.forEach((_, i) => {
    if (!zalamania[i] || dalej(i + n - 1)) return;

    let ile = 1;

    while (ile < n && dalej(i + ile - 1)) ile++;

    if (ile + 1 >= NAJMNIEJ_KRAWEDZI) luki.push(lukZ(i, ile));
  });

  return luki;
}

export const lukiKsztaltu = ({ obrys, otwory }: Pick<Powierzchnia, 'obrys' | 'otwory'>): Luk[] =>
  [obrys, ...otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? [o.naroza] : []))].flatMap(lukiWPetli);

const obracaSie = (v: PodporaPlyty): v is PodporaNaLuku => v.rodzaj === 'krawedz' && v.ugiecie === 'zablokowany' && v.obrot !== 'zablokowany';

export const trzymaSrednio = (v: PodporaPlyty): v is PodporaNaLuku & { readonly luk: true } => obracaSie(v) && v.luk === true;

export function podporyNaLukach(p: Plyta): { luk: Luk; podpory: PodporaNaLuku[] }[] {
  return lukiKsztaltu(p).flatMap((luk) => {
    const podpory = p.podpory.filter(obracaSie).filter((v) => luk.krawedzie.includes(v.krawedz));

    return podpory.length >= NAJMNIEJ_KRAWEDZI ? [{ luk, podpory }] : [];
  });
}

export const momentWSrodkuKola = (promien: number, poisson: number): number => ((3 + poisson) * promien ** 2) / 16;
