## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, As2 = b.x7, M = b.x15;
  const f = 4.3478e-4, c7 = 7e-4;
  const BD = B * d;
  // y1: nośność na zginanie (parabola-prostokąt, fcd = fck/1.4, zgodność odkształceń z As2)
  const a = 5.782e-7 * B * fck;
  const Fs = As * f;
  const p = c7 * As2 - Fs;
  const v = 2 * c7 * a * d2;
  const u = Math.sqrt(p * p + 2 * v * As2) - p;
  const C2 = As2 * Math.min(f, c7 - v / u);
  const x = Math.min((Fs - C2) / a, 0.617 * d);
  const y1 = a * x * (d - 0.416 * x) + C2 * (d - d2);
  // y2: ścinanie, zmienny kąt krzyżulca, cot w zakresie 1..2
  const A = b.x8 * d * 3.913e-4;
  const V = BD * fck * (3.857e-4 - 1.543e-6 * fck);
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(m * (V - m)));
  // y3: skręcanie (strzemiona oraz pręty podłużne 2*min(As,As2)), cot w zakresie 1..2
  const hd = h - d;
  const t = Math.max(B * h / (B + h) / 2, 2 * hd);
  const bk = B - t, hk = h - t;
  const K = bk * hk * 8.6956e-4;
  const Ts = K * b.x8 / b.x9 / 1000;
  const Tl = K * Math.min(As, As2) / (bk + hk);
  const y3 = Math.max(0, Math.min(Tl, 2 * Ts, Math.sqrt(Tl * Ts)));
  // SGU: przekrój zarysowany, długotrwały (phi ok. 2)
  const P = Math.pow(fck + 8, 0.3);
  const r = 54.42 * As / (BD * P);
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const s = M / (As * (d - xc / 3));
  const g = Math.pow(fck, 0.6667);
  const W = B * h * h;
  const q = g * W / (M * 1.82e7);
  const rp = As / (B * Math.min(2.5 * hd, (h - xc) / 3));
  const e = Math.max(s - 1.32e-7 * g / rp, 0.6 * s);
  const cr = q < 1;
  const L2 = b.x14 * b.x14;
  const y4 = cr ? (17 * (b.x13 + b.x11) + 0.85 * b.x10 / rp) * e : 0;
  const y5 = cr ? 0.345 * L2 * s / (d - xc) * (2 - q * q) : 272 * L2 * M / (P * W * h);
  return { y1, y2, y3, y4, y5 };
}
```

Kod ma około 119 działań i 22 stałe liczbowe.

## 2. Skąd postać wzorów

- **y1:** Postać pochodzi z EC2: prostokątna belka żelbetowa, parabola-prostokąt (α = 0,81, β = 0,416), εcu = 3,5‰, fyd = 500/1,15, zbrojenie ściskane As2 na głębokości d2 = x4, sprężyste lub uplastycznione. Z danych odczytałem fcd = fck/1,4. Na wierszach kontrolnych wynik zgadza się do około 0,3%, np. 230,0 / 58,0 / 64,3 / 297. Ograniczenie x ≤ 0,617d dodałem zachowawczo w miejsce pełnego rozwiązania dla stali, która nie osiąga granicy plastyczności.
- **y2:** Wzór to EC2 6.2.3: VRd,s = (Asw/s)·0,9d·fywd·cotθ oraz VRd,max z ν = 0,6(1 − fck/250), αcw = 1 i fcd = fck/1,4. Kąt jest zmienny w zakresie cotθ 1…2, a w środkowym reżimie V = √(A(B − A)). Z danych wynik zgadza się praktycznie dokładnie.
- **y3:** Wzór to EC2 6.3.2. Przyjąłem tef = max(A/u, 2·(h − d)), pole Ak i obwód uk liczone po linii środkowej ścianki. Udział strzemion liczę na jedno cięte ramię, a pręty podłużne jako ΣAsl = 2·min(As, As2), co odczytałem z danych. Kąt jest zmienny w zakresie 1…2, czyli wynik to min(Tl, 2Ts, √(Ts·Tl)). Wzór zgadza się z danymi dokładnie.
- **y4:** Postać to EC2 7.3.4 (sr,max = 3,4c + 0,17φ/ρp,eff, kt = 0,4, dolna granica 0,6σs/Es). Przekrój zarysowany liczę z αe długotrwałym (φ ≈ 2). Próg zarysowania 1,1·fctm·W wziąłem z danych. Błąd wynosi typowo od −1% do +7%, z przewagą zawyżeń, czyli po stronie bezpiecznej.
- **y5:** Wzór jest uproszczony według EC2 7.4.3: krzywizna zarysowana razy ζ = 1 − 0,5(Mcr/M)², a ugięcie δ = c·L²·κ. Dla belki niezarysowanej używam sztywności Ecm·Ibrutto. Współczynniki 0,345 i 272 dopasowałem do danych, z przesunięciem w stronę zawyżenia, bo zaniżenie jest karane mocniej. Tu błąd jest największy, typowo ±15–30%.

## 3. Kiedy wzór może być zły

- **y5 ogólnie:** rzeczywisty program najpewniej liczy pełzanie i skurcz (np. z Załącznika B), czego nie modeluję.
  - Belki z dużym As2 wychodzą zawyżone do około 30%.
  - Krótkie belki, mocno zbrojone, mogą wyjść zaniżone o 10–20%.
  - Belki niezarysowane mają rozrzut ±40%.
- **y4 i y5 blisko progu zarysowania** (M ≈ 1,05–1,15·Mcr brutto): możliwe jest złe przypisanie do zera albo do wartości dodatniej oraz skok wyniku.
- **y4:** pomijam As2 w przekroju zarysowanym, więc przy dużym As2 rysa wychodzi zawyżona o kilka procent.
- **y1:**
  - Przy mocnym przezbrojeniu (x > 0,617d) wynik jest zaniżony.
  - Dla fck > 50 parametry bloku naprężeń w EC2 się zmieniają, czego nie uwzględniam.
  - Nie ograniczam od dołu naprężenia As2 przy rozciąganiu. Przy bardzo dużym As2 i bardzo małym As może to dać lekkie zawyżenie.
- **y3:** nie sprawdzam TRd,max, więc wynik jest zawyżony przy bardzo silnym zbrojeniu i słabym betonie, poza zakresem danych. Brak też interakcji ścinania ze skręcaniem.
- **y2 i y3 przy innym fyk:** zakładam fyk = 500 MPa i stałą fcd = fck/1,4. Jeśli program dla nowych przypadków użyje innych założeń, wzory przestaną pasować.
- **Geometria nierealna:** dla d ≥ h, d2 > d lub bardzo wąskiej belki (b < 4(h − d)) wyniki stają się fizycznie bez sensu. y3 jest wtedy obcięte do 0, a y1 nie jest zabezpieczone przed wartością ujemną.