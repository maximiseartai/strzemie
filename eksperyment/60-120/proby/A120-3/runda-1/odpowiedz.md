```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, A1 = b.x6, A2 = b.x7;
  const k = 4.3478e-4;
  const y1 = A1 * Math.max(0, d - A1 / (B * f) * 312.8) * k;
  const z = 0.9 * d;
  const Vs = b.x8 * z * k;
  const Vm = B * z * f * (250 - f) * 1.7143e-6;
  const r = Vm / Vs;
  const y2 = Math.min(2 * Vs, r < 2 ? Vm / 2 : Vs * Math.sqrt(r - 1));
  const t = Math.max(B * h / (2 * (B + h)), 2 * b.x4);
  const bt = Math.max(B - t, 1), ht = Math.max(h - t, 1);
  const Ak = bt * ht;
  const Ts = Ak * 683 * b.x11 * b.x11 / b.x12;
  const Tl = Ak * 869.56 * Math.min(A1, A2) / (bt + ht);
  const ct = Math.min(2, Math.max(1, Math.sqrt(Tl / Ts)));
  const y3 = Math.min(Ts * ct, Tl / ct) / 1e6;
  const n = 18.14 / Math.pow(f + 8, 0.3);
  const nr = n * A1 / (B * d);
  const x = (Math.sqrt(nr * (nr + 2)) - nr) * d;
  const hx = h - x;
  const pw = Math.pow(f, 0.6667);
  const I0 = B * h * h;
  const Mcr = pw * I0 * 5.25e-8;
  const cr = b.x15 > Mcr;
  const s0 = b.x15 / (A1 * (d - x / 3));
  const e = Math.max(h - d, 1);
  const p = A1 / (B * e);
  const fi = b.x10;
  const nb = A1 / (0.7854 * fi * fi);
  const sr = B > e * (5 * nb - 3) ? 1.3 * hx : 3.4 * (b.x13 + b.x11) + 0.425 * fi / p;
  const y4 = cr ? sr * Math.max(s0 - 3.375e-7 * pw / p, 0.6 * s0) * 5 : 0;
  const q = Mcr / b.x15;
  const zt = cr ? 1 - 0.5 * q * q : 0;
  const u = s0 / (d - x) * 0.99;
  const v = b.x15 * n / (I0 * h) * 16.88;
  const y5 = b.x14 * b.x14 * (zt * u + (1 - zt) * v);
  return { y1, y2, y3, y4, y5 };
}
```

**Skąd postać wzorów**

- **y1**, nośność na zginanie: przyjąłem prostokątny blok naprężeń w betonie i stal o fyd = 500/1,15 = 434,78 MPa (wiedza ogólna, Eurokod 2). Współczynnik 312,8 dopasowałem do danych. Wynik nie spada poniżej zera, gdy strefa ściskana przekracza wysokość użyteczną.
- **y2**, nośność na ścinanie: przyjąłem model kratownicy ze zmiennym kątem nachylenia krzyżulców (EC2 6.2.3). Vs to strzemiona przy z = 0,9d, Vm to krzyżulce ściskane z ν = 0,6(1 − fck/250). Wynik wybiera kąt z zakresu cotθ 1…2. Postać pochodzi z normy, a reżimy potwierdziłem na danych.
- **y3**, nośność na skręcanie: przyjąłem zastępczy przekrój cienkościenny o grubości t = max(A/u, 2c) (EC2 6.3.2). Wynik jest mniejszą z dwóch wartości: nośności strzemion (x11 to średnica, x12 to rozstaw) i nośności zbrojenia podłużnego, przy kącie dobranym w zakresie 1…2. Postać jest z normy, a stałe dopasowałem do danych.
- **y4**, szerokość rys: przyjąłem wzór EC2 7.3.4, czyli wk = sr,max·(εsm − εcm). Dolne ograniczenie to 0,6σs/Es. Rozstaw rys wynosi 3,4c + 0,425φ/ρ albo 1,3(h − x) przy dużym rozstawie prętów. Wynik jest zerem, gdy moment nie przekracza momentu rysującego (fctm ∝ fck^(2/3)). Postać pochodzi z normy, a progi i stałe z danych.
- **y5**, ugięcie: przyjąłem interpolację krzywizn między stanem bez rys i stanem zarysowanym, ζ = 1 − 0,5(Mcr/M)² (EC2 7.4.3). Ugięcie liczę jako proporcjonalne do L²·krzywizna. Moduł sprężystości betonu jest w współczynniku n ∝ (fck+8)^−0,3. Postać jest z normy, a stałe dopasowałem do danych.

**Gdzie wzór może zawodzić**

- **Bardzo duże zbrojenie A1**: strefa ściskana przekracza granice przekroju, stal nie osiąga granicy plastyczności, a y1 jest wtedy zawyżone (strona niebezpieczna).
- **Beton powyżej ok. C50 (x5 > 50)**: EC2 zmienia parametry bloku naprężeń i ν, czego wzór nie uwzględnia.
- **Bardzo małe zbrojenie poprzeczne x8**: r może być dużo większe od 2, a granica cotθ = 2 jest wtedy na granicy ważności.
- **Mały przekrój przy dużej otulinie (2·x4 zbliżone do B lub h)**: obcinanie bt i ht do 1 daje y3 bliskie zeru, co może być niezgodne z programem źródłowym.
- **Moment tuż powyżej momentu rysującego**: y4 skacze z 0 do wartości dodatniej, więc błąd progu daje dużą karę.
- **Rzadki rozstaw prętów (mało prętów, duże φ)**: przełącznik rozstawu rys opiera się na przybliżonej liczbie prętów A1/(π φ²/4).
- **Bardzo duże rozpiętości x14**: ugięcie zależy od L², a efekty długotrwałe (pełzanie) nie są uwzględnione.
- **Przekroje z h − d ≈ 0** albo **wartości wejściowe daleko poza zakresem tabeli**: stałe były dopasowane tylko do zakresu z danych.