**1. Kod**

```js
export function oblicz(b) {
  const B = b.x1, H = b.x2, D = b.x3, F = b.x5, As = b.x6, A2 = b.x7, f = b.x10;
  const M = b.x15 * 1e6;
  const bh = B * H;
  const bd = B * D;
  const hd = H - D;
  // fk = 0.18*fctm, Mcr = moment rysujący przyjęty w danych
  const fk = 0.054 * Math.pow(F, 0.6667);
  const Mcr = fk * bh * H;
  // y1: zginanie, blok naprężeń, bez zbrojenia ściskanego
  const BF = B * F;
  const y1 = Math.max(As * (D - 312.8 * As / BF), 0) * 4.391e-4;
  // y2: ścinanie, zmienny kąt krzyżulca (cot od 1 do 2)
  const A = b.x8 * D * 3.913e-4;
  const V = bd * F * (250 - F) * 1.5429e-6;
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(m * (V - m)));
  // y3: skręcanie
  const t = Math.max(bh / (2 * (B + H)), 2 * Math.max(hd, b.x4));
  const p = Math.max(B - t, 0);
  const r = Math.max(H - t, 0);
  const a = b.x8 / b.x9;
  const l = 1000 * Math.min(As, A2) / (p + r);
  const y3 = p * r * Math.max(Math.min(l, 2 * a, Math.sqrt(a * l)), 6.389 * t * fk) * 8.6956e-7;
  // przekrój zarysowany z długotrwałym alfa_e ~ 1/fctm
  const n = 8.64 / fk * As / bd;
  const x = (Math.sqrt(n * (n + 2)) - n) * D;
  const z = D - x / 3;
  const hx = H - x;
  const ss = M / (As * z);
  // y4: szerokość rys (gałąź 1.3(h-x) przy dużym rozstawie prętów)
  const ire = B * Math.min(7.5 * hd, hx) / As;
  const cc = b.x13 + b.x11;
  const g = cc + f / 2;
  const w = 0.7854 * f * f;
  const sr = (B - 2 * g) * w > 5 * g * (As - w) ? 6.5e-6 * hx : 1.7e-5 * cc + 2.833e-7 * f * ire;
  const de = Math.max(ss - fk * (0.7407 * ire + 10), 0.6 * ss);
  const cr = M > Mcr;
  const y4 = cr ? Math.max(sr * de, 0) : 0;
  // y5: ugięcie długotrwałe (pełzanie + skurcz, interpolacja zarysowania)
  const rr = Mcr / M;
  const kI = 5.512e-5 * (M / H + 32 * (As - A2)) / Mcr;
  const kII = (ss / (D - x) + 135 / z) / ((1 + rr * rr) * (1.808e6 + 4.519e7 * A2 / bd));
  const y5 = b.x14 * b.x14 * Math.max(cr ? kII : kI, 0);
  return { y1, y2, y3, y4, y5 };
}
```

Kod ma 119 działań i 24 stałe liczbowe.

**2. Skąd wzięła się postać wzorów**

- **y1:** Postać to nośność na zginanie przekroju pojedynczo zbrojonego wg EN 1992-1-1 (blok parabola-prostokąt, fyd = 500/1.15). Pominięcie zbrojenia ściskanego jest uproszczeniem z danych: zaniża wynik o 0–2%, czyli błąd leży po stronie bezpiecznej.
- **y2:** Wzór to EN 1992-1-1, p. 6.2.3: VRd,s przy zmiennym kącie krzyżulca z cot θ od 1 do 2, ograniczone przez VRd,max z ν = 0.6(1 − fck/250). Dane odtwarza dokładnie.
- **y3:** Wzór to EN 1992-1-1, p. 6.3: ścianka zastępcza tef, warunki strzemion, zbrojenia podłużnego i momentu rysującego. Dane odtwarza dokładnie.
- **y4:** Wzór to EN 1992-1-1, p. 7.3.4: sr,max = 3.4c + 0.17φ/ρeff albo 1.3(h − x), gdy rozstaw prętów przekracza 5(c + φ/2), oraz kt = 0.4. Z danych wynikło, że naprężenie w stali liczone jest z długotrwałym αe (~1/fctm), a gałąź 1.3(h − x) jest potrzebna (wiersz 400×650, 2 pręty φ32).
- **y5:** Struktura pochodzi z EN 1992-1-1, p. 7.4.3: krzywizna od obciążenia przy Ec,eff plus krzywizna skurczowa z S/I, interpolowane między stanami zarysowanym i niezarysowanym. Stałe dopasowałem do danych: współczynnik pełzania, εcs, wpływ zbrojenia ściskanego przez 1/(1 + 25ρ′) i łagodniejszą interpolację 1/(1 + (Mcr/M)²).

**3. Przypadki, w których wzory mogą być złe**

- **y5:**
  - M tuż powyżej Mcr: skok między gałęziami, możliwe zaniżenie.
  - Bardzo duże ρ′ przy dużym ρ i dużym d2/d (np. 250×300 z dużym A2): zaniżenie do około 15%.
  - Małe przekroje: większe pełzanie i skurcz niż w modelu.
  - Belki niezarysowane z A2 ≫ As: wynik obcięty do 0.
- **y4 i y5, gałąź rozstawu:** Działa tylko przy jednej warstwie prętów o średnicy x10 i otulinie liczonej jako x13 + x11.
- **Beton powyżej C50/60:** Zmienia się wzór na fctm, a model pełzania jest przybliżony; dotyczy y3, y4, y5 i progu zarysowania.
- **y1:** Przekroje mocno przezbrojone lub z bardzo dużym A2. Wzór nie uwzględnia nieuplastycznienia stali ani udziału A2, a przy skrajnym As wynik spada do 0.
- **y2:** fck ≥ 250, czyli wartości fizycznie bez sensu.
- **Dane nielogiczne:** np. d > h; wtedy y4 zostanie obcięte do 0.