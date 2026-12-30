## 1. Kod

```js
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, asw = b.asw_s_mm2_m;
  const mq = b.m_qp_knm, L = b.l_eff_mm, fl = b.fi_dol_mm;
  const cs = b.c_nom_mm + b.fi_strz_mm;
  // zginanie: blok prostokątny 0.8x, fcd = fck/1.5, fyd = 500/1.15
  const a = 5.333e-7 * B * fck;
  const xm = Math.min(4.348e-4 * As / a, 0.65 * d);
  const m_rd_knm = a * xm * (d - 0.4 * xm);
  // ścinanie: z = 0.9d, cot θ w zakresie 1..2, nu*fcd = 0.6(1-fck/250)fck/1.4
  const nf = fck * Math.max(1 - fck / 250, 0);
  const vs = asw * d * 3.913e-4;
  const X = B * d * nf * 3.857e-4;
  const v_rd_kn = Math.min(X / 2, 2 * vs, Math.sqrt(vs * Math.max(X - vs, vs)));
  // skręcanie: rura cienkościenna, t = max(A/u, 2a), pręty podłużne 2·min(As, As2)
  const A = B * h, U = B + h;
  const t = Math.max(A / U / 2, 2 * cs + fl);
  const qs = asw / b.n_ciec_strz * 8.696e-7;
  const ql = 8.696e-4 * Math.min(As, As2) / Math.max(U - 2 * t, 1);
  const t_rd_knm = Math.max(0, (B - t) * (h - t) *
    Math.min(Math.sqrt(qs * ql), ql, 2 * qs, 4.286e-7 * nf * t));
  // użytkowalność
  const ae = 97.5 / Math.sqrt(fck);
  const fct = 5e-8 * Math.pow(fck, 0.6667);
  const nA = ae * As;
  const Q = h * (A + 10 * As + 8 * As2);
  const r = fct * Q / mq;
  const n = nA / B;
  const x = Math.sqrt(n * (n + 2 * d)) - n;
  const x3 = x / 3, dx = d - x;
  const S2 = nA * dx;
  const I2 = B * x * x * x3 + S2 * dx;
  const z = r < 1 ? 1 - r * r / 2 : 0;
  const P = mq * ae * 0.5208;
  const G1 = P * 12 / (Q * h);
  const f_mm = L * L * (G1 + z * ((P + 5.625e-5 * S2) / I2 - G1));
  const hc = Math.min(2.5 * (h - d), (h - x) / 3);
  const rho = As / (B * hc);
  const ss = mq / (As * (d - x3));
  const w_k_mm = r < 1 ? Math.max(0, (18.36 * cs + 0.918 * fl / rho) *
    Math.max(ss - 3.3 * fct / rho, 0.6 * ss)) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

## 2. Skąd postać wzorów

- **m_rd_knm:** Prostokątny blok naprężeń (0,8x, f_cd = f_ck/1,5, f_yd = 500/1,15) pochodzi z wiedzy ogólnej (EN 1992-1-1). Ograniczenie x ≤ 0,65d wynika z danych: przy belkach przezbrojonych daje wynik bezpieczny.
- **v_rd_kn:** Wzór opiera się na modelu kratownicowym ze zmiennym kątem θ (cot θ od 1 do 2, z = 0,9d, ν = 0,6(1 − f_ck/250)). To EN 1992-1-1 §6.2.3. Optymalny kąt zapisałem w formie zamkniętej przez pierwiastek. Współczynnik betonu 1/1,4 odczytałem z danych.
- **t_rd_knm:** Model cienkościennej rury zamkniętej wziąłem z EN 1992-1-1 §6.3. Nośność to minimum z trzech warunków: strzemiona (jedno ramię), pręty podłużne i ściskany beton. Kąt θ jest dobrany optymalnie przez √(q_s·q_l). Grubość ścianki i to, że liczą się pręty 2·min(As, As2), dopasowałem do danych.
- **w_k_mm:** Postać to s_r,max·(ε_sm − ε_cm) według EN 1992-1-1 §7.3.4 (k₃ = 3,4, k₁k₂k₄ = 0,425·0,9…). Liniowy przekrój zarysowany, efektywny moduł (pełzanie) i warunek braku rysy przy M_qp < M_cr wynikają z danych.
- **f_mm:** Interpolacja ζ między przekrojem niezarysowanym i zarysowanym pochodzi z EN 1992-1-1 §7.4.3, wzór (7.18), z β = 0,5. Dodałem człon skurczu proporcjonalny do S/I. Współczynnik 5/48 dla obciążenia równomiernego to wiedza ogólna. Moduł efektywny i stałą skurczu dopasowałem do danych.

## 3. Przypadki, w których wzór może być zły

- Belki silnie przezbrojone (x/d > 0,65), gdzie stal nie płynie: M_rd jest zaniżony, czyli wynik bezpieczny, ale z dużym błędem. Duże zbrojenie górne nie jest uwzględnione w zginaniu, więc M_rd też wychodzi za niski.
- Bardzo wysoki beton (f_ck > 90) lub bardzo niski: współczynnik ν i α_e wychodzą poza zakres kalibracji.
- Bardzo gęste strzemiona: v_rd zależy wtedy od ściskanego betonu (X/2), a kąt θ = 45° może odbiegać od założeń programu.
- Przekroje bardzo smukłe lub bardzo płaskie (b ≫ h albo h ≫ b): grubość ścianki rury przy skręcaniu jest niepewna.
- Bardzo małe As2: nośność na skręcanie ograniczona prętami podłużnymi spada niemal do zera.
- M_qp tuż przy M_cr: przejście rysy z 0 do wartości dodatniej jest skokowe, więc błąd q może być duży.
- Bardzo duże otuliny lub średnice prętów: zasięg h_c,eff i rozstaw rys wychodzą poza zakres danych.
- Bardzo długie i smukłe belki: liniowy człon skurczu i stały współczynnik pełzania mogą zaniżać ugięcie, co jest stroną niebezpieczną.