## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, A2 = b.x7, M = b.x15;
  // y1: nośność na zginanie (blok 0.8x, fcd=fck/1.4, fyd=500/1.15, Es*eps=700)
  const Bf = B * fck;
  const u = 760.87 * As / Bf, v = 1225 * A2 / Bf;
  const P = (v - u) / 2;
  const xq = Math.sqrt(P * P + v * d2) - P;
  const w = v * Math.max(0, Math.min(0.6169, 1 - d2 / xq));
  const x = Math.min(u - w, 0.6169 * d);
  const y1 = Math.max(0, 5.7143e-7 * Bf * (x * (d - 0.4 * x) + w * (d - d2)));
  // y2: ścinanie, cot 1..2, krzyżulec betonowy
  const nu = Math.max(0, 0.6 - fck / 416.67);
  const k = b.x8 * d * 3.913e-4, m = Bf * d * nu * 6.4286e-4;
  const kk = Math.min(k, m / 2);
  const y2 = Math.min(2 * kk, Math.sqrt(kk * (m - kk)));
  // y3: skręcanie (rura cienkościenna, cot 2)
  const Bh = B * h, cc = b.x13 + b.x11;
  const tef = Math.max(Bh / (B + h) / 2, 2 * cc + b.x10);
  const bk = B - tef, hk = h - tef;
  const y3 = Math.max(0, 8.4348e-4 * bk * hk * Math.min(0.002 * b.x8 / b.x9,
    Math.min(As, A2) / Math.max(bk + hk, 1e-9), nu * fck * tef * 6.5714e-4));
  // y4, y5: rysa i ugięcie od momentu x15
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
  return { y1: y1, y2: y2, y3: y3, y4: wk, y5: y5 };
}
```

Kontrola na wierszu 1 dla y1: x ≈ 61,8 mm, w ≈ 47,5, wynik 230,3 kNm przy wartości w tabeli 230.

## 2. Skąd postać wzorów

- **y1:** Postać pochodzi ze znanego źródła, czyli Eurokodu 2 (EN 1992-1-1). To przekrój prostokątny z prostokątnym blokiem naprężeń 0,8x, zbrojeniem ściskanym x7 w odległości x4 i ograniczeniem ξ_lim ≈ 0,617. Współczynniki γ dopasowałem do danych.
- **y2:** Postać pochodzi z EN 1992-1-1 §6.2.3. Nośność strzemion (x8) przy cot θ od 1 do 2 jest ograniczona ściskaniem krzyżulca z ν = 0,6(1 − fck/250).
- **y3:** Postać pochodzi z EN 1992-1-1 §6.3. Jest to model rury cienkościennej (t_ef, A_k, u_k). Bierze minimum z trzech ograniczeń: strzemion (x8/x9), zbrojenia podłużnego i betonu. Grubość t_ef i cot θ = 2 dobrałem do danych.
- **y4:** Postać pochodzi z EN 1992-1-1 §7.3.4. Liczy szerokość rysy w_k = s_r,max·(ε_sm − ε_cm) z przekrojem zarysowanym (sprężyście, α_e), otuliną x13 + x11 i średnicą x10. Daje 0, gdy moment x15 nie przekracza momentu rysującego (próg r widoczny w danych jako y4 = 0).
- **y5:** Postać pochodzi z EN 1992-1-1 §7.4.3. Krzywizna jest interpolowana między fazą I i II (ζ = 1 − β(M_cr/M)²), a ugięcie jest proporcjonalne do rozpiętości x14 do kwadratu. Stałe dopasowałem do danych.

## 3. Kiedy wzór może być zły

- **Bardzo duże zbrojenie lub niska klasa betonu:** obcięcie x = ξ_lim·d w y1 jest przybliżone. Przy dużym As i małym fck wynik może być zawyżony, czyli po stronie niebezpiecznej.
- **Zbrojenie ściskane bliskie środka (duże x4) lub bardzo małe As:** reżim, w którym x7 nie osiąga plastyczności, jest modelowany uproszczonym równaniem kwadratowym.
- **fck > 50 MPa:** w danych brak takich przypadków. Parametry bloku naprężeń i ν zmieniają się wtedy w normie, a kod tego nie uwzględnia.
- **y2 przy bardzo gęstych strzemionach:** przejście do reżimu krzyżulca (cot θ < 1) jest pewne tylko w zakresie danych.
- **y3 przy bardzo małych przekrojach (t_ef ≥ B/2):** A_k i u_k dążą do zera, więc wynik jest bliski 0 i może być zaniżony.
- **y3 przy x9 innym niż 2 lub 4:** nie wiadomo na pewno, czy x9 to liczba cięć, czy rozstaw. Interpretację dopasowałem tylko do dwóch wartości.
- **y4 w pobliżu momentu rysującego (r ≈ 0,707):** wynik skacze z 0 do wartości dodatniej. Mały błąd progu daje q = 0 albo duże q.
- **y5 dla bardzo krótkich lub bardzo długich belek i nietypowych schematów podparcia:** stała 1,4222 i stała schematu są dopasowane, a nie wyprowadzone. Pełzanie, jeśli występuje w programie, siedzi tylko w dopasowanym E.
- **Skrajne x10 i x13 (bardzo duże pręty lub otuliny):** s_r,max może wtedy wymagać górnego ograniczenia 1,3(h − x), którego kod nie ma.