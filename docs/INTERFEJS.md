# Interfejs Strzemienia

Podstawa: [research/04](../research/04-narzedzia-ui.md) część 7 (układ, interakcje, wymiary, zaokrąglenia) i [research/05](../research/05-glosy-branzy.md) (decyzje 1 do 18).
Obowiązują w całości, poza zmianami poniżej. Przy sprzeczności wygrywa ten plik.

## Zmiany względem rekomendacji

| Temat | Decyzja | Powód |
| --- | --- | --- |
| Widok startowy | `3D`: sama bryła, bez schematu i bez wykresu | Zleceniodawca stawia bryłę na pierwszym miejscu, a dwa rysunki tej samej belki to tłok. Schemat należy do wykresów, bo dzieli z nimi oś x |
| Kolory wykresów | Wszystkie wykresy i mapy na bryle mają jedną rampę `--dane-1` do `--dane-3`. E_d ciągła w `--dane-3`, R_d przerywana w `--tekst-2` | Na każdym wykresie jest jedna wielkość, a nazywa ją tytuł. Drugi kolor niczego by nie dodał, a kazałby szukać legendy |
| Rozciąganie i ściskanie | `--rozciaganie` pomarańczowy, `--sciskanie` niebieski. Na płaskim rysunku przekroju strefa ma jeden równy odcień, bez gradientu | Czerwony znaczy tylko przekroczenie. Jak bardzo beton pracuje, mówi wykres σ obok |
| Rzeczy do chwycenia | Tylko one są w kolorze `--chwyt` | Użytkownik od razu widzi, co może ruszyć |
| Spełnione | Nie ma koloru, także blisko granicy. Kolor pojawia się dopiero po przekroczeniu | Ekran bez problemów jest spokojny, a czerwony od razu widać. Bliskość granicy pokazuje miara i procent |
| Nie spełnia normy, a pęka | Dwie różne rzeczy i dwa różne zdania. Norma bierze wytrzymałości obliczeniowe, a pęknięcie liczy próba na średnich. Belka, która nie spełnia normy, ale uniosłaby obciążenie, zostaje na obrazie cała | Belka przeciążona o 10% względem normy zwykle nie pęka, a ktoś, kto zobaczy ją połamaną, przestanie wierzyć programowi |
| Pękanie | Rusza po puszczeniu obciążenia, nigdy w trakcie. Najpierw pytanie „gdzie?”, potem jedno zwolnione ujęcie w prawdziwej skali. Kamera i podpis stoją. Chwycenie zatrzymuje, zmiana danych kończy od razu. Na telefonie pytanie czeka, aż ktoś zamknie grupę, w której wpisuje liczby | Zgadywanie przed pokazem uczy, samo oglądanie prawie nie (research/15) |
| Powiększenie ugięcia | Stałe dla wymiarów belki, zwykle 10 razy. Dopiero tuż nad podłogą rośnie wolniej. Skręcenie ma własne powiększenie i podany prawdziwy kąt | Większe obciążenie zawsze wygląda na większe ugięcie, a sztywny balkon na sztywny |
| Zapis | Dzieje się sam, 1,2 s po ostatniej zmianie. Nagłówek pokazuje stan, nie przycisk | Nikt nie traci pracy i nie musi o niej pamiętać |
| Za długie liczenie | Ruch pękającej belki liczymy najwyżej 5 s, potem jedno zdanie zamiast filmu | Tak długo liczy się tylko belka nierealnie cienka, a czekający ekran wygląda na zepsuty |
| Pytanie zamiast alarmu | Warunek, który zależy od czegoś, czego nikt nie podał, jest pytaniem: nie jest czerwony, ale zostaje na liście. To samo zdanie silnika stoi na liście, w Obliczeniach i w notce | O ściankach, których nikt nie zapowiedział, program może tylko zapytać |
| Przewidywanie | Zakres z linią w środku, a obok zdanie, jak rachunek wypadł przy pomiarach | Sama linia udaje dokładność, której nie ma |
| Próba do zniszczenia | Osobny widok, nie dodatek | Pokazuje kolejność: rysa, uplastycznienie, zniszczenie. Pozwala porównać program z badaniem laboratoryjnym |
| Dobór zbrojenia | Jest, jako podpowiedź przy niespełnionym warunku, z uzasadnieniem. Nigdy nie zmienia belki sam | Projektant go potrzebuje, a student widzi skutek po zastosowaniu i może cofnąć |
| Motyw ciemny | Poza pierwszą wersją | Mniej, ale dopracowane |

## Stopniowe odsłanianie

Najważniejsza zasada, nadrzędna wobec reszty tego pliku i research/04. Zleceniodawca ocenił pierwszą wersję jako zbyt tłoczną.
Osoba, która otwiera program pierwszy raz, ma zobaczyć belkę, obciążenie i jedną odpowiedź. Reszta pojawia się, gdy o nią poprosi.

| Poziom | Co widać | Jak się tam dochodzi |
| --- | --- | --- |
| 0, po otwarciu | Bryła z obciążeniami, jedno zdanie: czy wytrzyma i z jakim zapasem, pięć wierszy danych z bieżącą wartością | nic nie trzeba robić |
| 1, jedno pytanie | Lista warunków z procentem, jedna grupa danych, przekrój z naprężeniami, wykresy | jedno kliknięcie w rzecz, której dotyczy pytanie |
| 2, dlaczego | Wzory i podstawienia, tabele prętów i sił, odkształcenia, wartości wzdłuż belki, rzadziej zmieniane pola | drugie kliknięcie |
| 3, dla specjalisty | Stany obciążeń, współczynniki, kombinacje, warunki konstrukcyjne, tabela wyników | `Menu`, `Dla specjalisty` |

- Na jednym ekranie jest jedna główna rzecz. Reszta jej ustępuje rozmiarem i miejscem.
- Element, bez którego początkujący nadal rozumie ekran, nie należy do poziomu 0.
- Nic nie ginie: każda funkcja zostaje, ale schowana ma widoczne, przewidywalne wejście.
- Przekroczony warunek zawsze przebija się na poziom 0: z nazwą, miejscem i przyciskiem, który otwiera rzecz do zmiany.
- To, co belki nie dotyczy, nie istnieje na ekranie. Skręcanie pojawia się dopiero wtedy, gdy coś ją skręca, drugi kierunek dopiero wtedy, gdy coś działa w bok, a nowe grupy warunków (pożar, zmęczenie) dopiero po włączeniu.
- Ta sama liczba stoi na ekranie w jednym miejscu.
- Miejsce, w którym nie ma czego pokazać, to `Pusto` z `ui/`: jedno zdanie i to, co można zrobić.
- Podpis pomocniczy to znak, że układ nie działa. Najpierw popraw układ.

### Trzy polecenia zleceniodawcy

Obowiązują przy każdej zmianie interfejsu, nie tylko przy sprzątaniu.

1. Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.
2. Remove the 75% of this UI that's agent slop.
3. Open every page in Chrome and screenshot it. List the 5 biggest hierarchy and density problems first. One spacing scale, one type scale, max 5 color tokens, nothing outside them. No gradients. Screenshot at 1440 and 390, fix what looks off.

## Skala wizualna

Wartości stoją tylko w `aplikacja/web/src/styl/tokeny.css`. Test `aplikacja/web/testy/styl.test.ts` zgłasza plik i wiersz, gdy ktoś użyje koloru, odstępu, pisma, grubości albo promienia spoza skali.
Nowej wartości się nie dodaje. Bierze się najbliższą, a gdy żadna nie pasuje, poprawia się układ.

| Token | Wartość | Do czego |
| --- | --- | --- |
| `--tlo` | `#ffffff` | Jedna kartka: ekran, pola, menu, papier |
| `--tekst` | `#1b2022` | Treść, główny przycisk, tło dymku |
| `--tekst-2` | `#566064` | Nazwy, jednostki, osie: to, co opisuje treść |
| `--chwyt` | `#c91190` | Rzecz, którą można chwycić, albo zaznaczona |
| `--zle` | `#be241f` | Przekroczone, zawsze ze słowem lub liczbą |

Odcień powstaje na miejscu przez `color-mix` z tych tokenów, w trzech krokach: 5% tło wskazanej rzeczy, 15% linia i tor, 50% obwódka pola. Nie dostaje własnej nazwy.

| Dane | Wartość | Do czego |
| --- | --- | --- |
| `--dane-1`, `--dane-2`, `--dane-3` | `#cfe3e2`, `#4e9ea6`, `#0c4453` | Od małego do dużego: każda mapa na bryle i każdy wykres |
| `--sciskanie`, `--rozciaganie` | `#1b6ab6`, `#c77533` | Naprężenia i odkształcenia |

Gradient jest tylko na samej bryle i w legendzie mapy. Róż, czerwień, dwa naprężenia i `--dane-3` rozróżnia się na wszystkich parach także przy daltonizmie (ΔE 8,5 przy progu 8).

| Skala | Wartości | Zasada |
| --- | --- | --- |
| Pismo | 13, 16, 28 px, grubość 400 i 600 | 13 opisuje, 16 to treść, 28 ma tylko odpowiedź. Na ekranie jest jedna rzecz w największym rozmiarze |
| Odstępy | 4, 8, 16, 24, 40 px | 4 i 8 wewnątrz rzeczy, 16 między rzeczami, 24 między grupami i od krawędzi, 40 między częściami strony |
| Promień | 6 px, a dla uchwytu na bryle pełne koło | Okrągłe jest tylko to, co się chwyta |
| Cel | 32 px, na dotyku 44 px (`--cel`) | Mniejszy znak dostaje większe pole dotyku, a nie większy rysunek |
| Pole | 144 px (`--pole`) | Każde pole ma tę samą szerokość, dwa w wierszu dzielą ją na pół, więc wartości stoją w kolumnie |

Rzeczy, które się klika, są cztery i każda wygląda inaczej:

- podkreślony tekst coś robi albo daje się zmienić,
- ciemny przycisk to jeden główny krok na ekranie,
- ramka czeka na wpisaną wartość,
- strzałka w dół coś rozwija.

Wymiary są w `rem`, a progi układu w `em`, więc pismo powiększone w przeglądarce do 200% przełącza układ tak samo jak powiększenie strony. Rysunki SVG i kartki notki mają pismo w pikselach, bo liczą z niego miejsce na podpisy.

## Układ

```
nazwa projektu        3D  Wykresy  Obliczenia                  cofnij  Menu
Belka wytrzyma,    |
zapas 37%          |
                   |
Belka      6,00 m  |              bryła                      | panel
Przekrój  300×500  |                                         | na życzenie
...                |                       Wytężenie 0 ▬ 100% |
```

Jedno tło na wszystko. Kolumnę od bryły dzieli odstęp, nie linia. Linię ma tylko panel, bo leży na bryle.

| Miejsce | Co tam jest | Zasady |
| --- | --- | --- |
| Nagłówek | Nazwa, stan zapisu, zakładki, cofnij, `Menu` | Stan zapisu i cofanie pojawiają się po pierwszej zmianie. Projekty, przykłady, notka i strony dodatkowe są w menu, w trzech grupach: belki, co zrobić z tą belką, o programie. Zakładki stoją też na stronach z menu i tylko one wracają do belki |
| Odpowiedź | Jedno zdanie, po kliknięciu lista warunków | „Nie wytrzyma” mówimy tylko o nośności. Za duże ugięcie to „wytrzyma, ale za bardzo się ugnie”. Klik w warunek prowadzi do jego obliczeń, a powód i rzecz do zmiany stoją dopiero tam. Zdanie pod wierszem ma tylko warunek, który pyta albo wymaga zmiany na rysunku |
| Dane | Pięć wierszy, otwarta najwyżej jedna rzecz: grupa albo lista warunków | Podkreślona wartość znaczy, że da się ją zmienić. Klik w rzecz na bryle lub schemacie otwiera jej grupę |
| Bryła | Etykiety obciążeń, uchwyt przekroju, jedna kontrolka z legendą | Wartość obciążenia rozłożonego stoi za końcem belki, nie na strzałkach. Gdy dwie się stykają, rozsuwają się, żadna nie znika. Obciążenia i podpory przeciąga się wprost, także za etykietę. Mapy, skala ugięcia i kamera są w tej jednej kontrolce |
| Panel | Przekrój albo rzeczy dla specjalisty | Wysuwa się z brzegu, kamera odsuwa belkę. Przecięcie belki jest w panelu przekroju |

Od 1100 px panel stoi z prawej, od 768 px pod bryłą. Na telefonie pod bryłą jest jedno miejsce: dane, otwarta grupa albo panel. Zakładki są na dole.

Klik w belkę otwiera przekrój, klik w pręt przekrój i edycję pręta. Na telefonie pręt jest cieńszy niż palec, więc dotknięcie belki otwiera przekrój, a pręt wybiera się w nim.

### Klawiatura

Tab przechodzi przez etykiety obciążeń i podpór na bryle: strzałki przesuwają (Shift 0,5 m, Alt 1 cm), Enter otwiera edycję, Delete usuwa. Enter na uchwycie otwiera przekrój. Esc cofa po jednym poziomie: panel, zaznaczenie, grupa.

## Strony i widoki

1. **3D**: bryła. Nic poza nią.
2. **Wykresy**: schemat z przeciąganiem, a pod nim M, V, T i ugięcie, z nośnością lub granicą. T tylko przy skręcaniu, N tylko przy sile wzdłuż belki. Gdy belka zgina się też w bok, nad schematem jest wybór „Z boku” albo „Z góry”. Wykresy dzielą między siebie całą wysokość okna.
3. **Obliczenia**: warunki, które dotyczą belki, jeden pod drugim. Po otwarciu z lewej objaśnienie z punktem normy, z prawej wzór, podstawienie i wynik. Warunki konstrukcyjne są zwinięte, a norma stoi na końcu. Długi wzór łamie się po znaku działania i nigdy nie jest ucięty. Przy ugięciu „Ugięcie w czasie” odsłania wykres od obciążenia do 50 lat na osi logarytmicznej. Suwak staje tylko w chwilach, które policzył silnik.
4. **Próba**: bryła z pełnego betonu, pod nią suwak od zera obciążenia przez pęknięcie do bezruchu i krzywa obciążenia i ugięcia. Kliknięcie zdarzenia na krzywej przenosi suwak. Moment i krzywizna przekroju oraz wybór wytrzymałości średnich albo obliczeniowych są pod „Przekrój i wytrzymałości”.

Obciążenie ma kierunek: w dół, w bok, wzdłuż belki albo pod kątem. Na bryle obraca się je uchwytem na łuku, moment z obu płaszczyzn leży na ścianach belki, a podpora, która trzyma ją w bok, ma dwie blachy. Zwykła belka wygląda jak dotąd.

Z menu: `Szybki algorytm`: wynik uproszczony obok dokładnego dla bieżącej belki, zestaw przykładów, błąd na przykładach, których algorytm nie widział, czas obliczeń, treść algorytmu.
`Dokładność programu` (katalog `sprawdzenie/`): przykłady z literatury i prawdziwe badania laboratoryjne, wartość źródłowa, wartość programu, różnica. Dane z testów, nie wpisane ręcznie.

`Ile jeszcze uniesie`: jedno pytanie (kto albo co, i gdzie) i jedna liczba z kilogramami, pod nią pręt, który decyduje. „Belka już stoi” odsłania dane, przy których wolno odpowiedzieć „Nie wiem”; wynik ma wtedy wariant prawdopodobny i ostrożny.
`Pręty na budowę`: rysunek z wyciągniętymi prętami i wykaz stali, wskazywane w obie strony, DXF i druk w skali.

Zakres obliczeń, czyli czego program nie sprawdza, stoi tylko w drukowanej notce, przy założeniach. Na żadnym ekranie.

### Gdzie wpiąć nowe rzeczy

| Rzecz | Miejsce |
| --- | --- |
| Nowa zakładka albo strona | `powloka/widoki.ts`. Moduł z polem `pusty` nie ma wejścia, po zbudowaniu widoku pole się usuwa |
| Pękająca belka | `stan/zniszczenie.ts` rozstrzyga, czy belka pęka, i pyta „gdzie?”. `stan/pokaz.ts` to oś czasu, `scena/Ruch.tsx` rysuje klatki. Ten sam pokaz dostaje bryła na stronie głównej i w Próbie |
| Nowe sprawdzenie w silniku | Pojawia się samo na liście warunków i w Obliczeniach, gdy jego status jest inny niż `nieDotyczy`. Nowa grupa wymaga nazwy w `obliczenia/index.tsx` i wagi w `powloka/werdykt.ts`, kompilator o tym przypomni |
| Rzecz do zmiany przy przekroczeniu | `coZmienic` w `powloka/dzialania.ts`, wartości przyjęte przez program w `powloka/przyjete.ts` |
| Kilka przekrojów, naprężenia styczne, porównanie | Panel przekroju: `przekroj/index.tsx`. Kolumna naprężeń stycznych obok σ na poziomie 1 tylko wtedy, gdy ścinanie jest istotne, reszta pod „Szczegóły” |
| Pożar | Wejście jest w grupie Obciążenia, a po włączeniu pożar ma własny wiersz danych: `dane/Pozar.tsx`. Obraz włącza mapa `temperatura`, a chwilę trzyma `pozar/stan.ts` |
| Kierunek obciążenia | `dane/Kierunek.tsx` i `stan/kierunki.ts`. Siła podłużna to nie rodzaj obciążenia, tylko kierunek „wzdłuż” siły albo obciążenia rozłożonego |
| Obciążenie ze stropu | `strop/`: warstwy i użytkowanie zamieniają się w zwykłe obciążenia belki, a na liście są jednym wierszem |
| Obliczenie dłuższe niż klatka | Wątek: pęknięcie w `stan/liczydlo.ts`, reszta w `uniesie/usePraca.ts`. Ekran pokazuje poprzedni wynik, aż przyjdzie nowy |
| Cięgna | Element w grupie Zbrojenie, widoczny dopiero po dodaniu |

## Podział plików w `aplikacja/web/src`

| Katalog | Zawartość |
| --- | --- |
| `styl/`, `ui/`, `format.ts`, `os-x.ts`, `stan/` | fundament wspólny. Wygląd menu, list, dymków i pól biorą wszyscy z `ui/` (`NAKLADKA`, `POLE`) |
| `powloka/` | nagłówek, układ, odpowiedź z listą warunków, panel dla specjalisty, spis widoków |
| `api/` | zapis, projekty, konflikt wersji, powiadomienia |
| `dane/` | lista danych belki i założenia normowe |
| `strop/` | obciążenie zebrane z warstw stropu, w grupie Obciążenia i w notce |
| `schemat/`, `wykresy/` | schemat z przeciąganiem i wykresy na wspólnej osi |
| `scena/` | bryła 3D |
| `przekroj/`, `obliczenia/` | przekrój z naprężeniami, ślad obliczeń i ugięcie w czasie |
| `przyklady/`, `porownanie/` | galeria gotowych belek, porównanie kilku przekrojów |
| `uniesie/`, `prety/` | ile jeszcze uniesie belka, pręty na budowę i propozycje zmian |
| `pozar/` | przekrój w pożarze: mapa temperatury, suwak minut, spadek nośności |
| `proba/`, `algorytm/`, `sprawdzenie/`, `notka/` | pozostałe widoki |

Każdy moduł wystawia jeden komponent z `index.tsx` i ma własny plik `*.module.css`. Moduły nie importują się nawzajem, rozmawiają przez `stan/`. Składa je `powloka/`.

## Zasady wspólne

- Skala pozioma tylko z `os-x.ts`. Nikt nie liczy `x → px` po swojemu.
- Liczby tylko przez `format.ts`. Wartość nieskończona lub NaN to `–` z powodem.
- Teksty krótkie, zwykłym językiem, zdaniami. Bez wersalików jako stylu, bez ozdobników. Przycisk mówi, co zrobi.
- Dane się nie animują. Listy rosną spod klikniętego wiersza, menu z przycisku, panel wysuwa się z brzegu, 180 do 240 ms, i każdy ruch da się zawrócić w połowie, według tokenów i skilla emil-design-eng, zawsze z wariantem `prefers-reduced-motion` i `:hover` tylko dla myszy.
- Każda rzecz dostępna myszą jest dostępna z klawiatury. Fokus jest widoczny.
- Litera B, P, M, Z albo O otwiera grupę danych, Enter prowadzi do następnego pola, Delete na nazwie usuwa wiersz. W jednym polu wolno wpisać „25x45”, „3fi16” i „6co200”. O skrótach mówią dymki, nie tekst na ekranie.
