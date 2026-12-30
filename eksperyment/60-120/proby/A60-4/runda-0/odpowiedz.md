## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, fck = b.x5, As = b.x6, A2 = b.x7;
  const fy = 434.78;
  // y1: nośność na zginanie, przekrój podwójnie zbrojony, parabola-prostokąt
  const k = 0.53967 * B * fck;
  const w = 700 * A2;
  const p = w - As * fy;
  let x = (Math.sqrt(p * p + 4 * k * w * a) - p) / (2 * k);
  let s2 = 700 * (x - a) / x;
  if (s2 > fy) { s2 = fy; x = (As - A2) * fy / k; }
  const y1 = Math.max(k * x * (d - 0.416 * x) + A2 * s2 * (d - a), 0) / 1e6;
  // y2: ścinanie, strzemiona, cot(theta) w zakresie 1..2 oraz ograniczenie VRd,max
  const V1 = b.x8 * d * 3.913e-4;
  const K = B * d * (1 - fck / 250) * fck * 3.857e-4;
  const m = Math.min(V1, K / 2);
  const y2 = Math.min(2 * V1, Math.sqrt(m * (K - m)));
  // y3: skręcanie (strzemiona i zbrojenie podłużne), tef = max(A/u, 2a)
  const t = Math.max(B * h / (2 * (B + h)), 2 * a);
  const u1 = B - t, u2 = h - t;
  const aw = b.x8 / b.x9 / 1000;
  const g = As / Math.max(u1 + u2, 1);
  const y3 = Math.max(u1 * u2 * Math.min(2 * aw, Math.sqrt(aw * g), g), 0) * 1.2297e-3 / Math.sqrt(b.x9);
  // y4: rysy wk, y5: ugięcie (x15 = moment eksploatacyjny)
  const E2 = 5513 * (fck + 8) ** 0.3;
  const n = 1e5 / E2;
  const fct = 0.3 * fck ** 0.6667;
  const r = n * As / (B * d);
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const zz = d - xc / 3;
  const M = b.x15 * 1e6;
  const ip = 2.5 * B * a / As;
  const az = As * zz;
  const ss = M / az;
  const es = Math.max(ss - 0.4 * fct * (ip + n), 0.6 * ss) * 5e-6;
  const cr = M * 5 > fct * B * h * h;
  const y4 = cr ? (3.4 * (b.x13 + b.x11) + 0.17 * b.x10 * ip) * es : 0;
  const y5 = M * b.x14 * b.x14 / (cr ? 1.2e6 * az * (d - xc) : E2 * B * h ** 3);
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięły się wzory

Interpretacja danych: x6 to As, x7 to As2, x4 = h − d (przyjmowane też jako d2), x8 = Asw/s w mm²/m, x9 to liczba cięć strzemion, x15 to moment eksploatacyjny, x14 to rozpiętość L.

- **y1:** postać wzoru wzięłam z Eurokodu 2 (EC2): wykres parabola-prostokąt (współczynniki 0,8095 i 0,416), fyd = 500/1,15, εcu = 0,0035 i zgodność odkształceń stali ściskanej. Wzór zweryfikowałam ręcznie na wierszach 1, 2, 3, 10, 11, 12 i 19; błąd był poniżej 1%.
- **y2:** postać pochodzi z EC2, wzór 6.8 i 6.9, z cotθ w zakresie 1–2 i z = 0,9d. Z danych wynika, że w VRd,max program używa fck/1,4. Wzór zweryfikowałam ręcznie na wierszach 1, 2, 9, 10, 12 i 22.
- **y3:** postać pochodzi z EC2, punkt 6.3: Ak, tef = max(A/u, 2a), równowaga strzemion i zbrojenia podłużnego 2As. Wiersze 1 i 4 zgadzają się dokładnie. Dla 4 cięć zależności nie rozpoznałam, dlatego czynnik √2/√x9 jest dobrany empirycznie.
- **y4:** to rozwarstwienie rys według EC2 7.3.4 (Ecm, kt = 0,4, hc,ef = 2,5(h − d), c = otulina + strzemię). Próg zarysowania 1,2·fctm·W dobrałam z danych, z wierszy z y4 = 0. Wiersz 1 zgadza się z dokładnością 1,4%.
- **y5:** model jest uproszczony z wiedzy ogólnej: 5ML²/(48EI), stan I albo II. Współczynnik około 1,6 (efekt długotrwały) dobrałam z danych. Ten wzór jest najmniej pewny.

## 3. Przypadki, w których wzór może być zły

- **y5:** element niezarysowany przy małym M, np. wiersz 59, gdzie q ≈ 0,6 (strona niebezpieczna). Prawdziwy program ma prawdopodobnie pełzanie, skurcz i interpolację ζ.
- **y3:** przy x9 > 2 błąd wynosi do około ±25%, bo nie rozpoznałam, jak program traktuje wewnętrzne strzemiona. Nie uwzględniłam też TRd,max ani interakcji z V.
- **y4:**
  - Przy rzadkim rozstawie prętów (s > 5(c + φ/2)) EC2 każe przyjąć sr = 1,3(h − x). Wzór tego nie robi i zaniża wynik, np. w wierszu 21 około dwukrotnie.
  - Przy M blisko progu zarysowania wzór może błędnie zwrócić 0.
- **y1:**
  - Przekroje silnie przezbrojone (x/d > 0,6): program, tak jak wzór, zakłada uplastycznienie stali.
  - Przypadek, gdy stal As2 jest rozciągana (x < a): błąd około 1–2%.
  - fck > 50: zmieniają się parametry bloku naprężeń.
- **Wszystkie wyniki:** d2 ≠ h − d, czyli niesymetryczne otuliny, oraz wejścia skrajne, np. fck > 250 albo 2a > b. W takich przypadkach funkcja zwraca liczby skończone, ale fizycznie bez sensu.