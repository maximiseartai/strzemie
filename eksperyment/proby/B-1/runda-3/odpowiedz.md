## 1. Kod

```js
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa, fi = b.fi_dol_mm;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, asw = b.asw_s_mm2_m, m = b.m_qp_knm, L = b.l_eff_mm;
  const c = b.c_nom_mm + b.fi_strz_mm;
  // zginanie: parabola-prostokąt (0.81, 0.416), fcd = fck/1.5, fyd = 500/1.15, x <= 0.7d
  const fB = fck * B;
  const Cs = Math.min(As, As2);
  const Cb = 1.242e-3 * fB;
  const x0 = Math.min((As - Cs) / Cb, 0.7 * d);
  const m_rd_knm = 4.3478e-4 * (Cb * x0 * (d - 0.416 * x0) + Cs * (d - d2));
  // ścinanie: z = 0.9d, 1 <= cot <= 2, nu*fcd = 0.6(1-fck/250)*fck/1.4
  const av = asw * 3.913e-4;
  const bv = (250 - fck) * fB * 7.714e-7;
  const v_rd_kn = d * (bv < av ? bv : Math.min(2 * av, Math.sqrt(av * (2 * bv - av))));
  // skręcanie: t = max(A/u, 2*(c+fi_s+fi/2)), Asl = 2*min(As, As2), 1 <= cot <= 2
  const u = 2 * c + fi;
  const Bh = B * h;
  const t = Math.max(0.5 * Bh / (B + h), u);
  const bk = Math.abs(B - t), hk = Math.abs(h - t);
  const p = asw / b.n_ciec_strz;
  const q = 1000 * Cs / (bk + hk);
  const t_rd_knm = 8.6957e-7 * bk * hk * Math.min(2 * p, q, Math.sqrt(p * q));
  // przekrój zarysowany, alfa długotrwałe = Es(1+phi)/Ecm ~ 790/fcm
  const al = 790 / (fck + 8);
  const ft = Math.pow(fck, 0.6667);
  const y = al / B;
  const yA = y * (As + As2);
  const x = Math.sqrt(yA * yA + 2 * y * (As * d + As2 * d2)) - yA;
  const x3 = x / 3, e = d - x;
  const Ae = As * e, Ag = As2 * (x - d2);
  const J = Ae * (d - x3) + Ag * (x3 - d2);
  const Mn = 1e6 * m;
  const Bhh = Bh * h;
  const rc = 0.0542 * ft * Bhh / Mn;
  const zeta = rc < 1 ? 1 - 0.5 * rc * rc : 0;
  // rysa
  const ss = Mn * e / J;
  const ir = B * Math.min(2.5 * (h - d), (h - x) / 3) / As;
  const eps = Math.max(ss - 0.12 * ft * ir, 0.6 * ss);
  const w_k_mm = zeta > 0 ? (1.7e-5 * c + 8.5e-7 * fi * ir) * eps : 0;
  // ugięcie: obciążenie + skurcz (eps_cs ~ 0.0004), interpolacja zeta
  const k1 = 11 * Mn * al / (Bhh * h);
  const k2 = (Mn + 96 * (Ae - Ag)) / J;
  const f_mm = L * L * (k1 + zeta * (k2 - k1)) / 1.92e6;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

## 2. Skąd postać wzorów

- **m_rd_knm:** Postać pochodzi z EC2 (EN 1992-1-1, prostokątny blok parabola-prostokąt, γc = 1,5, γs = 1,15, ograniczenie x ≤ 0,7d), a z danych wynika, że stal górna liczy się w całości jako uplastyczniona para sił.
- **v_rd_kn:** Postać pochodzi z EC2 §6.2.3 (kratownica o zmiennym kącie, 1 ≤ cotθ ≤ 2,5, z = 0,9d); górną granicę cotθ = 2 i ν·fcd z γc ≈ 1,4 dopasowałem do danych.
- **t_rd_knm:** Postać pochodzi z EC2 §6.3.2 (cienkościenna rura zastępcza, t_ef = A/u, ale nie mniej niż dwukrotna odległość osi prętów od krawędzi); z danych odczytałem, że dla pręta podłużnego decyduje 2·min(As, As2) oraz zakres 1 ≤ cotθ ≤ 2.
- **w_k_mm:** Postać pochodzi z EC2 §7.3.4 (s_r,max = 3,4c + 0,425·k1·k2·φ/ρ_eff, ε_sm − ε_cm z dolną granicą 0,6σs/Es, h_c,eff = min(2,5(h−d), (h−x)/3)); stałe dopasowałem do danych.
- **f_mm:** Postać pochodzi z EC2 §7.4.3 (interpolacja ζ = 1 − β(M_cr/M)² między krzywizną fazy I i II, efektywny moduł z pełzaniem); krzywiznę od skurczu i współczynnik 5/48 dla belki swobodnie podpartej wziąłem z wiedzy ogólnej, a ich wielkość zgrubnie z danych.

## 3. Kiedy wzór może być zły

- **Bardzo duży stopień zbrojenia:** obcięcie x = 0,7d zakłada płynięcie stali, a przy przezbrojeniu nośność może być przeszacowana (strona niebezpieczna).
- **Stal górna blisko osi obojętnej** (duże d2, małe x): stal górna nie płynie, więc M_rd jest za duże.
- **Beton poza zakresem 20–50 MPa:** przy fck > 50 zmieniają się parametry bloku naprężeń, ν oraz potęga ⅔ w f_ctm, a przy fck ≥ 250 człon bv staje się ujemny.
- **Bardzo gęste strzemiona:** w skręcaniu brakuje jawnego ograniczenia T_Rd,max przez ściskany beton, więc nośność może być za duża. Brak też interakcji ścinania ze skręcaniem.
- **Małe przekroje i duże otuliny** (t ≥ b): wymiary rdzenia przez Math.abs dają nonsens fizyczny, a wynik T_rd jest wtedy niewiarygodny.
- **Moment bliski M_cr:** skokowe przejście ζ z 0 na dodatnie daje duży względny błąd rysy, a przy wartości prawdziwej równej 0 dowolny niezerowy wynik.
- **Bardzo długie lub bardzo smukłe belki:** skurcz i pełzanie przyjąłem jako stałe (brak wilgotności, wieku i h₀), a ugięcie od skurczu może dominować i być niedoszacowane.
- **Wiele warstw prętów lub nietypowe fi_dol** (np. bardzo małe φ przy dużym As): ρ_eff i rozstaw rys liczone z jednego φ mogą zaniżać szerokość rysy.
- **Bardzo duże m_qp przy małym przekroju:** stal może przekroczyć f_yk przy obciążeniu użytkowym, a liniowy model zarysowany zaniża wtedy rysę i ugięcie.