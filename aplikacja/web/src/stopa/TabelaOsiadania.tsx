import type { OsiadanieStopy, WarstwaPodloza, Warstewka } from '@strzemie/silnik';

import { zapis } from '../format.ts';

import css from './osiadanie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface KolumnaOsiadania {
  readonly nazwa: string;
  readonly indeks?: string;
  readonly jednostka?: string;
}

const Z_PELZANIEM: KolumnaOsiadania = { nazwa: 's', indeks: 'c', jednostka: 'mm' };

const KOLUMNY: readonly KolumnaOsiadania[] = [
  { nazwa: 'Od', jednostka: 'm' }, { nazwa: 'Do', jednostka: 'm' }, { nazwa: 'Warstwa' }, { nazwa: 'σ′', indeks: 'zγ', jednostka: 'kPa' }, { nazwa: 'η' }, { nazwa: 'σ', indeks: 'zd', jednostka: 'kPa' }, { nazwa: 'σ', indeks: 'zs', jednostka: 'kPa' },
  { nazwa: 'M₀', jednostka: 'MPa' }, { nazwa: 'M', jednostka: 'MPa' }, { nazwa: 's', jednostka: 'mm' },
];

export const kolumnyOsiadania = ({ pelzanie }: Pick<OsiadanieStopy, 'pelzanie'>): readonly KolumnaOsiadania[] => (pelzanie > 0 ? [...KOLUMNY.slice(0, -1), Z_PELZANIEM, ...KOLUMNY.slice(-1)] : KOLUMNY);

export function komorkiWarstewki({ od, dokad, warstwa, pierwotne, eta, dodatkowe, wtorne, pelzanie, s }: Warstewka, warstwy: readonly WarstwaPodloza[], wynik: Pick<OsiadanieStopy, 'pelzanie'>): string[] {
  const { nazwa, M0 = 0, M = M0 } = wymagane(warstwy[warstwa], 'warstwa');

  return [zapis(od, 2), zapis(dokad, 2), nazwa, zapis(pierwotne, 1), zapis(eta, 3), zapis(dodatkowe, 1), zapis(wtorne, 1), zapis(M0, 0), zapis(M, 0), ...(wynik.pelzanie > 0 ? [zapis(pelzanie, 2)] : []), zapis(s, 2)];
}

export function TabelaOsiadania({ wynik, warstwy }: { wynik: OsiadanieStopy; warstwy: readonly WarstwaPodloza[] }) {
  const { warstewki, s } = wynik;

  const kolumny = kolumnyOsiadania(wynik);

  return (
    <div className={css.przewijana} tabIndex={0} role="region" aria-label="Warstewki">
      <table className={css.tabela}>
        <thead>
          <tr>{kolumny.map(({ nazwa, indeks = '', jednostka = '' }) => <th key={nazwa + indeks} scope="col">{nazwa}{indeks === '' ? null : <sub>{indeks}</sub>}<span>{jednostka}</span></th>)}</tr>
        </thead>
        <tbody>
          {warstewki.map((w) => <tr key={w.od}>{komorkiWarstewki(w, warstwy, wynik).map((v, i) => <td key={i}>{v}</td>)}</tr>)}
        </tbody>
        <tfoot>
          <tr><th scope="row" colSpan={kolumny.length - 1}>Razem</th><td>{zapis(s, 2)}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}
