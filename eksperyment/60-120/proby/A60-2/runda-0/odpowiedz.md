## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, fc = b.x5, As = b.x6, M = b.x15 * 1e6;
  // y1: nośność na zginanie (EC2, prostokątny blok 0.8x, fcd = fc/1.4, fyd = 434.78)
  const k = 5.714e-7 * fc * B;
  const x = Math.min(As * 4.3478e-4 / k, 0.6168 * d);
  const y1 = k * x * (d - 0.4 * x);
  // y2: ścinanie, strzemiona, cot(theta) <= 2, krzyżulec betonowy (wariant EC2)
  const Sv = b.x8 * 391.3;
  const r = B * Math.max(fc * (385.71 - 1.5429 * fc), 0) / Sv;
  const y2 = Sv * d / 1e6 * (r < 2 ? r / 2 : Math.min(2, Math.sqrt(r - 1)));
  // y3: skręcanie, strzemiona razem z podłużnym 2*min(As, As'), 1 <= cot <= 2
  const c0 = h - d;
  const tef = Math.max(B * h / (2 * (B + h)), 2 * Math.max(b.x4, c0));
  const a1 = Math.max(B - tef, 0), a2 = Math.max(h - tef, 0);
  const Ls = b.x8 / b.x9, Ll = 1000 * Math.min(As, b.x7) / (a1 + a2);
  const ct = Math.min(Math.max(Math.sqrt(Ll / Ls), 1), 2);
  const y3 = 8.6956e-7 * a1 * a2 * Math.min(Ls * ct, Ll / ct);
  // przekrój zarysowany (SLS)
  const ae = 18.14 * Math.pow(fc + 8, -0.3);
  const nr = ae * As / (B * d);
  const xc = (Math.sqrt(nr * (nr + 2)) - nr) * d;
  const zz = d - xc / 3;
  const ft = Math.pow(fc, 0.6667);
  const Mcr = 0.05 * ft * B * h * h;
  // y4: szerokość rys (EC2 7.3.4)
  const ss = M / (As * zz);
  const re = As / (B * Math.min(2.5 * c0, (h - xc) / 3));
  const eps = Math.max(ss - 0.14 * ft / re, 0.6 * ss);
  const sr = 1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 / re;
  const cr = M > Mcr;
  const y4 = cr ? Math.max(eps * sr, 0) : 0;
  // y5: ugięcie (interpolacja zeta, pełzanie przybliżone)
  const zt = cr ? 1 - (Mcr / M) ** 2 / 2 : 0;
  const Icr = ae * As * (d - xc) * zz;
  const y5 = 5.2083e-7 * M * b.x14 ** 2 * ae *
    (1.35 * zt / Icr + (18 + 480 / fc) * (1 - zt) / (B * h ** 3));
  return { y1, y2, y3, y4, y5 };
}
```

Kod ma około 120 działań i 24 stałe, więc mieści się w limitach. Nie uruchamiałem go. Wartości sprawdziłem ręcznie na wierszach wymienionych niżej.

## 2. Skąd wzięła się postać wzorów

- **y1:** układ rozpoznałem jako belkę żelbetową. Postać to nośność na zginanie według Eurokodu 2 (EN 1992‑1‑1, prostokątny blok naprężeń). Stałą fcd = fc/1.4 dopasowałem do danych. Pełna zgodność z danymi (±0,6%) wymaga uwzględnienia zbrojenia ściskanego. W kodzie je pominąłem dla oszczędności działań, a wysokość strefy ściskanej ograniczyłem do x ≤ 0,617d.
- **y2:** EN 1992‑1‑1, wzór 6.8, VRd,s = Asw/s · 0,9d · fywd · cotθ z cotθ ograniczonym do 2. Przy dużym zbrojeniu cotθ wynika z równości VRd,s = VRd,max. Czynnik ν·fcd = 0,6(1 − fc/250)·fc/1.4 odczytałem z danych. Wiersze 1, 2, 3, 6, 12 i 21 zgadzają się z dokładnością około 0,1%.
- **y3:** skręcanie według EN 1992‑1‑1 6.3. tef = max(A/u, 2·max(x4, h − d)), do zbrojenia podłużnego liczy się 2·min(As, As'), a 1 ≤ cotθ ≤ 2. Wyrazy 2·min(As, As') i 2·max(x4, h − d) dobrałem na podstawie danych. Wiersze 1, 4, 17, 21, 29, 45 i 57 zgadzają się dokładnie.
- **y4:** szerokość rys według EN 1992‑1‑1 7.3.4, z otuliną c = x13 + x11 i kt = 0,4. Wyraz (1 + αe·ρeff) zastąpiłem stałą. Wiersze 1, 2, 5, 12 i 41 zgadzają się w granicach kilku procent. Zero zwracam, gdy M ≤ Mcr.
- **y5:** ugięcie belki swobodnie podpartej z interpolacją ζ według EC2 7.4.3. Mnożnik dla stanu zarysowanego (1,35) i współczynnik pełzania zależny od fc (1 + φ ≈ 1,5 + 40/fc) dopasowałem do danych. Wynik mieści się w przedziale od około −10% do +20%.

## 3. Przypadki, w których wzór może być zły

- **y4, główne ryzyko:** w części wierszy prawdziwa szerokość rysy jest około 2× większa od wyniku wzoru (wiersze 21, 36, 59). Nie znalazłem przyczyny. Podejrzewam regułę rozstawu prętów (1,3(h − x)) albo inne σs.
- **y4 przy M bliskim Mcr:** Mcr liczę dla przekroju brutto, a program najpewniej liczy go dla przekroju sprowadzonego. Może się zdarzyć, że wzór pokaże rysę, gdy prawdziwa wartość to 0 (np. wiersz 13), albo odwrotnie.
- **y1:** wzór zaniża wynik przy dużym zbrojeniu ściskanym (do około −8%, wiersz 4) i dla belek przezbrojonych.
- **y5:** wzór zawyża ugięcie belek niezarysowanych z dużym As' (wiersz 4, około 1,8×). Mnożnik pełzania nie odpowiada modelowi programu, zwłaszcza przy dużych rozpiętościach i skurczu.
- **Beton powyżej C50 i fc spoza zakresu 20–50:** wzory na fctm, Ecm i ν mogą wtedy nie pasować.
- **Geometria nietypowa:** d ≥ h, bardzo duże otuliny (tef ≥ b) albo jeden pręt. Kod zwraca w tych przypadkach liczby skończone i nieujemne, ale fizycznie mało sensowne.