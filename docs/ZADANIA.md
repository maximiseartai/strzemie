# Zadania dla studentów

Wykładowca bierze belkę z ekranu i robi z niej zadanie z innymi danymi dla każdego.

## Zasada

Zadanie to plik z danymi. Program nie zna żadnego tematu z nazwy: umie wstawić liczby do pól belki, policzyć ją i porównać wynik z odpowiedzią. Nowy rocznik to nowy plik, nowe zakresy albo dalsze numery z tego samego pliku.

## Plik

Przykłady: `pakiety/zadania/testy/tematy/`. Czyta go `zadanieZTekstu` z `pakiety/zadania/src/format.ts` i odmawia jednym zdaniem, które mówi, co jest źle.

| Pole | Co znaczy |
| --- | --- |
| `format`, `wersja` | `strzemie-zadanie`, wersja 1, a z polem `rozdane` 2. Plik z nowszej wersji program odrzuca i prosi o aktualizację |
| `tytul` | stoi na kartce i w nazwie pliku |
| `element` | co liczymy. Dziś `belka` |
| `wzor` | zwykły projekt Strzemienia |
| `parametry` | po symbolu: nazwa, jednostka i zakres `od`, `do`, `co` albo lista `z` |
| `dane` | które pole wzoru dostaje którą zmienną, na przykład `"belka.podpory.1.x": "=L1"` |
| `dopuszczalne` | granice wyników, na przykład `"ksi": [0.08, 0.4]`. Puste = bez granic |
| `pytania` | wielkość, tolerancja jako część wyniku i punkty, w kolejności liczenia |
| `typoweBledy` | nazwa i `zmiana`, czyli dane, z którymi wychodzi ta pomyłka |
| `zapis` | litera siły poprzecznej, V albo T, i liczba cyfr znaczących w kluczu |
| `ziarno` | kolejność wariantów. Losuje się raz, przy tworzeniu |
| `rozdane` | jest tylko w pliku prowadzącego: każda wersja danych, którą ktoś już dostał, najwyżej 20 ostatnich. Dzięki temu program ostrzega także po otwarciu z pliku |
| `student` | jest tylko w pliku i linku dla studentów. Z polem `numer` od razu otwiera tę belkę |

Współczynniki i kombinacja są w samym wzorze, w `parametry` projektu, więc nie powtarzają się w `zapis`.

**Wzory** zaczynają się od `=` i mają tylko liczby, symbole, `+ - * /` i nawiasy. Czyta je własny rozbiór, bez `eval`. Wynik zaokrągla się do 0,001, tak jak stoi na kartce, więc student liczy z tych samych liczb co program.
**Granice:** 512 KB na plik, 12 zmiennych, 200 wartości jednej zmiennej, miliard kombinacji, numery do 2000.

## Warianty

1. Program układa wszystkie kombinacje w kolejności z ziarna i bierze po kolei te, które przejdą. Numer 7 to siódma dobra belka, więc nikt nie ma tego samego co drugi.
2. Odpada belka, której nie da się zazbroić: pręty nie mieszczą się w przekroju, trzeba by prętów ściskanych albo beton zmiażdżyłaby siła poprzeczna. Przekroju, którego nie liczy się wzorami z zajęć, dotyczy prostszy warunek: ma wytrzymać z podanymi prętami.
3. Odpada też belka o innym schemacie niż wzór, na przykład z siłą po drugiej stronie podpory, i belka, która już była.
4. Następna grupa bierze dalsze numery z tego samego pliku.
5. Pytania, tolerancje i typowe błędy nie zmieniają numerów. Zmieniają je zakresy, wzór, `dopuszczalne` i ziarno, dlatego ekran ostrzega, gdy ktoś poprawia je po rozdaniu kartek. Po drugim rozdaniu ostrzeżenie zostaje, aż prowadzący powie, że wszyscy mają te same dane. Student, który otworzy poprawione zadanie, widzi przy dawnych liczbach, że są do poprzednich danych. Gdy zadanie zmieniono w dwóch oknach, każda wybrana wersja pamięta to, co rozdano z obu.

Numery zależą też od silnika, bo to on mówi, czy belkę da się zazbroić. Pilnuje tego test `numery znaczą to samo co w dniu rozdania`. Kto go zmienia, zmienia dane ludziom, którzy mają już kartki.

Program nie zbiera nazwisk ani numerów indeksu. Zadania, numer i odpowiedzi studenta zostają w jego przeglądarce.

## Klikanie liczb

`pola(wzor)` daje liczby, które da się kliknąć, a `daneZWyboru` układa z nich `dane`. Zmiana rozpiętości przesuwa wszystko, co leży dalej. Rzecz na podporze zostaje na podporze, rzecz w środku przęsła w środku, a każda inna trzyma odległość od bliższej podpory. `wyborZDanych` robi to samo w drugą stronę, więc plik napisany ręcznie też da się poprawić na ekranie. Wzory, których klikanie by nie ułożyło, zostają bez zmian.

## Sprawdzanie

Każda liczba przechodzi te same pytania i zatrzymuje się na pierwszym „tak”: dobrze, zły znak, typowy błąd z nazwy, zła jednostka, nie zgadza się.

- Dalsze kroki liczą się od liczby studenta. Zły moment nie psuje więc ξ ani A_s1: przy nich stoi „Ten krok jest dobry. Błąd jest wcześniej, w M_Ed”.
- Zależności: reakcje → M_max, M_min, V_max, a w wymiarowaniu M_Ed → d → μ → ξ → ζ → A_s1. Moment i d studenta dostaje silnik, więc teownik liczy się tak samo. Od większego momentu pręty idą czasem w dwa rzędy i d maleje. Program uznaje wtedy i tę drogę, i liczenie dalej od pierwszego d.
- Typowy błąd odpada, gdy zepsułby już wcześniejszą dobrą odpowiedź.
- Moment u góry, siły poprzeczne i pozostałe wielkości z `bezZnaku` można wpisać z minusem i bez.

Skuteczność na 60 belkach z każdego z trzech tematów, gdy student zrobił jeden błąd i zaokrąglił wszystko do trzech cyfr:

| Temat | Błąd widoczny w odpowiedziach | Nazwany poprawnie |
| --- | ---: | ---: |
| Belka przegubowa, reakcje i siły | 60 | 60 |
| Belka teowa | 413 | 412 |
| Żebro dwuprzęsłowe | 520 | 520 |

To najłatwiejszy przypadek. Dwóch różnych błędów w jednym kroku program nie rozdzieli i powie tylko, że liczba się nie zgadza. Błędu, który nie zmienia żadnej z pytanych wielkości o więcej niż tolerancja, nie zobaczy nikt. Ekran mówi o tym wykładowcy i podpowiada pytanie, które by pomogło.

## Czego to nie rozwiązuje

Kto ma program, ten ma też wynik. Klucza nie da się ukryć, więc ocenę rozstrzyga rozmowa. To zdanie stoi na ekranie i na kartce.

Agent AI zadania nie rozwiązuje. Odmawia, dopóki jest otwarte, a belka otwarta z niego w programie ma w pliku pole `zadanieOdProwadzacego`, więc agent jej nie czyta także po odświeżeniu, z listy i z drugiego okna.

## Nowy element

Rama, słup albo stopa to nowy wpis w `ELEMENTY` w `pakiety/zadania/src/elementy.ts`. `Element` daje cztery rzeczy: schemat danych, listę wielkości, obliczenie wariantu z decyzją, czy wolno go rozdać, i to samo obliczenie dla danych z pomyłką. Kolejka, sprawdzanie i arkusz działają bez zmian. Klikanie liczb i gotowe błędy są w `belka/`, a nowy element ma własne. Na ekranie dochodzi jego rysunek i to, co ma stać na kartce.
