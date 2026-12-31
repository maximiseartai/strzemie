import type { ParametrKrajowy, ParametryPominiete, WartoscKrajowa } from './parametry-krajowe.ts';

const bezZmian = <const W extends WartoscKrajowa>(punkt: string, nazwa: string, wartosc: W) => ({ punkt, nazwa, zalecana: wartosc, polska: wartosc }) as const;

const STROPY = '6.3.1.2(1)P (tablica 6.2)';

export const PARAMETRY_EN1991_1_1 = {
  stropy: bezZmian(STROPY, 'q_k stropów, schodów, balkonów, B, C1 do C5, D1, D2, kN/m²', [2, 2, 2.5, 3, 3, 4, 5, 5, 5, 4, 5]),
  stropyNajmniej: { punkt: STROPY, nazwa: 'najmniejsze q_k, te same miejsca, kN/m²', zalecana: 'podaje kraj', polska: [1.5, 2, 2.5, 2, 2, 3, 3, 4.5, 5, 4, 4] },
  magazyny: bezZmian('6.3.2.2(1)P (tablica 6.4)', 'q_k w magazynach, kN/m²', 7.5),
  garaze: bezZmian('6.3.3.2(1) (tablica 6.8)', 'q_k przy pojazdach do 30 i do 160 kN, kN/m²', [2.5, 5]),
  dachy: bezZmian('6.3.4.2 (tablica 6.10)', 'q_k dachu kategorii H, kN/m²', 0.4),
  duzaPowierzchnia: bezZmian('6.3.1.2(10)', 'α_A dla 20 i 100 m² w kategorii A oraz dla 1000 m² w kategorii C', [1, 0.6, 0.6]),
} as const satisfies Readonly<Record<string, ParametrKrajowy>>;

export const POMINIETE_EN1991_1_1: readonly ParametryPominiete[] = [
  {
    dlaczego: 'Program zna tylko obciążenie rozłożone. Siłę skupioną i nacisk na poręcze wpisuje użytkownik.', parametry: [
      bezZmian('6.3.1.1 (tablica 6.1)', 'podkategorie użytkowania', 'tablica 6.1'), bezZmian('6.4(1)P (tablica 6.12)', 'q_k poręczy i ścianek', 'przedział z tablicy'),
    ],
  },
  { dlaczego: 'Program nie zmniejsza obciążenia słupa z wielu kondygnacji. Siły z wyższych pięter wpisuje użytkownik.', parametry: [bezZmian('6.3.1.2(11)', 'α_n', '(2 + (n − 2)·ψ₀)/n')] },
  { dlaczego: 'Program nie liczy mostów, zbiorników ani wózków widłowych.', parametry: [bezZmian('2.2(3)', 'obciążenia powtarzalne', 'według projektu'), bezZmian('5.2.3(1) do 5.2.3(5)', 'odchyłki ciężaru balastu, izolacji i rur w mostach', 'według normy'), bezZmian('6.3.2.2(3)', 'wózki widłowe', 'tablica 6.5')] },
];
