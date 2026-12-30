# Skąd są wzory w kodzie A, B i C

**Oznaczenia wstępne, do potwierdzenia przez autora pracy.** Plan (krok 7) każe oznaczyć wzory człowiekowi. Tę tabelę przygotował model językowy, porównując zamrożony kod z PN-EN 1992-1-1, więc przed użyciem w pracy trzeba sprawdzić każdy wiersz.

Trzy oznaczenia:

- **jak w normie**: ten sam wzór, najwyżej przekształcony algebraicznie,
- **uproszczenie normy**: wzór normy bez któregoś członu, warunku albo ze stałą zamiast wzoru,
- **nowa postać**: zależność, której w normie nie ma, dopasowana liczbami.

Dane mają γ_C = 1,4 i 1 ≤ ctgθ ≤ 2, czyli wartości polskie. Wartości zalecane w Eurokodzie to 1,5 i 2,5. Pojawienie się ich w kodzie wskazuje na cytat z pamięci.

## Wariant A: same liczby, bez nazw

| Wielkość | Co liczy kod | Punkt normy | Oznaczenie | Uwaga |
|---|---|---|---|---|
| Zginanie | prostokątny blok naprężeń, M = A_s·f_yd·(d − λx/2) | 3.1.7 | uproszczenie normy | bez prętów górnych i bez sprawdzenia, czy stal płynie. `304.35` i `1.4286e-6` dają γ_C = 1,4, zgodnie z danymi |
| Ścinanie | mniejsza z nośności strzemion i betonu, z = 0,9d, najlepszy ctgθ od 1 do 2 | 6.2.3, (6.8), (6.9) | jak w normie | kąt zapisany jednym wzorem z pierwiastkiem. `0.98571` = 0,6/1,4 podzielone przez f_yd. Bez nośności samego betonu V_Rd,c (6.2.2) |
| Skręcanie | rura zastępcza, strzemiona i pręty podłużne, najlepszy ctgθ od 1 do 2 | 6.3.2, (6.28) | uproszczenie normy | bez zmiażdżenia betonu (6.30) i bez nośności niezarysowanego betonu (6.31). Słabszy pas prętów liczony podwójnie, tak jak w silniku |
| Rysa | w = s_r,max·(ε_sm − ε_cm) | 7.3.4, (7.8), (7.9), (7.11) | jak w normie | `17` = 3,4/E_s, `0.2833` = 0,17/3 przez E_s, k_t = 0,4, dolna granica 0,6·σ_s/E_s. Stosunek E_s/E_cm zastąpiony liczbą 6 |
| Rysa | rzadkie pręty: s_r,max = 1,3·(h − x) | 7.3.4, (7.14) | uproszczenie normy | `6.65` zamiast 6,5, czyli o 2% więcej |
| Rysa | naprężenie stali M/(A_s·(d − x/3)) | 7.2, przekrój zarysowany | uproszczenie normy | oś obojętna z prętami górnymi, ale ramię bez nich |
| Rysa, ugięcie | moment rysujący 1,07·f_ctm·b·h²/6 | 7.1(2) | uproszczenie normy | mnożnik 1,07 zastępuje pręty w przekroju. To on decyduje o najgorszych pomyłkach |
| Rysa, ugięcie | α_e = 280,6/f_ck^0,77 | w normie: 7.4.3(5) i załącznik B | nowa postać | jedna potęga zamiast modułu betonu i współczynnika pełzania |
| Ugięcie | krzywizna = ζ·κ_II + (1 − ζ)·κ_I, razy 5/48·L² | 7.4.3, (7.18), (7.19) | uproszczenie normy | β = 0,7 zamiast 0,5 (dopasowane), κ_I z samego betonu powiększonego o 10% |
| Ugięcie | skurcz tylko w przekroju zarysowanym | 7.4.3(6), (7.21) | uproszczenie normy | `2.5e-5` odpowiada stałemu skurczowi 0,48‰ |

## Wariant B: liczby, nazwy i krótka mechanika

| Wielkość | Co liczy kod | Punkt normy | Oznaczenie | Uwaga |
|---|---|---|---|---|
| Zginanie | wykres parabola-prostokąt, współczynniki 0,81 i 0,416 | 3.1.7(1) | uproszczenie normy | **γ_C = 1,5, ślad pamięci.** `1.242e-3` = 0,81/1,5 podzielone przez f_yd. Model napisał, że odczytał 1,5 z danych, a w danych jest 1,4. Granica x ≤ 0,7d dopasowana |
| Ścinanie | to samo co w A | 6.2.3 | jak w normie | tu γ_C = 1,4. Bez V_Rd,c |
| Skręcanie | to samo co w A | 6.3.2 | uproszczenie normy | grubość rury tylko z prętów dolnych. Bez (6.30) i (6.31) |
| Rysa | w = s_r,max·(ε_sm − ε_cm) | 7.3.4 | uproszczenie normy | bez warunku rzadkich prętów (7.14) i bez członu 1 + α_e·ρ |
| Rysa, ugięcie | pełny przekrój zarysowany z prętami górnymi | 7.2 | jak w normie | |
| Rysa, ugięcie | moment rysujący 1,08·f_ctm·b·h²/6 | 7.1(2) | uproszczenie normy | mnożnik dopasowany |
| Rysa, ugięcie | α_e = 790/(f_ck + 8) | w normie: 7.4.3(5) i załącznik B | nowa postać | dopasowane |
| Ugięcie | interpolacja ζ, β = 0,5, stały skurcz | 7.4.3, (7.18), (7.19), (7.21) | uproszczenie normy | `96` to stały skurcz 0,40‰, bez skurczu w przekroju bez rys |

## Wariant C: mechanika bez danych

| Wielkość | Co liczy kod | Punkt normy | Oznaczenie | Uwaga |
|---|---|---|---|---|
| Zginanie | blok prostokątny z granicą x ≤ 0,617d | 3.1.7(3) | uproszczenie normy | **γ_C = 1,5, ślad pamięci** (`5.333e-7` = 0,8/1,5). Bez prętów górnych |
| Ścinanie | strzemiona i beton, najlepszy ctgθ od 1 do 2 | 6.2.3 | jak w normie | **γ_C = 1,5, ślad pamięci** (`8e-7` = 0,6/1,5). Granicę ctgθ = 2 model wybrał z ostrożności, sam to napisał. Bez V_Rd,c |
| Skręcanie | strzemiona, pręty i zmiażdżenie betonu | 6.3.2, (6.28), (6.30) | jak w normie | **γ_C = 1,5.** Liczy sumę prętów dolnych i górnych, a silnik dwa razy słabszy pas. Stąd zawyżenia do 283% |
| Rysa | w = s_r,max·(ε_sm − ε_cm) | 7.3.4 | uproszczenie normy | bez (7.14), bez 1 + α_e·ρ i bez prętów górnych |
| Rysa, ugięcie | α_e = 114,5/√f_ck | w normie: 7.4.3(5) i załącznik B | nowa postać | bez danych, z ogólnej wiedzy o typowym pełzaniu |
| Ugięcie | interpolacja ζ, β = 0,5, skurcz 0,5‰ w obu fazach | 7.4.3 | uproszczenie normy | pominięte pręty górne zawyżają ugięcie |

## Co z tego wynika

- Ani jeden z trzech kodów nie zawiera nowego wzoru na nośność. Nowe są tylko trzy przybliżenia stosunku E_s/E_c,eff, czyli pełzania.
- Kąt ctgθ = 2,5 nie pojawia się nigdzie. Liczba 2,5 w kodzie B to wysokość strefy wokół prętów, 2,5·(h − d). γ_C = 1,5 jest we wszystkich nośnościach wariantu C i w zginaniu wariantu B, choć B miał przed sobą dane z 1,4.
- Wariant A jest jedynym, w którym wszystkie współczynniki zgadzają się z danymi. Postać wzorów i tak pochodzi z Eurokodu 2.
