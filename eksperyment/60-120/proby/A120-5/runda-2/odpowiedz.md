1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, L = b.x14, fy = 434.78;
  const M = b.x15 * 1e6, a = 0.5714 * B * f;
  const x = Math.min(As * fy / a, d);
  const y1 = Math.max(a * x * (d - 0.4 * x) / 1e6, 0);
  const nf = Math.max(f * (0.4286 - f / 583), 0);
  const q = 341.5 * b.x11 * b.x11 / b.x12;
  const r = B * nf / (b.x9 * q), V = b.x9 * q * 9e-4 * d;
  const c = Math.min(Math.sqrt(Math.max(r - 1, 1)), 2);
  const y2 = c * V * Math.min(1, r / (1 + c * c));
  const t = Math.max(B * h / (B + h) / 2, 2 * (b.x13 + b.x11) + b.x10);
  const bk = Math.max(B - t, 0), hk = Math.max(h - t, 0), Ak = bk * hk;
  const ft = 0.3 * Math.pow(f, 0.6667);
  const y3 = Ak * Math.max(t * ft, Math.min(2 * q, b.x10 * b.x10 * 1366 / (bk + hk + 1), t * nf)) / 1e6;
  const aL = 45 / Math.pow(f + 8, 0.3), W = B * h * h;
  const Mcr = ft * W / 5.6, I1 = W * h / 10.5, cr = M > Mcr;
  const n = aL * As / (B * d), k = Math.sqrt(n * (n + 2)) - n, xc = k * d;
  const ss = M / (As * Math.max(d - xc / 3, 1));
  const g = B * Math.abs(h - d) / As;
  const e1 = Math.max(ss - ft * g, 0.6 * ss);
  const y4 = cr ? e1 * (1.7e-5 * (b.x13 + b.x11) + 2.125e-6 * b.x10 * g) : 0;
  const m = Mcr / M, zt = cr ? 1 - 0.5 * m * m : 0;
  const dx = d - xc;
  const I2 = B * xc * xc * xc / 3 + aL * As * dx * dx;
  const y5 = 0.52 * b.x15 * L * L * aL * (zt / I2 + (1 - zt) / I1);
  return { y1, y2, y3, y4, y5 };
}
```

2. Skąd postać wzorów

- **y1, nośność na zginanie [kNm]:** postać wzięłam z ogólnej wiedzy o Eurokodzie 2. Jest to prostokątny blok naprężeń w betonie, a stal płynie przy fyd = 500/1,15. Współczynniki 0,5714 i 0,4 dopasowałam do danych. Wzór sprawdziłam na kilku wierszach, np. drugi wiersz daje 58,0 przy 58,006. W pierwszym wierszu wychodzi 224,7, a w danych jest 230. Rozbieżność prawdopodobnie bierze się ze zbrojenia ściskanego x7, którego wzór nie uwzględnia.
- **y2, nośność na ścinanie [kN]:** postać pochodzi z EC2 6.2.3, czyli metody zmiennego nachylenia krzyżulców. Nośność strzemion to n·Asw·fyw·z·cotθ, cotθ jest ograniczone do 2, a ograniczenie od krzyżulców betonowych zależy od ν·fcd. Stałe dopasowałam do danych. Kontrola na drugim wierszu daje 274,3 przy 274,24.
- **y3, nośność na skręcanie [kNm]:** postać pochodzi z EC2 6.3.2, czyli z przekroju cienkościennego zastępczego o grubości t i polu Ak. Wynik to minimum z nośności strzemion, podłużnych prętów (x10) i krzyżulców betonowych. Dolną granicę daje moment rysujący. Szczegóły progów dobrałam z danych.
- **y4, szerokość rys [mm]:** postać pochodzi z EC2 7.3.4. Odstęp rys zależy od otuliny i średnicy pręta, odkształcenie liczę ze wzoru (σs − kt·fct/ρeff)/Es z dolnym ograniczeniem 0,6·σs/Es. Wynik jest równy 0, gdy przekrój się nie zarysował (M < Mcr). Stałe pochodzą z danych.
- **y5, ugięcie [mm]:** postać pochodzi z EC2 7.4.3, czyli z interpolacji ζ między przekrojem niezarysowanym i zarysowanym, z ζ = 1 − 0,5·(Mcr/M)². Ugięcie liczę jak dla belki swobodnie podpartej, ze współczynnikiem 0,52 ≈ 5/48·5. Moduł efektywny przez aL i stałe dopasowałam do danych.

3. Kiedy wzór może być zły

- **Belki z dużym zbrojeniem ściskanym x7:** y1 może być wtedy zaniżone o kilka procent, co jest bezpieczne.
- **Bardzo duże zbrojenie rozciągane, gdy x zbliża się do d:** wzór nie sprawdza warunku, że stal płynie (x/d > ok. 0,45), więc y1 może być zawyżone.
- **Beton wysokiej klasy (fck > 50) lub bardzo niskiej:** wzór ν = f(fck) jest wtedy ekstrapolowany, co dotyczy y2, y3 i e1 w y4.
- **Bardzo gęste lub bardzo rzadkie strzemiona:** przy przejściu między reżimem strzemion a reżimem krzyżulców (r ≈ 1 + c²) y2 i y3 są obarczone największym błędem.
- **Przekroje bardzo małe lub smukłe, gdy t ≥ B lub t ≥ h:** wtedy Ak = 0 i y3 spada do 0, co jest bezpieczne, ale nierealne.
- **M bliskie Mcr:** y4 skacze wtedy z 0 do wartości dodatniej, a y5 zmienia się szybko, więc q może się mocno wahać. Zaniżenie y4 i y5 jest tu stroną niebezpieczną.
- **Bardzo długie belki lub bardzo duże obciążenia x15, poza zakresem danych:** wzór pomija wpływ pełzania i skurczu, jeśli program je uwzględnia, więc y5 może być zaniżone.