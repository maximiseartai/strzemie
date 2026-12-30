**1. Kod**

```js
export function oblicz(b) {
  const fck = b.f_ck_mpa, bw = b.b_mm, h = b.h_mm, d = b.d_mm, fi = b.fi_dol_mm;
  const As1 = b.as_dol_mm2, asw = b.asw_s_mm2_m, fy = 4.348e-4, S = 120;
  // nu*fcd/5e5 (EC2 6.6N, alfa_cc=1, gamma_c=1.5), max chroni przy fck>250
  const nf = Math.max(8e-7 - fck / 3.125e8, 0) * fck;
  // ZGINANIE: blok 0.8x, x <= x_lim = 0.617d (B500, eps_cu=3.5 promila); wynik w kNm
  const lam = 5.333e-7 * bw * fck;
  const x = Math.min(As1 * fy / lam, 0.617 * d);
  const m_rd_knm = lam * x * (d - 0.4 * x);
  // ŚCINANIE: z=0.9d, 1<=cot<=2, kąt optymalny w postaci zamkniętej
  const v2 = asw * d * 7.826e-4, q = v2 / 4;
  const hc = bw * d * nf * 225;
  const v_rd_kn = Math.min(hc, v2, Math.sqrt(v2 * Math.max(hc - q, q)));
  // SKRĘCANIE: rura t_ef = max(A/u, 2c), ograniczona do bh/(b+h); jednostki /5e5
  const c = b.c_nom_mm + b.fi_strz_mm;
  const Ac = bw * h, sbh = bw + h, t0 = Ac / sbh;
  const tef = Math.min(Math.max(t0 / 2, 2 * c + fi), t0);
  const u1 = sbh - tef, Ak = Ac - tef * u1;
  const qw = asw * 8.696e-7 / b.n_ciec_strz;
  const ql = (As1 + b.as_gora_mm2) * fy / (u1 - tef);
  const ct = nf * tef;
  const t_rd_knm = Ak * Math.min(2 * qw, ql, ct / 2, Math.sqrt(qw * Math.min(ql, Math.max(ct - qw, qw))));
  // SGU: Ec,eff = 1746*sqrt(fck) (pełzanie ok. 15/sqrt(fcm)), skurcz 0.5 promila
  const ae = 114.5 / Math.sqrt(fck);
  const ar = ae * As1 / (bw * d);
  const x2 = d * (Math.sqrt(ar * (ar + 2)) - ar);
  const dx = d - x2, zc = d - x2 / 3;
  const M = b.m_qp_knm * 1e6;
  const fctm = 0.3 * Math.pow(Math.min(fck, 55), 0.667);
  const W = Ac * h / 6, hh = h / 2, Mcr = fctm * W;
  const cr = M > Mcr;
  const zeta = cr ? 1 - 0.5 * (Mcr / M) ** 2 : 0;
  const sig = M / (As1 * zc);
  // ir = 0.4/rho_p,eff
  const ir = bw * Math.max(Math.min(h - d, (h - x2) * 0.1333), 1) / As1;
  const w_k_mm = cr ? (1.7e-5 * c + 2.125e-6 * fi * ir) * Math.max(sig - fctm * ir, 0.6 * sig) : 0;
  // krzywizny razy Es: faza I (przekrój sprowadzony) i faza II; skurcz przeliczony na 5/48
  const lev = d - hh, A = As1 * lev;
  const k1 = (M + S * A) / (W * hh / ae + A * lev);
  const k2 = sig / dx + S / zc;
  const f_mm = Math.max(5.2e-7 * b.l_eff_mm ** 2 * (k1 + zeta * (k2 - k1)), 0);
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

Bilans według moich obliczeń: 118 działań (z `?:` i `**`), 23 stałe liczbowe, 41 linii. Funkcja nie ma pętli ani tablic. Przy dodatnich wejściach wszystkie dzielniki są dodatnie. Wyrażenia pod pierwiastkami nie mogą być ujemne. Wyniki zabezpieczają `max` albo warunek zarysowania.

**2. Skąd postać wzorów**

Danych nie widziałem. Żadnej stałej nie dopasowałem do wierszy. Wszystko pochodzi z PN‑EN 1992‑1‑1 (EC2) i z mojej wiedzy ogólnej.

- **m_rd_knm:** EC2 3.1.7, prostokątny blok naprężeń (λ = 0,8, η = 1). Wysokość strefy ściskanej ograniczyłem do ξ_lim = 3,5/(3,5 + 2,17) = 0,617 i wtedy decyduje beton. Stal górną pomijam.
- **v_rd_kn:** EC2 6.2.3, wzory (6.8) i (6.9), z z = 0,9d i ν = 0,6(1 − fck/250). Optymalny kąt policzyłem w postaci zamkniętej: min(V_max(cot = 1), V_s(cot = 2), V w punkcie przecięcia). Granicę cot θ ≤ 2 przyjąłem świadomie, bo zawyżenie nośności kosztuje trzy razy więcej niż jej zaniżenie.
- **t_rd_knm:** EC2 6.3.2, wzory (6.26)–(6.30): t_ef = A/u, ale nie mniej niż 2c, oraz A_k, u_k. Ten sam zamknięty wzór na optymalny kąt obejmuje trzy ograniczenia naraz: strzemiona, pręty podłużne (dolne + górne) i ściskany beton.
- **w_k_mm:** EC2 7.3.4, wzory (7.8)–(7.11) z k_t = 0,4, k1 = 0,8, k2 = 0,5, h_c,eff = min(2,5(h−d), (h−x)/3). Mają one dwa uproszczenia. Naprężenie σ_s liczę w przekroju zarysowanym z długotrwałym α_e. Pomijam też człon (1 + α_e·ρ). Oba uproszczenia działają w stronę bezpieczną.
- **f_mm:** EC2 7.4.3, wzory (7.18), (7.19) i (7.21), z β = 0,5 i 5/48·L² dla krzywizny w środku przęsła. Fazę II liczę z tożsamości I_II = α_e·A_s·(d−x)·(d−x/3). Przybliżenia E_c,eff ≈ 1746·√fck i ε_cs = 0,5‰ to moje dopasowanie do Załącznika B dla warunków typowych (RH ≈ 50%, t0 = 28 dni). Nie pochodzą z danych.

**3. Kiedy wzory mogą być złe**

- **Bardzo dużo stali dolnej (x > 0,617d):** M_Rd jest zaniżone, bo zgodność odkształceń i stal górna dałyby więcej. Błąd jest po stronie bezpiecznej, ale może być duży.
- **Beton powyżej C50:** nie redukuję λ, η, ε_cu ani ξ_lim, więc M_Rd przy dużym zbrojeniu jest zawyżone. fctm obcinam na C55.
- **Kąt θ w ścinaniu i skręcaniu:** jeśli program dopuszcza cot θ do 2,5, V_Rd i T_Rd przy przewadze strzemion będą zaniżone do około 20%. Jeśli program używa innego ν1 (np. 0,6 z uwagi do 6.6N albo α_cc = 0,85), błąd pójdzie w drugą stronę.
- **Przekroje bardzo płaskie lub wąskie:** decyduje tu ograniczenie t_ef ≥ 2c albo t_ef ≤ bh/(b+h). Podobnie przy bardzo małej ilości prętów podłużnych (cot < 1).
- **Pełzanie i skurcz:** w ugięciu i rysie dominuje przyjęte φ (około 2,4 dla C30) i ε_cs = 0,5‰. Przy innej wilgotności, wieku obciążenia albo grubości zastępczej h0 błąd może sięgać ±30–50%. Przy wysokiej wilgotności wynik będzie zawyżony.
- **Belki krótkie lub o dużym M_qp blisko M_cr:** ugięcie liczę z krzywizny w środku przęsła. Program, który całkuje krzywiznę po długości, da mniejsze ugięcie. Przy M_qp tuż ponad M_cr skok ζ z 0 do 0,5 bardzo wzmacnia każdy błąd M_cr.
- **Zbrojenie górne:** w ugięciu i rysie pomijam stal górną, co zawyża skurcz i krzywiznę. Wpływ jest istotny przy dużym as_gora.
- **Rysa:** pomijam warunek rozstawu prętów > 5(c + φ/2), przy którym s_r = 1,3(h − x). Przy dużych rozstawach albo wielu cienkich prętach wynik może być zaniżony.
- **Fizycznie niespójne dane (np. d ≥ h, d < h/2, wielka otulina):** funkcja zwraca skończone, nieujemne liczby, ale nie mają one sensu inżynierskiego.