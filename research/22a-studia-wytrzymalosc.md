# 22a. Wytrzymałość materiałów i mechanika ogólna: co się oddaje i czego brakuje w Strzemieniu

Stan na 30.12.2026. Studia inżynierskie, semestry 1 do 4. Uzupełnia [research/20](20-przekroj-na-studiach.md), nie powtarza go.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło albo program. `[z wyszukiwarki]` = widziałem tylko fragment w wynikach. `[policzone]` = mój rachunek. `[wniosek]` = moja ocena.

## 1. Odpowiedź w skrócie

1. **Największa luka to kształt przekroju.** Projekty 1, 2 i 5 w Poznaniu mają razem 108 przekrojów i żadnego nie da się dziś wprowadzić: 54 są z profili walcowanych, a 54 mają trójkąty, półkola i wycięcia `[sprawdzone]`. Strzemię umie policzyć środek ciężkości, osie główne i rdzeń, ale nie dla przekroju, który student dostał.
2. **Druga luka to materiał.** Na wytrzymałości materiałów belka jest ze stali, z drewna albo „z materiału o danym E”. W 22 z 40 zadań projektowych potrzebne jest własne E albo własna wytrzymałość, a program zna tylko beton ze stalą `[sprawdzone]`.
3. **Statyka belki jest gotowa.** Silnik odtworzył zadanie z Krakowa do czterech miejsc po przecinku: reakcje, ekstremum momentu i wzory w przedziałach `[policzone]`.
4. **Blisko gotowe są cztery rzeczy:** naprężenie zredukowane, linia ugięcia ze wzorem, dobór wymiaru z warunku σ ≤ f i siła krytyczna. Liczby albo ich składniki silnik już ma, brakuje kroków i ekranu.
5. **Belka jest głównym elementem 18 z 40 zadań**, sam przekrój 8, słup 3, a kratownica, rama przestrzenna i bryła sztywna po 2. Ramę płaską i łuk mają po jednym zadaniu, ale uczy ich odpowiednio 5 i 3 z 9 uczelni.
6. **Treść zadań stoi latami, zmieniają się dane i kolejność.** Wrocław ma w 2026/27 te same sześć zagadnień co w opisie z 2011 roku. Poznań od 2019 roku przestawił numery i semestry projektów `[sprawdzone]`.
7. **Wykładowcy już dziś ręcznie robią to, co program mógłby robić sam.** Wrocław wydaje na ten rok 300 tematów z indywidualnymi danymi, a do jednego z sześciu zadań także wynik kontrolny. Kraków daje arkusze sprawdzające i każe dołączyć wydruk z programu `[sprawdzone]`.
8. **Do siedmiu z ośmiu projektów z Poznania są rozwiązania tego samego prowadzącego, albo pełne, albo w częściach.** Leżą w archiwum sieci, bo dawna strona już nie działa. Rozdział 7 opisuje, jak wyglądają i czym różnią się od Strzemienia. Tylko do ramy przestrzennej wzorem jest wykład z Wrocławia `[sprawdzone]`.
9. **Jedna rzecz do poprawy od razu:** naprężenia w przekroju program podaje dla najbliższej stacji, a nie dla wpisanego x. W zadaniu z Wrocławia daje to 10,23 zamiast 10,11 MPa `[policzone]`.

## 2. Co trzeba oddać

### 2.1. Mechanika ogólna, semestr 1 i 2

| Przedmiot, semestr | Projekt albo zadanie | Co trzeba oddać | Element | Uczelnia, źródło |
|---|---|---|---|---|
| Podstawy mechaniki, 1 | projekt 1a i 1b, po 36 układów | schemat w skali, warunek konieczny i dostateczny, siły we wszystkich więzach, sprawdzenie innymi równaniami niż użyte do obliczeń | belka przegubowa, rama | Poznań, [tematy][pmt], [karta 2025/26][pm] `[sprawdzone]` |
| to samo | projekt 2, 36 kratownic | niezmienność, pręty zerowe, trzy pręty z przekroju α-α Ritterem, wszystkie metodą węzłów, zestawienie sił, minus to ściskanie | kratownica | Poznań, [tematy][pmt] `[sprawdzone]` |
| to samo | projekt 3, 36 belek | reakcje, funkcje N(x), V(x), M(x) w przedziałach, trzy wykresy | belka przegubowa | Poznań, [tematy][pmt] `[sprawdzone]` |
| to samo | projekt 4, 36 ram | jak w belce, do tego równowaga węzłów sztywnych | rama | Poznań, [tematy][pmt] `[sprawdzone]` |
| to samo | cztery kolokwia, egzamin z 3 do 5 zadań | jak wyżej, do tego praca wirtualna i tarcie | jak wyżej | Poznań, [strona zakładu][zwm] `[sprawdzone]` |
| Mechanika ogólna | zadanie 1 | redukcja sił do punktu, sześć równań, wyznacznik układu, sześć reakcji, sprawdzenie | bryła w przestrzeni | Wrocław, [temat][pwrmo] `[sprawdzone]` |
| to samo | zadanie 2 | wyznaczalność i niezmienność, pręty zerowe, reakcje rachunkiem i wykreślnie (Culmann), trzy pręty Ritterem, reszta metodą węzłów | kratownica | Wrocław, [temat][pwrmo] `[sprawdzone]` |
| to samo | zadanie 3 | wyznaczalność, reakcje rachunkiem i wykreślnie, funkcje na odcinku, wykresy przy obciążeniu ukośnym | belka | Wrocław, [temat][pwrmo] `[sprawdzone]` |
| Mechanika teoretyczna | projekt | redukcja układu sił, wykresy sił w konstrukcji prętowej | belka, rama, kratownica | Kielce, [karta][kielce] `[sprawdzone]` |
| Mechanika ogólna, 2 | egzamin i kolokwia, zbiór zadań w 17 rozdziałach | belki, belki przegubowe, ramy, ramy trójprzegubowe, łuki z linią ciśnień, kratownice, układy ramowo-kratowe, ruszty, linie wpływu, obwiednie | wszystkie prętowe | Gdańsk, [spis treści][pgzb] `[sprawdzone]` |
| Ćwiczenia, 1 | belki, belki ukośne i przegubowe, ramy, łuki, kratownice | wykresy, równowaga każdego węzła ramy, pręty zerowe | wszystkie prętowe | Kraków, [lista ćwiczeń][pkcw] `[sprawdzone]` |

Belki z projektów 1a i 3, razem 72, mają tylko podpory, przeguby i obciążenia, które Strzemię już zna, także utwierdzenie przesuwne. Kratownice mają zawsze cztery pola i stałą wysokość, więc wystarczą im trzy liczby: rozpiętość pola, wysokość i układ krzyżulców `[sprawdzone]`.

Słowo „tarcza” znaczy tu sztywną bryłę, a nie ścianę ani dźwigar `[sprawdzone]`. Tarcz sprężystych na tych semestrach nie ma w żadnym projekcie, który otworzyłem.

### 2.2. Wytrzymałość materiałów, semestr 2 do 4

Osiem projektów z Poznania opisuje research/20. Tu jest tylko to, czego tam brakuje: przekroje i materiały.

| Projekt | Ile wariantów | Ile da się wprowadzić dziś | Czego brakuje |
|---|---|---|---|
| [1][pp1], [2][pp2], [5][pp5], przekroje | 36 + 36 + 36 | 0 | profile walcowane, trójkąty, koła, otwory |
| [3][pp3], belka i naprężenia | 18 belek, 3 przekroje | belki wszystkie, kształty wszystkie | stal fy = 235 MPa, E = 210 GPa, ν = 0,3; hipotezy; stan odkształcenia |
| [4][pp4], zginanie ukośne | 9 belek, 6 przekrojów | belki wszystkie, 2 przekroje | obrócony dwuteownik i dwa ceowniki, stal i drewno |
| [6][pp6], rama przestrzenna | 30 ram | 0 | układ prętów w trzech osiach |
| [7][pp7], wspornik 3D | 24 pręty, 3 przekroje | kształty wszystkie | stal, największe σ zredukowane, tensor w punkcie |
| [8][pp8], słup | 8 przekrojów, 4 podparcia | 0 | przekroje złożone z profili, siła krytyczna |

Wszystkie wiersze `[sprawdzone]` na tematach i w programie.

| Uczelnia, semestr | Projekt albo zadanie | Co trzeba oddać | Element | Źródło |
|---|---|---|---|---|
| Kraków, 2 (wyt. mat.) | 13, 14 rozciąganie, skręcanie | siły w cięgnach i przemieszczenie; wykresy M_s, jednostkowego kąta i kąta skręcenia | pręt, wał | [lista][pkpr] `[sprawdzone]` |
| Kraków | 15, 16, 17, 18 | rozkład σ w dwuteowniku; zginanie ukośne kształtowników; dobór wymiaru `a` przy mimośrodzie; rdzeń | przekrój | [lista][pkpr] `[sprawdzone]` |
| Kraków | 19 zginanie poprzeczne | dobór dwuteownika z trzech blach, rozkłady σ i τ, warunki σ ≤ R i τ ≤ R_t | belka | [temat][pk19] `[sprawdzone]` |
| Kraków | 20, 21 ugięcia | linia ugięcia tej samej belki przegubowej metodą Clebscha i metodą Mohra, dwie różne sztywności | belka | [20][pk20], [21][pk21] `[sprawdzone]` |
| Kraków | 22 złożony stan naprężenia | przekrój, w którym σ_HMH w punktach A i B ≤ R | pręt w przestrzeni | [temat][pk22] `[sprawdzone]` |
| Kraków | 23, 24 | przekrój słupa z warunku stateczności; belka zginana i ściskana | słup, belka | [lista][pkpr] `[sprawdzone]` |
| Kraków | 25, 26 nośność plastyczna | W_pl do W_spr; nośność graniczna belki trójprzęsłowej | przekrój, belka | [25][pk25], [26][pk26] `[sprawdzone]` |
| Kraków, 2. stopień | podłoże sprężyste, belka złożona i zespolona, łuk, blachownica, nośność kinematyczna | ugięcie, M, V i odpór; dopuszczalny moment i łączniki; N, V, M w łuku; spoiny i ugięcie | belka, łuk | [lista][pkpr] `[sprawdzone]` |
| Wrocław, wyt. mat. 2 | zadanie 1 | największe q z warunku wytrzymałości, zginanie ukośne przekroju z dwóch kształtowników | belka | [temat][pwt1] `[sprawdzone]` |
| Wrocław | zadanie 2 | przemieszczenie i kąt obrotu metodą obciążeń wtórnych, w obu płaszczyznach | belka | [temat][pwt1] `[sprawdzone]` |
| Wrocław | zadanie 3 | rozkład σ i τ w przekroju, σ zredukowane w punkcie według wskazanej hipotezy | belka | [temat][pwt1] `[sprawdzone]` |
| Wrocław | zadanie 4 | stan odkształcenia i naprężenia z rozety tensometrycznej, kierunki główne | punkt | [temat][pwt2] `[sprawdzone]` |
| Wrocław | zadanie 5 | pręt cienkościenny: I_ω, bimoment, wykresy, σ i τ w punkcie | belka | [temat][pwt2] `[sprawdzone]` |
| Wrocław | zadanie 6 | siła krytyczna i μ metodą energetyczną, postać z linii ugięcia | słup | [temat][pwt2] `[sprawdzone]` |
| Gdańsk, 3 | 14 ćwiczeń, bez projektu | ukośne, mimośrodowe z wyłączoną strefą rozciąganą, skręcanie, ścinanie, belki złożone, ugięcia, hipotezy, nośność graniczna | przekrój, belka, słup | [karta][pgk], [ćw. 14][pg14] `[sprawdzone]` |
| Rzeszów | obowiązkowe projekty, kolokwium, egzamin | ugięcia trzema metodami, przekroje zespolone, rdzeń | przekrój, belka, rama | [karta][prz] `[sprawdzone]` |
| SGGW | dwa przedmioty, każdy z projektem | Clebsch, momenty wtórne, stan sprężysty i plastyczny, ukośne, podłoże Winklera, pręty cienkościenne, hipotezy | belka, słup | [program][sggw] `[sprawdzone]` |
| Szczecin | kolokwia i laboratorium | ukośne, mimośrodowe, linia ugięcia, naprężenia zredukowane, ściskanie ze zginaniem | belka, słup | [sylabus][zut] `[sprawdzone]` |
| Białystok, 3 | projekty z obroną | proste i złożone przypadki, ugięcia, stan wytężenia, stateczność | belka, słup | [karta][pb] `[sprawdzone]` |
| Łódź | projekty | rozciąganie, podłoże sprężyste, ugięcia, nośność graniczna | belka | [sylabus][lodz] `[z wyszukiwarki]` |
| Gliwice | projekty | rozciąganie osiowe, zginanie ukośne | pręt, belka | tytuły tematów `[z wyszukiwarki]` |
| Delft | zadania do wykładu | przekroje niejednorodne, ścinanie, środek ścinania, rdzeń | przekrój, belka | [skrypt][del] `[sprawdzone]` |
| ETH Zurych | praca domowa | fundament jako belka na podłożu sprężystym, skręcanie skrzynki | fundament, belka | [temat][eth] `[sprawdzone]` |

### 2.3. Laboratoria z belką

| Ćwiczenie | Co się mierzy i oddaje | Uczelnie |
|---|---|---|
| Moduł E z ugięcia belki | ugięcie przy kilku obciążeniach, E, średnia i odchylenie | Wrocław ([lista][pwlab]), Kraków ([formularz][pklab]) `[sprawdzone]` |
| Zginanie proste i ukośne | odkształcenia albo ugięcia i porównanie z teorią | Poznań ([karta][wm2]), Gdańsk ([skrypt][pgr]) `[sprawdzone]` |
| Środek ścinania | ugięcia dwóch krawędzi przy przesuwanej sile, miejsce bez skręcania | Wrocław, Gdańsk `[sprawdzone]` |
| Linia ugięcia, nośność graniczna | wykres zmierzony i policzony, siła niszcząca belki stalowej | Gdańsk ([skrypt][pgr]) `[sprawdzone]` |

### 2.4. Jak bardzo zadania się zmieniają

| Co | Co się zmieniło | Skutek dla programu `[wniosek]` |
|---|---|---|
| Poznań, karty [2019][wm19], [2022][wm22], [2026][wm1] | Siły w układzie przestrzennym były projektem 1 w semestrze 2, dziś są projektem 6 w semestrze 3. Zginanie ukośne przeszło z semestru 3 do 2. Punkty ECTS spadły z 7 do 4 | Nie wpisywać numerów projektów ani semestrów na stałe |
| Wrocław, [opis z 2011][pw11] i [tematy 2026/27][pwt] | Te same sześć zagadnień. Co roku nowa tabela danych | Rodzaj zadania na stałe, dane do ustawienia |
| Kraków | Puste miejsca na dane i zakres, na przykład P = 10 do 70 kN | Zakresy parametrów muszą być częścią zadania |
| Między uczelniami | Ten sam temat, inne litery, osie, hipoteza i metoda (rozdział 3.2) | Litery, osie i metoda jako ustawienie |

Wszystkie opisy `[sprawdzone]`.

## 3. Luki

### 3.1. Czego Strzemię nie umie

Mianowniki: **40 zadań projektowych**, których treść albo temat otworzyłem (Poznań 12, Kraków 19 bez powtórzeń, Wrocław 9), i **9 uczelni** z kartą lub materiałami z budownictwa (Poznań, Kraków, Wrocław, Gdańsk, Rzeszów, Szczecin, SGGW, Białystok, Kielce). Zadanie może wymagać kilku rzeczy naraz. Praca: mała = jeden moduł, średnia = moduł i ekran, duża = kilka modułów. Kolejność to `[wniosek]`, liczby `[sprawdzone]`.

| Nr | Luka | Element | Zadania | Uczelnie | Belka | Praca | Jak to pokazać |
|---|---|---|---:|---:|---|---|---|
| 1 | **Dowolny przekrój**: prostokąty, trójkąty, koła i ich części, otwory, profile walcowane | przekrój | 13 | 8 | tak | duża | Klocki chwyta się i przykleja krawędzią do krawędzi. Otwór to klocek „odejmij”. Środek ciężkości i osie główne jadą za ręką, a tabela pokazuje wkład każdego klocka, tak jak w projekcie |
| 2 | **Jednorodny materiał**: stal, drewno albo własne E, ν i f | wszystkie | 22 | 8 | tak | średnia | Obok betonu druga pozycja „Jeden materiał”. Pręty, rysy i norma znikają z ekranu, zostają siły, σ, τ i ugięcie |
| 3 | **Linia ugięcia ze wzorem**: Clebsch, belka wtórna Mohra, kąty obrotu | belka | 4 | 8 | tak | średnia | Dwa rysunki jeden pod drugim: belka z wykresem M i belka wtórna obciążona M/EI. Przesuwasz punkt, a moment wtórny pod nim to ugięcie nad nim. Obok w(x) ze stałymi C i D |
| 4 | **Dobór z warunku σ ≤ f**: wymiar albo największe obciążenie | belka, przekrój | 11 | 7 | tak | mała | Kłódka przy jednej liczbie: „znajdź tę”. Reszta przekroju rośnie w tych samych proporcjach |
| 5 | **Naprężenie zredukowane** Hubera i Treski, tensor, kilka punktów naraz | belka, przekrój | 4 | 7 | tak | mała | W „Naprężeniach w punkcie” przycisk hipotezy. Punkty A do E stoją na przekroju, każdy ma swoją kostkę, a najgorszy sam się zaznacza |
| 6 | **Siła krytyczna**: Euler, dwie płaszczyzny, długość wyboczeniowa | słup | 4 | 8 | częściowo | mała | Ciągniesz siłę na głowicy. Przy P_kr słup wygina się w swoją postać, a drugi rysunek pokazuje słabszą oś |
| 7 | **Kratownica płaska**: węzły, Ritter, pręty zerowe | kratownica | 2 | 6 | nie | duża | Przeciągasz nożem przez trzy pręty i odcięta część odsuwa się z siłami i równaniem momentu. Klik w węzeł pokazuje jego dwa równania |
| 8 | **Rama płaska**: N, V, M i równowaga węzła | rama | 1 | 5 | nie | duża | Wykresy na prętach po stronie rozciąganej. Klik w węzeł wycina go i pokazuje siły, które się znoszą |
| 9 | **Nośność plastyczna**: W_pl, strefa sprężysta, mechanizm belki | przekrój, belka | 3 | 4 | tak | średnia | Suwak momentu: uplastycznienie idzie od krawędzi do środka, oś obojętna wędruje. W belce pojawiają się przeguby i układ zaczyna się ruszać |
| 10 | **Pręt i rama w przestrzeni**: N, V, M_y, M_z, M_s | rama przestrzenna | 3 | 3 | częściowo | duża | Bryła w trzech osiach, każdy wykres w swojej płaszczyźnie, włączany osobno |
| 11 | **Skręcanie krok po kroku**: tabela α, β, wzory Bredta, kąt skręcenia | wał, belka | 3 | 7 | tak | mała | Obok mapy τ sam wzór i wiersz tabeli. Silnik ma te liczby, zob. 3.3 |
| 12 | **τ wzdłuż ścianek i środek ścinania** | przekrój | 3 | 4 | tak | średnia | Strzałki τ płyną ściankami. Siłę przesuwa się w bok, a przekrój przestaje się skręcać, gdy trafi w środek ścinania |
| 13 | **Przekrój z dwóch materiałów** ważony przez E | przekrój, belka | 1 | 4 | tak | mała | Drugi materiał poszerza się n razy na oczach. σ skacze na styku |
| 14 | **Siła rozwarstwiająca**, spoiny, śruby, klej | belka | 2 | 3 | tak | mała | Belka rozcięta na styku ślizga się. Podajesz rozstaw łączników i widać siłę na jeden |
| 15 | **Stan odkształcenia i rozeta tensometryczna** | punkt | 2 | 3 | częściowo | mała | Trzy paski tensometru obraca się na kostce, koło Mohra idzie za nimi |
| 16 | **Ściskanie bez udziału rozciągania** | fundament, przekrój | 0 | 2 | częściowo | mała | Siła wychodzi z rdzenia, a część podstawy odrywa się i blednie |
| 17 | **Łuk** trójprzegubowy, N, V, M | łuk | 1 | 3 | nie | średnia | Linia ciśnień nad osią łuku: gdzie się rozchodzą, tam jest moment |
| 18 | **Podłoże sprężyste** Winklera | belka, ława | 1 | 2 | tak | średnia | Grunt pod belką to sprężyny, które się uginają i oddają odpór |
| 19 | **Cięgno** | cięgno | 0 | 1 | nie | mała | Kształt cięgna to odwrócony wykres momentów belki |
| 20 | Pręt cienkościenny według Własowa, bimoment | belka | 1 | 1 | częściowo | duża | Nie robić. Jedna uczelnia, a w belce żelbetowej ma małe znaczenie |

Do pozycji 1 wchodzi też obrót przekroju o kąt z projektu 4. Gdy obciążenie działa ukośnie, wynik jest ten sam, ale student nie widzi swojego rysunku `[wniosek]`.

**Najkrótsza droga do Poznania** `[wniosek]`: pozycje 1, 2, 4 i 5 zamykają projekty 1 do 5 i 7 z wytrzymałości materiałów. Pozycja 6 zamyka projekt 8, pozycja 10 projekt 6, a 7 i 8 projekty z Podstaw mechaniki.

### 3.2. Program liczy, ale inaczej, niż każą na zajęciach

| Co | Na zajęciach | W Strzemieniu | Propozycja |
|---|---|---|---|
| Miejsce przekroju | Dokładne x | Najbliższa stacja: przy x = 2,5 m i belce 3 m bierze 2,494 m `[policzone]` | Dodać stację w wybranym miejscu |
| Przekrój w „Naprężeniach” | Sam kształt | Razem z prętami, więc σ jest mniejsze. W teowniku 60 × 80 mm z 4⌀20 wychodzi 4,24 zamiast 10,11 MPa `[policzone]` | „Sam beton” i „Beton i pręty”, tak jak już jest przy rdzeniu |
| Oś z | W dół: Poznań, Wrocław `[sprawdzone]` | W górę | Ustawienie osi. Zmienia znak momentu dewiacji i mimośrodu |
| Litera siły poprzecznej | V w dzisiejszych tematach z Poznania, T w starszym kursie z Poznania, we Wrocławiu, Gdańsku i Szczecinie, Q w Krakowie `[sprawdzone]` | V | Wybór zestawu liter |
| Moment skręcający | M_x Poznań i Kraków, M_s Wrocław i Gdańsk `[sprawdzone]` | T | Wybór zestawu liter. T znaczy we Wrocławiu siłę poprzeczną |
| Moment bezwładności | J w kursie z Poznania i w Krakowie, I we Wrocławiu i Gdańsku `[sprawdzone]` | I | Wybór zestawu liter |
| Rdzeń | Poznań: siła w kolejnych narożach otoczki, każda daje oś obojętną, a osie wycinają rdzeń ([Z10/3][z103]). Kraków i Gdańsk: oś wzdłuż boku daje wierzchołek `[sprawdzone]` | Oś wzdłuż boku daje wierzchołek | Oba sposoby w „Krok po kroku”. Wynik jest ten sam |
| Wytrzymałość | fy Poznań, R i Re Kraków, K_g Wrocław, σ_pl Gdańsk `[sprawdzone]` | f_yd, f_cd | Własna nazwa przy jednym materiale |
| Ciężar własny | Zwykle pominięty, gdy go nie podano `[wniosek]` | Włączony na start, da się wyłączyć | Przy zadaniu ze studiów wyłączony |
| Wykres momentu | Po stronie rozciąganej, bez znaku w ramie (Poznań) | Dodatni w dół, więc zgodnie | Bez zmian |
| Funkcje w przedziałach | Od lewej, x albo x minus początek (zapis Clebscha) | Tak samo | Dodać wariant „jeden wzór z nawiasami” |
| Dokładność | 3 do 4 cyfry znaczące, jednostki SI ([Kraków][pk0]) | Stała liczba miejsc po przecinku | Cyfry znaczące w wydruku dla studenta |
| Kolejność w projekcie 3 | Niezmienność, reakcje, funkcje, wykresy, wymiar, σ i τ, punkty, hipotezy | Te same części, ale w trzech miejscach ekranu | Jeden wydruk „Projekt z wytrzymałości” w tej kolejności |

### 3.3. Co już działa, sprawdzone na zadaniach

| Zadanie | Źródło | Strzemię |
|---|---|---|
| Belka z projektu 19 w Krakowie: q, P i M₀ na wsporniku | R = 87,0598 i 57,4402 kN; M = 151,5881 kNm w x = 3,4824 m | to samo, z wzorami w czterech przedziałach `[policzone]` |
| Belka z obciążeniem trójkątnym, schemat 7 z Poznania | brak liczb w temacie | reakcje i wzór trzeciego stopnia zgodne z równowagą `[policzone]` |
| Belka z przegubem z ćwiczenia o metodzie Mohra | moment nad podporą 200 kNm | −200 kNm, to samo `[policzone]` |
| Skręcany prostokąt, h/b = 1; 1,5; 2; 3 | α = 0,208; 0,231; 0,246; 0,267. β = 0,141; 0,196; 0,229; 0,263 ([tabela][pksk]) | α = 0,2082; 0,2310; 0,2459; 0,2672. β = 0,1406; 0,1958; 0,2287; 0,2633 `[policzone]` |

## 4. Elementy poza belką

Liczba zadań, w których element jest główny, i uczelni, które go uczą na tych semestrach `[sprawdzone]`. Ocena „czy warto” to `[wniosek]`.

| Element | Zadania z 40 | Uczelnie z 9 | Co by to dało | Czy warto |
|---|---:|---:|---|---|
| Belka | 18 | 9 | – | jest |
| Sam przekrój | 8 | 8 | Pierwsze dwa projekty w Poznaniu w semestrze 2. Przydaje się potem w stali i drewnie | **tak, najpierw** |
| Słup, pręt ściskany | 3 | 8 | Ostatni projekt wytrzymałości, potem słup żelbetowy | tak, mały krok od belki |
| Kratownica płaska | 2 | 6 | Pierwszy semestr, każdy student. Ritter i węzły świetnie nadają się do pokazania ruchem | tak |
| Rama płaska | 1 | 5 | Mało zadań tutaj, ale to podstawa mechaniki budowli i żelbetu | tak, razem z rysowaniem układu |
| Pręt i rama przestrzenna | 2 | 3 | Projekt 6 w Poznaniu. Na kartce najtrudniej ją sobie wyobrazić, więc 3D pomaga najbardziej | tak, po ramie płaskiej |
| Bryła sztywna, „tarcza” | 2 | 3 | Niezmienność i reakcje. W Poznaniu to projekt 1: belka przegubowa i rama | przy ramie, jako sprawdzenie układu |
| Łuk | 1 | 3 | Linia ciśnień | później, rama z krzywym prętem |
| Fundament | 0 | 2 | Naprężenia pod stopą to pozycja 16, ława to pozycja 18 | tak, najtaniej przez rdzeń |
| Cięgno | 0 | 1 | Laboratorium w Gdańsku | później |
| Tarcza jako ściana, płyta | 0 | 0 | Pojawia się dopiero na wyższych semestrach | nie na tym etapie |

W wierszach „pręt rozciągany”, „wał” i „punkt” jest po jednym zadaniu, razem 3, dlatego suma w tabeli to 37.

**Wspólny rdzeń** `[wniosek]`: kratownica, rama płaska, rama przestrzenna i łuk to jeden silnik prętów z węzłami. Różnią się tym, co wolno puścić w węźle, i sposobem pokazania kroków. Osobne moduły dla każdego z nich byłyby stratą.

## 5. Co przydałoby się wykładowcy

Co robią dziś `[sprawdzone]`:

- **Wrocław** ma na [stronie z tematami][pwt] po 300 zestawów danych do każdego zadania, 60 dla studiów niestacjonarnych, gotowe strony tytułowe i [wzorcowe rozwiązania][pwex] sześciu zadań. W zadaniu 6 każdy temat ma wynik kontrolny.
- **Kraków** daje pusty formularz z zakresami i [arkusz sprawdzający][pkpr] do projektów. W siedmiu projektach każe porównać wynik z programem „przekrój” albo „statyka” i dołączyć wydruk.
- **Poznań** ma tabele rysunków i indywidualną obronę każdego projektu.

| Potrzeba | Co zrobić w Strzemieniu | Praca |
|---|---|---|
| Dane indywidualne | „Zadanie dla grupy”: wzór układu, zakresy parametrów, liczba studentów. Numer tematu daje zawsze te same dane. Wynik to tabela i kartka z tematem | średnia |
| Klucz odpowiedzi | Ta sama tabela z reakcjami, M, σ i wymiarem. Dla studenta jeden wynik kontrolny do wyboru, tak jak we Wrocławiu | mała |
| Sprawdzanie prac | Student albo wykładowca wpisuje swoje liczby. Program pokazuje pierwszą, która się różni, z tolerancją trzech cyfr znaczących, a nie samą ocenę | średnia |
| Rzutnik | „Krok po kroku” już zakrywa wyniki. Brakuje dużego pisma i jednego kroku na ekranie | mała |
| Wydruk zamiast programu „przekrój” | Jedna strona: rysunek przekroju, tabela, σ i τ, numer tematu | mała |
| Zmiana programu studiów | Zadanie to plik, który wykładowca zapisuje i wysyła. Nowy rok to nowe zakresy, bez zmiany programu | mała |

Dlaczego to może przekonać uczelnię `[wniosek]`: układanie i sprawdzanie kilkuset zestawów to praca, którą prowadzący wykonuje sam. Trzy materiały, które przeliczyłem, mają w kluczu pomyłkę (rozdziały 6 i 7), a program z jednym źródłem liczb by jej nie zrobił.

## 6. Zadania do sprawdzenia nowych funkcji

Wszystkie przeliczyłem niezależnym skryptem w Pythonie, zgodność do zaokrągleń źródła, chyba że napisano inaczej `[policzone]`.

| Nr | Zadanie | Dane | Wynik | Do czego | Źródło |
|---|---|---|---|---|---|
| 1 | Belka z dwuteownikiem z blach | q = 25 kN/m na 4,58 m, P = 30 kN w 5,78 m, podpora w 8,28 m, M₀ = 40 kNm w 10,78 m; półki 120 × 6, środnik 300 × 6 mm | σ = 500,9 MPa, τ = 54,60 MPa, pod półką 33,86 MPa | luki 1, 2 | [Kraków 19][pk19] i arkusz |
| 2 | Teownik we Wrocławiu | półka 60 × 20, środnik 20 × 60 mm; L = 3 m, q = 1 kN/m, przekrój w 2,5 m; utwierdzenie przesuwne w pionie i podpora | I = 136,0 cm⁴, σ = 10,1, τ = −2,21, σ_HMH = 10,8 MPa. Treska: 11,0 | luki 2, 5 | [przykład 3][pwe3] |
| 3 | Zginanie ukośne z doborem q | C260 + L100×100×6, a = 2 m, K_g = 215 MPa | I_y = 6006,75 i I_z = 607,17 cm⁴, q = 17,0 kN/m | luki 1, 4 | [przykład 1][pwe1] |
| 4 | Ugięcie i obrót tej belki | E = 205 GPa | w₀ = −6,05 mm, w₀′ = −8,07·10⁻³ rad | luka 3 | [przykład 2][pwe2] |
| 5 | Belka z przegubem, Mohr | 2 + 2 + 2 m, 100 kN w przegubie, EJ = 20 000 kNm², pierwsze przęsło 2EJ | ugięcie przegubu 20 mm, obroty 0,0133 i −0,01 rad | luka 3 | [Kraków][pkmo] |
| 6 | Belka swobodna, Clebsch | 30 kN, 2 + 1 m | EJ·w = 14,52 kNm³ w x = 1,633 m | luka 3 | [Kraków][pkcl] |
| 7 | Rozeta tensometryczna | 1100, 1500, −40 ·10⁻⁶; α = β = 40°, γ = 0; E = 70 GPa, ν = 0,33 | ε = 1553 i −249 ·10⁻⁶, σ = 91,7 i 44,6, τ = −41,2 MPa | luka 15 | [przykład 4][pwe4] |
| 8 | Teownik przy rozciąganiu, zginaniu i skręcaniu | półka 6 × 2, środnik 1 × 8 cm; N = 9 kN, M = −8,5 i 5 kNm, M_s = 3 kNm, V = 3 kN | σ_HMH = 347,7 i 412,2 MPa | luki 5, 11 | [Kraków][pkhi] |
| 9 | Sprężysto-plastyczny prostokąt | 50 × 120 mm, Re = 240 MPa, M = 36,8 kNm | M_e = 28,8, M_pl = 43,2 kNm; strefa sprężysta 80 mm; promień 33,3 m; naprężenia resztkowe 35,5 i −66,7 MPa | luka 9 | [Kraków][pkpl] |
| 10 | W_pl do W_spr | od dołu 4 × 2, 1,5 × 3, 3 × 1 cm | źródło 1,544, bez zaokrągleń 1,543 | luka 9 | [Kraków][pkpl] |
| 11 | Mechanizm belki | utwierdzenie i podpora, P w 2 m, 2P w 3 m, L = 4 m | P = 0,625·M_pl | luka 9 | [Kraków][pkpb] |
| 12 | Kratownica, metoda węzłów | 13 prętów, 18 kN w dół i 12 kN w bok | K1 = −42,5, K2 = −20, D2 = D3 = −37,5, S1 = S2 = 16, G1 = G2 = 12 kN, reszta zero | luka 7 | [Szczecin][zutk], zad. 1 |
| 13 | Rama z ukośnym słupem | rygiel 4 + 3 m, 30 kN/m i 50 kN w węźle, słup do punktu 3 m w bok i 4 m w dół | R = 126,4 i 133,6 kN, M w węźle **265,7** i −135 kNm | luka 8 | [Kraków][pkra], uwaga niżej |
| 14 | Belka stalowo-betonowa | płyta 2000 × 200 mm, E = 14 GPa; stal A = 32 000 mm², I = 432·10⁶ mm⁴, E = 210 GPa; V = 40 kN | oś ważona 400 mm, EI = 1033,4·10¹² Nmm², 65 N/mm na styku | luki 13, 14 | [Delft, przykład 8][del] |
| 15 | Pręt ściskany o dwóch sztywnościach | L = 6 m, EI = 1000 i 750 kNm², siły 3P i P | metoda energetyczna 229,6 kN; dokładnie **206,0** kN | luka 6 | [przykład 6][pwe6] |

Do serii losowej nadają się tabele z Wrocławia. Temat 1 z zadania 6 na rok 2026/27 ma wynik kontrolny 4,7075·10⁻² i tyle samo wyszło mi z niezależnego rachunku `[policzone]`.

**Uwagi do źródeł** `[policzone]`:

- **Zadanie 13.** Źródło podaje 256,6 kNm. Z jego własnego wzoru 126,4·4 − 30·4²/2 wychodzi 265,7, więc to przestawione cyfry.
- **Arkusz do projektu 26 w Krakowie.** Dla l = 1 m i M_pl = 121,5 kNm arkusz podaje 364,5, 162 i 182,25 kN, a jako nośność największą z tych liczb. W pierwszym przęśle wychodzi mi 121,5 kN i to ono decyduje. Przed użyciem jako wzorca trzeba to potwierdzić u autora.
- **Zadanie 15.** Metoda energetyczna daje wynik większy o 11% od dokładnego. To jej cecha, nie błąd, i warto to pokazać na jednym wykresie.

## 7. Jak wyglądają rozwiązania

### 7.1. Rozwiązania do ośmiu projektów z Poznania

Kurs J. Dębińskiego z 2007 roku był na jego stronie w dawnym instytucie. Ten sam prowadzący odpowiada dziś za przedmiot ([strona zakładu][zwm]). W archiwum jest 149 plików PDF tej strony, większość to rozwiązane zadania. Pobrałem 14, a liczby z tabeli przeliczyłem `[policzone]`.

| Projekt | Rozwiązanie | Zadanie | Wynik do sprawdzenia programu |
|---|---|---|---|
| 1, przekrój symetryczny | rozdział 6 kursu, zadania 1 do 3 | nie otwierałem, metoda jak w projekcie 2 | – |
| 2, bez symetrii | [Z6/4][z64] | C220, I200 i L90×60×8 | J_Y = 5018, J_Z = 4858, J_YZ = −1594 cm⁴; główne 6534 i 3342 cm⁴; kąt 43,56° |
| 3, naprężenia w belce | [Z7/3][z73] | skrzynka 150 × 194, ścianki 9, półki 12 mm; T = 66 kN, M = 66 kNm | J = 3722 cm⁴, σ = 172,0; τ_XZ = 1,94 i 16,1 na styku, 22,5 w środku; τ_XY = 10,65 MPa |
| 3, punkt przekroju | [Z8/11][z811] | skrzynka 120 × 280; N = 40 kN, T = −16 kN, M = −24 kNm; punkt 40 mm nad osią | σ = 13,37, τ = −3,375; główne 14,17 i −0,80 MPa, 13,39°; ε = 65,2 i −19,6 ·10⁻⁶; Huber 14,59, Treska 14,98 MPa |
| 4, zginanie ukośne | [Z9/2][z92] | dwa C200 w skrzynkę, obrót 12°, M = 64 kNm | σ = ±208,5 MPa, oś obojętna 19,95° |
| 5, mimośród i rdzeń | [Z10/3][z103] | prostokąt 16 × 12 z trójkątnym otworem 9 × 6 cm, 250 kN w narożu | σ = 97,6 i −66,0 MPa. Wierzchołki rdzenia od środka ciężkości, z mojego rachunku: (0,14; 2,04), (2,98; 0,12), (−0,16; −2,27), (−2,64; −0,11) cm |
| 6, rama przestrzenna | w Poznaniu nie znalazłem; [wykład z Wrocławia][pw3d] | trzy pręty 5, 4 i 3 m, q = 2 kN/m, P = 10 kN | w utwierdzeniu 8 i 10 kN oraz 40, 70 i 16 kNm |
| 7, wspornik 3D | tylko w częściach: [Z8/11][z811] bez skręcania, [Z11/2][z112] samo skręcanie; całość ma [Kraków][pkhi] | zadanie 8 z rozdziału 6 | 347,7 i 412,2 MPa |
| 8, słup | [Z13/3][z133] | dwa HEB300, 9,5 m, μ = 0,7 i 2,0, σ_H = 205 MPa | λ = 51,2 i 113,0, granica 99,4; σ_kr = 158,5 MPa, P_kr = 4723 kN |

Dalsze wzorce z tego kursu:

- **Kratownica** ([Z4/1][z41]), 17 prętów: N₃ = 81,5, N₆ = −103,0, N₁₅ = 40,81 i N₁₇ = 91,12 kN. Ritter na końcu potwierdza wynik z węzłów.
- **Linia ugięcia metodą Clebscha** ([Z12/1][z121]): I200, E = 205 GPa, ugięcia 24,92, 43,21 i 32,22 mm między podporami, 36,02 mm w górę na końcu.
- **Ściana zbiornika** ([Z10/8][z108]): ten sam przekrój raz z rozciąganiem (269,3 i 15,9 kPa), raz bez (270,3 kPa na 2,72 m). To gotowe zadanie do pozycji 16.

**Pomyłka w źródle.** W [Z11/2][z112], skręcany prostokąt 60 × 80 mm i 10 kNm, dodatek do α ma przesunięty przecinek: 0,0599 zamiast 0,00599. Stąd 124,5 MPa, a powinno być 154,5 `[policzone]`.

### 7.2. Pięć wzorców

| Temat i źródło | Metoda i kolejność | Oznaczenia i znaki | Rysunki | Dokładność i sprawdzenie na końcu |
|---|---|---|---|---|
| **Przekrój złożony**, Poznań [Z6/4][z64] | Układ początkowy tak, by przekrój był w pierwszej ćwiartce. Podział na figury z numerami, środek ciężkości, osie środkowe, momenty ze Steinera, dewiacyjny, kąt, momenty główne | Y w lewo, Z w dół, litera J. Osie: p początkowe, 0 środkowe, gl główne | Ten sam przekrój cztery razy: numery figur, odległości w układzie początkowym, odległości od środka ciężkości, obrócone osie z kątem | cm, 4 cyfry. Główne momenty drugim wzorem, potem dwa niezmienniki |
| **Naprężenia w belce**, Poznań [Z7/3][z73], [Z8/11][z811] | Wymiar z W ≥ M/R zaokrąglony do pełnych blach, σ w pięciu numerowanych punktach, τ_XZ, τ_XY, tensor, kąt, główne, odkształcenia, hipotezy | T w górę daje ujemne τ_XZ. Znak τ_XY z „przepływu wody” w ściankach | Przekrój z siłami jako strzałkami, odcięta część zakreskowana, trzy wykresy obok przekroju, dwie kostki: prosta i obrócona o kąt główny | kN/cm² i MPa, 4 cyfry. Główne naprężenia drugim wzorem. Porównanie obu hipotez |
| **Dopuszczalne obciążenie przy zginaniu ukośnym**, Wrocław [przykład 1][pwe1] | Geometria, M jako wielokrotność qa², rozkład na osie główne, oś obojętna, σ w dwóch najdalszych punktach, q | y w prawo, z w dół, litera I, każdy układ osi w swoim kolorze | Przekrój w skali 1:1, a współrzędne punktów odczytane z rysunku obok policzonych | 4 do 6 cyfr w geometrii, wynik z trzema. Rysunek w skali jest sprawdzeniem |
| **Linia ugięcia**, Poznań [Z12/1][z121], Wrocław [przykład 2][pwe2] | Poznań: jedno równanie z nawiasami, C i D z dwóch podpór wyznacznikami. Wrocław: belka wtórna, parabola rozłożona na trzy figury | w dodatnie w dół, kąt w 10⁻³ rad | Poznań: cztery wykresy pod belką na wspólnej osi: T, M, φ, w. Wrocław: belka wtórna z wypadkowymi figur | mm z dwoma miejscami. Zero w na podporach, ekstremum tam, gdzie φ = 0 |
| **Rama i kratownica**, Szczecin [ramy][zutr], Poznań [Z4/1][z41] | Reakcje z różnych równań, siły na końcach prętów, ekstremum osobno. W kratownicy węzły po kolei, potem Ritter | Linia przerywana to spód pręta. Pręt zaczyna się jako rozciągany | Osobno N, T i M na całej ramie. Każdy węzeł wycięty z siłami. Na końcu kratownica z siłami przy prętach | Suma momentów w innym punkcie. W kratownicy ostatni węzeł i zgodność z Ritterem |

### 7.3. Czym różni się obraz w Strzemieniu

Porównanie z ekranem Wykresy, Przekrój i Obliczenia `[sprawdzone]`, propozycje `[wniosek]`.

| Co widzi student w rozwiązaniu | Co widzi w Strzemieniu | Co zmienić | Praca |
|---|---|---|---|
| Kolejność od góry: N, siła poprzeczna, moment, kąt obrotu, ugięcie | Moment, siła poprzeczna, ugięcie. Kąta nie ma | Kolejność jak na zajęciach w wydruku, wykres kąta obrotu | mała |
| Wartość przy każdym punkcie charakterystycznym, także z obu stron skoku | Podpisane są tylko ekstrema, reszta w tabeli | Tryb „podpisz wszystkie” | mała |
| Linie pionowe od belki przez wszystkie wykresy i wymiary do miejsc zerowych i ekstremów | Siatka z osią liczbową | Łańcuch wymiarów pod wykresem, siatka do wyłączenia | mała |
| Wykres zakreskowany, znak plus albo minus w kółku | Jednolite wypełnienie, znak przy liczbie na osi | Kreskowanie i znak w kółku, tylko w wydruku | mała |
| Przekrój powtórzony na każdym etapie, z wymiarami do osi | Jeden rysunek i kroki liczbowe obok | Miniatura przekroju przy kroku, z tym, co w nim liczymy | średnia |
| Odcięta część przekroju zakreskowana przy S | Samo S w środku ciężkości | Suwak wysokości: część odcięta się podświetla, obok S, b i τ | mała |
| Tensor 3 × 3 i dwie kostki: prosta z σ i τ, obrócona z naprężeniami głównymi | Jedna kostka, obrócona o kąt główny, i koło Mohra | Druga kostka i tensor pod przyciskiem | mała |
| Równania ze słowami: skąd wzór i co wyszło | Wzór, podstawienie, wynik, krótki opis | Bez zmian, to już ten układ | – |
| Sprawdzenie innym wzorem na końcu | Równowaga tak, niezmienniki nie | Niezmienniki przy osiach głównych i naprężeniach głównych | mała |

**Najwięcej da** `[wniosek]` wydruk „jak w projekcie”: te same rysunki w tej samej kolejności, z literami i osiami wybranej uczelni. Ekran może zostać taki, jaki jest.

## 8. Luki w badaniu

- **Strony pracowników w Poznaniu.** Sprawdziłem 18 adresów `imie.nazwisko.pracownik.put.poznan.pl`, głównie osób z Zakładu Wytrzymałości Materiałów i prowadzących Podstawy mechaniki. Działa tylko strona M. Kuczmy. Dawne strony pod `ikb.poznan.pl` zniknęły, a domenę ma dziś inny serwis. Zostało archiwum sieci, a ono ogranicza liczbę zapytań, więc pobrałem tylko potrzebne pliki.
- **Rozwiązania z Poznania są z 2007 roku.** Metody pasują do dzisiejszych tematów, ale litery mogły się zmienić: w tematach jest dziś V, w kursie T. Nowsze wzorce są w [podręczniku tych samych autorów][podr], którego nie mam.
- **Tematy z Podstaw mechaniki** są ze studiów niestacjonarnych. Karta studiów stacjonarnych wymienia te same cztery zagadnienia w innej kolejności.
- **Poznań, kolokwia i egzaminy** z wytrzymałości nie są publiczne. Zadania egzaminacyjne mam z Wrocławia ([WM I][pweg1], [WM II][pweg2]) i zagadnienia z Gdańska.
- **Warszawa, Łódź, Gliwice, Częstochowa i Lublin** widziałem tylko w wynikach wyszukiwania. Karty z Łodzi i Warszawy otwierają się bez treści, USOS w Gliwicach i Częstochowie zapętla przekierowanie, serwer Lublina broni się przed automatami, więc go nie otwierałem, choć ma wzory projektów. Serwer `wm.wil.pk.edu.pl` w Krakowie zwracał błąd 500.
- **Opole, Bydgoszcz, UWM.** Nie znalazłem otwartych tematów z wytrzymałości materiałów. Z serwisów, które handlują pracami studentów, nie korzystałem.
- **Koszalin, Zielona Góra i Uniwersytet Przyrodniczy we Wrocławiu** mają otwarte materiały o belkach i kratownicach, ale nie potwierdziłem, że są dla budownictwa. Nie ma ich w liczbie 9 uczelni.
- **Liczba 40 zadań** to trzy uczelnie, które publikują treść. Pozostałe sześć znam z kart, więc wiem, czego uczą, a nie, co dokładnie się oddaje.
- **Kraków:** materiały są na stronie jednego prowadzącego, bez daty. Nie wiem, czy obowiązują w tym roku.
- Rysunki przekrojów liczyłem wzrokiem z tematów, a ekran programu sprawdziłem na komputerze, nie na telefonie.

[pm]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/1/Podstawy%20mechaniki%20(PM).pdf
[zwm]: https://zwm.put.poznan.pl/
[wm1]: https://put.poznan.pl/cards/2026_2027/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/2/Wytrzyma%C5%82o%C5%9B%C4%87%20materia%C5%82%C3%B3w%20(WM1).pdf
[wm2]: https://put.poznan.pl/cards/2026_2027/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/3/Wytrzyma%C5%82o%C5%9B%C4%87%20materia%C5%82%C3%B3w%20(WM2).pdf
[wm19]: https://put.poznan.pl/cards/2019_2020/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/2/Wytrzyma%C5%82o%C5%9B%C4%87%20materia%C5%82%C3%B3w.pdf
[wm22]: https://put.poznan.pl/cards/2022_2023/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/2/Wytrzyma%C5%82o%C5%9B%C4%87%20materia%C5%82%C3%B3w.pdf
[pp1]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_01.pdf
[pp2]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_02.pdf
[pp3]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_03.pdf
[pp4]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_04.pdf
[pp5]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_05.pdf
[pp6]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_06.pdf
[pp7]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_07.pdf
[pp8]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_08.pdf
[pkpr]: http://limba.wil.pk.edu.pl/~az/projekt.php
[pkcw]: http://limba.wil.pk.edu.pl/~az/cwicz.php
[pk0]: http://limba.wil.pk.edu.pl/~az/proj/pr_0.pdf
[pk19]: http://limba.wil.pk.edu.pl/~az/proj/pr19_zg_pop.pdf
[pk20]: http://limba.wil.pk.edu.pl/~az/proj/pr20_ugiecia_C.pdf
[pk21]: http://limba.wil.pk.edu.pl/~az/proj/pr21_ugiecia_M.pdf
[pk22]: http://limba.wil.pk.edu.pl/~az/proj/pr22_hip.pdf
[pk25]: http://limba.wil.pk.edu.pl/~az/proj/pr25_n_plast.pdf
[pk26]: http://limba.wil.pk.edu.pl/~az/proj/pr26_plast.pdf
[pkcl]: http://limba.wil.pk.edu.pl/~az/cwicz/cw23-clebsch.pdf
[pkmo]: http://limba.wil.pk.edu.pl/~az/cwicz/cw24-mohr.pdf
[pkhi]: http://limba.wil.pk.edu.pl/~az/cwicz/cw28-hipotezy.pdf
[pkpl]: http://limba.wil.pk.edu.pl/~az/cwicz/cw29-nosnosc_prz.pdf
[pkpb]: http://limba.wil.pk.edu.pl/~az/cwicz/cw30-nosnosc_konstr.pdf
[pkra]: http://limba.wil.pk.edu.pl/~az/cwicz/cw10-ramy.pdf
[pksk]: http://limba.wil.pk.edu.pl/~az/zad/skrec_p_niekolo.pdf
[pklab]: http://limba.wil.pk.edu.pl/~az/lab/T_mech_ug_spr.pdf
[pmt]: https://mieczyslaw.kuczma.pracownik.put.poznan.pl/mo_cw1-4.pdf
[podr]: https://www.wydawnictwo.put.poznan.pl/books/isbn_978-83-7775-655-3
[z41]: https://web.archive.org/web/20071216112607/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_04/rozdzial_04_zadanie_01.pdf
[z64]: https://web.archive.org/web/20071216090403/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_06/rozdzial_06_zadanie_04.pdf
[z73]: https://web.archive.org/web/20071216115312/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_07/rozdzial_07_zadanie_03.pdf
[z811]: https://web.archive.org/web/20071216113521/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_08/rozdzial_08_zadanie_11.pdf
[z92]: https://web.archive.org/web/20071216115138/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_09/rozdzial_09_zadanie_02.pdf
[z103]: https://web.archive.org/web/20071216115645/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_10/rozdzial_10_zadanie_03.pdf
[z108]: https://web.archive.org/web/20071216091043/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_10/rozdzial_10_zadanie_08.pdf
[z112]: https://web.archive.org/web/20070710054319/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_11/rozdzial_11_zadanie_02.pdf
[z121]: https://web.archive.org/web/20071216112741/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_12/rozdzial_12_zadanie_01.pdf
[z133]: https://web.archive.org/web/20071216090944/http://www.ikb.poznan.pl/janusz.debinski/kurs/rozdzial_13/rozdzial_13_zadanie_03.pdf
[zutr]: https://weber.zut.edu.pl/fileadmin/wytrzymalosc/Wykresy_sil_wewnetrznych_w_ramach_statycznie_wyznaczalnych.pdf
[pw3d]: https://wbliw.pwr.edu.pl/d/kGBUXFA1dbQ1tCUNrREFCEUJQSWoqHwIMHWdNExIOCihBDUlnRkk9aDxUVmJbVh1BWFBJajwBT05LNT5YAlVAfFcCBw/w01-mechanika_budowli_osb_1.pdf
[pwrmo]: https://wbliw.pwr.edu.pl/d/cGBUKOTtQKxVvEkdtSk8TDxZIUTggT0FAGRoIVURNWHxXAlhnRkokXiVvBChKWQBPFgEYITwyHUBTdE0TFRwTPTxUWHFVFW1aClkQelJSAVMFR19qPx8bQFNnB0MJGQ5vTxUOMhRcbQ1mTQ/wiczenie_projektowe_z_mechaniki_ogolnej_5.pdf
[pwt]: https://www.zwm.pwr.edu.pl/wmpr_2026-27/wmpr.htm
[pwt1]: https://www.zwm.pwr.edu.pl/wmpr_2026-27/temat1.pdf
[pwt2]: https://www.zwm.pwr.edu.pl/wmpr_2026-27/temat2.pdf
[pwex]: https://www.zwm.pwr.edu.pl/wmpr_examples/wmpr_example.htm
[pwe1]: https://www.zwm.pwr.edu.pl/wmpr_examples/examples/ex1.pdf
[pwe2]: https://www.zwm.pwr.edu.pl/wmpr_examples/examples/ex2.pdf
[pwe3]: https://www.zwm.pwr.edu.pl/wmpr_examples/examples/ex3.pdf
[pwe4]: https://www.zwm.pwr.edu.pl/wmpr_examples/examples/ex4.pdf
[pwe6]: https://www.zwm.pwr.edu.pl/wmpr_examples/examples/ex6.pdf
[pweg1]: https://www.zwm.pwr.edu.pl/pdf/wm_I/Przykladowe%20zadania%20na%20egzamin%20z%20WM%20I.pdf
[pweg2]: https://www.zwm.pwr.edu.pl/pdf/wm/WM%20II%20-%20zadania%20egzaminacyjne.pdf
[pw11]: https://wbliw.pwr.edu.pl/fcp/BGBUKOQtTKlQhbx08SlkTUAFQX2o8DAoHNiwFE1wZDyEPG1gnBVcoFW8SBDRKTxMKRy0SODwBBAEIMQheCFVAORFCHzY/_users/code_6DlYIPwUXK0IxVR99XFNBFEZcFiw5Qx0O/studia_stacjonarne/plany/2011/opisy_kursow_i__st_stac.pdf
[pwlab]: https://k11-wbliw.pwr.edu.pl/dydaktyka/laboratorium-wytrzymalosci-materialow
[pgk]: http://web-api.pg.gda.pl/public/file/ects/subject/270826/pl
[pg14]: https://pg.edu.pl/documents/3475966/102972642/WM14_20201102.pdf
[pgr]: https://pbc.gda.pl/Content/96871/1082_Chroscielewski_PBC.pdf
[pgzb]: https://press.pg.edu.pl/uploads/book_summary/Skowronek%20i%20in_Zbior%20zadan_content-61cb18f621612.pdf
[prz]: https://krk.prz.edu.pl/karta.pl?C=&format=html&mk=78
[sggw]: https://bip.sggw.edu.pl/attachments/10661/download
[zut]: https://prk.zut.edu.pl/pl/2021-2022/wydzial-budownictwa-i-inzynierii-srodowiska/budownictwo-N1/sylabus-213811-wytrzymalosc-materialow-2.html
[zutk]: https://weber.zut.edu.pl/fileadmin/Mechanika_Ogolna/Kratownice.pdf
[pb]: https://wb.pb.edu.pl/wp-content/uploads/2025/10/semestr-III.pdf
[kielce]: https://wbia.tu.kielce.pl/wp-content/uploads/2024/07/202-Mechanika-teoretyczna.pdf
[lodz]: https://programy.p.lodz.pl/przedmiot.jsp?idPrzedmiotu=149056&j=0&l=pl&s=3&w=budownictwo
[del]: https://icozct.tudelft.nl/TUD_CT/CT3109/collegestof/inhomogene_doorsneden/files/Dictaat-UK-v12.pdf
[eth]: https://ethz.ch/content/dam/ethz/special-interest/baug/ibk/concrete-and-bridge-design-dam/lehre/masterstudium/Baustatik/Uebungen/BSIII_HU%2004_Aufgabenstellung.pdf
