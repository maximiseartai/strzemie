```javascript
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, fi = b.fi_dol_mm, asw = b.asw_s_mm2_m;
  const M = b.m_qp_knm * 1e6, L = b.l_eff_mm;
  const Bh = B * h, Bhh = Bh * h, dd = d - d2;
  const cs = b.c_nom_mm + b.fi_strz_mm, w2 = 2 * cs + fi;
  // zginanie: fyd = 434.8, fcd = fck/1.5, połowa mniejszego zbrojenia pracuje jak para sił stal-stal
  const mn = Math.min(As, As2), F2 = mn * 217.4;
  const Fc = As * 434.8 - F2;
  const m_rd = Math.max(Fc * (d - 0.75 * Fc / (B * fck)) + F2 * dd, 0) / 1e6;
  // ścinanie: z = 0.9d, cot w zakresie 1..2, nu*fcd ~ 0.62*fck^0.848
  const A = asw * d * 3.913e-4, A2 = 2 * A;
  const C = 5.58e-4 * B * d * fck ** 0.848;
  const v_rd = C < A2 ? C / 2 : Math.min(A2, Math.sqrt(A * (C - A)));
  // skręcanie: tef = max(A/u, 2a), Asl = 2*min(dół, góra), cot w zakresie 1..2
  const P = B + h, t = Math.max(Bh / (2 * P), w2);
  const q1 = asw / b.n_ciec_strz;
  const q2 = 1000 * mn / Math.max(P - 2 * t, 1);
  const t_rd = Math.max((B - t) * (h - t) * 8.696e-7 * Math.min(Math.sqrt(q1 * q2), 2 * q1, q2), 0);
  // przekrój zarysowany długotrwały: E_eff = 1020*fck^0.68
  const pw = fck ** 0.68, a = 196 * As / (pw * B);
  const x = Math.sqrt(a * (a + 2 * d)) - a;
  const dx = d - x, zc = d - x / 3;
  const r = 0.0365 * pw * Bhh / M, cr0 = r < 0.7071;
  const zeta = cr0 ? 1 - r * r : 0;
  // rysa
  const sig = M / (As * zc), ir = B * (h - d) / As;
  const eps = Math.max(sig - 0.3375 * pw * ir, 0.6 * sig);
  const sr = (B / w2 + 1.5) * fi * fi > 3.183 * As ? 6.96e-6 * (h - x) : 1.82e-5 * cs + 2.27e-6 * fi * ir;
  const w_k = cr0 ? Math.max(sr * eps, 0) : 0;
  // ugięcie: interpolacja zeta, pełzanie w E_eff, skurcz eps_cs = 4.5e-4
  const fc = zeta / zc * (5.21e-7 * M / (As * dx) + 5.625e-5);
  const fu = (1 - zeta) * (1.225e-3 * M + 0.0662 * (As - As2) * dd) / (pw * Bhh * h);
  const f_mm = Math.max(L * L * (fc + fu), 0);
  return { m_rd_knm: m_rd, v_rd_kn: v_rd, t_rd_knm: t_rd, w_k_mm: w_k, f_mm: f_mm };
}
```

Kod ma 119 działań i 22 stałe.

**Skąd postać wzorów**

- **m_rd:** Postać pochodzi z wiedzy ogólnej, czyli z prostokątnego bloku naprężeń z EC2. Z danych odczytałem γs = 1,15 i γc = 1,5. Z danych pochodzi też poprawka, że połowa mniejszego z dwóch zbrojeń działa jak para sił stal–stal. Sprawdziłem ją ręcznie na kilku wierszach: dała 0,99–1,00.
- **v_rd:** Postać pochodzi z EC2 6.2.3 (kratownica, z = 0,9d), z rozwiązaniem cotθ w jawnej postaci. Z danych odczytałem, że górna granica cotθ wynosi 2,0, a nie 2,5. Z danych pochodzi też wartość ν·fcd ≈ 0,64(1 − fck/250)·fck/1,5. Przybliżyłem ją potęgą 0,62·fck^0,848, żeby zawsze była dodatnia.
- **t_rd:** Postać pochodzi z EC2 6.3.2 (rura cienkościenna). Z danych odczytałem dwie rzeczy:
  - tef = max(A/u, 2·odległość do osi pręta),
  - pręty podłużne liczą się jako 2·min(dół, góra).
  
  Minimum z trzech wyrażeń to dokładnie optimum kąta θ w zakresie 1–2. Ściskanego betonu nie uwzględniłem.
- **w_k:** Postać pochodzi z EC2 7.3.4, ze zmiennym sr,max = 1,3(h − x) przy dużym rozstawie prętów. Z danych przyjąłem dwie rzeczy:
  - próg zarysowania ok. 1,08·fctm·bh²/6,
  - mnożnik około 1,07 przy x liczonym z długotrwałym αe.
- **f_mm:** Postać pochodzi z EC2 7.4.3 (interpolacja ζ z β = 0,5, krzywizna od skurczu). Z danych, w przybliżeniu, oszacowałem φ i εcs ≈ 4,5·10⁻⁴. Wykorzystałem też tożsamość: krzywizna skurczowa przekroju zarysowanego bez stali górnej to εcs/z.

**Kiedy wzór może być zły**

- **Duże zbrojenie górne lub nietypowe d2:** zginanie jest wtedy zaniżone o 8–14%. Strona bezpieczna.
- **Bardzo silne zbrojenie (ρ > ok. 6%):** zginanie spada. Brak ograniczenia od strefy ściskanej.
- **Beton spoza C20–C50:** dopasowanie ν·fcd, pełzanie φ ~ fck^−0,68 i fctm z wykładnikiem 0,68 tracą dokładność. Ścinanie przy fck > 70 może być zawyżone (strona niebezpieczna).
- **Skręcanie z bardzo dużą ilością strzemion i prętów podłużnych:** granica betonu jest pominięta, więc wynik może być zawyżony.
- **Inna średnica prętów górnych niż dolnych:** tef jest liczone z fi_dol, co daje błąd ok. 1%.
- **Niskie belki (h − d duże względem h):** pomijam (h − x)/3 w hc,eff, więc rysa wychodzi przeszacowana, nawet ok. 2×.
- **Rozstaw prętów blisko granicy 5(c + φ/2):** skok sr,max może trafić po złej stronie granicy, co daje błąd rysy około 2×.
- **M_qp tuż przy Mcr:** próg zarysowania jest przybliżony, więc w_k = 0 lub > 0 może wyjść odwrotnie.
- **Ugięcie przy bardzo różnej grubości zastępczej h0:** φ zależy u mnie tylko od fck.
- **Ugięcie przekrojów niezarysowanych z przewagą stali dołem:** sztywność brutto bez stali daje ugięcie przeszacowane, nawet o 15%.
- **Ugięcie przekrojów zarysowanych:** prawdopodobnie przeszacowane o 5–15% (εcs dobrane ręcznie z kilku wierszy).
- **Absurdalne geometrie (d > h, otulina większa od przekroju):** wyniki są skończone i nieujemne, ale nie mają sensu fizycznego.