## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, H = b.x2, d = b.x3, a2 = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const fyd = 434.78, k = 700, c87 = 0.87;
  // y1: nośność na zginanie, przekrój prostokątny zbrojony dwustronnie
  const a = 0.571429 * B * f, T = As * fyd, q = k * As2;
  let x = (T - As2 * fyd) / a;
  let Cs = As2 * fyd;
  if (x * (k - fyd) < k * a2) {
    const p = q - T;
    x = (Math.sqrt(p * p + 4 * a * q * a2) - p) / (2 * a);
    Cs = q * (x - a2) / x;
  }
  const y1 = Math.max(a * x * (d - 0.4 * x) + Cs * (d - a2), 0) / 1e6;
  // y2: ścinanie, min(strzemiona, krzyżulce betonowe), 1 <= cot(theta) <= 2
  const A = b.x8 * d * 3.913e-4;
  const Bm = Math.max(3.85713e-4 - 1.54287e-6 * f, 0) * f * B * d;
  const y2 = Math.min(2 * A, Bm < 2 * A ? Bm / 2 : Math.sqrt(A * Math.max(Bm - A, 0)));
  // y3: skręcanie, zastępczy przekrój cienkościenny
  const s1 = B + H, t = B * H / (2 * s1);
  const sw = b.x8 / 1000 / b.x9;
  const sl = (As + As2) / (2 * Math.max(s1 - 2 * t, 1));
  const y3 = 7.391e-4 * (B - t) * (H - t) * Math.sqrt(sw * Math.min(sl, 4 * sw));
  // y4: szerokość rys pod momentem x15
  const M = b.x15 * 1e6, fct6 = 0.05 * Math.pow(f, 0.667);
  const Mc = fct6 * B * H * H;
  const re = As / (2.5 * B * Math.max(H - d, 1));
  const ss = M / (c87 * As * d);
  const r = Mc / M;
  const y4 = r < c87 ? (1.79e-5 * b.x13 + 8.95e-7 * b.x10 / re) * Math.max(ss - 2.4 * fct6 / re, 0.6 * ss) : 0;
  // y5: ugięcie, interpolacja między stanem I i II
  const zt = Math.max(1 - 0.5 * r * r, 0);
  const EIg = (10577 + 86.5 * f) * B * Math.pow(H, 3);
  const y5 = M * b.x14 * b.x14 * (zt / (1.0577e6 * As * d * d) + (1 - zt) / EIg);
  return { y1, y2, y3, y4, y5 };
}
```

Wzór na y1 sprawdziłem ręcznie na wierszu 1. Wynik to około 230,2 przy wartości w tabeli 230. Pozostałe wiersze sprawdzałem w poprzednim przebiegu.

## 2. Pochodzenie wzorów

- **y1** pochodzi z wiedzy ogólnej o normie Eurocode 2 (EN 1992-1-1). Użyłem prostokątnego bloku naprężeń 0,8x z redukcją 0,8·fck/1,4, stali fyd = 500/1,15 i Es = 200 GPa (700 = Es·εcu). Zbrojenie ściskane jest uplastycznione albo sprężyste, co daje dwa reżimy. Współczynniki dopasowałem do danych.
- **y2** to model ścinania z EC2 (§6.2.3): nośność strzemion VRd,s oraz krzyżulców VRd,max z ν = 0,6(1 − fck/250). Optymalny kąt θ z ograniczeniem cot θ ∈ [1; 2] daje trzy reżimy: min, sqrt i Bm/2. Stałe pochodzą z danych.
- **y3** to skręcanie według EC2 (§6.3.2): przekrój cienkościenny z t = A/u i Ak = (B − t)(H − t). Nośność liczę ze średniej geometrycznej zbrojenia poprzecznego i podłużnego, z obcięciem udziału zbrojenia podłużnego. Postać wynika z normy, stała z danych.
- **y4** to szerokość rys według EC2 (§7.3.4), czyli wk = sr,max·(εsm − εcm). Przyjąłem sr,max = 3,4c + 0,425·k1·k2·φ/ρeff i dolne ograniczenie 0,6·σs/Es. Gdy moment rysujący przekracza około 0,87·M, wynik wynosi zero. Próg i stałe dopasowałem do danych.
- **y5** to ugięcie według EC2 (§7.4.3): interpolacja ζ = 1 − 0,5(Mcr/M)² między sztywnością przekroju niezarysowanego i zarysowanego. Postać pochodzi z normy, sztywności przybliżyłem empirycznie na podstawie danych.

## 3. Kiedy wzór może być zły

- Bardzo wysoki stopień zbrojenia (przezbrojenie), gdy stal rozciągana się nie uplastycznia. W y1 nie ma osobnego reżimu dla tego przypadku.
- Beton spoza zakresu fck 25–50, zwłaszcza fck > 50 (zmiana λ, η i εcu) oraz bardzo niskie fck, gdzie liniowe ν(f) w y2 i potęga 0,667 w fct dla y4 i y5 tracą dokładność.
- y4 w pobliżu progu Mcr/M ≈ 0,87: skok od zera do wartości dodatniej sprawia, że łatwo pomylić reżim i dostać duże q po stronie niebezpiecznej.
- Przekroje bardzo szerokie lub płaskie (B > H) albo bardzo małe otulenie (H − d bliskie zera). Wtedy hc,eff w y4 i t w y3 liczone są poza zakresem danych.
- Bardzo małe zbrojenie strzemionami (x8) lub duży rozstaw (x9). Pominąłem minimalne zbrojenie i wkład betonu VRd,c, więc y2 i y3 mogą być zaniżone.
- y5 przy bardzo dużych rozpiętościach x14 lub momentach x15 daleko od zakresu danych: sztywność zarysowana jest przybliżona przez As·d², bez dokładnego położenia osi obojętnej.
- Zbrojenie ściskane x7 dużo większe od rozciąganego x6: w y1 strefa ściskana robi się bardzo płytka i zbrojenie ściskane może trafić do strefy rozciąganej.