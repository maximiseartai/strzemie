# 17. Obciążenia w trzech osiach i wykresy w dwóch płaszczyznach

Podstawa do zaprogramowania. Stan na 30.12.2026. Jednostki: mm, mm⁴, MPa, N i Nmm we wzorach, kN i kNm w wynikach.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[z pamięci]` = bez źródła. `[wyprowadzone]` = wynika z mechaniki lub równań normy. `[policzone]` = mój skrypt. `[przyjęcie własne]` = nie ma tego w normie. Tag w nagłówku dotyczy całego punktu.

Nośność M-N, zginanie ukośne i stateczność są w [raporcie 11](11-sila-podluzna-sprezenie.md). Tu jest to, czego tam nie ma.

## 0. Odpowiedź w skrócie

1. **Druga płaszczyzna to ta sama statyka obrócona o 90°.** Obecny solver policzy ją bez zmian w 0,02 ms. Obie płaszczyzny są niezależne prawie zawsze (wyjątki w p. 2.4).
2. **Na ekranie słowa, a nie litery osi:** „z boku” to zginanie w pionie, „z góry” to zginanie w bok. Litery są różne w każdym programie. W obliczeniach i notce stoją litery Eurokodu: M_y i V_z w pionie, M_z i V_y w bok.
3. **Wykres rysuj wprost na bryle.** Wychodzi z tej ściany, która jest rozciągana. Widok z boku pokazuje wtedy zwykły wykres pionowy, a widok z góry zwykły wykres poziomy. Dokładnie tak rysuje to wykład Politechniki Gdańskiej.
4. **Mały kąt bardziej szkodzi rysom niż nośności.** Moment odchylony o 5° zmniejsza nośność o 2%, ale naprężenie w narożnym pręcie zwiększa o 14%, a belka ugina się pod kątem 19°.
5. **Elipsa dla ścinania, zapisana w raporcie 11, jest niebezpieczna.** W badaniach zawyżała udział strzemion do 16%. Zastępuję ją regułą z rozprawy P. Marka, którą dopasowałem tak, żeby nie miała skoku. We wszystkich pięciu badaniach daje wynik po bezpiecznej stronie.
6. **Kątownik bez podparcia przestaje być blokadą.** Dziś program podaje dla niego nośność 0 i zdanie „program tego nie liczy”. Krzywa nośności M_y-M_z rozwiązuje ten sam przypadek.
7. **Czas:** druga płaszczyzna dokłada 1,4 do 2,3 ms do dzisiejszych 2 ms. Belka obciążona tylko pionowo idzie starą drogą i nie zwalnia.

Dane: [przyklady-trzy-plaszczyzny.json](dane/przyklady-trzy-plaszczyzny.json): 37 przykładów z 17 źródeł, 216 wartości, średnia odchyłka 0,22%, do tego 15 badań zginania i 5 badań ścinania ukośnego. Szkice: `.tmp/17-plaszczyzny/zrzuty/porownanie-szkicow.png`.

## 1. Osie i znaki

### 1.1. Kto jak nazywa

| Źródło | wzdłuż | w pionie | w bok | moment od obciążeń pionowych | wiarygodność |
|---|---|---|---|---|---|
| Silnik Strzemienia | x | y w górę | z | M | `[sprawdzone]` |
| Eurokod 2, 5.8.9 | x | z | y | M_y | `[sprawdzone]` ([EN 1992-1-1][ec2]) |
| Robot | x | z w górę | y | M_y | `[sprawdzone]` ([znaki][rob1], [osie][rob2]) |
| RFEM | x | z w dół | y | M_y | `[sprawdzone]` ([FAQ 303][rfem1], [wyniki][rfem2]) |
| SkyCiv, Structure Bench | x | y | z | **M_z** | `[sprawdzone]` ([SkyCiv][sky], [SB][sb]) |
| Specbud, Belka Stalowa | z | y | x | **M_x** | `[sprawdzone]` ([notka][spec]) |
| PG, Wydział Architektury | z | y w dół | x | **M_x** | `[sprawdzone]` ([wykład][pg]) |
| AGH, PWr | x | z | y | M_y | `[sprawdzone]` ([AGH][agh5], [PWr][pwr]) |

Ten sam moment ma w tych materiałach trzy nazwy: M_x, M_y i M_z. Zleceniodawca nazywa pion osią Y, tak jak silnik i SkyCiv, a norma osią Z. Żadna litera nie będzie więc zrozumiała dla wszystkich.

### 1.2. Nazewnictwo na ekranie `[przyjęcie własne]`

| Rzecz | Na ekranie | Symbol w obliczeniach i notce | W kodzie |
|---|---|---|---|
| Zginanie w pionie | „Moment zginający”, widok **z boku** | M_y | `sily.M` |
| Zginanie w bok | „Moment zginający”, widok **z góry** | M_z | `sily.bok.M` |
| Siła poprzeczna w pionie i w bok | „Siła poprzeczna” | V_z, V_y | `sily.V`, `sily.bok.V` |
| Siła wzdłuż belki | „Siła podłużna” | N | `sily.N` |
| Skręcanie | „Moment skręcający” | T | `sily.T` |
| Kierunek obciążenia | „w dół”, „w bok”, „wzdłuż”, „pod kątem” | – | `kat`, `pochylenie` |

- „Z boku” i „z góry” to nazwy, które kamera już ma. Student nie uczy się nowego słowa, a wykres i bryła mówią to samo.
- Litery Eurokodu wybieram dla notki, bo wzór (5.39), Robot i RFEM mają te same. Dyplomant porówna wynik wprost.
- Dopóki belka nie ma drugiego kierunku, notka pisze M_Ed i V_Ed jak dziś, bez indeksu.
- W kodzie nie wprowadzaj liter y i z do nazw sił. Silnik ma y w górę, norma z w górę, więc `My` znaczyłoby co innego w każdym pliku.

### 1.3. Znaki `[wyprowadzone]`

Obciążenie w bok jest dodatnie **ku patrzącemu** przy widoku z boku, czyli w stronę dodatniego `z` silnika. Przy widoku z góry kamera ma tę stronę na dole ekranu, więc dodatnie obciążenie rysuje się w dół, tak jak w pionie. Dzięki temu oba wykresy mają te same zasady:

| | w pionie | w bok |
|---|---|---|
| obciążenie dodatnie | w dół | ku patrzącemu |
| moment dodatni rozciąga | dół | stronę bliższą patrzącemu |
| ugięcie dodatnie | w dół | ku patrzącemu |
| równania | V = dM/dx, dV/dx = −q | te same |

Przeliczenie na Robota i RFEM (belka od lewej do prawej, osie domyślne), z reguł znaków z ich dokumentacji:

| Strzemię | Robot | RFEM, z w dół |
|---|---|---|
| M (pion) | M_y | M_y |
| M (bok) | **−M_z** | **−M_z** |
| V (pion), V (bok) | F_z, F_y | V_z, V_y |
| N, rozciąganie dodatnie | −F_x, bo tam ściskanie jest dodatnie | N |
| T | −M_x | M_T |

W obu programach M_z ma przeciwny znak niż nasz moment w bok. Podaj to jako jedno zdanie w notce, bo inaczej student uzna to za błąd.

## 2. Statyka belki w przestrzeni

### 2.1. Sześć sił i ich równania `[wyprowadzone]`

```
N' = −n          V_pion' = −q_pion      M_pion' = V_pion + m_pion
T' = −t          V_bok'  = −q_bok       M_bok'  = V_bok  + m_bok
```

n, q, m, t to obciążenia rozłożone na metr. W obu płaszczyznach są te same kształty: skok V pod siłą, załamanie M pod siłą, skok M pod momentem, parabola pod q równym, krzywa trzeciego stopnia pod trójkątnym.

### 2.2. Obciążenie pod dowolnym kątem `[wyprowadzone]`

`kat` α mierzymy od pionu w dół w stronę patrzącego, `pochylenie` β od płaszczyzny przekroju w stronę prawego końca belki.

```
P_pion = P·cos β·cos α      P_bok = P·cos β·sin α      P_wzdłuż = P·sin β
```

Dwa kąty opisują każdą siłę: α = 0 w dół, 90 w bok, 180 w górę, β = 90 wzdłuż belki, α = 0 i β = 45 ukośne cięgno. Tak samo działa obciążenie liniowe i trapezowe, bo mnożnik jest stały na długości. **Nie trzeba więc nowych rodzajów obciążenia.**

Gdy linia działania mija środek, dochodzą momenty. e_z to `mimosrod`, y_p to wysokość przyłożenia, y_s i z_s środek ścinania, y_c środek ciężkości:

```
T       = P_pion·(e_z − z_s) + P_bok·(y_p − y_s)
ΔM_pion = +P_wzdłuż·(y_p − y_c)      ΔM_bok = −P_wzdłuż·e_z        skok przy przejściu w prawo
```

- Prostokąt: y_s = h/2, z_s = 0. Wiatr na belkę o wysokości h, przyłożony w połowie jej wysokości, nie skręca. Barierka na belce skręca zawsze.
- Teowy, dwuteowy i kątowy: y_s nie leży w środku ciężkości. Dla zarysowanego żelbetu środka ścinania norma nie podaje. Bierz sprężysty `[przyjęcie własne]`, wzory są w raporcie 09.
- **Dziś kątownik ma z = 0 w osi środnika**, więc e_z = 0 znaczy „nad środnikiem”. To dobre przybliżenie środka ścinania.

### 2.3. Podpory w każdym kierunku

`[z pamięci]`, ocena praktyczna. „Tak” znaczy, że podpora blokuje ruch.

| Podpora | w dół | w bok | wzdłuż | obrót w pionie | obrót w bok | skręcenie |
|---|---|---|---|---|---|---|
| Ściana murowana, belka z wieńcem | tak | tak | tak | nie | nie | tak |
| Słup monolityczny | tak | tak | tak | częściowo | częściowo | tak |
| Belka prefabrykowana na elastomerze i trzpieniach | tak | tak | jeden koniec | nie | nie | tak, na widełkach |
| Utwierdzenie w ścianie żelbetowej | tak | tak | tak | tak | tak | tak |
| Wspornik na słupie, bez trzpieni | tak | tylko tarcie | nie | nie | nie | nie |
| Strop na całej długości | nie | **tak, wszędzie** | tak | nie | tak | częściowo |

**Domyślnie:** w bok i w obrocie tak samo jak w pionie, wzdłuż trzyma pierwsza podpora od lewej, reszta się przesuwa. To daje zero sił od temperatury i skurczu, czyli to, co program zakłada dziś.

**Strop trzyma belkę z boku** (`stezonaZBoku`, pole już istnieje): moment w bok jest zerowy, całe obciążenie boczne idzie w strop. Pokaż jedną liczbę: „strop przejmuje 2,3 kN/m”. Skręcanie zostaje.

### 2.4. Kiedy płaszczyzny są niezależne

| Sytuacja | Siły wewnętrzne | Ugięcia |
|---|---|---|
| Przekrój symetryczny względem pionu, przed zarysowaniem | niezależne | niezależne |
| Przekrój niesymetryczny, belka statycznie wyznaczalna | niezależne | **sprzężone** |
| Przekrój niesymetryczny, belka ciągła, te same podpory w obu kierunkach | niezależne | sprzężone |
| Przekrój niesymetryczny, belka ciągła, **różne podpory** w obu kierunkach | **sprzężone** | sprzężone |
| Po zarysowaniu | niezależne w układach wyznaczalnych | sprzężone, bo rysa zależy od obu momentów |
| Duża siła ściskająca, duży moment i brak podparcia z boku | sprzężone przez drugi rząd, raport 11 | sprzężone |

Trzeci wiersz wynika z tego, że macierz podatności przekroju jest stała na długości i skraca się w równaniach zgodności `[wyprowadzone]`. Sprawdziłem to osobnym programem na belce dwuprzęsłowej z osiami obróconymi o 30° `[policzone]`: przy tych samych podporach moment nad podporą wynosi 14,0 kNm jak bez obrotu, a gdy środkowa podpora nie trzyma w bok, zmienia się na −1,3 kNm.

**Wniosek:** solver uruchamia się dwa razy. Przypadek z czwartego wiersza dostaje ostrzeżenie.

## 3. Skąd biorą się obciążenia poziome i podłużne

Wartości charakterystyczne. „Rząd” to mój rachunek dla podanych założeń, nie wartość do projektu.

| Źródło | Jak policzyć | Rząd | Kierunek i dodatek |
|---|---|---|---|
| Wiatr na belkę elewacyjną | w = q_p·(c_pe + c_pi)·wysokość pasa | 0,7·1,1·3 m = **2,3 kN/m** `[policzone]` | w bok, w obie strony |
| Wiatr na attykę | c_p,net od 1,2 do 3,4, tabl. 7.9 EN 1991-1-4 `[sprawdzone]` ([norma][wiatr]) | przy 1 m i q_p = 0,7: **0,8 do 2,4 kN/m** | w bok i skręcanie w·h·(h/2 + y_g − y_s) |
| Balustrada | 0,5 (A, B, C1), 1,0 (C2-C4, D), 3,0 (C5), 2,0 (E) kN/m na wysokości do 1,2 m `[sprawdzone]`, raport 03 | **0,5 do 3 kN/m** | w bok, skręcanie q·1,2 m rośnie szybciej niż zginanie |
| Parcie gruntu na rygiel lub oczep | K_0·γ·z, reakcja góry ściany H ≈ K_0·γ·H²/6 `[wyprowadzone]` | K_0 = 0,5, γ = 19, H = 3 m: **14 kN/m** | w bok, stałe, więc pełza |
| Parcie wody | γ_w·H²/6 | H = 3 m: **15 kN/m** | w bok |
| Suwnica, hamowanie wózka | 10% (udźwig + wózek), raport 12 | na dźwigar kilka do kilkunastu kN | w bok, na główce szyny, więc skręca |
| Suwnica, rozpęd i ukosowanie | raport 12, naraz działa jedna siła pozioma | – | w bok i wzdłuż |
| Belka obrócona na dachu | q·sin α w poprzek, q·cos α w głąb | dach 5°: 9%, 15°: 26%, 30°: 50% | w bok, zawsze razem z pionem |
| Ukośne cięgno, odciąg, zadaszenie | S·cos β, S·sin β | – | w górę i wzdłuż |
| Ściąg, rozparcie, skurcz, ochłodzenie | raport 11, p. 1.1 | do siły rysującej | wzdłuż |
| Niesymetryczny przekrój | z własnego ciężaru | kątownik: ugięcie boczne 0,66 pionowego | w bok bez żadnej siły poziomej |

**Kombinacje.** Kierunek nie zmienia współczynników. Decyduje pochodzenie, które każde obciążenie już ma. Trzeba tylko:

1. Wiatr i siły suwnicy wpisać z obu stron: opcja „działa w obie strony” tworzy dwa wykluczające się przypadki `[przyjęcie własne]`. Bez niej użytkownik sprawdzi jeden znak i pominie drugi.
2. Szukać układu najgorszego dla **pary** (M_pion, M_bok), a nie osobno dla każdego momentu. Najgorszy bywa układ, w którym żaden z nich nie jest największy.
3. W stanie quasi-stałym wiatr ma ψ_2 = 0, więc ugięcie długotrwałe w bok daje tylko grunt, woda, spadek i niesymetria.

## 4. Nośność i użytkowalność

### 4.1. Co jest, a czego brakowało

| Sprawdzenie | Stan | Reguła |
|---|---|---|
| M_y + M_z + N | raport 11, p. 1.4 i 2.3 | krzywa nośności, metoda dokładna |
| V_y + V_z, strzemiona i krzyżulce | **brakowało** | p. 4.3 |
| V_y + V_z bez strzemion | brakowało | elipsa |
| V_y + V_z + T | brakowało | p. 4.4 |
| Najgorszy układ dla pary momentów | brakowało | p. 4.2 |
| Naprężenia i rysy na bokach | brakowało | p. 4.5 |
| Ugięcie wypadkowe i jego kierunek | brakowało | p. 4.6 |

### 4.2. Zginanie ukośne: jak to policzyć szybko `[wyprowadzone]`

Szukanie nośności w każdej z 165 stacji osobno trwałoby około 10 ms (szacunek z czasu jednego punktu). Wystarczy jedna krzywa na sekcję zbrojenia:

```
1. dla sekcji i siły N policz 36 punktów (M_pion, M_bok) co 10° obrotu osi obojętnej, w pełnym kole
2. punkty tworzą wielokąt wypukły wpisany w dokładną krzywą, więc wynik jest po bezpiecznej stronie
3. dla każdego boku: normalna (a, c) i odległość d od zera
4. w stacji: wytężenie = max po bokach z  [największe a·M_pion + c·M_bok z kombinacji] / d
5. dwie wartości N, najmniejsza i największa: weź gorsze wytężenie
```

- Krok 4 daje dokładnie najgorszy układ dla pary momentów, bo kombinacja zbioru obciążeń też jest wypukła. Suma dodatnich wkładów, którą liczy `najgorsza` w `kombinacje.ts`, działa dla każdego kierunku (a, c) bez zmian.
- Krok 5 wystarcza, bo powierzchnia N-M_y-M_z jest wypukła. Pośrednie N nie może być gorsze od obu skrajnych.
- 36 punktów myli się najwyżej o 0,5% względem 360 w sześciu sprawdzonych kierunkach (174,8 zamiast 175,7 kNm przy 20°) `[policzone]`.
- **Kąt osi obojętnej szukaj w pełnym kole.** Przy niesymetrycznych prętach i dużym momencie w bok oś przechodzi za pion, a szukanie od −90° do 90° nie znajduje rozwiązania. Mnie się to zdarzyło przy 60°.

Belka startowa 300×500, 4φ20 dołem, 2φ12 górą `[policzone]`:

| Kierunek momentu od pionu | M_y | M_z | zmiana M_y | oś obojętna | V_Rd,s, reguła z 4.3 |
|---:|---:|---:|---:|---:|---:|
| 0° | 229,3 | 0 | – | 0° | 240 |
| 2° | 228,3 | 8,0 | 0% | 7° | 205 |
| 5° | 224,9 | 19,7 | −2% | 19° | 189 |
| 10° | 215,0 | 37,9 | −6% | 38° | 173 |
| 20° | 175,7 | 63,9 | −23% | 65° | 154 |
| 30° | 129,9 | 75,0 | −43% | 80° | 135 |
| 45° | 78,8 | 78,8 | −66% | 89° | 132 |

**Sprawdzenie na badaniach.** 15 belek 160×240 obciążonych pod kątem od 0 do 20° ([Pavlikov i in.][pav]) `[sprawdzone]`. Moja metoda ze średnimi wytrzymałościami: badanie do obliczenia średnio 1,06, współczynnik zmienności 6%, zakres 0,92 do 1,18. Kąt osi obojętnej zgadza się do 7°.

Wniosek z tych badań na ekran: gdy pręty nie leżą symetrycznie, **nawet pionowa siła zgina belkę ukośnie**. W belce BR-1-1 oś obojętna przy kącie 0° miała 26°. Program też to pokaże, jeśli użytkownik ułoży pręty z jednej strony.

### 4.3. Ścinanie w dwóch kierunkach

Norma nie podaje reguły dla belek: słowo „biaxial” występuje w niej tylko przy zginaniu `[sprawdzone]`. Przegląd norm z 2023 roku stwierdza to samo ([Shipulin i in.][ship]) `[sprawdzone]`.

**Co robią inni** `[sprawdzone]`:

| Kto | Strzemiona | Krzyżulce |
|---|---|---|
| [EuroŻelbet][eu] | osobno w każdym kierunku, bierze gęstszy rozstaw | T/T_Rd,max + V_z/V_Rd,max,z + V_y/V_Rd,max,y ≤ 1 |
| [FRILO][frilo], [pcae][pcae] | reguła P. Marka | reguła P. Marka |
| Norma japońska JSCE | elipsa | – |

**Dlaczego nie osobno i nie elipsa.** Ukośna siła nie rozkłada się równo na cztery ramiona. Skupia się w narożu, więc jedno ramię niesie całą składową, a nie połowę ([rozprawa Marka][mark], s. 9-13) `[sprawdzone]`. Badania ([Hansapinyo i in.][han]) `[sprawdzone]`, stosunki `[policzone]`:

| Belka | b×h, kąt | V_s z badania | osobno | elipsa | reguła |
|---|---|---:|---:|---:|---:|
| B45_1 | 300×300, 45° | 96,1 | 1,43 | 1,01 | 0,72 |
| B20_2 | 150×350, 20° | 48,4 | 1,32 | 1,07 | 0,66 |
| B45_2 | 150×350, 45° | 27,4 | 1,13 | 1,09 | 0,92 |
| B25_3 | 200×450, 25° | 73,5 | 1,50 | 1,16 | 0,78 |
| B45_3 | 200×450, 45° | 62,4 | 1,06 | 0,99 | 0,85 |

Liczby w trzech ostatnich kolumnach to obliczenie podzielone przez badanie. Powyżej 1 znaczy za dużo, czyli niebezpiecznie. Bazą są belki nieobrócone z tej samej serii. Dla betonu bez strzemion elipsa daje 0,70 do 0,87, więc jest bezpieczna.

**Reguła do programu:**

```
wytężenie strzemion = max( η_z·V_z/V_Rd,s,z ;  η_y·V_y/V_Rd,s,y )

r   = (V_poprzeczna/V_dana)·(bok wzdłuż V_danej / bok w poprzek)       dla pionu: (V_y/V_z)·(h/b)
k   = 1 + ( 2/√((bok w poprzek/bok wzdłuż)² + 1) − 1 )·√r               Mark (3.32)
η   = k·√(V_y² + V_z²)/V_dana      gdy r < 1
η   = 2                            gdy r ≥ 1                            [przyjęcie własne]

krzyżulce:  V·(1 + ⅔·√r)/V_Rd,max ≤ 1,  r ≤ 1, a V_Rd,max przechodzi liniowo od kierunku głównego
            do mniejszej z obu wartości przy r = 1                      Mark (3.33), b_eff = 0,6b, przejście własne
beton bez strzemion:  (V_z/V_Rd,c,z)² + (V_y/V_Rd,c,y)² ≤ 1             [przyjęcie własne], sprawdzone na 5 belkach
```

- Dla r < 1 pierwszy człon to dokładnie wzór Marka. Zmieniłem tylko to, co dzieje się za przekątną. Oryginalna wersja, użyta też w FRILO, zamienia tam b z h i nośność przekroju 300×500 skacze ze 111 do 182 kN między 30° a 31° `[policzone]`. Przy przeciąganiu uchwytu użytkownik zobaczyłby to jako błąd.
- Przykład Marka odtwarzam do 0,6% (dane SC-MARK-A, B, C). Sama zmiana kierunku siły 180 kN z pionu na przekątną zwiększa potrzebne strzemiona o 55%.
- Podręcznik pcae ma w tym wzorze literówkę: brakuje „− 1” w nawiasie. Nie przepisuj go stamtąd.
- **Koszt małego kąta jest duży:** już 2° zabiera 15% nośności strzemion, bo pierwiastek rośnie stromo od zera. Autor zrobił to celowo. Nie zakładaj progu, od którego kąt się pomija, bo wynik skakałby.
- **Zakres:** prostokąt, zamknięte strzemiona dwuramienne, bez dużej siły podłużnej. W skrzynce każda ścianka ma swoją siłę, a reguły naroża nie trzeba. W teowym, dwuteowym i kątowym licz w bok sam środnik i pokaż ostrzeżenie `[przyjęcie własne]`.
- Przesunięcie momentów a_l (9.2.1.3) stosuj do obu momentów tą samą wartością.
- Mark zaleca ramię z z równowagi przekroju w kierunku siły. Reguła powyżej bierze nośności policzone osobno w obu kierunkach, każdą z własnym z. To prostsze i w pięciu badaniach wyszło bezpiecznie.

### 4.4. Ścinanie w dwóch kierunkach i skręcanie

Przepływ od skręcania krąży, więc w jednej ściance dodaje się do ścinania, a w przeciwnej odejmuje `[wyprowadzone]` z 6.3.2:

```
pionowe ramiona:   η_z·V_z/V_Rd,s,z + T/T_Rd,s  ≤ 1
poziome ramiona:   η_y·V_y/V_Rd,s,y + T/T_Rd,s  ≤ 1
krzyżulce, lity:   T/T_Rd,max + V·(1 + ⅔√r)/V_Rd,max ≤ 1                (6.29) z siłą wypadkową
skrzynka:          V_ścianki = V_z/2 ± T·z_i/(2A_k),  V_płyty = V_y/2 ± T·y_i/(2A_k),  każda z własnym t
```

Dziś wystarczało sprawdzić dwie ścianki pionowe. Teraz trzeba cztery. Pokaż tę, która decyduje: „najbardziej obciążona jest przednia ścianka”. Stałe cot θ dla V i T zostaje, tak jak w obecnym kodzie.

### 4.5. Naprężenia i rysy

Stan po zarysowaniu to jedna płaszczyzna odkształceń: ε(y,z) = ε_0 + κ_y·y + κ_z·z. Prototyp rozwiązuje ją w 2 iteracjach na stację, a cała belka trwa 0,07 ms `[policzone]`. Ta sama belka, M = 100 kNm, E_c,eff = 11 GPa:

| Kąt momentu | σ_s największe | σ_c w narożu | kąt ugięcia |
|---:|---:|---:|---:|
| 0° | 201 | 7,9 | 0° |
| 5° | 229 (+14%) | 9,9 | 19° |
| 10° | 258 (+28%) | 11,8 | 35° |
| 20° | 330 (+64%) | 15,1 | 59° |
| 30° | 421 (+109%) | 17,2 | 74° |

**Rysa** `[przyjęcie własne]`, wzory 7.3.4 bez zmian:

- σ_s bierz z najbardziej rozciąganego pręta przy każdej z czterech ścian, x i d mierz wzdłuż kierunku prostopadłego do osi obojętnej.
- Szerokość podaj osobno dla dołu, góry i obu boków. Decyduje największa, zwykle przy narożu.
- EuroŻelbet liczy rysę w każdym kierunku osobno i dodaje obie szerokości `[sprawdzone]`. To prostsze, ale nie odpowiada żadnemu prawdziwemu stanowi przekroju.
- W przekroju zarysowanym na bok pracują pręty boczne. Belka z samymi prętami w narożach dostanie dużą rysę w połowie wysokości boku, rozstaw z (7.14).
- Zbrojenie minimalne: M_Rd ≥ M_cr w kierunku działającego momentu, zamiast wzoru (9.1N) dla boku.

### 4.6. Ugięcie

```
w = √(w_pion² + w_bok²)      kierunek = atan(w_bok/w_pion)
```

- Prostokąt przed zarysowaniem: tan(kąt ugięcia) = tan(kąt siły)·(h/b)². Przy 300×500 siła pod 10° daje ugięcie pod 26°, po zarysowaniu 35°.
- Belka ucieka w słabszą stronę, a nie tam, gdzie pcha ją siła. Słup UC 203 obrócony o 45° prawie nie rusza się w jednym z dwóch kierunków obciążenia (przykład DP-SB-slup).
- Granica: norma mówi o ugięciu od obciążeń quasi-stałych i L/250 (7.4.1) i nie odróżnia kierunków. Porównuj z nią **ugięcie wypadkowe** `[przyjęcie własne]`. Ma ten sam próg i nie wymaga nowego ustawienia.
- W przekroju kątowym pionowe obciążenie daje ugięcie w bok, więc drugi kierunek pojawia się bez obciążenia poziomego.

## 5. Jak to pokazać

### 5.1. Co robią inni `[sprawdzone]`, chyba że zaznaczono

| Program lub kurs | Sposób | Ocena |
|---|---|---|
| [PG, wykład][pg], s. 46 | Oba wykresy narysowane w rzucie ukośnym obok belki, każdy w swojej płaszczyźnie, po stronie włókien rozciąganych, kreskowane | najlepszy wzór: student już to zna z tablicy |
| [Structure Bench][sb] | Oba naraz na pręcie 3D, każdy w swojej płaszczyźnie, osobny przełącznik na M_z i M_y | działa, bo pręt jest linią |
| [SkyCiv][sky] | Wykres na pręcie 3D, wybór „about Z” albo „about Y”, zawsze jeden | drugi wykres trzeba zapamiętać |
| [RFEM][rfem2] | Zaznaczasz składowe w nawigatorze, wykres na pręcie | dużo opcji naraz |
| Robot | Jak RFEM, moment po stronie rozciąganej `[z pamięci]` | – |
| [Specbud][spec] | Dwa osobne wykresy 2D jeden pod drugim, M_x niebieski, M_y brązowy | czytelne na papierze, ale nic nie mówi o kierunku |

### 5.2. Trzy szkice

![Porównanie szkiców](../.tmp/17-plaszczyzny/zrzuty/porownanie-szkicow.png)

Szkice są w `.tmp/17-plaszczyzny/szkice/`, zrzuty w `.tmp/17-plaszczyzny/zrzuty/szkic-*.png`. Liczby zapasu na nich są przykładowe.

| Szkic | Pomysł | Wynik oglądania |
|---|---|---|
| A | Wykres wychodzi wprost ze ściany belki | **Wybrany.** Od razu widać, która strona się rozciąga. W widoku z boku i z góry zostaje jeden zwykły wykres, bo drugi jest ustawiony krawędzią |
| B | Wykresy na ścianie za belką i na podłodze | Czytelne liczby, ale dochodzą dwie płaszczyzny, belka jest mniejsza, a wykres traci związek z włóknami. Odrzucony |
| C | Zakładka Wykresy z przełącznikiem „Z boku”, „Z góry” | **Wybrany dla wykresów 2D.** Każdy widok wygląda dokładnie jak dzisiejszy |

### 5.3. Rozwiązanie

**Bryła:**

- Wykres stoi na ścianie rozciąganej: pionowy od spodu w dół albo od góry w górę, poziomy od przedniej lub tylnej ściany na zewnątrz. Przy zmianie znaku przechodzi na drugą stronę.
- Wypełnienie to kolor tła z kreskami co 1/48 długości, linia `--dane-3`. Pierwsza wersja z wypełnieniem morskim zlewała się z mapą na betonie.
- Jedna skala dla obu płaszczyzn, żeby było widać, który moment jest większy. Jedna liczba przy szczycie każdego.
- Kamera z ukosa podnosi się do 32°, gdy jest drugi kierunek. Przy dzisiejszych 17° poziomy wykres zakrywa całą przednią ścianę.
- Wykres włącza się w tej samej kontrolce co kolory: pozycja „Moment na belce”. Domyślnie wyłączony. Włącza się sam, gdy użytkownik pierwszy raz nada obciążeniu kierunek inny niż w dół.
- Siła poprzeczna na bryle tym samym sposobem, jako druga pozycja. Nigdy obie naraz.
- W widoku z przodu wykresy i dalekie obciążenia znikają. W szkicu zasłaniały przekrój.

**Zwykła belka** nie zmienia się nigdzie: ten sam widok startowy, ta sama kamera, te same trzy wykresy, bez przełącznika i bez pola z kątem w widocznym miejscu.

**Zakładka Wykresy:** przełącznik „Z boku”, „Z góry” nad schematem pojawia się dopiero z drugim kierunkiem. Schemat pokazuje tylko składową widoczną z tej strony, z reakcjami w tej płaszczyźnie. N i T są w obu widokach takie same. Linia nośności to M_Ed podzielone przez wytężenie, czyli nośność przy obecnym kierunku. Podpis: „nośność przy tym kierunku”.

**Zmiana kierunku:**

- Zaznaczona siła ma na ogonie okrągły uchwyt w kolorze `--chwyt`. Ciągniesz go po łuku wokół osi belki. Łuk i kreski 0, 45 i 90° widać tylko przy zaznaczeniu.
- Przyciąga do 0, 90, 180 i −90°, dalej co 5°, z Alt co 1°. Etykieta: „30,0 kN, 30°”.
- W danych obciążenia po rozwinięciu wiersz „Kierunek”: w dół, w bok, wzdłuż, pod kątem. Pole kąta tylko przy ostatnim.
- Klawiatura: na etykiecie siły strzałki w górę i w dół obracają o 5°.
- Dokładny kąt najłatwiej ustawić w panelu przekroju, gdzie siła i łuk leżą w płaszczyźnie ekranu.

**Panel przekroju:** pochylona oś obojętna, strzałka wypadkowego momentu, cztery liczby σ w narożach zamiast jednej kolumny. Kierunek ugięcia jako cienki, przesunięty obrys przekroju.

**Telefon:** ten sam sposób mieści się przy 390 px ([zrzut](../.tmp/17-plaszczyzny/zrzuty/szkic-A-telefon.png)). Podpisy przy prawym końcu się nie zmieściły, więc użyj istniejącego `rozstawPodpisy`.

## 6. Zadania ze studiów z rozwiązaniem

Wszystkie są w danych pod podanym identyfikatorem i przeliczone skryptem. Trzy pierwsze nadają się na gotowe przykłady w programie.

**1. Wspornik z siłą pod kątem** (NU-EDU-2, [EduPanda][edu2]). L = 6 m, P = 20 kN pod 30° do pionu, przekrój 150×200.
Składowe: P_z = 20·cos 30° = 17,32, P_y = 20·sin 30° = 10 kN. Momenty w utwierdzeniu: M_y = 17,32·6 = 103,92, M_z = 10·6 = 60 kNm. W_y = 150·200²/6 = 1000 cm³, W_z = 200·150²/6 = 750 cm³. σ = ±103,92 ± 80, czyli **±183,9 i ±23,9 MPa**. Oś obojętna: z/y = (60/5625)/(103,92/10000) = **1,026**, kąt 45,7°, choć siła działa pod 30°.

**2. Zaprojektuj przekrój** (NU-EDU-1, [EduPanda][edu1]). Wspornik 6 m, q = 5 kN/m w pionie, na końcu 10 kN pod 30°, przekrój 2a×3a, k_g = 150 MPa.
M_y = 8,66·6 + 5·6·3 = 141,96, M_z = 5·6 = 30 kNm. I_y = 2a(3a)³/12 = 4,5a⁴, I_z = 3a(2a)³/12 = 2a⁴. W narożu σ = (141,96·1,5/4,5 + 30/2)/a³ = 62,32/a³. a ≥ (62,32·10⁶/150)^(1/3) = 74,6 mm. **Przekrój 150×225**, σ = 147,7 MPa.

**3. Wał albo belka w dwóch płaszczyznach ze skręcaniem** (DP-KH-14.10, [Khurmi][khu]). A-B = 0,8 m. W C (0,2 m): 2,333 kN w dół i 0,849 w bok. W D (0,55 m): 2,0 w dół i 4,0 w bok. T = 0,7 kNm między C i D.
Pion: R_B = (2,0·0,55 + 2,333·0,2)/0,8 = 1,958, R_A = 2,375, M_C = 0,475, M_D = 0,4895 kNm. Bok: R_B = 2,962, R_A = 1,887, M_C = 0,377, M_D = 0,7405 kNm. Wypadkowe: M_C = 0,607, **M_D = 0,888 kNm**. Moment zastępczy √(0,888² + 0,7²) = 1,131 kNm, przy τ = 40 MPa średnica (16·1,131·10⁶/(40π))^(1/3) = **52,4 mm**, w źródle tak samo. Wypadkowych nie wolno dodawać algebraicznie.

**4. Płatew na dachu 30°** (NU-FAO, [FAO][fao]). L = 2,4 m, ciężar 287 N/m, wiatr 200 N/m prostopadle do połaci, przekrój 50×100.
q_1 = 200 + 287·cos 30° = 448,5, q_2 = 287·sin 30° = 143,5 N/m. M_1 = 448,5·2,4²/8 = 323, M_2 = 103 Nm. σ = 323/83,3 + 103/41,7 = 3,9 + 2,5 = **6,4 MPa**. Moment trzy razy mniejszy daje prawie 40% naprężenia, bo działa na słabą stronę.

**5. Belka obrócona** (NU-PG-30, [PG][pg]). 180×240, M = 10 kNm, obrót 30°.
M_1 = 8,66, M_2 = 5 kNm. I_1 = 180·240³/12 = 207,4·10⁶, I_2 = 116,6·10⁶ mm⁴. σ = 8,66·10⁶·120/I_1 + 5·10⁶·90/I_2 = 5,01 + 3,86 = **8,9 MPa**. Oś obojętna pod 45,8°.

**6. Teownik, dwa punkty do sprawdzenia** (NU-AGH-2.3, [AGH][agh2]). Wspornik 1 m, q = 3 kN/m w pionie, 2 kN w bok, półka 5a×a, środnik a×5a.
M_y = 1,5, M_z = 2 kNm. y_c = 4a, I_y = 33,33a⁴, I_z = 10,83a⁴. Koniec półki: σ = (1,5·2/33,33 + 2·2,5/10,83)·10⁶/a³, a ≥ **16,6 mm**. Spód środnika: a ≥ 13,1 mm (źródło ma literówkę 14,141). Punkt skrajny w obu kierunkach nie należy do przekroju, więc wzór M/W + M/W tu nie działa.

**7. Kątownik pod pionową siłą** (NU-HE-1.2, [Hearn][hearn]). 127×76×13, wspornik 1,2 m, 10 kN przez środek ścinania.
I_y = 4,0·10⁶, I_z = 1,08·10⁶, D = 1,186·10⁶ mm⁴. Oś obojętna: tan φ = D/I_z = 1,098, **φ = 47,7°**. σ = −141, **+289, −341 MPa**. Wzór dla samego pionu dałby −249 w najgorszym punkcie, o 27% za mało.

**8. Zetownik i kierunek ugięcia** (NU-HE-1.3, [Hearn][hearn]). 240×80×18, wspornik 2 m, 10 kN pod 60° do poziomu.
I_1 = 50,4·10⁶, I_2 = 2,27·10⁶ mm⁴, osie obrócone o 12,2°. W osiach głównych M_1 = 14,83, M_2 = 13,42 kNm. σ_A = 14,83·10⁶·115,4/I_1 + 13,42·10⁶·34,05/I_2 = 34 + 201 = **235 MPa**. Ugięcia: 1,96 i 39,4 mm, razem **39,45 mm**. Prawie cały ruch jest w słabą stronę.

**9. Słup z siłą w każdym kierunku** (DP-SB-slup, [Structure Bench][sb]). UC 203×203×46, 4 m, 10 i 5 kN.
M = 40 i 20 kNm. u = PL³/3EI: **22,2 i 32,8 mm**. Mniejsza siła daje większe ugięcie. σ = 40/449,8 + 20/152,3 = 88,9 + 131,3 = **220 MPa**. Po obrocie przekroju o 45°: M = 42,4 i 14,1 kNm, a wierzchołek przesuwa się o 33,1 i 0,3 mm.

**10. Dźwigar załamany w planie** (PR-PWr-plan, [PWr][pwr]). Dwa pręty po 5 m pod kątem prostym, 10 kN na końcu.
Pręt przy sile: M od 0 do **−50 kNm**, T = 0. Pręt przy utwierdzeniu: M od 0 do −50, **T = 50 kNm**, V = 10 kN. Moment zginający jednego pręta staje się momentem skręcającym drugiego. Tak samo płyta balkonu skręca belkę krawędziową.

**11. Rama przestrzenna, sześć sił** (PR-PWr-stanF, [PWr][pwr]). Słup 5 m, rygiel 4 m, wysięg 3 m w bok. 10 kN w dół na końcu, 5 kN poziomo w środku rygla.
Podpora: V = 10, H = 5 kN, M_X = 10·3 + 5·5 = **55**, M_Y = 10·4 = **40**, M_Z = 5·2 = **10 kNm**. W słupie N = −10, zginanie w dwóch płaszczyznach i skręcanie 10 kNm. W ryglu T = 30 kNm od wysięgu.

**12. Filar ściskany na dwóch mimośrodach** (MI-CC-12.2, [materiały St. Mary's, zad. 12.2][stm]). 3×2 m, N = 1000 kN, e = 0,30 i 0,15 m.
Rdzeń: 6·0,3/3 + 6·0,15/2 = 1,05 > 1, więc pojawi się rozciąganie. σ = −0,167 ± 0,100 ± 0,075: **−0,342 i +0,008 MPa**. Oś obojętna odcina tylko jedno naroże.

**13. Belka teowa z żelbetu** (ZB-MARK-T, [rozprawa Marka][mark], s. 34). 600/160/200×600, C40/50, 6φ25 i 8φ10, N = −100 kN, M_y = 600, M_z = 150 kNm.
Trzy równania równowagi i trzy niewiadome: ε_0 = 0,14‰, κ_z = 4,39 i κ_y = 6,73 1/km. Odkształcenia prętów: 2,45, 2,10, −0,65, −1,00, 0,23, −1,88‰, beton w narożu **−2,68‰**. Mój program daje te same wartości z dokładnością do 1,7%, poza ε_0, które jest bliskie zera.

**14. Strzemiona przy sile na przekątnej** (SC-MARK-C, [rozprawa Marka][mark], s. 66). 300×400, C30/37, V_Ed = 180 kN, z = 315 mm, cot θ = 1,96.
Pion: 180/(43,5·0,308·1,95) = 6,9 cm²/m. Przekątna: mnożnik 2/√(0,75² + 1) = 1,6, więc 180·1,6/(43,5·0,315·1,96) = **10,7 cm²/m**.

## 7. Przykłady z publikacji

| Grupa | Ile | Źródła | Największa odchyłka |
|---|---:|---|---:|
| Belka i wał w dwóch płaszczyznach | 8 | Khurmi, IIT, Caltuto, Specbud, Structure Bench | 1,1% |
| Rama przestrzenna | 4 | PWr, PP | 0,8% |
| Naprężenia i oś obojętna, przekrój symetryczny | 10 | EduPanda, Hibbeler, PG, FAO, Hearn, AGH | 0,8% |
| Przekrój niesymetryczny, ugięcie wypadkowe | 10 | Hearn, St. Mary's, MechClassroom | 4,0% |
| Ściskanie na dwóch mimośrodach | 1 | St. Mary's | 4,2% |
| Żelbet: płaszczyzna odkształceń, ścinanie | 4 | Mark | 6,6% (wartość bliska zera, reszta do 1,7%) |

**Błędy w źródłach**, zapisane w polu `bledy_zrodla`:

- PWr, slajd 24: w całce stoi moment 10 zamiast 30 kNm. Ugięcie wynosi 0,231, a nie 0,200 m.
- Hearn, zadanie 1.1: podane ugięcie „pionowe” 1,76 mm to ugięcie wypadkowe. Pionowe ma 1,65 mm.
- Hearn, zadanie 1.3: w druku zlały się dwie liczby i zginął minus.
- Hearn, zadanie 1.5: źródło sprawdza tylko zewnętrzne naroże. Decyduje wewnętrzne, więc dopuszczalna siła to 7,09, a nie 8,73 kN. Ugięcia 7,74 mm nie odtworzyłem.
- AGH, przykład 2.3: 14,141 zamiast 13,141 mm.

Ten sam błąd narożnika jest w trzech zadaniach St. Mary's: pominięte naroże ma od 14 do 21% większe naprężenie. **Program musi sprawdzać wszystkie wierzchołki obrysu**, a nie dwa najbardziej oczywiste.

Przykłady nośności żelbetu przy zginaniu ukośnym z siłą podłużną są w danych raportu 11. Opublikowanej **belki** żelbetowej wg EC2 z M_y i M_z, bez N, z policzoną nośnością nie znalazłem. Szukałem po polsku, angielsku i niemiecku. Zastępuje ją 15 badań i belka teowa Marka.

## 8. Rekomendacja

### 8.1. Schemat

Wszystkie pola są opcjonalne, więc `wersja: 1` zostaje, a stary projekt daje bit w bit te same wyniki.

```ts
/** Kierunek. Brak = w dół. */
const kierunek = {
  /** Stopnie od pionu w dół, dodatnie ku patrzącemu z boku. 90 = w bok, 180 = w górę. */
  kat: z.number().min(-180).max(180).optional(),
  /** Stopnie od przekroju w stronę prawego końca. 90 = wzdłuż belki. */
  pochylenie: z.number().min(-90).max(90).optional(),
  /** Wysokość przyłożenia od spodu, mm. Brak = siła boczna nie skręca, a podłużna nie zgina. */
  wysokosc: z.number().optional(),
  /** Czy działa też w przeciwną stronę, jak wiatr. Brak = nie. */
  obustronne: z.boolean().optional(),
};
// 'sila' i 'liniowe': ...kierunek.   'moment': tylko kat, 0 = w pionie, 90 = w bok.
// 'pojazd': poziome: z.object({ H, ramie }) z raportu 12.
// 'temperatura': roznicaBok?: przód minus tył, °C.   rownomierna?: zmiana całego przekroju, °C.

// zPodpora
/** Jak podpora trzyma belkę w bok. Brak = tak samo jak w pionie. */
wBok: z.enum(['przegubowa', 'utwierdzenie', 'wolna']).optional(),
/** Czy trzyma belkę wzdłuż. Brak = tylko pierwsza od lewej. */
wzdluz: z.boolean().optional(),

// belka
/** Obrót przekroju wokół osi, stopnie, na przykład belka na spadku dachu. Kąt obciążenia nadal liczy się od pionu. Brak = 0. */
obrot: z.number().min(-90).max(90).optional(),
```

`DOMYSLNE` dostaje `kat: 0, pochylenie: 0, obustronne: false, obrot: 0`. `wysokosc`, `wBok` i `wzdluz` zależą od przekroju i podpór, więc liczy je funkcja, tak jak dziś `dlugoscZaLicem`.

### 8.2. Wyniki

```ts
interface SilyWewnetrzne { M; V; T; N: Tablica | null; bok: { M: Tablica; V: Tablica } | null }
interface Obwiednia      { ...; N: { min; max } | null; bok: { Mmin; Mmax; Vmin; Vmax } | null }
interface Reakcja        { R; M; T; bok: { R; M } | null; wzdluz: number | null }
interface Nosnosci       { ...; bok: { MRd; VRds; VRdmax; VRdc } | null }        // przy obecnym kierunku momentu
interface PolaStanu      { ...; bok: { ugiecie; krzywizna; rysaPrzod; rysaTyl } | null
                           plaszczyzna: { eps0; ky; kz } | null }                 // odkształcenia w stacji
interface StanPrzekroju  { ...; os: { kat; punkt } | null; naroza: { y; z; epsilon; sigma }[] }
interface Analiza        { ...; krzywe: { sekcja; N; punkty: [number, number][] }[] | null }   // do rysunku M_y-M_z
```

- `null` znaczy „belka nie ma tego kierunku”. TypeScript wymusi obsługę w każdym miejscu, a ekran nie pokaże niczego nowego.
- Identyfikatory sprawdzeń zostają: `zginanie`, `scinanie`, `scinanieISkrecanie`, `sgu-ugiecie-n`. Zmienia się tylko wzór i zdanie, więc lista warunków nie rośnie.
- W kątowniku bez usztywnienia znikają `ukosne`, stała `UKOSNE` i nośność 0 w `sgn/index.ts`.

### 8.3. Kolejność

| # | Silnik | Ekran | Sprawdzenie na danych |
|---:|---|---|---|
| 1 | Rozkład na składowe, drugie wywołanie `solver`, `podzialZginania(model, kierunek)`, N i reakcje, T od `wysokosc` | – | DP-*, NU-EDU, PR-PWr-plan (sama belka) |
| 2 | Krzywa M_y-M_z na sekcję, wytężenie z p. 4.2, kątownik | wiersz „Kierunek”, przełącznik z boku i z góry | ZB-MARK-T, 15 badań, raport 11 |
| 3 | Ścinanie i skręcanie z p. 4.3 i 4.4 | Obliczenia: wzory i rysunek czterech ramion | SC-MARK-A, B, C, 5 badań |
| 4 | Płaszczyzna odkształceń, rysy na bokach, ugięcie wypadkowe | wykres na bryle, uchwyt kąta, ugięta bryła w dwóch kierunkach | NU-HE-1.3, P1.6, NU-MC-katownik, DP-SB-slup |
| 5 | `obrot`, `obustronne`, temperatura boczna | panel przekroju z pochyloną osią, trzy gotowe przykłady | NU-PG-30, NU-FAO |
| 6 | Próba do zniszczenia ukośnie | zniszczenie w narożu | 15 badań: kąt osi i M_u |

**Podział pracy:** silnik 1-4 to jedna osoba po kolei, bo każdy krok korzysta z poprzedniego. Ekran może ruszyć równolegle po ustaleniu typów z 8.1 i 8.2. Punkt 1 i `N` z raportu 11 dotykają tych samych plików, więc rób je razem.

**Pliki:** `schemat.ts`, `domyslne.ts`, `wyniki.ts`, `statyka/belka.ts` (`skladnikiObciazenia`, `solver`), `statyka/uklad.ts`, `statyka/kombinacje.ts`, `sgn/index.ts`, `sgn/scinanie.ts`, `sgn/skrecanie.ts`, nowy `przekroj/ukosnie.ts`, `sgu/stan-przekroju.ts`, `sgu/pola.ts`. Na ekranie `scena/obciazenia.ts`, `scena/pola.ts`, `scena/shadery.ts`, `scena/kadr.ts`, `scena/Ustawienia.tsx`, `wykresy/serie.ts`, `schemat/uklad.ts`, `dane/Obciazenia.tsx`.

### 8.4. Szybkość `[policzone]`, ten Mac

| Krok | Czas |
|---|---:|
| `analizuj` dziś, belka startowa | 2,0 do 2,2 ms |
| druga statyka | 0,02 ms |
| druga obwiednia | 0,08 ms |
| krzywa M_y-M_z, 36 kierunków, 3 sekcje | 0,92 ms |
| to samo dla dwóch wartości N | 1,83 ms |
| najgorszy układ dla 36 boków w 165 stacjach | 0,05 ms |
| płaszczyzna odkształceń w 165 stacjach, na jeden stan | 0,07 ms |
| **razem przestrzennie, cztery stany** | **ok. 3,5 ms, z siłą N ok. 4,4 ms** |

- To mediany. Cel 5 ms jest do spełnienia, ale zapas z N jest mały. Krzywą zapamiętuj po kluczu (sekcja, N). Nie zależy od obciążenia, więc przy przeciąganiu siły bez zmiany N kosztuje zero.
- Belka tylko pionowa: na początku `analizuj` jeden warunek `czyPrzestrzenna(projekt)`. Gdy fałsz, żadna nowa funkcja się nie uruchamia. Test: wyniki starych projektów identyczne co do bitu i czas bez zmian.
- Liczby pochodzą z prototypu, a nie z gotowego kodu. Rys w czterech ścianach nie mierzyłem.

### 8.5. Próba do zniszczenia

- Obciążenia rosną proporcjonalnie, więc w belce statycznie wyznaczalnej kierunek momentu w danym przekroju się nie zmienia. Wystarczy krzywa moment-krzywizna liczona w tym kierunku, z wektorem krzywizny jako wynikiem.
- W belce ciągłej kierunek obraca się po uplastycznieniu. Potrzebna jest macierz styczna 2×2 zamiast jednej sztywności.
- Do czasu kroku 6 próba przy drugim kierunku mówi: „Próba liczy na razie tylko obciążenie w pionie” i nic nie rysuje. Nie wolno jej po cichu pominąć składowej bocznej.
- Rysunek zniszczenia: beton kruszy się w **narożu**, a nie na całej krawędzi. Rysy na przedniej i tylnej ścianie mają różną wysokość. Przed zniszczeniem oś obojętna się obraca, w badaniach o kilka stopni.

### 8.6. Mapy kolorów

- **Wytężenie:** bez zmian w shaderze, jedna liczba na stację.
- **Ugięcie:** wartość wypadkowa. Bryła wygina się w obu kierunkach, więc shader dostaje drugie przesunięcie i drugie pochylenie osi.
- **Naprężenia w betonie:** dziś dwie wartości, góra i dół, plus wysokość zera. Zastąp je trzema liczbami płaszczyzny odkształceń w tym samym wierszu tablicy `uPola`. Kolor zmienia się wtedy także w poprzek belki.
- **Naprężenia w stali:** dziś jedna wartość na grupę prętów. Przy zginaniu ukośnym pręty jednej grupy różnią się, więc licz kolor z płaszczyzny i położenia pręta.
- **Rysy:** wysokość rysy na każdej ścianie to miejsce, w którym ε = 0. Przód i tył dostają osobne wartości.

## 9. Luki

- Reguła za przekątną, przejście V_Rd,max, granica ugięcia wypadkowego i rysa liczona w kierunku osi obojętnej to przyjęcia własne. Ścinanie sprawdziłem na pięciu belkach, wszystkich z dużym zbrojeniem podłużnym i siłą w środku.
- Badań ścinania ukośnego przekrojów teowych i dwuteowych nie znalazłem.
- Rysunek podpory działającej w bok na bryle nie jest zaprojektowany. Szkic pokazuje tylko podpory pionowe.
- Serwer Politechniki Krakowskiej miał przerwę, więc zadania A. Bodnara nie są w danych. Zadania EduPandy za opłatą pominąłem.
- Znaki T i V w Robocie wyprowadziłem z ogólnej reguły w jego pomocy. Warto je potwierdzić jednym modelem.
- Wartości K_0 i ciśnienia prędkości wiatru w tabeli rozdziału 3 to założenia do rachunku, nie dane.

## 10. Skrypty

`.tmp/17-plaszczyzny/skrypty/`: `bib.py` (przekrój, rama 3D, żelbet ukośny, reguły ścinania), `przyklady.py` (przelicza wszystko i zapisuje JSON, 1 s), `sprawdz.py` (kontrola danych), `studium.py` i `liczby.py` (tabele w tekście), `scinanie_reguly.py`, `prototyp17.ts` (czas), `czas.ts` (dzisiejszy silnik). Szkice buduje `szkice/szkic.js`, zrzuty robi `szkice/zrzut.mjs`.

[ec2]: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf
[rob1]: https://help.autodesk.com/cloudhelp/2015/ENU/Robot/files/GUID-D1195F2E-6310-4DF6-BE1E-DCCD2A0D121E.htm
[rob2]: https://help.autodesk.com/cloudhelp/2015/ENU/Robot/files/GUID-E6C19973-6864-4E67-9659-6F43579E2DB8.htm
[rfem1]: https://www.dlubal.com/en/support-and-learning/support/faq/000303
[rfem2]: https://www.dlubal.com/en/downloads-and-information/documents/online-manuals/rfem-6/000481
[sky]: https://skyciv.com/docs/structural-3d/post-processing/shear-moment-axial-torsion/
[sb]: https://structurebench.com/learn/beams-and-frames-3d/bending-about-both-axes
[spec]: https://www.specbud.pl/uploads/reports/SPECBUD_BS_Notka.pdf
[pg]: https://arch.pg.edu.pl/documents/175777/35850974/MB%20sem%20III_2020_21.pdf
[agh5]: https://home.agh.edu.pl/~wiewiork/Mechanika(5).pdf
[agh2]: https://kpem.agh.edu.pl/home/wimir/kkiem/Wytrzymalosc/IMiR_WEM_Wyklad_02_-_Rozciaganie-sciskanie_mimosrodowe_-_zginanie_ukosne.pdf
[pwr]: https://wbliw.pwr.edu.pl/d/0GBUXFA1dbQ1tCUNoREFCEUJQSWoqHwIMHWdNExIOCihBDUlnRkk9aDxUVmJbVh1BWFBJajwBT05LNT5YAlVAfFcCBw/w03-mechanika_budowli_osb_4.pdf
[wiatr]: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.4.2005.pdf
[pav]: https://www.sciencepubco.com/index.php/IJET/article/view/14423
[han]: https://www.jstage.jst.go.jp/article/jscej1984/2003/725/2003_725_321/_pdf
[mark]: https://hss-opus.ub.ruhr-uni-bochum.de/opus4/frontdoor/deliver/index/docId/3490/file/diss.pdf
[frilo]: https://www.frilo.eu/wp-content/uploads/DE/Manuals/nachweise_am_stahlbeton-querschnitt.pdf
[pcae]: https://www.pcae.de/main/download/handbucher/stahlbetontheorie-handbuch.pdf
[eu]: https://www.arcadiasoft.pl/pdf/podreczniki/Podrecznik_EuroZelbet.pdf
[ship]: https://doi.org/10.34031/2071-7318-2023-8-8-16-30
[edu1]: https://edupanda.org/pl/wytrzymalosc-materialow/zginanie/zginanie-ukosne/przyklad-1
[edu2]: https://edupanda.org/pl/wytrzymalosc-materialow/zginanie/zginanie-ukosne/przyklad-2
[khu]: https://uomus.edu.iq/img/lectures21/MUCLecture_2023_1121930.pdf
[fao]: https://www.fao.org/4/s1250e/S1250E0d.htm
[hearn]: http://nguyen.hong.hai.free.fr/EBOOKS/SCIENCE%20AND%20ENGINEERING/MECANIQUE/MATERIAUX/Mechanics%20of%20Materials.rar_FILES/Mechanics%20of%20Materials/Volume%202/32666_01.pdf
[stm]: https://stmarysguntur.com/wp-content/uploads/2018/04/Unit-5_SM-2.pdf
