## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, L = b.x14, fy = 434.78;
  const M = b.x15 * 1e6, a = 0.5714 * B * f;
  const x = Math.min(As * fy / a, 0.617 * d);
  const y1 = a * x * (d - 0.4 * x) / 1e6;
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
  const ss = M / (As * (d - xc / 3));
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

## 2. Skąd postać wzorów

Kolumny rozpoznałem z danych:
- x1, x2, x3 to b, h, d; x4 to d₂; x5 to fck.
- x6 i x7 to As i As₂.
- x9, x11, x12 to cięte, średnica i rozstaw strzemion; x8 to Asw/s, czyli wartość nadmiarowa.
- x10 to średnica prętów głównych; x13 to otulina.
- x14 to rozpiętość L; x15 to moment eksploatacyjny.

Dane wskazują na fyd = 500/1,15 oraz fcd = fck/1,4.

- **y1**: nośność na zginanie według prostokątnego bloku naprężeń z EC2 (λ = 0,8), z ograniczeniem x ≤ 0,617d dla przekroju przezbrojonego. Postać wzięła się z wiedzy ogólnej i zgadza się z danymi do ok. 2%. Zbrojenie ściskane pominąłem, co daje wynik po stronie bezpiecznej.
- **y2**: VRd z EC2, czyli VRd,s z cotθ = 2. Gdy przekroczony jest VRd,max (ν = 0,6(1 − fck/250)), cotθ jest dobierany tak, aby VRd,s = VRd,max, w granicach 1–2. Z danymi zgadza się dokładnie (sprawdziłem 6 wierszy, w tym przypadki ograniczone przez VRd,max).
- **y3**: nośność na skręcanie z EC2, z tef = max(A/u; 2·(c + φw + φ/2)). Wynik to max(TRd,c; min(strzemiona, 4 pręty narożne, TRd,max)) przy θ = 45°. Postać z wiedzy ogólnej, sprawdzona na danych: wiersze z ograniczeniem przez rysowanie i przez pręty podłużne zgadzają się dokładnie. W części wierszy pośrednich wynik wychodzi zaniżony.
- **y4**: szerokość rys wk według EC2 7.3.4 (kt = 0,4, k1·k2 = 0,8·0,5, c = otulina + φw). Gdy moment nie przekracza Mcr przekroju sprowadzonego, y4 = 0. Postać z wiedzy ogólnej, kalibracja na danych (błąd ok. +3…5%).
- **y5**: ugięcie belki swobodnie podpartej pod obciążeniem równomiernym, 5ML²/48EI. Stosuję interpolację ζ = 1 − 0,5(Mcr/M)² między fazą I i II oraz Ec,eff ≈ Ecm/2,5. Postać z EC2 7.4.3, współczynniki dopasowane zgrubnie do danych (błąd ok. ±10%).

## 3. Kiedy wzór może być zły

- **y3** w przypadkach pośrednich (np. dużo zbrojenia podłużnego i strzemion jednocześnie). Rzeczywisty program dobiera tam inny kąt θ, więc mój wynik jest zaniżony nawet o 30%. To strona bezpieczna, ale kara będzie duża.
- **y1**: dużo zbrojenia ściskanego przy małym As, gdzie wynik jest zaniżony o 2–5%. Przy silnym przezbrojeniu (x/d > 0,62) wynik jest przybliżony.
- **y5**: belki tuż powyżej Mcr oraz bardzo smukłe. Udział pełzania i skurczu jest nieznany, a ugięcie może wyjść zaniżone o ok. 7% (strona niebezpieczna).
- **y4**: momenty bliskie Mcr, bo próg zarysowania jest przybliżony (W·1,07 zamiast pełnego przekroju sprowadzonego). Możliwa jest wtedy błędna wartość 0 albo wartość niezerowa tam, gdzie powinno być 0. Dotyczy to też dużych h − d, bo pominąłem ograniczenie hc,eff ≤ (h − x)/3.
- **fck > 50 MPa, nietypowe stale lub geometrie spoza zakresu** (np. b < 2·otulina, h < d). Wtedy wzory z EC2 tracą ważność albo działają tylko zabezpieczenia przed ujemnymi wynikami.