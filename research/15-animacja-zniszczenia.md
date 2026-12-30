# 15. Jak pokazać, że belka pęka

Stan na 30.12.2026. Kod: `pakiety/silnik/src/zniszczenie/`. Testy: `pakiety/silnik/testy/zniszczenie.test.ts`. Prototyp: `.tmp/zniszczenie/proto` (port 5340).

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[wyszukiwarka]` = widziałem tylko opis w wynikach wyszukiwania. `[z pamięci]` = bez źródła. `[policzone]` = uruchomiłem kod. `[pomiar]` = zmierzyłem na klatkach filmu. `[ocena]` = moja decyzja albo dobrana wartość. Skróty filmów (CAM-PZ, LTH-1 itd.) są w [research/08](08-zachowanie-belek.md).

## 1. W skrócie

1. **Jedno ujęcie, od razu zwolnione, od 2 do 4 sekund.** Prawdziwe załamanie trwa od 0,6 do 1,5 s, a samo pęknięcie kilka milisekund. W prawdziwym tempie nikt nie zobaczy, co puściło pierwsze.
2. **Tempo zależy od ruchu.** Najwyżej 10 razy wolniej, gdy coś pęka, i prawdziwe tempo, gdy belka powoli siada. Przy obrazie stoi „8 razy wolniej”.
3. **Ruch liczy fizyka, a nie animator.** Części mają masę, pręty płyną i zrywają się, strzemiona puszczają po kolei. Miejsce pęknięcia jest zawsze to samo, które podaje próba do zniszczenia.
4. **Najpierw pytanie „Gdzie pęknie?”, potem animacja.** Samo oglądanie prawie nie uczy: w badaniu na zajęciach z fizyki dało 24% dobrych wyjaśnień, a brak pokazu 22%. Zgadywanie przed pokazem pomaga ([research/16d, rozdział 7](16d-potrzeby-dowody.md)). Pytanie znika po jednym kliknięciu.
5. **Całość rusza dopiero po puszczeniu obciążenia** i tylko wtedy, gdy belka przeszła z „niesie” na „pęka”. W trakcie przeciągania nigdy.
6. **Belka, która nie spełnia normy, zwykle nie pęka.** Pęka dopiero wtedy, gdy próba na średnich wytrzymałościach daje mnożnik do 1. Tych dwóch rzeczy nie wolno pomylić ani w obrazie, ani w zdaniu.
7. **Skręcenie przed zniszczeniem jest za małe, żeby je zobaczyć** (belka balkonowa: 0,05° pod obciążeniem z projektu). Powiększamy je okrągłą liczbą, tu 100 razy, i piszemy to przy obrazie.

## 2. Jak robią to inni

### Gry i narzędzia

| Program | Co robi | Co z tego bierzemy |
|---|---|---|
| Poly Bridge 2 | Zwolnienie do 20% i 50%, pauza, powtórka. Klawisze `,` `.` `P` `T` ([opis klawiszy](https://www.magicgameworld.com/poly-bridge-2-pc-keyboard-controls-shortcuts-guide/)) `[wyszukiwarka]` | Pięć i dwa razy wolniej to wartości, do których ludzie są przyzwyczajeni. Pauza i powtórka muszą być |
| Poly Bridge | Kolor od zielonego do czerwonego przed pęknięciem, zapis powtórki do 30 s ([instrukcja](https://steamcdn-a.akamaihd.net/steam/apps/367450/manuals/ManualPFDable.pdf?t=1567634023)) `[sprawdzone]` | Ostrzeżenie jest przed pęknięciem. U nas robi to mapa wytężenia i rysy, które już są |
| Bridge Stress Test | Klawisz R odtwarza zawalenie w zwolnieniu i wskazuje pierwszy element, który puścił ([strona](https://antgames.ai/play/bridge-stress-test/)) `[sprawdzone]` | Najważniejsze pytanie po zawaleniu brzmi „co puściło pierwsze”. Dlatego zdanie nazywa pierwsze zdarzenie |
| LS-PrePost (LS-DYNA) | Zakres klatek, prędkość, klatki pośrednie, chowanie elementów usuniętych z obliczeń ([instrukcja](https://www.dynasupport.com/manuals/additional/ls-pre-post-v1.0-manual)) `[sprawdzone]` | Suwak czasu ze znacznikami zdarzeń. Usuwania elementów nie bierzemy: beton, który znika, wygląda nieprawdziwie |
| Extreme Loading (AEM) | Części połączone sprężynami, które pękają. Krok 1 ms przez 5 do 10 s ([artykuł](https://www.jes.or.jp/mag/stem/Vol.74/documents/Vol.74,No.6,p.166-176.pdf), [opis metody](https://en.wikipedia.org/wiki/Applied_element_method)) `[sprawdzone]` | Ta sama zasada: sztywne części i złącza. Kawałki spadają, a nie znikają |

### Co wygląda prawdziwie, a co jak kreskówka

- **Tempo zdradza wielkość.** Spadanie z tej samej wysokości trwa zawsze tyle samo, więc za szybki albo za wolny ruch zmienia pozorną wielkość. Modele filmuje się z prędkością większą o pierwiastek ze skali ([wzór](https://www.cinematography.net/edited-pages/MiniatureFormula.htm)) `[sprawdzone]`. Wniosek: zwolnienie trzeba podpisać, bo inaczej belka wygląda na dużo większą.
- **Zwolnienie działa tylko w chwili pęknięcia.** Montażyści zwalniają sam rozbłysk, a potem przyspieszają ([Barnstorm VFX](https://melmagazine.com/en-us/story/why-does-slow-motion-make-everything-look-cooler)) `[sprawdzone]`. Stąd tempo zależne od ruchu.
- **Beton się nie odbija.** Współczynnik odbicia betonu o beton to ok. 0,18 ([pomiar](https://open.library.ubc.ca/media/stream/pdf/24/1.0167542/1)) `[sprawdzone]`. Na LTH-1 belka po uderzeniu od razu leży `[pomiar]`. Sprężyste podskoki to pierwszy znak kreskówki.
- **Jedna rysa, a nie sto kawałków.** Na żadnym z filmów belka się nie rozsypuje. Pęka w jednym miejscu, reszta zostaje cała, a odpada kilka dużych kawałków otuliny.
- **Pęknięcie widać między dwiema klatkami.** CAM-SC, DTU-S i UDES-NZ: najwyżej 40 ms `[pomiar]`. Powoli rosnąca ukośna rysa bez strzemion jest nieprawdziwa.
- **Kamera stoi.** Na wszystkich filmach z prób stoi na statywie, a ruch belki czyta się względem tła. Trzęsienie obrazu, błysk i pył na cały ekran niczego nie wyjaśniają.

## 3. Fizyka `ruchZniszczenia`

```ts
ruchZniszczenia(model: Model, proba: Proba, opcje?: OpcjeRuchu): PrzebiegZniszczenia
```

Funkcja jest czysta: ten sam projekt daje wynik identyczny co do bitu. Nie używa zegara ani losowania. Drobne nierówności biorą się z ziarna liczonego z danych belki.

### Model

Belka dzieli się na sztywne części tam, gdzie próba ją łamie. Części łączą złącza z włókien, tak jak w metodzie AEM i jej poprzedniczce RBSM (Kawai, 1978). W pierwszej klatce siły w złączach równają się siłom z ostatniego kroku próby, a belka jest ugięta tak samo, więc obraz nie skacze.

| Zjawisko | Jak liczone | Źródło |
|---|---|---|
| Miażdżenie betonu | opór spada, a energia na jednostkę powierzchni to 30 N/mm | [Carpinteri](https://staff.polito.it/alberto.carpinteri/papers/956_CARPINTERI__MOD.pdf) `[sprawdzone]` |
| Pręt w pęknięciu | wydłuża się razem z poślizgiem w betonie, a zrywa się przy ok. 35-krotnym poślizgu z chwili płynięcia | Zhao i Sritharan, ACI SJ 104(2) 2007: 30 do 40 razy `[sprawdzone]`, wzór na sam poślizg `[z pamięci]` |
| Pręt zginany poprzecznie | przegub plastyczny po obu stronach rysy | [efekt klockujący](https://link.springer.com/article/10.1617/s11527-023-02182-0) `[sprawdzone]` |
| Tarcie w rysie ukośnej | maleje, gdy rysa się rozwiera | [MCFT](https://link.springer.com/article/10.1007/s43452-022-00488-4) `[sprawdzone]` |
| Strzemiona | każde osobno, zrywa się po wyczerpaniu wydłużenia | jak pręt |
| Skręcanie | opór spirali: ramiona strzemion i pręty podłużne | silnik, `nieliniowa/skrecanie.ts` |
| Podłoga i podpory | nie ciągną, tylko pchają. Uderzenie bez odbicia | LTH-1 `[pomiar]` |
| Obciążenie | ma masę i jedzie z belką. Zsuwa się z części przechylonej o ponad 0,5 rad (29°) | `[ocena]` |

Krok jest stały, najwyżej 0,2 ms, i krótszy, gdy złącze jest sztywne. Wynik ma 240 klatek na sekundę prawdziwego czasu.

### Przegub, łyżwa, teleskop i sprężyna

| Co | Jak liczone | Źródło |
|---|---|---|
| Przegub | dwa punkty, po jednym w każdej części, zostają w jednym miejscu. Obrót jest wolny, z małym tarciem w sworzniu | więzy na prędkościach, rozwiązywane razem z podporami `[ocena]` |
| Łyżwa | części mają ten sam obrót i nie rozsuwają się wzdłuż, a w poprzek mijają się swobodnie | jak wyżej |
| Teleskop i przegub przesuwny | wzdłuż wolno się wysunąć o 0,35 h, potem trzyma trzpień | `[ocena]` |
| Zamknięcie szczeliny | przegub ma szparę 0,09 h. Gdy krawędzie się zetkną, przy ok. 10°, części dalej obracają się razem | geometria, bez odbicia |
| Łyżwa na końcu belki | to oś symetrii, więc po drugiej stronie pęknięcia stoi lustrzane odbicie części | połowa belki uderza o podłogę po 0,63 s, cała też po 0,63 s `[policzone]` |
| Podpora sprężysta | podkładka na sprężynie: zaczyna od R/k, ugina się, a gdy belka ją puści, wraca. Tłumienie 5%, jak w gumowym łożysku | `[ocena]` |

Przegub w ruchu się nie psuje. Siła w sworzniu może wyjść większa, niż zniósłby prawdziwy.

Krok jest tu stały tylko do chwili, w której przełomy się rozejdą. Potem nie ma już sztywnego złącza i krok rośnie do 0,2 ms. Jedenaście układów z testów liczy się od 5 do 36 ms, a najdłużej belka ścinana tuż przy przegubie `[policzone]`.

**Obciążenie.** Próba kończy się, gdy puści pierwszy przekrój, a belka ciągła potrafi jeszcze wtedy wisieć. Dlatego obciążenie rośnie od 1,05 obciążenia niszczącego co 15%, aż belka naprawdę spadnie, najwyżej osiem razy. Można podać własne `mnoznik` albo tłok prasy (`obciazenie: 'silownik'`), który przestaje pchać, gdy belka ucieka.

### Sprawdzenia `[policzone]`

| Warunek | Wynik |
|---|---|
| Energia nie bierze się znikąd | w rodzajach od a do i przyrost do 0,1%. W 196 losowych belkach prostokątnych najwyżej 0,8% energii, którą belka traci |
| Części nie wchodzą w siebie | w rodzajach od a do i do 12 mm, a przy miażdżeniu w belce z nadmiarem prętów 31 mm. Dwuteownik 40 mm, belka ciągła garażu 71 mm |
| Miejsce zgodne z silnikiem | wszystkie z 200 losowych belek: prostokątne, teowe, dwuteowe i skrzynkowe |
| Odpada tyle betonu, ile ubyło | dwuteownik i skrzynka: od 90 do 105%, żaden kawałek nie pochodzi z otworu |
| Dwa razy krótszy krok | zmiana poniżej 2% drogi we wszystkich rodzajach od a do i. Ze 196 losowych belek 22 przekraczają 2% (największe to belki ciągłe, w których o wyniku decyduje kolejność uderzeń) |
| Swobodny spadek | zgodny ze wzorem |
| Dwa pręty na przegubach (podwójne wahadło) | kąty przez 0,6 s zgodne ze SciPy do 0,0004 rad |
| Belki z przegubem, łyżwą, teleskopem i sprężyną, 11 układów | energia rośnie najwyżej o 0,2% tej, którą belka traci. Połączenia rozchodzą się najwyżej o 1,5 mm, a wszystko kończy w spoczynku |
| Losowe układy podpór i przegubów, 90 ziaren | żadnej pustej liczby, energia rośnie najwyżej o 4% straconej |
| Belki bez połączeń i sprężyn | te same wyniki co do bitu co przed dodaniem przegubów, 249 projektów |
| Czas liczenia | mediana 8 ms, 9 na 10 belek do 53 ms, najgorsza 170 ms. **15 ze 195 losowych belek przekracza 50 ms**, z przykładów programu tylko garaż (75 ms) |
| Pierwsze liczenie po wejściu na stronę | do 135 ms, bo przeglądarka dopiero tłumaczy kod |

Wniosek z dwóch ostatnich wierszy: liczyć poza głównym wątkiem (krok 4 w rozdziale 9).

Wszystkie sprawdzenia oprócz 196 losowych belek z krótszym krokiem i czasu dla losowych belek są w `zniszczenie.test.ts` (71 testów). Tamte liczą `.tmp/zniszczenie/losowe.sh` i `czasy200.ts`.

### Kształt przekroju

Moduł nie zna kształtów. Szerokość bierze z `geometria.szerokosc(y)`, a odłamki tnie według `geometria.kawalki`, więc pod półką są tak szerokie jak środnik, a w skrzynce omijają otwór. Rysa spiralna owija zewnętrzne boki środników (`szerokoscSrodnikow`), bo w skrzynce `bw` to suma ścianek. Prototyp buduje ściany z `obrys` i `otwor`, a przełom z `kawalki`. Obejrzałem dwuteownik, skrzynkę i belkę teową: `.tmp/zniszczenie/zrzuty/inne.jpg`.

## 4. Rodzaje zniszczenia

Czas prawdziwy to czas od pierwszego pęknięcia do bezruchu. Czas na ekranie jest po zwolnieniu.

| | Rodzaj | Belka | Miejsce | Kolejność | Prawdziwy / na ekranie |
|---|---|---|---|---|---|
| a | zginanie, stal płynie | stropowa, 6 m | 2,48 m | beton się kruszy; 0,32 s odpada; 0,65 s podłoga | 0,99 / 2,6 s |
| b | za mało prętów | 2 pręty 8 mm | 2,70 m | jedna rysa; 0,22 s pręty; 0,46 s podłoga | 0,68 / 2,5 s |
| c | za dużo prętów | 10 prętów 28 mm | 3,00 m | nagłe miażdżenie; 0,06 s odpada; 0,37 s podłoga | 0,77 / 3,1 s |
| d | ścinanie bez strzemion | siła blisko podpory | 1,13 m | ukośna rysa; 0,02 s otulina; 0,33 s podłoga | 0,58 / 3,0 s |
| e | ścinanie ze strzemionami | rzadkie cienkie strzemiona | 1,24 m | rysa się rozwiera; 0,20 s strzemiona; 0,47 s podłoga | 0,72 / 2,8 s |
| f | skręcanie | balkonowa, przykład B3 | przy ścianie, 4,20 m | spirala; 0,28 s naroże; 0,49 s strzemiona; obrót 46° | 1,51 / 2,6 s |
| g | wspornik | galeria, przykład B4 | nasada, 0 m | beton od spodu; 0,45 s odpada; 0,72 s podłoga | 1,08 / 2,3 s |
| h | belka ciągła | dwa przęsła | 2,20 m, potem 4,88 m | przęsło; 0,33 s podpora; 0,77 s pręty; 1,07 s podłoga | 1,48 / 3,9 s |
| i | bez prętów | sam beton | 1,80 m | rysa przez całą wysokość; 0,34 s podłoga | 0,64 / 2,6 s |

## 5. Porównanie z filmami

Klatki filmów mają różne licencje. Leżą tylko w `.tmp/zniszczenie/porownanie/` i nie wolno ich użyć w programie. Każdy plik ma u góry film, a pod nim prototyp w tej samej chwili. Dla każdego filmu zbudowałem podobną belkę. Gdy opis filmu nie podaje wymiarów (LTH-1, UDES-NZ, WSP-2, UNI-16), przyjąłem je z proporcji obrazu. CAM-PRZ dostała grubsze pręty i słabszy beton, żeby zniszczyła się tak jak na filmie. Tłok jest szybszy niż w laboratorium, np. w CAM-PZ 4 razy. Porównuję więc kształt, miejsce i kolejność, a nie siły ani tempo narastania.

| | Film | Na filmie `[pomiar]` | W prototypie `[policzone]` | Zgodność |
|---|---|---|---|---|
| a | CAM-PZ | dwie proste połowy i jedno załamanie, przybyło 48 mrad w 9,5 s, miejsce 0,425 L | dwie proste połowy i jedno załamanie, miejsce 0,336 L (pod siłą) | **Kształt tak.** Miejsce różni się o 0,09 L. Między siłami moment jest stały, więc każde miejsce jest tak samo prawdopodobne. Prototyp zrzuca więcej betonu |
| b | LTH-1 | rysa 0,453 L, od otwarcia do podłogi ok. 0,2 s, kąty 25° i 20°, bez odbicia | rysa 0,463 L, od zerwania pręta do podłogi 0,08 s, kąty 16° i 14°, bez odbicia | **Tak**, z mniejszym końcowym kątem, bo na filmie belka zsuwa się z podpór |
| c | CAM-PRZ | nagłe miażdżenie obok środka, sypie się pył, belka zostaje na podporach | nagłe miażdżenie w 0,336 L, kąt 2,4°, belka zostaje na podporach | **Tak.** Na filmie leci drobny gruz, u nas większe kawałki |
| d | CAM-SC | rysa w jednej klatce, klin podskakuje do 16° w 0,08 s i 30° w 0,2 s, potem spada | rysa 39°, klin podskakuje do 7° w 0,04 s i wraca | **Częściowo.** Kierunek i chwila się zgadzają, podskok jest ok. 4 razy mniejszy. U nas trzymają go pręty górne. Bez nich wychodzi ok. 30° |
| e | TOR-2P | rysa 39°, szerokość 4,5 do 8,5 mm, siła spada schodkami po zerwaniu strzemion | rysa 40°, strzemiona zrywają się po kolei od 0,57 s | **Tak** |
| f | UNI-16 | spirala 35°, obrót 10 do 20°, odpada naroże, rysa bliżej wolnego końca | spirala 33°, obrót 11°, odpada naroże, rysa bliżej utwierdzenia | **Kształt tak, miejsce nie.** Moment skręcający jest stały na całej długości, więc o miejscu decyduje przypadek |
| g | WSP-2 | wolna część zostaje prosta i obraca się wokół nasady | to samo, od 1,2° do 7,2° | **Tak** |
| i | UDES-NZ | rysa w jednej klatce przez całą wysokość, szpara ok. 0,08 h, belka zostaje na podporach pod kątem 2 do 3° | ta sama rysa, szpara 0,06 h po 0,08 s, potem belka spada | **Początek tak, koniec nie.** Prasa i tarcie podpór zatrzymały belkę na filmie. U nas podpora przesuwna jest prawie bez tarcia |

Belki ciągłej (h) nie mam z czym porównać: na żadnym z filmów z research/08 nie widać całego zawalenia. Opieram się na kolejności przegubów z silnika.

**Pęknięcie prętów na filmach.** Na żadnym nagraniu nie widać go na pewno (research/08, rozdział 6), więc chwila zerwania pręta jest tylko policzona.

## 6. Sposób pokazania

Zbudowałem trzy wersje na tych samych danych.

| Wersja | Czas | Ocena |
|---|---|---|
| 1. Naprawdę, potem wolno | 5 do 6 s | Odrzucona. Pierwsze przejście trwa 0,6 s i nikt z niego nic nie wynosi, a drugie powtarza to samo |
| **2. Od razu wolno** | 2 do 4 s | **Wybrana.** Jedna rzecz, jeden raz. Widać kolejność, a podpis mówi, ile razy wolniej |
| 3. Suwak obciążenia | tyle, ile użytkownik chce | Dobra, ale w widoku „Próba”. Tam ludzie szukają granicy, a na belce tylko sprawdzają swoje obciążenie |

### Wartości wersji 2

- **Zwolnienie:** najwyżej 10 razy. Na ekranie nic nie rusza się szybciej niż 0,45 m/s. Powolne siadanie leci w prawdziwym tempie. Zmiany tempa są wygładzone w oknie 0,06 s, bo skok wygląda jak zacięcie. Kod: `proto/tempo.ts`.
- **Dojście:** 0,9 s od 55% obciążenia do pęknięcia. Pokazuje rysy i ugięcie, które rosną przed zniszczeniem.
- **Prawdziwa skala.** Ugięcie i skręcenie, wcześniej powiększone, tuż przed pęknięciem wracają do 1:1. Samo pęknięcie nigdy nie jest powiększone.
- **Co się nie rusza:** kamera, podpis i przyciski. Rusza się tylko belka, jej obciążenie i kawałki.

Czemu animacja, a nie gotowy stan końcowy? Zawalenie ogląda się rzadko i ma ono wyjaśnić przyczynę, a ta kryje się w kolejności: czy pierwszy puścił beton, pręt czy strzemię. Przy zdarzeniu, które wraca przy każdym ruchu suwaka, animacja by przeszkadzała, i dlatego przy powtórkach jej nie ma (rozdział 7).

## 7. Zasady działania

### Najpierw pytanie: gdzie pęknie?

Badanie, z którego to pochodzi, dotyczyło pokazów na wykładach z fizyki, a nie belek. Zgadujący przed pokazem trafniej opisywali potem wynik: 77% wobec 61% (D40 w research/16d). Przeniesienie na belki to `[ocena]`, ale kosztuje tylko jedno kliknięcie.

1. **Belka zatrzymuje się w ostatniej chwili, w której jeszcze niesie.** Jest ugięta i porysowana. Zdanie mówi tylko „Belka pęknie. Gdzie?”, bez miejsca i powodu.
2. **Mapa wytężenia gaśnie,** a lista warunków i przekrój nie wskazują miejsca, bo zdradziłyby odpowiedź.
3. **Użytkownik wskazuje miejsce na belce.** Pod kursorem jedzie pionowa obwódka przekroju, ta sama co przy wyborze przekroju. Klik albo puszczenie palca zatwierdza. Z klawiatury: strzałki przesuwają o 10 cm, Enter zatwierdza.
4. **Obok stoi przycisk „Pokaż od razu”.** To samo robi Escape. Pominięcie zapamiętujemy do zamknięcia strony, więc kto liczy w biurze, widzi pytanie raz. Pytanie wraca po kliknięciu „Zgadnij” obok „Obejrzyj od początku”.
5. **Belka pęka,** a cienka obwódka zostaje we wskazanym miejscu.
6. **Na końcu różnica jednym zdaniem:** „Twój wybór: 3,00 m. Pękła w 1,13 m, bo tam siła ścina belkę, a strzemion nie ma.” Bez punktów, bez czerwieni i zieleni.

**Co jest trafieniem.** Miejsce do pół wysokości belki od pęknięcia albo w zasięgu ukośnej rysy. Dobre jest też każde miejsce, w którym obciążenie jest prawie takie samo: moment co najmniej 97% momentu w miejscu pęknięcia, przy tych samych prętach, a przy skręcaniu tak samo moment skręcający. Między dwiema siłami albo na skręcanym wsporniku o miejscu decyduje przypadek (CAM-PZ, UNI-16), więc program nie może mówić „źle”. Mówi wtedy: „Mogła pęknąć także tutaj”.

**Powód w ostatnim zdaniu** zależy od `mechanizm`:

| `mechanizm` | „Pękła w … m, bo …” |
|---|---|
| `zginanie` | tam zgina się najmocniej, a pręty już się wydłużyły |
| `zerwaniePretow` | tam zgina się najmocniej, a prętów jest za mało |
| `wykruszenie` | tam zgina się najmocniej, a beton puścił przed prętami |
| `scinanieBezStrzemion` | tam siła ścina belkę, a strzemion nie ma |
| `scinanieZeStrzemionami` | tam siła ścina belkę, a strzemiona są za słabe albo za rzadkie |
| `skrecanie` | tam belka skręca się najmocniej |
| `pekniecieBezPretow` | tam zgina się najmocniej, a prętów nie ma |

Zdanie `zginanie` dotyczy pierwszego pęknięcia. Gdy w belce ciągłej puszcza potem drugi przekrój, mówi o tym zdanie przy suwaku czasu.

### Animacja

**Kiedy rusza.** Po puszczeniu obciążenia, podpory albo suwaka i po zatwierdzeniu liczby. Warunek: przed zmianą belka niosła, a teraz `proba.mnoznikGraniczny ≤ 1` na średnich wytrzymałościach. W trakcie przeciągania belka tylko się ugina i rysuje. Animacja czeka na wskazanie miejsca albo „Pokaż od razu”. Gdy pytanie jest już pominięte, rusza sama.

**Kolejne zmiany.** Belka już pękła, a użytkownik dalej zmienia obciążenie: od razu stan końcowy, bez animacji. Gdy znowu niesie: od razu cała belka, bez składania się z kawałków, bo beton się nie skleja.

**Przerywanie.** Każde chwycenie czegokolwiek, zmiana danych i Escape kończą pytanie albo animację w tej samej klatce. Klik „Zatrzymaj” zatrzymuje, a „Odtwórz” rusza z tego samego miejsca. Odtwarzanie nie blokuje niczego na stronie.

**Przewijanie.** Suwak czasu z kreską przy każdym zdarzeniu. Chwycenie zatrzymuje odtwarzanie. Strzałki przechodzą między zdarzeniami, spacja zatrzymuje i rusza.

**Cofanie.** Cofa się projekt, nie animacja. Po cofnięciu belka jest od razu cała.

**Ograniczony ruch** (`prefers-reduced-motion`): pytanie jest takie samo, a po nim od razu stan końcowy i to samo zdanie. Strzałki przełączają zdarzenia jako nieruchome obrazy.

**Zdanie odpowiedzi** nazywa pierwsze zdarzenie zwykłymi słowami, na przykład „Belka pęka: beton pod siłą się kruszy”. Kolejne zdania z `chwile` stoją przy suwaku czasu i zmieniają się razem z obrazem. Tekst dla czytnika ekranu podajemy raz, na końcu, a nie przy każdym zdarzeniu.

**Pęka a nie spełnia normy.** Gdy wynik normowy jest przekroczony, ale próba daje więcej niż 1, belka zostaje cała, a zdanie mówi „Belka nie spełnia normy, choć by nie pękła”. Bez tego użytkownik uzna, że program się zepsuł.

**Kamera.** Stoi. Rusza się tylko wtedy, gdy miejsce upadku wypada poza kadr, i to przed pęknięciem, w czasie dojścia. Gdy użytkownik sam ustawił kamerę, nie rusza się nigdy.

**Telefon.** Ta sama animacja. Suwak czasu ma 44 px wysokości dotyku. Zwolnienie i zdanie są pod obrazem, a nie na nim. Kadr mieści całą belkę i podłogę.

**Ktoś, kto nigdy nie widział pękającej belki,** ma po pokazie odpowiedzieć na trzy pytania: gdzie, co puściło pierwsze i co potem. Obraz pokazuje pierwsze, zdanie drugie, a kreski na suwaku trzecie. Słów „przegub”, „redystrybucja” i „ciągliwość” tu nie ma.

## 8. Skręcenie, zanim belka pęknie

| Belka balkonowa (B3) | Prawdziwy kąt | Powiększenie |
|---|---|---|
| obciążenie z projektu | 0,91 mrad = 0,05° | 100 razy |
| tuż przed zniszczeniem | 6,6 mrad = 0,38° | 20 razy |

- **Mnożnik:** `powiekszenieSkrecenia(katSkrecenia)` zwraca 1, 2 albo 5 razy potęgę dziesięciu, tak żeby na ekranie wyszło od 3 do 8°. Mniejszego kąta nie widać, a przy większym belka wygląda na zniszczoną.
- **Stały w czasie przeciągania.** Zmienia się dopiero po puszczeniu, bo inaczej większe obciążenie mogłoby wyglądać na mniejsze skręcenie.
- **Podpis:** „Skręcenie 0,05°, na obrazie 100 razy większe”. Najpierw prawda, potem powiększenie. Ugięcie ma własny mnożnik i własny podpis.
- **Gdy belka się nie skręca** (poniżej 0,01 mrad), funkcja zwraca `null` i nie ma podpisu.
- **Na bryle:** każdy przekrój obraca się wokół swojego środka ciężkości o kąt z `katSkrecenia[i]`, razem z prętami i strzemionami. W prototypie robi to karta graficzna.
- **Na rysunku przekroju:** szary obrys nieobrócony, na nim ciemny obrócony (`obrocPrzekroj`). Obok kąt w stopniach z dwiema cyframi po przecinku i mnożnik. Pręty obracają się razem z obrysem. Wymiary zostają przy szarym.

## 9. Podłączenie do sceny

Kroki po kolei. Aplikacja ma już miejsce na to zdarzenie: `useWidok.pekniecie` ze zdaniem i funkcją `odtworz`, a `Odpowiedz.tsx` pokazuje z niego przycisk „Obejrzyj od początku”.

1. **`pakiety/silnik/src/index.ts`:** dopisać `export * from './zniszczenie/index.ts';`.
2. **Nowy `aplikacja/web/src/scena/rozpad.ts`:** przenieść `proto/bryla.ts` i `proto/tempo.ts`. Zostaje w nim budowa ścian z `obrys` i `otwor` oraz przedłużenie każdej części prosto za jej koniec, bo bez niego na zgniocie widać szparę. Shadery światła i betonu wziąć ze `shadery.ts`, bo w prototypie są kopią. `proto/zbrojenie.ts` pominąć, bo to kopia `scena/zbrojenie.ts`.
3. **`scena/Zawartosc.tsx`:** nowy składnik `<Rozpad>` obok `<Beton>`, `<Prety>` i `<StrzemionaTypu>`. Przed pęknięciem widać zwykłą belkę, od klatki `t = 0` tylko `Rozpad`. Dzięki temu na całej belce nie ma szwów w miejscu przyszłych kawałków. Obie wersje mają w tej klatce to samo położenie.
4. **Nowy `stan/zniszczenie.ts`:** próba i ruch w Web Workerze, z wynikiem zapamiętanym po referencji projektu, tak jak w `stan/analiza.ts`. Po wczytaniu strony policzyć raz przykładową belkę w wolnej chwili, żeby pierwszy raz nie trwał 130 ms.
5. **Wyzwalanie w `stan/zniszczenie.ts`:** słuchać `useProjekt`. Gdy `gest === null` i projekt się zmienił, sprawdzić `mnoznikGraniczny ≤ 1`. Przejście z „niesie” na „pęka” ustawia `pekniecie = { zdanie, odtworz }` i pokazuje pytanie, a gdy jest pominięte, rusza animację. Każda inna zmiana ustawia od razu stan końcowy albo `null`.
6. **Pytanie „Gdzie pęknie?”:** nowe pole `pytanie: { x: number | null } | null` w `stan/widok.ts`. `powloka/Odpowiedz.tsx` pokazuje wtedy „Belka pęknie. Gdzie?” i „Pokaż od razu” zamiast powodu. `scena/index.tsx` podaje `mapa="brak"`, a `onX` zatwierdza wybór zamiast otwierać przekrój. Obwódkę daje istniejący `UchwytPrzekroju` z `scena/Nakladki.tsx`. Nowa czysta funkcja `trafienie(model, proba, x)` obok `ruchZniszczenia` sprawdza warunki z rozdziału 7. Jej jeszcze nie ma.
7. **`scena/Bryla.tsx`:** nowy props `rozpad: { przebieg, t } | null`. Czas trzyma `ref`, a nie stan Reacta, i co klatkę zmienia tylko uniformy. Gdy nic się nie dzieje, scena nie rysuje klatek (`invalidate`, jak dziś).
8. **`scena/useMysz.ts` i `Kamera.tsx`:** chwycenie elementu i zdarzenie `controlstart` kończą odtwarzanie. Przeciąganie obciążenia zaczyna się wtedy od całej belki.
9. **`scena/obciazenia.ts`:** strzałki jadą z częścią, na której stoją, i znikają, gdy ta przechyli się o ponad 0,5 rad. Podpory przesuwne przechylają się razem z końcem belki.
10. **`scena/kadr.ts`:** kadr z miejscem do podłogi (`przebieg.podloga`) tylko wtedy, gdy `most.widok !== null`, czyli użytkownik nie ustawił kamery sam.
11. **`przekroj/Rysunek.tsx`:** drugi obrys i podpis kąta według rozdziału 8. **`scena/Ustawienia.tsx`:** podpis powiększenia skręcenia przy podpisie ugięcia.
12. **`proba/index.tsx`** (dziś pusty): ten sam `Rozpad` z suwakiem obciążenia, czyli wersja 3.
13. **Testy przeglądarkowe:** w trakcie przeciągania nie ma ani pytania, ani animacji; po puszczeniu jest pytanie; „Pokaż od razu” i wskazanie ruszają animację; chwycenie ją przerywa, cofnięcie składa belkę, a ograniczony ruch pokazuje od razu koniec. Gotowy wzór: `.tmp/zniszczenie/proto/przerwania.mjs`, 11 z 11 przechodzi.

Klatka prototypu z kartą graficzną trwa 1,1 do 2,2 ms (95% klatek do 4,3 ms, okno 1440 × 900 przy podwójnej gęstości) `[policzone]`.

## 10. Co jest fizyką, a co ilustracją

| Fizyka | Ilustracja |
|---|---|
| miejsce, kształt i kąt pęknięcia (z próby) | nierówność przełomu i podział na kawałki |
| ruch części, prędkości i czasy | obrót kawałków w locie i drobne okruchy |
| kolejność: beton, pręty, strzemiona, podpora | łagodny łuk odsłoniętych prętów |
| głębokość miażdżenia i ilość odpadłego betonu | po której stronie odpada naroże |
| obrót przy skręcaniu | tempo narastania obciążenia przed pęknięciem |
| | podskok klina: 35% zmagazynowanej energii `[ocena]` |

W programie wystarczy jedno zdanie pod suwakiem czasu: „Ruch jest policzony, a kształt odłamków przykładowy”.

## 11. Ograniczenia

1. Ruch jest płaski, a skręcenie to osobny obrót wokół osi. Belka nie przewraca się na bok.
2. Podnoszenie betonu przy zgniataniu i podskok klina przy ścinaniu są słabsze niż na filmie CAM-SC.
3. W belkach ciągłych po uderzeniu o podłogę dalszy ruch zależy od kolejności uderzeń. Miejsce pierwszego pęknięcia jest pewne, a końcowe ułożenie jest jednym z możliwych.
4. Ze 196 losowych belek 6 nie zawala się mimo ośmiu prób zwiększania obciążenia (do 2,8 obciążenia niszczącego), wszystkie ciągłe, ze wspornikiem albo utwierdzone po obu stronach. `zawalona: false` mówi o tym wprost, a ostatnie zdanie brzmi wtedy „Belka zatrzymała się nad podłogą”.
5. Strzemion półek (`zbrojenie.polki`) nie ma w pęknięciu ani w obliczeniach, ani na rysunku. Pręty w półkach są.
6. Podłoga jest umowna: na tyle nisko, żeby belka miała dokąd spaść, i na tyle wysoko, żeby zmieściła się w kadrze (`domyslnaPodloga`).
