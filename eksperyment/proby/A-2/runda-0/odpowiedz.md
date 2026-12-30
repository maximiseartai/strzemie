```javascript
export function oblicz(b) {
  const B = b.x1, H = b.x2, D = b.x3, a = b.x4, fck = b.x5, As = b.x6, As2 = b.x7;
  const Sw = b.x8 / 1000, c = b.x13 + b.x11, L = b.x14, M = b.x15 * 1e6;
  const fy = 500 / 1.15, fcd = fck / 1.5, Es = 2e5, e3 = 0.3;
  // y1: nośność na zginanie, przekrój podwójnie zbrojony
  const Fs = As * fy, ac = 0.81 * B * fcd, k2 = 700 * As2, p = k2 - Fs;
  let x = (Math.sqrt(p * p + 4 * ac * k2 * a) - p) / (2 * ac);
  let s2 = 700 * (x - a) / x;
  if (s2 > fy) { s2 = fy; x = Math.max((Fs - As2 * fy) / ac, 0); }
  const y1 = Math.max((ac * x * (D - 0.416 * x) + As2 * s2 * (D - a)) / 1e6, 0);
  // y2: ścinanie, strzemiona, cot(theta) w przedziale 1..2, krzyżulec betonowy
  const z = 0.9 * D, nu = 0.6 * Math.max(1 - fck / 250, 0.1), fc2 = fck / 1.4;
  const A = Sw * z * fy, nC = nu * B * z * fc2;
  const ct = Math.min(2, Math.sqrt(Math.max(nC / A - 1, 1)));
  const y2 = Math.min(A * ct, nC * ct / (1 + ct * ct)) / 1000;
  // y3: skręcanie
  const bk = Math.max(B - 2 * a, 1), hk = Math.max(H - 2 * a, 1), Ak = bk * hk;
  const S = Sw / b.x9, Ls = (As + As2) / (2 * (bk + hk));
  const Ts = 2 * Ak * fy * Math.min(2 * S, 0.85 * Math.sqrt(S * Ls));
  const y3 = Math.min(Ts, nu * fc2 * Ak * 40) / 1e6;
  // przekrój zarysowany (SGU)
  const Ec = 22 * 1000 * Math.pow((fck + 8) / 10, e3), ae = Es / Ec;
  const ar = ae * As / (B * D), xc = (Math.sqrt(ar * ar + 2 * ar) - ar) * D;
  const ss = M / (As * (D - xc / 3));
  const fct = e3 * Math.pow(fck, 2 / 3), W = B * H * H / 6, Mcr = fct * W;
  // y4: szerokość rys
  const hc = Math.min(2.5 * (H - D), (H - xc) / 3, H / 2), re = As / (B * hc);
  const eps = Math.max(ss - 0.4 * fct / re * (1 + ae * re), 0.6 * ss) / Es;
  const y4 = M > 1.05 * Mcr ? (3.4 * c + 0.17 * b.x10 / re) * eps : 0;
  // y5: ugięcie
  const Icr = B * xc * xc * xc / 3 + ae * As * (D - xc) * (D - xc), Ig = W * H / 2;
  const r = Mcr / M, ze = M > Mcr ? 1 - 0.5 * r * r : 0;
  const y5 = M * L * L / (6 * Ec) * (ze / Icr + (1 - ze) / Ig);
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}
```

**Skąd postać wzorów**

- **y1:** Postać pochodzi z wiedzy ogólnej o Eurokodzie 2 (PN-EN 1992-1-1). To nośność na zginanie przekroju podwójnie zbrojonego z blokiem parabola-prostokąt (0,81·x; 0,416·x) i zgodnością odkształceń dla zbrojenia ściskanego x7 na głębokości x4. Przyjąłem fyd = 500/1,15 i fcd = fck/1,5, a dane pasują z dokładnością około 0,5% (wiersze 1, 2, 3, 12, 13).
- **y2:** Postać to VRd,s = (Asw/s)·0,9d·fywd·cotθ z EC2, gdzie x8 = Asw/s w mm²/m, z ograniczeniem cotθ ≤ 2. Wiersz 1 zgadza się dokładnie. Ograniczenie krzyżulcem betonowym dopasowałem do danych: wyszło ν·fck/1,4, z cotθ dobranym z równości VRd,s = VRd,max.
- **y3:** Wzór na skręcanie z EC2, Tstrzemion = 2·Ak·(Asw1/s)·fyd·cotθ przy Ak = (b−2a)(h−2a), zgadza się dokładnie dla wierszy z małym zbrojeniem poprzecznym. Ograniczenia od zbrojenia podłużnego i od betonu (współczynnik 0,85 i grubość 40 mm) są przybliżeniem dopasowanym do kilku wierszy.
- **y4:** Postać to szerokość rys wk = sr,max·(εsm−εcm) według EC2 7.3.4, z kt = 0,4, c = x13 + x11 i hc,ef z 7.3.2. Wynik jest zerowany, gdy M = x15 < Mcr. Wiersz 1 zgadza się z dokładnością około 1,5%.
- **y5:** Postać to ugięcie belki swobodnie podpartej obciążonej równomiernie, z interpolacją ζ = 1 − 0,5(Mcr/M)² z EC2 7.4.3. Mnożnik około 1,6 względem ugięcia krótkotrwałego dobrałem z danych (efekt pełzania/skurczu) i nie jest on dokładny.

**Gdzie wzór może być zły**

- **y3:**
  - Odtworzenie jest tylko częściowe, szczególnie gdy decyduje zbrojenie podłużne albo krzyżulec betonowy (przekroje małe, wysokie fck, gęste strzemiona).
  - Błąd może sięgać kilkunastu–kilkudziesięciu procent.
- **y5:**
  - Mnożnik jest empiryczny i wyraźnie zależy od czynników, których nie uchwyciłem, prawdopodobnie zbrojenia ściskanego, skurczu i fck.
  - Błąd może dochodzić do około ±40%, zwłaszcza blisko Mcr.
- **y4 w pobliżu progu zarysowania (M ≈ Mcr):**
  - Program prawdopodobnie liczy Mcr z przekroju sprowadzonego, więc wynik zero albo niezerowy może być odwrotny w wąskim pasie około ±5%.
- **y1 w przekrojach przezbrojonych:**
  - Przy bardzo dużym As (x/d > 0,6) założyłem uplastycznienie stali, tak jak wydaje się robić program, ale nie mam pewności poza zakresem danych.
- **Wysokie fck > 50 MPa:**
  - Nie zmieniam εcu, λ ani wzoru na fctm, co może zawyżać wyniki.
- **Nietypowe wymiary:**
  - Gdy b lub h jest bliskie 2·x4, Ak jest bliskie zeru.
  - Przy bardzo małym As przekrój może być niezarysowany przy dużym M.
  - Strzemiona bardzo rzadkie albo bardzo gęste: cotθ jest wtedy przycinany do granic 1–2.