## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, asw = b.asw_s_mm2_m, M = b.m_qp_knm, c25 = 2.5;
  const fcd = fck / 1.5, Bf = B * fcd, hd = h - d;
  const k = Math.max(1 - fck / 250, 0);
  // zginanie: x_eff z równowagi sił, ograniczone do ~x_lim (wtedy decyduje beton)
  const xe = Math.min(As * 434.8 / Bf, 0.47 * d);
  const m_rd_knm = Bf * xe * (d - xe / 2) / 1e6;
  // ścinanie: kratownica, z = 0.9d, cot(theta) w przedziale [1; 2.5]
  const Va = asw * d * 3.913e-4;
  const Vm = Bf * d * k * 5.4e-4;
  const ct = Math.min(Math.sqrt(Math.max(Vm / Va, 2) - 1), c25);
  const v_rd_kn = Math.min(Va * ct, Vm / 2);
  // skręcanie: rura cienkościenna, t_ef = max(A/u, 2a) <= 2A/u
  const t0 = B * h / (B + h);
  const t = Math.min(Math.max(t0 / 2, 2 * hd), t0);
  const bk = B - t, hk = h - t, Ak = bk * hk;
  const Ts = Ak * asw / b.n_ciec_strz * 8.696e-7;
  const Tl = Ak * (As + b.as_gora_mm2) * 4.348e-4 / (bk + hk);
  const cq = Math.min(Math.sqrt(Math.max(Tl / Ts, 1)), c25);
  const t_rd_knm = Math.min(Ts * cq, Tl, k * fcd * Ak * t * 1.2e-6 / (cq + 1 / cq));
  // SGU: alfa_e długotrwałe (pełzanie wliczone w potęgę), przekrój zarysowany
  const fct = fck ** 0.6667;
  const ae = 216 / (fck + 8) ** 0.64;
  const n = ae * As / (B * d);
  const x = d * (Math.sqrt(n * (n + 2)) - n);
  const zz = d - x / 3, S = As * (d - x);
  const I1 = B * h ** 3 / 12;
  const r = 6e-7 * fct * I1 / (h * M);
  let z = 0, w_k_mm = 0;
  if (r < 1) {
    z = 1 - r * r / 2;
    const g = B * Math.min(c25 * hd, (h - x) / 3) / As;
    const sig = M / (As * zz);
    w_k_mm = Math.max((17 * (b.c_nom_mm + b.fi_strz_mm) + 0.85 * b.fi_dol_mm * g) * Math.max(sig - 1.44e-7 * fct * g, 0.6 * sig), 0);
  }
  const f_mm = 0.52 * b.l_eff_mm ** 2 * (z / (S * zz) + (1 - z) * ae / I1) * (M + 9e-5 * S);
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

Bilans limitów według mojego liczenia: około 118 działań i 24 stałe liczbowe. Stała 2.5 jest zapisana raz, jako `c25`.

## 2. Pochodzenie wzorów

- **m_rd_knm**: wzór pochodzi z PN-EN 1992-1-1, z prostokątnego bloku naprężeń (λ = 0,8, η = 1). Przyjąłem f_cd = f_ck/1,5 oraz f_yd = 434,8 MPa. Wysokość strefy ściskanej ograniczyłem do 0,47d, nieco poniżej ξ_lim ≈ 0,49 dla B500, żeby pozostać po bezpiecznej stronie. Zbrojenie ściskane pominąłem, co daje zapas bezpieczeństwa.
- **v_rd_kn**: wzory 6.8 i 6.9 z EN 1992-1-1, z = 0,9d, ν₁ = 0,6(1 − f_ck/250). Kąt cot θ wynika analitycznie z równości V_Rd,s = V_Rd,max, przyciętej do przedziału [1; 2,5]. Dzięki temu min(V_a·cot θ, V_max/2) daje wynik dokładny bez dodatkowych rozgałęzień.
- **t_rd_knm**: EN 1992-1-1, p. 6.3.2, wzory 6.26, 6.28 i 6.30, z t_ef = max(A/u, 2(h − d)). Kąt θ dobrałem tak, by zrównać nośność strzemion i prętów podłużnych (cot θ = √(T_l/T_s)). Ograniczenie betonem liczę przy tym samym kącie. Daje to dolne oszacowanie optimum, a więc po stronie bezpiecznej.
- **w_k_mm**: EN 1992-1-1, p. 7.3.4, wzory 7.8, 7.9 i 7.11 z k₁ = 0,8, k₂ = 0,5, k_t = 0,4. Czynnik (1 + α_e·ρ) zastąpiłem stałą (0,48 zamiast 0,4). σ_s liczę z przekroju zarysowanego (wzór I_II = α_e·A_s(d − x)(d − x/3) z wiedzy ogólnej). Rysa wynosi 0, gdy M_qp < M_cr.
- **f_mm**: EN 1992-1-1, p. 7.4.3, wzór 7.18 z ζ = 1 − 0,5(M_cr/M)² oraz krzywizna od skurczu (7.21). Dalej ugięcie 5/48·L²·κ.
  - α_e = 216/(f_ck + 8)^0,64 to moje dopasowanie funkcji potęgowej do E_s(1 + φ)/E_cm przy założeniu φ ≈ 15/√f_cm (RH ≈ 50%, t₀ = 28 dni).
  - Przyjąłem ε_cs = 0,45‰.
  - Jest to wiedza ogólna z załącznika B normy, uproszczona. Nie dopasowywałem wzoru do danych, bo ich nie widziałem.

## 3. Przypadki, w których wzory mogą zawieść

1. **Beton f_ck > 50 MPa**:
   - nie zmieniam λ, η, ε_cu ani wzoru na f_ctm (0,3·f_ck^(2/3) zawyża);
   - zawyżone M_cr zaniża rysę i ugięcie, czyli błąd po stronie niebezpiecznej.
2. **Przekroje silnie przezbrojone z dużym A_s2**: program zapewne dolicza A_s2·f_yd(d − d₂), więc mój M_Rd jest wtedy za niski.
3. **Inne założenia programu dla pełzania i skurczu** (RH, t₀, h₀, klasa cementu): φ i ε_cs są u mnie stałe lub zależą tylko od f_ck. Przy RH 50% i małym h₀ ugięcie może być zaniżone.
4. **Belki bardzo niskie lub smukłe**: przy dominacji skurczu i stanie niezarysowanym (ζ = 0) skurcz liczę z ramieniem przekroju zarysowanego (zawyżenie). Pomijam też zbrojenie w I_I.
5. **Duży rozstaw prętów** (s > 5(c + φ/2)): norma przechodzi wtedy na s_r = 1,3(h − x), czego nie uwzględniam, bo nie znam liczby prętów.
6. **Rysa przy M_qp tuż powyżej M_cr**: program może liczyć rysę zawsze (wtedy obowiązuje dolna granica 0,6σ_s), a ja zwracam 0, albo odwrotnie.
7. **Skręcanie przy przewadze betonu**: dobieram θ z bilansu stali, nie z pełnej optymalizacji, więc wynik bywa zaniżony. Program może też liczyć t_ef, u_k lub zbrojenie podłużne inaczej, np. tylko narożne pręty albo inne a zamiast h − d.
8. **Bardzo małe zbrojenie poprzeczne**: program może wtedy przyjąć V_Rd,c (beton bez strzemion), a ja zwracam tylko wartość z kratownicy, czyli zaniżam.
9. **Dane nienaturalne** (d ≥ h, h − d większe od połowy b, f_ck > 250): wyniki są skończone i nieujemne, ale mechanicznie bez znaczenia.
10. **Zbrojenie dwurzędowe lub dużo zbrojenia górnego**: w SGU pomijam A_s2, co zawyża ugięcie (strona bezpieczna) i nieco zmienia σ_s.