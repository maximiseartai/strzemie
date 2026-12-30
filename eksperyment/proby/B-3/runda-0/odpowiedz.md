## 1. Kod

```javascript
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

## 2. Skąd postać wzorów

- **m_rd:** Postać to prostokątny blok naprężeń 0,8x z EN 1992-1-1. Z danych odczytałem f_cd = f_ck/1,4 (bez α_cc) i f_yd = 500/1,15. Ograniczenie T ≤ f_cd·b·d dodałem sam, żeby wynik był sensowny przy bardzo dużej ilości stali.
- **v_rd:** Kratownica z EN 1992-1-1 §6.2.3 (z = 0,9d, ν = 0,6(1−f_ck/250), cotθ w przedziale 1–2). Z danych wynika, że program dobiera kąt z równości V_Rd,s = V_Rd,max. W kodzie zapisałem to w postaci zamkniętej przez √(V_s(K−V_s)).
- **t_rd:** Rura cienkościenna z EN 1992-1-1 §6.3. Z danych odczytałem: A_k liczone po osiach prętów podłużnych (a = h−d), jedno ramię strzemienia, zbrojenie podłużne = 2·min(dół, góra) oraz kąt z równowagi strzemion i prętów, czyli √(T_s·T_l). Ograniczenie betonem przybliżyłem dopasowaniem t_ef ≈ 0,55·A/u. Tego członu nie udało mi się odtworzyć dokładnie.
- **w_k:** Postać z EN 1992-1-1 §7.3.4 (s_r,max = 3,4c + 0,17φ/ρ_eff, k_t = 0,4, dolna granica 0,6σ_s/E_s). Dane wymusiły dwie rzeczy: regułę dużego rozstawu prętów (s_r = 1,3(h−x), gdy rozstaw > 5(c+φ/2)) oraz h_c,eff = min(2,5(h−d), (h−x)/3). Człon (1+α_e·ρ) zastąpiłem stałą 1,25.
- **f_mm:** Interpolacja ζ (β = 0,5) i krzywizna od skurczu z EN 1992-1-1 §7.4.3. Stosunek modułów α_e ≈ 168/f_ck^0,667 (pełzanie rosnące przy słabym betonie) i ε_cs ≈ 3·10⁻⁴ dobrałem do danych. Przekrój niezarysowany liczę jako brutto, bez wpływu skurczu.

## 3. Kiedy wzory mogą być złe

- **Duże zbrojenie górne:**
  - zginanie jest zaniżone o 3–9%, bo pomijam stal ściskaną (błąd po stronie bezpiecznej);
  - ugięcie belek zarysowanych jest zawyżone o około 20%.
- **Belki silnie przezbrojone (x/d > 0,62) poza zakresem danych:** wzór może zawyżać nośność, bo w rzeczywistości stal nie osiąga granicy plastyczności.
- **Skręcanie z decydującym betonem (gęste strzemiona i dużo prętów podłużnych):** błąd około ±8% w obie strony, bo t_ef jest dopasowane, a nie wyprowadzone.
- **Belki niezarysowane z dużym zbrojeniem górnym:** ugięcie jest zawyżone nawet 1,5–1,8 razy, bo pominąłem wygięcie od skurczu ku górze.
- **Beton f_ck ≈ 20 MPa:** ugięcie bywa zaniżone o około 10% (strona niebezpieczna). Pełzanie i skurcz zależą też od wymiaru zastępczego i wilgotności, których nie modeluję.
- **Moment bliski M_cr:** skok ζ między 0 a 0,5 powoduje duży błąd względny rysy i ugięcia. Program może też liczyć f_ctm inaczej niż 0,3·f_ck^(2/3).
- **Reguła dużego rozstawu:** zakładam pręty jednej średnicy w jednym rzędzie i liczbę prętów z As/(πφ²/4). Przy kilku rzędach lub mieszanych średnicach przełączenie może zadziałać błędnie.
- **Bardzo małe ρ_eff:** dominuje człon usztywnienia przez rozciągany beton i jego stała 1,25 zamiast 1+α_e·ρ.
- **Wejścia nierealne (d ≥ h, otulina ≥ b/2, f_ck > 250):** kod zwraca skończone liczby nieujemne dzięki zabezpieczeniom, ale bez sensu fizycznego.