import type { ParametrKrajowy, ParametryPominiete, WartoscKrajowa } from './parametry-krajowe.ts';

const wszedzieTakSamo = <const W extends WartoscKrajowa>(punkt: string, nazwa: string, wartosc: W) => ({ punkt, nazwa, zalecana: wartosc, polska: wartosc }) as const;

const PSI = 'A1.2.2, tabl. A1.1';

const WYTRZYMALOSC = 'A1.3.1(1), tabl. A1.2(B)';

const ROWNOWAGA = 'A1.3.1(1), tabl. A1.2(A)';

export const PARAMETRY_EN1990 = {
  okresUzytkowania: wszedzieTakSamo('A1.1(1)', 'okres użytkowania zwykłego budynku, lat', 50),
  psiA: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ w mieszkaniach, kategoria A', [0.7, 0.5, 0.3]),
  psiB: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ w biurach, kategoria B', [0.7, 0.5, 0.3]),
  psiC: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ w miejscach zebrań, kategoria C', [0.7, 0.7, 0.6]),
  psiD: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ w handlu, kategoria D', [0.7, 0.7, 0.6]),
  psiE: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ w magazynach, kategoria E', [1, 0.9, 0.8]),
  psiF: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ przy pojazdach do 30 kN, kategoria F', [0.7, 0.7, 0.6]),
  psiGp: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ przy pojazdach od 30 do 160 kN, kategoria G', [0.7, 0.5, 0.3]),
  psiH: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ na dachach, kategoria H', [0, 0, 0]),
  psiSnieg: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ śniegu do 1000 m n.p.m.', [0.5, 0.2, 0]),
  psiSniegGory: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ śniegu powyżej 1000 m n.p.m.', [0.7, 0.5, 0.2]),
  psiWiatr: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ wiatru', [0.6, 0.2, 0]),
  psiTemperatura: wszedzieTakSamo(PSI, 'ψ₀, ψ₁, ψ₂ temperatury', [0.6, 0.5, 0]),
  gammaGsup: wszedzieTakSamo(WYTRZYMALOSC, 'γ_G,sup', 1.35),
  gammaGinf: wszedzieTakSamo(WYTRZYMALOSC, 'γ_G,inf', 1),
  gammaQ: wszedzieTakSamo(WYTRZYMALOSC, 'γ_Q', 1.5),
  ksi: wszedzieTakSamo(WYTRZYMALOSC, 'ξ w (6.10b)', 0.85),
  gorszaZDwoch: { punkt: WYTRZYMALOSC, nazwa: 'które wyrażenie decyduje o nośności', zalecana: '(6.10) albo gorsze z (6.10a) i (6.10b)', polska: 'gorsze z (6.10a) i (6.10b)' },
  rownowagaPrzewraca: wszedzieTakSamo(ROWNOWAGA, 'γ_G,sup przy utracie równowagi', 1.1),
  rownowagaTrzyma: wszedzieTakSamo(ROWNOWAGA, 'γ_G,inf przy utracie równowagi', 0.9),
  rownowagaZmienne: wszedzieTakSamo(ROWNOWAGA, 'γ_Q przy utracie równowagi', 1.5),
  wyjatkowe: wszedzieTakSamo('A1.3.2, tabl. A1.3', 'γ_G i γ_A w sytuacji wyjątkowej', [1, 1]),
} as const satisfies Readonly<Record<string, ParametrKrajowy>>;

export type IdParametruEn1990 = keyof typeof PARAMETRY_EN1990;

export const POMINIETE_EN1990: readonly ParametryPominiete[] = [
  { dlaczego: 'Kombinacje mają zawsze postać z normy, bez zmian dla szczególnych budynków.', parametry: [wszedzieTakSamo('A1.2.1(1)', 'zmiany kombinacji ze względu na przeznaczenie budynku', 'brak')] },
  { dlaczego: 'O podejściu przy sprawdzaniu gruntu decyduje załącznik do PN-EN 1997-1.', parametry: [wszedzieTakSamo('A1.3.1(5)', 'podejście obliczeniowe', 'według PN-EN 1997-1'), wszedzieTakSamo('A1.3.1(1), tabl. A1.2(C)', 'γ_G i γ_Q w zestawie C', [1, 1.3])] },
  { dlaczego: 'Granice ugięć podają normy konstrukcji z danego materiału.', parametry: [wszedzieTakSamo('A1.4.2(2)', 'granice użytkowalności', 'według norm materiałowych')] },
];
