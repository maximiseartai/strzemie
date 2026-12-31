import { GRUNTY, type RodzajGruntu } from '@strzemie/silnik';

import css from './profil.module.css';
import { klucze } from '@strzemie/silnik/krotki';

type Grupa = (typeof GRUNTY)[RodzajGruntu]['grupa'];

const BOK = 12;

const DESENIE: Readonly<Record<Grupa, string>> = {
  zwirowy: 'M3 3m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M9 9m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0',
  piaszczysty: 'M2 3h1M8 3h1M5 9h1M11 9h1',
  pylasty: 'M1 3h5M7 9h5',
  gliniasty: 'M-1 13L13 -1M-1 1L1 -1M11 13L13 11',
  ilasty: 'M0 3h12M0 9h12',
  nasyp: 'M2 2l3 3M5 2l-3 3M8 8l3 3M11 8l-3 3',
  organiczny: 'M1 5q2 -3 4 0q2 3 4 0M4 11q2 -3 4 0',
};

const GRUPY = klucze(DESENIE);

export const idDesenia = (przedrostek: string, rodzaj: RodzajGruntu | null): string => `${przedrostek}-${rodzaj === null ? 'piaszczysty' : GRUNTY[rodzaj].grupa}`;

export function Desenie({ przedrostek }: { przedrostek: string }) {
  return (
    <defs>
      {GRUPY.map((grupa) => (
        <pattern key={grupa} id={`${przedrostek}-${grupa}`} width={BOK} height={BOK} patternUnits="userSpaceOnUse">
          <path className={css.desen} d={DESENIE[grupa]} />
        </pattern>
      ))}
    </defs>
  );
}

export function Probka({ rodzaj }: { rodzaj: RodzajGruntu }) {
  return (
    <svg className={css.probka} viewBox="0 0 24 24" aria-hidden>
      <path className={css.desen} d={DESENIE[GRUNTY[rodzaj].grupa]} transform="scale(2)" />
    </svg>
  );
}
