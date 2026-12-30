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

## 2. Skąd wzięły się wzory

- **m_rd:** Wzór to prostokątny blok naprężeń z EN 1992-1-1 (λ = 0,8, ε_cu = 3,5‰). Z kilku wierszy odczytałem f_cd = f_ck/1,5 oraz f_yd = 500/1,15. Pomijam stal górną, a gdy beton decyduje, ograniczam x do 0,65d. Dlatego wynik jest zwykle o 3–10% po stronie bezpiecznej.
- **v_rd:** Wzory kratownicy z EN 1992-1-1 6.2.3 zgadzają się z danymi dokładnie przy z = 0,9d, cot θ ∈ [1; 2] i ν·f_cd = 0,6(1−f_ck/250)·f_ck/1,4. Współczynnik 1,4 odczytałem z wierszy, w których decyduje beton. Wybór optymalnego kąta zapisałem w zwartej postaci min/sqrt.
- **t_rd:** Model to rura cienkościenna z EN 1992-1-1 6.3.2. Z danych odczytałem, że t_ef = max(A/u, 2·(c_nom + φ_strz + φ_dol/2)) oraz że jako zbrojenie podłużne liczy się 2·min(As, As2). Kąt dobieram optymalnie: T = 2A_k·min(√(q_s·q_l), q_l, 2q_s, beton). Beton liczę przy cot θ = 1.
- **w_k:** Postać pochodzi z EN 1992-1-1 7.3.4: s_r,max = 3,4c + 0,17φ/ρ_eff oraz ε_sm − ε_cm z k_t = 0,4. Uproszczenia: wspólny α_e ≈ 97,5/√f_ck, człon α_eρ wliczony w stałą 0,55, a całość podniesiona o około 8% na stronę bezpieczną. Próg zarysowania (lekko zawyżony I₁ przy h/2) dopasowałem do wierszy granicznych w danych.
- **f:** Interpolacja ζ (β = 0,5) i krzywizna skurczowa pochodzą z EN 1992-1-1 7.4.3. Wartości dopasowałem do danych: efektywny α_e ≈ 97,5/√f_ck (odpowiada φ ≈ 12/√f_cm) oraz ε_cs ≈ 4,5·10⁻⁴. Skurcz w fazie niezarysowanej pominąłem.

## 3. Kiedy wzór może się mylić

- **Przekroje silnie przezbrojone** (As ≥ ok. 3000 mm² przy niskim f_ck): M_rd jest zaniżony nawet o 10–15%.
- **Bardzo mało stali dolnej i dużo górnej:** M_rd jest zaniżony o 5–8%, bo pomijam stal górną.
- **f_ck > 50 MPa:** nie uwzględniam zmian λ, η i ε_cu. Ścinanie i skręcanie mogą być wtedy przeszacowane, a dla f_ck ≥ 250 dają 0.
- **Skręcanie, gdy decyduje beton przy cot θ ≠ 1:** wynik jest lekko przeszacowany. Nietypowe zbrojenie podłużne, np. pręty środnikowe, też nie jest ujęte.
- **Przypadki graniczne zarysowania** (M_qp ≈ M_cr, zwłaszcza przy dużej stali górnej): wzór może źle sklasyfikować rysę jako 0 albo > 0.
- **Ugięcie belek niezarysowanych z dużą stalą górną:** wynik jest zawyżony nawet o około 50%. Przy dużej stali górnej w belkach zarysowanych ugięcie jest zawyżone o 10–25%.
- **Inne pełzanie lub skurcz** (inne RH, wiek obciążenia, bardzo mały lub bardzo duży h₀): ugięcie może się mylić systematycznie.
- **Dane nielogiczne geometrycznie** (d ≥ h, otulina większa niż połowa przekroju): wyniki są skończone i nieujemne, ale nie mają sensu fizycznego.