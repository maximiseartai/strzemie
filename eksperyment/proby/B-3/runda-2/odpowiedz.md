1. Kod

```js
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, As = b.as_dol_mm2, asw = b.asw_s_mm2_m;
  const fl = b.fi_dol_mm, Mq = b.m_qp_knm;
  const a = h - d, ta = 2 * a, bf = B * fck / 1.4, kd = 0.8 * bf * d;
  const Kh = Math.max(0.69 - fck / 362.3, 0.115) * bf;
  // zginanie: fyd = 434.8, blok 0.8x przy fcd = fck/1.4.
  // Gdy stal się nie uplastycznia, x wynika ze zgodności odkształceń (eps_cu = 3.5 promila).
  const T = As * 434.8, e = 350 * As / kd;
  const C = Math.min(T, kd * (Math.sqrt(e * (e + 2)) - e));
  const m_rd_knm = C * (d - C / bf / 2) / 1e6;
  // ścinanie: kratownica, z = 0.9d, cot(theta) w przedziale <1;2>, równowaga strzemion i krzyżulca betonowego
  const u = Math.min(asw, Kh);
  const v_rd_kn = 3.913e-4 * d * Math.min(2 * asw, Math.sqrt(u * (2 * Kh - u)));
  // skręcanie: rura po osiach prętów podłużnych; ogranicza ją strzemię, stal podłużna albo beton
  const bk = Math.max(B - ta, 1), hk = Math.max(h - ta, 1), Ak = bk * hk;
  const Ts = asw / b.n_ciec_strz, Tl = Math.min(As, b.as_gora_mm2) * 1000 / (bk + hk);
  const t_rd_knm = 8.696e-7 * Ak * Math.min(2 * Ts, Tl, Math.sqrt(Ts * Tl), 0.275 * Kh * h / (B + h));
  // przekrój zarysowany z długotrwałym stosunkiem modułów; zeta = 1 - 0.5 (Mcr/M)^2
  const ft = Math.pow(fck, 0.667), ae = 168 / ft, n = ae * As / (B * d);
  const x = (Math.sqrt(n * (2 + n)) - n) * d, zz = d - x / 3, hx = h - x, Iu = B * h ** 3 / 12;
  const s2 = (4.243e-7 * ft * Iu / h / Mq) ** 2, zeta = s2 < 0.5 ? 1 - s2 : 0, y = zeta / zz;
  // ugięcie: 5/48 M L^2 razy krzywizna (interpolacja zeta) plus skurcz L^2/8
  const f_mm = b.l_eff_mm ** 2 * (0.52 * Mq * (y / (As * (d - x)) + ae * (1 - zeta) / Iu) + 3.75e-5 * y);
  // rysa: rozstaw rys i różnica odkształceń stali i betonu
  const rho = As / (B * Math.min(2.5 * a, hx / 3)), ss = Mq / (As * zz);
  const sr = bk > a * (6.37 * As / (fl * fl) - 5) ? 6.5 * hx : 17 * (b.c_nom_mm + b.fi_strz_mm) + 0.85 * fl / rho;
  const w_k_mm = zeta * a > 0 ? sr * Math.max(ss - 1.5e-7 * ft / rho, 0.6 * ss) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

Kod mieści się w limitach: około 120 działań i 25 stałych. Względem poprzedniej wersji zmieniłem zginanie przy dużej ilości stali. Poprzedni wzór dawał tam q od 1,06 do 1,21. Dla belek z niewiązaną stalą górną nowy wzór daje q około 1,005. Pozostałe wyniki liczą się tak samo, tylko krótszym zapisem.

2. Skąd wzięły się wzory

- **m_rd_knm:** Prostokątny blok naprężeń 0,8x z η = 1 i zgodność odkształceń przy εcu = 3,5‰ to wiedza ogólna w duchu EC2. Wartości fcd = fck/1,4 i fyd = 500/1,15 odczytałem z danych: wiersz 350×350 daje 58,02 przy wartości prawdziwej 58,006. Pierwiastek wynika z rozwiązania równowagi dla stali, która się nie uplastycznia.
- **v_rd_kn:** To model kratownicy o zmiennym kącie z EC2 6.2.3: z = 0,9d, cotθ w przedziale 1–2, ν = 0,6(1 − fck/250). Wiersze kontrolne zgadzają się z danymi do 0,01 %.
- **t_rd_knm:** Model cienkościennej rury z EC2 6.3.2, liczony po osiach prętów. Granicę od strzemion i stali podłużnej sprawdziłem na danych. Współczynnik granicy betonowej (0,275·Kh) został wcześniej dopasowany do danych i nie pochodzi z normy.
- **w_k_mm:** Postać wzoru to EC2 7.3.4: współczynniki 3,4c i 0,17φ/ρ, rozstaw 1,3(h − x) przy rzadkich prętach, dolna granica 0,6σs/Es. Współczynnik usztywnienia przez beton (0,15·fck^(2/3)) dopasowałem do danych.
- **f_mm:** Interpolacja ζ według EC2 7.4.3 z β = 0,5. Długotrwały stosunek modułów 168/fck^(2/3) i uproszczony skurcz (krzywizna 3·10⁻⁴·ζ/z) dobrałem do danych.

3. Gdzie wzór może się mylić

- **Stal górna w zginaniu jest pominięta.** Dane pokazują, że program liczy ją wtedy, gdy strzemiona ją trzymają (s ≤ 15φ) albo gdy pracuje na rozciąganie. W belkach z dużą ilością stali i gęstymi strzemionami daje to wynik bezpiecznie zaniżony, nawet o 10–18 %. Dla belek z bardzo dużą stalą górną i małą dolną zaniżenie wynosi około 8 %.
- **Ugięcie przy dużej stali górnej jest zawyżone.** Pominąłem jej wpływ na pełzanie i skurcz, więc przy As2 ≈ As błąd sięga około 25 %.
- **Rysa przy samej granicy zarysowania** (M ≈ Mcr) i przy nietypowej otulinie może być zaniżona o 5–10 %.
- **Skurcz policzony w przybliżeniu:** belki bardzo smukłe (L/h > 25) i bardzo lekko zbrojone.
- **Stal w kilku warstwach:** test rozstawu prętów zakłada jedną warstwę.
- **Bardzo wysoka klasa betonu** (fck > 50) i bardzo silne strzemiona: współczynnik ν, przyjęte εcu = 3,5‰ oraz empiryczny człon betonowy w skręcaniu wykraczają poza dane.
- **Dane niefizyczne**, na przykład d ≥ h albo B ≤ 2(h − d): kod zwraca skończone liczby, ale nie mają one sensu mechanicznego.