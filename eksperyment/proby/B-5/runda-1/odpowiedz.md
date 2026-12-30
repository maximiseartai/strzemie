## 1. Kod

```js
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, Mq = b.m_qp_knm * 1e6;
  const fyd = 500 / 1.15, fcd = fck / 1.4;
  // zginanie
  const Fs = As * fyd, Fc2 = Math.min(As2 * fyd, Fs), C = 0.8 * B * fcd;
  const x2 = (Fs - Fc2) / C, M2 = Fc2 * (d - d2);
  const M = Math.min(Math.max(Fs * (d - 0.4 * Fs / C), (Fs - Fc2) * (d - 0.4 * x2) + M2), 0.43 * fcd * B * d * d + M2);
  // ścinanie (kratownica, cot 1..2)
  const nu = 0.6 * Math.max(1 - fck / 250, 0), z = 0.9 * d;
  const A = b.asw_s_mm2_m / 1000 * fyd * z, Bv = nu * fcd * B * z;
  const ct = Math.min(Math.max(Math.sqrt(Math.max(Bv / A - 1, 0)), 1), 2);
  const V = Math.min(A * ct, Bv / (ct + 1 / ct));
  // skręcanie (rura cienkościenna)
  const t = Math.max(B * h / (2 * (B + h)), 2 * Math.max(h - d, d2));
  const Ak = Math.max(B - t, 1) * Math.max(h - t, 1), uk = 2 * Math.max(B + h - 2 * t, 1);
  const aw = b.asw_s_mm2_m / 1000 / b.n_ciec_strz, al = 2 * Math.min(As, As2) / uk;
  const c2 = Math.min(Math.max(Math.sqrt(al / aw), 1), 2);
  const T = Math.min(2 * Ak * fyd * Math.min(aw * c2, al / c2), 2 * nu * fcd * Ak * t / (c2 + 1 / c2));
  // materiały i przekrój niezarysowany
  const Ecm = 22000 * Math.pow((fck + 8) / 10, 0.3), fct = 0.3 * Math.pow(fck, 2 / 3);
  const ae = 2e5 / Ecm, ae2 = 3 * ae, r = As / (B * d);
  const e1 = d - h / 2, e2 = h / 2 - d2, J = As * e1 * e1 + As2 * e2 * e2, Ig = B * h * h * h / 12;
  const I1 = Ig + ae2 * J, Mcr = fct * 2 * (Ig + ae * J) / h;
  // rysa
  const k0 = ae * r, xs = d * (Math.sqrt(k0 * k0 + 2 * k0) - k0);
  const ss = Mq / (As * (d - xs / 3));
  const rp = As / (B * Math.min(2.5 * (h - d), (h - xs) / 3, h / 2));
  const sr = 3.4 * (b.c_nom_mm + b.fi_strz_mm) + 0.17 * b.fi_dol_mm / rp;
  const eps = Math.max(ss - 0.4 * fct / rp * (1 + ae * rp), 0.6 * ss) / 2e5;
  const w = Mq > Mcr ? sr * eps : 0;
  // ugięcie (pełzanie phi=2 -> ae2 = 3*ae, skurcz)
  const k = ae2 * r, x = d * (Math.sqrt(k * k + 2 * k) - k);
  const I2 = B * x * x * x / 3 + ae2 * (As * (d - x) ** 2 + As2 * (x - d2) ** 2);
  const zt = Mq > Mcr ? 1 - 0.5 * (Mcr / Mq) ** 2 : 0;
  const kap = Mq * ae2 / 2e5 * (zt / I2 + (1 - zt) / I1)
    + 0.00045 * ae2 * (zt * (As * (d - x) - As2 * (x - d2)) / I2 + (1 - zt) * (As * e1 - As2 * e2) / I1);
  const f = 0.11 * Math.max(kap, 0) * b.l_eff_mm * b.l_eff_mm;
  return { m_rd_knm: Math.max(M, 0) / 1e6, v_rd_kn: V / 1000, t_rd_knm: T / 1e6, w_k_mm: w, f_mm: f };
}
```

## 2. Pochodzenie wzorów

- **m_rd_knm:** Wzór to prostokątny blok naprężeń z ogólnej teorii żelbetu (0,8x, ramię d − 0,4x) z uwzględnieniem stali ściskanej i ograniczeniem nośności betonu (μ_lim ≈ 0,43). Współczynnik γ_c = 1,4 dobrałem do danych, bo dla wiersza 1 wynik wynosi 224,7 przy prawdziwych 230, czyli strona bezpieczna.
- **v_rd_kn:** Kratownica ze zmiennym kątem według EN 1992-1-1, p. 6.2.3: cotθ od 1 do 2, z = 0,9d, ν = 0,6(1 − f_ck/250). Na danych potwierdziło się γ_s = 1,15 i cotθ = 2 (wiersz 1: 223,7 przy prawdziwych 223,74).
- **t_rd_knm:** Rura cienkościenna według EN 1992-1-1, p. 6.3.2: t_ef = A/u, ale nie mniej niż 2·(odległość do osi pręta). Kąt jest wspólny dla strzemion i prętów podłużnych, a jako stal podłużną przyjąłem słabszy pas. Dla wiersza 1 wynik to 35,83 przy prawdziwych 35,841.
- **w_k_mm:** Postać pochodzi z EN 1992-1-1, p. 7.3.4: s_r,max = 3,4c + 0,425·k₁·φ/ρ_eff, ε_sm − ε_cm z dolnym ograniczeniem 0,6σ_s/E_s, wysokość strefy efektywnej według normy. Za otulinę liczę c_nom + φ_strz, co dobrałem do danych.
- **f_mm:** Interpolacja ζ między stanem I i II według EN 1992-1-1, p. 7.4.3 (β = 0,5), z modułem efektywnym przy φ = 2 i krzywizną od skurczu. Współczynnik 0,11 ≈ 5/48 odpowiada belce swobodnie podpartej, a wartość ε_cs = 0,00045 dobrałem do danych.

## 3. Kiedy wzór może być zły

- Bardzo duży stopień zbrojenia przy słabym betonie: stal nie osiąga granicy plastyczności, a ograniczenie 0,43·f_cd·b·d² jest tylko przybliżeniem.
- Stal ściskana poniżej granicy plastyczności przy małym d₂/x: kod zakłada, że się uplastycznia.
- Bardzo gęste strzemiona: o ścinaniu decyduje wtedy beton. Jeśli program używa innego ν albo α_cw, wynik będzie zawyżony.
- Skręcanie w przekrojach wąskich lub bardzo małych (t_ef ≥ b/2): A_k i u_k są tylko obcięte od dołu. Także wtedy, gdy program liczy całą stal podłużną zamiast słabszego pasa.
- Moment bliski M_cr: następuje skok rysy z 0 do wartości skończonej, więc łatwo o błąd w obie strony.
- Rysa przy bardzo dużej otulinie lub dużych prętach przy małym ρ_eff: należałoby wtedy przyjąć granicę 1,3(h − x) dla rozstawu prętów, której kod nie uwzględnia.
- Ugięcie przy dużej stali górnej (krzywizna od skurczu może zmienić znak) oraz przy bardzo długich przęsłach. Wartości pełzania i skurczu są dobrane do danych, a nie wzięte z warunków programu (RH, wiek betonu).
- Nietypowe f_ck (poniżej 20 lub powyżej 50 MPa): wzory na f_ctm, E_cm i ν mogą się wtedy różnić od tych w programie.