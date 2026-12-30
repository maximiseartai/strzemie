1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, fc = b.x5, As = b.x6, M = b.x15;
  // y1: zginanie EC2, blok 0.8x, fcd = fc/1.4, fyd = 434.78, zgodnosc odksztalcen dla x7 (odl. a = x4)
  const k = 1.1428e-6 * fc * B;
  const A7 = 7e-4 * b.x7;
  const bq = A7 - 4.3478e-4 * As;
  const x = Math.min((Math.sqrt(bq * bq + 2 * k * A7 * a) - bq) / k, 0.6168 * d);
  const y1 = k * x * (0.5 * d - 0.2 * x) + A7 * (1 - a / x) * (d - a);
  // y2: scinanie, strzemiona, cot(theta) <= 2, krzyzulec betonowy
  const Sv = 3.913e-4 * b.x8;
  const r = B * fc * (3.8571e-4 - 1.5429e-6 * fc) / Sv;
  const y2 = Sv * d * (r < 2 ? r / 2 : Math.min(2, Math.sqrt(r - 1)));
  // y3: skrecanie, strzemiona razem z podluznym, 1 <= cot <= 2
  const tef = Math.max(B * h / (2 * (B + h)), 2 * a);
  const a1 = Math.max(B - tef, 0), a2 = Math.max(h - tef, 0);
  const Ls = b.x8 / b.x9;
  const Ll = 1000 * Math.min(As, b.x7) / (a1 + a2);
  const y3 = 8.6956e-7 * a1 * a2 * Math.min(Ll, Math.sqrt(Ll * Ls), 2 * Ls);
  // przekroj zarysowany (SLS)
  const ae = 13.69 / Math.pow(fc, 0.2393);
  const nr = ae * As / (B * d);
  const xc = (Math.sqrt(nr * (nr + 2)) - nr) * d;
  const Az = As * (d - xc / 3);
  const ft = Math.pow(fc, 0.6667);
  const W = B * h * h;
  const Mcr = 5e-8 * ft * W;
  const cr = M > Mcr;
  // y4: szerokosc rys (EC2 7.3.4)
  const ss = M / Az;
  const re = As / (B * Math.min(2.5 * a, (h - xc) / 3));
  const eps = Math.max(ss - 1.4e-7 * ft / re, 0.6 * ss);
  const sr = 17 * (b.x13 + b.x11) + 0.85 * b.x10 / re;
  const y4 = cr ? eps * sr : 0;
  // y5: ugiecie, interpolacja zeta
  const zt = cr ? 1 - (Mcr / M) ** 2 / 2 : 0;
  const y5 = 0.70312 * M * b.x14 ** 2 *
    (zt / (Az * (d - xc)) + ae * (13.333 + 355.56 / fc) * (1 - zt) / (W * h));
  return { y1, y2, y3, y4, y5 };
}
```

2. Skąd wzięła się postać wzorów

- **y1:** Postać pochodzi z wiedzy ogólnej, czyli z prostokątnego bloku naprężeń według EC2 (EN 1992-1-1, 3.1.7). Względem poprzedniej wersji dodałem zgodność odkształceń dla zbrojenia x7 (εcu·Es = 700 MPa, odległość x4) oraz ograniczenie x ≤ 0.6168·d. Ręcznie sprawdziłem wiersze 1, 2, 4, 7, 34 i 46: q mieści się w zakresie 0.998–1.018. Poprzedni kod dawał q ≈ 0.70 w wierszu 46.
- **y2:** Wzór to model kratownicy ze zmiennym kątem z EC2 6.2.3: strzemiona plus krzyżulec betonowy z ν = 0.6(1 − fc/250) i cot θ ≤ 2. Stałe dopasowałem do danych, a teraz tylko przeskalowałem jednostki.
- **y3:** Wzór pochodzi z EC2 6.3.2: cienkościenny przekrój zastępczy, a strzemiona i zbrojenie podłużne pracują łącznie. Ograniczenie 1 ≤ cot θ ≤ 2 zapisałem w równoważnej postaci min(Ll, √(Ll·Ls), 2·Ls).
- **y4:** Wzór to EC2 7.3.4 (s_r,max i εsm − εcm). Współczynniki 0.14 i 1.7 dopasowałem do danych. Ręczne sprawdzenie wiersza 1 dało q ≈ 1.005.
- **y5:** Wzór to interpolacja ζ z EC2 7.4.3 między przekrojem zarysowanym a niezarysowanym. Czynnik dla stanu niezarysowanego zależy od fc i dobrałem go empirycznie z danych. αe zastąpiłem potęgą fc^−0.24, która różni się od EC2 o mniej niż 2% dla fc od 12 do 90. Wiersz 1 dał q ≈ 1.02.

3. Przypadki, w których wzór może być zły

- **Belki silnie przezbrojone (x > 0.6168·d):** ograniczenie x jest tylko przybliżeniem i y1 może być zawyżone o kilka procent. To strona niebezpieczna.
- **Uplastycznione zbrojenie x7:** naprężenie w x7 nie jest obcięte do fyd, więc y1 może być zawyżone. W wierszu 46 dało to około +2%.
- **Bardzo małe lub bardzo duże fc (poza 12–90):** przybliżenie αe, ν(fc) i czynnik pełzania w y5 tracą dokładność.
- **Ścinanie przy r bliskim 2:** zmienia się tam gałąź wzoru y2 i możliwy jest skok wyniku.
- **Przekroje bardzo wąskie (2·x4 zbliżone do B) i bardzo małe x8/x9:** y3 może dać zero albo wynik niedokładny.
- **Moment bliski Mcr:** wyniki y4 i y5 mają tam skok między stanem niezarysowanym a zarysowanym.
- **Wysoka belka z dużą otuliną:** w y4 do hc,ef użyłem x4 zamiast h − d, co przy dużej różnicy tych wielkości zmienia wynik.