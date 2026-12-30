## 1. Kod

```javascript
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
  const y2 = c2 >= 1 ? V * Math.min(Math.sqrt(c2), 2) : X / 2;
  const te = Math.max(0.5 * A / (B + h), 2 * Math.max(dp, c0));
  const bk = B - te, hk = h - te;
  const q = 0.7854 * b.x11 * b.x11 / b.x12;
  const Lr = Math.min(As, Ap) / Math.max(bk + hk, 1);
  const ct = Math.min(Math.max(Math.sqrt(Lr / q), 1), 2);
  const y3 = Math.max(bk * hk * Math.max(869.56 * Math.min(q * ct, Lr / ct), te * ft), 0) / 1e6;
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
  const y5 = L * L * (0.1042 * M / E + 6.25e-5 * n * S) / I;
  return { y1, y2, y3, y4, y5 };
}
```

## 2. Skąd wzięły się wzory

Z danych odczytałem znaczenie kolumn. Jest to belka żelbetowa: b, h, d, a′, fck, As, As′, Asw/s, liczba ramion, φ, φs, s, otulina, rozpiętość L oraz moment charakterystyczny M. Postać wzorów wziąłem z Eurocode 2, a stałe dopasowałem do wierszy danych.

- **y1 (nośność na zginanie, MRd):** to blok naprężeń EN 1992-1-1 (parabola z prostokątem, fcd = fck/1,5, fyd = 500/1,15).
  - Pełna zgodność odkształceń ze stalą ściskaną odtwarza dane z dokładnością do około 0,5%.
  - Ze względu na limit działań w kodzie pominąłem As′. Wynik jest przez to zaniżony o 3–5%, czyli po stronie bezpiecznej.
- **y2 (nośność na ścinanie, VRd):** to wzór EC2 6.8 i 6.9 ze zmiennym kątem θ, przy cotθ od 1 do 2 i z = 0,9d.
  - Odczytałem z danych, że VRd,max liczy się z ν1·fck/1,4.
  - Na 10 sprawdzonych wierszach wzór zgadza się dokładnie.
- **y3 (nośność na skręcanie, TRd):** to model rury cienkościennej z EC2 6.3.
  - tef = max(A/u; 2·max(a′, h−d)).
  - Zbrojenie podłużne przyjąłem jako 2·min(As, As′), a cotθ mieści się w przedziale od 1 do 2.
  - Wynik to maksimum z nośności zbrojenia i rysującej TRd,c = Ak·tef·fctm.
  - Układ max(TRd,s; TRd,c) i definicję tef odczytałem z danych. Na sprawdzonych wierszach różnica nie przekracza 1%.
- **y4 (szerokość rys, wk):** to wzory EC2 7.8–7.11, czyli sr,max = 3,4c + 0,17φ/ρeff oraz kt = 0,4.
  - Wynik jest zerem, gdy M < 1,06·Mcr.
  - Dla prostoty x biorę z długotrwałego αe, co daje lekkie zawyżenie, czyli po stronie bezpiecznej.
- **y5 (ugięcie):** to wiedza ogólna z EC2 7.4, ugięcie belki swobodnie podpartej obciążonej równomiernie.
  - Pełzanie uwzględniłem jako Ecm/3 (φ = 2), a skurcz jako εcs = 0,0005 z momentem statycznym S zbrojenia.
  - Przekrój jest zarysowany albo pełny, bez interpolacji ζ.
  - Stałe φ i εcs dopasowałem do kilku wierszy. Błąd wynosi około ±20%.

## 3. Kiedy wzór może być zły

- **y1 przy dużym As′ albo bardzo dużym zbrojeniu:** wynik jest zaniżony, bo pominąłem stal ściskaną. Przy skrajnie przezbrojonym przekroju model zakłada uplastycznienie stali rozciąganej, której w rzeczywistości nie ma.
- **fck > 50 MPa:** EC2 zmienia wtedy λ, η, εcu oraz wzór na fctm, a kod tego nie uwzględnia. To dotyczy wszystkich wyników.
- **y4 przy niewielu grubych prętach:** przy dużym rozstawie prętów EC2 każe stosować sr = 1,3(h−x). Kod tego pomija, więc wynik jest zaniżony nawet dwukrotnie (strona niebezpieczna). Tak jest na przykład dla 2φ32 przy b = 400.
- **y4 przy M bliskim Mcr:** próg zarysowania jest przybliżony, więc wynik może skoczyć między 0 a wartością dodatnią.
- **y5 ogólnie:** postać wzoru jest zgadnięta (φ, εcs, brak interpolacji ζ). Jest niepewna szczególnie przy dużym As′ lub małym M, gdzie dominuje skurcz.
- **y3 przy wąskich przekrojach z dużą otuliną:** gdy tef zbliża się do b/2, wzór się degeneruje, a Ak może być bliskie zera.
- **Nietypowe wejścia:**
  - fck > 250 MPa daje ujemne y2.
  - Bardzo duże tef daje nieciągłości w y3.
  - Dla nietypowych wartości x9 (liczba ramion strzemion) zakładam, że do skręcania liczy się jedno ramię.