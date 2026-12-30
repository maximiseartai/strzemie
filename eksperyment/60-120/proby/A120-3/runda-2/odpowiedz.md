## 1. Kod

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

## 2. Skąd postać wzorów

- **y1 (nośność na zginanie):** wzór pochodzi z wiedzy ogólnej. To prostokątny blok naprężeń według Eurokodu 2 (fyd = 500/1,15, fcd = fck/1,5) dla przekroju zbrojonego pojedynczo. Stałe dopasowałem do danych.
- **y2 (nośność na ścinanie):** wzór pochodzi z EN 1992-1-1, p. 6.2.3. Bierze mniejszą z wartości VRd,s (strzemiona, z = 0,9d) i VRd,max ze zmiennym kątem θ (cotθ od 1 do 2, ν = 0,6(1 − fck/250)). Oba reżimy, w tym nasycenie, widać w danych.
- **y3 (nośność na skręcanie):** wzór pochodzi z EN 1992-1-1, p. 6.3.2, czyli z modelu cienkościennego przekroju zastępczego. Bierze mniejszą z nośności strzemion i zbrojenia podłużnego przy optymalnym cotθ. Grubość ścianki i stałe dopasowałem do danych.
- **y4 (szerokość rys):** wzór pochodzi z EN 1992-1-1, p. 7.3.4. Używa sr,max (wzór 7.11, a przy dużym rozstawie prętów 1,3(h − x)) oraz εsm − εcm z dolną granicą 0,6σs/Es. Wartość 0 przyjmuje, gdy moment x15 nie przekracza momentu rysującego Mcr. Próg Mcr i postać wzoru znalazłem w danych.
- **y5 (ugięcie):** wzór pochodzi z wiedzy ogólnej i z EN 1992-1-1, p. 7.4.3. Krzywizna jest interpolowana między stanem niezarysowanym i zarysowanym ze współczynnikiem ζ = 1 − 0,5(Mcr/M)², a ugięcie jest proporcjonalne do L²·krzywizna. Moduł sprężystości betonu zależy od fck w postaci (fck + 8)^0,3, a stałe dopasowałem do danych.

## 3. Kiedy wzór może być zły

- **y1 przy dużym zbrojeniu ściskanym (x7 ≫ x6):** pomijam zbrojenie ściskane, więc wynik jest zaniżony o 3–9% (np. przypadki z x7 = 1256,6). Ten błąd leży po bezpiecznej stronie.
- **y1 przy bardzo dużym stopniu zbrojenia:** nie sprawdzam, czy stal osiąga granicę plastyczności (przekrój przezbrojony). Wtedy wynik może być zawyżony, czyli po stronie niebezpiecznej.
- **y2 przy bardzo małym zbrojeniu na ścinanie:** nie uwzględniam nośności betonu bez strzemion (VRd,c), więc wynik może być zaniżony.
- **y3 przy bardzo smukłych lub bardzo małych przekrojach:** grubość ścianki zastępczej t i ograniczenia bt, ht ≥ 1 są przybliżone.
- **y4 w pobliżu progu Mcr:** mały błąd Mcr przestawia wynik między 0 a wartością dodatnią. Przy niestandardowym otulinie lub średnicy prętów może też zmienić się wybór gałęzi sr.
- **y5 przy momentach bliskich Mcr i poza zakresem rozpiętości z danych:** kształt interpolacji jest wtedy wrażliwy. Nie uwzględniam też pełzania ani skurczu, jeśli program je liczy.
- **Wszystkie wyniki przy fck poza zakresem 20–50 MPa:** stałe dopasowane do danych mogą wtedy nie pasować.