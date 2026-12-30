## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, fc = b.x5, As = b.x6, M = b.x15;
  // y1: zginanie EC2, blok 0.8x, fcd = fc/1.4, fyd = 434.78, zgodnosc odksztalcen dla x7 (odl. a = x4)
  const k = 1.1428e-6 * fc * B;
  const A7 = 7e-4 * b.x7;
  const bq = A7 - 4.3478e-4 * As;
  const x = Math.min((Math.sqrt(bq * bq + 2 * k * A7 * a) - bq) / k, 0.6168 * d);
  const y1 = Math.max(k * x * (0.5 * d - 0.2 * x) + A7 * (1 - a / x) * (d - a), 0);
  // y2: scinanie, strzemiona, cot(theta) <= 2, krzyzulec betonowy
  const Sv = 3.913e-4 * b.x8;
  const r = B * fc * (3.8571e-4 - 1.5429e-6 * fc) / Sv;
  const y2 = Sv * d * (r < 2 ? r / 2 : Math.min(2, Math.sqrt(r - 1)));
  // y3: skrecanie, strzemiona razem z podluznym, 1 <= cot <= 2
  const tef = Math.max(B * h / (2 * (B + h)), 2 * a);
  const a1 = Math.max(B - tef, 0), a2 = Math.max(h - tef, 0);
  const Ls = b.x8 / b.x9;
  const Ll = 1000 * Math.min(As, b.x7) / (a1 + a2);
  const y3 = 8.6956e-7 * a1 * a2 * Math.min(Ll, Math.sqrt(Ll * Ls), 2 * Ls);
  // przekroj zarysowany (SLS)
  const ae = 13.69 / Math.pow(fc, 0.2393);
  const nr = ae * As / (B * d);
  const xc = (Math.sqrt(nr * (nr + 2)) - nr) * d;
  const Az = As * (d - xc / 3);
  const ft = Math.pow(fc, 0.6667);
  const W = B * h * h;
  const Mcr = 5e-8 * ft * W;
  const cr = M > Mcr;
  // y4: szerokosc rys (EC2 7.3.4)
  const ss = M / Az;
  const re = As / (B * Math.min(2.5 * a, (h - xc) / 3));
  const eps = Math.max(ss - 1.4e-7 * ft / re, 0.6 * ss);
  const sr = 17 * (b.x13 + b.x11) + 0.85 * b.x10 / re;
  const y4 = cr ? eps * sr : 0;
  // y5: ugiecie, interpolacja zeta
  const zt = cr ? 1 - (Mcr / M) ** 2 / 2 : 0;
  const y5 = 0.70312 * M * b.x14 ** 2 *
    (zt / (Az * (d - xc)) + ae * (13.333 + 355.56 / fc) * (1 - zt) / (W * h));
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięła się postać wzorów

Rozpoznałem w danych przekrój żelbetowy. Wejścia odczytałem tak: x1 to b, x2 to h, x3 to d, x4 to otulina a, x5 to fck, x6 i x7 to zbrojenie rozciągane i ściskane, x8 to strzemiona, x15 to moment, x14 to rozpiętość.

- **y1 (nośność na zginanie):** wzór pochodzi z wiedzy ogólnej, czyli z Eurokodu 2 (EN 1992-1-1, 3.1.7 i 6.1). Użyłem prostokątnego bloku naprężeń 0,8x, zgodności odkształceń dla zbrojenia ściskanego i ograniczenia x ≤ 0,617d. Współczynniki dopasowałem do danych.
- **y2 (nośność na ścinanie):** wzór pochodzi z EN 1992-1-2, 6.2.3. Jest to kratownica o zmiennym kącie, cot θ ≤ 2, z ograniczeniem przez krzyżulec betonowy (ν = 0,6(1 − fck/250)). Dwa reżimy, czyli miejsce, w którym wynik przestaje rosnąć, odczytałem z danych.
- **y3 (nośność na skręcanie):** wzór pochodzi z EN 1992-1-1, 6.3.2. Opiera się na przekroju cienkościennym z t_ef = A/u oraz minimum 2a. Wynik jest minimum z trzech wartości: nośności strzemion, nośności zbrojenia podłużnego i wariantu z cot θ dobranym w zakresie od 1 do 2. Taką postać ustaliłem z wiedzy ogólnej i doprecyzowałem na danych.
- **y4 (szerokość rys):** wzór pochodzi z EN 1992-1-1, 7.3.4 (wzory 7.8–7.11), z przekrojem zarysowanym i k_t = 0,4. Wartość y4 = 0 wynika z warunku M < Mcr, który odczytałem z wierszy z zerem.
- **y5 (ugięcie):** wzór pochodzi z EN 1992-1-1, 7.4.3, czyli interpolacji ζ = 1 − 0,5(Mcr/M)² między stanem niezarysowanym a zarysowanym. Wykładnik modułu i współczynnik pełzania dopasowałem empirycznie do danych.

## 3. Przypadki, w których wzór może być zły

- **Bardzo małe lub bardzo duże fck (spoza zakresu 20–50):** wykładniki w ae, ft i ν są przybliżone. Zmiana bloku naprężeń dla fck > 50 nie jest uwzględniona.
- **x7 ≈ 0 lub duże zbrojenie ściskane:** zbrojenie ściskane może nie osiągać granicy plastyczności, a znak bq może zmieniać reżim. Duże x6 przy małym B prowadzi do ograniczenia 0,617d, co daje ryzyko zawyżenia y1.
- **M bliskie Mcr:** skok y4 z 0 na wartość dodatnią jest czuły na stałą w Mcr. To strona niebezpieczna dla y4 i y5.
- **Bardzo wąskie lub płaskie przekroje:** t_ef może przekroczyć wymiar przekroju (a1 lub a2 = 0), wtedy y3 = 0.
- **Duże x8 przy małym B·fc:** y2 przechodzi w reżim krzyżulca betonowego, a jego granica jest dopasowana tylko na kilku wierszach.
- **Bardzo duże rozpiętości lub momenty (y5):** efekty pełzania i skurczu są ujęte jedną stałą, więc ich wpływ może być źle oddany.
- **Nieznane znaczenie x12:** nie jest używane. Jeśli wpływa na któryś wynik poza zakresem danych, wzór go pominie.