## 1. Kod

```javascript
export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, Mk = b.x15;
  // y1: nośność na zginanie (blok paraboliczno-prostokątny, fcd = fck/1.4, fyd = 500/1.15)
  const T = As * 434.78;
  const y1 = Math.max(0, T * (d - 0.71944 * T / (B * f))) / 1e6;
  // y2: ścinanie, strzemiona z cot(theta) w zakresie 1..2 oraz zmiażdżenie krzyżulca
  const nf = 4.2857e-4 * (1 - f / 250) * f;
  const z = 0.9 * d;
  const k = b.x8 * z * 4.3478e-4;
  const A = nf * B * z;
  const k2 = 2 * k;
  const y2 = Math.max(0, Math.min(k2, A < k2 ? A / 2 : Math.sqrt(k * (A - k))));
  // y3: skręcanie, model cienkościennego przekroju zastępczego
  const te = Math.max(B * h / (2 * (B + h)), 2 * Math.max(b.x4, h - d));
  const bk = B - te, hk = h - te;
  const Ak = bk * hk;
  const g = Ak * 8.6957e-7;
  const S = g * b.x8 / b.x9;
  const L = g * Math.min(As, b.x7) / (bk + hk) * 1000;
  const y3 = Math.max(0, Math.min(2 * S, L, Math.sqrt(Math.abs(S * L)), nf * Ak * te / 1000));
  // y4: rozwarcie rys (przekrój zarysowany z alfa = 3*Es/Ecm)
  const ae = 18.14 / Math.pow(f + 8, 0.3);
  const m = 3 * ae * As;
  const n = m / (B * d);
  const x = (Math.sqrt(n * (n + 2)) - n) * d;
  const ss = Mk * 1e6 / (As * (d - x / 3));
  const ft = 0.12 * Math.pow(f, 0.6667);
  const ir = 2.5 * B * (h - d) / As;
  const eps = Math.max(ss - ft * (ir + ae), 0.6 * ss);
  const W0 = B * h * h;
  const Mcr = ft * W0 * 4.4167e-7;
  const cr = Mk > Mcr;
  const y4 = cr ? Math.max(0, (1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 * ir) * eps) : 0;
  // y5: ugięcie (interpolacja zeta, Ec,eff = Ecm/3, kalibracja z danych)
  const zt = cr ? 1 - 0.5 * (Mcr / Mk) ** 2 : 0;
  const Icr = B * x ** 3 / 3 + m * (d - x) ** 2;
  const y5 = b.x14 ** 2 * Mk * ae * (1.875 * zt / Icr + 13.5 * (1 - zt) / (W0 * h));
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięły się postaci wzorów

- **y1:** Postać pochodzi z wiedzy ogólnej (EC2: belka żelbetowa, MRd = As·fyd·(d − 0,416x) przy bloku paraboliczno-prostokątnym). Współczynnik fcd = fck/1,4 dopasowałem do danych. Wiersze sprawdzone ręcznie: 2, 3, 4, 8 i 12. Wpływ zbrojenia ściskanego (x7 na głębokości x4) pominąłem, żeby zmieścić się w limicie działań.
- **y2:** Postać z EC2 (metoda kratownicy o zmiennym nachyleniu krzyżulców). Z danych wynika z dokładnością do 5 cyfr, że VRs = (x8/1000)·0,9d·fywd·cotθ, cotθ mieści się w przedziale 1..2, a νfcd = 0,6(1 − fck/250)·fck/1,4. Gdy ograniczenie krzyżulca działa, cotθ dobierany jest z równowagi, co daje √(k(A − k)). Sprawdziłem wiersze 1, 2, 29, 75, 115 i 120.
- **y3:** Postać z EC2, punkt 6.3 (nośność na skręcanie). Z danych wynikają trzy elementy:
  - tef = max(A/u, 2·max(x4, h − d));
  - zbrojenie podłużne ΣAsl = 2·min(As, As');
  - cotθ z równowagi strzemion i prętów podłużnych, z dodatkowym ograniczeniem zmiażdżenia.
  
  Wiersze 1, 2, 4, 21, 29, 75 i 197 pasują do 3–4 cyfr.
- **y4:** Postać z EC2, punkt 7.3.4 (sr,max·(εsm − εcm), kt = 0,4, k1 = 0,8, k2 = 0,5, c = otulina + strzemię). Z danych dopasowałem dwie rzeczy:
  - oś obojętną liczoną z αe = 3·Es/Ecm, czyli dla φ = 2;
  - próg zarysowania ≈ 1,06·fctm·bh²/6.
  
  hc,ef uprościłem do 2,5(h − d), co celowo zawyża wynik. Błąd na sprawdzonych wierszach wynosi od −1% do +6%.
- **y5:** Postać z wiedzy ogólnej (EC2, punkt 7.4.3: interpolacja ζ, 5/48·L²·κ, Ec,eff = Ecm/3). Mnożniki 1,2 (część zarysowana) i 0,72 (część niezarysowana) są czysto empiryczne, dopasowane do kilku wierszy. Rzeczywisty model prawdopodobnie zawiera skurcz i zmienne pełzanie oraz zbrojenie ściskane, a tego nie odtworzyłem.

## 3. Kiedy wzór może być zły

- **y1, przekroje przezbrojone** (bardzo duże As, małe b i fc): nie sprawdzam uplastycznienia stali rozciąganej, więc możliwe jest zawyżenie (strona niebezpieczna).
- **y1, bardzo dużo zbrojenia górnego (x7) przy małym As:** wynik zaniżony do około 9% (wiersz 4).
- **fc > 50 MPa:** stałe EC2 dla betonów wysokich klas (blok naprężeń, ν, fctm, Ecm) nie są uwzględnione.
- **y4, okolice momentu rysującego:** próg 1,06·Mcr gross jest przybliżony. Na przykład wiersz z h = 800 i M/Mcr ≈ 1,01 jest zarysowany, a mój wzór poda 0.
- **y4 przy niskich przekrojach z dużym x:** pomijam warunek (h − x)/3, więc wynik jest zawyżony nawet o około 18%.
- **y5:** najsłabszy wzór, błędy rzędu ±20–50%. Dotyczy to zwłaszcza przekrojów niezarysowanych, przekrojów z dużym zbrojeniem ściskanym (zawyża) i bardzo smukłych belek o niskim fc (zaniża).
- **y3, zmiażdżenie krzyżulców przy cotθ > 1:** przyjęte ograniczenie K/2 może lekko zawyżyć wynik.
- **Wejścia niefizyczne** (d > h, otulina większa niż połowa b): wyniki są tylko formalnie skończone i nieujemne. Wyjątek: przy jednoczesnym b = h = tef (bk = hk = 0) y3 da 0/0, czyli NaN.