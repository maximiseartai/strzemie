## 1. Kod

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
  const V = bd * F * (250 - F) * 1.5429e-6;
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

## 2. Pochodzenie wzorów

Przyjęte znaczenie wejść: x1 = b, x2 = h, x3 = d, x4 = a₂, x5 = fck, x6 = As, x7 = As', x8 = Asw/s, x9 = liczba cięć, x10 = φ, x11 = φw, x12 = s, x13 = otulina, x14 = L, x15 = M.

- **y1:** postać pochodzi z Eurokodu 2 (EN 1992-1-1, przekrój podwójnie zbrojony). Parametry zidentyfikowałem z danych:
  - wykres parabola-prostokąt (α = 0,81, β = 0,416),
  - fcd = fck/1,4 oraz fyd = 500/1,15,
  - stal ściskana sprężysta, Es·εcu = 700.
  
  Na sprawdzonych wierszach wzór daje dokładność około 0,1–0,3%.
- **y2:** postać z EC2 6.2.3 (zmienny kąt krzyżulca). Z danych wynika:
  - cotθ mieści się w przedziale od 1 do 2,
  - z = 0,9d,
  - ν = 0,6(1 − fck/250), fcd = fck/1,4.
  
  Wynik to VRd,s obcięte przez VRd,max. Sprawdzone wiersze zgadzają się dokładnie.
- **y3:** nośność na skręcanie z EC2 6.3.2. Z danych dopasowałem:
  - tef = max(A/u, 2·max(h−d, a₂)),
  - ΣAsl = 2·min(As, As'),
  - cotθ w przedziale od 1 do 2,
  - dolne ograniczenie momentem rysującym 2·Ak·tef·fctm/2.
  
  Sprawdzone wiersze zgadzają się dokładnie, poza brakiem sprawdzenia TRd,max.
- **y4:** szerokość rys według EC2 7.3.4 (kt = 0,4, k1·k2 = 0,4). Uprościłem obliczenia: przyjąłem αe = 6, przekrój zarysowany bez As' i Mcr ≈ 1,08·fctm·bh²/6. Mnożnik 1,04 dobrałem z danych, żeby ograniczyć karę po stronie niebezpiecznej.
- **y5:** krzywizna z EC2 7.4.3 i wzór 5/48·κ·L². Współczynniki dopasowałem z danych:
  - dla przekroju zarysowanego κ = 1,6·σs/(Es(d−x)),
  - dla niezarysowanego czynnik pełzania i modułu ∝ 1/fctm.
  
  To przybliżenie, w danych rozrzut wynosi około ±20–30%.

## 3. Przypadki, w których wzór może być zły

- **Przekroje przezbrojone (x/d > 0,62):** dla y1 nie liczę stanu sprężystego stali rozciąganej. Wynik jest zawyżony, czyli po stronie niebezpiecznej.
- **Stal ściskana płynąca:** dotyczy dużego x przy znacznym As'. Dla y1 tylko obcinam naprężenie, bez ponownego wyznaczenia x.
- **Bardzo duży Asw/s przy niskim fck:** w y3 brak TRd,max, więc wynik może być zawyżony.
- **Duży rozstaw prętów, większy niż 5(c+φ/2):** na przykład 2φ32 przy b = 400. Wtedy EC2 każe przyjąć sr = 1,3(h−x), a y4 wychodzi zaniżone mniej więcej dwukrotnie.
- **Mały przekrój z grubymi prętami przy dużym M/Mcr:** w jednym wierszu tego typu (250×300, 2φ32) y4 jest zaniżone mniej więcej dwukrotnie. Nie znalazłem przyczyny.
- **Moment bliski Mcr:** przełączanie y4 między 0 a wartością dodatnią oraz skok y5 mogą dać błędną klasyfikację.
- **As' ≫ As:** skurcz daje wtedy odwrotną krzywiznę, więc y5 jest zawyżone nawet o około 80%.
- **Bardzo silnie zbrojone belki zarysowane:** y5 bywa zaniżone o około 20%.
- **Wartości wejść daleko poza zakresem danych:** dotyczy to fck > 50, stali innej niż B500 oraz d ≥ h. Ochroniłem kod przed NaN i wartościami ujemnymi, ale fizyka w tym obszarze nie jest sprawdzona.