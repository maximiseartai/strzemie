# Interfejs Strzemienia

Podstawa: badanie nowoczesnych interfejsów (układ, paski, nazwy i ikony), a w tym, czego ono nie mówi, przegląd narzędzi i głosy z branży.
Przy sprzeczności wygrywa ten plik.

## Zmiany względem rekomendacji

| Temat | Decyzja | Powód |
| --- | --- | --- |
| Widok startowy | `3D`: sama bryła, bez schematu i bez wykresu | Zleceniodawca stawia bryłę na pierwszym miejscu, a dwa rysunki tej samej belki to tłok. Schemat należy do wykresów, bo dzieli z nimi oś x |
| Kolory wykresów | Wszystkie wykresy i mapy na bryle mają jedną rampę `--dane-1` do `--dane-3`. E_d ciągła w `--dane-3`, R_d przerywana w `--tekst-2` | Na każdym wykresie jest jedna wielkość, a nazywa ją tytuł. Drugi kolor niczego by nie dodał, a kazałby szukać legendy. Wyjątek to stany w metodach: M₁, M₂, M₃ i M_P mają po jednym kolorze i jednej kresce na wykresie, w tabeli i pod symbolem we wzorze, bo student szuka tam tego samego stanu w kilku miejscach |
| Rozciąganie i ściskanie | `--rozciaganie` pomarańczowy, `--sciskanie` niebieski. Na płaskim rysunku przekroju strefa ma jeden równy odcień, bez gradientu | Czerwony znaczy tylko przekroczenie. Jak bardzo beton pracuje, mówi wykres σ obok |
| Rzeczy do chwycenia | Tylko one są w kolorze `--chwyt` | Użytkownik od razu widzi, co może ruszyć |
| Spełnione | Nie ma koloru, także blisko granicy. Kolor pojawia się dopiero po przekroczeniu | Ekran bez problemów jest spokojny, a czerwony od razu widać. Bliskość granicy pokazuje miara i procent |
| Nie spełnia normy, a pęka | Dwie różne rzeczy i dwa różne zdania. Norma bierze wytrzymałości obliczeniowe, a pęknięcie liczy próba na średnich. Belka, która nie spełnia normy, ale uniosłaby obciążenie, zostaje na obrazie cała | Belka przeciążona o 10% względem normy zwykle nie pęka, a ktoś, kto zobaczy ją połamaną, przestanie wierzyć programowi |
| Pękanie | Rusza po puszczeniu obciążenia, nigdy w trakcie. Najpierw pytanie „gdzie?”, potem jedno zwolnione ujęcie w prawdziwej skali. Kamera i podpis stoją. Chwycenie zatrzymuje, zmiana danych kończy od razu. | Zgadywanie przed pokazem uczy, samo oglądanie prawie nie |
| Powiększenie ugięcia | Stałe dla wymiarów belki, zwykle 10 razy. Dopiero tuż nad podłogą rośnie wolniej. Skręcenie ma własne powiększenie i podany prawdziwy kąt | Większe obciążenie zawsze wygląda na większe ugięcie, a sztywny balkon na sztywny |
| Zapis | Dzieje się sam, 1,2 s po ostatniej zmianie. Góra pokazuje stan, nie przycisk | Nikt nie traci pracy i nie musi o niej pamiętać |
| Za długie liczenie | Ruch pękającej belki liczymy najwyżej 5 s, potem jedno zdanie zamiast filmu | Tak długo liczy się tylko belka nierealnie cienka, a czekający ekran wygląda na zepsuty |
| Pytanie zamiast alarmu | Warunek, który zależy od czegoś, czego nikt nie podał, jest pytaniem: nie jest czerwony, ale zostaje na liście. To samo zdanie silnika stoi na liście, w Obliczeniach i w notce | O ściankach, których nikt nie zapowiedział, program może tylko zapytać |
| Przewidywanie | Zakres z linią w środku, a obok zdanie, jak rachunek wypadł przy pomiarach | Sama linia udaje dokładność, której nie ma |
| Zapas z normy i wynik próby | W Próbie odpowiedź mówi tylko, czy belka spełnia normę, bez procentu | Dwie liczby o tym, ile belka zniesie, wyglądają na sprzeczne, choć jedna ma w sobie współczynniki bezpieczeństwa, a druga nie. Zapas jest o jedno kliknięcie dalej, na liście warunków |
| Próba do zniszczenia | Osobny widok, nie dodatek | Pokazuje kolejność: rysa, uplastycznienie, zniszczenie. Pozwala porównać program z badaniem laboratoryjnym |
| Dobór zbrojenia | Jest, jako podpowiedź przy niespełnionym warunku, z uzasadnieniem. Nigdy nie zmienia belki sam | Projektant go potrzebuje, a student widzi skutek po zastosowaniu i może cofnąć |
| Skąd ta liczba | Wynik kroku w Obliczeniach da się kliknąć. Lewy pasek pokazuje jeden poziom źródeł naraz, każdy wiersz prowadzi głębiej, a na końcu stoi pole do zmiany. Kroki spoza drogi cichną, bryła wskazuje przekrój i obciążenie. Droga zostaje przy zmianie widoku, a Esc wraca o poziom | Cała droga podciągu to kilkadziesiąt liczb. Naraz nikt by jej nie przeczytał, a po jednym poziomie każda liczba tłumaczy się sama |
| Motyw ciemny | Poza pierwszą wersją | Mniej, ale dopracowane |

## Stopniowe odsłanianie

Najważniejsza zasada, nadrzędna wobec reszty tego pliku. Zleceniodawca ocenił pierwszą wersję jako zbyt tłoczną.
Osoba, która otwiera program pierwszy raz, ma zobaczyć belkę, obciążenie i jedną odpowiedź. Reszta pojawia się, gdy o nią poprosi.

| Poziom | Co widać | Jak się tam dochodzi |
| --- | --- | --- |
| 0, po otwarciu | Bryła z obciążeniami, jedno zdanie: czy wytrzyma i z jakim zapasem, pięć wierszy danych z bieżącą wartością | nic nie trzeba robić |
| 1, jedno pytanie | Lista warunków z procentem, jedna grupa danych, przekrój z naprężeniami, kolory i kierunek patrzenia, wykresy | jedno kliknięcie w rzecz, której dotyczy pytanie |
| 2, dlaczego | Wzory i podstawienia, tabele prętów i sił, odkształcenia, wartości wzdłuż belki, rzadziej zmieniane pola | drugie kliknięcie |
| 3, dla specjalisty | Stany obciążeń, współczynniki, kombinacje, warunki konstrukcyjne, tabela wyników | zakładka `Norma` w prawym pasku |

- Na jednym ekranie jest jedna główna rzecz. Reszta jej ustępuje rozmiarem i miejscem.
- Element, bez którego początkujący nadal rozumie ekran, nie należy do poziomu 0.
- Nic nie ginie: każda funkcja zostaje, ale schowana ma widoczne, przewidywalne wejście.
- Przekroczony warunek zawsze przebija się na poziom 0: z nazwą, miejscem i przyciskiem, który otwiera rzecz do zmiany.
- Druk nie wie więcej niż ekran. Każda liczba z opisu i z notki stoi też w Obliczeniach tego elementu, a `testy/druk-i-ekran.test.ts` porównuje je wszystkie. Dział obliczeń otwiera się po nazwie (`sprawdzenie` w `stan/widok.ts`), więc każdy przycisk może do niego zaprowadzić.
- To, co belki nie dotyczy, nie istnieje na ekranie. Skręcanie pojawia się dopiero wtedy, gdy coś ją skręca, drugi kierunek dopiero wtedy, gdy coś działa w bok, a nowe grupy warunków (pożar, zmęczenie) dopiero po włączeniu.
- Ta sama liczba stoi na ekranie w jednym miejscu.
- Miejsce, w którym nie ma czego pokazać, to `Pusto` z `ui/`: jedno zdanie i to, co można zrobić.
- Nic nie leży głębiej niż dwa kliknięcia od belki, a każda nazwa zapowiada, co się otworzy.
- Podpis pomocniczy to znak, że układ nie działa. Najpierw popraw układ.

### Trzy polecenia zleceniodawcy

Obowiązują przy każdej zmianie interfejsu, nie tylko przy sprzątaniu.

1. Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.
2. Remove the 75% of this UI that's agent slop.
3. Open every page in Chrome and screenshot it. List the 5 biggest hierarchy and density problems first. One spacing scale, one type scale, max 5 color tokens, nothing outside them. No gradients. Screenshot at 1440 and 390, fix what looks off.

### Nowa funkcja na ekranie

Najpierw badanie narzędzi, które już ją mają: jak wygląda i jak się nią steruje. Bierzemy najlepsze pomysły, a wygląd, słowa, ikony i kolory zostają nasze. Nowa część ma wyglądać, jakby była w programie od początku.

## Skala wizualna

Wartości stoją tylko w `aplikacja/web/src/styl/tokeny.css`. Test `aplikacja/web/testy/styl.test.ts` zgłasza plik i wiersz, gdy ktoś użyje koloru, pisma albo grubości spoza skali, a `npm run lint` odstęp, linię, ramkę i promień. Test dostępności mierzy na każdym ekranie, w trzech szerokościach, czy sąsiednie rzeczy dzieli co najmniej 4 px i czy napisy na siebie nie wchodzą.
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
| Odstępy | 4, 8, 16, 24, 40 px | `--odstep-rzeczy` w jednej rzeczy, na przykład między liczbą a jednostką. `--odstep-kontrolki` w kontrolce i między kontrolkami jednej grupy, więc pola w kolumnie i wiersze danych stoją co 40 px. `--odstep-grupy` między grupami. `--odstep-czesci` między częściami ekranu i od jego krawędzi. `--odstep-konca` pod ostatnią rzeczą na stronie |
| Linie i ramki | 1 i 2 px | Cienka linia (`--linia`) dzieli, mocniejsza (`--linia-mocna`) oddziela wynik i nagłówek tabeli. Ramka 1 px (`--ramka-pola`) czeka na wartość, a 2 px (`--ramka-wybrana`) znaczy, że rzecz jest wybrana albo w użyciu |
| Promień | 6 px, a dla uchwytu pełne koło | Okrągłe jest tylko to, co się chwyta: uchwyt na bryle i uchwyt krawędzi paska |
| Znak | 20 px (`--znak`), kreska 1,75 | Stoi przed słowem. Strzałki i ptaszki mają 16 px z kreską 2, bo tylko dopowiadają |
| Cel | 32 px (`--cel`) | Mniejszy znak dostaje większe pole kliknięcia, a nie większy rysunek |
| Pole | 144 px (`--pole`) | Każde pole ma tę samą szerokość, dwa w wierszu dzielą ją na pół, więc wartości stoją w kolumnie |

Rzeczy, które się klika, są cztery i każda wygląda inaczej:

- znak i słowo na szarym tle (5%) coś robi, a wiersz ze znakiem prowadzi do danych,
- ciemny przycisk to jeden główny krok na ekranie,
- ramka czeka na wpisaną wartość albo wybór,
- strzałka stoi przy tym, co się rozwija.

Włączone albo rozwinięte ma tło 15%. Podkreślenie zostaje w zdaniu, przy odnośniku i objaśnianym pojęciu.
Przycisk to zawsze `Przycisk` z `ui/`, a jego `znak` jest wymagany, więc przycisku z samym tekstem nie da się napisać przez pomyłkę. Bez słowa mogą stać tylko: przełącznik lewego paska, powrót obok nazwy strony, cofnij, ponów, drukarka w węższym oknie, zamknięcie okna, kosz w wierszu listy i znacznik osi. Każdy z nich ma dymek i nazwę dla czytnika.

Wymiary są w `rem`, a progi układu w `em`, więc pismo powiększone w przeglądarce do 200% przełącza układ tak samo jak powiększenie strony. Rysunki SVG i kartki notki mają pismo w pikselach, bo liczą z niego miejsce na podpisy.

## Układ

```
[=] Belka stropowa v     3D  Wykresy  Próba  Obliczenia     cofnij ponów  Drukuj v  [=] Widok
Belka wytrzyma,     |                                       | Widok  Przekrój  Norma
zapas 37% v         |                                       |
[Ile jeszcze uniesie]                                       | Kolory na belce
Znajdź belkę      ->|              bryła                    | Rysunek na belce
Długość i podpory > |                                       | Patrz
Kształt           > ||  <- krawędź                krawędź -> ||
...                 |                 Wytężenie 0 ▬ 100%    |
```

Sterowanie stoi w trzech miejscach i każde odpowiada na jedno pytanie.

| Miejsce | Pytanie | Co tam jest | Zasady |
| --- | --- | --- | --- |
| Góra | Na co patrzę i co mogę z tym zrobić? | Nazwa belki z menu, cztery widoki, cofanie, `Drukuj`, `Widok` | Widoki stoją na środku okna i nie ruszają się, gdy ktoś ciągnie pasek ani gdy otworzy stronę z menu. Menu pod nazwą ma trzy grupy: belki, „Na studiach” i „O programie”. Stan zapisu pojawia się po pierwszej zmianie. Przy belce z linku stoi w jego miejscu „Zapisz u siebie”, a w wąskim oknie „Zapisz” |
| Lewy pasek | Co mam i czy wytrzyma? | Odpowiedź, jeden następny krok, `Znajdź belkę`, pięć wierszy danych | `Znajdź belkę` stoi zawsze w tym samym miejscu, nad danymi: kto nie ma jeszcze wymiarów, zaczyna stąd, a nie od ich wpisywania. Następny krok jest zawsze jeden: przy zapasie `Ile jeszcze uniesie`, przy przekroczeniu ciemny przycisk z rzeczą do zmiany, a obok `Zaproponuj zmiany`. Na stronie z menu zaczyna się od strzałki powrotu i nazwy strony, a dalej trzyma jej pytanie i odpowiedź |
| Prawy pasek, na życzenie | Jak na to patrzę i co jest w środku? | Zakładki `Widok`, `Przekrój`, `Norma` | Przycisk na górze otwiera `Widok`, klik w belkę `Przekrój`. Przycisk mówi, co zrobi: `Widok` albo `Schowaj`. Krzyżyka nie ma |

Na samej belce zostają chwyty i legenda, a klik w legendę otwiera `Widok`. Uchwyt przekroju ma w spoczynku słowo „Przekrój”, a w użyciu miejsce w metrach.
Wartość obciążenia rozłożonego stoi za końcem belki, nie na strzałkach. Gdy dwie się stykają, rozsuwają się, żadna nie znika. Obciążenia i podpory przeciąga się wprost, także za etykietę.

Odpowiedź to jedno zdanie, po kliknięciu lista warunków. W pasku zwykłej szerokości ma zawsze miejsce na dwa wiersze, więc dane pod nią stoją, gdy zdanie się skraca. „Nie wytrzyma” mówimy tylko o nośności. Za duże ugięcie to „wytrzyma, ale za bardzo się ugnie”. Klik w warunek prowadzi do jego obliczeń. Zdanie pod wierszem ma tylko warunek, który pyta albo wymaga zmiany na rysunku.
Dane: otwarta jest najwyżej jedna rzecz, grupa albo lista warunków. Pola zaczynają się równo z nazwą grupy, a strzałki elementów stoją w kolumnie znaków. Klik w rzecz na bryle lub schemacie otwiera jej grupę, także gdy pasek był schowany.
Klik w belkę otwiera przekrój, klik w pręt przekrój i edycję pręta.

### Paski i ich krawędzie

| | Lewy | Prawy | Prawy pod bryłą |
| --- | --- | --- | --- |
| Domyślnie | 320 px | 360 px | 320 px wysokości |
| Od, do | 280, 480 | 320, 560 | 200, 60% okna |
| Znika poniżej | 140 px | 160 px | 100 px |
| Po otwarciu programu | tak jak go zostawiono | zawsze zamknięty | zawsze zamknięty |

- Bryła leży pod paskami na całym oknie, więc jej płótno nigdy nie zmienia rozmiaru. Paski mówią kamerze tylko, ile zasłaniają (`useZasloniete` w `powloka/uklad.ts`). Dokumenty, czyli Wykresy, Próba, Obliczenia i strony z menu, stoją między paskami.
- Krawędź to linia 1 px z różowym uchwytem w połowie. Trafia się w nią w 9 px. Pod kursorem, w fokusie i w ręku cała linia jest różowa.
- Pasek idzie za ręką bez opóźnienia, trzyma się swojego minimum, a znika dopiero poniżej jego połowy i wraca w tym samym ruchu. Dwuklik przywraca szerokość domyślną. Z klawiatury: strzałki 16 px, z Shift 64 px, Home, End, a Enter chowa pasek i oddaje fokus przyciskowi na górze.
- Belka dostaje co najmniej 480 px, a w oknie węższym niż 760 px tyle, ile zostaje obok najwęższego lewego paska. Gdy brakuje miejsca, najpierw zwęża się prawy pasek, potem lewy. Zapamiętana jest szerokość wybrana, a nie ta, na którą pozwoliło ciasne okno, więc po jego poszerzeniu wraca.
- Szerokości i schowany lewy pasek pamięta przeglądarka. Uszkodzony zapis i brak dostępu do pamięci dają wartości domyślne.
- Schowany lewy pasek zostawia na górze krótką odpowiedź. Klik w nią przywraca pasek.
- Pasek wjeżdża w `--czas-okno`, a chowa się w 200 ms, po krzywej `--ease-drawer`, i kamera rusza się razem z nim. Dokument między paskami zmienia miejsce od razu, bo dane się nie animują.

Od 1100 px prawy pasek stoi z prawej, od 600 px pod bryłą, z poziomą krawędzią. W tym zakresie podpis widoku schodzi pod jego znak. Próg 600 px jest zmierzony: tam układ komputera jeszcze się mieści, a pół ekranu najmniejszego laptopa ma 638 px. Węższa strona się nie robi: kto na pół ekranu powiększy ją do 150%, przewija ją w bok, a reguła `repo/tylko-komputer` nie wpuszcza układu na telefon. Rysunek, na który zostaje mniej niż 544 px, ma mniejsze marginesy i niższe wykresy na prętach. Znacznik osi jest wtedy jednym przyciskiem z listą stron, tak samo gdy rysunek jest niższy niż 360 px. Decyduje o tym jedno miejsce, `kamera/miejsce-znacznika.ts`.
Gdy ktoś przewinie dane tak, że odpowiedź znika, jej krótka wersja zostaje na górze paska. Kto zmienia obciążenie na małym ekranie, od razu widzi, czy belka wytrzyma.
Szerokie tabele obliczeń nie przewijają się w bok: na pół ekranu każdy wiersz ma dwa rzędy liczb, a nagłówek tabeli zostaje na górze.

### Podpory i przeguby

- Wybiera się po znaku z wykładów, kafelkami takimi jak kształt przekroju. Trzy najczęstsze widać od razu, cztery rzadsze pod przyciskiem, a wybrana zostaje na widoku zawsze. Podpis ma najwyżej dwa słowa i się łamie, nigdy nie jest ucięty. Pełna nazwa jest w dymku i dla czytnika.
- Na wierzchu zostaje rodzaj, rysunek ruchów i reakcja. Szerokość oparcia, kotwy i osiadanie są pod „Więcej o podporze”, a rzadsze dane całej belki pod „Więcej o belce”. Pierwsze tam są światło i szerokości oparcia, jak na rysunku budowlanym: program liczy z nich rozstaw osi, a zmiana oparcia zostawia światło. Prowadzi do nich krok „Rozpiętość efektywna” w Obliczeniach.
- Pod wyborem jest rysunek: zabrany ruch to siła z literą (V, H, M), a ruch, który został, ma przerywaną strzałkę i czasownik. Belka raz pokazuje ruchy, które jej zostały, i powtarza je po najechaniu.
- Na bryle każda podpora jest konstrukcją, która robi to, co jej znak: klin ze sworzniem, rolka, ściana, gniazdo z luzem, wózek w prowadnicach, sprężyna, spirala. Różowe jest to, co można chwycić, szary cokół i ściana.
- W przegubie belka jest przecięta. Każda część połączenia rusza się z tą stroną belki, do której jest przykręcona, więc widać załamanie, a przy łyżwie uskok.
- Belka, która nie stoi, kołysze się tak, jak pozwalają podpory, na bryle i na schemacie w jednym tempie. Obok zdania stoją zmiany, z których każda sama wystarcza, bo silnik ją sprawdził. Ruch da się zatrzymać, a przy `prefers-reduced-motion` belka od razu stoi wychylona.
- Długa uwaga o podporze albo przegubie to jedno zdanie i „Więcej o tym”. Notka drukuje ją całą.

### Kamera

Jedno prawo ruchu dla belki i każdej innej konstrukcji: `kamera/prawo.ts` (granice, rozpęd, powroty) i `kamera/reka.ts` (mysz, palce, kółko). Belka ma perspektywę, reszta rzut równoległy, bo ma wymiary do odczytania. Ekran mówi kamerze tylko, co ma się mieścić, ile miejsca biorą podpisy i gdzie są części konstrukcji. Reguła lintu `repo/jedna-kamera` nie wpuszcza drugiej kamery, a `testy/kamera-*.test.ts` sprawdzają te same własności na każdej konstrukcji.

- Cała konstrukcja z podporami i obciążeniami mieści się w wolnym miejscu przy każdym kącie, także po przecięciu i obok otwartych pasków. Kadr liczy się na nowo w trakcie obrotu.
- Obraca się lewym przyciskiem albo palcem, przesuwa prawym albo dwoma palcami, przybliża kółkiem i szczypaniem. Oddalić da się tylko do całości, a z bliska na środku zawsze jest jakaś jej część, więc nie da się jej zgubić.
- Stronę, z której widać belkę, zaznacza „Patrz” w prawym pasku, a przy każdej innej konstrukcji znacznik osi. Obrót ręką albo strzałką zdejmuje zaznaczenie, a przybliżenie i przesunięcie nie (w belce `naKierunek` w `scena/most.ts`).
- Zanim powstanie pierwsza klatka, w miejscu bryły stoi płaski rysunek tej samej belki (`powloka/Szkic.tsx`). Pokazuje się po 200 ms, więc na szybkim komputerze go nie widać.
- `0` pokazuje całość z ukosa, zawsze tak samo. Dwuklik w tło i przycisk `Cała belka` albo `Cała konstrukcja` pokazują całość z tej strony, z której ktoś patrzy. Przycisk pojawia się w rogu dopiero wtedy, gdy nie widać całości.
- Za ciągniętą krawędzią obraz idzie wprost, każda inna zmiana jest płynna, w czasie i krzywej paska.
- Dopóki obraz jedzie, ręka chwyta obraz, a nie uchwyt, który akurat pod nią przelatuje. Bez tego przeciągnięcie zaraz po „Cały strop” zmieniało grubość płyty. Pyta o to `obrazJedzie` z `kamera/ekran.ts`, a belka `sterowanie.jedzie` z `scena/most.ts`.
- Machnięcie rozkręca konstrukcję najwyżej o pół obrotu, więc zawsze wiadomo, którą stronę się widzi.
- Zmiana konstrukcji nie rusza obrazem. Podjeżdża on po puszczeniu, i to tylko wtedy, gdy coś przestało się mieścić.
- Z piórem w ręku konstrukcja zajmuje trzy czwarte miejsca, a obraz da się oddalić i odsunąć tak, że zostaje przy samym brzegu. Dzięki temu jest gdzie postawić następny pręt.

### Znacznik osi i siatka

Podstawa: badanie siatki i znacznika osi w dziewięciu programach. Katalog `siatka/` i `kamera/ZnacznikOsi.tsx`. Mają je wszystkie konstrukcje oprócz belki.

- **Znacznik XYZ** stoi w lewym dolnym rogu rysunku i obraca się z kamerą. X idzie w prawo, Y w głąb, Z w górę, tak jak w Robocie, SAF i w pliku, który zapisujemy (`testy/siatka.test.ts` porównuje to z `pakiety/wymiana`). Osie są wielkie, bo małe y i z to osie przekroju, i szare, bo czerwony znaczy przekroczenie.
- Klik w literę albo w ścianę między osiami ustawia widok od tej strony, a drugi klik wraca do widoku z ukosa. Pociągnięcie za znacznik obraca obraz także z piórem w ręku. Zastąpił „Patrz” i „Skąd patrzę”, więc jest jedno miejsce.
- **Różowa ściana** znacznika to płaszczyzna, w której teraz się rysuje.
- **Liczba jest ważniejsza niż znacznik.** W czterech nazwanych widokach kadr odsuwa rysunek od znacznika o tyle, ile trzeba, żeby żaden napis pod nim nie leżał (`kamera/miejsce-znacznika.ts`). Każda konstrukcja musi podać kadrowi swoje napisy, bo bez nich się nie kompiluje. Gdy odsunięcie zabrałoby ponad ćwierć rysunku albo gdy ktoś obrócił lub przybliżył obraz, znika znacznik (`kamera/useUstepuje.ts`). Pilnuje tego `testy/miejsce-znacznika.test.ts` na wszystkich gotowych konstrukcjach.
- **Liczby na wykresie stoją także w ruchu.** Napis szuka miejsca tylko wśród prętów i krzywych, które leżą obok niego (`ui/sasiedztwo.ts`), a wszystko, co nie zależy od kamery, liczy się raz na wynik (`ui/raz.ts`). Ruch kamery nad ramą 200 i 400 prętów mierzy `testy/pomiary.ts` w `npm run szybkosc`.
- **Obraz stoi**, gdy od ostatniej zmiany minęło 150 ms i dwie klatki. Sam czas nie wystarcza, bo wolny komputer robi takie przerwy w środku ruchu. Tę miarę ma `kamera/spoczynek.ts` i nikt nie liczy jej osobno.
- **Siatka** leży pod bryłą, w płaszczyźnie rysowania, a gdy nikt nie rysuje, na wprost albo na podłodze. Gęstość dobiera się do przybliżenia, a z ukosa także do skrótu osi. Kursor staje dokładnie na narysowanych kreskach. Węzeł i pręt zawsze wygrywają.
- Dopóki nikt nie wybrał, siatka stoi przy pustej kartce i w trakcie rysowania. Wybór (`A` albo „Siatka” w zakładce Widok) i wpisany rozstaw pamięta przeglądarka. Schowana siatka dalej daje okrągłe liczby.

### Konstrukcja z prętów

Podstawa: badanie, jak rysuje się konstrukcje w innych programach. Katalog `uklad/`.

- **Start.** Pierwsze uruchomienie i „Nowa konstrukcja” w menu pytają „Co chcesz policzyć?”. Karta otwiera gotową konstrukcję, którą od razu można zmieniać, a „Narysuj sam” pustą kartkę z piórem w ręku. Kto ma już zapisaną belkę, zaczyna od niej jak dotąd. Ściana i płyta mają karty w tym samym miejscu: `KARTY` w `uklad/Start.tsx`.
- **Pióro.** Klik zaczyna pręt, klik go kończy i zaczyna następny. Ciąg zamyka się sam na istniejącym węźle albo pręcie. W trakcie rysowania wystarczy wpisać długość. Kto zacznie na pręcie, dzieli go węzłem.
- **Liczby na rysunku.** Wymiar, wartość siły i obciążenia poprawia się tam, gdzie stoją. Zmiana wymiaru rozsuwa całą konstrukcję, a nie wydłuża jeden pręt na ukos.
- **Przegub ma stronę.** Klik bliżej końca pręta wstawia przegub tylko w tym pręcie, klik w węzeł we wszystkich.
- **Z ukosa** pręt idzie wzdłuż jednej z trzech osi, a gdy trzeba, w wybranej płaszczyźnie. Węzeł, do którego przyciąga się kursor, zawsze wygrywa z osią. „Powiel w głąb” robi z płaskiej ramy przestrzenną.
- **W przestrzeni od pustej kartki.** Na starcie wybiera się „Na płasko” albo „W przestrzeni”. Pręt, który zaczyna się na podłodze, idzie po podłodze, a wyżej w ścianie najbardziej na wprost. Przy kursorze w powietrzu stoi kreska do podłogi, a obok znacznika osi jego X, Y i Z. Klik w nie albo Enter otwiera pole: trzy liczby to X, Y, Z, dwie to osie płaszczyzny rysowania. Długość przy kursorze czyta liczby w tej samej kolejności, jako przesunięcie.
- **Podpory jednym przyciskiem.** Gdy pręty nie mają podpór, następnym krokiem jest „Podeprzyj na dole”: przeguby pod słupami, pod kratownicą i belką jedna podpora przesuwna, pod samym słupem utwierdzenie. Rzut narysowany na podłodze można postawić na słupach 3 m, a rygiel w powietrzu na słupach do ziemi. Program proponuje tylko to, z czym konstrukcja stoi (`uklad/podparcie.ts`).
- **Podpowiedź na pustej kartce** rysuje się sama w kółko, cztery kliknięcia portalu albo rzutu na podłodze, i znika przy pierwszym kliknięciu. Kto wyłączył ruch, widzi gotowy kształt. Potem następny krok prowadzi do chwili, w której konstrukcja stoi, a kursor nad jego przyciskiem pokazuje na rysunku, co powstanie.
- **Nazwy węzłów** stoją przy węzłach zawsze, bo zdanie mówi „rygiel CD”, a pręt nazywa się od swoich końców. Litera szuka miejsca obok węzła, z dala od prętów, wymiarów i podpór. Gdy go nie ma, znika, a zostaje przy węźle zaznaczonym i pod kursorem (`uklad/nazwy.ts`). Na Wykresach litery ma zawsze pręt z największą wartością. W opisie do druku stoją osobne litery, a siatka, znacznik i osie z ekranu tam nie trafiają.
- **Siły w kratownicy** stoją na środku prętów. Gdy na wszystkie nie ma miejsca, zostają największe.
- **Równolegle i prostopadle.** Koniec pręta łapie kierunek ukośnego pręta i jego prostopadłą, a na samym pręcie spodek prostopadłej. Wzór się podświetla, a przy kursorze stoi „równolegle do AB”. Kratka siatki wygrywa, gdy kursor jest bliżej niej (`uklad/kierunki.ts`).
- **Osie konstrukcyjne** 1, 2 w prawo i A, B w głąb wpisuje się rozstawami, tak jak na rysunku: `2×5 4`. Kursor staje na ich skrzyżowaniach, choćby nie leżały na siatce. W gotowej konstrukcji przycisk bierze je ze słupów. Osie pomagają rysować i nie należą do dokumentu (`uklad/osie.ts`).
- **Każdy pręt stalowy ma odpowiedź, czy wytrzyma,** bez zakładania elementu. Panel pręta pokazuje zdanie z wykorzystaniem i dwa wybory: gatunek stali i to, czy z boku trzymają go tylko końce, czy cała długość. Bez wyboru jest S235 i same końce. Powyżej ośmiu prętów ocenia je wątek (`uklad/stal-w-tle.ts`), a pod odpowiedzią stoi, ile już sprawdzono. „Otwórz obliczenia”, dwuklik i liczba w zestawieniu otwierają obliczenia pręta, tą samą drogą co rygiel z żelbetu.
- **Profil stalowy** wybiera się w piórze obok żelbetu, a w stojącym pręcie w jego panelu. Pole i momenty bezwładności liczą się z obrysu z tablic, a na bryle widać prawdziwy kształt. Następny pręt i słupy biorą profil z konstrukcji, gdy wszystkie pręty mają ten sam (`uklad/profil.ts`). Materiał nowego pręta jest wspólny z ramą, dopóki ktoś w piórze nie wybierze czegoś innego. Własny materiał pokazuje się w przełączniku jako „Własny” (`materialNowego` w `uklad/model.ts`).
- **Kadr z piórem w ręku** to cała kartka, dopóki konstrukcja się na niej mieści, więc obraz nie rusza się między kliknięciami. Potem obejmuje także rogi, których jeszcze nikt nie narysował.
- **Węzeł przed podpisem.** Gdy liczba wymiaru leży na węźle, klik trafia w węzeł. Pociągnięcie z węzła zaczyna tam nowy pręt, choćby trwał inny ciąg.
- **Pręty, które się mijają**, nie łączą się same. Skrzyżowanie jest zaznaczone i pyta, czy je połączyć, czy położyć jeden na drugim.
- **Kolor pokazuje moment**, a w kratownicy siłę podłużną, rozciąganie i ściskanie tymi samymi dwoma kolorami co w belce. Nie pokazuje wytężenia, bo rama prosto z kartki nie ma jeszcze zbrojenia. Czerwony ma tylko pręt, który ktoś otworzył, uzbroił i który nie wytrzymał.
- **Wykres** jest po stronie rozciąganej, jeden naraz, a przy przeciąganiu węzła zmienia się w tej samej klatce.
- **Konstrukcja, która nie stoi**, rusza się tak, jak pozwalają jej podpory, a pod zdaniem stoją zmiany, z których każda sama wystarcza.
- **Rygiel jak belka.** „Otwórz rygiel BC” albo dwuklik: kamera podjeżdża, reszta ramy blednie i zostają wszystkie widoki belki. Kto w tym czasie zmieni ekran albo dokument, zostaje tam, gdzie jest. Belka bierze siły z ramy, a nowy przekrój od razu wraca do ramy i zmienia jej siły. Zbrojenie na początku jest przykładowe i ekran to mówi, dopóki ktoś go nie zmieni. Każda zmiana w belce to osobny krok cofania ramy, także po powrocie.
- **Czego nie sprawdzamy**, mówi jedno zdanie obok odpowiedzi: przy ramie, że liczy się jak sprężysta, przy ryglu, że siły są bez rys w betonie, a ugięcie już z nimi, przy słupie, że bez rys, pożaru i zakotwienia w stopie. O pręcie, którego nośności program nie liczy, nigdy nie mówimy „wytrzyma”.
- **Ugięcie rygla żelbetowego** ma jedną liczbę w panelu ramy, w tabeli, w opisie i po otwarciu jak belka: po latach, z rysami i pełzaniem, obok granicy L/250, a pod nią przyrost po ściankach wobec L/500. Sprężyste jest typowo 5 razy mniejsze, więc zostaje tylko tam, gdzie prawdziwego jeszcze nie liczymy, i nazywa się „bez rys”. Momenty są z ramy po zarysowaniu, 5.4(3), a w ramie przestrzennej, na łącznikach i na skośnych podporach jeszcze z ramy bez rys i zdanie przy liczbie to mówi. Obok stoi pasmo z badań: 30% w obie strony, a przy L/h poniżej 10 do dwóch razy więcej. Pilnują tego `ugiecie-rygla.test.ts` i `rama-po-rysach.test.ts`.

### Rama z obwiednią

Podstawa: [ARCHITEKTURA-UKLADY.md](ARCHITEKTURA-UKLADY.md), rozdział „Kombinacje i obwiednia całej ramy”. Dotyczy ramy, której dokument ma pole `obwiednia`: karta „Rama z projektu”, przycisk „Obwiednia kombinacji” przy każdej innej ramie albo pierwszy dodany schemat. Pozostałe ramy wyglądają i liczą się jak dotąd.

- **Pierwszy widok to obwiednia momentów** na jasnych prętach, bez obciążeń i wymiarów, bo należą do schematów. Zdanie podaje największą wartość ze wszystkich kombinacji.
- **Lista schematów jest kluczem kombinacji.** Po lewej stoją STA1, EKSP1, SN1, WIATR1, tak jak w projektach na studiach. Przy tych, które działają we wskazanym miejscu, stoi mnożnik, a reszta blednie. Bez kursora lista mówi o miejscu z największą wartością. Osobnej tabeli z setkami kombinacji nie ma.
- **Kursor na wykresie** podaje wartość ze znakiem i jej kombinację, i przyciąga się do podpisanych wartości.
- **Schemat** pokazuje swoje obciążenie i swój wykres, bez współczynników. Obciążenie położone przy wybranym schemacie należy do niego, a położone przy obwiedni do pierwszego zmiennego i ekran tam przechodzi. Esc wraca do obwiedni.
- **Temperatura ma własny schemat.** Przycisk przy pręcie sam go zakłada, dwa takie schematy działają jeden naraz, a siła dodana przy oglądanej temperaturze trafia na schemat sił.
- **Osiadanie podpory** też ma własny schemat. Pola pokazują tylko ruchy, które podpora trzyma, a kombinacja bierze osiadanie wtedy, gdy szkodzi.
- **Relacje mają wartości z pochodzenia**: stałe zawsze razem, użytkowe dowolnie, śnieg i wiatr jeden naraz. Razem z przechyłem i współczynnikami stoją w zakładce `Norma`, więc kto ich nie szuka, ten ich nie widzi.
- **Obliczenia** to trzy tabele: rygle, słupy, stopy. Każda liczba ma własną kombinację. Klik otwiera rygiel, słup albo stopę z tą kombinacją, a powrót prowadzi do tabeli. Element i tak sprawdza wszystkie zestawy, więc tabela niczego za nikogo nie wybiera. Mimośród stoi przy słupie tylko dla porównania z zajęciami.
- **Nic się nie przepisuje.** Rygiel, słup i stopa czytają siły z ramy przy każdej zmianie, a dokument ich nie przechowuje.
- **Duża rama** liczy obwiednię w osobnym wątku. Do tego czasu na ekranie stoi poprzednia, a w trakcie ruchu ręki liczy się tylko najnowsza.
- **Rama po zarysowaniu**, która ma więcej niż 15 prętów z betonu, też liczy się w wątku. Ugięcie rygla ma wtedy poprzednią liczbę i podpis, że liczy się nowa. Przy pierwszym liczeniu stoi liczba z momentów bez rys, też z podpisem.
- **Po zarysowaniu** na Wykresach pokazuje momenty tej samej ramy dwa razy: przerywaną linią bez rys i skurczu, a polem po latach, w jednej skali. Tytuł podaje największą zmianę i mówi, ile z niej robi skurcz, a ile rysy. Tabela ma wszystkie. Przełącznik ma to tylko rama płaska z prętami z betonu. Nośność dalej sprawdza się na momentach bez rys i widok mówi to wprost.
- **Pojazd na ryglu** z zaznaczonym przejazdem jedzie po całym ryglu, a kombinacja mówi, gdzie stoi pierwsza oś. Oś, która stoi poza belką, jest zdaniem przy polu, a nie ostrzeżeniem.

Co wzięliśmy z innych programów: z Robota i RFEM-a relacje gotowe od pochodzenia obciążenia, zamiast tabeli do wypełnienia; z Soldisa wartość w punkcie podpisaną swoją kombinacją; ze SCIA podział na „razem” i „jeden naraz” oraz klucz kombinacji. SkyCiv ostrzega, że obwiednia nie jest jednym stanem obciążenia, i dlatego w naszych tabelach siły towarzyszące są zawsze z tej samej kombinacji co skrajna. Nasze jest to, że kluczem jest sama lista schematów, a z liczby w tabeli wchodzi się do elementu.

### Śnieg i wiatr

Podstawa: [KLIMAT.md](KLIMAT.md). Katalog `klimat/`. Widok ramy, wejście obok „Schemat” na liście schematów, a przy ramie bez obwiedni obok następnego kroku. Obejrzane narzędzia: Robot sam odczytuje obrys ramy i pyta o kilka liczb, SCIA każe ręcznie ułożyć grupy, które się wykluczają, a Specbud zaczyna od mapy stref.

- **Najpierw rysunek.** Hala z obciążeniem stoi od pierwszej chwili, z literami pól z rysunków normy. Ssanie ciągnie na zewnątrz. Zmiana pola od razu zmienia strzałki, zdanie i kroki.
- **Pola.** Miejscowość albo strefy, wysokość, teren, rozstaw i długość. Rozpiętość, okap i dach zna rama, więc o nie nie pyta. Reszta jest pod „Attyka, dach i własne wartości”.
- **Własna wartość** ma słowo „własna” i powrót do tej z normy. To samo dotyczy układu poprawionego na ramie.
- **Samo obejrzenie niczego nie zmienia.** „Połóż na ramie” to jeden krok cofania. Potem układy zmieniają się razem z ramą.
- **Lista schematów** zwija kilkanaście układów wiatru do tego, który działa we wskazanym miejscu.
- **Czego nie wiemy**, mówi zdanie na końcu: załączników krajowych z 2010 r. nie sprawdziliśmy u źródła.

### Słup

Katalog `slup/`. Dokument to układ z elementem `slup`, więc zapis, link i cofanie są te same co w konstrukcji z prętów.

- **Wejścia.** Karta na starcie, słup kliknięty w ramie („Otwórz jak słup”, dwuklik, Enter), podpora belki („Policz słup pod belką”) i rygiel z ramy („Otwórz słup”). Każde ma powrót tam, skąd ktoś przyszedł. Samo obejrzenie słupa niczego w ramie nie zmienia. O słupie i stopie ze stropu mówi rozdział „Strop”.
- **Dwa obrazy naraz.** Słup jest wąski, więc obok niego stoi krzywa nośności. To odstępstwo od „sama bryła i nic poza nią”: dopiero oba razem mówią, czy słup wytrzyma i ile brakuje do granicy.
- **Krzywa.** Różowy punkt to siła i moment z obciążeń, ciemny to ten sam słup z imperfekcją i drugim rzędem. Strzałka między nimi jest tym, co słup dokłada sobie sam, a przerywana kreska za nią zapasem. Kursor na krzywej pokazuje jej punkt w przekroju, a w pięciu miejscach także nazwę z zajęć.
- **Kierunek.** Wykres sam wybiera kierunek, który daje odpowiedź. W smukłym słupie bywają to oba naraz, nawet gdy obciążenie zgina go w jednym, bo w drugim działa drugi rząd.
- **Znak momentu.** Dodatni, gdy siła leży na prawo od osi albo bliżej patrzącego. Prawa strona wykresu, przekroju i słupa to ta sama strona.
- **Siła w ręku.** Odsunięcie strzałki od osi to mimośród. Przerywana linia przez słup to droga siły: im dalej od osi, tym większy w tym miejscu moment. W osi siła się zatrzaskuje, Alt wyłącza zatrzask i daje dokładność 1 mm.
- **Pręt w ręku.** Wzdłuż boku zmienia się liczba prętów, w poprzek średnica. Różowa obwódka mówi, że pręt się chwyta, a jego środek, czy jest rozciągany. Poprzednia krzywa zostaje kropkowana do puszczenia, więc widać, o ile urosła.
- **Zestawy.** `N max`, `M max`, `M min`, jak na zajęciach. Pośrednie z ramy są pod przyciskiem, chyba że któryś decyduje. Słup otwarty z zestawienia ramy zaczyna od zestawu z klikniętej komórki.
- **Próba.** Wszystkie siły rosną od zera. Punkt odchodzi od prostej, bo drugi rząd rośnie szybciej niż siła. Oś kończy się wyboczeniem, które leży zwykle kilka razy dalej niż koniec nośności, więc kropkowana część osi ma własną podziałkę.
- **Przekrój stoi na środku**, dlatego w prawym pasku słupa nie ma zakładki `Przekrój`.

### Stopa

Podstawa: [STOPA.md](STOPA.md). Katalog `stopa/`. Część kalkulatorów stóp odrzuca stopę, która się odrywa, a przeciągania krawędzi nie opisuje żaden z przejrzanych. U nas jedno i drugie robi się ręką.

- **Bryła.** Stopa, kawałek słupa i nacisk gruntu pod spodem jako druga bryła: głębokość i kolor mówią to samo. Podany opór to przerywana linia na tej samej głębokości, a co wychodzi poza nią, jest czerwone. Część, która straciła kontakt z gruntem, blednie. Głębokość wykresu i kamera stoją, dopóki coś jest w ręku.
- **Przechył** stopy jest rysunkiem, a nie wynikiem, bo obrotu od osiadania nie liczymy. Pasek nazywa go „bez skali” i pozwala wyłączyć.
- **Co się chwyta.** Siła zmienia moment, M = V · e: ten z obciążeń stałych albo zmiennych, który w tej kombinacji jest większy. Krawędź odsuwa obie strony naraz, więc słup zostaje na środku. Słup przyciągają środek stopy i miejsce, w którym nacisk się wyrównuje. Wymiary idą co 5 cm, z Alt co 1 cm. Esc w połowie ruchu przywraca to, co było.
- **Obręcz przebicia** jest na bryle zawsze, a złapana odsłania stożek, który słup by wyciął, i obie liczby. Ten sam obwód stoi w rzucie i na wykresie. Dwuklik wraca do najgorszego.
- **Kombinacja** jest jedna na wszystkich rysunkach i ma podpis pod bryłą. Zaczyna się od najgorszej dla gruntu. Kto złapał siłę, zostaje przy tej, którą trzymał, bo inaczej po puszczeniu odskoczyłaby mu spod ręki. O przebiciu mówi zawsze kombinacja, która o nim decyduje.
- **Grunt** ma trzy wejścia: podany opór, φ i c albo warstwy. Warstwa to jeden wiersz z deseniem, nazwą i zasięgiem, a pola otwiera jedna naraz. Z I_D albo I_L program wpisuje resztę parametrów i mówi, że są z PN-81. Własna liczba je zastępuje.
- **Profil** stoi obok wykresów w skali. Każda sprawdzana płaszczyzna, czyli spód i strop każdej głębszej warstwy, ma swój procent, a ta, która decyduje, jest gruba i podpisana. Bryła fundamentu zastępczego stoi na wybranej warstwie, a bez wyboru na najgorszej. Granice warstw, wodę i spód ciągnie się ręką. Przełącznik nad nim zamienia procenty na wykres osiadania: z lewej nacisk gruntu, z prawej to, co dokłada stopa, a na dole suma i zasięg. Tabela warstewek stoi w Obliczeniach.
- **Wykresy** to rzut, przekrój i przebicie. Nacisk w rzucie ma pięć równych pasm, bo gradient należy do bryły. Wybór „W licu / 0,15 za licem” ma w sobie oba momenty.
- **Zdanie** mówi „Stopa spełnia warunki”, nigdy „wytrzyma”, a obok stoi, czego program nie sprawdza. Listę oddaje silnik, więc słabsza warstwa znika z niej, gdy ktoś ją poda. Ostrzeżenia stoją pod zdaniem, a reszta uwag przy polach, których dotyczy.
- **Dobierz najmniejszą** liczy w osobnym wątku i jest jednym krokiem cofania. Ciemny jest wtedy, gdy stopa czegoś nie spełnia.
- **Podejście 2\*** znamy z cytatu z polskiego załącznika do Eurokodu 7, a nie z jego tekstu. Mówi to jedno zdanie w zakładce Norma i przy nośności gruntu w Obliczeniach.
- **Ze słupa** przychodzi się z gotowymi zestawami sił (`stan/na-stope.ts`), a wraca strzałką nad odpowiedzią. Stopa jest wtedy osobnym dokumentem. Pod słupem ramy z obwiednią jest jej częścią: siły są do odczytania, bo zmienia się je w ramie.

### Belka stalowa

Pręt stalowy ramy albo kratownicy (`stal/Pret.tsx`) ma ten sam pasek odpowiedzi, te same obliczenia, drogę liczb i zakładkę Norma. Otwiera się na warunku, który decyduje. Nie ma własnej bryły, bo stoi w ramie. Profil, gatunek i to, co trzyma go z boku, zmienia się na miejscu, a wymiary i obciążenia w ramie, więc droga liczby je tylko pokazuje.

Katalog `stal/`. Dokumentem jest rama z jednym prętem i elementem `belkaStalowa`, więc profil i materiał stoją tylko w pręcie, a gatunek i to, kto trzyma pas, w elemencie. Ten ekran ma tylko belka z IPE, HEA albo HEB na dwóch przegubach, pod stropem. Każda inna otwiera się na ekranie konstrukcji.

- **Pierwsze pytanie** brzmi „Kto trzyma górny pas?”, bo od niego zależy, czy ta sama belka wytrzyma. Stoi pod odpowiedzią, nad danymi, i razem z nimi mieści się w oknie 1280×640 bez przewijania.
- **Kształt jest z obliczeń.** Belka ugina się i skręca tak, jak wychodzi z energii. Wychylenie to łuk z tablicy 5.1 powiększony przez obciążenie. Ugięcie na rysunku jest zawsze 10 razy większe, a wychylenie rośnie coraz wolniej, żeby belka przed momentem krytycznym nie wyglądała jak po nim.
- **Ucieczka** rusza po puszczeniu, nigdy w ręku, zaczyna się powoli i przyspiesza. Zdanie nad belką mówi, że to, jak daleko ucieknie, jest pokazem. Ruch przerywa każda zmiana i idzie on dalej bez skoku (`stal/ruch.ts`). Kto prosi o mniej ruchu, widzi od razu gotowy kształt.
- **Bliższa połowa stropu** jest odcięta do samego obrysu, bo cała zasłaniała pas, o którym jest ten ekran.
- **Kolor** to naprężenie: górny pas jest ściskany i dlatego ucieka.
- **Co się chwyta.** Belkę poprzeczną, wzdłuż pasa, co 5 cm, z Alt co 1 cm. Nie przechodzi przez sąsiednią. Odpowiedź, kształt i proponowany profil zmieniają się pod ręką.
- **Profil stoi**, a obok jest najlżejszy, który wystarcza. Program nigdy nie zmienia go sam.
- **Dwie drogi.** W Normie obok nośności z momentu krytycznego stoi ta z metody uproszczonej 6.3.2.4, bo jej uczy się na projektach.

### Strop

Podstawa: [STROP.md](STROP.md) i projekty z zajęć z konstrukcji betonowych. Katalog `teczka/`. Obejrzane narzędzia: Calcs.com łączy reakcję z następnym elementem listą w formularzu, StructLoads i LoadTakedown zbierają obciążenie z powierzchni wprost na słup. Żadne z nich w swoich opisach nie pozwala postawić siły w dowolnym punkcie podłogi i zobaczyć liczby na każdym styku.

- **Trzy widoki.** `Rzut`: jak strop stoi. `3D`: co niesie i czy wytrzyma. `Obliczenia`: zestawienie sił do przepisania. Nowy strop zaczyna od rzutu, zapisany od 3D.
- **Rzut to ten sam strop widziany z góry**, a nie osobny rysunek. Przejście do 3D przechyla kamerę, więc widać, że linia jest żebrem. Dłuższy bok hali leży zawsze poziomo.
- **Linie.** Kółko z cyfrą to oś słupów, z literą podciąg, a kropka żebro. Żebra jadą razem ze słupem, więc równy podział zostaje równy. Linia sama trafia w środek między sąsiadami, a żebro w oś słupa. Alt to wyłącza. Wymiar da się też wpisać tam, gdzie stoi.
- **Dwa warianty** stoją obok siebie z rozpiętościami i betonem. Klik zamienia strop na drugi, a powrót oddaje pierwszy ze wszystkim, co w nim ustawiono.
- **Droga siły to obraz tego ekranu.** Różowa siła 1 kN stoi na podłodze i chodzi za ręką. Strop rozsuwa się wtedy piętrami, żeby było widać każdy styk. Grubość strumienia to część siły, a wzdłuż belki siła poprzeczna, którą ta siła wywołuje. Przerywany strumień podnosi, zamiast dociskać. Tabliczka na styku mówi, co ten styk niesie z całego stropu: stałe + zmienne, charakterystyczne. Za pierwszym razem siła stoi od razu, bo inaczej nikt by jej nie odkrył.
- **Zmiana schodzi w dół.** Siły liczą się w tej samej klatce, a obok każdej stoi, o ile się zmieniła. Sprawdzenia idą w tle, od płyty w dół. Element, który na nie czeka, ma klepsydrę.
- **Znak stanu:** ptaszek to policzony i spełniony, czerwony wykrzyknik przekroczony, klepsydra nieaktualny. Słup i stopa, w których nikt nie dobrał prętów, mają zamiast liczby napis „dobierz pręty”. Ptaszek znaczyłby tam, że wytrzymają. Odpowiedź na górze obejmuje cały łańcuch: „Cały strop spełnia warunki” dopiero wtedy, gdy sprawdzono każdy element. O stopie nie mówimy „wytrzyma”, tak jak na jej ekranie.
- **Płyta, żebro i podciąg otwierają się jak belka**, tą samą drogą co rygiel ramy: te same cztery widoki i strzałka powrotu. Obciążenia z góry są w nich do oglądania, a długość i podpory zmienia się na rzucie. Otwiera się sztuka, która niesie najwięcej. Płyta ma zamiast sztuk rozstaw, „⌀8 co 190”, z suwakiem.
- **Słup i stopa otwierają się na swoich ekranach**, tą samą strzałką w obie strony. Nie powstaje osobny projekt: dokumentem zostaje strop, a każda zmiana od razu się w nim zapisuje i jest osobnym krokiem cofania, także po powrocie. Siły należą do stropu, więc są szare i nie da się ich chwycić. Znika też to, co w stropie nie ma sensu: wspornik, ława i przekrój słupa na ekranie stopy. „Policz stopę” otwiera stopę spod tego słupa, a nie nową.
- **Dobierz** idzie od płyty po stopę i zmienia wymiary tylko tam, gdzie pręty nie wystarczą. Potem jedno zdanie mówi, które wymiary są nowe. „Same pręty” żadnego nie ruszają. Oba to jeden krok cofania.
- **Dwie metody w płycie.** Nad prętami płyty stoi wybór „Sprężyście” albo „Po wyrównaniu”, a pod nim oba momenty obok siebie, w najbardziej obciążonym przęśle i nad podporą. Komplet miejsc jest w opisie obliczeń.
- **Odporność ogniowa** to jeden wiersz pod listą, dla całego stropu. Każdy element pokazuje potem to samo, co pokazałby otwarty osobno. Gdy tablica nie obejmuje słupa, zdanie na górze mówi „Bez pożaru strop spełnia warunki” i dlaczego.
- **Strzałka reakcji** zaznaczonej sztuki jest uchwytem. Pociągnięta na inny element opiera na nim podporę. Element, na którym nie da się oprzeć, się nie podświetla. Bez myszy to samo robi lista przy podporze.
- **Opis obliczeń** (katalog `opis/`) otwiera `Drukuj`: założenia, a potem pozycja za pozycją, zawsze w tej samej kolejności rozdziałów. To te same kartki A4 co notka. Każdy warunek ma w nim wiersz: wartość, granica, procent i punkt normy. Pełne kroki ma od razu ten, który decyduje, osobno w nośności i w użytkowalności, a resztę dokładają „Wszystkie kroki” pod „Pozycje”. Co decyduje, wie jedno miejsce, `decydujacy` w silniku: spełniony przepis konstrukcyjny, smukłość i odrywanie nie rosną z obciążeniem, więc nie wypierają zginania. Taki warunek ma w silniku `rosnieZObciazeniem: false`. Przekroczony decyduje jak każdy inny, a powyżej 90% lista stropu, zestawienie i agent dopisują „na granicy: odrywanie od podpory, 97%”. Wiersz elementu, który nie przechodzi, mówi „nie spełnia: ” i nazwę warunku. Że werdykt od tego wyboru nie zależy, pilnują `werdykt-i-decyduje.test.ts` i `werdykt-na-kazdym-ekranie.test.ts`. Pod „Pozycje” wybiera się też, które elementy mają być w opisie. Kroki dają te same funkcje co ekran Obliczenia, więc drugiego opisu nie ma. Litery są takie, jakie wybrano na ekranie Obliczenia, μ albo A₀. Ten sam krok, na przykład f_cd, stoi w pozycji raz. U góry każdej kartki stoi pozycja i rozdział, bo w pełnych krokach jeden rozdział zajmuje czasem kilka kartek. Przed ostatnią kartką jest zestawienie wybranych elementów z ich prętami (`zestawienie.tsx`). Ostatnia kartka mówi, czego program nie sprawdził i co trzeba dopisać samemu. Podgląd opisu, notki i rysunków wie, kiedy jest gotowy: podział jest z tej treści, a kroje są wczytane. Mówi o tym `aria-busy` na podglądzie. `Drukuj` i zapis PDF czekają na ten stan (`druk/zlecenia.ts`), a przycisk ma wtedy napis „Układam kartki”. Każde zlecenie dotyczy kartek z chwili kliknięcia: gdy się zmienią albo podgląd się zamknie, nic nie wychodzi i program to mówi. PDF, Word i komplet rysunków biorą treść z wydania (`druk/wydanie.ts`), czyli z kopii kartek, której nic już nie zmieni. Plik PDF powstaje od razu, a dopiero potem program pyta, gdzie go zapisać. Kartkę zmniejsza `transform`, bo `zoom` układa tekst od nowa i podgląd rozchodził się z wydrukiem.
- **Opis obliczeń ramy** (katalog `opis/rama/`) jest zbudowany z tych samych części. Pierwsza pozycja to cała rama: przekroje, warstwy stropów na ryglach, śnieg i wiatr, wymiary wstępne, schematy z wykresem obok obciążenia, zasady kombinacji, obwiednie i tabele rygli, słupów i stóp. Dalej idą te rygle, słupy i stopy, którym ktoś dobrał zbrojenie. Warstwy stropu stoją w opisie tylko wtedy, gdy nadal dają obciążenie, które jest w ramie. Pręty na zginanie rygla liczą się z momentu i siły N z tej samej kombinacji. Każda kombinacja z tabel ma numer K i jest rozpisana słowami z nazwami wszystkich prętów, żeby dało się ją policzyć w innym programie. Każda wartość obciążenia jest na rysunku, a gdy brakuje na nią miejsca, stoi o wiersz wyżej. Kratownica, łuk i ruszt mają ten sam opis bez części, których nie liczą.
- **Opis słupa, stopy, ściany i płyty.** Każdy opis składa ten sam `OpisDokumentu` (`opis/Dokument.tsx`): założenia, pozycje i lista rzeczy do dopisania. Każda pozycja ma te same sześć rozdziałów, a rozdział bez treści mówi, że nic w nim nie ma. Samodzielny słup i stopa to rama bez pozycji ramy. Słup albo stopa otwarte z ramy drukują od razu swoją pozycję, a resztę wybiera się pod „Pozycje”. Ściana ma w opisie drogę siły i kratownicę z siłami, a płyta warstwice momentów i ugięcia oraz pręty w rzucie.
- **Kto czyta.** Dokument czyta prowadzący, a okno student. `opis/koniec.tsx` ma więc w każdej luce dwa zdania: `dlaCzytelnika` idzie do rozdziału „Czego obliczenia nie obejmują”, a `dlaAutora` do przycisku `Do dopisania` w oknie, którego nie ma w druku ani w Wordzie. Teksty silnika przechodzą na kartce przez `TekstNaKartce`: opis stanu zostaje, a rada „zwiększ wysokość” zostaje na ekranie. Pilnuje tego reguła `repo/tekst-dla-czytelnika` i `dokument-dla-czytelnika.test.ts`, który szuka w dokumentach rozkazów i nazw przycisków.
- **Strona tytułowa** (`druk/tytulowa.ts`) ma temat, autora, grupę, prowadzącego i datę. Autora, grupę i prowadzącego pamięta ten komputer dla wszystkich projektów, temat osobno dla każdego, a data to dzisiaj, dopóki ktoś jej nie zmieni. Nie ma tego w pliku projektu, w linku ani w żadnym zapytaniu. Puste pole się nie drukuje, a bez żadnego pola nie ma całej strony. Te same dane wypełniają „Wykonał” i „Sprawdził” w tabliczce rysunku.
- **Opis i notka w Wordzie.** Przycisk `Word` obok `Drukuj` zapisuje `.docx` z tej samej treści co kartki. `docx/z-tresci.ts` czyta ukryty układ (`Miara`), więc nowy rozdział trafia do pliku sam. Nagłówki to style Worda, tabele są tabelami z powtarzanym nagłówkiem, a rysunki mają numer, który Word sam poprawia po dołożeniu następnego. Krok składa `docx/krok.ts`: litery, liczby i wynik stoją w jednej równości tylko wtedy, gdy podstawienie naprawdę daje ten symbol, a w innym razie każde ma swój wiersz. Test liczy każdą taką równość. Za długi wzór łamie się przed działaniem i nigdy w nawiasie, bo LibreOffice sam tego nie robi. Szerokości kolumn liczymy z treści, bo LibreOffice bierze je wprost z pliku. Rysunek to PNG w poczwórnej rozdzielczości. SVG by się nie nadał: Google Docs go nie pokazuje, a Word podstawiłby inny krój pisma. Rysunkiem jest każde `svg` z `aria-label`. Krótką nazwę, gdy opis dla czytnika jest długi, daje `data-tytul`, a `data-os` ma oś wspólna dla wykresów obok, która jedzie razem z każdym z nich.
- **Ostrzeżenia w opisie** pochodzą z wyniku silnika. `uwagi` stoją przy pozycji, a `nieObejmuje` i `ZAKRES_ELEMENTU` na ostatniej kartce. Rozdziały kroków mają miejsce w `KROKI_SLUPA` i `KROKI_STOPY`, więc nowy rozdział silnika bez miejsca w opisie nie przechodzi typów.
- **Długa tabela** (`notka/TabelaNaKartki.tsx`) dzieli się między wierszami, a nagłówek powtarza się na każdej kartce. O podziale decydują zmierzone wysokości, nie liczba wierszy.
- **Skąd jest liczba.** Tabela obciążeń każdej następnej pozycji zaczyna się od sumy poprzedniej, z numerem pozycji i podpory, a poprzednia kończy statykę tabelą „Co idzie do następnych pozycji”. Obejrzane wydruki innych programów i zeszyt The Concrete Centre takiego powiązania nie mają. Wzięliśmy z nich układ tabeli obciążeń i punkt normy przy każdym kroku.
- **Pręty płyty** w opisie to przekrój wzdłuż pasma, a pod nim te same pręty wyciągnięte jeden pod drugim. Numer w kółku jest ten sam na rysunku i w wykazie. Liczba sztuk obejmuje całą szerokość płyty, więc masę można porównać z wykazem z projektu.

### Ściana i płyta

Katalog `powierzchnia/`, silnik: [POWIERZCHNIE.md](POWIERZCHNIE.md). Podstawa: badanie, jak rysuje się konstrukcje w innych programach, i narzędzia obejrzane przed budową (Awatif, QuickerStrut&Tie, Elementarium, AutoCalcs). Żadne nie pokazuje drogi siły przy przesuwaniu okna, więc to ona jest głównym obrazem.

- **Nitki.** Cała siła to 20 nitek, każda niesie tyle samo, a zdanie na górze mówi ile. Pod podporą stoi reakcja i liczba nitek, które do niej doszły, więc rachunek da się sprawdzić palcem. Wskazana podpora albo obciążenie zostawia wyraźne tylko swoje nitki. Siła w bok płynie przerywanymi i ma własny wiersz pod podporą.
- **Ruch raz.** Po otwarciu i po każdej zmianie siła raz spływa po nitkach. Nie powtarza się sama, a przy `prefers-reduced-motion` jej nie ma.
- **Kratownica** to drugi obraz tej samej ściany: ściskanie i rozciąganie dwoma kolorami programu, grubość to siła, na ściągu od razu pręty, a na górze kilogramy stali. Gdy ktoś ciągnie okno, znowu płyną nitki, a po puszczeniu wraca kratownica dla nowego kształtu. Pręty słabsze niż 5% największej siły są cienkie i bez liczby, a pasek mówi, ile ich jest.
- **Węzeł w ręku** bierze ze sobą cały poziomy pas albo pionowy wieszak, bo tak kładzie się zbrojenie i tak kratownica zostaje w równowadze. Alt rusza tylko jeden węzeł. Gdy równowagi brakuje i wystarczy do niej jeden pręt, przycisk go dodaje. Podpowiedź trafia do dokumentu dopiero wtedy, gdy ktoś ją zmieni.
- **Kilka obciążeń zmiennych.** Liczby na prętach to największe siły ze wszystkich kombinacji. Gdy w którejś kratownica nie stoi, zdanie mówi, bez którego obciążenia, i że ściągi tego układu nie obejmują, a gdy wystarczy jeden pręt, przycisk go dodaje.
- **Pióro.** Drugi róg na ukos daje prostokąt, a w tym samym poziomie albo pionie zaczyna obrys róg po rogu. Ten sam gest w środku wycina okno, a przeciągnięty przez krawędź drzwi. „5,4 3” z klawiatury to prostokąt. Na kartce ze „Narysuj sam” zaczyna się ścianę, a gdy patrzy się z góry, płytę.
- **Okno** opiera się o krawędź i ślizga po niej, zamiast się zatrzymać. Do brzegu zostaje zawsze 10 cm betonu.
- **Kształt nie czeka.** Obrys, okno i węzeł idą za ręką w tej samej klatce, a wynik z wątku dogania je w następnej. Na wolnym komputerze siatka jest w trakcie ciągnięcia rzadsza.
- **Płyta** zaczyna się z ukosa, wygięta, z liniami na powierzchni, bo bez nich nie widać, że się ugięła. „Naroża trzymane” pokazuje siły, które je trzymają, a „Tylko leżą” ich uniesienie. Kolor mówi, jak duży jest moment, a podpis, czy rozciąga dół, czy górę.
- **Brzeg to łuk** pojawia się, gdy krawędzie płyty układają się w koło albo jego kawałek. Dopóki student nie wybierze, zdanie pod wynikiem mówi, ile wychodzi w prawdziwym kole.
- **Pręty płyty** stoją w prawdziwym rozstawie, a po jednym w każdym kierunku jest pogrubiony i opisany: „⌀10 co 150”.
- **Siła w punkcie.** Trzy wycinki prawdziwej siatki i trzy rosnące liczby pod tytułem „Szczyt pod siłą nic nie znaczy”. Przycisk stawia siłę na polu 200 × 200 mm i te same trzy liczby przestają rosnąć.
- **Wykresy** to jedna kreska przez ścianę albo płytę, a na niej rozkład naprężenia albo momentu. **Obliczenia** prowadzą przez kratownicę albo przez momenty w najgorszym miejscu. Próby nie ma, bo silnik liczy bez rys.
- **Czego nie sprawdzamy**, mówi zdanie pod odpowiedzią: rys i zakotwienia ściągów w ścianie, rys, przebicia i ścinania w płycie. O ścianie ani o płycie nigdy nie mówimy „wytrzyma”.

### Agent

- **Strona z menu**, w grupie „O programie”. Po lewej jedno zdanie o stanie, po prawej to, co trzeba zrobić: przed włączeniem pięć zdań, po włączeniu gotowe polecenie z przyciskiem. Połączenie adresem i wymiana tokenu są zwinięte.
- **Zmiana agenta** daje dymek „Agent: wysokość przekroju 500 → 550 mm” z przyciskiem `Cofnij`. Przycisk znika po następnej zmianie, tak samo jak po „Wstawiono belkę” i „Strop zastąpił”. Nic nie pyta i nie zasłania bryły. Pyta tylko usunięcie projektu.
- **Ostatnie zmiany** otwartego dokumentu stoją na tej stronie, a na wydruku jest zdanie, co zmieniono z pomocą AI i że liczyło Strzemię.
- **Rozmowy tu nie ma.** Człowiek pisze w swoim programie, a w oknie widzi skutek.

### Klawiatura

| Klawisz | Działanie |
| --- | --- |
| `[`, `]` | lewy i prawy pasek |
| ⌘\\ | sama belka, bez pasków, a drugi raz to, co stało |
| ⌥1 do ⌥4 | widoki |
| 0, 1, 2, 3 | z ukosa, z boku, z przodu, z góry |
| A | siatka, na każdym rysunku oprócz belki |
| G | nowy przegub w miejscu przekroju, na bryle i na schemacie |
| R, strzałki, Delete | na klocku w dowolnym przekroju: obrót o 90°, ruch o 1 mm (Shift 10, Alt 0,1), usunięcie |
| D, K, M, Z, O | grupa danych. B i P, od dawnych nazw, dalej działają |
| L | na Wykresach: linia wpływu, a drugi raz wykresy |
| Esc | cofa po jednym poziomie: prawy pasek, strona z menu, zaznaczenie, grupa |
| ⌘Z, ⇧⌘Z | cofnij, ponów. Gdy krok nie dotyczył otwartej belki, słupa albo stopy, ekran wraca na rysunek, żeby było widać, co się zmieniło |

Gdy trzymasz rzecz na jakimkolwiek rysunku:

| Zdarzenie | Działanie |
| --- | --- |
| Esc, przejście do innego okna | rzecz wraca na miejsce, a Cofnij jest takie jak przed chwytem |
| przycisk puszczony poza oknem programu | rzecz zostaje tam, dokąd ją dociągnięto |
| Delete | usuwa trzymaną rzecz jednym krokiem cofania |
| cyfra przy pręcie albo obrysie | kończy ciągnięcie i otwiera pole długości. Enter albo klik stawia jeden pręt w stronę kursora |
| każdy inny klawisz | najpierw puszcza rzecz tam, gdzie jest, a potem robi swoje |

Na rysunku konstrukcji litery grup należą do niej, a reszta działa tak samo.

| Klawisz | Działanie |
| --- | --- |
| R, U, G, S, Q | pręt, podpora, przegub, siła, obciążenie |
| cyfra | długość rysowanego pręta albo wartość właśnie postawionej siły |
| strzałki w trakcie rysowania | pręt tylko w prawo, w górę albo w głąb |
| N | z ukosa: następna płaszczyzna |
| T | pręt pod kursorem bierze następny przekrój |
| K, P, O | kształt, pręty, obciążenia |
| ⌘A | wszystkie węzły |
| Enter | otwiera zaznaczony rygiel jak belkę, a z piórem w ręku współrzędne końca pręta |
| Delete | usuwa zaznaczone |
| Esc | cofa po jednym poziomie: ciąg prętów, zaznaczenie, narzędzie, grupa, schemat, a w otwartym ryglu powrót do konstrukcji |

Na stopie K, G, O, Z i M otwierają kształt, grunt, siły, zbrojenie i materiały, a 0 do 3 kierunki. Tab przechodzi przez uchwyty, strzałki je przesuwają, z Alt drobniej.

Na stropie:

| Klawisz | Działanie |
| --- | --- |
| S | siła na podłodze |
| P | przekazywanie sił |
| 0, 1, 2, 3 | z ukosa, z boku, z przodu, z góry |
| strzałki na sile, linii i grubości | ruch o 25 cm, 5 cm i 10 mm (Shift dalej) |
| strzałki na samym rysunku | zaznaczają następną sztukę, od góry stropu w dół i z powrotem |
| Enter | otwiera zaznaczoną sztukę |
| Delete | usuwa zaznaczony element |
| Esc | zdejmuje siłę albo zaznaczenie, a w otwartym elemencie wraca do stropu |

Na belce stalowej:

| Klawisz | Działanie |
| --- | --- |
| D, O, Q, K, M | rozpiętość, strop, użytkowe, profil, stal |
| strzałki na belce poprzecznej | ruch o 5 cm, z Alt o 1 cm |
| Delete | usuwa belkę poprzeczną |
| Esc | zamyka otwartą grupę, a w pręcie ramy wraca potem do ramy |

Na ścianie i płycie:

| Klawisz | Działanie |
| --- | --- |
| R, U, S, Q | obrys albo otwór, podpora, siła, obciążenie |
| T | pręt kratownicy, gdy ją widać |
| cyfra | wymiary rysowanego kształtu albo wartość zaznaczonego obciążenia |
| strzałki | zaznaczone okno albo węzeł o 10 cm, z Shift 50 cm, z Alt 1 cm |
| Alt w trakcie ciągnięcia | bez przyciągania, a w kratownicy sam jeden węzeł |
| K, M, O, D | kształt, materiały, obciążenia, podpory i otwory |
| Delete, Esc | jak w konstrukcji |

Nawiasy i cyfry czyta się z miejsca klawisza, bo na części polskich układów wymagają Alt.
Tab przechodzi przez etykiety obciążeń, podpór i przegubów na bryle: strzałki przesuwają (Shift 0,5 m, Alt 1 cm), Enter otwiera edycję, Delete usuwa. Enter na uchwycie otwiera przekrój.

### Mapa funkcji

Znaki budowlane są w `ui/znaki.tsx`, reszta pochodzi z `lucide-react`. Znaki grup, podpór i obciążeń przypisuje `dane/ikony.tsx`, a przycisk, który prowadzi do grupy, ma jej znak.

| Funkcja | Miejsce | Znak |
| --- | --- | --- |
| Nowa belka, Projekty, Przykładowe belki, Zmień nazwę, Skopiuj link do belki | menu pod nazwą belki | `plus`, `folder-open`, `layout-grid`, `pencil`, `link` |
| Zapisz u siebie | obok nazwy, tylko przy belce z linku | `bookmark-plus` |
| Dowolny przekrój, bez belki | menu pod nazwą belki i ósmy kafelek w grupie Kształt | własny `klocki` |
| Gotowe układy, Wyczyść | Dowolny przekrój, pod kafelkami | `layout-grid`, `eraser` |
| Obróć, Odbij, Powiel, Usuń klocek | Dowolny przekrój, w zaznaczonym klocku | `rotate-cw`, `flip-horizontal-2`, `copy`, `trash-2` |
| Wzory i podstawienia | Dowolny przekrój, pod tabelami, a w Naprężeniach pod wybranym punktem | `calculator`, a wyniki do odgadnięcia `graduation-cap` |
| Kolejny krok rdzenia | Dowolny przekrój, Rdzeń | `step-forward`, powrót `rotate-ccw` |
| Wzdłuż, w bok i skręcanie | Dowolny przekrój, Naprężenia, pod dwiema siłami, od których się zaczyna | `plus` |
| Ściskanie i wyboczenie | Dowolny przekrój, pod tabelami | własny `slup` |
| Najmniejszy wymiar przy σ ≤ f | Dowolny przekrój, Naprężenia | `search` |
| Największe naprężenie, siły z pręta | Dowolny przekrój otwarty z pręta ramy | `locate-fixed`, `rotate-ccw` |
| Temperatura, Naprężenia, Materiał | zaznaczony pręt ramy | `thermometer`, własny `klocki`, `swatch-book` |
| Osiadanie | zaznaczony węzeł z podporą | `arrow-down-to-line` |
| Strop | zaznaczony rygiel ramy, tak jak w obciążeniach belki | `layers` |
| Na cały poziom | strop na ryglu, gdy obok są inne rygle tego piętra | `unfold-horizontal` |
| Sam beton albo beton i pręty | prawy, `Przekrój`: Naprężenia i Rdzeń po rozwinięciu liczb, w punkcie od razu | bez znaku, to przełącznik |
| Porównaj ze stanem sprzed zmian | menu pod nazwą, po zmianie | `git-compare` |
| Porównaj z innym wynikiem | menu pod nazwą belki | własny `roznica` |
| Otwórz z Robota albo SAF | menu pod nazwą albo plik upuszczony w dowolnym miejscu | `file-input` |
| Zabierz do Robota | menu pod nazwą, gdy otwarta jest konstrukcja z prętów | `file-output` |
| Przed obroną | menu pod nazwą, gdy konstrukcja ma rygiel albo słup żelbetowy | `message-circle-question-mark` |
| Dalej, Nie wiem, Sprawdź, Pokaż w obliczeniach, Jeszcze raz | Przed obroną, pod pytaniem | `arrow-right`, `circle-question-mark`, `check`, `calculator`, `rotate-ccw` |
| Do Excela | tabele konstrukcji | `file-spreadsheet` |
| Siły, Wyboczenie, Nośność graniczna | wykresy konstrukcji, na górze z lewej | bez znaku, to przełącznik |
| Żebro na podciągu | galeria, ostatnia karta, i przycisk przy powodzie „Podpora, która się ugina” | `podpory` |
| Mechanika budowli | menu pod nazwą, „Na studiach” | własny `przemieszczenie` |
| Zadanie dla studentów | menu pod nazwą, „Na studiach” | własny `zadanie`: dwie kartki, na wierzchniej belka |
| Drukuj kartki i klucz, Skopiuj link, Pobierz plik, Zapisz zadanie | Zadanie dla studentów, lewy pasek | `printer`, `link`, `file-down`, `save` |
| Zostaw liczbę stałą, Tak samo jak inna | okienko klikniętej liczby | `lock`, `equal` |
| Znajdź belkę | lewy, nad danymi, i menu pod nazwą, zaraz po `Nowa belka` | `search` |
| Najtańsza, Najmniej stali, Najniższa | Znajdź belkę, nad chmurą | bez znaku, to przełącznik |
| Ceny przykładowe, Zmienne i otulina | Znajdź belkę, pod ograniczeniami | `coins`, `ellipsis` |
| Dokładność programu, Szybki algorytm | menu pod nazwą, „O programie”, a algorytm także z licznika w `Znajdź belkę` | `target`, `zap` |
| 3D, Wykresy, Próba, Obliczenia | góra, środek | `box`, własne `wykresy` i `proba`, `calculator` |
| Powrót ze strony z menu | lewy, początek paska | `arrow-left` |
| Notka z obliczeniami | `Drukuj` | `file-text` |
| Rysunek zbrojenia | `Drukuj` w słupie, stopie i płycie | własny `prety` |
| Rozrysowanie prętów | Wykresy, przy tytule pierwszego wykresu, grupa Zbrojenie, Wymiarowanie i `Drukuj` | własny `prety` |
| Rysunki zbrojenia, cały strop albo cała rama | `Drukuj` na stropie i na ramie, w której coś ma pręty | własny `prety` |
| To obciążenie albo Obwiednia | Wykresy, przy tytule pierwszego wykresu | przełącznik z obiema liczbami, bez znaku |
| Belka i podpora: leży albo jeden beton | lewy, przy podporze pośredniej, pod „Więcej o podporze” | lista |
| Ile jeszcze uniesie | lewy, pod odpowiedzią | `weight` |
| Błąd na budowie | lewy, pod odpowiedzią, gdy belka wytrzyma | `hard-hat` |
| Zaproponuj zmiany | lewy, pod odpowiedzią | `lightbulb` |
| Długość i podpory, Kształt, Materiały, Zbrojenie, Obciążenia | lewy, wiersze | własne `podpory`, `ksztalt`, `beton`, `strzemie`, `obciazenie` |
| Rodzaj podpory i przegubu | lewy, po otwarciu podpory albo przegubu | znak z wykładów przy każdej nazwie |
| Rzadsze podpory | tam samo, pod trzema najczęstszymi | własny `podpory` |
| Policz ze słupa, Policz z belki pod spodem | przy podporze sprężystej | `calculator` |
| Poprawki belki, która nie stoi | lewy, pod odpowiedzią albo w otwartej grupie | `plus`, `lock`, `trash-2`, a ruch `pause` i `play` |
| Pożar, po włączeniu | lewy, szósty wiersz | `flame` |
| Dodaj podporę, przegub, pręty, strefę strzemion, obciążenie | w grupie | `plus` i sam rzeczownik |
| Kolory na belce, Rysunek na belce, Patrz | prawy, `Widok` | znak każdej mapy, `zoom-in`, sześciany z zaznaczoną ścianą |
| Naprężenia, Naprężenia w punkcie, Faza I i II, Rdzeń, a w pożarze Pożar | prawy, `Przekrój`, jedna lista nad rysunkiem | własny `przekroj`, `crosshair`, własne `rysy` i `rdzen`, `flame` |
| Przetnij belkę | prawy, `Przekrój`, Naprężenia | `scissors` |
| Siły i pręty | prawy, `Przekrój`, Naprężenia | `table-2` |
| Charakterystyki, Siła z tej belki | prawy, `Przekrój`, Rdzeń | `table-2`, `rotate-ccw` |
| Rysunki: kopiuj, PNG, SVG albo wszystkie w jednym pliku | w oknie opisu, notki i rysunku zbrojenia obok `Drukuj`, a na ekranie nad wykresami | `images` |
| Zapisz rysunek: kopiuj, PNG albo SVG | prawy, `Przekrój`, po rozwinięciu liczb, a w punkcie i w fazach od razu, bo liczby już stoją | `download` |
| Założenia normy, stany obciążeń, tabela wyników | prawy, `Norma` | `download` przy tabeli |
| Linie wpływu, skrót L | Wykresy, przy tytule pierwszego wykresu obok `Tabela` | własny `wplyw`, wciśnięty wraca do wykresów |
| Najgorsze ustawienie siły i obciążenia rozłożonego | Linie wpływu, pod rysunkiem | `arrow-down-to-line`, własny `obciazenie` |
| Układ i reakcje | Obliczenia, na końcu | `scale` |
| Wpisz światło i oparcia | Układ i reakcje, pod rozpiętością, a pola w grupie „Długość i podpory”, pod „Więcej o belce” | `podpory` |
| Siły w przedziałach | Obliczenia, na końcu | własny `przedzialy` |
| Wymiarowanie w każdym przęśle i nad każdą podporą | Obliczenia, na końcu | `pencil-ruler` |
| Wymiary wstępne: wysokość dla każdej szerokości, i Wstaw do belki | Obliczenia, na końcu | `ksztalt` |
| Oznaczenia: μ, M_lim albo A₀, M_Rd,lim | Obliczenia, przy tytule „Jak na studiach” | bez znaku, to przełącznik |
| Projektowanie strzemion | Obliczenia, na końcu | `strzemie` |
| Wstaw do belki, czyli dobrane strzemiona na całej długości | Projektowanie strzemion, przy wybranej podporze | `strzemie` |
| Rysy i ugięcie dwiema drogami | Obliczenia, na końcu | `rysy` |
| Dokładny rachunek, czyli przejście do warunku | Rysy i ugięcie dwiema drogami, przy wybranym wierszu | `calculator` |
| Krok po kroku, czyli wyniki do odgadnięcia | Obliczenia, w każdym warunku, w Układzie i w Wymiarowaniu | `graduation-cap` |
| Przekrój i rdzeń, krok po kroku | Obliczenia, na końcu | własny `rdzen` |

Słup:

| Funkcja | Miejsce | Znak |
| --- | --- | --- |
| Otwórz jak słup | zaznaczony pręt ramy, Enter, dwuklik | `strzemie` |
| Policz słup pod belką, Otwórz słup | lewy, przy podporze belki i rygla | własny `slup` |
| Dobierz pręty | lewy, pod odpowiedzią | `lightbulb` |
| Oś y, Oś z, Obie naraz | przy tytule krzywej | bez znaku, to przełącznik |
| Porównaj trzy drogi | lewy, Wysokość i podpory | `ruler-dimension-line` |
| Policz stopę | lewy, pod danymi, gdy słup stoi na podporze | `arrow-down-to-line` |
| Metoda drugiego rzędu, imperfekcja, współczynniki | prawy, `Norma` | |

Konstrukcja z prętów:

| Funkcja | Miejsce | Znak |
| --- | --- | --- |
| Nowa konstrukcja | menu pod nazwą, pod „Nowa belka” | własny `konstrukcja` |
| Pręt, Podpora, Przegub, Siła, Obciążenie, Moment | lewy, nad danymi | własne `pret`, `podpora`, `przegub` i znaki obciążeń z belki |
| Rozmiary gotowej konstrukcji | lewy, dopóki nikt jej nie przerobił | |
| Kształt, Pręty, Obciążenia | lewy, wiersze | jak w belce |
| Otwórz rygiel | lewy, następny krok i zaznaczony pręt, Enter, dwuklik | `strzemie` |
| Konstrukcja, czyli powrót z rygla | lewy, początek paska | `arrow-left` |
| Powiel w głąb | lewy, przy płaskiej ramie | własny `w-glab` |
| Na płasko, W przestrzeni | lewy, na pustej kartce | |
| Podeprzyj na dole, Postaw na słupach | lewy, następny krok, gdy nie ma podpór | własne `podpora`, `slup` |
| Współrzędne X, Y, Z | obok znacznika osi, z piórem w ręku, Enter | `crosshair` |
| Osie konstrukcyjne | lewy, z piórem w ręku | `grid-2x2` |
| Żelbet albo Stal, w kratownicy Rura albo Inny profil | lewy, z piórem w ręku i przy zaznaczonym pręcie | |
| Połącz, Połóż na | lewy, po kliknięciu skrzyżowania | `combine`, `layers-2` |
| Obwiednia kombinacji | lewy, obok następnego kroku, gdy rama ma obciążenie zmienne | własny `wykresy` |
| Obwiednia, STA1, EKSP1, SN1, WIATR1 | lewy, lista schematów | własny `wykresy`, a schemat ma symbol z projektu |
| Schemat, czyli nowy | lewy, pod listą schematów | `plus` |
| Śnieg i wiatr | lewy, pod listą schematów, a bez obwiedni obok następnego kroku | `cloud-snow` |
| Skąd te liczby, Wróć do policzonego | lewy, przy układzie śniegu albo wiatru | `calculator`, `rotate-ccw` |
| Uderzenie i inne wyjątkowe | menu „Schemat” | bez znaku |
| Połóż obciążenie, Powiel, Usuń schemat | lewy, przy wybranym schemacie | `obciazenie`, `copy-plus`, `trash-2` |
| Zestawienie sił rygli, słupów i stóp | góra, `Obliczenia` | `calculator` |
| Każda rama osobno: prosta, w prawo, w lewo | Obliczenia, przy tabeli słupów | `layers-2` |
| Relacje, przechył, współczynniki kombinacji | prawy, `Norma` | `book-open` |
| Kolory, wykres na konstrukcji, Siatka | prawy, `Widok` | jak w belce, `grid-3x3` |
| Skąd patrzysz | znacznik osi w rogu rysunku | litery X, Y, Z, sześcian „z ukosa” |

Stopa:

| Funkcja | Miejsce | Znak |
| --- | --- | --- |
| Stopa | ekran startowy | obrazek stopy |
| Powrót do słupa | lewy, początek paska | `arrow-left` |
| Dobierz najmniejszą | lewy, pod odpowiedzią | `scan-search` |
| Kształt, Grunt, Siły ze słupa, Zbrojenie, Materiały | lewy, wiersze | jak w belce, a grunt własny `grunt` |
| Płaska, Schodkowa, Ława | lewy, Kształt | rysunek przekroju |
| Nacisk gruntu, Przebicie, Zginanie i pręty | prawy, `Widok` | własne `grunt` i `przebicie`, `wykresy` |
| Kombinacja na rysunku | prawy, `Widok`, i podpis pod bryłą | własny `grunt` |
| Pokaż na stopie | Obliczenia, w rozdziale | własny `stopa` |

Strop:

| Funkcja | Miejsce | Znak |
| --- | --- | --- |
| Nowy strop | „Nowa konstrukcja” w menu, karta Strop | |
| Rzut, 3D, Obliczenia | góra, środek | własny `rzut`, `box`, `calculator` |
| Dwa warianty, hala, liczba linii, obciążenie podłogi | lewy, przy Rzucie | |
| Pokaż drogę siły | lewy, przy Rzucie | `arrow-right` |
| Dobierz, Same pręty | lewy, gdy ktoś jeszcze nie dobrał prętów albo coś jest przekroczone | `lightbulb`, własny `strzemie` |
| Element: płyta, żebro, podciąg, słup, stopa | lewy, wiersze | własne `plyta`, `belka`, `slup`, `stopa` |
| Dodaj element | lewy, pod wierszami | `plus` |
| Na czym się opiera, Usuń | lewy, przy zaznaczonej sztuce | `trash-2` |
| Przekazywanie sił: reakcja albo pasmo, zajęcia albo jeden układ | lewy, ostatni wiersz | własny `sily` |

Ściana i płyta:

| Funkcja | Miejsce | Znak |
| --- | --- | --- |
| Droga siły, Kratownica | lewy, pod odpowiedzią | własny `nitki`, `krata` |
| Ugięcie, Momenty, Pręty | lewy, pod odpowiedzią | własne `ugiecie`, `wykresy`, `prety` |
| Naroża trzymane albo leżące, Wzdłuż x albo y, Dołem albo Górą | lewy, pod wyborem obrazu | bez znaku, to przełącznik |
| Otwór, Podpora, Siła, Obciążenie, Pręt | lewy | własny `obrys` i znaki z konstrukcji |
| Podpowiedz od nowa | lewy, gdy ktoś zmienił kratownicę | `rotate-ccw` |
| Postaw na dwóch słupach, Podeprzyj na obwodzie, Zablokuj w poziomie, Dodaj pręt | lewy, następny krok | `podpora`, `lock`, `pret` |
| Okrągły, Prostokątny | lewy, zaznaczony otwór | `circle`, `square` |
| Kolory na ścianie, Siatka | prawy, `Widok` | jak w konstrukcji |

## Strony i widoki

Strop ma trzy widoki: Rzut, 3D i Obliczenia. Konstrukcja z prętów ma dwa widoki: 3D i Wykresy (przycisk „Tabela” zamienia je na siły, reakcje, przemieszczenia i ugięcia, a kliknięty wiersz pokazuje pręt na rysunku), rama z obwiednią także Obliczenia, stopa trzy, bo ma też własne Obliczenia. „Śnieg i wiatr” otwiera się z listy schematów i nie ma zakładki. Słup ma wszystkie cztery, tak jak belka. W konstrukcji Próba i Obliczenia należą do otwartego pręta, a `Drukuj` ma wszystko, co jest już narysowane. Co się wydrukuje, mówi `wydruk` w `stan/wydruk.ts`. Które widoki ma otwarta rzecz, mówi `zakladkiKonstrukcji` w `powloka/widoki.ts`. „Znajdź belkę” i „Porównaj z innym wynikiem” liczą belkę, która stoi sama, więc przy konstrukcji i jej ryglu ich nie ma.

1. **3D**: bryła. Nic poza nią.
2. **Wykresy**: schemat z przeciąganiem, a pod nim M, V, T i ugięcie, z nośnością lub granicą. T tylko przy skręcaniu, N tylko przy sile wzdłuż belki. Gdy belka zgina się też w bok, nad schematem jest wybór „Z boku” albo „Z góry”. Wykresy dzielą między siebie całą wysokość okna, a na małym laptopie tytuły stoją bliżej, żeby moment, siłę poprzeczną i ugięcie było widać naraz.
   Na schemacie każdy rząd obciążeń ma własne miejsce, a nad nim własną linię na podpis, więc z liczbą obciążeń rośnie schemat, a nie ścisk. Powyżej czterech rzędów, a w niskim oknie trzech, dalsze obciążenia pokazuje jedno pasmo z ich sumą, na przykład „Razem 6 innych”, a kliknięcie otwiera listę. Zaznaczone obciążenie ma zawsze swój rząd i podpis. Podczas przeciągania belka stoi, a nowy rząd pojawia się po puszczeniu. Podpisy sił stoją u góry i łączą je z siłami linie, które się nie krzyżują, a gdy brakuje miejsca, najpierw znikają nazwy, a potem podpisy najmniejszych sił.
   Przełącznik „To obciążenie / Obwiednia” stoi przy tytule i ma w sobie obie największe liczby: bez współczynników i tę, która trafia do Obliczeń. Stany użytkowe zostają w zakładce Norma. W obwiedni szczyt nad podporą pośrednią jest ścięty na jej szerokości, a obok stoją dwie podpisane liczby: „w osi” i „w licu” albo „ścięty”. Przy liczbie pod kursorem mały schemat pokazuje, które przęsła są wtedy obciążone. Na czerwono jest to, co naprawdę przekracza warunek, czyli obwiednia przesunięta o a_l.
   Po kliknięciu „Linie wpływu” wykresy i schemat ustępują jednemu rysunkowi. Różowa siła 1 kN stoi na belce i tylko ją się chwyta, a przekrój przesuwa się znacznikiem na osi. Linia stoi, a pod siłą i w przekroju zmienia się ta sama liczba. Przy momencie widać też zwykły wykres od tej siły, bo te dwa rysunki najłatwiej pomylić. Dodatnie rzędne idą w dół, jak w materiałach Politechniki Poznańskiej. Skala nie zależy od miejsca siły.
3. **Obliczenia**: warunki, które dotyczą belki, jeden pod drugim. Po otwarciu z lewej objaśnienie z punktem normy, z prawej wzór, podstawienie i wynik. Warunki konstrukcyjne są zwinięte, a norma stoi na końcu. Długi wzór łamie się po znaku działania i nigdy nie jest ucięty. Przy ugięciu „Ugięcie w czasie” odsłania wykres od obciążenia do 50 lat na osi logarytmicznej. Suwak staje tylko w chwilach, które policzył silnik. Na końcu, pod nagłówkiem „Jak na studiach”, stoi zwinięte to, co się tam oddaje: układ i reakcje, siły w przedziałach, wymiarowanie, przekrój i rdzeń. Wymiarowanie to jedna tabela z wierszem na każde przęsło i podporę: M_Ed, μ, ξ, A_s i pręty, które belka tam ma. Wskazany wiersz zaznacza swoje miejsce na belce nad tabelą, a wybrany ma pod nią swój rachunek. Gdy dobrane pręty nie mieszczą się w jednym rzędzie, przed krokami stoi krótka tabela podejść: założone położenie, d, zbrojenie i szerokość, której zabrakło. Wymiary wstępne to też tabela: wiersz na szerokość, a w nim wysokość z założonego stopnia zbrojenia i proporcja b/h. Program zaznacza tę, która leży najbliżej środka zwykłego zakresu, a szare są te poza nim. Projektowanie strzemion ma ten sam układ: tabela z wierszem na każdy koniec przęsła, a nad nią belka z dobranymi strzemionami i wykres V, na którym różowy wymiar pokazuje, dokąd strzemiona wynikają z obliczeń. Obejrzane kalkulatory podają jeden rozstaw dla jednego przekroju i żaden nie pokazuje tego odcinka. cot θ wybiera się nad rysunkiem i jest to to samo założenie co w zakładce Norma, bo strzemiona sprawdza się przy tym kącie, przy którym się je dobrało. Każda zwinięta część wygląda jak warunek nad nią: wiersz, a na końcu strzałka. Rysy i ugięcie dwiema drogami stawiają obok siebie uproszczenie z normy i to, co program liczy zawsze. Niespełnione uproszczenie nie jest czerwone, bo znaczy tylko tyle, że trzeba policzyć dokładnie. Litery i kolejność kroków wybiera się przy tytule grupy: z większości podręczników albo z ćwiczeń w Poznaniu. To słownik i lista przestawień w `obliczenia/oznaczenia.ts`, które działają na gotowych krokach silnika, więc liczby są te same, a wybór pamięta przeglądarka. Tam przy wzorze stoi sama nazwa wielkości, a jej sens jest w dymku (`Pojecie` w `obliczenia/`).
4. **Próba**: zaczyna się od belki z pełnego betonu, bez obciążenia. Jeden ciemny przycisk dokłada obciążenie, a pod bryłą biegnie oś obciążenia od zera do pęknięcia z nazwanymi przystankami: pierwsza rysa, pręty płyną, pęka. Klik w przystanek przenosi do niego, a pod osią stoi ugięcie w tej samej skali. Samo pękanie to już czas, a nie obciążenie, więc ma osobny suwak w sekundach. Moment i krzywizna przekroju oraz wybór wytrzymałości są pod „Przekrój i wytrzymałości”.

Obciążenie ma kierunek: w dół, w bok, wzdłuż belki albo pod kątem. Na bryle obraca się je uchwytem na łuku, moment z obu płaszczyzn leży na ścianach belki, a podpora, która trzyma ją w bok, ma dwie blachy. Zwykła belka wygląda jak dotąd.

`Dowolny przekrój` (katalog `klocki/`): dla kogoś, kto ma sam przekrój, bez belki i bez normy. Klocki to figury i profile z tablic, dodane albo odjęte. Trzy spojrzenia w lewym pasku, każde ze swoim pytaniem: Klocki, Rdzeń, Naprężenia. Rysunek stoi na środku, liczby obok niego, a pod nim to, co oddaje się w projekcie.
Kształt belki i ten przekrój to nie są dwa podobne edytory. Kształt w grupie danych ma stałe litery wymiarów i zmienia belkę. Dowolny przekrój niczego w belce nie zmienia i prowadzi do niego ósmy kafelek. Pręt ramy z jednego materiału też się w nim otwiera, z siłami z miejsca największego naprężenia. Własny przekrój użytkownika czeka wtedy z boku i wraca razem z powrotem do ramy. Dymek kafelka mówi jednym zdaniem, dlaczego belka żelbetowa takiego przekroju nie przyjmie.

- Nowy klocek staje na górze i na środku, a kursor czeka w pierwszym polu, więc teownik powstaje bez przesuwania.
- Klocek przykleja się krawędzią do krawędzi i środkiem do osi z 8 pikseli, niezależnie od skali. Alt wyłącza przyklejanie. Siatki nie ma, bo narzędzia z siatką każą trafiać liczbami w to, co widać gołym okiem.
- Zmieniony wymiar nie rozkleja przekroju: stoi ten brzeg, którym klocek do czegoś przylega, a sąsiedzi jadą za tym, który się rusza.
- Odległości mierzy się zawsze od lewego dolnego rogu przekroju, jak na zajęciach. Rysunek pod palcem się przy tym nie przesuwa.
- „Ściskanie i wyboczenie” stoi pod tabelami, bo korzysta z ich liczb: podparcie osobno wokół obu osi, σ_kr od smukłości z dwoma punktami i droga do siły krytycznej. Pełny punkt to płaszczyzna, w której pręt się wyboczy. E i R_e to ten sam materiał co w Naprężeniach. To wzory z wytrzymałości, a nie nośność słupa z normy.
- Moment skręcający jest wśród sił, których na początku nie widać. Po wpisaniu τ dzieli się na część od siły poprzecznej i od skręcania, na przekroju stają obie strzałki, a prostokąt dostaje osiem punktów: naroża i środki boków. W innym kształcie dochodzi najgorsze miejsce na brzegu, ale nigdy ostre naroże wklęsłe, bo tam teoria daje nieskończoność.
- Liczby mają cztery cyfry znaczące, tyle ile na kartce. Klocek odjęty ma w tabeli minus.
- Uwaga o klockach mówi, co z tego wynika dla liczb, i nazywa je po numerach.

`Znajdź belkę` (katalog `znajdz/`): rozpiętość i obciążenie na wejściu, najlepsza belka na wyjściu. Szybki algorytm przegląda w wątkach wszystkie przekroje ze wszystkimi prętami i strzemionami, a silnik potwierdza te, które widać na liście i na brzegu chmury.

- **Chmura.** Punkt to jeden przekrój z jednego betonu, z najlepszym zbrojeniem, jakie w nim wystarcza. W poziomie wysokość, w pionie koszt albo stal. Osobny punkt dla każdej z milionów dobrych belek zlewał się w słupki, po których nie dało się jeździć, a nad brzegiem stały te same przekroje z droższymi prętami.
- **Ograniczenie** wysokości chwyta się na samej chmurze, różową kreską. Odcięte punkty szarzeją w tej samej klatce, a skala stoi, więc widać, co się traci. Szare są też belki, które odrzucił silnik. Nowego przeglądu to nie wymaga.
- **Kto co powiedział.** Licznik mówi, ile belek naprawdę policzył algorytm i w jakim czasie, a zdanie pod listą, ile sprawdził i odrzucił silnik. Zanim silnik sprawdzi belkę, jej cena ma słowo „około”.
- **Bieżąca belka.** Pola zaczynają się od jej rozpiętości i obciążeń. Siłę algorytm liczy jak obciążenie równomierne, które obciąża belkę co najmniej tak samo, a silnik tam, gdzie stoi. Dopóki nikt nie zmieni liczb, belka zachowuje swoje obciążenia. O kształcie, podporach i obciążeniach spoza zakresu mówi jedno zdanie, a szuka się tego, co się da.
- **Ceny** są przykładowe i mówi to oś oraz przycisk, pod którym się je zmienia.
- „Najmniej stali”, a nie „najlżejsza”, bo belka z najmniejszą ilością stali jest zwykle najcięższa.
- `Weź tę belkę` wstawia ją jako jedną zmianę, więc cofnięcie przywraca poprzednią.

`Szybki algorytm` (katalog `algorytm/`): pierwsze zdanie mówi, że algorytm szuka, a silnik potwierdza, bo dwa razy wzięto go za coś, co liczy belkę. Potem różnica od silnika w tej belce i w teście, szybkość i kod, a na końcu pierwsza wersja, której program nie używa, z kodem A, B i C. Liczby czyta się z plików w `algorytm/wyniki/`.
`Stan naprężenia` (katalog `tensor/`): tensor 3 × 3 wpisany wprost, w naprężeniach albo w odkształceniach. Kostkę obraca się ręką, suwakiem albo przyciskiem „Usuń ścinanie”, a strzałki ścinania maleją na oczach i w kierunkach głównych znikają. Punkty 1, 2 i 3 między kołami Mohra to jej ścianki, więc wtedy schodzą na oś σ. „Płaszczyzna” tnie kostkę i rozkłada f na σ i τ. Osie ma jak na wykładach: x₁ do patrzącego, x₂ w prawo, x₃ w górę. Odkształcenia z przemieszczeń i równania równowagi liczą się z wielomianów, które czyta zamknięty rozbiór zapisu, a nie wykonywany kod.

Metoda „Linia ugięcia” prowadzi od EIw″ = −M przez nawiasy Clebscha i warunki do w(x). Reakcje, C, D i załamania w przegubach są niewiadomymi jednego układu, więc belka niewyznaczalna nie potrzebuje tu metody sił. Przy belce wyznaczalnej jest jeszcze droga z belki fikcyjnej: figury wykresu M/EI jako siły, zamienione podpory i ten sam silnik, który liczy zwykłe belki. „Znam linię ugięcia” odwraca zadanie: z podanego w(x) liczą się pochodne aż do q. „Znam wykres M” idzie krócej: z punktów wykresu i strzałek paraboli odczytuje V, obciążenie rozłożone i siły w załamaniach. Test stawia to obciążenie na belce i dostaje ten sam wykres.

Przełącznik „Litery” podaje te same kroki jako ułamki razy qL⁴/EI, PL³/EI, ΦL albo α_tΔtL²/h. Układ warunków rozwiązuje się wtedy na ułamkach, a nie na liczbach zmiennoprzecinkowych. Rozpoznawanie ułamka z gotowej liczby odpadło po próbie: pręty w silniku są prawie nierozciągliwe, a mianowniki w zwykłych zadaniach przekraczają 20 000. Długość, którą nazywa się L, wybiera student.

„Pytanie odwrotne” w karcie „Ściskanie i wyboczenie” szuka długości, jednego wymiaru, rozstawu dwóch klocków albo skali całego przekroju, przy której siła, naprężenie albo smukłość mają zadaną wartość. Pole i momenty można też wpisać z treści zadania, bo tablice na egzaminie bywają inne niż w programie.

Przy momencie skręcającym obok dokładnych naprężeń stoi wzór z zajęć: Bredta dla skrzynki i rury, a Σhg³/3 dla cienkich ścianek otwartych. Oba rachunki różnią się o kilka procent, więc ekran podaje je osobno i mówi, który jest przybliżeniem.

`Nacisk na grunt` (katalog `nacisk/`): fundament składa się z płyty, brył na niej i sił. Mur i siłę przesuwa się ręką z boku, a na ukos w rzucie. Kroki idą jak na zajęciach: ciężary, N, M, mimośród, rdzeń, a poza rdzeniem trójkąt o długości 3c. Pytania odwrotne to najwęższa podstawa bez odrywania i siły z podanych nacisków. Ta sama funkcja liczy stopę fundamentową i „Tylko ściskanie” w rdzeniu dowolnego przekroju.

`Dokładność programu` (katalog `sprawdzenie/`) odpowiada na dwa różne pytania i nigdy ich nie miesza. „Czy dobrze liczy”: te same belki w innych programach i w książkach, o tym jest pierwsze zdanie. „Kiedy pęknie prawdziwa belka”: badania laboratoryjne, osobno zginanie, ścinanie i skręcanie, więc na osiach stoi jedna wielkość z jedną jednostką, nazwana słowami. Zleceniodawca przeczytał kiedyś 20% z laboratoriów jako błąd liczenia. Dane z testów, nie wpisane ręcznie.

`Przemieszczenia` (katalog `przemieszczenia/`): zadania z mechaniki budowli na belce, ramie i kratownicy, liczone przez `pakiety/metody`. To ekran zadania, a nie projektu: bez ciężaru własnego, współczynników, normy i rys, a liczby mają cztery cyfry znaczące, więc nie idą przez `format.ts`, tylko przez `przemieszczenia/liczby.ts`.
U góry stoi konstrukcja, która naprawdę się przemieszcza, z podanym powiększeniem, a pod nią rozwiązanie w krokach, w kolejności z zajęć. Różowe jest to, co się chwyta: punkt prowadzony po prętach, znaki więzi do zdjęcia, siła X i kreska podziału wykresu. X i koniec konstrukcji idą za ręką jeden do jednego, a szczelina zatrzaskuje się na zerze.
Metoda to pozycja w `METODY` i lista kroków (`Krok.tsx`), a nie nowy ekran. Lewy pasek, dane i oznaczenia daje każdej `Arkusz.tsx`. On też pokazuje ostrzeżenia rachunku, dlatego wymaga `uwagi` od każdej metody.
W „Reakcje i siły wewnętrzne” różowy przekrój idzie po prętach. Część, od której liczy się x, jest gruba, druga jest cieniem, a w przekroju stoją N, T i M w tę stronę, w którą naprawdę działają. Pod rysunkiem każdy pręt ma swoje przedziały: wzory, wartości na brzegach i ekstremum, w tej samej tabeli co belka w Obliczeniach (`obliczenia/PrzedzialSil.tsx`). x biegnie od lewej i od dołu, a „Licz od C” go odwraca. Reakcje wychodzą z równań dobranych tak, żeby każde dawało od razu jedną.
W metodzie przemieszczeń w węźle stoi blokada z ramieniem. Ramię jest styczne do pręta i idzie za ręką, a łuk przy węźle pokazuje moment, który blokada trzyma: krótszy, cieńszy i w końcu żaden. `End` zwalnia jedną blokadę przy pozostałych zamkniętych, więc naciskany na przemian prowadzi do wyniku tak jak metoda Crossa. Znak momentu na końcu pręta i strona rozciągana to dwie różne kolumny.
W ujęciu macierzowym obok konstrukcji stoi mapa macierzy K. Klik w pręt zapala jego pola na mapie, w tablicy powiązań i w tabeli z liczbami, a wskazane pole przesuwa węzeł o 1 i pokazuje, z których prętów jest suma. Trzy ruchy prowadzą do końca: skreśl podpory, rozwiąż, pokaż siły.
W nośności granicznej różowe kółko stoi tam, gdzie przekrój może się uplastycznić. Klik stawia przegub, drugi go zabiera, a w obciążonym przęśle przegub się przesuwa. Mechanizm rusza sam i da się go zatrzymać. Pod nim stoi wykres momentów z liniami M_pl, a w pasku przedział, w którym leży nośność: od dołu ze statyki, od góry z pracy. Gdy się zejdą, zdanie zmienia się z „Najwyżej” na „Nośność graniczna”.
W twierdzeniach o wzajemności stoją obok siebie dwa stany z przyczyną równą 1 i dwie liczby, które muszą być równe albo różnić się znakiem. Przyczyną jest siła, moment albo ruch podpory.
„Co mówi równanie” stoi w obu metodach zaraz za układem równań. Zdania powstają z tych samych więzi i blokad co liczby (`metody/src/znaczenie.ts`), a test sprawdza każde drugim rachunkiem: liczba przy zdaniu o przesuwie to przesuw węzła, a przy zdaniu o blokadzie jej reakcja. Wyraz równy zero mówi, dlaczego znika, i nie stoi w równaniu.

Praca obciążenia stoi pod przemieszczeniem punktu, gdy działają same siły: połowa iloczynu siły i jej przemieszczenia, a obok ta sama liczba z energii w prętach. Kąt skręcenia jest w klockach pod naprężeniami, gdy przekrój jest skręcany, i pyta tylko o długość pręta.

„Co się stanie po latach” stoi przy punkcie z bliska, bo tam są już jego σ i ε. Przełącznik mówi, co się nie zmienia: obciążenie (pełzanie) albo długość (relaksacja). Oba wykresy są obok siebie i liczą się z jednego φ.

„Wypadkowa układu sił” ma własne dane, bo to pierwsze zadanie ze statyki, zanim pojawi się belka. Siłę chwyta się w punkcie przyłożenia, a jej kierunek zmienia za drugi koniec. Rachunek na rzutach i sposób wykreślny (wielobok sił i sznurowy) liczą się osobno i mają się spotkać na jednej prostej. W ostatnim kroku student wpisuje to, co zmierzył na kartce, i widzi błąd względny.

„Układ tarcz” ma szesnaście schematów z ćwiczeń, a student wpisuje swoje wymiary i obciążenia. Najpierw liczy się więzi, potem dowodzi niezmienności regułami dwóch i trzech tarcz, także z przegubem fikcyjnym w przecięciu dwóch prętów, a na końcu wycina każdą tarczę i pisze jej trzy równania. Gdy przy tych wymiarach układ jest chwiejny, zdanie mówi to od razu, a kroki z siłami czekają.

„Płyta kołowa” liczy płytę pełną albo z otworem ze wzoru zamkniętego, więc liczby są dokładne, a stałe C₁ do C₄ widać w kroku. Wykresy w, M_r, M_φ i Q_r stoją pod przekrojem przez środek, w tej samej skali poziomej. Pod siłą skupioną momenty są teoretycznie nieskończone, więc wykres zaczyna się kawałek dalej, a zdanie mówi dlaczego.

„Drgania z masą prętów” to osobna metoda obok „Drgań z masami”: tam masa stoi w punkcie, a tu drga sama konstrukcja. Jeden pręt to jeden element, jak na zajęciach, a ostatni krok pokazuje, o ile taki podział zawyża częstości wobec gęstego. Masę metra bierze się z dobranego profilu, a bez profilu wpisuje ręką.

„Strefa sprężysta i moment graniczny” stoi pod punktem z bliska. Suwak prowadzi moment od zera do M₀, a na przekroju i na wykresie σ widać tę samą granicę między tym, co płynie, a tym, co jest jeszcze sprężyste. W „Nośności granicznej” jeden przycisk bierze stamtąd M₀ dla wszystkich prętów. Dopiero wtedy ostatni krok może pokazać strefy plastyczne wzdłuż belki, bo sama liczba M_pl nie mówi, przy jakim momencie płynie pierwsze włókno. Ręczna zmiana M_pl odcina ten krok od przekroju.

„Pytania o przekrój” pod klockami zadaje się po jednym: kiedy oba momenty bezwładności są równe, pod jakim kątem siła zgina tak samo w obu kierunkach, czy siła w danym miejscu skręca pręt i ile wynosi I względem innej osi. Wynik da się od razu wstawić do przekroju albo do naprężeń.

„Skąd wzór” to te same kroki co rachunek: wzór, podstawienie i liczba w każdym wierszu, więc widać, że przekształcenie niczego nie zmienia. Są trzy: σ_kr od smukłości pod wyboczeniem, moment statyczny z całki pod wzorami przekroju i twierdzenie redukcyjne przy przemieszczeniu punktu.

„To samo na literach” w metodzie przemieszczeń i „Prawa strona na literach” w ujęciu macierzowym zapisują współczynniki, momenty i siły poprzeczne na a, b, c, q, P i M z dokładnymi ułamkami. Test podstawia do wzorów inne wymiary i inne siły i porównuje z rachunkiem na liczbach. Układ, w którym jedno obciążenie zależy od dwóch długości, dostaje powód zamiast wzoru.

„Łuk kołowy” ma własne dane, bo nie jest prętami: promień, kąt i siły na wolnym końcu. Moment to zawsze a + b·sin φ + c·cos φ, więc całka po kącie jest dokładna. Podpora na końcu dokłada metodę sił. Test porównuje całkę z łamaną z 40 prętów i z całkowaniem krzywizny.

W liniach wpływu po konstrukcji jedzie siła 1, a pod drogą stoi linia z rzędną w miejscu siły. Plus rysuje się w dół. Układ wyznaczalny idzie drogą z równowagi części bez siły, niewyznaczalny z metody sił i twierdzenia Maxwella, a kratownica przekrojem Rittera w węźle, w którym siła akurat stoi. Na końcu linia liczy wynik od sił z zadania.
W stateczności rama kołysze się w postaci wyboczenia, a pod nią stoi krzywa: ile razy większe jest wychylenie od tej samej małej siły z boku. Suwak przesuwa obciążenie aż do siły krytycznej. Liczby przy siłach to krotności P, a wynik ma postać P_kr = k·EI, jak na egzaminie. Wzory z funkcjami α′, β′, γ′ i α″ liczą siłę krytyczną osobno od silnika, a gdy nie obejmują konstrukcji, ekran to mówi.
W drganiach masę się szarpie, a osobny suwak obok pręta przesuwa ją po konstrukcji. Po puszczeniu wyższe postacie gasną pierwsze. Pod konstrukcją stoi krzywa wzmocnienia z częstością siły do przesuwania i strefą rezonansu. Obok wyniku zawsze stoi p/ω najbliższej częstości i granice strefy, bo samo „tak” albo „nie” nie mówi, ile brakuje. Źródła podają różne granice i strefę wybiera się w kroku o rezonansie. Na początku stoi najszersza, a kto weźmie węższą, między nią a najszerszą i tak czyta „Blisko rezonansu”. Siła działa na masę albo obok niej i wtedy ma własny suwak. Naprężenia dochodzą, gdy pręty mają profile. Ekran podaje, ile razy wolniej niż naprawdę drga rysunek. Przy `prefers-reduced-motion` konstrukcja stoi wychylona w obie strony naraz.
Od punktu idzie strzałka do miejsca, w którym się znalazł, a δ przy niej podaje wypadkową i kąt do poziomu. Klik prowadzi do szkicu ze składowymi. Gdy punkt idzie tylko w pionie albo w poziomie, δ nie ma, bo powtarzałaby składową.
W przegubie każda strona obraca się inaczej, więc przy punkcie stoją obroty obu prętów i obrót wzajemny Δφ, a moment jednostkowy staje na wybranym pręcie. Temperaturę podaje się na zewnątrz i w środku, a pręt, obok którego jest inaczej, wybiera się z listy i dostaje własną parę. Konstrukcja z rysunku, która ma już temperaturę, pokazuje ją w panelu jako różnicę i ogrzanie każdego pręta, bo panel czyta ten sam układ co wynik.
Sztywność prętów jest wpisana albo z profili. Profile mają grupy, bo słup i rygiel rzadko są takie same: pierwsza grupa to reszta prętów, a w następnych klika się te, które do nich należą. Przyjęte profile i naprężenia są wtedy krokami rozwiązania.
Pierwszą pozycją na liście układów jest to, co jest otwarte: „Moja belka” albo „Moja konstrukcja” z rysunku. Ekran bierze ją przez `useMoje` i nigdy jej nie zmienia. Przy więcej niż sześciu blokadach napis ma tylko ta, która trzyma najwięcej, i ta w ręku. „Krok po kroku” zakrywa następny krok i najpierw pyta o liczbę. Moment leży po stronie rozciąganej i nie ma znaku, siły podłużne i poprzeczne mają znak w kółku, a kratownica zamiast pól ma kolor i liczbę przy pręcie. Zmiany danych zostają na tym ekranie: belka z programu dostaje kopię, a ⌘Z i `Cofnij` w nagłówku cofają najpierw je. Gdy belka się zmieni, kopia i jej kroki znikają z ekranu, a wracają razem z tą samą belką.
Rysunek płaskiego układu (`przemieszczenia/rysunek/`) nie zna stanu ekranu ani gestów i nadaje się do każdego widoku z ramą.

`Błąd na budowie` (katalog `pomylka/`): ta sama belka drugi raz, z jedną pomyłką. Wejście jest jedno, przy belce, która wytrzyma. Druga belka zjeżdża spod pierwszej i na oczach traci to, o czym mówi pomyłka: `scena/zmiana-zbrojenia.ts` mówi, który pręt dokąd jedzie, a który wypada. Projekt się nie zmienia, pomyłka to osobny projekt z silnika. Pomyłki, której nie da się popełnić, nie chowamy, tylko mówimy dlaczego.

Tego, czego brakuje, nie da się zobaczyć, więc wypadające zbrojenie najpierw zapala się na różowo, a potem zostawia przerywany ślad. Do startu ślad stoi, a beton jest blady, bo mowa o zbrojeniu. Przy zerze nie ma strzałek, rys ani ugięcia od obciążeń z projektu: belka niesie najwyżej własny ciężar i napis przy suwaku to mówi. Potem ten sam ciężar rośnie na obu belkach (`pomylka/wspolny-pokaz.ts`). Zegar idzie za obciążeniem i za ugięciem, tak jak prasa w laboratorium: pręty płyną przy ostatnich kilku procentach siły, więc przy równym tempie ostrzeżenie mignęłoby w pół sekundy. Gdy jedna belka pęka, ciężar czeka, a przy niej staje „Pękła przy 153%”. Strzałki obu belek mają tę samą długość przy tym samym ciężarze. W niskim oknie laptopa lista pomyłek po starcie zwija się do jednego pola, żeby obie belki, suwak i odpowiedź było widać bez przewijania. Przed startem jest jedno pytanie: czy belka z pomyłką ostrzeże. Po pęknięciu program nie ocenia odpowiedzi, tylko mówi, ile takich belek tak kończy. Ścięcie bez ostrzeżenia to jeden z możliwych końców, dlatego obok zdania stoi dziesięć małych belek, z których tyle jest pękniętych, ile wychodzi z rozrzutu w laboratoriach.

`Ile jeszcze uniesie`: jedno pytanie (kto albo co, i gdzie) i jedna liczba z kilogramami, pod nią pręt, który decyduje. Obok bryły pytanie stoi nad odpowiedzią, więc nie skacze, gdy zdań pod liczbą przybywa. „Belka już stoi” odsłania dane, przy których wolno odpowiedzieć „Nie wiem”; wynik ma wtedy wariant prawdopodobny i ostrożny.
`Porównaj z innym wynikiem` (katalog `roznica/`): cudze liczby po lewej, a na środku dwa rachunki na jednej belce. Zdanie stoi zawsze nad polami i mówi tyle, ile wiadomo: „Najpewniej: …”, „Pasuje kilka powodów” albo „Żaden znany powód nie pasuje”. Powód jest przełącznikiem. Włączony przesuwa linię Strzemienia na przerywaną w 450 ms, i to jedyny wykres, którego dane się animują: ruch jest tu odpowiedzią, bo pokazuje, że jeden rachunek przechodzi w drugi. Kilka powodów naraz to kilka przełączników, a na cudzej linii staje dopiero ostatni włączony. Da się go zawrócić w połowie, a przy `prefers-reduced-motion` zmiana jest od razu. Liczba, której program nie jest pewny, dostaje następną do sprawdzenia. Przerywana linia nigdy nie udaje cudzego wykresu: bez tabeli nosi nazwę powodu, a cudza jest tylko kropka.
`Otwórz z Robota albo SAF`: rysunek konstrukcji z pliku. Główny przycisk otwiera ją całą, a gdy plik to jedna prosta belka, otwiera belkę. Z pliku `.str` da się wziąć też jeden ciąg prętów, na rysunku różowy, i zrobić z niego belkę. Program pyta wtedy tylko o obciążenia, których nazwa nic nie mówi, i wypisuje linie, których nie zrozumiał, z numerem i powodem.
`Wyboczenie` ramy: po lewej postać wyboczenia w ruchu, po prawej jedno zdanie o tym, ile razy mogą wzrosnąć obciążenia, drugie o tym, czy trzeba liczyć drugi rząd, i słupy z długością wyboczeniową. Rama z obwiednią bierze najgorszą kombinację i ją nazywa. Długość, która nie opisuje słupa, bo wyboczenie zaczyna się w innym, stoi w nawiasie.
`Nośność graniczna` ramy: po lewej mechanizm w ruchu z kółkami w przegubach, po prawej ile razy mogą wzrosnąć obciążenia, nazwa mechanizmu (belkowy, przechyłowy, złożony) i miejsca przegubów. Niżej stoi moment, który przenosi każdy przekrój, i skąd jest: z profilu, ze zbrojenia rygla albo przyjęty. Wpisany ręcznie wygrywa i nie zapisuje się w dokumencie.
`Zabierz do Robota` (katalog `wymiana/`): po lewej dokąd i przycisk zapisu, na środku kartka: pięć kroków w tamtym programie i trzy liczby do porównania. Czego plik nie przeniesie, stoi obok przycisku, zanim ktoś go naciśnie, a nie w pliku. Temperatura i osiadanie nie wchodzą do pliku Robota, więc dostają tabelę wierszy do przepisania.
`Przed obroną` (katalog `obrona/`, pytania w `pakiety/obrona`): po lewej rygiel, słup i stopa, o które program pyta, na środku jedno pytanie, a obok rysunek. Rozmowa ma dziewięć pytań w kolejności z obrony. Zła odpowiedź i „Nie wiem” pokazują to samo wyjaśnienie: liczbę, powód i krok z obliczeń. Gdy coś się zmienia, najpierw widać rysunek przed i po w jednej skali, a liczby dochodzą po odpowiedzi. Nie ma punktów ani zegara. Na końcu stoi lista pytań do powtórki. Pytanie, przyciski i rysunek mieszczą się w 1280 × 629 bez przewijania.
`Żebro na podciągu`: jedno pytanie z sali, „Dlaczego w Robocie zniknął moment nad podciągiem?”, i suwak wysokości podciągu.
`Rozrysowanie prętów` (katalog `prety/`): od góry belka, na tej samej osi obwiednia momentów z nośnością i poziomami opisanymi prętami („2⌀20”), a pod nią wyciągnięte pręty i wykaz stali, wskazywane w obie strony. Tak wygląda arkusz, który oddaje się na konstrukcjach betonowych. Na kartce dochodzą wymiary podpór i światła, łańcuchy wymiarowe przekroju, strzemię w skali z wymiarami i długości odgięć. Rygiel ramy ma na końcach słupy, a nie podpory. Wykaz ma osobną kolumnę na każdą średnicę, a pod nią długość, masę metra i masę. Sumy liczy się z zaokrąglonych liczb, które stoją wyżej, więc kto je doda, dostanie to samo.

`Rysunek zbrojenia` (katalog `rysunek/`) robi to samo dla słupa, stopy i płyty. Części rysunku (widok, przekroje, kształty prętów i wykaz) przychodzą z silnika w milimetrach, a okno układa je na kartce i dobiera skalę: najmniej kartek, ale nie drobniej niż 1:50, jeżeli większa skala się mieści. Rzut płyty, który w 1:100 nie wchodzi na kartkę, dzieli się na części. Cięcie omija otwory, słupy i podpory, każda część mówi, która jest obok, a przy wykazie stoi mały plan podziału. Na liście skal są też te większe, w których rzut idzie w częściach. Pasmo stropu leży dłuższym bokiem poziomo, tak jak na kartce. Słup pokazuje zakład z prętami z dołu, zagęszczenie strzemion i koniec prętów w ryglu albo na wyższym piętrze. W ramie i w stropie rygiel nad słupem i pręty startowe stopy biorą się z sąsiednich elementów, a w słupie samodzielnym wpisuje się wysokość rygla w oknie. Płyta ma rzut prętów dolnych i górnych: jeden pręt z każdej grupy i linijkę, na której leżą pozostałe. Przy skośnej krawędzi grupa ma długość „od … do …”, a w wykazie średnią.

`Rysunki zbrojenia` to wszystkie elementy stropu albo ramy w jednym oknie i w jednym PDF. `komplet.ts` bierze elementy z opisu, więc niczego nie trzeba otwierać, a kartki rysuje ten sam kod co okno jednego elementu. Pierwsza kartka to spis rysunków ze zbiorczym wykazem stali: masa z kartki elementu razy liczba sztuk. Pod nim stoi, czego w komplecie nie ma i dlaczego. Każda kartka, także A4, ma tabliczkę. Od gotowego stropu do PDF jest najwyżej pięć kliknięć, pilnuje tego `komplet-rysunkow.test.ts`.
Różowe są końce prętów. Linia nośności, masa i warunki idą za ręką w tej samej klatce. Kółko na obwiedni to miejsce, w którym pręt przestaje być potrzebny. Koniec przyciągają trzy miejsca: koniec belki, najkrótszy dozwolony koniec i pełne zakotwienie za tym punktem. Za krótki pręt zostawia na obwiedni czerwony odcinek i liczbę, ile brakuje.
To ta sama strona co dawne „Pręty na budowę”, a nie trzecia obok niej i Wykresów: dwie trzecie arkusza już tam były, na Wykresach nie ma miejsca na pręty, a rysunek na budowę i arkusz na zajęcia różnią się tylko obwiednią, którą na wydruku można wyłączyć. Druk: A4 do A1, skala do wyboru, a od A3 tabelka rysunkowa. Pręty, które na siebie nie zachodzą, stoją w jednym rzędzie, więc trzy przęsła mieszczą się na ekranie bez przewijania.

`Zadanie dla studentów` (katalog `zadania/`): jedna strona dla dwóch osób.
Wykładowca klika liczbę przy belce i od razu ma ją zmienną, w proponowanym zakresie. Okienko pozwala poprawić od, do i co. Największe zdanie mówi, ile różnych belek z tego wyjdzie, a pod belką stoją trzy przykłady. Trzy części, `Dane`, `Pytania` i `Klucz`, to wiersze lewego paska, takie jak dane belki. Pod nimi jest jeden ciemny przycisk: druk.
To samo zadanie zmienione w dwóch oknach daje pytanie „Która wersja ma zostać?”, takie jak przy projektach (`api/PytanieOWersje.tsx`), z tabelą samych różnic. Można zostawić swoją, wziąć tę z drugiego okna albo zapisać swoją jako kopię.

Student dostaje link albo plik i wpisuje numer z listy. Widzi belkę, dane i puste pola. Wyniku program sam nie pokazuje: mówi o nim dopiero przycisk „Pokaż w programie, z wynikami”. Największe zdanie wskazuje pierwszą pomyłkę. Zła odpowiedź ma znak i pogrubienie, bez czerwieni, bo czerwony znaczy przekroczenie. Zaczęte zadanie stoi na liście zadań z numerem studenta. Gdy liczb nie da się zapisać, zdanie pod numerem mówi dlaczego i co zrobić, zanim ktoś zamknie okno. Dopóki zadanie jest otwarte, agent odmawia. „Zamknij zadanie” wraca do listy, a belka otwarta z zadania zostaje dla agenta zamknięta. Gdy belek nie da się policzyć, ekran to mówi i daje spróbować jeszcze raz.

Zakres obliczeń, czyli czego program nie sprawdza, stoi tylko na papierze: w notce przy założeniach, a w opisie stropu na ostatniej kartce. Na żadnym ekranie.

### Gdzie wpiąć nowe rzeczy

| Rzecz | Miejsce |
| --- | --- |
| Nowy rodzaj zapisywanego dokumentu | `RODZAJE` w `pakiety/dokumenty`, słowa w `stan/slowa.ts`, a na ekranie `stan/dokument.ts` i `powloka/index.tsx` |
| Nowa zakładka albo strona | `powloka/widoki.ts`, a stronę także w menu w `powloka/Naglowek.tsx`. Strona zwraca `ZPaskami` z `powloka/Paski.tsx`: jej pytanie i odpowiedź idą do lewego paska, reszta na środek. Moduł z polem `pusty` nie ma wejścia, po zbudowaniu widoku pole się usuwa |
| Nowa metoda z mechaniki budowli | Kroki bez ekranu w `pakiety/metody`, a na ekranie pozycja w `METODY` i lista `KrokMetody` w `przemieszczenia/` |
| Nowy przycisk | `Przycisk` z `ui/`, zawsze ze znakiem. Kilka obok siebie w `Przyciski`. W zdaniu i w nazwie wiersza tabeli `Odnosnik`, a wiersz, który prowadzi na inną stronę, to `WierszPrzejscia` z `ui/przejscia.tsx`. Test na każdym ekranie nie przepuszcza tekstu, który reaguje na klik, ani rzeczy podobnej do przycisku, która nic nie robi |
| Nowa zakładka prawego paska | `ZAKLADKI` w `powloka/Paski.tsx` i typ `Panel` w `stan/widok.ts` |
| Nowy kształt klocka | `zKsztaltKlocka` i `surowyKontur` w silniku, wymiary w `klocki/uklad.ts` i linie w `klocki/wymiary.ts`. Rysunek, przyklejanie i obliczenia biorą brzeg z silnika |
| Nowy rodzaj podpory albo przegubu | Nazwę, zdanie i więzi podaje silnik. Znak rysuje `schemat/symbole.ts` z samych więzi, jeden dla wyboru, schematu, galerii i notki. Konstrukcję na bryle dodaje `scena/podpory.ts` |
| Coś, co widać tylko na bryle | `naBryle` w `stan/widok.ts`: zmienia to i wraca do bryły z każdego widoku |
| Pękająca belka | `stan/pekanie.ts` trzyma w jednym zapisie wszystko, co wiadomo o belce: wynik próby, pytanie, wybór i film. Zapis powstaje od nowa przy każdej zmianie, a odczytać go można tylko razem z belką (`useCoWiadomoO(projekt)`), więc nic nie przechodzi na następną. `stan/zniszczenie.ts` zleca próby i układa zdania. `stan/pokaz.ts` to oś czasu, `scena/Ruch.tsx` rysuje klatki. Ten sam pokaz dostaje bryła na stronie głównej i w Próbie |
| Nowe sprawdzenie w silniku | Pojawia się samo na liście warunków i w Obliczeniach, gdy jego status jest inny niż `nieDotyczy`. Nowa grupa wymaga nazwy w `obliczenia/index.tsx` i wagi w `powloka/werdykt.ts`, kompilator o tym przypomni |
| Rzecz do zmiany przy przekroczeniu | `coZmienic` w `powloka/dzialania.ts`, wartości przyjęte przez program w `powloka/przyjete.ts` |
| Coś nowego w przekroju | `przekroj/index.tsx`: osobne spojrzenie na przekrój to pozycja listy nad rysunkiem, ze znakiem i jednym zdaniem, a liczby do niego przycisk pod rysunkiem, nazwany po tym, co się pokaże. To lista, a nie przełącznik, bo cztery nazwy nie mieszczą się w pasku 320 px, a z pożarem jest ich pięć. Rzecz do chwycenia na rysunku to `Uchwyt`. Kolumna naprężeń stycznych stoi obok σ na poziomie 1 tylko wtedy, gdy ścinanie jest istotne |
| Pożar | Wejście jest w grupie Obciążenia, a po włączeniu pożar ma własny wiersz danych: `dane/Pozar.tsx`. Obraz włącza mapa `temperatura`, a chwilę trzyma `pozar/stan.ts` |
| Kierunek obciążenia | `dane/Kierunek.tsx` i `stan/kierunki.ts`. Siła podłużna to nie rodzaj obciążenia, tylko kierunek „wzdłuż” siły albo obciążenia rozłożonego |
| Obciążenie ze stropu | `strop/`: warstwy i użytkowanie zamieniają się w zwykłe obciążenia belki, a na liście są jednym wierszem |
| Rama, słup albo stopa w zadaniu | Wpis w `ELEMENTY` w `pakiety/zadania`, opis w [ZADANIA.md](ZADANIA.md), a na ekranie jej rysunek i fakty na kartkę obok `zadania/Rysunek.tsx` i `zadania/karta.ts` |
| Obliczenie dłuższe niż klatka | Wątek: pęknięcie w `stan/liczydlo.ts`, przegląd belek na kilku wątkach w `znajdz/praca.ts`, reszta w `uniesie/usePraca.ts`. Ekran pokazuje poprzedni wynik, aż przyjdzie nowy, a o pękaniu milczy, dopóki nie zbada belki z ekranu. Wątek, którego nie potrzebuje pierwszy ekran, rusza przy pierwszym użyciu, a jego kod wchodzi do pliku widoku (`?worker&inline`), żeby działał bez serwera |
| Nowy rodzaj konstrukcji | Karta w `KARTY` w `uklad/Start.tsx`, pole `rodzaj` w dokumencie, `otworzTresc` w `stan/dokument.ts`, ekran obok `EkranKonstrukcji` w `powloka/index.tsx`. Oddaje on `ZPaskami` osobno `odpowiedz` i `dane` |
| Pole słupa albo stopy, które ma się zapisywać w stropie | `na-uklad.ts` w `pakiety/strop`: lista pól i odczyt z układu. Ekrany łączy `teczka/ekrany.ts`, a `useZeStropu()` mówi ekranowi, że należy do stropu |
| Element, który otwiera się jak belka, a nią nie jest | `OtwartyPret` w `stan/uklad.ts`: własne `analizuj`, własne pola w `grupy` i rodzaje obciążeń, których nie przyjmuje |
| Gotowa konstrukcja do wyboru | `ZACZATKI` w `uklad/zaczatki.ts`. Obrazek karty powstaje z niej sam |
| Narzędzie rysunku | `NARZEDZIA` w `uklad/Narzedzia.tsx`, klik w `uklad/gesty.ts`, skrót w `uklad/klawisze.ts` |
| Cięgna | Element w grupie Zbrojenie, widoczny dopiero po dodaniu |

## Podział plików w `aplikacja/web/src`

| Katalog | Zawartość |
| --- | --- |
| `styl/`, `ui/`, `format.ts`, `os-x.ts`, `stan/` | fundament wspólny. Wygląd przycisków, menu, list, dymków, pól i znaków biorą wszyscy z `ui/` |
| `powloka/` | góra, dwa paski z krawędziami, odpowiedź z listą warunków, zakładka Norma, skróty, spis widoków |
| `api/` | zapis na dysku i w przeglądarce, projekty, konflikt wersji, belka w linku, powiadomienia |
| `dane/` | lista danych belki i założenia normowe |
| `strop/` | obciążenie zebrane z warstw stropu, w grupie Obciążenia i w notce |
| `schemat/`, `wykresy/` | schemat z przeciąganiem i wykresy na wspólnej osi |
| `scena/` | bryła 3D |
| `siatka/` | siatka pod rysunkiem: kreski i liczby, zapamiętany wybór i przełącznik do zakładki Widok |
| `gest/` | jedyne miejsce, które śledzi wskaźnik: rzecz w ręku, ciągnięcie, najechanie i ruch obrazu |
| `kamera/` | jedyna kamera programu i znacznik osi. `prawo.ts` zna granice i ruch, `reka.ts` gesty, `rownolegla.ts` rzut równoległy i kształt konstrukcji, a `ekran.ts` łączy je z ekranem |
| `uklad/` | konstrukcja z prętów: ekran startowy, rysowanie, bryła, wykresy i otwieranie rygla jak belki. `model.ts` zmienia dokument czystymi funkcjami, `gesty.ts` zamienia ruch myszy i palca na te zmiany, `belka.ts` wycina rygiel, `schematy.ts` zna symbole i relacje schematów, a `obwiednia.ts` pamięta policzoną obwiednię |
| `slup/` | słup: bryła z siłą, krzywa M-N, przekrój z prętami do ciągnięcia, trzy długości wyboczeniowe, próba i obliczenia. `model.ts` zmienia dokument, `wynik.ts` pamięta rachunek, `prety.ts` zamienia ruch pręta na zbrojenie |
| `stopa/` | stopa i ława: bryła z naciskiem gruntu, rzut, przekrój, przebicie, dobór i obliczenia. `model.ts` zmienia dokument, `ruchy.ts` mówi, co znaczy pociągnięcie każdej rzeczy, `przestrzen.ts` ma wspólne punkty bryły i uchwytów |
| `stal/` | belka stalowa: bryła w obliczonym kształcie, pytanie o górny pas, dane, obliczenia. `ksztalt.ts` zamienia wynik na przekroje na rysunku, `ruch.ts` prowadzi je sprężynami, `klatki.ts` liczy klatki |
| `teczka/` | strop: rzut z liniami, bryły z drogą siły, lista elementów i zestawienie sił. `geometria.ts` układa bryły i strumień, `linie.ts` i `polaczenia.ts` zmieniają dokument czystymi funkcjami, `elementy.ts` zamienia płytę i żebro na belkę i z powrotem, `sprawdzanie.ts` pilnuje sprawdzeń w tle |
| `opis/` | opis obliczeń stropu do druku. `tresc.ts` zbiera wyniki pozycji, `pozycja.tsx` układa rozdziały, `brakuje.ts` mówi, co trzeba dopisać. Kartki i ich podział są z `notka/` |
| `powierzchnia/` | ściana i płyta. `model.ts` zmienia dokument czystymi funkcjami, `licz.ts` liczy wszystko, co widać, w wątku z `pracownik.ts`, `rozmieszczenie.ts` mówi rysunkowi i ręce, gdzie co stoi, a `gesty.ts` zamienia ruch na zmiany |
| `przekroj/`, `obliczenia/` | przekrój z naprężeniami i rdzeniem, ślad obliczeń i ugięcie w czasie |
| `klocki/` | dowolny przekrój z klocków: układanie, rdzeń, naprężenia, dobór wymiaru |
| `przyklady/`, `porownanie/` | galeria gotowych belek, porównanie kilku przekrojów |
| `roznica/` | porównanie z innym wynikiem, belka z Robota i żebro na podciągu |
| `uniesie/`, `prety/` | ile jeszcze uniesie belka, rozrysowanie prętów z obwiednią i propozycje zmian |
| `pomylka/` | błąd na budowie: ta sama belka z jedną pomyłką obok belki z projektu. Pomyłki liczy silnik w tym samym wątku co `uniesie/` |
| `docx/` | opis i notka jako plik Worda: `z-tresci.ts` zamienia treść na bloki, a sam plik składa `@strzemie/wymiana` |
| `druk/` | `Rysunki.tsx` to lista rysunków z tego, co już stoi na stronie. Zbiera je i nazywa `rysunki.ts`: pozycja z ostatniego `h1` i pierwsze zdanie opisu, na przykład „Rygiel DE, moment zginający.png”. `obraz.ts` robi z nich SVG i PNG w 384 dpi, a `data-naglowek` to tytuł, którego rysunek sam nie ma. Wykres z ekranu zapisuje się w wersji z kartki (`WykresyNaPapierze.tsx`), bo na ekranie jest szeroki na całe okno i ma kursor, a w Wordzie pismo wyszłoby za drobne. Poza tym podgląd kartek, przycisk `Drukuj` i czekanie, aż kartki są ułożone. Drukuje tylko ten katalog, pilnuje tego reguła `repo/jeden-druk` |
| `rysunek/` | rysunek zbrojenia słupa, stopy i płyty. `zrodla.ts` bierze element z ekranu razem z sąsiadami, `arkusz.ts` układa części na kartkach. Okno i tabelka rysunkowa są z `prety/OknoKartek.tsx` |
| `znajdz/` | belka z rozpiętości i obciążenia: pytanie z bieżącej belki, wątki przeglądu, wybór i chmura |
| `pozar/` | przekrój w pożarze: mapa temperatury, suwak minut, spadek nośności |
| `zadania/` | zadanie dla studentów: układanie, klucz, kartki do druku i sprawdzanie liczb |
| `przemieszczenia/` | przemieszczenia i metoda sił krok po kroku, a w `rysunek/` wspólny rysunek płaskiego układu |
| `proba/`, `algorytm/`, `sprawdzenie/`, `notka/` | pozostałe widoki |

Każdy moduł wystawia jeden komponent z `index.tsx` i ma własny plik `*.module.css`. Moduły nie importują się nawzajem, rozmawiają przez `stan/`. Składa je `powloka/`.

## Zasady wspólne

- Skala pozioma tylko z `os-x.ts`. Nikt nie liczy `x → px` po swojemu.
- Liczby tylko przez `format.ts`. Wartość nieskończona lub NaN to `–` z powodem.
- Teksty krótkie, zwykłym językiem, zdaniami. Bez wersalików jako stylu, bez ozdobników. Przycisk mówi, co zrobi.
- Dane się nie animują. Listy rosną spod klikniętego wiersza, menu z przycisku, pasek wysuwa się z brzegu, 180 do 240 ms, i każdy ruch da się zawrócić w połowie, według tokenów i skilla emil-design-eng, zawsze z wariantem `prefers-reduced-motion` i `:hover` tylko dla myszy.
- Zanim przyjdzie krój, tekst zajmuje tyle samo miejsca (`Sofia zastępcza` w `styl/baza.css`), więc przy wczytywaniu nic nie podjeżdża.
- Program nie zgaduje, kim jest użytkownik: „ile wpisano”, a nie „ile wpisałeś”.
- Każda rzecz dostępna myszą jest dostępna z klawiatury. Fokus jest widoczny.
- Liczba wpisana bez Entera nie ginie. Zwykłe pole zmienia dane od razu, a pole, które czeka na zatwierdzenie, zatwierdza `zatwierdzPole` ze `stan/niezatwierdzone.ts`, zanim zniknie okno, strona albo dokument.
- To samo powiadomienie drugi raz odświeża się w miejscu. Powiadomienie z przyciskiem jest zawsze osobne, bo każde „Cofnij” cofa co innego.
- Litera D, K, M, Z albo O otwiera grupę danych, Enter prowadzi do następnego pola, Delete na nazwie usuwa wiersz. W jednym polu wolno wpisać „25x45”, „3fi16” i „6co200”. O skrótach mówią dymki, nie tekst na ekranie.
