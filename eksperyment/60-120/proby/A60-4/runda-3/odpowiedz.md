## 1. Kod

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
  if (s2 > fy) { s2 = fy; x = Math.max((As - A2) * fy / k, 0); }
  const y1 = Math.max(k * x * (d - 0.416 * x) + A2 * s2 * (d - a), 0) / 1e6;
  // y2: ścinanie ze strzemionami, cot(theta) w zakresie 1..2, ograniczenie VRd,max
  const V1 = b.x8 * d * 3.913e-4;
  const K = B * d * Math.max(1 - fck / 250, 0) * fck * 3.857e-4;
  const m = Math.min(V1, K / 2);
  const y2 = Math.min(2 * V1, Math.sqrt(Math.max(m * (K - m), 0)));
  // y3: skręcanie, strzemiona i zbrojenie podłużne, tef = max(A/u, 2a)
  const t = Math.max(B * h / (2 * (B + h)), 2 * a);
  const u1 = Math.max(B - t, 0), u2 = Math.max(h - t, 0);
  const aw = b.x8 / b.x9 / 1000;
  const g = As / Math.max(u1 + u2, 1);
  const y3 = u1 * u2 * Math.min(2 * aw, Math.sqrt(aw * g), g) * 1.2297e-3 / Math.sqrt(b.x9);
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

Sprawdziłem ręcznie wiersz 1 dla y1. Wzór daje około 229,2, a w tabeli jest 230. Zgodność jest dobra, a wynik leży lekko po stronie bezpiecznej.

## 2. Pochodzenie wzorów

- **y1:** postać pochodzi z wiedzy ogólnej o Eurokodzie 2 (EN 1992-1-1). Użyłem bloku naprężeń parabola-prostokąt (0,8095·0,85·fck/1,5 oraz ramię 0,416x), fyd = 500/1,15 i εcu = 3,5‰. Stal ściskana jest liczona sprężyście aż do uplastycznienia. Stałe dopasowałem do danych.
- **y2:** to EC2 §6.2.3, czyli nośność strzemion (Asw/s)·z·fywd·cotθ przy z = 0,9d. Kąt cotθ jest ograniczony do przedziału 1..2, a górną granicą jest VRd,max z ν = 1 − fck/250. Postać pochodzi z normy, współczynniki z danych.
- **y3:** to EC2 §6.3.2 dla skręcania w przekroju cienkościennym zastępczym, z tef = max(A/u, 2a). Wynik jest minimum z nośności strzemion i zbrojenia podłużnego. Postać jest normowa, ale kombinacja z pierwiastkiem i stała zostały dopasowane do danych, więc to najmniej pewny wzór.
- **y4:** to EC2 §7.3.4, czyli wk = sr,max·(εsm − εcm), gdzie sr,max = 3,4c + 0,425k1k2φ/ρp,eff. Do tego dochodzi warunek zarysowania Mcr = fctm·W i ograniczenie εsm − εcm ≥ 0,6σs/Es. Postać jest z normy, współczynniki dopasowane do danych.
- **y5:** to ugięcie sprężyste ∝ M·L²/(E·I). Dla przekroju bez rys użyłem pełnego I, dla zarysowanego I fazy II z Ecm wg EC2. Postać pochodzi z wiedzy ogólnej, stała dopasowana do danych.

## 3. Kiedy wzory mogą być złe

- **Bardzo duże stopnie zbrojenia (y1):** strefa ściskana może sięgnąć poza x/d ≈ 0,45 albo zbrojenie rozciągane przestaje się uplastyczniać. Wzór tego nie sprawdza, więc może przeszacować nośność, co jest stroną niebezpieczną.
- **Beton powyżej C50 (y1, y2, y3):** zmieniają się parametry bloku naprężeń (λ, η, εcu) oraz wzór na fctm. Wzory tego nie uwzględniają.
- **Bardzo małe albo bardzo duże zbrojenie strzemionami (y2):** nie ma minimum VRd,c dla elementu bez zbrojenia na ścinanie. Przy znikomym x8 wynik może być zaniżony.
- **Skręcanie (y3):** dotyczy to przekrojów wąskich, w których 2a ≥ B/2 (wtedy u1 → 0), lub wydłużonych (h/B > 3). Liczba cięć x9 inna niż 2 lub 4 też jest ryzykowna, bo zależność od x9 została tylko dopasowana.
- **Granica zarysowania (y4, y5):** przy momencie bliskim Mcr wynik skacze między 0 a wartością dla rys. Błędne przypisanie reżimu daje duże |q−1|. Pominięte jest też usztywnienie przez beton między rysami, co może dawać ugięcie zbyt duże lub zbyt małe.
- **Duży otulenie lub rozstaw prętów (y4):** gdy rozstaw przekracza 5(c+φ/2), EC2 przechodzi na sr,max = 1,3(h−x). Wzór tego nie robi.
- **Pełzanie, skurcz, obciążenie długotrwałe (y5):** nie są uwzględnione, jeśli program je liczył.
- **Wartości poza zakresem danych:** dotyczy to np. B < 200, h > 800, rozpiętości x14 > 15 m oraz bardzo małych As. Stałe dopasowane w tym zakresie mogą się wtedy rozjechać.