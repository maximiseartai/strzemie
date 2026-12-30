## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, A2 = b.x7, M = b.x15, L = b.x14;
  const ft = 3e-7 * f ** 0.6667, Bf = B * f, BH = B * h, a = h - d;
  const Tm = As * 4.3478e-4;
  const y1 = Math.max(Tm * (d - 7e5 * Tm / Bf), 0);
  const r = Bf * Math.max(0.9857 - f / 253.6, 0) / b.x8;
  const y2 = b.x8 * d * 3.913e-4 * Math.min(Math.sqrt(Math.max(r - 1, 1)), 2, r / 2);
  const t = Math.max(BH / (2 * (B + h)), 2 * a);
  const Bt = Math.max(B - t, 1), ht = Math.max(h - t, 1);
  const as = 6.83e-4 * b.x11 * b.x11 / b.x12;
  const al = 8.6956e-4 * Math.min(As, A2) / (Bt + ht);
  const y3 = Math.max(ft * t, Math.min(Math.sqrt(as * al), 2 * as, al)) * Bt * ht;
  const E = 2.179e-3 * f + 0.02923, ae = 1.92 / E;
  const S = As + A2, Sd = As * d + A2 * b.x4, P = ae * S;
  const x = (Math.sqrt(P * P + 2 * B * ae * Sd) - P) / B;
  const dq = d - x / 3, I2 = ae * As * (d - x) * dq;
  const W = BH * h, Mcr = 0.1755 * ft * W, cr = M > Mcr;
  const ri = B * Math.min(7.5 * a, h - x) / As, ss = M / (As * dq);
  const e = Math.max(ss - ft * (ri / 7.5 + 2.4), 0.6 * ss);
  const y4 = cr ? Math.max(e * (17 * (b.x13 + b.x11) + 0.2833 * b.x10 * ri), 0) : 0;
  const k1 = (M + 9.68e-5 * (Sd - S * h / 2)) / (0.0958 * W * h);
  const k2 = (M + 1.1e-4 * (Sd - S * x)) / I2;
  const zt = cr ? 1 - 0.83 * (Mcr / M) ** 2 : 0;
  const y5 = Math.max(L * L * (k1 + zt * (k2 - k1)) / E, 0);
  return { y1, y2, y3, y4, y5 };
}
```

Kod ma 120 działań, czyli dokładnie limit, oraz 23 stałe.

Wzory sprawdziłem ręcznie na kilkunastu wierszach, także skrajnych. Należą do nich wiersze z As' większym od As, wiersze nieuzbrojone na rysy oraz wiersze tuż nad momentem rysującym. Typowe błędy:
- y2 i y3: poniżej 0,1 %.
- y1: do 0,5 %, ale w wierszach z dużym As' wzór zaniża o 2–8 %, czyli po stronie bezpiecznej.
- y4: około ±3 %.
- y5: około −2 % do +8 %.

## 2. Skąd postać wzorów

- **y1 (nośność na zginanie, kNm):** prostokątny blok naprężeń w betonie przy fcd ≈ fck/1,4 i fyd = 500/1,15 (wiedza ogólna, schemat Eurokodu 2); współczynnik 0,7 dobrałem z danych.
- **y2 (nośność na ścinanie, kN):** model kratownicy ze zmiennym kątem θ z Eurokodu 2 (EN 1992‑1‑1, 6.2.3), z cotθ dobieranym w przedziale 1–2 tak, by zrównać VRd,s i VRd,max; z danymi zgadza się dokładnie.
- **y3 (nośność na skręcanie, kNm):** ścianka zastępcza z EN 1992‑1‑1, 6.3, z t = max(A/u, 2(h−d)); nośność to większa z dwóch wartości: rysującej (fctm·t·Ak) i stalowej min(√(as·al), 2as, al)·2Ak·fyd. Postać wyprowadziłem z danych.
- **y4 (szerokość rys, mm):** wzór na wk z EN 1992‑1‑1, 7.3.4 (kt = 0,4, sr,max = 3,4c + 0,17φ/ρeff); σs liczę w przekroju zarysowanym z długotrwałym αe i z uwzględnieniem As'. Rysa pojawia się, gdy M > 1,053·fctm·bh²/6 (próg dobrany z danych).
- **y5 (ugięcie, mm):** interpolacja ζ między stanem niezarysowanym i zarysowanym według EN 1992‑1‑1, 7.4.3, z pełzaniem (E_eff liniowe w fck) i skurczem (εcs ≈ 5,5·10⁻⁴). Uwzględniam też krzywiznę skurczową εcs·αe·S/I, dzięki której zbrojenie ściskane zmniejsza ugięcie. Postać pochodzi z Eurokodu 2, a stałe (E_eff, εcs, 0,83 w ζ) dopasowałem do danych.

## 3. Gdzie wzór może być zły

- **y1:**
  - Przekroje przezbrojone (x/d > 0,62): nie sprawdzam, czy stal rozciągana się uplastyczniła.
  - Bardzo duże As' przy małym As: wzór zaniża wynik do około 8 %.
- **y2:** gdy fck > 250, wynik wynosi 0. Nie uwzględniam też nośności VRd,c betonu bez strzemion.
- **y3:**
  - Pominąłem ograniczenie TRd,max przez miażdżenie betonu, więc przy bardzo gęstych strzemionach i niskim fck wynik może być zawyżony.
  - Przyjmuję, że zbrojenie podłużne jest rozłożone symetrycznie i liczę je jako 2·min(As, As').
  - fctm liczę wzorem dla fck ≤ 50, więc powyżej tej klasy wynik jest niepewny.
- **y4:**
  - M bardzo blisko momentu rysującego: próg jest ostry, więc błędna klasyfikacja daje 0 zamiast wartości lub odwrotnie.
  - Duże rozstawy prętów: brak ograniczenia sr,max ≤ 1,3(h−x).
  - Zbrojenie ściskane jest uproszczone, co daje odchyłkę 1–3 %.
- **y5:**
  - Wiersze tuż nad progiem rysy: wynik jest bardzo czuły na ζ.
  - Przekroje niezarysowane z bardzo dużym stopniem zbrojenia: moment bezwładności przybliżam jako 1,15·Ibrutto.
  - Wilgotność i grubość zastępcza mogą działać inaczej niż w mojej stałej E_eff(fck).
  - Smukłe belki, w których dominuje skurcz.
  - fck spoza zakresu 20–50.
- **Ogólnie:** dane wejściowe niefizyczne, np. d > h albo x4 > d, dają wynik nieujemny i skończony, ale bez sensu fizycznego.