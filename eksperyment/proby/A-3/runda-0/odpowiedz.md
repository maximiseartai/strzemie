## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, f = b.x5, As = b.x6, w = b.x8, M = b.x15, fy = 434.78;
  const d = Math.min(b.x3, h);
  const bh = B * h, Bd = B * d, hd = h - d, s2 = B + h;
  // y1: nośność na zginanie MRd [kNm]
  const fc = 0.5786 * B * f;
  const F = As * fy;
  const y1 = Math.min(F * (d - 0.416 * Math.min(F / fc, d)), 0.46 * fc * d * d) / 1e6;
  // y2: nośność strzemion na ścinanie [kN], cot=2, ograniczona przez VRd,max
  const ws = w * d * 3.913e-4;
  const vm = Bd * f * Math.max(1 - f / 250, 0) * 3.857e-4;
  const y2 = Math.min(2 * ws, Math.sqrt(Math.max(ws * (vm - ws), ws * ws)), vm / 2);
  // y3: nośność na skręcanie [kNm]
  const t = Math.min(2 * Math.max(b.x4, hd, bh / (4 * s2)), bh / s2);
  const bk = B - t, hk = h - t;
  const a = w / (1e3 * b.x9);
  const l = Math.min(As, b.x7) / (bk + hk);
  const y3 = 8.696e-4 * bk * hk * Math.min(2 * a, Math.sqrt(a * l), l);
  // y4: szerokość rys [mm]
  const aL = 54.42 / (f + 8) ** 0.3;
  const ft = f ** (2 / 3);
  const n = aL * As / Bd;
  const x = d * (Math.sqrt(n * (n + 2)) - n);
  const hx = h - x;
  const sE = 5 * M / (As * (d - x / 3));
  const r = As / (B * Math.min(2.5 * hd, hx / 3));
  const eps = Math.max(sE - 6e-7 * ft / r, 0.6 * sE);
  const cc = b.x13 + b.x11, p = b.x10;
  const g = 2 * cc + p;
  const sr = B > g * (3.183 * As / (p * p) - 1.5) ? 1.3 * hx : 3.4 * cc + 0.17 * p / r;
  const bhh = bh * h;
  const Mc = 0.053 * ft * bhh;
  const cr = M > Mc;
  const y4 = cr ? sr * eps : 0;
  // y5: ugięcie [mm]
  const kc = 0.135 * sE / (d - x);
  const z = cr ? 1 - (Mc / M) ** 2 / 2 : 0;
  const u = 5 * M * aL / (bhh * h);
  const y5 = b.x14 * b.x14 * Math.max(z * kc, u);
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięła się postać wzorów

Dane rozpoznałem jako belkę żelbetową. x1 to b, x2 to h, x3 to d, x4 to otulina zbrojenia ściskanego, x5 to fck, x6 to As, x7 to As2, x8 to Asw/s w mm²/m, x9 to liczba cięć strzemion, x10 i x11 to średnice prętów i strzemion, x13 to otulina, x14 to rozpiętość L, a x15 to moment eksploatacyjny.

- **y1 (MRd):** Postać pochodzi z wiedzy ogólnej (EN 1992-1-1, blok naprężeń przy fyd = 500/1,15). Z danych dopasowałem fcd = fck/1,4 oraz ograniczenie ξ ≈ 0,62 w reżimie przezbrojonym, gdzie stal przestaje się uplastyczniać i wynik przestaje rosnąć.
- **y2 (VRd,s):** To wzór EN 1992-1-1 pkt 6.2.3, VRd,s = Asw/s·0,9d·fywd·cotθ z cotθ = 2. Zgodność z danymi jest dokładna. Po osiągnięciu VRd,max, przy ν = 0,6(1 − fck/250) i fcd = fck/1,4, wynik przestaje rosnąć, a cotθ maleje.
- **y3 (TRd):** To skręcanie wg EN 1992-1-1 pkt 6.3.2. Przyjąłem tef = max(A/u, 2·max(x4, h − d)) oraz pole stali podłużnej równe mniejszej z wartości As i As2. Kąt θ jest optymalny przy cot w przedziale 1…2, stąd min(2a, √(al), l). Te szczegóły dopasowałem z danych.
- **y4 (wk):** Postać pochodzi z EN 1992-1-1 pkt 7.3.4, z rozstawem rys 1,3(h − x) przy dużym rozstawie prętów. Z danych przyjąłem przekrój zarysowany z długotrwałym αe (φ = 2) oraz Mcr ≈ 1,06·fctm·W, poniżej którego wk = 0.
- **y5 (ugięcie):** Interpolację ζ przejąłem z EN 1992-1-1 pkt 7.4.3. Współczynniki 0,135 (stan zarysowany) i równoważne 0,08 (stan niezarysowany) są czysto empiryczne, dopasowane z danych. Wzór nie zawiera jawnie skurczu.

## 3. Przypadki, w których wzór może być zły

- **y1, duże As2 przy małym x:** wzór pomija zbrojenie ściskane, więc zaniża wynik o 2–8%.
- **y1, belki silnie przezbrojone:** wzór zaniża wynik o 5–17%. Pojedyncze przypadki w danych są niewyjaśnione i dla nich wzór zawyża wynik o około 8%.
- **y3, wąskie i wysokie przekroje:** gdy tef jest bliskie granicy A/u lub 2·x4, błąd wynosi około ±3%. Nie uwzględniłem TRd,max, co jest groźne przy bardzo gęstych strzemionach i niskim fck.
- **y4, M bliskie Mcr:** może dojść do błędnej klasyfikacji stanu zarysowany/niezarysowany, co daje karę bliską pełnej. To samo dotyczy przypadków na granicy reguły rozstawu prętów (5(c + φ/2)) oraz kilku warstw lub różnych średnic prętów.
- **y4, ogólnie:** pominięcie As2 oraz członu αeρ powoduje zawyżenie wyniku o 3–9%.
- **y5:** to najsłabszy wzór, z błędem rzędu ±20%. Wynik zawyża się przy dużym As2 (pominięte), a zaniża przy niskim fck i dużym L/h. Dla stanu niezarysowanego przy As2 > As ugięcie jest silnie zawyżone (pominięta krzywizna skurczowa).
- **Wejścia nierealne:** dotyczy to fck > 50 (inne εcu, ν i Ecm), fck > 250 (y2 = 0) oraz d ≥ h. Wzory są chronione przed wartościami ujemnymi, ale ich wyniki nie mają wtedy sensu fizycznego.