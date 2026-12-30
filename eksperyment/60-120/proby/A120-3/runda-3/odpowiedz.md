1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, A1 = b.x6, A2 = b.x7;
  const k = 4.3478e-4;
  const y1 = A1 * Math.max(0, d - A1 / (B * f) * 312.8) * k;
  const z = 0.9 * d;
  const Vs = b.x8 * z * k;
  const Vm = B * z * f * (250 - f) * 1.7143e-6;
  const r = Vm / Vs;
  const y2 = Math.max(0, Math.min(2 * Vs, r < 2 ? Vm / 2 : Vs * Math.sqrt(r - 1)));
  const t = Math.max(B * h / (2 * (B + h)), 2 * b.x4);
  const bt = Math.max(B - t, 1), ht = Math.max(h - t, 1);
  const Ak = bt * ht;
  const Ts = Ak * 683 * b.x11 * b.x11 / b.x12;
  const Tl = Ak * 869.56 * Math.min(A1, A2) / (bt + ht);
  const ct = Math.min(2, Math.max(1, Math.sqrt(Tl / Ts)));
  const y3 = Math.min(Ts * ct, Tl / ct) / 1e6;
  const n = 18.14 / Math.pow(f + 8, 0.3);
  const nr = n * A1 / (B * d);
  const x = (Math.sqrt(nr * (nr + 2)) - nr) * d;
  const hx = Math.max(h - x, 0);
  const pw = Math.pow(f, 0.6667);
  const I0 = B * h * h;
  const Mcr = pw * I0 * 5.25e-8;
  const cr = b.x15 > Mcr;
  const s0 = b.x15 / (A1 * (d - x / 3));
  const e = Math.max(h - d, 1);
  const p = A1 / (B * e);
  const fi = b.x10;
  const nb = A1 / (0.7854 * fi * fi);
  const sr = B > e * (5 * nb - 3) ? 1.3 * hx : 3.4 * (b.x13 + b.x11) + 0.425 * fi / p;
  const y4 = cr ? sr * Math.max(s0 - 3.375e-7 * pw / p, 0.6 * s0) * 5 : 0;
  const q = Mcr / b.x15;
  const zt = cr ? 1 - 0.5 * q * q : 0;
  const u = s0 / (d - x) * 0.99;
  const v = b.x15 * n / (I0 * h) * 16.88;
  const y5 = b.x14 * b.x14 * (zt * u + (1 - zt) * v);
  return { y1, y2, y3, y4, y5 };
}
```

2. Skąd postać wzorów

- **y1 (nośność na zginanie):** wzór pochodzi z Eurokodu 2 (EN 1992‑1‑1). Jest to prostokątny blok naprężeń z fyd = 500/1,15, czyli MRd = As·fyd·(d − 0,5·x_bloku). Współczynniki dopasowałem do danych.
- **y2 (nośność na ścinanie):** to metoda zmiennego nachylenia krzyżulców z EN 1992‑1‑1 §6.2.3. Brane jest mniejsze z VRd,s = Asw/s·z·fywd·cotθ oraz VRd,max, przy cotθ ograniczonym do zakresu 1–2. Postać pochodzi z normy, stałe sprawdziłem na danych.
- **y3 (nośność na skręcanie):** wzór wziąłem z EN 1992‑1‑1 §6.3. Przekrój zastąpiłem cienkościennym, z grubością tef = max(A/u, 2c). Liczę nośność strzemion i nośność podłużną, a kąt krzyżulców dobieram w granicach 1–2. Reszta jest dopasowana do danych.
- **y4 (szerokość rys):** to wzór EN 1992‑1‑1 §7.3.4, wk = sr,max·(εsm − εcm). Zero przyjmuję dla przekrojów niezarysowanych, czyli gdy M < Mcr. Współczynnik n zależy od fck, a rozstaw rys sr przełącza się przy dużym rozstawie prętów. Postać jest z normy, stałe dobrałem do danych.
- **y5 (ugięcie):** to interpolacja ζ między stanem zarysowanym a niezarysowanym według EN 1992‑1‑1 §7.4.3, z ζ = 1 − 0,5·(Mcr/M)². Krzywizna jest pomnożona przez L². Postać pochodzi z normy, stałe z danych.

3. Gdzie wzór może być zły

- **y1:** przekroje silnie przezbrojone, czyli bardzo duże x6 przy małym x1·x5. Wzór obcina wtedy wynik do zera, a prawdziwy program może ograniczać x/d inaczej.
- **y2:** beton o x5 > 50 lub bardzo duży. Współczynnik (1 − f/250) i ewentualne ν1 mogą tam działać inaczej. To samo dotyczy bardzo małego zbrojenia x8, poniżej minimum.
- **y3:** przekroje bardzo smukłe albo z grubą otuliną, gdy 2·x4 zbliża się do x1. Wtedy bt i ht dochodzą do dolnego ograniczenia 1 mm. Wzór słabo opisuje też przypadki, w których decyduje zbrojenie podłużne x7, a nie x6.
- **y4:** przypadki bliskie granicy M ≈ Mcr, gdzie wynik skacze od 0. Ryzykowne są też bardzo duże średnice x10 i nietypowe otuliny x13. Przełącznik rozstawu sr jest dopasowany przybliżenie.
- **y5:** bardzo długie rozpiętości x14 i momenty x15 bliskie Mcr. Ryzykowny jest też beton spoza zakresu 20–50, bo zależność modułu i pełzania od x5 jest tylko przybliżona potęgą.
- **Wszystkie wyniki:** wymiary daleko poza zakresem danych, np. x3 > x2, oraz wejścia, których rolę zgadłem, czyli x9 i x12.