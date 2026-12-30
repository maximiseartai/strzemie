# 18. Układ aplikacji: co stoi, co się chowa i jakim znakiem się otwiera

Stan na 30.12.2026. Pytanie, które ten raport rozstrzyga: **co stoi na ekranie na stałe, co się chowa, gdzie i jakim znakiem się to otwiera, gdy środkiem ekranu jest bryła 3D, z lewej są dane, a z prawej szczegóły zaznaczonej rzeczy?**

Oznaczenia: `[zmierzone]` = odczytane z działającego produktu w przeglądarce. `[z kodu]` = przeczytane w źródle. `[udokumentowane]` = strona producenta. `[prototyp]` = sprawdzone na prototypie trzech układów. `[decyzja]` = wybór projektowy, nie fakt.

## 1. Rekomendacja

Zbuduj **układ 1, pasek u góry**. Sterowanie stoi w trzech miejscach zamiast siedmiu i każde odpowiada na jedno pytanie:

| Miejsce | Pytanie | Zawartość |
| --- | --- | --- |
| Góra | Na co patrzę i co mogę z tym zrobić? | nazwa belki z menu, cztery widoki, cofanie, `Drukuj`, `Widok` |
| Lewy pasek | Co mam i czy wytrzyma? | odpowiedź, jeden następny krok, pięć grup danych |
| Prawy pasek, na życzenie | Jak na to patrzę i co jest w środku? | zakładki `Widok`, `Przekrój`, `Norma` |

Na belce zostają tylko chwyty i legenda. Kontrolka z trzynastoma pozycjami w prawym dolnym rogu znika. Oba paski ciągnie się za krawędź i chowa jednym przyciskiem albo klawiszem `[` i `]`. Każda funkcja ma ikonę i słowo.

Po pierwszym otwarciu widać belkę, jedno zdanie i pięć wierszy, tak jak dziś. Z 13 sterowań 12 to dziś sam tekst. W układzie 1 jest ich 18: 12 z ikoną i słowem, 3 z samą ikoną, a bez ikony zostają nazwa belki, zdanie odpowiedzi i legenda `[zmierzone]`.

## 2. Dziś: siedem miejsc

Policzone na działającej aplikacji, 1440 × 900.

| Nr | Miejsce | Co tam jest |
| --- | --- | --- |
| 1 | nagłówek, lewa | nazwa, stan zapisu |
| 2 | nagłówek, środek | cztery zakładki |
| 3 | nagłówek, prawa | cofanie, `Menu` z dziewięcioma pozycjami |
| 4 | kolumna, góra | odpowiedź i lista warunków |
| 5 | kolumna, dół | pięć grup danych |
| 6 | prawy dolny róg bryły | mapa, wykres na belce, skala ugięcia i kamera w jednym menu |
| 7 | prawy panel | przekrój albo `Dla specjalisty`, z własnym polem i krzyżykiem |

Pięć największych kłopotów z hierarchią:

1. **Prawy panel otwiera się z dwóch niepowiązanych miejsc**: przekrój z belki, `Dla specjalisty` z menu. Nikt nie zgadnie, że to ten sam panel.
2. **Kamera jest schowana pod słowem „Wytężenie”.** Kto chce spojrzeć z góry, nie ma powodu tam kliknąć.
3. **`Menu` miesza cztery rodzaje rzeczy**: pliki, pytania o belkę, wydruki i strony o programie.
4. **Podkreślenie znaczy wszystko**: wartość, przycisk, rozwinięcie i pobranie pliku wyglądają tak samo.
5. **„Przekrój” to dwie różne rzeczy**: z lewej wymiary, z prawej naprężenia.

## 3. Słownictwo

Opis mógł nazywać trzy różne problemy:

| Możliwy problem | Nazwa | Po czym go poznać |
| --- | --- | --- |
| Za dużo widać naraz | stopniowe odsłanianie | po schowaniu połowy rzeczy człowiek radzi sobie lepiej |
| Rzeczy stoją w nieprzewidywalnych miejscach | architektura informacji | człowiek wie, czego chce, ale szuka w złym rogu |
| Nie wiadomo, co jest przyciskiem | czytelność działania (affordance) | człowiek patrzy na właściwą rzecz i nie wie, że da się ją kliknąć |

Najbliżej jest **drugi**: zleceniodawca wylicza miejsca („lewy sidebar, na dole, do góry, po prawej”), a kierunek odsłaniania sam pochwalił. Trzeci jest mniejszy i załatwiają go ikony.

### Pojęcia, od najbardziej zmieniających to, co powstanie

Każdy odnośnik otwarty i sprawdzony.

| Pojęcie | Znaczenie | Co nazywa w opisie | Kto tak mówi | O co pozwala poprosić |
| --- | --- | --- | --- | --- |
| **Inspektor** (inspector) | Pasek ze szczegółami rzeczy, która jest teraz zaznaczona. Zmienia się razem z zaznaczeniem | „prawy sidebar” | [Apple, Panels](https://developer.apple.com/design/human-interface-guidelines/panels) | „Prawy pasek ma być inspektorem. Bez zaznaczenia pokazuje ustawienia widoku” |
| **Kadr odporny na obrót** (tight framing for all angles) | Odległość kamery policzona tak, że przedmiot mieści się w oknie przy każdym kącie | „cały czas belka ma być widoczna w całości” | [model-viewer, `camera-orbit`: 100%](https://github.com/google/model-viewer/blob/master/packages/modelviewer.dev/data/docs.json) | „Najmniejsza odległość ma mieścić belkę przy każdym obrocie” |
| **Margines kadru** (viewport padding) | Ile pikseli od każdej krawędzi zasłaniają paski | belka wchodzi pod pasek | [MapLibre, PaddingOptions](https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/PaddingOptions/) | „Kamera ma dostać margines z lewej i z prawej, a płótno nie zmienia rozmiaru” |
| **Dzielnik okna** (window splitter) | Ruchoma krawędź między dwiema częściami okna, dostępna też z klawiatury | „chwytać krawędź i przeciągać” | [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/) | „Krawędź ma rolę `separator`, strzałki, Home, End i Enter” |
| **Zapadka zwijania** (collapse threshold) | Pasek trzyma swoje minimum, a dopiero dużo poniżej znika | „przycisk, który chowa sidebar”, tylko w ruchu | [react-resizable-panels, `collapsedThreshold`](https://github.com/bvaughn/react-resizable-panels) | „Znika poniżej połowy minimum i wraca w tym samym ruchu” |
| **Stopniowe odsłanianie** (progressive disclosure) | Rzeczy rzadkie czekają na drugim poziomie. Trzeci poziom zwykle już gubi ludzi | „co widać od razu, co trzeba rozwinąć” | [Nielsen Norman Group](https://www.nngroup.com/articles/progressive-disclosure/) | „Nic nie leży głębiej niż dwa kliknięcia” |
| **Zapach informacji** (information scent) | Na ile napis pozwala zgadnąć, co jest za nim | „ma się domyślić, gdzie co jest” | [Nielsen Norman Group](https://www.nngroup.com/articles/information-scent/) | „Każda nazwa w menu ma zapowiadać, co się otworzy” |
| **Podpis ikony** (icon label) | Słowo widoczne stale, nie po najechaniu | „oprócz tekstu ikonki” | [Nielsen Norman Group](https://www.nngroup.com/articles/icon-usability/) | „Ikona dochodzi do słowa i go nie zastępuje” |
| **Trzy grupy paska** (toolbar groupings) | Lewa: dokument i pasek boczny. Środek: widoki. Prawa: inspektor i działania | „do góry 4 zakładki, po prawej menu” | [Apple, Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars) | „Najwyżej trzy grupy, każda ze stałym miejscem” |
| **Obrót ze stałym pionem** (turntable orbit) | Kamera krąży wokół przedmiotu, a poziom zostaje poziomem | „perspektywa bywa dziwna” | [Blender, Orbit Method](https://docs.blender.org/manual/en/latest/editors/preferences/navigation.html) | „Obrót typu turntable, bez przechyłu” |
| **Pokaż całość** (frame all) | Jedno polecenie wraca do kadru z całym przedmiotem | „belka wypada z kadru” | [Blender, Frame All](https://docs.blender.org/manual/en/latest/editors/3dview/navigate/navigation.html) | „Klawisz 0 i dwuklik w tło przywracają cały kadr” |
| **Granica celu kamery** (target radius) | Jak daleko od środka wolno odsunąć punkt, wokół którego kamera krąży | belka znika przy przesuwaniu | [three.js, `maxTargetRadius`](https://threejs.org/docs/pages/OrbitControls.html) | „Przesuwanie nie może wyprowadzić belki z okna” |

### Sąsiednie dziedziny

| Dziedzina | Co się przenosi | Gdzie analogia pęka | Słowa, które wracają |
| --- | --- | --- | --- |
| Mapy w przeglądarce | Mapa leży pod panelami na całym oknie, a panel zmienia tylko margines | Mapa nie ma „całości”, a belka tak. Mapę wolno zgubić, belki nie | margines kadru |
| Programy do dokumentów na Macu (Keynote) | Pośrodku praca, z lewej spis, z prawej inspektor, u góry trzy grupy | Slajd jest płaski i nie potrzebuje kamery | inspektor, trzy grupy paska |
| Oglądanie produktu w 3D w sklepie | Przedmiot zawsze mieści się w oknie, przesuwania prawie nie ma | W sklepie nic się nie edytuje, u nas chwyta się obciążenia | kadr odporny na obrót |

### Czego nie powiedział, a powinno go to obchodzić

- **Gdzie jest odpowiedź, gdy lewy pasek jest schowany.** Bez planu znika najważniejsza rzecz w programie.
- **Co, gdy dwa szerokie paski nie mieszczą się w oknie.** Ktoś musi ustąpić, a wybrana szerokość ma wrócić, gdy okno urośnie.
- **Klawiatura i dotyk przy przeciąganiu.** [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) wymaga drogi bez ciągnięcia. Tu są nią przycisk i strzałki.
- **Pasek nie może skakać.** Płótno 3D zmieniające rozmiar w każdej klatce szarpie.
- **Dwa „Przekroje”.** Sama ikona tego nie naprawi, trzeba zmienić jedną z nazw.

### Jego opis tymi słowami

> Bryła zajmuje całe okno, a dwa paski leżą na niej i zmieniają tylko margines kadru. Lewy pasek ma odpowiedź i dane. Prawy jest inspektorem: bez zaznaczenia pokazuje ustawienia widoku, po kliknięciu belki przekrój. Oba mają dzielnik z zapadką, a szerokość jest pamiętana. Góra ma trzy grupy: dokument, widoki, inspektor. Każda funkcja ma ikonę z podpisem i zapach, który zapowiada, co się otworzy. Nic nie leży głębiej niż dwa kliknięcia. Kadr jest odporny na obrót, więc belka zawsze jest widoczna w całości.

## 4. Badanie

### Ustalenia, które zmieniają projekt

| Ustalenie | Kto i skąd wiem | Dla nas |
| --- | --- | --- |
| Pasek trzyma minimum, a znika dopiero poniżej jego połowy i wraca w tym samym ruchu | VS Code: minimum 170 px trzyma się jeszcze przy kursorze na 92 px szerokości, przy 72 px pasek znika [`zmierzone`, vscode.dev](https://vscode.dev/). react-resizable-panels: domyślnie połowa odległości do minimum [`z kodu`](https://github.com/bvaughn/react-resizable-panels) | Zwyczaj. Bierzemy połowę minimum |
| Krawędź jest cienka, a trafia się w szerszą. Kolor pojawia się pod kursorem. Dwuklik wraca do szerokości domyślnej | VS Code: 4 px, tło w 100 ms, dwuklik z 1172 na 300 px `[zmierzone]`. Edytor three.js: 5 px, `col-resize` [`zmierzone`](https://threejs.org/editor/). Apple zaleca linię 1 px [`udokumentowane`](https://developer.apple.com/design/human-interface-guidelines/split-views) | Linia 1 px, trafienie 9 px, pod kursorem 3 px w `--chwyt` |
| Prawy pasek należy do zaznaczenia, a bez zaznaczenia do całej sceny | [Figma](https://help.figma.com/hc/en-us/articles/41414918021271-Hide-or-minimize-the-UI): przy schowanych paskach prawy sam wraca po zaznaczeniu. [SwiftUI](https://developer.apple.com/documentation/swiftui/view/inspectorcolumnwidth(min:ideal:max:)): inspektor 150, 225, 400 px `[udokumentowane]`. Excalidraw: panel 195 px pojawia się dopiero po zaznaczeniu [`zmierzone`](https://excalidraw.com/) | Klik w belkę otwiera `Przekrój`, przycisk otwiera `Widok` |
| Słowo zostaje przy ikonie. Same ikony mają tylko edytory, w których każdy znak naciska się setki razy | Podpisy stale: [NN/g](https://www.nngroup.com/articles/icon-usability/), pasek nawigacji Figmy, w którym podpisy są domyślnie włączone [`udokumentowane`](https://help.figma.com/hc/en-us/articles/360039831974). Bez podpisów: tldraw, 9 narzędzi po 48 px [`zmierzone`](https://www.tldraw.com/) | Naszą aplikację otwiera się rzadko, więc podpis zostaje |
| Jeden przycisk w stałym rogu chowa pasek i go przywraca, a skrót robi to samo | shadcn/ui: `panel-left`, 28 px, ⌘B, 256 → 48 px w 200 ms [`zmierzone`](https://ui.shadcn.com/view/new-york-v4/sidebar-07). VS Code: trzy ikony po 22 px w prawym górnym rogu. [Linear](https://linear.app/changelog/unpublished-collapsible-sidebar): klawisz `[`. ⌘\ chowa cały interfejs w [Splinie](https://docs.spline.design/basics/keyboard-shortcuts), a w [Notion](https://www.notion.com/help/navigate-with-the-sidebar) sam pasek `[udokumentowane]` | `[`, `]` i ⌘\ |
| Pasek boczny nie powinien być na starcie schowany, a jego dół jest złym miejscem na ważne rzeczy | [Apple, Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) `[udokumentowane]` | Lewy otwarty od startu. Prawy zamknięty, ale jego przycisk ma słowo |

Zdania są podzielone w jednej sprawie: **ruch przy chowaniu**. VS Code chowa od razu, shadcn/ui w 200 ms. VS Code jest dla ludzi, którzy robią to dziesiątki razy na godzinę. U nas zdarza się to rzadko, a belka przy tym się przesuwa, więc ruch tłumaczy, dokąd poszła. Animujemy.

### Pominąć

- **Zwijanie do samych ikon** (shadcn/ui, 48 px). Pięć ikon budowlanych bez słów nic nie powie nowej osobie.
- **Pasek narzędzi na dole** (tldraw). Tam wybiera się narzędzie do rysowania, u nas nie ma narzędzi.
- **Wysuwanie schowanego paska po najechaniu na brzeg.** Przy obracaniu bryły kursor ciągle tam trafia.
- **Paleta poleceń ⌘K.** Pomaga temu, kto zna nazwy, a my piszemy dla kogoś, kto ich nie zna.
- **Szklane, półprzezroczyste paski.** Pod liczbami przesuwałby się obraz, a skala nie ma takiego odcienia.

### Czego nie udało się sprawdzić

- **Figma, Framer, Spline, Linear i Notion** wymagają konta, więc ich edytorów nie mierzyłem. Figma, Spline, Linear i Notion pochodzą z dokumentacji, a o paskach edytora Framera nie znalazłem w niej nic.
- **Vercel**: otworzyłem tylko dokumentację i nic z niej nie zmienia projektu.
- **Żaden wniosek nie pochodzi z badania z ludźmi.** Patrz część 9.

## 5. Trzy układy

Prototyp to jedna strona HTML z prawdziwymi danymi i prawdziwymi obrazami belki. Leży poza repozytorium, bo to materiał roboczy.

| | 1. Pasek u góry | 2. Szyny | 3. Wyspy |
| --- | --- | --- | --- |
| Pomysł | Dokument na Macu: góra i dwa paski | Wszystkie wejścia stoją podpisane po bokach, góry nie ma | Bryła na całym oknie, sterowanie pływa na niej |
| Miejsca ze sterowaniem | 3 | 4: dwie szyny i dwa paski | 3 |
| Sterowania po otwarciu | 18 | 22 | 18, z tego 5 bez podpisu |
| Szerokość dla belki, 1440 px, prawy zamknięty / otwarty | 1120 / 760 | 960 / 600 | 1108 / 736 |
| Szerokość dla belki, 1100 px, oba otwarte | 480 | 340 | około 450 |
| Telefon 390 px | Widoki na dole, `Widok` u góry | Piąta pozycja `Więcej`, prawa szyna traci swoje miejsce | Arkusz od dołu, nazwa belki dopiero w `Więcej` |
| **Najsłabszy punkt** | `Dokładność programu` i eksperyment z AI są w menu pod nazwą belki, a to słaby zapach | Zabiera belce 160 px na stałe i po otwarciu pokazuje na szynach 12 podpisanych znaków, zanim ktoś o coś zapyta | Wykresy i Obliczenia to dokumenty: pływająca wyspa nad tekstem wygląda jak zapomniane okno, a dok zasłania ostatni wiersz |
| Zrzuty | `u1-start-1440`, `u1-przekroj-1440`, `u1-zly-1440`, `u1-start-390` | `u2-start-1440`, `u2-przekroj-1100` | `u3-start-1440`, `u3-obliczenia-1440` |

**Dlaczego 1.** Układ 2 najlepiej pokazuje, co program umie, ale przegrywa tam, gdzie belka jest najważniejsza: przy 1100 px zostaje jej 340 px. Układ 3 jest najładniejszy na bryle i najgorszy na trzech z czterech widoków. Układ 1 zostawia belce najwięcej miejsca z otwartym przekrojem i ma na telefonie ten sam porządek co na komputerze.

Z układu 3 bierzemy jedno: gdy lewy pasek jest schowany, krótka odpowiedź stoi dalej na ekranie. W układzie 1 pojawia się obok nazwy belki.

## 6. Dokładne wartości

### Paski i krawędź

| Rzecz | Lewy | Prawy |
| --- | --- | --- |
| Szerokość domyślna | 320 px (`20rem`) | 360 px (`22.5rem`) |
| Najmniejsza | 280 px | 320 px, bo tyle zajmują trzy zakładki z podpisami |
| Największa | 480 px | 560 px |
| Znika poniżej | 140 px | 160 px |
| Po pierwszym otwarciu | otwarty | zamknięty |
| Klawisz | `[` | `]` |

- **Belka dostaje zawsze co najmniej 480 px.** Gdy brakuje miejsca, najpierw zwęża się prawy pasek do minimum, potem lewy.
- **Wybrana szerokość to nie to samo co rzeczywista.** Zapamiętuje się wybraną. Ciasne okno zmienia tylko rzeczywistą, więc po powiększeniu okna wybór wraca. W pierwszej wersji prototypu szeroki lewy pasek na trwałe psuł zapamiętaną szerokość prawego.
- Szerokości i to, czy lewy jest schowany, trzyma `localStorage`. Prawy przy starcie jest zawsze zamknięty.
- Krawędź: linia 1 px, 15% `--tekst`. Pole trafienia 9 px, na dotyku 25 px. Pod kursorem, w fokusie i w trakcie ciągnięcia 3 px w `--chwyt`, pojawia się w 120 ms po 80 ms zwłoki. Róż pasuje do zasady: to jest rzecz, którą można chwycić.
- `role="separator"`, `aria-orientation="vertical"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-controls` i nazwa „Szerokość danych” albo „Szerokość szczegółów”.
- Klawiatura: strzałki 16 px, z Shift 64 px, Home i End na krańce, Enter chowa i oddaje fokus przyciskowi, który pasek przywraca. Dwuklik wraca do szerokości domyślnej.
- **Pułapka:** dwuklik zaznacza tekst obok, a następne ciągnięcie przeglądarka bierze za przenoszenie zaznaczenia i przerywa. Potrzebne są `user-select: none` na krawędzi i `preventDefault` w `mousedown` `[prototyp]`.
- Biblioteki nie dodajemy. Całość to około 40 wierszy, a react-resizable-panels dzieli miejsce, my zaś kładziemy paski na płótnie.

### Ruch

| Co | Jak |
| --- | --- |
| Pasek się pokazuje | `transform: translateX`, `--czas-okno` 240 ms, `--ease-drawer` |
| Pasek się chowa | to samo, 200 ms |
| Szerokość w trakcie ciągnięcia | bez przejścia, 1:1 z kursorem |
| Belka przy chowaniu paska | margines kadru, w tym samym czasie i krzywej |
| Menu | rośnie z przycisku, 160 ms, `scale` od 0,97 |
| `prefers-reduced-motion` | samo przenikanie, 200 ms |

Płótno 3D leży pod paskami na całym oknie i **nie zmienia rozmiaru**. Pasek podaje kamerze tylko, ile zasłania. Tak działa dziś prawy panel (`zaslonietePrawo`), trzeba dodać lewą stronę.

### Góra, 56 px

`[pasek] Belka stropowa ⌄ · Zapisano` | `3D  Wykresy  Próba  Obliczenia` | `cofnij  ponów  Drukuj ⌄  [pasek] Widok`

- Siatka `minmax(0, 1fr) auto minmax(0, 1fr)`: widoki stoją na środku okna i nie ruszają się przy przeciąganiu pasków.
- Strona spoza czterech widoków (na przykład `Ile jeszcze uniesie`) dokłada piątą zakładkę obok, a cztery stałe zostają na miejscu. Poniżej 1360 px ma samą ikonę i dymek.
- Prawy przycisk mówi, co zrobi: zamknięty ma słowo `Widok`, otwarty `Schowaj`. Miejsce na dłuższe słowo jest zarezerwowane, więc nic nie skacze.
- Znak otwartego paska ma wypełnione pole. Szare tło ma tylko wybrana zakładka.
- Poniżej 1152 px znika słowo `Drukuj` i dopisek o zapisie.

### Lewy pasek

- Odpowiedź 28 px, a pod nią **zawsze jeden następny krok**: przy zapasie `Ile jeszcze uniesie`, przy przekroczeniu ciemny przycisk z rzeczą do zmiany i `Zaproponuj zmiany`.
- Wiersz danych: ikona 20 px, odstęp 10 px, nazwa, wartość w `--tekst-2`, strzałka 16 px. Wysokość 40 px, pod kursorem tło 5%.
- Pola otwartej grupy zaczynają się równo z nazwą, nie z ikoną.
- `Belka` staje się `Długość i podpory`, bo podpór przybędzie i trzeba je znaleźć po nazwie. `Przekrój` staje się `Kształt`, bo słowo „Przekrój” zostaje dla naprężeń.

### Prawy pasek

| Zakładka | Zawartość | Kiedy się otwiera |
| --- | --- | --- |
| `Widok` | Kolory na belce (6), Na belce rysuj (moment, siła poprzeczna, ugięcie powiększone 10 razy), Patrz (4 kierunki) | przycisk u góry, klik w legendę |
| `Przekrój` | Miejsce od lewej, rysunek, `Przetnij belkę`, `Siły i pręty`, a po rozwinięciu zapis rysunku | klik w belkę albo w chwyt |
| `Norma` | dzisiejsze `Dla specjalisty` bez zmian w treści | zakładka, zastrzeżenie pod odpowiedzią |

Krzyżyk znika. Pasek chowają przycisk u góry, `]`, Esc i pociągnięcie krawędzi.

### Telefon, 390 px

- Góra: nazwa z menu, cofnij po pierwszej zmianie, `Widok`. Drukowanie jest w menu belki, więc żadna ikona poza cofaniem nie stoi bez słowa.
- Dół: cztery widoki, ikona nad słowem, 52 px.
- Pod belką jest jedno miejsce: dane, otwarta grupa albo prawy pasek (46% wysokości). Krawędzi się tu nie ciągnie.
- Gdy grupa albo szczegóły są otwarte, następny krok ustępuje im miejsca. Zdanie zostaje.
- Rysunek przekroju ma 240 px, wtedy mieści się w całości z przyciskami.

### Od 768 do 1099 px

Zostaje dzisiejsze zachowanie: prawy pasek wysuwa się pod bryłą, 320 px. Krawędź jest wtedy pozioma, od 200 px do 60% okna. Tego zakresu **nie ma w prototypie**.

### Zmiany skali wizualnej

Kolory, pismo, odstępy i promień zostają. Dochodzą dwie rzeczy i jedna się zmienia:

| Zmiana | Wartość | Uzasadnienie |
| --- | --- | --- |
| Nowy token `--znak` | `1.25rem` | Ikona przy tekście 16 px. Kreska 1,75 w siatce 24 daje 1,46 px, czyli tyle co litera obok. Strzałki i ptaszki zostają 16 px z kreską 2 |
| Linia między paskiem a bryłą | 1 px, 15% | Dziś dzieli je odstęp. Krawędź, którą się chwyta, musi być widoczna |
| Zwykły przycisk przestaje być podkreślonym tekstem | ikona i słowo na tle 5%, wysokość `--cel` | Prosta odpowiedź na „wszystkie przyciski są tekstem”. Podkreślenie zostaje tylko w zdaniu |

Rzeczy, które się klika, są dalej cztery: wiersz albo przycisk z ikoną, ciemny przycisk jako jeden główny krok, ramka na wartość, strzałka przy tym, co się rozwija.

## 7. Mapa: funkcja, miejsce, ikona, skrót

Ikony małymi literami są z `lucide-react` i są w zainstalowanej wersji 1.96. „Własna” oznacza rysunek z części 8. „Sama” = może stać bez podpisu.

| Funkcja | Miejsce | Ikona | Skrót | Sama |
| --- | --- | --- | --- | --- |
| Schowaj lub pokaż dane | góra, lewa | `panel-left` | `[` | tak |
| Schowaj lub pokaż prawy pasek | góra, prawa | `panel-right` | `]` | nie |
| Sama belka, bez pasków | bez przycisku | | ⌘\ | |
| Nazwa i stan zapisu | góra, lewa | `chevron-down` | | |
| Nowa belka | menu belki | `plus` | | nie |
| Projekty | menu belki | `folder-open` | | nie |
| Przykładowe belki | menu belki | `layout-grid` | | nie |
| Porównaj ze stanem sprzed zmian | menu belki, po zmianie | `git-compare` | | nie |
| Zmień nazwę | menu belki | `pencil` | | nie |
| Dokładność programu | menu belki, druga grupa | `target` | | nie |
| Eksperyment: AI kontra program | menu belki, druga grupa | `flask-conical` | | nie |
| 3D | góra, środek | `box` | ⌥1 | nie |
| Wykresy | góra, środek | własna `wykresy` | ⌥2 | nie |
| Próba | góra, środek | własna `proba` | ⌥3 | nie |
| Obliczenia | góra, środek | `calculator` | ⌥4 | nie |
| Cofnij, Ponów | góra, prawa | `undo-2`, `redo-2` | ⌘Z, ⇧⌘Z | tak |
| Notka z obliczeniami | `Drukuj` | `printer`, w menu `file-text` | | `printer` tak |
| Pręty na budowę | `Drukuj` | własna `prety` | | nie |
| Odpowiedź i lista warunków | lewy, góra | `chevron-down` | | |
| Ile jeszcze uniesie | lewy, pod odpowiedzią | `weight` | | nie |
| Zmień rzecz, która decyduje | lewy, pod odpowiedzią | ikona grupy, do której prowadzi | | nie |
| Zaproponuj zmiany | lewy, pod odpowiedzią | `lightbulb` | | nie |
| Długość i podpory | lewy | własna `podpory` | D, także B | nie |
| Kształt | lewy | własna `ksztalt` | K, także P | nie |
| Materiały | lewy | własna `beton` | M | nie |
| Zbrojenie | lewy | własna `strzemie` | Z | nie |
| Obciążenia | lewy | własna `obciazenie` | O | nie |
| Pożar, po włączeniu | lewy, szósty wiersz | `flame` | | nie |
| Dodaj pręty, siłę, podporę | w grupie | `plus` i rzeczownik | | nie |
| Kolory na belce | prawy, `Widok` | `gauge`, własne `ugiecie`, `beton`, `strzemie`, `rysy`, `circle-off` | | nie |
| Moment, siła poprzeczna na belce | prawy, `Widok` | własne `wykresy`, `scinanie` | | nie |
| Ugięcie powiększone | prawy, `Widok` | `zoom-in` | | nie |
| Z ukosa, z boku, z przodu, z góry | prawy, `Widok` | własne sześciany z zaznaczoną ścianą | 0, 1, 2, 3 | nie |
| Przekrój | prawy, `Przekrój` | własna `przekroj` | Enter na chwycie | nie |
| Przetnij belkę | prawy, `Przekrój` | `scissors` | | nie |
| Siły i pręty (dziś „Szczegóły”) | prawy, `Przekrój` | `table-2` | | nie |
| Zapisz rysunek SVG albo PNG | prawy, `Przekrój` | `download` | | nie |
| Norma (dziś „Dla specjalisty”) | prawy, `Norma` | `book-open` | | nie |
| Tabela wyników | prawy, `Norma` | `download` | | nie |
| Zamknij najbliższą rzecz | wszędzie | `x` w oknach | Esc | tak |

**Bez podpisu** mogą więc stać tylko: `panel-left`, `undo-2`, `redo-2`, `printer`, `x`, `plus` przy polu, kosz w wierszu listy i strzałki. Każda ma dymek i nazwę dla czytnika.

### Nazwa eksperymentu

**„Eksperyment: AI kontra program”**, a na zakładce „AI kontra program”. Nazwa stawia dwie strony naprzeciw siebie, więc AI nie może być silnikiem. Kolumny tabeli: `Program`, `Wzory od AI`, `Różnica` zamiast `Dokładnie` i `Szybko`. Zdanie: „W tej belce AI myli się najwyżej o 1%, ale testu na 2 000 belek nie zdało”. Słowo „szybki” znika, bo to ono sugerowało, że program tak liczy.

## 8. Rzeczy do usunięcia z ekranu

1. Kontrolka „Wytężenie ugięcie ×10” na bryle z całym menu. Zostaje legenda, a klik w nią otwiera `Widok`.
2. Przycisk `Menu` po prawej.
3. Pozycja `Dla specjalisty` w menu.
4. Krzyżyk w prawym panelu.
5. Podkreślenia pod wartościami i przyciskami.
6. Słowo `Dodaj` przy każdym przycisku z plusem: `+ Podpora`, `+ Pręty`, `+ Obciążenie`.
7. Słowa `Szczegóły` i `Mniej`. Zastępuje je `Siły i pręty`, czyli nazwa tego, co się pokaże.
8. Osobne przyciski `Zapisz SVG` i `Zapisz PNG`. Jeden `Zapisz rysunek` z wyborem formatu.
9. Dopisek „ugięcie ×10” obok legendy. Stoi w `Widoku`.
10. Nazwa „Szybki algorytm”, wszędzie.

### Własne ikony

Siatka 24, `fill="none"`, kreska 1,75, zaokrąglone końce i łączenia. Ta sama kreska co w lucide.

```text
podpory     <path d="M3 5h18v4H3z"/><path d="m6.5 9-3 5.5h6z"/><circle cx="17.5" cy="11.75" r="2.75"/><path d="M2.5 18h8M13.5 18h8"/>
ksztalt     <rect x="10" y="4" width="11" height="16" rx="1"/><path d="M5 4v16M3 4h4M3 20h4"/>
beton       <rect x="3" y="3" width="18" height="18" rx="2"/><path d="m7 7.5 3.5.8-2 2.7zM14.2 14.5l3.3.3-1.4 2.7z"/><circle cx="15.5" cy="8.2" r="1.4"/><circle cx="8.7" cy="15.8" r="1.4"/>
strzemie    <path d="M9.5 3H17a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2l4.5 4.5"/><path d="M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01" stroke-width="3"/>
obciazenie  <path d="M3 3.5h18M5 3.5V12M12 3.5V12M19 3.5V12M3 10l2 2 2-2M10 10l2 2 2-2M17 10l2 2 2-2M3 16.5h18v4H3z"/>
sila        <path d="M12 2.5V13M8.5 9.5 12 13l3.5-3.5M3 16.5h18v4H3z"/>
wykresy     <path d="M3 5h18M3 5c3 15.5 15 15.5 18 0M9 5v10.6M15 5v10.6"/>
proba       <path d="M12 2v5.5M9.5 5 12 7.5 14.5 5M2.5 9.5l8 3.5L9 17.5l-6.5-3zM21.5 9.5l-8 3.5 1.5 4.5 6.5-3z"/>
przekroj    <rect x="3" y="3" width="10" height="18" rx="1"/><path d="M3 10h10M17 21V3h4.5L17 10"/>
rysy        <path d="M3 5h18v14H3zM8 19l1-4-1.5-2.5L9 9M15 19l-1-3.5 1.5-2.5-1-3"/>
ugiecie     <path d="M3 7c5 6 13 6 18 0v4.5c-5 6-13 6-18 0z"/>
scinanie    <path d="M3 12h18M3 12V4.5l9 3V12M12 12v4.5l9 3V12"/>
prety       <path d="M4 4v4.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4M3 15.5h18M3 20h18"/>
z ukosa     <path d="M12 2.7 20.3 7.3v9.4L12 21.3l-8.3-4.6V7.3zM3.7 7.3 12 12l8.3-4.7M12 12v9.3"/>
```

Pozostałe trzy kierunki to ten sam sześcian z jedną ścianą wypełnioną `currentColor` na 35%: z boku `M3.7 7.3 12 12v9.3l-8.3-4.6z`, z przodu `M20.3 7.3 12 12v9.3l8.3-4.6z`, z góry `M12 2.7 20.3 7.3 12 12 3.7 7.3z`. Rodzaje obciążeń i kształty przekroju mają już własne rysunki w `dane/ikony.tsx` i `przekroj/WyborKsztaltu.tsx`. Pierwsze trzeba przenieść na siatkę 24.

## 9. Dla wykonawcy

| Plik | Zmiana |
| --- | --- |
| `stan/widok.ts` | `panel: 'widok' \| 'przekroj' \| 'norma' \| null`, nowe `lewySchowany` |
| `powloka/uklad.ts` | szerokości wybrane i rzeczywiste zamiast stałej `PANEL`, zapis w `localStorage` |
| `powloka/Krawedz.tsx`, nowy | dzielnik z zapadką i klawiaturą |
| `powloka/index.tsx`, `uklad.module.css` | scena na całym oknie, oba paski na niej |
| `powloka/Naglowek.tsx` | trzy grupy, menu belki, `Drukuj` |
| `powloka/widoki.ts` | pole z ikoną przy każdym wpisie, nowa nazwa eksperymentu |
| `powloka/skroty.ts` | `[`, `]`, ⌘\, ⌥1 do ⌥4. Nawiasy czytać z `e.code`, bo na części polskich układów wymagają Alt |
| `powloka/Odpowiedz.tsx` | jeden następny krok |
| `powloka/Specjalista.tsx` | staje się zakładką `Norma` |
| `scena/Ustawienia.tsx` | treść przechodzi do zakładki `Widok`, plik znika |
| `scena/kadr.ts`, `scena/index.tsx` | `Zaslonieta` dostaje `lewo` |
| `dane/opisy.ts`, `dane/klawiatura.ts` | nazwy `Długość i podpory` i `Kształt`, litery D i K, a B i P dalej działają |
| `ui/index.tsx`, `ui/ui.module.css` | `Przycisk` z ikoną i słowem, zwykły wariant na tle 5% |
| `ui/znaki.tsx`, nowy | ikony z części 8 |
| `algorytm/` | nazwy kolumn i zdanie |

- **Testy.** Nazwy `Menu`, `Szczegóły`, `Dla specjalisty` i `Szybki algorytm` stoją w co najmniej 11 wierszach testów w `e2e/` i `testy/`. Zmienią się razem z ekranem.
- **`docs/INTERFEJS.md`.** Do zmiany: układ, tabela miejsc, cztery rzeczy, które się klika, klawiatura i zdanie „kolumnę od bryły dzieli odstęp, nie linia”.
- **Kamera.** Po przecięciu belki dzisiejszy kadr zbliża się i obcina oba końce. To kłóci się z prośbą o całą belkę i należy do pracy nad kamerą.

### Sprawdzone na prototypie

69 sprawdzeń w trzech układach, wszystkie przechodzą: przeciąganie, minimum i maksimum, zapadka z powrotem w tym samym ruchu, dwuklik, strzałki, Shift, Home, End, Enter z powrotem fokusu, `[`, `]`, ⌘\, pamięć szerokości, zawrócenie ruchu w połowie, nazwy wszystkich przycisków i cele 44 px na dotyku. Zrzuty wszystkich stanów w 1440 × 900 i 390 × 844, a z otwartym przekrojem także 1100 × 800.

Nie sprawdzone: zakres od 768 do 1099 px, pismo powiększone do 200%, czytnik ekranu i płynność prawdziwej bryły w trakcie ciągnięcia.

### Jedno pytanie, które rozstrzygną tylko ludzie

Czy słowo `Widok` zapowiada kolory i kamerę. Wystarczą trzy osoby, które nie znają programu, i cztery polecenia: „spójrz na belkę z góry”, „zobacz, co jest w środku belki”, „wydrukuj rysunek prętów”, „sprawdź, czy programowi można wierzyć”. Jeżeli dwie z trzech szukają kamery gdzie indziej, zmienić trzeba słowo na przycisku, a nie układ.
