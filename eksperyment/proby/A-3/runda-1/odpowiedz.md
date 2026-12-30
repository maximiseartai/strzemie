## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d2 = b.x4, f = b.x5, As = b.x6, A2 = b.x7, w = b.x8, p = b.x10, M = b.x15;
  const d = Math.min(b.x3, h);
  const bh = B * h, Bd = B * d, hd = h - d;
  // y1: MRd [kNm]; siły w MN, długości w mm; stal x7 na głębokości x4, sprężysta lub uplastyczniona
  const C = 5.786e-7 * B * f;
  const Fs = As * 4.3478e-4;
  const A2E = A2 * 7e-4;
  const k = (A2E - Fs) / 2;
  const Xe = Math.sqrt(k * k + C * A2E * d2) - k;
  const Xp = Math.max(Xe, (As - A2) * 4.3478e-4);
  const xm = Math.min(Xp / C, 0.617 * d);
  const y1 = Math.max(C * xm * (d - 0.416 * xm) + (Fs - Xp) * (d - d2), 0);
  // y2: VRd,s z ograniczeniem VRd,max (zmienny kąt krzyżulców)
  const ws = w * d * 3.913e-4;
  const vm = Bd * f * (250 - f) * 1.5428e-6;
  const m = Math.min(ws, vm / 2);
  const y2 = Math.min(2 * ws, Math.sqrt(m * (vm - m)));
  // y3: nośność na skręcanie
  const q = bh / (B + h);
  const t = Math.min(2 * Math.max(d2, hd, q / 4), q);
  const bk = B - t, hk = h - t;
  const a = w / (1e3 * b.x9);
  const l = Math.min(As, A2) / (bk + hk);
  const y3 = 8.696e-4 * bk * hk * Math.min(2 * a, Math.sqrt(a * l), l);
  // y4: szerokość rys [mm]
  const aL = 54.42 / (f + 8) ** 0.3;
  const ft = f ** 0.6667;
  const n = aL * As / Bd;
  const x = d * (Math.sqrt(n * (n + 2)) - n);
  const hx = h - x;
  const M5 = 5 * M;
  const sE = M5 / (As * (d - x / 3));
  const r3 = B * Math.min(7.5 * hd, hx) / As;
  const eps = Math.max(sE - 2e-7 * ft * (r3 + aL), 0.6 * sE);
  const sr = Math.min(1.3 * hx, 3.4 * (b.x13 + b.x11) + 0.05667 * p * r3);
  const bhh = bh * h;
  const R = 5.3e-8 * ft * bhh / M;
  const cr = R < 1;
  const y4 = cr ? sr * eps : 0;
  // y5: ugięcie [mm]
  const u = M5 * aL / (bhh * h);
  const zk = cr ? (2 - R * R) * 0.069 * sE / (d - x) : 0;
  const y5 = b.x14 ** 2 * Math.max(zk, u);
  return { y1, y2, y3, y4, y5 };
}
```

Budżet według mojego liczenia: około 119 działań i 24 stałe.

## 2. Skąd postać wzorów

- **y1**: postać pochodzi z wiedzy ogólnej (EC2: blok parabola-prostokąt ze współczynnikami 0,81 i 0,416, fyd = 500/1,15, εcu·Es = 700 MPa, granica x/d = 0,617). Z danych wynika, że x7 to zbrojenie górne na głębokości x4 (sprężyste, a po przekroczeniu granicy uplastycznione). Sprawdziłem to ręcznie: 230,05 wobec 230; 56,04 wobec 56,031; 58,01 wobec 58,006; 409,7 wobec 408,6.
- **y2**: to EC2 6.2.3, VRd,s przy cotθ ≤ 2 i optymalnym kącie z VRd,max, przy ν1 = 0,6(1 − f/250). Stałe dopasowałem do danych (274,24 i 803,56 wychodzą dokładnie).
- **y3**: to EC2 6.3.2 (tef, Ak, strzemiona i podłużne, ograniczenia kąta). Postać przejąłem z poprzedniej wersji i ręcznie potwierdziłem na danych (35,84 i 24,49).
- **y4**: to EC2 7.3.4: wzór na sr,max i różnica odkształceń z kt = 0,4 oraz członem (1 + αe·ρ), gdzie αe = aL/3. Przełącznik dla rzadkiego rozstawu prętów zastąpiłem przez min(1,3(h − x), …). Próg zarysowania 5,3e‑8·fck^(2/3)·b·h² wyznaczyłem z danych. W poprzednim kodzie był błąd jednostek: próg wynosił 0,053 zamiast 5,3e‑8, więc kod zawsze dawał y4 = 0.
- **y5**: postać to interpolacja EC2 7.4.3 (ζ = 1 − 0,5(Mcr/M)²) z krzywizną przekroju zarysowanego εs/(d − x). Współczynnik 0,138·L² dobrałem na kilku wierszach i przesunąłem w stronę bezpieczną. Gdy M < Mcr, wzór używa przekroju niezarysowanego.

## 3. Gdzie wzór może się mylić

- **y5 to najsłabszy wynik.** Dane wskazują na skurcz i zmienny współczynnik pełzania, których nie modeluję. Błąd sięga około ±25%. Wzór przeszacowuje przy dużym x7 / x6 i zaniża przy małym x7 oraz długich, słabo zbrojonych belkach.
- **y5 dla niezarysowanych belek:** rozrzut wynosi około ±20%, a wzór zaniża przy niskim fck.
- **y1 przy przezbrojeniu** (x/d > 0,617) jest przybliżony do ±0,5%. Brak dolnego ograniczenia naprężenia w stali x7 przy bardzo małym x (rozciąganie powyżej fyd) daje lekkie zawyżenie.
- **y1, y2, y3, y4 przy fck > 50:** parametry bloku naprężeń, ν oraz αe nie są skorygowane.
- **y4:**
  - Przekrój zarysowany liczę bez zbrojenia x7. Przy x7 ≈ x6 wynik jest zawyżony o około 3%.
  - Bardzo rzadki rozstaw prętów (szerokie belki z 2 prętami) jest przybliżony przez min.
  - Przy M bliskim Mcr wynik skacze z 0 na wartość dodatnią.
- **y3:** zastosowanie min(x6, x7) wynika z danych, nie z normy. Nie modeluję zmiażdżenia betonu przy skręcaniu (TRd,max).
- **Wejścia niefizyczne** (x3 > x2, x4 > x3, fck > 250): wyniki pozostają skończone i nieujemne, ale nie mają sensu fizycznego.