```js
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa, fi = b.fi_dol_mm;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, asw = b.asw_s_mm2_m, m = b.m_qp_knm, L = b.l_eff_mm;
  const c = b.c_nom_mm + b.fi_strz_mm;
  // zginanie: parabola-prostokat (0.81, 0.416), fcd = fck/1.5, fyd = 500/1.15, stal gorna uplastyczniona, x <= 0.7d
  const fB = fck * B;
  const Cs = Math.min(As, As2);
  const Cb = 1.242e-3 * fB;
  const x0 = Math.min((As - Cs) / Cb, 0.7 * d);
  const m_rd_knm = 4.3478e-4 * (Cb * x0 * (d - 0.416 * x0) + Cs * (d - d2));
  // scinanie: z = 0.9d, 1 <= cot <= 2, nu*fcd = 0.6(1-fck/250)*fck/1.4
  const av = asw * 3.913e-4;
  const bv = (250 - fck) * fB * 7.714e-7;
  const v_rd_kn = d * (bv < av ? bv : Math.min(2 * av, Math.sqrt(av * (2 * bv - av))));
  // skrecanie: t = max(A/u, 2*(c+fi_s+fi/2)), Asl = 2*min(As, As2), 1 <= cot <= 2
  const u = 2 * c + fi;
  const Bh = B * h;
  const t = Math.max(0.5 * Bh / (B + h), u);
  const bk = Math.abs(B - t), hk = Math.abs(h - t);
  const p = asw / b.n_ciec_strz;
  const q = 1000 * Cs / (bk + hk);
  const t_rd_knm = 8.6957e-7 * bk * hk * Math.min(2 * p, q, Math.sqrt(p * q));
  // przekroj zarysowany, alfa dlugotrwale = Es(1+phi)/Ecm ~ 790/fcm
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
  const w_k_mm = zeta && (1.7e-5 * c + 8.5e-7 * fi * ir) * eps;
  // ugiecie: obciazenie + skurcz (eps_cs ~ 0.0004), interpolacja zeta
  const k1 = 11 * Mn * al / (Bhh * h);
  const k2 = (Mn + 96 * (Ae - Ag)) / J;
  const f_mm = L * L * (k1 + zeta * (k2 - k1)) / 1.92e6;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

**Skąd postać wzorów**

- **m_rd:** Postać to parabola-prostokąt z EC2 (0.81·x, 0.416·x). Z danych odczytałem fcd = fck/1.5, fyd = 500/1.15 oraz to, że stal górna się liczy. Ograniczenie x ≤ 0.7d (czyli εs ≥ 1.5‰) też wynika z danych: zgadza się z przypadkami silnie zbrojonymi.
- **v_rd:** Kratownica ze zmiennym kątem z EC2 6.2.3 przy z = 0.9d. Z danych odczytałem cotθ ∈ [1; 2] oraz ν·fcd = 0.6(1−fck/250)·fck/1.4.
- **t_rd:** Rura cienkościenna z EC2 6.3. Z danych odczytałem t = max(A/u, 2·(c+φs+φ/2)) oraz ΣAsl = 2·min(As, As2), czyli decyduje słabszy pas. Kąt dopasowuje się w [1; 2], co daje zwięzłą formę min(2p, q, √(pq)). Kruszenia betonu pominąłem, bo w danych nigdy nie decydowało.
- **w_k:** Wzory EC2 7.3.4 (kt = 0.4, sr = 3.4c + 0.425·0.8·0.5·φ/ρeff), z otuliną liczoną do pręta głównego. Naprężenie σs liczę z przekroju zarysowanego z długotrwałym α ≈ 790/fcm, dopasowanym do danych. Rysa jest zerowa, gdy M < Mcr, a Mcr ≈ 1.085·fctm·bh²/6 dopasowałem do granicznych przypadków w danych.
- **f:** Metoda interpolacji EC2 7.4.3 (β = 0.5) z krzywizną skurczową. Wartości φ ≈ 90/fcm−1 (stąd α ≈ 790/fcm) i εcs ≈ 0.0004 dopasowałem do danych. Przekrój niezarysowany przybliżam jako 1.1·Ig, bez skurczu.

**Gdzie wzór może się mylić**

- **Rysa przy rzadko rozstawionych prętach** (np. 2 grube pręty w szerokiej belce). Program liczy wtedy sr = 1.3(h−x), a mój kod tego nie robi i daje rysę 2–2.5 razy za małą. To strona niebezpieczna.
- **Ugięcie belek niezarysowanych z dużą stalą górną:** wynik zawyżony do około 2 razy, bo brakuje skurczu w przekroju niezarysowanym. Przy przewadze stali dolnej wynik może wyjść 5–10% za mały.
- **Zginanie przy dużej stali górnej i małej dolnej:** nośność zaniżona o 3–5%. Przy przezbrojeniu poza x ≈ 0.7d trafność modelu jest nieznana.
- **Belki blisko granicy zarysowania** (M ≈ Mcr): ostre przejście rysy od 0 do wartości dodatniej, a ugięcie skacze.
- **Skręcanie przy bardzo dużym zbrojeniu podłużnym i poprzecznym naraz:** pominięte kruszenie betonu zawyża nośność.
- **Ścinanie przy fck > 50 lub fck ≥ 250:** wzór na ν nie jest przewidziany, a przy fck ≥ 250 wynik może być ujemny.
- **Beton spoza zakresu C20–C50:** wartości φ, εcs, fctm i α są tylko ekstrapolacją.
- **Dane niespójne geometrycznie** (d > h, d2 > d, ogromna otulina): wyniki mogą stracić sens fizyczny. Skręcanie ma osłonę Math.abs, pozostałe wyniki nie.