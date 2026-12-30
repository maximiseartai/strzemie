## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, As2 = b.x7, M = b.x15;
  const f = 4.3478e-4, c7 = 7e-4;
  const BD = B * d;
  // y1: zginanie, blok paraboliczno-prostokątny, zgodność odkształceń dla As2
  const a = 5.782e-7 * B * fck;
  const Fs = As * f;
  const p = c7 * As2 - Fs;
  const v = 1.4e-3 * a * d2;
  const u = Math.sqrt(p * p + 2 * v * As2) - p;
  const C2 = As2 * Math.min(f, c7 - v / Math.max(u, 1e-12));
  const x = Math.max(0, Math.min((Fs - C2) / a, 0.617 * d));
  const y1 = Math.max(0, a * x * (d - 0.416 * x) + C2 * (d - d2));
  // y2: ścinanie, zmienny kąt krzyżulca (cot 1..2)
  const A = b.x8 * d * 3.913e-4;
  const V = Math.max(0, BD * fck * (3.857e-4 - 1.543e-6 * fck));
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(Math.max(0, m * (V - m))));
  // y3: skręcanie, strzemiona i pręty podłużne (cot 1..2)
  const hd = h - d;
  const t = Math.max(B * h / (B + h) / 2, 2 * hd);
  const bk = Math.max(B - t, 0), hk = Math.max(h - t, 0);
  const K = bk * hk * 8.6956e-4;
  const tl = Math.min(As, As2) / Math.max(bk + hk, 1e-9);
  const ts = b.x8 / b.x9 / 1000;
  const y3 = Math.max(0, K * Math.min(tl, 2 * ts, Math.sqrt(tl * ts)));
  // SGU: przekrój zarysowany, obciążenie długotrwałe
  const r = 40.93 * As / (BD * Math.pow(fck, 0.2387));
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const s = M / (As * (d - xc / 3));
  const g = Math.pow(fck, 0.6667);
  const gW = g * B * h * h;
  const q = gW / (M * 1.82e7);
  const L2 = b.x14 * b.x14;
  let y4 = 0;
  let y5 = Math.max(0, 1045 * L2 * (M / h + 3.98e-5 * (As - As2)) / gW);
  if (q < 1) {
    const rq = As / (B * Math.max(Math.min(7.5 * hd, h - xc), 1e-9));
    const e = Math.max(s - 4.4e-8 * g / rq, 0.6 * s);
    y4 = Math.max(0, (17 * (b.x13 + b.x11) + 0.28333 * b.x10 / rq) * e);
    y5 = Math.max(0, 0.3657 * L2 * s / (d - xc) * (2 - q * q) / (1 + 0.15 * As2 / As));
  }
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd postać wzorów

- **y1 (nośność na zginanie, kNm):** Postać pochodzi z Eurokodu 2 (PN-EN 1992-1-1). Użyłem bloku paraboliczno-prostokątnego (0,81·x·fcd, ramię 0,416·x), fyd = fyk/1,15, εcu = 3,5‰ i zgodności odkształceń dla zbrojenia ściskanego. Stałe dopasowałem do danych.
- **y2 (ścinanie, kN):** Model kratownicy o zmiennym kącie krzyżulców z EC2 6.2.3 (cotθ w przedziale 1–2). VRd,s = Asw/s·z·fywd·cotθ, a VRd,max zawiera ν = 0,6(1 − fck/250). Przejście między reżimami jest optymalizacją kąta: wynik przestaje rosnąć przy cotθ = 2.
- **y3 (skręcanie, kNm):** Wzór z EC2 6.3.2. Przyjąłem przekrój cienkościenny zastępczy tef = A/u, Ak = (b − t)(h − t), a jako wynik minimum ze strzemion, prętów podłużnych i ich średniej geometrycznej (dowolny kąt θ). Postać ustaliłem na podstawie danych.
- **y4 (szerokość rysy, mm):** Wzór z EC2 7.3.4: wk = sr,max·(εsm − εcm). sr,max = 3,4c + 0,425·k1k2·φ/ρp,eff, hc,eff = min(2,5(h − d), (h − x)/3). Sprawdzam warunek rysowania przez fctm ∝ fck^(2/3). Jeśli przekrój nie jest zarysowany, wynik wynosi 0.
- **y5 (ugięcie, mm):** Interpolacja zarysowany/niezarysowany (ζ = 1 − β(Mcr/M)²) z EC2 7.4.3, z krzywizną 1/r = εs/(d − x) i współczynnikiem L². Wpływ zbrojenia ściskanego i współczynnik pełzania (obciążenie długotrwałe) dopasowałem do danych.

## 3. Kiedy wzór może być zły

- Bardzo duże zbrojenie rozciągane (x > 0,617d). Ucinam strefę ściskaną zamiast liczyć z obniżonym naprężeniem w stali, więc y1 może być zawyżone.
- Bardzo duże As2 przy małym As oraz duże d2/d. Zbrojenie ściskane może wtedy pracować w zakresie sprężystym lub być rozciągane, więc y1 jest niepewne.
- Beton wysokiej klasy (fck > 50 MPa). EC2 zmienia wtedy εcu, n i współczynniki bloku, a wzór tego nie uwzględnia. Dotyczy y1, y2, y4 i y5.
- Granica rysowania (q ≈ 1). Wartości y4 i y5 przeskakują skokowo, więc mały błąd fctm daje duże błędy względne.
- Bardzo wąskie lub płaskie przekroje: t ≥ B lub h, Ak ≈ 0. Wtedy y3 może spaść do 0.
- Małe M w porównaniu z Mcr. Dla y5 w reżimie niezarysowanym wzór jest przybliżony.
- Bardzo duże rozpiętości x14 i nietypowe otuliny x13. Współczynniki y4 i y5 są dopasowane tylko w zakresie danych.
- Bardzo gęste strzemiona (x9 = 2 przy dużym x8). Wtedy y2 jest ograniczone wyłącznie przez VRd,max, a stałą ν dopasowałem przybliżenie.