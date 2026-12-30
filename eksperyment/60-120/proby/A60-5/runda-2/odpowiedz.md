## 1. Kod

```js
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, dp = b.x4, f = b.x5, As = b.x6, Ap = b.x7;
  const M = b.x15 * 1e6;
  const ft = 0.3 * Math.pow(f, 0.6667);
  const E = 3675 * Math.pow(f + 8, 0.3);
  const A = B * h, c0 = h - d;
  const T = As * 434.78;
  const y1 = Math.max(T * (d - 0.7708 * T / (B * f)), 0) / 1e6;
  const V = b.x8 * d * 3.913e-4;
  const X = 3.857e-4 * B * d * (1 - f / 250) * f;
  const c2 = X / V - 1;
  const y2 = Math.max(c2 >= 1 ? V * Math.min(Math.sqrt(c2), 2) : X / 2, 0);
  const te = Math.max(0.5 * A / (B + h), 2 * Math.max(dp, c0));
  const bk = Math.max(B - te, 0), hk = Math.max(h - te, 0);
  const q = 0.7854 * b.x11 * b.x11 / b.x12;
  const Lr = Math.min(As, Ap) / Math.max(bk + hk, 1);
  const ct = Math.min(Math.max(Math.sqrt(Lr / q), 1), 2);
  const y3 = bk * hk * Math.max(869.56 * Math.min(q * ct, Lr / ct), te * ft) / 1e6;
  const n = 2e5 / E;
  const r = n * As / (B * d);
  const x2 = d * (Math.sqrt(r * (r + 2)) - r);
  const dx = d - x2;
  let I = A * h * h / 12, S = 0, y4 = 0;
  if (M > ft * A * h * 0.1767) {
    I = B * x2 ** 3 / 3 + n * As * dx * dx;
    S = As * dx - Ap * (x2 - dp);
    const ss = M / (As * (d - x2 / 3));
    const pe = As / (B * Math.min(2.5 * c0, (h - x2) / 3));
    y4 = (1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 / pe) * Math.max(ss - ft * (0.4 / pe + 0.1333 * n), 0.6 * ss);
  }
  const L = b.x14;
  const y5 = Math.max(L * L * (0.1042 * M / E + 6.25e-5 * n * S) / I, 0);
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Pochodzenie wzorów

- **y1 (nośność na zginanie, kNm):** Postać pochodzi z wiedzy ogólnej o zginaniu przekroju żelbetowego według Eurokodu 2. Siła w stali to As·fyd przy fyd = 500/1,15, a ramię sił to d − a/2 dla prostokątnego bloku naprężeń. Współczynnik 0,7708 dopasowałem do danych. Na sprawdzonych wierszach wynik jest zaniżony o 3–5%, czyli po stronie bezpiecznej. Pomijam wpływ zbrojenia ściskanego.
- **y2 (nośność na ścinanie, kN):** Postać wzięta z EC2 6.2.3, czyli metody kratownicy o zmiennym kącie. VRd,s = Asw/s·z·fywd·cotθ przy ograniczeniu cotθ ≤ 2 i VRd,max z ν = 0,6(1 − fck/250). Ograniczenie cotθ to miejsce, w którym wynik przestaje rosnąć. Stałe dopasowałem do danych.
- **y3 (nośność na skręcanie, kNm):** Postać wzięta z EC2 6.3.2, czyli przekroju zastępczego cienkościennego o grubości tef = A/u, ale nie mniej niż 2·otulina. Wynik to minimum z nośności strzemion i zbrojenia podłużnego, z dolnym progiem zarysowania tef·fctm. Postać jest z wiedzy ogólnej, współczynniki z danych.
- **y4 (szerokość rys, mm):** Postać wzięta z EC2 7.3.4: wk = sr,max·(εsm − εcm). sr,max = 3,4c + 0,425·k1·k2·φ/ρp,eff, a εsm − εcm ≥ 0,6·σs/Es. Zero wychodzi, gdy moment eksploatacyjny jest mniejszy od momentu rysującego. Pierwszy człon zapisałem w uproszczeniu jako 1,7e-5·(x13 + x11).
- **y5 (ugięcie, mm):** Postać z wiedzy ogólnej: ugięcie belki swobodnie podpartej to 5/48·M·L²/(E·I). Używam przekroju zarysowanego z liczbą n = Es/Ecm, gdzie Ecm wynika ze wzoru EC2 22·((fck + 8)/10)^0,3. Dodałem człon od skurczu proporcjonalny do momentu statycznego zbrojenia S. Wagi dopasowałem do danych.

## 3. Gdzie wzór może być zły

- **y1 przy dużym zbrojeniu ściskanym x7:** wpływ x7 jest pominięty, więc wynik jest systematycznie zaniżony. Przy przezbrojeniu (bardzo duże x6, mała szerokość i niskie fck) stal może się nie uplastycznić, a wzór wtedy zawyża wynik.
- **y2 na granicy reżimów:** przy cotθ bliskim 1 lub 2, czyli przejściu między krzyżulcem betonowym a strzemionami, błąd jest największy. Bardzo wysokie fck (powyżej 60) też może zawodzić, bo zmienia się ν.
- **y3 przy bardzo cienkich lub bardzo smukłych przekrojach:** chodzi o sytuację, gdy te zbliża się do B lub h. Wtedy bk albo hk dąży do zera i wynik spada skokowo.
- **y3 przy skrajnej proporcji zbrojenia:** to przypadek, gdy zbrojenie podłużne jest znacznie mniejsze od poprzecznego albo odwrotnie.
- **y4 przy momencie bliskim momentowi rysującemu:** próg przełączenia między zerem a wartością dodatnią jest przybliżony. Błędne zero po stronie niebezpiecznej daje dużą karę.
- **y4 przy bardzo dużych otulinach i średnicach prętów:** uproszczony człon 1,7e-5·(x13 + x11) może tu nie odtwarzać 3,4c + 0,425·φ/ρ.
- **y5 bez zarysowania:** gdy y4 = 0, używam sztywności przekroju niezarysowanego bez interpolacji ζ z EC2. Ugięcie może być wtedy zaniżone, co jest stroną niebezpieczną.
- **y5 przy bardzo dużych rozpiętościach x14 lub dużych momentach:** udział skurczu i pełzania może nie skalować się tak, jak zakłada wzór.
- **Wejścia daleko poza zakresem danych:** dotyczy to fck poza zakresem 20–50 oraz h poza zakresem 300–800. Stałe dopasowane do danych, zwłaszcza 0,7708, 0,1767 i 6,25e-5, mogą tam przestać obowiązywać.