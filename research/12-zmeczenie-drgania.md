# 12. Obciążenia zmienne w czasie: zmęczenie, drgania, pełzanie, uderzenia, temperatura

Stan na 30.12.2026. `[sprawdzone]` = otworzyłem źródło, `[z pamięci]` = nie otworzyłem, `[obliczone]` = wynik własnego skryptu, `[wniosek]` = moja decyzja projektowa.
Skróty źródeł w nawiasach kwadratowych są rozwinięte na końcu. Jednostki: mm, MPa, kN, kNm, chyba że podano inaczej.

**Belka przykładowa** w tym raporcie: 300×500, swobodna 6 m, C30/37, 4φ20 dołem, 8 kN/m stałe plus ciężar własny, 10 kN/m użytkowe z ψ2 = 0,3, RH 50%. To nie jest `projektStartowy` z programu, bo tamten ma jeszcze siłę skupioną. **B6** to belka pod suwnicę z raportu 03.

Dane: `dane/zmeczenie-drgania.json` (krzywe S-N, współczynniki, kryteria), `dane/przyklady-zmeczenie-drgania.json` (42 przykłady i badania, 2 belki własne).

## 1. Najważniejsze ustalenia

1. **Współczynników λ z normy suwnicowej nie wolno użyć do prętów.** Tablica 2.12 w EN 1991-3 dotyczy stali profilowej. Dla klasy S4 podaje 0,50, a dla prętów prostych bezpieczna wartość to 0,86. W belce B6 wytężenie prętów wynosi 0,94, a z λ ze złej tablicy wychodziłoby 0,55. Wzór na λ dla prętów jest w p. 2.6.
2. **W belce pod suwnicę pierwsze mogą zawieść strzemiona.** Zagięcie o średnicy 4φ obniża wytrzymałość zmęczeniową pręta do 45%. W belce B6 strzemiona mają wytężenie 1,62, choć zwykłe ścinanie tylko 0,34.
3. **Wykres ugięcia w czasie da się zrobić z obecnego kodu i jest wiarygodny.** Ten sam sposób liczenia odtworzył ugięcia 12 elementów po 380 dniach z błędem od −17% do +12%.
4. **Skurcz to około jedna trzecia końcowego ugięcia** belki przykładowej: 9,7 mm bez skurczu, 14,6 mm ze skurczem. Po roku jest już 89% wartości końcowej.
5. **Zarysowanie obniża częstotliwość drgań belki przykładowej z 13,3 do 7,4 Hz.** Program musi pokazać obie wartości.
6. **W Polsce drgania nie mogą być „dokuczliwe dla ludzi” z mocy prawa**, a miarą jest PN-B-02171. Progi typu 3, 5 i 8,4 Hz są zwyczajowe.
7. **Granica pełzania liniowego zależy od wieku betonu.** Program porównuje dziś z 0,45·fck. Przy obciążeniu po 7 dniach granica dla C30/37 to 9,7, a nie 13,5 MPa.
8. **Przy upadku ciężaru mnożnik dynamiczny nie wystarcza.** Daje wartości rzędu 40 do 125. Trzeba liczyć energię, a program ma już krzywą obciążenie-ugięcie z próby do zniszczenia.

## 2. Zmęczenie (fatigue)

### 2.1. Kiedy trzeba sprawdzać

| Sytuacja | Czy sprawdzać | Podstawa |
|---|---|---|
| Belka pod suwnicę, most z dużym ruchem | tak | EC2 6.8.1(2) `[sprawdzone]` |
| Regularne cykle obciążenia, np. wózki widłowe, prasa | tak | EC2 6.8.1(2), EN 1991-1-1 3.3.1(3) `[sprawdzone]` |
| Zwykły strop, dach, nadproże | nie | „in special cases”, 6.8.1(1)P `[sprawdzone]` |

EC2 nie podaje liczby cykli. Dawna PN-B-03264:2002 wymagała sprawdzenia od 5·10⁵ powtórzeń, gdy obciążenie zmienne to co najmniej 60% całości [IZO] `[sprawdzone, źródło wtórne]`. Program może użyć tego progu jako podpowiedzi, nie jako reguły.

Polski załącznik nie zmienia żadnej wartości z 6.8 (NA.2.10) `[sprawdzone]`. Dwie rzeczy są jednak polskie: γC,fat = 1,4 (NA.2.2) i wymóg stali klasy C przy obciążeniach dynamicznych (NA.2.4). B500SP jest klasy C, B500A i B500B nie są.

### 2.2. Kombinacja (6.8.3) `[sprawdzone]`

```
E_min, E_max z:  ( suma Gk + psi1,1*Qk,1 + suma psi2,i*Qk,i )  +  Qfat        (6.67), (6.69)
```

W nawiasie są tylko obciążenia niecykliczne, w kombinacji częstej. Qfat to przejazd suwnicy lub pojazdu, γF,fat = 1,0. Silnik nie ma kombinacji częstej, ale ma ψ1 w tabeli oddziaływań.

### 2.3. Naprężenia (6.8.2) `[sprawdzone]`

- Zawsze przekrój przez rysę, bez betonu rozciąganego, także gdy moment jest mniejszy od rysującego.
- Zginanie: `Δσs = αe·ΔM·(d − xII)/III`, αe = Es/Ecm `[wniosek]`. Wpływ ukośnych rys: ΔM bierze się z przekroju odległego o a_l, tak jak w `sgnPrzesunieta` `[wniosek]`.
- Ścinanie: `tan θfat = √(tan θ) ≤ 1` (6.65), gdzie θ to kąt przyjęty w stanie granicznym nośności.
- Strzemiona: `Δσsw = ΔV·tan θfat·s/(Asw·z)` [DLU] `[sprawdzone]`.
- Skręcanie: EC2 nie podaje osobnego wzoru. Programy używają tej samej kratownicy z θfat [INF] `[sprawdzone]`:
  `Δσsw,T = ΔT·tan θfat·s/(2·Ak·Asw1)`, `Δσsl,T = ΔT·uk·cot θfat/(2·Ak·ΣAsl)` `[wniosek z 6.3.2]`. W ścianie, gdzie V i T się dodają, naprężenia się sumują.
- Największe naprężenie nie może przekroczyć fyd (6.8.4(3)P).

### 2.4. Krzywe S-N (tabl. 6.3N) `[sprawdzone]`

| Zbrojenie | N* | k1 | k2 | ΔσRsk | Obliczeniowo, /1,15 |
|---|---|---|---|---|---|
| Pręty proste i gięte | 10⁶ | 5 | 9 | 162,5·ζ | 141·ζ |
| Spajane, siatki | 10⁷ | 3 | 5 | 58,5 | 50,9 |
| Łączniki | 10⁷ | 3 | 5 | 35 | 30,4 |

```
N(ds) = N* * (dsRsk/(1,15*ds))^k      k = k1 gdy ds > dsRsk/1,15, inaczej k2
zeta  = min(1; 0,35 + 0,026*D/fi)     D: średnica trzpienia. 4fi: 0,454   7fi: 0,532   25fi: 1,0
D_Ed  = suma n_i / N(ds_i) < 1        (6.70)
```

- W istniejącej belce po rozpoczęciu korozji k2 = 5 (6.8.4(5)).
- Inne kraje mają inne wartości: Niemcy 175, Francja 210 do 160 MPa zależnie od średnicy. Przykłady zagraniczne trzeba testować z ich wartością.
- **Co pokazać:** nie D, tylko `D^(1/k)`. Samo D zmienia się o rzędy wielkości, a pierwiastek to zwykłe wykorzystanie naprężeń. Tak radzi też [SET] `[sprawdzone]`. Dla D ≤ 1 pierwiastek stopnia k2, dla D > 1 stopnia k1.

### 2.5. Warunki uproszczone (6.8.6) `[sprawdzone]`

Przy częstym obciążeniu cyklicznym wystarczy `Δσs ≤ 70 MPa` (pręty niespajane) albo `35 MPa` (spajane). To bezpieczne: w przykładzie ZM-08 podobny warunek dał 2,3 razy więcej stali niż metoda ogólna.
**Pułapka:** dla strzemion zagiętych na 4φ granica przy 10⁶ cykli to 64 MPa, czyli mniej niż 70. Dla strzemion nie stosować progu 70 MPa bez sprawdzenia krzywej `[wniosek]`.

### 2.6. Równoważny zakres i λ dla prętów

`γF,fat·Δσs,equ ≤ ΔσRsk/γS,fat` (6.71). W budynkach wolno przyjąć Δσs,equ = Δσs,max (6.8.5(3)) `[sprawdzone]`. To za mało bezpieczne dla suwnic klasy S7 i wyższych.

EN 1991-3 opisuje pracę suwnicy klasą S. Klasa to liczba `s = kQ·C/(2·10⁶)`, a `s = 2^(S−7)`. Z definicji kQ wynika górne ograniczenie dla prętów:

```
D_Ed <= (ds_max/dsRsd)^k2 * kQ*C/N*     więc    lambda_s = ( 2^(S-7) * 2e6/N* )^(1/k2)
```

| Klasa | S0 | S1 | S2 | S3 | S4 | S5 | S6 | S7 | S8 | S9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Tabl. 2.12, stal profilowa | 0,198 | 0,250 | 0,315 | 0,397 | 0,500 | 0,630 | 0,794 | 1,00 | 1,26 | 1,587 |
| **Pręty proste, gięte** | 0,630 | 0,680 | 0,735 | 0,794 | 0,857 | 0,926 | 1,000 | 1,080 | 1,167 | 1,260 |
| **Pręty spajane** | 0,275 | 0,315 | 0,362 | 0,416 | 0,478 | 0,549 | 0,631 | 0,725 | 0,833 | 0,956 |

Wiersze dla prętów to moje wyprowadzenie. Sprawdziłem je na 4000 losowych widm: ani razu nie przepuściły belki, której suma uszkodzeń przekracza 1 `[obliczone]`. Opublikowanego λ dla prętów pod suwnicą nie znalazłem.

### 2.7. Beton (6.8.7) `[sprawdzone]`

```
fcd,fat = 0,85 * beta_cc(t0) * fcd * (1 - fck/250)                              (6.76)   C30/37: 16,0 MPa
dokładnie:   Ecd,max + 0,43*sqrt(1 - R) <= 1                                    (6.72)
w skrócie:   sc,max/fcd,fat <= 0,5 + 0,45*sc,min/fcd,fat <= 0,9 (0,8 dla fck > 50)   (6.77)
inna liczba cykli:  zamiast 0,43 wstawić log10(N)/14                            EN 1992-2 (6.106)
```

- Naprężenie skrajnego włókna w kombinacji częstej. Rozciąganie liczy się jako zero.
- Krzyżulce: `σc = V/(bw·z)·(cot θfat + tan θfat)`, a fcd,fat mnoży się przez ν = 0,6·(1 − fck/250) (6.8.7(3)).
- Belka bez obliczeniowych strzemion: `VEd,max/VRd,c ≤ 0,5 + 0,45·VEd,min/VRd,c ≤ 0,9`, a przy zmianie znaku `≤ 0,5 − |VEd,min|/VRd,c` (6.78), (6.79).

### 2.8. Suwnica (EN 1991-3) `[sprawdzone]`

**Współczynniki dynamiczne:** φ1 = 0,9 do 1,1 (ciężar suwnicy), φ2 = φ2,min + β2·vh (podnoszenie), φ3 (nagłe zwolnienie), φ4 = 1,0 (równy tor), φ5 = 1,0 do 3,0 (napęd), φ6 (próba), φ7 = 1,25 do 1,6 (zderzak).

| Klasa podnoszenia | β2 | φ2,min |
|---|---|---|
| HC1 | 0,17 | 1,05 |
| HC2 | 0,34 | 1,10 |
| HC3 | 0,51 | 1,15 |
| HC4 | 0,68 | 1,20 |

**Grupy obciążeń (tabl. 2.2):** naraz działa tylko jedna siła pozioma. Grupa 1 to φ1·Qc + φ2·Qh + φ5·(HL, HT), grupa 5 to φ4·(Qc + Qh) + HS. Wszystkie dziesięć jest w JSON.

**Do zmęczenia:** `Qe = φfat·λ·Qmax`, φfat,1 = (1 + φ1)/2, φfat,2 = (1 + φ2)/2 (2.16), (2.19). Zwykłych φ1 i φ2 się nie używa.

**Klasa S:** klasa cykli U0 do U9 i klasa widma Q0 do Q5 z tabl. 2.11. Cała tablica to `S = max(0; U + Q − 5)` `[obliczone]`. Gdy nie ma karty suwnicy, typ z tabl. B.1: warsztatowa HC2, HC3 i S3, S4; magazynowa o pracy przerywanej HC2 i S4; z chwytakiem HC3, HC4 i S6, S7.

**Siły poziome kół:**

```
od rozpędzania:   K = mu*suma(Q*r,min)       mu = 0,2 stal po stali
                  HL = phi5*K/nr             HT,1 = phi5*xi2*M/a     HT,2 = phi5*xi1*M/a     M = K*(xi1 - 0,5)*l
od ukosowania:    f = 0,3*(1 - exp(-250*alfa)) <= 0,3     S = f*lambda_S*suma(Qr)     HS = f*lambda_S,i,j*suma(Qr)
hamowanie wózka:  HT,3 = 10% (udźwig + wózek)             suwnica podwieszona: co najmniej 10% nacisku koła
```

**Pułapka:** większa siła HT działa na szynę bardziej obciążoną. Z numeracji w normie łatwo wyczytać odwrotnie. Przykład SU-04 to potwierdza.

**Co siła pozioma robi z belką** `[wniosek]`:
1. Zgina ją w poziomie: `Mz` jak dla belki obróconej o 90°. Zginanie w dwóch kierunkach bez siły podłużnej: `My/MRd,y + Mz/MRd,z ≤ 1` (5.39) z wykładnikiem 1,0 `[sprawdzone]`.
2. Skręca ją, bo działa na główce szyny: `T = HT·(h_szyny + h − ys) + Qr·e`, e = ¼ szerokości główki (2.5.2.1(2)).
3. HL ściska lub rozciąga belkę i idzie do stężeń. Dla samej belki zwykle jest mała.

**Liczba cykli na przejazd.** Dwa koła w rozstawie mniejszym od rozpiętości dają jeden duży cykl i czasem mały. W B6: jeden 154 MPa i jeden 26 MPa. Program ma zliczać cykle metodą deszczu (rainflow) w każdym przekroju.

### 2.9. Wózki widłowe i pojazdy

- Osie 26 do 170 kN (FL1 do FL6), φ = 1,4 dla opon pneumatycznych i 2,0 dla pełnych, siła pozioma 30% nacisku osi (EN 1991-1-1 6.3.2.3) `[sprawdzone]`.
- Widma zmęczeniowego dla wózków w normach nie znalazłem. Użytkownik podaje liczbę przejazdów na dobę i udział jazd z ładunkiem. Cykle: `lata·dni·godziny·cykle na godzinę` [ISB] `[sprawdzone]`.
- Mosty mają własne modele ciężarówek i λ (EN 1991-2, EN 1992-2 zał. NN). Proponuję zostawić je poza programem.

### 2.10. Algorytm

```
1. Mb, Vb, Tb(x): kombinacja (6.67) bez obciążeń cyklicznych
2. dla każdego położenia pojazdu s (i dla pustej belki): M, V, T(x, s) z phi_fat
3. dla każdego przekroju x i każdej grupy prętów:
     historia sigma(s) z fazy II przy Mb + M(x + a_l, s)  ->  metoda deszczu  ->  lista (dsigma, n na przejazd)
     znane widmo:   D = suma po stopniach ładunku i cyklach
     znana klasa S: wykorzystanie = lambda_s * dsigma_max / (zeta*dsRsk/1,15)
4. strzemiona: to samo dla V i T z theta_fat i zeta(trzpień)
5. beton: (6.77), a gdy nie wychodzi, (6.72). Bez strzemion obliczeniowych: (6.78), (6.79)
6. wynik: największe wykorzystanie, miejsce, co zawiedzie pierwsze, po ilu latach (życie = okres / D)
```

**Inne pułapki:** przekrój miarodajny do zmęczenia nie musi być tym z największym momentem, bo pręty kończą się wcześniej. Spoina montażowa strzemienia do pręta głównego zmienia krzywą na „spajany”. Przyrost długości życia: o 10% mniejsze naprężenie to przy k = 9 około 2,6 razy więcej cykli.

### 2.11. Jak pokazać

- **Bryła:** suwnica jedzie po belce suwakiem, mapa kolorów to wykorzystanie zmęczenia, a nie naprężenie.
- **Wykres S-N** (osie logarytmiczne): linia pręta i jeden punkt „ta belka”. Obok licznik „po N przejazdach zużyte X%”.
- **Zdanie:** „Przy 40 przejazdach dziennie pręty wytrzymają 50 lat, ale strzemiona przy podporze tylko 12”.

## 3. Drgania i komfort

### 3.1. Częstotliwość własna

```
f = kappa/(2*pi) * sqrt(EI/(m*L^4))        EI w Nm², m w kg/m, L w m
f = 18/sqrt(w)                             w w mm: ugięcie od ciężaru drgającej masy      [SCI] (4) [sprawdzone]
```

| Podparcie | κ1 | κ2 | Masa modalna / całkowita |
|---|---|---|---|
| Swobodne | 9,87 | 39,5 | 0,50 |
| Obustronnie utwierdzona | 22,4 | 61,7 | 0,40 |
| Utwierdzenie i przegub | 15,4 | 50,0 | 0,44 |
| Wspornik | 3,52 | 22,0 | 0,25 |
| Dwa równe przęsła | 9,87 | 15,4 | 0,50 |
| Trzy równe przęsła | 9,87 | 12,6 | 0,50 |
| Przęsło L ze wspornikiem 0,3L | 8,98 | 24,0 | 0,38 |

Wartości z własnego MES `[obliczone]`, pierwsze trzy κ1 i wspornik zgodne z [SCI] i [JRC]. **Uwaga:** tablica 7-2 w [JRC] podaje dla wspornika masę 0,64, a względem końca wspornika wychodzi 0,25.

**Belka ciągła nie jest sztywniejsza w drganiach:** sąsiednie przęsła ruszają się na przemian, więc f1 jest jak dla jednego przęsła swobodnego.

### 3.2. Co wstawić

| Wielkość | Wartość | Źródło |
|---|---|---|
| Moduł betonu | 1,1·Ecm albo 38 GPa | [JRC] 7.3, [SCI] 4.1.3 `[sprawdzone]` |
| Masa | obciążenia stałe + 10% użytkowych, w sali tanecznej 0% | [SCI] 4.1.2 `[sprawdzone]` |
| Tłumienie, beton | 2% + wyposażenie 0 do 2% + sufit 1% | [JRC] tabl. 7-4 `[sprawdzone]` |
| Tłumienie, wartość domyślna | 3% (wykończony strop) | [SCI] tabl. 4.1 `[sprawdzone]` |
| Sztywność po zarysowaniu | EI(x) = M/κ ze średniej krzywizny (7.18), bez pełzania i skurczu | `[wniosek]` |

Drgania od kroków są małe, ale rysy z większego obciążenia zostają. Dlatego sztywność bierze się z historii obciążenia, jak przy ugięciu. W badaniu dwóch płyt zarysowanie obniżyło częstotliwość z 12,0 do 8,5 Hz i z 9,9 do 7,5 Hz [HRP] `[sprawdzone]`.

### 3.3. Przyspieszenie od kroków [SCI] `[sprawdzone]`

Człowiek 746 N idzie z częstotliwością 1,8 do 2,2 kroku na sekundę. Siła ma cztery harmoniczne h·fp.

```
rezonans (f < 10 Hz):  a_h = mu_e*mu_r * alfa_h*746/(sqrt(2)*M) * D_h * W      D_h = r²/sqrt((1-r²)² + (2*zeta*r)²),  r = h*fp/f
                       a_rms = sqrt(suma a_h²), największe dla fp w 1,8..2,2
uderzenie (f > 10 Hz): FI = 60*fp^1,43/f^1,3 * 746/700     a = 2*pi*f*FI/M*W, uśrednione po jednym kroku
wynik:                 R = a_rms / 0,005 m/s²
```

- alfa_1 = 0,436·(fp − 0,95), alfa_2 = 0,006·(2fp + 12,3), alfa_3 = 0,007·(3fp + 5,2), alfa_4 = 0,007·(4fp + 2,0).
- Waga W (Wb): 0,4 poniżej 2 Hz, f/5 do 5 Hz, 1,0 do 16 Hz, dalej 16/f.
- Dla f między 3 i 10 Hz policzyć oba wzory i wziąć większy.
- **Pułapka masy:** pojedyncza belka bez współpracy stropu ma za małą masę modalną. Belka przykładowa daje wtedy R około 30, co nic nie mówi o prawdziwym stropie. Trzeba zapytać o szerokość drgającego pasma albo policzyć ją wzorem (46) z [SCI]. Nawet pełny wzór uproszczony zawyżył R trzykrotnie wobec MES (przykład DR-03).

**Ćwiczenia i taniec:** częstotliwość skoków do 2,8 Hz w grupie, trzy harmoniczne, więc bez rezonansu od 8,4 Hz. Poniżej liczy się obciążenie zastępcze `F = q·(1 + suma alfa_h·D_h)`. W przykładzie DR-04 z 0,8 robi się 20,9 kN/m².

**Maszyny:** `Fs = m·ω²·e`, wzmocnienie `1/√((1 − b²)² + (2ζb)²)`, b = f maszyny / f belki, amplituda `A = Fs·wzmocnienie/k` (EN 1991-3 rozdz. 3) `[sprawdzone]`. Dawna polska norma stalowa żądała odstępu 25% od częstotliwości własnej (PN-90/B-03200 3.3.5b) `[sprawdzone]`. Granice drgań podaje producent maszyny.

### 3.4. Co jest w Polsce wymagane, a co zwyczajowe

| Sprawdzenie | Status | Podstawa |
|---|---|---|
| W budynku nie mogą wystąpić drgania dokuczliwe dla ludzi | **wymagane** | WT § 215 ust. 3 pkt 3 `[sprawdzone]` |
| Drgania przenikające do pomieszczeń nie przekraczają PN-B-02171 (budynki mieszkalne, zamieszkania zbiorowego, użyteczności publicznej) | **wymagane** | WT § 354 ust. 1 `[sprawdzone]` |
| Częstotliwość powyżej wartości uzgodnionej z inwestorem, a gdy niższa, dokładniejsza analiza | wymagane przez normę, bez liczby | EN 1990 A1.4.4(2), (3) `[sprawdzone]` |
| Drgania belki żelbetowej w EC2 | „mogą być ważne, nie są tu ujęte” | EC2 7.1(1) `[sprawdzone]` |
| f ≥ 5 Hz dla stropów użyteczności publicznej o L > 12 m, albo ugięcie ≤ 10 mm | zwyczaj z konstrukcji stalowych | PN-90/B-03200 3.3.5a `[sprawdzone]`, w NA do EN 1993-1-1 podobnie `[nie otworzyłem]` |
| f ≥ 3 Hz zawsze, f ≥ 8,4 Hz sale taneczne i gimnastyczne | zwyczaj | [SCI] 7.2, 8.1 `[sprawdzone]` |
| R ≤ 8 w biurze | zwyczaj brytyjski | [SCI] tabl. 5.3 `[sprawdzone]` |

**PN-B-02171:2017-06** porównuje wartość skuteczną przyspieszenia z progiem odczuwania razy n. Próg pionowy to 5 mm/s² od 4 do 8 Hz, więc `R = a/5 mm/s²` i `n` to ta sama skala.

| Pomieszczenie | n, drgania stałe lub ponad 10 razy na dobę | n, rzadkie |
|---|---|---|
| Sala operacyjna, precyzyjne laboratorium | 1 | 1 |
| Sala chorych, dzień / noc | 2 / 1 | 8 / 4 |
| Mieszkanie, dzień / noc | 4 / 1,4 | 32 / 4 |
| Biuro, szkoła | 4 | 64 |
| Warsztat | 8 | 128 |

Tablice za [STY] `[sprawdzone, źródło wtórne]`. Norma dotyczy ludzi, którzy sami nie wywołują drgań. Program domyślnie porównuje z n z tej tabeli, a brytyjskie R = 8 podaje jako drugą opinię `[wniosek]`.

### 3.5. Algorytm i obraz

```
1. m(x) z obciążeń stałych i 10% użytkowych, EI_I(x) i EI_zarys(x) z E = 1,1*Ecm
2. macierze K i M belki (elementy Hermite'a, ok. 60), warunki podpór, najmniejsze 3 wartości własne
3. postać u(x) unormowana do 1, masa modalna M = calka m*u² dx
4. R od kroków dla każdej postaci do 12 Hz, razem jako pierwiastek z sumy kwadratów
```

- **3D:** belka drga w swojej postaci w zwolnieniu, np. 7,4 Hz odtwarzane jako 1 Hz, z podpisem „7 razy wolniej, ruch powiększony 2000 razy”. To wyjątek od zasady „dane się nie animują”: rusza dopiero po przycisku i stoi przy `prefers-reduced-motion`.
- **Wykres:** oś częstotliwości z pasmami: chód 1,8 do 2,2, jego powtórzenia do 8,8, skoki, maszyna. Kreska „ta belka” przed i po zarysowaniu.
- **Zdanie:** „Belka drga 7,4 raza na sekundę. Kroki będą w biurze niewyczuwalne”.

## 4. Czas: pełzanie, skurcz, etapy

### 4.1. Pełzanie nieliniowe (3.1.4(4)) `[sprawdzone]`

```
k_sigma = sigma_c/fck(t0)    gdy k_sigma > 0,45:   phi_nl = phi * exp(1,5*(k_sigma - 0,45))     (3.7)
fck(t0) = fcm*beta_cc(t0) - 8   dla 3 < t0 < 28 dni
```

| kσ | 0,45 | 0,50 | 0,60 | 0,70 |
|---|---|---|---|---|
| φnl/φ | 1,00 | 1,08 | 1,25 | 1,45 |
| Ugięcie belki przykładowej, mm | 14,6 | 14,9 | 15,4 | 16,0 |

- σc w chwili obciążenia, kombinacja prawie stała, przekrój w rysie, αe = Es/Ecm(t0).
- W mianowniku jest fck(t0), a nie fcm. Zmieniła to poprawka AC (znacznik w tekście normy), więc starsze programy mogą dawać niższe kσ.
- Belkę zarysowaną nieliniowość psuje mało, bo o ugięciu decydują pręty. Ważniejsza jest w belkach mocno zbrojonych, wcześnie rozdeskowanych i sprężonych.
- φnl z krawędzi użyte dla całego przekroju jest po bezpiecznej stronie. Dokładniej: osobne φ dla każdego włókna.
- Naprężenie po czasie: beton oddaje siłę, pręty ją przejmują. Daje to samo liczenie z αe = Es·(1 + φ)/Ecm.
- Powyżej ok. 0,75 fck beton może się zniszczyć pod stałym obciążeniem `[z pamięci]`. Program powinien ostrzec.

### 4.2. Ugięcie w funkcji czasu

```
dla chwili t:
  phi_ef(t) = suma dW_i*phi(t, t_i) / suma dW_i          W_i: obciążenie dołożone w wieku t_i
  eps(t)    = skurcz(t) - skurcz(koniec pielęgnacji)
  beta(t)   = 1 - 0,5*min(1; (t - t_1)/30 dni)
  M_rys     = największe M/fctm(t) z dotychczasowej historii
  krzywizna (7.18)-(7.21)  ->  ugięcie
```

- Ważenie φ obciążeniem pochodzi z [CC], rozdz. 8 (tam jako moduł zastępczy) `[sprawdzone]`. To przybliżenie zasady superpozycji.
- EC2 podaje tylko β = 1 i 0,5. Przejście w 30 dni przyjąłem z badań, w których beton między rysami tracił do 50% pomocy w 20 do 30 dni [LEE] `[sprawdzone, źródło wtórne]`.
- Zdjęcie obciążenia: ujemny przyrost. Rysy zostają.
- **Rysę robi często budowa, nie użytkowanie.** Strop niosący świeży beton następnej kondygnacji dostaje nawet 70% jej ciężaru [CC] `[sprawdzone]`, a beton ma wtedy mniejszą wytrzymałość.

**Sprawdzenie na badaniach.** Nejadi obciążył w wieku 14 dni 6 belek i 6 płyt i mierzył je 380 dni [NEJ] `[sprawdzone]`:

| Skąd φ i skurcz | Błąd ugięcia po 380 dniach | Rozrzut we wszystkich chwilach |
|---|---|---|
| zmierzone | średnio −2%, od −17 do +12% | odch. st. 10% |
| z załącznika B, RH 50% | średnio −6%, od −16 do +2% | odch. st. 10% |

Ugięcie zaraz po obciążeniu wychodzi gorzej: średnio +22%, do +63% w elementach ledwo zarysowanych. Decyduje wytrzymałość na rozciąganie, której nikt dokładnie nie zna. Załącznik B zawyżył tu pełzanie (2,9 zamiast 1,7) i zaniżył skurcz (0,46 zamiast 0,83‰), a błędy się zniosły. [CC] podaje niepewność +15 do −30%. Wykres powinien mieć pasmo ±25% `[wniosek]`.

**Belka przykładowa** (300×500, 6 m, C30/37, 4φ20) `[obliczone]`:

| Po czasie | od razu | 3 miesiące | 1 rok | 10 lat | 50 lat |
|---|---|---|---|---|---|
| Ugięcie, mm | 6,0 | 11,1 | 13,0 | 14,4 | 14,6 |
| Część końcowego | 41% | 76% | 89% | 98% | 100% |

Wiek przy obciążeniu zmienia niewiele: 16,2 mm po 3 dniach, 15,5 po 7, 14,6 po 28, 14,0 po 90.

### 4.3. Jak pokazać

- Suwak czasu na bryle: dziś, 1 rok, 10 lat, 50 lat. Oś logarytmiczna, bo prawie wszystko dzieje się w pierwszym roku.
- Wykres ugięcia z pasmem niepewności, linią L/250 i pionowymi kreskami etapów. Trzy kolory pod krzywą: od razu, pełzanie, skurcz.
- **Zdanie:** „Dziś belka ugnie się o 6 mm, po roku o 13, a po 50 latach o 15. Potem już prawie nic”.

## 5. Uderzenia, upadek ciężaru, wybuch

### 5.1. Kiedy wystarczy mnożnik

| Zdarzenie | Jak liczyć | Podstawa |
|---|---|---|
| Suwnica, wózek w normalnej pracy | statycznie z φ | EN 1991-3, EN 1991-1-1 `[sprawdzone]` |
| Ciężar postawiony nagle, bez spadania | φ = 2 | granica teoretyczna, EN 1991-1-7 C.2.1(3) `[sprawdzone]` |
| Pojazd lub wózek uderza w belkę | siła zastępcza, wózek F = 5·W na wysokości 0,75 m. Przy analizie sprężystej uderzenia pojazdu φ = 1,4 | EN 1991-1-7 4.4, C.3(4) `[sprawdzone]` |
| Wybuch gazu | ciśnienie zastępcze, statycznie | EN 1991-1-7 D.2 `[sprawdzone]` |
| Ciężar spada z wysokości | bilans energii | p. 5.2 |
| Materiał wybuchowy | układ o jednym stopniu swobody | p. 5.3 |

**Reguła ogólna** `[wniosek]`: porównać czas trwania z okresem T = 1/f. Obciążenie narastające dłużej niż ok. 3T działa jak statyczne. Nagłe i długie daje 2. Bardzo krótkie liczy się impulsem.

Wszystkie są sytuacją wyjątkową: γC = 1,2, γS = 1,0, kombinacja 6.11b, którą silnik już ma.

### 5.2. Spadający ciężar

```
belka sprężysta:      n = 1 + sqrt(1 + 2h/w_stat)
belka płynąca:        m2²/(m1+m2)*g*h + (m1+m2)*g*w = pole pod krzywą P(w)        m1 = 17/35 masy przęsła
warunek normy:        1/2*m*v² <= F0*y0                                            EN 1991-1-7 (C.5)
```

Bilans energii w drugim wierszu za [FUJ] `[sprawdzone]`. Krzywą P(w) daje `nieliniowa/proba.ts` z materiałami średnimi, więc nowego modelu nie trzeba. Porównałem go z młotem 400 kg spadającym na belki żelbetowe:

| Wysokość, m | zmierzone, mm | bilans energii, mm |
|---|---|---|
| 0,15 | 6,0 | 6,6 |
| 0,30 | 11,0 | 12,5 |
| 0,60 | 19,9 | 24,3 |
| 1,20 | 36,7 | 47,9 |

Wynik jest po bezpiecznej stronie, bo pominąłem wzrost wytrzymałości przy szybkim odkształceniu. W dwóch mocniej zbrojonych seriach błąd wyniósł od −6 do +22%. Wzór empiryczny `w = 0,63·E/Pu` (Kishi i Mikami, za [ADH]) zaniżał tu o 11 do 41%, więc go nie polecam.

**Pułapki:** od 1,2 m w mocno zbrojonych belkach beton kruszył się miejscowo pod młotem, zanim belka się wygięła. Energia nie widzi też ścinania: uderzenie może ściąć belkę, która statycznie jest zginana. Program ma to napisać i sprawdzić ścinanie przy sile równej nośności na zginanie. Na belce przykładowej 100 kg z 1 m zostaje w zakresie sprężystym (4,7 mm), 500 kg z 1 m uplastycznia pręty (22 mm) `[obliczone]`.

### 5.3. Wybuch `[sprawdzone]`

- **Gaz:** `pd = max(3 + pstat; 3 + pstat/2 + 0,04/(Av/V)²)` w kN/m², V ≤ 1000 m³, Av/V od 0,05 do 0,15 1/m (D.4) do (D.6). Ciśnienie działa też w górę, więc strop nad wybuchem zgina się odwrotnie i potrzebuje zbrojenia górą.
- **Element kluczowy:** 34 kN/m² z każdej strony (A.8).
- **Układ o jednym stopniu:** `KLM·m·a + R(y) = F(t)`. KLM belki swobodnej: 0,78 sprężyście i 0,66 po uplastycznieniu przy obciążeniu równomiernym, 0,49 i 0,33 przy sile w środku. Mój skrypt odtworzył przykład [PCI] z błędem 0,3%.

### 5.4. Jak pokazać

Ciężar nad belką z uchwytem wysokości. Po puszczeniu belka ugina się do obliczonego miejsca i zostaje trwale wygięta. Obok krzywa obciążenie-ugięcie z zamalowanym polem równym energii. **Zdanie:** „Worek 500 kg z 1 m wygnie belkę na stałe, ale jej nie złamie”.

## 6. Temperatura w użytkowaniu `[sprawdzone]`

```
różnica góra-dół:   krzywizna = alfa*dTM/h      belka swobodna: w = alfa*dTM*L²/(8h), brak sił
                    belka utwierdzona: M = EI*alfa*dTM/h
równomiernie:       wydłużenie = alfa*dTu*L     belka zablokowana: N = E*A*alfa*dTu
alfa = 10^-5 1/°C (EC2 3.1.3(5))     dTu = T - T0,   T = średnia z Tin i Tout     dTM = Tin - Tout
```

- **Rysy zmniejszają siły od temperatury.** Belka przykładowa utwierdzona, różnica 10°C: 22,2 kNm przed zarysowaniem, 6,8 po. Silnik liczy przypadki z EI fazy I, więc zawyża.
- **Blokada wydłużenia jest groźniejsza niż różnica góra-dół.** Ochłodzenie o 20°C to 985 kN rozciągania i 6,6 MPa, a beton wytrzymuje 2,9. Belka pęka na wylot.
- W stanie nośności wolno pominąć temperaturę, gdy belka jest ciągliwa (2.3.1.2). W użytkowalności nie wolno.
- Zmęczenia od dobowych zmian temperatury w belkach budynków zwykle się nie liczy `[z pamięci]`.
- Dylatacje, przy których nie trzeba liczyć: 30 m dla szkieletu na zewnątrz i dla monolitu wewnątrz (NA, tabl. NA.1).
- **Temperatury:** wewnątrz 20°C latem i 25°C zimą, słońce na ciemnym dachu dodaje 42°C (EN 1991-1-5 tabl. 5.1, 5.2). Dla Polski: T0 = 8°C, Tmax − 0,0053·H, Tmin − 0,0035·H [SPB] `[źródło wtórne]`. Załącznika nie otworzyłem.
- **Znak:** w silniku `roznica` to góra minus dół, a schematy TE-01 i TE-02 z raportu 03 mają dół minus góra.

**Obraz:** bryła zabarwiona od zimnej do ciepłej strony i linia ugięcia. **Zdanie:** „Latem dach wygnie belkę o 3 mm w górę, sił w niej nie przybędzie”.

## 7. Przykłady i badania

Wszystkie z danymi i adresem są w JSON. Odchyłka = własny wynik względem źródła.

| ID | Co sprawdza | Źródło | Wynik | Odchyłka |
|---|---|---|---|---|
| ZM-01 do 03 | N, suma uszkodzeń, Δσ_equ | [ISB] | 0,084 mln; 2,31; 167 MPa | do 0,5% |
| ZM-04 | krzywa S-N w 8 punktach | [ISB] | 277 do 63 MPa | do 0,4% |
| ZM-05 do 08 | most: D i potrzebna stal trzema metodami | [SET] | 0,116; 11,8; 11,7; 27,6 cm²/m | do 0,2% |
| ZM-09 | metoda deszczu | ASTM E1049 `[z pamięci]` | 5 zakresów | 0% |
| SU-01 | klasa S z widma | [KRB] | S2, S3, S3 | 0% |
| SU-02 | φ2, Qe, moment od przejazdu | [NSC] | 1,66; 245 kN; 1190 kNm | do 1,8% |
| SU-03, 04 | grupy obciążeń, siły poziome | [KRB] | 8 nacisków, równowaga HS | do 0,8% |
| DR-01, 02 | f i masa modalna stropów | [JRC] | 7,1 i 4,77 Hz | do 0,6%, ugięcia do 3,4% |
| DR-03, 04 | R od kroków, skakanie | [SCI] | 9,48; 20,9 kN/m² | do 0,4% |
| DR-05, 06 | przyspieszenie wg AISC | [DG] | 6,81 i 4,15 Hz | do 0,4%, **błąd w źródle** |
| DR-07 | wskaźnik WODL | [STY] | 5,0 | −4%, zaokrąglony próg |
| CZ-…, 12 sztuk | ugięcie przez 380 dni | [NEJ] | 7,4 do 32,5 mm | −17 do +12% |
| UD-01 | spadający ciężar, sprężyście | blog | n = 21,6 | do 0,3% |
| UD-02, 03 | wybuch gazu, uderzenie w słup | [TŁO] | 6,5 kN/m²; 940 kNm | do 0,6% |
| UD-04 | wybuch, układ sprężysto-plastyczny | [PCI] | 2,47 cala | 0,3% |
| UD-S…, 3 serie | młot na belce | [FUJ] | 6 do 37 mm | −6 do +30% |
| TE-01, 02 | temperatury latem i zimą | [SPB] | −10,8; 55,7; 80,9°C | do 0,5% |

**Błędy w źródłach:** [DG] w przykładzie 4.1 wstawia 6,41 zamiast 6,81 Hz (poprawnie 2,6% g, nie 3,0%). [KRB] drukuje φfat,2 = 1,1, a liczy z 1,06. [NEJ] ma 6,71 i 6,75 zamiast 3,71 i 3,75. [SCI] podaje dla VC-D 0,625 zamiast 0,0625.

**Dwie belki własne** (WL-B6, WL-6M) to komplet liczb od obciążenia do wyniku. Źródła nie mają, ale policzył je niezależny kod w Pythonie, więc nadają się do porównania z silnikiem.

## 8. Rekomendacja

### 8.1. Kolejność

| Krok | Co | Dlaczego teraz | Rozmiar |
|---|---|---|---|
| 1 | Ugięcie w czasie, etapy, wiek betonu | największy efekt, gotowe wzory, 12 badań do testów | średni |
| 2 | Pełzanie nieliniowe i fck(t0) | zamienia dzisiejszy komunikat o błędzie na wynik | mały |
| 3 | Częstotliwość i animacja postaci | jeden mały MES, zrozumiałe dla każdego | mały |
| 4 | φ suwnicy i wózka przy obciążeniu `pojazd` | dziś użytkownik musi sam doliczyć φ | mały |
| 5 | Zmęczenie: pręty, strzemiona, beton | wymaga kroku 4 i kombinacji częstej | duży |
| 6 | Kroki, taniec, maszyna | wymaga kroku 3 | średni |
| 7 | Upadek ciężaru | używa próby do zniszczenia | średni |
| 8 | Siły poziome kół, blokada wydłużenia | wymaga zginania w dwóch kierunkach i siły podłużnej | duży |
| 9 | Wybuch | rzadkie, ale tanie po kroku 7 | mały |

### 8.2. Pola w `zProjekt`

Wszystkie mają `.default(...)`, a wartość domyślna daje dokładnie dzisiejsze wyniki.

```ts
// obcBaza: każde obciążenie może się powtarzać
cykle: z.discriminatedUnion('sposob', [
  z.object({ sposob: z.literal('klasaS'), klasa: z.number().int().min(0).max(9) }),
  z.object({ sposob: z.literal('widmo'), liczba: dodatnia, stopnie: z.array(z.object({ ladunek: nieujemna.max(1), udzial: nieujemna.max(1) })).min(1).max(8) }),
]).nullable().default(null),                                   // null = obciążenie się nie powtarza

// 'pojazd'
osie: [{ dx, P, Pwlasny: nieujemna.default(0) }]               // część nacisku od ciężaru suwnicy, kN
dynamika: z.object({ phi1: dodatnia, phi2: dodatnia }).default({ phi1: 1, phi2: 1 }),
poziome: z.object({ H: nieujemna, ramie: nieujemna }).default({ H: 0, ramie: 0 }),   // kN na koło, mm nad belką

// zGrupaPretow, zStrefaStrzemion
spajane: z.boolean().default(false),
trzpien: dodatnia.default(4),                                  // tylko strzemiona, wielokrotność średnicy

// srodowisko
cement: z.enum(['S', 'N', 'R']).default('N'),
pielegnacja: dodatnia.default(3),                              // dni

// projekt
etapy: z.array(z.object({ id, nazwa, wiek: dodatnia, dodaj: z.array(id), zdejmij: z.array(id) })).max(8).default([]),
drgania: z.object({
  pomieszczenie: z.enum(['brak', 'operacyjna', 'chorych', 'mieszkanie', 'biuro', 'warsztat', 'cwiczenia']),
  noc: z.boolean(), tlumienie: dodatnia, pasmo: dodatnia.nullable(), czescUzytkowego: nieujemna,
  maszyna: z.object({ x: nieujemna, masa: dodatnia, obroty: dodatnia, niewywazenie: nieujemna }).nullable(),
}).default({ pomieszczenie: 'brak', noc: false, tlumienie: 0.03, pasmo: null, czescUzytkowego: 0.1, maszyna: null }),
```

- Puste `etapy` = wszystko w wieku `wiekObciazenia`, jak dziś. `wersja` zostaje 1.
- `z.infer` da typ z wypełnionymi polami, więc obiekty pisane ręcznie w `domyslne.ts`, `dane/przyklady.ts` i testach przestaną się kompilować. Najprościej przepuścić je przez `zProjekt.parse`.
- Upadek ciężaru to działanie „co by było, gdyby”, nie obciążenie projektowe. Proponuję parametr funkcji i stan widoku, bez pola w dokumencie `[wniosek]`.
- Suwnica albo przejazd bez `cykle` daje uwagę „Podaj, jak często jeździ, a sprawdzę zmęczenie”. Liczby się nie zmieniają.

### 8.3. Funkcje i typy

```ts
// sgu/czas.ts        przebiegCzasu(p: Policzona, chwile?: number[]): PrzebiegCzasu        liczone na żądanie, nie w analizuj()
// sgu/reologia.ts    + mnoznikNieliniowy(kSigma), dojrzewanie(t, cement), dlugotrwale(model, t)
// sgu/drgania.ts     drgania(p: Policzona): Drgania
// sgn/zmeczenie.ts   zmeczenie(model, przypadki): { sprawdzenia: Sprawdzenie[]; pola: PolaZmeczenia }
// statyka/deszcz.ts  zliczCykle(historia: Tablica): { zakres: number; liczba: number }[]
// nieliniowa/udar.ts upadek(p: Proba, masa: number, wysokosc: number): Upadek

interface PrzebiegCzasu { t: Tablica; ugiecie: Tablica[]; najwieksze: Tablica; odRazu: Tablica; pelzanie: Tablica; skurcz: Tablica; sigmaBetonu: Tablica; sigmaStali: Tablica; phi: Tablica }
interface Drgania { postacie: { f: number; masa: number; ksztalt: Tablica }[]; fPrzedZarysowaniem: number; R: number | null; n: number | null; przyczyna: 'kroki' | 'taniec' | 'maszyna' | null }
interface PolaZmeczenia { prety: Tablica[]; strzemiona: Tablica; beton: Tablica; cykle: number }   // wykorzystanie D^(1/k)
interface Upadek { wMax: number; trwale: number; energia: number; stan: 'sprezyste' | 'trwaleWygiecie' | 'zniszczenie' }
```

- `REGULY_SGU` potrzebuje wpisu `czesta` (6.15b).
- Zmęczenie to grupa `nosnosc`, ale nie wchodzi do `zapas`, bo tam mnożnik dotyczy jednorazowego obciążenia.
- `sgu-beton-quasi-stala`: porównywać z fck(t0). Przekroczenie nie jest już błędem, tylko włącza φnl.
- Testy: JSON z przykładami. Badania z tolerancją z pola `tolerancja_proc`, reszta 1%.

### 8.4. Zdania i poziomy odsłaniania

Zdania w całym raporcie pokazują brzmienie, a nie wyniki konkretnej belki.

| Temat | Poziom 0 | Poziom 1 | Poziom 2 | Poziom 3 |
|---|---|---|---|---|
| Czas | nic nowego, ugięcie jak dziś | suwak „dziś, rok, 10, 50 lat” w widoku 3D | wykres z pasmem, φ(t), skurcz | etapy, cement, pielęgnacja |
| Zmęczenie | tylko gdy przekroczone: „Strzemiona pękną po ok. 12 latach pracy suwnicy” | wiersz z procentem i mapa | krzywa S-N, D, przekrój | klasa S, widmo, φ, krzywe |
| Drgania | tylko gdy za duże: „Kroki będą wyczuwalne w nocy” | częstotliwość i przycisk „Pokaż drgania” | postacie, R, PN-B-02171 | tłumienie, masa, maszyna |
| Pełzanie nieliniowe | nic | nic | krok w obliczeniach ugięcia | – |
| Upadek | nic | narzędzie w widoku Próba | energia na krzywej | masa, wysokość |
| Temperatura | jak dziś | rodzaj obciążenia | M przed i po zarysowaniu | blokada wydłużenia |

Drgania i zmęczenie nie pojawiają się na liście warunków, dopóki użytkownik nie poda pomieszczenia albo cykli.

## 9. Luki i zastrzeżenia

1. **Nie znalazłem opublikowanego przykładu zmęczenia belki żelbetowej pod suwnicą wg EC2.** Szukałem po polsku, niemiecku i angielsku. Połączyłem przykłady suwnic stalowych z przykładami prętów w mostach. λ dla prętów (p. 2.6) jest moje.
2. **Brak przykładu liczbowego dla strzemion przy zmęczeniu, skręcania cyklicznego i wzoru (3.7).** Są tylko wzory.
3. PN-B-02171, załącznik do EN 1991-1-5 i załącznik do EN 1991-3 znam ze źródeł wtórnych albo wcale. Przed wydaniem sprawdzić w PKN.
4. Normy EN czytałem w kopiach z publicznego serwera. Wzory (3.7), (6.65) do (6.79), (6.106), tabl. 2.2, 2.8, 2.9, 2.11 i 2.12 porównałem z obrazem strony, nie tylko z tekstem.
5. Przewodnik CCIP-016 (betonowe stropy) jest płatny, więc wzory na kroki biorę ze stalowego [SCI]. Sama metoda nie zależy od materiału.
6. Wartości z prób młotem odczytałem z wykresu, dokładność ok. 0,5 mm.
7. β(t) i ważenie φ to przybliżenia. Pełna superpozycja z relaksacją byłaby dokładniejsza dla belek ciągłych budowanych etapami.
8. Druga generacja: EN 1992-1-1:2023 ma zmęczenie w rozdz. 10 i zał. E [GANZ] `[sprawdzone]`. Wartości nie porównywałem.

## Źródła

- [EC2] EN 1992-1-1:2004 z AC: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf ; EN 1992-2:2005: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.2.2005.pdf
- [NA] PN-EN 1992-1-1:2008/Ap3:2018-08: https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7859
- EN 1990, 1991-1-1, 1991-1-5, 1991-1-7, 1991-3 z tego samego serwera: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1990.2002.pdf , https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.1.2002.pdf , https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.5.2003.pdf , https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.7.2006.pdf , https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.3.2006.pdf
- [WT] Dz.U. 2026 poz. 1579: https://dziennikustaw.gov.pl/D2026000157901.pdf
- [IZO] A. Łapko, R. Wasilczyk, Izolacje 1/2015: https://www.izolacje.com.pl/artykul/drogi-mosty/167830,ocena-stanu-granicznego-zmeczenia-konstrukcji-zelbetowych-w-ujeciu-norm-krajowych-i-europejskich
- [ISB] Arbeitsblatt 9: https://www.isb-ev.de/wp-content/uploads/2014/02/ab-9.pdf
- [SET] Sétra, przewodnik do EC2 dla mostów: https://www.eurocodes.fi/wp-content/uploads/1992/sahkoinen1992/Guide_EC2_EN.pdf
- [DLU] Dlubal, KB 001857: https://www.dlubal.com/en/support-and-learning/support/knowledge-base/001857
- [INF] InfoGraph, instrukcja EN 1992-1-1: https://download.infograph.de/man_en/en1992_design.pdf
- [NSC] New Steel Construction 1/2019: https://www.newsteelconstruction.com/wp/wp-content/uploads/2019/01/NSC_Jan19Tech.pdf
- [KRB] bauforumstahl, BFS-RL 07-103: https://bauforumstahl.de/wp-content/uploads/2024/04/07_103_Arbeitshilfe_Kranbahnen.pdf
- [SCI] SCI P354: https://www.steelconstruction.info/images/5/5a/SCI_P354.pdf
- [JRC] EUR 24084 EN: https://repositorio-aberto.up.pt/bitstream/10216/67114/2/9312.1.pdf
- [DG] AISC Design Guide 11, wyd. 1: https://ia802801.us.archive.org/20/items/27aiscdesignguide27structuralstainlesssteel/11-AISC_Steel_Design_Guide_11_-_Floor_Vibrations.pdf
- [STY] K. Stypuła, materiał MOIIB: https://map.piib.org.pl/uploads/editor/12Stypula-K-Wplyw-drgan-na-budynki-i-ludzi-w-budynkach-popr-66470ee61bfbc.pdf
- [HRP] Civil Engineering and Architecture 13(3A), 2025: https://www.hrpub.org/download/20250530/CEA23-14840539.pdf
- PN-90/B-03200 (wycofana): https://wroclaw.house/sites/wroclaw.house/files/documents/2021-04/pn90-B03200-konstrukcje-stalowe-obliczenia-statyczne-i-projektowanie.pdf
- [CC] How to design concrete structures using Eurocode 2, rozdz. 8: https://icci.vn/storage/documents/November2023/How%20to%20design%20concrete%20structures%20using%20Eurocode%202.pdf
- [NEJ] S. Nejadi, praca doktorska, UNSW 2005: https://unsworks.unsw.edu.au/handle/1959.4/22440
- [LEE] University of Leeds, belki pod obciążeniem stałym i powtarzalnym: https://eprints.whiterose.ac.uk/id/eprint/127691/1/Manuscript-v3.pdf
- [TŁO] Background document to EN 1991-1-7: http://files.engineering.com/files/c0997c81-f8c1-45e7-8947-f040ccbfa218/Background_document_to_EN_1991-1-7.pdf
- [FUJ] Fujikake, Li, Soeun 2009: https://dr.ntu.edu.sg/bitstream/10356/79471/2/190.%20Impact%20Response%20of%20Reinforced%20Concrete%20Beam%20and%20Its%20Analytical%20Evaluation.pdf
- [ADH] Adhikary, Li, Fujikake, przegląd badań udarowych: https://dr.ntu.edu.sg/bitstream/10356/83607/1/State-of-the-art%20review%20on%20low-velocity%20impact%20response%20of%20reinforced%20concrete%20beams.pdf
- [PCI] PCI Design Handbook, Appendix A: https://www.pci.org/Common/Uploaded%20files/PCI/Publications/PCI%20Journal/2014/Winter/PCI_Design_Handbook_Appendix_A_Blast-resistant_design_of_precast_prestressed_concrete_components.pdf
- [SPB] SPECBUD, przykładowa notka: https://www.specbud.pl/uploads/reports/SPECBUD_KONEN2_Notka.pdf
- [GANZ] H. R. Ganz, 2nd Generation of Eurocode 2: http://fib.bme.hu/2023-12-08-Webinar/2nd%20Generation%20Eurocode%202%20Concrete%20Structures%20-%20GANZ%202023-12-08-final.pdf

Skrypty: `.tmp/12-zmeczenie/skrypty/` (`zd.py` wzory, `suwnica.py` przejazd i B6, `nejadi.py` próby długotrwałe, `przelicz.py` przykłady, `dane.py` generator i kontrola JSON, `dodatki.py` liczby do tekstu).
