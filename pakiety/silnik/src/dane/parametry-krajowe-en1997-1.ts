import type { ParametrKrajowy, ParametryPominiete, WartoscKrajowa } from './parametry-krajowe.ts';

const jakZaleca = <const W extends WartoscKrajowa>(punkt: string, nazwa: string, wartosc: W) => ({ punkt, nazwa, zalecana: wartosc, polska: wartosc }) as const;

interface Grupa {
  readonly punkty: string;
  readonly nazwa: string;
  readonly wartosc: string;
}

const pomin = (dlaczego: string, { punkty, nazwa, wartosc }: Grupa): ParametryPominiete => ({ dlaczego, parametry: punkty.split(' ').map((punkt) => jakZaleca(punkt, nazwa, wartosc)) });

export const PARAMETRY_EN1997_1 = {
  podejscie: { punkt: '2.4.7.3.4.1(1)P', nazwa: 'podejście obliczeniowe', zalecana: '1, 2 albo 3', polska: '2, a siły i grunt są charakterystyczne aż do ostatniego kroku' },
  uzytkowalnosc: jakZaleca('2.4.8(2)', 'współczynnik do obciążeń, od których liczy się osiadanie', 1),
  najwiekszeOsiadanie: { punkt: '2.4.9(1)P', nazwa: 'największe osiadanie zwykłej stopy, mm', zalecana: 'według konstrukcji, H(4) podaje 50', polska: 50 },
  obrot: jakZaleca('A.2', 'γ_G,dst, γ_G,stb i γ_Q,dst przy obrocie stopy, tablica A.1', [1.1, 0.9, 1.5]),
  obciazenia: jakZaleca('A.3.1', 'γ_G i γ_Q, zestaw A1 z tablicy A.3', [1.35, 1.5]),
  grunt: jakZaleca('A.3.2', 'γ_φ′, γ_c′ i γ_cu, zestaw M1 z tablicy A.4', [1, 1, 1]),
  opor: jakZaleca('A.3.3.1', 'γ_R,v i γ_R,h, zestaw R2 z tablicy A.5', [1.4, 1.1]),
  wyparcie: jakZaleca('A.4', 'γ_G,dst i γ_G,stb przy wyparciu dna wykopu, tablica A.15', [1, 0.9]),
} as const satisfies Readonly<Record<string, ParametrKrajowy>>;

export const POMINIETE_EN1997_1: readonly ParametryPominiete[] = [
  pomin('Te punkty odsyłają do tablic załącznika A, a ich wartości są w wierszach od A.2 do A.5.', { punkty: '2.4.6.1(4)P 2.4.6.2(2)P 2.4.7.1(2)P 2.4.7.2(2)P 2.4.7.3.2(3)P 2.4.7.3.3(2)P 2.4.7.4(3)P', nazwa: 'współczynniki częściowe', wartosc: 'załącznik A' }),
  pomin('W sytuacji wyjątkowej program zostawia opór gruntu z sytuacji trwałej, czyli po bezpiecznej stronie.', { punkty: '2.4.7.1(3)', nazwa: 'współczynniki w sytuacji wyjątkowej', wartosc: 'według okoliczności' }),
  pomin('Badania i dokumentację gruntu zamawia projektant.', { punkty: '2.1(8)P 2.5(1)', nazwa: 'najmniejsze wymagania i zasady bez obliczeń', wartosc: 'według projektu' }),
  pomin('Program nie liczy przebicia dna przez płynącą wodę.', { punkty: '2.4.7.5(2)P A.5', nazwa: 'współczynniki przy unoszeniu gruntu przez wodę', wartosc: 'tablica A.17' }),
  pomin('Program nie ma pali.', { punkty: '7.6.2.2(8)P 7.6.2.2(14)P 7.6.2.3(4)P 7.6.2.3(5)P 7.6.2.3(8) 7.6.2.4(4)P 7.6.3.2(2)P 7.6.3.2(5)P 7.6.3.3(3)P 7.6.3.3(4)P 7.6.3.3(6) A.3.3.2 A.3.3.3', nazwa: 'współczynniki dla pali', wartosc: 'tablice A.6 do A.11' }),
  pomin('Program nie ma kotew gruntowych.', { punkty: '8.5.2(2)P 8.5.2(3) 8.6(4) A.3.3.4', nazwa: 'współczynniki dla kotew', wartosc: 'tablica A.12' }),
  pomin('Program nie ma ścian oporowych ani skarp.', { punkty: '11.5.1(1)P A.3.3.5 A.3.3.6', nazwa: 'współczynniki dla ścian oporowych i skarp', wartosc: 'tablice A.13 i A.14' }),
];
