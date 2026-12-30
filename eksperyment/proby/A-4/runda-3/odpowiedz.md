## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, fck = b.x5, As = b.x6, As2 = b.x7;
  const asw = b.x8, phi = b.x10, L = b.x14, M = b.x15;
  // y1: nosnosc na zginanie (prostokatny blok naprezen, fyd = 500/1.15)
  const bf = B * fck;
  const t = 304.35 * As / bf;
  const y1 = t * bf * Math.abs(d - t) * 1.4286e-6;
  // y2: scinanie VRd = min(VRd,s ; VRd,max), cot(theta) w przedziale 1..2
  const fq = fck * Math.max(0.98571 - 0.0039429 * fck, 0);
  const r = asw / (B * fq);
  const w = Math.min(r, 0.5);
  const y2 = asw * d * 3.913e-4 * Math.min(2, Math.sqrt(w * (1 - w)) / r);
  // y3: skrecanie, min(strzemiona, podluzne), cot(theta) w przedziale 1..2
  const e = h - d, e2 = e + e, A = B * h, P = B + h;
  const tef = Math.max(A / (P + P), e2, 2 * b.x4);
  const bt = B - tef, ht = h - tef;
  const S = asw / b.x9;
  const Lt = 1000 * Math.min(As, As2) / (bt + ht);
  const y3 = Math.max(0, bt * ht * 8.6957e-7 * Math.min(2 * S, Lt, Math.sqrt(Math.abs(S * Lt))));
  // przekroj zarysowany z ALL zbrojeniem sciskanym (alfa_e dlugotrwale)
  const ae = 280.6 / Math.pow(fck, 0.77);
  const p = ae / B, n1 = p * As, n2 = p * As2, s = n1 + n2;
  const x = Math.sqrt(s * s + 2 * (n1 * d + n2 * b.x4)) - s;
  const u = d - x, hx = h - x, Az = As * (d - x / 3);
  const fp = Math.pow(fck, 0.6667);
  const Ah = A * h, mr = fp * Ah * 5.349e-8 / M, cr = mr < 1;
  const ss = M / Az;
  // y4: szerokosc rys wk (EC2 7.3.4)
  const g = B * Math.min(7.5 * e, hx) / As;
  const sr = B / e2 + 1.5 > 3.183 * As / (phi * phi)
    ? 6.65 * hx : 17 * (b.x13 + b.x11) + 0.2833 * phi * g;
  const eps = Math.max(ss - fp * (4e-8 * g + 7.2e-7), 0.6 * ss);
  const y4 = cr ? Math.abs(sr * eps) : 0;
  // y5: ugiecie, interpolacja zeta; krzywizna II z pelzaniem i skurczem (S = b x^2 / 2ae)
  const kI = ae * M * 5.682 / (Ah * h);
  const kII = (0.5208 * M + 2.5e-5 * x * x / p) / (Az * u);
  const zt = cr ? 1 - 0.7 * mr * mr : 0;
  const y5 = L * L * Math.abs(kI + zt * (kII - kI));
  return { y1, y2, y3, y4, y5 };
}
```

Kod ma 120 działań, czyli dokładnie limit, oraz 25 wystąpień stałych (24 różne).

## 2. Skąd wzięła się postać wzorów

- **y1:** Postać pochodzi z EC2: prostokątny blok naprężeń i fyd = 500/1,15. Współczynnik bloku (efektywnie fck/1,4) dopasowałem do danych. Zbrojenie ściskane pominąłem z braku budżetu działań, choć ręczna analiza zgodności odkształceń pokazała, że prawdziwy program je uwzględnia.
- **y2:** Postać pochodzi z EC2 6.2.3 (zmienne nachylenie krzyżulców, cotθ od 1 do 2, ν₁ = 0,6(1−fck/250), z = 0,9d). Granicę cotθ = 2 i resztę stałych potwierdziłem na danych z dokładnością do zaokrąglenia.
- **y3:** Postać pochodzi z EC2 6.3.2 (przekrój cienkościenny zastępczy, tef = max(A/u, 2·odległość do osi prętów), minimum ze strzemion i zbrojenia podłużnego przy cotθ od 1 do 2). Na danych zgadza się co do zaokrąglenia.
- **y4:** Postać pochodzi z EC2 7.3.3 i 7.3.4 (sr,max, w tym gałąź 1,3(h−x) przy rzadkich prętach, kt = 0,4, dolna granica 0,6σs/Es). Nowością jest oś obojętna przekroju zarysowanego liczona z prętami ściskanymi, co sprawdziłem ręcznie (np. wiersz 1: q z 1,03 na 1,00).
- **y5:** Postać pochodzi z EC2 7.4.3 (κ = ζκII + (1−ζ)κI, belka swobodnie podparta 5/48, moduł efektywny z pełzaniem, krzywizna skurczowa εcs·αe·S/I). Moment statyczny w fazie II wziąłem z tożsamości S = b·x²/(2αe). Wartości β ≈ 0,7 i εcs ≈ 0,48‰ oraz κI z przekroju brutto ze współczynnikiem 1,1 dopasowałem ręcznie do kilkunastu wierszy. Przykładowo wiersz 1 poprawił się z q = 1,31 na 1,015.

## 3. Przypadki, w których wzór może być zły

- **Duże zbrojenie ściskane:** y1 wychodzi zaniżony o 1–3%, a przy przekrojach przezbrojonych do około 8% (np. wiersz 19).
- **Belka niezarysowana z As2 ≫ As:** skurcz zakrzywia ją wtedy w przeciwną stronę i y5 może być zawyżony nawet dwukrotnie (wiersz 4).
- **Belka niezarysowana z dużym stopniem zbrojenia:** y5 wychodzi zawyżony o 10–15%, bo κI liczę z przekroju brutto, a nie sprowadzonego.
- **Silnie zbrojone przekroje przy niskim fck:** y5 wychodzi zaniżony o kilka procent, czyli po stronie niebezpiecznej. Stały skurcz nie oddaje zależności od fck.
- **M blisko Mcr:** granica rysy jest przybliżona (Mcr ≈ 1,07·fctm·W). Błędny wybór reżimu daje y4 = 0 zamiast wartości dodatniej, a w y5 skok rzędu 2–3 razy.
- **Pręty ściskane przy dolnej krawędzi bloku (d2 > x/3):** ramię sił d − x/3 jest przybliżone, więc σs i y4 wychodzą zaniżone o 1–3%.
- **Granica warunku rozstawu prętów (5(c+φ/2)):** sr zmienia się tam skokowo, nawet dwukrotnie.
- **fck poza zakresem 20–50 MPa:** αe = 280,6/fck^0,77, β i εcs są dopasowane tylko w tym zakresie.
- **Nadzwyczaj duże zbrojenie (t > d/2):** y1 nie ma już ograniczenia i spada.
- **Strzemiona przy bardzo dużym ρw:** reżim VRd,max wymaga ostrożności przy ekstrapolacji.
- **Geometria niefizyczna (d ≥ h, d2 ≥ d, tef ≥ B):** wynik jest tylko skończony i nieujemny, ale nie ma sensu fizycznego.