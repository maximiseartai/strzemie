/** Umowa znaków na rysunkach: każdy pokazuje, jak wygląda wartość dodatnia. */
import type { ReactNode } from 'react';
import { Symbol } from '../obliczenia/Tekst.tsx';
import { Kawalki } from './Strony.tsx';
import css from './notka.module.css';

const strzalka = (x: number, od: number, doo: number): string => {
  const k = Math.sign(od - doo) * 5;
  return `M${x} ${od}V${doo}M${x - 3.5} ${doo + k}L${x} ${doo}L${x + 3.5} ${doo + k}`;
};

const ZNAKI: readonly { nazwa: string; opis: string; rysunek: ReactNode }[] = [
  {
    nazwa: 'Obciążenie i ugięcie',
    opis: 'Dodatnie w dół. Reakcja podpory jest dodatnia w górę.',
    rysunek: (
      <>
        <path className={css.znakTlo} d="M20 24h100v10h-100Z" />
        <path className={css.znakUgiecie} d="M20 29Q70 63 120 29" />
        <path d={strzalka(70, 2, 22)} />
        <path d="M20 34l5 8h-10ZM120 34l5 8h-10Z" />
      </>
    ),
  },
  {
    nazwa: 'Moment zginający M',
    opis: 'Dodatni rozciąga dół belki. Wykres leży po stronie rozciąganej. Naprężenie dodatnie to rozciąganie.',
    rysunek: (
      <>
        <path className={css.znakTlo} d="M38 16Q70 26 102 16V32Q70 42 38 32Z" />
        <path className={css.znakRozciaganie} d="M38 32Q70 42 102 32" />
        <path d="M30 38A15 15 0 0 1 30 10M30 10l-6 0M30 10l-3 5" />
        <path d="M110 38A15 15 0 0 0 110 10M110 10l6 0M110 10l3 5" />
      </>
    ),
  },
  {
    nazwa: 'Siła poprzeczna V',
    opis: 'Dodatnia, gdy lewa część belki jest pchana w górę, a prawa w dół.',
    rysunek: (
      <>
        <path className={css.znakTlo} d="M40 14h60v20h-60Z" />
        <path d={strzalka(30, 40, 8)} />
        <path d={strzalka(110, 8, 40)} />
      </>
    ),
  },
  {
    nazwa: 'Moment skręcający T',
    opis: 'Ma znak siły V, gdy obciążenie leży po dodatniej stronie osi.',
    rysunek: (
      <>
        <path className={css.znakTlo} d="M48 12h44v26h-44Z" />
        <path className={css.znakOs} d="M70 4v42" />
        <path d={strzalka(104, 4, 26)} />
        <path className={css.znakOs} d="M70 45h34" />
        <text x="95" y="42">e</text>
        <path d="M60 25A10 10 0 1 1 70 35M75 31L70 35L75 39" />
      </>
    ),
  },
];

/** Drugi kierunek ma te same zasady co pion, tylko widziane z góry. */
const W_BOK: typeof ZNAKI = [
  {
    nazwa: 'Kierunek w bok, widok z góry', opis: 'Obciążenie, ugięcie i moment są dodatnie ku patrzącemu na belkę z boku. W pionie stoją litery M_y i V_z, w bok M_z i V_y.',
    rysunek: (
      <>
        <path className={css.znakTlo} d="M20 20h100v12h-100Z" />
        <path className={css.znakUgiecie} d="M20 26Q70 56 120 26" />
        <path d={strzalka(70, 0, 18)} />
      </>
    ),
  },
];
const PODLUZNA: typeof ZNAKI = [
  {
    nazwa: 'Siła podłużna N', opis: 'Dodatnia, gdy rozciąga belkę.',
    rysunek: (
      <>
        <path className={css.znakTlo} d="M40 14h60v20h-60Z" />
        <path d="M36 24H12M17 20.5L12 24L17 27.5M104 24H128M123 20.5L128 24L123 27.5" />
      </>
    ),
  },
];

export function Znaki({ wBok, podluzna }: { wBok: boolean; podluzna: boolean }) {
  return (
    <Kawalki>
      <ul className={css.znaki}>
        {[...ZNAKI, ...(wBok ? W_BOK : []), ...(podluzna ? PODLUZNA : [])].map((z) => (
          <li key={z.nazwa}>
            <svg width={140} height={48} aria-hidden>{z.rysunek}</svg>
            <strong>{z.nazwa}</strong>
            <span><Symbol>{z.opis}</Symbol></span>
          </li>
        ))}
      </ul>
    </Kawalki>
  );
}
