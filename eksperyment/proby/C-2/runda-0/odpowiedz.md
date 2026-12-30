## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, As = b.as_dol_mm2;
  // fcd = fck/1.4; sc = nu*fcd, nu = 0.6(1 - fck/250)
  const fcd = fck / 1.4, sc = Math.max(0.6 - fck / 417, 0) * fcd, Bs = B * sc;
  // zginanie: blok prostokątny y = 0.8x, y <= 0.493 d (xi_lim = 0.617), fyd = 434.8
  const y = Math.min(As * 434.8 / (fcd * B), 0.493 * d);
  const m_rd = y * B * fcd * (d - y / 2) / 1e6;
  // ścinanie: kratownica, z = 0.9d, 1 <= cot(theta) <= 2
  const fw = b.asw_s_mm2_m * 0.4348;
  const ct = Math.min(Math.sqrt(Math.max(Bs / fw - 1, 1)), 2);
  const v_rd = Math.min(fw * ct, Bs / 2) * d * 9e-4;
  // skręcanie: rura cienkościenna, tef = max(A/u, 2*odl. osi prętów od krawędzi)
  const c = b.c_nom_mm + b.fi_strz_mm, fi = b.fi_dol_mm;
  const tef = Math.max(B * h / (2 * (B + h)), 2 * c + fi);
  const bk = Math.max(B - tef, 0), hk = Math.max(h - tef, 0);
  const al = (As + b.as_gora_mm2) * 217.4 / (bk + hk), a1 = fw / b.n_ciec_strz;
  const t_rd = bk * hk * Math.min(Math.sqrt(a1 * al), 2 * a1, al, sc * tef / 2) / 5e5;
  // SGU: m = M/Es, ae = Es/Ec,eff (fi = 2.5), fctm = 0.3 fck^(2/3)
  const m = b.m_qp_knm * 5, L = b.l_eff_mm, k = 5.4e-4;
  const ae = 50 / Math.pow(fck, 0.255), fct = 0.3 * Math.pow(fck, 0.667);
  const Ig = B * h * h * h / 12, mcr = fct * Ig / h / 1e5, cr = m > mcr;
  const r = ae * As / (B * d), x = d * (Math.sqrt(r * (r + 2)) - r), zz = d - x / 3;
  const es = m / (As * zz), zt = cr ? 1 - (mcr / m) ** 2 / 2 : 0;
  // krzywizny: k = 1.2*eps_cs (skurcz 1/8 sprowadzony do 5/48), eps_cs = 0.45 promila
  const kI = ae * (m + 2.4e-4 * As * d) / Ig, kII = es / (d - x) + k / zz;
  const f = 0.1042 * L * L * (kI + zt * (kII - kI));
  // rysa: EC2 7.3.4, kt = 0.4, k1 = 0.8, k2 = 0.5
  const q = B * Math.min(2.5 * (h - d), (h - x) / 3) / As;
  const w = cr ? (3.4 * c + 0.17 * fi * q) * Math.max(es - 2e-6 * fct * q, 0.6 * es) : 0;
  return { m_rd_knm: m_rd, v_rd_kn: v_rd, t_rd_knm: t_rd, w_k_mm: Math.max(w, 0), f_mm: f };
}
```

Bilans według mojego liczenia: 25 linii, około 118 działań (operator `?:` liczony jako działanie), 25 wystąpień stałych liczbowych (23 różne wartości).

## 2. Skąd postać wzorów

- **m_rd_knm:** wzór pochodzi z wiedzy ogólnej (EN 1992-1-1, p. 3.1.7). Przyjąłem prostokątny blok naprężeń 0,8x z ograniczeniem x ≤ 0,617d, wynikającym z εcu = 3,5‰ i εyd stali 500. Powyżej tej granicy przyjmuję moment graniczny strefy ściskanej. Stal górną pomijam.
- **v_rd_kn:** wzór pochodzi z EN 1992-1-1, p. 6.2.3 (VRd,s i VRd,max, ν = 0,6(1 − fck/250)). Kąt θ dobieram analitycznie tak, by obie nośności były równe, z obcięciem do 1 ≤ cotθ ≤ 2. Granicę 2 zamiast 2,5 wybrałem świadomie po stronie bezpiecznej. Wtedy wynik upraszcza się do min(fw·cotθ, b·ν·fcd/2)·z.
- **t_rd_knm:** wzór pochodzi z EN 1992-1-1, p. 6.3.2 (zastępcza rura o grubości tef = max(A/u, 2·odległość osi prętów od krawędzi), Ak, uk). Optymalny kąt θ daje stal równą √(a_sw1·a_sl), ograniczoną przez 2·a_sw1 i a_sl. Beton liczę przy θ = 45°.
- **w_k_mm:** wzór pochodzi z EN 1992-1-1, p. 7.3.4 (sr,max = 3,4c + 0,425·k1·k2·φ/ρeff, εsm − εcm z kt = 0,4 i dolną granicą 0,6σs/Es). Naprężenie σs liczę z przekroju zarysowanego (oś obojętna z αe długotrwałym). Rysa jest równa 0, gdy M_qp < Mcr = fctm·W.
- **f_mm:** wzór pochodzi z EN 1992-1-1, p. 7.4.3. Krzywizna jest interpolowana współczynnikiem ζ = 1 − 0,5(Mcr/M)², a krzywizna od skurczu to εcs·αe·S/I.
  - Wartości φ = 2,5 i εcs = 0,45‰ przyjąłem z wiedzy ogólnej (wnętrze, RH ≈ 50%).
  - Ecm = 22(fcm/10)^0,3 dopasowałem jako potęgę samego fck.
  - Dla przekroju zarysowanego użyłem tożsamości I_II = αe·As(d − x)(d − x/3), stąd κ = εs/(d − x) + εcs/z.
  - Ugięcie to f = 5/48·L²·κ, a skurcz przeliczyłem z 1/8 na 5/48 współczynnikiem 1,2.

Żadnej postaci wzoru nie dopasowywałem do danych, bo ich nie widziałem.

## 3. Kiedy wzory mogą być złe

1. **cotθ:** jeśli dokładny program przyjmuje cotθ ≤ 2,5, to ścinanie przy małym zbrojeniu poprzecznym jest zaniżone do około 20%. Ten sam efekt dotyczy skręcania przy małym a_sw1.
2. **Duże zbrojenie górne:** pomijam stal ściskaną w zginaniu, więc przy x > x_lim i dużym as_gora M_Rd jest zaniżony. W SGU stal górna zmniejsza też ugięcie i rysę, więc tam wyniki są zawyżone.
3. **Beton powyżej C50:** brak redukcji λ i η w zginaniu. Wzór 0,3·fck^(2/3) zawyża fctm (przy C90 o około 19%), co zaniża w_k i f. To jest strona niebezpieczna.
4. **Pełzanie i skurcz:** przyjmuję stałe φ = 2,5 i εcs = 0,45‰. Jeśli program liczy je z RH, h0 i t0 (np. element zewnętrzny, bardzo grube przekroje, wczesne obciążenie), ugięcie może odbiegać o ±30%.
5. **M_qp blisko Mcr albo belki niezarysowane:** Ig pomija stal, a Mcr liczę z przekroju brutto. Ugięcie jest wtedy zawyżone, a o samym zarysowaniu decyduje ostry próg, więc możliwy jest skok w_k między 0 a wartością dodatnią.
6. **Rozstaw prętów > 5(c + φ/2):** brak wzoru sr = 1,3(h − x), więc rysa jest zaniżona. Rysę zawyżają z kolei: pominięcie członu αe·ρeff i obliczanie σs z αe długotrwałym.
7. **Nietypowe d/h:** skurcz w fazie I liczę z d − h/2 ≈ 0,45d. Przy d > h albo d ≪ h geometria nie ma sensu, a wynik jest tylko ograniczony do nieujemnego.
8. **Skręcanie w małych przekrojach albo przy dużej otulinie:** gdy tef zbliża się do b/2, nośność gwałtownie spada do 0. Program może przyjmować inne tef (np. bez dolnej granicy od otuliny).
9. **Skręcanie i pręty podłużne:** liczę całe as_dol + as_gora jako rozłożone po obwodzie uk. Jeśli program bierze tylko pręty narożne albo inny obwód, wynik się zmieni.
10. **Bardzo małe zbrojenie podłużne (As < As,min):** zginanie nie sprawdza minimum, a rysa i ugięcie mogą być nierealistycznie duże.