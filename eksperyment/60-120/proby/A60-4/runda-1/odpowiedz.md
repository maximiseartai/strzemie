1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, fck = b.x5, As = b.x6, A2 = b.x7;
  const fy = 434.78;
  // y1: nośność na zginanie, przekrój podwójnie zbrojony, parabola-prostokąt
  const k = 0.53967 * B * fck;
  const w = 700 * A2;
  const p = w - As * fy;
  let x = (Math.sqrt(p * p + 4 * k * w * a) - p) / (2 * k);
  let s2 = 700 * (x - a) / x;
  if (s2 > fy) { s2 = fy; x = (As - A2) * fy / k; }
  const y1 = Math.max(k * x * (d - 0.416 * x) + A2 * s2 * (d - a), 0) / 1e6;
  // y2: ścinanie, strzemiona, cot(theta) w zakresie 1..2, ograniczenie VRd,max
  const V1 = b.x8 * d * 3.913e-4;
  const K = B * d * Math.max(1 - fck / 250, 0) * fck * 3.857e-4;
  const m = Math.min(V1, K / 2);
  const y2 = Math.min(2 * V1, Math.sqrt(m * (K - m)));
  // y3: skręcanie (strzemiona i zbrojenie podłużne), tef = max(A/u, 2a)
  const t = Math.max(B * h / (2 * (B + h)), 2 * a);
  const u1 = B - t, u2 = h - t;
  const aw = b.x8 / b.x9 / 1000;
  const g = As / (u1 + u2);
  const y3 = Math.max(u1 * u2 * Math.min(2 * aw, Math.sqrt(aw * g), g), 0) * 1.2297e-3 / Math.sqrt(b.x9);
  // y4: szerokość rys wk, y5: ugięcie (x15 = moment eksploatacyjny)
  const E2 = 5513 * (fck + 8) ** 0.3;
  const n = 1e5 / E2;
  const fct = 0.3 * fck ** 0.6667;
  const r = n * As / (B * d);
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const zz = d - xc / 3;
  const M = b.x15 * 1e6;
  const ip = 2.5 * B * a / As;
  const az = As * zz;
  const ss = M / az;
  const es = Math.max(ss - 0.4 * fct * (ip + n), 0.6 * ss) * 5e-6;
  const cr = M * 5 > fct * B * h * h;
  const y4 = cr ? (3.4 * (b.x13 + b.x11) + 0.17 * b.x10 * ip) * es : 0;
  const y5 = M * b.x14 * b.x14 / (cr ? 1.2e6 * az * (d - xc) : E2 * B * h ** 3);
  return { y1, y2, y3, y4, y5 };
}
```

2. Pochodzenie wzorów

- **y1:** Postać pochodzi z wiedzy ogólnej. Jest to nośność na zginanie przekroju żelbetowego podwójnie zbrojonego według Eurokodu 2 (EN 1992-1-1): blok naprężeń parabola-prostokąt (0,8095·0,85/1,5 i ramię 0,416x), fyd = 500/1,15, a naprężenie w zbrojeniu ściskanym jest ograniczone odkształceniem 3,5‰. Wzór sprawdziłem na wierszach, np. w wierszu 1 wychodzi 229,6 przy wartości 230.
- **y2:** Postać pochodzi z EN 1992-1-1, p. 6.2.3. VRd,s = Asw/s·z·fywd·cotθ, przy cotθ ograniczonym do zakresu 1..2 i ograniczeniu przez VRd,max z ν = 0,6(1 − fck/250). Stałe dopasowałem do danych.
- **y3:** Postać pochodzi z EN 1992-1-1, p. 6.3.2. Nośność na skręcanie to minimum z zakresu strzemion i zakresu zbrojenia podłużnego, z grubością ścianki tef = max(A/u, 2a) oraz Ak = (b − t)(h − t). Współczynnik skalujący i wpływ x9 dopasowałem do danych.
- **y4:** Postać pochodzi z EN 1992-1-1, p. 7.3.4. wk = sr,max·(εsm − εcm), sr,max = 3,4c + 0,425·k1·φ/ρp,eff oraz przekrój zarysowany (sprężysty, n = Es/Ecm). Gdy moment rysujący nie zostaje przekroczony, wynik wynosi 0, co potwierdzają dane.
- **y5:** Postać pochodzi z wiedzy ogólnej. Ugięcie liczone jest jako M·L²/(c·EI), przy czym sztywność jest sprężysta dla przekroju niezarysowanego, a dla zarysowanego wynika z ramienia sił wewnętrznych i strefy ściskanej. Współczynniki dopasowałem do danych.

3. Przypadki, w których wzór może być zły

- Bardzo duże fck (powyżej 50 MPa, a zwłaszcza blisko 250 MPa): EC2 zmienia wtedy parametry bloku naprężeń (λ, η, εcu), czego wzór nie uwzględnia. Dla fck ≥ 250 ν spada do 0, więc y2 = 0.
- Przekroje bardzo silnie zbrojone, w których stal rozciągana nie osiąga granicy plastyczności: y1 będzie wtedy zawyżone, czyli po stronie niebezpiecznej.
- Przekroje z A2 > As albo z bardzo małym As: przybliżenie zbrojenia ściskanego może być niedokładne.
- Bardzo małe przekroje, w których 2a ≥ b lub 2a ≥ h: y3 jest wtedy obcinane do 0, a dla u1 + u2 ≤ 0 wynik może być niefizyczny.
- Bardzo małe x15, blisko momentu rysującego: przejście między reżimami jest skokowe, więc y4 i y5 mogą zmienić się nieciągle. W tym obszarze błąd jest największy, a ryzyko dotyczy strony q < 1.
- Duże rozstawy prętów (x10, x11 poza zakresem danych): EC2 przewiduje wtedy inny wzór na sr,max, dla s > 5(c + φ/2), którego wzór nie zawiera.
- Bardzo długie elementy (duże x14): ugięcie zależy od L², a wzór nie uwzględnia pełzania ani współczynnika rozkładu ζ między stanami.