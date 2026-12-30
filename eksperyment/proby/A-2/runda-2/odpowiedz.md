## 1. Kod

```js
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

Sprawdzenie ręczne na wierszu 1 (B=250, D=455, fck=35):
- y1: wychodzi x ≈ 62,8 mm, σs2 ≈ 198 MPa, M ≈ 229,3 kNm. W danych jest 230.
- y2: cotθ = 2, wychodzi 223,8 kN. W danych jest 223,74.
- y3: wychodzi 35,83 kNm. W danych jest 35,841.

## 2. Skąd postać wzorów

- **y1**: wzór pochodzi z wiedzy ogólnej, konkretnie z Eurokodu 2 (PN-EN 1992-1-1). Zastosowałem prostokątno-paraboliczny blok naprężeń (0,81·fcd, ramię 0,416x) i zbrojenie ściskane x7 z warunkiem uplastycznienia. Wejścia rozpoznałem z danych: x1=b, x3=d, x4=a, x5=fck, x6=As1, x7=As2.
- **y2**: to model kratownicy ze zmiennym kątem θ z EC2 §6.2.3. VRd,s = Asw/s·z·fywd·cotθ, gdzie cotθ ≤ 2, z ograniczeniem krzyżulcem VRd,max. Współczynnik fck/1,4 zamiast fcd dopasowałem do danych.
- **y3**: to model rury cienkościennej z EC2 §6.3. Przyjąłem Ak = (b−2a)(h−2a) i minimum z udziału strzemion i zbrojenia podłużnego. Stałe 0,85 i 40 dobrałem empirycznie, z danych.
- **y4**: to wzór na szerokość rys z EC2 §7.3.4: sr,max = 3,4c + 0,425·k1·φ/ρeff oraz εsm − εcm z kt = 0,4. Wynik zeruje się, gdy M < Mcr. To właśnie reżim, w którym y4 = 0 w danych.
- **y5**: to ugięcie belki swobodnie podpartej z interpolacją ζ między stanem zarysowanym a niezarysowanym (EC2 §7.4.3). Ec liczę według tabeli 3.1. Współczynnik 1/6 zamiast 5/48 dopasowałem do danych, bo prawdopodobnie odpowiada innemu schematowi obciążenia lub uwzględnia pełzanie.

## 3. Kiedy wzór może być zły

- **fck > 50 MPa**: wzór stosuje parametry bloku naprężeń dla betonów zwykłych (λ, η, εcu), a zmieniają się one dla betonów wysokiej wytrzymałości. Zawyży wtedy y1, czyli błąd po stronie niebezpiecznej.
- **Bardzo duże As przy małym B (przezbrojenie)**: x/d staje się duże i stal rozciągana nie płynie, a kod tego nie sprawdza. To również zawyża y1.
- **Bardzo małe a lub gdy As2 dominuje**: wtedy x < a. Pierwiastek nadal działa, ale σs2 może wyjść ujemne, czyli zbrojenie x7 rozciągane. Wynik jest wtedy przybliżony.
- **Bardzo gęste strzemiona (y2)**: przejście na zniszczenie krzyżulca betonowego kalibrowałem na małej liczbie wierszy.
- **Bardzo mała grubość ścianki tef lub mała wartość Ak (y3)**: współczynniki 0,85 i 40 są empiryczne.
- **M bliskie Mcr (y4, y5)**: przejście 0/niezerowe jest nieciągłe, a próg 1,05·Mcr jest przybliżony. Błędna klasyfikacja daje dużą karę. y4 jest zaniżane po stronie niebezpiecznej, gdy model uzna przekrój za niezarysowany.
- **Bardzo duże H − D (y4)**: ograniczenie hc może działać inaczej niż w programie źródłowym.
- **Długie belki i duże L/H (y5)**: współczynnik 1/6 jest dopasowany, a nie wyprowadzony. Jeśli program uwzględnia pełzanie zależne od innych parametrów, błąd rośnie poza zakresem danych.
- **Wejścia x12 (prawdopodobnie rozstaw prętów) i x9 poza y3**: przyjąłem, że nie wpływają na wyniki. Jeśli program używa x12 we wzorze na rozstaw rys, y4 będzie odbiegać dla dużych x12.