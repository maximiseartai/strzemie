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

Kontrola ręczna na wierszu 1 (250×500, fck = 35):
- y1: x ≈ 62,8 mm, σs2 ≈ 198 MPa, wynik ≈ 229,5 przy prawdziwej wartości 230.
- y2: cotθ = 2, wynik 223,7 przy prawdziwej wartości 223,74.
- y3: wynik 35,83 przy prawdziwej wartości 35,841.

## 2. Pochodzenie wzorów

- **y1:** Postać wzięłam z wiedzy ogólnej o Eurokodzie 2 (PN-EN 1992-1-1). Jest to blok naprężeń parabola–prostokąt (współczynniki 0,81 i 0,416), fyd = 500/1,15 oraz zbrojenie ściskane, które może nie osiągnąć granicy plastyczności (warunek zgodności odkształceń εcu = 3,5‰). Współczynniki dopasowałam do danych.
- **y2:** Wzór pochodzi z EC2 §6.2.3. Nośność strzemion VRd,s = (Asw/s)·z·fywd·cotθ, przy czym cotθ ograniczono do przedziału 1…2. Górną granicę stanowi krzyżulec betonowy VRd,max z ν = 0,6(1 − fck/250). Wartość fck/1,4 jako ściskanie krzyżulca dobrałam na podstawie danych.
- **y3:** Postać przyjęłam z EC2 §6.3 (model rury cienkościennej: Ak, strzemiona i zbrojenie podłużne). Kombinację min(2S; 0,85·√(S·Ls)) oraz ograniczenie betonem znalazłam w danych.
- **y4:** Wzór oparłam na EC2 §7.3.4: sr,max = 3,4c + 0,425·k1·φ/ρeff (tu 0,17·φ/ρeff), εsm − εcm z kt = 0,4 i dolną granicą 0,6σs/Es. Zerowa wartość pojawia się poniżej momentu rysującego, a próg 1,05·Mcr odczytałam z danych.
- **y5:** Wzór wynika z EC2 §7.4.3: interpolacja ζ = 1 − 0,5(Mcr/M)² między przekrojem zarysowanym a niezarysowanym. Ec przyjęłam według tablicy 3.1, a stałą 1/6 dla schematu i obciążenia dopasowałam do danych.

## 3. Przypadki, w których wzór może być zły

- **Bardzo duże fck (> 50 MPa):** EC2 zmienia wtedy λ, η, εcu i fctm, a wzór tego nie uwzględnia. Dotyczy to y1, y4 i y5.
- **Bardzo duże zbrojenie rozciągane (x/d > 0,45…0,6):** stal nie uplastycznia się, a wzór dla y1 tego nie sprawdza i zawyża wynik (strona niebezpieczna).
- **Małe zbrojenie ściskane lub duże a:** możliwy jest skok między gałęziami σs2 przy y1.
- **Bardzo gęste strzemiona:** decyduje wtedy krzyżulec betonowy. Stała 1/1,4 pochodzi z dopasowania i może nie przenosić się poza zakres danych (y2, y3).
- **x9 inne niż 2 lub 4 oraz przekroje bardzo wąskie lub smukłe:** ścianka zastępcza 2a może być niewłaściwa (y3).
- **M bliskie Mcr:** progi 1,05 i ζ są czułe na zaokrąglenia. Dla y4 możliwe jest fałszywe zero albo wartość niezerowa tam, gdzie powinno być zero.
- **Bardzo małe otulenie (H − D) lub bardzo duże φ:** hc,eff jest wtedy ograniczone, a sr,max może wymagać innego wzoru (y4).
- **Bardzo długie elementy lub nietypowe L/H:** w y5 nie ma pełzania ani skurczu. Jeśli program je uwzględnia, wzór zaniża ugięcie.