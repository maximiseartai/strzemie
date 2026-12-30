```javascript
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
  // ugięcie (pełzanie: phi=2, skurcz)
  const k = ae2 * r, x = d * (Math.sqrt(k * k + 2 * k) - k);
  const I2 = B * x * x * x / 3 + ae2 * (As * (d - x) ** 2 + As2 * (x - d2) ** 2);
  const zt = Mq > Mcr ? 1 - 0.5 * (Mcr / Mq) ** 2 : 0;
  const kap = Mq * ae2 / 2e5 * (zt / I2 + (1 - zt) / I1)
    + 0.00045 * ae2 * (zt * (As * (d - x) - As2 * (x - d2)) / I2 + (1 - zt) * (As * e1 - As2 * e2) / I1);
  const f = 0.11 * Math.max(kap, 0) * b.l_eff_mm * b.l_eff_mm;
  return { m_rd_knm: Math.max(M, 0) / 1e6, v_rd_kn: V / 1000, t_rd_knm: T / 1e6, w_k_mm: w, f_mm: f };
}
```

**Skąd wzięła się postać wzorów**
- **m_rd_knm:** Wzór to prostokątny blok naprężeń 0,8x z ramieniem d − 0,4x (wiedza ogólna, PN-EN 1992-1-1). Z danych wynikają współczynniki f_cd = f_ck/1,4 i f_yd = 500/1,15 oraz to, że stal górna liczy się jako uplastyczniona, jeśli to zwiększa nośność. Ograniczenie betonem 0,43·f_cd·b·d² przyjąłem z ogólnej wiedzy.
- **v_rd_kn:** Wzór to model kratownicowy z EN 1992-1-1, p. 6.2.3. Z danych wynika z = 0,9d, przedział cotθ od 1 do 2 (nie 2,5), ν = 0,6(1 − f_ck/250) i f_cd = f_ck/1,4. Kąt dobieram tak, aby nośność strzemion zrównała się z nośnością ukośnego betonu.
- **t_rd_knm:** Wzór to rura cienkościenna z EN 1992-1-1, p. 6.3.2. Z danych odczytałem t_ef = max(A/u, 2·max(h − d, d2)) oraz zbrojenie podłużne liczone jako 2·min(As_dol, As_gora). Kąt optymalizuję między strzemionami a prętami podłużnymi, w przedziale cotθ od 1 do 2.
- **w_k_mm:** Wzór pochodzi z EN 1992-1-1, p. 7.3.4, z k_t = 0,4. Z danych wynika, że otulina c liczy się do pręta głównego (c_nom + φ_strz). Rysa jest zerowa, gdy M_qp < M_cr, a M_cr liczę dla przekroju sprowadzonego z α_e = Es/Ecm.
- **f_mm:** Wzór to interpolacja ζ z β = 0,5 z EN 1992-1-1, p. 7.4.3. Pełzanie (φ ≈ 2) i skurcz (ε_cs ≈ 0,00045) dopasowałem do kilku wierszy danych, w tym do belki niezarysowanej z przewagą stali górnej. Współczynnik 0,11 jest zaokrąglony w stronę bezpieczną.

**Przypadki, w których wzór może być zły**
- Przy bardzo silnym przezbrojeniu w kodzie stal nadal się uplastycznia, a przyjęte ograniczenie betonem jest przybliżone. Może to dawać zawyżone M_Rd.
- Jeśli M_qp jest bliskie M_cr, rysa może zostać błędnie uznana za zerową albo niezerową. Ugięcie zmienia się wtedy skokowo.
- Przy f_ck > 50 MPa wzory na f_ctm i ν oraz blok naprężeń 0,8 przestają obowiązywać.
- Przy bardzo małej ilości strzemion lub zerowej stali górnej skręcanie spada do zera. Program dokładny może wtedy liczyć inaczej, na przykład z innym zbrojeniem podłużnym.
- Przy wąskich, wysokich przekrojach, gdy 2(h − d) zbliża się do b, mocno zmienia się t_ef i A_k.
- Duży rozstaw prętów sprawia, że nie działa ograniczenie s_r,max = 1,3(h − x).
- Współczynniki φ i ε_cs są stałe, więc nie uwzględniają wieku, wilgotności ani rozmiaru przekroju. Ugięcia długich i smukłych belek mogą przez to być niedoszacowane.
- Gdy stali górnej jest znacznie więcej niż dolnej, skurcz zmniejsza ugięcie. Kod obcina wtedy wynik do zera, co może je zaniżyć.