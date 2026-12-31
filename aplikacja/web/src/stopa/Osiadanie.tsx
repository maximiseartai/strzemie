import type { OsiadanieStopy } from '@strzemie/silnik';

import { zJednostka } from '../format.ts';

import { metry } from './opis.ts';
import type { Uklad2D } from './Profil.tsx';
import css from './profil.module.css';
import { n, sciezka, type Px } from './skala.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const CZESC_PIERWOTNEGO = 0.2;

export function Osiadanie({ wynik, D, polowa, uklad: { X, Y } }: { wynik: OsiadanieStopy; D: number; polowa: number; uklad: Uklad2D }) {
  const { warstewki, nacisk, pierwotneWSpodzie, zasieg, s, granica } = wynik;
  const naSpodzie = Math.max(0, nacisk - pierwotneWSpodzie);
  const ostatnia = wymagane(warstewki.at(-1), 'warstewka');
  const skala = polowa / Math.max(naSpodzie, ostatnia.pierwotne, 1);
  const [os, koniec] = [X(0), Y(D + zasieg)];
  const srodek = ({ od, dokad }: (typeof warstewki)[number]): number => Y((od + dokad) / 2);
  const dodatkowe: Px[] = [[os + naSpodzie * skala, Y(D)], ...warstewki.map((w): Px => [os + w.dodatkowe * skala, srodek(w)]), [os + ostatnia.dodatkowe * skala, koniec]];
  const pierwotne: Px[] = [[pierwotneWSpodzie, Y(D)], ...warstewki.map((w): Px => [w.pierwotne, srodek(w)]), [ostatnia.pierwotne, koniec]];
  const wLewo = pierwotne.map(([v, y]): Px => [os - v * skala, y]);
  const prog = pierwotne.map(([v, y]): Px => [os + CZESC_PIERWOTNEGO * v * skala, y]);

  return (
    <g data-osiadanie="">
      <path className={css.pierwotne} d={sciezka([[os, Y(D)], ...wLewo, [os, koniec]])} />
      <path className={css.dodatkowe} d={sciezka([[os, Y(D)], ...dodatkowe, [os, koniec]])} />
      <path className={css.prog} d={sciezka(prog, false)} />
      <path className={css.plaszczyzna} d={`M${n(os - polowa)} ${n(koniec)}H${n(os + polowa)}`} />
      <text className={css.cechy} x={n(os) - 6} y={n(Y(D)) + 15} textAnchor="end">{zJednostka(pierwotneWSpodzie, 'nacisk')}</text>
      <text className={css.wykorzystanie} x={n(os) + 6} y={n(Y(D)) + 15}>{zJednostka(naSpodzie, 'nacisk')}</text>
      <text className={css.cechy} x={n(os) - 6} y={n(koniec) - 6} textAnchor="end">{zJednostka(ostatnia.pierwotne, 'nacisk')}</text>
      <text className={css.wykorzystanie} data-zle={s > granica || undefined} x={n(os)} y={n(koniec) + 17} textAnchor="middle">{`s = ${zJednostka(s, 'ugiecie')}, do ${metry(D + zasieg)}\u202Fm`}</text>
    </g>
  );
}
