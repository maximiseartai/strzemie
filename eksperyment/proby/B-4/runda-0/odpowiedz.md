## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, M = b.m_qp_knm;
  // zginanie: fcd = fck/1.4, fyd = 500/1.15, blok 0.8x, A8 = 0.8*b*fcd
  const A8 = 0.5714 * B * fck;
  const x = Math.min(434.8 * As / A8, 0.6 * d);
  const m_rd_knm = A8 * x * (d - 0.4 * x) / 1e6;
  // scinanie: kratownica, z = 0.9d, cot w [1,2], nf = nu*fcd
  const nf = 78.86 * fck / (fck + 180), sw = 0.4348 * b.asw_s_mm2_m;
  const z = 0.9 * d, K = nf * B * z, a = sw * z;
  const v_rd_kn = (K <= 2 * a ? K / 2 : Math.min(2 * a, Math.sqrt(a * (K - a)))) / 1000;
  // skrecanie: rura cienkoscienna, sciana nie ciensza niz 2*(c + fi_strz + fi_dol/2)
  const BH = B * h, u = B + h, cs = b.c_nom_mm + b.fi_strz_mm;
  const t = Math.min(Math.max(BH / (2 * u), 2 * cs + b.fi_dol_mm), 0.45 * Math.min(B, h));
  const Ak = (B - t) * (h - t);
  const Ts = 2 * Ak * sw / b.n_ciec_strz;
  const Tl = 869.6 * Ak * Math.min(As, As2) / (u - 2 * t);
  const t_rd_knm = Math.min(Math.sqrt(Ts * Tl), 2 * Ts, Tl, nf * Ak * t) / 1e6;
  // SGU: aL ~ Es/Ec,eff (pelzanie), fct = fctm/6e6
  const p = fck ** 0.65, aL = 183 / p, fct = 5.3e-8 * p;
  const Q = BH + 10 * (As + As2), Mcr = fct * h * Q;
  const n = aL * As / (B * d), xd = d * (Math.sqrt(n * (n + 2)) - n), zz = d - xd / 3;
  const ss = M / (As * zz), rp = As / (2.5 * B * Math.abs(h - d));
  const zeta = M > Mcr ? 1 - (Mcr / M) ** 2 / 2 : 0;
  const w_k_mm = zeta > 0 ? (17 * cs + 0.85 * b.fi_dol_mm / rp) * Math.max(ss - fct * (2.4 / rp + 14.4), 0.6 * ss) : 0;
  const kI = 12 * M * aL / (h * h * Q), kII = ss / (d - xd);
  const f_mm = b.l_eff_mm ** 2 * ((kI + zeta * (kII - kI)) * 0.5208 + zeta * 6.25e-5 / zz);
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

Budżet: około 119 działań, 21 stałych liczbowych, 27 linii.

## 2. Skąd postać wzorów

- **m_rd_knm:** postać pochodzi z EC2 (prostokątny blok naprężeń 0,8x, η = 1). Wiersz 2 i wiersz 3 (b = 300, h = 550, M = 128,4) odtwarzają się z błędem około 0,1% dla γc = 1,4, α_cc = 1 i γs = 1,15. Dla przezbrojenia przyjąłem z wiedzy ogólnej prosty limit x ≤ 0,6d, po stronie bezpiecznej.
- **v_rd_kn:** postać to EC2 6.2.3: kratownica ze zmiennym kątem, z = 0,9d, ν = 0,6(1 − fck/250). Z danych odczytałem cotθ ∈ [1; 2]: w wierszach 1 i 2 wychodzi dokładnie 2,00. Wiersz 29 potwierdza optimum θ przy γc = 1,4 (wynik 803,6). Postać zamkniętą √(a(K−a)) wyprowadziłem sam. ν zastąpiłem hiperbolą zgodną z EC2 dla fck 20–50, żeby wynik był dodatni dla każdego fck.
- **t_rd_knm:** postać to EC2 6.3.2: model rury cienkościennej. Z danych odczytałem dwie rzeczy. Pierwsza: t_ef = max(A/u; 2·(c + φ_s + φ/2)), co sprawdza wiersz 1. Druga: zbrojenie podłużne liczy się jako 2·min(As_dół, As_góra), co sprawdzają wiersze 2 i 29 z dokładnością około 0,1%. Optimum kąta zwinąłem do min(√(Ts·Tl); 2Ts; Tl).
- **w_k_mm:** postać to EC2 7.3.4: sr,max = 3,4c + 0,17φ/ρ_p,eff, kt = 0,4, z c liczonym do osi strzemienia. Próg zarysowania to fctm·W z przybliżonym udziałem stali (współczynnik 10·ΣAs). Ten udział dobrałem z danych na wierszach granicznych (13, 16 i 4 dają 0, a b = 300, h = 400, M = 31,3 daje rysę). Wiersz 1 daje q ≈ 1,07.
- **f_mm:** postać to EC2 7.4.3: interpolacja krzywizn ζ = 1 − 0,5(Mcr/M)², obciążenie równomierne 5/48·L²·κ, krzywizna skurczowa εcs/z. Współczynnik pełzania φ ≈ 2 dla fck = 40, malejący z fck, oraz εcs ≈ 0,0005 oszacowałem z wiersza 4 i wiersza 13 (oba niezarysowane). Funkcję αL(fck) dopasowałem sam.

## 3. Gdzie wzór może być zły

1. **Dużo stali górnej (As2 ≥ As):** ignoruję ją w zginaniu, w przekroju zarysowanym i w skurczu. Ugięcie bywa wtedy zawyżone o 40–60% (wiersz 1, wiersz 4), co jest bezpieczne, ale daje karę. M_Rd bywa zaniżony o kilka procent.
2. **Przezbrojenie (x > 0,6d):** stały limit zaniża M_Rd o 5–15% i nie rośnie z As.
3. **Wzmocnienie stali po uplastycznieniu:** w wierszu 4 program dokładny daje naprężenie około 461 MPa, większe niż fyd. Wzór daje tam q ≈ 0,92.
4. **Belki blisko progu zarysowania (M_qp ≈ Mcr):** błąd progu daje rysę 0 zamiast rzeczywistej lub odwrotnie. To najdroższe ryzyko, bo q = 0 leży po stronie niebezpiecznej.
5. **Skręcanie z miażdżeniem betonu:** gdy decyduje beton, przyjmuję θ = 45°. Jeśli program dokładny wybiera inny kąt, wynik jest zawyżony, czyli po stronie niebezpiecznej.
6. **fck > 50 MPa:** wzory na fctm, Ecm i φ są ekstrapolowane, więc próg rysy i ugięcie są niepewne.
7. **Ugięcie zależne od nieznanych φ i εcs:** jeśli program dokładny liczy je z RH, wieku i h₀, belki bardzo smukłe lub bardzo krępe mogą odbiegać o 20–40%.
8. **Duża otulina względem wymiarów (h − d mała lub t_ef ≥ 0,45·min(b, h)):** h_c,eff i t_ef są tu obcięte lub przybliżone, więc rysa i T_Rd są tylko orientacyjne.
9. **Bardzo silne strzemiona (K < 2a):** ścinanie zależy wtedy wyłącznie od przyjętego ν.