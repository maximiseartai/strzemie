import type { Obciazenie, Parametry } from '../schemat.ts';
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import type { Krok } from '../wyniki.ts';
import { tex, texKrotko as t } from './wspolne.ts';

export interface ObciazenieWstepne {
  readonly g: number;
  readonly q: number;
  readonly l: number;
}

export interface MomentWstepny {
  readonly MEd: number;
  readonly kroki: readonly KrokZeZrodlem[];
}

const NIEZNANY_CIEZAR = 1.1;

const BELKA_ZESPOLONA = 0.8;

const Z_ZAJEC = 'zasada z zajęć';

export function momentWstepny({ g, q, l }: ObciazenieWstepne, { gammaGsup, gammaQ }: Pick<Parametry, 'gammaGsup' | 'gammaQ'>): MomentWstepny {
  const qEd = gammaGsup * g + gammaQ * q;
  const MEd = (BELKA_ZESPOLONA * NIEZNANY_CIEZAR * qEd * l ** 2) / 8;

  return {
    MEd,
    kroki: wgNormy<Krok>('EC2-1-1:2008', [
      {
        symbol: 'q_{Ed}', nazwa: 'Obciążenie bez ciężaru belki', opis: 'Wszystkie zmienne naraz, z pełną wartością. Na dokładne kombinacje jest jeszcze za wcześnie.', punkt: Z_ZAJEC, jednostka: 'kN/m', wynik: qEd,
        wzor: String.raw`q_{Ed} = \gamma_G \cdot g_k + \gamma_Q \cdot q_k`, podstawienie: String.raw`${t(gammaGsup)} \cdot ${tex(g, 2)} + ${t(gammaQ)} \cdot ${tex(q, 2)}`,
      },
      {
        symbol: 'M_{Ed}', nazwa: 'Moment wstępny', opis: 'Ciężaru belki jeszcze nie znamy, więc obciążenie jest większe o 10%. Końce trzyma reszta konstrukcji, więc moment to 0,8 momentu belki swobodnej.', punkt: Z_ZAJEC, jednostka: 'kNm', wynik: MEd,
        wzor: String.raw`M_{Ed} = 0{,}8 \cdot \frac{1{,}1 \cdot q_{Ed} \cdot l^2}{8}`, podstawienie: String.raw`0{,}8 \cdot \frac{1{,}1 \cdot ${tex(qEd, 2)} \cdot ${tex(l, 2)}^2}{8}`,
      },
    ]),
  };
}

const STACJI = 200;

function momentOdSily(P: number, a: number, L: number, x: number): number {
  return x <= a ? (P * (L - a) * x) / L : (P * a * (L - x)) / L;
}

export function zastepczeRownomierne(obciazenia: readonly Obciazenie[], L: number): number {
  const x = Array.from({ length: STACJI + 1 }, (_, i) => (i * L) / STACJI);

  const moment = (gdzie: number): number => obciazenia.reduce((suma, o) => {
    if (o.rodzaj === 'sila') return suma + momentOdSily(o.P, o.x, L, gdzie);

    if (o.rodzaj !== 'liniowe') return suma;
    const krok = (o.x2 - o.x1) / STACJI;

    return suma + Array.from({ length: STACJI }, (_, i) => (i + 0.5) / STACJI).reduce((s, u) => s + momentOdSily((o.q1 + (o.q2 - o.q1) * u) * krok, o.x1 + (o.x2 - o.x1) * u, L, gdzie), 0);
  }, 0);

  return (8 * Math.max(0, ...x.map(moment))) / L ** 2;
}
