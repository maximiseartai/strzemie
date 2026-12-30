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

## 2. Skąd wzięła się postać wzorów

- **m_rd_knm:** Postać pochodzi z wiedzy ogólnej (prostokątny blok naprężeń 0,8x, ramię d − 0,4x, ograniczenie x ≤ 0,6d jako przejście na zniszczenie betonu). Współczynnik γc ≈ 1,4 odczytałem z danych, a nie przyjąłem z normy (która podaje 1,5).
- **v_rd_kn:** Postać to model kratownicy ze zmiennym kątem wg EN 1992‑1‑1 §6.2.3 (VRd,s = Asw/s·z·fywd·cotθ, VRd,max = ν·fcd·b·z/(cotθ + tanθ), cotθ ∈ [1; 2], z = 0,9d). Optimum kąta zapisałem jawnie wzorem zamkniętym, a współczynnik ν·fcd dopasowałem do danych.
- **t_rd_knm:** Postać to zastępcza rura cienkościenna wg EN 1992‑1‑1 §6.3.2 (Ak, uk, nośność strzemion, prętów podłużnych i krzyżulców betonowych), z jednym ramieniem strzemienia równym asw_s/n. Kąt θ uwzględniłem przez średnią geometryczną √(Ts·Tl) w granicach cotθ ≤ 2. Grubość ścianki i udział prętów (mniejsza z ilości dolnej i górnej) przyjąłem na podstawie danych.
- **w_k_mm:** Postać pochodzi z EN 1992‑1‑1 §7.3.4 (sr,max = k3·c + k1k2k4·φ/ρp,eff oraz εsm − εcm z ograniczeniem 0,6σs/Es), z hc,ef = 2,5(h − d). Współczynniki i proporcję fctm/Es dopasowałem do danych. Wynik wynosi 0, gdy M ≤ Mcr.
- **f_mm:** Postać to interpolacja krzywizn κ = ζκII + (1 − ζ)κI z β = 0,5 według EN 1992‑1‑1 §7.4.3 oraz ugięcie 5/48·κ·L² dla belki swobodnie podpartej. Pełzanie uwzględniłem przez αe ∝ fck^−0,65, a skurcz przez stały dodatek do krzywizny ∝ ζ/z. Stałe wyznaczyłem z danych.

## 3. Przypadki, w których wzór może być zły

- **Bardzo duży stopień zbrojenia:** obcięcie x ≤ 0,6d jest uproszczeniem. Nie modeluję stali górnej w strefie ściskanej, więc przy dużym As2 i dużym As nośność m_rd może być zaniżona.
- **Bardzo wysoki beton (fck > 50) albo bardzo niski (< 20):** ν(fck), fctm i pełzanie są ekstrapolowane, a dla betonów wysokiej wytrzymałości blok naprężeń jest inny.
- **Ścinanie przy ekstremalnie małym zbrojeniu poprzecznym:** w danych nie ma minimum VRd,c dla betonu bez strzemion, więc wynik będzie zaniżony.
- **Skręcanie w przekrojach bardzo smukłych (h/b > 3) lub prawie kwadratowych z dużą otuliną:** grubość ścianki tef jest dobrana empirycznie. Przy b ≈ 2t pole Ak może być bardzo małe.
- **Skrajne d bliskie h:** h − d → 0 daje ρp,eff → ∞, co zaniża rysę. Przy d2 > h/2 geometria traci sens.
- **Rysa w pobliżu momentu rysującego Mcr:** występuje tam skok z 0 na wartość dodatnią, więc q dla małych rys jest bardzo czuły.
- **Ugięcie przy bardzo długich belkach lub dużym M (stal bliska uplastycznienia):** model liniowy nie uwzględnia nieliniowości. Skurcz przyjąłem jako stały dodatek, bez zależności od wilgotności i wieku.
- **Nietypowe n_ciec_strz (np. 6, 8) i strzemiona wewnętrzne:** ich wkład do rury skręcanej zostanie przeszacowany lub niedoszacowany.