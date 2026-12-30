# 14. Kompletność: czego brakuje programowi do belek i w jakiej kolejności to zamknąć

Stan na 30.12.2026. Dane: [kompletnosc.json](dane/kompletnosc.json).

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[z pamięci]` = bez źródła. `[policzone]` = uruchomiłem silnik. Wzory czytałem z angielskich wydań Eurokodów, nie z płatnych polskich.

## 1. W skrócie

1. **Reakcje podpór są zaniżone.** Program bierze je z jednego układu obciążeń. W belce 3 × 6 m skrajna podpora ma na ekranie 33 kN, a w najgorszym układzie 99 kN. W belce 3 + 6 m podporę odrywa 27 kN i nie ma ostrzeżenia `[policzone]`.
2. **Wspornik przechodzi, nawet gdy pręty górne kończą się w licu ściany.** Potrzebują tam do 0,91 m zakotwienia `[policzone]`.
3. **Rysy i ugięcie belki ciągłej też pochodzą z jednego układu.** Trzecie przęsło belki 3 × 6 m ma na ekranie 1,2 mm, a może mieć 14,9 mm. Werdykt odwraca się rzadko, w 14 z 1558 próbnych belek, ale liczby są nieprawdziwe znacznie częściej `[policzone]`.
4. **Program milczy przy jedenastu belkach, przy których powinien ostrzec** (rozdział 3). Większość da się zamknąć jednym warunkiem z testem.
5. **Same wzory są dobre.** Osiemnaście funkcji zgadza się z niezależnym rachunkiem z dokładnością do 0,01% (rozdział 9). Problem leży w tym, o co program nie pyta, a nie w tym, jak liczy.
6. **Największa luka w pracy projektanta to początek i koniec:** zebranie obciążeń ze stropu oraz rysunek zbrojenia.
7. **Pierwszy krok jest tani:** dopisać braki do listy „Czego program nie sprawdza” (`web/obliczenia/nieSprawdzane.ts`), zanim powstaną sprawdzenia. Dziś ma ona siedem pozycji. Z punktów 1 do 13 listy z rozdziału 4 wspomina tylko o oparciu innych belek (punkt 6).

Macierz ma 180 wierszy: jest 41, częściowo 24, brak 107, nie dotyczy belek 8. Z tego 29 bada już ktoś inny, a 10 jest w budowie. Nowych, nieprzydzielonych luk jest 92, w tym 19 o wysokim ryzyku.

## 2. Jak czytać

| Kolumna | Znaczenie |
|---|---|
| Ryzyko wysokie | Program może dziś uznać za dobrą belkę, która jest niebezpieczna |
| Ryzyko średnie | Zły lub niepełny wynik w rzadszych przypadkach albo szkoda dla trwałości i użytkowania |
| Ryzyko małe | Wynik po bezpiecznej stronie albo sama niewygoda |
| Nakład | mały: jeden warunek z testem; średni: nowe pole, obliczenie i widok; duży: nowy moduł |
| Kolejność | 1 do 20: miejsce na liście z rozdziału 4. B10 do B13: bada inny raport. „W toku”: właśnie programowane |

Ryzyko i nakład to moja ocena, a nie pomiar. Pliki bez przedrostka leżą w `pakiety/silnik/src/`, a `web/` to `aplikacja/web/src/`.

## 3. Belki, przy których program milczy `[policzone]`

| Belka | Dane | Co mówi program | Co powinien |
|---|---|---|---|
| Tarcza | L = 1,5 m, h = 1,2 m, 300 kN/m | zginanie 19%, ścinanie 18%, brak uwag | odmówić, 5.3.1(3) |
| Wspornik | 2,5 m, pręty górne od lica ściany | „Belka nie ma skrajnej podpory przegubowej”, brak uwag | podać l_bd w ścianie, tu do 0,91 m |
| Unoszenie | 3 + 6 m, g = 5, q = 20 kN/m | reakcja A = 15 kN, brak uwag | ostrzec: od −26,7 do 45 kN |
| Ugięcie | 3 × 6 m, g = 8, q = 20 kN/m, magazyn | przęsło 3: 1,2 mm | 14,9 mm |
| Bez prętów górnych | belka 6 m, sam dół | wszystko spełnione | 9.2.1.2(1) |
| Młody beton | wiek obciążenia 3 dni | M_Rd = 225,8 kNm, tyle co po 28 dniach | około 60% f_cm |
| Środowisko | C20/25 w klasie XD3 | otulina wystarcza, brak uwag | tabl. E.1N: C35/45 |
| Długie pręty | pręty 18 m bez zakładu | brak uwag | 8.7 |
| Wysoka belka | h = 1200, bez prętów bocznych | rysa 0,06 mm, brak uwag o bokach | 7.3.3(3) |
| Stal klasy A | obciążenie wyjątkowe i suwnica | brak uwag | NA.2.4: klasa C |
| Smukła w planie | 150 × 900 mm, L = 14 m | zginanie 84%, brak uwag | 5.9: h/b ≤ 2,5 (Badanie 11) |

Ostatni wiersz jest już na liście „Czego program nie sprawdza”, ale przy samej belce nic się nie pojawia.

**Skala błędu w użytkowalności.** Przejrzałem 1558 belek dwu- i trójprzęsłowych, które program uznaje za dobre. W 14 z nich, czyli w 0,9%, ugięcie przekracza granicę w innym dozwolonym układzie. Wszystkie są smukłe: 400 mm wysokości i przęsło 7,0 lub 7,2 m. W belce 3 × 7,2 m program podaje dla trzeciego przęsła 23% granicy, a wychodzi 102%. Samo zaniżenie jest powszechne: w pięciu dokładniej sprawdzonych belkach ugięcie przęseł było za małe o 6 do 92%.

**Przyczyna, wspólna dla reakcji i użytkowalności.** `wspolczynnikiStanu` w `statyka/kombinacje.ts` szuka jednej kombinacji o największym |M| na całej belce. To zwykle moment nad podporą, więc przęsła nie dostają swojego najgorszego układu. Nośność tego błędu nie ma, bo korzysta z obwiedni.

**Przyrost ugięcia.** Wśród 44 belek swobodnie podpartych, które spełniają L/250, 24 przekraczają L/500 po wykonaniu ścianek. Przyrost liczyłem ostrożnie: ugięcie końcowe minus doraźne od obciążeń stałych. Granica L/500 pochodzi z EC2 7.4.1(5) `[sprawdzone]`, a sprawdza ją SCIA Engineer `[sprawdzone]`.

## 4. Dwadzieścia najważniejszych braków

Bez luk, które badają raporty 10 do 13. Kolejność wynika najpierw z ryzyka, potem z pożytku i nakładu.

| Nr | Brak | Dlaczego | Pierwszy krok | Nakład |
|---|---|---|---|---|
| 1 | **Obwiednia reakcji i unoszenia** | Reakcja 33 kN zamiast 99 kN trafi na słup, a oderwanie belki siłą 27 kN przechodzi bez słowa. | Policzyć minimum i maksimum reakcji z tych samych przypadków co obwiednia V. | mały |
| 2 | **Zakotwienie prętów górnych w utwierdzeniu** | Wspornik balkonowy trzyma się tylko na tych prętach, a program uznaje pręt ucięty w licu ściany za zakotwiony. | Pokazać wymagane l_bd w ścianie i zapytać, ile pręt tam wchodzi. | mały |
| 3 | **Użytkowalność w najgorszym układzie obciążeń** | Rysy i ugięcie belki ciągłej są zaniżone w wielu przęsłach, więc liczba na ekranie i w notce jest nieprawdziwa, nawet gdy werdykt się nie zmienia. | Dla każdego przęsła i każdej podpory wybrać własny układ, tak jak robi to już obwiednia nośności. | średni |
| 4 | **Odmowa dla tarczy (L < 3h)** | Dla krótkiego i wysokiego elementu wzory belkowe nie obowiązują, a dziś dają zielony wynik z 81% zapasu. | Ostrzeżenie zamiast werdyktu, z odesłaniem do kratownicy z Badania 13. | mały |
| 5 | **Pręty górne przy podporze i w narożach strzemion** | Norma żąda górą nośności na 15% momentu z przęsła, a belka bez prętów górnych ma dziś komplet zielonych pól. | Dwa warunki konstrukcyjne w sgn/konstrukcja.ts. | mały |
| 6 | **Belka oparta na belce i obciążenie od dołu** | Bez strzemion podwieszających dolna część belki może się oderwać, a program nie wie, że takie obciążenie istnieje. | Pole „przyłożone od dołu” przy obciążeniu i rodzaj podpory „na belce”. | mały |
| 7 | **Młody beton i faza budowy** | Po 3 dniach beton ma około 60% wytrzymałości, a wpisanie wieku 3 dni nie zmienia dziś nośności. | Wytrzymałość z (3.1) i (3.2), stan „montaż” z obciążeniem od szalunku i transportu. | średni |
| 8 | **Zebranie obciążeń z powierzchni** | To pierwszy krok każdego projektu i pomyłki z niego nie wykryje żadne dalsze sprawdzenie. | Lista warstw razy szerokość pasma, q_k z kategorii, ścianki działowe. Dane są już w research/dane/obciazenia.json. | średni |
| 9 | **Przyrost ugięcia i strzałka odwrotna** | Ponad połowa próbnych belek uznanych za dobre (24 z 44) przekracza L/500, od którego pękają ścianki. | Rozdzielić ugięcie na część przed i po wykonaniu ścianek, dodać pole strzałki. | średni |
| 10 | **Zakłady prętów i długość handlowa** | Pręta 18 m zwykle nie da się kupić, a zakład zrobiony na budowie w złym miejscu osłabia belkę. | Ostrzeżenie powyżej 12 m, miejsce i długość zakładu, warunki 8.7.2 do 8.7.4. | średni |
| 11 | **Trwałość: XF, XA, klasa betonu, 100 lat** | Garaż, balkon i most mają mróz i sól, a program nie pozwala wybrać mrozu i przyjmuje C20/25 w klasie XD3. | Dopisać klasy, tablicę E.1N i okres użytkowania. | mały |
| 12 | **Ściągi i stal klasy C** | Przepisy żądają, by lokalne uszkodzenie nie zawaliło budynku, a belka jest zwykle głównym ściągiem. | Siła ściągu z 9.10 lub A.5, porównanie z ciągłymi prętami, uwaga o klasie C. | średni |
| 13 | **Styk betonów układanych w różnym czasie** | Belka prefabrykowana z nadbetonem bez zszycia pracuje jak dwie osobne belki, a program liczy jedną. | Warunek 6.2.5 z wyborem szorstkości, potem etapy. | średni |
| 14 | **Dobór zbrojenia i porównanie wariantów** | Bez tego projektant i tak otworzy drugi program, bo dobór ma większość porównywanych polskich programów. | dobor.ts z trzema propozycjami, obok siebie: stal, wykorzystanie, koszt, CO₂. | średni |
| 15 | **Tryb istniejącej belki** | Rzeczoznawca pyta, ile belka uniesie po korozji i z betonem z odwiertu, a program zna tylko klasy i nowe pręty. | Pola na f_c, f_y i ubytek pręta oraz wynik „ile kN/m² można dołożyć”. | średni |
| 16 | **Rysunek zbrojenia z gięciem prętów** | Wynik obliczeń trafia na budowę dopiero jako rysunek, a bez średnic gięcia i haków nie da się wykonać prętów. | Widok, przekroje i pręty wyjęte w skali, PDF i DXF, razem z wykazem z Badania 13. | duży |
| 17 | **Pręty boczne od h = 1000 i siatka przy ø > 32** | Wysoka belka pęka szeroko w połowie wysokości, gdzie program rysy nie liczy. | Dwa warunki konstrukcyjne: 7.3.3(3) i J.1. | mały |
| 18 | **Zmienna wysokość, przeguby, podpory sprężyste** | Wuty, dźwigary dwuspadowe, belki Gerbera i ławy nie dają się dziś w ogóle wprowadzić. | Najpierw podpora sprężysta i przegub (tylko statyka), potem przekrój zmienny. | duży |
| 19 | **Badanie parametryczne i zadania** | Student dostaje wykres zależności jednym poleceniem zamiast stu ręcznych prób, a wynik da się powtórzyć. | Suwak jednego parametru, wykres, CSV i SVG, wersja silnika w pliku. | średni |
| 20 | **Wzmocnienie belki** | To naturalny koniec oceny istniejącej belki, ale źle policzone jest groźniejsze niż żadne. | Po punkcie 15: dodatkowe podparcie i płaszcz, dopiero potem taśmy CFRP. | duży |

Długość handlowa 12 m i to, że wzmocnienie źle policzone jest groźne, są `[z pamięci]`.

**Tuż za listą:** klasa konsekwencji K_FI, poprawka E_cm na kruszywo, kombinacja sejsmiczna, teren górniczy, beton lekki, wiązki prętów, gotowe pojazdy mostowe, druga generacja Eurokodu 2.

## 5. Kolejność razem ze znanymi lukami

| Fala | Z tej listy | Z raportów 10 do 13 | Po tej fali |
|---|---|---|---|
| 0, od razu | dopisać braki do „Czego program nie sprawdza”; 1, 2, 3 | – | To, co program już pokazuje, jest prawdą |
| 1, małe warunki | 4, 5, 6, 11, 17 | kryterium 5.9, EQU, docisk, tablice pożarowe | Zielony wynik znaczy „belka z normy”, a nie tylko „wzory się zgadzają” |
| 2, pełny projekt zwykłej belki | 7, 8, 9, 10, 12, 13 | redystrybucja, pręty odgięte, wykaz stali | Projektant dochodzi od stropu do sprawdzonej belki |
| 3, decyzje i badania | 14, 15, 19 | drgania, zmęczenie, pełzanie nieliniowe | Warianty, istniejąca belka i praca dyplomowa |
| 4, duże moduły | 16, 18, 20 | siła podłużna, zginanie ukośne, sprężenie, kratownice i otwory, metoda strefowa | Rysunek na budowę i rzadsze belki |

Fale 0 i 1 to prawie same małe zadania. Zamykają 6 z 19 wierszy o wysokim ryzyku oraz błąd jednego układu obciążeń. Reszta wysokich ryzyk wymaga nowych danych od użytkownika, więc nie da się jej naprawić samym warunkiem.

## 6. Macierz

### PN-EN 1992-1-1, rozdziały 1 do 4: podstawy, materiały, trwałość

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 2.1.2; EN 1990 zał. B | Klasa konsekwencji i współczynnik K_FI | brak | `schemat.ts: zParametry` | Można ręcznie zmienić γ, ale program nie pyta o klasę CC1 do CC3 i nie zna K_FI = 1,1 | projektant, rzeczoznawca | średnie | mały | później |
| 2.1.3; EN 1990 2.3 | Projektowy okres użytkowania | częściowo | `sgn/konstrukcja.ts: otulina` | Na stałe 50 lat. Przy 100 latach klasa konstrukcji rośnie o 2 | projektant, rzeczoznawca | średnie | mały | 11 |
| 2.3.1.2 | Temperatura: różnica góra i dół | jest | `statyka/belka.ts: skladnikiObciazenia` | – | projektant, student | – | – | – |
| 2.3.1.2; EN 1991-1-5 4 | Temperatura: równomierne ogrzanie i skrępowanie | brak | – | Daje siłę podłużną, więc czeka na Badanie 11 | projektant, rzeczoznawca | średnie | średni | B11 |
| 2.3.1.3 | Osiadanie podpór | jest | `statyka/belka.ts: osiadaniaWezlow` | – | projektant, student | – | – | – |
| 2.3.3; EN 1992-1-1:2023 zał. D | Skurcz skrępowany, rysy wczesne, dylatacje | brak | – | Brak ostrzeżenia dla belki między sztywnymi trzonami | projektant, wykonawca | średnie | średni | później |
| 2.4.2.4 | γ_C i γ_S, sytuacja trwała | jest | `domyslne.ts: PARAMETRY_PL` | – | projektant, student | – | – | – |
| 2.4.2.4 | γ_C i γ_S, sytuacja wyjątkowa | częściowo | `statyka/kombinacje.ts: regulySgn` | Liczy na γ_C = 1,4 zamiast 1,2. Po bezpiecznej stronie | projektant, rzeczoznawca | małe | mały | później |
| 2.4.3 | Kombinacje podstawowe i użytkowe | jest | `statyka/kombinacje.ts: obwiedniaSgn` | – | projektant, student | – | – | – |
| 2.4.4 | Równowaga statyczna EQU | brak | `statyka/unoszenie.ts: uwagiUnoszenia` | Jest tylko uwaga o unoszeniu, bez współczynników 1,1 i 0,9 | projektant, rzeczoznawca | wysokie | mały | B13 |
| 2.6; zał. G | Belka na podłożu sprężystym (ława) | brak | – | Brak podpory ciągłej i sprężystej | projektant, student | małe | średni | 18 |
| 2.7 | Kotwy i łączniki w betonie | nie dotyczy belek | – | Osobna norma PN-EN 1992-4 | projektant | – | – | – |
| 3.1.2, tabl. 3.1 | Klasy betonu od C12/15 do C90/105 | jest | `materialy.ts: betonKlasy` | – | projektant, student | – | – | – |
| 3.1.2(6), (3.1), (3.2) | Wytrzymałość betonu przed 28. dniem | brak | `materialy.ts: betonKlasy` | Wiek obciążenia 3 dni zmienia pełzanie, a nośność zostaje jak po 28 dniach | projektant, wykonawca | wysokie | mały | 7 |
| 3.1.2; PN-EN 13791 | Wytrzymałość zmierzona na odwiertach | częściowo | `materialy.ts: betonZeSredniej` | Funkcja jest, ale projekt i ekran nie mają pola na wynik badania | rzeczoznawca, student | średnie | średni | 15 |
| 3.1.3(2) | Moduł E_cm zależny od kruszywa | brak | `materialy.ts: wlasnosciBetonu` | Wapień −10%, piaskowiec −30%, bazalt +20%. Dziś zawsze kwarcyt, więc ugięcie bywa zaniżone | projektant, student | średnie | mały | później |
| 3.1.4, zał. B | Pełzanie i skurcz | jest | `sgu/reologia.ts: pelzanie` | – | projektant, student | – | – | – |
| 3.1.4, zał. B | Klasa cementu S, N, R | częściowo | `sgu/reologia.ts: skurcz` | Kod zna trzy klasy, projekt zawsze bierze N | projektant, student | małe | mały | 7 |
| 3.1.4(4), 7.2(3) | Pełzanie nieliniowe | brak | `sgu/index.ts: naprezenia` | Dziś przekroczenie 0,45 f_ck świeci na czerwono, choć norma każe tylko policzyć inaczej | projektant, student | średnie | średni | B12 |
| 3.1.5 do 3.1.7 | Wykresy naprężenie-odkształcenie betonu | jest | `sgu/odpowiedz.ts: prawaMaterialow` | – | projektant, student | – | – | – |
| 3.1.9 | Beton skrępowany strzemionami | brak | – | Podnosi ciągliwość. Przydatny w próbie do zniszczenia | student, rzeczoznawca | małe | średni | później |
| 3.2.2 do 3.2.4 | Stale współczesne i dawne | jest | `materialy.ts: stalGatunku` | – | projektant, rzeczoznawca, student | – | – | – |
| 3.2.2(3), NA.2.4 | Wymóg stali klasy C | brak | `analizuj.ts: uwagiMaterialow` | Załącznik krajowy żąda jej przy obciążeniach wyjątkowych, dynamicznych i na terenach górniczych. Program milczy | projektant, rzeczoznawca | średnie | mały | 12 |
| 3.2.2 | Własny gatunek stali z badań | brak | `schemat.ts: GATUNKI_STALI` | Lista jest zamknięta | rzeczoznawca, student | małe | mały | 15 |
| 3.2.5, 8.6 | Spajanie prętów i pręty poprzeczne spawane | brak | – | Rzadkie w belkach, częste w szkieletach prefabrykowanych | projektant, wykonawca | małe | średni | później |
| 3.2.6, 6.8 | Zmęczenie | brak | – | Bada Badanie 12 | projektant, rzeczoznawca | wysokie | średni | B12 |
| 3.3, 3.4, 5.10, 8.10 | Sprężenie | brak | – | Bada Badanie 11 | projektant, student | średnie | duży | B11 |
| 4.2, tabl. 4.1 | Klasy ekspozycji X0, XC, XD, XS | jest | `schemat.ts: KLASY_EKSPOZYCJI` | – | projektant, student | – | – | – |
| 4.2, tabl. 4.1 | Klasy ekspozycji XF (mróz) i XA (chemia) | brak | `schemat.ts: KLASY_EKSPOZYCJI` | Nie da się ich wybrać, choć tekst programu powołuje się na XF | projektant, rzeczoznawca | średnie | mały | 11 |
| 4.4.1 | Otulina minimalna i nominalna | częściowo | `sgn/konstrukcja.ts: otulina` | Brak ścierania, betonowania na gruncie (40 i 75 mm) i zmiany odchyłki Δc_dev | projektant, wykonawca | średnie | mały | 11 |
| zał. E, tabl. E.1N | Najniższa klasa betonu dla środowiska | brak | – | C20/25 w klasie XD3 przechodzi bez uwagi, tablica podaje C35/45 | projektant, rzeczoznawca | średnie | mały | 11 |

### PN-EN 1992-1-1, rozdział 5: analiza

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 5.1.3 | Układy obciążeń (szachownica) w nośności | jest | `statyka/kombinacje.ts: obwiedniaSgn` | – | projektant, student | – | – | – |
| 5.1.3 | Układy obciążeń w użytkowalności | częściowo | `statyka/kombinacje.ts: wspolczynnikiStanu` | Rysa, naprężenia i ugięcie liczone są tylko w jednym układzie, tym z największym \|M\|. Ugięcie bywa zaniżone o 92% | projektant, rzeczoznawca, student | średnie | średni | 3 |
| 5.2, 5.8 | Imperfekcje i efekty drugiego rzędu | brak | – | Dotyczą belki ze ściskaniem albo smukłej w planie | projektant | średnie | średni | B11 |
| 5.3.1(3) | Granica belki i tarczy: L ≥ 3h | brak | `analizuj.ts: analizuj` | Element 1,5 × 1,2 m dostaje „spełnione” i 81% zapasu | projektant, student | wysokie | mały | 4 |
| 5.3.2.1 | Szerokość współpracująca półki | częściowo | `schemat.ts: zPrzekroj` | Wpisuje ją użytkownik, program jej nie liczy ani nie sprawdza. Na M_Rd wpływa mało (3% w próbie) | projektant, student | średnie | mały | w toku |
| 5.3.2.2(1) | Rozpiętość efektywna z rozpiętości w świetle | brak | – | Użytkownik musi sam podać osie. Rozpiętość w świetle da za małe momenty | projektant, student | średnie | mały | 8 |
| 5.3.2.2(3), (4) | Moment w licu i ścięcie wierzchołka nad podporą | brak | – | Brak redukcji. Po bezpiecznej stronie, ale daje zbędne pręty | projektant | małe | mały | później |
| 5.3.2.2(3); EN 1990 6.4.3 | Obwiednia reakcji podpór | częściowo | `analizuj.ts: policzStany` | Reakcja pochodzi z jednego układu: 33 kN zamiast 99 kN, a unoszenie 27 kN zostaje bez ostrzeżenia | projektant, rzeczoznawca | wysokie | mały | 1 |
| 5.4 | Analiza liniowa, belka ciągła do 7 przęseł | jest | `statyka/belka.ts: przypadkiPodstawowe` | – | projektant, student | – | – | – |
| 5.4 | Podpory sprężyste i przeguby w przęśle | brak | `schemat.ts: zPodpora` | Tylko przegub i pełne utwierdzenie na sztywnej podporze | projektant, student | średnie | średni | 18 |
| 5.5 | Redystrybucja momentów | brak | – | Bada Badanie 13 | projektant, student | małe | średni | B13 |
| 5.6.3 | Zdolność do obrotu przegubu | częściowo | `nieliniowa/ksztalt.ts: skupPlyniecie` | Próba liczy obrót, ale nie porównuje go z θ_pl,d | projektant, student | średnie | mały | B13 |
| 5.6.4, 6.5 | Kratownice (strut and tie), węzły | brak | – | Bada Badanie 13 | projektant, student | średnie | duży | B13 |
| 5.7 | Analiza nieliniowa do zniszczenia | jest | `nieliniowa/proba.ts: proba` | – | student, rzeczoznawca | – | – | – |
| 5.9 | Zwichrzenie smukłej belki | brak | – | Belka 150 × 900 mm o L = 14 m ma „spełnione” zginanie | projektant, wykonawca | wysokie | mały | B11 |

### PN-EN 1992-1-1, rozdział 6: stany graniczne nośności

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 6.1 | Zginanie, wiele warstw, zbrojenie ściskane | jest | `sgn/zginanie.ts: nosnoscZginania` | – | projektant, student | – | – | – |
| 6.1 | Zginanie z siłą podłużną i zginanie ukośne | brak | – | Bada Badanie 11 | projektant, rzeczoznawca, student | średnie | duży | B11 |
| 6.2.1(8), 6.2.2(6) | Ścinanie przy podporze, siła blisko podpory | jest | `sgn/przypodporze.ts: silaPrzyPodporach` | – | projektant, student | – | – | – |
| 6.2.1(6) | Belka o zmiennej wysokości: V_ccd i V_td | brak | `schemat.ts: zProjekt` | Jeden przekrój na całej długości. Brak skosów, wut i podcięć | projektant, student | średnie | duży | 18 |
| 6.2.1(9) | Obciążenie przyłożone od dołu, podwieszenie | brak | `sgn/index.ts: wykorzystanieScinania` | Program pisze „dotyczy siły od góry”, ale nie pyta, skąd działa siła | projektant, rzeczoznawca | wysokie | mały | 6 |
| 6.2.2 | Ścinanie bez strzemion | jest | `sgn/scinanie.ts: nosnoscBezStrzemion` | – | projektant, student | – | – | – |
| 6.2.3 | Strzemiona pionowe, dobór cot θ | jest | `sgn/scinanie.ts: nosnoscScinania` | – | projektant, student | – | – | – |
| 6.2.3(4), 9.2.2(4) | Pręty odgięte i strzemiona ukośne | brak | – | Bada Badanie 13. Potrzebne w starych belkach | rzeczoznawca, student | średnie | średni | B13 |
| 6.2.4 | Połączenie półki ze środnikiem | częściowo | `sgn/scinanie.ts: polaczeniePolki` | Tylko półka ściskana. Brak pola na pręty poprzeczne i zginania płyty z 6.2.4(5) | projektant | średnie | średni | w toku |
| 6.2.5 | Styk betonów układanych w różnym czasie | brak | – | Belka prefabrykowana z nadbetonem liczona jest jak odlana w całości | projektant, wykonawca | wysokie | średni | 13 |
| 6.3.1, 6.3.2 | Skręcanie, ścinanie ze skręcaniem | jest | `sgn/skrecanie.ts: nosnoscSkrecania` | – | projektant, student | – | – | – |
| 6.3.1(2) | Skręcanie równowagi i skręcanie zgodności | brak | – | Brak przełącznika. Pełne skręcanie jest po bezpiecznej stronie, lecz daje zbędne strzemiona | projektant, student | małe | mały | później |
| 6.3.1(3) | Skręcanie przekroju złożonego z prostokątów | częściowo | `sgn/skrecanie.ts: przekrojZastepczy` | Liczy sam środnik. W budowie | projektant, student | małe | średni | w toku |
| 6.3.3 | Skręcanie skrępowane | brak | – | Ważne dopiero dla przekrojów cienkościennych | projektant, student | małe | mały | w toku |
| mechanika | Naprężenia styczne τ po wysokości | brak | – | W budowie | student | małe | średni | w toku |
| 6.4 | Przebicie | nie dotyczy belek | – | Dotyczy płyt i fundamentów | projektant | – | – | – |
| 6.7 | Docisk pod oparciem | brak | – | Oparcie na 20 mm nie wywołuje uwagi o docisku | projektant, wykonawca | wysokie | mały | B13 |
| 6.5, 9.9 | Otwory w środniku na instalacje | brak | – | Zadeklarowane jako niesprawdzane. Trzeba potwierdzić, że Badanie 13 obejmuje otwory | projektant, architekt, wykonawca | wysokie | duży | B13 |

### PN-EN 1992-1-1, rozdział 7: użytkowalność

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 7.2 | Ograniczenie naprężeń | jest | `sgu/naprezenia.ts: naprezeniaUzytkowe` | Układ obciążeń: patrz 5.1.3 | projektant, student | – | – | – |
| 7.3.2 | Zbrojenie minimalne na rysy | jest | `sgu/rysy.ts: zbrojenieMinimalne` | – | projektant, student | – | – | – |
| 7.3.3(3) | Pręty boczne w belce o h ≥ 1000 mm | brak | – | Belka h = 1200 bez prętów bocznych przechodzi bez uwagi | projektant, student | średnie | mały | 17 |
| 7.3.4 | Szerokość i rozstaw rys | jest | `sgu/rysy.ts: szerokoscRysy` | Układ obciążeń: patrz 5.1.3 | projektant, student | – | – | – |
| 7.4.2 | Smukłość L/d | jest | `sgu/ugiecia.ts: smuklosc` | – | projektant, student | – | – | – |
| 7.4.3 | Ugięcie z pełzaniem i skurczem | jest | `sgu/ugiecia.ts: ugieciaPrzesel` | Układ obciążeń: patrz 5.1.3 | projektant, student | – | – | – |
| 7.4.1(5); EN 1990 A1.4.3(3) | Przyrost ugięcia po wykonaniu ścianek, L/500 | brak | `sgu/index.ts: ugiecie` | 24 z 44 belek uznanych za dobre przekracza L/500 | projektant, architekt, wykonawca | średnie | średni | 9 |
| 7.4.1(4); EN 1990 A1.4.3 | Strzałka odwrotna szalunku | brak | – | Nie da się jej wpisać ani dobrać | projektant, wykonawca | małe | mały | 9 |
| EN 1990 A1.4.4 | Drgania | brak | – | Bada Badanie 12 | projektant, architekt | średnie | średni | B12 |

### PN-EN 1992-1-1, rozdziały 8 do 12 i załączniki: konstrukcja

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 8.2 | Odstęp prętów w świetle | jest | `sgn/konstrukcja.ts: odstepPretow` | – | projektant, wykonawca, student | – | – | – |
| 8.3 | Średnica gięcia prętów | brak | – | Program każe zagiąć pręt, ale nie podaje średnicy trzpienia 4ø lub 7ø ani nie sprawdza (8.1) | projektant, wykonawca | średnie | mały | 16 |
| 8.4 | Długość zakotwienia | jest | `sgn/zakotwienie.ts: dlugoscZakotwienia` | α_1, α_3 i α_5 równe 1, po bezpiecznej stronie | projektant, student | – | – | – |
| 8.4, 9.2.1.2 | Zakotwienie prętów górnych w utwierdzeniu | brak | `sgn/zginanie.ts: udzialZakotwienia` | Pręt kończący się w licu ściany liczy się jako w pełni zakotwiony. Wspornik potrzebuje 0,8 do 0,9 m | projektant, rzeczoznawca, wykonawca | wysokie | mały | 2 |
| 8.5 | Zakotwienie i kształt strzemion | brak | – | Brak informacji o hakach. Przy skręcaniu program zakłada strzemiona zamknięte i o to nie pyta | projektant, wykonawca, rzeczoznawca | średnie | mały | 16 |
| 8.7 | Zakłady prętów | częściowo | `sgn/zakotwienie.ts: dlugoscZakotwienia` | Długość l_0 jest w śladzie, ale pręt może mieć 18 m. Brak miejsca zakładu, odstępów i zbrojenia poprzecznego | projektant, wykonawca | wysokie | średni | 10 |
| 8.8, 9.2.4, zał. J.1 | Pręty grubsze niż 32 mm i siatka przypowierzchniowa | brak | – | ø40 jest na liście średnic, zasad dodatkowych brak | projektant | średnie | mały | 17 |
| 8.9 | Wiązki prętów | brak | – | Nie da się ich wprowadzić | projektant, wykonawca | małe | średni | później |
| 9.2.1.1 | Zbrojenie minimalne i maksymalne | jest | `sgn/konstrukcja.ts: zbrojenieMinimalne` | – | projektant, student | – | – | – |
| 9.2.1.2(1) | Górą nad podporą co najmniej 15% momentu z przęsła | brak | – | Belka bez żadnych prętów górnych ma wszystko „spełnione”, a strzemiona nie mają na czym wisieć | projektant, wykonawca, student | wysokie | mały | 5 |
| 9.2.1.2(2) | Rozłożenie prętów górnych na szerokość półki | brak | `przekroj/geometria.ts: rozmiescPrety` | Wszystkie pręty leżą w środniku. W budowie razem z przekrojami | projektant | małe | średni | w toku |
| 9.2.1.2(3) | Pręty ściskane trzymane strzemionami co 15ø | jest | `sgn/zginanie.ts: zbierzWarstwy` | – | projektant, student | – | – | – |
| 9.2.1.3 | Skracanie prętów, przesunięcie wykresu | jest | `sgn/index.ts: przesun` | – | projektant, student | – | – | – |
| 9.2.1.4, 9.2.1.5 | Pręty dolne nad podporą skrajną i pośrednią | jest | `sgn/konstrukcja.ts: doprowadzeniePretow` | – | projektant, student | – | – | – |
| 9.2.2 | Stopień i rozstaw strzemion | jest | `sgn/konstrukcja.ts: rozstawStrzemion` | – | projektant, student | – | – | – |
| 9.2.3 | Zbrojenie na skręcanie | jest | `sgn/konstrukcja.ts: pretyNaObwodzie` | – | projektant, student | – | – | – |
| 9.2.5 | Belka oparta na belce | brak | `schemat.ts: zPodpora` | Brak rodzaju podpory „na belce” i strzemion podwieszających na całą reakcję | projektant, rzeczoznawca, wykonawca | wysokie | mały | 6 |
| 9.3 do 9.6, 9.8 | Płyty, słupy, ściany, stopy, pale | nie dotyczy belek | – | Inne elementy | projektant | – | – | – |
| 9.7 | Tarcze | nie dotyczy belek | – | Program ma je rozpoznać i odmówić, patrz 5.3.1(3) | projektant | – | – | – |
| 9.8.3 | Belki ściągowe fundamentów | brak | – | Brak podpowiedzi o najmniejszym obciążeniu od zagęszczania gruntu | projektant | małe | mały | później |
| 9.10; EN 1991-1-7 A.5 | Ściągi przeciw katastrofie postępującej | brak | – | Belka jest zwykle ściągiem stropu. Program o tym nie wspomina | projektant, rzeczoznawca | wysokie | średni | 12 |
| 10.2, 5.9(1) | Prefabrykat: podnoszenie, transport, montaż | brak | – | Brak sytuacji przejściowych i współczynnika dynamicznego | projektant, wykonawca | wysokie | średni | 7 |
| 10.9.4.6, zał. J.3 | Podcięcia, krótkie wsporniki | brak | – | Bada Badanie 13 | projektant | wysokie | duży | B13 |
| 10.9.5 | Łożyska i głębokość oparcia prefabrykatu | brak | – | Bada Badanie 13 | projektant, wykonawca | średnie | mały | B13 |
| 11 | Beton lekki | brak | `schemat.ts: KLASY_BETONU` | Brak klas LC | projektant, student | małe | średni | później |
| 12 | Element niezbrojony | nie dotyczy belek | – | Belka bez zbrojenia to nie konstrukcja. Program zgłasza za małe zbrojenie | projektant | – | – | – |
| zał. A | Obniżone γ przy kontroli wymiarów | brak | `schemat.ts: zParametry` | Można wpisać ręcznie, bez uzasadnienia w notce | rzeczoznawca | małe | mały | 15 |
| zał. C | Klasy ciągliwości stali | jest | `materialy.ts: STALE` | – | projektant, student | – | – | – |
| zał. D | Relaksacja stali sprężającej | brak | – | Bada Badanie 11 | projektant | małe | średni | B11 |
| zał. F, H, I | Stany płaskie, stateczność budynku, stropy płaskie | nie dotyczy belek | – | Inne elementy lub cała konstrukcja | projektant | – | – | – |

### PN-EN 1992-1-2: pożar (całość bada Badanie 10)

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 2.4.2 | Obciążenie w pożarze E_d,fi | brak | – | Brak kombinacji pożarowej | projektant, rzeczoznawca | wysokie | mały | B10 |
| 5.2, 5.6 | Tablice: szerokość i odległość osiowa | brak | – | Najtańszy pierwszy krok | projektant, rzeczoznawca, student | wysokie | mały | B10 |
| 5.6.3 | Belka ciągła w pożarze | brak | – | Dodatkowe pręty górne | projektant | wysokie | mały | B10 |
| 4.2, zał. B, E | Izoterma 500°C i metoda strefowa | brak | – | Nośność w czasie pożaru | projektant, rzeczoznawca, student | średnie | duży | B10 |
| 4.5, 6 | Odpryskiwanie i beton wysokiej wytrzymałości | brak | – | Ważne od klasy C55/67, ostrzej powyżej C80/95 | projektant | średnie | mały | B10 |
| 4.3 | Zaawansowane modele obliczeniowe | brak | – | Mapa temperatury przekroju | student | małe | duży | B10 |
| 5.3 do 5.5, 5.7 | Słupy, ściany, elementy rozciągane, płyty | nie dotyczy belek | – | Inne elementy | projektant | – | – | – |

### PN-EN 1990: podstawy projektowania

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 3.2 | Sytuacja przejściowa: wykonanie i remont | brak | – | Program zna tylko belkę gotową | projektant, wykonawca | wysokie | średni | 7 |
| 6.4.3.2 | 6.10 oraz para 6.10a i 6.10b | jest | `statyka/kombinacje.ts: regulySgn` | – | projektant, student | – | – | – |
| 6.4.3.3 | Kombinacja wyjątkowa 6.11b | jest | `statyka/kombinacje.ts: regulySgn` | – | projektant | – | – | – |
| 6.4.3.4 | Kombinacja sejsmiczna 6.12b | brak | – | W Polsce wyjątkowo | projektant | małe | mały | później |
| 6.5.3 | Kombinacja charakterystyczna i quasi-stała | jest | `statyka/kombinacje.ts: REGULY_SGU` | – | projektant, student | – | – | – |
| 6.5.3 | Kombinacja częsta 6.15b | brak | `statyka/kombinacje.ts: REGULY_SGU` | Potrzebna przy sprężeniu, drganiach i rysach widocznych | projektant, student | małe | mały | B12 |
| zał. C | Niezawodność: wskaźnik β, losowanie Monte Carlo | brak | – | Dobry temat na pracę dyplomową | student | małe | średni | 19 |
| zał. D | Projektowanie wspomagane badaniami | brak | – | Jak z wyników prób wyznaczyć wartość obliczeniową | student, rzeczoznawca | małe | średni | 19 |

### PN-EN 1991: obciążenia belek

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 1991-1-1, zał. A | Biblioteka ciężarów i warstw | brak | `web/dane/Obciazenia.tsx: Obciazenia` | Dane leżą w research/dane/obciazenia.json, ekran ich nie używa | projektant, student | średnie | średni | 8 |
| 1991-1-1, 6.2, 6.3 | Obciążenie z powierzchni: kN/m² razy pasmo | brak | `schemat.ts: zObciazenie` | Użytkownik sam mnoży i sumuje, czyli robi poza programem krok, w którym łatwo o pomyłkę | projektant, student | wysokie | średni | 8 |
| 1991-1-1, 6.3.1.2 | Wartości q_k z kategorii użytkowania | częściowo | `dane/oddzialywania.ts: TABELA_ODDZIALYWAN` | Kategoria daje ψ, ale nie q_k | projektant, student | średnie | mały | 8 |
| 1991-1-1, 6.3.1.2(8) | Ścianki działowe 0,5; 0,8 i 1,2 kN/m² | brak | – | Brak podpowiedzi | projektant, student | średnie | mały | 8 |
| 1991-1-1, 6.3.1.2(10) | Redukcja α_A dla dużej powierzchni | brak | – | Brak jest po bezpiecznej stronie | projektant | małe | mały | 8 |
| 1991-1-1, 6.4 | Siły poziome na balustrady | brak | – | Dają skręcanie i zginanie boczne belki krawędziowej | projektant | średnie | średni | B11 |
| 1991-1-3 | Śnieg i zaspy | częściowo | `dane/oddzialywania.ts: TABELA_ODDZIALYWAN` | Można wpisać trapez, wartości trzeba policzyć samemu | projektant | średnie | średni | później |
| 1991-1-4 | Wiatr, także ssanie dachu | częściowo | `dane/oddzialywania.ts: TABELA_ODDZIALYWAN` | Przyjmuje wartość ujemną, nie liczy jej. Ssanie zmienia znak momentu | projektant | średnie | średni | później |
| 1991-1-6, 4.11 | Obciążenia w czasie betonowania | brak | – | Belka jako podpora szalunku, 0,75 do 1,5 kN/m² | projektant, wykonawca | wysokie | średni | 7 |
| 1991-1-7 | Uderzenie i wybuch | częściowo | `dane/oddzialywania.ts: TABELA_ODDZIALYWAN` | Jest kategoria „wyjątkowe”, bez podpowiedzi wartości | projektant | małe | średni | później |
| 1991-2 | Modele obciążeń mostów LM1 i LM2 | brak | `statyka/belka.ts: przejazd` | Przejazd osi już jest, brakuje gotowych pojazdów | projektant, student | średnie | średni | później |
| 1991-3 | Suwnice: współczynniki dynamiczne i siły poziome | częściowo | `statyka/belka.ts: przejazd` | Nacisk trzeba podać już z φ, program o to nie pyta. Siły poziome czekają na Badanie 11 | projektant, rzeczoznawca | wysokie | średni | B12 |
| 1991-4 | Silosy i zbiorniki | nie dotyczy belek | – | Dotyczy ścian i lejów | projektant | – | – | – |

### Polskie warunki techniczne i projekt techniczny

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| WT § 214 pkt 4 | Zniszczenie nieproporcjonalne do przyczyny | brak | – | Patrz ściągi, 9.10 | projektant, rzeczoznawca | wysokie | średni | 12 |
| WT § 215 ust. 1 do 3 | Stany graniczne nośności i użytkowalności | jest | `analizuj.ts: analizuj` | Drgania z ust. 3 pkt 3: Badanie 12 | projektant | – | – | – |
| WT § 216 | Teren górniczy | brak | – | Rozpełzanie i krzywizna terenu, stal klasy C | projektant, rzeczoznawca | średnie | średni | później |
| WT § 227 | Klasa odporności ogniowej R | brak | – | Bada Badanie 10 | projektant, rzeczoznawca | wysokie | mały | B10 |
| projekt techniczny § 23 pkt 1 | Schemat, założenia, obciążenia, podstawowe wyniki | jest | `web/notka/index.tsx: Notka` | – | projektant | – | – | – |
| projekt techniczny § 23 pkt 1 | Ekspertyza przy przebudowie i nadbudowie | brak | – | Brak trybu oceny istniejącej belki | rzeczoznawca | wysokie | duży | 15 |
| projekt techniczny § 23 pkt 1 | Program pomiarów ugięć | brak | – | Brak tabeli ugięć oczekiwanych na budowie | projektant, wykonawca | małe | mały | 9 |
| projekt techniczny § 24 | Rysunki konstrukcyjne | brak | – | Notka ma przekroje, nie ma rysunku zbrojenia | projektant, wykonawca | średnie | duży | 16 |
| wydanie normy | Notka podaje edycję i załącznik | jest | `web/notka/Zalozenia.tsx` | – | projektant, rzeczoznawca | – | – | – |
| PN-EN 1992-1-1:2024-05 | Druga generacja Eurokodu 2 | brak | – | Czeka na polską wersję i załącznik. Pierwsza generacja działa do 31.03.2028 | projektant, student | małe | duży | później |

### Funkcje, które mają inne programy

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| dobór | Automatyczny dobór prętów i strzemion | brak | – | Obiecany w docs/ARCHITEKTURA.md jako dobor.ts, pliku nie ma. Są tylko rady przy przekroczeniu | projektant, student | małe | średni | 14 |
| rysunek | Rysunek zbrojenia DXF lub PDF w skali | brak | – | Mają go Specbud, INTERsoft i FRILO | projektant, wykonawca | średnie | duży | 16 |
| wykaz stali | Zestawienie stali | brak | – | Bada Badanie 13 | projektant, wykonawca | średnie | średni | B13 |
| notka | Wydruk z krokami i punktami normy | jest | `web/notka/index.tsx: Notka` | – | projektant, student | – | – | – |
| notka | Eksport do edytora tekstu | brak | – | Specbud, FRILO i IDEA dają RTF lub Word | projektant, student | małe | średni | później |
| wiele belek | Wiele belek w jednym opracowaniu, pozycje | częściowo | `web/api/Projekty.tsx: Projekty` | Jest lista projektów, brak wspólnej notki i wykazu | projektant | małe | średni | 14 |
| powiązanie | Przekazanie reakcji na słup lub belkę niżej | brak | – | Ma je FRILO. Wymaga obwiedni reakcji | projektant | średnie | mały | 1 |
| etapy | Etapy budowy i belka zespolona beton-beton | brak | – | Ma je IDEA StatiCa | projektant, student | średnie | duży | 13 |
| przekroje | Dwuteowy, skrzynkowy, kątowy, trapezowy | brak | `przekroj/geometria.ts: pasmaPrzekroju` | W budowie | projektant, student | małe | średni | w toku |
| 3D | Bryła ze zbrojeniem, mapą i cięciem | jest | `web/scena/index.tsx: Scena` | – | student, projektant | – | – | – |
| załączniki | Załączniki krajowe innych państw | brak | `domyslne.ts: PARAMETRY_PL` | Wartości można zmienić ręcznie | student | małe | mały | później |
| materiały | Własny beton i stal | brak | `schemat.ts: zProjekt` | Ma je Specbud | rzeczoznawca, student | średnie | mały | 15 |

### Praca projektanta: od założeń do odbioru

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| 1. założenia | Wstępny wymiar belki z rozpiętości | brak | – | Reguły L/10 do L/18 są w research/03, ekran ich nie podpowiada | projektant, student, architekt | małe | mały | 14 |
| 2. obciążenia | Zebranie obciążeń ze stropu | brak | – | Patrz 1991-1-1 | projektant, student | wysokie | średni | 8 |
| 3. warianty | Porównanie dwóch wersji belki obok siebie | brak | – | Jest cofanie, nie ma zestawienia przed i po | projektant, student, architekt | małe | średni | 14 |
| 4. optymalizacja | Najtańszy przekrój spełniający warunki | brak | – | Po doborze zbrojenia i cenach | projektant | małe | średni | 14 |
| 5. koszt i CO₂ | Koszt oraz ślad węglowy betonu, stali i szalunku | brak | – | Ilości wynikają z modelu, brakuje cen i wskaźników z datą i źródłem | projektant, architekt | małe | średni | 14 |
| 6. architekt | Uzgodnienie: wysokość pod belką, otwory, ugięcie | brak | – | Brak karty na jedną stronę bez wzorów | architekt, projektant | małe | średni | 9 |
| 7. weryfikacja | Sprawdzenie przez drugą osobę | częściowo | `web/notka/index.tsx: Notka` | Notka jest, brak statusu, uwag i podpisu sprawdzającego | projektant, rzeczoznawca | średnie | średni | później |
| 8. budowa | Zamiana prętów na budowie | brak | – | Najczęstsze pytanie z budowy: inne średnice o tym samym polu | wykonawca, projektant | średnie | mały | 14 |
| 8. budowa | Rozdeskowanie, przerwy robocze, stemple | brak | – | Patrz 3.1.2(6) | wykonawca, projektant | wysokie | średni | 7 |
| 9. odbiór | Karta kontroli zbrojenia i odchyłki | brak | – | Lista: średnice, liczba, otulina, zakłady, strzemiona | wykonawca, projektant | średnie | mały | 16 |
| 10. istniejąca belka | Dopuszczalne obciążenie istniejącej belki | częściowo | `analizuj.ts: policzZapas` | Jest mnożnik wszystkich obciążeń razem z ciężarem. Brak odpowiedzi „ile kN/m² można dołożyć” | rzeczoznawca | średnie | mały | 15 |
| 10. istniejąca belka | Korozja, ubytek przekroju, odspojona otulina | brak | – | Nie da się zmniejszyć pola pręta ani otuliny miejscowo | rzeczoznawca | wysokie | średni | 15 |
| 10. istniejąca belka | Próbne obciążenie i porównanie z ugięciem | brak | – | Próba do zniszczenia ma już potrzebne obliczenia | rzeczoznawca, student | małe | średni | 15 |
| 11. wzmocnienie | Taśmy CFRP, płaszcz żelbetowy, dodatkowe podparcie | brak | – | Najpierw stan belki pod obciążeniem, potem nowa warstwa | rzeczoznawca, projektant | średnie | duży | 20 |

### Student i praca dyplomowa

| Punkt | Temat | Stan | Plik | Czego brakuje | Dla kogo | Ryzyko | Nakład | Kolejność |
|---|---|---|---|---|---|---|---|---|
| nauka | Obliczenia krok po kroku | jest | `web/obliczenia/Slad.tsx: Slad` | – | student | – | – | – |
| nauka | Tryb zadania: policz sam, potem porównaj | brak | – | Decyzja 14 z research/05, niewykonana | student | małe | średni | 19 |
| nauka | Linie wpływu | brak | `statyka/belka.ts: przejazd` | Obliczenia są, wykresu nie ma | student | małe | mały | 19 |
| nauka | Wykres moment-krzywizna na ekranie | częściowo | `nieliniowa/krzywa-mk.ts: krzywaMK` | Funkcja jest, żaden ekran jej nie pokazuje | student, rzeczoznawca | małe | mały | 19 |
| badanie | Próba do zniszczenia na ekranie | częściowo | `web/proba/index.tsx: Proba` | Silnik działa, widok jest pusty (w budowie) | student | małe | średni | w toku |
| badanie | Porównanie z badaniami laboratoryjnymi na ekranie | częściowo | `web/sprawdzenie/index.tsx: Sprawdzenie` | Dane i porównania są w weryfikacja/, widok jest pusty (w budowie) | student, rzeczoznawca | małe | średni | w toku |
| badanie | Szybki algorytm z eksperymentu | częściowo | `web/algorytm/index.tsx: Algorytm` | Zbiory są, algorytmu i widoku jeszcze nie ma (w budowie) | student | małe | średni | w toku |
| badanie | Badanie parametryczne: jeden parametr, wykres, CSV | brak | – | Najkrótsza droga do rozdziału pracy dyplomowej | student, projektant | małe | średni | 19 |
| badanie | Wpisanie własnej próby laboratoryjnej | brak | `materialy.ts: betonZeSredniej` | Brak pól na f_cm, f_y z rozciągania i zmierzoną krzywą | student | małe | średni | 15 |
| badanie | Generator zestawu belek | jest | `serwer/zestawy.ts` | – | student | – | – | – |
| badanie | Powtarzalność: wersja silnika i skrót danych w wyniku | brak | – | Bez tego nie da się po roku odtworzyć liczby z pracy | student, rzeczoznawca | średnie | mały | 19 |
| badanie | Wykres jako plik SVG lub PNG do pracy | brak | – | Jest tylko CSV wartości wzdłuż belki | student | małe | mały | 19 |
| badanie | Porównanie z PN-B-03264 i drugą generacją | brak | – | Częsty rozdział prac, wymaga tekstów norm | student, rzeczoznawca | małe | duży | później |

## 7. Co jest, ale w uproszczeniu

Od najgroźniejszych.

| Co | Jak jest | Jak powinno być | Kierunek błędu | Plik |
|---|---|---|---|---|
| Reakcje i uwaga o unoszeniu | Cztery te same układy co wykresy | Obwiednia reakcji | niebezpieczny | `analizuj.ts: policzStany` |
| Koniec pręta na końcu belki | Zawsze w pełni zakotwiony | Dla przegubu sprawdzane osobno, dla utwierdzenia trzeba dodać | niebezpieczny przy wsporniku | `sgn/zginanie.ts: udzialZakotwienia` |
| Rysy, naprężenia i ugięcie | Jeden układ obciążeń z największym \|M\| na całej belce | Osobny najgorszy układ dla każdego przęsła i podpory | wartości za małe: ugięcie do 92%, rysa do 21% | `statyka/kombinacje.ts: wspolczynnikiStanu` |
| Wiek betonu | Wpływa tylko na pełzanie | Także na wytrzymałość i moduł | niebezpieczny przed 28. dniem | `sgu/reologia.ts: dlugotrwale` |
| Moduł betonu | Zawsze jak dla kruszywa kwarcytowego | Poprawka na kruszywo, 3.1.3(2) | ugięcie za małe przy wapieniu i piaskowcu | `materialy.ts: wlasnosciBetonu` |
| Historia obciążenia | Wszystko działa od jednego dnia t₀ | Ciężar po rozdeskowaniu, warstwy i ścianki później | zależy od przypadku, brak przyrostu ugięcia | `sgu/reologia.ts: dlugotrwale` |
| Klasa cementu | Zawsze N | Pole wyboru S, N, R | mały, w obie strony | `sgu/reologia.ts: pelzanie` |
| Granica 0,45 f_ck | Świeci jako warunek niespełniony | Uwaga i pełzanie nieliniowe (Badanie 12) | fałszywy alarm, w przykładach B1 i B8 | `sgu/index.ts: naprezenia` |
| Szerokość półki | Liczba od użytkownika bez kontroli | b_eff z 5.3.2.1 | niebezpieczny przy zbyt szerokiej półce, na M_Rd mały | `schemat.ts: zPrzekroj` |
| Skręcanie teownika | Sam środnik | Suma prostokątów (w budowie) | bezpieczny | `sgn/skrecanie.ts: przekrojZastepczy` |
| Kombinacja wyjątkowa | γ_C = 1,4 i γ_S = 1,15 | γ_C = 1,2 i γ_S = 1,0 | bezpieczny | `statyka/kombinacje.ts: regulySgn` |
| M, V i T w jednym przekroju | Maksima z różnych kombinacji razem | Zestawy sił z jednej kombinacji | bezpieczny | `sgn/index.ts: wykorzystanieLaczne` |
| Moment nad podporą | Wartość w osi | Lico albo ścięcie wierzchołka, 5.3.2.2 | bezpieczny | `statyka/belka.ts: przypadkiPodstawowe` |
| Długość zakotwienia | Tylko α_2 | Także α_1, α_3, α_4, α_5 | bezpieczny | `sgn/zakotwienie.ts: dlugoscZakotwienia` |
| Osiadanie i temperatura w nośności | Sztywność niezarysowana | Zmniejszona przez rysy i pełzanie, 5.4(3) | bezpieczny | `statyka/belka.ts: przypadkiPodstawowe` |

## 8. Co zostawić poza programem

Tylko rzeczy, które nie są belką.

| Co | Powód |
|---|---|
| Przebicie (6.4) | Zjawisko płyty i fundamentu wokół słupa. |
| Płyty, słupy, ściany, stopy i pale (9.3 do 9.6, 9.8) | Inne elementy. Belka przekazuje im tylko reakcję, więc wystarczy obwiednia reakcji. |
| Tarcze (9.7) | Norma sama wyłącza je z belek (5.3.1(3)). Program ma je rozpoznać i odmówić. |
| Element niezbrojony (rozdz. 12) | Zginana belka bez zbrojenia niszczy się nagle po pierwszej rysie. Program słusznie zgłasza brak stali. |
| Kotwy i łączniki (2.7) | Osobna norma PN-EN 1992-4 i osobne zagadnienie. |
| Stany płaskie, stateczność budynku, stropy płaskie (zał. F, H, I) | Dotyczą tarcz, całej konstrukcji i płyt. |
| Pożar słupów, ścian i płyt (EN 1992-1-2, 5.3 do 5.5, 5.7) | Inne elementy. Belki mają własny punkt 5.6. |
| Silosy i zbiorniki (EN 1991-4) | Parcie na ściany i leje. |
| Rama przestrzenna i siatka MES całego budynku | Belka bierze z niej siły. Wystarczy wczytać M, V, T z pliku. |

**Zmiana wcześniejszych decyzji.** Raport 04 odrzucił rysunek DXF, zestawienie stali i dobór zbrojenia, bo program miał służyć do badania belki. Zleceniodawca chce teraz kompletnej aplikacji, a te trzy rzeczy dotyczą belek, więc wracają na listę. Dobór obiecuje też `docs/ARCHITEKTURA.md` (`dobor.ts`), ale takiego pliku nie ma. Zostaje zasada z raportu 04: program proponuje, a belkę zmienia człowiek.

## 9. Czy „jest” naprawdę działa

Osiemnaście funkcji uruchomiłem i porównałem ze wzorem policzonym osobno w skrypcie `[policzone]`.

| Nr | Punkt | Funkcja | Silnik | Wzór niezależny | Jednostka | Odchyłka |
|---|---|---|---|---|---|---|
| 1 | 6.1 | `nosnoscZginania` | 225,828 | 225,828 | kNm | 0% |
| 2 | 6.2.3 (6.8) | `nosnoscScinania` | 119,85 | 119,85 | kN | 0% |
| 3 | 6.2.2 (6.2) | `nosnoscBezStrzemion` | 89,1221 | 89,1221 | kN | 0% |
| 4 | 9.2.1.3 (9.2) | `przesun` | 411,3 | 411,3 | mm | 0% |
| 5 | 6.3.2 (6.30) | `nosnoscSkrecania` | 78,0887 | 78,0887 | kNm | 0% |
| 6 | 6.4.3.2, 6.3 | `obwiedniaSgn (T)` | 16,2 | 16,2 | kNm | 0% |
| 7 | EN 1990 (6.10a), (6.10b) | `obwiedniaSgn (M)` | 148,829 | 148,829 | kNm | 0% |
| 8 | 5.1.3 | `zakresSkutku (szachownica)` | 55,08 | 55,08 | kNm | 0% |
| 9 | 8.4.3, 8.4.4, 9.2.1.4 | `dlugoscZakotwienia` | 317,826 | 317,826 | mm | 0% |
| 10 | 9.2.1.1 (9.1N) | `zbrojenieMinimalne` | 2,06495 | 2,06495 | cm² | 0% |
| 11 | 4.4.1 (4.1), tabl. 4.3N i 4.4N | `otulina` | 22 | 22 | mm | 0% |
| 12 | 7.3.4 (7.8), (7.9), (7.11) | `szerokoscRysy` | 0,203745 | 0,203745 | mm | 0% |
| 13 | 3.1.4, B.1 | `pelzanie` | 2,3894 | 2,3894 | – | 0% |
| 14 | 7.4.3 | `calkujKrzywizne` | 0,758423 | 0,758447 | mm | -0,003% |
| 15 | EN 1991-3, linie wpływu | `przejazd` | 90 | 90 | kNm | 0% |
| 16 | 2.3.1.3 | `przypadek osiadania` | 85,5119 | 85,5119 | kNm | 0% |
| 17 | 2.3.1.2, EN 1991-1-5 | `krzywizna wymuszona` | 41,0457 | 41,0457 | kNm | 0% |
| 18 | 5.7 | `proba` | 224,735 | 224,735 | kNm | 0% |

Wszystkie są zgodne. Próbka obejmuje belkę prostokątną. Teownika, przejazdu kilku osi i skręcania ze ścinaniem nie sprawdzałem tu osobno, robią to testy silnika i katalog `weryfikacja/`.

## 10. Co mają inne programy

Tylko to, co przeczytałem u producenta. Brak na liście nie znaczy, że program tego nie umie.

| Funkcja | Kto ją ma | Strzemię |
|---|---|---|
| Dobór zbrojenia | Specbud, INTERsoft, RM-Zelb, FRILO, SCIA | nie |
| Rysunek zbrojenia lub podkład do CAD | Specbud, INTERsoft, RM-Zelb, FRILO (układ zbrojenia) | nie |
| Wykaz stali | Specbud | nie |
| Podpora „na belce” | Specbud | nie |
| Podpory sprężyste i przeguby w przęśle | RM-Win, FRILO | nie |
| Przekrój zmienny na długości | RM-Win, FRILO | nie |
| Szerokość półki liczona sama | FRILO | nie |
| Redystrybucja momentów | FRILO | nie |
| Zginanie ukośne | RM-Zelb, INTERsoft (EuroŻelbet), FRILO, SCIA, IDEA | nie |
| Styk betonów, belka zespolona | FRILO, IDEA | nie |
| Etapy budowy, pełzanie nieliniowe, zwichrzenie | IDEA | nie |
| Odporność ogniowa | IDEA | nie |
| Przyrost ugięcia L/500 | SCIA | nie |
| Import ciężarów, śniegu i wiatru | Specbud (z osobnym kalkulatorem) | nie |
| Skręcanie | INTERsoft (EuroŻelbet), SCIA, IDEA | tak |
| Próba do zniszczenia, rysy i naprężenia na bryle | nie znalazłem w tych programach dla zwykłej belki | tak, widok w budowie |
| Wzór z podstawieniem przy każdym warunku, na żywo | częściowo Specbud, SkyCiv | tak |

- **SkyCiv** podaje przekroje prostokątne i teowe, otulinę, rysy i raport krok po kroku. **ClearCalcs** w przejrzanej stronie wymienia belkę betonową i łączenie obciążeń między elementami, bez szczegółów.
- **Tedds:** przewodnik z 2026 r. nie opisuje zakresu belki żelbetowej, a lista obliczeń dla Eurokodów zwróciła pustą stronę. Nie wpisuję go do tabeli.
- Specbud nie wspomina o skręcaniu. To przewaga, którą warto pokazać.

## 11. Gdzie projektant zostaje sam

1. **Założenia:** program nie podpowiada wysokości z rozpiętości ani klasy betonu ze środowiska.
2. **Obciążenia:** warstwy stropu, pasmo i ścianki trzeba policzyć na kartce. Tu jest największa szansa na pomyłkę `[z pamięci]`.
3. **Wymiarowanie:** użytkownik zgaduje pręty i patrzy, czy pole zrobiło się zielone. Raport 05 ostrzega właśnie przed takim klikaniem (W091).
4. **Warianty i architekt:** nie ma zestawienia dwóch belek ani karty z wysokością, ugięciem i miejscem na otwory.
5. **Projekt techniczny:** notka zawiera to, czego żąda § 23 pkt 1: schemat, założenia, obciążenia i podstawowe wyniki `[sprawdzone]`. Brakuje rysunku z § 24.
6. **Budowa:** nikt nie odpowie na pytania „kiedy zdjąć stemple” i „czy mogę dać inne pręty”.
7. **Odbiór:** brak karty kontroli.
8. **Istniejąca belka:** przebudowa, rozbudowa i nadbudowa wymagają ekspertyzy (§ 23 pkt 1) `[sprawdzone]`. Program zna dawne stale, lecz nie zna odwiertu, korozji ani wzmocnienia.

## 12. Student i praca dyplomowa

- Najwięcej da **badanie parametryczne**: jeden suwak, wykres i plik. To gotowy rozdział pracy.
- Trzy widoki (próba, szybki algorytm, sprawdzenie) są dziś puste, choć silnik i dane w większości istnieją.
- Wynik powinien nosić **wersję silnika**. W trakcie tego badania zmieniło się siedem plików silnika, a liczby w próbach zostały te same. Bez numeru wersji nikt tego nie sprawdzi.
- Brakuje pól na zmierzone f_cm i f_y, więc własnej próby z laboratorium nie da się wpisać, choć `betonZeSredniej` już to liczy.

## 13. Luki tego badania

- **Zakres Badania 13:** nie wiem, czy obejmuje otwory w środniku, podwieszenie (9.2.5) i zakłady. Wpisałem je na swoją listę, poza otworami. Trzeba to uzgodnić przed programowaniem.
- **EN 1991-1-3 (śnieg)** pobrał się jako skan bez tekstu, więc go nie czytałem. EN 1991-2 nie otwierałem.
- **Rozporządzenie o projekcie budowlanym** czytałem w wersji ze zmianami od 19.05.2026. Kolejne zmiany weszły 5.11.2026. Nowelizacja (Dz.U. 2026 poz. 597) w § 23 dodaje tylko pkt 12 `[sprawdzone]`.
- **R3D3 i EuroŻelbet, IDEA, FRILO i SCIA** znam z opisów i podręczników. Żadnego nie uruchomiłem.
- **Druga generacja EC2:** wiem o załącznikach do istniejących konstrukcji (I), taśm CFRP (J), włókien stalowych (L) i prętów kompozytowych (R) z prezentacji współautora `[sprawdzone]`. Tekstu normy nie czytałem.
- **Koszt i CO₂:** nie szukałem cen ani wskaźników.
- **Przekroje w budowie** oceniałem po kodzie z chwili badania. Wiersze „w toku” trzeba przejrzeć po ich ukończeniu.

## 14. Źródła

- **EC2**: EN 1992-1-1:2004 z AC, tekst angielski, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf) `[sprawdzone]`
- **EC2-2**: EN 1992-1-2:2004, tekst angielski, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.2.2004.pdf) `[sprawdzone]`
- **EC0**: EN 1990:2002 z A1:2005, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1990.2002.pdf) `[sprawdzone]`
- **EC1-1**: EN 1991-1-1:2002, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.1.2002.pdf) `[sprawdzone]`
- **EC1-3**: EN 1991-3:2006, za raportem research/03, `research/03-obciazenia.md` `[sprawdzone]`
- **EC1-4**: EN 1991-1-4:2005, spis treści i wyszukiwanie, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.4.2005.pdf) `[sprawdzone]`
- **EC1-5**: EN 1991-1-5:2003, spis treści i wyszukiwanie, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.5.2003.pdf) `[sprawdzone]`
- **EC1-6**: EN 1991-1-6:2005, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.6.2005.pdf) `[sprawdzone]`
- **EC1-7**: EN 1991-1-7:2006, [adres](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.7.2006.pdf) `[sprawdzone]`
- **NA**: PN-EN 1992-1-1:2008/Ap3:2018-08, załącznik krajowy, [adres](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7859) `[sprawdzone]`
- **WT**: Warunki techniczne, Dz.U. 2026 poz. 1579, [adres](https://dziennikustaw.gov.pl/D2026000157901.pdf) `[sprawdzone]`
- **FORMA**: Zakres i forma projektu budowlanego, Dz.U. 2022 poz. 1679, tekst ze zmianami od 19.05.2026, [adres](https://kursy.ipbp.pl/wp-content/uploads/2026/05/Rozp-szczegolowy-zakres-i-forma-PB-zmiany-od-19-maja-2026.pdf) `[sprawdzone]`
- **STUFIB**: A. Pérez Caldentey, prezentacja o EN 1992-1-1:2023, stufib 17.09.2024 (plik pobrany do research/02), `research/02-materialy-sgu-nieliniowosc.md` `[sprawdzone]`
- **SPECBUD**: Specbud, Belka Żelbetowa EN, [adres](https://www.specbud.pl/programy/belka-zelbetowa-en,803) `[sprawdzone]`
- **INTER**: INTERsoft, Konstruktor: Belka żelbetowa Eurokod, [adres](https://www.intersoft.pl/cad/index.php?kup-program-cad=konstruktor-belka-zelbetowa-eurokod-pn-en) `[sprawdzone]`
- **RMWIN**: Cadsis, RM-Win i RM-Zelb, [adres](http://www.cadsis.com.pl/produkty/opis/rm-win) `[sprawdzone]`
- **FRILO**: FRILO, podręczniki DLT, DLT+ i BTM+, [adres](https://www.frilo.eu/wp-content/uploads/EN/Manuals/fl_btm_eng.pdf) `[sprawdzone]`
- **SCIA**: SCIA Engineer 22.1, Advanced Concept Training Concrete, [adres](https://eu-1.cdn77-storage.com/scia-supportstore/support/sciaengineer/manuals/MAN%20[Eng]%20SCIA22.1%20-%20Advanced%20Concept%20Training%20Concrete.pdf) `[sprawdzone]`
- **IDEA**: IDEA StatiCa Concrete, lista funkcji, [adres](https://www.ideastatica.com/support-center/idea-statica-concrete-features) `[sprawdzone]`
- **R02**: Raport 02 tego projektu, `research/02-materialy-sgu-nieliniowosc.md` `[sprawdzone]`
- **R03**: Raport 03 tego projektu, `research/03-obciazenia.md` `[sprawdzone]`
- **R04**: Raport 04 tego projektu, `research/04-narzedzia-ui.md` `[sprawdzone]`
- **R05**: Raport 05 tego projektu, `research/05-glosy-branzy.md` `[sprawdzone]`
- **R06**: Raport 06 tego projektu, `research/06-badania-laboratoryjne.md` `[sprawdzone]`
- **R07**: Raport 07 tego projektu, `research/07-algorytm-uproszczony.md` `[sprawdzone]`
- **R09**: Raport 09 tego projektu, `research/09-przekroje-belek.md` `[sprawdzone]`

## 15. Powtórzenie

```
npx tsx .tmp/14-kompletnosc/skrypty2/probka-jest.ts      # 18 funkcji kontra wzory
npx tsx .tmp/14-kompletnosc/skrypty2/milczenie.ts        # belki bez ostrzeżenia
npx tsx .tmp/14-kompletnosc/skrypty2/sgu-uklady.ts       # rysy i ugięcie w każdym układzie
npx tsx .tmp/14-kompletnosc/skrypty2/reakcje.ts          # reakcje i unoszenie
python3 .tmp/14-kompletnosc/skrypty/buduj.py             # raport, JSON i kontrola danych
```

Skrypty liczą na kopii silnika w `.tmp/14-kompletnosc/silnik2/`. Katalog `.tmp` nie trafia do repozytorium.
