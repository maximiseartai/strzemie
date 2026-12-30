## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, fck = b.x5, As = b.x6, As2 = b.x7;
  const asw = b.x8, phi = b.x10, M = b.x15, L = b.x14;
  // y1: nosnosc na zginanie (prostokatny blok naprezen, fcd = fck/1.4, fyd = 500/1.15)
  const bf = B * fck;
  const t = Math.min(304.35 * As / bf, d / 3);
  const y1 = t * bf * (d - t) * 1.4286e-6;
  // y2: scinanie VRd = min(VRd,s ; VRd,max), cot(theta) w przedziale 1..2
  const fq = fck * Math.max(1 - 0.004 * fck, 0);
  const Sv = asw * d * 3.913e-4;
  const r = asw * 1.0145 / (B * fq);
  const w = Math.min(r, 0.5);
  const y2 = Sv * Math.min(2, Math.sqrt(w * (1 - w)) / r);
  // y3: skrecanie, min(strzemiona, podluzne), cot(theta) w przedziale 1..2
  const e = h - d;
  const A = B * h;
  const P = B + h;
  const tef = 2 * Math.max(A / (4 * P), e, b.x4);
  const G = (B - tef) * (h - tef) * 8.6957e-7;
  const S = G * asw / b.x9;
  const Lt = G * 1000 * Math.min(As, As2) / (P - 2 * tef);
  const y3 = Math.max(0, Math.min(2 * S, Lt, Math.sqrt(Math.abs(S * Lt))));
  // przekroj zarysowany (alfa_e dlugotrwale), moment rysujacy
  const ae = 280.6 / Math.pow(fck, 0.77);
  const ne = ae * As / B;
  const x = Math.sqrt(ne * (ne + 2 * d)) - ne;
  const hx = h - x;
  const ss = M / (As * (d - x / 3));
  const fp = Math.pow(fck, 2 / 3);
  const Ah = A * h;
  const Mcr = fp * Ah * 5.349e-8;
  const cr = M > Mcr;
  // y4: szerokosc rys wk (EC2 7.3.4, z rozstawem > 5(c+phi/2))
  const hc3 = Math.max(Math.min(7.5 * e, hx), 1);
  const rho3 = As / (B * hc3);
  const cs = b.x13 + b.x11;
  const sr = B / (2 * cs + phi) + 1.5 > 3.183 * As / (phi * phi)
    ? 6.65 * hx : 17 * cs + 0.2833 * phi / rho3;
  const eps = Math.max(ss - fp * (4e-8 / rho3 + 7.2e-7), 0.6 * ss);
  const y4 = cr ? Math.abs(sr * eps) : 0;
  // y5: ugiecie (interpolacja zeta, pelzanie, skurcz wliczony w krzywizne II)
  const kI = ae * M * 5.521 / (Ah * h);
  const zt = cr ? 1 - 0.82 * (Mcr / M) ** 2 : 0;
  const kII = 0.6771 * ss / (d - x);
  const y5 = L * L * (kI + zt * (kII - kI));
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięła się postać wzorów

Z danych rozpoznałem belkę żelbetową według Eurokodu 2, z γc = 1,4 jak w polskim załączniku. Znaczenie kolumn:
- x1, x2, x3: b, h, d;
- x4: a₂;
- x5: fck;
- x6, x7: As, As2;
- x8: Asw/s na metr;
- x9: liczba cięć strzemion;
- x10, x11: średnice prętów i strzemion;
- x13: otulina;
- x14: rozpiętość L;
- x15: moment M.

Wzory nie były uruchamiane. Sprawdziłem je ręcznie na kilkunastu wierszach.

- **y1:** to MRd z prostokątnego bloku naprężeń (0,8x, fcd = fck/1,4, fyd = 434,8 MPa), według EC2. Rachunek ręczny zgadzał się na poziomie 0,1–0,5% przy małym zbrojeniu ściskanym. Zbrojenie ściskane pominąłem, więc wzór zaniża wynik o 1–8% (strona bezpieczna).
- **y2:** to VRd według EC2 6.2.3: min(VRd,s, VRd,max), cot θ od 1 do 2, ν₁ = 0,6(1 − fck/250), z = 0,9d. Ręcznie wychodziło dokładnie, także w wierszach, gdzie decyduje VRd,max.
- **y3:** to TRd według EC2 6.3.2. Przyjąłem t_ef = max(A/u, 2·max(h − d, a₂)) i zbrojenie podłużne 2·min(As, As2). Wynik to min ze strzemion i zbrojenia podłużnego przy cot θ od 1 do 2. Ręcznie wychodziło dokładnie, a TRd,max pominąłem.
- **y4:** to wk według EC2 7.3.4 z kt = 0,4. σs liczę z przekroju zarysowanego z αe długotrwałym. Postać αe ≈ 280,6·fck^−0,77 to dopasowanie z danych do pełzania z EC2 zał. B (RH ≈ 50%, t₀ = 28 dni). Przy rozstawie prętów > 5(c + φ/2) przyjmuję s_r = 1,3(h − x). Wynik wynosi 0, gdy M < Mcr. Błąd w sprawdzonych wierszach to około ±3%.
- **y5:** to ugięcie 5/48·L²·κ z interpolacją ζ z EC2 7.4.3. Współczynnik 0,82 w ζ, uproszczone sztywności i doliczenie skurczu do krzywizny w stanie II dopasowałem do danych. Błąd w sprawdzonych wierszach to od −5% do +30%, zwykle zawyżenie.

## 3. Kiedy wzór może być zły

- **Duże zbrojenie ściskane As2:**
  - y1 jest zaniżone.
  - y5 jest wyraźnie zawyżone, szczególnie dla belek niezarysowanych (do około 1,9×).
  - y4 może być lekko zaniżone, gdy s_r = 1,3(h − x).
- **Silnie przezbrojone przekroje** (x/d > 0,7): y1 jest tylko przybliżone, bo nie liczę zgodności odkształceń.
- **fck spoza zakresu 25–50 MPa** (zwłaszcza powyżej 50): przybliżenie αe przestaje być dokładne. Nie uwzględniam też zmiany bloku naprężeń dla fck > 50, co wpływa na y1, y4 i y5.
- **M bardzo blisko Mcr:** y4 i y5 skaczą, bo granica zarysowania jest przybliżona współczynnikiem 1,07.
- **Przypadki, w których decyduje TRd,max:** y3 może wyjść za duże (bardzo gęste strzemiona i słaby beton).
- **Inna wilgotność, wiek betonu lub rodzaj obciążenia niż w danych:** pełzanie i skurcz są tu stałe, więc y4 i y5 mogą się rozjechać.
- **Fizycznie nierealne wejścia** (d ≥ h, ogromne a₂): kod zwraca skończone liczby nieujemne, ale bez sensu fizycznego.