## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, A2 = b.x7;
  const c = b.x13, fy = 500 / 1.15, fcd = fck / 1.4, a = 0.8 * B * fcd;
  // y1: zginanie, blok prostokatny, stal sciskana sprezysto-plastyczna
  const T = As * fy, C = A2 * 700, p = C - T;
  let x = T / a, F2 = 0;
  if (x > d2) {
    const xq = (Math.sqrt(p * p + 4 * a * C * d2) - p) / (2 * a);
    F2 = A2 * Math.max(0, Math.min(fy, 700 * (xq - d2) / xq));
    x = (T - F2) / a;
  }
  if (x > 700 * d / (700 + fy)) {
    const q = F2 + As * 700;
    x = (Math.sqrt(q * q + 4 * a * As * 700 * d) - q) / (2 * a);
  }
  const y1 = Math.max(0, a * x * (d - 0.4 * x) + F2 * (d - d2)) / 1e6;
  // y2: scinanie, cot 2, ograniczenie krzyzulcem betonowym (zmienny kat 1..2)
  const z = 0.9 * d, nu = Math.max(0, 0.6 * (1 - fck / 250));
  const k = b.x8 / 1000 * z * fy, m = B * z * nu * fcd;
  const V = 2 * k <= m / 2.5 ? 2 * k : (k >= m / 2 ? m / 2 : Math.sqrt(k * (m - k)));
  const y2 = V / 1000;
  // y3: skrecanie (rura cienkoscienna, cot 2)
  const tef = Math.max(B * h / (2 * (B + h)), 2 * (c + b.x11 + b.x10 / 2));
  const bk = Math.max(B - tef, 0), hk = Math.max(h - tef, 0), Ak = bk * hk;
  const uk = Math.max(2 * (bk + hk), 1);
  const Ts = 4 * Ak * (b.x8 / 1000 / b.x9) * fy;
  const Tl = Ak * (As + A2) * fy / uk;
  const Tm = nu * fcd * Ak * tef * 0.8;
  const y3 = 0.97 * Math.min(Ts, Tl, Tm) / 1e6;
  // y4, y5: rysa i ugiecie od momentu x15 w przekroju zarysowanym
  const Ec = 22000 * Math.pow((fck + 8) / 10, 0.3), n = 200000 / Ec;
  const fct = 0.3 * Math.pow(fck, 2 / 3), Mcr = fct * B * h * h / 6, Ms = b.x15 * 1e6;
  const ar = n * As / (B * d), xc = (Math.sqrt(ar * ar + 2 * ar) - ar) * d;
  const II = B * xc * xc * xc / 3 + n * As * (d - xc) * (d - xc);
  const Ig = B * h * h * h / 12;
  let wk = 0, zeta = 0;
  if (Ms > Mcr) {
    const ss = Ms / (As * (d - xc / 3));
    const hc = Math.min(2.5 * (h - d), (h - xc) / 3, h / 2);
    const rp = As / (B * hc);
    const e = Math.max(ss - 0.4 * fct / rp * (1 + n * rp), 0.6 * ss) / 200000;
    wk = (3.4 * (c + b.x11) + 0.17 * b.x10 / rp) * e;
    zeta = 1 - 0.5 * (Mcr / Ms) * (Mcr / Ms);
  }
  const curv = Ms / Ec * (zeta / II + (1 - zeta) / Ig);
  const y5 = 0.140625 * b.x14 * b.x14 * curv;
  return { y1: y1, y2: y2, y3: y3, y4: Math.max(0, wk), y5: Math.max(0, y5) };
}
```

## 2. Skąd postać wzorów

Odczytałem dane jako belkę żelbetową: x5 to fck, x13 to otulina, x4 to d₂, x7 to A_s2, a x8 to A_sw/s·1000. Wszystkie wzory mają postać z Eurokodu 2 (PN-EN 1992-1-1). Współczynniki dopasowałem do wierszy, które sprawdziłem ręcznie.

- **y1 (nośność na zginanie):** to EC2 z blokiem prostokątnym 0,8x, odkształceniem granicznym 3,5‰ i stalą ściskaną liczoną sprężysto-plastycznie. Wartość fcd = fck/1,4 wynika z danych, a nie z normy. W wierszach 1 i 2 błąd jest poniżej 0,2%. W wierszu z As = 4021 i fck = 25 wzór daje około 563 przy prawdziwej wartości 559,5.
- **y2 (nośność na ścinanie):** to EC2, wzór 6.8 z cotθ = 2, ograniczony przez V_Rd,max z ν₁ = 0,6(1 − fck/250). Przy dużym zbrojeniu kąt jest zmienny w zakresie cotθ 1…2. Postać wzięła się z normy i danych; trzy wiersze z ograniczeniem potwierdziły dokładnie współczynnik 1/1,4.
- **y3 (nośność na skręcanie):** to EC2 6.3.2, rura cienkościenna z t_ef = max(A/u, 2·odległość do osi pręta) i cotθ = 2. Brany jest minimum ze strzemion, zbrojenia podłużnego i krzyżulca betonowego. Mnożnik 0,97 to mój zapas bezpieczeństwa, bo wzór jest dokładny tylko w części wierszy.
- **y4 (szerokość rysy):** to EC2 7.3.4 z kt = 0,4 i c = otulina + strzemię. Gdy moment x15 jest mniejszy od M_cr = fctm·bh²/6, wynik to 0. W wierszach 1 i 4 błąd wynosi około 1,5%.
- **y5 (ugięcie):** to EC2 7.4.3, interpolacja ζ z β = 0,5 dla belki swobodnie podpartej z obciążeniem równomiernym (5/48·L²·κ). Mnożnik około 1,35 wziąłem wyłącznie z danych; wyszedł zgodny w wierszu zarysowanym i niezarysowanym.

## 3. Kiedy wzór może być zły

- **y3:** sprawdziłem go najsłabiej. Wiersze 1, 2 i jeden z fck = 50 dały błędy od 0% do −11%; pozostałych nie sprawdzałem. Najbardziej wątpliwe są przekroje bliskie kwadratu, gdzie w wierszu 2 rządziło zbrojenie podłużne, oraz małe przekroje, gdzie t_ef = A/u.
- **y1 przy silnym przezbrojeniu** (x > 0,617d): naprężenie w stali ściskanej nie jest tam przeliczane, więc wynik może być zawyżony o kilka procent.
- **y1, y2, y3 przy fck > 50 lub fck ≥ 250:** wzory na ν₁ i fctm tracą sens, a czynniki λ i η nie są zmieniane.
- **y4 i y5 tuż powyżej M_cr:** próg zerowania jest skokowy. Wynik może też być zły, jeśli program liczy przekrój zarysowany z udziałem stali ściskanej A_s2, której ja pomijam.
- **y5:** mnożnik 1,35 jest czysto empiryczny. Jeśli wynika z pełzania albo z obciążenia, może zależeć od wejść spoza próbki.
- **Wartości skrajne:** bardzo małe d − d₂, bardzo duże A_s2 przy małym A_s, bardzo gęste strzemiona albo wąskie przekroje, w których t_ef ≥ b, dają tam Ak = 0, więc y3 = 0.