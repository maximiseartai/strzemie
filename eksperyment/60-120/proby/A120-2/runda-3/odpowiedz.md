## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, A2 = b.x7, M = b.x15, L = b.x14;
  const ft = 3e-7 * f ** 0.6667;
  const Bf = B * f, BH = B * h, a = h - d;
  const k = 5.714e-7 * Bf, xy = As * 4.3478e-4 / k;
  const xu = Math.min(xy, 0.22 * xy + 0.481 * d, d);
  const y1 = k * xu * (d - 0.4 * xu);
  const r = Bf * Math.max(0.9857 - f / 253.6, 0) / b.x8;
  const y2 = b.x8 * d * 3.913e-4 * Math.min(Math.sqrt(Math.max(r - 1, 1)), 2, r / 2);
  const t = Math.max(BH / (2 * (B + h)), 2 * Math.max(a, b.x4));
  const Bt = Math.max(B - t, 1), ht = Math.max(h - t, 1);
  const as = 6.83e-4 * b.x11 * b.x11 / b.x12;
  const al = 8.6956e-4 * Math.min(As, A2) / (Bt + ht);
  const y3 = Math.min(Math.sqrt(as * al), 2 * as, al) * Bt * ht;
  const E = 2.179e-3 * f + 0.02923, ae = 1.92 / E;
  const S = As + A2, Sd = As * d + A2 * b.x4;
  const u = ae / B, v = u * S;
  const x = Math.sqrt(v * v + 2 * u * Sd) - v;
  const dq = d - x / 3, Z = As * dq;
  const W = BH * h, Mcr = 0.1755 * ft * W, cr = M > Mcr;
  const rj = B * Math.min(a, (h - x) / 7.5) / As;
  const ss = M / Z;
  const e = Math.max(ss - ft * (rj + 2.4), 0.6 * ss);
  const y4 = cr ? e * (17 * (b.x13 + b.x11) + 2.125 * b.x10 * rj) : 0;
  const k1 = (M + 1e-4 * (Sd - S * h / 2)) / (0.0958 * W * h);
  const k2 = (M + 1.1e-4 * (Sd - S * x)) / (ae * Z * (d - x));
  const zt = cr ? 1 - 0.83 * (Mcr / M) ** 2 : 0;
  const y5 = Math.max(L * L * (k1 + zt * (k2 - k1)) / E, 0);
  return { y1, y2, y3, y4, y5 };
}
```

Kod mieści się w limitach: 120 działań i 25 stałych (bez 0, 1, 2 i 1e-4).

## 2. Skąd postać wzorów

- **y1 (nośność na zginanie MRd):** Przyjąłem prostokątny blok naprężeń 0,8x i fcd = fck/1,4 (wiedza ogólna, EC2), a parametry ustaliłem z danych. Gdy x przekracza ξlim·d ≈ 0,617·d, stal rozciągana nie osiąga granicy plastyczności i wynik przestaje rosnąć. Ten reżim przybliżam wzorem x ≈ 0,22·x_pl + 0,481·d, dopasowanym do dokładnego rozwiązania odkształceniowego, które sprawdziłem ręcznie na wierszach z As ≈ 2400–4000. Zbrojenie ściskane pominąłem, żeby zmieścić się w limicie działań. Daje to wyłącznie niedoszacowanie, czyli stronę bezpieczną: od 0 do około 9 %, a w wierszu 400/500/442 około 5 %.
- **y2 (nośność na ścinanie VRd):** Wzór z EC2: VRd,s = (Asw/s)·z·fywd·cotθ, gdzie x8 = Asw/s w mm²/m, z = 0,9d, a cotθ jest optymalny w przedziale [1; 2] i ograniczony przez VRd,max. Zgodność sprawdziłem na wierszach z cotθ = 2 i z ograniczeniem przez ściskanie betonu (wiersz z x8 = 6031,9).
- **y3 (nośność na skręcanie TRd):** Model ścianki cienkiej z EC2 z optymalnym kątem θ i warunkiem min(√(as·al), 2as, al). Z danych wynika, że grubość tef = max(A/u, 2·max(h−d, x4)), bo wiersz 350/400/347 zgadza się dopiero przy x4. Człon rysujący TRd,c usunąłem dla limitu działań; daje to około −1 % w rzadkich przypadkach, po stronie bezpiecznej.
- **y4 (szerokość rys wk):** Postać z EC2 7.3.4: sr,max = 3,4c + 0,425·k1·k2·φ/ρeff oraz εsm−εcm z dolnym ograniczeniem 0,6σs/Es. Oś obojętna pochodzi z przekroju zarysowanego, liczonego z długotrwałym αe. Stałe zostały dopasowane do danych w poprzedniej wersji.
- **y5 (ugięcie długotrwałe):** Interpolacja EC2 między krzywizną fazy I i fazy II, ζ = 1 − β(Mcr/M)², plus krzywizna od skurczu εcs·αe·S/I. Pełny rachunek na wierszach niezarysowanych potwierdził, że skurcz z dużym zbrojeniem górnym silnie zmniejsza ugięcie: daje εcs ≈ 0,45‰. Stałe dopasowano empirycznie.

## 3. Kiedy wzór może być zły

- **y1:** belki z dużym zbrojeniem ściskanym w strefie usztywnionej strzemionami (s ≤ 15φ′) są niedoszacowane o kilka procent. Silnie przezbrojone przekroje (As·fy/(0,57·B·fck) > 1,3d) wychodzą poza przedział, na którym kalibrowałem przybliżenie x.
- **y2:** bardzo gęste strzemiona (r < 2) albo beton fck > 90 dla wzorów ν i fcd.
- **y3:** bardzo małe al przy dużym przekroju (pominięty człon TRd,c, niedoszacowanie). Dla wąskich belek, gdzie t ≈ B/2, przekrój zastępczy jest zdegenerowany.
- **y4:** moment tuż powyżej Mcr, gdzie wynik skacze od 0 do wartości dodatniej. Bardzo wysokie belki, gdzie rządzi 2,5a. Duże średnice prętów oraz otulenie poza zakresem danych.
- **y5:** silne zbrojenie górne (duży wpływ skurczu, kilka procent błędu w obie strony). M ≈ Mcr. Bardzo smukłe albo bardzo krótkie belki.
- **Nietypowe dane:** dla danych fizycznie niespójnych (x3 > x2, x4 > x3) y4 może wyjść ujemne, bo nie ma już miejsca na dodatkowe zabezpieczenie w limicie działań.