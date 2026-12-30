1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, dp = b.x4, f = b.x5, As = b.x6, Ap = b.x7;
  const M = b.x15 * 1e6;
  const ft = 0.3 * Math.pow(f, 0.6667);
  const E = 3675 * Math.pow(f + 8, 0.3);
  const A = B * h, c0 = h - d;
  const T = As * 434.78;
  const y1 = Math.max(T * (d - 0.7708 * T / (B * f)), 0) / 1e6;
  const V = b.x8 * d * 3.913e-4;
  const X = 3.857e-4 * B * d * (1 - f / 250) * f;
  const c2 = X / V - 1;
  const y2 = Math.max(c2 >= 1 ? V * Math.min(Math.sqrt(c2), 2) : X / 2, 0);
  const te = Math.max(0.5 * A / (B + h), 2 * Math.max(dp, c0));
  const bk = Math.max(B - te, 0), hk = Math.max(h - te, 0);
  const q = 0.7854 * b.x11 * b.x11 / b.x12;
  const Lr = Math.min(As, Ap) / Math.max(bk + hk, 1);
  const ct = Math.min(Math.max(Math.sqrt(Lr / q), 1), 2);
  const y3 = bk * hk * Math.max(869.56 * Math.min(q * ct, Lr / ct), te * ft) / 1e6;
  const n = 2e5 / E;
  const r = n * As / (B * d);
  const x2 = d * (Math.sqrt(r * (r + 2)) - r);
  const dx = d - x2;
  let I = A * h * h / 12, S = 0, y4 = 0;
  if (M > ft * A * h * 0.1767) {
    I = B * x2 ** 3 / 3 + n * As * dx * dx;
    S = As * dx - Ap * (x2 - dp);
    const ss = M / (As * (d - x2 / 3));
    const pe = As / (B * Math.min(2.5 * c0, (h - x2) / 3));
    y4 = (1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 / pe) * Math.max(ss - ft * (0.4 / pe + 0.1333 * n), 0.6 * ss);
  }
  const L = b.x14;
  const y5 = Math.max(L * L * (0.1042 * M / E + 6.25e-5 * n * S) / I, 0);
  return { y1, y2, y3, y4, y5 };
}
```

2. Skąd wzięła się postać wzorów

- **y1, nośność na zginanie:** to prostokątny blok naprężeń w przekroju pojedynczo zbrojonym, z fyd = 500/1,15 i z = d − 0,4x według Eurokodu 2 (EN 1992-1-1, p. 6.1); współczynnik przy T/(B·f) dopasowałem do danych.
- **y2, nośność na ścinanie:** to metoda zmiennego nachylenia krzyżulców z EN 1992-1-1, p. 6.2.3. Jest tu nośność strzemion VRd,s z ctgθ ograniczonym do 1–2 oraz nośność krzyżulca VRd,max z ν = 0,6(1 − fck/250); przełączenie reżimów potwierdziłem na danych.
- **y3, nośność na skręcanie:** to cienkościenny przekrój zastępczy z EN 1992-1-1, p. 6.3. Grubość tef = max(A/u, 2c), nośność to minimum z udziału strzemion i zbrojenia podłużnego przy ctgθ w zakresie 1–2, a dolne ograniczenie stanowi rysa (fctm·tef). Stałe dobrałem do danych.
- **y4, szerokość rys:** to wzór z EN 1992-1-1, p. 7.3.4: sr,max = 3,4c + 0,425·k1·k2·φ/ρp,eff oraz εsm − εcm z kt = 0,4 i dolnym ograniczeniem 0,6·σs/Es. Zero pojawia się, gdy moment jest mniejszy od momentu rysującego. Postać pochodzi z normy, stałe skalowania dopasowałem do danych.
- **y5, ugięcie:** to ugięcie belki swobodnie podpartej 5ML²/(48EI) dla przekroju zarysowanego lub niezarysowanego (EN 1992-1-1, p. 7.4.3), z dodatkiem członu od skurczu proporcjonalnego do n·S/I. Ecm przyjąłem według tablicy 3.1 jako funkcję (fck + 8)^0,3, a współczynniki dopasowałem do danych.

3. Przypadki, w których wzór może być zły

- **Bardzo duże zbrojenie rozciągane (przekrój przezbrojony):** y1 może zawyżać, bo nie ma ograniczenia x/d i stal nie osiąga granicy plastyczności.
- **Duże zbrojenie ściskane (x7 ≫ x6):** y1 pomija udział zbrojenia ściskanego. Wychodzi wtedy za mało, czyli po stronie bezpiecznej (wiersz 1: 222 zamiast 230).
- **Betony powyżej C50/60:** wzory na ft, E, blok naprężeń i ν nie zawierają poprawek dla betonów wysokiej wytrzymałości.
- **Mało strzemion (c2 bliskie 1):** w y2 jest skok reżimu, więc błąd może być duży.
- **Bardzo małe lub wąskie przekroje:** gdy tef ≥ B lub h, y3 = 0. W rzeczywistości nośność jest mała, ale niezerowa.
- **y4 w pobliżu momentu rysującego:** progowe przejście z 0 na wartość dodatnią jest ostre, więc tam możliwe są duże względne błędy. To strona niebezpieczna, bo wynik 0 przy prawdziwej wartości dodatniej daje q < 1.
- **Moment poniżej momentu rysującego:** y5 liczy się z przekroju niezarysowanego, bez interpolacji ζ z EC2. Ugięcie może wyjść za małe (q < 1), gdy moment jest tuż nad progiem.
- **Bardzo długie elementy lub nietypowe x9, x10, x13:** wpływ tych wejść jest uwzględniony uproszczeniem albo wcale, więc ekstrapolacja poza zakres danych jest niepewna.