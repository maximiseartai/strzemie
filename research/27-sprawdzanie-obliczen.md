# 27. „Sprawdź przed oddaniem”: czy uwagi programu są prawdziwe

Stan na 30.12.2026. Ciąg dalszy [rozdziału 4 w badaniu 25](25-okazje.md#4-okazja-pierwsza-sprawdź-przed-oddaniem). Kod: gałąź [`feat/check-pdf-calculations`](https://github.com/maximiseartai/strzemie/tree/feat/check-pdf-calculations), pakiet `pakiety/sprawdz`, bez ekranu. Do `main` nie wchodzi, dopóki trafność nie przekroczy 85%.
Prace studentów mają nazwiska, więc nie ma tu ani tytułów, ani odnośników, ani informacji, w której pracy jest błąd. Wszystkie liczby są `[policzone]`, chyba że napisano inaczej.

## 1. Odpowiedź

**Próg nie jest osiągnięty. Ekranu nie budujemy, poprawiamy dalej.**

W jedynym teście końcowym, na 15 pracach odłożonych przed rozpoczęciem pracy, prawdziwe były **44 uwagi ze 122, czyli 36%** (przedział 28 do 45%). Potrzebne było 85%.

| Ta sama próba, 15 odłożonych prac | Przed (prototyp) | Po (pakiet) |
|---|---:|---:|
| Przeliczone działania | 2215 | 2795 |
| Pokazane uwagi | 275 | 122 |
| Trafne | 19 z 60 wylosowanych, 32% | 44 ze 122, 36% |

Wynik jest nierówny. W sześciu czeskich pracach trafnych było 41 ze 101 uwag, ale 55 z 60 fałszywych pochodzi z jednej z nich. W pięciu pozostałych trafnych jest 36 z 41, czyli 88%.
W polskich materiałach trafne były **3 z 21**. To najważniejsza liczba tego badania, bo program ma służyć polskim studentom.

## 2. Co znaczy „trafna”

Definicja powstała przed pierwszą zmianą programu. Uwaga jest trafna, gdy:

- zapisane działanie, policzone z zapisanych liczb, nie daje zapisanego wyniku i nie tłumaczy tego zaokrąglenie żadnej z nich,
- albo wstawiono inną liczbę niż ta, która wcześniej stoi pod tą samą wielkością,
- albo użyto innego wzoru, niż każe norma.

Wskazany wiersz i podana właściwa liczba muszą być prawdziwe razem.

| Przypadek graniczny (liczby wymyślone) | Ocena |
|---|---|
| 12,3 · 4,56 = 56,1, dokładnie 56,09 | fałszywa, to zaokrąglenie |
| Różnica mniejsza niż 0,5% ponad zaokrąglenia | fałszywa, student nie uzna tego za błąd |
| Inna jednostka po obu stronach, a przeliczenie się zgadza | fałszywa |
| Brak nawiasu, a wynik pasuje do oczywistego nawiasu | fałszywa |
| (20/3,3)^0,3 zamiast (20/33)^0,3, wynik dobry | trafna: zapis nie daje wyniku |
| Program źle odczytał wzór | fałszywa, zawsze |
| Nie da się rozstrzygnąć ze strony | liczona jako fałszywa |

Każdą ocenioną uwagę obejrzałem na wycinku strony. Oceniałem sam i jestem modelem językowym, więc człowiek powinien przejrzeć choć część z nich.

## 3. Dane

| Zbiór | Prac | Do czego |
|---|---:|---|
| Znane prototypowi | 26 | nauka |
| Nowe, z dziewięciu uczelni i z urzędów | 27 | nauka |
| Odłożone, w tym 8 polskich | 15 | jeden test na końcu |
| Pięć kolejnych prób świeżych prac | 32, 58, 41, 44, 28 | każda najpierw jako sprawdzian, potem do nauki (piąta tylko jako sprawdzian) |

Podział był losowy, ze stałym ziarnem, na podstawie samych liczb: ile stron i ile równości. Odłożone pliki miały zablokowany odczyt do chwili zamrożenia programu.
**Słabość:** świeże próby są prawie wyłącznie czeskie, bo tylko tam repozytoria są otwarte. Polskich obliczeń dostępnych publicznie znalazłem 38 i większość to materiały wykładowców albo dokumentacja z urzędów, a nie projekty studentów.

## 4. Wspinaczka

Ponad 50 kroków, po każdym pomiar na wszystkich pracach do nauki. Pomiar trwa kilka sekund, bo strony są odczytane raz.

| Pomiar | Trafne | Uwagi |
|---|---:|---|
| Prototyp na 53 pracach do nauki | 254 z 478, 53% | wszystkie obejrzane |
| Pierwsza próba na świeżych pracach | 161 z 206, 78% | |
| Druga | 90 ze 120, 75% | |
| Trzecia | 69 ze 110, 63% | |
| Czwarta | 89 ze 100, 89% | 29 uwag z jednej pracy |
| **Test na odłożonych** | **44 ze 122, 36%** | jedyny, który rozstrzyga |
| Piąta, już po teście i po jednej poprawce | 69 z 80, 86% | 25 uwag z jednej pracy, same prace czeskie |
| Wersja końcowa na pracach do nauki | 546 z 566, 96% | nie świadczy o niczym, bo na nich się uczył |

Wniosek z tej tabeli: **każda nowa grupa prac przynosi nowy sposób drukowania wzorów**, a trafność na danych do nauki niczego nie obiecuje. Jedna źle odczytana praca potrafi dać połowę wszystkich fałszywych uwag.

### Co dawało najwięcej fałszywych uwag

| Przyczyna | Co pomogło |
|---|---|
| Wysokie nawiasy, pierwiastki i ułamki rysowane kreskami albo osobnym fontem | składanie wzoru z położenia, osobno dla LaTeX, Worda, LibreOffice i MathType |
| Word zapisuje małe cyfry numerem glifu, a nie znakiem | tablica numerów glifów |
| Litera, której font nie nazywa, znikała i zostawiała samą liczbę | taki znak zatrzymuje odczyt |
| Kropka jako mnożenie, brak nawiasu, metry obok milimetrów | kilka dozwolonych odczytań: gdy choć jedno pasuje, program milczy |
| Wynik czytany z sąsiedniej komórki tabeli | pionowa linia kończy wiersz |
| Tekst drukowany na zakładkę („8,8” i „8 mm” z tą samą ósemką) | powtórzony początek odpada. **Znalezione dopiero w teście końcowym**, tamta praca ma po poprawce 5 trafnych z 6 zamiast 5 z 60 |
| Pierwiastek narysowany jedną łamaną, jak w wydawnictwach | **nierozwiązane**, 12 fałszywych uwag w teście |

## 5. Kiedy program jest pewny

Uwaga trafia pod „mniej pewne”, gdy zachodzi choć jeden z kilkunastu powodów. Najwięcej dały trzy:

1. **Sprawdzenie krzyżowe.** Gdy żadne działanie o tej samej budowie w całej pracy się nie zgadza, winne jest raczej czytanie niż autor. W dwóch świeżych próbach uwagi z takim potwierdzeniem były trafne w 88%, a bez niego w 58%.
2. Różnica mniejsza niż 0,5% ponad zaokrąglenia.
3. Przepisana liczba liczy się tylko wtedy, gdy różni się jedną cyfrą albo dwiema przestawionymi.

Każda uwaga mówi, dlaczego jest mniej pewna. Ten sam błąd na kilku stronach to jedna uwaga z listą stron.
W teście końcowym to nie wystarczyło: gdy cały plik jest źle odczytany, część złych odczytań przypadkiem się zgadza i daje fałszywe potwierdzenie.

## 6. Pominięte błędy

| Jak mierzone | Wszystkich | Pokazane jako pewne | Pod „mniej pewne” | Pominięte |
|---|---:|---:|---:|---:|
| 30 losowych stron odłożonych prac, przeczytane przed uruchomieniem programu | 7 | 2 | 2 | 3 |
| 27 stron hali z badania 25 | 16 | 3 | 4 | 9 |
| Popsuta jedna cyfra wyniku, losowo, w wersji po poprawce | 484 | 201 (42%) | 59 (12%) | 224 (46%) |

Program pokazuje na pewno około jednej piątej prawdziwych błędów. **Nie wolno więc pisać studentowi „nie ma błędów”**, tylko „tyle działań przeliczyłem i tyle się nie zgadza”. Program nie widzi złych założeń, opuszczonych sprawdzeń i wszystkiego, co jest obrazkiem.

**Czas:** mediana 1,9 sekundy na pracę, najdłużej 5,4 sekundy przy 204 stronach, średnio 18 ms na stronę.

## 7. Trzy wzory z normy

| Wzór | Co sprawdza | Wynik |
|---|---|---|
| A_s,min (9.1N) | czy w mianowniku stoi f_yk, a nie f_yd | prawdziwy błąd w 4 pracach, w każdej powtórzony na wielu stronach |
| V_Rd,c (6.2.a) | czy k odpowiada temu samemu d, które stoi dalej | 1 prawdziwy błąd |
| f_bd (8.2) | czy f_ctd policzono z f_ctk,0,05, a nie z f_ctm | nic prawdziwego. W teście końcowym jedna uwaga i fałszywa: 2,25 było długością wyboczeniową |

Zamiana f_yk na f_yd zawyża minimalne zbrojenie o 15%. Wychodzi za dużo stali, więc łatwo to przeoczyć, a tam, gdzie rachunek się zgadza, samo przeliczanie nigdy tego nie pokaże.
**Warto dalej, ale nie wzór po wzorze z listy.** Opłacają się te, w których studenci mylą się zawsze tak samo. Rozpoznawanie po samych stałych jest za słabe: trzeba też czytać litery po lewej stronie.

## 8. Najlepszy i najgorszy przykład

**Najlepszy.** Wzór na minimalne zbrojenie jest policzony bezbłędnie, tylko wstawiono do niego nie tę wytrzymałość stali. Program wskazuje wzór, stronę i właściwą wartość.
**Najgorszy.** Wydruk przez drukarkę systemową, w którym litery leżą na zakładkę. Program przeczytał podwojone cyfry i zgłosił 55 błędów w dobrych działaniach. Student zamknąłby program po trzecim.

## 9. Co dalej

1. **Najpierw polskie projekty.** Bez 15 do 20 prawdziwych projektów od polskich studentów, za ich zgodą i na ich komputerze, każda następna próba mierzy czeskie prace. To jest prawdziwa przeszkoda, a nie kod.
2. **Bezpiecznik na poziomie pliku.** Program ma sam rozpoznać, że źle czyta cały plik, i powiedzieć „tego pliku nie umiem przeczytać” zamiast pokazywać uwagi. W teście końcowym usunąłby większość fałszywych `[wniosek]`.
3. Pierwiastki rysowane łamaną i znak pierwiastka w mianowniku.
4. Nowy test na nowych odłożonych pracach, w połowie polskich. Te 15 jest już zużyte.

**Kiedy porzucić:** gdy po tych krokach na 15 nowych pracach, w tym co najmniej 8 polskich, trafność nie przekroczy 85%.
