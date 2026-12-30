1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d2 = b.x4, f = b.x5, As = b.x6, A2 = b.x7, w = b.x8, p = b.x10, M = b.x15;
  const K = 4.3478e-4;
  const d = Math.min(b.x3, h);
  const bh = B * h, Bd = B * d, hd = h - d;
  // y1: MRd [kNm]; siły w MN, długości w mm; stal x7 sprężysta lub uplastyczniona
  const C = 5.786e-7 * B * f;
  const Fs = As * K;
  const A2E = A2 * 7e-4;
  const k = (A2E - Fs) / 2;
  const Xe = Math.sqrt(k * k + C * A2E * d2) - k;
  const Xp = Math.max(Xe, Fs - A2 * K);
  const xm = Math.min(Xp / C, 0.617 * d);
  const y1 = Math.max(C * xm * (d - 0.416 * xm) + (Fs - Xp) * (d - d2), 0);
  // y2: VRd,s ograniczone przez VRd,max (zmienny kąt krzyżulców)
  const ws = w * d * 3.913e-4;
  const vm = Bd * f * (250 - f) * 1.5428e-6;
  const m = Math.min(ws, vm / 2);
  const y2 = Math.min(2 * ws, Math.sqrt(m * (vm - m)));
  // y3: nośność na skręcanie (przekrój zastępczy cienkościenny)
  const q = bh / (B + h);
  const t = Math.min(2 * Math.max(d2, hd, q / 4), q);
  const bk = B - t, hk = h - t;
  const a = w / (1e3 * b.x9);
  const l = Math.min(As, A2) / (bk + hk);
  const y3 = 2 * K * bk * hk * Math.min(2 * a, Math.sqrt(a * l), l);
  // y4: szerokość rys [mm]
  const aL = 54.42 / (f + 8) ** 0.3;
  const ft = f ** 0.6667;
  const n = aL * As / Bd;
  const x = d * (Math.sqrt(n * (n + 2)) - n);
  const hx = h - x;
  const s1 = M / (As * (d - x / 3));
  const v = B / As;
  const r3 = v * Math.min(7.5 * hd, hx);
  const eps = Math.max(s1 - 4e-8 * ft * (r3 + aL), 0.6 * s1);
  const c = b.x13 + b.x11;
  const R = 5.3e-8 * ft * bh * h / M;
  // y5: ugięcie [mm]; g = krzywizna zastępcza
  let y4 = 0, g = 6.523e-6 * aL / (R * h);
  if (R < 1) {
    let sr = 17 * c + 0.28335 * p * r3;
    if (v * p * p > 5.68 * c) sr = 6.5 * hx;
    y4 = sr * eps;
    g = s1 / (d - x);
  }
  const y5 = b.x14 ** 2 * g / (1.5384 + 0.4616 * A2 / As);
  return { y1, y2, y3, y4, y5 };
}
```

2. Skąd wzięła się postać wzorów

- **y1 (nośność na zginanie):** wzór pochodzi z wiedzy ogólnej o Eurokodzie 2 (EN 1992-1-1, 3.1.7 i 6.1). To blok naprężeń parabola–prostokąt (współczynniki 0,81 i 0,416) i fyd = 500/1,15. Strefa ściskana jest ograniczona do ξ_lim ≈ 0,617. Zbrojenie ściskane x7 może pracować sprężyście albo plastycznie. Stałe dopasowałem do danych.
- **y2 (ścinanie):** EN 1992-1-1, 6.2.3, metoda zmiennego nachylenia krzyżulców (cotθ od 1 do 2). VRd,s = Asw/s·z·fywd·cotθ jest ograniczone przez VRd,max, gdzie ν = 0,6(1 − fck/250). Postać „sqrt(m(vm − m))” to analityczne optimum kąta θ.
- **y3 (skręcanie):** EN 1992-1-1, 6.3.2, zastępczy przekrój cienkościenny. Ścianka ma grubość t = A/u, ograniczoną od dołu otuliną. Nośność to minimum z warunku strzemion, warunku zbrojenia podłużnego i wariantu z optymalnym kątem (średnia geometryczna). Progi dobrałem do danych.
- **y4 (rysy):** EN 1992-1-1, 7.3.4. wk = sr,max·(εsm − εcm), gdzie sr,max = 3,4c + 0,425·k1k2·φ/ρeff albo 1,3(h − x) przy dużym rozstawie prętów. Przekrój zarysowany liczę sprężyście, a fct,eff = 0,3·fck^(2/3). Gdy moment jest mniejszy od momentu rysującego, y4 = 0. Ten próg (R < 1) wynika z danych, w których y4 = 0.
- **y5 (ugięcie):** wiedza ogólna, czyli ugięcie z krzywizny jako y5 ∝ L²·κ. Krzywizna pochodzi z przekroju zarysowanego (σs/Es/(d − x)) albo niezarysowanego. Współczynnik przy As2/As1 oraz stałe dopasowałem do danych, bez konkretnego źródła.

3. Przypadki, w których wzór może być zły

- **Wartości poza zakresem danych:** fck > 50 MPa (inne parametry bloku naprężeń i ν) oraz fck ≥ 250, gdzie ν staje się ujemne i y2 traci sens fizyczny.
- **Wysokość użyteczna:** d (x3) bliskie h albo d2 (x4) ≥ d. Wtedy zbrojenie ściskane pracuje po złej stronie i y1 jest obcinane do 0.
- **Bardzo duży stopień zbrojenia:** ξ dochodzi do granicy 0,617. Zbrojenie jest wtedy przezbrojone, a nośność stała, co może zaniżać lub zawyżać y1.
- **Skrajne proporcje przekroju:** bardzo smukłe lub bardzo płaskie przekroje zmieniają grubość ścianki t w y3 oraz wybór wzoru na rozstaw rys w y4.
- **Okolice momentu rysującego (R ≈ 1):** skok między y4 = 0 a y4 > 0 jest ostry. Błąd progu daje tam karę po stronie niebezpiecznej, a ugięcie y5 zmienia się skokowo.
- **Bardzo małe obciążenie M:** krzywizna niezarysowana jest tylko przybliżona, a y5 może być zaniżone. To strona niebezpieczna.
- **Rozstaw prętów:** liczba lub średnica prętów (x10, x11) bardzo różna od danych może zmienić gałąź sr,max.
- **Wpływ x12:** zakładam, że x12 nie wpływa na wyniki. Jeśli wpływa poza badanym zakresem, wszystkie wzory mogą dawać błąd systematyczny.