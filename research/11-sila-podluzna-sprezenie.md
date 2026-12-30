# 11. Siła podłużna, zginanie ukośne, stateczność boczna i sprężenie

Podstawa do zaprogramowania. Stan na 30.12.2026. Jednostki: mm, mm², mm⁴, MPa, N i Nmm we wzorach, kN i kNm w wynikach.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[z pamięci]` = bez źródła. `[wyprowadzone]` = wynika z mechaniki lub równań normy. `[policzone]` = mój skrypt. Tag w nagłówku dotyczy całego punktu.

**Znak N:** w tym raporcie i w danych testowych ściskanie jest dodatnie, jak w normie. W silniku (`wyniki.ts`, `rownowaga.ts`) dodatnie jest rozciąganie. Zamiana tylko na wejściu.

## 0. Odpowiedź w skrócie

1. **Silnik jest bliżej celu, niż wygląda.** `rownowaga()` ma już parametr `N` i liczy go poprawnie: M_Rd z siłą od −300 do 2000 kN zgadza się z moim solwerem. Wystarczy też dodać prętowi wstępne wydłużenie, żeby liczyła belkę sprężoną: 807,483 kNm w obu programach `[policzone]`.
2. **Mała siła podłużna dużo zmienia.** W belce startowej 300×500 ściskanie 200 kN podnosi M_Rd o 14% i V_Rd,c o 31%, a rozciąganie 200 kN obniża je o 17% i o 31% `[policzone]`.
3. **Zginanie ukośne licz metodą dokładną.** Wzór (5.39) przy N ≈ 0 zaniża nośność belki nawet o jedną trzecią. Metoda dokładna trwa 0,01 ms na punkt.
4. **Kątownik bez podparcia bocznego** traci 28% nośności, gdy ma pręty także w półce, i nic, gdy pręty są tylko w środniku `[policzone]`.
5. **Typowe dźwigary dachowe nie spełniają warunku (5.40a)**, więc zwolnienie z liczenia stateczności ich nie obejmuje.
6. **Sprężenie ma sens od strunobetonu:** proste sploty w belce swobodnie podpartej. Potem fazy, kablobeton, układy ciągłe, przekrój zespolony.
7. **Dzisiejszy `policzZapas` przestaje działać** po wprowadzeniu N i sprężenia, bo odwrotność wytężenia nie jest już mnożnikiem obciążenia.

Dane: [sprezenie.json](dane/sprezenie.json), [przyklady-nm-sprezenie.json](dane/przyklady-nm-sprezenie.json): 44 przykłady z 22 źródeł.

Polskie parametry: γ_C = 1,4, γ_S = 1,15 także dla stali sprężającej, cot θ ≤ 2, k_1 = 1,0 w 7.2(2). Wszystkie parametry sprężenia mają wartości zalecane, bo Ap3 nie daje im własnych punktów (NA.2.10) `[sprawdzone]` ([Ap3][ap3]).

## 1. Siła podłużna w belce

### 1.1. Skąd się bierze

| Źródło | Znak | Jak policzyć | Czy brać w SGN |
|---|---|---|---|
| Rozparcie ścian piwnicy, zbiornika, wykopu | ściskanie | reakcja od parcia × rozstaw belek | tak |
| Ściąg łuku, ramy, dachu | rozciąganie | rozpór H | tak |
| Rygiel ramy | zwykle ściskanie | z analizy ramy, użytkownik wpisuje | tak |
| Hamowanie, wiatr na ścianę szczytową | oba | siła na podporze | tak |
| Skrępowany skurcz i ochłodzenie | rozciąganie | N = R·(ε_cs + α_T·ΔT)·E_c,eff·A_c, nie więcej niż siła rysująca | zwykle nie |
| Sprężenie | ściskanie | rozdział 4 | tak |

Wzór na skrępowanie jest `[wyprowadzony]`, R od 0 (swobodna) do 1 (pełne skrępowanie). Norma pozwala pominąć temperaturę i skurcz w SGN, gdy element jest ciągliwy, z wyjątkiem stateczności (2.3.1.2(2), 2.3.2.2(2)), i pominąć wpływ odkształceń wymuszonych na N_Ed przy ścinaniu (6.2.2(1)) `[sprawdzone]`. W rysach i ugięciach trzeba je liczyć.

**Skala** `[policzone]`: 300×500, C30, ε_cs = 0,4‰, φ = 2, pełne skrępowanie daje 657 kN, a beton pęka przy ok. 460 kN. Ochłodzenie o 20°C w krótkim czasie dałoby 985 kN. Skrępowana belka więc zawsze pęka, a siła zatrzymuje się na poziomie siły rysującej. Tak samo ma działać program.

### 1.2. Kiedy belka staje się słupem

- **Kształt:** belka ma rozpiętość ≥ 3h (5.3.1(3)), słup ma h ≤ 4b i długość ≥ 3h (5.3.1(7)) `[sprawdzone]`. Kryterium siły w EN 1992-1-1 nie znalazłem.
- **Siła:** EN 1998-1 5.1.2 nazywa belką element obciążony głównie poprzecznie, w którym n = N_Ed/(A_c·f_cd) ≤ 0,1, a słupem element o n > 0,1 `[sprawdzone]` ([EC8][ec8]). To dobry próg na komunikat.
- **Efekty drugiego rzędu:** decyduje smukłość i siła, nie nazwa.

```
λ = l_0/i ≤ λ_lim = 20·A·B·C/√n        (5.13N)    A = 0,7  B = 1,1  gdy nieznane
C = 0,7 dla elementu z obciążeniem poprzecznym, czyli dla belki          5.8.3.1(1) [sprawdzone]
λ_lim = 10,8/√n
```

Belka 6 m, 300×500, C30: w pionie λ = 42, więc granica to **216 kN** (n = 0,067). W poziomie, bez podparcia przez strop, λ = 69 i granica to **78 kN** `[policzone]`. Próg drugiego rzędu przychodzi więc przed progiem „to już słup”.

Wzrost momentu metodą nominalnej sztywności, φ_ef = 1,5 `[policzone]`: 200 kN daje +6%, 322 kN +10%, 500 kN +15%, 804 kN +24%. Norma pozwala pominąć wzrost poniżej 10% (5.8.2(6)) `[sprawdzone]`.

### 1.3. Najmniejszy mimośród i imperfekcja `[sprawdzone]`

```
e_0 = max(h/30 ; 20 mm)          6.1(4), tylko przy ściskaniu, M_Ed ≥ N_Ed·e_0
e_i = l_0/400                    5.2(7), prostszy wariant (5.2)
```

e_0 to dolna granica momentu, nie dodatek. e_i dodaje się do momentu. W belce z M/N > e_0 pierwszy warunek nic nie zmienia.

### 1.4. Nośność M-N

Założenia z 6.1 jak w raporcie 01. Nowe jest to, że stan graniczny może mieć trzy postacie (rys. 6.1) `[sprawdzone]`:

| Gałąź | Co jest na granicy | Płaszczyzna odkształceń |
|---|---|---|
| A | stal na ε_ud (albo umowne 50‰ dla gałęzi poziomej) | obrót wokół najdalszego pręta |
| B | beton na ε_cu2 | obrót wokół krawędzi ściskanej |
| C | cały przekrój ściskany | obrót wokół punktu o ε_c2, w odległości (1 − ε_c2/ε_cu2)·h od krawędzi, dla f_ck ≤ 50 to 3h/7 |

**Algorytm** (jeden parametr zamiast trzech przypadków) `[wyprowadzone]`:

```
t ∈ [0; 3]:  0..1 gałąź A,  1..2 gałąź B,  2..3 gałąź C.   N(t) rośnie monotonicznie.
nosnoscMN(N):  1. N(0) > N lub N(3) < N → przekrój nie przeniesie samej siły, komunikat
               2. sprawdź t = 1 i t = 2, wybierz gałąź
               3. sieczne z połowieniem wagi do |N(t) − N| < 1e-7·|N|
               4. M_Rd = M(t) względem środka ciężkości betonu
wykres M-N:    60 wartości N od N(0) do N(3), dla dołu i dla góry
```

- Siły w betonie dają istniejące całki `calki(e)` po `pasma`. Pręt w strefie ściskanej: σ_s − σ_c(ε).
- **Odjęcie betonu zajętego przez pręty jest konieczne.** Z nim nomogram EC2 z publikacji odtwarzam do 1,6%, a w 12 z 16 punktów do 0,5%. Bez niego nośność przy dużym ściskaniu jest zawyżona do 12% `[policzone]`.
- N(3) = f_cd·A_c + ΣA_s·σ_s(ε_c2). Dla f_ck ≤ 50 stal ma wtedy 400 MPa, a nie 435, bo skrót wynosi 2‰.

**Belka startowa 300×500, 4φ20 + 2φ12, C30, γ_C = 1,4** `[policzone]`. V_Rd,max dla cot θ = 1:

| N, kN (+ ściskanie) | n | M_Rd, kNm | zmiana | M_cr, kNm | V_Rd,c, kN | λ_lim |
|---:|---:|---:|---:|---:|---:|---:|
| −300 | −0,09 | 169,8 | −26% | 11 | 47 | – |
| −200 | −0,06 | 190,7 | −17% | 20 | 61 | – |
| −100 | −0,03 | 210,6 | −8% | 28 | 75 | – |
| 0 | 0 | 229,3 | – | 36 | 88 | – |
| 100 | 0,03 | 246,6 | +8% | 45 | 102 | 61 |
| 200 | 0,06 | 262,0 | +14% | 53 | 116 | 43 |
| 322 | 0,10 | 278,6 | +21% | 63 | 133 | 34 |
| 500 | 0,16 | 298,5 | +30% | 78 | 157 | 27 |
| 1000 | 0,31 | 327,3 (największe) | +43% | 120 | 177 | 19 |
| 2000 | 0,62 | 225,8 | −2% | 203 | 177 | 14 |
| 3000 | 0,93 | 71,0 | −69% | 286 | 177 | 11 |

### 1.5. Ścinanie i skręcanie `[sprawdzone]`

```
V_Rd,c = max{ C_Rd,c·k·(100ρ_l·f_ck)^(1/3) + 0,15·σ_cp ; v_min + 0,15·σ_cp }·b_w·d       (6.2), σ_cp = N_Ed/A_c < 0,2f_cd
V_Rd,max = α_cw·b_w·z·ν_1·f_cd/(cot θ + tan θ)                                             (6.9)
T_Rd,max = 2·ν·α_cw·f_cd·A_k·t_ef·sin θ·cos θ                                              (6.30)
α_cw = 1 + σ_cp/f_cd  (do 0,25f_cd) ; 1,25  (do 0,5f_cd) ; 2,5(1 − σ_cp/f_cd)  (do f_cd)    (6.11N)
```

- **Rozciąganie:** σ_cp < 0 i człon 0,15σ_cp odejmuje się. Wynik obetnij do zera.
- **α_cw w zwykłym żelbecie:** norma podaje 1 dla konstrukcji niesprężonych, a dalsze wiersze opisuje jako ściskanie od siły obliczeniowej. Decyzja: bez sprężenia bierz min(1; α_cw). Zysku nie ma, a spadek powyżej 0,6f_cd jest uwzględniony.
- **z = 0,9d dotyczy tylko belek bez siły osiowej** (6.2.3(1)). Z siłą bierz z z równowagi przekroju. To zmiana w `scinanie.ts`.
- **Siła w prętach:** F_td = M_Ed/z + 0,5·V_Ed·cot θ, a na skrajnej podporze F_E = |V_Ed|·a_l/z + N_rozc (9.3).
- **Pierwsza rysa od skręcania** z siłą osiową: T_Rd,c = 2·A_k·t_ef·f_ctd·√(1 + σ_cp/f_ctd) `[wyprowadzone]` z naprężeń głównych. Wzór (6.26) tego nie mówi.

### 1.6. Rysy, ugięcie, zbrojenie minimalne

```
M_cr = (f_ctm + N/A_1)·I_1/y_d                                        przekrój sprowadzony [wyprowadzone]
k_c  = 0,4·[1 − σ_c/(k_1·(h/h*)·f_ct,eff)] ≤ 1                        (7.2), k_1 = 1,5 ściskanie, 2h*/3h rozciąganie [sprawdzone]
k_2  = (ε_1 + ε_2)/(2ε_1)                                             (7.13), gdy cały przekrój jest rozciągany [sprawdzone]
ζ    = 1 − β·(σ_sr/σ_s)²                                              (7.19), NIE (M_cr/M)² [sprawdzone]
```

Zapis (M_cr/M)² jest równoważny tylko przy czystym zginaniu. Dziś `zeta` w `krzywizna.ts` używa momentów. `kcSrodnika(sigmaC, …)` ma już naprężenie średnie jako argument.

Ta sama belka, faza II, M = 100 kNm `[policzone]` istniejącą funkcją `rownowaga`:

| N, kN | x, mm | σ_s, MPa | σ_c, MPa | κ, 1/km |
|---:|---:|---:|---:|---:|
| −200 | 86 | 268 | 10,2 | 3,61 |
| 0 | 127 | 192 | 12,1 | 2,91 |
| 200 | 178 | 123 | 12,9 | 2,21 |
| 400 | 245 | 68 | 12,9 | 1,60 |

Rozciąganie nie tylko obniża nośność: otwiera rysy (σ_s +40%) i zwiększa ugięcie (+24%).

### 1.7. Drugi rząd: co zaprogramować

Metoda ogólna (5.8.6) pasuje do tego silnika lepiej niż uproszczone, bo `calkujKrzywizne` już istnieje:

```
M⁰(x) = M_I(x) + N·e_i(x)
powtarzaj: κ(x) = krzywizna przekroju dla (N, Mʲ(x)), beton (3.14) z f_cd i E_cm/1,2, odkształcenia × (1 + φ_ef)
           w(x) = calkujKrzywizne(κ);   Mʲ⁺¹ = M⁰ + N·w
do zmiany w < 0,1 mm. Brak zbieżności lub M poza obwiednią = utrata stateczności.
```

E_cd = E_cm/1,2 to (5.20), φ_ef = φ·M_0Eqp/M_0Ed to (5.19) `[sprawdzone]`. Do notki i jako kontrola: metoda nominalnej krzywizny, e_2 = K_r·K_φ·(ε_yd/0,45d)·l_0²/10, (5.33) do (5.37), sprawdzona na przykładzie UK-TCC-5.4.

### 1.8. Pułapki

1. **Punkt odniesienia momentu.** `rownowaga` liczy moment względem h/2. W teowniku środek ciężkości leży gdzie indziej: dla 1050/125/250×800 to 512 zamiast 400 mm, więc N = 500 kN daje 56 kNm błędu. Przelicz: M_yc = M_h/2 + N_silnika·(y_c − h/2).
2. **Ściskanie bywa korzystne.** Do n ≈ 0,3 większe N zwiększa M_Rd. Sprawdzaj M_max razem z najmniejszym i z największym N, a stałą siłę korzystną licz z γ = 1,0.
3. **Zapas.** N i M rosną razem po promieniu. Mnożnik to przecięcie promienia z obwiednią, a nie 1/wytężenie.
4. **Nośność przestaje być cechą sekcji.** `nosnosciWzdluz` liczy ją raz na sekcję i stronę. Kluczem pamięci musi być (sekcja, strona, N).
5. **`uMin = -1`** w `rownowaga.ts` i brak gałęzi C: przy N większym od nośności funkcja zwraca ujemny moment zamiast błędu (−20,6 kNm dla 3500 kN).
6. **Strzemiona rzadsze niż 15φ:** pręt ściskany pomijasz tylko, gdy jest ściskany. Przy zmianie N może zmienić znak.

## 2. Zginanie ukośne

### 2.1. Skąd bierze się moment poziomy

| Przyczyna | Uwaga |
|---|---|
| Wiatr na belkę krawędziową lub attykę | M_z = w·h·l²/8, zwykle mały |
| Suwnica | siły poziome poprzeczne na główce szyny, dają też skręcanie. Rzędu 10% nacisku koła `[z pamięci]` |
| Płatew na spadku dachu | składowa q·sin α, dla 6,25% to 6% obciążenia |
| Przekrój niesymetryczny (L, Z) | pionowe obciążenie zgina w dwóch płaszczyznach bez żadnej siły poziomej |
| Wygięcie wstępne i obrót przy utracie stateczności | rozdział 3 |

Gdy strop trzyma belkę z boku na całej długości, moment poziomy przejmuje strop. To powinno być ustawienie domyślne.

### 2.2. Naprężenia przed zarysowaniem `[wyprowadzone]`

y w górę i z w poprzek od środka ciężkości, D = ∫y·z dA, rozciąganie dodatnie, M_y > 0 rozciąga dół, M_z > 0 rozciąga stronę −z:

```
σ(y,z) = N/A − [ M_y·(I_z·y − D·z) + M_z·(I_y·z − D·y) ]/(I_y·I_z − D²)
κ_y = (M_y·I_z − M_z·D)/[E(I_yI_z − D²)]        κ_z = (M_z·I_y − M_y·D)/[E(I_yI_z − D²)]
oś obojętna: punkty, w których σ = 0; przy N = 0 i M_z = 0: y/z = D/I_z
```

Sprawdzone na sześciu narożach kątownika 120×120×10 z materiałów AGH, zgodność do pięciu cyfr. Kątownik 300×800 z półką 300×200: oś obojętna pochylona o 33°, ugięcie boczne to 0,66 pionowego, jak w raporcie 09.

### 2.3. Nośność: metoda dokładna

```
kierunek krzywizny α, os v = y·cos α + z·sin α, ε = ε_0 + k·v
nosnosc(N, α):   ten sam parametr t ∈ [0; 3] co w 1.4, z h i d mierzonymi wzdłuż v → (M_y, M_z)
obwiednia:       α co 5° → zamknięta krzywa M_y-M_z przy stałym N
sprawdzenie:     znajdź α, przy którym (M_y, M_z) leży na promieniu (M_Edy, M_Edz); wytężenie = |M_Ed|/|M_Rd|
```

**Całka po betonie z twierdzenia Greena** `[wyprowadzone]`, bez siatki i bez obcinania wielokątów:

```
F = ∮ w·σ(v) dv      F·v̄ = ∮ w·v·σ dv      F·w̄ = ∮ ½w²·σ dv        w = oś prostopadła do v
```

Całkujesz po krawędziach obrysu, a otwór obiegasz w przeciwną stronę. Każdą krawędź dzielisz tam, gdzie ε = 0 i ε = ε_c2. Dla n = 2 trzy punkty Gaussa dają wynik ścisły, dla betonu powyżej C50 weź pięć. Działa dla każdego wielokąta, w tym L i skrzynki. Trapez i pierścień też mieszczą się w tym zapisie, więc nie trzeba 32 pasów.

### 2.4. Wzór (5.39) `[sprawdzone]`

```
(M_Edz/M_Rdz)^a + (M_Edy/M_Rdy)^a ≤ 1        N_Rd = A_c·f_cd + A_s·f_yd
prostokąt: a = 1,0 dla N_Ed/N_Rd ≤ 0,1 ;  1,5 dla 0,7 ;  2,0 dla 1,0 ;  koło: a = 2
osobne sprawdzenie w każdym kierunku wystarcza, gdy λ_y/λ_z ≤ 2, λ_z/λ_y ≤ 2 i mimośrody względne różnią się ponad 5 razy   (5.38)
```

Belka 300×500 bez siły osiowej `[policzone]`:

| M_z/M_y | M_Rdy dokładnie | M_Rdy z (5.39), a = 1 | strata przez wzór |
|---:|---:|---:|---:|
| 0 | 229,3 | 229,3 | 0% |
| 0,1 | 223,8 | 177,6 | 21% |
| 0,2 | 211,6 | 144,9 | 32% |
| 0,3 | 190,9 | 122,4 | 36% |
| 0,5 | 145,0 | 93,4 | 36% |

**Decyzja:** program liczy dokładnie. (5.39) pokazuje na poziomie 2 jako kontrolę ręczną, bo student ma ją w podręczniku.

### 2.5. Przekrój kątowy bez usztywnienia

Środnik 300×800, półka 300×200, C30, N = 0 `[policzone]`:

| Układ | Podparty z boku M_Rd | Bez podparcia M_Rd | Zmiana | Oś obojętna |
|---|---:|---:|---:|---:|
| półka na dole, 4φ25 tylko w środniku | 585,5 | 585,5 | 0% | pozioma |
| półka na dole, 6φ25 na całej szerokości | 836,9 | 605,8 | −28% | 51° |
| półka na górze, 4φ25 w środniku | 606,4 | 581,4 | −4% | −23° |

Po zarysowaniu dolna półka przestaje pracować, więc o obrocie osi decyduje położenie prętów, a nie kształt betonu. To odpowiedź na ostrzeżenie z raportu 09: zamiast „nie liczymy” program pokaże nośność.

W wierszu drugim strop musi przejąć moment poziomy 192 kNm, czyli 23% pionowego. Pokaż tę siłę, bo to ona usztywnia belkę. Ścinanie w dwóch kierunkach: norma nie podaje reguły dla belek, szukałem w 6.2. Zapisz (V_y/V_Rd,y)² + (V_z/V_Rd,z)² ≤ 1 jako przyjęcie własne z podpisem.

## 3. Stateczność boczna

### 3.1. Kiedy można nie liczyć `[sprawdzone]`

```
użytkowanie:          l_0t/b ≤ 50/(h/b)^(1/3)  i  h/b ≤ 2,5        (5.40a)
montaż i transport:   l_0t/b ≤ 70/(h/b)^(1/3)  i  h/b ≤ 3,5        (5.40b)
l_0t = odległość między stężeniami przeciwskrętnymi, b = szerokość pasa ściskanego, h = wysokość w środku l_0t
imperfekcja: wygięcie boczne l/300, l = cała długość belki           5.9(2)
```

| Belka `[policzone]` | l_0t/b | granica (5.40a) | h/b | Trzeba liczyć? |
|---|---:|---:|---:|---|
| 300×500, 6 m | 20 | 42 | 1,7 | nie |
| I-500/1200, 18 m | 36 | 37 | 2,4 | nie, na styk |
| I-500/1200, 24 m | 48 | 37 | 2,4 | tak |
| SR-300/900, 12 m | 40 | 35 | 3,0 | tak |

Zwykła belka stropowa nigdy nie dojdzie do granicy. Dźwigar dachowy prawie zawsze, dopóki nie trzyma go dach.

### 3.2. Moment krytyczny i drugi rząd

```
M_cr = C1·(π/L)·√(EI_z·GI_t)·[√(1 + ζ²) − ζ]      ζ = C2·z_g·(π/L)·√(EI_z/GI_t)          C1 = 1,12, C2 = 0,45
z_g = wysokość obciążenia nad środkiem ścinania, dodatnia nad nim
```

Podparcie widełkowe, obciążenie równomierne, bez skręcania skrępowanego. Współczynniki `[z pamięci]`, sprawdzone na belce Petersena z dokładnością 6%.

**Sztywność.** Bez rys M_cr jest ogromny: 12 600 kNm przy M_Ed = 1127 dla I-500/1200, 18 m. Po zarysowaniu GI_t spada do ok. 1/3 wartości początkowej, a gdy przy podporze powstanie rysa od skręcania, do 5-10% `[sprawdzone]` ([Pauli][pauli], [mb-news][mb]). Przyjmij E_cm/1,2, I_z z wysokości strefy ściskanej i GI_t × 1/3.

**Uproszczony drugi rząd** `[wyprowadzone]`, e_0 = L/300, wygięcie w kształcie sinusa:

```
T_I  = q·e_0·L/π  (+ ΣP·e(x_P)/2)              θ_I = q·e_0·L²/(π²·GI_t)
wzmocnienie η = 1/(1 − (M_Ed/M_cr)²)            θ = η·θ_I      T_Ed = η·T_I      M_z = M_y·θ
sprawdź: (M_y, M_z) na obwiedni z 2.3;  T_Ed razem z V_Ed;  T_Ed < T rysującego przy podporze
```

Kontrola na dźwigarze 25 m Pauliego: mój wzór daje T_I = 30,0 kNm przed wzmocnieniem, a jego obliczenie nieliniowe 33,3 kNm. Podpora widełkowa ma przenieść co najmniej **T_Ed = V_Ed·l_eff/300**, tam 57,95 kNm `[sprawdzone]`. To reguła niemiecka. EN 5.9(4) każe tylko uwzględnić to skręcanie w konstrukcji podpierającej.

Wzmocnienie dla dwuteownika 500/1200 z GI_t i EI_z obniżonymi do 1/3 `[policzone]`: 18 m 1,08, 24 m 1,64.

Autorzy niemieccy zalecają imperfekcje e = l/500 i obrót 0,75%, a gdy nie liczy się pełzania, dwa razy większe `[sprawdzone]` ([mb-news][mb]).

### 3.3. Podnoszenie na hakach (metoda Masta) `[sprawdzone]`

Belka wisi na dwóch hakach w odległości a od końców i może się obracać wokół osi haków. y_r = wysokość haka nad środkiem ciężkości.

```
L_1 = L − 2a
z_0 = g/(12·E·I_z·L)·(0,1L_1⁵ − a²L_1³ + 3a⁴L_1 + 1,2a⁵)        ugięcie boczne, gdyby ciężar działał w bok
e_i = strzałka boczna·((L_1/L)² − 1/3)      θ_i = e_i/y_r
θ_max = M_lat/M_g      M_lat = (f_r + σ_góra)·I_z/(b_g/2)
FS = 1/(z_0/y_r + θ_i/θ_max) ≥ 1,0 przeciw zarysowaniu, ≥ 1,5 przeciw zniszczeniu
```

Dwa przykłady odtworzone do 0,7%. σ_góra to ściskanie półki od sprężenia i ciężaru, f_r wytrzymałość na rozciąganie przy zginaniu. Zawiesia ukośne dokładają siłę podłużną g·L/(2·tan β), więc osiową część weź z rozdziału 1. Do faz montażu użyj f_ck(t), a ciężar zwiększ współczynnikiem dynamicznym (wartości w normie nie znalazłem, daj pole użytkownikowi).

**Transport:** belka stoi na dwóch podporach podatnych na obrót. Wzory drugiej części artykułu Masta są potrzebne, ale serwer PCI nie wydał pliku. Do tego czasu program pokazuje (5.40b) i ostrzeżenie.

### 3.4. Pułapki

- l_0t to odległość stężeń, nie rozpiętość. Płatwie przytrzymują dźwigar tylko, gdy same są stężone.
- Belka z półką na dole i wspornik mają pas ściskany po drugiej stronie. b bierz ze strony ściskanej.
- Sprężenie wewnętrzne z przyczepnością nie wywołuje wyboczenia, bo cięgno wygina się razem z belką. Momenty drugiego rzędu daje sprężenie zewnętrzne (5.10.7(1)) `[sprawdzone]`.

## 4. Sprężenie

### 4.1. Dwie technologie

| | Strunobeton | Kablobeton |
|---|---|---|
| Kolejność | naciąg, beton, zwolnienie | beton, naciąg w kanale, iniekcja |
| Trasa | prosta, czasem załamana | paraboliczna, zgodna z wykresem M |
| Zakotwienie | przyczepność na długości l_pt | głowica stalowa |
| Straty doraźne | relaksacja w formie, skrócenie, temperatura | tarcie, poślizg szczęk, kolejność naciągu |
| Gdzie | dźwigary dachowe, belki mostowe, płyty kanałowe | mosty monolityczne, transfery, stropy |

Polskie hale robi się ze strunobetonu: Consolis φ12,5 w C40/50, Betard typowo φ15,7 w C50/60, Pekabex C50/60 do ponad 50 m `[sprawdzone]`.

### 4.2. Stal i siła naciągu `[sprawdzone]`

| Splot Y1860S7 | A_p, mm² | F_pk, kN | F_p0,1k, kN | największy naciąg, kN | po przekazaniu, kN |
|---|---:|---:|---:|---:|---:|
| φ12,5 | 93 | 173 | 152 | 137 | 129 |
| φ15,2 | 139 | 259 | 228 | 205 | 194 |
| φ15,7 | 150 | 279 | 246 | 221 | 209 |

```
σ_p,max = min(0,8·f_pk ; 0,9·f_p0,1k)         (5.41)       w chwili naciągu
σ_pm0   = min(0,75·f_pk ; 0,85·f_p0,1k)       (5.43)       zaraz po przekazaniu
f_pd = f_p0,1k/1,15,  E_p = 195 GPa (splot), 205 GPa (drut, pręt)              3.3.6
wykres: gałąź pozioma bez limitu albo wzmocniona do ε_ud = 0,02                 3.3.6(7)
beton przy naciągu: σ_c ≤ 0,6·f_ck(t), w strunobetonie 0,7 po potwierdzeniu badaniami   (5.42)
powyżej 0,45·f_ck(t) pełzanie nieliniowe
```

W praktyce decyduje f_p0,1k. Dwie ostatnie kolumny policzyłem ze wzorów. Pełna tabela 11 splotów jest w `sprezenie.json`.

### 4.3. Trasa i obciążenie zastępcze `[wyprowadzone]`

e(x) = odległość cięgna pod środkiem ciężkości.

| Trasa | Działanie na beton |
|---|---|
| prosta, stałe e | N = −P, stały moment −P·e |
| parabola o strzałce f na długości l | obciążenie w górę q_p = 8Pf/l² |
| załamana o kąt Δα | siła w górę P·Δα |
| koniec cięgna | siły P·cos α, P·sin α i moment P·cos α·e |

**Układ statycznie wyznaczalny:** M_p(x) = −P(x)·e(x), bez reakcji. **Belka ciągła:** dochodzi moment wtórny od reakcji. W tym silniku najprościej podać sprężenie jako wymuszoną krzywiznę κ_p = −P·e/(E·I), tą samą drogą co temperatura. Solver sam da reakcje i moment wtórny.

Moment wtórny należy do obciążeń z γ_P = 1,0. Moment pierwotny w SGN siedzi w nośności, więc nie może wystąpić po obu stronach `[sprawdzone]` (5.10.1(3), (4), 5.10.7(2)).

### 4.4. Straty `[sprawdzone]`, wzory w układzie do programu

```
1. Tarcie (kablobeton)       P(x) = P_max·e^(−μ(θ + kx))                                        (5.45)
                             μ = 0,19 splot w kanale stalowym, k = 0,005 do 0,01 rad/m           tabl. 5.1
                             θ = suma kątów trasy; parabola 8fx/l²
2. Poślizg szczęk w          p = nachylenie wykresu P przy zakotwieniu, N/mm
                             x_A = √(w·E_p·A_p/p)     ΔP_A = 2·p·x_A                              [wyprowadzone]
                             w = 6 ± 2 mm (CCL). Gdy x_A > długość belki, licz bilans pól na całej długości.
3. Relaksacja (klasa 2)      Δσ_pr = σ_pi·0,66·ρ_1000·e^(9,1μ)·(t/1000)^(0,75(1−μ))·10⁻⁵          (3.29)
                             ρ_1000 = 2,5%, μ = σ_pi/f_pk, końcowa dla t = 500 000 h
4. Skrócenie betonu          strunobeton, bez iteracji:
                             Δσ_el = α·σ_c^P/(1 + α·(A_p/A_c)(1 + A_c·e²/I_c))                     [wyprowadzone]
                             σ_c^P = (σ_p·A_p/A_c)(1 + A_c·e²/I_c) − M_g·e/I_c,  α = E_p/E_cm(t)
                             kablobeton: ΔP_el = A_p·E_p·Σ[j·Δσ_c/E_cm(t)], j = (n−1)/2n           (5.44)
5. Obróbka cieplna           ΔP_θ = 0,5·A_p·E_p·α_c·(T_max − T_0)                                  (10.3)
6. Pełzanie, skurcz,         Δσ = [ε_cs·E_p + 0,8Δσ_pr + (E_p/E_cm)·φ·σ_c,QP] /
   relaksacja                     {1 + (E_p/E_cm)(A_p/A_c)(1 + A_c·z_cp²/I_c)(1 + 0,8φ)}            (5.46)
```

- σ_c,QP to naprężenie w betonie na poziomie cięgna od sprężenia i obciążeń prawie stałych. Bez ciężaru własnego strata wychodzi zawyżona.
- Typowy wynik w przykładach: strata sprężysta 8%, razem po 100 latach **15 do 18%**.
- φ z załącznika B odnosi się do modułu 1,05E_cm (3.1.4(2)). SOFiSTiK dzieli przez 1,05, polski podręcznik mostowy nie. Różnica straty ok. 2%. Trzymaj się jednej drogi w całym silniku: dziś `reologia.ts` nie dzieli.
- Prefabrykaty: cement R, wiek skorygowany temperaturą (B.10), skurcz autogeniczny pomijalny po obróbce cieplnej (10.3.1.2(3)).

### 4.5. Nośność na zginanie

```
ε_p = ε_p0 + Δε(y)          ε_p0 = γ_P·P_m,t/(A_p·E_p),  γ_P = 1,0          2.4.2.2(1), 6.1(2)P [sprawdzone]
σ_p = min(E_p·ε_p ; f_pd)    dalej jak pręt: ta sama równowaga, N_Ed = siła zewnętrzna bez P
```

- **Cięgno w strefie ściskanej** traci naciąg, ale nadal ciągnie. Odejmij beton, jak przy pręcie.
- **Bez przyczepności:** Δσ_p,ULS = 100 MPa bez obliczeń (5.10.8(2)) i M_Rd ≥ 1,15M_cr (9.2.1.1(4)) `[sprawdzone]`.
- **Ochrona przed kruchym zniszczeniem** (5.10.1(5), (6)): cięgna strunobetonowe z przyczepnością to metoda B i zwykle wystarczają. Dla kabli sprawdź zbrojenie minimalne.
- Dla ścinania i zakotwienia siła w cięgnie przy końcu belki rośnie dopiero na l_pt2, potem do l_bpd.

### 4.6. Ścinanie i skręcanie `[sprawdzone]`

```
σ_cp = P_m,t/A_c + N_zewn/A_c           V_Ed,red = V_Ed − P·sin α      (cięgno pochylone pomaga albo szkodzi)
strefa bez rys (σ_dół < f_ctk,0,05/γ_C):  V_Rd,c = (I·b_w/S)·√(f_ctd² + α_l·σ_cp·f_ctd)                 (6.4)
                                          α_l = l_x/l_pt2 ≤ 1 strunobeton, 1 kablobeton
strefa zarysowana:                        (6.2) z 0,15·σ_cp
szerokość:  kanał po iniekcji φ > b_w/8:  b_w,nom = b_w − 0,5Σφ    bez iniekcji lub plastik: b_w − 1,2Σφ   (6.16), (6.17)
V_Rd,max i T_Rd,max z α_cw jak w 1.5
```

- (6.4) nie obowiązuje bliżej podpory niż punkt przecięcia osi ciężkości z prostą pod 45° od krawędzi podpory (6.2.2(3)).
- W dwuteowniku największe naprężenie główne może leżeć na styku z półką. Sprawdź oś, oba styki i kilka punktów środnika, weź najmniejsze V_Rd,c. Funkcja `szerokosc(y)` z raportu 09 to umożliwia.
- (6.4) dotyczy jednoprzęsłowych belek bez zbrojenia na ścinanie. Strzemiona minimalne i tak są wymagane.

### 4.7. Rysy, dekompresja, naprężenia `[sprawdzone]`

| Ekspozycja | Cięgna z przyczepnością, kombinacja częsta |
|---|---|
| X0, XC1 | w_k ≤ 0,2 mm |
| XC2, XC3, XC4 | w_k ≤ 0,2 mm **oraz** dekompresja od kombinacji prawie stałej |
| XD, XS | dekompresja |

- **Dekompresja:** całe cięgno leży co najmniej 25 mm w betonie ściskanym (7.3.1(5)). Praktycznie: σ ≥ 0 na krawędzi. W polskim podręczniku mostowym ten zasięg to 100 mm, bo tak chce część mostowa.
- **Siła charakterystyczna:** r_sup/r_inf = 1,05/0,95 dla strun, 1,10/0,90 dla kabli (5.10.9).
- Granice: 0,6f_ck od kombinacji charakterystycznej w XD, XF, XS (w Polsce k_1 = 1,0), 0,45f_ck od prawie stałej, cięgno ≤ 0,75f_pk.
- **Po zarysowaniu:** ta sama faza II co w żelbecie, z cięgnem jako prętem o wstępnym wydłużeniu i z α = E_p/E_c. W ρ_p,eff cięgno wchodzi z mnożnikiem ξ_1 (7.10); starsze wydania miały ξ_1², zmieniła to poprawka AC2. ξ dla splotu: 0,6 w strunobetonie, 0,5 w kablobetonie do C50/60 (tabl. 6.2). Przyrost Δσ_p licz od chwili, gdy beton obok ma zero odkształcenia.
- Zbrojenie minimalne na rysy odpada tam, gdzie od kombinacji charakterystycznej rozciąganie nie przekracza f_ct,eff (7.3.2(4)).

### 4.8. Ugięcie i strzałka odwrotna `[wyprowadzone]`

```
strzałka od sprężenia:  prosta  −P·e·L²/(8EI)     parabola  −5q_pL⁴/(384EI)     osłonięte: −P·e·[L² − (2l_x + l_t)²]/(8EI)
po przekazaniu:  E_cm(t_0), ciężar własny
po latach:       część od P_śr·φ + część od P_m∞ + stałe·(1 + φ) + ψ_2Q
```

Program nie potrzebuje tych wzorów: P(x)·e(x)/(E·I) trafia do `calkujKrzywizne`. Wzory służą do testu. Przykład FHWA (109 stóp, trzy grupy splotów) wychodzi z odchyłką 0,8%.

**Uwaga dla ekranu:** ujemne ugięcie znaczy „w górę”. Belka może być wygięta w górę po montażu i w dół po 50 latach. To jest właśnie do pokazania.

### 4.9. Strefa transferu i zakotwienia `[sprawdzone]`

```
f_bpt = η_p1·η_1·f_ctd(t)       η_p1 = 3,2 splot, 2,7 drut nagniatany      (8.15)
l_pt  = α_1·α_2·φ·σ_pm0/f_bpt    α_1 = 1,0 stopniowo, 1,25 nagle ; α_2 = 0,19 splot, 0,25 drut   (8.16)
l_pt1 = 0,8·l_pt (naprężenia przy przekazaniu)      l_pt2 = 1,2·l_pt (nośność)      (8.17), (8.18)
l_bpd = l_pt2 + α_2·φ·(σ_pd − σ_pm∞)/f_bpd ,   f_bpd = η_p2·η_1·f_ctd, η_p2 = 1,2 splot            (8.20), (8.21)
l_disp = √(l_pt² + d²)           dalej rozkład naprężeń jest liniowy             (8.19)
```

- Splot φ13 w C50/60: 1077 mm po dobie, 457 mm po 28 dniach. Politechnika Krakowska zmierzyła po 20 h 825 do 1125 mm.
- **Najgorszy przekrój przy przekazaniu** leży na końcu l_pt1, nie w środku: P jest pełne, a ciężar jeszcze nie pomaga. Dlatego producenci dają dwa sploty u góry albo osłaniają część splotów rurką.
- **Kablobeton:** rozchodzenie siły pod kątem arc tan 2/3 = 33,7° (8.10.3(5)), γ_P = 1,2 dla efektów lokalnych, zbrojenie z modelu kratownicowego, przy σ_s ≤ 300 MPa bez sprawdzania rys. Siła rozłupująca T ≈ 0,25·P·(1 − a/h) `[z pamięci]`. Docisk pod głowicą sprawdza aprobata systemu, nie program.

### 4.10. Układy strun i dwie belki wzorcowe

- **Rozstaw strun** (rys. 8.14): w pionie ≥ max(2φ, d_g), w poziomie ≥ max(2φ, d_g + 5, 20 mm). **Kanały** (rys. 8.15): w pionie ≥ max(φ, d_g, 40 mm), w poziomie ≥ max(φ, d_g + 5, 50 mm) `[sprawdzone]`.
- **Otulina** c_min,dur cięgien jest o 10 mm większa niż prętów (poza X0): S4 XC1 25, XC2/XC3 35, XC4 40, XD1 45 (tabl. 4.5N) `[sprawdzone]`.
- Rzędy co 40 do 50 mm, pierwszy ok. 50 do 65 mm od spodu, dwa sploty u góry. Tak wyglądają obie belki z podręcznika Ministerstwa Infrastruktury `[sprawdzone]`.
- Katalog Consolis podaje wprost liczbę splotów: SR-300/900/12,00/**08** przenosi 664 kNm, SR-300/1350/18,00/**10** 1305 kNm. Jedenaście takich belek jest w danych.

Belki do programu, γ_C = 1,4, naciąg 1350 MPa, φ12,5, RH 60% `[policzone]`:

| | 300×900, 12 m, 8 + 2 sploty, C40/50 | I-500/1200, 18 m, 14 + 2 sploty, C50/60 |
|---|---:|---:|
| Obciążenie ponad ciężar g + q, kN/m | 14,0 + 5,4 | 7,0 + 7,2 |
| P zaraz po przekazaniu / po latach, kN | 1212 / 1066 | 1921 / 1651 |
| Strata całkowita | 15% | 18% |
| σ na końcu l_pt przy przekazaniu, góra / dół, MPa | −2,5 / 11,9 | −1,7 / 14,1 |
| σ dół od kombinacji częstej, MPa | −0,2 (dekompresja o włos niespełniona) | 4,3 |
| M dekompresji / rysujący / M_Rd, kNm | 385 / 527 / 807 | 1083 / 1486 / 1981 |
| M_Ed, kNm | 606 | 1127 |
| V_Rd,c poza strefą transferu, (6.4), kN | 569 | 428 |
| l_pt, mm | 735 | 683 |
| Ugięcie po przekazaniu / końcowe, mm | −5 / +5 | −10 / −8 |

W obu belkach bliżej granicy jest dekompresja niż nośność. To typowe i warto to pokazać. W pierwszej rozciąganie 2,5 MPa u góry przekracza f_ctk,0,05(t) = 1,9 MPa, więc trzeba prętów górnych albo osłonięcia części splotów.

### 4.11. Jaki zakres ma sens

| Etap | Zakres | Ocena |
|---:|---|---|
| S1 | Proste sploty z przyczepnością, belka swobodnie podparta, straty, M, V, dekompresja, naprężenia przy przekazaniu, strzałka | **Najwięcej za najmniej.** Obejmuje dźwigary dachowe i podciągi z polskich katalogów |
| S2 | Osłonięte sploty, sploty górne, fazy: przekazanie, podnoszenie, montaż, użytkowanie | Potrzebne do uczciwego wyniku S1 na końcach belki |
| S3 | Kablobeton z przyczepnością, trasa paraboliczna i załamana, tarcie, poślizg, belka ciągła z momentem wtórnym | Dobra dydaktyka: obciążenie zastępcze widać na wykresie |
| S4 | Cięgna bez przyczepności i zewnętrzne | Mały koszt po S3, Δσ = 100 MPa. Rzadkie w belkach |
| S5 | Belka z nadbetonem, dwa betony, historia obciążeń | Najdroższe: każda faza ma inny przekrój. Bez tego nie ma belek mostowych i stropów zespolonych |

Programu nie zastąpi aprobata systemu (głowice, minimalne f_cm(t), promienie), zmęczenie (6.8) ani pożar. Pożar ma osobny raport.

## 5. Próba do zniszczenia i rysunek 3D

| Temat | Próba | Bryła 3D |
|---|---|---|
| Siła podłużna | Przełącznik: N stałe albo rośnie razem z obciążeniem. Przy ściskaniu ponad n ≈ 0,3 postać zmienia się z uplastycznienia stali na zmiażdżenie bez ostrzeżenia. Po każdym kroku dodaj N·w | Strzałki na czołach belki. Przy rozciąganiu rysy na całej wysokości |
| Drugi rząd | Koniec próby, gdy iteracja się nie zbiega: nowe zdarzenie `wyboczenie` | Ugięcie w skali, linia działania siły prosta |
| Zginanie ukośne | Przyrost po promieniu (M_y, M_z). Pierwszy płynie pręt narożny | Oś obojętna pod kątem jako pochylona płaszczyzna przez belkę, zmiażdżenie w narożu, a nie na krawędzi |
| Stateczność | Krzywa obciążenie-przemieszczenie boczne, zdarzenie `zwichrzenie` | Widok z góry z wygięciem, przekroje obrócone o θ |
| Sprężenie | P stałe, rośnie tylko obciążenie. Nowe zdarzenia: `dekompresja` przed `zarysowanie`, `plyniecieCiegna`, `poslizgSplotu`, gdy rysa wchodzi w l_bpd | Cięgna w osobnym kolorze danych, na l_pt narastające nasycenie, głowice i kanały. Belka wygięta w górę na początku próby |

- **Prawo materiałów w próbie:** splot liczony ze średnimi wartościami, f_p0,1k i gałąź do f_pk przy 3,5%.
- `dlaMomentu(M)` zakłada κ > 0. W belce sprężonej κ zmienia znak przy małym M. Do dekompresji i zarysowania licz przekrój niezarysowany liniowo, a `rownowaga` włączaj dopiero po rysie, gdzie κ > 0.
- `Zniszczenie` dostaje pole `katOsi` (domyślnie 0) i dwa nowe rodzaje: `zwichrzenie`, `poslizgCiegna`.

## 6. Przykłady z publikacji

**44 przykłady, 22 źródła. 34 zgodne, 5 z inną regułą niż polska, 5 z błędem w źródle.** W przykładach zgodnych 136 wartości: średnia odchyłka 0,37%, największa 6,1% (stalowy HEB 800 z charakterystykami z pamięci). Ze wszystkich 167 wartości bez błędu źródła 144 mieszczą się w 1%. Największe odchyłki, 13 i 14%, mają słupy, w których źródło odczytało M_Rd z nomogramu.

| Przykład | Co sprawdza | Wynik źródła | Własne | Największa odchyłka | Status |
|---|---|---:|---:|---:|---|
| NM-ECP-6.1-obwiednia | Przekrój 500x1000, zbrojenie symetryczne, C30: punkty charakterystyczne obwiedni M-N | `M_Rd2` = 2821 | 2821 | +0,26% | zgodny |
| NM-ECP-6.2-obwiednia | Ten sam przekrój z betonu C90 i dwa razy mocniejszym zbrojeniem | `N_Rd3` = 17476 | 17476 | -0,72% | błąd w źródle |
| NM-SOF-4 | Dobór zbrojenia symetrycznego 300x500 dla N = 1785 kN i M = 382 kNm | `A_s_tot` = 3519 | 3503 | -0,46% | zgodny |
| NM-CSI-002 | Przekrój 350x550, dwa rzędy po 5 prętów, mały mimośród | `M_Rd_N2374` = 593,5 | 599,3 | +0,98% | zgodny |
| NM-CSI-WALL-001 | Przekrój 300x1500 z prętami w pięciu warstwach | `M_Rd_N4340` = 2503 | 2521 | +0,73% | zgodny |
| NM-CHA-nomogram | Nomogram EC2 dla prostokąta z d1/h = 0,10: 16 punktów, w tym rozciąganie i prawie osiowe ściskanie | `mu_omega1_ni0.4` = 0,4883 | 0,4883 | +1,63% | zgodny |
| UK-SOF-5 | 400x500, jedna czwarta zbrojenia na każdym boku, N = 1600 kN, M_y = 500, M_z = 450 kNm: potrzebne zbrojenie | `A_s_tot` = 11590 | 11869 | +2,41% | zgodny |
| UK-CHI-skrzynka | Skrzynka 610x610, ścianka 127, 16 prętów, N = 2541,7 kN, M_x = 645,6, M_y = 322,8 kNm | `A_s_tot` = 4059 | 4059 | +0,00% | zgodny |
| UK-TCC-5.1 | 300x300, 4φ25, wzór (5.39) i smukłość | `suma_539` = 0,64 | 0,6264 | -2,13% | zgodny |
| UK-TCC-5.3 | 500x500, 12φ32, duża siła osiowa | `suma_539` = 0,43 | 0,3694 | -14,09% | błąd w źródle |
| UK-TCC-5.4 | 350x350, 8φ32, smukły w jednym kierunku: mimośród II rzędu metodą nominalnej krzywizny | `M_Rdy` = 240,5 | 271,4 | +12,84% | inna reguła |
| UK-AGH-katownik | Kątownik 120x120x10, M = 3 kNm w płaszczyźnie pionowej, bez podparcia bocznego: naprężenia w narożach | `sigma_F` = 105,2 | 105,2 | -0,00% | zgodny |
| ST-MAST-BT77 | Podnoszenie belki mostowej BT-77 o długości 42,4 m na hakach 2,3 m od końców | `FS` = 2,2 | 2,189 | -0,51% | zgodny |
| ST-MAST-IV | Podnoszenie belki AASHTO typ IV o długości 31,7 m | `FS` = 2,5 | 2,484 | -0,66% | zgodny |
| ST-UFL-FBT78 | Obciążenie krytyczne belki FBT78 o rozpiętości 48,8 m na łożyskach | `q_cr` = 66,8 | 66,8 | +1,22% | zgodny |
| ST-PET-HEB800 | Sprężyste obciążenie krytyczne belki na podporach widełkowych, 15 m, obciążenie na górze, w osi i na dole | `q_cr_gora` = 39,5 | 37,09 | -6,09% | zgodny |
| ST-PAU-widelki | Dźwigar sprężony 25 m: moment skręcający na podporze widełkowej T = V·l/300 | `T_Ed` = 57,95 | 57,95 | -0,01% | zgodny |
| ST-PAU-platew | Płatew V 9,65 m w montażu: najmniejsza szerokość pasa, przy której nie trzeba liczyć stateczności | `b_wym` = 250 | 250,8 | +0,30% | zgodny |
| SP-WRM5-straty | Belka strunobetonowa odwrócone T 650 mm, 22 sploty 150 mm², przęsło 14,5 m | `P_mt_100lat` = 2548 | 2550 | -1,45% | zgodny |
| SP-WRM8-straty | Belka strunobetonowa T27 o wysokości 1100 mm, 22 sploty 150 mm², przęsło 27 m | `P_mt_100lat` = 3545 | 3545 | +0,18% | zgodny |
| SP-SOF17-naciag | Granice siły w cięgnie 19 splotów Y1770: (5.41) i (5.43) | `sigma_p_max` = 1368 | 1368 | +0,00% | zgodny |
| SP-SOF17-naprezenia | Belka 1000x1000, 20 m, jedno cięgno: naprężenie na dole przed iniekcją (netto) i po niej (sprowadzony) | `sigma_P_netto` = 12,47 | 12,47 | +0,18% | zgodny |
| SP-SOF18-reologia | Ta sama belka: pełzanie i skurcz z załącznika B | `fi_0` = 1,463 | 1,463 | -0,02% | zgodny |
| SP-SOF18-straty | Ta sama belka: strata od pełzania i skurczu wg (5.46) | `delta_sigma_csr` = 68,46 | 68,43 | -0,04% | zgodny |
| SP-SOF22-relaksacja | Relaksacja splotów klasy 2 po 1000 h, (3.29) | `proc_mu0.7` = 0,9637 | 0,9637 | +0,00% | zgodny |
| SP-WRM5-pelzanie | Pełzanie belki po obróbce cieplnej, cement R, RH 80% | `fi_0` = 1,4 | 1,404 | +0,29% | zgodny |
| SP-FHWA-skrocenie | Dźwigar AASHTO VI 33,5 m, 44 sploty: strata od skrócenia betonu | `delta_sigma_el` = 94,46 | 94,34 | -0,12% | zgodny |
| SP-TOP-tarcie | Kablobeton 20 m, trasa paraboliczna o strzałce 558 mm: tarcie i poślizg 5 mm | `P_srodek` = 3376 | 3376 | +0,12% | inna reguła |
| SP-TOP-skrocenie | Kablobeton 20 m, cięgna napinane kolejno: skrócenie betonu | `sigma_cg_srodek` = 14,97 | 15,57 | wszystkie wartości źródła błędne | błąd w źródle |
| SP-WRM5-MRd | Przekrój zespolony 900x770, C30 w płycie, 20 splotów w dwóch rzędach | `M_Rd` = 2365 | 2365 | +1,85% | zgodny |
| SP-WRM8-MRd | Przekrój zespolony T27 1310 mm, 20 splotów w czterech rzędach | `M_Rd` = 4415 | 4415 | +1,85% | zgodny |
| SP-FHWA-Mn | Dźwigar AASHTO VI z płytą: nośność charakterystyczna wg AASHTO | `M_n` = 14503 | 14502 | -0,07% | inna reguła |
| SP-CSI-PT | Pasmo 914x254 z cięgnem bez przyczepności 198 mm²: potrzebna stal miękka | `A_s` = 1536 | 1536 | +0,02% | inna reguła |
| SP-CSI-PT-naprezenia | To samo pasmo: naprężenia na dole po naciągu i w użytkowaniu | `sigma_naciag` = -2,839 | -2,838 | -0,05% | zgodny |
| SP-ECP-6.3 | Belka 100x200, C40, σ_cp = 5 MPa: V_Rd,c w strefie zarysowanej (6.2b) i niezarysowanej (6.4) | `V_Rdc_zarysowany` = 24,08 | 24,08 | +0,26% | zgodny |
| SP-SOF8-VN | 300x500, V = 343 kN, N = 500 kN ściskania, załącznik niemiecki | `V_Rdc_zarysowany` = 132,7 | 132,8 | +0,19% | inna reguła |
| SP-WRM5-scinanie | Belka odwrócone T przy podporze: σ_cp pominięte, bo siła dopiero narasta | `V_Rds` = 929 | 936 | +1,48% | błąd w źródle |
| SP-WRM8-scinanie | Belka T27 przy podporze pośredniej | `V_Rds` = 1094 | 1095 | +0,51% | błąd w źródle |
| SP-WRM5-dekompresja | Belka odwrócone T: naprężenie na dole od kombinacji częstej po 210 dniach i 100 latach | `sigma_210dni` = 1,69 | 1,709 | +1,51% | zgodny |
| SP-WRM8-dekompresja | Belka T27: naprężenie na dole od kombinacji częstej | `sigma_oddanie` = 4,12 | 4,116 | +0,14% | zgodny |
| SP-FHWA-strzalka | Dźwigar AASHTO VI 33,2 m: strzałka odwrotna od sprężenia i ciężaru, część splotów osłonięta przy podporach | `f_0` = -38,61 | -38,52 | +0,82% | zgodny |
| SP-SER-transmisja-C40 | Długość transmisji splotu 13 mm w betonie C40 po 1, 2, 7 i 28 dniach | `l_pt_t1` = 1250 | 1251 | +0,08% | zgodny |
| SP-SER-transmisja-C50 | Długość transmisji splotu 13 mm w betonie C50 po 1, 2, 7 i 28 dniach | `l_pt_t1` = 1077 | 1078 | +0,08% | zgodny |
| SP-CON-katalog-SR | Dźwigary dachowe SR: moment i siła poprzeczna z tabeli nośności | `M_SR-300/900/12/08` = 664 | 663,4 | -0,09% | zgodny |

„Wynik źródła” pokazuje jedną wybraną wartość, odchyłka to największa ze wszystkich. Sprawdzian ponownie liczy każdy przykład z pól `dane` i wykrył pięć celowych uszkodzeń z pięciu.

### 6.1. Błędy znalezione w źródłach

| Przykład | Źródło | Poprawnie | Powód |
|---|---:|---:|---|
| WR-M-22, belka odwrócone T, V_Rd,c1 | 329 kN | 199 kN | wydrukowane podstawienie daje 199. Miarodajne staje się 231 kN |
| WR-M-22, T27, ρ_l | 4,89‰ | 3,89‰ | 942/(200·1210) |
| WR-M-22, T27, V_Rd,max | 6357 kN | 5750 kN | cot θ = 1, a w mianowniku wydrukowano 1,43 |
| ECP 6.2, największy moment C90 | 6948,7 kNm | 5921 kNm | sprzeczne z jego własną tabelą |
| ECP 6.2, ściskanie osiowe C90 | 22 100 kN | 28 220 (blok), 33 320 (parabola) | współczynnik wypełnienia użyty przy równomiernym ściskaniu |
| TCC 5.3, N_Rd | 10 299 kN | 11 278 kN | 9648·435 to 4195, nie 3216 |
| Topic 2, naprężenie przy cięgnie | 14,97 MPa | 15,57 MPa | rachunek |

WR-M-22 to oficjalny podręcznik Ministerstwa Infrastruktury. Wnioski jego przykładów się nie zmieniają, ale liczby na ścinanie nie nadają się na test. Dodatkowo przyjmuje β_cc = 0,45 dla 3 dni, choć ze wzoru (3.2) wychodzi 0,66.

## 7. Rekomendacja

### 7.1. Kolejność

| Krok | Co | Zależy od | Dlaczego tu |
|---:|---|---|---|
| 1 | N w przekroju: M_Rd(N), M_cr, V_Rd,c, rysy, ugięcie, wykres M-N, zapas po promieniu | – | `rownowaga` już to liczy, reszta to przekazanie siły |
| 2 | Efekty drugiego rzędu w płaszczyźnie belki | 1 | bez tego N > 216 kN w belce startowej daje wynik niebezpieczny |
| 3 | Sprężenie S1 | 1 | sprężenie to N i pręt z wydłużeniem wstępnym |
| 4 | Zginanie ukośne, kątownik bez podparcia | obrys z raportu 09 | usuwa istniejące „nie liczymy” |
| 5 | Stateczność boczna i podnoszenie | 4 | potrzebuje obwiedni M_y-M_z |
| 6 | Sprężenie S2, S3 | 3, 5 | fazy potrzebują podnoszenia |
| 7 | Sprężenie S4, S5 | 6 | |

### 7.2. Pola w `zProjekt`

Każde pole ma `.default()`, więc `zProjekt.parse` uzupełni stary plik i `wersja: 1` zostaje. Wartości domyślne wyłączają nową funkcję, więc stare wyniki się nie zmieniają. Typ `Projekt` będzie wymagał tych pól, więc dopisz je w `nowyProjekt()` i `przyklady.ts`.

```ts
// nowy wariant zObciazenie. Dodatnia = rozciąga, jak w wyniki.ts. Interfejs pokazuje wybór „ściska / rozciąga” i liczbę dodatnią.
z.object({ ...obcBaza, rodzaj: z.literal('podluzna'), x1: nieujemna, x2: dodatnia, N: z.number(),
  /** Linia działania poniżej środka ciężkości przekroju, mm. */ mimosrodY: z.number().default(0) }),
// sila i liniowe
kierunek: z.enum(['pion', 'poziom']).default('pion'),
// temperatura
srednia: z.number().default(0),                                     // równomierna zmiana, °C

// belka
skrepowanie: z.number().min(0).max(1).default(0),                   // R ze wzoru w 1.1
podparcieBoczne: z.object({
  rodzaj: z.enum(['ciagle', 'podpory', 'punkty']).default('ciagle'), // ciągłe = strop, dzisiejsze zachowanie
  punkty: z.array(nieujemna).default([]),                            // m, tylko dla 'punkty'
}).default({ rodzaj: 'ciagle', punkty: [] }),
montaz: z.object({ hakOdKonca: nieujemna, wysokoscHaka: nieujemna, katZawiesia: z.number().min(30).max(90),
  wspDynamiczny: dodatnia, wiek: dodatnia }).nullable().default(null),

// materialy
cement: z.enum(['S', 'N', 'R']).default('N'),                       // dziś stałe N w reologia.ts

// korzeń projektu
sprezenie: z.object({
  technologia: z.enum(['strunobeton', 'kablobeton']),
  splot: z.enum(SPLOTY),                                            // np. 'Y1860S7 φ12,5', dane z sprezenie.json
  fckPrzekazania: dodatnia, wiekPrzekazania: dodatnia,              // MPa, dni
  zwolnienie: z.enum(['stopniowe', 'nagle']).default('stopniowe'),
  ciegna: z.array(z.object({
    id, sploty: z.number().int().min(1).max(60),                    // strunobeton: liczba w rzędzie, kablobeton: w kablu
    naciag: dodatnia,                                               // MPa w chwili naciągu
    trasa: z.discriminatedUnion('ksztalt', [
      z.object({ ksztalt: z.literal('prosta'), y: dodatnia }),
      z.object({ ksztalt: z.literal('parabola'), yLewa: dodatnia, ySrodek: dodatnia, yPrawa: dodatnia }),
      z.object({ ksztalt: z.literal('lamana'), punkty: z.array(z.object({ x: nieujemna, y: dodatnia })).min(2).max(12) }),
    ]),
    osloniete: z.object({ lewa: nieujemna, prawa: nieujemna }).default({ lewa: 0, prawa: 0 }),   // m, strunobeton
    kanal: z.object({ srednica: dodatnia, mu: dodatnia, k: nieujemna, poslizg: nieujemna,
      naciagZ: z.enum(['lewa', 'prawa', 'obie']), przyczepnosc: z.boolean() }).nullable().default(null),
  })).min(1).max(24),
}).nullable().default(null),

// parametry
gammaP: dodatnia.default(1), gammaCE: dodatnia.default(1.2),
```

Domyślne sprężenie po włączeniu: strunobeton, Y1860S7 φ12,5, dwa rzędy na y = 50 i 100 mm, dwa sploty 50 mm od góry, 1350 MPa, f_ck,przekazania = 0,7f_ck, 1 dzień, cement R.

### 7.3. Funkcje i typy

| Plik | Zmiana |
|---|---|
| `sgu/rownowaga.ts` | `prety: { y; As; eps0?: number; prawo?: PrawoStali }[]`, gałąź C, wynik „N poza zakresem” zamiast ujemnego M. Warstwy łącz po (y, eps0, prawo) |
| `sgn/zginanie.ts` | `nosnoscZginania(model, sekcja, strona, N = 0, slad?)`, moment względem y_c |
| nowy `sgn/mn.ts` | `wykresMN(model, sekcja): { N; MDol; MGora }`, `mnoznikPromienia(...)` |
| nowy `sgn/ukosne.ts` | `nosnoscUkosna(obrys, prety, prawa, N, alfa)`, `obwiedniaUkosna`, `wzor539` |
| `sgn/scinanie.ts`, `skrecanie.ts` | `NEd`, `Vp`, α_cw, z z równowagi, (6.4), b_w,nom |
| nowy `sgn/statecznosc.ts` | `warunek540`, `momentKrytyczny`, `drugiRzadBoczny`, `podnoszenie` |
| nowy `statyka/drugi-rzad.ts` | pętla z 1.7 |
| nowy `sprezenie/` | `trasa.ts`, `straty.ts`, `transfer.ts`, `fazy.ts` |
| `sgu/krzywizna.ts` | ζ z naprężeń stali, krzywizna początkowa od P·e |
| `statyka/belka.ts` | przypadek `sprezenie` jako wymuszona krzywizna, przypadek `podluzna` |
| `analizuj.ts` | `policzZapas` jako przecięcie promienia; sprężenie nie rośnie z mnożnikiem |

```ts
interface SilyWewnetrzne { M; V; T; N: Tablica; Mz: Tablica; Vz: Tablica }        // zera, gdy nieużywane
interface StanPrzekroju { /* … */ katOsi: number; N: number; ciegna: StanCiegna[] } // katOsi 0 = pozioma
interface StanCiegna { id: string; y: number; z: number; eps0: number; epsilon: number; sigma: number; sila: number }
interface Straty { x: Tablica; Pmax: Tablica; Pm0: Tablica; Pmt: Tablica; skladniki: Record<'tarcie' | 'poslizg' | 'relaksacja' | 'skrocenie' | 'reologia', Tablica> }
type IdStanu = 'teraz' | 'sgn' | 'charakterystyczna' | 'czesta' | 'quasiStala' | 'przekazanie'   // dwa nowe, tylko przy sprężeniu
```

### 7.4. Czas

Zmierzone na tym Macu, Node 24, prototyp na istniejących prawach materiałów. Mediana i 95. percentyl:

| Obliczenie | Mediana, ms | p95, ms | Na żywo przy przesuwaniu? |
|---|---:|---:|---|
| `analizuj()` dziś, belka startowa | 1,40 | 3,2 | tak |
| M_Rd dla jednego N | 0,01 | 0,06 | tak |
| Wykres M-N, 60 punktów, obie strony | 0,38 | 1,2 | tak |
| M_Rd(N) w 340 stacjach, gdy N zmienia się wzdłuż belki | 2,2 | 5,3 | tak, stałe N licz raz na sekcję |
| Obwiednia M_y-M_z, 72 kierunki, kątownik | 0,43 | 1,2 | tak |
| Straty w 340 stacjach, 4 cięgna | 0,03 | 0,03 | tak |
| Cała powierzchnia N-M_y-M_z, 20×36, skrzynka | 6,2 | 10,9 | nie, tylko po kliknięciu |

Czasu drugiego rzędu nie mierzyłem. To kilka przebiegów krzywizn wzdłuż belki, więc spodziewaj się rzędu pojedynczych `analizuj()`. Próba z drugim rzędem zostaje poza przesuwaniem.

### 7.5. Zdanie wyniku

| Temat | Zdanie |
|---|---|
| Siła ściskająca | „Ściskanie 200 kN pomaga: belka przeniesie o 14% większy moment.” |
| Siła rozciągająca | „Rozciąganie 200 kN osłabia belkę o 17% i szerzej otwiera rysy.” |
| Drugi rząd | „Siła wygina ugiętą belkę jeszcze bardziej i dokłada 6% momentu.” |
| Zginanie ukośne | „Belka zgina się też w bok, więc najbardziej pracuje jeden narożnik.” |
| Kątownik | „Bez stropu z boku ta belka przeniesie o 28% mniej.” |
| Stateczność | „Belka jest za wąska na tę długość. Podeprzyj ją z boku w połowie albo poszerz górę.” |
| Podnoszenie | „Przy podnoszeniu ma 2,2 razy zapasu przed pęknięciem.” |
| Sprężenie | „Sploty ściskają beton, więc na co dzień belka nie pęka. Wytrzyma 1,33 raza więcej, niż musi.” |
| Dekompresja | „Pod częstym obciążeniem dół belki przestaje być ściskany. Dodaj splot.” |

### 7.6. Poziomy odsłaniania

| Poziom | Siła podłużna i zginanie ukośne | Stateczność | Sprężenie |
|---|---|---|---|
| 0 | nic nowego. Przekroczenie przebija się do jednego zdania | tylko gdy warunek nie jest spełniony | cięgna widoczne w bryle, zdanie jak wyżej |
| 1 | kliknięcie w czoło belki dodaje siłę. Przekrój pokazuje pochyloną oś, punkt na wykresie M-N | „Co trzyma belkę z boku?”: strop, tylko podpory, punkty | „Sprężona” jako jeden przełącznik przy zbrojeniu. Liczba splotów i rząd |
| 2 | wykres M-N z punktem belki, wzory, (5.39) jako kontrola | (5.40), moment krytyczny, skręcanie na podporze | wykres P(x) ze stratami, naprężenia góra i dół w fazach, trasa |
| 3 | R skrępowania, φ_ef, mimośród | imperfekcja, haki, zawiesia | μ, k, poślizg, wiek przekazania, relaksacja, r_inf |

- Na poziomie 0 nie ma przycisku „siła podłużna”. Pojawia się w menu dodawania obciążenia obok momentu.
- Wykres M-N ma jeden punkt i jeden promień do obwiedni. Długość do obwiedni to zapas.
- Cięgna są danymi, nie rzeczą do chwycenia. Kolor chwytu dostaje tylko uchwyt trasy w kablobetonie.
- Usuń zdanie „Takie belki zwykle się spręża. Tu liczymy wersję ze zwykłym zbrojeniem” z raportu 09 po wdrożeniu S1. W jego miejsce wejdzie przycisk „Spręż”.

## 8. Luki

- **Nie znaleziono:** opublikowanego przykładu EC2 dla zginania ukośnego kątownika żelbetowego, dla (5.9) z pełnym drugim rzędem i jawnymi danymi, ugięcia zarysowanej belki sprężonej, pola splotów w dźwigarach SI. Polskiego dźwigara strunobetonowego z jawnym układem splotów i pełnym obliczeniem też nie. Najbliższe są dwie belki mostowe z WR-M-22.
- **Transport na podporach podatnych:** brak wzorów (serwer PCI nie wydał artykułu Masta). Metodę podnoszenia wziąłem z pracy Virginia Tech, która ją cytuje.
- **Suwnica:** wartości sił poziomych z EN 1991-3 nie sprawdzałem.
- **Skrępowany skurcz:** współczynnik R wymaga sztywności podpór. Program może go tylko przyjąć od użytkownika.
- **Ścinanie w dwóch kierunkach** i **M_cr z C1, C2**: przyjęcia bez punktu normy.
- **Sztywność skrętna po zarysowaniu** (1/3) pochodzi z jednej serii badań niemieckich.
- Płatnych podręczników sprężenia (Gilbert, Bhatt, Ajdukiewicz i Mames) nie użyłem. Kopie w sieci pominąłem.
- Rzędy splotów w obu belkach WR-M-22 odtworzyłem z rysunku i podanych środków ciężkości. σ_pm0 w przykładach transmisji odtworzyłem z wyników.
- Stal wg prEN 10138-3 z kart producentów. Tekstu tej normy nie otwierałem.

## 9. Skrypty

W `.tmp/11-nm-sprezenie/skrypty/`: `nm.py` (solwer), `licz.py` (wzory), `przyklady.py` (dane i przeliczenie), `buduj_dane.py`, `sprawdz.py` (kontrola obu plików i próby uszkodzeń), `sprawdz_sof5.py` (niezależna siatka włókien), `studium.py` i `boczna.py` (tabele z tego raportu), `prototyp.ts` (algorytm i pomiar czasu), `proba_silnik.ts` (kontrola z silnikiem). Ponowne sprawdzenie trwa poniżej sekundy:

```
cd .tmp/11-nm-sprezenie/skrypty && ../venv/bin/python sprawdz.py
```

[ap3]: https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7859
[ec8]: https://confinedmasonry.org/wp-content/uploads/2009/09/Eurocode-8-1-Earthquakes-general.pdf
[pauli]: https://ftp.sofistik.de/pub/infoline/SOFiSTiK-Seminar/2006/v13_wp_kippstabilit%C3%A4t.pdf
[mb]: https://www.mbaec.de/fileadmin/documents/mb-news/2016/mb-news_04-16_Kippstabilitaet_Spannbetonbinder.pdf

**Źródła wzorów:** [EN 1992-1-1, tekst angielski](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf), [WR-M-22 rozdz. 5](https://www.gov.pl/attachment/c84ec981-2865-4c8e-81ad-cb31be8e3b68) i [rozdz. 8](https://www.gov.pl/attachment/c1313398-7aa0-4e57-ae96-43da92844e9c), [Virginia Tech, metoda Masta](https://vtechworks.lib.vt.edu/server/api/core/bitstreams/e492f774-9371-421b-a6a9-a2e1760ec285/content), [CCL](https://atm-tech.pl/wp-content/uploads/2014/12/CCL_PostTensioning_Civil.pdf), [Fapricela](https://www.fapricela.uk.com/portfolio-view/pc-strand-7-wires/), [Consolis](https://agluszko.v.prz.edu.pl/download/lzE1MDMwZwaxRxeRIiIUQQKlIIBCotEh4rGykAThcAHiIqSDM_F0MySG1WBig,vuBl0VLRQVPEY5WRI4HxMdUgJDXzsjQQgIBiNNA1JbTWFRGw/platwie_dzwigary_i_belki.pdf), [Politechnika Krakowska, długość transmisji](https://repozytorium.biblos.pk.edu.pl/redo/resources/31719/file/suwFiles/SerugaA_DlugoscTransmisji.pdf). Adresy pozostałych są w pliku przykładów.
