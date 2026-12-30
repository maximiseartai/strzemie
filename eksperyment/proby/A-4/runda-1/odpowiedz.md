## 1. Kod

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
  const tef = 2 * Math.max(A / (4 * P), e, b.x4);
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
  // y4: szerokosc rys wk (EC2 7.3.4, z rozstawem > 5(c+phi/2))
  const hc3 = Math.max(Math.min(7.5 * e, hx), 1);
  const rho3 = As / (B * hc3);
  const cs = b.x13 + b.x11;
  const sr = B / (2 * cs + phi) + 1.5 > 3.183 * As / (phi * phi)
    ? 6.65 * hx : 17 * cs + 0.2833 * phi / rho3;
  const eps = Math.max(ss - fp * (4e-8 / rho3 + 7.2e-7), 0.6 * ss);
  const y4 = cr ? Math.abs(sr * eps) : 0;
  // y5: ugiecie (interpolacja zeta, pelzanie, skurcz wliczony w krzywizne II)
  const kI = ae * M * 5.521 / (Ah * h);
  const zt = cr ? 1 - 0.82 * (Mcr / M) ** 2 : 0;
  const kII = 0.6771 * ss / (d - x);
  const y5 = L * L * (kI + zt * (kII - kI));
  return { y1, y2, y3, y4, y5 };
}
```

Kod mieści się w limitach: około 117 działań, 24 różne stałe i mniej niż 60 linii.

## 2. Skąd postać wzorów

Dane opisują żelbetową belkę prostokątną według Eurokodu 2 (EN 1992-1-1).

- **y1 (nośność na zginanie, kNm):** Postać pochodzi z EC2: prostokątny blok naprężeń i równowaga sił. Ograniczenie x ≤ d/3 (miejsce, w którym nośność przestaje rosnąć) i współczynniki fcd = fck/1,4 oraz fyd = 500/1,15 dopasowałem do danych.
- **y2 (nośność na ścinanie, kN):** Postać pochodzi z EC2 §6.2.3: VRd = min(VRd,s; VRd,max) przy cotθ ograniczonym do przedziału 1…2, z ν = 0,6(1 − fck/250). Wartości stałych pochodzą z danych.
- **y3 (nośność na skręcanie, kNm):** Postać pochodzi z EC2 §6.3.2: przekrój cienkościenny zastępczy z grubością tef, minimum z nośności strzemion i zbrojenia podłużnego, przy cotθ w przedziale 1…2. Wybór tef i proporcje dobrałem do danych.
- **y4 (szerokość rys, mm):** Postać pochodzi z EC2 §7.3.4: wk = sr,max(εsm − εcm), z przełączeniem na sr = 1,3(h − x), gdy rozstaw prętów przekracza 5(c + φ/2). Wynik jest zerem poniżej momentu rysującego (reżim „bez rys”). Stałe dobrałem do danych.
- **y5 (ugięcie, mm):** Postać pochodzi z EC2 §7.4.3: interpolacja krzywizn stanu I i II współczynnikiem ζ = 1 − β(Mcr/M)², z efektywnym współczynnikiem αe uwzględniającym pełzanie. Ugięcie liczę jako k·L²·κ, a współczynniki i wykładnik przy fck dopasowałem do danych.

## 3. Przypadki, w których wzór może być zły

- **Belki silnie przezbrojone:** As tak duże, że x osiąga d/3. Rzeczywisty program może przyjmować inne ograniczenie (np. 0,45d lub εs < εyd), co daje zawyżenie y1 po stronie niebezpiecznej.
- **Bardzo wysokie fck (> 50 MPa):** EC2 zmienia wtedy blok naprężeń (λ, η) i wzór na fctm. Mogą się więc mylić y1, y4 i y5.
- **Bardzo małe zbrojenie poprzeczne:** Program może stosować minimum VRd,c (betonu bez strzemion), którego mój wzór nie ma. Daje to zaniżenie y2.
- **Skręcanie w przekrojach wąskich lub wysokich:** Przy tef bliskim B/2 pole Ak dąży do zera i y3 może się zerować albo skakać. Wynik y3 jest też wrażliwy na rolę x4 i x9, które zinterpretowałem tylko przybliżenie.
- **M blisko Mcr:** Przejście 0 → rysy w y4 i skok ζ w y5 są ostre. Mały błąd Mcr daje tu duży względny błąd, także po stronie niebezpiecznej (q < 1).
- **Bardzo duże rozstawy prętów lub mała liczba prętów:** Granica przełączenia sr przy 5(c + φ/2) jest przybliżona.
- **Rozpiętości i momenty poza zakresem danych:** Skurcz jest wliczony w krzywiznę II tylko przybliżenie, więc dla długich belek przy niskim obciążeniu y5 może być zaniżone.