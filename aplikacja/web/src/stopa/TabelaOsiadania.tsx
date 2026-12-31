import type { OsiadanieStopy, WarstwaPodloza, Warstewka } from '@strzemie/silnik';

import { zapis } from '../format.ts';

import css from './osiadanie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface KolumnaOsiadania {
  readonly nazwa: string;
  readonly indeks?: string;
  readonly jednostka?: string;
}

export const KOLUMNY_OSIADANIA: readonly KolumnaOsiadania[] = [
  { nazwa: 'Od', jednostka: 'm' }, { nazwa: 'Do', jednostka: 'm' }, { nazwa: 'Warstwa' }, { nazwa: 'σ′', indeks: 'zγ', jednostka: 'kPa' }, { nazwa: 'η' }, { nazwa: 'σ', indeks: 'zd', jednostka: 'kPa' }, { nazwa: 'σ', indeks: 'zs', jednostka: 'kPa' },
  { nazwa: 'M₀', jednostka: 'MPa' }, { nazwa: 'M', jednostka: 'MPa' }, { nazwa: 's', jednostka: 'mm' },
];

export function komorkiWarstewki({ od, dokad, warstwa, pierwotne, eta, dodatkowe, wtorne, s }: Warstewka, warstwy: readonly WarstwaPodloza[]): string[] {
  const { nazwa, M0 = 0, M = M0 } = wymagane(warstwy[warstwa], 'warstwa');

  return [zapis(od, 2), zapis(dokad, 2), nazwa, zapis(pierwotne, 1), zapis(eta, 3), zapis(dodatkowe, 1), zapis(wtorne, 1), zapis(M0, 0), zapis(M, 0), zapis(s, 2)];
}

export function TabelaOsiadania({ wynik: { warstewki, s }, warstwy }: { wynik: OsiadanieStopy; warstwy: readonly WarstwaPodloza[] }) {
  return (
    <div className={css.przewijana} tabIndex={0} role="region" aria-label="Warstewki">
      <table className={css.tabela}>
        <thead>
          <tr>{KOLUMNY_OSIADANIA.map(({ nazwa, indeks = '', jednostka = '' }) => <th key={nazwa + indeks} scope="col">{nazwa}{indeks === '' ? null : <sub>{indeks}</sub>}<span>{jednostka}</span></th>)}</tr>
        </thead>
        <tbody>
          {warstewki.map((w) => <tr key={w.od}>{komorkiWarstewki(w, warstwy).map((v, i) => <td key={i}>{v}</td>)}</tr>)}
        </tbody>
        <tfoot>
          <tr><th scope="row" colSpan={9}>Razem</th><td>{zapis(s, 2)}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}
