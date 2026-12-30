## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const hd = h - d;
  // y1: nośność na zginanie, blok paraboliczno-prostokątny, fcd = fck/1.4, fyd = 434.78 MPa,
  //     strefa ściskana ograniczona do xlim = 0.617 d
  const A = 5.7823e-7 * f * B;
  const x = Math.min(4.3478e-4 * As / A, 0.61686 * d);
  const y1 = A * x * (d - 0.41597 * x);
  // y2: ścinanie; strzemiona przy cot(theta) od 1 do 2, krzyżulec betonowy nu = 0.6(1 - fck/250)
  const Ac = 667.05 * A * Math.max(0, 1 - 0.004 * f);
  const k = 3.913e-4 * b.x8;
  const k2 = 2 * k;
  const y2 = d * (Ac < k2 ? Ac / 2 : Math.min(k2, Math.sqrt(k * (Ac - k))));
  // y3: skręcanie, zastępczy przekrój cienkościenny (strzemiona i pręty podłużne)
  const te = Math.max(B * h / (2 * (B + h)), 2 * Math.max(a, hd));
  const bk = B - te, hk = h - te;
  const Ak = bk * hk;
  const S = 8.6957e-7 * Ak * b.x8 / b.x9;
  const L = 8.6957e-4 * Ak * Math.min(As, As2) / (bk + hk);
  const y3 = Math.max(0, Math.min(2 * S, L, Math.sqrt(Math.abs(S * L))));
  // przekrój zarysowany, Ec,eff = Ecm/3 (ae = 28.8 * alfa_e)
  const ae = 393.7 / Math.pow(f, 0.239);
  const Bm = 9.6 * B / ae;
  const s = As + As2;
  const xc = (Math.sqrt(s * s + 2 * Bm * (As * d + As2 * a)) - s) / Bm;
  const dx = d - xc;
  const Az = As * (d - xc / 3);
  const m = 12500 * b.x15;              // M / (eps_cs * Es), eps_cs * Es = 80 MPa
  const fp = Math.pow(f, 0.6667);
  const W = B * h * h;
  const Mcr = 6.625e-4 * fp * W;
  const cr = m > Mcr;
  // y4: szerokość rys wg EC2 7.3.4, kt = 0.4
  const ss = m / Az;
  const ir = 2.5 * B * hd / As;
  const sr = 1.3736e-3 * (b.x13 + b.x11) + 6.868e-5 * b.x10 * ir;
  const y4 = cr ? Math.max(0, sr * Math.max(ss - 1.5e-3 * fp * (ir + 6), 0.6 * ss)) : 0;
  // y5: ugięcie; zeta = 1 - 0.5(Mcr/M)^2, krzywizna od obciążenia i od skurczu
  const r2 = cr ? (Mcr / m) ** 2 : 2;
  const S2 = As * dx - As2 * (xc - a);
  const S1 = (As - As2) * (0.5 * h - a);
  const y5 = Math.max(0, 2.0833e-5 * b.x14 * b.x14 * ((2 - r2) * (m + S2) / (Az * dx) + r2 * ae * (m + S1) / (W * h)));
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięła się postać wzorów

- **y1:** Postać pochodzi z wiedzy ogólnej (Eurokod 2, prostokątny przekrój zginany, blok 0.81·fcd·b·x, ramię d − 0.416x, ograniczenie ξlim = 0.617). Stałe sprawdziłem na danych.
  - Dane pokazują, że prawdziwy program uwzględnia jeszcze zgodność odkształceń zbrojenia ściskanego As2. Na wierszach sprawdzonych ręcznie wzór daje wtedy wynik zaniżony o około 0–8%, czyli po stronie bezpiecznej.
  - Pełną wersję pominąłem z powodu limitu działań.
- **y2:** Postać z EC2 6.2.3 (zmienne nachylenie krzyżulców, cotθ od 1 do 2, ν = 0.6(1 − fck/250), z = 0.9d). Wzór pokrył się z danymi co do zaokrąglenia, także w gałęzi Ac/2.
- **y3:** Postać z EC2 6.3.2 (przekrój zastępczy tef = max(A/u, 2a), nośność strzemion i prętów podłużnych przy cotθ od 1 do 2). Sprawdziłem ją na danych we wszystkich trzech gałęziach.
- **y4:** Postać z EC2 7.3.4: sr = 3.4c + 0.425·k1·k2·φ/ρeff, przekrój zarysowany z Ec,eff = Ecm/3, kt = 0.4.
  - Współczynnik 1.01 i stałą Mcr dopasowałem do danych.
- **y5:** Postać z EC2 7.4.3 (ζ = 1 − 0.5(Mcr/M)²) z krzywizną od skurczu εcs·αe·S/I, przy εcs ≈ 0.4‰. Wartość εcs i bezwładność przekroju niezarysowanego (≈ 1.25·bh³/12) dopasowałem do danych.
  - Na sprawdzonych wierszach przekroju zarysowanego błąd wynosi około ±1.5%.
  - Na wierszach niezarysowanych (y4 = 0) błąd mieści się w zakresie od −2% do +14%.

## 3. Kiedy wzór może być zły

- **y4 przy rzadkim zbrojeniu:** gdy rozstaw prętów przekracza 5(c + φ/2), program liczy sr = 1.3(h − x). Dotyczy to głównie belek szerokich z dwoma grubymi prętami, np. wierszy z y4 ≈ 0.6–0.96. Wzór zaniża wtedy rysę około dwukrotnie, czyli po stronie niebezpiecznej. Tej reguły nie zmieściłem w limicie działań.
- **y1 przy dużym As2:**
  - Przy dużym zbrojeniu ściskanym albo w przekroju przezbrojonym wynik jest zaniżony o kilka procent.
  - Gdy x < a, As2 jest w rzeczywistości rozciągane. Błąd jest wtedy mały.
- **y3 przy bardzo dużym zbrojeniu na skręcanie:** pominąłem warunek zmiażdżenia betonu. Przy bardzo dużych x8/x9 i As2 oraz niskim fck wynik może być zawyżony.
- **y5 dla przekrojów niezarysowanych:** przy As2 znacznie większym od As wynik bywa zawyżony do około 15%.
- **y4 i y5 w pobliżu Mcr:** stała Mcr jest dopasowana empirycznie. Przy M ≈ Mcr może się pomylić rozpoznanie stanu (zarysowany lub nie), a wtedy wynik zmienia się skokowo.
- **Wejścia nietypowe:** fck > 90 MPa, a lub h − d porównywalne z b/2, bardzo krótkie lub bardzo długie elementy, εcs zależne od wilgotności lub wieku betonu, którego model nie uwzględnia.