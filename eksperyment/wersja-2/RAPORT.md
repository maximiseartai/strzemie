# Szybki algorytm, wersja 2: raport

Liczby w ramkach `tabela` wpisuje `node eksperyment/wersja-2/raport.ts`, a test pilnuje, żeby się zgadzały. Plan powstał przed pierwszą zmianą: [PLAN.md](PLAN.md).

## W skrócie

<!-- tabela:skrot -->

1. **Algorytm zgadza się z silnikiem.** W nośnościach i rysie najgorsza belka różni się o 0,05%, w ugięciu średnio o 0,09%, a najgorzej o 1,9%. Na tych samych belkach wersja 1 zawyżyła skręcanie nawet o 87% i nie zauważała rys.
2. **Jest wolniejszy od wersji 1, ale 5 000 razy szybszy od silnika.** Liczy wszystkie pięć wielkości w 0,3 µs.
3. **Służy do szukania belki.** W 0,26 s liczy 782 862 wariantów i oddaje najlepsze. Silnik potwierdził pierwszą belkę z listy w 60 z 60 zadań. Wyszła średnio o 7% tańsza niż z „Zaproponuj zmiany” i o 13% tańsza niż narysowana na oko.
4. **To nie jest odkrycie AI.** Prawie wszystkie wzory są z normy. Nowe jest to, jak są poskładane, żeby niczego nie trzeba było szukać kolejnymi przybliżeniami.

<!-- koniec -->

## Do czego to jest

Silnik odpowiada na pytanie: „czy ta belka wytrzyma?”. Liczy dokładnie, z rysunkami i śladem obliczeń, około 1,5 ms na belkę.
Szybki algorytm odpowiada na inne: „jaka belka będzie najlepsza?”. Na to trzeba sprawdzić setki tysięcy belek, a silnikowi zajęłoby to prawie pół godziny.

1. Podajesz rozpiętość, obciążenie i ograniczenia.
2. Szybki algorytm sprawdza wszystkie kombinacje betonu, szerokości, wysokości, prętów i strzemion, a złe odrzuca.
3. Resztę układa według kosztu, masy stali i wysokości.
4. Najlepsze sprawdza silnik. Dopiero jego wynik się liczy.

Algorytm należy więc do aplikacji, ale jest osobnym, krótkim plikiem: `pakiety/uproszczony/src/szybki.ts`.

### Ile wariantów na sekundę

<!-- tabela:szybkosc -->

| Co | Wariantów na sekundę, jeden wątek |
| --- | ---: |
| szybki algorytm, policzone w całości | 3 169 638 |
| szybki algorytm razem z odrzuconymi od razu, bo pręty się nie mieszczą albo jest ich za mało | 33 767 445 |
| silnik, cała belka | 553 |

<!-- koniec -->

<!-- tabela:przeglad -->

Średnio na jedno zadanie: 7 620 480 wariantów przejrzanych, 782 862 policzonych, 721 885 dobrych, 0,26 s w jednym wątku. Silnik liczyłby te same warianty około 24 minut.

<!-- koniec -->

### Czy silnik potwierdza wybór

60 losowych zadań: belka od 4 do 9 m, stałe od 5 do 30 kN/m, zmienne od 3 do 25 kN/m.

<!-- tabela:potwierdzenia -->

| Lista | Pierwsza belka potwierdzona | Z pierwszych dziesięciu |
| --- | ---: | ---: |
| najtańsze | 60 z 60 zadań | 600 z 600 belek |
| najlżejsze | 60 z 60 zadań | 600 z 600 belek |
| najniższe | 60 z 60 zadań | 599 z 600 belek |

<!-- koniec -->

Za pierwszym podejściem było gorzej: na innych 60 zadaniach silnik potwierdził najtańszą belkę w 55, a najlżejszą w 41. Przegląd nie znał docisku nad podporą, prętów bocznych w belkach od 1 m i rysy, którą otworzyło pełne obciążenie. Po dołożeniu tych warunków pomiar powtórzono na nowych zadaniach i to on jest w tabeli.

### O ile taniej

<!-- tabela:taniej -->

| Punkt odniesienia | Zadań | O ile taniej | O ile taniej, gdy belka nie może być wyższa |
| --- | ---: | ---: | ---: |
| belka na oko, gdy silnik ją przepuszcza | 37 | 13% (od 1% do 31%) | 13% (od 1% do 31%) |
| „Zaproponuj zmiany”, gdy belka na oko nie wystarcza | 14 | 7% (od 2% do 14%) | 7% (od 2% do 14%) |

<!-- koniec -->

Belka na oko to h = L/12, b = h/2, beton C30/37, pręty φ20 z M/(0,9·d·f_yd), górą 2φ12, strzemiona φ8 co 200 mm. „Zaproponuj zmiany” poprawia belkę, którą dostało, i nie szuka najtańszej, więc przegrywa z definicji. Za to zna każdy kształt i układ, a przegląd tylko prostokąt podparty na końcach.

<!-- tabela:ceny -->

Ceny są przykładowe, nie z cennika: beton od 430 zł/m³ (C25/30) do 475 zł/m³ (C35/45), stal 6 zł/kg, deskowanie 90 zł/m². Przy innych cenach zysk wobec obu punktów odniesienia razem to: stal dwa razy droższa: 13% (od 3% do 29%); deskowanie dwa razy tańsze: 13% (od 0% do 33%). W 9 z 60 zadań belka na oko nie wystarczała, a „Zaproponuj zmiany” nie znalazło propozycji, która naprawia wszystko. Tych zadań nie ma w tabeli.

<!-- koniec -->

### Co jeszcze daje

- **Wzory na kartce i w arkuszu.** [KARTKA.md](KARTKA.md) prowadzi przez belkę krok po kroku z liczbami. [arkusz.xlsx](arkusz.xlsx) ma te same wzory jako formuły Excela. Excel policzył je tak samo jak kod, także po zmianie betonu i prętów.
- **Druga opinia.** `drugaOpinia(projekt)` porównuje silnik z algorytmem dla belki na ekranie. Łapie pomyłkę w jednym z programów, ale nie wspólne złe rozumienie normy, bo ta sama AI czytała silnik, gdy pisała algorytm. Już przy pierwszym uruchomieniu pokazała, że zapomnieliśmy sprawdzić gatunek stali.

## Wynik testu

<!-- tabela:wynik -->

Test: 3300 nowych belek, ziarno 3469387482 ze skrótu `cecaa6da3f02fca689265be7e360a0dfeb6ea17469c478bc2d7ee7285a41499c`. Wersja 2 spełniła 30 z 30 warunków zapisanych w planie. Największa pomyłka w ugięciu to 0,37 mm.

<!-- koniec -->

Wszystko w procentach. „Niebezpieczna” to nośność za duża albo rysa i ugięcie za małe. „Brak” znaczy mniej niż 0,05%. „Trudne” to belki, w których beton miażdży się, zanim stal popłynie. „Książka” to najlepszy prosty wzór wybrany w planie pierwszego etapu, wersja 1 to kod A.

<!-- tabela:glowna -->

| Wielkość | Belki | Średni błąd: książka | wersja 1 | wersja 2 | Najgorsza niebezpieczna: książka | wersja 1 | wersja 2 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Zginanie | w zakresie | 1,5 | 1,4 | **< 0,01** | 0,9 | 21,6 | **brak** |
| Zginanie | poza zakresem | 0,38 | 0,38 | **< 0,01** | 0,5 | 0,5 | **brak** |
| Zginanie | trudne | 14,6 | 7,4 | **< 0,01** | 0,1 | 21,7 | **brak** |
| Ścinanie | w zakresie | 3,2 | 0,03 | **< 0,01** | brak | brak | **brak** |
| Ścinanie | poza zakresem | 1,3 | < 0,01 | **< 0,01** | brak | brak | **brak** |
| Ścinanie | trudne | 5,6 | 0,46 | **< 0,01** | brak | brak | **brak** |
| Skręcanie | w zakresie | 30,4 | 10,6 | **< 0,01** | brak | 87,4 | **brak** |
| Skręcanie | poza zakresem | 47,9 | 40,1 | **< 0,01** | brak | brak | **brak** |
| Skręcanie | trudne | 29,0 | 3,1 | **< 0,01** | brak | 63,6 | **brak** |
| Rysa | w zakresie | 22,2 | 2,2 | **< 0,01** | 70,8 | 100,0 | **brak** |
| Rysa | poza zakresem | 30,6 | 3,5 | **< 0,01** | 80,0 | 100,0 | **brak** |
| Rysa | trudne | 36,8 | 14,3 | **< 0,01** | 67,5 | 55,3 | **brak** |
| Ugięcie | w zakresie | 23,1 | 8,8 | **0,07** | 32,7 | 35,9 | **1,6** |
| Ugięcie | poza zakresem | 16,8 | 7,6 | **0,09** | 27,0 | 37,9 | **1,1** |
| Ugięcie | trudne | 27,0 | 1,8 | **< 0,01** | 39,9 | 7,0 | **brak** |

<!-- koniec -->

Błąd, którego nie przekracza 19 z 20 belek:

<!-- tabela:p95 -->

| Wielkość | Belki | Książka | Wersja 1 | Wersja 2 |
| --- | --- | ---: | ---: | ---: |
| Zginanie | w zakresie | 6,5 | 6,2 | 0,02 |
| Zginanie | poza zakresem | 1,6 | 1,6 | 0,01 |
| Zginanie | trudne | 36,1 | 19,4 | < 0,01 |
| Ścinanie | w zakresie | 19,6 | < 0,01 | < 0,01 |
| Ścinanie | poza zakresem | 12,3 | < 0,01 | < 0,01 |
| Ścinanie | trudne | 20,0 | < 0,01 | < 0,01 |
| Skręcanie | w zakresie | 65,8 | 47,8 | < 0,01 |
| Skręcanie | poza zakresem | 78,6 | 76,1 | < 0,01 |
| Skręcanie | trudne | 50,0 | 22,9 | < 0,01 |
| Rysa | w zakresie | 36,4 | 3,0 | < 0,01 |
| Rysa | poza zakresem | 67,0 | 2,7 | < 0,01 |
| Rysa | trudne | 64,1 | 50,9 | < 0,01 |
| Ugięcie | w zakresie | 67,7 | 27,7 | 0,31 |
| Ugięcie | poza zakresem | 45,6 | 21,4 | 0,40 |
| Ugięcie | trudne | 33,7 | 4,2 | 0,01 |

<!-- koniec -->

### Skąd reszta różnicy w ugięciu

Z siatki silnika. Silnik dzieli belkę na 160 odcinków, a wzór jest dokładną całką. Oto pięć belek z testu, w których różnica jest największa. Gdy podać silnikowi to samo obciążenie w 960 kawałkach, dostaje gęstszą siatkę i zbliża się do wzoru.

<!-- tabela:siatka -->

| Belka z testu | Silnik, 160 odcinków | Ten sam silnik, gęstsza siatka | Wzór |
| --- | ---: | ---: | ---: |
| T-001527 | 5,646 mm | 5,752 mm | 5,753 mm |
| T-000670 | 5,301 mm | 5,383 mm | 5,394 mm |
| T-001403 | 5,961 mm | 5,877 mm | 5,867 mm |
| T-001408 | 16,327 mm | 16,573 mm | 16,585 mm |
| T-001010 | 16,744 mm | 16,970 mm | 16,989 mm |

<!-- koniec -->

### Belki przy progu zarysowania

<!-- tabela:prog -->

W teście 35 z 3300 belek miało moment w odległości do 1% od rysującego. Algorytm źle rozpoznał rysę w 0 belkach.

<!-- koniec -->

Obawa z planu się nie sprawdziła: moment rysujący też jest wzorem zamkniętym, więc nie ma się co mylić.

### Dzisiejszy silnik

Pierwszy etap zakładał, że beton pełza proporcjonalnie do naprężenia, i tak liczy tabela wyżej. Dzisiejszy silnik wie, że mocno ściśnięty beton pełza szybciej (3.7). Algorytm też to umie i tak liczy domyślnie. To jedyne miejsce z przybliżonym kształtem.

<!-- tabela:dzisiejszy -->

| Belki | Szybsze pełzanie w | Średni błąd ugięcia | Najgorsza niebezpieczna |
| --- | ---: | ---: | ---: |
| w zakresie | 605 z 2000 | 0,09 | 1,7 |
| poza zakresem | 136 z 1000 | 0,09 | 1,1 |
| trudne | 300 z 300 | 0,36 | 2,0 |
| przekrój teowy | 29 z 500 | 0,08 | 2,1 |
| dwie warstwy prętów | 256 z 500 | 0,11 | 1,8 |
| wspornik | 146 z 500 | 0,23 | 2,5 |
| dużo szerszy zakres | 154 z 500 | 0,17 | 3,8 |

<!-- koniec -->

## Rozszerzenia

Po 500 nowych belek na każde, w tym samym jedynym teście.

<!-- tabela:rozszerzenia -->

| Belki | Wielkość | Średni błąd | p95 | Najgorsza niebezpieczna | Cel |
| --- | --- | ---: | ---: | ---: | ---: |
| przekrój teowy | Zginanie | < 0,01 | < 0,01 | brak | spełniony |
| przekrój teowy | Ścinanie | < 0,01 | < 0,01 | brak | spełniony |
| przekrój teowy | Skręcanie | < 0,01 | < 0,01 | brak | spełniony |
| przekrój teowy | Rysa | < 0,01 | < 0,01 | brak | spełniony |
| przekrój teowy | Ugięcie | 0,08 | 0,40 | 2,1 | spełniony |
| dwie warstwy prętów | Zginanie | < 0,01 | 0,02 | 0,1 | spełniony |
| dwie warstwy prętów | Ścinanie | < 0,01 | < 0,01 | brak | spełniony |
| dwie warstwy prętów | Skręcanie | < 0,01 | < 0,01 | brak | spełniony |
| dwie warstwy prętów | Rysa | < 0,01 | < 0,01 | brak | spełniony |
| dwie warstwy prętów | Ugięcie | 0,05 | 0,22 | 0,8 | spełniony |
| wspornik | Zginanie | < 0,01 | 0,02 | 0,1 | spełniony |
| wspornik | Ścinanie | < 0,01 | < 0,01 | brak | spełniony |
| wspornik | Skręcanie | < 0,01 | < 0,01 | brak | spełniony |
| wspornik | Rysa | < 0,01 | < 0,01 | brak | spełniony |
| wspornik | Ugięcie | 0,13 | 0,54 | 2,5 | spełniony |
| utwierdzona na obu końcach | Zginanie | < 0,01 | 0,02 | brak | spełniony |
| utwierdzona na obu końcach | Ścinanie | < 0,01 | < 0,01 | brak | spełniony |
| utwierdzona na obu końcach | Skręcanie | < 0,01 | < 0,01 | brak | spełniony |
| utwierdzona na obu końcach | Rysa | < 0,01 | < 0,01 | brak | spełniony |
| dużo szerszy zakres | Zginanie | < 0,01 | 0,01 | 0,4 | spełniony |
| dużo szerszy zakres | Ścinanie | < 0,01 | < 0,01 | brak | spełniony |
| dużo szerszy zakres | Skręcanie | < 0,01 | < 0,01 | brak | spełniony |
| dużo szerszy zakres | Rysa | < 0,01 | < 0,01 | brak | spełniony |
| dużo szerszy zakres | Ugięcie | 0,06 | 0,28 | 2,0 | spełniony |

<!-- koniec -->

- Dla belki utwierdzonej algorytm **nie podaje ugięcia**. Rysy i skurcz przesuwają w niej momenty z podpór do przęsła, a silnik szuka ich rozkładu kolejnymi przybliżeniami. Jedno równanie zamiast nich myliło się średnio o 7%, a najgorzej o 65%, więc je cofnięto.
- Półka działa tylko w belce podpartej na końcach, druga warstwa tylko na dole takiej belki.
- `pozaZakresemSzybkiego(belka)` mówi, czym belka wychodzi poza to, co zmierzono. Beton powyżej C50/60 zawsze wychodzi, bo norma zmienia dla niego wykres naprężeń.

## Szybkość i prostota

<!-- tabela:czas -->

| Co | Czas na belkę | Działań w kodzie | Stałych |
| --- | ---: | ---: | ---: |
| wersja 1 (kod A) | 36 ns | 117 | 25 |
| **wersja 2, wszystkie pięć wielkości** | **306 ns** | 549 | 90 |
| wersja 2 z gotowym betonem | 271 ns |  |  |
| wersja 2 z pełzaniem jak w dzisiejszym silniku | 373 ns |  |  |
| silnik, same trzy nośności | 1,5 µs |  |  |
| silnik, cała belka | 1,6 ms |  |  |

<!-- koniec -->

Czas mierzono w jednym wątku na komputerze, na którym działały też inne programy, więc od pomiaru do pomiaru zmienia się o kilkadziesiąt procent. Cel, czyli mniej niż 1 µs, jest spełniony z zapasem.
Kod jest kilka razy dłuższy od kodu A. Za to każdy wzór ma punkt normy albo zdanie, skąd się wziął, i nie ma w nim ani jednej stałej dopasowanej do danych.

## Jak powstał

<!-- tabela:proby -->

Prób było 28, nie licząc kodu startowego: 21 zostało, 7 cofnięto.

| Nr | Zmiana | Ocena po | Niespełnione warunki | Werdykt |
| --- | --- | ---: | ---: | ---: |
| 0 | Kod startowy: kod A przepisany na czytelne nazwy | 6,840 | 21 | zostaje |
| 1 | Zginanie: beton miażdży się, zanim stal popłynie | 6,656 | 19 | zostaje |
| 2 | Zginanie: pręty górne, jeden wzór kwadratowy z min i max zamiast czterech przypadków | 6,238 | 17 | zostaje |
| 3 | Ścinanie: sam beton, gdy przenosi więcej niż strzemiona | 6,227 | 17 | wraca |
| 4 | Skręcanie: zmiażdżenie betonu i kąt, który zrównuje strzemiona z betonem albo z prętami | 5,295 | 15 | zostaje |
| 5 | Skręcanie: beton bez rys, gdy niesie więcej niż kratownica | 3,518 | 12 | zostaje |
| 6 | Rysa: moment rysujący z prętami, 7.4.3(3), zamiast stałej dopasowanej do danych | 2,150 | 11 | zostaje |
| 7 | Pełzanie z załącznika B zamiast potęgi dopasowanej do 240 belek | 2,129 | 10 | zostaje |
| 8 | Przekrój przez rysę: osobno pręty ściskane, naprężenie i krzywizna z I_II zamiast z ramienia d − x/3 | 2,092 | 9 | zostaje |
| 9 | Rysa: trzy drogi z 7.3.4 (gęste pręty, rzadkie pręty, pręty głębiej niż pas współpracujący) | 0,861 | 6 | zostaje |
| 10 | Ugięcie: przekrój cały z prętami i pełzaniem zamiast samego betonu | 1,193 | 6 | wraca |
| 11 | Ugięcie: skurcz z normy w obu fazach | 1,417 | 4 | wraca |
| 12 | Ugięcie: przekrój cały z prętami i skurcz z normy naraz | 0,645 | 2 | zostaje |
| 13 | Ugięcie: całka po zarysowanej części belki policzona na kartce, bez całkowania w programie | 0,038 | 0 | zostaje |
| 14 | Ścinanie: sam beton, powtórzona próba 3 | 0,028 | 0 | zostaje |
| 15 | Zginanie: pręty górne rozciągane, gdy oś obojętna leży nad nimi | 0,023 | 0 | zostaje |
| 16 | Uproszczenie: bez przypadku, w którym pręty górne płyną przy rozciąganiu | 0,174 | 1 | wraca |
| 17 | Uproszczenie: oś obojętna przekroju zarysowanego z jednego równania | 0,023 | 0 | zostaje |
| 18 | Uproszczenie: jedna funkcja przekroju bez rys dla chwili pęknięcia i dla lat | 0,023 | 0 | zostaje |
| 19 | Uproszczenie: całka od skurczu jako 1,2 całki od momentu | 0,060 | 0 | wraca |
| 20 | Podział na krótkie funkcje: beton, zginanie, ścinanie, skręcanie, fazy, rysa, ugięcie | 0,023 | 0 | zostaje |
| 21 | teowy: półka jako druga siła w równaniu na oś obojętną, szerokość współpracująca z (5.7a) | 0,031 | 0 z 10 | zostaje |
| 22 | dwie_warstwy: druga warstwa, która może jeszcze nie płynąć, gdy pierwsza płynie | 0,017 | 0 z 10 | zostaje |
| 23 | wspornik: pręty zamieniają się rolami, własna całka ugięcia | 0,214 | 1 z 10 | zostaje |
| 24 | utwierdzona: ugięcie z jednego równania na rozdział momentów, z rysami według momentów sprężystych | 2,038 | 2 z 10 | wraca |
| 25 | utwierdzona: nośności i rysa przy podporze i w przęśle, bez ugięcia | 0,002 | 0 z 8 | zostaje |
| 26 | Pełzanie nieliniowe (3.7), opcja dla zgodności z dzisiejszym silnikiem | 0,023 | 0 | zostaje |
| 27 | Ugięcie bliskie zera: drugie miejsce sprawdzenia, bo skurcz podnosi belkę, a obciążenie ją opuszcza | 0,023 | 0 | zostaje |
| 28 | Szybkość: pierwiastki, które nie mogą zdecydować, pomijane | 0,023 | 0 | wraca |

<!-- koniec -->

Ocena 1 znaczy „przeciętnie na granicy celu”, a mniej znaczy lepiej. W rozszerzeniach dotyczy tylko ich belek. Pełny dziennik z uwagami: [dziennik.tsv](dziennik.tsv).

Trzy rzeczy, których nauczyły próby:

- **Dwie poprawki mogą szkodzić osobno i pomagać razem.** Przekrój z prętami (10) i skurcz (11) osobno pogorszyły ugięcie, bo stary kod miał dwa błędy, które się znosiły.
- **Uproszczenie bywa niebezpieczne.** Usunięcie jednego pierwiastka (16) oszczędziło 3 działania i zawyżyło jedną belkę o 23%.
- **Wyjaśnienie też trzeba sprawdzić.** Przy próbie 23 zapisaliśmy, że różnica na wsporniku to wina siatki silnika. Gęstsza siatka to obaliła. Prawdziwa przyczyna: gdy skurcz podnosi belkę prawie tak, jak obciążenie ją opuszcza, największe ugięcie nie jest na końcu. Dziennik poprawiono, a próba 27 dodała drugie miejsce sprawdzenia.

## Co zrobiła AI, co jest z normy, co jest nowe

**Kod w całości napisał model językowy** (`claude-opus-5-6`), na polecenie, w jednym ciągu pracy. Widział normę zapisaną w silniku, sam silnik i każdą pomyłkę. W pierwszym etapie model nie widział niczego i nie mógł niczego uruchomić. **Tych dwóch wyników nie wolno porównywać jako „lepszy i gorszy model”.** Pierwszy mierzy, co model pamięta. Drugi pokazuje, co da się zrobić z narzędziami.

**Wprost z normy:** materiały, ścinanie, skręcanie, rozstaw i szerokość rys, pełzanie, skurcz, moment rysujący, sztywność przekroju, współczynnik ζ, szerokość współpracująca półki, warunki konstrukcyjne w przeglądzie.

**Wyprowadzone tutaj, nie ma tego w normie:**

- **Zginanie bez szukania osi obojętnej.** Norma każe znaleźć oś, przy której siły się równoważą, i zwykle robi się to kolejnymi przybliżeniami. Suma sił rośnie z położeniem osi, więc każdy przypadek (stal płynie albo nie) daje równanie kwadratowe, a prawdziwy pierwiastek wybierają same `min` i `max`.
- **Ugięcie bez sumowania po długości.** Całkę ze współczynnikiem ζ dla obciążenia równomiernego policzono raz, na kartce. Zostały dwa logarytmy.
- **Przegląd wszystkich wariantów** z potwierdzeniem silnikiem.

Nie sprawdziliśmy, czy ktoś opublikował te dwa wyprowadzenia wcześniej. W pracy trzeba to napisać albo poszukać.

## Czego ten wynik nie mówi

- Wzorcem jest silnik, a nie prawdziwa belka. Rozrzut samej normy wobec badań to 19% przy zginaniu i 24% przy ścinaniu ([raport 07](../../research/07-algorytm-uproszczony.md), praca Zhanga).
- Algorytm powtórzy też błąd silnika, jeśli taki jest.
- Belki rozwojowe i testowe losowano z tych samych zakresów. Zbiór „dużo szerszy zakres” to częściowo sprawdza, ale nie zastępuje belek od kogoś innego.
- Algorytm zakłada wilgotność 50%, obciążenie po 28 dniach, cement N, kruszywo kwarcytowe do 16 mm i stal B500.
- Moment dla rysy i ugięcia jest jeden. Gdy pełne obciążenie zarysowało belkę mocniej niż stałe, przegląd poprawia ugięcie i rysę przybliżeniem i zostawia ostatnie słowo silnikowi.

## Jak powtórzyć

| Co | Polecenie |
| --- | --- |
| liczby raportu z zapisanych wyników | `node eksperyment/wersja-2/raport.ts --sprawdz` |
| kod na belkach z testu, porównany z oceną, i skrót zamrożenia | `npx vitest run pakiety/uproszczony/testy/szybki.test.ts` |
| cały test od nowa, około 25 s | w kopii katalogu `eksperyment/wersja-2` obok oryginału usuń `wyniki/ocena.json` i uruchom `node test.ts` |
| pomiar przeglądu, około 20 s | `node eksperyment/wersja-2/po-co.ts` |
| arkusz i kartka | `node eksperyment/wersja-2/arkusz.ts` |
