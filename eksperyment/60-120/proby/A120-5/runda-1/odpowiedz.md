1. Kod

Jedyna zmiana względem poprzedniej wersji: usunąłem ograniczenie strefy ściskanej `x ≤ 0,617·d` w y1. Policzyłem ręcznie trzy wiersze. Wiersz z x1=300 i x6=2454,4: bez ograniczenia 295,6, prawda 297,23, z ograniczeniem 256,8. Wiersz z x1=400 i x6=4021,2: bez ograniczenia 558,8, prawda 559,48, z ograniczeniem 518,7. W pierwszym wierszu ograniczenie nie działa i wychodzi 224,7 przy prawdzie 230. Pozostałe wzory zostały bez zmian. Kodu nie uruchamiałem, więc sprawdzenie na 10 wierszach, w tym skrajnych, nie zostało jeszcze zrobione.

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, L = b.x14, fy = 434.78;
  const M = b.x15 * 1e6, a = 0.5714 * B * f;
  const x = Math.min(As * fy / a, d);
  const y1 = Math.max(a * x * (d - 0.4 * x) / 1e6, 0);
  const nf = Math.max(f * (0.4286 - f / 583), 0);
  const q = 341.5 * b.x11 * b.x11 / b.x12;
  const r = B * nf / (b.x9 * q), V = b.x9 * q * 9e-4 * d;
  const c = Math.min(Math.sqrt(Math.max(r - 1, 1)), 2);
  const y2 = c * V * Math.min(1, r / (1 + c * c));
  const t = Math.max(B * h / (B + h) / 2, 2 * (b.x13 + b.x11) + b.x10);
  const bk = Math.max(B - t, 0), hk = Math.max(h - t, 0), Ak = bk * hk;
  const ft = 0.3 * Math.pow(f, 0.6667);
  const y3 = Ak * Math.max(t * ft, Math.min(2 * q, b.x10 * b.x10 * 1366 / (bk + hk + 1), t * nf)) / 1e6;
  const aL = 45 / Math.pow(f + 8, 0.3), W = B * h * h;
  const Mcr = ft * W / 5.6, I1 = W * h / 10.5, cr = M > Mcr;
  const n = aL * As / (B * d), k = Math.sqrt(n * (n + 2)) - n, xc = k * d;
  const ss = M / (As * Math.max(d - xc / 3, 1));
  const g = B * Math.abs(h - d) / As;
  const e1 = Math.max(ss - ft * g, 0.6 * ss);
  const y4 = cr ? e1 * (1.7e-5 * (b.x13 + b.x11) + 2.125e-6 * b.x10 * g) : 0;
  const m = Mcr / M, zt = cr ? 1 - 0.5 * m * m : 0;
  const dx = d - xc;
  const I2 = B * xc * xc * xc / 3 + aL * As * dx * dx;
  const y5 = 0.52 * b.x15 * L * L * aL * (zt / I2 + (1 - zt) / I1);
  return { y1, y2, y3, y4, y5 };
}
```

2. Skąd postać wzorów

Przyjąłem, że układ to belka żelbetowa: x1 to szerokość, x2 wysokość, x3 wysokość użyteczna, x5 wytrzymałość betonu, x6 zbrojenie rozciągane, x14 rozpiętość, x15 moment.

- **y1:** to nośność na zginanie. Wzór to prostokątny blok naprężeń z EC2 (0,567·fck, γs = 1,15, ramię d − 0,4x), dopasowany do danych bez ograniczenia x/d, bo dane go nie potwierdzają.
- **y2:** to nośność strzemion na ścinanie. Postać pochodzi z metody kratownicy o zmiennym kącie z EC2 (Asw·fywd·z·cotθ, cotθ ≤ 2, ograniczenie ν·fcd), a stałe dopasowałem do danych.
- **y3:** to nośność na skręcanie. Postać pochodzi z modelu cienkościennego przekroju zastępczego z EC2 (Ak, t_ef, minimum ze strzemion, zbrojenia podłużnego i betonu), z dopasowanymi współczynnikami.
- **y4:** to szerokość rys. Postać pochodzi z EC2 7.3.4 (sr,max · (εsm − εcm), z progiem zarysowania Mcr), co wyjaśnia zera w danych; stałe pochodzą z danych.
- **y5:** to ugięcie. Postać pochodzi z EC2 7.4.3 (interpolacja między przekrojem niezarysowanym i zarysowanym ze współczynnikiem ζ = 1 − 0,5·(Mcr/M)², moduł zależny od f), a współczynnik 0,52 dopasowałem do danych.

3. Gdzie wzór może zawodzić

- **y1 przy dużym zbrojeniu ściskanym (x7):** wzór je pomija i zaniża wynik o około 2–3%. To strona bezpieczna.
- **y1 przy bardzo dużym As, gdy x > d:** wynik się nasyca, a prawdziwa nośność może zależeć od innego reżimu.
- **y2 i y3 przy betonie wysokiej klasy (f > 50) lub spoza zakresu danych:** formuła na ν może dawać złe wartości, a przy f > 250 zeruje się.
- **y3 przy bardzo małych przekrojach:** gdy t ≥ B lub t ≥ h, Ak = 0 i wynik wynosi 0.
- **y4 blisko progu M ≈ Mcr:** jest tam skok z 0 na wartość dodatnią, więc błędny znak progu daje dużą karę. Zawodzić może też przy bardzo dużym otulinie lub bardzo małym As.
- **y5 przy bardzo dużych rozpiętościach lub momentach:** nie ma pełzania ani nieliniowości, więc wzór może zaniżać. To strona niebezpieczna dla q < 1.