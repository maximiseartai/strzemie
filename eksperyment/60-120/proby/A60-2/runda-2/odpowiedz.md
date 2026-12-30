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

**Skąd postać wzorów**

- **y1 (nośność na zginanie, kNm):** postać pochodzi z wiedzy ogólnej o Eurokodzie 2 (EN 1992-1-1, prostokątny blok naprężeń 0,8x, fcd = fc/1,4, fyd = 500/1,15). Zbrojenie ściskane x7 liczyłem ze zgodności odkształceń. Graniczna wysokość strefy ściskanej x ≤ 0,617d i współczynniki dopasowałem do danych. Sprawdzenie na wierszu 1 daje 230,4 przy wartości 230.
- **y2 (nośność na ścinanie, kN):** postać wzięta z EC2 6.2.3, czyli metody kratownicy o zmiennym nachyleniu krzyżulców z 1 ≤ cotθ ≤ 2. Ograniczeniem jest albo zbrojenie poprzeczne, albo ściskany krzyżulec betonowy z ν = 0,6(1 − fc/250). Przejście między reżimami wyznaczyłem z danych.
- **y3 (nośność na skręcanie, kNm):** postać wzięta z EC2 6.3.2, czyli przekroju cienkościennego z tef. Nośność wynika z minimum strzemion i zbrojenia podłużnego przy cotθ w zakresie 1–2, stąd człon √(Ll·Ls). Jest to wiedza ogólna, dopasowana do danych.
- **y4 (szerokość rys, mm):** postać wzięta z EC2 7.3.4: wk = sr,max·(εsm − εcm) z dolnym ograniczeniem 0,6σs/Es. Zero przyjmuję, gdy moment x15 jest mniejszy od momentu rysującego. Próg Mcr ∝ fctm·bh² wyznaczyłem z danych, bo w tych wierszach y4 = 0.
- **y5 (ugięcie, mm):** postać wzięta z EC2 7.4.3, czyli interpolacji krzywizn ζ = 1 − 0,5(Mcr/M)² między przekrojem zarysowanym i niezarysowanym. Do tego dochodzi czynnik L² (x14²) belki swobodnie podpartej. Współczynnik modułu sprężystości zależny od fc dopasowałem do danych.

**Przypadki, w których wzór może być zły**

1. Bardzo duże zbrojenie ściskane x7 przy małej wysokości strefy ściskanej (x < x4). Wtedy człon (1 − a/x) zmienia znak, a y1 może być zaniżone. Zabezpieczyłem tylko wynik ujemny.
2. Przekroje przezbrojone, gdy x obcina się na 0,617d. Dla wysokich fc (>50 MPa) EC2 zmienia parametry bloku naprężeń (λ, η, εcu), czego wzór nie uwzględnia.
3. Ścinanie dokładnie w pobliżu przejścia r ≈ 2 oraz bardzo gęste strzemiona, gdzie nośność ogranicza krzyżulec. Możliwy jest błąd kilku procent po stronie niebezpiecznej.
4. Skręcanie przy bardzo małych przekrojach. Gdy tef ≥ B lub h, wychodzi a1·a2 = 0 i y3 = 0. Wzór pomija też interakcję z innym zbrojeniem i nośność krzyżulca na skręcanie.
5. Moment x15 bliski momentowi rysującemu. Skok y4 z zera do wartości dodatniej i przybliżony próg Mcr mogą dać duże względne błędy y4 i y5.
6. Wartości spoza zakresu danych, np. fc < 20 lub fc > 50, bardzo długie przęsła x14 albo bardzo duże otuliny x13. Zależności potęgowe ae(fc) i ft(fc) zostały dopasowane empirycznie.
7. Bardzo duży stopień zbrojenia przy liczeniu ρeff. Wybór min(2,5a, (h − xc)/3) pomija trzeci warunek EC2 (h/2).