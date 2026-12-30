```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, As2 = b.x7, M = b.x15;
  const f = 4.3478e-4, BD = B * d;
  // y1: zginanie, blok paraboliczno-prostokątny, zgodność odkształceń As2
  const a = 5.782e-7 * B * fck;
  const Fs = As * f;
  const p = 7e-4 * As2 - Fs;
  const S = Math.sqrt(p * p + 2.8e-3 * a * d2 * As2);
  const C2 = Math.min(f * As2, Fs + (p - S) / 2);
  const x = Math.min((Fs - C2) / a, 0.617 * d);
  const y1 = Math.max(0, a * x * (d - 0.416 * x) + C2 * (d - d2));
  // y2: ścinanie, zmienny kąt krzyżulca (cot 1..2)
  const A = b.x8 * d * 7.826e-4;
  const V = BD * fck * (3.857e-4 - 1.543e-6 * fck);
  const m = Math.min(A, V) / 2;
  const y2 = Math.min(A, Math.sqrt(m * (V - m)));
  // y3: skręcanie, przekrój cienkościenny zastępczy
  const Bh = B * h, hd = h - d;
  const t = Math.max(Bh / (B + h) / 2, 2 * hd);
  const bk = Math.max(B - t, 0), hk = Math.max(h - t, 0);
  const tl = Math.min(As, As2) / (bk + hk);
  const ts = b.x8 / b.x9 / 1000;
  const y3 = bk * hk * 8.6956e-4 * Math.min(tl, 2 * ts, Math.sqrt(tl * ts));
  // SGU: przekrój zarysowany, obciążenie długotrwałe
  const r = 40.93 * As / (BD * Math.pow(fck, 0.2387));
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const s = M / (As * (d - xc / 3));
  const g = Math.pow(fck, 0.6667);
  const gW = g * Bh * h;
  const q = gW / (M * 1.82e7);
  let y4 = 0;
  let y5 = Math.max(0, 1045 * (M / h + 3.98e-5 * (As - As2)) / gW);
  if (q < 1) {
    const rq = As / (B * Math.min(7.5 * hd, h - xc));
    const e = Math.max(s - 4.4e-8 * g / rq, 0.6 * s);
    y4 = Math.max(0, (17 * (b.x13 + b.x11) + 0.28333 * b.x10 / rq) * e);
    y5 = 0.3657 * s / (d - xc) * (2 - q * q) / (1 + 0.15 * As2 / As);
  }
  return { y1, y2, y3, y4, y5: y5 * b.x14 ** 2 };
}
```

**Skąd postać wzorów**

- **y1:** Wzór pochodzi z wiedzy ogólnej, a dokładnie z Eurokodu 2 (EN 1992-1-1), nośność na zginanie. Użyłem bloku paraboliczno-prostokątnego (współczynniki 0,81·0,85/1,5 i 0,416), fyd = 500/1,15 oraz zgodności odkształceń zbrojenia ściskanego (εcu = 3,5‰, Es = 200 GPa). Granica x ≤ 0,617d odpowiada uplastycznieniu stali rozciąganej. Stałe dopasowałem do danych.
- **y2:** Wzór pochodzi z EC2 §6.2.3: VRd,s z ograniczeniem przez VRd,max, przy cot θ dobieranym w zakresie 1…2, z ν = 0,6(1 − fck/250) i z = 0,9d. Reżim „przestaje rosnąć” to krzyżulec betonowy.
- **y3:** Wzór pochodzi z EC2 §6.3.2: zastępczy przekrój cienkościenny z grubością tef = A/u, lecz nie mniejszą niż 2·otulina. Nośność jest minimum z warunków strzemion, prętów podłużnych i ich średniej geometrycznej (dobór kąta). Postać sprawdziłem na danych.
- **y4:** Wzór pochodzi z EC2 §7.3.4 dla szerokości rys: sr,max = 3,4c + 0,425·k1·k2·φ/ρp,eff oraz εsm − εcm z kt = 0,4 i dolnym ograniczeniem 0,6σs/Es. Wartość 0 występuje, gdy przekrój nie jest zarysowany (M < Mcr). Stałe dopasowałem do danych.
- **y5:** Wzór pochodzi z wiedzy ogólnej (EC2 §7.4.3). Ugięcie liczę jako L² razy krzywiznę z interpolacją ζ = 1 − β(Mcr/M)² między stanem zarysowanym a niezarysowanym, z pełzaniem. Poprawki na As2 i część niezarysowaną są empiryczne, dopasowane do danych.

**Gdzie wzór może się mylić**

1. Bardzo małe lub bardzo duże zbrojenie (As, As2) poza zakresem danych. Granica 0,617d i przybliżenie stali ściskanej mogą wtedy zawyżyć y1.
2. Duże d2 (blisko osi obojętnej) lub d2 > d. Siła C2 może wtedy zmienić znak, a y1 jest tylko obcięte do zera.
3. fck > 50 MPa. Brak redukcji parametrów bloku naprężeń (λ, η, εcu) dla wysokich klas betonu, a w y2 przy fck → 250 człon ν daje bzdury.
4. y3 przy przekrojach wąskich i wysokich, gdy 2(h−d) ≥ B. Wtedy bk → 0 i y3 → 0.
5. y4 i y5 w pobliżu granicy zarysowania (q ≈ 1). Następuje skok między reżimami, a kara po stronie niebezpiecznej (q < 1) jest tam największa.
6. y5 przy As2 ≫ As i przy bardzo długich rozpiętościach (x14). Współczynniki empiryczne (0,15, 3,98e-5) nie są tam sprawdzone.
7. y4 przy bardzo dużych otulinach lub średnicach (x11, x13, x10) oraz gdy h − xc lub 7,5(h−d) jest bliskie zera. Zastępcza strefa ρp,eff jest wtedy mało wiarygodna.
8. Nietypowe wartości x9 (liczba cięć strzemion) i rozstaw x8 poza zakresem. Liniowa zależność y2 i y3 od x8/x9 może przestać obowiązywać przed osiągnięciem limitu krzyżulca.