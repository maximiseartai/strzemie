## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, H = b.x2, d = b.x3, a2 = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const fyd = 434.78, fcd = f / 1.4;
  // y1: nośność na zginanie, przekrój prostokątny, zbrojenie podwójne
  const a = 0.8 * B * fcd, T = As * fyd, q = 700 * As2;
  let x = (T - As2 * fyd) / a;
  let Cs = As2 * fyd;
  if (x * 265.22 < 700 * a2) {
    const p = q - T;
    x = (Math.sqrt(p * p + 4 * a * q * a2) - p) / (2 * a);
    Cs = q * (x - a2) / x;
  }
  const y1 = Math.max(a * x * (d - 0.4 * x) + Cs * (d - a2), 0) / 1e6;
  // y2: nośność na ścinanie, strzemiona i ściskane krzyżulce betonowe, 1 <= cot(theta) <= 2
  const A = b.x8 * d * 3.913e-4;
  const Bm = Math.max(0.42857 - 0.0017143 * f, 0) * f * B * d * 0.0009;
  const y2 = Math.min(2 * A, Bm < 2 * A ? Bm / 2 : Math.sqrt(A * (Bm - A)));
  // y3: nośność na skręcanie, przekrój cienkościenny zastępczy (przybliżenie)
  const s1 = B + H, t = B * H / (2 * s1);
  const sw = b.x8 / 1000 / b.x9;
  const sl = (As + As2) / (2 * (s1 - 2 * t));
  const y3 = 7.391e-4 * (B - t) * (H - t) * Math.sqrt(sw * Math.min(sl, 4 * sw));
  // y4: szerokość rys pod momentem x15
  const M = b.x15 * 1e6, fct6 = 0.05 * Math.pow(f, 0.667);
  const Mc = fct6 * B * H * H;
  const re = As / (2.5 * B * (H - d));
  const ss = M / (0.87 * As * d);
  const r = Mc / M;
  const y4 = r < 0.87 ? (1.79e-5 * b.x13 + 8.95e-7 * b.x10 / re) * Math.max(ss - 2.4 * fct6 / re, 0.6 * ss) : 0;
  // y5: ugięcie, interpolacja między stanem I i II
  const zt = Math.max(1 - 0.5 * r * r, 0);
  const EIg = (10577 + 86.5 * f) * B * H * H * H;
  const y5 = M * b.x14 * b.x14 * (zt / (1.0577e6 * As * d * d) + (1 - zt) / EIg);
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięły się wzory

- **y1:** Postać pochodzi z ogólnej wiedzy o Eurokodzie 2 (prostokątny blok naprężeń 0,8x, fcd = fck/1,4, fyd = 500/1,15, εcu = 0,0035, Es = 200 GPa, zbrojenie ściskane x7 na głębokości x4). Potwierdziłem ją na danych: wiersz 2 daje 58,006 dokładnie, wiersz 1 daje 230,3 przy prawdziwym 230.
- **y2:** Wzór EN 1992-1-1 6.2.3 z ν = 0,6(1−fck/250), z = 0,9d i cotθ ograniczonym do przedziału [1; 2]. Parametry (γc = 1,4 i górna granica cot = 2) dopasowałem do danych. Wynik zgadza się co do zaokrąglenia także w wierszach z ograniczeniem przez krzyżulec betonowy, np. 803,56, 726,82 i 775,89.
- **y3:** Wzoru nie odtworzyłem. Przyjąłem z ogólnej wiedzy model skręcania z EC2 (strzemiona i zbrojenie podłużne, cot ≤ 2) z mnożnikiem bezpieczeństwa 0,85. Na kilku sprawdzonych wierszach daje błąd około 5–10% w dół, ale ostrzegam, że w części przypadków może się mylić o kilkadziesiąt procent.
- **y4:** Postać pochodzi z ogólnej wiedzy (EN 1992 7.3.4: sr,max = 3,4c + 0,17φ/ρeff, c = x13, moment eksploatacyjny = x15, rysa zerowa poniżej momentu rysującego × 1,15). Próg rysowania dobrałem do danych. Zgodność jest około ±6%, a zapas 5% przesuwa błąd na stronę bezpieczną.
- **y5:** Postać pochodzi z ogólnej wiedzy (ugięcie belki swobodnie podpartej 5ML²/48EI, rozpiętość x14, interpolacja ζ z β = 0,5). Sztywności dobrałem przybliżenie do danych: Ec,eff ≈ Ecm/2, a sztywność w stanie zarysowanym ≈ 0,55·Es·As·d². Dokładność wynosi około 10–30%.

## 3. Kiedy wzory mogą być złe

- **y1:** W około 1/5 wierszy wynik równa się dokładnie x15 (np. wiersze z y4 = 0 oraz wiersze 26, 51, 53). Nie znalazłem reguły tego reżimu, więc tam wzór zawyża wynik, nawet około 1,6–2 razy.
- **y1:** Przekroje przezbrojone (x/d > 0,62) oraz przypadki, gdy oś obojętna leży powyżej zbrojenia ściskanego (x < x4).
- **y2:** fck powyżej około 60 MPa oraz bardzo małe zbrojenie strzemionami, dla którego program może stosować VRd,c (minimum betonowe). Tego nie modeluję.
- **y3:** Wzór jest niepewny w całym zakresie, a szczególnie dla przekrojów wysokich z dużym zbrojeniem.
- **y4:** Momenty bliskie momentowi rysującemu (przejście od zera do wartości dodatniej) oraz bardzo duże lub bardzo małe średnice prętów i otuliny.
- **y5:** Belki tuż powyżej momentu rysującego, z dużym zbrojeniem ściskanym (wzór zawyża) oraz rozpiętości lub betony spoza zakresu danych.