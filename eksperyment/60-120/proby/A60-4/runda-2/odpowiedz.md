**1. Kod**

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, fck = b.x5, As = b.x6, A2 = b.x7;
  const fy = 434.78;
  // y1: nośność na zginanie, przekrój podwójnie zbrojony, blok naprężeń parabola-prostokąt
  const k = 0.53967 * B * fck;
  const w = 700 * A2;
  const p = w - As * fy;
  let x = (Math.sqrt(p * p + 4 * k * w * a) - p) / (2 * k);
  let s2 = 700 * (x - a) / x;
  if (s2 > fy) { s2 = fy; x = (As - A2) * fy / k; }
  const y1 = Math.max(k * x * (d - 0.416 * x) + A2 * s2 * (d - a), 0) / 1e6;
  // y2: ścinanie ze strzemionami, cot(theta) w zakresie 1..2, ograniczenie VRd,max
  const V1 = b.x8 * d * 3.913e-4;
  const K = B * d * Math.max(1 - fck / 250, 0) * fck * 3.857e-4;
  const m = Math.min(V1, K / 2);
  const y2 = Math.min(2 * V1, Math.sqrt(m * (K - m)));
  // y3: skręcanie, strzemiona i zbrojenie podłużne, tef = max(A/u, 2a)
  const t = Math.max(B * h / (2 * (B + h)), 2 * a);
  const u1 = B - t, u2 = h - t;
  const aw = b.x8 / b.x9 / 1000;
  const g = As / (u1 + u2);
  const y3 = Math.max(u1 * u2 * Math.min(2 * aw, Math.sqrt(aw * g), g), 0) * 1.2297e-3 / Math.sqrt(b.x9);
  // y4: szerokość rys wk; y5: ugięcie (x15 = moment eksploatacyjny)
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
  const es = Math.max(ss - 0.4 * fct * (ip + n), 0.6 * ss);
  const cr = M * 5 > fct * B * h * h;
  const y4 = cr ? (1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 * ip) * es : 0;
  const y5 = M * b.x14 * b.x14 / (cr ? 1.2e6 * az * (d - xc) : E2 * B * h ** 3);
  return { y1, y2, y3, y4, y5 };
}
```

**2. Skąd wzięła się postać wzorów**

- **y1:** Wzór pochodzi z Eurokodu 2 (EN 1992-1-1). To równowaga sił w przekroju podwójnie zbrojonym z blokiem parabola-prostokąt (0,8095·0,85/1,5 ≈ 0,54; ramię 0,416x), z fyd = 500/1,15 i sprawdzeniem uplastycznienia zbrojenia ściskanego. Stałe dopasowałem do danych.
- **y2:** Wzór pochodzi z EC2 pkt 6.2.3. VRd,s = Asw/s·z·fywd·cotθ jest ograniczone przez VRd,max, a cotθ mieści się w przedziale 1–2. Wynik przestaje rosnąć na granicy VRd,max, co widać też w danych.
- **y3:** Wzór pochodzi z EC2 pkt 6.3 (przekrój cienkościenny zastępczy, tef = A/u, nie mniej niż 2a). Nośność to minimum z części strzemionowej i podłużnej. Współczynnik przy √x9 dopasowałem do danych.
- **y4:** Wzór pochodzi z EC2 pkt 7.3.4: wk = sr,max·(εsm − εcm), gdzie sr,max = 3,4c + 0,425·k1·φ/ρeff. Wynik jest 0, gdy przekrój nie jest zarysowany (M < fct·W). Stałe przeskalowałem pod dane.
- **y5:** Wzór łączy wiedzę ogólną z EC2 pkt 7.4 i dopasowanie do danych. Ugięcie ma postać M·L²/(E·I), dla przekroju zarysowanego z momentem bezwładności po zarysowaniu (sprężysta oś obojętna xc), a dla niezarysowanego ze sztywnością brutto.

**3. Przypadki, w których wzór może być zły**

- **Bardzo wysokie fck (> 90 MPa):** EC2 zmienia wtedy parametry bloku naprężeń (n, εcu), a stałe 0,54 i 0,416 przestają pasować do y1.
- **Bardzo duże As przy małym B:** strefa ściskana staje się przezbrojona (x/d > 0,6), a może tam istnieć ograniczenie, którego nie modeluję.
- **Duże a w stosunku do B lub h:** u1 i u2 stają się bliskie zeru lub ujemne, więc y3 = 0, co może być za mało.
- **Moment bliski progowi zarysowania:** y4 i y5 przeskakują wtedy skokowo między reżimami. Brak interpolacji ζ z EC2 może dawać duże błędy y5 tuż nad progiem.
- **Przekrój niezarysowany:** y5 bywa zawyżone o około 15–20%, co jest stroną bezpieczną. Pełzanie i skurcz w y5 są ujęte tylko przez dopasowane stałe.
- **Nietypowe x9 (liczba cięć strzemion) i x10 (średnica pręta):** przy wartościach spoza zakresu danych skalowanie √x9 w y3 oraz udział φ/ρeff w y4 są ekstrapolacją.
- **Bardzo duży stosunek x14/h:** zakładam stałą dla belki swobodnie podpartej. Inny schemat podparcia, jeśli występuje w ukrytych danych, nie jest uwzględniony.