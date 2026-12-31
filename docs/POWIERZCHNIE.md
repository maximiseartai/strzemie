# Powierzchnie: tarcza i płyta

Dotyczy pakietu `pakiety/powierzchnie`: ściany, belki-ściany i ściany z otworem (tarcza) oraz płyty krzyżowo zbrojonej (płyta). Zasady wspólne dla całego programu są w [ARCHITEKTURA.md](ARCHITEKTURA.md), a układ prętów w [ARCHITEKTURA-UKLADY.md](ARCHITEKTURA-UKLADY.md).

Cel: student widzi, którędy siła idzie do podpór i gdzie potrzebny jest pręt. Mapę kolorów mają wszyscy, więc ona jest tu tylko tłem.

## Zasada

`Powierzchnia` to dokument: kształt, podparcie i obciążenie. `policz(powierzchnia)` jest czystą funkcją. Siatka powstaje w środku przy każdym przeliczeniu, nikt jej nie zapisuje i nikt nie musi o niej wiedzieć.

```
kratownica           węzły i pręty, które użytkownik poprawia. Należy do dokumentu, bo jest decyzją
      │ stoi w
powierzchnia         obrys, otwory, grubość, podpory, obciążenia: to, co się rysuje i przeciąga
      │ zamienia się na
siatka               trójkąty i macierze: to, co się rozwiązuje
```

## Rozważone kształty

### A. Dokument trzyma siatkę

```ts
interface Tarcza { wezly: { x; y }[]; trojkaty: [a, b, c][]; podparte: idWezla[]; sily: { wezel; P }[] }
```

Tak działa większość programów MES.

### B. Kształt z podparciem na krawędziach, jeden dokument dla obu prac

```ts
type Powierzchnia = Wspolne & (
  | { praca: 'tarcza'; podpory: PodporaTarczy[]; obciazenia: ObciazenieTarczy[]; kratownica? }
  | { praca: 'plyta'; podpory: PodporaPlyty[]; obciazenia: ObciazeniePlyty[] })
```

### C. Ogólna powłoka

Każda powierzchnia leży w przestrzeni, a jej punkt ma sześć ruchów. Tarcza i płyta to dwa obciążenia tej samej powłoki.

| Pytanie | A. Siatka | B. Kształt | C. Powłoka |
| --- | --- | --- | --- |
| Przeciągnięcie otworu | nowa siatka i zgubione podpory | zmienia kilka liczb | zmienia kilka liczb |
| Kto jest właścicielem podpory krawędzi | lista węzłów, która po zmianie siatki nic nie znaczy | krawędź | krawędź |
| Czy da się zapisać bzdurę | siła prostopadła do ściany, której tarcza nie przenosi | nie, każda praca ma własne podpory i obciążenia | tak, a ekran musi ją ukrywać |
| Niewiadomych na węzeł | 2 albo 3 | 2 albo 3 | 6, czyli rozkład macierzy od 8 do 27 razy dłuższy |
| Budynek ze ścian i stropów | nie | przez położenie w układzie, niżej | naturalny |
| Co widzi student | siatkę | ścianę z oknem | ścianę z oknem i pytania, które go nie dotyczą |

**Wybór: B.** Płaska powierzchnia z betonu bez rys jest dokładnie sumą tarczy i płyty, które o sobie nie wiedzą, więc C niczego nie liczy lepiej, a jest wolniejsze i wpuszcza stany bez sensu. Gdy przyjdzie budynek, ta sama ściana dostanie obie prace, a nie nowy dokument.

Druga decyzja: **krawędź wskazuje się przez narożnik, od którego się zaczyna**, a nie przez numer albo współrzędne. Numer przesuwa się po wstawieniu narożnika, a współrzędne trzeba poprawiać przy każdym przeciągnięciu. Podpora i obciążenie jadą więc za krawędzią same.

Trzecia: **kratownica należy do dokumentu, a mapa naprężeń nie.** Kratownica to wybór projektanta i ma zostać po zamknięciu programu. Podpowiedź tylko go zaczyna.

## Kształt danych

Pełna definicja: `pakiety/powierzchnie/src/schemat.ts`. Jednostki jak w belce: m, mm przy grubości i szerokościach, kN, kNm. Osie: x w prawo, y w górę, a w płycie to rzut z góry.

```ts
interface Wspolne {
  rodzaj: 'powierzchnia'; wersja: 1; nazwa;
  obrys: { id; x; y }[];
  otwory: ({ id; ksztalt: 'wielokat'; naroza } | { id; ksztalt: 'kolo'; x; y; r })[];
  grubosc; materialy; zbrojenie: { otulina; srednica; blizej? };
  przypadki; kombinacje?; parametry;            // te same co w układzie i belce
}
```

| | Tarcza | Płyta |
| --- | --- | --- |
| Podpora na krawędzi | `krawedz`, `od?`, `do?`, więzi `x` i `y` | `krawedz`, `od?`, `do?`, więzi `ugiecie` i `obrot`, `tylkoDociska?` |
| Podpora w miejscu | słup: `krawedz`, `s`, `szerokosc` | słup: `x`, `y`, `a`, `b` |
| Podpora wewnątrz | nie ma | ściana albo belka od `a` do `b` |
| Obciążenia | na krawędzi (`q`, `q2?`) i siła z szerokością, każde z `pochylenie` | na całości albo na wielokącie, wzdłuż linii, siła ze śladem albo bez |
| Własne | `kratownica?` | `scinanie?` |

- Więzi mają ten sam zapis co w belce i ramie: `wolny`, `zablokowany`, `{ sztywnosc }`.
- **Słup ma szerokość i naciska równo.** Trzyma średnie przesunięcie, a ściana może się na nim obrócić. Sztywno przyklejony pasek utwierdzałby ścianę i dawał nieskończone naprężenie na swoim brzegu, a węzłowi kratownicy i tak potrzebna jest szerokość docisku.
- **Siła na płycie bez śladu jest dozwolona**, bo tak wyglądają zadania. Program mówi wtedy, że szczyt pod nią nic nie znaczy, i potrafi to pokazać.
- Płyta liczy się domyślnie bez wpływu ścinania na ugięcie, tak samo jak rama i tak jak tablice. `scinanie: true` jest dla płyt grubszych niż 1/10 rozpiętości.
- ν jest polem dokumentu, bo tablice na zajęciach mają 0, 1/6, 0,2 albo 0,3.

## Obliczenia

| Plik | Co robi |
| --- | --- |
| `siatka/trojkaty.ts` | podział na trójkąty Delaunaya z zagęszczaniem. Liczy na liczbach całkowitych, więc otwór ustawiony w jednej linii z narożem niczego nie psuje |
| `siatka/index.ts` | gdzie siatka ma być gęsta: wklęsłe i rozwarte naroża, końce podpór, siły, wąskie miejsca |
| `mes/tarcza.ts` | trójkąt z węzłami w środkach boków, przy kole z krzywym bokiem |
| `mes/plyta.ts` | trójkąt DKMT (I. Katili, 1993), przy cienkiej płycie zwykły DKT |
| `mes/rownania.ts` | macierz rzadka, kolejność z dzielenia na połowy, rozkład LDLᵀ |
| `mes/wygladzanie.ts` | momenty w wierzchołkach z momentów w trójkątach |
| `tarcza.ts`, `plyta.ts` | od dokumentu do wyniku, reakcje, unoszenie |
| `pole.ts`, `linie.ts` | wartości pod kursorem, przecięcia, trajektorie, nitki |
| `zbrojenie.ts` | kombinacje, Wood i Armer, załącznik F, rozstaw prętów, kroki obliczeń płyty, miejsca zależne od siatki |
| `szkodliwe.ts` | układy obciążeń do sprawdzenia, gdy przypadków zmiennych jest więcej niż 6 |
| `kratownica/` | siły i sprawdzenia 6.5, podpowiedź |

- **Bez bibliotek.** Podział na trójkąty to 330 wierszy i trwa 3 do 9 ms. Małe biblioteki dają samą triangulację, a najwięcej pracy jest w zagęszczaniu.
- **Osobny rozkład macierzy.** Rozkład z ram trzyma profil, a ten przy siatce zagęszczonej wokół otworu jest szeroki: 37 ms przy 3300 równaniach. Rzadki trwa 3,7 ms.
- **Rząd dokładności.** Ugięcie tarczy zbiega z rzędem 4, jej naprężenia z rzędem 2, ugięcie i momenty płyty z rzędem 2.
- **Płyta, która leży.** Zadanie sprowadza się do ugięć na podporach i dopiero na tej małej macierzy szukamy miejsc, w których płyta puszcza.
- **Największe zbrojenie płyty** nie bierze się ze środka słupa, bo norma pozwala wziąć moment w jego licu (5.3.2.2(3)), ani z pasa o szerokości jednej grubości wokół wklęsłego naroża, bo tam moment zależy od siatki. O narożu mówi osobna uwaga. Szczyt pod siłą bez śladu zostaje, dopóki ktoś nie poda jej pola.
- **Brzeg, który udaje łuk.** Wielokąt podparty na prostych krawędziach nie zbiega do płyty okrągłej: w narożu dwóch krawędzi płyta nie może się obrócić, więc im więcej boków, tym bliżej utwierdzenia (paradoks Babuški). Przy 24 bokach moment w środku to 53% tego, co w kole. Podpora z `luk: true` trzyma więc średnie ugięcie krawędzi, a nie każdy jej punkt, i wynik zbiega do (3 + ν)·q·a²/16 z rzędem 2.
- **Wklęsłe naroże podpartej płyty.** Węzeł w nim może się obracać. Zablokowany usztywniał całą płytę o 3%.

## Kombinacje

`kombinacjeSgn` oddaje listę mnożników, a nie obwiednię, bo zbrojenie nie zależy od momentów liniowo, a płyta, która się unosi, nie sumuje przypadków.

- Obciążenie zmienne, które w danym miejscu pomaga, ma tam współczynnik 0 (EN 1990, tablica A1.2(B)). Dlatego na liście jest każdy zestaw obciążeń zmiennych, także pusty, czyli samo 1,35·G.
- **Do 6 przypadków zmiennych** lista jest pełna: 2 obciążenia z jednej grupy to 12 kombinacji, 6 to 192.
- **Powyżej 6** zostają układy, które gdzieś szkodzą. Wybiera je ta sama funkcja co w belce (`wyborSzkodliwych`), osobno w każdym wierzchołku i kierunku. Na stropach i ścianie z 7 i 9 przypadkami prętów brakowało najwyżej 1% względem pełnej listy.
- **Każde obciążenie zmienne z ekranu ma własny przypadek**, a stałe mają wspólny. Razem w jednym przypadku nie dałoby się ich rozdzielić, więc pręty w przęśle wychodziłyby za słabe. Jedno obciążenie na całej płycie nie dzieli się samo na pola: kto chce je rozdzielić, stawia osobne na każdym.
- **Po jednej, nie wszystkie naraz.** `momentyWKombinacjach` jest generatorem. Kombinacji bywa kilka tysięcy, a stan płyty waży od 65 do kilkuset kB. Płyta, która trzyma się podpór, składa kombinację z momentów od przypadków. Płyta, która tylko leży, liczy każdą od nowa, 4 ms.
- **Powyżej 4 przypadków** obraz przychodzi przed prętami, a nowa zmiana przerywa ich liczenie.
- Wszystkie obciążenia stałe mnoży jeden współczynnik, bo pochodzą z jednego źródła (uwaga 3 pod tablicą).

## Kratownica (strut and tie)

**Kombinacje.** Kratownica powstaje dla tej, w której na ścianę działa najwięcej, a `policzKratowniceWKombinacjach` daje każdemu prętowi największą siłę ze wszystkich, w których kratownica stoi. Z jednej kombinacji ściąg wychodził nawet o 29% za słaby (ściana z ECP 6.8 i cztery siły zmienne na górze). Czworokąt bez przekątnej nie stoi pod każdym układem. Wtedy `nieStoi` podaje pierwszy taki, ekran mówi, bez którego obciążenia to się dzieje, i proponuje brakujący pręt, gdy jeden wystarczy.

`policzKratownice` nie wymaga, żeby kratownica była sztywna. Wystarczy równowaga z tym jednym obciążeniem, bo tak wyglądają modele z podręczników. Gdy równowagi brakuje, uwaga mówi w którym węźle, ile i w którą stronę.

- **Obciążenie dzieli się na przypięte węzły** tak, że wypadkowa zostaje na miejscu. Węzeł można więc ciągnąć dowolnie, a siły zmieniają się płynnie.
- **Wysokość węzła** to dwie odległości od krawędzi do węzła. Podniesienie węzła podporowego poszerza krzyżulec i zmniejsza ramię, czyli dokładnie ten wybór, który ma projektant.
- **Sprawdzenia:** ściąg 6.5.3(1), węzły CCC, CCT i CTT (6.60) do (6.62), krzyżulec (6.55) albo (6.56), rozrywanie krzyżulca butelkowego (6.59). To, czy beton w poprzek krzyżulca jest rozciągany, mówi pole naprężeń.
- **`masaSciagow`** jest jedną liczbą do porównania dwóch kratownic. **`odchylenie`** mówi, o ile stopni pręt odszedł od kierunku naprężeń.
- Kratownica statycznie niewyznaczalna dzieli siły według sztywności, a krzyżulec jest 6 razy sztywniejszy od ściągu. To przyjęcie własne, z naprężeń przy pełnym wykorzystaniu obu.

`podpowiedzKratownice` bierze węzły ze środków stref ściskanych i rozciąganych, pręty ze wszystkich połączeń w betonie i wybiera najtańszy układ w równowadze. Drożej kosztuje pręt w poprzek kierunku naprężeń, ściąg ukośny i każdy kolejny pręt. To program liniowy, więc wynik jest zawsze ten sam. 

Pierwszy wybór jest tani, ale bywa plątaniną, więc po nim przychodzą trzy kroki:

1. **Dwa zestawy węzłów.** Środki stref naprężeń dają kratownicę bliższą trajektoriom, a przecięcia linii, wzdłuż których naprawdę kładzie się pręty, prostszą. Wygrywa lepsza w ocenie: siła razy długość, a każdy pręt kosztuje dodatkowo 10%.
2. **Wąskie pasy.** W nadprożu niższym niż podwójna odległość prętów od krawędzi linie zbliżają się do brzegów, bo muszą się w nim zmieścić dwa pasy.
3. **Mniej węzłów.** Program zdejmuje po jednym wolnym węźle, od najsłabszego, i układa kratownicę z pozostałych, dopóki ocena się poprawia.

Na 119 położeniach okna w ścianie z ECP 6.8 podpowiedź powstaje zawsze i ma od 8 do 18 prętów, zwykle 11. Poprzednia wersja miała ich do 32, a w 18 położeniach pod górną krawędzią nie dawała nic. Podpowiedź dalej jest początkiem, nie projektem.

## Kontrakt dla ekranu

```ts
zPowierzchnia.parse(json)                        // tylko na granicy, przy przeciąganiu nie
policz(powierzchnia): PoliczonaTarcza | PoliczonaPlyta | { ok: false; uwagi; ruch }
mnoznikiTeraz(p), mnoznikiKombinacji(p, id), kombinacjeSgn(p)
stanTarczy(w, mnozniki), stanPlyty(w, mnozniki)  // 1 do 4 ms na kombinację. Jest ich do kilkuset, więc zbrojenie liczy się po puszczeniu, nie w trakcie przeciągania

// rysunek: w.siatka.x, .y i .trojkaty idą prosto do bufora sceny, a wartości mają tę samą kolejność
poleTarczy(w, s, 'sigma2'), polePlyty(w, s, 'Mx'): Float32Array            // MPa, kNm/m, mm
wPunkcieTarczy(w, s, punkt), wPunkciePlyty(w, s, punkt)                     // dymek
przecietaTarcza(w, s, a, b), przecietaPlyta(w, s, a, b): Przeciecie         // wykres na kresce i siły w całym przekroju
trajektorie(w, s): { rozciaganie; sciskanie }    // linie z naprężeniem w każdym punkcie
nitki(w, s, mnozniki, ile): Nitka[]              // każda niesie tę samą siłę i wie, w której podporze się kończy
s.reakcje, s.naroza, s.uniesione                 // wykres nacisku wzdłuż krawędzi, siły w narożach, gdzie płyta się unosi

momentyWKombinacjach(w, kombinacje)                                        // generator: momenty w kolejnych kombinacjach, po jednej
zbrojeniePlyty(w, stany), zbrojenieTarczy(w, stany)                         // cm²/m w każdym wierzchołku i największe
doborPretow(zbrojenie, srednica), krokiZbrojenia(plyta, zbrojenie, warstwa)         // „⌀10 co 150” i droga do niego krok po kroku
szczytyZalezneOdSiatki(p), zaleznoscOdSiatki(p, mnozniki, miejsce)          // drugie trwa kilkaset ms, na żądanie
podpowiedzKratownice(w, s, mnozniki): Kratownica | null                     // zapisuje się do dokumentu
policzKratownice(p, mnozniki, kratownica, poleNaprezen(w, s))
policzKratowniceWKombinacjach(p, kombinacje, kratownica, polaPrzypadkow)     // największa siła w każdym pręcie, `nieStoi`
```

`ruch` przy `ok: false` to przesunięcie i obrót całej ściany, więc ekran może pokazać, jak ona odjeżdża, zamiast pisać o osobliwej macierzy.

Ekran, który to pokazuje, opisuje [INTERFEJS.md](INTERFEJS.md), część „Ściana i płyta”.

### Co warto pokazać i jak to chwycić

1. **Nitki jako widok startowy tarczy.** Obciążenie schodzi po 16 nitkach do podpór. Przeciągany otwór je rozsuwa, a pod słupem można je policzyć: 16 nitek po 101 kN, z tego 8 w każdym słupie. Obciążenie zawieszone od dołu idzie najpierw w górę i od razu widać, po co są wieszaki.
2. **Kratownica na tle bladych trajektorii.** Grubość pręta to siła. Węzeł jest różowy, bo można go chwycić, a przy ciągnięciu rośnie albo maleje jedna liczba: kilogramy stali. Zadanie dla studenta: znajdź lżejszą kratownicę niż podpowiedź. W symetrycznej ścianie jest trudne, bo podpowiedź jest tam prawie najlżejsza, a obok okna z boku łatwiejsze.
3. **Naroże płyty.** Przełącznik „przytrzymane” i „tylko leży”: naroże się unosi, a obok stoi siła, którą trzeba je przytrzymać.
4. **Kreska przez płytę** daje moment na całej długości i wykres, z którego otwiera się pasmo 1 m jak belka.
5. **Siła bez śladu.** Trzy liczby z trzech siatek, które rosną, i prośba o wymiary. To uczciwsze niż jedna liczba z mapy.
6. Mapa kolorów zostaje jako tło do włączenia, jedna wielkość naraz.

## Jak powierzchnia dołączy do układu

Schemat układu dostaje jedną opcjonalną listę. Stare pliki się nie zmieniają.

```ts
interface Uklad {
  powierzchnie?: {
    id; powierzchnia: Powierzchnia bez przypadków i parametrów;   // te daje układ
    polozenie: { wezel: idWezla; x: Wektor; y: Wektor };          // gdzie leży początek i dokąd biegną osie
    styki: { wezel: idWezla; krawedz; s; szerokosc }[];           // słup pod ścianą, rygiel w ścianie, słup pod płytą
  }[];
}
```

1. **Węzeł układu nadal ma jednego właściciela.** Powierzchnia go tylko wskazuje. Styk to dzisiejsza podpora słupem, tylko że przesuwa się razem z ramą.
2. **Ściana wchodzi do ramy jako jeden element.** `rozloz` umie zatrzymać eliminację na wskazanych ruchach i oddać pełną macierz `S` między nimi. Dziś używa tego płyta, która się unosi. Gdy tymi ruchami są styki, `S` jest macierzą elementu, a `naBrzeg` jego obciążeniem. Rama nie widzi ani jednego trójkąta.
3. **Zmiana w `uklady`:** `Siatka.ruchyPretow` ma dziś po 12 liczb na pręt. Trzeba listy elementów o dowolnej liczbie ruchów. `dodajElement` już taką przyjmuje.
4. **Z powrotem:** po rozwiązaniu ramy ruchy styków wracają do `zBrzegu`, a reszta (naprężenia, nitki, zbrojenie) liczy się jak dziś.
5. Ściana w budynku, która też się zgina, dostaje obie prace naraz. Macierze się nie mieszają, więc to dwa elementy o wspólnych stykach.
6. Samodzielna ściana albo płyta już jest dokumentem: `'powierzchnia'` w `RODZAJE` w `pakiety/dokumenty`. Ten pakiet stoi nad `uklady`, `strop` i `powierzchnie`, bo `uklady` nie może znać pakietu, który z niego korzysta.

## Co sprawdzono

| Co | Z czym | Wynik |
| --- | --- | --- |
| Tarcza: stałe naprężenie, czyste zginanie | dokładnie | błąd zaokrągleń, także przy dwóch trójkątach na wysokości |
| Wspornik Timoszenki | wzór | ugięcie 0,0001%, naprężenia 0,08% |
| Otwór w tarczy | Kirsch, 3σ | 0,5% |
| Płyta Naviera, ν = 0 i 0,3 | szereg i zadanie z zajęć | ugięcie 0,2%, moment 0,3%, siła w narożu 0,6% |
| Płyta utwierdzona na obwodzie | [arXiv:1001.3016](https://arxiv.org/abs/1001.3016), tablica 5 | przęsło 0,5%, krawędź 1,0% |
| 40 losowych tarcz | scikit-fem, elementy P2 na siatce z gmsh | reakcje 0,15%, przesunięcia 0,7%, naprężenia 2,2% |
| 40 losowych płyt, w tym 14, które się unoszą | scikit-fem, element Argyrisa | reakcje 0,12%, ugięcia 1,0%, momenty 2,3% |
| Belka-ściana, kratownica | [ECP, przykład 6.8](https://www.theconcreteinitiative.eu/images/ECP_Documents/Eurocode2_WorkedExamples.pdf) | wszystkie liczby źródła |
| Ściana z otworem i uskokiem, 21 prętów | [Ghoraba i in. 2020](https://www.goldenlightpublish.com/dosyalar/baski/JSEAM_2020_196.pdf), rys. 6 | 14 porównanych sił do 2,5% |
| Podpowiedź na 40 losowych ścianach i na 119 położeniach okna | równowaga | 159 z 159 |
| Nitki na 144 położeniach okna, także na rzadkiej siatce | reakcja z podpory | zgadza się co do jednej nitki w 143, zgubiona jedna w skrajnym |
| Bilans sił we wszystkich 80 zadaniach | | poniżej 10⁻⁸ |

Podane są największe błędy na zwykłej siatce. Tabele z rzędem zbieżności wypisuje `weryfikacja/powierzchnie/zbieznosc.ts`, a drogę do wzorca opisuje [README](../weryfikacja/powierzchnie/README.md).

### Czas

Mac z M4 Max, inne zadania w tle, otwór w każdej klatce w nowym miejscu. Mediana i najdłuższa z 70 klatek.

| Klatka | Trójkątów | Mediana | Najdłuższa |
| --- | ---: | ---: | ---: |
| ściana z oknem, trajektorie, nitki, zbrojenie i kratownica | 1500 | 27 ms | 40 do 119 ms |
| płyta bez otworu, siła na śladzie | 2700 | 23 ms | 44 ms |
| płyta z otworem i zbrojeniem | 3800 | 39 ms | 59 ms |
| płyta z otworem, która tylko leży | 3800 | 47 ms | 72 ms |

Gdy na tym samym komputerze liczyło się 30 innych rzeczy naraz, mediany były o połowę dłuższe (od 34 do 77 ms), a pojedyncze klatki trwały do 320 ms. Pierwsza klatka po starcie trwa do 160 ms, zanim silnik JavaScriptu przetłumaczy kod. Mierzone w Node, nie w przeglądarce. Podpowiedź kratownicy zwykle 135 ms, najdłużej 390 ms, i jest na żądanie, w osobnym wątku. Na innym komputerze nie mierzyłem. Dwa albo trzy razy wolniejszy zmieści się w 100 ms ze ścianą, a z płytą nie zawsze. `gestosc: 0.6` skraca wtedy przeciąganie około trzech razy.

## Czego tu nie ma

- **Zarysowania.** Wszystko jest sprężyste, więc ugięcie płyty jest w fazie I, a reakcje ściany ciągłej nie wiedzą o rysach.
- **Przebicia i ścinania płyty.** Program nie liczy sił poprzecznych w środku płyty. Płyta na słupach bez sprawdzenia przebicia nie jest zaprojektowana i ekran musi to mówić.
- **Zakotwienia ściągu** nad podporą, 6.5.4(7). Kratownica zakłada, że pręty są zakotwione.
- **Sprzężenia zbrojenia z kratownicą.** Siatka z załącznika F i ściągi z kratownicy to dwie osobne odpowiedzi. Do belki-ściany bierze się kratownicę i siatkę minimalną z 9.7.
- **Drzwi**, czyli otworu, który dotyka krawędzi. Trzeba je narysować w obrysie.
- Podpór ściany obróconych do osi, różnych grubości, podłoża sprężystego pod całą płytą, temperatury, wyboczenia ściany, sytuacji wyjątkowej w kombinacjach.
- Podpora sprężysta płyty trzyma w obie strony, także z `tylkoDociska`.
- Kontakt płyty z podporą nie dodaje się między przypadkami, dlatego każda kombinacja liczy się osobno. `stanPlyty` robi to samo z siebie.
