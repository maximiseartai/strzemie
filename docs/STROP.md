# Strop: elementy, które przekazują sobie siły

Dotyczy pakietu `pakiety/strop`, płyty w `pakiety/silnik/src/plyta` i ekranu w `aplikacja/web/src/teczka`. Jak ten ekran wygląda, mówi [INTERFEJS.md](INTERFEJS.md), rozdział „Strop”. Zasady wspólne są w [ARCHITEKTURA.md](ARCHITEKTURA.md). Wymagania wzięto z projektów na zajęciach z konstrukcji betonowych.

## Zasada

Projekt stropu to łańcuch: płyta obciąża żebro, żebro podciąg, podciąg słup, słup stopę. `Teczka` to dokument z elementami i połączeniami. Siły między elementami nigdzie nie są zapisane, zawsze wynikają z teczki. Dlatego nie mogą się zestarzeć ani rozjechać z tym, co je wywołało.

Teczka nie jest obowiązkowa. Element `belka` to zwykły `Projekt`, ten sam, który otwiera się dziś, i nic w nim nie wskazuje na teczkę.

## Rozważone kształty

### A. Strop o stałych polach

```ts
interface Strop { plyta: Plyta; zebro: Projekt; podciag: Projekt; slup: Slup; stopa: Stopa }
```

### B. Elementy i połączenia

```ts
interface Teczka { elementy: Element[]; polaczenia: { z: { element; podpora }; do: { element; x? } }[] }
```

### C. Obciążenie, które pamięta źródło

```ts
type Obciazenie = ... | { rodzaj: 'zElementu'; projekt: idProjektu; podpora: id }
```

### D. Jeden układ prętów dla całego stropu

Żebra, podciągi i słupy to pręty jednego `Uklad` z pakietu `uklady`, a płyta obciąża go powierzchnią.

| Pytanie | A. Stałe pola | B. Elementy i połączenia | C. Obciążenie ze źródłem | D. Jeden układ |
| --- | --- | --- | --- | --- |
| Drugie żebro, belka na belce, słup na podciągu | nowe pole za każdym razem | nowe połączenie | tak | tak |
| Kto jest właścicielem siły na styku | nikt, jest wyliczana | nikt, jest wyliczana | kopia w projekcie belki, może być stara | nikt |
| Samo żebro bez teczki | trzeba je z niej wyjąć | to ten sam `Projekt` | projekt wskazuje dokument, którego może nie być | trzeba je wyjąć z ramy |
| Zmiana w `Projekt` i starych plikach | brak | brak | nowy rodzaj obciążenia w całym silniku | brak |
| Liczby jak na zajęciach (8,26 i 15,89 kN/m) | tak | tak | tak | nie: żebra uginają się na podciągu, a na zajęciach leżą na sztywnych podporach |
| Pętla połączeń | niemożliwa | wykrywana w jednym miejscu | trzeba przejść po wszystkich dokumentach | nie dotyczy |

**Wybór: B.** A nie mieści żadnego stropu poza podręcznikowym. C trzyma kopię cudzej siły w dokumencie belki i psuje belkę otwartą bez teczki. D liczy dokładniej, ale inaczej, niż student oddaje, i zabiera mu osobne elementy. Rama płaska z ryglem i słupami zostaje w pakiecie `uklady`.

## Kształt danych

```ts
interface Teczka {
  rodzaj: 'teczka'; wersja: 1; nazwa: string;
  elementy: ({ id; ile? } & (
    | { rodzaj: 'plyta'; plyta: Plyta }
    | { rodzaj: 'belka'; projekt: Projekt }
    | { rodzaj: 'slup'; slup: Slup }
    | { rodzaj: 'stopa'; stopa: Stopa }))[];
  polaczenia: { id; z: { element; nr?; podpora }; do: { element; nr?; x? }; droga?; szerokosc? }[];
  ustawienia: { droga: 'reakcja' | 'pasmo'; skladanie: 'zajecia' | 'uklad'; odpornosc?: 30 | 60 | 90 | 120 | 180 | 240 };
}
```

- **Element to rzecz, którą się projektuje**, a nie sztuka. Siedem jednakowych żeber to jeden element z `ile: 7`, jednym przekrojem i jednym zbrojeniem. `nr` w połączeniu mówi, o którą sztukę chodzi, bo każda dostaje inną siłę. Brak `ile` i `nr` = jedna sztuka, więc łańcuch złożony ręcznie ich nie potrzebuje.
- **Połączenie** idzie od podpory do miejsca na następnym elemencie. `x` to miejsce na belce. Płyta obciąża belkę na całej długości, więc `x` nie ma. Słup bierze siłę w głowicy, stopa pod słupem.
- **Rzut nie jest zapisany.** Położenie każdej sztuki wynika z połączeń: żebro stoi tam, gdzie płyta ma podporę, a podciąg tam, gdzie podporę ma żebro. `polozenia(teczka)` odtwarza rzut, a `rzutTeczki(teczka)` jego linie, więc nie ma dwóch prawd o rozpiętości.
- **Podpora bez połączenia** to ściana albo coś spoza teczki. Jej reakcja idzie do gruntu i liczy się w bilansie.

### Płyta

`Plyta` to `Projekt` pasma 1 m, w którym inaczej zapisuje się tylko przekrój i pręty: `grubosc` zamiast `przekroj`, a grupa prętów ma `rozstaw` zamiast `liczba`. Materiały, środowisko, podpory i obciążenia mają te same pola pod tymi samymi nazwami, więc służą im te same pola na ekranie. Obciążenia są w kN/m pasma, czyli liczbowo w kN/m².

Podłoga płyty to jedno obciążenie stałe. Jej warstwy zapisuje to samo pole `zeStropu`, którego używa belka i rygiel ramy, z pasmem 1 m, więc suma w kN/m² jest wprost obciążeniem płyty. Sama liczba, bez warstw, zapisuje się tak jak dawniej, a lista pokazuje ją jako jedną warstwę. Podłogę zmienia tylko `zPodloga`, z ekranu i od agenta: w stropie wstępnym dobiera od nowa wymiary, a w stropie z wybranymi wymiarami rusza samo obciążenie.

`DrogaStropu` prowadzi od liczby w kroku podciągu, żebra albo płyty do pól teczki. Projekt, który liczy silnik, powstaje z teczki, więc jego siła ze styku nie jest daną, tylko reakcją elementu wyżej: sumą udziałów jego obciążeń. Udziały liczy silnik, a gdy ich suma nie daje dokładnie tej reakcji, droga się urywa i mówi o tym.

`analizujPlyte(plyta)` oddaje ten sam typ co `analizuj(projekt)`, więc wykresy, przekrój, ślad obliczeń i zapas działają bez zmian. Różnice:

- pręty „φ8 co 190” mają w pasmie dokładnie 1000/190 pręta. Pole, średnica i rozstaw są prawdziwe, niczego nie zaokrąglamy do sztuk,
- zamiast warunków dla belek (strzemiona, naroża, ramiona) są warunki z 9.3,
- otulina ma klasę konstrukcji o jeden niższą, bo tak mówi tablica 4.3N o płytach.

### Zapis

Teczka to trzeci rodzaj zapisywanego dokumentu, obok belki i układu. Poznaje się ją po `rodzaj: 'teczka'`, więc stare belki i ramy są ważne bez zmian. `wczytajDokument` z tego pakietu czyta wszystkie trzy. Mieszka tutaj, a nie w `uklady`, bo teczka mieści w sobie pozostałe dokumenty, a pakiety nie mogą zależeć od siebie nawzajem. Program woła `wczytajTresc` z `@strzemie/dokumenty`, które zna jeszcze ścianę i płytę.

## Jak idą siły

### Składniki, a nie jedna liczba

Reakcja na styku to lista składników: stałe i każde pole obciążenia zmiennego osobno, ze swoją kategorią. Wszystkie są charakterystyczne. Współczynniki i kombinacje nakłada dopiero element, który siłę dostaje.

**Pole** to kawałek podłogi między dwiema podporami płyty i dwiema podporami żebra. Obciążone jest całe albo wcale. To najmniejsza rzecz, o której decyduje układ obciążeń, i ta sama dla wszystkich elementów, na które działa.

Belka jest liniowa, więc dla każdego elementu wystarcza raz policzyć reakcje od jednostkowych obciążeń w miejscach styków. Reszta to dodawanie. Dlatego całe siły stropu mieszczą się w jednej klatce, a siedem żeber kosztuje tyle co jedno.

### Dwa wybory

| Ustawienie | Wartość | Znaczenie |
| --- | --- | --- |
| `droga` | `reakcja` | reakcja belki ciągłej, jak we Wrocławiu |
| | `pasmo` | każde przęsło jak belka swobodnie podparta, więc na podporę idzie połowa przęsła z każdej strony, jak w Rzeszowie |
| `skladanie` | `zajecia` | na każdym styku zostaje największa reakcja i idzie dalej jako jedna liczba |
| | `uklad` | dalej idą pola, więc wszystkie siły w słupie pochodzą z jednego układu obciążeń |

Połączenie może mieć własną `droga`, a przy pasmie także `szerokosc`, gdy na zajęciach pasmo mierzy się w osiach, a rozpiętość płyty w świetle.

Obie drogi `skladanie` to ten sam rachunek. `zajecia` po prostu zwija pola na każdym styku. Dlatego program zawsze zna obie liczby i mówi, o ile suma największych reakcji zawyża słup (`zdanieZawyzenia`). W hali 27 × 18 m to 9%.

- Przy `zajecia` ujemna reakcja, czyli unoszenie, nie idzie dalej, bo na zajęciach się jej nie przekazuje.
- Przy `uklad` słup dostaje siły dokładne, a podciąg sprawdza się na skrajne wartości z każdego żebra osobno, po bezpiecznej stronie. Dokładnie będzie po scaleniu `analizuj(projekt, uproszczenia, zUkladu)` z gałęzi ramy: wystarczy podać mu pola jako przypadki.
- Łańcuch złożony ręcznie, w którym jedno żebro obciąża podciąg w kilku miejscach, nie wie, co stoi obok. Jego pola są w każdym miejscu osobne, więc obie liczby wychodzą prawie takie same. Prawdziwe zawyżenie pokazuje teczka z rzutu.

### Słup i stopa

Słup dostaje zestawy obliczeniowe: N_max z towarzyszącym M, M_max z N i M_min z N. Układ wybiera ta sama funkcja, która szuka kombinacji belki. Do stopy schodzi N z ciężarem słupa, moment w podstawie i siła pozioma, stałe i zmienne osobno.

Nośność liczą `policzSlup` i `policzStope` z silnika. Do obu prowadzi jeden plik, `na-uklad.ts`: składa z elementu i jego sił układ, który idzie do sprawdzeń w tle i ten sam otwiera się na ekranie. Dlatego lista w stropie i ekran nie mogą podać dwóch różnych liczb.

- **Pole `zbrojenie` jest opcjonalne** i w słupie, i w stopie. Bez niego element jest w stanie `bezPretow`: siły są, a o nośności program nic nie mówi. Stare zapisy mają wszystkie słupy w tym stanie i czytają się bez zmian (`testy/strop-sprzed-pretow-slupa.json`).
- **Pole `ustawienia`** trzyma resztę tego, co ktoś zmienił na ekranie: beton, grunt, głębokość, stopnie, metodę drugiego rzędu. Zapisuje się tylko to, co zmieniono. Pusty beton słupa znaczy więc „taki jak w stropie” i zmienia się razem z nim.
- **Górę słupa trzyma strop**, więc l₀ bierze się z rysunku 5.7: 0,7 wysokości przy podstawie utwierdzonej i cała przy przegubie. Własną długość da się wpisać na ekranie słupa. Hala bez ścian usztywniających ma dłuższą i trzeba ją wpisać.
- **Ciężar na gruncie** to beton stopy, zasypka i posadzka. Liczy go `ciezarStopy` z silnika, od którego zaczyna też `policzStope`, więc siła na ostatnim styku łańcucha i nacisk na ekranie stopy mają to samo źródło. Dopóki nikt nie wpisze własnych, spód stopy jest 1,2 m pod posadzką, zasypka waży 18 kN/m³, a opór gruntu to 250 kPa.
- **B i L** znaczą w stropie i na ekranie stopy to samo: B leży w płaszczyźnie podciągu, więc wzdłuż niego działa moment.

### Żebro w podciągu i płyta nad żebrem

- **Podwieszenie, 9.2.5.** Żebro dochodzi do podciągu z boku, więc jego reakcję najpierw podnoszą strzemiona. `projektZSilami` oznacza siłę z żebra jako działającą od dołu (`poziom: 'dolna_polka'`), a silnik liczy resztę: całą reakcję na odcinku h/3 po obu stronach. Żebro nad słupem oddaje siłę wprost jemu, więc znaku nie ma. Dobór zagęszcza strzemiona tylko na tych odcinkach (id `zebro-…`), a następny dobór najpierw je zdejmuje, bo żebro mogło się przesunąć.
- **Pręty płyty nad żebrem, 6.2.4(5).** Te same pręty zginają się z płytą i trzymają półkę żebra. Ile potrzebuje sama płyta, mówi `wymiarujPlyte` nad tą podporą (`nad-zebrem.ts`). Liczba trafia do `polki.zginaniePlyty` dopiero w belce, która idzie na ekran i do sprawdzeń. W zapisanym żebrze jej nie ma, tak samo jak sił.

### Ciężar liczony raz

Płyta ma już w ciężarze beton nad żebrem. Dlatego belka teowa, która stoi pod płytą z tej samej teczki, dostaje „Ciężar własny bez płyty”, czyli sam środnik pod nią. Belka bez teczki waży tyle co dotąd.

## Opis obliczeń

Strop oddaje się jako jeden dokument z pozycjami. Kolejność pozycji to kolejność sił, a numer nadaje `pozycjeStropu`, więc element dołożony ręcznie też go dostaje. Układ tabeli obciążeń jest wzięty z [notki programu do płyt](https://www.specbud.pl/uploads/reports/SPECBUD_PJZ_Notka.pdf), a punkt normy przy każdym kroku z [przykładów The Concrete Centre](https://www.concretecentre.com/TCC/media/TCCMediaLibrary/Events/Online%20course/CCIP_Worked_Examples_EC2.pdf).

`zbierzObciazenia` składa tabelę z tych samych sił, które idą na styki. Suma tabeli jest więc równa sile na styku, a nie do niej podobna:

- wiersz ma czynniki, których iloczyn daje wartość, na przykład 3,34 kN/m² · 2,553 m,
- pierwszy czynnik siły z góry to suma z tabeli poprzedniej pozycji, a drugi to długość, z której podpora ją zbiera: reakcja podzielona przez obciążenie. Obok stoi długość z połowy przęseł, żeby było widać, ile daje ciągłość,
- gdy obciążenie nie jest równe na całej długości, takiej długości nie ma i wiersz podaje samą reakcję,
- γ jest z tej samej funkcji, która szuka kombinacji belki. Przy parze (6.10a) i (6.10b) tabela pokazuje gorszą i mówi, ile dała druga,
- temperatura, moment i obciążenie trapezowe nie dają się zsumować. Tabela je wymienia, zamiast pomijać po cichu.

Oprócz sprawdzeń opis pokazuje to, co na zajęciach oddaje się przed nimi i obok nich:

- **wymiary wstępne** (`opis/wstepne.ts`): płyta z l/30 do l/20, belka z 0,8 momentu belki swobodnej i 1% zbrojenia, słup i stopa z samej siły N. To szacunek, a o wymiarach decyduje sprawdzenie,
- **szerokość współpracująca** (`szerokosciWspolpracujace`) w każdym przęśle i nad każdą podporą. Światło do następnej belki czyta z połączeń `polowyPlyty`: to przęsła elementu, który na tej belce leży. Opis porównuje wynik z jedną szerokością przyjętą do obliczeń,
- **siły z tablic** (`silyZTablic`) obok sił z programu, dla 2 do 5 przęseł różnych najwyżej o 20%. Współczynniki liczy równanie trzech momentów, a test porównuje je z drukowanymi. Nad podporą program daje mniejszy moment, bo odejmuje R·t/8, 5.3.2.2(4), a przy siłach skupionych każdy ciężar może mieć w nim γ = 1,00 tam, gdzie pomaga,
- **rysy i ugięcie dwiema drogami** (`dwieDrogi`), te same liczby co na ekranie Obliczenia,
- **zakotwienie prętów słupa w stopie** (`zakotwieniePretowSlupa`). Zakotwienie liczy beton stopy, zakład beton słupa, a zagięcie nie pomaga przy ściskaniu, 8.4.1(3). Rysunek zbrojenia bierze te same długości.

## Płyta z wyrównaniem momentów

`Plyta` ma pole `metoda`: sprężysta (brak pola) albo plastyczna. Druga to wzory z zajęć ([notatki 1](https://zanotowane.pl/1034/253/), [notatki 2](http://zanotowane.pl/230/6137/)), z rozpiętości w świetle żeber:

| Miejsce | Moment |
| --- | --- |
| skrajne przęsło i pierwsza podpora od końca | p·l²/11 |
| pozostałe przęsła i podpory | p·l²/16 |
| środek pośredniego przęsła, góra | (g + q/4)·l²/8 minus średnia z momentów sąsiednich podpór |

- **Wzory podają same szczyty, a silnik potrzebuje obwiedni.** `zWyrownaniem` składa ją z dwóch parabol: pełnego obciążenia o szczycie z tablicy i obciążenia g + q/4 zawieszonego na momentach podporowych. W świetle podpory moment jest stały. Test i Python sprawdzają, że przy pełnym obciążeniu równowaga nigdzie nie żąda więcej.
- **Obwiednia wchodzi w jednym miejscu**, w `sgn/sytuacje.ts`. Dlatego nośność, zapas, wykres, wymiarowanie i pręty płyty nad żebrem idą za wyborem same.
- **Sprężyste zostają** ścinanie, reakcje, siły na żebra, ugięcie i naprężenia. Metoda plastyczna dotyczy tylko nośności na zginanie.
- **Warunki** (`plyta-wyrownanie`): co najmniej dwa przęsła bez wsporników, różne o najwyżej 20%, obciążenie równe na całej długości, płyta zespolona z żebrami, a z 5.6.2(2) stal klasy B albo C, x/d do 0,25 (od C55/67 do 0,15) i stosunek momentów podpory i przęsła od 0,5 do 2. Gdy któryś nie jest spełniony, program mówi który i liczy sprężyście.
- **Pożar.** Wyrównanie o ponad 15% zabiera płycie ciągłej łagodniejszą kolumnę tablicy 5.8 (5.7.3(2)).
- Na zajęciach pręty górne w przęśle dobiera się czasem na moment zastępczy, a źródła podają go różnie. Bierzemy M_min wprost, bo z niego i tak wynika obwiednia.

## Wykaz stali płyty

`wykazPlyty(wynik, szerokosc)` bierze z `wykazStali` belki kawałki prętów wzdłuż pasma: końce w podporach, zagięcia i zakłady tam, gdzie moment jest najmniejszy. Sam dokłada liczbę sztuk na szerokość płyty i pręty rozdzielcze pod każdą warstwą prętów głównych. Szerokość płyty liczy się w osiach ścian, tak jak w bilansie. Zakład prętów rozdzielczych to 15 średnic i co najmniej 200 mm, najmniejszy z 8.7.3(1), bo te pręty nie przenoszą obliczonego momentu.

Przekrój wzdłuż pasma i wykaz stoją w opisie obliczeń, przy przyjętym rozwiązaniu. Rzut prętów w skali daje `Drukuj`, a potem `Rysunek zbrojenia`, z tymi samymi numerami pozycji. Osobnej strony „Rozrysowanie prętów” płyta nie ma: jej pręty wpisuje się rozstawem, więc nie ma czego przeciągać.

## Otulina i odporność ogniowa

Otulinę każda pozycja liczy sama: przyczepność, trwałość i odchyłka (`otulina.ts` w silniku, jedna funkcja dla płyty, belki i słupa). Klasa REI jest jedna na strop, bo należy do budynku, a nie do żebra. Stoi w `ustawienia.odpornosc` i dochodzi do elementu tak jak siły: dostaje ją dopiero dokument, który idzie na ekran i do sprawdzeń. Klasa wpisana w samej belce jest ważniejsza.

| Element | Czym sprawdzamy | Co przyjęto |
| --- | --- | --- |
| płyta | tablica 5.8, warunek `pozar-plyta` | Ciągła bierze kolumnę 4 tylko do R 60, od trzech przęseł i ze stali walcowanej na gorąco. W pozostałych przypadkach 5.7.3 stawia warunki prętom górnym, których nie sprawdzamy, więc przęsło liczy się jak swobodnie podparte |
| belka | to samo co w pożarze belki: tablice 5.5 i 5.6 albo obliczenie | ustawienia jak po włączeniu pożaru: ogień z dołu i z boków |
| słup | tablica 5.2a, warunek `pozar-slup` | wykorzystanie 0,7 zamiast policzonego, na co pozwala uwaga do 5.3.2(3). Poza zakresem tablicy (długość ponad 3 m, mimośród ponad 0,15·h, 4% stali) wynik jest pytaniem, a nie „spełnione” |
| stopa | nic | leży w gruncie |

Tablice 5.2a i 5.8 są przepisane z [angielskiego tekstu EN 1992-1-2:2004](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.2.2004.pdf) i porównane z [Concise Eurocode 2](https://archive.org/download/ConciseEurocode2/Concise_Eurocode_2.pdf), bo polskie druki mają pomyłki. `Dobierz` nie zna pożaru: gdy brakuje otuliny, mówi o tym warunek.

## Co liczy się po zmianie

Dwa poziomy, bo różnią się czasem kilkadziesiąt razy:

1. **Siły całego stropu**, przy każdym ruchu myszy.
2. **Sprawdzenia elementu**, tylko tego, którego coś dotknęło. Element dotknęła zmiana wtedy, gdy zmienił się jego dokument albo siły, które dostaje. Zmiana prętów w żebrze nie rusza podciągu, bo reakcja zostaje ta sama.

Stan elementu:

| Stan | Kiedy |
| --- | --- |
| `policzony` | sprawdzenia pasują do obecnych sił i wszystkie są spełnione |
| `przekroczony` | jak wyżej, ale coś jest przekroczone, albo elementu nie da się policzyć |
| `nieaktualny` | coś nad nim albo w nim się zmieniło i sprawdzeń jeszcze nie powtórzono |
| `bezPretow` | słup albo stopa, w których nikt nie dobrał jeszcze prętów |

O elemencie decyduje sztuka z największym wytężeniem nośności albo użytkowania. Spełniony przepis konstrukcyjny, na przykład otulina, ma zawsze około 100% i w każdej sztuce tyle samo, więc wybierałby pierwszą z brzegu.

Pętla połączeń (żebro na podciągu, a podciąg na żebrze) nie ma rozwiązania. Teczka z pętlą nie liczy się wcale, a wynik wymienia jej elementy po kolei.

## Rozstawienie z rzutu

`Rzut` to prostokąt hali, kierunek podciągów i osie w środku: podciągów, słupów i żeber. `policzWariant(rzut, zalozenia)` jest czystą funkcją do wołania przy przeciąganiu linii. Oddaje rozpiętości, wymiary wstępne, beton i uwagi, na przykład że pole płyty jest za mało wydłużone na jeden kierunek (5.3.1(5)).

- Wysokość wynika z dwóch warunków i widać oba: smukłość ze wzoru (7.16) i moment 0,1·q·l² przy założonym zbrojeniu (płyta 0,5%, żebro 1,2%, podciąg 1,5%). Decyduje większa.
- `dwaWarianty(hala)` daje podciągi wzdłuż i w poprzek hali. Taką parę oddaje się na zajęciach.
- `teczkaZRzutu(rzut, zalozenia, dotychczasowa?)` robi z wariantu teczkę. Po przesunięciu linii w istniejącej teczce zostają materiały, przekroje i pręty.
- `rzutTeczki(teczka)` czyta z niej linie i założenia z powrotem. Mówi też, czy strop ma jeszcze same wymiary wstępne. `null` = strop złożono ręcznie.
- `zRzutem(teczka, rzut)` przesuwa linie w gotowym stropie. Wymiary wstępne dobierają się wtedy od nowa, wybrane przez kogoś zostają, a elementy dołożone ręcznie przechodzą bez zmian.
- `ustawGrubosc(teczka, id, h)` zmienia płytę razem z półkami belek teowych pod nią, bo to ten sam beton.
- `dobierzStrop(teczka, 'wymiaryIPrety' | 'prety')` dobiera cały strop od góry do dołu, a siły liczy od nowa po każdym elemencie. Wymiar zmienia się tylko tam, gdzie żadne pręty nie wystarczą: płyta co 1 cm, belka i słup co 5 cm, stopa przez `dobierzStope`. Betonu nie zmienia, bo strop wylewa się z jednego. Trwa od 0,1 do 4 s, więc idzie na życzenie i do osobnego wątku.
- `zdanieDrog(teczka)` porównuje pasmo z reakcją na każdej parze elementów i mówi o największej różnicy, gdy przekracza 10%. Różnice się składają: w łańcuchu z Wrocławia podciąg dostaje z pasma o 26% mniej, a słup już o 39%.

## Kontrakt dla ekranu

```ts
// @strzemie/silnik
analizujPlyte(plyta): WynikPlyty            // ten sam kształt co analizuj(projekt)
sladPlyty(wynik, idSprawdzenia): Krok[]     // zamiast sladObliczen, bo warunki `plyta-…` ma tylko płyta
wymiarujPlyte(wynik): WierszPlyty[]         // tabela z zajęć: M, μ, ξ, A_s i „⌀8 co 190” w każdym przęśle i nad każdą podporą
nowaPlyta(), projektPlyty(plyta), zPlyta

// @strzemie/strop, przy każdym ruchu
policzSily(teczka): Sily                    // { ok: false, petla, uwagi } albo siły każdej sztuki, położenia i elementy, których nie da się policzyć
silySztuki(sily, element, nr): SilySztuki   // dostaje, oddaje, a w słupie i stopie przekroje: góra i dół
skrajneStyku(skladniki): { stale; zmienne: { dzialanie; max; min }[] }   // podpis strzałki na styku
zestawySil(przekroje, skladanie, parametry, stan?): ZestawSil[]          // N_max z M, M_max z N, M_min z N
zawyzenie(przekroje, parametry), zdanieZawyzenia(z)
drogaDoGruntu(teczka, sily, { x, z }): { styki; glowna }
bilans(sily): { polozono; naGruncie; pozaTeczka; powielone }
policzWariant(rzut, zalozenia), dwaWarianty(hala)
rzutTeczki(teczka), zRzutem(teczka, rzut), ustawGrubosc(teczka, id, h)
pozycjeStropu(teczka, sily)                                               // „Poz. 1” do „Poz. n”, od góry w dół
zbierzObciazenia(teczka, sily, id, nr)                                    // tabela obciążeń pozycji: działanie, γ, suma i skąd jest każda siła
betonStropu(teczka, sily)                                                 // z prawdziwych wymiarów, a nie ze wstępnych
stropHali()                                                               // przykład z Wrocławia, gotowy od razu
wczytajDokument(json)                                                     // belka, układ albo teczka

// @strzemie/strop, w wolnej chwili, po jednym elemencie
doSprawdzenia(teczka, sily, sprawdzone): string[]     // od góry w dół
sprawdzElement(teczka, sily, id): WynikElementu
stanElementu(teczka, sily, sprawdzone, id): { stan; powod }
przelicz(teczka, poprzedni?): PoliczonyStrop          // to samo naraz, dla testów i eksportu
projektZSilami(teczka, silySztuki): Projekt           // belka do otwarcia na ekranie. Wszystko, co dołożyła teczka, poznaje zeStropu(o)
```

- Dokumenty są niezmienne. Po tożsamości obiektu poznajemy, że element się nie zmienił, więc edycja podmienia tylko zmieniony element.
- Obciążenia ze styków są do oglądania. Zapisuje się `element.projekt`, a nigdy `projektZSilami`.
- `sprawdzone` trzyma ekran. Wystarcza mu `SkrotWyniku`, bo pełny wynik ma megabajty tablic. W osobnym wątku wejście wraca jako kopia, więc `wejscie.dokument` trzeba po powrocie podmienić na własny obiekt.
- `ukladSlupa` i `ukladStopy` dają układ do otwarcia, `slupZUkladu` i `stopaZUkladu` przenoszą zmiany z powrotem, a `zSilamiStropu` daje otwartemu układowi siły po zmianie.

## Co sprawdzono

`weryfikacja/strop.py` liczy wszystko od nowa: belki metodą przemieszczeń, a najgorszy układ z definicji, pole po polu. `weryfikacja/porownaj-strop.ts` porównuje, a `npm run weryfikacja` uruchamia go razem z resztą.

| Co | Z czym | Porównań | Największa odchyłka |
| --- | --- | ---: | ---: |
| siły na stykach w 100 losowych stropach, obiema drogami i na oba sposoby składania | Python | 39 004 | 0,0000002% |
| zestawy sił 950 słupów, także z momentem | Python, wszystkie kombinacje 6.10a i 6.10b | 30 500 | 0,0000001% |
| udział siły 1 kN na gruncie | Python, siła postawiona wprost | 3 024 | 0,00000004% |
| suma na gruncie wobec wszystkiego, co położono, z zasypką i posadzką nad stopą | same wymiary i obciążenia | 400 | zaokrąglenie |
| moment i potrzebne zbrojenie 80 płyt | Python | 987 | 0,05% |
| nośność 80 płyt na zginanie i ścinanie | całkowanie w 4000 warstw, wzór (6.2) | 233 | 0,0000004% |
| warunki z 9.3 i otulina | przepisane z normy | 400 | zaokrąglenie |

Tabele obciążeń sprawdza osobno `weryfikacja/opis_stropu.py`: 49 080 sum w tych samych 100 stropach, największa odchyłka 0,00000007%.

Łańcuch z Wrocławia (`pakiety/strop/testy/wroclaw.test.ts`):

| Styk | Źródło | Program |
| --- | ---: | ---: |
| płyta na żebro, kN/m | 8,26 i 15,89 | 8,26 i 15,89 |
| z pasma 2,25 m, kN/m | 7,51 i 13,50 | 7,51 i 13,50 |
| żebro na podciąg, kN, z liczbami zaokrąglonymi jak w źródle | 80,82 i 129,25 | 80,82 i 129,25 |
| to samo bez zaokrągleń po drodze | – | 80,84 i 129,24 |
| żebro na podciąg z pasma, kN | 73,30 i 108,25 | 73,30 i 108,25 |

Czas po zmianie grubości płyty, M4 Max obciążony innymi testami:

| Co | Łańcuch 5 elementów | Hala 27 × 18 m: 11 żeber, 2 podciągi, 6 słupów |
| --- | ---: | ---: |
| siły na wszystkich stykach | 1,1 ms | 1,4 ms |
| siły i wszystkie sprawdzenia | 58 ms | 224 ms |

Siły mieszczą się w klatce, sprawdzenia nie. Dlatego są osobno, a do ich końca element jest `nieaktualny`.

Ten sam łańcuch wczytany z pliku pokazuje na ekranie 8,3 + 15,9 kN/m i 80,8 + 129,2 kN (`aplikacja/web/e2e/teczka.test.ts`). Gotowy przykład „Strop hali” ma rozpiętości w osiach, 2,25 m zamiast 2,1 m w świetle, więc z reakcji wychodzi w nim 8,5 i 16,5, a z pasma to samo co w źródle, 7,5 i 13,5.

## Czego tu nie ma

- Szerokości żebra w podwieszeniu. Rys. 9.7 pozwala rozłożyć strzemiona także na nią, więc liczymy ich za dużo, w hali z przykładu o około jedną trzecią.
- Jednych prętów w dwóch miejscach. Górne pręty płyty i pręty w poprzek półki żebra to w naturze te same pręty, a w stropie wpisuje się je osobno.
- Zginania płyty w poprzek podciągu. Płyta pracuje w jednym kierunku, więc przy podciągu warunek 6.2.4(5) mówi, że go nie doliczono.
- Osiadania stopy i połączenia ze słupem. Rys i zakotwienia słupa w stopie.
- Ugięcia podciągu pod żebrem. Żebra leżą na nieruchomych podporach, jak na zajęciach. Dokładniej liczy to ruszt w pakiecie `uklady`.
- Sił poziomych, skręcania i momentu, które jedna belka oddaje drugiej. Moment z belki dostaje tylko słup.
- Ramy ze słupem nad belką i pod nią. Moment dostaje w całości słup pod belką, a siły z wyższych kondygnacji wpisuje się w słupie.
- Zmniejszenia obciążenia użytkowego dużej powierzchni i wielu kondygnacji, αA i αn.
- Rozpiętości efektywnej z rozpiętości w świetle, 5.3.2.2(1). Płyta we Wrocławiu ma przęsła 2,1 m przy żebrach co 2,25 m i takie trzeba wpisać. Obciążenie nad samym żebrem wtedy ginie, więc bilans się nie domknie.
- Mniejszego współczynnika ciężaru w przęsłach bez obciążenia zmiennego (1,0·g we Wrocławiu).
- Prętów górnych płyty nad podciągiem, który biegnie wzdłuż pasma, naroży i swobodnych krawędzi (9.3.1.3 i 9.3.1.4), i rysunku zbrojenia płyty w rzucie.
- Płyty dwukierunkowej, otworów i żeber o różnym rozstawie w sąsiednich polach.
