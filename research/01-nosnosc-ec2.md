# 01. Stany graniczne nośności belki żelbetowej wg PN-EN 1992-1-1:2008 z polskim NA

Podstawa do zaprogramowania silnika obliczeń. Stan na 30.12.2026.

**Jednostki w całym dokumencie:** wymiary mm, pola mm², naprężenia MPa (= N/mm²), siły N, momenty Nmm. W pliku danych siły są w kN, momenty w kNm.

**Oznaczenia wiarygodności:** `[sprawdzone]` = sam otworzyłem źródło. `[z pamięci]` = wiedza bez otwartego źródła. `[wyprowadzone]` = wynika z równań normy, ale normy nie ma takiego wzoru wprost. Gdy tag stoi w nagłówku, dotyczy całego punktu, chyba że przy zdaniu jest inny.

## 0. Najważniejsze dla autora silnika

1. W Polsce od wartości zalecanych odbiegają w tym zakresie tylko **γ_C = 1,4** i **cot θ ≤ 2,0**. Reszta parametrów ma wartości zalecane.
2. Trzymaj współczynniki krajowe w jednym obiekcie konfiguracji. Większość opublikowanych przykładów używa γ_C = 1,5, a brytyjskie i włoskie także α_cc = 0,85. Bez tego nie da się ich użyć jako testów.
3. ν = 0,6(1 − f_ck/250). Przykłady European Concrete Platform używają 0,7 i dają nośność ścinania zawyżoną o 10 do 20%.
4. b_eff,i ma dwa ograniczenia: b_i **oraz 0,2·l_0**. Pominął to nawet raport JRC.
5. Jeden kąt θ obowiązuje dla ścinania, skręcania, V_Rd,max, T_Rd,max i dodatkowej siły podłużnej.
6. Norma z 2008 r. jest formalnie wycofana (17.05.2024), ale ma status aktualnej w ocenie zgodności do 31.03.2028. Warto to pokazać w aplikacji.

## 1. Źródła i status normy

| Skrót | Dokument | Dostęp |
|---|---|---|
| Ap3 | PN-EN 1992-1-1:2008/Ap3:2018-08, cały aktualny Załącznik krajowy NA | [PKN](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7859) `[sprawdzone]` |
| AC | PN-EN 1992-1-1:2008/AC:2011 (marzec 2011) | [PKN](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=6531) `[sprawdzone]` |
| EN | BS EN 1992-1-1:2004 z wprowadzonymi AC:2008 i AC:2010, tekst angielski | [kopia PDF](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf) `[sprawdzone]`, strony podaję z druku |
| PED | J. Pędziwiatr, Wstęp do projektowania konstrukcji żelbetowych wg PN-EN 1992-1-1:2008, Wrocław 2010 | [PDF](https://mjurkiewicz.weebly.com/uploads/2/5/1/8/25183076/wst%C4%99p_do_projektowania_konstrukcji_%C5%BCelbetowych_wg_pn-en_1992-1-1_2008_-_janusz_p%C4%99dziwiatr.pdf) `[sprawdzone]` |

- PN-EN 1992-1-1:2008 wprowadza EN 1992-1-1:2004 jako IDT, czyli identyczną ([karta PKN](https://sklep.pkn.pl/pn-en-1992-1-1-2008p.html)) `[sprawdzone]`. Dlatego wzory czytałem z tekstu EN. Płatnego polskiego tekstu normy nie otwierałem.
- Poprawka AC:2011 nie zmienia 6.1(1)-(3), 6.2 ani 6.3. Zmienia m.in. opis 8.7.4.1(3) i rysunek 8.2 `[sprawdzone]`.
- Zmiana A1:2015-03 (EN A1:2014): treści nie otwierałem. Według wyników wyszukiwania dotyczy 3.3.2, 3.3.4, 6.4.5 i 11.6.4.2, czyli sprężenia i przebicia, nie belek.
- Norma i NA:2018-11 zostały wycofane 17.05.2024 i zastąpione przez PN-EN 1992-1-1:2024-05 w wersji angielskiej `[sprawdzone]` ([NA](https://sklep.pkn.pl/pn-en-1992-1-1-2008-na-2018-11p.html)). [Komunikat PKN nr 10/2026](https://pkn.pl/sites/default/files/sites/default/files/imce/files/komunikaty/Komunikat_nr%2010_2026.pdf) zachowuje normę z 2008 r. w ocenie zgodności do 31.03.2028 `[sprawdzone]`.

## 2. Parametry krajowe PL

Zasada rozstrzygająca: Ap3, punkt **NA.2.10** mówi, że dla pozostałych podrozdziałów wymienionych w NA.1 przyjmuje się postanowienia i wartości podane w Eurokodzie. NA.1 wymienia wszystkie punkty z tabeli poniżej, więc brak własnego punktu NA.2.x oznacza wartość zalecaną `[sprawdzone]`.

| Parametr | Punkt EN | Zalecane | **Polska** | Podstawa PL |
|---|---|---|---|---|
| γ_C, trwała i przejściowa | 2.4.2.4(1) | 1,5 | **1,4 (odstępstwo)** | NA.2.2, tabl. NA.2 |
| γ_C, wyjątkowa | 2.4.2.4(1) | 1,2 | 1,2 | tabl. NA.2 |
| γ_S, trwała i przejściowa | 2.4.2.4(1) | 1,15 | 1,15 | tabl. NA.2 |
| γ_S, wyjątkowa | 2.4.2.4(1) | 1,0 | 1,0 | tabl. NA.2 |
| α_cc | 3.1.6(1)P | 1,0 | 1,0 | NA.2.10 |
| α_ct | 3.1.6(2)P | 1,0 | 1,0 | NA.2.10 |
| f_yk maks. | 3.2.2(3)P | 600 MPa | 600 MPa | NA.2.4 |
| ε_ud | 3.2.7(2) | 0,9·ε_uk | 0,9·ε_uk | NA.2.10 |
| C_Rd,c | 6.2.2(1) | 0,18/γ_C | 0,18/1,4 = 0,12857 (wartość inna przez γ_C) | NA.2.10 |
| k_1 (ścinanie) | 6.2.2(1) | 0,15 | 0,15 | NA.2.10 |
| v_min | 6.2.2(1), (6.3N) | 0,035·k^1,5·f_ck^0,5 | jak obok | NA.2.10 |
| ν | 6.2.2(6), (6.6N) | 0,6(1 − f_ck/250) | jak obok | NA.2.10 |
| **cot θ** | 6.2.3(2) | 1 do 2,5 | **1 do 2,0 (odstępstwo)** | NA.2.5 |
| ν_1, α_cw | 6.2.3(3) | ν; 1,0 | ν; 1,0 | NA.2.10 |
| cot θ_f, półka ściskana / rozciągana | 6.2.4(4) | 1 do 2,0 / 1 do 1,25 | jak obok | NA.2.10 |
| k (próg styku półki) | 6.2.4(6) | 0,4 | 0,4 | NA.2.10 |
| k_1..k_6 (redystrybucja) | 5.5(4) | 0,44; 1,25(0,6+0,0014/ε_cu2); 0,54; jak k_2; 0,7; 0,8 | jak obok | NA.2.10 |
| A_s,min | 9.2.1.1(1), (9.1N) | max(0,26·f_ctm/f_yk·b_t·d; 0,0013·b_t·d) | jak obok | NA.2.10 |
| A_s,max | 9.2.1.1(3) | 0,04·A_c poza zakładami | jak obok | NA.2.10 |
| β_1, β_2, β_3 | 9.2.1.2(1), 9.2.1.4(1), 9.2.2(4) | 0,15; 0,25; 0,5 | jak obok | NA.2.10 |
| ρ_w,min | 9.2.2(5), (9.5N) | 0,08·√f_ck/f_yk | jak obok | NA.2.10 |
| s_l,max / s_b,max / s_t,max | 9.2.2(6)-(8) | 0,75d(1+cot α) / 0,6d(1+cot α) / min(0,75d; 600) | jak obok | NA.2.10 |
| k_1, k_2 (odstęp prętów) | 8.2(2) | 1; 5 mm | jak obok | NA.2.10 |
| Δc_dur,γ, Δc_dur,st, Δc_dur,add, Δc_dev | 4.4.1.2, 4.4.1.3 | 0; 0; 0; 10 mm | jak obok | NA.2.10 |

Podręcznik PED niezależnie potwierdza γ_C = 1,4 jako ustalenie krajowe i przedział ctg θ od 1 do 2 `[sprawdzone]`. Ap3 zmienia też k_1 = 1,0 w 7.2(2) (naprężenia, stan użytkowalności), co jest poza tym raportem.

Dodatkowo NA.2.4 wymaga stali klasy C dla obciążeń wyjątkowych, terenów górniczych i obciążeń dynamicznych `[sprawdzone]`.

### 2.1. Otulina `[sprawdzone]` (EN s. 48-52, 210)

```
c_nom = c_min + Δc_dev                                              (4.1)
c_min = max(c_min,b ; c_min,dur + Δc_dur,γ − Δc_dur,st − Δc_dur,add ; 10 mm)   (4.2)
c_min,b = ø pręta (wiązka: ø_n); +5 mm, gdy d_g > 32 mm             (tabl. 4.2)
```

Otulinę mierzy się do **najbliższej** stali, zwykle do strzemienia. Warunek c_min,b sprawdzaj osobno dla strzemienia i dla pręta głównego: c_nom,strz = c_nom, c_nom,pręt = c_nom + ø_strz.

c_min,dur w mm dla stali zbrojeniowej (tabl. 4.4N):

| Klasa konstrukcji | X0 | XC1 | XC2/XC3 | XC4 | XD1/XS1 | XD2/XS2 | XD3/XS3 |
|---|---:|---:|---:|---:|---:|---:|---:|
| S1 | 10 | 10 | 10 | 15 | 20 | 25 | 30 |
| S2 | 10 | 10 | 15 | 20 | 25 | 30 | 35 |
| S3 | 10 | 10 | 20 | 25 | 30 | 35 | 40 |
| **S4** (50 lat, domyślna) | 10 | 15 | 25 | 30 | 35 | 40 | 45 |
| S5 | 15 | 20 | 30 | 35 | 40 | 45 | 50 |
| S6 | 20 | 25 | 35 | 40 | 45 | 50 | 55 |

Modyfikacje klasy (tabl. 4.3N), start S4, minimum S1:

| Kryterium | Zmiana | Próg klasy betonu |
|---|---|---|
| Użytkowanie 100 lat | +2 | wszystkie klasy ekspozycji |
| Wytrzymałość betonu | −1 | X0, XC1: ≥ C30/37. XC2/XC3: ≥ C35/45. XC4, XD1, XD2/XS1: ≥ C40/50. XD3/XS2/XS3: ≥ C45/55 |
| Element płytowy | −1 | wszystkie |
| Specjalna kontrola jakości betonu | −1 | wszystkie |

W tabl. 4.3N klasa XS1 jest w kolumnie z XD2, a w tabl. 4.4N w kolumnie z XD1. To nie pomyłka w tym raporcie.

Zalecana minimalna klasa betonu (tabl. E.1N): XC1 C20/25, XC2 C25/30, XC3 i XC4 C30/37, XD1 i XD2 C30/37, XD3 C35/45, XS1 C30/37, XS2 i XS3 C35/45, X0 C12/15, XF1 C30/37, XF2 C25/30, XF3 C30/37, XA1 i XA2 C30/37, XA3 C35/45.

| Klasa | Środowisko (tabl. 4.1, skrót) |
|---|---|
| X0 | bardzo suche wnętrza |
| XC1 / XC2 / XC3 / XC4 | suche lub stale mokre / mokre, rzadko suche / umiarkowana wilgotność / cyklicznie mokre i suche |
| XD1 / XD2 / XD3 | chlorki nie z wody morskiej: umiarkowana wilgotność / mokre / cyklicznie |
| XS1 / XS2 / XS3 | sól w powietrzu / stale zanurzone / strefa pływów i rozbryzgów |
| XF1..XF4, XA1..XA3 | mróz, agresja chemiczna. Otuliny nie zmieniają, wpływają na skład betonu (4.4.1.2(12)) |

Beton na przygotowanym podłożu: c_nom ≥ 40 mm, bezpośrednio na gruncie: ≥ 75 mm (4.4.1.3(4)).

## 3. Materiały `[sprawdzone]` (EN s. 29, 34-40, 205)

### 3.1. Beton

```
f_cd  = α_cc·f_ck/γ_C            (3.15)      f_ctd = α_ct·f_ctk,0,05/γ_C      (3.16)
f_cm  = f_ck + 8                 f_ctk,0,05 = 0,7·f_ctm
f_ctm = 0,30·f_ck^(2/3)                 dla f_ck ≤ 50
f_ctm = 2,12·ln(1 + f_cm/10)            dla f_ck > 50
E_cm  = 22000·(f_cm/10)^0,3  [MPa]
```

**Wykres paraboliczno-prostokątny** (parabola-rectangle), wzory (3.17) i (3.18), ε dodatnie przy ściskaniu:

```
σ_c = f_cd·[1 − (1 − ε_c/ε_c2)^n]   dla 0 ≤ ε_c ≤ ε_c2
σ_c = f_cd                          dla ε_c2 ≤ ε_c ≤ ε_cu2

f_ck ≤ 50:  n = 2,0                              ε_c2 = 2,0‰                          ε_cu2 = 3,5‰
f_ck > 50:  n = 1,4 + 23,4·[(90−f_ck)/100]^4     ε_c2 = 2,0 + 0,085·(f_ck−50)^0,53 ‰  ε_cu2 = 2,6 + 35·[(90−f_ck)/100]^4 ‰
```

**Blok prostokątny** (rectangular stress block), wzory (3.19)-(3.22), naprężenie η·f_cd na wysokości x_eff = λ·x:

```
λ = 0,8                     η = 1,0                       dla f_ck ≤ 50
λ = 0,8 − (f_ck−50)/400     η = 1,0 − (f_ck−50)/200       dla 50 < f_ck ≤ 90
ε_cu3 = ε_cu2 (te same wzory, tabl. 3.1)
```

Gdy szerokość strefy ściskanej maleje ku skrajnym włóknom, η·f_cd zmniejsza się o 10% (uwaga do 3.1.7(3)). Nie dotyczy prostokąta ani T z półką u góry.

Tablica 3.1 podaje wartości zaokrąglone (np. ε_cu2 dla C55 = 3,1‰, ze wzoru 3,13‰). Zalecam liczyć ze wzorów, a dla f_ctk,0,05 brać tablicę: 1,1; 1,3; 1,5; 1,8; 2,0; 2,2; 2,5; 2,7; 2,9; 3,0; 3,1; 3,2; 3,4; 3,5 MPa dla klas C12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90. Różnica między tymi drogami to do ok. 3%.

### 3.2. Stal

```
f_yd = f_yk/γ_S       E_s = 200 000 MPa       zakres f_yk: 400 do 600 MPa
gałąź pozioma:      |σ_s| = min(E_s·|ε_s|; f_yd), bez limitu odkształcenia           3.2.7(2)b
gałąź wzmocniona:   ε_yd = f_yd/E_s; dla ε_yd < |ε_s| ≤ ε_ud:
                    |σ_s| = f_yd·[1 + (k−1)·(|ε_s|−ε_yd)/(ε_uk−ε_yd)],  ε_ud = 0,9·ε_uk    3.2.7(2)a
```

Prosta gałęzi wzmocnionej przechodzi przez (ε_yd; f_yd) i (ε_uk; k·f_yk/γ_S) z rys. 3.8. Zapis wzorem jest `[wyprowadzony]` z tego rysunku. W stronę bezpieczną bierz wartości minimalne z tabl. C.1:

| Klasa ciągliwości | k = (f_t/f_y)_k | ε_uk |
|---|---:|---:|
| A | 1,05 | 2,5% |
| B | 1,08 | 5,0% |
| C | 1,15 (maks. < 1,35) | 7,5% |

### 3.3. Wartości referencyjne PL (γ_C = 1,4, B500)

Obliczenie własne, wypełnienie paraboli sprawdzone całkowaniem numerycznym. α_R to średnie naprężenie względem f_cd na wysokości x, k_2 to położenie wypadkowej od krawędzi ściskanej względem x. ξ_eff,lim i μ_lim dotyczą bloku prostokątnego.

| Klasa | f_cd | f_ctd | λ | η | n | ε_c2 ‰ | ε_cu2 ‰ | α_R | k_2 | ξ_eff,lim | μ_lim | ν | v_Rd,max cot=1 | v_Rd,max cot=2 | ρ_w,min % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| C20 | 14,29 | 1,07 | 0,8 | 1 | 2 | 2,00 | 3,50 | 0,810 | 0,416 | 0,493 | 0,372 | 0,552 | 3,94 | 3,15 | 0,072 |
| C25 | 17,86 | 1,29 | 0,8 | 1 | 2 | 2,00 | 3,50 | 0,810 | 0,416 | 0,493 | 0,372 | 0,540 | 4,82 | 3,86 | 0,080 |
| C30 | 21,43 | 1,43 | 0,8 | 1 | 2 | 2,00 | 3,50 | 0,810 | 0,416 | 0,493 | 0,372 | 0,528 | 5,66 | 4,53 | 0,088 |
| C35 | 25,00 | 1,57 | 0,8 | 1 | 2 | 2,00 | 3,50 | 0,810 | 0,416 | 0,493 | 0,372 | 0,516 | 6,45 | 5,16 | 0,095 |
| C40 | 28,57 | 1,79 | 0,8 | 1 | 2 | 2,00 | 3,50 | 0,810 | 0,416 | 0,493 | 0,372 | 0,504 | 7,20 | 5,76 | 0,101 |
| C45 | 32,14 | 1,93 | 0,8 | 1 | 2 | 2,00 | 3,50 | 0,810 | 0,416 | 0,493 | 0,372 | 0,492 | 7,91 | 6,33 | 0,107 |
| C50 | 35,71 | 2,07 | 0,8 | 1 | 2 | 2,00 | 3,50 | 0,810 | 0,416 | 0,493 | 0,372 | 0,480 | 8,57 | 6,86 | 0,113 |
| C55 | 39,29 | 2,14 | 0,7875 | 0,975 | 1,751 | 2,20 | 3,13 | 0,744 | 0,393 | 0,464 | 0,357 | 0,468 | 9,19 | 7,35 | 0,119 |
| C60 | 42,86 | 2,21 | 0,775 | 0,95 | 1,590 | 2,29 | 2,88 | 0,694 | 0,377 | 0,442 | 0,344 | 0,456 | 9,77 | 7,82 | 0,124 |
| C70 | 50,00 | 2,29 | 0,75 | 0,9 | 1,437 | 2,42 | 2,66 | 0,627 | 0,360 | 0,412 | 0,327 | 0,432 | 10,80 | 8,64 | 0,134 |
| C80 | 57,14 | 2,43 | 0,725 | 0,85 | 1,402 | 2,52 | 2,60 | 0,598 | 0,355 | 0,395 | 0,317 | 0,408 | 11,66 | 9,33 | 0,143 |
| C90 | 64,29 | 2,50 | 0,7 | 0,8 | 1,400 | 2,60 | 2,60 | 0,583 | 0,353 | 0,381 | 0,309 | 0,384 | 12,34 | 9,87 | 0,152 |

v_Rd,max = V_Rd,max/(b_w·z) w MPa. ρ_w,min dla f_yk = 500.

## 4. Zginanie (6.1)

### 4.1. Założenia `[sprawdzone]` (EN s. 83)

Przekroje płaskie, pełna przyczepność, beton rozciągany pominięty, ε_c ≤ ε_cu2 (albo ε_cu3), ε_s ≤ ε_ud tylko dla stali ze wzmocnieniem. Przy sile ściskającej minimalny mimośród e_0 = max(h/30; 20 mm), 6.1(4).

### 4.2. Prostokąt pojedynczo zbrojony, blok `[wyprowadzone]` z 3.1.7(3) i 6.1

```
f_c = η·f_cd
Wymiarowanie:  μ = M_Ed/(b·d²·f_c);   ξ_eff = 1 − √(1 − 2μ);   z = d·(1 − ξ_eff/2);   A_s1 = M_Ed/(f_yd·z)
               ważne dla μ ≤ μ_lim = ξ_eff,lim·(1 − ξ_eff,lim/2). Dla μ > 0,5 przekrój za mały.
Nośność:       x_eff = A_s1·f_yd/(b·f_c);   M_Rd = A_s1·f_yd·(d − x_eff/2),  gdy x_eff ≤ ξ_eff,lim·d
```

**Granica uplastycznienia stali:**

```
ξ_eff,lim = λ·ε_cu3/(ε_cu3 + f_yd/E_s)          B500, γ_S = 1,15, f_ck ≤ 50: 0,8·0,617 = 0,493
```

EC2 **nie podaje** ξ_eff,lim wprost. To warunek σ_s = f_yd, przyjęty w polskich podręcznikach. [Chodor](https://chodor-projekt.net/encyclopedia/belki-zelbetowe-zginanie/) krytykuje go jako zbyt liberalny `[sprawdzone]`. Norma ogranicza x/d w innych sytuacjach:

- analiza z redystrybucją, 5.5(4): δ ≥ k_1 + k_2·x_u/d dla f_ck ≤ 50, δ ≥ k_3 + k_4·x_u/d powyżej, oraz δ ≥ 0,7 (stal B, C) lub 0,8 (stal A) `[sprawdzone]`;
- strefy przegubów plastycznych, 5.6.3(2): x_u/d ≤ 0,45 dla f_ck ≤ 50 i ≤ 0,35 dla f_ck ≥ 55 `[sprawdzone]`.

Zalecenie: domyślnie ξ_eff,lim z uplastycznienia, a `x_d_max` jako osobna opcja. Ostrzegaj przy x/d > 0,45.

**Gdy x_eff > ξ_eff,lim·d** stal nie płynie. Nie ucinaj wyniku do M_lim bez komunikatu. Rozwiąż równowagę z σ_s1 = E_s·ε_cu3·(d−x)/x. Dla prostokąta z jedną warstwą: b·λ·f_c·x² + A_s1·E_s·ε_cu3·x − A_s1·E_s·ε_cu3·d = 0.

### 4.3. Zbrojenie ściskane `[wyprowadzone]`

```
M_lim = μ_lim·b·d²·f_c;   ΔM = M_Ed − M_lim > 0
x = ξ_eff,lim·d/λ;        σ_s2 = min(f_yd; E_s·ε_cu3·(x − d_2)/x)
A_s2 = ΔM/[(σ_s2 − δ_b·f_c)·(d − d_2)]
A_s1 = ξ_eff,lim·b·d·f_c/f_yd + ΔM/[f_yd·(d − d_2)]
```

δ_b = 1 odejmuje beton wyparty przez pręty w bloku, δ_b = 0 go pomija. Norma tego nie rozstrzyga. PED i JRC nie odejmują, Prota odejmuje. Dokładniejsze i bezpieczniejsze jest δ_b = 1, dla C30 różnica A_s2 to ok. 5%. W danych testowych steruje tym pole `potraca_beton`.

Pręty ściskane uwzględnione w nośności muszą być trzymane strzemionami o rozstawie ≤ 15ø (9.2.1.2(3)) `[sprawdzone]`.

### 4.4. Przekrój teowy, półka ściskana `[wyprowadzone]`

```
M_f = b_eff·h_f·f_c·(d − h_f/2)
M_Ed ≤ M_f  → pozornie teowy: licz jak prostokąt o szerokości b_eff
M_Ed > M_f  → rzeczywiście teowy:
   M_skrz = (b_eff − b_w)·h_f·f_c·(d − h_f/2)
   μ_w = (M_Ed − M_skrz)/(b_w·d²·f_c);   ξ_eff = 1 − √(1 − 2μ_w)
   A_s1 = f_c·[(b_eff − b_w)·h_f + b_w·ξ_eff·d]/f_yd
Nośność: N_s = A_s1·f_yd. Gdy N_s ≤ b_eff·h_f·f_c, prostokąt b_eff. Inaczej
   x_eff = [N_s/f_c − (b_eff − b_w)·h_f]/b_w;   M_Rd = f_c·[(b_eff−b_w)·h_f·(d−h_f/2) + b_w·x_eff·(d−x_eff/2)]
```

Warunek pozornej teowości sprawdzaj na **x_eff ≤ h_f**, nie x ≤ h_f. Przy limicie x/d najpierw oblicz wysokość bloku, potem dobierz gałąź (błąd w przykładzie Prota, zob. rozdz. 10). Przy momencie ujemnym półka jest rozciągana, więc licz prostokąt b_w.

### 4.5. Szerokość efektywna półki `[sprawdzone]` (EN s. 57-58)

```
b_eff   = b_w + Σ b_eff,i ≤ b                      (5.7)
b_eff,i = min(0,2·b_i + 0,1·l_0 ; 0,2·l_0 ; b_i)   (5.7a), w wydaniu angielskim drugie ograniczenie ma numer (5.7b)
```

b_i to połowa odległości w świetle między środnikami (albo wysięg półki skrajnej). l_0 z rys. 5.2:

| Strefa | l_0 |
|---|---|
| belka swobodnie podparta | l_eff |
| przęsło skrajne belki ciągłej | 0,85·l_1 |
| podpora pośrednia | 0,15·(l_1 + l_2) |
| przęsło wewnętrzne | 0,7·l_2 |
| podpora przy wsporniku | 0,15·l_2 + l_3 |

Rys. 5.2 jest ważny, gdy wspornik l_3 < l_2/2, a stosunek sąsiednich przęseł mieści się w 2/3 do 1,5. Wiersz dla belki swobodnie podpartej to wniosek z definicji l_0. Poza tym zakresem weź l_0 z miejsc zerowych wykresu M, który silnik i tak ma. Do analizy statycznej wolno przyjąć stałą szerokość jak w przęśle (5.3.2.1(4)).

### 4.6. Metoda ogólna: wiele warstw, dowolna stal, siła podłużna

To powinien być główny algorytm nośności. Wzory z 4.2-4.4 zostaw do wymiarowania i testów.

```
dane: warstwy (A_s,i ; y_i od krawędzi ściskanej), x nieznane
ε(y) = ε_g·(x − y)/x          dodatnie = ściskanie
ε_g = ε_cu                    gdy decyduje beton
ε_g = ε_ud·x/(y_max − x)      gdy stal ze wzmocnieniem osiąga ε_ud wcześniej, czyli x < y_max·ε_cu/(ε_cu+ε_ud)
równowaga: F_c(x) + Σ A_s,i·σ_s(ε_i) = N_Ed          bisekcja, lewa strona rośnie z x
M_Rd = F_c·(y_0 − y_c) + Σ A_s,i·σ_s(ε_i)·(y_0 − y_i)     y_0 = środek, względem którego podano N_Ed
```

Każda warstwa ma własne odkształcenie. Nie zastępuj ich środkiem ciężkości: przy dużym x górne warstwy mogą nie płynąć. Do wymiarowania i do V_Rd,c zwyczajowo bierze się d do środka ciężkości zbrojenia rozciąganego.

**Wzory zamknięte dla paraboli z prostokątem** `[wyprowadzone]`, sprawdzone całkowaniem numerycznym dla C30, C60 i C90. Dla pasa o stałej szerokości b między odkształceniami ε_a < ε_b, u = max(0; 1 − ε/ε_c2):

```
G0(ε) = ε − ε_c2/(n+1)·(1 − u^(n+1))
G1(ε) = ε²/2 − ε_c2²·[(1 − u^(n+1))/(n+1) − (1 − u^(n+2))/(n+2)]
F = b·f_cd·(x/ε_g)·[G0(ε_b) − G0(ε_a)]            M względem osi obojętnej = b·f_cd·(x/ε_g)²·[G1(ε_b) − G1(ε_a)]
```

Przekrój teowy to dwa pasy: b_w na wysokości [0; x] i (b_eff − b_w) na wysokości [0; min(h_f; x)]. Jest to szybkie i dokładne, nadaje się do przeliczania na żywo.

Zgodność obu modeli na przykładach (obliczenie własne, γ_C = 1,4):

| Przekrój | M_Rd blok | M_Rd parabola | Różnica |
|---|---:|---:|---:|
| PED-6, 300×600, podwójnie zbrojony, C30 | 638,0 | 635,4 | +0,40% |
| PED-5, teowy 500/250, C30 | 640,8 | 639,0 | +0,28% |
| 300×600, C60, A_s = 3217 | 689,2 | 686,6 | +0,37% |
| 300×600, C90, A_s = 4900 | 1024,6 | 1029,3 | −0,45% |
| 300×600, C30, trzy warstwy po 982 mm² | 512,8 | 509,3 | +0,69% |

## 5. Ścinanie (6.2) `[sprawdzone]` (EN s. 84-92)

### 5.1. Bez zbrojenia na ścinanie, 6.2.2

```
V_Rd,c = max{ C_Rd,c·k·(100·ρ_l·f_ck)^(1/3) + k_1·σ_cp ;  v_min + k_1·σ_cp }·b_w·d     (6.2.a), (6.2.b)   [N]
k = min(1 + √(200/d) ; 2,0)          d w mm
ρ_l = min(A_sl/(b_w·d) ; 0,02)
σ_cp = min(N_Ed/A_c ; 0,2·f_cd)      N_Ed > 0 przy ściskaniu, rozciąganie obniża nośność
v_min = 0,035·k^(3/2)·f_ck^(1/2)     (6.3N)
```

- f_ck w MPa, **nie f_cd**. W potędze 1/3 jest liczba 100·ρ_l·f_ck.
- b_w to najmniejsza szerokość w strefie rozciąganej.
- A_sl to tylko pręty rozciągane przedłużone o co najmniej l_bd + d poza rozważany przekrój (rys. 6.3).
- Gdy V_Ed ≤ V_Rd,c, nadal obowiązuje zbrojenie minimalne 9.2.2 (6.2.1(4)). Wyjątki: płyty i elementy drugorzędne, np. nadproża o rozpiętości ≤ 2 m.

### 5.2. Strzemiona pionowe, 6.2.3(3)

```
V_Rd,s   = (A_sw/s)·z·f_ywd·cot θ                              (6.8)
V_Rd,max = α_cw·b_w·z·ν_1·f_cd/(cot θ + tan θ)                 (6.9)
V_Rd     = min(V_Rd,s ; V_Rd,max)            z = 0,9·d (bez siły osiowej)
warunek: A_sw·f_ywd/(b_w·s) ≤ 0,5·α_cw·ν_1·f_cd                (6.12), dla cot θ = 1
```

A_sw to suma **wszystkich ramion** strzemienia. V_Rd,c nie dodaje się do V_Rd,s.

α_cw = 1 dla konstrukcji niesprężonych, więc dla zwykłej belki zawsze 1. Dalsze wartości zależą od średniego ściskania σ_cp (6.11N): (1 + σ_cp/f_cd) dla 0 < σ_cp ≤ 0,25f_cd; 1,25 dla 0,25f_cd < σ_cp ≤ 0,5f_cd; 2,5(1 − σ_cp/f_cd) dla 0,5f_cd < σ_cp < f_cd.

Wariant (6.10N): gdy naprężenie w strzemionach jest poniżej 0,8·f_yk, wolno przyjąć ν_1 = 0,6 dla f_ck ≤ 60 albo max(0,9 − f_ck/200; 0,5) powyżej, ale wtedy w (6.8) f_ywd = 0,8·f_ywk. Zalecam wyłączyć domyślnie.

### 5.3. Dobór kąta θ `[wyprowadzone]` z (6.8), (6.9)

**Sprawdzenie nośności przy znanych strzemionach.** Największe V_Rd daje kąt, dla którego V_Rd,s = V_Rd,max:

```
cot θ* = √( b_w·s·ν_1·α_cw·f_cd/(A_sw·f_ywd·sin α) − 1 )      (działa też dla strzemion ukośnych)
cot θ  = min(max(cot θ* ; 1,0) ; 2,0)                          potem V_Rd = min(V_Rd,s ; V_Rd,max)
```

Wyrażenie pod pierwiastkiem ujemne oznacza przezbrojenie, przyjmij cot θ = 1.

**Wymiarowanie dla V_Ed.** Najmniej strzemion daje największy dopuszczalny cot θ:

```
s2 = 2·V_Ed/(α_cw·ν_1·f_cd·b_w·z);   s2 > 1 → przekrój za mały (V_Ed > V_Rd,max przy 45°)
θ = 0,5·arcsin(s2);   cot θ = min(cot(θ) ; 2,0);   A_sw/s = V_Ed/(z·f_ywd·cot θ)
```

Większy cot θ zmniejsza strzemiona, ale zwiększa siłę w zbrojeniu podłużnym i długość zakotwienia (5.6). Pokaż to użytkownikowi, zamiast po cichu brać 2,0.

### 5.4. Strzemiona ukośne i pręty odgięte, 6.2.3(4)

```
V_Rd,s   = (A_sw/s)·z·f_ywd·(cot θ + cot α)·sin α                 (6.13)
V_Rd,max = α_cw·b_w·z·ν_1·f_cd·(cot θ + cot α)/(1 + cot²θ)         (6.14)
45° ≤ α ≤ 90° (9.2.2(1));   A_sw,max: A_sw·f_ywd/(b_w·s) ≤ 0,5·α_cw·ν_1·f_cd/sin α   (6.15)
```

- s to rozstaw mierzony wzdłuż belki. Dla pojedynczego pakietu prętów odgiętych trzeba przyjąć długość, na której działa. Chodor przyjmuje milcząco s = z.
- Strzemiona i pręty odgięte: sumuj V_Rd,s przy tym samym θ. Co najmniej 50% potrzebnego zbrojenia na ścinanie to strzemiona (β_3, 9.2.2(4)).
- Zakotwienie pręta odgiętego: ≥ 1,3·l_bd w strefie rozciąganej, ≥ 0,7·l_bd w ściskanej (9.2.1.3(4)).

### 5.5. Strefa przypodporowa

- Obciążenie głównie równomierne: zbrojenia nie trzeba sprawdzać bliżej niż d od **lica** podpory, ale obliczone tam strzemiona prowadzi się do podpory (6.2.1(8)).
- **V_Rd,max sprawdza się przy podporze**, z pełną siłą, bez redukcji (6.2.1(8)).
- Siła skupiona na górze belki, 0,5d ≤ a_v ≤ 2d od lica: **udział tej siły** w V_Ed mnoży się przez β = a_v/(2d), dla a_v < 0,5d bierze się a_v = 0,5d (6.2.2(6), 6.2.3(8)). Podpora bezpośrednia, zbrojenie podłużne w pełni zakotwione na podporze.
- Przy tej redukcji strzemiona sprawdza się warunkiem V_Ed,red ≤ A_sw·f_ywd·sin α (6.19), licząc tylko strzemiona w środkowych 0,75·a_v.
- Bez strzemion, siła nieredukowana: V_Ed ≤ 0,5·b_w·d·ν·f_cd (6.5).
- Bez skoków V_Ed zbrojenie na odcinku l = z·cot θ można liczyć na najmniejszą V_Ed w tym odcinku (6.2.3(5)). Tak działa polska metoda podziału odcinka na l_s z PED.
- Obciążenie przyłożone do dołu przekroju wymaga dodatkowego podwieszenia (6.2.1(9)).

### 5.6. Siła podłużna od ścinania

```
ΔF_td = 0,5·V_Ed·(cot θ − cot α)                 (6.18)
F_td  = M_Ed/z + ΔF_td ≤ M_Ed,max/z              (M_Ed,max tego samego znaku na długości belki)
a_l   = z·(cot θ − cot α)/2                      (9.2), przesunięcie wykresu momentów
a_l   = d                                        elementy bez zbrojenia na ścinanie, 6.2.2(5)
F_Ed  = |V_Ed|·a_l/z + N_Ed                      (9.3), siła do zakotwienia na podporze skrajnej
```

Stosuj **albo** ΔF_td, **albo** a_l, nigdy obu naraz.

### 5.7. Połączenie półki ze środnikiem, 6.2.4

```
v_Ed = ΔF_d/(h_f·Δx)                                     (6.20)
A_sf·f_yd/s_f ≥ v_Ed·h_f/cot θ_f                         (6.21)
v_Ed ≤ ν·f_cd·sin θ_f·cos θ_f                            (6.22)
cot θ_f: 1,0 do 2,0 półka ściskana; 1,0 do 1,25 półka rozciągana
v_Ed ≤ 0,4·f_ctd → dodatkowe zbrojenie niepotrzebne      6.2.4(6)
```

- ΔF_d to przyrost siły w półce po **jednej** stronie środnika. Δx ≤ połowa odległości między M = 0 i M_max, a przy siłach skupionych ≤ ich rozstaw.
- Praktycznie: ΔF_d = ½·(b_eff − b_w)·min(x_eff; h_f)·f_c dla M na końcu odcinka. Alternatywa z siły poprzecznej: v_Ed = ½·(b_eff−b_w)/b_eff·V_Ed/(z·h_f), gdy x_eff ≤ h_f (tak liczy JRC).
- Z poprzecznym zginaniem płyty: A_sf = max(zbrojenie z 6.21; ½·zbrojenie z 6.21 + zbrojenie na zginanie) (6.2.4(5)).

## 6. Skręcanie (6.3) `[sprawdzone]` (EN s. 94-96)

### 6.1. Przekrój zastępczy

```
t_ef = A/u,  lecz ≥ 2·c_osi,  a dla przekroju pustego ≤ rzeczywista grubość ścianki
A = b·h,  u = 2(b + h)                   z obrysu zewnętrznego, razem z otworem
A_k = (b − t_ef)·(h − t_ef)              u_k = 2·(b + h − 2·t_ef)
```

c_osi to odległość krawędzi od **osi prętów podłużnych**, nie otulina. Przekrój litej wąskiej belki może dać b ≤ t_ef, wtedy przerwij z komunikatem.

### 6.2. Nośności

```
T_Rd,c   = 2·A_k·t_ef·f_ctd                                      z (6.26) przy τ = f_ctd
T_Rd,max = 2·ν·α_cw·f_cd·A_k·t_ef·sin θ·cos θ                     (6.30)
         = 2·ν·α_cw·f_cd·A_k·t_ef·cot θ/(1 + cot²θ)
A_sw1/s  = T_Ed/(2·A_k·f_ywd·cot θ)            JEDNO ramię        z (6.26), (6.27), (6.8)
ΣA_sl    = T_Ed·u_k·cot θ/(2·A_k·f_yd)         całe zbrojenie     (6.28)
```

Norma nie podaje symbolu T_Rd,s. Z równań powyżej `[wyprowadzone]`:

```
T_Rd,s = min{ 2·A_k·(A_sw1/s)·f_ywd·cot θ ;  2·A_k·ΣA_sl·f_yd/(u_k·cot θ) }
największe, gdy cot²θ = (ΣA_sl·f_yd/u_k)/((A_sw1/s)·f_ywd), po obcięciu do [1; 2]
T_Rd = min(T_Rd,s ; T_Rd,max)
```

### 6.3. Ścinanie ze skręcaniem

```
T_Ed/T_Rd,max + V_Ed/V_Rd,max ≤ 1,0                               (6.29), to samo θ w obu
T_Ed/T_Rd,c + V_Ed/V_Rd,c ≤ 1,0  → wystarcza zbrojenie minimalne  (6.31), tylko przekroje lite, zbliżone do prostokąta
strzemiona: na jedno zewnętrzne ramię A_sw,V/(n·s) + A_sw1/s
            suma dla strzemion dwuciętych: A_sw/s = A_sw,V/s + 2·A_sw1/s
```

- W V_Rd,max wolno użyć pełnej szerokości litego środnika. Dla skrzynki sprawdzaj najbardziej obciążoną ściankę: V_i = V_Ed/2 + T_Ed·z_i/(2·A_k), b_w = t (przykład ECP 6.6).
- Przy strzemionach czterociętych skręcanie przejmują tylko ramiona obwodowe `[wyprowadzone]` z modelu cienkościennego.
- Dobór wspólnego θ: przyjmij τ = V_Ed/(b_w·z) + T_Ed/(2·A_k·t_ef), θ = 0,5·arcsin(2τ/(ν·f_cd)), ogranicz i **zawsze sprawdź (6.29)**. Tak robią Structville i Chodor.

### 6.4. Skręcanie ze zginaniem

- W pasie rozciąganym A_sl od skręcania dodaje się do zbrojenia na zginanie. W ściskanym można je zmniejszyć proporcjonalnie do siły ściskającej (6.3.2(3)).
- Praktycznie: podziel ΣA_sl na boki proporcjonalnie do długości. Dolny bok i dolne części boków dolicz do A_s1. W pasie ściskanym odejmij M_Ed/(z·f_yd), nie mniej niż 0 `[wyprowadzone]`.
- Pełny warunek w pasie rozciąganym: A_s1 ≥ [M_Ed/z + ΔF_td + udział siły podłużnej od T]/f_yd.
- Skręcanie skrępowane w przekrojach litych i zamkniętych zwykle pomija się (6.3.3(1)).

### 6.5. Przekrój teowy, 6.3.1(3)-(5)

Podziel na prostokąty, każdy z własnym t_ef, A_k, u_k. Nośności się sumuje, T_Ed rozdziela proporcjonalnie do sztywności na skręcanie bez zarysowania. Sztywność prostokąta b ≤ h: I_t = b³·h/3·[1 − 0,63·(b/h)·(1 − b⁴/(12h⁴))] `[z pamięci]`. Bezpieczne uproszczenie: całe T na środnik b_w×h.

### 6.6. Kiedy liczyć skręcanie

Skręcanie równowagi (statyka go wymaga): pełne sprawdzenie. Skręcanie zgodności w układach niewyznaczalnych: zwykle pomijane w nośności, wystarcza zbrojenie minimalne z 7.3 i 9.2 (6.3.1(1)P, (2)).

## 7. Zakotwienia i zakłady (8.4, 8.7) `[sprawdzone]` (EN s. 132-140)

```
f_bd = 2,25·η_1·η_2·f_ctd                 (8.2)    f_ctk,0,05 w f_ctd nie większe niż dla C60/75 (3,1 MPa)
η_1 = 1,0 warunki dobre, 0,7 pozostałe    η_2 = 1,0 dla ø ≤ 32, (132 − ø)/100 dla ø > 32
l_b,rqd = (ø/4)·(σ_sd/f_bd)               (8.3)    σ_sd = naprężenie na początku zakotwienia
l_bd = α_1·α_2·α_3·α_4·α_5·l_b,rqd ≥ l_b,min       (8.4)    przy czym α_2·α_3·α_5 ≥ 0,7   (8.5)
l_b,min = max(0,3·l_b,rqd ; 10ø ; 100)    rozciąganie (8.6)
l_b,min = max(0,6·l_b,rqd ; 10ø ; 100)    ściskanie   (8.7)
l_0  = α_1·α_2·α_3·α_5·α_6·l_b,rqd ≥ l_0,min       (8.10), bez α_4
l_0,min = max(0,3·α_6·l_b,rqd ; 15ø ; 200)         (8.11)
```

**Warunki dobre** (rys. 8.2): pręt nachylony 45 do 90°, albo h ≤ 250, albo 250 < h ≤ 600 i pręt w dolnych 250 mm, albo h > 600 i pręt co najmniej 300 mm od górnej powierzchni. Górne zbrojenie nad podporą belki jest więc zwykle w warunkach złych.

| Współczynnik (tabl. 8.2) | Rozciąganie | Ściskanie |
|---|---|---|
| α_1 kształt | 1,0 prosty. Hak, zagięcie, pętla: 0,7 gdy c_d > 3ø, inaczej 1,0 | 1,0 |
| α_2 otulina | prosty: 1 − 0,15(c_d − ø)/ø. Zagięty: 1 − 0,15(c_d − 3ø)/ø. Oba w granicach 0,7 do 1,0 | 1,0 |
| α_3 pręty poprzeczne niespojone | 1 − K·λ, granice 0,7 do 1,0 | 1,0 |
| α_4 pręty poprzeczne spojone | 0,7 | 0,7 |
| α_5 docisk p [MPa] | 1 − 0,04·p, granice 0,7 do 1,0 | brak |
| α_6 (tabl. 8.3) | udział <25%: 1,0. 33%: 1,15. 50%: 1,4. >50%: 1,5, pośrednie interpoluj | jak obok |

- c_d (rys. 8.3): pręty proste min(a/2; c_1; c), zagięte min(a/2; c_1), pętle c. a to odstęp w świetle.
- λ = (ΣA_st − ΣA_st,min)/A_s, ΣA_st,min = 0,25·A_s dla belek, a przy zakładzie 1,0·A_s·(σ_sd/f_yd). K = 0,1 dla pręta w narożu strzemienia, 0,05 gdy pręt poprzeczny jest między prętem a powierzchnią, 0 gdy jest po wewnętrznej stronie.
- Wzór α_6 = √(ρ_1/25) daje dla 50% wartość 1,414, tablica 1,4. JRC używa tablicy.
- ρ_1 to udział prętów łączonych w pasie ±0,65·l_0 od środka zakładu.
- Uproszczenie dla haków: l_b,eq = α_1·l_b,rqd (8.4.4(2)).
- Zakłady: odstęp łączonych prętów w świetle ≤ 4ø i ≤ 50 mm, inaczej wydłuż l_0 o nadwyżkę. Sąsiednie zakłady przesunięte o ≥ 0,3·l_0, odstęp ≥ 2ø i ≥ 20 mm. W jednej warstwie wolno łączyć 100%, w kilku warstwach 50% (8.7.2).
- Zbrojenie poprzeczne w zakładzie: dla ø < 20 lub udziału < 25% wystarcza istniejące, inaczej ΣA_st ≥ A_s jednego pręta (8.7.4.1).
- Trzpień gięcia: 4ø dla ø ≤ 16, 7ø dla ø > 16 (tabl. 8.1N).
- Strzemiona (rys. 8.5): hak z odcinkiem ≥ 5ø i ≥ 50 mm, zagięcie 90° z odcinkiem ≥ 10ø i ≥ 70 mm, pręt wewnątrz zagięcia.

## 8. Warunki konstrukcyjne belek (8.2, 9.2) `[sprawdzone]` (EN s. 131, 152-158)

| Warunek | Wzór | Punkt |
|---|---|---|
| A_s,min rozciągane | max(0,26·f_ctm/f_yk; 0,0013)·b_t·d, b_t = średnia szerokość strefy rozciąganej, dla T z półką ściskaną b_w | (9.1N) |
| mniej niż A_s,min | traktuj jak niezbrojony (rozdz. 12) | 9.2.1.1(2) |
| A_s,max | 0,04·A_c osobno dla rozciąganego i ściskanego, poza zakładami | 9.2.1.1(3) |
| odstęp prętów w świetle | ≥ max(ø; d_g + 5; 20 mm), poziomo i pionowo, warstwy w jednej linii | 8.2(2), (3) |
| moment na podporze swobodnej w konstrukcji monolitycznej | ≥ 0,15·M_przęsło | 9.2.1.2(1) |
| dolne pręty do podpory skrajnej i pośredniej | ≥ 0,25·A_s przęsła | 9.2.1.4(1), 9.2.1.5(1) |
| zakotwienie na podporze pośredniej | ≥ 10ø (pręty proste) | 9.2.1.5(2) |
| ρ_w = A_sw/(s·b_w·sin α) | ≥ 0,08·√f_ck/f_yk | (9.4), (9.5N) |
| rozstaw podłużny strzemion | ≤ 0,75d(1 + cot α) | (9.6N) |
| rozstaw prętów odgiętych | ≤ 0,6d(1 + cot α) | (9.7N) |
| rozstaw ramion w poprzek | ≤ min(0,75d; 600) | (9.8N) |
| strzemiona na skręcanie | zamknięte, α = 90°, s ≤ min(**u**/8; 0,75d; b; h) | 9.2.3(1), (3) |
| pręty podłużne na skręcanie | co najmniej 1 w każdym narożu, rozstaw ≤ 350 mm | 9.2.3(4) |
| belka oparta na belce | dodatkowe strzemiona podwieszające na pełną reakcję | 9.2.5 |

Belka to element o rozpiętości ≥ 3h, krótsze to tarcze (5.3.1(3)) i ten silnik ich nie obejmuje.

## 9. Pułapki przy programowaniu

1. **f_ck czy f_cd.** V_Rd,c i ρ_w,min używają f_ck. V_Rd,max i T_Rd,max używają f_cd.
2. **Jednostki A_sw/s.** 1 mm²/mm = 10 cm²/m. Chodor pomylił się o rząd wielkości.
3. **Ramiona strzemion.** A_sw w ścinaniu to wszystkie ramiona, w skręcaniu jedno.
4. **f_ywd, nie f_yk** w V_Rd,s. Pomyłka zaniża zbrojenie o 13%.
5. **Wspólne θ.** Prota liczy V_Rd,max przy 45°, a T_Rd,max przy 21,8° i dostaje 0,77 zamiast 0,84.
6. **u czy u_k.** Rozstaw strzemion na skręcanie liczy się z obwodu zewnętrznego u. Trzy z pięciu sprawdzonych źródeł używają u_k (bezpiecznie, ale niezgodnie z tekstem).
7. **Limit 0,2·l_0 w b_eff.** Decyduje zwłaszcza nad podporą, gdzie l_0 jest małe.
8. **z ≤ 0,95d** to zwyczaj brytyjski. Nie ma go w EC2 ani w NA. Nie wbudowuj.
9. **α_cc = 0,85 przy zginaniu i 1,0 przy ścinaniu** to też praktyka brytyjska. W Polsce wszędzie 1,0.
10. **Zmiana znaku momentu.** Po zmianie znaku zamieniają się pas ściskany, d, A_sl, b dla zginania i warunki przyczepności. Licz wszystko od krawędzi ściskanej.
11. **Stal ze wzmocnieniem i mało zbrojenia.** Gdy decyduje ε_ud, krawędź betonu nie osiąga ε_cu i blok λ, η traci podstawę. Użyj paraboli z prostokątem.
12. **ε_cu3 maleje z klasą betonu.** Stałe 3,5‰ dla C90 zawyża ξ_eff,lim z 0,381 do 0,432.
13. **Nieciągłość w V_Rd.** Przejście przez V_Rd,c zmienia model na kratownicowy, więc wykres nośności może skoczyć. Pokaż osobno V_Rd,c, V_Rd,s i V_Rd,max.
14. **Redukcja β** dotyczy tylko sił skupionych blisko podpory, a V_Rd,max sprawdza się bez niej. Przy przesuwaniu siły na żywo przypadki a_v < 0,5d i a_v > 2d muszą być ciągłe: β = 0,25 i β = 1.
15. **Suma a_l i ΔF_td** to podwójne liczenie tego samego.
16. **A_sl w V_Rd,c** wymaga zakotwienia l_bd + d za przekrojem. Przy prętach urywanych nie wolno brać całego zbrojenia z przęsła.
17. **Kolejność ograniczeń cot θ.** Najpierw oblicz, potem obetnij do [1; 2], na końcu licz V_Rd,max dla obciętej wartości.
18. **Zaokrąglenia.** Nie zaokrąglaj wartości pośrednich. JRC przez zaokrąglenie K = 0,454 do 0,45 traci 2,5% A_s2.
19. **Naprężenie w zbrojeniu ściskanym.** Przy małym x pręty górne mogą nie płynąć, a przy x < d_2 są rozciągane. Metoda ogólna z 4.6 obsługuje to sama.

## 10. Przykłady obliczeniowe i weryfikacja

Plik [`przyklady-obliczeniowe.json`](dane/przyklady-obliczeniowe.json): **105 przykładów** z 9 źródeł, w tym 29 z γ_C = 1,4. Porównano 156 wyników końcowych.

| Typ | Liczba | | Typ | Liczba |
|---|---:|---|---|---:|
| zginanie pojedynczo zbrojone | 14 | | ścinanie ze strzemionami pionowymi | 29 |
| zginanie podwójnie zbrojone | 5 | | strzemiona ukośne / pręty odgięte | 1 / 1 |
| przekrój teowy | 8 | | półka ze środnikiem | 5 |
| zginanie z siłą osiową (C30, C90) | 6 | | skręcanie | 3 |
| szerokość efektywna | 6 | | skręcanie ze ścinaniem | 5 |
| ścinanie bez strzemion | 11 | | zakotwienie / zakład | 7 / 4 |

**Wynik: PASS.** 141 wyników bez udowodnionego błędu źródła: średnia bezwzględna odchyłka 0,29%, największa 2,68%, 132 z nich do 1%. Pozostałe 15 wyników, w 13 przykładach, to błędy źródeł, każdy z wyjaśnieniem.

Skrypt liczy tylko z pól `dane` i `wspolczynniki`, nie używa wyniku źródła. Sprawdziłem też sam skrypt: po celowym zepsuciu wyniku, γ_C, f_ck, adresu źródła i opisu błędu za każdym razem zwracał błąd.

**Jak używać jako testów:**

- `status = zgodny` (75): porównuj z `wynik_zrodla` w granicach `tolerancja_proc`.
- `status = inna_konwencja` (17): test z podanymi `wspolczynniki` ma dać `wynik_zrodla`. Po nałożeniu `korekta_do_normy` ma dać `wynik_wg_normy`.
- `status = blad_w_zrodle` (13): klucze z `bledy_zrodla` porównuj z `obliczenie_wlasne`, pozostałe ze źródłem.
- `wynik_wg_normy` nadal używa γ_C, α_cc i limitu cot θ ze źródła. To nie jest wynik polski.

### 10.1. Błędy znalezione w źródłach

| Przykład | Co jest źle | Źródło | Poprawnie |
|---|---|---:|---:|
| JRC-beff-os2-podpora | pominięty limit 0,2·l_0 | 1828 mm | 1105 mm |
| JRC-beff-osB-przeslo | pominięty limit 0,2·l_0 | 2695 mm | 2290 mm |
| TCC-beff-4.3-BC | limit 0,2·l_0 tylko z jednej strony | 4320 mm | 4100 mm |
| TCC-4.3-scinanie-A | V_Rd,max bez mnożnika 0,9 | 2089,5 kN | 1883 kN |
| TCC-3.3-scinanie-B | ν i f_cd wzięte dla C30 zamiast C35 | 127,6 kN | 145,6 kN |
| TCC-3.2-lbd | dzielenie przez f_ctd zamiast f_bd | 183 mm | 120 mm |
| CHO-S1 | v_Ed bez mnożnika 0,9 | 0,869 mm²/mm | 0,964 |
| CHO-S2 | f_yk zamiast f_ywd | 0,825 mm²/mm | 0,946 |
| CHO-S5 | jednostki A_sw/s | 2,35 mm²/mm | 0,235 |
| PRO-2-zginanie | błąd rachunkowy w A_s1 | 1738 mm² | 1782 mm² |
| PRO-3-zginanie | półka 120 mm przy bloku 116 mm | A_s2 = 253 mm² | 344 mm² |
| PRO-3-TV | ramię 0,9d zamiast z_i, V_Rd,c z innego miejsca | 0,75; 2,95 | 0,78; 2,78 |
| STA-skrecanie | T_Rd,max niezgodne z podstawieniem | 94,44 kNm | 96,43 kNm |

Poza tym:

- **Cała seria ECP 6.4 do 6.7** używa ν = 0,7(1 − f_ck/250), a dla C90 wartości 0,512, która nie wynika z żadnego z tych wzorów. Z ν wg normy przykład 6.4 wymaga strzemion o 29 do 60% więcej.
- **JRC-VRdc-osB**: w druku podstawiono 16,7 MPa zamiast 25, ale wynik 69 kN jest poprawny.
- **ECP 6.7** liczy k z h zamiast z d.

### 10.2. Tabela odchyłek

Odchyłka = 100·(własne/źródło − 1). Jednostki jak w pliku: kN, kNm, mm, mm², mm²/mm.

| Przykład | Wielkość | Źródło | Własne | Odchyłka % | Uwaga |
|---|---|---:|---:|---:|---|
| TCC-4.1-przeslo | A_s1 | 1255 | 1252.5 | -0.20 |  |
| TCC-4.1-podpora | A_s1 | 1338 | 1329.2 | -0.66 |  |
| TCC-3.1-plyta | A_s1 | 594 | 597.08 | +0.52 |  |
| TCC-4.3-podpora | A_s1 | 6770 | 6775.8 | +0.09 |  |
| PED-1-przeslo | A_s1 | 2861 | 2857.1 | -0.13 |  |
| PED-2-podpora | A_s1 | 1570 | 1573.5 | +0.22 |  |
| JRC-os2-podpora | A_s1 | 947 | 947.64 | +0.07 |  |
| PRO-1-zginanie | A_s1 | 1018 | 1018.3 | +0.03 |  |
| PED-1-nosnosc-6fi25 | M_Rd | 714.9 | 714.74 | -0.02 |  |
| PED-1-nosnosc-5fi25 | M_Rd | 608.1 | 607.97 | -0.02 |  |
| PED-1-nosnosc-4fi25 | M_Rd | 496.3 | 496.25 | -0.01 |  |
| PED-1-nosnosc-3fi25 | M_Rd | 379.9 | 379.8 | -0.03 |  |
| PED-1-nosnosc-2fi25 | M_Rd | 258.2 | 258.16 | -0.01 |  |
| PED-6-bez-As2 | M_Rd | 600 | 601.14 | +0.19 |  |
| TCC-4.2-podporaB | A_s2 | 1784 | 1785.7 | +0.09 |  |
| TCC-4.2-podporaB | A_s1 | 5164 | 5170.3 | +0.12 |  |
| JRC-osB-podpora | A_s2 | 605 | 620.21 | +2.51 |  |
| JRC-osB-podpora | A_s1 | 1899 | 1914 | +0.79 |  |
| JRC-zebro-podpora | A_s2 | 253 | 252.61 | -0.15 |  |
| JRC-zebro-podpora | A_s1 | 882 | 881.89 | -0.01 |  |
| PED-6-nosnosc | M_Rd | 638 | 637.97 | -0.00 |  |
| PRO-2-zginanie | A_s2 | 224 | 228.9 | +2.19 |  |
| PRO-2-zginanie | A_s1 | 1738 | 1781.5 | +2.50 | błąd źródła |
| TCC-4.2-AB-1warstwa | A_s1 | 4037 | 4033.9 | -0.08 |  |
| TCC-4.2-AB-2warstwy | A_s1 | 4158 | 4160.7 | +0.07 |  |
| TCC-4.3-AB | A_s1 | 5835 | 5866.8 | +0.54 |  |
| JRC-os2-przeslo | A_s1 | 556 | 556.28 | +0.05 |  |
| JRC-osB-przeslo | A_s1 | 1108 | 1102.5 | -0.50 |  |
| PED-2-przeslo | A_s1 | 2823 | 2817.2 | -0.20 |  |
| PED-5-nosnosc | M_Rd | 639 | 640.77 | +0.28 |  |
| PRO-3-zginanie | A_s2 | 253 | 343.67 | +35.84 | błąd źródła |
| PRO-3-zginanie | A_s1 | 4815 | 4796.6 | -0.38 |  |
| TCC-beff-4.2-AB | b_eff | 1780 | 1780 | +0.00 |  |
| TCC-beff-4.3-AB | b_eff | 4507 | 4507.5 | +0.01 |  |
| TCC-beff-4.3-BC | b_eff | 4320 | 4100 | -5.09 | błąd źródła |
| JRC-beff-os2-przeslo | b_eff | 2611 | 2611.2 | +0.01 |  |
| JRC-beff-os2-podpora | b_eff | 1828 | 1105 | -39.55 | błąd źródła |
| JRC-beff-osB-przeslo | b_eff | 2695 | 2290 | -15.03 | błąd źródła |
| ECP-6.1-N600 | M_Rd | 2031 | 2036.5 | +0.27 |  |
| ECP-6.1-N2000 | M_Rd | 2524 | 2525.6 | +0.06 |  |
| ECP-6.1-N5000 | M_Rd | 2606 | 2608.2 | +0.08 |  |
| ECP-6.2-N1500 | M_Rd | 4194 | 4196.9 | +0.07 |  |
| ECP-6.2-N5000 | M_Rd | 5403 | 5409 | +0.11 |  |
| ECP-6.2-N10000 | M_Rd | 5514 | 5511.7 | -0.04 |  |
| TCC-3.3-VRdc-A | V_Rdc | 27.8 | 27.652 | -0.53 |  |
| TCC-3.3-VRdc-B | V_Rdc | 29.2 | 29.413 | +0.73 |  |
| JRC-VRdc-os2 | V_Rdc | 47.9 | 47.902 | +0.00 |  |
| JRC-VRdc-osB | V_Rdc | 69 | 69.443 | +0.64 |  |
| PED-1-VRdc-A | V_Rdc | 168 | 168.35 | +0.21 |  |
| PED-1-VRdc-B | V_Rdc | 118 | 116.73 | -1.08 |  |
| PED-2-VRdc-A | V_Rdc | 139 | 136.78 | -1.59 |  |
| PED-2-VRdc-B | V_Rdc | 103 | 104.39 | +1.35 |  |
| PRO-1-VRdc | V_Rdc | 80.05 | 80.05 | -0.00 |  |
| PRO-3-VRdc | V_Rdc | 91.056 | 91.243 | +0.21 |  |
| ECP-6.7-VRdc | V_Rdc | 82.0 | 82.173 | +0.21 |  |
| ECP-6.4-nosnosc-C30 | V_Rds | 380 | 380.3 | +0.08 |  |
| ECP-6.4-nosnosc-C60 | V_Rds | 560 | 559.47 | -0.09 |  |
| ECP-6.4-nosnosc-C90 | V_Rds | 701 | 700.29 | -0.10 |  |
| ECP-6.4-wymiarowanie-C30 | Asw_s | 1.263 | 1.2613 | -0.13 |  |
| ECP-6.4-wymiarowanie-C60 | Asw_s | 1.5 | 1.4989 | -0.08 |  |
| ECP-6.4-wymiarowanie-C90 | Asw_s | 1.82 | 1.8173 | -0.15 |  |
| ECP-6.4b-nosnosc-C30 | V_Rds | 387 | 387.26 | +0.07 |  |
| ECP-6.4b-nosnosc-C60 | V_Rds | 580 | 580.56 | +0.10 |  |
| ECP-6.4b-nosnosc-C90 | V_Rds | 731 | 730.87 | -0.02 |  |
| ECP-6.4b-wymiarowanie-C30 | Asw_s | 1.135 | 1.1352 | +0.02 |  |
| ECP-6.4b-wymiarowanie-C60 | Asw_s | 1.35 | 1.349 | -0.08 |  |
| ECP-6.4b-wymiarowanie-C90 | Asw_s | 1.63 | 1.6356 | +0.34 |  |
| ECP-6.5-ukosne | V_Rds | 605.4 | 606.65 | +0.21 |  |
| TCC-4.1-scinanie-B | Asw_s | 0.454 | 0.45447 | +0.10 |  |
| TCC-4.2-scinanie-A | Asw_s | 0.76 | 0.7571 | -0.38 |  |
| TCC-4.2-scinanie-A | V_Rdmax | 790 | 790.31 | +0.04 |  |
| TCC-4.2-scinanie-B | Asw_s | 1.96 | 1.9587 | -0.07 |  |
| TCC-4.2-scinanie-B | V_Rdmax | 963.4 | 962.3 | -0.11 |  |
| TCC-4.3-scinanie-A | Asw_s | 1.36 | 1.365 | +0.37 |  |
| TCC-4.3-scinanie-A | V_Rdmax | 2089.5 | 1883.2 | -9.87 | błąd źródła |
| TCC-3.3-scinanie-B | Asw_s | 0.158 | 0.15813 | +0.08 |  |
| TCC-3.3-scinanie-B | V_Rdmax | 127.6 | 145.56 | +14.07 | błąd źródła |
| JRC-scinanie-os2 | Asw_s | 0.317 | 0.31744 | +0.14 |  |
| JRC-scinanie-os2 | V_Rdmax | 259.8 | 259.76 | -0.02 |  |
| JRC-scinanie-osB | Asw_s | 0.72 | 0.71805 | -0.27 |  |
| PED-1-strzemiona-1 | s | 96 | 95.743 | -0.27 |  |
| PED-1-strzemiona-2 | s | 106 | 105.54 | -0.43 |  |
| PED-1-strzemiona-3 | s | 155 | 155.31 | +0.20 |  |
| PED-1-strzemiona-4 | s | 205 | 205.28 | +0.14 |  |
| PED-2-strzemiona-1 | s | 202 | 202.07 | +0.04 |  |
| PED-2-strzemiona-2 | s | 281 | 281.01 | +0.00 |  |
| CHO-S1 | Asw_s | 0.869 | 0.96449 | +10.99 | błąd źródła |
| CHO-S2 | Asw_s | 0.825 | 0.94575 | +14.64 | błąd źródła |
| CHO-S3a | s | 93 | 92.136 | -0.93 |  |
| CHO-S3b-odgiete | V_Rds | 300.5 | 301.31 | +0.27 |  |
| CHO-S3b-strzemiona | s | 258 | 257.41 | -0.23 |  |
| JRC-polka-A | v_Ed | 0.87 | 0.86669 | -0.38 |  |
| JRC-polka-A | Asf_s | 0.18 | 0.1794 | -0.33 |  |
| JRC-polka-C | v_Ed | 0.67 | 0.67395 | +0.59 |  |
| JRC-polka-B-lewa | v_Ed | 0.73 | 0.7293 | -0.10 |  |
| JRC-polka-B-prawa | v_Ed | 0.94 | 0.94114 | +0.12 |  |
| PED-2-polka | v_Ed | 1.09 | 1.1121 | +2.03 |  |
| PED-2-polka | v_Rdmax | 5.65 | 5.6571 | +0.13 |  |
| ACI-9.4.3 | T_Rdmax | 55.2 | 55.329 | +0.23 |  |
| ACI-9.4.3 | Asw_s_T | 0.359 | 0.35948 | +0.13 |  |
| ACI-9.4.3 | A_sl_T | 880 | 879.84 | -0.02 |  |
| ECP-6.7-TRdmax | T_Rdmax | 66 | 65.808 | -0.29 |  |
| ECP-6.7-TRdmax | V_Rdmax | 504 | 502.66 | -0.27 |  |
| ECP-6.7-TRdmax | T_Rdc | 20.4 | 20.947 | +2.68 |  |
| ECP-6.7-TRdmax | T_dop_przy_V | 20 | 19.986 | -0.07 |  |
| STA-skrecanie | T_Rdc | 25.8 | 25.714 | -0.33 |  |
| STA-skrecanie | A_sl_T | 483 | 483 | +0.00 |  |
| STA-skrecanie | Asw_s_T | 0.345 | 0.345 | +0.00 |  |
| STA-skrecanie | T_Rdmax | 94.44 | 96.429 | +2.11 | błąd źródła |
| STR-TV | T_Rdmax | 94.0 | 94.029 | +0.03 |  |
| STR-TV | V_Rdmax | 555.6 | 555.58 | -0.00 |  |
| STR-TV | wyt_629 | 0.99 | 0.98991 | -0.01 |  |
| STR-TV | T_Rdc | 41.6 | 41.64 | +0.10 |  |
| STR-TV | V_Rdc | 112.5 | 112.54 | +0.04 |  |
| STR-TV | wyt_631 | 3.32 | 3.3201 | +0.00 |  |
| STR-TV | A_sl_T | 1788 | 1788.3 | +0.02 |  |
| STR-TV | Asw_s_T | 0.188 | 0.18824 | +0.13 |  |
| CHO-S5 | T_Rdmax | 146.3 | 145.98 | -0.22 |  |
| CHO-S5 | V_Rdmax | 873.2 | 874.91 | +0.20 |  |
| CHO-S5 | wyt_629 | 0.634 | 0.63393 | -0.01 |  |
| CHO-S5 | T_Rdc | 46.8 | 46.714 | -0.18 |  |
| CHO-S5 | V_Rdc | 133.9 | 134.1 | +0.15 |  |
| CHO-S5 | wyt_631 | 2.86 | 2.8553 | -0.17 |  |
| CHO-S5 | Asw_s_T | 2.35 | 0.23531 | -89.99 | błąd źródła |
| CHO-S5 | Asw_s_V | 0.534 | 0.53538 | +0.26 |  |
| PRO-1-TV | T_Rdmax | 49.712 | 49.836 | +0.25 |  |
| PRO-1-TV | V_Rdmax | 601.14 | 602.08 | +0.16 |  |
| PRO-1-TV | wyt_629 | 0.77 | 0.76806 | -0.25 |  |
| PRO-1-TV | T_Rdc | 17.981 | 17.926 | -0.31 |  |
| PRO-1-TV | wyt_631 | 2.92 | 2.9228 | +0.10 |  |
| PRO-1-TV | A_sl_T | 1687 | 1684.5 | -0.15 |  |
| PRO-1-TV | Asw_s_T | 0.25 | 0.25522 | +2.09 |  |
| PRO-1-TV | Asw_s_suma | 0.73 | 0.74041 | +1.43 |  |
| PRO-3-TV | T_Rdmax | 49.283 | 49.406 | +0.25 |  |
| PRO-3-TV | V_Rdmax | 596.631 | 597.33 | +0.12 |  |
| PRO-3-TV | wyt_629 | 0.78 | 0.77463 | -0.69 |  |
| PRO-3-TV | T_Rdc | 17.85 | 17.771 | -0.44 |  |
| PRO-3-TV | wyt_631 | 2.95 | 2.7841 | -5.62 | błąd źródła |
| PRO-3-TV | A_sl_T | 1761 | 1758.4 | -0.15 |  |
| PRO-3-TV | Asw_s_T | 0.26 | 0.27368 | +5.26 | błąd źródła |
| PRO-3-TV | Asw_s_suma | 0.75 | 0.77915 | +3.89 | błąd źródła |
| ECP-6.6-skrzynka | Asw_s_sciana | 0.865 | 0.86961 | +0.53 |  |
| ECP-6.6-skrzynka | Asw_s_T | 0.348 | 0.34984 | +0.53 |  |
| ECP-6.6-skrzynka | A_sl_T | 6855 | 6828.7 | -0.38 |  |
| ECP-6.6-skrzynka | A_sl_V | 3198 | 3185.2 | -0.40 |  |
| TCC-4.2-lbd | l_bd | 731 | 730.67 | -0.05 |  |
| TCC-3.3-lbd | l_bd | 581 | 583.33 | +0.40 |  |
| TCC-3.2-lbd | l_bd | 183 | 120 | -34.43 | błąd źródła |
| TCC-3.3-l0 | l_0 | 1087 | 1087 | -0.00 |  |
| JRC-lbd-fi16-dobre | l_bd | 561 | 560.99 | -0.00 |  |
| JRC-lbd-fi16-zle | l_bd | 801 | 801.42 | +0.05 |  |
| JRC-lbd-fi12-dobre | l_bd | 375 | 375.34 | +0.09 |  |
| JRC-lbd-fi25-dobre | l_bd | 979 | 978.71 | -0.03 |  |
| JRC-l0-fi20-dobre-50 | l_0 | 1045 | 1045.3 | +0.03 |  |
| JRC-l0-fi16-zle-100 | l_0 | 1202 | 1202.1 | +0.01 |  |
| JRC-l0-fi14-dobre-33 | l_0 | 538 | 538.39 | +0.07 |  |

## 11. Czego nie znaleziono

- **Przekrój rzeczywiście teowy z obliczeniowym A_s2**: brak. PRO-3 okazał się przy poprawnym liczeniu pozornie teowy.
- **Stal z gałęzią wzmocnioną**: brak przykładu liczbowego. Wzór z 3.2 sprawdź testem granicznym (ε = ε_yd, ε_ud).
- **Wykres paraboliczno-prostokątny dla f_ck > 50**: brak. ECP 6.2 (C90) używa mimo opisu bloku prostokątnego. Zastępczo mam własne porównanie w 4.6.
- **Redukcja β = a_v/2d, przekrój T dzielony na prostokąty przy skręcaniu, wariant (6.10N), współczynniki α_3 i α_5**: brak przykładów w sprawdzonych źródłach.
- **Pręty odgięte i strzemiona ukośne**: po jednym przykładzie.
- Książek Knauffa, Designers' Guide oraz Mosley, Bungey i Hulse nie użyłem. Są płatne, a w sieci trafiłem tylko na opis księgarni i kopie w serwisach udostępniania plików.
- Płatnego tekstu PN-EN 1992-1-1:2008 i zmiany A1:2015-03 nie otwierałem.
- W statyka.info część strony ma znacznik treści płatnej. Użyłem tylko wartości spoza tego fragmentu.

## 12. Skrypty

W `.tmp/01-nosnosc/skrypty/` (katalog ignorowany przez git): `ec2.py` (wzory), `buduj.py` (dane), `sprawdz.py` (weryfikacja), `wartosci.py` (tabela 3.3 i kontrola G0, G1). Ponowne sprawdzenie:

```
python3 .tmp/01-nosnosc/skrypty/sprawdz.py research/dane/przyklady-obliczeniowe.json
```
