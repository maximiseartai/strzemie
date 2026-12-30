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

## 2. Skąd wzięła się postać wzorów

- **m_rd_knm:** Postać pochodzi z ogólnej wiedzy o prostokątnym bloku naprężeń z EC2 (0,8x, f_cd = f_ck/1,5, f_yd = 500/1,15). Dodałem ograniczenie x ≤ 0,65d, przy którym decyduje beton. Na pierwszym wierszu wynik jest około 3% za niski, bo pomijam stal górną.
- **v_rd_kn:** Wzór to kratownica ze zmiennym kątem według EC2 6.2.3 (z = 0,9d, cot θ w zakresie 1–2, ν = 0,6(1 − f_ck/250), α_cw/γ = 1/1,4). Współczynniki odczytałem z danych: pierwszy wiersz zgadza się do 0,01 kN.
- **t_rd_knm:** Wzór to cienkościenna rura według EC2 6.3. Grubość ścianki t = max(A/u, 2·(c + φ_s) + φ_l), pole A_k = (b − t)(h − t). Stal podłużna to 2·min(A_s, A_s2) na obwód rdzenia. Kąt θ dobiera się między granicami strzemion, prętów podłużnych i betonu. Postać i stałe dopasowałem do danych: pierwszy wiersz daje 35,8 wobec 35,841.
- **w_k_mm:** Postać pochodzi z EC2 7.3.4 (s_r,max = 3,4c + 0,425·k1·k2·φ/ρ_eff oraz ε_sm − ε_cm z k_t = 0,4, dolne ograniczenie 0,6·σ_s/E_s). Stałe przeliczyłem tak, by zgadzały się z danymi. Rysa wynosi 0, gdy M_qp < M_cr.
- **f_mm:** Ugięcie wynika z interpolacji ζ między sztywnością niezarysowaną a zarysowaną (EC2 7.4.3, β = 0,5) dla obciążenia równomiernego 5/48·M·L². Pełzanie uwzględnia moduł efektywny przez α_e ∝ 1/√f_ck, a skurcz dodatkowy człon krzywizny proporcjonalny do S/I. Postać jest z wiedzy ogólnej, stałe z danych.

## 3. Przypadki, w których wzór może być zły

- **Silnie przezbrojone przekroje:** ucięcie x = 0,65d jest przybliżone, a stali górnej nie liczę w zginaniu. Przy dużym A_s2 nośność może być zaniżona, co jest stroną bezpieczną.
- **f_ck > 90 MPa lub bardzo niskie f_ck:** dla f_ck ≥ 250 człon ν spada do zera. Wtedy v_rd i t_rd wynoszą 0, co jest bezpieczne, ale bardzo niedokładne.
- **Bardzo małe przekroje:** gdy 2·t ≥ b, pole A_k bywa ujemne lub bliskie zeru. Funkcja zwraca wtedy 0, co jest bezpieczne, ale niedokładne.
- **Bardzo mały lub zerowy zbrojenie strzemionami:** brak członu V_Rd,c dla betonu bez strzemion, więc v_rd jest zaniżone.
- **Rysa przy M_qp tuż powyżej M_cr:** kryterium jest skokowe, więc q może być bardzo duże albo bardzo małe.
- **Bardzo długie i smukłe belki lub nietypowe c_nom:** człon skurczu jest skalibrowany tylko na typowym zakresie.
- **Jedna cięć strzemion (n = 1) lub bardzo dużo cięć:** podział asw/n w skręcaniu może nie odpowiadać rzeczywistemu obwodowi.
- **Bardzo duże φ_dol przy małej otulinie:** granica h_c,eff = 2,5(h − d) jest przybliżona.