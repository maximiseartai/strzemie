## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, A2 = b.x7, M = b.x15;
  const Bf = B * fck, xl = 0.6169, c7 = 5.7143e-7;
  // y1: nośność na zginanie (blok 0.8x, fcd=fck/1.4, fyd=500/1.15, Es*eps=700, zbrojenie ściskane)
  const u = 760.87 * As / Bf, v = 1225 * A2 / Bf, P = (v - u) / 2;
  const xq = Math.sqrt(P * P + v * d2) - P;
  const w = Math.max(0, Math.min(xl * v, u - xq));
  const x = Math.min(u - w, xl * d);
  const y1 = Math.max(0, c7 * Bf * (x * (d - 0.4 * x) + w * (d - d2)));
  // y2: ścinanie, cot od 1 do 2, z = 0.9d, krzyżulec betonowy
  const nu = 0.6 - fck / 416.67;
  const k = 7.826e-4 * b.x8, m = 6.4286e-4 * Bf * nu;
  const kk = Math.min(k, m) / 2;
  const y2 = d * Math.min(k, Math.sqrt(kk * (m - kk)));
  // y3: skręcanie, rura cienkościenna, cot = 2, tef = 2*(otulina + strzemię) + pręt
  const cc = b.x13 + b.x11, tef = 2 * cc + b.x10;
  const bk = B - tef, hk = h - tef;
  const y3 = Math.max(0, bk * hk * Math.min(1.7391e-6 * b.x8 / b.x9,
    8.6957e-4 * Math.min(As, A2) / (bk + hk), c7 * nu * fck * tef));
  // y4, y5: rysa i ugięcie od momentu x15
  const t = Math.pow(fck, 0.6667), E = 6.534e-3 * Math.pow(fck + 8, 0.3), n = 0.11852 / E;
  const Bh = B * h, c0 = 3.5355e-8 * t * h / M, rg = c0 * Bh;
  const rc = rg + c0 * 2 * (n - 1) * (As + A2);
  const ar = n * As / (B * d);
  const xc = d * (Math.sqrt(ar * (ar + 2)) - ar);
  const S = M / (As * (d - xc / 3));
  const kU = M / (E * Bh * h * h);
  let wk = 0, curv = 2 * kU;
  if (rc < 0.70711) {
    const g = B * Math.min(2.5 * (h - d), (h - xc) / 3) / As;
    wk = (17 * cc + 0.85 * b.x10 * g) * Math.max(S - 1.4e-7 * t * g, 0.6 * S);
    const kI = S / (1.4222 * (d - xc));
    curv = kI + (kU - kI) * rg * rg;
  }
  return { y1: y1, y2: y2, y3: y3, y4: Math.max(0, wk), y5: b.x14 * b.x14 * Math.max(0, curv) };
}
```

Kod ma 120 działań, czyli dokładnie limit. Stałych liczbowych jest 24.

## 2. Skąd wzięła się postać wzorów

- **y1:** to nośność przekroju prostokątnego ze zbrojeniem rozciąganym i ściskanym według Eurokodu 2 (wiedza ogólna). Naprężenie w stali ściskanej liczę z równowagi, a strefę ściskaną ograniczam do xlim. Wzór sprawdziłem na wierszach i zgadza się z danymi (wiersz 1: 230,3 przy prawdziwej wartości 230).
- **y2:** to nośność na ścinanie według EC2 6.2.3 przy cot θ od 1 do 2. Zapisałem ją z wyciągniętym czynnikiem d, co daje ten sam wynik przy mniejszej liczbie działań. Na danych wynik jest zgodny (wiersz 1: 223,73 przy 223,74).
- **y3:** to skręcanie według EC2 6.3.2: minimum z nośności strzemion, zbrojenia podłużnego i krzyżulca betonowego. Grubość ścianki tef wyznaczyłem z danych: pasuje 2·(otulina + strzemię) + średnica pręta, a nie A/u. Usunąłem też zaniżenie o 3%. Wiersze 1, 29, 47 i wiersz z x8 = 6031,9 przy fck = 20 zgadzają się z dokładnością do 0,2%.
- **y4:** szerokość rysy liczę według EC2 7.3.4, z dopasowaniem stałych do danych. Nowe jest kryterium zarysowania: moment rysujący liczę na przekroju sprowadzonym, ze stalą o współczynniku αe − 1. Z danych wynika, że wiersze z y4 = 0 i M większym od Mcr przekroju brutto (np. 250×750, 400×400, 250×650) są niezarysowane.
- **y5:** ugięcie przekroju zarysowanego liczę z interpolacji ζ według EC2 7.4.3, z Mcr brutto. Dla przekroju niezarysowanego dane dają od 1,0 do 2,5 raza więcej niż sprężyste kU, średnio około 1,9. Przyjąłem czynnik 2, bo zaniżenie y5 jest karane mocniej. To czysto empiryczne obejście: nie znalazłem mechanizmu, który to wyjaśnia (zapewne pełzanie lub skurcz).

## 3. Przypadki, w których wzór może być zły

- **Belki blisko momentu rysującego** (M ≈ Mcr, z dokładnością ±3%). Wyraz stali w Mcr jest przybliżony, więc taka belka może trafić do złego reżimu. Wtedy y4 wychodzi 0 zamiast wartości dodatniej (lub odwrotnie), a y5 jest skokowo źle.
- **y5 dla belek niezarysowanych.** Czynnik 2 to średnia; błąd sięga ±40%. Przy niskim fck (około 20) zdarzają się zaniżenia. Przy wysokim fck lub dużym A2 (jak w wierszu 4) są zawyżenia.
- **y5 dla belek zarysowanych przy umiarkowanym M/Mcr.** Prawdziwe β zależy od fck: przy fck = 25 wynik jest zaniżony o około 5%, przy fck = 45 zawyżony o około 6%.
- **Belki silnie przezbrojone.** Tam działa ograniczenie x ≤ 0,6169d, a y2 przechodzi w reżim cot θ = 1.
- **Wartości spoza zakresu danych:**
  - fck > 90, gdzie wzory EC2 na fctm i Ecm się zmieniają;
  - fck > 250, gdzie ν < 0;
  - bardzo małe przekroje, gdzie tef zbliża się do B lub h;
  - d bliskie h albo d2 > d.
- **y3 w reżimie krzyżulca betonowego** nie został sprawdzony na żadnym wierszu, w którym ten reżim decyduje.