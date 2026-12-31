import { GRUNTY, nazwaStanu, podlozeStopy, type ProfilGruntu } from '@strzemie/silnik';

import { zapis } from '../format.ts';

import css from './osiadanie.module.css';
import { zasiegWarstwy } from './profil.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const KOLUMNY = [
  { nazwa: 'Zasięg' }, { nazwa: 'I' }, { nazwa: 'Warstwa' }, { nazwa: 'γ', jednostka: 'kN/m³' }, { nazwa: 'γ′', jednostka: 'kN/m³' }, { nazwa: 'φ′', jednostka: '°' }, { nazwa: 'c′', jednostka: 'kPa' }, { nazwa: 'M₀', jednostka: 'MPa' }, { nazwa: 'M', jednostka: 'MPa' },
] satisfies readonly { nazwa: string; jednostka?: string }[];

const albo = (v: number | undefined, miejsca: number): string => (v === undefined ? '' : zapis(v, miejsca));

export function TabelaParametrow({ profil }: { profil: ProfilGruntu }) {
  const { warstwy } = wymagane(podlozeStopy({ grunt: profil, stopa: { glebokosc: 0 } }), 'podłoże stopy');

  return (
    <div className={css.przewijana} tabIndex={0} role="region" aria-label="Parametry gruntu">
      <table className={css.tabela}>
        <thead>
          <tr>{KOLUMNY.map(({ nazwa, jednostka = '' }) => <th key={nazwa} scope="col">{nazwa}<span>{jednostka}</span></th>)}</tr>
        </thead>
        <tbody>
          {profil.warstwy.map((w, nr) => {
            const stan = nazwaStanu(w);

            return (
              <tr key={w.strop}>
                <td>{zasiegWarstwy(profil, nr)}</td><td>{albo(w.stan, 2)}</td><td>{GRUNTY[w.rodzaj].nazwa}{stan === null ? '' : `, ${stan}`}</td><td>{zapis(w.ciezar, 1)}</td><td>{zapis(wymagane(warstwy[nr], 'warstwa').ciezarPodWoda, 1)}</td><td>{zapis(w.fi, 1)}</td><td>{zapis(w.c, 1)}</td><td>{albo(w.M0, 1)}</td><td>{albo(w.M ?? w.M0, 1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
