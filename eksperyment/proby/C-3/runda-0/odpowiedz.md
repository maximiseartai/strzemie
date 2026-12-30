## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.b_mm, H = b.h_mm, D = b.d_mm, fck = b.f_ck_mpa, A1 = b.as_dol_mm2, A2 = b.as_gora_mm2;
  // zginanie: blok prostokątny, stal ściskana do min(As1, As2), x_eff <= 0.493 d
  const fy = 434.8, fcd = fck / 1.5, bf = B * fcd, F1 = A1 * fy, F2 = Math.min(A1, A2) * fy;
  const x = Math.min((F1 - F2) / bf, 0.493 * D);
  const m_rd_knm = (bf * x * (D - x / 2) + F2 * Math.max(0, D - b.d2_mm)) / 1e6;
  // ścinanie: kratownica, cot(theta) od 1 do 2.5, z = 0.9 d
  const nf = Math.max(0, 0.6 - fck / 417) * fcd, bn = B * nf, aw = b.asw_s_mm2_m * 0.4348;
  const ct = Math.min(2.5, Math.sqrt(Math.max(2, bn / aw) - 1));
  const v_rd_kn = 9e-4 * D * Math.min(aw * ct, bn / 2);
  // skręcanie: rura cienkościenna, t_ef = A/u, theta = 45 stopni
  const s = B + H, tef = B * H / s / 2;
  const t_rd_knm = (B - tef) * (H - tef) * Math.min(2 * aw / b.n_ciec_strz, (A1 + A2) * fy / (s - 2 * tef), nf * tef) / 1e6;
  // przekrój zarysowany, długotrwałe alfa_e = Es(1+phi)/Ecm
  const ae = 450 / Math.pow(fck + 8, 0.844), n = ae * A1 / (B * D);
  const xc = (Math.sqrt(n * (n + 2)) - n) * D, zc = D - xc / 3;
  const i1 = B * H ** 3 / 12, M = b.m_qp_knm * 1e6, ft = 0.6 * Math.pow(fck, 0.667);
  const r = ft * i1 / H / M, z = r < 1 ? 1 - r * r / 2 : 0, ss = M / (A1 * zc);
  // ugięcie: 5/48 L^2 * krzywizna z interpolacją zeta, skurcz eps_cs ok. 0.5 promila
  const f_mm = 5.2e-7 * b.l_eff_mm ** 2 * (z * (ss / (D - xc) + 120 / zc) + (1 - z) * ae * M / i1);
  // rysa: s_r,max * (eps_sm - eps_cm), q = 1 / rho_p,eff
  const q = B * Math.min(2.5 * (H - D), (H - xc) / 3) / A1;
  const w_k_mm = r < 1 ? Math.max(0, (1.7e-5 * (b.c_nom_mm + b.fi_strz_mm) + 8.5e-7 * b.fi_dol_mm * q) * Math.max(ss - 0.22 * ft * q, 0.6 * ss)) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}
```

Mój własny rachunek: około 115 działań, 23 wystąpienia stałych liczbowych, 21 linii. Kodu nie uruchamiałem. Ręcznie sprawdziłem tylko jeden typowy przekrój (300×500, C30/37, As1 = 1500 mm²). Wyniki wyszły zgodne ze wzorami EC2.

## 2. Pochodzenie wzorów

Nie widziałem żadnych danych, więc wszystkie postacie wzorów pochodzą z wiedzy ogólnej, czyli z PN-EN 1992-1-1. Niczego nie dopasowywałem do wyników programu.

- **m_rd_knm:** Wzór pochodzi z EC2 3.1.7 i 6.1: prostokątny blok naprężeń (λ = 0,8, η = 1), γc = 1,5, fyd = 500/1,15 i granica ξ_eff,lim = 0,493 dla przekroju przezbrojonego. Udział stali górnej ograniczyłem do min(As1, As2). Ręcznie sprawdziłem, że daje to wynik zbliżony do pełnej zgodności odkształceń.
- **v_rd_kn:** Wzory to EC2 6.2.3 (6.8) i (6.9) z z = 0,9d, ν1 = 0,6(1 − fck/250) oraz cotθ z równości V_Rd,s = V_Rd,max, ograniczonym do przedziału 1–2,5. Przy takim doborze kąta minimum upraszcza się dokładnie do min(Asw/s·fywd·z·cotθ, b·ν·fcd·z/2).
- **t_rd_knm:** Wzory to EC2 6.3.2 (6.26), (6.28) i (6.30) z t_ef = A/u oraz ν jak przy ścinaniu. Kąt θ = 45° przyjąłem celowo jako bezpieczne założenie, bo treść nie mówi o dopasowaniu kąta przy skręcaniu.
- **w_k_mm:** Wzory to EC2 7.3.4 (7.8), (7.9) i (7.11) z k1 = 0,8, k2 = 0,5, k3 = 3,4, k4 = 0,425, kt = 0,4 i h_c,eff z (7.3.2). Czynnik (1 + αe·ρ) zastąpiłem stałą 1,1, a σs liczę w przekroju zarysowanym przy długotrwałym αe.
- **f_mm:** Wzory to EC2 7.4.3 (7.18), (7.19) i (7.21) z β = 0,5, ugięcie 5/48·L²·κ, a dla skurczu L²/8. Wzór αe = Es(1+φ)/Ecm = 450·fcm^−0,844 sam dopasowałem do φ(∞, 28 dni) z Załącznika B EC2 przy RH = 50% i h0 ≈ 200 mm. Przyjąłem εcs ≈ 0,5‰.

## 3. Kiedy wzory mogą być złe

1. **Program liczy skręcanie z optymalnym kątem θ.** Wtedy t_rd jest zaniżone, nawet około dwukrotnie przy dużej ilości stali podłużnej. To strona bezpieczna, ale kara jest duża.
2. **Program przyjmuje γc = 1,4 (polski załącznik krajowy).** Wtedy v_rd i t_rd przy zmiażdżeniu betonu oraz m_rd w przekroju przezbrojonym wychodzą o około 7% za nisko (strona bezpieczna).
3. **Beton powyżej C50/60.** Pomijam η, λ i εcu dla wysokich klas, a fctm = 0,3·fck^(2/3) jest wtedy zawyżone. Moment rysujący rośnie, więc w_k i f mogą wyjść za małe (strona niebezpieczna).
4. **Moment M_qp bliski momentowi rysującemu.** Program może liczyć Mcr z przekroju sprowadzonego ze stalą, a ja liczę z przekroju betonowego. Wtedy jedna strona daje rysę 0, a druga wartość dodatnią, a ugięcie też gwałtownie się zmienia.
5. **Inne założenia pełzania i skurczu w programie** (RH, wiek obciążenia, h0, cement). Przy RH = 80% lub późnym obciążeniu zawyżam ugięcie. Przy bardzo smukłych przekrojach i suchym powietrzu mogę je zaniżyć.
6. **Rysa liczona w programie z krótkotrwałym x.** Przy wyznaczaniu h_c,eff i σs program może używać innego x niż ja. Wtedy różnica w w_k wynosi około ±10%, raczej na stronę bezpieczną.
7. **Rzadko rozstawione pręty.** Przy rozstawie > 5(c + φ/2) obowiązuje s_r,max = 1,3(h − x), czego nie uwzględniam. Nie uwzględniam też kilku warstw ani prętów różnych średnic.
8. **Bardzo mało strzemion.** Jeśli program przyjmuje max(V_Rd,c, V_Rd,s), v_rd będzie zaniżone.
9. **Duże zbrojenie górne.** W ugięciu i rysie pomijam zbrojenie ściskane, więc f i w_k mogą być nieco zawyżone.
10. **Silnie przezbrojone przekroje.** Ograniczam x do x_lim, więc m_rd jest zaniżone względem pełnej zgodności odkształceń.
11. **Bardzo małe przekroje lub duże otuliny.** Pomijam warunek t_ef ≥ 2·(odległość do osi pręta), więc t_rd może być lekko zawyżone.
12. **Dane bez sensu fizycznego lub skrajne** (d > h, d2 > d, fck ≥ 250, wartości rzędu 1e100). Funkcja zwraca wtedy skończone liczby nieujemne, z wyjątkiem przepełnienia przy ogromnych wymiarach. Same wartości nie mają jednak znaczenia fizycznego.