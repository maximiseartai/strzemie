## 1. Kod

```js
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, As = b.as_dol_mm2, asw = b.asw_s_mm2_m, fl = b.fi_dol_mm;
  const a = h - d, ta = 2 * a, bf = B * fck / 1.4;
  const nub = Math.max(0.6 - fck / 417, 0.1) * bf;
  // zginanie: stal fyd=434.8, beton fcd=fck/1.4, blok 0.8x; przy dużej ilości stali ograniczenie betonem
  const Te = Math.min(As * 434.8, bf * d);
  const m_rd_knm = Te * (d - 0.5 * Te / bf) / 1e6;
  // ścinanie: z=0.9d, cot(theta) w <1;2>, kąt z równowagi strzemion i ściskanego betonu
  const Kh = nub * 1.15;
  const v_rd_kn = 3.913e-4 * d * Math.min(2 * asw, Kh < asw ? Kh : Math.sqrt(asw * (2 * Kh - asw)));
  // skręcanie: rura po osiach prętów podłużnych
  const bk = Math.max(B - ta, 1), hk = Math.max(h - ta, 1), Ak = bk * hk;
  const Ts = Ak * asw / b.n_ciec_strz, Tl = Ak * Math.min(As, b.as_gora_mm2) * 1000 / (bk + hk);
  const t_rd_knm = 8.696e-7 * Math.min(2 * Ts, Tl, Math.sqrt(Ts * Tl), 0.3162 * nub * Ak * h / (B + h));
  // przekrój zarysowany: długotrwały stosunek modułów
  const ft = Math.pow(fck, 0.667), ae = 168 / ft, n = ae * As / (B * d);
  const x = (Math.sqrt(n * (2 + n)) - n) * d, zz = d - x / 3, hx = h - x;
  const Iu = B * h ** 3 / 12, m = b.m_qp_knm * 1e6;
  const s = (0.6 * ft * Iu / h / m) ** 2, zeta = s < 1 ? 1 - s / 2 : 0, y = zeta / zz;
  // ugięcie: 5/48 M L^2 * krzywizna (interpolacja zeta) + skurcz L^2/8
  const f_mm = b.l_eff_mm ** 2 * (5.2e-7 * m * (y / (As * (d - x)) + ae * (1 - zeta) / Iu) + 3.75e-5 * y);
  // rysa
  const rho = As / (B * Math.min(2.5 * a, hx / 3)), ss = m / (As * zz);
  const sr = bk > a * (6.37 * As / (fl * fl) - 5) ? 6.5e-6 * hx : 1.7e-5 * (b.c_nom_mm + b.fi_strz_mm) + 8.5e-7 * fl / rho;
  const w_k_mm = zeta * a > 0 ? sr * Math.max(ss - 0.15 * ft / rho, 0.6 * ss) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

Sprawdziłem ręcznie kilka wierszy:

| Wiersz | Wynik | Kod | Dane |
|---|---|---|---|
| 1 | v_rd | 223,8 kN | 223,74 kN |
| 1 | t_rd | 35,84 kNm | 35,841 kNm |
| 13 | m_rd | 183,75 kNm | 183,8 kNm |
| 1 | m_rd | 224,7 kNm | 230 kNm |

W wierszu 1 m_rd wychodzi o około 2% za nisko, bo kod pomija stal ściskaną. Ten błąd jest po stronie bezpiecznej.

## 2. Skąd postać wzorów

- **m_rd_knm:** Postać to prostokątny blok naprężeń z ogólnej mechaniki żelbetu (jak w EC2: f_yd = 500/1,15, blok 0,8x). Iloczyn λ·f_cd = f_ck/1,4 odczytałem z danych, z belek o małym stopniu zbrojenia. Dla dużego zbrojenia siłę ogranicza beton.
- **v_rd_kn:** Postać to kratownica o zmiennym kącie z EC2 6.2.3: z = 0,9d, cotθ w przedziale ⟨1; 2⟩, ν = 0,6 − f_ck/417, a kąt wynika z równowagi strzemion i krzyżulca betonowego. Współczynniki dopasowałem do danych; zgadzają się z γ_c ≈ 1,4.
- **t_rd_knm:** Postać to cienkościenna rura zastępcza z EC2 6.3.2. Obwód rury biegnie po osiach prętów (otulina liczona jako 2a). Kod bierze minimum z czterech ograniczeń: strzemion (jedno ramię), prętów podłużnych (słabszy pas), kombinacji obu przy kącie swobodnym oraz krzyżulca betonowego. Stałe dopasowałem do danych.
- **w_k_mm:** Postać to wzór EC2 7.3.4: s_r,max · (σ_s − k_t·f_ct,eff/ρ_eff) z dolną granicą 0,6σ_s. Kod rozróżnia rozstaw rys przy prętach gęstych i rzadkich, a wartość 0 przyjmuje bez zarysowania. Współczynniki dopasowałem do danych.
- **f_mm:** Postać to interpolacja krzywizn ζ (EC2 7.4.3) między przekrojem niezarysowanym a zarysowanym. Kod liczy długotrwały stosunek modułów α_e ∝ 1/f_ck^(2/3), czyli pełzanie, i dodaje człon skurczowy proporcjonalny do L²/z. Współczynnik 5/48 pochodzi z wiedzy ogólnej (belka swobodnie podparta), pozostałe stałe dopasowałem do danych.

## 3. Kiedy wzór może być zły

1. **Duże zbrojenie ściskane (as_gora):** m_rd jest zaniżone o kilka procent, bo kod pomija stal ściskaną (strona bezpieczna).
2. **Bardzo przezbrojone przekroje:** granica Te = bf·d jest zgrubna. Nie ma kontroli, czy stal się uplastycznia (x/d), więc m_rd może być zawyżone.
3. **Bardzo wysokie f_ck (> 60 MPa):** w tym zakresie zmieniają się η i λ bloku naprężeń oraz wzór na ν. Rośnie ryzyko zawyżenia m_rd, v_rd i t_rd.
4. **Bardzo małe zbrojenie poprzeczne:** kod nie ma minimum V_Rd,c ani zbrojenia minimalnego, więc v_rd może być zaniżone.
5. **Wąskie belki o dużej otulinie (B ≈ 2a):** Ak zbliża się do zera, więc t_rd spada sztucznie.
6. **Moment m_qp bliski momentowi rysującemu:** przejście ζ i skok w_k z 0 do wartości dodatniej są bardzo czułe. Duże błędy względne są możliwe w obie strony.
7. **Bardzo długie lub smukłe belki i nietypowe proporcje h/b:** człon skurczowy i stała pełzania są dopasowane do zakresu danych i mogą zaniżać f (strona niebezpieczna).
8. **Pręty o bardzo dużej średnicy lub bardzo gęste zbrojenie:** przełącznik rozstawu rys może wybrać niewłaściwą gałąź.