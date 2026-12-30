## 1. Kod

```js
export function oblicz(b) {
  const bw = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fc = b.x5, As = b.x6, As2 = b.x7;
  const s = b.x12, L = b.x14, M = b.x15 * 1e6;
  // y1: zginanie, fcd = fck/1.4, blok 0.8x, stal górna ze zgodności odkształceń (może być rozciągana)
  const T = As * 434.78, a = bw * fc / 1.75, k = 700 * As2, p = k - T, a2 = 2 * a;
  let x = (Math.sqrt(p * p + 2 * a2 * k * d2) - p) / a2;
  const Cs = As2 * Math.min(700 - 700 * d2 / x, 434.78);
  const Cc = T - Cs;
  x = Cc / a;
  const y1 = Math.max(Cc * (d - 0.4 * x) + Cs * (d - d2), 0) / 1e6;
  // y2: ścinanie, strzemiona + krzyżulec betonowy, cot w [1, 2]
  const w = 0.7854 * b.x11 * b.x11 / s, bd = bw * d;
  const Vs = b.x9 * w * d * 0.3913;
  const Vh = bd * fc * Math.max(250 - fc, 1) * 7.714e-7;
  const y2 = Math.min(2 * Vs, Vh, Math.sqrt(Vs * (2 * Vh - Math.min(Vs, Vh))));
  // y3: skręcanie, rdzeń po osiach prętów, 1 cięte ramię strzemienia, cot w [1, 2]
  const t2 = 2 * d2, bk = Math.max(bw - t2, 1), hk = Math.max(h - t2, 1);
  const R = Math.min(As, As2) / (w * (bk + hk));
  const y3 = bk * hk * w * Math.min(2, Math.sqrt(R), R) * 8.6956e-4;
  // y4, y5: stan użytkowalności, moduł długotrwały (phi ok. 1.3)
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

Sprawdzenie na wierszu 1: y1 wychodzi ok. 230,3 (w danych 230), y2 = 2·Vs ≈ 223,7 (w danych 223,74).

## 2. Skąd postać wzorów

- **y1 (nośność na zginanie, kNm):** wzór pochodzi z wiedzy ogólnej o Eurokodzie 2. To prostokątny blok naprężeń 0,8x z fcd = fck/1,4. Stal dolna uplastycznia się przy fyd = 434,78 MPa (500/1,15). Naprężenie stali górnej wynika ze zgodności odkształceń przy εcu = 3,5‰ (Es·εcu = 700 MPa). Zgodność z danymi sprawdziłem na kilku wierszach.
- **y2 (nośność na ścinanie, kN):** to metoda kratownicy o zmiennym nachyleniu z EN 1992-1-1, p. 6.2.3. Strzemiona dają VRd,s = Asw/s·0,9d·fywd·cotθ. Krzyżulec betonowy liczony jest z ν = 0,6(1 − fck/250), a cotθ ograniczono do przedziału [1, 2]. Postać min/sqrt dopasowałem do danych.
- **y3 (nośność na skręcanie):** to model rury cienkościennej z EC2, p. 6.3.2. Uwzględnia strzemiona i zbrojenie podłużne, a kąt θ dobiera z warunku równowagi, z cotθ w [1, 2]. Pole rdzenia liczone jest po osiach prętów (otulina = x4) i to dopasowałem do danych.
- **y4 (szerokość rys, mm):** postać pochodzi z EC2, p. 7.3.4: sr,max = 3,4c + 0,425·k1·k2·φ/ρeff oraz εsm − εcm z dolnym ograniczeniem 0,6σs/Es. Gdy M < Mcr, rys nie ma i y4 = 0. Współczynniki dopasowałem do danych.
- **y5 (ugięcie, mm):** to interpolacja ζ między stanem zarysowanym a niezarysowanym według EC2, p. 7.4.3, z β = 0,5. Krzywizna jest wyrażona z odkształcenia stali i uwzględnia moduł efektywny przy pełzaniu. Współczynnik 5/48·L² odpowiada belce swobodnie podpartej. Stałe dopasowałem do danych.

## 3. Kiedy wzory mogą być złe

- **Bardzo duże zbrojenie dolne przy małym przekroju (y1):** stal dolna może się nie uplastycznić. Wzór zakłada fyd, więc zawyży wynik (strona niebezpieczna).
- **fck > 50 MPa:** w EC2 zmieniają się wtedy λ, η i εcu, a we wzorach tego nie ma. To dotyczy też ν oraz fctm (powyżej C50 stosuje się wzór logarytmiczny), co wpływa na y2, y4 i y5.
- **Bardzo gęste lub bardzo rzadkie strzemiona (y2, y3):** wynik leży wtedy na granicy cotθ = 1 lub 2 albo zależy od innego ograniczenia, np. minimalnego zbrojenia czy VRd,c bez strzemion. Tych ograniczeń w kodzie nie ma.
- **Moment bliski Mcr (y4, y5):** wynik przeskakuje między 0 a wartością dodatnią. Mały błąd w Mcr może dać y4 = 0 tam, gdzie powinna być rysa (strona niebezpieczna).
- **Duże otuliny lub pręty (x13, x11) oraz nietypowa wysokość strefy rozciąganej h − d:** wtedy ρeff i hc,eff mogą wymagać innego ograniczenia, np. (h − x)/3 albo h/2, niż przyjęte uproszczenie.
- **Bardzo długie lub bardzo krótkie belki (y5):** stałą pełzania i współczynnik 5/48 dopasowałem tylko w typowym zakresie L/d.
- **Mały x4 przy dużym x7:** stal górna jest wtedy rozciągana albo Cs może przekroczyć Cc. Wzór na x z równania kwadratowego może wtedy dać nierealistyczne x.