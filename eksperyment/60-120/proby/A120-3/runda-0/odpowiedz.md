## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, A1 = b.x6, A2 = b.x7;
  const M = b.x15 * 1e6;
  const y1 = A1 * Math.max(0, d - A1 / (B * f) * 312.8) * 4.3478e-4;
  const z = 0.9 * d;
  const Vs = b.x8 * z * 4.3478e-4;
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
  const hx = Math.abs(h - x);
  const pw = Math.pow(f, 0.6667);
  const I0 = B * h * h;
  const Mcr = pw * I0 * 0.0525;
  const cr = M > Mcr;
  const ss = M / (A1 * (d - x / 3));
  const e = Math.max(h - d, 1);
  const p = A1 / (B * e);
  const fi = b.x10;
  const nb = A1 / (0.7854 * fi * fi);
  const sr = B > e * (5 * nb - 3) ? 1.3 * hx : 3.4 * (b.x13 + b.x11) + 0.425 * fi / p;
  const y4 = cr ? sr * Math.max(ss - 0.3375 * pw / p, 0.6 * ss) / 2e5 : 0;
  const q = Mcr / M;
  const zt = cr ? 1 - 0.5 * q * q : 0;
  const u = ss / (d - x) * 9.9e-7;
  const v = M * n / (I0 * h) * 1.688e-5;
  const y5 = b.x14 * b.x14 * (zt * u + (1 - zt) * v);
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd postać wzorów

Dane rozpoznałem jako belkę żelbetową liczoną według Eurokodu 2 (EC2). Przyjęte wartości: fyd = 500/1,15, fcd = fck/1,4. Wielkość x8 to Asw/s w mm²/m (sprawdziłem to z x9, x11 i x12).

- **y1 (nośność na zginanie):** postać pochodzi z wiedzy ogólnej o EC2 i z dopasowania do danych.
  - Program źródłowy liczy zgodność odkształceń z blokiem parabola-prostokąt (α = 0,8095, β = 0,416).
  - Ja zostawiłem tylko część dla zbrojenia rozciąganego. Daje to błąd od 0 do −9%, czyli po stronie bezpiecznej.
- **y2 (nośność na ścinanie):** wzór EC2 dla strzemion z ograniczeniem krzyżulca betonowego, odtworzony z danych.
  - VRd,s = Asw/s · 0,9d · fyd · cotθ, przy cotθ ≤ 2.
  - VRd,max = 0,6(1 − fck/250) · fck/1,4 · b · z · cotθ/(1 + cot²θ).
  - Wynik zgadza się praktycznie dokładnie.
- **y3 (nośność na skręcanie):** model EC2 z danych, cienkościenny przekrój zastępczy.
  - Grubość ścianki tef = max(A/u, 2·x4).
  - Nośność to minimum z dwóch warunków: strzemion (jedna gałąź) i zbrojenia podłużnego 2·min(As, As2), przy cotθ w przedziale [1, 2].
  - Na sprawdzonych wierszach błąd jest około 1%.
- **y4 (szerokość rys):** wzór EC2 7.3.4 z wiedzy ogólnej, ze stałymi dobranymi do danych.
  - sr,max jest zastępowane przez 1,3(h − x), gdy pręty są rozstawione rzadko.
  - Wynik wynosi 0, gdy moment jest poniżej 1,05·Mrys.
  - Wzór uprościłem, a stałe dobrałem do danych.
- **y5 (ugięcie):** krzywizna interpolowana współczynnikiem ζ (β = 0,5), czyli postać z EC2.
  - Współczynnik 1,9 dla stanu zarysowanego i 2,7 dla niezarysowanego dobrałem empirycznie.
  - Zastępują one nieznany w danych udział pełzania i skurczu.
  - Współczynniki są celowo zawyżone, bo zaniżenie y5 jest karane trzy razy mocniej.

## 3. Kiedy wzór może być zły

- **y1:**
  - Belki silnie przezbrojone (x > 0,62d), gdy zbrojenie rozciągane nie osiąga granicy plastyczności.
  - Duże As2 przy dużym As: wynik zaniżony do około 10%.
- **y2:**
  - Bardzo małe strzemiona, ponieważ nie uwzględniam VRd,c.
  - fck > 50, gdzie EC2 zmienia zależności.
- **y3:**
  - Przekroje bardzo wąskie lub o grubej otulinie (t bliskie b lub h).
  - Przypadki, w których mogłoby decydować TRd,max (pominąłem je).
- **y4:**
  - Niskie belki z dużą otuliną i grubymi prętami. W wierszu b = 250, h = 300 wynik wyszedł o około 40% za niski.
  - Wynik wokół progu zarysowania (M ≈ Mrys) skacze od zera do wartości dodatniej.
  - Rzadki rozstaw prętów: wynik zawyżony o około 10%.
- **y5:**
  - Skurcz i pełzanie uwzględniam tylko stałym mnożnikiem, więc błąd wynosi typowo ±30–50%.
  - Najgorzej jest przy dużym As2 (zawyżenie) i przy niezarysowanych belkach o niskim fck (zaniżenie).
- **Ogólnie:** dane spoza typowego zakresu, np. d ≥ h, fck > 50, bardzo długie lub krótkie przęsła.