/** Jeden przedział tak, jak oddaje się go na kartce: zakres, wzory i wartości na brzegach. Ten sam dla belki i dla pręta ramy. */
import type { ReactNode } from 'react';
import { Pojecie } from './Pojecie.tsx';
import { Wzor } from './Wzor.tsx';
import css from './studia.module.css';

export interface KolumnaSil { litera: string; jednostka: string; tytul: string; opis: string }
export interface WierszSil { x: number; tekst: string; wartosci: readonly string[]; ekstremum: boolean }

/** @param kolumny pierwsza to położenie x, następne to siły */
export function PrzedzialSil({ zakres, wzory, kolumny, wiersze }: { zakres: ReactNode; wzory: readonly string[]; kolumny: readonly KolumnaSil[]; wiersze: readonly WierszSil[] }) {
  return (
    <li className={css.przedzial}>
      <h4>{zakres}</h4>
      <div className={css.wzory}>{wzory.map((tex) => <Wzor key={tex} tex={tex} />)}</div>
      <table className={css.wartosci} data-kolumny={kolumny.length}>
        <thead><tr>{kolumny.map((k) => <th key={k.litera} scope="col"><Pojecie tytul={k.tytul} tresc={k.opis}>{k.litera}</Pojecie> <span>{k.jednostka}</span></th>)}</tr></thead>
        <tbody>
          {wiersze.map((w) => (
            <tr key={w.x} data-ekstremum={w.ekstremum || undefined}>
              <th scope="row">{w.tekst}{w.ekstremum ? <span className="tylko-czytnik">, ekstremum momentu</span> : null}</th>
              {w.wartosci.map((v, i) => <td key={kolumny[i + 1]!.litera}>{v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </li>
  );
}
