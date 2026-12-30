## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, H = b.x2, d = b.x3, a2 = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const fyd = 434.78, k = 700, c87 = 0.87;
  // y1: nośność na zginanie, przekrój prostokątny zbrojony dwustronnie
  const a = 0.571429 * B * f, T = As * fyd, q = k * As2;
  let x = (T - As2 * fyd) / a;
  let Cs = As2 * fyd;
  if (x * (k - fyd) < k * a2) {
    const p = q - T;
    x = (Math.sqrt(p * p + 4 * a * q * a2) - p) / (2 * a);
    Cs = q * (x - a2) / x;
  }
  const y1 = Math.max(a * x * (d - 0.4 * x) + Cs * (d - a2), 0) / 1e6;
  // y2: ścinanie, min(strzemiona, krzyżulce betonowe), 1 <= cot(theta) <= 2
  const A = b.x8 * d * 3.913e-4;
  const Bm = Math.max(3.85713e-4 - 1.54287e-6 * f, 0) * f * B * d;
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
  const EIg = (10577 + 86.5 * f) * B * Math.pow(H, 3);
  const y5 = M * b.x14 * b.x14 * (zt / (1.0577e6 * As * d * d) + (1 - zt) / EIg);
  return { y1, y2, y3, y4, y5 };
}
```

Kontrola na wierszu 1 dla y1: x ≈ 61,7 mm, Cs ≈ 238 kN, wynik M ≈ 230,2 kNm. Wartość w tabeli to 230.

## 2. Pochodzenie wzorów

- **y1:** Postać pochodzi z wiedzy ogólnej. Jest to nośność na zginanie przekroju żelbetowego zbrojonego dwustronnie według Eurokodu 2 (EN 1992-1-1): prostokątny blok naprężeń 0,8x z wartością η·fcd = 0,85·fck/1,5. Stal ma fyd = 500/1,15, a uplastycznienie zbrojenia ściskanego sprawdzam przez warunek odkształceń z Es·εcu = 700. Stałe dopasowałem do danych.
- **y2:** Postać pochodzi z EN 1992-1-1, p. 6.2.3. Nośność to minimum z VRd,s (strzemiona, z = 0,9d, fywd) i VRd,max (ν = 0,6(1 − fck/250)). Kąt θ jest dobierany optymalnie w zakresie cot θ ∈ [1; 2]. Sposób przejścia między reżimami ustaliłem z danych.
- **y3:** Postać pochodzi z EN 1992-1-1, p. 6.3.2: zastępczy przekrój cienkościenny o grubości t = A/u. Nośność wynika ze strzemion i zbrojenia podłużnego (TRd ∝ Ak·√(Asw/s · ΣAsl/uk)). Ograniczenie stopnia zbrojenia podłużnego oraz współczynnik dopasowałem do danych.
- **y4:** Postać pochodzi z EN 1992-1-1, p. 7.3.4: wk = sr,max·(εsm − εcm), gdzie sr,max = 3,4c + 0,425·k1·k2·φ/ρeff. Zerowanie dla momentu poniżej momentu rysującego ustaliłem z danych (y4 = 0 w części wierszy). Stałe, w tym próg 0,87, dopasowałem do danych.
- **y5:** Postać pochodzi z EN 1992-1-1, p. 7.4.3, wzór 7.18. Jest to interpolacja ζ = 1 − β(Mcr/M)² między sztywnością przekroju niezarysowanego i zarysowanego. Ugięcie liczę jako ∝ M·L². Uproszczone sztywności (stan II przez As·d², moduł betonu zależny liniowo od f) przyjąłem z danych.

## 3. Przypadki, w których wzór może być zły

- **Bardzo duże zbrojenie rozciągane (x6), y1:** strefa ściskana wychodzi wtedy poza przekrój albo stal się nie uplastycznia. Model zakłada uplastycznienie stali rozciąganej, więc może zawyżyć wynik (strona niebezpieczna).
- **Bardzo wysoka klasa betonu (f > 50), y1 i y2:** EC2 zmienia wtedy λ, η i εcu, czego model nie uwzględnia. Dla y2 przy f bliskim 250 współczynnik ν spada do zera.
- **Bardzo gęste lub bardzo rzadkie strzemiona (x8/x9), y2 i y3:** blisko granicy cot θ = 1 lub 2 przejście między reżimami jest przybliżone. Nie ma też minimum zbrojenia na ścinanie.
- **Przekroje bardzo smukłe lub kwadratowe (B ≪ H lub B ≈ H), y3:** grubość ścianki t i obwód uk mogą odbiegać od definicji programu, w tym od ograniczenia t ≥ 2·otulina.
- **Moment x15 bliski momentowi rysującemu, y4 i y5:** przy r ≈ 0,87 y4 skacze z zera do wartości dodatniej. Mała pomyłka progu daje dużą karę, przy czym wynik 0 zamiast wartości dodatniej leży po stronie niebezpiecznej.
- **Bardzo małe otulenie H − d lub d bliskie H:** wyrażenie Math.max(H − d, 1) chroni tylko przed dzieleniem przez zero. Przy takiej geometrii ρeff i szerokość rys są niewiarygodne.
- **Duże rozpiętości lub momenty poza zakresem danych, y5:** pomijam pełzanie i dokładny moment bezwładności stanu II, więc błąd rośnie przy słabym zbrojeniu (As małe, ζ bliskie 1).
- **Wejścia x11, x12 i x13 poza zakresem:** wpływają tylko na y4 (otulina x13, średnica x10) albo są pominięte. Jeśli program używa ich gdzie indziej, na przykład x12 jako rozstawu, w nowych przypadkach może pojawić się nieuwzględniony efekt.