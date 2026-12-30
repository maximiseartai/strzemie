```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, A2 = b.x7, M = b.x15;
  // y1: nosnosc na zginanie (blok 0.8x, fcd=fck/1.4, fyd=500/1.15, Es*eps=700)
  const Bf = B * fck;
  const u = 760.87 * As / Bf, v = 1225 * A2 / Bf;
  const P = (v - u) / 2;
  const xq = Math.sqrt(P * P + v * d2) - P;
  const w = v * Math.max(0, Math.min(0.6169, 1 - d2 / xq));
  const x = Math.min(u - w, 0.6169 * d);
  const y1 = Math.max(0, 5.7143e-7 * Bf * (x * (d - 0.4 * x) + w * (d - d2)));
  // y2: scinanie, cot 1..2, krzyzulec betonowy
  const nu = Math.max(0, 0.6 - fck / 416.67);
  const k = b.x8 * d * 3.913e-4, m = Bf * d * nu * 6.4286e-4;
  const kk = Math.min(k, m / 2);
  const y2 = Math.min(2 * kk, Math.sqrt(kk * (m - kk)));
  // y3: skrecanie (rura cienkoscienna, cot 2)
  const Bh = B * h, cc = b.x13 + b.x11;
  const tef = Math.max(Bh / (B + h) / 2, 2 * cc + b.x10);
  const bk = B - tef, hk = h - tef;
  const y3 = Math.max(0, 8.4348e-4 * bk * hk * Math.min(0.002 * b.x8 / b.x9,
    Math.min(As, A2) / Math.max(bk + hk, 1e-9), nu * fck * tef * 6.5714e-4));
  // y4, y5: rysa i ugiecie od momentu x15
  const E = 6.534e-3 * Math.pow(fck + 8, 0.3);
  const f4 = 1.4e-7 * Math.pow(fck, 0.6667), bh2 = Bh * h;
  const r = f4 * bh2 / 3.9598 / M;
  const ar = 0.11852 * As / (E * B * d);
  const xc = d * (Math.sqrt(ar * (ar + 2)) - ar);
  const S = M / (As * (d - xc / 3));
  const kU = M / (E * bh2 * h);
  let wk = 0, curv = kU;
  if (r < 0.70711) {
    const g = B * Math.min(2.5 * (h - d), (h - xc) / 3) / As;
    wk = (17 * cc + 0.85 * b.x10 * g) * Math.max(S - f4 * g, 0.6 * S);
    const kI = S / (1.4222 * (d - xc));
    curv = kI + (kU - kI) * r * r;
  }
  const y5 = b.x14 * b.x14 * curv;
  return { y1: y1, y2: y2, y3: y3, y4: Math.max(0, wk), y5: y5 };
}
```

**2. Skąd postać wzorów**

- **y1:** Wzór pochodzi z wiedzy ogólnej (Eurokod 2, przekrój prostokątny z prostokątnym blokiem naprężeń). Uwzględnia sprężysto-plastyczną stal ściskaną, rozwiązaną dokładnie z równania kwadratowego, oraz ograniczenie x ≤ 0,617d. Współczynniki dopasowałem do danych: γc = 1,4 i fyd = 500/1,15. Na przykład wiersz 1 daje 230,3 przy wartości 230.
- **y2:** Postać to EC2 6.2.3 (strzemiona plus krzyżulec betonowy przy zmiennym cot θ od 1 do 2). Przejście na pierwiastek √(k(m−k)) potwierdziłem w danych. Na przykład wiersz z x8 = 6031,9 daje 803,6 przy wartości 803,56.
- **y3:** To EC2 6.3.2 (model rury cienkościennej, cot θ = 2). Z danych wynika, że nośność podłużna liczy się z 4·min(As, A2), czyli decyduje słabszy pas. Trzy wiersze zgadzają się z tym niemal idealnie. Współczynnik 0,97 jest zapasem bezpieczeństwa ustalonym na podstawie danych.
- **y4:** Wzór pochodzi z EC2 7.3.4: s_r,max = 3,4c + 0,425·k1·k2·φ/ρeff oraz ε z efektem usztywnienia przez beton rozciągany. Człon n·ρ przybliżyłem współczynnikiem 0,467·fct. Zgodność z danymi wynosi około ±2%.
- **y5:** To EC2 7.4.3, czyli interpolacja krzywizny między stanem zarysowanym a niezarysowanym, ζ = 1 − 0,5(Mcr/M)². Ugięcie liczę jako stała·L²·κ, a stałą dopasowałem do danych. Wiersze niezarysowane trafiają z dokładnością około 0,1%.

**3. Gdzie wzór może zawieść**

- **y3 przy x9 = 4 (cztery cięte strzemiona):** w trzech sprawdzonych wierszach prawdziwa wartość była o 6–28% niższa od min(Ts, Tl, Tm). Wynik jest wtedy zawyżony, czyli po stronie niebezpiecznej. Mechanizmu nie rozpoznałem.
- **y3, gdy decyduje krzyżulec (Tm):** w jednym wierszu wzór zawyżył wynik o około 16%.
- **y1 dla mocno przezbrojonych przekrojów:** obcinam x do 0,617d zamiast rozwiązywać przypadek ze stalą sprężystą. Daje to lekkie zaniżenie.
- **y4 i y5 tuż powyżej momentu rysującego Mcr:** w tym miejscu jest skok, więc mała zmiana M daje dużą zmianę wyniku. y4 może tu wyjść równe 0, gdy prawdziwa wartość jest dodatnia, albo odwrotnie.
- **y4 przy bardzo małym As (duże g):** uproszczony człon usztywnienia może zaniżyć szerokość rysy o kilka procent.
- **Wejścia nierealne fizycznie:** d > h, d2 > d, otulina większa niż połowa przekroju lub fck > 250. Kod zwraca wtedy skończone, nieujemne liczby, ale bez sensu fizycznego.