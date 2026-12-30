## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, As2 = b.x7, M = b.x15;
  const f = 4.3478e-4, c7 = 7e-4;
  const BD = B * d;
  // y1: zginanie, blok paraboliczno-prostokątny, zgodność odkształceń dla As2
  const a = 5.782e-7 * B * fck;
  const Fs = As * f;
  const p = c7 * As2 - Fs;
  const v = 1.4e-3 * a * d2;
  const u = Math.sqrt(p * p + 2 * v * As2) - p;
  const C2 = As2 * Math.min(f, c7 - v / u);
  const x = Math.min((Fs - C2) / a, 0.617 * d);
  const y1 = a * x * (d - 0.416 * x) + C2 * (d - d2);
  // y2: ścinanie, zmienny kąt krzyżulca (cot 1..2)
  const A = b.x8 * d * 3.913e-4;
  const V = BD * fck * (3.857e-4 - 1.543e-6 * fck);
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(m * (V - m)));
  // y3: skręcanie, strzemiona i pręty podłużne (cot 1..2)
  const hd = h - d;
  const t = Math.max(B * h / (B + h) / 2, 2 * hd);
  const bk = B - t, hk = h - t;
  const K = bk * hk * 8.6956e-4;
  const tl = Math.min(As, As2) / (bk + hk);
  const ts = b.x8 / b.x9 / 1000;
  const y3 = Math.max(0, K * Math.min(tl, 2 * ts, Math.sqrt(tl * ts)));
  // SGU: przekrój zarysowany, obciążenie długotrwałe
  const r = 40.93 * As / (BD * Math.pow(fck, 0.2387));
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const s = M / (As * (d - xc / 3));
  const g = Math.pow(fck, 0.6667);
  const gW = g * B * h * h;
  const q = gW / (M * 1.82e7);
  const L2 = b.x14 * b.x14;
  let y4 = 0;
  let y5 = Math.max(0, 1045 * L2 * (M / h + 3.98e-5 * (As - As2)) / gW);
  if (q < 1) {
    const rq = As / (B * Math.min(7.5 * hd, h - xc));
    const e = Math.max(s - 4.4e-8 * g / rq, 0.6 * s);
    y4 = (17 * (b.x13 + b.x11) + 0.28333 * b.x10 / rq) * e;
    y5 = 0.3657 * L2 * s / (d - xc) * (2 - q * q) / (1 + 0.15 * As2 / As);
  }
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięła się postać wzorów

- **y1 (nośność na zginanie):** postać pochodzi z wiedzy ogólnej o EC2 (EN 1992-1-1). Użyłem bloku naprężeń paraboliczno-prostokątnego, fyd = 435 MPa i zgodności odkształceń zbrojenia ściskanego przy εcu = 3,5‰. Stałe dopasowałem do danych, np. wiersze 1 i 12 zgadzają się z dokładnością około 0,5%.
- **y2 (ścinanie):** postać to wzór EC2 6.8/6.9 ze zmiennym kątem krzyżulca, ν = 0,6(1 − fck/250), z = 0,9d. Z danych wynika, że cot θ mieści się w przedziale 1–2.
- **y3 (skręcanie):** postać to model cienkościennej rury zastępczej z EC2. Grubość ścianki to t = max(A/u, 2·otulina). Nośność to minimum z nośności strzemion i prętów podłużnych, przy cot θ w przedziale 1–2. Postać ustaliłem z wiedzy ogólnej, a potwierdziłem na danych.
- **y4 (szerokość rysy):** postać to wzory EC2 7.8–7.11, czyli sr,max = 3,4c + 0,17φ/ρp,eff. Przekrój zarysowany liczę przy φ ≈ 2, a próg zarysowania z Mcr. Stałe dopasowałem do danych.
- **y5 (ugięcie), stan zarysowany:** zostawiłem dopasowaną wcześniej interpolację typu ζ z EC2. Z danych dodałem redukcję przez zbrojenie ściskane, mnożnik 1/(1 + 0,15·As2/As). W wierszach z dużym As2 dawny wzór zawyżał ugięcie o 35–40%.
- **y5 (ugięcie), stan niezarysowany:** postać pochodzi z wiedzy ogólnej. To ugięcie od momentu przy E_eff, gdzie E_eff/(1+φ) zmienia się w przybliżeniu jak fcm^0,8 ≈ fck^(2/3). Do tego dochodzi człon krzywizny skurczowej proporcjonalny do (As − As2). Współczynniki dopasowałem do danych. Dawny wzór mylił się tu od −24% do +78%, nowy mieści się mniej więcej w przedziale od −6% do +5%.

## 3. Przypadki, w których wzory mogą być złe

- **y5 w stanie zarysowanym:** pojedyncze wiersze odchylają się o ±10%. Dotyczy to zwłaszcza bardzo małego q przy dużym ρ, np. wiersz 8, oraz wysokiego fck przy małym As2, np. wiersz 9.
- **Okolica progu zarysowania (q ≈ 1):** przełączenie reżimu jest skokowe. Błędna klasyfikacja daje duży błąd y4 (zero zamiast wartości) i y5.
- **y5 w stanie niezarysowanym:** zbrojenie ściskane jest bardzo duże w stosunku do M (As2 ≫ As). Człon skurczowy jest tu przybliżony ramieniem ≈ 0,41h, więc wynik może być zaniżony o 5–7% albo obcięty do zera.
- **fck spoza zakresu 20–50:** wtedy przestają działać przybliżenia fcm^0,3 ≈ 1,33·fck^0,239 i fcm^0,8 ≈ 1,9·fck^(2/3). Zmienia się też współczynnik pełzania, a dla betonów wysokiej wytrzymałości EC2 zmienia parametry bloku naprężeń.
- **y1 w przekrojach silnie przezbrojonych:** wynik zależy od sztywnego ograniczenia x ≤ 0,617d.
- **y3 przy bardzo wąskich przekrojach lub dużej otulinie (t bliskie B):** model rury traci sens. Przy t > B wynik jest obcinany do zera.
- **Bardzo duże otuliny, rozstaw prętów powyżej 5(c + φ/2) lub d bliskie h:** zakres ważności wzoru na sr,max i hc,eff z EC2 nie jest wtedy sprawdzony na danych.