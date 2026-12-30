1. **Kod**

```js
export function oblicz(b) {
  const B = b.x1, H = b.x2, D = b.x3, D2 = b.x4, F = b.x5, As = b.x6, A2 = b.x7;
  const fy = 434.78;
  const M = b.x15 * 1e6;
  const bh = B * H;
  const bd = B * D;
  const hd = H - D;
  const ft = 0.3 * Math.pow(F, 0.6667);
  const Mc = ft * bh * H;
  // y1: nośność na zginanie (parabola-prostokąt, zbrojenie ściskane sprężyste)
  const C = 0.5782 * B * F;
  const q = 700 * A2 - As * fy;
  const x = (Math.sqrt(q * q + 2800 * C * A2 * D2) - q) / (2 * C);
  const s2 = Math.min(fy, 700 * (1 - D2 / x));
  const y1 = Math.max(C * x * (D - 0.416 * x) + A2 * s2 * (D - D2), 0) / 1e6;
  // y2: ścinanie, zmienny kąt krzyżulca, cot w zakresie od 1 do 2
  const A = b.x8 * D * 3.913e-4;
  const V = bd * F * Math.max(250 - F, 0) * 1.5429e-6;
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(m * (V - m)));
  // y3: skręcanie (strzemiona, zbrojenie podłużne, moment rysujący)
  const t = Math.max(bh / (2 * (B + H)), 2 * Math.max(hd, D2));
  const p = Math.max(B - t, 0);
  const r = Math.max(H - t, 0);
  const a = b.x8 / b.x9;
  const l = 1000 * Math.min(As, A2) / (p + r);
  const y3 = p * r * Math.max(0.86956 * Math.min(l, 2 * a, Math.sqrt(a * l)), t * ft) / 1e6;
  // y4: szerokość rys
  const n = 6 * As / bd;
  const xc = (Math.sqrt(n * n + 2 * n) - n) * D;
  const ss = M / (As * (D - xc / 3));
  const re = As / (B * Math.min(2.5 * hd, (H - xc) / 3));
  const sr = 3.4 * (b.x13 + b.x11) + 0.17 * b.x10 / re;
  const de = Math.max(ss - ft * (0.4 / re + 2.4), 0.6 * ss);
  const cr = M > 0.18 * Mc;
  const y4 = cr ? Math.abs(sr * de) * 5.2e-6 : 0;
  // y5: ugięcie długotrwałe
  const y5 = b.x14 * b.x14 * (cr ? 8.33e-7 * ss / (D - xc) : 3.07e-4 * M / (Mc * H));
  return { y1, y2, y3, y4, y5 };
}
```

Kontrola na wierszu 1: y1 wychodzi ok. 230, w danych jest 230. Pozostałych wierszy nie przeliczyłem w tej wersji, więc stałe kalibracyjne nie są sprawdzone na 10 wierszach, w tym skrajnych.

Jedyna zmiana względem poprzedniej wersji: w y2 dodałem `Math.max(250 - F, 0)`. Bez tego dla x5 > 250 pierwiastek dawałby NaN.

2. **Pochodzenie wzorów**

- **y1:** postać wzięta z wiedzy ogólnej. To nośność przekroju żelbetowego na zginanie według Eurokodu 2 (EN 1992-1-1): blok naprężeń parabola-prostokąt (0,8095·0,85·fck/1,5 i współczynnik 0,416), stal fyd = 500/1,15, a zbrojenie ściskane liczone sprężyście z εcu = 0,0035. Stałe dopasowałem do danych.
- **y2:** postać z EN 1992-1-1, p. 6.2.3. Nośność strzemion to Asw/s·z·fywd·cotθ, nośność krzyżulca betonowego to αcw·b·z·ν1·fcd/(cotθ+tanθ), przy czym cotθ zawiera się między 1 a 2. Czynnik F(250−F) to ν = 0,6(1−fck/250). Stałe pochodzą z danych.
- **y3:** postać z EN 1992-1-1, p. 6.3.2. Przyjąłem przekrój zastępczy cienkościenny o grubości t = A/u. Wynik to minimum z nośności strzemion i zbrojenia podłużnego (z ich kombinacją przez średnią geometryczną), ale nie mniej niż moment rysujący. Wybór między wariantami zrobiłem na podstawie danych.
- **y4:** postać z EN 1992-1-1, p. 7.3.4: wk = sr,max·(εsm−εcm). Rozstaw rys to sr = 3,4c + 0,425k1φ/ρeff, a odkształcenie ma dolne ograniczenie 0,6σs/Es. Przekrój zarysowany liczyłem z n ≈ 6. Gdy moment nie przekracza progu zarysowania, wynik wynosi 0; ten próg i mnożnik dopasowałem do danych.
- **y5:** postać pochodzi z ogólnej zasady, że ugięcie jest proporcjonalne do L²·krzywizny, a krzywizna to εs/(d−x) po zarysowaniu albo M/(EI) przed nim. Stałe uwzględniające pełzanie dobrałem empirycznie z danych.

3. **Kiedy wzór może być zły**

- Bardzo wysokie stopnie zbrojenia, gdy stal rozciągana nie osiąga granicy plastyczności. y1 jest wtedy zawyżone, a to strona niebezpieczna.
- Beton wysokiej klasy (fck > 50), gdzie zmieniają się parametry bloku naprężeń, εcu i ν.
- Stosunek x3 ≥ x2 albo bardzo duża otulina (x2 − x3). W tych przypadkach t, ρeff oraz p i r w y3 i y4 zachowują się nienaturalnie.
- Bardzo mało strzemion albo ich brak (x8 → 0). Wzór na y2 nie zawiera składnika VRd,c, więc wynik będzie zaniżony.
- Momenty bliskie progu zarysowania. Przełącznik `cr` daje skok y4 i y5, więc błąd może być duży w obie strony.
- Bardzo duże lub bardzo małe x14 albo x15 poza zakresem danych. Stałe pełzania w y5 są empiryczne i mogą nie przenosić się na te wartości.
- y3 dla przekrojów bardzo smukłych lub prawie kwadratowych. Dopasowanie kombinacji min/sqrt jest tu tylko przybliżone.
- Pozostałe dopasowane stałe nie zostały sprawdzone w tej wersji na pełnych 10 wierszach, w tym skrajnych. Mogą więc dawać systematyczny błąd na nowych przypadkach.