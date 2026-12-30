1. **Kod**

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, fy = 434.78;
  const nf = f * Math.max(0.4286 - f / 583.3, 0), ft = 0.3 * f ** 0.6667;
  const a = 0.5714 * B * f, T = As * fy;
  const y1 = T * Math.max(d - T / (2.5 * a), 0) / 1e6;
  const A = b.x8 * 0.43478, V = B * nf;
  const c = Math.min(Math.sqrt(Math.max(V / A, 2) - 1), 2);
  const y2 = Math.min(A * c, V * c / (1 + c * c)) * d * 9e-4;
  const t = Math.max(B * h / (2 * (B + h)), 2 * b.x4), Ak = (B - t) * (h - t);
  const as = 0.7854 * b.x11 * b.x11 / b.x12;
  const al = Math.min(As, b.x7) / Math.max(B + h - 2 * t, 1);
  const c3 = Math.min(Math.max(Math.sqrt(al / as), 1), 2);
  const y3 = Math.max(ft * t, 869.56 * Math.min(as * c3, al / c3)) * Math.max(Ak, 0) / 1e6;
  const M = b.x15 * 1e6, n = 15 * As, r = n / (B * d);
  const xc = d * (Math.sqrt(r * r + 2 * r) - r);
  const ss = M / (As * (d - xc / 3));
  const rp = As / (B * Math.min(2.5 * (h - d), (h - xc) / 3));
  const e = Math.max(ss - ft * (0.4 / rp + 2.4), 0.6 * ss);
  const cr = M > 0.18 * ft * B * h * h;
  const y4 = cr ? e * (3.4 * (b.x13 + b.x11) + 0.17 * b.x10 / rp) * 5.05e-6 : 0;
  const I = cr ? B * xc ** 3 / 3 + n * (d - xc) ** 2 : B * h ** 3 / 12;
  const y5 = 8.125e-6 * M * b.x14 * b.x14 / I;
  return { y1, y2, y3, y4, y5 };
}
```

2. **Skąd postać wzorów**

- **y1 (nośność na zginanie):** wzór przekroju pojedynczo zbrojonego z prostokątnym blokiem naprężeń, M = As·fyd·(d − x/2), pochodzi z wiedzy ogólnej (Eurokod 2). Współczynniki dobrałem do danych.
- **y2 (nośność na ścinanie):** to metoda kratownicy o zmiennym nachyleniu krzyżulców z EC2 (6.2.3). Bierze minimum z zerwania strzemion i zmiażdżenia krzyżulców przy cotθ ograniczonym do 1–2. Postać z wiedzy ogólnej, stałe dopasowane do danych.
- **y3 (nośność na skręcanie):** model cienkościennego przekroju zastępczego z EC2 (6.3.2). Ścianka t = A/u, ale nie mniej niż 2·otulina, minimum ze strzemion i zbrojenia podłużnego. Dodałem też reżim „przed zarysowaniem” ft·t. Postać z wiedzy ogólnej, wybór reżimu z danych.
- **y4 (szerokość rysy):** wzór EC2 (7.3.4), czyli wk = sr,max·(εsm − εcm) z sr,max = 3,4c + 0,425k1k2φ/ρp,eff. Zero przyjmuję, gdy moment jest mniejszy od momentu rysującego; ten próg widać w danych.
- **y5 (ugięcie):** ugięcie belki swobodnie podpartej pod obciążeniem równomiernym, w postaci ≈ 5/48·M·L²/(E·I). Bezwładność I przekroju zarysowanego (faza II, n = 15) lub niezarysowanego zależy od progu rysowania. Postać z wiedzy ogólnej (mechanika, EC2), stała z danych.

3. **Przypadki, w których wzór może być zły**

- **Zbrojenie ściskane (x7):** przy bardzo dużym zbrojeniu ściskanym y1 jest niedoszacowane o około 2–3%. To strona bezpieczna, bo wzór pomija udział zbrojenia ściskanego.
- **Przekroje przezbrojone:** przy bardzo dużym As względem B·d·fc (x/d powyżej ok. 0,45) model nie ogranicza strefy ściskanej, więc y1 może wyjść za duże.
- **Beton wysokiej klasy:** przy fc > 50 MPa (x5) zmieniają się współczynniki bloku naprężeń i ν, więc y1, y2 i y3 są niepewne.
- **Wąskie przekroje lub duża otulina:** przy małym B i dużej otulinie (x4) ścianka t może być zbliżona do B. Wtedy Ak → 0 i y3 spada skokowo do zera.
- **Okolice progu rysowania:** blisko M ≈ Mcr przejście jest skokowe. y4 i y5 mogą wtedy przeskoczyć między 0 a wartością dodatnią, a niedoszacowanie y4 i y5 jest stroną niebezpieczną.
- **Długie belki z małym momentem:** bez zarysowania y5 opiera się na pełnej bezwładności. Prawdziwy program może uśredniać sztywność między fazami (współczynnik ζ), więc y5 może być za małe.
- **Mała różnica h − d:** gdy h − d jest bardzo małe, efektywny stopień zbrojenia ρp,eff rośnie gwałtownie i y4 może być niedoszacowane.
- **Wartości poza zakresem danych:** dla skrajnych x10, x13 i x14 dopasowane stałe (3,4; 0,17; 5,05e-6; 8,125e-6) mogą przestać obowiązywać.