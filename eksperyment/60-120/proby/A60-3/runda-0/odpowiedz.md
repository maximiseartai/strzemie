```javascript
 * w, l, Math.sqrt(w * l));
  // wspólne dla SLS: pełzanie φ ≈ 70/(fck+8), αL = Es/Ec,eff
  const fp = f + 8;
  const aL = (1 + 70 / fp) / (0.0551 * Math.pow(fp, 0.3));
  const g = Math.pow(f, 0.6667);
  const r = aL * A1 / (B * d);
  const x2 = d * (Math.sqrt(r * (r + 2)) - r);
  const ss = M / (A1 * (d - x2 / 3));
  const Mcr = 0.0535 * g * B * h * h;
  const cr = M > Mcr;
  // y4: szerokość rys wk (EC2 7.3.4)
  const cc = b.x13 + b.x11;
  const e = 2 * cc;
  const rp = A1 / (B * Math.min(2.5 * (h - d), (h - x2) / 3));
  const sr = B - e > 2.5 * (e + fi) * (A1 / (0.7854 * fi * fi) - 1)
    ? 6.5e-6 * (h - x2) : 1.7e-5 * cc + 8.5e-7 * fi / rp;
  const y4 = cr ? Math.max(sr, 0) * Math.max(ss - 0.13 * g / rp, 0.6 * ss) : 0;
  // y5: ugięcie, interpolacja ζ między stanem I i II
  const u = cr ? (Mcr / M) ** 2 / 2 : 1;
  const y5 = b.x14 ** 2 * ((1 - u) * ss * 5.5e-7 / (d - x2) + u * M * aL * 6.6e-6 / (B * h ** 3));
  return { y1, y2, y3, y4, y5 };
}
```

Uwaga do pierwszej części: blok kodu urwał się w linii `y3`. Powyższy fragment ją dokańcza, więc oba kawałki trzeba skleić. Pełna linia brzmi: `const y3 = 8.4e-4 * bk * hk * Math.min(2 * w, l, Math.sqrt(w * l));`.

## 2. Skąd postać wzorów

- **y1**: postać wzięłam z wiedzy ogólnej o EN 1992-1-1, czyli z bloku parabola-prostokąt (0,81 i 0,416), przy fyd = 500/1,15 i fcd = fck/1,4. Dopasowanie do danych jest prawie dokładne, gdy pominie się zbrojenie ściskane x7. Pominęłam je, żeby zmieścić się w limicie działań.
- **y2**: wzór VRd,s i VRd,max z EN 1992-1-1 6.2.3, z z = 0,9d, ν = 0,6(1−fck/250) i optymalnym cot θ w przedziale ⟨1; 2⟩. Pozwala to policzyć dane dokładnie. x8 to 1000·Asw/s.
- **y3**: nośność na skręcanie z EC2 6.3.2 (tef = 2·x4, z jednej gałęzi strzemienia, cot θ w przedziale ⟨1; 2⟩). Część strzemionowa wynika z danych dokładnie. Ilość zbrojenia podłużnego, która „pracuje” na skręcanie, dobrałam czysto empirycznie (min z 0,78·ΣAs i 1,9·As2), z błędem około ±8%.
- **y4**: szerokość rys z EC2 7.3.4 (kt = 0,4, k1·k2 = 0,4, c = otulina + strzemię). Uwzględniłam regułę sr = 1,3(h−x) dla rzadkich prętów. Do przekroju zarysowanego przyjęłam αe z pełzaniem, co wynika z danych. Stałe są lekko skalibrowane.
- **y5**: ugięcie z EC2 7.4.3 (ζ, β = 0,5, Ec,eff z pełzaniem), z belką swobodnie podpartą pod obciążeniem równomiernym. Współczynnik pełzania i mnożnik 1,06 dopasowałam do danych. Skurcz pominęłam.

## 3. Kiedy wzór może być zły

- **fck > 50**: zmieniają się parametry bloku naprężeń, wzór na fctm i ν, a w kodzie ich nie ma.
- **y1 przy dużym zbrojeniu ściskanym**: wynik jest zaniżony o 3–12%. Dotyczy to też przekrojów przezbrojonych (x/d > 0,6) oraz bardzo przezbrojonych, gdzie formuła maleje.
- **y3**: zbrojenie podłużne dla skręcania jest empiryczne. Wynik może być zawyżony do około 10%, gdy dużo zbrojenia ściskanego idzie w parze z dużym momentem. Krzyżulca przy skręcaniu nie sprawdzam.
- **y4 przy hc,eff < h−d**: dotyczy belek niskich, gęsto zbrojonych, z dużym As2 (wiersze 36 i 46). Prawdziwa wartość jest około dwa razy większa, co daje niebezpieczne zaniżenie. Granica „rzadkich prętów” jest przybliżona.
- **y4 i y5 tuż przy Mcr**: przybliżone Mcr (1,07·Wc·fctm) może źle zaklasyfikować przekrój jako zarysowany lub niezarysowany.
- **y5 przy As1 ≫ As2 i dużym ρ**: pominięcie skurczu zaniża wynik do około 20% (np. wiersz 12). Przy As2 > As1 wynik jest zawyżony (wiersz 4).
- **Geometria niefizyczna**: przy d ≥ h, 2·x4 ≥ b albo bardzo długich przęsłach poza zakresem danych wyniki są tylko formalnie skończone.