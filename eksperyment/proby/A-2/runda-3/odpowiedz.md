1. Kod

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

2. Skąd postać wzorów

- **y1:** Wzór pochodzi z normy Eurokod 2 (EN 1992-1-1). To nośność przekroju prostokątnego zbrojonego podwójnie: prostokątny/paraboliczny blok naprężeń (0,81·b·fcd, ramię 0,416x) i sprawdzenie, czy uplastyczniło się zbrojenie ściskane. W wierszu 1 wynik to 229,5 przy prawdziwym 230.
- **y2:** Wzór pochodzi z EC2, pkt 6.2.3. Nośność strzemion VRd,s = Asw/s·z·fywd·cotθ ma cotθ ograniczone do 1..2 i górny limit krzyżulca betonowego VRd,max. W wierszu 1 wynik to 223,7 przy prawdziwym 223,74.
- **y3:** Wzór pochodzi z EC2, pkt 6.3 (rdzeń Ak, skręcanie przez strzemiona i podłużne zbrojenie), ale współczynniki dopasowałem z danych. Jest to najmniej pewna część.
- **y4:** Wzór pochodzi z EC2, pkt 7.3.4: wk = sr,max·(εsm−εcm), gdzie sr,max = 3,4c + 0,425·k1·φ/ρeff. Próg zerowy (brak rys poniżej Mcr) wynika z danych.
- **y5:** To interpolacja między przekrojem niezarysowanym i zarysowanym według EC2, pkt 7.4.3 (ζ = 1 − β(Mcr/M)²), ze współczynnikiem belki swobodnie podpartej. Stałą przy L² dopasowałem z danych.

3. Gdzie wzór może zawieść

- **y3:** Wzór jest przybliżony, więc przy nietypowym stosunku zbrojenia podłużnego do strzemion lub przy małym przekroju (b − 2a bliskie 0) błąd może być duży.
- **y4:** Wzór jest niepewny blisko progu M ≈ Mcr, gdzie skok między 0 a wartością dodatnią może dać duży błąd. To samo dotyczy bardzo dużych otulin oraz sytuacji, gdy hc wybiera inną gałąź minimum.
- **y5:** Przy M bliskim Mcr działa nieciągłość ζ. Wzór zakłada też obciążenie i sposób podparcia z próbki, więc przy bardzo długich lub smukłych belkach (poza zakresem danych) błąd może rosnąć.
- **y1:** Przy bardzo małym As lub bardzo dużym As2 mogą nie zgadzać się reżimy, na przykład zbrojenie ściskane w strefie rozciąganej. Wzór nie sprawdza też przezbrojenia (x/d > 0,45) ani nie ogranicza naprężenia w As.
- **Wysokie fck > 50 MPa:** Współczynniki bloku naprężeń i wzory fct oraz Ec zmieniają się w EC2, a kod tego nie uwzględnia.
- **y2:** Przy bardzo gęstych strzemionach decyduje krzyżulec. Dokładność zależy wtedy od założonego ν i fc2, które dopasowałem z danych.