# Prawdziwe projekty, normy i podręczniki a Strzemię

Stan na 30.12.2026. Policzyliśmy Strzemieniem prawdziwe projekty z kursów KB-I i KB-II na Politechnice Poznańskiej, zadania z ćwiczeń, prace z mechaniki budowli i wytrzymałości oraz przykłady z podręczników W. Starosolskiego i M. Knauffa. Kod porównaliśmy z tekstem polskich wydań Eurokodów. Same materiały są cudze, więc w repozytorium jest tylko to, co z nich wynika dla programu.

## Najkrócej

1. **Statyka jest dokładna.** Siły zgadzają się z programem Robot do 0,3%, a współczynniki belek ciągłych z tablicami Winklera do czwartej cyfry.
2. **Wymiarowanie liczy to samo co podręczniki**, w większości przykładów do 1%.
3. **Znaleźliśmy własne błędy**, część po niebezpiecznej stronie. Spis jest niżej. Każdy ma dostać test, zanim zostanie naprawiony.
4. **Największa luka to nie kolejne sprawdzenie przekroju, tylko łańcuch.** W projekcie ramy student przepisuje ręcznie kilkaset liczb między tabelą, programem do statyki, arkuszem i opisem. W projekcie stropu dwie trzecie zapisanych liczb to powtórzenia.

## Zgodność

| Co | Z czym | Liczb | Różnica |
| --- | --- | ---: | --- |
| momenty w ramach, pojedyncze schematy | Robot | 145 | mediana 0,00%, najwięcej 0,28% |
| obwiednie M, V, N ram | Robot | 37 | do 0,22% |
| belki ciągłe na równych przęsłach | tablice Winklera | 13 | czwarta cyfra |
| zadania z ćwiczeń KB-I, zbrojenie i nośność | materiały z zajęć | 5 z 6 zadań | do 1%, przy tym samym cot θ |
| zginanie, ścinanie, zakotwienie | podręczniki | ponad 100 | w większości do 1% |
| kratownica, ramy, metoda sił | zadania z mechaniki | 17 zadań | zwykle do 0,5% |

Tam, gdzie różnica jest większa, powodem jest najczęściej inna dopuszczalna metoda: wyrównanie plastyczne momentów w płycie, cot θ wybrany z góry, największe zbrojenie liczone z samego środnika.

## Nasze błędy

Po niebezpiecznej stronie:

| Gdzie | Co było źle | Punkt |
| --- | --- | --- |
| stopa, ścinanie | liczyły się też pręty, które kończą się za blisko przekroju | EC2 6.2.2(1) |
| słup, drugi rząd | przy stałym momencie krzywizna jak dla sinusa, moment do 20% za mały | EC2 5.8.8.2(4) |
| słup, smukłość graniczna | stosunek momentów bez imperfekcji | EC2 5.8.3.1(1) |
| belka, siła blisko podpory | zmniejszona siła porównana także z nośnością minimalną | EC2 6.2.2(6) |
| półka nad podporą pośrednią | siła z odległości d zamiast od podpory, do 15% za mało | EC2 6.2.4(3) |
| pręty w poprzek półki | bez zginania płyty i bez ostrzeżenia | EC2 6.2.4(5) |
| tarcza i płyta, kombinacje | liczyły się obciążenia zmienne, które pomagają. Ekran tego jeszcze nie używa | EN 1990, tabl. A1.2(B) |
| rama z samym EI | węzeł tuż przy końcu pręta psuł siły w całej ramie | rachunek, naprawione |

Po bezpiecznej stronie, ale odrzucały dobre konstrukcje:

| Gdzie | Co było źle | Punkt |
| --- | --- | --- |
| rysy i naprężenia nad podporą | moment w osi, choć nośność bierze moment w licu | EC2 5.3.2.2(3) |
| cienka płyta | brak zwolnienia ze sprawdzania rys | EC2 7.3.3(1) |
| zbrojenie minimalne nad podporą | cała płyta zamiast szerokości współpracującej | EC2 9.2.1.1 |
| śnieg i wiatr w ramie | układy, które się wykluczają, działały naraz | EN 1990 |
| pręty ściskane | przy rzadkich strzemionach rada, żeby powiększyć przekrój, a wystarczy zagęścić strzemiona | EC2 9.2.1.2(3) |

Naprawione jest to, przy czym tak napisano. Reszta jest w toku i ten akapit zniknie razem z nią.

## Co rozstrzygnęła norma

Współczynniki materiałowe 1,4 i 1,15, cot θ od 1 do 2, ν, granice naprężeń i rys, moment w licu podpory oraz współczynniki oporu gruntu 1,4 i 1,1 zgadzają się z tym, czego używa program. Kombinacje i współczynniki ψ też.

Nadal bez źródła pierwotnego: późniejsze zmiany polskiego załącznika do EC2 i to, że Polska przyjęła dla stóp podejście 2*. Drugie potwierdzają materiały trzech uczelni.

Polskie druki mają pomyłki w tablicach, dlatego żadnej liczby nie przepisujemy z jednego źródła. Program ma w tych miejscach dobre wartości.

## Jak naprawdę wygląda projekt

**Strop (KB-I).** Założenia, a potem pozycje: płyta, żebro, podciąg, słup, stopa. Każda ma ten sam układ: geometria, zebranie obciążeń w tabeli, statyka, nośność, użytkowalność, przyjęte rozwiązanie. Otulina liczy się osobno dla każdej pozycji, razem z klasą odporności ogniowej.

**Rama (KB-II).** Śnieg i wiatr, schematy obciążeń z wykresem każdego, relacje między nimi, obwiednie, rama przechylona w obie strony, zestawienia sił, a potem jeden rygiel, jeden słup i jedna stopa w całości. Reszta w tabeli.

**Mechanika.** Metoda sił idzie u nas w tej samej kolejności co na kartce.

## Luki, w kolejności budowania

| Nr | Czego brakuje | Dlaczego | Skąd wiemy |
| --- | --- | --- | --- |
| 1 | Kombinacje, obwiednia i zestawienia sił dla całej ramy | to rdzeń projektu KB-II i miejsce, w którym przepisuje się najwięcej liczb | oba projekty ram i jedna praca z mechaniki |
| 2 | Słup i stopa policzone w stropie, a nie same siły | łańcuch urywa się przed końcem | projekt stropu |
| 3 | Jeden dokument całego stropu z pozycjami i tabelami obciążeń | to jest to, co się oddaje | projekt stropu |
| 4 | Projektowanie strzemion: siła w odległości d, rozstaw, długość odcinka | dziś program tylko sprawdza podane strzemiona | ćwiczenia, oba podręczniki, projekt stropu |
| 5 | Zapis z zajęć: A₀, ζ_eff, kolejność kroków, kolejne podejścia przy drugim rzędzie prętów | student ma rozpoznać swój sposób liczenia | ćwiczenia, projekt stropu |
| 6 | Śnieg i wiatr z danych hali | kilka stron rachunku, które da się zrobić bez zgadywania | oba projekty ram |
| 7 | Płyta z wyrównaniem plastycznym i otulina z klasą REI dla każdej pozycji | tak liczy się na zajęciach | projekt stropu, podręcznik |
| 8 | Podwieszenie żebra na podciągu, zakłady przesunięte, górne pręty płyty nad podciągiem, średnica gięcia z docisku | zasady konstruowania, których nie sprawdzamy | podręczniki |
| 9 | Zadania ze zbrojeniem podwójnym i strzemionami, pomyłka w jednym kroku rachunku | generator zna dziś tylko pomyłki w danych | ćwiczenia |
| 10 | Dwa profile w jednej ramie, wzory N, T, M w przedziałach ramy, smukłość pręta | powtarza się w pracach z mechaniki | cztery prace |

## Szybkie szacowanie nośności

Proste wzory zmierzyliśmy na gotowych zbiorach, bez dopasowywania.

| Wzór | Błąd | Kiedy zawyża o ponad 1% |
| --- | --- | --- |
| M = 0,9·d·A_s·f_yd | około 6% | w co szóstej belce |
| M = (α − 0,514·α²)·b·d²·f_cd, α = A_s·f_yd / (b·d·f_cd) | 0,3 do 1,6% | nigdy w tych zbiorach |
| ścinanie ze strzemionami z jednej krzywej, bez szukania kąta | 0,05% | |
| nasz szybki algorytm, wersja 2 | 0,00% (mediana) | nigdy |

Drugi wzór to szczególny przypadek naszego algorytmu, w którym pomija się pręty górne. Dobrze nadaje się na punkt odniesienia w pracy.

## Granice

Projektów jest kilka, a nie kilkadziesiąt, więc „ile razy” znaczy tu mało. Nie wiemy, co poprawili prowadzący. Czego wymagają naprawdę, trzeba zapytać ich samych.
