Najważniejsze ustalenia z danych:

- **Mapowanie wejść:**
  - x5 to wytrzymałość betonu fck.
  - x4 to odległość osi zbrojenia górnego od krawędzi.
  - x13 to otulina.
  - x8 = Asw/s·1000, więc jest zbędne.
  - x15 to moment eksploatacyjny w kNm.
- **Uwaga do poprzedniego kodu:** zakładał fck = x13 i a₂ = h−d, co było błędne.
- **Rozkład zera w y4:** y4 = 0 dokładnie wtedy, gdy x15 jest mniejsze od momentu rysującego.

## 1. Kod

```js
export function oblicz(b) {
  const bw = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fc = b.x5, As = b.x6, As2 = b.x7;
  const s = b.x12, L = b.x14, M = b.x15 * 1e6;
  // y1: zginanie, fcd = fck/1.4, blok 0.8x, stal gorna ze zgodnosci odksztalcen (moze byc rozciagana)
  const T = As * 434.78, a = bw * fc / 1.75, k = 700 * As2, p = k - T, a2 = 2 * a;
  let x = (Math.sqrt(p * p + 2 * a2 * k * d2) - p) / a2;
  const Cs = As2 * Math.min(700 - 700 * d2 / x, 434.78);
  const Cc = T - Cs;
  x = Cc / a;
  const y1 = Math.max(Cc * (d - 0.4 * x) + Cs * (d - d2), 0) / 1e6;
  // y2: scinanie, strzemiona + krzyzulec betonowy, cot w [1, 2]
  const w = 0.7854 * b.x11 * b.x11 / s, bd = bw * d;
  const Vs = b.x9 * w * d * 0.3913;
  const Vh = bd * fc * Math.max(250 - fc, 1) * 7.714e-7;
  const y2 = Math.min(2 * Vs, Vh, Math.sqrt(Vs * (2 * Vh - Math.min(Vs, Vh))));
  // y3: skrecanie, tef = 2*a2, strzemie 1 cieta, podluzne 2*min(As, As2), cot w [1, 2]
  const t2 = 2 * d2, bk = Math.max(bw - t2, 1), hk = Math.max(h - t2, 1);
  const R = Math.min(As, As2) / (w * (bk + hk));
  const y3 = bk * hk * w * Math.min(2, Math.sqrt(R), R) * 8.6956e-4;
  // y4, y5: stan uzytkowalnosci, modul dlugotrwaly (phi ok. 1.3)
  const aL = 32.84 / Math.pow(fc, 0.25);
  const f = 0.3 * Math.pow(fc, 0.6667), t = bw * h * h;
  const Mcr = 0.175 * f * t;
  const r = aL * As / bd;
  const xL = d * (Math.sqrt(r * (r + 2)) - r);
  const dx = d - xL, zc = d - xL / 3, ss = M / (As * zc);
  const g = bw * Math.max(h - d, 1) / As;
  const cr = M > Mcr;
  const y4 = cr ? (1.7e-5 * (b.x13 + b.x11) + 2.125e-6 * b.x10 * g) * Math.max(ss - f * (g + 2.4), 0.6 * ss) : 0;
  const q = Mcr / M;
  const z = cr ? 1 - q * q / 2 : 0;
  const y5 = 5.365e-7 * L * L * (z * (ss / dx + 60 / zc) + aL * (1 - z) * M / (t * h * 0.0958));
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}
```

## 2. Skąd postać wzorów

- **y1:** Schemat z wiedzy ogólnej (EC2, prostokątny blok naprężeń 0,8x, εcu·Es = 700 MPa, fyd = 500/1,15). Z danych ustaliłem fcd ≈ fck/1,4 oraz że stal górna bywa rozciągana. Sprawdziłem ręcznie trzy wiersze (1, 2 i 4) z błędem 0,1–0,2%.
- **y2:** Metoda zmiennego kąta krzyżulca z EC2 (VRd,s przy cotθ ≤ 2 i nośność krzyżulca betonowego), gdzie kąt wyznacza się z równości obu nośności. Współczynnik 0,6(1−fck/250)·fck/1,4 dopasowałem do danych. Zgodność jest dokładna w czterech sprawdzonych wierszach.
- **y3:** Nośność na skręcanie według EC2, metoda kratownicy przestrzennej. Z danych wyszły dwa elementy: tef = 2·x4 oraz zbrojenie podłużne liczone jako 2·min(As, As2). Wynik bierzemy jako minimum z nośności strzemion i prętów podłużnych przy cot ∈ [1, 2]. Błąd do około 2% w pięciu sprawdzonych wierszach.
- **y4:** Szerokość rys według EC2 7.3.4: k1 = 0,8, k2 = 0,5, kt = 0,4, hc,ef = 2,5(h−d), c = otulina + strzemię. Ustaliłem z danych, że y4 = 0, gdy M < 1,05·fctm·W. Naprężenie w stali liczę z modułu długotrwałego, co daje błąd około +3–4%, czyli po stronie bezpiecznej.
- **y5:** Ugięcie według EC2 7.4.3: interpolacja ζ z β = 0,5, obciążenie równomierne (współczynnik 5/48), krzywizna skurczowa εcs = 2,5·10⁻⁴ w stanie zarysowanym, φ ≈ 1,3. Współczynniki dopasowałem do kilku wierszy i dodałem 3% zapasu.

## 3. Gdzie wzór może zawieść

- **y1, przekroje przezbrojone:** dużo stali przy niskim fck, x/d > 0,62, np. As ≈ 4000 przy fck = 20. Wzór zakłada uplastycznienie stali rozciąganej i zawyża nośność o 3–15%, czyli po stronie niebezpiecznej.
- **y3, przekroje mocno niesymetryczne:** dla zbrojenia z As2 ≫ As albo As ≫ As2 reguła 2·min jest tylko hipotezą. Brak też sprawdzenia zgniatania betonu przy skręcaniu, co może zawyżać y3 przy bardzo gęstych strzemionach.
- **y4 blisko progu zarysowania:** gdy M ≈ Mcr (margines w danych to 1–5%), możliwa jest zła klasyfikacja. Fałszywe zero to kara 3.
- **y5:**
  - Pominąłem skurcz w stanie niezarysowanym i wpływ As2 na krzywiznę skurczową. Przy symetrycznym zbrojeniu daje to zawyżenie o około 15%.
  - Belki niezarysowane z dużym As2 są zawyżone nawet o 50% (strona bezpieczna).
  - Inny schemat statyczny niż obciążenie równomierne da błąd systematyczny.
- **Wartości skrajne:**
  - fck > 60, gdzie EC2 zmienia blok naprężeń i εcu.
  - h − d bardzo małe lub ujemne, gdzie działają tylko zabezpieczenia.
  - bw < 2·x4.
  - Bardzo duże a₂, przy którym stal górna przekracza granicę plastyczności przy rozciąganiu (brak obcięcia).