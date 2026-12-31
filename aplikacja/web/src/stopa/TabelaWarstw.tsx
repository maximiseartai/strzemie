import type { WynikStopy } from '@strzemie/silnik';

import { wykorzystanie, zapis } from '../format.ts';

import css from './osiadanie.module.css';

const KOLUMNY = [
  { nazwa: 'Strop', jednostka: 'm' }, { nazwa: 'h', jednostka: 'm' }, { nazwa: 'Warstwa' }, { nazwa: 'b', jednostka: 'm' }, { nazwa: 'B', indeks: 'z', jednostka: 'm' }, { nazwa: 'V', indeks: 'd', jednostka: 'kN' }, { nazwa: 'R', indeks: 'd', jednostka: 'kN' }, { nazwa: 'Wykorzystanie' },
] satisfies readonly { nazwa: string; indeks?: string; jednostka?: string }[];

export function TabelaWarstw({ wynik: { grunt } }: { wynik: WynikStopy }) {
  return (
    <div className={css.przewijana} tabIndex={0} role="region" aria-label="Zestawienie warstw">
      <table className={css.tabela}>
        <thead>
          <tr>{KOLUMNY.map(({ nazwa, indeks = '', jednostka = '' }) => <th key={nazwa + indeks} scope="col">{nazwa}{indeks === '' ? null : <sub>{indeks}</sub>}<span>{jednostka}</span></th>)}</tr>
        </thead>
        <tbody>
          {grunt.warstwy.map(({ warstwa, nazwa, zastepczy: { strop, h, poszerzenie, rzut }, Vd, Rd, wytezenie }) => (
            <tr key={warstwa} data-zle={wytezenie > 1 || undefined}>
              <td>{zapis(strop, 2)}</td><td>{zapis(h, 2)}</td><td>{nazwa}</td><td>{zapis(poszerzenie.B, 2)}</td><td>{zapis(rzut.B, 2)}</td><td>{zapis(Vd, 1)}</td><td>{zapis(Rd, 1)}</td><td>{wykorzystanie(wytezenie)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
