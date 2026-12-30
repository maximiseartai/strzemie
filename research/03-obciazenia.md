# 03. Obciążenia belek żelbetowych: rodzaje, wartości, kombinacje, wzory testowe

Stan na 30.12.2026. Oznaczenia: `[sprawdzone]` znaczy, że otworzyłem źródło, `[z pamięci]` że nie. Liczby bez źródła przy przykładach to moje obliczenia lub założenia, tak opisane w JSON.

Dane maszynowe:
- `research/dane/obciazenia.json`: kategorie, qk, Qk, ψ, γ, ξ, ciężary, warstwy, śnieg, wiatr, suwnice.
- `research/dane/schematy-wzory.json`: 42 schematy zginania, 7 skręcania, 3 obwiednie, 3 obciążenia ruchome, 5 kombinacji.
- `research/dane/belki-przykladowe.json`: 8 gotowych belek.

## 1. Najważniejsze wnioski dla aplikacji

1. **Jeden typ „rozłożone od x1 do x2, od q1 do q2” zastępuje pięć typów**: równomierne, odcinkowe, trójkątne, trapezowe i liniowo zmienne. Do tego siła skupiona, moment skupiony i moment skręcający (skupiony i rozłożony). To wystarcza na pierwszą wersję.
2. **Kombinacje: 6.10a i 6.10b, miarodajna mniej korzystna.** Tak zaleca polski załącznik. Wzór 6.10 zostawić jako opcję, bo jest prostszy i zawsze po bezpiecznej stronie. W podciągu B1 daje obciążenie o 11% większe (65,7 zamiast 59,4 kN/m).
3. **Wartości qk w Polsce są sporne.** Według ITB polski załącznik przyjął dolne granice przedziałów (stropy mieszkalne 1,5 kN/m²), a w przykładach obliczeniowych spotyka się wartości zalecane (2,0). Domyślnie brać zalecane, pokazać przedział i pozwolić na zmianę. W belce B8 ten wybór przesądza o wyniku: wytężenie 0,99 albo 1,06.
4. **Normy pierwszej generacji są formalnie wycofane, ale nadal stosowane** (punkt 2). Współczynniki trzymać w danych jako „zestaw norm”, nie w kodzie.
5. **Obwiednię liczyć z osobnych przęseł, nie z listy układów.** Suma dodatnich i osobno ujemnych wkładów przęseł daje dokładne ekstremum bez przeglądania 2^n układów. Uproszczone układy z EC2 dla czterech przęseł zaniżają moment podporowy o 1,8% (198,2 zamiast 201,8 kNm).
6. **Solver nie może gęsto dzielić belki.** Mój MES na 2000 elementów miał błąd reakcji około 2·10⁻⁵, a na 200 elementach 2,5·10⁻⁷. Lepiej dać węzły tylko w podporach i miejscach zmiany obciążenia, a przebieg wewnątrz elementu liczyć wzorem.
7. **W punktach skoku są dwie wartości.** V pod siłą skupioną, M pod momentem skupionym i T pod momentem skręcającym mają wartość z lewej i z prawej. Interfejs i raport muszą umieć pokazać obie.
8. **Skręcanie wymaga przełącznika „równowagi / zgodności”.** Od niego zależy, czy pełne sprawdzenie jest obowiązkowe (EC2 6.3.1).

## 2. Które normy obowiązują

| Norma | Wycofana | Zastąpiona przez | Źródło |
|---|---|---|---|
| PN-EN 1990:2004 z NA:2010 | 23.10.2025 | PN-EN 1990:2025-10, wersja polska od 22.06.2026 | [karta PKN](https://sklep.pkn.pl/pn-en-1990-2004p.html), [nowa norma](https://sklep.pkn.pl/normy/pn-en-1990-2025-10p.html) [sprawdzone] |
| PN-EN 1991-1-1:2004 z NA:2010 | 10.09.2026 | PN-EN 1991-1-1:2026-09, tylko po angielsku | [karta PKN](https://sklep.pkn.pl/pn-en-1991-1-1-2004p.html) [sprawdzone] |
| PN-EN 1992-1-1:2008 | 17.05.2024 | PN-EN 1992-1-1:2024-05, tylko po angielsku | [karta PKN](https://sklep.pkn.pl/pn-en-1992-1-1-2008p.html) [sprawdzone] |

- PKN podaje, że pierwszą edycję trzeba wycofać najpóźniej do 31.03.2028, a załączniki krajowe do pierwszej edycji stosuje się tylko z nią ([PKN, Eurokody](https://www.pkn.pl/normalizacja/sektory-normalizacji/budownictwo-i-konstrukcje-budowlane/eurokody)) [sprawdzone]. Komunikat PKN 9/2026 utrzymuje PN-EN 1992-1-1:2008 jako aktualną w ocenie zgodności do tego dnia ([komunikat](https://www.pkn.pl/sites/default/files/sites/default/files/imce/files/komunikaty/Komunikat_nr%209_2026.pdf)) [sprawdzone].
- Nowe warunki techniczne (Dz.U. 2026 poz. 1579) powołują PN-EN 1990, 1991 i 1992 bez daty. Przypis każe wtedy stosować „najnowszą normę opublikowaną w języku polskim”, a Eurokody stosować, gdy stanowią kompletny zestaw ([Dziennik Ustaw](https://dziennikustaw.gov.pl/D2026000157901.pdf), zał. 1 poz. 62) [sprawdzone].
- Jest tu niejasność: najnowszy PN-EN 1990 po polsku to już druga generacja, a najnowsze po polsku PN-EN 1991-1-1 i 1992-1-1 to nadal pierwsza.
- Mój wniosek, nie opinia prawna: kompletny zestaw po polsku tworzy dziś tylko pierwsza generacja, więc projekt słusznie się na niej opiera. Na ekranie i w raporcie z obliczeń trzeba podać, której edycji użyto.

## 3. Rodzaje obciążeń i co robić najpierw

| Rodzaj | Skąd się bierze | Wersja | Uzasadnienie |
|---|---|---|---|
| Ciężar własny | belka | **1** | Zawsze występuje. Liczyć sam z przekroju, z wyłącznikiem. |
| Równomierne | strop jednokierunkowy, ściana | **1** | Najczęstsze obciążenie belki. |
| Odcinkowe, trójkątne, trapezowe | mur nad nadprożem, płyta krzyżowa, zaspa śnieżna | **1** | Ten sam typ danych co równomierne. |
| Siła skupiona | belka drugorzędna, słup na belce, wieszak | **1** | Konieczna, a jej przesuwanie to główny gest w interfejsie. |
| Moment skręcający rozłożony | wspornik płyty balkonu, mimośród ściany | **1** | Bez niego sprawdzenie skręcania nie ma danych wejściowych. |
| Moment skręcający skupiony | belka lub wspornik dochodzący z boku | **1** | Ten sam kod co wyżej. |
| Moment skupiony | mimośrodowe oparcie, wspornik, słup | **1** | Tani w solverze, potrzebny do skoku na wykresie M. |
| Szachownica obciążenia zmiennego | belka ciągła | **1** | Bez niej wynik belki ciągłej jest po niebezpiecznej stronie. |
| Osiadanie podpory | grunt | 1, tryb zaawansowany | Mały koszt w solverze. Istotne tylko w układach statycznie niewyznaczalnych. |
| Ruchoma siła lub para sił | suwnica, pojazd, wózek | 2 | Potrzebuje obwiedni od przesuwu. Wystarczy para sił w stałym rozstawie. |
| Siła podłużna | ściąg, rygiel ramy, skurcz skrępowany | 2 | Zmienia nośność na zginanie i ścinanie, czyli cały silnik przekroju. |
| Różnica temperatury | dach, balkon, elewacja | 2 | Rzadko decyduje. Wynik zależy od zarysowania. |
| Siły poziome suwnicy, zmęczenie | suwnica | poza zakresem | Wymaga zginania ukośnego i osobnych sprawdzeń. |
| Uderzenie, wybuch, pożar | sytuacje wyjątkowe | poza zakresem | Osobne normy. Zostawić miejsce na kombinację 6.11b. |

**Osiadanie i temperatura.** EC2 pozwala pominąć je w stanie granicznym nośności, gdy belka ma dostateczną ciągliwość i zdolność obrotu, ale nie w użytkowalności (EN 1992-1-1 p. 2.3.1.2 i 2.3.1.3) [sprawdzone]. Osiadanie jest oddziaływaniem stałym Gset, temperatura zmiennym. Skala efektu: w belce 2 × 6 m o EI = 100 000 kNm² osiadanie środkowej podpory o 10 mm daje 83 kNm (test CI-05), a obciążenie 20 kN/m daje 90 kNm (test CI-01).

**Skąd się bierze skręcanie:**
- **Wspornik płyty (balkon):** t = g·l·(l/2 + e₀) + G_b·(l + e₀), gdzie l to wysięg płyty, e₀ odległość jej krawędzi od osi belki, G_b ciężar balustrady.
- **Mimośród ściany lub oparcia stropu:** t = q·e.
- **Belka krawędziowa:** moment, który przejmuje z płyty zamocowanej jednostronnie.
- **Koło suwnicy:** T = Q·e, e = 0,25 szerokości główki szyny (EN 1991-3 p. 2.5.2.1(2)) [sprawdzone].

## 4. Wartości charakterystyczne

### 4.1. Obciążenia użytkowe

Zakres i wartość zalecana: EN 1991-1-1 tabl. 6.2, 6.4, 6.8, 6.10 ([tekst](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.1.2002.pdf)), podkreślenia odczytane z obrazu tablic [sprawdzone]. Kolumna PL: [J. Pawlikowski, ITB 2010](https://bibliotekanauki.pl/books/2192913.pdf), tabl. 17 [sprawdzone, źródło wtórne].

| Kategoria | qk zakres | qk zalecane | qk PL wg ITB | Qk zalecane [kN] | Qk PL wg ITB [kN] |
|---|---|---|---|---|---|
| A-stropy | 1,5 do 2,0 | 2,0 | 1,5 | 2,0 | 2,0 |
| A-schody | 2,0 do 4,0 | 2,0 | 2,0 | 2,0 | 2,0 |
| A-balkony | 2,5 do 4,0 | 2,5 | 2,5 | 2,0 | 2,0 |
| B | 2,0 do 3,0 | 3,0 | 2,0 | 4,5 | 1,5 |
| C1 | 2,0 do 3,0 | 3,0 | 2,0 | 4,0 | 3,0 |
| C2 | 3,0 do 4,0 | 4,0 | 3,0 | 4,0 | 2,5 |
| C3 | 3,0 do 5,0 | 5,0 | 3,0 | 4,0 | 4,0 |
| C4 | 4,5 do 5,0 | 5,0 | 4,5 | 7,0 | 3,5 |
| C5 | 5,0 do 7,5 | 5,0 | 5,0 | 4,5 | 3,5 |
| D1 | 4,0 do 5,0 | 4,0 | 4,0 | 4,0 | 3,5 |
| D2 | 4,0 do 5,0 | 5,0 | 4,0 | 7,0 | 3,5 |
| E1 | 7,5 | 7,5 | 7,5 | 7,0 | 7,0 |
| E2 | brak danych | brak danych | brak danych | brak danych | brak danych |
| F | 1,5 do 2,5 | 2,5 | 1,5 | 20,0 | 10,0 |
| G | 5,0 | 5,0 | 5,0 | 90,0 | 40,0 |
| H | 0,0 do 1,0 | 0,4 | nie znaleziono | 1,0 | nie znaleziono |

- **Co wiadomo o załączniku PL.** ITB pisze: „W załączniku krajowym do PN-EN 1991-1-1:2004 przyjęto wartości dolne z podanego przedziału”. Poprawki [Ap1:2010](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=6378) i [Ap2:2011](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=6571) tego nie zmieniają: pierwsza zmienia tylko oznaczenie NB na NA, druga poprawia nazwy [sprawdzone]. Samego załącznika nie otworzyłem, bo jest płatny.
- **Praktyka.** Artykuł w [Inżynierze Budownictwa](https://inzynierbudownictwa.pl/zestawianie-obciazen-zmiennych-wedlug-pn-en-1991-1-1-cz-ii/) liczy biura z 3,0, a domy towarowe z 5,0 kN/m², czyli z wartości zalecanych [sprawdzone].
- **Siła Qk** służy do sprawdzenia lokalnego i nie łączy się jej z qk (p. 6.2.1(3)) [sprawdzone]. W aplikacji to osobny, alternatywny przypadek.
- **Garaż:** Qk jest obciążeniem osi, czyli dwie siły Qk/2 w rozstawie 1,80 m (rys. 6.2) [sprawdzone].
- **Przestawne ściany działowe** dodaje się do qk: 0,5 kN/m² dla ścian do 1,0 kN/m, 0,8 do 2,0 kN/m i 1,2 do 3,0 kN/m (p. 6.3.1.2(8)). Cięższe ściany wprowadza się w ich rzeczywistym położeniu [sprawdzone]. Ściana 120 mm z betonu komórkowego z tynkiem, wysoka na 2,7 m, waży 4,5 kN/m, więc jest już „cięższa”.
- **Redukcja dla dużej powierzchni:** α_A = 5/7·ψ₀ + 10/A ≤ 1,0, dla C i D nie mniej niż 0,6 (wzór 6.1) [sprawdzone]. Dla kategorii A zaczyna działać powyżej 20 m². Podciąg B1 zbiera z 30 m², α_A = 0,83. Opcja domyślnie wyłączona.
- **Dach kategorii H:** nie wymaga się łączenia obciążenia użytkowego ze śniegiem i wiatrem (p. 3.3.2(1) po [AC:2009](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=6110)) [sprawdzone].

### 4.2. Obciążenia stałe

- Żelbet 25 kN/m³: 24 za beton i 1 za zbrojenie. Świeża mieszanka 26 (EN 1991-1-1 tabl. A.1) [sprawdzone].
- Norma europejska nie podaje ciężaru murów, odsyła do deklaracji producenta. Uzupełniłem je z [PN-82/B-02001](https://arch.pg.edu.pl/documents/175777/69365302/Norma%20PN-82-B-02001%20Obciazenia%20budowli%20-%20Obciazenia%20stale.pdf) (wycofana) [sprawdzone].

| Zestaw warstw (dobór mój) | kN/m² |
|---|---|
| Podłoga mieszkalna z tynkiem sufitu | 1,56 |
| Podłoga drewniana na jastrychu z tynkiem sufitu | 1,45 |
| Balkon: płytki, warstwa spadkowa, tynk od spodu | 1,33 |
| Garaż: warstwa spadkowa i nawierzchnia | 0,53 |
| Dach płaski ocieplony, bez balastu | 1,35 |
| Płyta żelbetowa 160 mm | 4,00 |
| Płyta żelbetowa 180 mm | 4,50 |
| Płyta żelbetowa 200 mm | 5,00 |
| Ściana 250 mm z cegły kratówki, dwustronnie tynkowana | 3,94 |
| Ściana działowa 120 mm z cegły kratówki, dwustronnie tynkowana | 2,19 |
| Ściana działowa 120 mm z betonu komórkowego 06, dwustronnie tynkowana | 1,65 |

Strop DZ-3 waży 265 kg/m², Akermana 235 do 312 kg/m² z nadbetonem 30 mm ([Inżynier Budownictwa](https://inzynierbudownictwa.pl/stropy-w-budownictwie-mieszkaniowym/)) [sprawdzone].

### 4.3. Śnieg, wiatr, suwnice

- **Śnieg na gruncie sk [kN/m²], A w metrach n.p.m.:** strefa 1: 0,007A − 1,4, min. 0,70; strefa 2: 0,9; strefa 3: 0,006A − 0,6, min. 1,2; strefa 4: 1,6; strefa 5: 0,93·exp(0,00134A), min. 2,0. Na dachu płaskim s = 0,8·Ce·Ct·sk (J. Żurański, materiał na serwerze Politechniki Rzeszowskiej) [sprawdzone, źródło wtórne].
- **Wiatr:** strefy 1 i 3: 22 m/s i 0,30 kN/m²; strefa 2: 26 m/s i 0,42 kN/m² (do 300 m n.p.m.) [sprawdzone, to samo źródło]. Dla belki stropowej zwykle bez znaczenia. Ważny w ryglach i belkach dachowych, gdzie ssanie może odwrócić znak momentu.
- **W aplikacji** wystarczą pola „śnieg” i „wiatr” w kN/m² z właściwymi ψ. Mapy stref to osobny kalkulator, poza pierwszą wersją.
- **Suwnica:** nacisk koła z karty producenta. φ₁ = 1,1, φ₂ = φ₂,min + β₂·v_h (tabl. 2.4 i 2.5), γ_Q = 1,35, ψ₀ = 1,0, ψ₁ = 0,9, ψ₂ = udział ciężaru własnego suwnicy (EN 1991-3 zał. A) [sprawdzone]. Polskich odstępstw nie znalazłem.
- **Wózki widłowe:** osie 26 do 170 kN w klasach FL1 do FL6, współczynnik dynamiczny 1,4 (opony pneumatyczne) lub 2,0 (pełne) (tabl. 6.5 i 6.6) [sprawdzone].

## 5. Kombinacje

### 5.1. Stan graniczny nośności

- **6.10:** Σγ_G·G + γ_Q·Q₁ + Σγ_Q·ψ₀ᵢ·Qᵢ
- **6.10a:** Σγ_G·G + γ_Q·ψ₀₁·Q₁ + Σγ_Q·ψ₀ᵢ·Qᵢ
- **6.10b:** Σξ·γ_G·G + γ_Q·Q₁ + Σγ_Q·ψ₀ᵢ·Qᵢ
- **6.11b (wyjątkowa):** G + A_d + (ψ₁₁ lub ψ₂₁)·Q₁ + Σψ₂ᵢ·Qᵢ

γ_G = 1,35 niekorzystnie i 1,0 korzystnie, γ_Q = 1,5 lub 0, ξ = 0,85, więc ξ·γ_G ≈ 1,15 ([EN 1990](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1990.2002.pdf) tabl. A1.2(B)) [sprawdzone].

**Wybór polski.** Załącznik krajowy zaleca mniej korzystne z 6.10a i 6.10b. Potwierdzają to trzy źródła wtórne: wykład [Politechniki Lubelskiej](https://wbia.pollub.pl/fcp/8PREgARcJNScXKxEMUA9DBXljWXdFEjNQZ18Qc21Xcgpmc2oRPBIWBHJ-QQQUSg8/_global/public/wbia/files/81/attachment/354402.pdf) (p. 2.7.1), wykład 11 Politechniki Wrocławskiej (slajd 16) i artykuł w [Budownictwie i Architekturze](https://ph.pollub.pl/index.php/bia/article/download/2256/1913) [sprawdzone]. W ich zapisie 6.10a zawiera obciążenia zmienne, więc Polska nie wybrała wariantu „tylko stałe”.

**Kiedy decyduje który wzór.** 6.10a jest miarodajny, gdy 0,2025·G > 1,5·(1 − ψ₀)·Q. G i Q to skutki obciążeń, np. momenty, a nie same obciążenia. Dla ψ₀ = 0,7 znaczy to Q/G < 0,45, czyli typowy strop mieszkalny. W belce ciągłej B5 oba wzory dają prawie to samo (330,1 i 330,4 kNm), więc zawsze trzeba liczyć oba. Dla ψ₀ = 1,0 (magazyn, suwnica) zawsze decyduje 6.10a i jest równy 6.10.

**Dwie reguły, które łatwo pominąć:**
- Jedno źródło ciężaru ma jeden współczynnik γ_G na całej belce, bez różnicowania przęseł (EN 1990 tabl. A1.2(B) uwaga 3; EN 1992-1-1 p. 2.4.3(2)) [sprawdzone].
- Odrywanie podpory w belce przewieszonej sprawdza się zestawem EQU: γ_G = 1,10 i 0,90 (tabl. A1.2(A)) [sprawdzone]. Program powinien ostrzegać o ujemnej reakcji.

### 5.2. Stan graniczny użytkowalności

| Kombinacja | Wzór | Do czego w belce żelbetowej |
|---|---|---|
| charakterystyczna 6.14b | G + Q₁ + Σψ₀ᵢ·Qᵢ | ograniczenie naprężeń w stali i betonie |
| częsta 6.15b | G + ψ₁₁·Q₁ + Σψ₂ᵢ·Qᵢ | skutki odwracalne, rysy w konstrukcjach sprężonych |
| quasi-stała 6.16b | G + Σψ₂ᵢ·Qᵢ | rysy, ugięcie długotrwałe, pełzanie |

Wzory: EN 1990 p. 6.5.3 [sprawdzone]. Ostatnia kolumna: EC2 rozdz. 7 [z pamięci].

### 5.3. Współczynniki ψ (EN 1990 tabl. A1.1) [sprawdzone]

| Oddziaływanie | ψ₀ | ψ₁ | ψ₂ |
|---|---|---|---|
| A mieszkalne, B biura | 0,7 | 0,5 | 0,3 |
| C zgromadzenia, D handel | 0,7 | 0,7 | 0,6 |
| E magazyny | 1,0 | 0,9 | 0,8 |
| F pojazdy do 30 kN | 0,7 | 0,7 | 0,6 |
| G pojazdy 30 do 160 kN | 0,7 | 0,5 | 0,3 |
| H dachy | 0 | 0 | 0 |
| Śnieg do 1000 m n.p.m. | 0,5 | 0,2 | 0 |
| Śnieg powyżej 1000 m n.p.m. | 0,7 | 0,5 | 0,2 |
| Wiatr | 0,6 | 0,2 | 0 |
| Temperatura | 0,6 | 0,5 | 0 |

Polskich zmian w tej tablicy nie znalazłem. ITB i Politechnika Lubelska podają te same liczby.

### 5.4. Szachownica i obwiednia

EC2 p. 5.1.3 zaleca dla budynków dwa rodzaje układów: (a) co drugie przęsło obciążone zmiennym, (b) dwa sąsiednie przęsła obciążone. Na pozostałych jest tylko γ_G·G [sprawdzone]. Polski załącznik przyjmuje to bez zmian ([Ap3:2018-08](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7859), NA.1 i NA.2.10) [sprawdzone].

| Belka (wzór 6.10) | Miejsce | Pełne obciążenie | Obwiednia |
|---|---|---|---|
| 2 × 6,0 m, g = 20, q = 15 kN/m | przęsło | 125,3 kNm | 145,0 kNm |
| 3 × 7,5 m, g = 32, q = 12,5 kN/m | przęsło środkowe | 87,1 kNm | 139,9 kNm |
| 3 × 7,5 m | podpora | −348,5 kNm | −366,0 kNm |
| 4 × 6,0 m, g = 20, q = 15 kN/m | podpora 2 | −190,9 kNm | −201,8 kNm |

**Zasada liczenia:** osobno policzyć G i każde przęsło z Q, a potem w każdym przekroju dodać do γ_G·G tylko wkłady jednego znaku. Obwiednia M nie pochodzi z jednego układu, więc nie wolno z niej różniczkować V. V i T mają własne obwiednie.

## 6. Schematy i wzory zamknięte

Konwencja: x od lewej, obciążenie i ugięcie dodatnie w dół, M dodatni przy rozciąganym dole, V = dM/dx, M₀ dodatni zgodnie z zegarem (skok wykresu +M₀), T analogicznie do V. Dane testowe są w JSON. EI = 100 000 kNm², GIt = 40 000 kNm². Zapis `w@a` oznacza ugięcie w punkcie a, `M@0` moment w x = 0, a RT1 i RT2 to reakcje skręcające.

**Sprawdzenie:** każdą wartość porównałem z dwiema własnymi metodami: MES z elementami Hermite'a i całkowaniem RK4. Największy błąd względny to 2,5·10⁻⁷ dla MES i 1,2·10⁻¹⁰ dla RK4. 21 schematów ma wzory zgodne z [AWC Design Aid No. 6](https://awc.org/wp-content/uploads/2021/12/AWC-DA6-BeamFormulas-0710.pdf) [sprawdzone], resztę wyprowadziłem sam. Każdy schemat zginania ma też M, V i ugięcie w co najmniej 9 punktach.

| ID | Schemat | Wzory (wartość testowa) |
|---|---|---|
| SP-01 | Belka wolnopodparta, obciążenie równomierne na całej długości | R1 = `q*L/2` (60 kN); R2 = `q*L/2` (60 kN); V max = `q*L/2` w x = 0 (60 kN); V min = `-q*L/2` w x = L (-60 kN); M max = `q*L^2/8` w x = L/2 (90 kNm); w max = `5*q*L^4/(384*EI)` w x = L/2 (3,375 mm) |
| SP-02 | Belka wolnopodparta, siła skupiona w środku | R1 = `P/2` (30 kN); R2 = `P/2` (30 kN); M max = `P*L/4` w x = L/2 (90 kNm); w max = `P*L^3/(48*EI)` w x = L/2 (2,7 mm) |
| SP-03 | Belka wolnopodparta, siła skupiona w odległości a (tu a >= b) | R1 = `P*b/L` (20 kN); R2 = `P*a/L` (40 kN); M max = `P*a*b/L` w x = a (80 kNm); w max = `P*b*(L^2-b^2)^(3/2)/(9*sqrt(3)*L*EI)` w x = sqrt((L^2-b^2)/3) (2,322 mm); w@a = `P*a^2*b^2/(3*L*EI)` w x = a (2,133 mm) |
| SP-04 | Belka wolnopodparta, dwie równe siły w odległości a od podpór | R1 = `P` (60 kN); R2 = `P` (60 kN); M max = `P*a` w x = od a do L-a (120 kNm); w max = `P*a*(3*L^2-4*a^2)/(24*EI)` w x = L/2 (4,6 mm); V@srodek = `0` w x = L/2 (0 kN) |
| SP-05 | Belka wolnopodparta, moment skupiony na lewej podporze | R1 = `-M0/L` (-5 kN); R2 = `M0/L` (5 kN); M max = `M0` w x = 0 (30 kNm); w max = `M0*L^2/(9*sqrt(3)*EI)` w x = L*(1-1/sqrt(3)) (0,6928 mm) |
| SP-06 | Belka wolnopodparta, moment skupiony w przęśle w odległości a | R1 = `-M0/L` (-5 kN); R2 = `M0/L` (5 kN); M min = `-M0*a/L` w x = a (lewa strona) (-10 kNm); M max = `M0*b/L` w x = a (prawa strona) (20 kNm); w@a = `M0*a*b*(b-a)/(3*L*EI)` w x = a (0,2667 mm) |
| SP-07 | Belka wolnopodparta, obciążenie równomierne na odcinku od a do a+c | R1 = `q*c*(L-a-c/2)/L` (31,25 kN); R2 = `q*c*(a+c/2)/L` (18,75 kN); M max = `R1*(a+R1/(2*q))` w x = a+R1/q (55,66 kNm) |
| SP-08 | Belka wolnopodparta, obciążenie trójkątne od 0 (lewa) do q (prawa) | R1 = `q*L/6` (20 kN); R2 = `q*L/3` (40 kN); M max = `q*L^2/(9*sqrt(3))` w x = L/sqrt(3) (46,19 kNm); w max = `q*x*(3*x^4-10*L^2*x^2+7*L^4)/(360*L*EI) dla x=xw` w x = xw=L*sqrt(1-sqrt(8/15)) (1,691 mm) |
| SP-09 | Belka wolnopodparta, obciążenie trójkątne symetryczne z maksimum q w środku | R1 = `q*L/4` (30 kN); R2 = `q*L/4` (30 kN); M max = `q*L^2/12` w x = L/2 (60 kNm); w max = `q*L^4/(120*EI)` w x = L/2 (2,16 mm) |
| SP-10 | Belka wolnopodparta, obciążenie trapezowe symetryczne (skosy długości a) | R1 = `q*(L-a)/2` (45 kN); R2 = `q*(L-a)/2` (45 kN); M max = `q*(3*L^2-4*a^2)/24` w x = L/2 (82,5 kNm); w max = `q*(5*L^2-4*a^2)^2/(1920*EI)` w x = L/2 (3,046 mm) |
| SP-11 | Belka wolnopodparta, obciążenie liniowo zmienne od q1 do q2 | R1 = `L*(2*q1+q2)/6` (45 kN); R2 = `L*(q1+2*q2)/6` (60 kN); M max = `R1*x-q1*x^2/2-(q2-q1)*x^3/(6*L) dla x=xm` w x = xm=L*(sqrt((q1^2+q1*q2+q2^2)/3)-q1)/(q2-q1) (79,15 kNm) |
| WS-01 | Wspornik utwierdzony z lewej, siła na końcu | R1 = `P` (40 kN); M min = `-P*L` w x = 0 (-100 kNm); w max = `P*L^3/(3*EI)` w x = L (2,083 mm) |
| WS-02 | Wspornik, siła w odległości a od utwierdzenia | R1 = `P` (40 kN); M min = `-P*a` w x = 0 (-60 kNm); w max = `P*a^2*(3*L-a)/(6*EI)` w x = L (0,9 mm); w@a = `P*a^3/(3*EI)` w x = a (0,45 mm) |
| WS-03 | Wspornik, obciążenie równomierne | R1 = `q*L` (50 kN); M min = `-q*L^2/2` w x = 0 (-62,5 kNm); w max = `q*L^4/(8*EI)` w x = L (0,9766 mm) |
| WS-04 | Wspornik, obciążenie trójkątne z maksimum q przy utwierdzeniu | R1 = `q*L/2` (25 kN); M min = `-q*L^2/6` w x = 0 (-20,83 kNm); w max = `q*L^4/(30*EI)` w x = L (0,2604 mm) |
| WS-05 | Wspornik, obciążenie trójkątne z maksimum q na wolnym końcu | R1 = `q*L/2` (25 kN); M min = `-q*L^2/3` w x = 0 (-41,67 kNm); w max = `11*q*L^4/(120*EI)` w x = L (0,7161 mm) |
| WS-06 | Wspornik, moment skupiony na wolnym końcu | R1 = `0` (0 kN); M min = `-M0` w x = od 0 do L (-30 kNm); w max = `M0*L^2/(2*EI)` w x = L (0,9375 mm) |
| UU-01 | Belka obustronnie utwierdzona, obciążenie równomierne | R1 = `q*L/2` (60 kN); R2 = `q*L/2` (60 kN); M min = `-q*L^2/12` w x = 0 i L (-60 kNm); M max = `q*L^2/24` w x = L/2 (30 kNm); w max = `q*L^4/(384*EI)` w x = L/2 (0,675 mm) |
| UU-02 | Belka obustronnie utwierdzona, siła w środku | R1 = `P/2` (30 kN); M min = `-P*L/8` w x = 0 i L (-45 kNm); M max = `P*L/8` w x = L/2 (45 kNm); w max = `P*L^3/(192*EI)` w x = L/2 (0,675 mm) |
| UU-03 | Belka obustronnie utwierdzona, siła w odległości a (tu a > b) | R1 = `P*b^2*(3*a+b)/L^3` (15,56 kN); R2 = `P*a^2*(a+3*b)/L^3` (44,44 kN); M@0 = `-P*a*b^2/L^2` w x = 0 (-26,67 kNm); M@L = `-P*a^2*b/L^2` w x = L (-53,33 kNm); M max = `2*P*a^2*b^2/L^3` w x = a (35,56 kNm); w max = `2*P*a^3*b^2/(3*EI*(3*a+b)^2)` w x = 2*a*L/(3*a+b) (0,5224 mm) |
| UU-04 | Belka obustronnie utwierdzona, obciążenie trójkątne od 0 (lewa) do q (prawa) | R1 = `3*q*L/20` (18 kN); R2 = `7*q*L/20` (42 kN); M@0 = `-q*L^2/30` w x = 0 (-24 kNm); M@L = `-q*L^2/20` w x = L (-36 kNm); M max = `q*L^2*(sqrt(0.3)/10-1/30)` w x = L*sqrt(0.3) (15,44 kNm); w max = `q*x^2*(L-x)^2*(2*L+x)/(120*L*EI) dla x=xw` w x = xw=L*(sqrt(105)-5)/10 (0,3392 mm) |
| UU-05 | Belka obustronnie utwierdzona, osiadanie prawej podpory o delta | R1 = `12*EI*delta/L^3` (55,56 kN); R2 = `-12*EI*delta/L^3` (-55,56 kN); M@0 = `-6*EI*delta/L^2` w x = 0 (-166,7 kNm); M@L = `6*EI*delta/L^2` w x = L (166,7 kNm); w@srodek = `delta/2` w x = L/2 (5 mm) |
| TE-01 | Belka wolnopodparta, różnica temperatury dół minus góra | R1 = `0` (0 kN); M max = `0` (0 kNm); w max = `alfa*dT*L^2/(8*h)` w x = L/2 (1,35 mm) |
| TE-02 | Belka obustronnie utwierdzona, różnica temperatury dół minus góra | R1 = `0` (0 kN); M min = `-EI*alfa*dT/h` w x = od 0 do L (-30 kNm); w max = `0` (0 mm) |
| UP-01 | Utwierdzenie z lewej i przegub z prawej, obciążenie równomierne | R1 = `5*q*L/8` (75 kN); R2 = `3*q*L/8` (45 kN); M min = `-q*L^2/8` w x = 0 (-90 kNm); M max = `9*q*L^2/128` w x = 5*L/8 (50,62 kNm); w max = `q*(L^3*z-3*L*z^3+2*z^4)/(48*EI) dla z=L-xw` w x = xw=L*(15-sqrt(33))/16 (1,404 mm) |
| UP-02 | Utwierdzenie z lewej i przegub z prawej, siła w środku | R1 = `11*P/16` (41,25 kN); R2 = `5*P/16` (18,75 kN); M min = `-3*P*L/16` w x = 0 (-67,5 kNm); M max = `5*P*L/32` w x = L/2 (56,25 kNm); w max = `P*L^3/(48*sqrt(5)*EI)` w x = L*(1-1/sqrt(5)) (1,207 mm) |
| UP-03 | Utwierdzenie z lewej i przegub z prawej, osiadanie przegubu o delta | R1 = `3*EI*delta/L^3` (13,89 kN); M min = `-3*EI*delta/L^2` w x = 0 (-83,33 kNm); w max = `delta` w x = L (10 mm) |
| PR-01 | Belka z jednym wspornikiem (przęsło L, wspornik a), obciążenie równomierne na całości | R1 = `q*(L^2-a^2)/(2*L)` (53,33 kN); R2 = `q*(L+a)^2/(2*L)` (106,7 kN); M min = `-q*a^2/2` w x = L (-40 kNm); M max = `q*(L+a)^2*(L-a)^2/(8*L^2)` w x = (L^2-a^2)/(2*L) (71,11 kNm); w@koniec = `q*a*(3*a^3+4*a^2*L-L^3)/(24*EI)` w x = L+a (-1,6 mm) |
| PR-02 | Belka z jednym wspornikiem, siła na końcu wspornika | R1 = `-P*a/L` (-20 kN); R2 = `P*(L+a)/L` (80 kN); M min = `-P*a` w x = L (-120 kNm); w max = `P*a^2*(L+a)/(3*EI)` w x = L+a (6,4 mm); w min = `-P*a*L^2/(9*sqrt(3)*EI)` w x = L/sqrt(3) (-2,771 mm) |
| PR-03 | Belka z dwoma wspornikami a (przęsło L), obciążenie równomierne | R1 = `q*(L+2*a)/2` (100 kN); R2 = `q*(L+2*a)/2` (100 kN); M min = `-q*a^2/2` w x = a oraz a+L (-40 kNm); M max = `q*(L^2-4*a^2)/8` w x = a+L/2 (50 kNm); w@srodek = `q*L^2*(5*L^2-24*a^2)/(384*EI)` w x = a+L/2 (1,575 mm) |
| CI-01 | Belka dwuprzęsłowa o równych przęsłach, obciążenie równomierne na obu | R1 = `3*q*L/8` (45 kN); R2 = `5*q*L/4` (150 kN); R3 = `3*q*L/8` (45 kN); M min = `-q*L^2/8` w x = L (-90 kNm); M max = `9*q*L^2/128` w x = 3*L/8 oraz 13*L/8 (50,62 kNm); w max = `q*(L^3*x-3*L*x^3+2*x^4)/(48*EI) dla x=xw` w x = xw=L*(1+sqrt(33))/16 oraz 2*L-xw (1,404 mm) |
| CI-02 | Belka dwuprzęsłowa, obciążone tylko lewe przęsło | R1 = `7*q*L/16` (52,5 kN); R2 = `5*q*L/8` (75 kN); R3 = `-q*L/16` (-7,5 kN); M min = `-q*L^2/16` w x = L (-45 kNm); M max = `49*q*L^2/512` w x = 7*L/16 (68,91 kNm); w max = `q*L^4*(4*k^4-7*k^3+3*k)/(96*EI), k=pierwiastek 16k^3-21k^2+3=0` w x = k*L, k=0.472438 (2,372 mm) |
| CI-03 | Belka dwuprzęsłowa, siły P w środkach obu przęseł | R1 = `5*P/16` (18,75 kN); R2 = `11*P/8` (82,5 kN); M min = `-3*P*L/16` w x = L (-67,5 kNm); M max = `5*P*L/32` w x = L/2 oraz 3*L/2 (56,25 kNm) |
| CI-04 | Belka dwuprzęsłowa o różnych przęsłach L1 i L2, obciążenie równomierne | M min = `-q*(L1^3+L2^3)/(8*(L1+L2))` w x = L1 (-97,5 kNm); R1 = `q*L1/2+MB/L1` (30,5 kN); R3 = `q*L2/2+MB/L2` (56,07 kN); R2 = `q*(L1+L2)-R1-R3` (153,4 kN); M max = `R3^2/(2*q)` w x = L1+L2-R3/q (78,6 kNm) |
| CI-05 | Belka dwuprzęsłowa, osiadanie podpory środkowej o delta | R1 = `3*EI*delta/L^3` (13,89 kN); R2 = `-6*EI*delta/L^3` (-27,78 kN); M max = `3*EI*delta/L^2` w x = L (83,33 kNm); w max = `delta` w x = L (10 mm) |
| CI-06 | Belka trójprzęsłowa o równych przęsłach, obciążone wszystkie | R1 = `0.4*q*L` (48 kN); R2 = `1.1*q*L` (132 kN); M min = `-0.1*q*L^2` w x = L oraz 2*L (-72 kNm); M max = `0.08*q*L^2` w x = 0.4*L oraz 2.6*L (57,6 kNm); M@srodek = `0.025*q*L^2` w x = 1.5*L (18 kNm) |
| CI-07 | Belka trójprzęsłowa, obciążone przęsła skrajne 1 i 3 | R1 = `0.45*q*L` (54 kN); R2 = `0.55*q*L` (66 kN); M min = `-0.05*q*L^2` w x = od L do 2*L (-36 kNm); M max = `0.10125*q*L^2` w x = 0.45*L oraz 2.55*L (72,9 kNm) |
| CI-08 | Belka trójprzęsłowa, obciążone tylko przęsło środkowe | R1 = `-0.05*q*L` (-6 kN); R2 = `0.55*q*L` (66 kN); M min = `-0.05*q*L^2` w x = L oraz 2*L (-36 kNm); M max = `0.075*q*L^2` w x = 1.5*L (54 kNm) |
| CI-09 | Belka trójprzęsłowa, obciążone dwa sąsiednie przęsła 1 i 2 | R1 = `23*q*L/60` (46 kN); R2 = `6*q*L/5` (144 kN); R3 = `9*q*L/20` (54 kN); R4 = `-q*L/30` (-4 kN); M min = `-7*q*L^2/60` w x = L (-84 kNm); M@2L = `-q*L^2/30` w x = 2*L (-24 kNm); M max = `529*q*L^2/7200` w x = 23*L/60 (52,9 kNm) |
| CI-10 | Belka czteroprzęsłowa o równych przęsłach, obciążone wszystkie | R1 = `11*q*L/28` (47,14 kN); R2 = `8*q*L/7` (137,1 kN); R3 = `13*q*L/14` (111,4 kN); M min = `-3*q*L^2/28` w x = L oraz 3*L (-77,14 kNm); M@2L = `-q*L^2/14` w x = 2*L (-51,43 kNm); M max = `121*q*L^2/1568` w x = 11*L/28 oraz 101*L/28 (55,56 kNm) |
| NE-01 | Belka wolnopodparta, siła podłużna ściskająca na mimośrodzie e poniżej osi | R1 = `0` (0 kN); M min = `N*e` w x = od 0 do L (-50 kNm); w min = `N*e*L^2/(8*EI)` w x = L/2 (-2,25 mm) |
| MX-01 | Belka wolnopodparta, superpozycja: równomierne 12 kN/m + siła 45 kN w 2,2 m + moment 18 kNm w 4 m + trapez 0-10 kN/m na odcinku 3-6 m | R1 = `12*L/2+45*(L-2.2)/L-18/L+15*1/L` (64 kN); R2 = `suma obciążeń - R1` (68 kN); M max = `R1*2.2-12*2.2^2/2` w x = 2.2 (111,8 kNm) |
| SK-01 | Belka z zablokowanym skrętem na obu końcach, moment skręcający skupiony w odległości a | RT1 = `T0*b/L` (16 kNm); RT2 = `T0*a/L` (8 kNm); T max = `T0*b/L` w x = od 0 do a (16 kNm); T min = `-T0*a/L` w x = od a do L (-8 kNm); fi max = `T0*a*b/(L*GIt)` w x = a (0,8 mrad) |
| SK-02 | Belka z zablokowanym skrętem na obu końcach, moment skręcający rozłożony równomiernie t | RT1 = `t*L/2` (24 kNm); RT2 = `t*L/2` (24 kNm); T max = `t*L/2` w x = 0 (24 kNm); T min = `-t*L/2` w x = L (-24 kNm); fi max = `t*L^2/(8*GIt)` w x = L/2 (0,9 mrad) |
| SK-03 | Belka z zablokowanym skrętem na obu końcach, dwa równe momenty skupione w odległości a od końców | RT1 = `T0` (24 kNm); RT2 = `T0` (24 kNm); T max = `T0` w x = od 0 do a (24 kNm); fi max = `T0*a/GIt` w x = od a do L-a (1,2 mrad) |
| SK-04 | Wspornik utwierdzony skrętnie z lewej, moment skręcający rozłożony równomiernie t | RT1 = `t*L` (20 kNm); T max = `t*L` w x = 0 (20 kNm); fi max = `t*L^2/(2*GIt)` w x = L (0,625 mrad) |
| SK-05 | Wspornik utwierdzony skrętnie z lewej, moment skręcający skupiony na końcu | RT1 = `T0` (24 kNm); T max = `T0` w x = od 0 do L (24 kNm); fi max = `T0*L/GIt` w x = L (1,5 mrad) |
| SK-06 | Belka z zablokowanym skrętem na obu końcach, moment skręcający rozłożony na odcinku od x1 do x2 | RT1 = `t*c*(L-(x1+x2)/2)/L, c=x2-x1` (14 kNm); RT2 = `t*c*(x1+x2)/(2*L)` (10 kNm); T max = `RT1` w x = od 0 do x1 (14 kNm); T min = `-RT2` w x = od x2 do L (-10 kNm) |
| SK-07 | Belka z zablokowanym skrętem na obu końcach, moment skręcający trójkątny od 0 do t | RT1 = `t*L/6` (8 kNm); RT2 = `t*L/3` (16 kNm); T max = `t*L/6` w x = 0 (8 kNm); T min = `-t*L/3` w x = L (-16 kNm); fi max = `t*L^2/(9*sqrt(3)*GIt)` w x = L/sqrt(3) (0,4619 mrad) |

**Obciążenie ruchome** (belka wolnopodparta, dwie równe siły P w rozstawie c): M_max = P·(2L − c)²/(8L) pod kołem w x = L/2 − c/4, gdy c ≤ 0,586·L. Dla większego rozstawu P·L/4. V_max = P·(2 − c/L) przy podporze. Sprawdzone przesuwem sił co L/6000.

## 7. Skręcanie

- **Rozkład T** w belce ze skrętem zablokowanym na obu końcach jest taki jak V w belce wolnopodpartej. Dla stałego t: T = ±t·L/2 na końcach i zero w środku. Dla momentu T₀ w odległości a: T₀·b/L z lewej i −T₀·a/L z prawej. Rozkład nie zależy od GIt, jeśli sztywność jest stała.
- **Belka ciągła:** jeśli każda podpora blokuje obrót, każde przęsło liczy się osobno. Podpora musi mieć w danych pole „blokuje skręcanie”, domyślnie włączone.
- **Skręcanie równowagi:** belka jest potrzebna do równowagi, np. balkon niezakotwiony w stropie. Wymagane pełne sprawdzenie nośności i użytkowalności (EC2 6.3.1(1)P) [sprawdzone].
- **Skręcanie zgodności:** wynika tylko ze zgodności odkształceń, np. belka krawędziowa stropu. W stanie nośności zwykle można je pominąć, ale trzeba dać zbrojenie minimalne ze strzemion i prętów podłużnych (6.3.1(2)) [sprawdzone].
- **Zbrojenie:** strzemiona zamknięte, rozstaw nie większy niż u/8 i mniejszy wymiar belki, pręt w każdym narożu, pozostałe co najwyżej co 350 mm (9.2.3) [sprawdzone].
- **V i T razem:** wspólny kąt θ, warunek T/T_Rd,max + V/V_Rd,max ≤ 1 (6.3.2(2) i (4)) [sprawdzone]. W Polsce 1 ≤ cot θ ≤ 2,0 (Ap3:2018-08, NA.2.5) [sprawdzone].

## 8. Jak użytkownik powinien wprowadzać obciążenia

1. **Zawsze wartości charakterystyczne.** γ, ξ i ψ dobiera program z przypadku i kategorii. Pole ma stale widoczny podpis „charakterystyczne”.
2. **Każde obciążenie należy do przypadku**: stałe albo zmienne z kategorią. Kategoria wypełnia qk i ψ. Użytkownik może zmienić liczbę, a program pokazuje przedział normowy.
3. **Dwa tryby wpisywania**: z powierzchni (kN/m² razy szerokość pasma, z listą warstw) albo wprost w kN/m. Pierwszy powinien być domyślny, bo tak myśli się o stropie.
4. **Ciężar własny liczy program.** W belce teowej ostrzega przed podwójnym liczeniem: płyta należy albo do ciężaru belki, albo do obciążenia ze stropu.
5. **Przesuwanie siły palcem lub myszą**: skok 50 mm, przyciąganie do środka i podpór, dokładna wartość do wpisania. Trapez ma cztery uchwyty: x1, x2, q1, q2.
6. **Skręcanie przez mimośród**: użytkownik podaje obciążenie i ramię, program liczy t. Do balkonu gotowy formularz: wysięg, warstwy, balustrada, qk.
7. **Podpis przy każdym ekstremum**: która kombinacja i które przęsła obciążone, np. „M = −330 kNm, 6.10b, przęsła 1 i 2” (belka B5).
8. **Korzystne działanie obciążenia rozpoznaje program**: γ_G = 1,0 i γ_Q = 0 tam, gdzie obciążenie pomaga.

## 9. Typowe wymiary i osiem przykładów

- **Wysokość:** h = L/10 do L/12 przy dużym obciążeniu, L/15 do L/18 przy małym, od 250 mm co 50 mm. **Szerokość:** b = h/2 do h/2,5, od 150 mm. Dotyczy belek do 7 m ([Politechnika Gdańska](https://arch.pg.edu.pl/documents/175777/22912776/02%20PODSTAWOWE%20ZASADY%20KONSTRUKCJI%20BELEK%20%C5%BBELBETOWYCH.pdf)) [sprawdzone].
- **Smukłość L/d bez liczenia ugięcia** przy ρ = 1,5% i 0,5%: wolnopodparta 14 i 20, przęsło skrajne 18 i 26, środkowe 20 i 30, wspornik 6 i 8 (EC2 tabl. 7.4N) [sprawdzone].
- **Zbrojenie rozciągane:** najmniej 0,26·f_ctm/f_yk·b·d i 0,0013·b·d, najwięcej 4% przekroju (EC2 9.2.1.1) [sprawdzone]. Zwykle 0,5 do 1,5% [z pamięci].
- **Rozpiętości w budynkach:** nadproża 1 do 3 m, żebra 5 do 7 m, podciągi 5 do 8 m, wsporniki do około 2,5 m [z pamięci].

| ID | Belka | Przekrój, L | Siły (6.10a/b) | Zginanie | Ścinanie i skręcanie |
|---|---|---|---|---|---|
| B1 | Podciąg stropu mieszkalnego | 300×550, 6,0 m | M = 267,0 kNm, V = 178 kN | 0,89 | 0,53 |
| B2 | Nadproże okienne | 250×250, 1,7 m | M = 10,5 kNm, V = 24 kN | 0,37 | 0,25 |
| B3 | Belka balkonowa skręcana | 300×500, 4,2 m | M = 25,7 / −51,4 kNm, V = 74 kN, T = 31 kNm | 0,47 | 0,53 |
| B4 | Wspornik galerii | 300×500, 2,2 m | M = −149,5 kNm, V = 132 kN | 0,67 | 0,36 |
| B5 | Belka ciągła garażu | 400×650, półka 2370×200, 3 × 7,5 m | M = 271,8 / −330,4 kNm, V = 256 kN | 0,69 | 0,44 |
| B6 | Belka pod suwnicę 10 t | 300×700, półka 600×150, 6,0 m | M = 209,3 kNm, V = 179 kN | 0,61 | 0,34 |
| B7 | Belka teowa stropu biurowego | 250×500, półka 2140×150, 7,2 m | M = 212,9 kNm, V = 118 kN | 0,87 | 0,56 |
| B8 | Belka istniejąca, stal 34GS | 250×500, 5,4 m | M = 144,7 kNm, V = 107 kN | 1,06 | 0,92 |

Wytężenia pochodzą z mojej uproszczonej kontroli (γ_C = 1,4, γ_S = 1,15, cot θ ≤ 2,0). Służą tylko do doboru sensownych danych, nie jako wynik wzorcowy silnika.

- **B8 jest przekroczona celowo.** Według dawnych norm ma wytężenie 0,97, według Eurokodu 0,99 przy qk = 1,5 i 1,06 przy qk = 2,0 kN/m². Dobrze pokazuje, po co jest aplikacja.
- **B6:** dane suwnicy to moje założenia, nie karta producenta. Załącznik PL wymaga stali klasy C przy obciążeniach dynamicznych (NA.2.4) [sprawdzone].

## 10. Luki i zastrzeżenia

1. **Tekst polskich załączników do PN-EN 1990, 1991-1-1, 1991-1-3, 1991-1-4 i 1991-3 nie był dostępny bezpłatnie.** Wartości biorę ze źródeł wtórnych. Przed wydaniem aplikacji warto sprawdzić NA do PN-EN 1991-1-1 (2 strony, 51 zł w PKN). To rozstrzygnie spór o qk. Załącznik do EC2 otworzyłem w całości.
2. **EN 1990, 1991-1-1, 1991-3 i 1992-1-1** czytałem w wydaniach BS EN i EN na publicznym serwerze, nie w PKN.
3. **Druga generacja:** nie sprawdzałem nowych wartości qk, γ ani numerów wzorów.
4. **Przykłady JRC:** serwis JRC ma przerwę do 4 stycznia, więc raport JRC89037 (EC2, budynek z belkami) nie został użyty.
5. **Artykuł Siwińskiego (Przegląd Budowlany 3/2015)** o kombinacjach: serwer odrzucił pobranie. Pominięty.
6. **γ dla osiadania w budynkach:** nie znaleziono wartości w załączniku A1 do EN 1990. Podane tam liczby dotyczą mostów.
7. **Trójkąt muru 60° nad nadprożem** to praktyka projektowa [z pamięci], bez źródła normowego.
8. **Warstwy i ścianki** w przykładach to założenia. Wartości liczbowe wynikają z ciężarów objętościowych w JSON.
