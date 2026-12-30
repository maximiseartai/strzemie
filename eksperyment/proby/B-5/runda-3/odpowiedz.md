## 1. Kod

```js
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, sw = b.asw_s_mm2_m, M = b.m_qp_knm * 1e6;
  const a = Math.max(h - d, d2);
  // zginanie [MN, kNm]: blok 0.8x, fcd = fck/1.4, fyd = 500/1.15, x <= 0.75d
  const Fc = 4.2857e-7 * B * d * fck, F = Math.min(As * 4.348e-4, Fc);
  const m = F * d * (1 - 0.3 * F / Fc);
  // ścinanie [kN]: z = 0.9d, nu = 0.6(1-fck/250), cot w 1..2 (cięciwa zamiast optimum)
  const A2 = sw * d * 7.826e-4, H = Math.max(450 - 1.8 * fck, 0) * Fc;
  const V = Math.min(A2, H, (4 * H + A2) / 6);
  // skręcanie [kNm]: rura t = max(A/u, 2a), al = 2 min(As,As2)/uk, cot w 1..2
  const s = B + h, t = Math.max(B * h / s / 2, 2 * a), Ak = (B - t) * (h - t);
  const aw2 = sw / b.n_ciec_strz / 500, al = Math.min(As, As2) / (s - 2 * t);
  const T = Math.max(Ak * Math.min(aw2, al, (al + aw2) * 0.34) * 8.696e-4, 0);
  // materiały: ae = Es/Ec,eff (phi ok. 2), ft = 2 fctm
  const ae = 51.5 / Math.pow(fck, 0.3), ft = 0.6 * Math.pow(fck, 0.6667);
  const n = ae * As, n2 = ae * As2, N = n + n2, v = (d - d2) / 2;
  const Ig = B * h ** 3 / 12, Js = N * v * v, r = ft * (Ig + Js / 3) / (h * M), q = r < 1;
  // przekrój zarysowany z prętami górnymi
  const x = (Math.sqrt(N * N + 2 * B * (n * d + n2 * d2)) - N) / B;
  const zz = d - x / 3, I2 = n * (d - x) * zz;
  // rysa
  const ss = M / (As * zz), g = B * a / As;
  const w = q * (1.7e-5 * (b.c_nom_mm + b.fi_strz_mm) + 2.125e-6 * b.fi_dol_mm * g) * Math.max(ss - ft * g / 2, 0.6 * ss);
  // ugięcie: zeta (beta = 0.5), skurcz jako dodatkowy moment
  const K = (M + 90 * (As - As2) * v) / (Ig + Js), z = q * (1 - r * r / 2);
  const f = 5.25e-7 * ae * b.l_eff_mm ** 2 * (K + z * ((M + 45 * B * x * x / ae) / I2 - K));
  return { m_rd_knm: m, v_rd_kn: V, t_rd_knm: T, w_k_mm: Math.max(w, 0), f_mm: Math.max(f, 0) };
}
```

Kontrola na wierszu 1 (250×500, C35):

| Wynik | Kod | Dane |
|---|---|---|
| M | ≈224.7 | 230 |
| V | 223.74 | 223.74 |
| T | 35.84 | 35.841 |
| w | ≈0.145 | 0.135 |

## 2. Skąd postać wzorów

- **m_rd_knm:** postać pochodzi z wiedzy ogólnej. To prostokątny blok naprężeń w betonie, ramię z = d − 0.4x i ograniczenie x ≤ 0.75d. Kod nie robi osobnego przypadku, gdy decyduje beton: siła jest obcięta do nośności betonu przy x = 0.75d i mnożona przez ramię z tą samą poprawką. Wzór idzie w duchu EC2, ale współczynnik fck/1.4 dobrano z danych. Wyniki leżą lekko po stronie bezpiecznej.
- **v_rd_kn:** postać to kratownica ze zmiennym kątem z EN 1992‑1‑1 §6.2.3: z = 0.9d, ν = 0.6(1 − fck/250), cot θ od 1 do 2. Współczynniki potwierdziły się w danych co do cyfry. Optimum kąta zastąpiono interpolacją liniową.
- **t_rd_knm:** postać to cienkościenna rura z EN 1992‑1‑1 §6.3.2. Z danych odczytano grubość ścianki t = max(A/u, 2a), liczenie jednego ramienia strzemienia oraz to, że jako stal podłużną bierze się słabszy pas zbrojenia. Na sprawdzonych wierszach wynik zgadza się prawie dokładnie.
- **w_k_mm:** postać pochodzi z EN 1992‑1‑1 §7.3.4. To s_r,max = k₃c + k₁k₂k₄φ/ρ_eff razy (σ_s − k_t f_ct/ρ_eff, ale nie mniej niż 0.6σ_s). Współczynniki i przyjęcie f_ct ≈ 2 f_ctm do kryterium zarysowania dopasowano do danych.
- **f_mm:** postać pochodzi z EN 1992‑1‑1 §7.4.3. Jest to interpolacja ζ = 1 − β(M_cr/M)² między przekrojem niezarysowanym a zarysowanym, przy β = 0.5 i E_c,eff dla φ ≈ 2. Skurcz ujęto przybliżeniem: jako dodatkowy moment zależny od różnicy stali dolnej i górnej oraz od strefy ściskanej. Stałe skurczu dobrano z danych.

## 3. Kiedy wzór może być zły

- **Bardzo duży stopień zbrojenia** (przekrój przezbrojony): obcięcie do x = 0.75d jest przybliżone. Nie uwzględnia stali ściskanej ani tego, że stal rozciągana nie osiąga granicy plastyczności.
- **Beton powyżej C50:** blok prostokątny, ν, wzór na f_ctm i E_c mają tam inną postać. Wtedy M, V i ugięcie mogą wyjść po stronie niebezpiecznej.
- **Bardzo mało strzemion lub ich brak:** kod nie liczy V_Rd,c (nośności betonu bez zbrojenia na ścinanie). Wynik V ≈ 0 jest bezpieczny, ale bardzo niedokładny.
- **Bardzo gęste strzemiona:** przy ścinaniu decyduje wtedy krzyżulec betonowy. Interpolacja kąta daje tam błąd rzędu kilku procent.
- **Przekroje bardzo smukłe lub wąskie przy skręcaniu** (b ≤ 2t): pole A_k może zmaleć do zera. Kod obcina T do 0, co jest bezpieczne, ale niedokładne.
- **Moment bliski momentowi rysującemu:** wynik przeskakuje skokowo z 0 na wartość dodatnią. Rysa i ugięcie mogą wtedy mieć duży błąd względny, także po stronie niebezpiecznej.
- **Belki bardzo długie i mało obciążone:** udział skurczu w ugięciu jest tam największy, a jego przybliżenie najsłabsze.
- **Duża otulina lub bardzo grube pręty** (poza zakresem danych): rozstaw rys jest ekstrapolowany liniowo.
- **Bardzo nietypowe proporcje d i h:** obliczenie zakłada, że h − d ≈ d2. Jeśli tak nie jest, przybliżona będzie strefa efektywna ρ_eff i grubość rury przy skręcaniu.