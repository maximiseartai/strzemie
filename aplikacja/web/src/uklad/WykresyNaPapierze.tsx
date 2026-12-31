import type { Uklad } from '@strzemie/uklady';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { SZER_TRESCI } from '../notka/skala.ts';
import { RysunekRamy } from '../opis/rama/Rysunek.tsx';
import type { Pokaz } from './stan.ts';
import type { Obliczona } from './wynik.ts';

const WYKRESY = [
  { wielkosc: 'M', nazwa: 'Moment zginający', jednostka: 'kNm', rzednaPx: 46 }, { wielkosc: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN', rzednaPx: 32 }, { wielkosc: 'N', nazwa: 'Siła podłużna', jednostka: 'kN', rzednaPx: 26 },
] as const;

const NAJWYZEJ_PX = 400;

const zMalej = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

function tytulWykresu({ nazwa, jednostka }: (typeof WYKRESY)[number], { przypadki }: Uklad, w: Obliczona, co: Pokaz): string {
  if (w.obwiednia) return `Obwiednia: ${zMalej(nazwa)}, ${jednostka}`;
  const schemat = co === 'obwiednia' || co === 'razem' ? undefined : przypadki.find((p) => p.id === co.schemat)?.nazwa;

  return [nazwa, jednostka, ...(schemat ? [schemat] : [])].join(', ');
}

export function WykresyNaPapierze({ u, w, co }: { u: Uklad; w: Obliczona; co: Pokaz }) {
  const widoczne = jestKratownica(u) ? WYKRESY.slice(-1) : WYKRESY;

  return widoczne.map((q) => <RysunekRamy key={q.wielkosc} u={u} warstwa={{ co: 'wykres', wielkosc: q.wielkosc, w, rzednaPx: q.rzednaPx, liczby: 'wszystkie' }} szer={SZER_TRESCI} najwyzej={NAJWYZEJ_PX} opis={tytulWykresu(q, u, w, co)} />);
}
