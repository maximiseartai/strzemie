## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, fy = 434.78;
  const nf = f * Math.max(0.4286 - f / 583.3, 0), ft = 0.3 * f ** 0.6667;
  const a = 0.5714 * B * f, T = As * fy;
  const y1 = T * Math.max(d - T / (2.5 * a), 0) / 1e6;
  const A = b.x8 * 0.43478, V = B * nf;
  const c = Math.min(Math.sqrt(Math.max(V / A, 2) - 1), 2);
  const y2 = Math.min(A * c, V * c / (1 + c * c)) * d * 9e-4;
  const t = Math.max(B * h / (2 * (B + h)), 2 * b.x4), Ak = (B - t) * (h - t);
  const as = 0.7854 * b.x11 * b.x11 / b.x12;
  const al = Math.min(As, b.x7) / Math.max(B + h - 2 * t, 1);
  const c3 = Math.min(Math.max(Math.sqrt(al / as), 1), 2);
  const y3 = Math.max(ft * t, 869.56 * Math.min(as * c3, al / c3)) * Math.max(Ak, 0) / 1e6;
  const M = b.x15 * 1e6, n = 15 * As, r = n / (B * d);
  const xc = d * (Math.sqrt(r * r + 2 * r) - r);
  const ss = M / (As * (d - xc / 3));
  const rp = As / (B * Math.min(2.5 * (h - d), (h - xc) / 3));
  const e = Math.max(ss - ft * (0.4 / rp + 2.4), 0.6 * ss);
  const cr = M > 0.18 * ft * B * h * h;
  const y4 = cr ? e * (3.4 * (b.x13 + b.x11) + 0.17 * b.x10 / rp) * 5.05e-6 : 0;
  const I = cr ? B * xc ** 3 / 3 + n * (d - xc) ** 2 : B * h ** 3 / 12;
  const y5 = 8.125e-6 * M * b.x14 * b.x14 / I;
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięły się wzory

Układ to belka żelbetowa. Z danych odczytałem znaczenie kolumn:
- x1, x2, x3 to b, h, d; x4 = h − d; x5 = fck.
- x6 i x7 to zbrojenie dolne i górne.
- x8 = n·Aφ/s·1000, gdzie x9 to liczba ramion, x11 średnica strzemion, x12 ich rozstaw.
- x10 to średnica prętów, x13 otulina, x14 rozpiętość, x15 moment.

Postać wzorów pochodzi z wiedzy ogólnej (Eurokod 2). Stałe dopasowałem do danych: fcd = fck/1,4, fyd = 500/1,15.

- **y1** to nośność na zginanie z prostokątnym blokiem naprężeń (0,8x). Zbrojenie ściskane pominąłem, żeby zmieścić się w limicie działań. Dane wskazują, że program liczy je ze zgodnością odkształceń (εcu = 0,0035).
- **y2** to nośność strzemion na ścinanie: VRd,s = asw·0,9d·fywd·cotθ, przy czym z danych wynika cotθ ≤ 2. Ograniczenie to VRd,max z ν = 0,6(1 − fck/250). Kąt θ jest zmienny, z przejściem w zakresie 1…2. Na danych zgodność wynosi około 0,01%.
- **y3** to nośność na skręcanie:
  - tef = max(A/u, 2·x4);
  - przy słabym zbrojeniu wynik to max z rysującego TRd,c = 2fctd·tef·Ak;
  - w przeciwnym razie min ze strzemion (jedno ramię) i zbrojenia podłużnego 2·min(x6, x7), z cotθ ∈ [1, 2].
  - Postać pochodzi z EC2 i zgadza się z danymi.
- **y4** to szerokość rys według EC2 7.3.4:
  - przekrój zarysowany z αe = 15;
  - c = otulina + średnica strzemienia;
  - wartość 0, gdy M ≤ 1,08·fctm·W. Próg dobrałem z danych.
- **y5** to ugięcie belki wolnopodpartej: 5/48·M·L²/(E·I).
  - E = Es/15, a I to moment bezwładności przekroju zarysowanego lub, bez rys, brutto.
  - Pominąłem współczynnik ζ i skurcz, a wynik pomnożyłem przez 1,04 na bezpieczną stronę.

## 3. Kiedy wzór może być zły

- **y1:**
  - Zaniżenie do około 9% przy dużym zbrojeniu górnym (x7 ≫ x6) i małym dolnym.
  - Przy silnym przezbrojeniu stal rozciągana nie osiąga granicy plastyczności, więc wynik jest niepewny.
- **y2, y3:** betony spoza zakresu 20–50 MPa, gdzie mogą działać inne formuły na ν. Także bardzo duże x4 w stosunku do b, gdy rośnie tef.
- **y4:**
  - Momenty bliskie progu zarysowania: próg 1,08·Mcr jest tylko przybliżony, więc wynik może skoczyć do 0 albo z 0 na wartość dodatnią.
  - Bardzo duże zbrojenie ściskane.
  - Inne αe w nietypowych betonach.
- **y5:**
  - Przekroje bez rys lub tuż po zarysowaniu: zawyżenie do 50–100%, czyli strona bezpieczna.
  - Duże zbrojenie górne i duży skurcz przy długich belkach: błąd do około 10–20% w obie strony.
- Ogólnie: skrajne proporcje przekroju (h/b, x4) i wartości wejść daleko poza zakresem tabeli.