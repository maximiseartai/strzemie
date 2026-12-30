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

Bilans: 120 działań, 25 stałych (licząc wystąpienia), 30 linii.

## 2. Skąd postać wzorów

- **m_rd_knm:** Schemat (blok 0,8x, ograniczenie x ≤ 0,75d) pochodzi z wiedzy ogólnej i EN 1992-1-1. Współczynniki γc = 1,4 i γs = 1,15 odczytałem z danych: wiersze 2 i 3 dają zgodność co do 0,1%. Pręty górne pominąłem świadomie, kosztem zaniżenia do kilku procent (w wierszu 4 o 8%).
- **v_rd_kn:** Kratownica z EN 1992-1-1 (6.8, 6.9) z z = 0,9d i ν = 0,6(1 − fck/250). Zakres cotθ 1..2 wziąłem z danych (wiersz 1 daje dokładnie cot = 2, wiersz 29 trafia w optimum). Optimum kąta zastąpiłem cięciwą, która zaniża wynik o najwyżej ok. 5%.
- **t_rd_knm:** Rura cienkościenna z EN 1992-1-1 (6.26–6.28). Postać t = max(A/u, 2·max(h−d, d2)) i al = 2·min(As, As2)/uk ustaliłem na danych (wiersze 1–4, 74). Średnią geometryczną zastąpiłem cięciwą ×1,02, co daje błąd od −4% do +1,5%. Kontrolę betonu pominąłem.
- **w_k_mm:** EN 1992-1-1 (7.8–7.11): sr = 3,4c + 0,17φ/ρeff, hc,ef = 2,5a, kt = 0,4. Pominąłem człon (1+αeρ) i użyłem osi obojętnej długotrwałej, więc wynik jest lekko zawyżony. Mcr liczę z przekroju sprowadzonego krótkotrwałego; takie Mcr wynika z danych (wiersze 13 i 29 mają w = 0 tylko przy Mcr ze stalą).
- **f_mm:** Interpolacja ζ (β = 0,5) i αe = 3·Es/Ecm (φ ≈ 2) z EN 1992-1-1 (7.18). Skurcz εcs ≈ 0,00045 zapisałem jako dodatkowy moment Es·εcs·S. Współczynnik 5/48 skalibrowałem na wierszach 1, 3 i 4 (q ≈ 1,00–1,04). Dla przekrojów niezarysowanych wynik bywa zawyżony o ok. 10%.

## 3. Kiedy wzór może być zły

- Duża ilość stali górnej przy małej dolnej: m_rd jest wtedy zaniżone, bo pomijam pręty górne.
- Silne przezbrojenie (x > 0,75d): zginanie jest zaniżone; przy skrajnym może też zawieść założenie o płynięciu stali.
- Bardzo gęste strzemiona razem z dużą stalą podłużną: w skręcaniu może decydować beton, którego nie liczę. To strona niebezpieczna.
- Beton powyżej C50 i bardzo wysokie fck: fctm, Ecm i ν są liczone wzorami dla zwykłych betonów.
- Moment bliski Mcr: błąd w progu zarysowania daje w = 0 zamiast wartości dodatniej lub odwrotnie. To największe ryzyko kary.
- Szerokie belki z (h−x)/3 < 2,5a: rysa jest zawyżona (strona bezpieczna).
- Przekroje niezarysowane z As2 ≫ As: skurcz może dać ugięcie bliskie 0 lub ucięte do 0.
- Bardzo duże otuliny lub d2 > d, czyli geometria niefizyczna: wyniki pozostają skończone i nieujemne, ale nie mają sensu.
- Inne pełzanie lub skurcz w programie dokładnym (np. inna wilgotność albo wiek obciążenia): ugięcie ma wtedy błąd systematyczny.