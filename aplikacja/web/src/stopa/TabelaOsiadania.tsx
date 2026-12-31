import type { OsiadanieStopy, WarstwaPodloza } from '@strzemie/silnik';

import { zapis } from '../format.ts';

import css from './osiadanie.module.css';

const KOLUMNY = [
  { nazwa: 'Od', jednostka: 'm' }, { nazwa: 'Do', jednostka: 'm' }, { nazwa: 'Warstwa' }, { nazwa: 'σ′', indeks: 'zγ', jednostka: 'kPa' }, { nazwa: 'η' }, { nazwa: 'σ', indeks: 'zd', jednostka: 'kPa' }, { nazwa: 'σ', indeks: 'zs', jednostka: 'kPa' },
  { nazwa: 'M₀', jednostka: 'MPa' }, { nazwa: 'M', jednostka: 'MPa' }, { nazwa: 's', jednostka: 'mm' },
] satisfies readonly { nazwa: string; indeks?: string; jednostka?: string }[];

export function TabelaOsiadania({ wynik: { warstewki, s }, warstwy }: { wynik: OsiadanieStopy; warstwy: readonly WarstwaPodloza[] }) {
  return (
    <div className={css.przewijana} tabIndex={0} role="region" aria-label="Warstewki">
      <table className={css.tabela}>
        <thead>
          <tr>{KOLUMNY.map(({ nazwa, indeks = '', jednostka = '' }) => <th key={nazwa + indeks} scope="col">{nazwa}{indeks === '' ? null : <sub>{indeks}</sub>}<span>{jednostka}</span></th>)}</tr>
        </thead>
        <tbody>
          {warstewki.map((w) => {
            const { nazwa, M0 = 0, M = M0 } = warstwy[w.warstwa]!;

            return (
              <tr key={w.od}>
                <td>{zapis(w.od, 2)}</td><td>{zapis(w.dokad, 2)}</td><td>{nazwa}</td><td>{zapis(w.pierwotne, 1)}</td><td>{zapis(w.eta, 3)}</td><td>{zapis(w.dodatkowe, 1)}</td><td>{zapis(w.wtorne, 1)}</td><td>{zapis(M0, 0)}</td><td>{zapis(M, 0)}</td><td>{zapis(w.s, 2)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr><th scope="row" colSpan={9}>Razem</th><td>{zapis(s, 2)}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}
