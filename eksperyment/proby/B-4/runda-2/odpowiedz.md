## 1. Kod

```js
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

## 2. Skąd postać wzorów

- **m_rd_knm:** Postać pochodzi z wiedzy ogólnej. Jest to prostokątny blok naprężeń 0,8x z ograniczeniem x ≤ 0,6d, ułożony jak w EN 1992-1-1. Współczynniki fcd = fck/1,4 i fyd = 500/1,15 dobrałem do danych.
- **v_rd_kn:** Postać to kratownica o zmiennym kącie z EN 1992-1-1, p. 6.2.3. Przyjąłem z = 0,9d, cot θ w przedziale ⟨1; 2⟩ oraz ν = 0,6(1 − fck/250). Kąt θ jest dobierany jawnie, z równości nośności strzemion i krzyżulca betonowego. Na sprawdzonym wierszu wzór odtwarza wynik dokładnie, na przykład 223,7 kN.
- **t_rd_knm:** Postać to cienkościenna rura zastępcza z EN 1992-1-1, p. 6.3.2, gdzie liczy się jedno ramię strzemienia. Grubość ścianki t, ograniczenia i średnią geometryczną nośności strzemion i prętów podłużnych (wyznaczoną przy swobodnym kącie) dopasowałem do danych.
- **w_k_mm:** Postać pochodzi z EN 1992-1-1, p. 7.3.4: sr,max = k3·c + k1·k2·k4·φ/ρp,eff oraz (εsm − εcm) z dolnym ograniczeniem 0,6σs/Es. Współczynniki i fct dopasowałem do danych.
- **f_mm:** Postać to interpolacja krzywizn ζ z EN 1992-1-1, p. 7.4.3 (wzór 7.18), z β = 0,5 i efektywnym modułem uwzględniającym pełzanie. Do tego dochodzi przybliżony człon skurczu proporcjonalny do 1/z oraz współczynnik 5/48 dla belki swobodnie podpartej. Stałe dopasowałem do danych.

## 3. Kiedy wzór może być zły

- **Zginanie a zbrojenie górne:** wzór pomija zbrojenie ściskane As2. Przy dużym As2 i dużym stopniu zbrojenia wynik jest zaniżony (strona bezpieczna). Przy x ≈ 0,6d także odcięcie jest tylko przybliżone.
- **Zginanie a beton:** dla betonów powyżej C50 normowe λ i η maleją, a wzór tego nie robi. Wynik może wtedy wyjść po stronie niebezpiecznej.
- **Ścinanie:** brak strzemion daje V ≈ 0. Wzór nie zawiera nośności VRd,c, więc wynik jest silnie zaniżony. Przy bardzo niskiej lub bardzo wysokiej belce z = 0,9d bywa nietrafne.
- **Skręcanie, przekroje skrajne:** bardzo smukłe lub bardzo małe przekroje uruchamiają ograniczenie t ≤ 0,45·min(b, h), co może zniekształcić Ak. Nie wiadomo też, czy wzór dobrze ujmuje rozkład prętów podłużnych (min(As, As2) to tylko założenie).
- **Skręcanie, zbrojenie:** dla bardzo nierównego zbrojenia góra/dół albo bardzo gęstych strzemion o dużej średnicy wynik jest niepewny.
- **Rysa, granica zarysowania:** gdy M_qp ≈ Mcr, wynik przeskakuje między 0 a wartością dodatnią. Jest to najczęstsze źródło dużych błędów względnych.
- **Rysa, pozostałe przypadki:** problemy mogą dawać duże otuliny (normowy limit rozstawu 5(c + φ/2) nie jest wprowadzony) i bardzo małe h − d, gdzie ρp,eff gwałtownie rośnie.
- **Ugięcie:** człon skurczu jest bardzo uproszczony. Przy bardzo długich przęsłach, dużym As2 lub nietypowym fck ugięcie może wyjść zaniżone (strona niebezpieczna).
- **Ugięcie, belki niezarysowane:** wynik zależy wtedy od trafności efektywnego modułu Ec,eff ≈ Es/aL.
- **Dane poza zakresem tabeli:** dotyczy to fck > 50, h > 800, l_eff > 16 m oraz przekrojów z b > h. Wszystkie dopasowane stałe mogą się tam ekstrapolować źle.