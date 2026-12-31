import type { ParametrKrajowy, ParametryPominiete, WartoscKrajowa } from '@strzemie/silnik/wspolne';

const jakZaleca = <const W extends WartoscKrajowa>(punkt: string, nazwa: string, wartosc: W) => ({ punkt, nazwa, zalecana: wartosc, polska: wartosc }) as const;

const krajowa = (punkt: string, nazwa: string, polska: WartoscKrajowa): ParametrKrajowy => ({ punkt, nazwa, zalecana: 'podaje kraj', polska });

const NOSNOSC = '6.1(1)';

const WALCOWANE = '6.3.2.3(1)';

export const PARAMETRY_STALI = {
  granicaPlastycznosci: jakZaleca('3.2.1(1)', 'f_y stali S235, S275, S355, S420, S460 do 40 mm i do 80 mm, MPa', [235, 275, 355, 420, 460, 215, 255, 335, 390, 430]),
  drugiRzad: jakZaleca('5.2.1(3)', 'α_cr, od którego wystarczy teoria pierwszego rzędu przy analizie sprężystej', 10),
  lukPrzyZwichrzeniu: jakZaleca('5.3.4(3)', 'k · e₀/L z tablicy 5.1 dla krzywych b i c, k = 0,5', [0.5 / 250, 0.5 / 200]),
  gammaM0: jakZaleca(NOSNOSC, 'γ_M0', 1),
  gammaM1: jakZaleca(NOSNOSC, 'γ_M1', 1),
  alfaLT: jakZaleca('6.3.2.2(2)', 'α_LT krzywych a, b, c, d', [0.21, 0.34, 0.49, 0.76]),
  poczatekLT: jakZaleca(WALCOWANE, 'λ_LT,0 dwuteowników walcowanych', 0.4),
  betaLT: jakZaleca(WALCOWANE, 'β dwuteowników walcowanych', 0.75),
  ksztaltMomentu: { punkt: '6.3.2.3(2)', nazwa: 'k_c przy równym obciążeniu belki swobodnej', zalecana: 0.94, polska: Math.sqrt(0.95) },
  smukloscPasa: { punkt: '6.3.2.4(1)B', nazwa: 'λ_c0 pasa zastępczego', zalecana: 0.5, polska: 0.4 },
  modyfikacjaPasa: jakZaleca('6.3.2.4(2)B', 'k_fl', 1.1),
  metodaInterakcji: { punkt: '6.3.3(5)', nazwa: 'metoda dla ściskania ze zginaniem', zalecana: '1 albo 2', polska: 2 },
  ugiecieBelki: { punkt: '7.2.1(1)B', nazwa: 'L/w drugorzędnej belki stropu', zalecana: 'podaje kraj', polska: 250 },
  drgania: { punkt: '7.2.3(1)B', nazwa: 'strop dłuższy niż 12 m, który ugina się ponad 10 mm: najmniej drgań na sekundę', zalecana: 'podaje kraj', polska: [12, 10, 5] },
} as const satisfies Readonly<Record<string, ParametrKrajowy>>;

export const POMINIETE_STALI: readonly ParametryPominiete[] = [
  { dlaczego: 'Program nie sprawdza połączeń ani przekrojów osłabionych otworami.', parametry: [{ punkt: NOSNOSC, nazwa: 'γ_M2', zalecana: 1.25, polska: 'mniejsza z 1,1 i 0,9·f_u/f_y' }] },
  {
    dlaczego: 'Gatunek i jakość stali wybiera się przy zamawianiu. Program zna stale z tablicy 3.1.', parametry: [
      jakZaleca('2.3.1(1)', 'oddziaływania w szczególnych warunkach', 'według projektu'), jakZaleca('3.1(2)', 'inne stale', 'według projektu'), jakZaleca('3.2.2(1)', 'ciągliwość', 'f_u/f_y od 1,10, wydłużenie od 15%'),
      krajowa('3.2.3(1)', 'najniższa temperatura pracy', '−32 °C'), jakZaleca('3.2.3(3)B', 'udarność elementów ściskanych', 'według uwagi'), jakZaleca('3.2.4(1)', 'ciągliwość w poprzek blachy', 'tablica 3.2'),
    ],
  },
  {
    dlaczego: 'Łuk pręta jest już w krzywych wyboczenia, a wstępny przechył ramy użytkownik włącza sam.', parametry: [
      krajowa('5.2.2(8)', 'kiedy wolno pominąć imperfekcje', 'układ stężony albo jedna kondygnacja'), jakZaleca('5.3.2(3)', 'e₀/L pręta', 'tablica 5.1'),
      { punkt: '5.3.2(11)', nazwa: 'imperfekcja z postaci wyboczenia', zalecana: 'wolno', polska: 'niezalecana' },
    ],
  },
  { dlaczego: 'Pręt sprawdza się wzorami z 6.3.1 do 6.3.3, a nie ogólną metodą.', parametry: [krajowa('6.3.4(1)', 'zakres metody ogólnej', 'gdy przekrój się nie zniekształca')] },
  {
    dlaczego: 'Program pokazuje przechył ramy, ale nie porównuje go jeszcze z tą granicą.', parametry: [krajowa('7.2.2(1)B', 'przechył hali i budynku piętrowego', 'H/150 i H/500')],
  },
  {
    dlaczego: 'Belkę główną, dach albo nadproże użytkownik zaznacza sam, wpisując granicę ugięcia. Program podpowiada tę dla belki drugorzędnej.', parametry: [krajowa('7.2.1(1)B', 'L/w belki głównej, dźwigara, płatwi, blachy i nadproża', [350, 250, 200, 150, 500])],
  },
  { dlaczego: 'Pręt kratownicy ma długość między węzłami, czyli większą niż między spoinami.', parametry: [krajowa('BB.1.3(3)B', 'długość wyboczeniowa skratowania z rur', 'między spoinami')] },
];
