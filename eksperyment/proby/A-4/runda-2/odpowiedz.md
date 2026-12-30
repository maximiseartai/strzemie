```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, fck = b.x5, As = b.x6, As2 = b.x7;
  const asw = b.x8, phi = b.x10, M = b.x15, L = b.x14;
  // y1: nosnosc na zginanie (prostokatny blok naprezen, fcd = fck/1.4, fyd = 500/1.15)
  const bf = B * fck;
  const t = Math.min(304.35 * As / bf, d / 3);
  const y1 = t * bf * (d - t) * 1.4286e-6;
  // y2: scinanie VRd = min(VRd,s ; VRd,max), cot(theta) w przedziale 1..2
  const fq = fck * Math.max(1 - 0.004 * fck, 0);
  const Sv = asw * d * 3.913e-4;
  const r = asw * 1.0145 / (B * fq);
  const w = Math.min(r, 0.5);
  const y2 = Sv * Math.min(2, Math.sqrt(w * (1 - w)) / r);
  // y3: skrecanie, min(strzemiona, podluzne), cot(theta) w przedziale 1..2
  const e = h - d;
  const A = B * h;
  const P = B + h;
  const tef = Math.max(A / (P + P), e + e, 2 * b.x4);
  const G = (B - tef) * (h - tef) * 8.6957e-7;
  const S = G * asw / b.x9;
  const Lt = G * 1000 * Math.min(As, As2) / (P - 2 * tef);
  const y3 = Math.max(0, Math.min(2 * S, Lt, Math.sqrt(Math.abs(S * Lt))));
  // przekroj zarysowany (alfa_e dlugotrwale), moment rysujacy
  const ae = 280.6 / Math.pow(fck, 0.77);
  const ne = ae * As / B;
  const x = Math.sqrt(ne * (ne + 2 * d)) - ne;
  const hx = h - x;
  const ss = M / (As * (d - x / 3));
  const fp = Math.pow(fck, 2 / 3);
  const Ah = A * h;
  const Mcr = fp * Ah * 5.349e-8;
  const cr = M > Mcr;
  // y4: szerokosc rys wk (EC2 7.3.4, rozstaw maks. 1.3(h-x) przy rzadkich pretach)
  const hc3 = Math.max(Math.min(7.5 * e, hx), 1);
  const rho3 = As / (B * hc3);
  const cs = b.x13 + b.x11;
  const sr = B / (2 * cs + phi) + 1.5 > 3.183 * As / (phi * phi)
    ? 6.65 * hx : 17 * cs + 0.2833 * phi / rho3;
  const eps = Math.max(ss - fp * (4e-8 / rho3 + 7.2e-7), 0.6 * ss);
  const y4 = cr ? Math.abs(sr * eps) : 0;
  // y5: ugiecie (interpolacja zeta, pelzanie, skurcz w krzywiznie II)
  const kI = ae * M * 5.521 / (Ah * h);
  const zt = cr ? 1 - 0.82 * (Mcr / M) ** 2 : 0;
  const kII = 0.6771 * ss / (d - x);
  const y5 = L * L * (kI + zt * (kII - kI));
  return { y1, y2, y3, y4, y5 };
}
```

**Skąd postać wzorów**
- **y1:** Postać pochodzi z wiedzy ogólnej (Eurokod 2, prostokątny blok naprężeń w przekroju pojedynczo zbrojonym), a współczynniki fcd = fck/1.4 i fyd = 500/1.15 oraz ograniczenie wysokości strefy ściskanej do około d/3 dopasowałem do danych.
- **y2:** Postać wzięta z EN 1992-1-1, p. 6.2.3: VRd = min(VRd,s; VRd,max) z doborem cot θ w przedziale 1–2 i współczynnikiem ν = 1 − fck/250, a stałe skalujące dopasowałem do danych.
- **y3:** Postać wzięta z EN 1992-1-1, p. 6.3.2 (cienkościenny przekrój zastępczy tef, nośność strzemion i zbrojenia podłużnego, średnia geometryczna przy swobodnym kącie θ), a definicję tef i stałe dopasowałem do danych.
- **y4:** Postać wzięta z EN 1992-1-1, p. 7.3.4 (sr,max, εsm − εcm z dolnym ograniczeniem 0.6σs/Es, przekrój zarysowany z αe dla obciążeń długotrwałych), a stałe dopasowałem do danych; dla M < Mcr przyjąłem zero, zgodnie z danymi.
- **y5:** Postać wzięta z EN 1992-1-1, p. 7.4.3 (interpolacja krzywizn I i II fazy współczynnikiem ζ = 1 − β(Mcr/M)², ugięcie proporcjonalne do L²), a współczynniki pełzania i skurczu oraz stałą ugięcia dopasowałem do danych.

**Gdzie wzór może zawieść**
- **Bardzo duże zbrojenie As:** przy dużym As/(B·d) ograniczenie t = d/3 jest przybliżeniem granicy x/d, więc y1 może być zawyżone.
- **Beton fck > 50 MPa (poza zakresem danych):** EC2 zmienia tam blok naprężeń, współczynnik ν i fctm, a wzór tego nie uwzględnia. Dla fck ≥ 250 wyrażenie ν spada do zera i y2 może dać nieskończoność albo NaN.
- **Bardzo mało strzemion przy dużym B:** VRd,c (nośność bez zbrojenia na ścinanie) nie jest modelowana, więc y2 może być zaniżone.
- **Przekroje bardzo smukłe lub bardzo krępe:** gdy tef zbliża się do B/2 lub h/2, wyrażenia (B − tef), (h − tef) i (P − 2tef) maleją do zera lub stają się ujemne. y3 może wtedy spaść do 0 albo dać nieskończoność lub NaN.
- **Moment M tuż powyżej Mcr:** w y4 i y5 następuje skok. Zero albo pełna wartość zależy od dokładności Mcr, co daje duży błąd względny, a strona q < 1 jest niebezpieczna.
- **Granica przełącznika rozstawu rys (rzadkie lub gęste pręty):** wybór między 6.65(h − x) a wzorem 17c + kφ/ρ jest przybliżony, więc w pobliżu progu y4 może się mylić o kilkadziesiąt procent.
- **Bardzo duże otulenie x13 lub bardzo mała wysokość efektywna (h − d):** hc,eff i ρ są obcinane, więc wynik y4 jest niepewny.
- **Bardzo długie elementy (L/d ≫ 30) i bardzo małe M:** y5 zależy wtedy głównie od kI, czyli krzywizny w I fazie, a jej stała jest słabo wyznaczona z danych.