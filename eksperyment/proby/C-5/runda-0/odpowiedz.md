## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, a1 = b.as_dol_mm2, L = b.l_eff_mm;
  const M = b.m_qp_knm * 1e6, fy = 434.8, t3 = 0.3333, fh = fck * B / 3;
  const c = b.c_nom_mm + b.fi_strz_mm, fi = b.fi_dol_mm;

  const F = Math.min(a1 * fy, fh * d);
  const m_rd_knm = F * (d - F / fh / 4) / 1e6;

  const bn = 0.6 * Math.max(1 - fck / 250, 0) * fh, q = b.asw_s_mm2_m * 0.4348;
  const v_rd_kn = 9e-4 * d * Math.min(2.5 * q, bn, Math.sqrt(q * Math.max(2 * bn - q, q)));

  const S = B + h, h0 = B * h / S;
  const t = Math.min(Math.max(h0 / 2, 2 * c + fi), h0);
  const qs = q / b.n_ciec_strz, ql = (a1 + b.as_gora_mm2) * 217.4 / (S - 2 * t);
  const t_rd_knm = 2e-6 * (B - t) * (h - t) * Math.min(Math.sqrt(qs * ql), ql, 2.5 * qs, bn * t / B);

  const ft = fck ** 0.667, ae = 200 / ft, Ig = B * h ** 3 / 12, rr = 0.6 * ft * Ig / (h * M);
  const n1 = ae * a1, r = n1 / (B * d), x = (Math.sqrt(r * (r + 2)) - r) * d;
  const e2 = d - x, zz = d - x * t3, e1 = Math.max(d - h / 2, 0), s = M / (a1 * zz), ne = n1 * e1;
  const z1 = rr < 1 ? 1 - rr * rr / 2 : 0;
  const fI = (ae * M + 120 * ne) / (Ig + ne * e1);
  const f_mm = 5.2e-7 * L * L * (fI + z1 * (s / e2 + 120 / zz - fI));

  const hc = Math.min(2.5 * (h - d), (h - x) * t3), ir = B * hc / a1;
  const w_k_mm = z1 > 0 ? Math.max(8.5e-7 * (20 * c + fi * ir) * Math.max(s - 0.12 * ft * ir, 0.6 * s), 0) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

Bilans kodu według mojego liczenia: 26 linii, 118 działań (z `?:` liczonym jako działanie) i 24 stałe (każde wystąpienie liczone osobno).

Przyjęte założenia:
- fcd = fck/1,5 (αcc = 1), fyd = fywd = 434,8 MPa, Es = 200 GPa.
- `fh` to 0,5·fcd·b, a `bn` to ν·fcd·b/2.
- `asw_s_mm2_m` oznacza sumę wszystkich ramion strzemion.

## 2. Pochodzenie wzorów

Nie widziałem żadnych danych z programu. Wszystkie postacie pochodzą z EN 1992‑1‑1, uproszczone ręcznie.

- **m_rd_knm**: prostokątny blok naprężeń (λ = 0,8, η = 1) według EC2 3.1.7. Wysokość strefy ściskanej jest ograniczona do 0,5·d (ξ ≈ 0,62, co odpowiada ξ_lim dla εcu = 3,5‰). Po tej granicy decyduje beton. Zbrojenie górne pomijam.
- **v_rd_kn**: model kratownicowy EC2 6.2.3 (VRd,s i VRd,max, z = 0,9d, ν₁ = 0,6(1 − fck/250), cotθ w zakresie 1–2,5). Optymalizację kąta zapisałem w postaci zamkniętej: przy równowadze V = z·√(ks(km − ks)).
- **t_rd_knm**: rura cienkościenna EC2 6.3.2.
  - Grubość ścianki t_ef = max(A/u; 2·odległość osi pręta od krawędzi), ograniczona przez 2A/u.
  - Strzemiona (jedno ramię) i pręty podłużne są zbilansowane przez kąt θ: √(qs·ql), z obcięciem dla cotθ = 1 i 2,5.
  - Beton liczę przy cotθ = 1.
- **w_k_mm**: EC2 7.3.4 z k1 = 0,8, k2 = 0,5, kt = 0,4 i h_c,eff = min(2,5(h − d); (h − x)/3).
  - σs liczę w przekroju zarysowanym.
  - Człon αe·ρ pominąłem; to pominięcie działa na korzyść bezpieczeństwa.
  - Wynik jest zerowy, gdy M_qp < M_cr.
- **f_mm**: metoda interpolacyjna EC2 7.4.3 (ζ = 1 − 0,5(Mcr/M)²) z krzywizną w środku rozpiętości, przeliczoną współczynnikiem 5/48 dla obciążenia i 1/8 dla skurczu.
  - Skurcz εcs = 0,5‰ to moja ogólna wiedza: wartość typowa dla RH ≈ 50%.
  - αe,eff ≈ 200/fck^(2/3) dopasowałem ręcznie do Załącznika B EC2 przy RH = 50%, t₀ = 28 dni, h₀ ≈ 200 mm.
  - Dla przekroju zarysowanego wzór upraszcza się analitycznie do κ = σs/(Es(d − x)) + εcs/z.

## 3. Kiedy wzór może być zły

**Zginanie**
- Przy dużym zbrojeniu górnym lub w belkach przezbrojonych zaniżam nośność. Pomijam As2 i nie liczę zgodności odkształceń powyżej ξ_lim.
- Dla fck > 50 MPa nie redukuję λ i η, więc w belkach przezbrojonych mogę lekko zawyżyć nośność.
- Jeśli program przyjmuje αcc = 0,85, zawyżam wynik o kilka procent.

**Ścinanie**
- Przy bardzo słabych strzemionach program może zwracać max(VRd,c; VRd,s). Wtedy mocno zaniżam wynik.
- Jeśli program stosuje inne ν (np. ν₁ = 0,6 bez redukcji) lub inne z, wynik się rozjedzie.

**Skręcanie**
- Gdy decyduje beton, a optymalne cotθ > 1, beton liczony przy cotθ = 1 zawyża wynik do około 12%.
- Wynik zależy od tego, czy program liczy wszystkie pręty podłużne (przyjąłem dolne + górne).
- Ważna jest też definicja t_ef, zwłaszcza dla małych przekrojów i dużej otuliny.

**Rysa**
- Pomijam regułę rozstawu prętów większego niż 5(c + φ/2), czyli sr = 1,3(h − x).
- Przyjmuję c = c_nom + φ_strz.
- σs liczę z długotrwałym αe.
- Dla fck > 50 zawyżam fctm, więc tuż powyżej M_cr mogę zwrócić 0 zamiast małej rysy.
- Przy M ≈ M_cr wynik jest skokowy.

**Ugięcie**
- Zakładam RH 50%, t₀ = 28 dni i εcs = 0,5‰. Inne założenia programu (np. RH 80%, wczesne obciążenie) dadzą błąd rzędu ±20–30%.
- Nie uwzględniam h₀, więc bardzo smukłe i bardzo masywne przekroje są mniej dokładne.
- Pomijam zbrojenie ściskane, co zawyża wpływ skurczu.
- ζ ze środka rozpiętości zamiast całkowania po długości daje lekkie zawyżenie.
- Dla fck > 50 wyniki są mniej pewne.

**Ogólnie**
- Dane bez sensu fizycznego, np. d ≥ h, d < h/2 albo fck > 250, dają skończone liczby nieujemne, ale bez wartości inżynierskiej.