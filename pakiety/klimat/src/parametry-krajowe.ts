import type { ParametrKrajowy, ParametryPominiete, WartoscKrajowa } from '@strzemie/silnik';

const jakZaleca = <const W extends WartoscKrajowa>(punkt: string, nazwa: string, wartosc: W) => ({ punkt, nazwa, zalecana: wartosc, polska: wartosc }) as const;

const polska = <const W extends WartoscKrajowa>(punkt: string, nazwa: string, wartosc: W) => ({ punkt, nazwa, zalecana: 'podaje kraj', polska: wartosc }) as const;

const wybor = (punkt: string, nazwa: string, wartosci: { readonly zalecana: WartoscKrajowa; readonly polska: WartoscKrajowa }): ParametrKrajowy => ({ punkt, nazwa, ...wartosci });

const NA_WYSOKOSCI = { nisko: 200, wysoko: 1000 } as const;

export const WYSOKOSCI_POMIARU = [NA_WYSOKOSCI.nisko, NA_WYSOKOSCI.wysoko] as const;

const E_5 = Math.exp(0.00134 * NA_WYSOKOSCI.wysoko);

export const PARAMETRY_SNIEGU = {
  strefa1: polska('4.1(1)', 's_k w strefie 1 na 200 i 1000 m n.p.m., kN/m²', [0.7, 0.007 * NA_WYSOKOSCI.wysoko - 1.4]),
  strefa2: polska('4.1(1)', 's_k w strefie 2, te same wysokości, kN/m²', [0.9, 0.9]),
  strefa3: polska('4.1(1)', 's_k w strefie 3, te same wysokości, kN/m²', [1.2, 0.006 * NA_WYSOKOSCI.wysoko - 0.6]),
  strefa4: polska('4.1(1)', 's_k w strefie 4, te same wysokości, kN/m²', [1.6, 1.6]),
  strefa5: polska('4.1(1)', 's_k w strefie 5, te same wysokości, kN/m²', [2, 0.93 * E_5]),
  ekspozycja: jakZaleca('5.2(7)', 'C_e: teren wystawiony, normalny, osłonięty', [0.8, 1, 1.2]),
  cieploPrzezDach: { punkt: '5.2(8)', nazwa: 'C_t przy U = 3 W/(m²K), 18 °C w środku i s_k = 0,9 kN/m²', zalecana: 1, polska: 1 - 0.054 * (0.9 / 3.5) ** 0.25 * 13 * Math.sin((57.3 * 1.1 * Math.PI) / 180) ** 0.25 },
  polowaNaPolaci: jakZaleca('5.3.3(4)', 'część μ₁ na połaci, z której wiatr zwiał śnieg', 0.5),
  zaspaWspolczynnik: jakZaleca('6.2(2)', 'μ₂ przy przeszkodzie: od, do', [0.8, 2]),
  zaspaDlugosc: jakZaleca('6.2(2)', 'długość zaspy: od, do, m', [5, 15]),
} as const satisfies Readonly<Record<string, ParametrKrajowy>>;

export const POMINIETE_SNIEGU: readonly ParametryPominiete[] = [
  { dlaczego: 'Program przyjmuje każdą wysokość, bo załącznik dopuszcza normę także powyżej 1500 m n.p.m.', parametry: [{ punkt: '1.1(2)', nazwa: 'do jakiej wysokości obowiązuje norma, m n.p.m.', zalecana: 1500, polska: 'bez granicy' }] },
  {
    dlaczego: 'Wyjątkowych opadów i zasp program nie liczy. W Polsce wyjątkowe są tylko zaspy, przypadek B2.', parametry: [
      { punkt: '1.1(3)', nazwa: 'warunki klimatyczne', zalecana: 'przypadki A, B1, B2, B3', polska: 'przypadki A i B2' }, { punkt: '1.1(4)', nazwa: 'załącznik B', zalecana: 'podaje kraj', polska: 'wolno, oprócz B2(1) do B2(3)' },
      wybor('2(3)', 'wyjątkowy opad', { zalecana: 'podaje kraj', polska: 'nie występuje' }), wybor('2(4)', 'wyjątkowa zaspa', { zalecana: 'podaje kraj', polska: 'oddziaływanie wyjątkowe' }),
      { punkt: '3.3(1)', nazwa: 'sytuacje przy wyjątkowym opadzie', zalecana: 'przypadek B1 albo B3', polska: 'nie występują' }, { punkt: '3.3(3)', nazwa: 'sytuacje przy wyjątkowych zaspach', zalecana: 'przypadek B2 albo B3', polska: 'przypadek B2' },
      { punkt: '4.3(1)', nazwa: 'C_esl', zalecana: 2, polska: 'nie występuje' }, { punkt: '5.2(2)', nazwa: 'układy obciążeń wyjątkowych', zalecana: 'załącznik B', polska: 'załącznik B' }, wybor('A(1)', 'przypadki obliczeniowe', { zalecana: 'A, B1, B2, B3', polska: 'A i B2' }),
    ],
  },
  { dlaczego: 'Wartości ψ są w tablicy A1.1 z PN-EN 1990.', parametry: [jakZaleca('4.2(1)', 'ψ₀, ψ₁, ψ₂', 'tablica 4.1')] },
  {
    dlaczego: 'Program zna dach płaski, jednospadowy i dwuspadowy. Pozostałych kształtów i zasp nie liczy.', parametry: [
      jakZaleca('5.2(5)', 'śnieg usuwany z dachu', 'według projektu'), jakZaleca('5.2(6)', 'deszcz padający na śnieg', 'według projektu'), { punkt: '5.3.4(3)', nazwa: 'dach wielopołaciowy, zaspy wyjątkowe', zalecana: 'załącznik B', polska: 'załącznik B oprócz B2(1) do B2(3)' },
      { punkt: '5.3.4(4)', nazwa: 'μ₂ w koszu, gdy połać ma ponad 60°', zalecana: 'podaje kraj', polska: 1.6 }, jakZaleca('5.3.5(1)', 'największe μ₃ dachu walcowego', 2), jakZaleca('5.3.5(3)', 'układ z zaspą na dachu walcowym', 'rysunek 5.6'),
      jakZaleca('5.3.6(1)', 'μ_w: od, do, i długość zaspy: od, do, m', [0.8, 4, 5, 15]), { punkt: '5.3.6(3)', nazwa: 'dach przy wyższym budynku', zalecana: 'załącznik B', polska: 'załącznik B, rozdział B3' },
    ],
  },
  { dlaczego: 'Nawisu program nie liczy, ale w strefie 4 i powyżej 300 m n.p.m. o nim przypomina.', parametry: [{ punkt: '6.3(1)', nazwa: 'gdzie sprawdzać nawis', zalecana: 'powyżej 800 m n.p.m.', polska: 'powyżej 300 m n.p.m. i w całej strefie 4' }, jakZaleca('6.3(2)', 'k, nieregularny kształt śniegu', '3/d, najwyżej d·γ')] },
];

const [WYSOKO, ROZRZEDZENIE] = [1 + 0.0006 * (NA_WYSOKOSCI.wysoko - 300), (20_000 - NA_WYSOKOSCI.wysoko) / (20_000 + NA_WYSOKOSCI.wysoko)];

export const PARAMETRY_WIATRU = {
  predkoscStrefa1: polska('4.2(1)P', 'v_b,0 w strefie 1 na 200 i 1000 m n.p.m., m/s', [22, 22 * WYSOKO]),
  predkoscStrefa2: polska('4.2(1)P', 'v_b,0 w strefie 2, te same wysokości, m/s', [26, 26]),
  predkoscStrefa3: polska('4.2(1)P', 'v_b,0 w strefie 3, te same wysokości, m/s', [22, 22 * WYSOKO]),
  poraRoku: jakZaleca('4.2(2)P', 'c_season', 1),
  rzezbaTerenu: jakZaleca('4.3.3(1)', 'c_o na płaskim terenie', 1),
  chropowatosc: { punkt: '4.3.2(1)', nazwa: 'c_r na 20 m w terenach 0, I, II, III, IV', zalecana: 'k_r · ln(z/z₀)', polska: [1.3 * 2 ** 0.11, 1.2 * 2 ** 0.13, 2 ** 0.17, 0.8 * 2 ** 0.19, 0.6 * 2 ** 0.24] },
  turbulencja: jakZaleca('4.4(1)', 'k_l', 1),
  gestosc: { punkt: '4.5(1)', nazwa: 'ρ w strefie 3 na 200 i 1000 m n.p.m., kg/m³', zalecana: [1.25, 1.25], polska: [1.25, 1.25 * ROZRZEDZENIE] },
  ekspozycja: { punkt: '4.5(1)', nazwa: 'c_e na 20 m w terenach 0, I, II, III, IV', zalecana: 'q_p/q_b ze wzoru (4.8)', polska: [3 * 2 ** 0.17, 2.8 * 2 ** 0.19, 2.3 * 2 ** 0.24, 1.9 * 2 ** 0.26, 1.5 * 2 ** 0.29] },
  sciany: jakZaleca('7.2.2(2)', 'c_pe,10 ścian przy h/d = 1: A, B, C, D, E', [-1.2, -0.8, -0.5, 0.8, -0.5]),
} as const satisfies Readonly<Record<string, ParametrKrajowy>>;

const NIE_DLA_HALI = 'według normy';

const punkty = (lista: string): ParametrKrajowy[] => lista.split(' ').map((punkt) => jakZaleca(punkt, NIE_DLA_HALI, NIE_DLA_HALI));

export const POMINIETE_WIATRU: readonly ParametryPominiete[] = [
  { dlaczego: 'Program liczy hale do 15 m wysokości, w których c_s·c_d = 1, 6.2(1)a.', parametry: [{ punkt: '6.1(1)', nazwa: 'c_s i c_d', zalecana: 'razem', polska: 'wolno osobno' }, { punkt: '6.3.1(1)', nazwa: 'procedura', zalecana: 'załącznik B', polska: 'załącznik B' }, ...punkty('6.3.2(1)')] },
  {
    dlaczego: 'Strefę, teren i kierunek podaje użytkownik. Wzgórz, sąsiednich wysokich budynków i gęstej zabudowy program nie uwzględnia.', parametry: [
      jakZaleca('4.1(1)', 'dane klimatyczne', 'z załącznika'), { punkt: '4.3.1(1)', nazwa: 'mapa stref', zalecana: 'podaje kraj', polska: 'rysunek NA.1' }, { punkt: '4.3.2(2)', nazwa: 'kąt sektora i zasięg terenu', zalecana: '30° i załącznik A.2', polska: '30° i 30·h' }, ...punkty('4.3.4(1) 4.3.5(1) 5.3(5)'),
      { punkt: 'A.2(1)', nazwa: 'granica między terenami', zalecana: 'dwa sposoby', polska: 'bliżej niż 30·h teren gładszy' },
    ],
  },
  { dlaczego: 'Na całej wysokości ścian program daje ciśnienie z samej góry, czyli największe.', parametry: [{ punkt: '7.2.2(1)', nazwa: 'pasy ścian wysokiego budynku', zalecana: 'rysunek 7.4', polska: 'wysokość pasa najwyżej b' }] },
  { dlaczego: 'Rama zbiera z dużego pola, więc bierze się c_pe,10.', parametry: punkty('7.2.1(1)') },
  { dlaczego: 'Program daje c_pi = 0,2 i −0,3 z uwagi 2 w 7.2.9(6) albo wartości podane.', parametry: punkty('7.2.9(2)') },
  { dlaczego: 'To zasady dla innych konstrukcji niż hala z dachem płaskim albo dwuspadowym.', parametry: punkty('1.1(11) 1.5(2) 7.1.2(2) 7.1.3(1) 7.2.8(1) 7.2.10(3) 7.4.1(1) 7.4.3(2) 7.6(1) 7.7(1) 7.8(1) 7.10(1) 7.11(1) 7.13(1) 7.13(2) 8.1(1) 8.1(4) 8.1(5) 8.2(1) 8.3(1) 8.3.1(2) 8.3.2(1) 8.3.3(1) 8.3.4(1) 8.4.2(1) E.1.3.3(1) E.1.5.1(1) E.1.5.1(3) E.1.5.2.6(1) E.1.5.3(2) E.1.5.3(4) E.1.5.3(6) E.3(2)') },
];
