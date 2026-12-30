## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, H = b.x2, d = b.x3, a2 = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const fyd = 434.78, k = 700, c87 = 0.87;
  // y1: nośność na zginanie, przekrój prostokątny z dwustronnym zbrojeniem
  const a = 0.8 * B * f / 1.4, T = As * fyd, q = k * As2;
  let x = (T - As2 * fyd) / a;
  let Cs = As2 * fyd;
  if (x * (k - fyd) < k * a2) {
    const p = q - T;
    x = (Math.sqrt(p * p + 4 * a * q * a2) - p) / (2 * a);
    Cs = q * (x - a2) / x;
  }
  const y1 = Math.max(a * x * (d - 0.4 * x) + Cs * (d - a2), 0) / 1e6;
  // y2: ścinanie, strzemiona i ściskane krzyżulce betonowe, 1 <= cot(theta) <= 2
  const A = b.x8 * d * 3.913e-4;
  const Bm = Math.max(0.42857 - 0.0017143 * f, 0) * f * B * d * 0.0009;
  const y2 = Math.min(2 * A, Bm < 2 * A ? Bm / 2 : Math.sqrt(A * Math.max(Bm - A, 0)));
  // y3: skręcanie, zastępczy przekrój cienkościenny
  const s1 = B + H, t = B * H / (2 * s1);
  const sw = b.x8 / 1000 / b.x9;
  const sl = (As + As2) / (2 * Math.max(s1 - 2 * t, 1));
  const y3 = 7.391e-4 * (B - t) * (H - t) * Math.sqrt(sw * Math.min(sl, 4 * sw));
  // y4: szerokość rys pod momentem x15
  const M = b.x15 * 1e6, fct6 = 0.05 * Math.pow(f, 0.667);
  const Mc = fct6 * B * H * H;
  const re = As / (2.5 * B * Math.max(H - d, 1));
  const ss = M / (c87 * As * d);
  const r = Mc / M;
  const y4 = r < c87 ? (1.79e-5 * b.x13 + 8.95e-7 * b.x10 / re) * Math.max(ss - 2.4 * fct6 / re, 0.6 * ss) : 0;
  // y5: ugięcie, interpolacja między stanem I i II
  const zt = Math.max(1 - 0.5 * r * r, 0);
  const EIg = (10577 + 86.5 * f) * B * H * H * H;
  const y5 = M * b.x14 * b.x14 * (zt / (1.0577e6 * As * d * d) + (1 - zt) / EIg);
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Pochodzenie wzorów

- **y1:** Postać pochodzi z wiedzy ogólnej, czyli z modelu przekroju żelbetowego według Eurokodu 2 (EN 1992-1-1). Przyjąłem prostokątny blok naprężeń 0,8x, fcd = fck/1,4, fyd = 500/1,15 i εcu = 3,5‰. Gdy zbrojenie ściskane nie osiąga granicy plastyczności, x liczę z równania kwadratowego. Próg 2,64·a2 wynika z warunku (700 − fyd)·x < 700·a2. Sprawdzenie na wierszu 1 daje 230,3 przy wartości 230.
- **y2:** Wzór pochodzi z EC2 §6.2.3. VRd,s = Asw/s·z·fywd·cotθ porównuję z VRd,max, gdzie ν = 0,6(1 − fck/250). Kąt cotθ ograniczam do zakresu 1–2, a jeśli to możliwe, dobieram go tak, by obie nośności były równe. Stałe dopasowałem do danych.
- **y3:** Postać pochodzi z EC2 §6.3.2 (przekrój cienkościenny zastępczy, Ak, uk, zbrojenie strzemionami i podłużne). Grubość ścianki i współczynnik dobrałem z danych. Wyniki są tylko przybliżone.
- **y4:** Wzór pochodzi z EC2 §7.3.4: wk = sr,max·(εsm − εcm), gdzie sr,max = 3,4c + 0,425·k1·φ/ρeff, przy kt = 0,4 i ograniczeniu 0,6σs/Es. Zero wynika z warunku, że rysy nie powstają, gdy M < Mcr. Stałe dopasowałem do danych.
- **y5:** Wzór pochodzi z EC2 §7.4.3, czyli z interpolacji ζ = 1 − β(Mcr/M)² między sztywnością przekroju niezarysowanego i zarysowanego. Sztywność zarysowaną uprościłem do Es·As·d²·const, a współczynnik obciążenia przy L² dopasowałem do danych.

## 3. Przypadki, w których wzór może zawieść

- **Bardzo duże zbrojenie (As):** gdy stal rozciągana nie uplastycznia się (x/d > ~0,62), y1 zostanie zawyżone, bo brakuje reżimu przezbrojenia.
- **Wysokie fck (> 50 MPa):** EC2 zmienia wtedy λ, η i εcu, a wzór tego nie uwzględnia. Dotyczy to y1, y2, y4 i y5.
- **y3:** zastosowane uproszczenie może dawać błędy około 10–20%, zwłaszcza przy bardzo smukłych lub bardzo płaskich przekrojach oraz przy dominacji zbrojenia podłużnego albo strzemion.
- **y4 w pobliżu progu Mcr:** przy r ≈ 0,87 wynik przeskakuje z zera do wartości dodatniej, więc możliwy jest duży błąd względny. Dotyczy to też bardzo małej otuliny lub bardzo dużego H − d, które zmieniają ρeff.
- **y5:** sztywność stanu II jest uproszczona. Błąd może rosnąć przy bardzo małym lub bardzo dużym stopniu zbrojenia oraz przy L/d daleko poza zakresem danych.
- **y2 przy bardzo gęstych strzemionach:** wynik zależy od poprawności stałych dla VRd,max, a tych w danych jest niewiele.