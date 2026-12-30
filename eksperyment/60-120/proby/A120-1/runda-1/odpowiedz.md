## 1. Kod

```js
export function oblicz(b) {
  const bw = b.x1, h = b.x2, d = b.x3, As = b.x6, As2 = b.x7, fc = b.x13, L = b.x14;
  const fyd = 500 / 1.15;
  const fcd = 0.85 * fc / 1.5;
  const d2 = Math.max(h - d, 1);
  // y1: zginanie, blok prostokątny 0.8x, stal ściskana ze zgodności odkształceń
  const T = As * fyd;
  const a = 0.8 * fcd * bw;
  const k = 700 * As2;
  const p = k - T;
  let x = (-p + Math.sqrt(p * p + 4 * a * k * d2)) / (2 * a);
  let fs2 = 700 * (x - d2) / x;
  if (fs2 > fyd) {
    fs2 = fyd;
    x = Math.max((T - As2 * fyd) / a, 1e-3);
  }
  const Cc = a * x;
  const y1 = Math.max(Cc * (d - 0.4 * x) + As2 * fs2 * (d - d2), 0) / 1e6;
  // y2: ścinanie strzemionami, zmienny kąt theta, cot theta w [1, 2]
  const Asw = b.x9 * 3.14159 * b.x11 * b.x11 / 4;
  const z = 0.9 * d;
  const Vs1 = Asw * fyd * z / b.x12;
  const nu = 0.6 * Math.max(1 - fc / 250, 0.1);
  const Vmax0 = bw * z * nu * fcd;
  let c = Math.sqrt(Math.max(Vmax0 / Vs1 - 1, 0));
  c = Math.min(Math.max(c, 1), 2);
  const y2 = Math.min(Vs1 * c, Vmax0 / (c + 1 / c)) / 1e3;
  // y3: moment rysujący, przekrój niezarysowany
  const fctm = 0.3 * Math.pow(fc, 2 / 3);
  const y3 = 1.15 * fctm * bw * h * h / 6 / 1e6;
  // y4: szerokość rys, stała z lekkim zapasem
  const y4 = 0.28;
  // y5: ugięcie, skalowanie ~ L^2/d
  const y5 = 2e-4 * L * L / d;
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}
```

## 2. Skąd postać wzorów

- **y1:** Wzór pochodzi z wiedzy ogólnej, czyli z nośności na zginanie belki żelbetowej według Eurokodu 2 (prostokątny blok naprężeń 0,8x, fyd = 500/1,15, fcd = 0,85·fc/1,5). Dodałem zbrojenie ściskane x7 na ramieniu d2 = h − d, z naprężeniem wyznaczonym ze zgodności odkształceń. Dało to około 227 przy wartości prawdziwej 230 w wierszu 1 oraz około 57,8 przy 58,0 w wierszu 2.
- **y2:** To nośność strzemion na ścinanie według EC2 6.2.3 (metoda zmiennego kąta theta, cot θ w przedziale [1, 2]) z ograniczeniem przez ściskane krzyżulce betonowe VRd,max.
- **y3:** Przyjąłem moment rysujący fctm·b·h²/6 według EC2. Współczynnik 1,15, który ma uwzględniać wpływ stali, dobrałem z danych: w wierszu 1 daje około 30,7 przy 35,8, a w wierszu 2 około 23,8 przy 24,5.
- **y4:** Nie znalazłem zależności, więc użyłem stałej. Jest ona nieco powyżej mediany z danych, bo zaniżenie jest karane trzy razy mocniej.
- **y5:** Postać L²/d wynika z ogólnej teorii ugięć belek, a stałą dopasowałem do danych bardzo zgrubnie.

## 3. Gdzie wzory mogą być złe

- **y1:** Wzór zakłada, że stal rozciągana się uplastycznia. Przy dużych As (przezbrojenie, duże x/d) nośność zostanie przeszacowana. Ramię d2 = h − d jest tylko przybliżeniem.
- **y2:** Przy bardzo gęstych strzemionach decyduje VRd,max, a współczynnik ν może się różnić od tego, którego użył program.
- **y3:** Wzór zaniża wynik przy dużym zbrojeniu (wiersz 1 i podobne), bo nie uwzględnia przekroju sprowadzonego.
- **y4:** Wzór jest zły tam, gdzie prawdziwa wartość wynosi 0 (przekrój niezarysowany, bo moment użytkowy jest mniejszy od momentu rysującego), oraz przy dużych rysach (na przykład 0,76). Wynik nie zależy od obciążenia.
- **y5:** Pominąłem obciążenie (prawdopodobnie x15), sztywność przekroju zarysowanego i pełzanie. Błędy sięgają kilkudziesięciu procent, a dla krótkich, sztywnych belek wynik jest wyraźnie zawyżony.
- **Wszystkie wyniki:** Wzory mogą się rozjechać z danymi, jeśli program używa innych współczynników materiałowych (γc, γs, α_cc) albo innej stali niż B500.