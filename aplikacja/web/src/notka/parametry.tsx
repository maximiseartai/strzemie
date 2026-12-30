/** Współczynniki obliczeniowe słowami. Typ pilnuje, żeby każdy współczynnik projektu trafił do notki. */
import type { ReactNode } from 'react';
import type { Parametry } from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';

interface Opis {
  symbol: ReactNode;
  nazwa: string;
  punkt: string;
}

export const PARAMETRY: Record<keyof Parametry, Opis> = {
  gammaC: { symbol: <>γ<sub>C</sub></>, nazwa: 'Współczynnik betonu', punkt: 'EC2 2.4.2.4' },
  gammaS: { symbol: <>γ<sub>S</sub></>, nazwa: 'Współczynnik stali', punkt: 'EC2 2.4.2.4' },
  alfaCC: { symbol: <>α<sub>cc</sub></>, nazwa: 'Długotrwała wytrzymałość na ściskanie', punkt: 'EC2 3.1.6(1)' },
  alfaCT: { symbol: <>α<sub>ct</sub></>, nazwa: 'Długotrwała wytrzymałość na rozciąganie', punkt: 'EC2 3.1.6(2)' },
  cotThetaMin: { symbol: 'cot θ', nazwa: 'Najmniejszy kąt krzyżulców', punkt: 'EC2 6.2.3(2)' },
  cotThetaMax: { symbol: 'cot θ', nazwa: 'Największy kąt krzyżulców', punkt: 'EC2 6.2.3(2)' },
  cotTheta: { symbol: 'cot θ', nazwa: 'Kąt krzyżulców przyjęty do obliczeń', punkt: 'EC2 6.2.3(2)' },
  kombinacja: { symbol: '', nazwa: 'Wzór kombinacji obliczeniowej', punkt: 'EC0 6.4.3.2' },
  gammaGsup: { symbol: <>γ<sub>G,sup</sub></>, nazwa: 'Obciążenia stałe, które szkodzą', punkt: 'EC0 A1.2(B)' },
  gammaGinf: { symbol: <>γ<sub>G,inf</sub></>, nazwa: 'Obciążenia stałe, które odciążają', punkt: 'EC0 A1.2(B)' },
  gammaQ: { symbol: <>γ<sub>Q</sub></>, nazwa: 'Obciążenia zmienne', punkt: 'EC0 A1.2(B)' },
  ksi: { symbol: 'ξ', nazwa: 'Zmniejszenie obciążeń stałych w 6.10b', punkt: 'EC0 A1.2(B)' },
  szachownica: { symbol: '', nazwa: 'Obciążenia zmienne układane przęsłami', punkt: 'EC2 5.1.3' },
  wMax: { symbol: <>w<sub>max</sub></>, nazwa: 'Dopuszczalna szerokość rysy', punkt: 'EC2 7.3.1' },
  ugiecieGraniczne: { symbol: '', nazwa: 'Dopuszczalne ugięcie', punkt: 'EC2 7.4.1' },
};

export function zapiszParametr(klucz: keyof Parametry, p: Parametry): string {
  const v = p[klucz];
  if (klucz === 'wMax') return zJednostka(p.wMax, 'rysa');
  if (klucz === 'ugiecieGraniczne') return `L/${zapis(p.ugiecieGraniczne, Number.isInteger(p.ugiecieGraniczne) ? 0 : 1)}`;
  if (v === null) return 'najkorzystniejszy';
  if (typeof v === 'boolean') return v ? 'tak' : 'nie';
  if (typeof v === 'number') return zapis(v, 2);
  return v === '6.10ab' ? '6.10a i 6.10b' : v;
}
