# 04. Narzędzia do belek żelbetowych i układ interfejsu Strzemienia

Stan na 30.12.2026. Pytanie, które ten raport rozstrzyga: **co użytkownik Strzemienia ma widzieć i czym ma ruszać, żeby zrozumieć belkę w kilka sekund?**

Oznaczenia: `[sprawdzone]` = sam otworzyłem stronę, klatkę filmu albo program w przeglądarce. `[zmierzone]` = odczytane z działającego programu lub policzone z pikseli zrzutu. `[wyszukiwarka]` = tylko streszczenie wyników, niepotwierdzone. `[z pamięci]` = bez źródła. `[decyzja]` = mój wybór projektowy, a nie fakt o cudzym programie.

Zrzuty leżą w `.tmp/narzedzia/zrzuty/`. Ten katalog jest w `.gitignore`, więc nie trafi do repozytorium.

## 1. Rekomendacja w skrócie

Zbuduj **jeden ekran ze wspólną osią x**. Na górze stale widać belkę ze zbrojeniem i obciążeniami, które się przeciąga. Pod nią są wykresy V, M, T i ugięcia, każdy z linią nośności. Jeden pionowy kursor przecina wszystko naraz, a prawy panel pokazuje przekrój z odkształceniami i naprężeniami dokładnie w tym miejscu. Ten sam kursor jest płaszczyzną cięcia w 3D.

Najbliższy konkurent, Specbud Belka Żelbetowa EN, ma już kursor na belce i obwiedni oraz okno przekroju w punkcie x. Rozdziela jednak wykresy, 3D i sprawdzenia na osobne zakładki, a w obejrzanym materiale nie pokazuje naprężeń na modelu 3D. Tam jest miejsce dla Strzemienia: **przeciągasz siłę i w tej samej chwili widzisz, który pręt i który warunek reaguje.**

## 2. Ustalenia, które zmieniają projekt

| Ustalenie | Kto | Skąd wiem | Dla nas |
|---|---|---|---|
| Kursor x przecina belkę ze zbrojeniem i obwiednię M<sub>Ed</sub> / M<sub>Rd</sub>, a okno „Przekrój x = 4,312 m” pokazuje dane przekroju | Specbud | Film 05:30, zrzut producenta 4 `[sprawdzone]` | Przejąć, ale przekrój ma być stałym panelem, nie oknem |
| Schemat i wykres mają różne skale: belka zajmuje 161–738 px, wykres M 154–760 px | SkyCiv Free Beam | Piksele zrzutu `[zmierzone]` | Jedna funkcja `x → px` dla wszystkich widoków |
| Siłę można przeciągnąć (2 m → 3 m, kursor `grab`), ale w trakcie pole i lista nadal pokazują 2 m, a etykieta siły znika | SkyCiv Free Beam | Próba w Chromium `[zmierzone]` | Wartości i wykresy zmieniają się podczas ruchu, nie po puszczeniu |
| Wynik zmienia się bez przycisku „Oblicz”, 266 ms po wyjściu z pola | Calcs.com (dawniej ClearCalcs) | Jeden pomiar w Chromium `[zmierzone]` | Bez przycisku „Oblicz”; cel to 16 ms na wykresy |
| Stopień wykorzystania jest stale widoczny u góry i podany jako liczba ze stanem | Calcs.com, IDEA StatiCa, Specbud | Filmy `[sprawdzone]` | Pasek 7 warunków zawsze na ekranie |
| Kolor naprężeń nie ma wspólnej konwencji: w IDEA rozciągana stal jest niebieska (294,5 MPa), a ściskany beton czerwony (−18,5 MPa) | IDEA StatiCa Detail | Zrzuty producenta `[sprawdzone]` | Własna stała para barw i zawsze widoczna legenda ze znakiem |

## 3. Przegląd narzędzi

### 3.1. Tabela porównawcza

„Nie pokazano” znaczy: nie było tego w materiale, który widziałem. Nie dowodzi to, że program tego nie umie.

| Narzędzie | Co liczy | Jak wprowadza się obciążenie | Nośność i wykorzystanie | Naprężenia | Zbrojenie i 3D | Cena lub licencja | Czego brakuje |
|---|---|---|---|---|---|---|---|
| [Specbud Belka Żelbetowa EN](https://www.specbud.pl/programy/belka-zelbetowa-en,803) | Belki wieloprzęsłowe, PN-EN 1992-1-1, zginanie, ścinanie, rysy, ugięcia | Tabela, przypadki i kombinacje | Lista warunków w %, M<sub>Rd</sub> i V<sub>Rd</sub> na tle wykresów | Jako warunek w % | 3D z barwą wg średnicy, funkcji lub pracy pręta; rysunek CAD | 890 zł netto, CAD +590 zł, bezterminowo ([cennik](https://www.specbud.pl/cennik)) | Naprężeń na 3D nie pokazano; skręcania nie ma w opisie; widoki w osobnych zakładkach |
| [Konstruktor, Belka żelbetowa EC2](https://www.intersoft.pl/cad/index.php?kup-program-cad=konstruktor-belka-zelbetowa-eurokod-pn-en) (INTERsoft, ArCADiasoft) | Belki ciągłe, zginanie, ścinanie, rysy, ugięcia | Tabela: rodzaj, P1, P2, a, b, grupa | Tabele w raporcie, E<sub>d</sub>/R<sub>d</sub> dla rys | Nie pokazano | Szkic 2D prętów; 3D nie pokazano | 585 zł netto w promocji, najniższa cena z 30 dni 1170 zł; wymaga bazy Konstruktor 6 | Okno zasłania belkę; wyniki dopiero w osobnym raporcie |
| [RM-Win + RM-Zelb-1992](http://www.cadsis.com.pl/produkty/opis/rm-win) (Cadsis) | Płaskie układy prętowe, żelbet w module | Listy i grupy obciążeń | Obwiednie graficzne i w tabeli | Wzdłuż skrajnych włókien i w przekroju | Nie pokazano | Nie znaleziono (strona zamówień daje 404) | Interfejsu nie widziałem |
| ABC Płyta (Pro-Soft) | Płyty MES z belkami | Menu boczne, okna | Nie pokazano w obejrzanej części | Mapy barwne, odczyt punktu | Siatka 3D ugięć | Nie znaleziono | Narzędzie do płyt, belka jest dodatkiem |
| BeamCAD | Nie znaleziono | – | – | – | – | – | Domena `beamcad.pl` nie istnieje, wyszukiwarka nic nie zwróciła |
| FBeam | Nie znaleziono | – | – | – | – | – | Domena `fbeam.pl` nie istnieje, wyszukiwarka nic nie zwróciła |
| [Kalkulatory Inżynierskie EC](https://kalkulatoryinzynierskie.pl/) | Belka żelbetowa EC2, od v2.0 rozbudowane skręcanie i własny cot θ | Nie sprawdzono | Nie sprawdzono | Nie sprawdzono | Nie sprawdzono | Płatne, ceny belki nie odczytałem | Interfejsu nie widziałem |
| [SkyCiv](https://skyciv.com/design/eurocode-2-concrete-design-software/) Beam i RC Design | Statyka, żelbet wg ACI, EC2 i innych | Formularz i „Add”, potem przeciąganie | Tabela 0–1 i status OK, legenda Fail / Warning / Pass | W wersji płatnej | Podłużny widok prętów i strzemion z suwakiem przekroju | Kalkulator darmowy; cen planów nie odczytałem ze [strony](https://skyciv.com/pricing/) | „Solve” i „Check” osobno, pusty start |
| [Calcs.com](https://clearcalcs.com/pricing) (ClearCalcs) | Belki; EC2 od planu Pro | Tabela, każdy wiersz to obciążenie | Etykiety % u góry i przy wynikach | Nie pokazano | Przekrój 2D | Basic 38 €, Pro 58 €, Ultimate 104 € za miesiąc przy płatności rocznej | Brak 3D, brak przeciągania |
| [Tekla Tedds](https://www.tekla.com/products/tekla-tedds) | Przekrój i belka EN 1992, osobno skręcanie | Siły wpisywane w oknie | Tabela wymagane / przyjęte / wykorzystanie z ikoną | Nie pokazano | Przekrój 2D na żywo | Ceny nie znaleziono; próba 30 dni | Każde zagadnienie to osobne okno |
| [IDEA StatiCa Beam i RCS](https://www.ideastatica.com/concrete/concrete-member-cross-section-design) | Belki żelbetowe i sprężone, SGN i SGU | Kreator i tabele | Barwne strefy na belce z % i lista warunków | Wykresy ε i σ obok przekroju, osobno pręty | Przekrój 2D, przełącznik 3D | Zakres dla wszystkich produktów: 1750–4990 €/rok albo 3490–9990 € bezterminowo ([cennik](https://www.ideastatica.com/pricing)) | Gęsta wstążka, liczenie ugięć z paskiem postępu |
| [IDEA StatiCa Detail](https://www.ideastatica.com/concrete/walls-and-details) | Ściany i strefy nieciągłości | Model 2D | Wynik spełnione / niespełnione | Mapy betonu i grubość pręta według naprężenia | Pręty 2D w obrysie | Jak wyżej | Narzędzie do strefy, nie do szybkiej belki |
| [Dlubal RFEM 6](https://www.dlubal.com/en/products/rfem-fea-software/what-is-rfem) i [RSECTION](https://www.dlubal.com/en/products/cross-section-properties-software/rsection) | MES i dowolne przekroje | Okna i tabele | Wskaźnik w tabeli i na modelu | Wykres naprężeń w prętach i betonie w 3D przekroju | Półprzezroczysty beton w 3D | Kalkulator ceny na stronie, kwoty nie odczytałem | Dużo okien na jedną belkę |
| Autodesk Robot | MES, moduł belki żelbetowej | Okna | Lista błędów, „Safety factor: 0.82” | Nie pokazano | 3D: półprzezroczysty beton, zaznaczony pręt w kolorze | Strona producenta daje 403; ceny z blogów sprzeczne `[wyszukiwarka]` | Błędy w oknie, które zasłania belkę |
| [FRILO DLT](https://www.frilo.eu/en/product/continuous-beam/) | Belki ciągłe: żelbet, stal, drewno, aluminium | Drzewo właściwości i tabele | Nie pokazano | Nie pokazano | „Interactive reinforcement layout” w opisie | Ceny nie odczytałem (sklep daje 403) | – |
| [SCIA Engineer](https://www.scia.net/en/scia-engineer) | MES, projekt zbrojenia 1D | Panel właściwości | Wykorzystanie jako wykres wzdłuż pręta | Mapy barwne płyt | 3D konstrukcji | Cennik daje 404; próba i licencja studencka | Trzy rzędy ikon na dole, ręczne „Refresh” |
| [Consteel](https://consteelsoftware.com/) | Konstrukcje stalowe i zespolone | – | – | – | – | Nie sprawdzono | Poza zakresem: nie jest to program do belek żelbetowych |
| [StruCalc](https://strucalc.com/) | Belki, słupy i ściany, także betonowe wg ACI 318-19 | „Drag and Drop” w opisie | Nie widziałem | Nie widziałem | „3D Interface” w opisie | Strona podaje 149,97 i 99,97 USD/mies. | Bez Eurokodu w opisie, który czytałem |
| [Calcpad](https://calcpad.eu/) | Dowolny arkusz obliczeniowy | Zmienne w tekście | Wzory z podstawieniem | Zależnie od arkusza | Zależnie od arkusza | Wersje darmowe online i na komputer, płatna Pro | To edytor obliczeń, nie program do belek |
| [WebStructural](https://webstructural.com/) | Belki; żelbet wg ACI 318-19 | „Interactive drawing area” w opisie | Nie widziałem | Nie widziałem | Nie widziałem | Darmowe; Pro 29 USD/mies. lub 249 USD/rok | Brak EC2 dla betonu w opisie |
| [EurocodeApplied](https://eurocodeapplied.com/design/en1992/uls-design-rectangular-section) | Przekrój EC2, z wyborem Polski | Formularz | M<sub>Rd</sub> i wykres M-N | Nie sprawdzono | Brak | Darmowe | Jeden przekrój, h i b w metrach, a średnice w mm |
| [Response-2000](https://www.hadrianworks.com/about-programs.html) | Przekrój i pręt, zmodyfikowana teoria pól ściskanych | Przyrosty N, M, V | Krzywa sterująca z punktem | 9 wykresów naraz: ε, σ betonu, σ stali, rysy | Rysy na odkształconej belce | Do pobrania od autora, warunków nie sprawdziłem | Bez Eurokodu w obejrzanym materiale |
| [VecTor2](https://www.vectoranalysisgroup.com/) (FormWorks, Augustus) | Nieliniowy MES 2D | Siatka i przypadki | Krzywa siła–przemieszczenie | Mapy i kierunki naprężeń, rysy | Pręty jako linie 2D | Strona programu daje 403 | Długa droga od modelu do wyniku |
| [concreteproperties](https://concrete-properties.readthedocs.io/en/stable/) | Dowolne przekroje, M-κ, M-N | Kod Python | Dane liczbowe | Wykres naprężeń przekroju | 2D | MIT | Brak interfejsu |
| [structuralcodes](https://github.com/fib-international/structuralcodes) (fib) | Wzory norm i przekroje | Kod Python | Dane liczbowe | Dane liczbowe | Brak | Apache-2.0 | Brak interfejsu |
| [OpenSees](https://opensees.berkeley.edu/OpenSees/copyright.php) | Nieliniowe ramy, przekroje włóknowe | Skrypt | Dane liczbowe | Dane liczbowe | Brak | Bezpłatne niekomercyjnie i do użytku wewnętrznego; produkt komercyjny wymaga zgody | Brak interfejsu |

Tabela obejmuje 26 pozycji (RFEM i RSECTION oraz Beam i RCS liczę parami). Dwóch, BeamCAD i FBeam, nie udało się odnaleźć.

### 3.2. Co z tego wynika

- **Zwyczaj, którego trzymamy się bez dyskusji:** belka poziomo, podpory pod spodem, obciążenia nad belką, przekrój z opisanymi prętami, wynik w procentach ze stanem.
- **Podział:** programy biurkowe każą otwierać okna i raporty. Aplikacje webowe liczą na żywo, ale nie pokazują zbrojenia w 3D ani naprężeń. Strzemię służy do badania belki, więc bierzemy żywe liczenie z aplikacji webowych, a głębię przekroju z IDEA RCS i Response-2000.
- **Unikalne i warte przejęcia:** dziewięć małych wykresów w Response-2000. Uczą, bo wszystko dotyczy jednego stanu obciążenia. Bierzemy zasadę, nie liczbę: przekrój, ε i σ ze wspólną osią wysokości.
- **Moment rysujemy po stronie rozciąganej.** Tak robi Specbud (przęsło w dół, podpora w górę, 05:30). Calcs.com rysuje dodatni moment w górę. SkyCiv domyślnie rysuje w dół i ma przycisk odwrócenia. Nie dajemy przełącznika.

## 4. Filmy

Obejrzałem 18 filmów jako klatki co 5–86 sekund, bez dźwięku. Napisy udało się pobrać do czterech: Specbud, Tedds RC beam, IDEA Beam i IDEA RCS. Pozostałe opisuję wyłącznie z obrazu.

### 4.1. Programy

| Film | Co widać i kiedy |
|---|---|
| [Specbud, Belka Żelbetowa EN](https://www.youtube.com/watch?v=318k1gLt_YY) (8:42) | **01:06** przęsła w tabeli pod rysunkiem belki. **05:08** lista warunków z % (np. zginanie 84,5%, ścinanie 99,4%), obok przekrój i wzór M<sub>Ed</sub> < M<sub>Rd</sub>. **05:30** zielony kursor przez belkę i obwiednię, dymek z x, M<sub>Ed</sub> i M<sub>Rd</sub>. **05:52** zbrojenie 3D w kolorach funkcji, beton jako sam obrys, legenda. **06:14** kolory według pracy odcinka: zakotwienie, zakład, część nośna |
| [Konstruktor, Belka żelbetowa EC2](https://www.youtube.com/watch?v=W6tomAV1SaI) (3:25) | **00:20** okno „Czy dodać kolejne przęsło?”. **00:30–02:00** okno z zakładkami zasłania górę ekranu, belka jest pod nim. **02:40** szkic prętów w osobnym raporcie. **03:10** wykres ugięcia dopiero w raporcie |
| [IDEA StatiCa Beam](https://www.youtube.com/watch?v=AAzs0nDLPEM) (2:03) | **00:16** kreator typu belki. **01:04** wykres momentów nad tabelą. **01:28** przekrój teowy, obok ε i σ na wspólnej wysokości, naprężenia prętów jako osobne grube słupki, po prawej lista warunków |
| [Belka w IDEA StatiCa](https://www.youtube.com/watch?v=U2ibZXME6yg) (10:16) | **00:28** kreator: stałe i zmienne w kN/m. **05:36** okno zbrojenia z rysunkiem oznaczeń. **08:24** strefy belki czerwone i zielone, 134,6%, a decyduje warunek konstrukcyjny. **09:20** pasek postępu ugięć. **09:48** po poprawce maksimum 89,3% |
| [IDEA StatiCa RCS](https://www.youtube.com/watch?v=JwrJf0X-DBU) (1:53) | **00:56** siły w tabeli i strzałki na bryle przekroju. **01:20** wykresy ε i σ. **01:28** tabela σ, granica, %, OK |
| [Tekla Tedds, belka](https://www.youtube.com/watch?v=22QvU1FvL9E) (3:34) | **00:48** dane po lewej, przekrój i tabela wymagane / przyjęte / wykorzystanie po prawej, w jednym oknie. **01:00** przekroczenie 1,073 z czerwoną ikoną. **02:24** mniejsze pręty dolne, od razu 1,582 |
| [Tekla Tedds, skręcanie](https://www.youtube.com/watch?v=TgQ6q9sA2fI) (1:43) | **00:24** zastępczy przekrój cienkościenny z opisaną grubością ścianki. **00:48** interakcja T+V 1,048 i komunikat „concrete section is not adequate” |
| [SkyCiv RC Design 2025](https://www.youtube.com/watch?v=kgBXOyKYvyo) (5:35) | **00:28** okno po obliczeniu statyki. **02:06** podłużny widok zbrojenia z suwakiem „2700 mm (54%)” i przekrojem w tym miejscu. **03:58** legenda Fail, Warning, Pass. **04:12** tabela wskaźników |
| [SkyCiv Beam 2024](https://www.youtube.com/watch?v=K-hJlWupa3k) (12:19) | **00:32** ustawienia: Enable Drag, Snap to Grid, siatka 0,05 ft, 3 miejsca po przecinku. **05:20** trzy siły z jednego powtórzenia. **07:28** klik w liście otwiera edycję. **10:08** wyniki w innym układzie niż model |
| [ClearCalcs, przykład](https://www.youtube.com/watch?v=ERJPo6hASFc) (4:14) | **00:56** dane po lewej, wyniki z zielonymi % po prawej. **01:38** po przewinięciu w dół pasek Moment 14%, Shear 21%, Deflect 4% i 19%, Governing 21% nadal jest u góry |
| [Autodesk Robot, belka](https://www.youtube.com/watch?v=lLj-eMvQf4k) (27:18) | **06:48** okno „Calculation errors” zasłania belkę, moment podany jako 277.43654 kN·m. **07:56** dymek na wykresie ugięć. **15:52** wiersz tabeli podświetla pręt w 3D. **21:32** półprzezroczysty beton, pręty i przekrój obok siebie |
| [SCIA Engineer](https://www.youtube.com/watch?v=zncH4beKJhA) (19:55) | **12:30** mapa barwna z pionową legendą. **14:10** okno postępu obliczeń. **16:40** wykorzystanie jako wykres wzdłuż belek |
| [RSECTION w RFEM](https://www.youtube.com/watch?v=XCl__tih4h4) (0:53) | **00:40** półprzezroczysta belka 3D i legenda. **00:45** naprężenia w prętach i betonie jako słupki w 3D, minimum i maksimum w rogu |
| [Response-2000](https://www.youtube.com/watch?v=Vd8tIIXFdc0) (11:00) | **03:30** dziewięć wykresów jednego stanu. **05:00** rysy ukośne z szerokościami w mm i błąd: nieczytelna liczba na ponad 20 cyfr zasłania siły. **08:00** odkształcona belka z rysami i napisem „Mag. 25x” |
| [VecTor2, belka wysoka](https://www.youtube.com/watch?v=4I0Yg9kQh6I) (34:29) | **01:26–22:56** przygotowanie modelu. **24:22** obliczenia w konsoli. **28:40** rysy, grubsze tam, gdzie szersze. **31:32** pole f<sub>2</sub> z 20-stopniową tęczową legendą, w której trudno odczytać wartość |
| [ABC Płyta, belki](https://www.youtube.com/watch?v=M_HPKcVrx8A) (4:53, obejrzane do 02:34) | **01:38** siatka 3D ugięć. **01:52** mapa w jednym odcieniu. **02:06** kliknięcie przypina etykietę z wartością |

![Specbud: wspólny kursor](../.tmp/narzedzia/zrzuty/klatki/318k1gLt_YY_0530.jpg)

![IDEA StatiCa: przekrój, odkształcenia i naprężenia](../.tmp/narzedzia/zrzuty/klatki/AAzs0nDLPEM_0128.jpg)

![Response-2000: rysy i skala przemieszczeń](../.tmp/narzedzia/zrzuty/klatki/Vd8tIIXFdc0_0800.jpg)

### 4.2. Laboratorium

Oba filmy pokazują podobną belkę 63 × 130 mm, długości 2500 mm, z siłami w odległości 600, 800 i 600 mm (plansze 00:16–00:30).

| Film | Co widać | Wniosek dla Strzemienia |
|---|---|---|
| [Ścinanie bez strzemion](https://www.youtube.com/watch?v=GHMCG4fUUpM) (1:38) | **00:40** belka prawie bez widocznych zmian. **00:48** jest już zniszczona przy lewej podporze. **01:04** oderwany fragment i rysa biegnąca wzdłuż zbrojenia. **01:20** wykres to prosta, która nagle się kończy | Zniszczenie przez ścinanie opisujemy słowem **„nagłe”**. Rysę rysujemy ukośnie między podporą a siłą |
| [Belka przezbrojona, zginanie](https://www.youtube.com/watch?v=3xw9_33uNJA) (2:02) | **00:50** wyraźne ugięcie. **01:10** beton kruszy się u góry w środku, pręty nie pękają. **01:40** wykres łagodnie się zagina, potem opada | Osobny komunikat „najpierw kruszy się beton” i podświetlenie strefy ściskanej |

Nie obejrzałem [belki słabo zbrojonej](https://www.youtube.com/watch?v=0NCKo_CTiVw) z tej samej serii: trzy próby pobrania skończyły się błędem 403.

## 5. Próby w przeglądarce

Lokalny Chromium bez okna, bez logowania i zakładania kont.

| Co otworzyłem | Wynik |
|---|---|
| SkyCiv Free Beam, 1440 × 900 | Start to pusta biała plansza. „Solve” bez belki daje okno „No Beam Found”. Belka 6 m z siłą 20 kN w x = 2 m daje reakcje 13.333 i 6.667 kN |
| SkyCiv, 390 px | Najpierw pusta plansza, pod nią osiem przycisków. Strona ma 1384 px wysokości |
| Calcs.com, 1440 px | Zmiana długości z 2000 na 6000 mm sama przesunęła podporę i koniec obciążenia. Dane są w mm, a oś wykresu w m |
| Calcs.com, 390 px | Wyniki i wykresy są przed danymi. Strona ma 2657 px, więc przy edycji nie widać skutku |
| uPlot, [wspólny kursor](https://leeoniya.github.io/uPlot/demos/sync-cursor.html) | Kursor na jednym wykresie pojawia się na drugim, linia 1 px przerywana |
| three.js, [cięcie bryły](https://threejs.org/examples/webgl_clipping_stencil.html) | Płaszczyzna tnie bryłę, a powierzchnia cięcia ma własny kolor |

Otworzyłem też strony produktów Specbud, Konstruktor, RM-Win, IDEA StatiCa, Dlubal, FRILO, SCIA, Tedds, Calcpad, StruCalc i inne.

![SkyCiv: w trakcie przeciągania pole nadal pokazuje 2](../.tmp/narzedzia/zrzuty/zywe/sky4_drag.png)

![Calcs.com i SkyCiv na telefonie](../.tmp/narzedzia/zrzuty/zywe/tel_oba.png)

## 6. Wzorce spoza branży

| Wzorzec | Źródło | Jak go przenosimy |
|---|---|---|
| Przeciąganie etykiety pola zmienia liczbę | [Figma](https://help.figma.com/hc/en-us/articles/360039956914-Adjust-alignment-rotation-position-and-dimensions) `[sprawdzone]` | Tak samo dla wymiarów i sił |
| Strzałki: mały krok 1, z Shift duży krok 10 | Figma, ta sama strona `[sprawdzone]` | Stosunek 1 : 10 dla każdej wielkości |
| Najbliższy punkt liczony głównie w x, zasięg 40 px, kliknięcie blokuje odczyt | [Observable Plot](https://observablehq.com/plot/interactions/pointer) `[sprawdzone]` | Kursor śledzi x na całej wysokości, klik przypina |
| Płaszczyzna cięcia z uchwytem do przesuwania | [Onshape](https://cad.onshape.com/help/Content/View/section_view.htm), [opis działania](https://www.onshape.com/en/resource-center/tech-tips/behind-the-scenes-of-3d-section-view) `[sprawdzone]` | Jedna płaszczyzna, zawsze prostopadła do osi belki. Bez obrotu |
| Suwak: strzałki o krok, Home i End na krańce, wartość z jednostką w `aria-valuetext` | [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/patterns/slider/) `[sprawdzone]` | Położenie i wartość siły to dwa osobne suwaki |
| Mapa barw o równomiernej jasności; rozbieżna, gdy ważne jest zero | [Matplotlib](https://matplotlib.org/stable/users/explain/colors/colormaps.html) `[sprawdzone]` | Beton: jeden odcień. Stal: dwa odcienie wokół zera. Bez tęczy |

W Linear nie znalazłem na otwartej stronie dokumentacji nic, co zmienia projekt, więc nie powołuję się na niego.

## 7. REKOMENDACJA

Wszystko w tej części to `[decyzja]`, chyba że zaznaczono inaczej.

### 7.1. Układ 1440 px

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Strzemię   Belka B-1        Cofnij Ponów       SGN | SGU       Udostępnij   Raport        48 │
├──────────────┬──────────┬──────────┬──────────┬──────────┬──────────┬──────────┬─────────────┤
│ Spełnione    │ Zginanie │ Ścinanie │ Skręcanie│ V + T    │ Naprężen.│ Rysy     │ Ugięcie  56 │
│ decyduje: M  │ 81%      │ 65%      │ –        │ –        │ 58%      │ 74%      │ 62%         │
├──────────────┴─────┬────┴──────────┴──────────┴──────────┴──────────┴─────┬────┴─────────────┤
│ DANE           280 │ SCHEMAT I ZBROJENIE                          820×184 │ PRZEKRÓJ     340 │
│                    │        P 60 kN                                       │ x = 2,20 m       │
│ ▾ Belka            │  q ↓↓↓↓↓▼↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓↓                        │ ┌─────┐  ε    σ  │
│   L      6,00 m    │  ┌┬┬┬┬┬┬┬╎┬┬┬┬┬┬┬┬┬┬┬┬┬┬┬┬┬┬┐                        │ │○   ○│ \    ▉   │
│   Podpory          │  └┴┴┴┴┴┴┴╎┴┴┴┴┴┴┴┴┴┴┴┴┴┴┴┴┴┴┘                        │ │     │  \   ▌   │
│ ▾ Przekrój         │  △       ╎                  ○                        │ │     │   \      │
│   b 300   h 500    ├──────────╎───────────────────────────────────────────┤ │●●●●●│    \  ▶  │
│ ▾ Materiały        │ Wykresy ╎ 3D ╎ Obliczenia ╎ Szybki algorytm       36 │ └─────┘          │
│   C30/37  B500SP   ├──────────╎───────────────────────────────────────────┤ M_Ed    180,5    │
│ ▾ Zbrojenie        │ V  kN    ╎   ── V_Ed   ╌╌ V_Rd                   128 │ M_Rd    223,7    │
│   dół     4⌀20     │──────────╎───────────────────────────────────────────│ V_Ed      0,0    │
│   góra    2⌀12     │ M  kNm   ╎   ── M_Ed   ╌╌ M_Rd                   176 │                  │
│   strzem. ⌀8/200   │──────────╎───────────────────────────────────────────│ PRĘTY            │
│ ▾ Obciążenia       │ w  mm    ╎   ── w      ╌╌ granica                112 │ nr  ⌀   σ   %f_yd│
│   q  25,0 kN/m     │──────────╎───────────────────────────────────────────│ 1   20  …   …    │
│   P  60,0 kN       │ T = 0, brak skręcania                             28 │ 2   20  …   …    │
│   + Dodaj          │ 0    1   ╎2     3     4     5     6 m             24 │ 3   20  …   …    │
└────────────────────┴──────────┴───────────────────────────────────────────┴──────────────────┘
           kursor x ────────────┘  jedna linia od schematu do osi
```

Liczby przy naprężeniach, rysach i ugięciu na szkicu są przykładowe, nie policzone.

Zakładka „3D” zastępuje tylko obszar wykresów. Schemat, kursor i przekrój zostają, więc siłę można przesuwać także wtedy, gdy ogląda się bryłę.

### 7.2. Laptop 1280 px

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ Strzemię   Belka B-1     Cofnij Ponów    SGN | SGU    Raport            48│
├───────────────────────────────────────────────────────────────────────────┤
│ Spełnione │ M 81% │ V 65% │ T – │ V+T – │ σ 58% │ Rysy 74% │ Ugięcie 62%48│
├───────────────┬──────────────────────────────────────────┬────────────────┤
│ DANE      240 │ SCHEMAT I ZBROJENIE              740×152 │ PRZEKRÓJ   300 │
│ zwijane       ├──────────────────────────────────────────┤ rysunek, ε, σ  │
│ grupy         │ Wykresy | 3D | Obliczenia | Szybki    32 │ siły w x       │
│               ├──────────────────────────────────────────┤ pręty          │
│               │ V                                     96 │                │
│               │ M                                    136 │                │
│               │ w                                     88 │                │
│               │ T = 0                              24+22 │                │
└───────────────┴──────────────────────────────────────────┴────────────────┘
```

Szerokości paneli zależą od szerokości okna, a wysokości wykresów od wysokości okna. Zestaw „wysoki” działa od 860 px, „niski” poniżej, także na monitorze 1440 px. Panele nie mają ruchomych krawędzi.

### 7.3. Telefon 390 px

```text
┌──────────────────────────────┐
│ Belka B-1     SGN|SGU    ⋯ 48│ ← przyklejone
│ M 81%  V 65%  Rysy 74%  … 44 │ ← przyklejone, przewijane w bok
│      ▼ 60 kN                 │
│ ┌┬┬┬┬┬╎┬┬┬┬┬┬┬┬┬┬┐       132 │ ← przyklejone, przeciąganie
│ △     ╎          ○           │
├──────────────────────────────┤
│ wybrany widok            564 │
│ V, M, T, w                   │
│ jeden pod drugim             │
├──────────────────────────────┤
│ Wykresy  Przekrój  3D  Dane56│
└──────────────────────────────┘
```

Schemat i pasek wykorzystania nie znikają podczas edycji. To poprawia słabość, którą widać w SkyCiv i Calcs.com. „Obliczenia” i „Szybki algorytm” są w menu `⋯`. Między 768 a 1279 px dane są w wysuwanym panelu 280 px, a przekrój schodzi pod wykresy. Poniżej 768 px działa układ telefonu.

### 7.4. Widoki

1. **Wykresy** (domyślny): V, M, T, w z liniami nośności lub granicy.
2. **3D**: zbrojenie, cięcie w kursorze, mapa naprężeń, rysy, ugięcie.
3. **Obliczenia**: każdy warunek jako wzór, podstawienie, wynik i punkt normy.
4. **Szybki algorytm**: wynik uproszczony obok pełnego, różnica w % i czas obu obliczeń. To druga część pracy dyplomowej.

Przekrój nie jest osobnym widokiem na komputerze, bo ma być widoczny zawsze.

### 7.5. Jedna decyzja na każde pytanie

| Pytanie | Decyzja |
|---|---|
| Co widać po otwarciu? | Gotową belkę: L = 6,00 m, 300 × 500, C30/37, B500SP, dół 4⌀20, góra 2⌀12, strzemiona ⌀8 co 200, q = 25 kN/m, P = 60 kN w x = 2,00 m |
| Czy jest przycisk „Oblicz”? | Nie |
| Gdzie stoi kursor na starcie? | W przekroju o największym wykorzystaniu |
| Po której stronie rysować M? | Po stronie rozciąganej |
| Jak pokazać nośność na wykresie? | Linia przerywana, a obszar przekroczenia wypełniony na czerwono |
| Jak pokazać wykorzystanie? | Procent, słowo i kolor razem. Nigdy sam kolor |
| Co, gdy warunek nie jest spełniony? | Kafelek na czerwono i klik, który przenosi kursor w to miejsce. Bez okna z błędem |
| Skąd biorą się strefy zbrojenia? | Z tabeli stref w panelu danych; na schemacie można przesuwać ich granice |
| Czy 3D ma własną oś cięcia? | Nie, używa kursora x |
| Motyw? | Jasny. Ciemny odkładamy |

Przykład startowy policzyłem ręcznie dla wartości obliczeniowych, bez ciężaru własnego: M<sub>Ed</sub> = 180,5 kNm w x = 2,20 m, M<sub>Rd</sub> = 223,7 kNm (81%), V<sub>Ed</sub> = 115,0 kN przy podporze, V<sub>Rd,s</sub> = 177,8 kN dla cot θ = 2 (65%). Założyłem d = 452 mm, γ<sub>C</sub> = 1,4, γ<sub>S</sub> = 1,15, α<sub>cc</sub> = 1,0 `[z pamięci]`. Silnik obliczeń ma potwierdzić te liczby według raportu o nośności.

### 7.6. Interakcje

Krok „mały” to strzałka, „duży” to Shift + strzałka, „dokładny” to Alt + strzałka.

| Element | Najechanie | Kliknięcie | Przeciągnięcie | Klawiatura |
|---|---|---|---|---|
| Siła, położenie | Kursor `grab`, uchwyt grubszy | Zaznacza, otwiera wiersz w danych | W poziomie. Etykieta pokazuje x oraz odległości do obu podpór. Wszystko liczy się na żywo | ←/→ 50 mm, duży 500, dokładny 10; Home/End na końce |
| Siła, wartość | Kursor `ns-resize` na etykiecie | Pole do wpisania liczby | W pionie na etykiecie | ↑/↓ 1 kN, duży 10, dokładny 0,1 |
| Obciążenie rozłożone | Podświetla zakres | Zaznacza | Środek przesuwa całość, krawędź zmienia zakres, etykieta wartość | Jak siła; każda krawędź to osobny punkt fokusu |
| Podpora | `grab` | Wybór: przegub, przesuwna, utwierdzenie | W poziomie, nie mija sąsiedniej podpory | ←/→ jak siła |
| Pusty fragment schematu | Znak „+” i wartość x | Dodaje siłę 10 kN w tym miejscu | – | N dodaje siłę w kursorze |
| Wykresy | Kursor x we wszystkich widokach i wartości na liniach | Przypina kursor, drugi klik odpina | Przesuwa przypięty kursor | ←/→ 50 mm, duży 500; M skacze do maksimum; Esc odpina |
| Kafelek wykorzystania | Podświetla właściwy wykres | Kursor skacze do najgorszego przekroju | – | Enter jak klik |
| Pręt w przekroju, tabeli lub 3D | Podświetla ten sam pręt we wszystkich trzech | Zaznacza, pokazuje σ, ε i % f<sub>yd</sub> | – | ↑/↓ następny pręt |
| Płaszczyzna cięcia 3D | Obrys zmienia kolor | – | Wzdłuż belki, przesuwa wspólny kursor | ←/→ jak wykres |
| Scena 3D | – | Klik w tło usuwa zaznaczenie | Obrót; prawy przycisk przesuwa; kółko przybliża | 1 z boku, 2 z przodu, 3 z góry, 0 widok startowy |
| Pole liczbowe | `ew-resize` na etykiecie | Zaznacza całą wartość | Etykieta w poziomie zmienia wartość | ↑/↓ mały, duży, dokładny; Enter zatwierdza; Esc przywraca |
| Cały ekran | – | – | – | Cmd/Ctrl+Z cofa, z Shift ponawia; Delete usuwa zaznaczone |

Zasady wspólne:

- **Przyciąganie:** siatka 50 mm. Podpory, środek przęsła i inne siły przyciągają z 8 px. Alt wyłącza przyciąganie.
- **Jedno przeciągnięcie to jeden krok cofania.** Esc w trakcie przywraca stan sprzed ruchu.
- **Zmiana długości** zachowuje podporę końcową i obciążenia sięgające końca, tak jak zrobił to Calcs.com. Siły poza belką zatrzymują się na jej końcu i dostają ostrzeżenie.
- **Dotyk:** pole chwytania 44 px, siatka 100 mm. Długie przytrzymanie nie jest potrzebne do niczego.
- **Czytnik ekranu:** położenie i wartość to osobne elementy `role="slider"`, np. „Siła P1, położenie 2,00 metra”. Zmiany wykorzystania ogłaszamy dopiero po zakończeniu ruchu.

### 7.7. Dokładne wartości

**Wymiary (px)**

| Element | Wysoki (≥ 860) | Niski (< 860) |
|---|---|---|
| Górny pasek / pasek wykorzystania | 48 / 56 | 48 / 48 |
| Schemat | 184 | 152 |
| Zakładki | 36 | 32 |
| Nagłówek każdego wykresu | 20 | 18 |
| V / M / w, gdy T = 0 | 128 / 176 / 112, wiersz T 28 | 96 / 136 / 88, wiersz T 24 |
| V / M / T / w, gdy T ≠ 0 | 112 / 152 / 88 / 88 | 84 / 112 / 72 / 72 |
| Oś x | 24 | 22 |

| Element | 1440 | 1280 | 390 |
|---|---|---|---|
| Panel danych / środek / przekrój | 280 / 820 / 340 | 240 / 740 / 300 | jedna kolumna 358 |
| Odstęp osi z lewej / z prawej | 56 / 16 | 56 / 16 | 40 / 8 |
| Długość osi x | 748 | 668 | 310 |
| Przekrój / ε / σ, odstępy 8 | 150 / 66 / 76 | 132 / 56 / 64 | 150 / 66 / 76 |

Zestawy wysokości mieszczą się bez przewijania przy oknie 1440 × 900 i 1280 × 720; sprawdza to `.tmp/narzedzia/skrypty/sprawdz_wartosci.py`. Powyżej 1440 px rośnie tylko środek, do 1200 px.

- Skala: `px = 56 + x / L · szerokość osi`. Ta sama funkcja dla schematu, wykresów i kursora.
- Belka na schemacie jest w skali, jeśli ma od 32 do 64 px wysokości (do 52 px w niskim). Poza tym zakresem ograniczamy ją i piszemy „wysokość nie w skali”.
- Strzałka siły: 28–60 px (do 44 px w niskim), długość proporcjonalna do największej siły. Pole chwytania 24 px.
- Linie: E<sub>d</sub> 2 px, R<sub>d</sub> 1,5 px przerywana 6-4, kursor 1 px, oś zerowa 1 px.
- Pismo: 13 px w panelach, 12 px na osiach, 20 px w procentach. Cyfry o stałej szerokości.

**Kolory** (kontrast do białego w nawiasie)

| Znaczenie | Kolor |
|---|---|
| Linia E<sub>d</sub> i tekst | `#1F2937` (14,68) |
| Linia R<sub>d</sub> | `#5B6472` (5,98) |
| Spełnione / na granicy / przekroczone | `#1B7F3B` (5,07) / `#8A5A00` (5,93) / `#C81E1E` (5,74) |
| Ściskanie / rozciąganie | `#2166AC` (5,90) / `#C2570C` (4,50) |

Czerwony oznacza wyłącznie przekroczenie. Dlatego rozciąganie jest pomarańczowe, a wykresy V i M nie dostają własnych kolorów.

**Progi wykorzystania:** do 90% „Spełnione”, powyżej 90 do 100% „Na granicy”, powyżej 100% „Przekroczone”. O stanie decyduje wartość niezaokrąglona. Między 99,5 a 100,5% pokazujemy jedno miejsce po przecinku, żeby 100,3% nie wyglądało jak 100%.

**Jednostki i zaokrąglenia**

| Wielkość | Jednostka | Miejsca po przecinku | Przykład |
|---|---|---|---|
| Położenie, długość belki | m | 2 | 2,20 m |
| Przekrój, otulina, średnica, rozstaw | mm | 0 | 300 mm |
| Siły / obciążenie rozłożone | kN / kN/m | 1 | 115,0 kN |
| Momenty M i T | kNm | 1 | 180,5 kNm |
| σ betonu / σ stali | MPa | 1 / 0 | 14,2 MPa / 351 MPa |
| ε | ‰ | 2 | −1,35‰ |
| Pole zbrojenia | cm² | 2 | 12,57 cm² |
| Ugięcie / szerokość rysy | mm | 1 / 2 | 12,4 mm / 0,21 mm |
| Wykorzystanie | % | 0 | 81% |

Przecinek dziesiętny, wąska spacja co trzy cyfry, prawdziwy znak minus. Pole przyjmuje przecinek i kropkę. Obliczenia używają pełnej dokładności, zaokrąglamy tylko tekst. Wartość nieskończona lub błędna to „–” z powodem, nigdy surowa liczba. Błąd z Response-2000 pokazuje, po co ta zasada.

**Szybkość (cele do zmierzenia, nie wyniki):** wykresy, przekrój i procenty w jednej klatce, do 16 ms. Kolory 3D do 50 ms. Podczas przeciągania nie ma animacji wartości.

### 7.8. Widok 3D

- **Beton:** krycie 18%, krawędzie 1 px. Suwak od 0 do 100%.
- **Zbrojenie:** pełne walce w prawdziwej średnicy, strzemiona z zagięciami. Domyślnie kolor naprężenia. Drugi tryb to kolor funkcji: dół, góra, strzemiona.
- **Cięcie:** domyślnie włączone w kursorze x. Usuwa część po prawej stronie. Powierzchnia cięcia jest wypełniona mapą naprężeń betonu, a pręty widać na niej jako koła.
- **Mapa betonu:** od jasnoszarego dla 0 do niebieskiego dla f<sub>cd</sub>. Beton zarysowany jest szary, bo nie przenosi rozciągania.
- **Mapa stali:** niebieski −f<sub>yd</sub>, jasnoszary 0, pomarańczowy +f<sub>yd</sub>. Pręt uplastyczniony dostaje czerwony obrys.
- **Legenda:** dwa pionowe paski 12 × 160 px w prawym dolnym rogu, jeden dla betonu i jeden dla stali. Mają 5 podpisów, jednostkę i słowa „ściskanie” i „rozciąganie”. Znacznik pokazuje wartość pod wskaźnikiem. Zakres jest stały dla materiału, więc kolor znaczy to samo po zmianie obciążenia.
- **Rysy:** czarne linie o grubości zależnej od w<sub>k</sub>. Pionowe w strefie zginania, ukośne przy ścinaniu. Podpis: „położenie rys schematyczne”.
- **Ugięcie:** powiększone tak, by największe miało 8% długości belki na ekranie. Obok zawsze stoi mnożnik, np. „ugięcie ×50”.
- **Skutek przekroczenia:** krótki opis postaci zniszczenia, np. „Ścinanie: zniszczenie nagłe, rysa ukośna przy lewej podporze”.
- **Bez WebGL:** komunikat „Ta przeglądarka nie wyświetla 3D” i zwykły widok z boku. Reszta działa.

### 7.9. Funkcje

**Konieczne**

1. Wspólna oś x i jeden kursor.
2. Przeciąganie sił, obciążeń i podpór z wynikami na żywo.
3. Linie nośności na wykresach V, M i T.
4. Pasek siedmiu warunków z procentem i skokiem do najgorszego miejsca.
5. Przekrój z ε, σ i tabelą prętów w kursorze.
6. 3D ze zbrojeniem, cięciem, mapą naprężeń i legendą.
7. Obliczenia krok po kroku z punktem normy.
8. Gotowa belka na starcie, cofanie i ponawianie.
9. Pełna obsługa klawiaturą i na telefonie.
10. Szybki algorytm obok pełnego wyniku.

**Dobre, po koniecznych**

1. Rysy i postać zniszczenia w 3D.
2. Link z zapisanym stanem belki w adresie.
3. Raport do druku z tych samych danych co ekran.
4. Zamrożenie wyniku jako szarej linii, żeby porównać „przed” i „po”.
5. Suwak mnożnika obciążenia od 0 do zniszczenia, który pokazuje kolejność: rysa, uplastycznienie, zniszczenie.
6. Gotowe przykłady: ścinanie bez strzemion, belka przezbrojona, wspornik.

**Odrzucone**

| Funkcja | Powód |
|---|---|
| Przycisk „Oblicz” | Zrywa związek między ruchem a skutkiem |
| Kreator krok po kroku | Gotowa belka uczy szybciej niż puste kroki |
| Ruchome okna i okna z błędami | W Konstruktorze i Robocie zasłaniają belkę |
| Regulowane szerokości paneli | Dają kolejne ustawienie, a stałe wymiary mieszczą się na obu ekranach |
| Tęczowa mapa barw | Jasność nie rośnie równo, wartość trudno odczytać |
| Kilka płaszczyzn cięcia i ich obrót | Belka potrzebuje jednego przekroju prostopadłego |
| Rysunek wykonawczy DXF i zestawienie stali | Specbud robi to dobrze, a Strzemię służy do badania belki |
| Ramy, płyty i siatka MES | Inny produkt |
| Przełącznik znaku momentu i układu jednostek | Jedna polska konwencja wystarcza |
| Automatyczny dobór zbrojenia | Ukrywa zależność, którą użytkownik ma zobaczyć |

### 7.10. Co rozstrzygnie dopiero prototyp

Czy przeciąganie siły 50 mm przy 6,2 px na krok jest wystarczająco pewne na gładziku. Jeśli nie, zwiększamy siatkę do 100 mm na każdym urządzeniu. Reszta jest gotowa do budowy.

## 8. Czego nie sprawdziłem

- **Programy biurkowe** znam z filmów i zrzutów producentów. Żadnego nie uruchomiłem.
- **Dźwięk filmów** nie był słuchany. Napisy do 14 z 18 filmów są niedostępne: YouTube zwracał 429 albo plik nie powstał.
- **Ceny** Tedds, Robot, SCIA, FRILO, RFEM, RM-Win, VecTor2, ABC i SkyCiv: nie znaleziono wiarygodnej kwoty u producenta.
- **ABC Płyta i ABC Obiekt 3D:** `pro-soft.com.pl` należy do innej działalności (systemy fiskalne), a właściwej strony nie znalazłem. Obiektu 3D nie widziałem wcale.
- **BeamCAD i FBeam:** nie znaleziono. Sprawdziłem po jednej domenie i jednym wyszukiwaniu, więc nie wykluczam, że istnieją.
- **Opóźnienie 266 ms** w Calcs.com to jeden pomiar na jednym komputerze i łączu.
- **Kolory** sprawdziłem pod kątem kontrastu, ale nie w symulacji zaburzeń widzenia barw.
