The formulas for y1 and y2 come from Eurocode 2 and match the checked rows well. Formulas y3, y4 and y5 are only rough estimates.

## 1. Kod

```javascript
export function oblicz(b) {
  const bw = b.x1, h = b.x2, d = b.x3, As = b.x6, fc = b.x13, L = b.x14;
  const fyd = 500 / 1.15;
  const fcd = 0.85 * fc / 1.5;
  // y1: nośność na zginanie (EC2, prostokątny blok naprężeń, bez limitu x/d)
  const T = As * fyd;
  const x = T / (0.8 * fcd * bw);
  const y1 = Math.max(T * (d - 0.4 * x), 0) / 1e6;
  // y2: nośność na ścinanie strzemionami, kąt theta zmienny, cot theta w [1, 2]
  const Asw = b.x9 * 3.14159 * b.x11 * b.x11 / 4;
  const z = 0.9 * d;
  const Vs1 = Asw * fyd * z / b.x12;
  const nu = 0.6 * Math.max(1 - fc / 250, 0.1);
  const Vmax0 = bw * z * nu * fcd;
  let c = Math.sqrt(Math.max(Vmax0 / Vs1 - 1, 0));
  c = Math.min(Math.max(c, 1), 2);
  const y2 = Math.min(Vs1 * c, Vmax0 / (c + 1 / c)) / 1e3;
  // y3: moment rysujący, przybliżenie
  const fctm = 0.3 * Math.pow(fc, 2 / 3);
  const y3 = 1.15 * fctm * bw * h * h / 6 / 1e6;
  // y4: szerokość rys, przybliżenie stałą
  const y4 = 0.28;
  // y5: ugięcie, przybliżenie ~ L^2/d
  const y5 = 2e-4 * L * L / d;
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}
```

## 2. Pochodzenie wzorów

- **y1:** Postać pochodzi z Eurocode 2 (EN 1992-1-1). To nośność przekroju zginanego: fyd = 500/1,15, fcd = 0,85·fc/1,5 oraz blok naprężeń 0,8x. Zgodność sprawdziłem na kilku wierszach:
  - wiersz 2: wynik ok. 57,9 przy wartości prawdziwej 58,0;
  - wiersz 12: wynik ok. 548 przy 559;
  - wiersz 1: wynik 213,5 przy 230, czyli wzór lekko zaniża.
- **y2:** Postać pochodzi z Eurocode 2, punkt 6.2.3. Wzór to VRd,s = Asw/s·z·fywd·cotθ z ograniczeniem przez VRd,max.
  - Dla wierszy 1 i 2 zgodność jest niemal dokładna przy cotθ = 2: 223,7 przy 223,74 oraz 274,3 przy 274,24.
  - Dla wiersza 12 decyduje VRd,max. Wzór daje tam ok. 687 przy 727, więc zaniża.
- **y3:** Postać to moment rysujący fctm·b·h²/6 z wiedzy ogólnej (wzór na fctm z EC2). Współczynnik 1,15 dobrałem z dwóch wierszy. To przybliżenie, które nie modeluje dokładnie zbrojenia.
- **y4:** Jest to stała dobrana z danych na górnej części zakresu, bo dla y4 zaniżenie jest karane mocniej. Nie zidentyfikowałem wzoru na szerokość rys.
- **y5:** Postać ~L²/d to ogólna skala ugięcia belki. Współczynnik dobrałem z kilku wierszy (np. wiersze 1, 2 i 3).

## 3. Kiedy wzór może być zły

- **y1:**
  - Wzór zakłada uplastycznienie stali, więc dla belek silnie przezbrojonych (bardzo duże As, małe b) może zawyżać.
  - Pomija zbrojenie ściskane x7, więc przy dużym x7 zaniża (wiersz 1).
- **y2:**
  - Strefa przejściowa, gdzie decyduje VRd,max, może dawać wyniki zaniżone o ok. 5%.
  - Wzór może zawieść przy bardzo małym rozstawie strzemion albo przy bardzo dużym fc.
- **y3:**
  - Zbrojenie, a więc przekrój sprowadzony, nie jest uwzględnione.
  - Błędy rzędu ±20% są możliwe.
- **y4:**
  - Wartość jest stała, więc wzór jest zły tam, gdzie prawdziwe y4 = 0 (przekrój niezarysowany) oraz dla dużych rys (np. 0,76).
- **y5:**
  - Pomija obciążenie, zbrojenie, zarysowanie i x15.
  - Duże błędy są możliwe przy skrajnych rozpiętościach i przekrojach niezarysowanych.
- **Wejścia nieużywane:** x4, x5, x8, x10 i x15 nie są użyte w żadnym wzorze.