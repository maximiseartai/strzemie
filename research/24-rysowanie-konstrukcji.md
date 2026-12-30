# 24. Rysowanie konstrukcji: belka, rama, kratownica i rama w trzech osiach

Stan na 30.12.2026. Pytanie, które ten raport rozstrzyga: **jak narysować układ prętów na płaszczyźnie i w przestrzeni myszą, gładzikiem i palcem, żeby było to oczywiste bez samouczka i nadal wyglądało jak Strzemię?**

Oznaczenia: `[zmierzone]` = odczytane z działającego produktu w przeglądarce. `[prototyp]` = sprawdzone na prototypie. `[udokumentowane]` = strona albo instrukcja producenta. `[z wyszukiwarki]` = widziałem tylko streszczenie. `[policzone]` = rachunek. `[decyzja]` = wybór projektowy.

## 1. Rekomendacja

Zbuduj **sposób 1, pióro**. Klikasz punkt po punkcie, a pręt idzie za kursorem. Pociągnięcie od punktu do punktu robi to samo dla jednego pręta. Liczba wpisana w trakcie jest długością. Węzłów się nie stawia, bo powstają same na końcach.

Podpora, przegub, siła i obciążenie to znaki, które stawia się na tym, co już stoi. Wymiary stoją pod rysunkiem i z boku jak na kartce. Zmiana liczby rozsuwa konstrukcję, więc słupy zostają pionowe.

Klik w pręt pokazuje jego siły, a „Otwórz jak belkę” otwiera go w dzisiejszym widoku belki, ze zbrojeniem i pękaniem. **To jest powód, żeby rysować ramę u nas, a nie w EduBeam.**

| Mediana na 20 schematach `[prototyp]` | 1. Pióro | 2. Z węzła | 3. Siatka osi |
| --- | ---: | ---: | ---: |
| Narysowane poprawnie | **20 z 20** | **20 z 20** | 17 z 20 |
| Kliknięcia i pociągnięcia | **16** | 21,5 | 20 |
| Naciśnięcia klawiszy | **12** | 13 | 15 |
| Szacowany czas | **40 s** | 51 s | 50 s |
| Rama płaska, 4 albo 5 prętów, szacowany czas | **35 s** | 48 s | 47 s |
| Najdłuższy schemat | **62 s** | 92 s | 79 s |

Mediany sposobu 3 są z 17 schematów, które narysował. Czas to model dla kogoś, kto już zna program, a nie pomiar na ludziach. Patrz część 5.

## 2. Co robią inni

### 2.1. Ustalenia, które zmieniają projekt

| Ustalenie | Kto i skąd wiem | Dla nas |
| --- | --- | --- |
| **Pociągnięcie często nie działa.** Kto naciśnie, przeciągnie i puści, zostaje z niedokończonym prętem albo z samym węzłem | EduBeam zostawia węzeł bez pręta i ostrzeżenie, FramePad i Structure Bench nie tworzą nic. Oba gesty przyjmują Truzme, MechSimulator i Excalidraw `[zmierzone]` | Oba gesty. Na dotyku pociągnięcie jest pierwszym odruchem |
| **Po kliknięciu pręt idzie dalej** | EduBeam, Structure Bench, MechSimulator, Excalidraw. Truzme ma to jako tryb, FramePad nie ma `[zmierzone]` | Ciąg, ale koniec na czymś, co stoi, go zamyka |
| **Przyciąganie mówi, do czego** | EduBeam pisze przy kursorze „Midpoint”, „Node 7”, „On element 3” `[zmierzone]` | Znak przy kursorze, a słowo tylko przy środku pręta |
| **Długość i kąt przy kursorze** | MechSimulator „2.50 m · 0°” `[zmierzone]`. Onshape i SketchUp: liczba i Enter `[udokumentowane]` ([Onshape][onl], [SketchUp][sku]) | Dymek z długością, a pierwsza cyfra otwiera pole |
| **Trzecia oś bez przełączania płaszczyzny** | SketchUp blokuje oś strzałkami, a kolor kreski mówi, którą `[udokumentowane]` ([SketchUp][sku]). SkyCiv pokazuje linie osi od węzła odniesienia ([SkyCiv][skg]) | Trzy prowadnice od początku pręta |
| **Niepołączone węzły to główna skarga** | Na forum Robota szczelina 1,5 mm albo niewidoczny brak węzła psuje cały model ([1][rf1], [2][rf2], [3][rf3]) `[z wyszukiwarki]`. W RFEM pręty, które się krzyżują, bez wspólnego węzła nie są połączone ([RFEM][rfm]) `[z wyszukiwarki]` | Koniec, który dotyka pręta, jest z nim połączony zawsze. Skrzyżowanie bez węzła ma widoczny znak |

Zdania są podzielone w jednej sprawie: **czy najpierw węzeł, czy od razu pręt**. Osobne narzędzie do węzła mają EduBeam, Structure Bench i Stabileo, a Robot i Ftool tworzą węzły same. Studenckie ramy mają 3 do 6 prętów ([22b](22b-studia-mechanika-budowli.md), część 5), więc drugie narzędzie tylko zajmuje miejsce.

### 2.2. EduBeam i Stabileo, najbliżsi sąsiedzi

Ta sama rama: trzy pręty, dwie podpory, 20 kN/m na ryglu i 10 kN w bok. Ten sam licznik kroków `[zmierzone]`:

| | Kliknięcia | Klawisze | Szacowany czas |
| --- | ---: | ---: | ---: |
| Pióro w prototypie | 8 | 7 | 20 s |
| EduBeam | 15 | 13 | 34 s |

Pręty i podpory kosztują tyle samo. Cała różnica w kliknięciach to obciążenia: w EduBeam rodzaj wybiera się z menu po przytrzymaniu przycisku, a siłę w bok wpisuje w dwóch polach. W prototypie ciągnie się ją tam, gdzie ma pchać. Przy sile w dół różnica byłaby mniejsza, bo oba programy proponują 10 kN w dół.

**W EduBeam przeszkadza** `[zmierzone]`: po pierwszym węźle na pustej kartce obraz zmienia skalę, więc drugi punkt trafia gdzie indziej. Kliknięcia co 0,15 s gubiły pręty, co 0,45 s już nie. Na ekranie stoi naraz lista warstw, tabela i pasek narzędzi. Na telefonie 24 z 27 przycisków są mniejsze niż 44 px.

**W czym EduBeam jest lepszy od nas** ([strona][eb]) `[udokumentowane]`: temperatura, osiadania podpór, obciążenie trapezowe na ramie, drgania własne, model w linku bez konta, tabela współrzędnych obok rysunku, zadania i sprawdziany dla nauczyciela, 22 języki. Mechanizm pokazuje w ruchu, tak jak my.

**W czym Stabileo jest lepsze od nas** ([przewodnik][stg]) `[udokumentowane]`: analiza kinematyczna, która znajduje mechanizm ukryty przed wzorem, klik w pręt dzieli go i wstawia przegub, obciążenie na części pręta, zaznaczanie po numerach („3, 7-10”), menu pod prawym przyciskiem, macierz sztywności krok po kroku, płyty i powłoki, import DXF, IFC i Excela.

**Co w Stabileo męczy**: edytor wymaga konta Google przed pierwszym kliknięciem `[zmierzone]`, więc samego rysowania nie sprawdziłem. Węzły i pręty to dwa narzędzia, a wynik pojawia się po „Solve” `[udokumentowane]`.

### 2.3. Duże programy

| Program | Co robi dobrze | Co męczy |
| --- | --- | --- |
| Robot | Osie konstrukcji jako cel kliknięć, kopia ramy z połączeniem prętami ([Getting Started][rob]) `[z wyszukiwarki]`. Wykres ma stałą skalę przy porównaniu przypadków ([Diagrams][robd]) `[z wyszukiwarki]` | Pręt przez okno z polami. Szczeliny między węzłami |
| RFEM | Płaszczyzna robocza ma widoczne osie i daje się przestawić na obrazie ([Work Planes][rfw]) `[udokumentowane]` | Płaszczyznę trzeba wybrać samemu przed każdą zmianą kierunku |
| Revit | Ciąg belek i belki na wszystkich osiach naraz ([Beam][rev]) `[z wyszukiwarki]` | Belka „znika”, gdy płaszczyzna jest inna niż widok `[z wyszukiwarki]` |
| Tekla | Pierwsza cyfra otwiera pole odległości ([numeric snapping][tek]) `[z wyszukiwarki]` | Trzy rodzaje współrzędnych do rozróżnienia |
| SkyCiv | Pociągnięcie między węzłami bez narzędzia, zamek długości ([sterowanie][skk], [pióro][skg]) `[udokumentowane]` | Darmowy kalkulator ma osobny formularz na węzły, pręty, podpory i siły `[zmierzone]` |
| Ftool | Dwa kliknięcia, węzeł na skrzyżowaniu powstaje sam ([Edit][fto]) `[udokumentowane]` | „Ponów” oddaje tylko ostatni krok |
| Structure Bench | X, Y, Z blokują oś ([3D][sb3]) `[zmierzone]` | Węzły w 3D wpisuje się do tabeli, dwa rzędy podpowiedzi klawiszy |
| ClearCalcs | 15 gotowych ram ([portal][clc]) `[z wyszukiwarki]` | Kształtu spoza listy nie da się narysować |
| Soldis | Pręt poziomy i pionowy samą długością ([kurs][sol]) `[z wyszukiwarki]` | Instrukcji rysowania w 3D nie znalazłem |

## 3. 20 schematów testowych

Układy pochodzą z formularzy i rozwiązań na stronach uczelni. Formularze mają puste wymiary, więc liczby są moje. Źródła są w tabeli, rysunków nie kopiuję. Wynik to kliknięcia / klawisze / szacowany czas w sekundach.

| Nr | Schemat | Pręty | Źródło | Pióro | Z węzła | Siatka |
| ---: | --- | ---: | --- | --- | --- | --- |
| 1 | Belka przegubowa z utwierdzeniem | 7 | [Gawęcki, 15][gaw] | 20 / 26 / 53 | 30 / 26 / 73 | nie |
| 2 | Belka czteroprzęsłowa, przegub, dwie sztywności | 4 | [Poznań, P2][lp2] | 13 / 19 / 40 | 20 / 11 / 51 | 19 / 15 / 50 |
| 3 | Rygiel z przegubem na ukośnym słupie | 4 | [Poznań, P1][lp1] | 13 / 12 / 33 | 15 / 22 / 44 | 14 / 19 / 39 |
| 4 | Rama z przegubem i podporą w bok | 5 | [P1][lp1] | 16 / 10 / 34 | 19 / 11 / 46 | 18 / 17 / 44 |
| 5 | Rama z łamanym ryglem i przegubem | 5 | [P1][lp1] | 12 / 18 / 35 | 19 / 24 / 51 | 19 / 22 / 51 |
| 6 | Rama schodkowa, dwie sztywności | 4 | [P2][lp2] | 13 / 14 / 36 | 15 / 15 / 43 | 16 / 15 / 45 |
| 7 | Dach dwuspadowy ze wspornikiem | 5 | [P2][lp2] | 14 / 10 / 31 | 19 / 18 / 50 | 20 / 15 / 49 |
| 8 | Ukośny słup i dwa wsporniki | 5 | [Nysa, 4-4][nys] | 16 / 17 / 42 | 22 / 24 / 59 | 21 / 21 / 57 |
| 9 | Zastrzał na sprężynie | 4 | [Poznań, mgr][lz1] | 16 / 10 / 35 | 20 / 11 / 44 | 21 / 9 / 45 |
| 10 | Rygiel na sprężynie | 4 | [mgr][lz1] | 16 / 11 / 36 | 21 / 14 / 52 | 21 / 12 / 50 |
| 11 | Rama piętrowa na boku | 4 | [mgr][lz1] | 15 / 12 / 35 | 18 / 9 / 41 | 18 / 11 / 44 |
| 12 | Zastrzał z jednostronnym przegubem | 4 | [mgr][lz1] | 18 / 12 / 42 | 22 / 10 / 51 | 22 / 10 / 51 |
| 13 | Kratownica z opadającym pasem | 13 | [P1][lp1] | 19 / 26 / 53 | 31 / 26 / 74 | 30 / 29 / 79 |
| 14 | Kratownica z samych trójkątów | 11 | [ćwiczenie][guk] | 19 / 6 / 39 | 26 / 5 / 53 | 21 / 9 / 53 |
| 15 | Kratownica z krzyżulcami K | 19 | [ćwiczenie][guk] | 28 / 6 / 56 | 40 / 12 / 80 | 27 / 18 / 74 |
| 16 | Kratownica do metody Rittera | 11 | [Gawęcki, 15][gaw] | 18 / 9 / 44 | 26 / 14 / 55 | nie |
| 17 | Łuk trójprzegubowy z 8 prętów | 8 | [Nysa, 5-1][nys] | 11 / 89 / 62 | 25 / 94 / 92 | 27 / 38 / 72 |
| 18 | Ruszt z trzech belek | 7 | [Wrocław][zuk] | 22 / 12 / 45 | 28 / 7 / 56 | nie |
| 19 | Rama przestrzenna z trzech prętów | 3 | [Wrocław, wykład 1][pwr] | 9 / 6 / 22 | 11 / 6 / 26 | 13 / 8 / 32 |
| 20 | Rama przestrzenna z krzyżem | 7 | [Poznań, spis projektów][lpr] | 20 / 10 / 42 | 23 / 8 / 47 | 20 / 12 / 47 |

„Nie” przy siatce: w 16 krzyżulec przechodzi przez dwa pola, a oba jego końce są zajęte. W 1 i 18 pręt idzie przez kilka przecięć, więc obciążenie ląduje na innej długości niż w zadaniu.

**Rachunek prototypu** `[policzone]`: na 11 schematach z podanymi reakcjami (Gawęcki, Nysa, [Politechnika Warszawska][mei] i Wrocław) wychodzą te same liczby, łuki z dokładnością do podziału na proste pręty. Rama przestrzenna daje momenty 40, 16 i 70 kNm, jak wykład. Jeden schemat liczy się 0,1 do 0,8 ms.

**Czego wymagają te zadania od modelu:**

- Obciążenie **na metr rzutu**, nie tylko na metr pręta. Bez tego łuk z zadania 17 i dach dają złe reakcje.
- Podpora z kątem i ze sprężyną, a sprężyna może też trzymać w bok (9 i 12).
- Przegub, który zwalnia jeden pręt w węźle (9 i 12).
- Dwa pręty, które **leżą na sobie** i przekazują tylko siłę pionową (18). Prototyp łączy je sztywno, więc tego jednego nie odwzorowuje.
- Obciążenie na części pręta, tak jak dziś na belce.

## 4. Trzy sposoby

Prototyp to jedna strona HTML bez serwera. Leży poza repozytorium, bo to materiał roboczy. Wszystkie sposoby mają ten sam model, rachunek, wymiary i wygląd.

| | 1. Pióro | 2. Z węzła | 3. Siatka osi |
| --- | --- | --- | --- |
| Pomysł | Łamana, jak ołówkiem na kartce | Wokół zaznaczonego węzła stoją strzałki. Klik wyciąga pręt o poprzedniej długości | Najpierw odległości osi, potem wybór odcinków |
| Skąd | Excalidraw, MechSimulator, kartka | SkyCiv i strzałki łączące w edytorach diagramów | Osie z Robota i Revita |
| Podpory i siły | Narzędzie, potem kliknięcia po kolei | Najpierw węzeł, potem znak w pasku | jak w 2 |
| Mocna strona | Każdy kształt, najmniej ruchów | Kierunek w 3D jest widoczny przed kliknięciem | Regularna rama i kratownica od razu ma dobre wymiary |
| **Najsłabszy punkt** | Kto nie wie, że ciąg trwa, kliknie obok i dostanie niechciany pręt. Punkty spoza siatki trzeba wpisywać: łuk to 89 klawiszy | Każdy pręt ukośny to celowanie w małą strzałkę, a strzałki przy brzegu okna wychodzą poza obraz. Przy podporach pasek ciągle zmienia treść | Nie wszystko da się narysować. Dwa krzyżulce jednego pola mają wspólny środek i łapie się nie ten |

**Dlaczego 1.** Wygrywa w każdej grupie schematów i nie ma zadania, którego nie narysuje. Najsłabszy punkt łagodzą trzy rzeczy: koniec na czymś, co stoi, zamyka ciąg, Esc i dwuklik kończą go zawsze, a cofnięcie zdejmuje jeden pręt.

Z siatki bierzemy zapis `6x1,2`, a łuk rysuje zaczątek. Ze sposobu 2 nie bierzemy nic, bo w 3D ten sam skutek dają prowadnice.

## 5. Jak mierzyłem

- Prawdziwa mysz i klawiatura w Chromium, 1440 × 900. Po każdym schemacie program porównał model z zadaniem: ugięcie do 1% i każdą reakcję.
- Kliknięcia i klawisze są policzone. **Czas jest szacunkiem** z modelu naciśnięć i ruchów (KLM z prawem Fittsa): klawisz 0,28 s, kliknięcie 0,2 s, zmiana ręki 0,4 s, namysł 1,35 s przed każdą nową rzeczą, ruch 0,23 + 0,166 · log₂(D/W + 1) s. Stałe są z literatury, z pamięci.
- Skrypt zna rozwiązanie i nie myli się. Osoba, która widzi program pierwszy raz, będzie wolniejsza, a o ile, powie tylko próba z ludźmi.

## 6. Dokładne wartości

### Pióro

| Rzecz | Wartość |
| --- | --- |
| Klik | zaczyna, następny dodaje pręt i prowadzi dalej. Koniec na węźle albo pręcie zamyka ciąg |
| Pociągnięcie | od 5 px, na dotyku od 10 px. Jeden pręt i koniec |
| Kończy ciąg | Esc, dwuklik, drugi klik w ten sam węzeł |
| Promień chwytania węzła | 14 px, na dotyku 26 px |
| Promień chwytania pręta | 70% promienia węzła, środek pręta przyciąga z 12 px |
| Kolejność przyciągania | węzeł, oś, skrzyżowanie, pręt, linia innego węzła (8 px), siatka |
| Krok siatki | najmniejszy z 0,1, 0,25, 0,5, 1, 2, 5 m, który ma na ekranie co najmniej 18 px, na telefonie 14 px |
| Dymek | nad końcem, 34 px wyżej, na dotyku 70 px, żeby palec go nie zasłaniał. „4 m”, „2,12 m, 45°”, „3 m, w głąb” |
| Obraz | w trakcie rysowania nie rusza się, chyba że konstrukcja wyszła za brzeg. Podjeżdża po odłożeniu pióra przyciskiem, po klawiszu stoi |
| Ugięcie | w trakcie pręta konstrukcja jest prosta, po puszczeniu się wygina. Największe to 3,5% wymiaru, a powiększenie jest z szeregu 1, 2, 5, 10. Przy ciągnięciu skala stoi |

**Liczby.** Pierwsza cyfra otwiera pole przy kursorze. `4` to długość w kierunku kursora. `4,5 1` to 4,5 w prawo i 1 w górę, bo tak podane są zadania. `-2 0,3` idzie w lewo. Trzecia liczba to głąb. Zaraz po puszczeniu cyfra poprawia świeży pręt i rusza się tylko jego wolny koniec.

**Wymiary.** Łańcuch pod rysunkiem i z boku, w 3D także w głąb. Klik otwiera liczbę, Enter zapisuje, Tab idzie do następnej. Wszystko za linią przesuwa się o różnicę. Podpis znika, gdy odcinek jest krótszy niż on.

### Podpory, przeguby, siły

- **Podpora:** znaki z [19](19-podpory-i-przeguby.md), trzy od razu, reszta pod „Więcej”. Utwierdzenie ustawia się w poprzek pręta samo. Pod wyborem kąt, przycisk obrotu o 90°, a przy sprężynie jej sztywność i „Trzyma też w bok”. Przeciągnięcie po węzłach stawia podpory wszystkim.
- **Przegub ma stronę:** klik w węzeł zwalnia wszystkie pręty, klik w pręt przy końcu (bliżej niż 30% długości) tylko ten jeden. Kółko stoi wtedy na pręcie, 10 px od węzła. Klik w środek pręta dzieli go.
- **Siła:** klik kładzie taką jak poprzednio, pociągnięcie wybiera kierunek najbliższej osi. Potem wystarczy wpisać liczbę. Siła, która ciągnie od konstrukcji, stoi po zewnętrznej stronie, bo inaczej leży na pręcie i go zasłania.
- **Obciążenie rozłożone** na pręcie ukośnym liczy się na metr rzutu, gdy działa w pionie. Jednakowe na sąsiednich prętach ma jeden podpis.
- **Skrzyżowanie** bez połączenia ma przerywane kółko. Klik łączy. Do zbudowania: wybór „połączone”, „leży na”, „mija się”.

### Typ pręta

Pionowy pręt dostaje domyślnie 300 × 300, każdy inny 300 × 500, w kratownicy rurę. „Kształt” ma wiersze `Typ 1` i `Typ 2`. Numery przy prętach widać tylko przy otwartym „Kształcie” albo zaznaczonym pręcie. `T` zmienia typ wskazanego pręta. Do zadań z mechaniki typ musi przyjąć także samo EI i EA oraz krotność EI.

Pręt nazywa się rolą i literami węzłów: „Rygiel BC”, „Słup AB”. Numer myliłby się z numerem typu.

### Zdanie i stopień

| Stan | Zdanie, 28 px | Pod nim, 16 px, `--tekst-2` |
| --- | --- | --- |
| pusto | Narysuj pierwszy pręt | – |
| bez podpór | Dodaj podpory | – |
| nie stoi | Konstrukcja się nie trzyma | „Brakuje więzi: 1” albo „Więzi jest dość, ale źle ustawione” |
| bez obciążenia | Stoi. Dodaj obciążenie | stopień |
| gotowe | Wytrzyma, zapas 23% | „Statycznie wyznaczalna” albo „Statycznie niewyznaczalna, stopień 3” |

Konstrukcja, która się nie trzyma, kołysze się w tempie 2,4 s, z wychyleniem 4,5% wymiaru. Przy `prefers-reduced-motion` stoi wychylona. Ruch rozstrzyga rząd macierzy, nie wzór, bo wzór przepuszcza źle ustawione więzi.

### Skróty

| Klawisz | Działanie |
| --- | --- |
| R, U, G, S, Q | pręt, podpora, przegub, siła, obciążenie. G działa jak dziś |
| T | typ pręta pod kursorem |
| → ↑ ↓ | blokada osi: w prawo, w górę, w głąb. Drugi raz zwalnia |
| N | płaszczyzna: sama, strop, ściana, bok |
| Enter na pręcie, dwuklik w pręt | otwiera go jak belkę |
| ⌘A, Shift z klikiem, Shift z ciągnięciem | wszystko, dodaj do zaznaczenia, ramka |
| 0, 1, 2, 3 | kierunek patrzenia jak dziś. Gdy pręt jest w ręku albo właśnie powstał, cyfra jest długością |
| ⌘Z, ⇧⌘Z, Delete, Esc | jak dziś. Jeden gest to jedno cofnięcie |

D, K, M, Z i O zostają przy grupach danych, a B i P przy dawnych nazwach.

### Telefon, 390 × 844

- Jeden palec rysuje, dwa przesuwają i przybliżają. Drugi palec przerywa pręt w połowie, zanim powstanie `[prototyp]`.
- Sześć narzędzi w jednym rzędzie, znak nad słowem, wysokość 52 px. Każdy cel ma co najmniej 44 px `[prototyp]`.
- Zaznaczona rzecz zajmuje miejsce pod rysunkiem sama, a pola wracają po odznaczeniu.
- **Do poprawy przy budowie:** kadr musi liczyć także podpisy. W prototypie „15 kN” z lewej strony ramy jest ucięte.

## 7. Jak to wejdzie do programu

### 7.1. Belka zostaje belką

1. **Ekran „Co chcesz policzyć?”** pojawia się przy pierwszym uruchomieniu i pod „Nowa konstrukcja” w menu nazwy. Kto wraca, widzi swój ostatni projekt. Osiem kart z rysunkiem i jednym słowem: Belka, Rama, Rama piętrowa, Kratownica, Łuk, Rama w 3D, Ruszt, Narysuj sam. Karta, której jeszcze nie ma, nie istnieje.
2. **Belka** otwiera dzisiejszy ekran bez zmian i bez narzędzi. W „Długość i podpory” dochodzi jeden przycisk, `Pręt`.
3. Po jego naciśnięciu belka zostaje na miejscu. Kamera przechodzi do widoku z boku w 240 ms, pojawia się siatka i węzły na końcach. To, co było belką, jest pierwszym prętem.
4. Gdy ktoś cofnie dorysowany pręt, wraca zwykła belka.

**Zaczątek** to zwykła konstrukcja. Dopóki nikt jej nie zmienił, ma pola: rozpiętość, wysokość, przęsła, piętra, pola kratownicy i jej rodzaj. Pierwsza zmiana na rysunku chowa pola, a zostają wymiary.

### 7.2. Klik w pręt otwiera go jak belkę

- Pierwszy klik: różowa grupa „Rygiel BC” z długością, kształtem, M, V i N oraz ciemny przycisk `Otwórz jak belkę`.
- Pręt zostaje na swoim miejscu, a obraz do niego podjeżdża. Reszta ramy blednie do 15%. Na końcach stoją momenty i siła podłużna z ramy.
- Lewy pasek to dzisiejsze pięć wierszy. „Długość i podpory” ma dopisek „z ramy” i nie da się jej tu zmienić. Nad zdaniem stoi powrót z nazwą ramy, Esc robi to samo.
- **To jest dokładne, nie przybliżone** `[policzone]`: pręt wycięty jako belka na dwóch podporach, z momentami na końcach, siłą wzdłuż i własnym obciążeniem, daje te same M, V, N i to samo ugięcie od cięciwy. Sprawdzone na 63 prętach, różnica poniżej 10⁻⁹. Dzisiejszy silnik belki może więc wejść bez przeróbki statyki.
- Czego trzeba pilnować: zarysowanie zmienia sztywność, a więc i podział momentów w ramie. Pierwsza wersja liczy ramę sprężyście i mówi to jednym zdaniem. Słup potrzebuje nośności M-N i smukłości, zanim powie „wytrzyma”.

### 7.3. Mapa funkcji

| Funkcja | Miejsce | Znak |
| --- | --- | --- |
| Co chcesz policzyć | start i menu nazwy, „Nowa konstrukcja” | `plus` |
| Pręt, Podpora, Przegub, Siła, Obciążenie, Moment | lewy pasek pod zdaniem, dwie kolumny | własne `pret`, `podpora`, `przegub`, dzisiejsze `sila`, `obciazenie`, `moment` |
| Skąd patrzę: z boku, z ukosa, z przodu, z góry | lewy, przy Pręcie, i jak dziś prawy, „Widok” | dzisiejsze sześciany |
| Na czym rysuję: sama, strop, ściana, bok | lewy, przy Pręcie, tylko z ukosa | bez znaku, cztery słowa |
| Sztywne węzły, Kratownica | lewy, przy Pręcie | własne `wezel`, `krata` |
| Zaznaczona rzecz | lewy, różowa grupa pod narzędziami | znak rzeczy |
| Otwórz jak belkę | różowa grupa pręta | dzisiejszy `przekroj` |
| Kształt, Pręty, Obciążenia | lewy, wiersze | dzisiejsze |
| Powiel w głąb | lewy, pod wierszami | własny `wglab` |
| Ściskanie i rozciąganie | prawy, „Widok”, Kolory | własny `sily` |
| Moment, siła poprzeczna, siła podłużna na konstrukcji | prawy, „Widok”, Na konstrukcji rysuj | dzisiejsze i `sily` |

Kolory: wytężenie jedną rampą `--dane-1` do `--dane-3`, ściskanie i rozciąganie dwoma dzisiejszymi, przekroczenie `--zle`. Różowe są tylko węzły, podpory i siły. Siatka i płaszczyzna mają odcień `--tekst`. Wykres leży po stronie rozciąganej, w tej samej rampie, z największą wartością na każdym pręcie.

### 7.4. Kolejność

1. Rama płaska: pióro, podpory, siły, wymiary, stopień, zaczątki Rama i Rama piętrowa.
2. „Otwórz jak belkę” dla rygla, potem słup z krzywą M-N.
3. Kratownica i łuk: ten sam ekran, inne węzły.
4. Rama w 3D, potem płyta i tarcza.

## 8. Rama w trzech osiach

Zleceniodawca zdecydował, że zostaje w planie. W prototypie jest pełnoprawna i każdy krok sprawdza współrzędne w modelu `[prototyp]`:

| Co | Jak | Wynik |
| --- | --- | --- |
| Rysowanie w trzech osiach | Od początku pręta biegną trzy prowadnice. Kursor bliżej niż 16 px od jednej z nich, na telefonie 26 px, trzyma się osi | 4 pręty w trzech kierunkach: 5 kliknięć i Esc po wybraniu widoku z ukosa, bez przełączania płaszczyzny |
| Płaszczyzna robocza | Sama: podłoga dla pierwszego punktu, potem ta najbardziej na wprost. Albo wybrana: Strop, Ściana, Bok z odległością. Siatka leży tam, gdzie trafi punkt | stężenie po skosie stropu i punkt na ścianie |
| Chwytanie węzła | Idzie po osiach od miejsca, z którego ruszył | w górę, w prawo i w głąb, trzy cofnięcia |
| Siły | Pociągnięcie wybiera jedną z sześciu osi | w bok, w głąb i w górę |
| Wymiar w głąb | liczba na rysunku | z 4 na 7 m |
| Powielenie | Rama z przodu, `Powiel w głąb`, liczba. Druga rama i łączące rygle powstają same, z podporami i obciążeniem | 8 prętów: 7 kliknięć i 4 klawisze |

Rzut jest równoległy, bo wtedy równe pręty są równe na ekranie. Na bryle belki zostaje dzisiejsza kamera.

### Czym byłoby lepsze od Stabileo i Soldisa

| | U nas | Stabileo | Soldis |
| --- | --- | --- | --- |
| Zmiana kierunku | prowadnice, zero przełączeń `[prototyp]` | płaszczyzna XY, XZ albo YZ i poziom wybrane przed postawieniem węzła ([przewodnik 3D][st3]) `[udokumentowane]` | nie znalazłem opisu |
| Pręt | od razu | najpierw węzły, potem pręt między nimi `[udokumentowane]` | w 2D od razu, współrzędnymi albo długością `[z wyszukiwarki]` |
| Zmiana wymiaru | liczba na rysunku, w trzech kierunkach | współrzędne węzłów w tabeli `[udokumentowane]` | nie znalazłem |
| Wynik | w trakcie rysowania | po „Solve” `[udokumentowane]` | nie sprawdziłem |
| Co dalej z prętem | otwiera się jako belka z prętami, rysami i pękaniem | wymiarowanie żelbetu w budowie | wymiarowanie według norm, w osobnych oknach ([23](23-pozycja-wobec-programow.md)) |
| Telefon | rysowanie palcem `[prototyp]` | nie sprawdziłem | program na komputer |

Uczciwie: samo rysowanie w osiach można skopiować. Trudno skopiować to, że pręt otwiera się jako prawdziwa belka żelbetowa. W całej reszcie, czyli kombinacjach, imporcie, powłokach i latach używania, oni są przed nami.

### Koszt i korzyść

| Część | Koszt | Dlaczego |
| --- | --- | --- |
| Rysowanie w 3D na ekranie | mały | To samo pióro i ten sam model. Dochodzą prowadnice, płaszczyzna, wymiar w głąb i powielenie |
| Statyka prętów w 3D | średni | Sześć ruchów w węźle zamiast trzech. Prototyp liczy obie jednym rachunkiem, ale silnik potrzebuje osobnych sprawdzeń z książkami i drugim programem |
| Słup i rygiel w dwóch kierunkach | duży | Krzywa M_y-M_z i skręcanie już są ([17](17-trzy-plaszczyzny.md)). Brakuje smukłości w obu kierunkach, imperfekcji i kombinacji dla całej ramy |
| Płyta i tarcza | największy | Inny rachunek: siatka elementów, krawędzie, otwory, zbrojenie z trzech momentów |

**Korzyść na zajęciach jest mniejsza niż przy ramie płaskiej.** W zebranych formularzach z Poznania jest 50 ram, a rama przestrzenna trafia się w pojedynczych projektach i wykładach ([22b](22b-studia-mechanika-budowli.md)). Korzyść na spotkaniu jest duża: jedno pióro od belki po budynek dobrze się pokazuje. Dlatego 3D ma sens po ramie płaskiej i słupie, a nie zamiast nich.

## 9. Każdy element w naszym stylu

| Element | Jak wygląda | Za co się chwyta | Co mówi kolor |
| --- | --- | --- | --- |
| Rama | bryły prętów, gięte razem | węzeł, podpora, siła, wymiar | wytężenie |
| Kratownica | cienkie pręty, kółka w węzłach | węzeł i siła, nigdy środek pręta | ściskanie i rozciąganie |
| Rama w 3D | jak rama, szare cokoły pod słupami | węzeł po trzech osiach | wytężenie |
| Słup | stojąca bryła na cokole, przecięcie jak w belce | siła na głowicy, którą odsuwa się od osi. Odsunięcie to mimośród | wytężenie, a obok krzywa M-N z punktem |
| Stopa | bryła pod kawałkiem słupa | krawędzie, czyli wymiary, i siła | nacisk gruntu tą samą rampą, z przerwą tam, gdzie stopa się odrywa |
| Płyta | bryła z podpartymi krawędziami | narożniki, otwór, krawędź | moment w jednym kierunku naraz |
| Tarcza | stojąca bryła z otworami | otwór jak okno, siła na górnej krawędzi | ściskanie i rozciąganie |

Zasada wspólna: chwyta się rzeczy, a nie ich opisu. Każdy element da się przeciąć i otworzyć tak samo jak belkę.

### Płyta i tarcza tym samym piórem

1. **Obrys.** Siódme narzędzie, `Płyta`. Dwa rogi dają prostokąt, róg po rogu dowolny kształt, a klik w pierwszy punkt go zamyka. Na stropie powstaje płyta, na ścianie tarcza. Nazwa wynika z położenia, więc nie ma dwóch narzędzi.
2. **Otwór.** Ten sam obrys wewnątrz istniejącego wycina. Odległości od krawędzi stoją jako wymiary. Otwór przeciąga się w całości albo za róg.
3. **Podparcie.** Narzędzie `Podpora` podświetla całą krawędź i kładzie na niej znak powtórzony wzdłuż. Bliżej niż 26 px od rogu łapie sam róg. Krawędź na ryglu albo ścianie opiera się o nie sama i mówi „leży na ryglu BC”.
4. **Obciążenie.** Klik w płytę to kN/m² na całości, pociągnięty prostokąt to część. Na tarczy siła staje na krawędzi.
5. **Wynik.** Kreska przez płytę wycina pasmo 1 m, które **otwiera się jak belka**. W tarczy główne siły układają się w kratownicę ze ściskanych i rozciąganych prętów.

To scenorys, nie działający prototyp. Zanim ktoś zacznie, trzeba sprawdzić, jak bardzo wynik pasma różni się od płyty w narożach i przy otworach.

## 10. Pominąć

- **Osobne narzędzie „węzeł”.** Nikt nie chce węzła, tylko pręt.
- **Tabela współrzędnych jako główna droga.** Pomaga przy imporcie, a w rysowaniu odrywa wzrok. Wiersz „Pręty” może ją otwierać.
- **Przycisk „Policz”.** Rachunek trwa ułamek milisekundy.
- **Pasek narzędzi na rysunku.** Sterowanie stoi w trzech miejscach ([INTERFEJS](../docs/INTERFEJS.md)).
- **Kolory osi**: czerwony, zielony, niebieski. U nas czerwony znaczy przekroczenie. Kierunek mówi słowo w dymku.
- **Okno powitalne z wyborem jednostek i osi**, jak w EduBeam i Truzme.

## 11. Czego nie sprawdziłem

- **Ludzi.** Żaden wniosek nie pochodzi z próby z użytkownikami. Wystarczy pięcioro studentów i trzy zadania: rama nr 5, kratownica nr 14 i „sprawdź, ile zbrojenia potrzebuje rygiel”. Najważniejsze pytanie: czy ciąg po kliknięciu zaskakuje.
- **Prawdziwego telefonu i gładzika.** Dotyk był symulowany w Chromium.
- **Stabileo od środka**, bo wymaga konta Google. Robota, RFEM, Revita, Tekli i Soldisa nie uruchamiałem, a filmów nie oglądałem. Znam je z dokumentacji i opisów, często starszych niż dzisiejsze wersje.
- **tldraw i Chili3D**: pierwszy nie połączył się ze swoim serwerem, drugi się nie wczytał. OpenFrame otworzyłem, ale nie zmierzyłem w nim rysowania.
- **Czytnika ekranu i samej klawiatury.** Program potrzebuje drogi bez ciągnięcia i bez myszy. Naturalnym miejscem jest wiersz „Pręty” z polami.
- **Dużych konstrukcji.** Najwięcej prętów w próbie było 21.
- **Długości w l zamiast w metrach** i schematu połówkowego, o które prosi [22b](22b-studia-mechanika-budowli.md). Nie ma ich w prototypie.

[eb]: https://www.edubeam.app/
[stg]: https://github.com/lambdaclass/stabileo/blob/main/docs/guide/en/02-basic-2d.md
[st3]: https://github.com/lambdaclass/stabileo/blob/main/docs/guide/en/03-basic-3d.md
[onl]: https://cad.onshape.com/help/Content/Sketch/line.htm
[sku]: https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts
[skg]: https://skyciv.com/docs/structural-3d/modelling/grids-pen-tool-and-snapping/
[skk]: https://skyciv.com/docs/structural-3d/getting-started/keyboard-and-mouse-controls/
[fto]: https://www.tecgraf.puc-rio.br/ftool/en/edit.html
[rfm]: https://www.dlubal.com/en/downloads-and-information/documents/online-manuals/rfem-6/000039
[rfw]: https://www.dlubal.com/en/downloads-and-information/documents/online-manuals/rfem-6/000602
[rob]: https://images.autodesk.com/adsk/files/robot_getting_started_guide_eng_2010_metric.pdf
[robd]: https://knowledge.autodesk.com/support/robot-structural-analysis-products/learn-explore/caas/CloudHelp/cloudhelp/2018/ENU/RSAPRO-UsersGuide/files/GUID-C5E9BD05-85D2-426A-A081-A7CC56AECDD5-htm.html
[rf1]: https://forums.autodesk.com/t5/robot-structural-analysis-forum/beams-not-snapping-bm-diagrams-not-correct/td-p/7534093
[rf2]: https://forums.autodesk.com/t5/robot-structural-analysis-forum/slad-doesnt-connect-with-the-bars-contour-points-ignore-nodes/td-p/6938930
[rf3]: https://forums.autodesk.com/t5/robot-structural-analysis-forum/node-instability/td-p/5891305
[rev]: https://www.modelical.com/en/modeling-structures-in-revit-iid-beams/
[tek]: https://support.tekla.com/doc/tekla-structures/2025/gen_snapping_to_position_using_coordinates
[sb3]: https://structurebench.com/try/structural-3d
[clc]: https://www.clearcalcs.com/support/portal-frames
[sol]: https://soldis-school.pl/?page_id=2055
[gaw]: https://mieczyslaw.kuczma.pracownik.put.poznan.pl/15.pdf
[nys]: https://www.dbc.wroc.pl/Content/14906/Zdanowicz_Mechanika_budowli.pdf
[lp1]: https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-01.pdf
[lp2]: https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-02.pdf
[lz1]: https://przemyslaw.litewka.pracownik.put.poznan.pl/proj2_01_mpk.pdf
[lpr]: https://przemyslaw.litewka.pracownik.put.poznan.pl/przykproj.html
[guk]: http://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/ps_05_kraty.pdf
[zuk]: https://k11-wbliw.pwr.edu.pl/d/xGBUXFA1dbQ1kBUVrXVYITxYAFisjHwk9ACFDC1JbWD0RaBMvRgN3AnkSBAcBBxNZBkdfaj8fG0BTZydDCRkOb08VFmleGz9bd00/uklad_przestrzenny_przyklad_1.pdf
[pwr]: https://wbliw.pwr.edu.pl/d/kGBUXFA1dbQ1tCUNrREFCEUJQSWoqHwIMHWdNExIOCihBDUlnRkk9aDxUVmJbVh1BWFBJajwBT05LNT5YAlVAfFcCBw/w01-mechanika_budowli_osb_1.pdf
[mei]: https://www.meil.pw.edu.pl/zwmik/content/download/40288/215150/file/Wyklad_01b_przyk%C5%82adowe%20zadanie_v5.pdf
