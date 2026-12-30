# 08. Jak naprawdę zachowują się belki żelbetowe

Stan na 30.12.2026. Dane: [zachowanie-belek.json](dane/zachowanie-belek.json).

Oznaczenia: `[film]` = obejrzałem nagranie, `[pomiar]` = zmierzyłem na klatce, `[sprawdzone]` = otworzyłem źródło, `[obliczone]` = mój skrypt, `[z pamięci]` = bez otwartego źródła, `[wniosek]` = moja propozycja. Skróty typu CAM-PZ to identyfikatory z tabeli filmów. h to wysokość przekroju, d wysokość użyteczna, a odległość siły od podpory.

## 1. Wynik w skrócie

1. **Silnik dobrze liczy siły belek ciągłych.** Dla trzech belek dwuprzęsłowych z laboratorium próba daje 172, 153 i 205 kN, a zmierzono 167, 153 i 206 kN. W dwóch z nich zgadza się też kolejność przegubów, w trzeciej powstały prawie naraz (5.5).
2. **Bryła 3D nie pokaże jeszcze żadnej rysy od czystego skręcania.** Belka się ukręca, a pole `zarysowany` ma same zera, bo zależy tylko od momentu zginającego.
3. **Po uplastycznieniu belka załamuje się w jednym miejscu.** W pomiarze cały dalszy przyrost ugięcia to obrót w jednym przegubie. Silnik na odcinku stałego momentu rozkłada go na ok. 5 h i rysuje gładki łuk.
4. **Zmiażdżony beton zajmuje na długości 0,55 do 0,98 h.** Silnik podaje 0,08 do 0,34 h, czyli kilka razy za mało.
5. **Rysy zginające są na przemian długie i krótkie.** Długie sięgają 0,55 do 0,65 h i stoją co ok. 0,5 h, krótkie kończą się na 0,1 do 0,3 h.
6. **Rysa ukośna nie jest prostą.** Pod siłą biegnie prawie płasko, w środku ma średnio 41°, a przy prętach skręca wzdłuż nich.
7. **Bez strzemion belka pęka w najwyżej 80 ms.** Przy a/d od ok. 1,9 rysa ukośna i zniszczenie to prawie ta sama siła. Przy a/d = 1,14 belka niesie jeszcze 2,1 do 2,6 razy więcej.
8. **Sztywność skrętna po zarysowaniu spada do kilku procent.** We wzorze w podręczniku RF-CONCRETE stoi Ec zamiast Es. Silnik ma tu poprawne Es.

## 2. Filmy

Pobrałem 59 nagrań przez yt-dlp bez logowania. W tabeli jest 41 z nich, w 39 zapisach. Wszystkie wymagane układy mają co najmniej jeden film. Sześć nagrań dało najpierw błąd 403, a po zmianie formatu pobrało się poprawnie.

**Czego w filmach zabrakło:**
- **Belka utwierdzona:** tylko dwie ramy (UFU), w których słupy trzymają końce belki. Uzupełniłem to dwoma artykułami.
- **Belka teowa:** środnik CLSTU-T jest owinięty taśmą, a PG-T to belka przezbrojona. Zwykłej belki teowej ze strzemionami nie znalazłem.
- **Wspornik:** belki wspornikowe są obciążone także skręcaniem (Unioeste) albo stoją pionowo (WSP).

| Id, film | Co badano | Wymiary i zbrojenie | Oś czasu | Tempo zniszczenia |
|---|---|---|---|---|
| CAM-PZ, [film](https://www.youtube.com/watch?v=0NCKo_CTiVw) | Belka słabo zbrojona z serii Cambridge, plansza 00:17 | 63×130, dołem 2H8, fy 370, górą brak w środku, strzemiona 4 co 100 poza środkiem | **00:33** belka gładka, bez widocznych rys; **00:42** koniec prostej na wykresie, gładki łuk, ugięcie ok. 12 mm; **00:48** jedna szeroka rysa w 0,425 L; **00:51** beton miażdży się nad tą samą rysą, belka załamuje się | powolne, ok. 9 s filmu od płynięcia do zmiażdżenia |
| CAM-PRZ, [film](https://www.youtube.com/watch?v=3xw9_33uNJA) | Belka przezbrojona z serii Cambridge | 63×130, dołem 2H12, fy 530, górą 2H8, fy 370, strzemiona 4 co 100 w odcinkach ścinania | **00:50** wyraźne ugięcie, rysy ledwo widoczne; **00:55** beton miażdży się na lewo od środka | nagłe, bez szerokich rys |
| CAM-SC, [film](https://www.youtube.com/watch?v=GHMCG4fUUpM) | Jak CAM-PRZ, ale lewy odcinek bez strzemion | 63×130, dołem 2H12, fy 530, górą 2H8, strzemiona brak po lewej | **00:40** belka cała, prawie bez zmian; **00:42.6** rysa od lewej siły do podpory, odłamany kawałek podskakuje (12 kN) | nagłe, najwyżej 2 klatki (80 ms) |
| UDES-PZ, [film](https://www.youtube.com/watch?v=UtFPvK8kkR8) | Sherbrooke, belka słabo zbrojona, obok obrazu wykres moment-krzywizna | nie podano | **00:24** 80 kN, brak rys; **00:27** pierwsze 3 rysy, wysokość 0,25-0,40 h (120 kN); **00:33** 4 rysy główne, 0,30-0,55 h (120 kN); **00:39** 4 główne i pierwsze krótkie wtórne (160 kN); **01:24** nadal te same 4 główne (0,56-0,65 h), wtórnych 5 (480 kN); **01:33** załamanie wykresu (540 kN); **01:54** łuska przy górnej krawędzi (560 kN); **02:06** klin betonu odpada (560 kN) | powolne, plateau trwa ok. 30 s filmu |
| UDES-NZ, [film](https://www.youtube.com/watch?v=mj4KTdPiaz8) | Sherbrooke, belka niezbrojona | nie podano | **00:39** 32,5 kN, belka cała; **00:42** jedna rysa przez całą wysokość (37 kN) | nagłe |
| LTH-1, [film](https://www.youtube.com/watch?v=qYPFLHUVhds) | Lund, jeden pręt, bez strzemion | nie podano | **01:05** jedna rysa pod siłą; **01:15** ta sama rysa rośnie; **01:30** sięga góry; **01:35** belka w dwóch kawałkach | ok. 30 s filmu, cały czas jedna rysa |
| TES-F, [film](https://www.youtube.com/watch?v=3M9Njq7LGzg) | Tesalia, belka FLEXURE | 120×200, dołem 2f12, górą 2f10, strzemiona 8 co 150 | **02:37** belka cała; **02:46** klin między siłami, rysy tylko w środku (73,4 kN) | powolne |
| TES-S, [film](https://www.youtube.com/watch?v=3M9Njq7LGzg) | Tesalia, belka SHEAR: dwa razy więcej prętów, a siła mniejsza | 120×200, dołem 4f12, górą 2f10, strzemiona 8 co 90 tylko w środku | **03:31** belka cała; **03:57.7** włoskowata rysa ukośna, najwyżej 2 klatki; **03:40** jedna rysa od siły do podpory (56,5 kN) | nagłe, rysa powstaje w ok. 70 ms |
| PROFH, [film](https://www.youtube.com/watch?v=dbawcyjAhSI) | Sześć belek 6 x 10 cali | 152×254, dołem 2#3 / 3#3 / 2#6 / 2#6 / 2#8 / 2#8, strzemiona #3 co 203 / 203 / 914 / 457 / 457 / 102 mm | **01:50** belka 1, rysy w środku; **02:00** belka 1: dwie proste połowy i załamanie (53 kN); **03:00** belka 2 (71 kN); **04:00** belka 3, strzemiona co 3,6 h (69 kN); **04:50** belka 4, strzemiona co 1,8 h (62 kN); **06:00** belka 5, oderwany koniec nad podporą | 1 i 2 powolne, 3 do 5 nagłe |
| OSU, [film](https://www.youtube.com/watch?v=hjeK_ljW9dM) | Tyler Ley, trzy kamery i zwolnienie | nie podano | **00:35** równe rysy między siłami; **00:55** rysy szerokie, u góry rozwidlone; **01:00** u góry obok prawej siły | powolne, samo miażdżenie nagłe |
| SEL-481, [film](https://www.youtube.com/watch?v=IWnqobK0MKI) | Reykjavik, seria bez strzemion, ρ 1,31-1,55%, a/d = 4.81 | h = 105, strzemiona brak | **01:36** belka A cała; **02:00** rysa od siły ukośnie, dalej wzdłuż pręta | nagłe |
| SEL-281, [film](https://www.youtube.com/watch?v=mMh8ycI746w) | Reykjavik, seria bez strzemion, ρ 1,31-1,55%, a/d = 2.81 | h = 164, strzemiona brak | **05:52** belka C, rysy prostopadłe; **09:04** belka C, prawa strona; **10:08** belka C, lewa strona | nagłe |
| SEL-186, [film](https://www.youtube.com/watch?v=DPQIpT1ZvXY) | Reykjavik, seria bez strzemion, ρ 1,31-1,55%, a/d = 1.86 | h = 236, strzemiona brak | **03:30** belka B, rysy w środku; **04:15** belka B, prawa strona; **05:15** belka B, druga rysa po lewej od podpory do siły | nagłe |
| SEL-114, [film](https://www.youtube.com/watch?v=iWjIY6_DqGA) | Reykjavik, seria bez strzemion, ρ 1,31-1,55%, a/d = 1.14 | h = 335, strzemiona brak | **00:54** rysy w środku; **01:48** lewa strona; **02:42** obie strony, siła dalej rośnie; **05:24** koniec | rysa wcześnie, zniszczenie dużo później |
| PUR, [film](https://www.youtube.com/watch?v=HQfw95fD4yY) | Purdue, Small Beam C-1. Na rysach wpisana siła w kip | strzemiona film nie podaje | **00:00** rysy ukośne po obu stronach, podpisy 18-40 kip; **00:12.6** ostatnia klatka przed zniszczeniem; **00:14.4** otwiera się lewa rysa, odspojenie wzdłuż pręta; **00:19.8** kruszy się beton przy sile | nagłe |
| TOR-2P, [film](https://www.youtube.com/watch?v=9ch5fUjCPH4) | Toronto, belka 1200 mm | 300×1200, strzemiona #3 co 235 | **00:40** rysy górne nad podporą środkową (1950 kN); **00:44** rysa wschodnia wg opisu (1973 kN); **00:48** rysa zachodnia wg opisu przy 2179 kN; **01:28** największa siła (3115 kN); **02:08** huk pękającego strzemienia wg opisu (2887 kN); **02:32** drugie strzemię, siła spada schodkami (2750 kN) | stopniowe, spadek o 12% w schodkach |
| UFU-S, [film](https://www.youtube.com/watch?v=ZRuidWtPGWc) | Uberlândia, rama ze strzemionami | nie podano | **00:00** rysy narysowane w belce i nad słupami; **00:01.1** otwiera się rysa od siły do naroża słupa | nagłe, 1 do 3 klatek |
| UFU-B, [film](https://www.youtube.com/watch?v=p9kLlqj2-5g) | Uberlândia, rama P1-A-b bez strzemion | 150×300, dołem 4f12,5, strzemiona brak | **00:12** pierwsze rysy; **00:19** rysy ukośne po obu stronach; **00:27** także rysy w narożach nad słupami | zniszczenia nie widać |
| JCU, [film](https://www.youtube.com/watch?v=lv5RVP_72bw) | James Cook, dwie belki 150 x 250 i wykresy | 150×250, dołem A 2N12, B 3N12 | **wykres B** 3N12 bez strzemion (76 kN); **wykres B** ugięcie trwałe 5 z 21 mm; **wykres A** 2N12, ok. 5 mm (26 kN); **wykres A** ok. 19 mm (57 kN); **wykres A** koniec przy 95 mm (61 kN) | A powolne, B nagłe |
| TCD, [film](https://www.youtube.com/watch?v=0qvGId5p2Pk) | Trinity College | 100×200, dołem 2T12, strzemiona nie podano | **05:38** rysa ukośna i wzdłuż pręta (44,6 kN) | nagłe |
| BUAP, [film](https://www.youtube.com/watch?v=dxYXmenZB64) | Puebla, strzemiona co 2 h, czyli za rzadko | strzemiona co 2 h | **07:00** brak rys ukośnych; **07:28** od prawej siły do prawej podpory; **08:24** dwie gałęzie, szeroko otwarte | ok. minuty od rysy do końca |
| UNI-16, [film](https://www.youtube.com/watch?v=kcyjqmGiagY) | Unioeste 2016 | 6f10 górą, 2f20 dołem | **01:31** rysy ukośne na boku i górze, najgęściej przy utwierdzeniu; **04:46** rysy na całej długości; **05:12** otwiera się rysa przy wolnym końcu; **05:25** odpada bryła naroża | nagłe na końcu, wcześniej długie przybywanie rys |
| UNI-14, [film](https://www.youtube.com/watch?v=KOkKNpqojfk) | Unioeste 2014 | 3f16 górą, 2f16 dołem | **02:50** pierwsze rysy przy utwierdzeniu; **03:58** na przeciwnym boku nachylenie odwrotne; **05:40** widoczny obrót ramienia; **06:48** ta sama rysa biegnie przez bok i górę | stopniowe |
| UNI-18, [film](https://www.youtube.com/watch?v=GLSLmjq_5ZQ) | Unioeste 2018, siła 684 kg | nie podano | **03:00** pierwsze rysy przy utwierdzeniu; **05:24** rysy ukośne na boku; **09:36** tuż przed zniszczeniem; **10:12** ukręcona przy ramieniu, bryły odpadły (6,7 kN) | nagłe na końcu |
| UNI-22, [film](https://www.youtube.com/watch?v=aNvg0d6ZSGQ) | Unioeste 2022 | 3f12,5 górą, 2f12,5 dołem | **00:10** czujnik pod siłą: 14,76 mm; **00:18** rysy przechodzą z boku na górę bez przerwy na krawędzi | zniszczenia nie widać |
| NCNU, [film 1](https://www.youtube.com/watch?v=Q4eLz11UVaE), [film 2](https://www.youtube.com/watch?v=WiFcrl-5-iU) | Tajwan, belka pełna B22 i skrzynkowa C-083-11 | nie podano | **00:05.0** B22, wybuchowe odpadnięcie otuliny; **00:04.0** C-083-11, to samo | nagłe, otulina odpada w mniej niż 0,5 s |
| CLSTU-T, [film](https://www.youtube.com/watch?v=gYOPyfTlYH0) | Belka teowa ze środnikiem owiniętym taśmą FRP | nie podano | **00:03** belka cała; **00:04.1** rysa ukośna w środniku, płaska w półce, dochodzi do siły | nagłe |
| PG-T, [film](https://www.youtube.com/watch?v=WoW5QoGFDPA) | Politechnika Gdańska, przezbrojona, przekrój z półką | nie podano | **00:51** rzadkie pionowe rysy tylko w środniku; **00:54** zmiażdżona półka i środnik | nagłe |
| YAW, [film](https://www.youtube.com/watch?v=z4x5ADUxO_4) | LL Yaw, zbrojenie dużo ponad granicę | nie podano | **00:32** pęknięcie przy górnej krawędzi obok płyty; **01:04** klin odspaja się od góry; **02:00** klin oddzielony | powolne, próba sterowana przemieszczeniem |
| DTU-F, [film](https://www.youtube.com/watch?v=MEVe6_MD-GQ) | DTU, 36 s wokół siły największej | nie podano | **00:21.6** gęste rysy po stronie rozciąganej; **00:23.4** początek, przy sile największej; **00:34.2** długi odprysk | ok. 10 s filmu |
| DTU-S, [film 1](https://www.youtube.com/watch?v=mWoD2I3rXic), [film 2](https://www.youtube.com/watch?v=nhmksMiUHpg) | DTU, belki z prętami 12 mm bez strzemion | nie podano | **01:13.3** 3f12: rysa pojawia się między dwiema klatkami; **00:57.6** drugi film: płasko u góry, w dół do pręta, wzdłuż pręta do końca belki | nagłe, najwyżej 80 ms |
| WSP-1, [film](https://www.youtube.com/watch?v=Wx8Gs5u4KBg) | Wspornik z bloku, siła od lewej | nie podano | **04:46** pierwsza rysa u nasady po stronie siły; **05:38** druga i trzecia rysa; **07:22** rysy zakrzywiają się ku ściskanemu narożu; **09:32** trzy, cztery łuki | powolne |
| WSP-2, [film](https://www.youtube.com/watch?v=_OGrSJJdVjs) | Odwrócone T, siła u góry | nie podano | **04:26** brak rys; **04:54** pozioma rysa u nasady; **05:36** cały pręt obraca się jak sztywny wokół nasady | powolne |
| PWR-KW, [film 1](https://www.youtube.com/watch?v=wS4lWhHlGjU), [film 2](https://www.youtube.com/watch?v=rYG-A0yAx_0) | Politechnika Wrocławska | nie podano | **00:00** rysy ukośne w prawym wsporniku; **00:15** klin przy narożu słupa; **cz. 2 00:22** widać pręty | stopniowe |
| PROP-I, [film](https://www.youtube.com/watch?v=aOTBWfIa2fQ) | Belka dwuteowa częściowo sprężona I181i | nie podano | **00:44** kilka równoległych rys w środniku (489 kN); **00:54** jedna rysa zaczyna dominować (572 kN); **01:05** otwiera się jedna (610 kN) | stopniowe |
| UPC-DIC, [film](https://www.youtube.com/watch?v=nEDqIAJ6qTE) | Barcelona, pole odkształceń | nie podano | **etap 1** brak rysy ukośnej (66,8 kN); **etap 2** rysa ukośna (90,4 kN); **etap 3** szczyt (130,9 kN); **etap 6** po szczycie (100,5 kN) | stopniowy spadek |
| BOR, [film](https://www.youtube.com/watch?v=FmosM_-Ko8A) | Bordeaux, belka po odciążeniu | nie podano | **00:42** duże ugięcie; **00:45** u góry obok prawej siły; **00:57** belka zostaje wygięta | powolne |
| DK-TL, [film](https://www.youtube.com/watch?v=KMiDc3rLqBE) | Gładki łuk aż do zniszczenia | nie podano | **00:24** gęste rysy w środku; **00:36** 15 rys, jedna szersza; **00:38** belka w kształcie litery V | poklatkowy, czasu nie oceniam |
| TOR-4M, [film](https://www.youtube.com/watch?v=VQ2_tBF8mBs) | Toronto, h = 4 m, film poklatkowy | h = 4000 | **02:44** początek obciążania; **03:02** rysa o małym nachyleniu; **03:20** od siły płasko, potem w dół do podpory | poklatkowy |

**Odrzucone po obejrzeniu:** SCoYu2iELR0 (same slajdy), Kr_LO7snvbg (kompozyt węglowy), Ods-_RJVKd0 (belka z FRP), WIQKSG8qf5w (drgania kamery), wD89S0tjiY0 (za mało danych). **Pobrane, ale nieobejrzane:** 5SxlzedTrpI, SdpjUunqel4, yK_0SAaXW-4, 6YxD118Dx9s, JGFjg6pVqPA, K7uaHmwDT9A, wnPLltaaOZU, dUWDPizMLl8, 6ycbDCnoO8M, zn3-VM9Eurw. Na nich niczego nie opieram.

## 3. Pomiary z obrazów

**Sposób.** Na klatkę nakładałem siatkę pikseli, odczytywałem punkty i przeliczałem je skryptem. Miarą była wysokość belki na tej samej klatce. Dokładność to ±0,03 h dla długości i ±3° dla kątów, gdy kamera stoi na wprost. Przy skręcaniu kamera stała z ukosa, więc kąty mają ±10°. Belkę z Toronto wyprostowałem po tarczach pomiarowych, z błędem kontrolnym 4 mm. Założyłem ich raster 300 mm.

### 3.1. Rysy prostopadłe `[pomiar]`

| Belka, chwila | Wysokość głównych | Wysokość krótkich | Rozstaw głównych | Rozstaw wszystkich |
|---|---|---|---|---|
| UDES-PZ, 0,86 siły niszczącej | 0,56-0,65 h | 0,12-0,28 h | 0,48 h | 0,22 h |
| UDES-PZ, po uplastycznieniu | 0,66-0,72 h | jedna urosła do ok. 0,45 h | 0,46 h | - |
| SEL-186, przed ścięciem | 0,50-0,56 h | 0,20-0,33 h | 0,53 h | 0,31 h |
| TES-F, po zmiażdżeniu | 0,49-0,76 h | 0,32 h | 0,37 h | 0,24 h |
| OSU, po zmiażdżeniu | - | - | 0,47 h | - |
| DK-TL, tuż przed końcem | najwyższa 0,56 h | - | - | 0,32 h |

Przyrost w UDES-PZ: przy 0,21 siły niszczącej są już wszystkie 4 rysy główne w kadrze. Potem do 0,86 dochodzą tylko krótkie, a główne rosną z ok. 0,5 do 0,6 h.

![Przyrost rys, Sherbrooke](../.tmp/08-belki/pom/przyrost.jpg)

### 3.2. Rysy ukośne `[pomiar]`

| Belka | a/d | Środek wysokości od siły | Kąt w środku | Rzut poziomy, od siły do prętów |
|---|---|---|---|---|
| SEL-481 | 4,81 | 1,22 h | 22° | 2,2 h |
| TES-S | 3,0 | 1,12 h | 39° | 2,0 h |
| SEL-281, lewa i prawa | 2,81 | 0,49 h i 0,58 h | 59° i 33° | 1,4 h i 1,3 h |
| SEL-186 | 1,86 | 0,70 h | 26° | 1,5 h |
| PUR | nie podano, a/h = 1,78 | 0,80 h | 66° | 1,2 h |
| **Średnio** | | **0,82 h** | **41°** | **1,6 h** |

- **Pierwsze rysy są bardziej strome niż ostatnia.** W SEL-186 pierwsze mają 49° i 37°, a niszcząca 29° i 27°.
- **Wierzchołek idzie w górę razem z siłą.** W PUR sięga 0,50 h przy 24 kip, 0,67 h przy 30, 0,84 h przy 35 i 0,89 h przy 40.
- **Belka teowa (CLSTU-T):** 27° w środniku i 18° w półce. Taśma zmienia przebieg w środniku, więc pewny jest tylko kąt w półce.
- **Toronto ze strzemionami:** główna rysa 39°, druga 34°. Pozostałe na dole co 0,14 h. Szerokości wpisane na belce: główna 4,5 do 8,5 mm, pozostałe 0,05 do 0,30 mm.

![Rysa ukośna przed zniszczeniem i po nim, Purdue](../.tmp/08-belki/pom/HQfw95fD4yY_14.6_siatka.jpg)

### 3.3. Siła przy rysie ukośnej i przy zniszczeniu, bez strzemion `[film]`

| a/d | V rysy / V niszcząca, kolejne belki |
|---|---|
| 4,81 | 1,00; 1,00; 0,98 |
| 2,81 | 0,96; 0,90; 0,71 |
| 1,86 | 1,00; 0,86; 1,00 |
| 1,14 | 0,38; 0,47 |

### 3.4. Zmiażdżenie i przegub `[pomiar]`

| Belka | Długość zmiażdżenia | Głębokość | Długość przegubu |
|---|---|---|---|
| UDES-PZ, początek | 0,55 h | 0,11 h | - |
| OSU | 0,72 h | 0,23 h | - |
| PROFH, belka 1 | 0,78 h | 0,29 h | 0,84 h |
| TES-F | 0,98 h, odspojenie do 1,5 h | 0,29 h | - |
| Belki utwierdzone NN i NC, [PMC12639117](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12639117/) `[sprawdzone]` | - | - | 202 i 212 mm, czyli 0,81 i 0,85 h |

### 3.5. Linia ugięcia `[pomiar]`

Belka CAM-PZ stoi na czarnym tle, więc jej dolną krawędź odczytałem automatycznie, z dokładnością poniżej 1 piksela (1,9 mm).

| Czas | Ugięcie | Kształt |
|---|---|---|
| 00:39 | 7,0 mm | gładki łuk |
| 00:42 | 12,0 mm | początek uplastycznienia |
| 00:48 | 25,3 mm | łamana pasuje 4 razy lepiej niż parabola |
| 00:51,5 | 34,8 mm | dwie prawie proste połowy |

Przyrost od 00:42 do 00:51,5 to czysty obrót o 48 mrad w x = 0,425 L. Długości przegubu nie da się tu odczytać dokładniej niż „najwyżej 2,5 h". W PROFH obrót na końcu próby to ok. 119 mrad.

Nie każda belka załamuje się od razu. DK-TL i OSU z wieloma szerokimi rysami trzymają gładki łuk prawie do zmiażdżenia.

### 3.6. Skręcanie `[pomiar]`

| Miejsce | Kąt rys do osi belki |
|---|---|
| Daleko od utwierdzenia | 40-52° |
| Przy utwierdzeniu, gdzie działa też zginanie | 45-71°, zwykle ponad 59° |
| Rysa niszcząca | 27° (UNI-14) i 35° (UNI-16) |

- **Rozstaw:** ok. 0,6 h.
- **Przebieg:** rysa przechodzi przez krawędź na górę bez przerwy (UNI-22 00:18). Na przeciwnym boku pochyla się odwrotnie (UNI-14 03:58).
- **Kąt obrotu:** przed zniszczeniem poniżej ok. 2°, czyli niewidoczny. Po ukręceniu 10 do 20° (UNI-18), z niepewnością ±50% przez perspektywę.

### 3.7. Tempo zniszczenia `[film]`

| Przypadek | Czas |
|---|---|
| Ścinanie bez strzemion: CAM-SC, DTU-S, TES-S | rysa między klatkami, najwyżej 80 ms |
| Rama ze strzemionami, UFU-S | 1 do 3 klatek, najwyżej 100 ms |
| Skręcanie belek sprężonych, NCNU | otulina odpada w mniej niż 0,5 s |
| Zginanie po uplastycznieniu | od kilku do kilkudziesięciu sekund filmu |

Czas zginania zależy od prędkości siłownika, więc w programie trzeba go oprzeć na ugięciu, a nie na sekundach.

## 4. Co dzieje się przy każdym układzie podpór

| Układ | Pierwsza rysa | Następne | Przeguby | Końce i podpory |
|---|---|---|---|---|
| Swobodnie podparta, siła w środku | pod siłą, od dołu | na boki, przy podporach pochylone ku sile | jeden, pod siłą | koniec obraca się, wystający kawałek idzie w górę |
| Swobodnie podparta, dwie siły | gdziekolwiek między siłami, od dołu | najpierw między siłami, potem w odcinkach ścinania | jeden, w przypadkowym miejscu między siłami | jak wyżej |
| Swobodnie podparta, obciążenie równomierne | w środku, od dołu | na boki, ukośne przy podporach | jeden, w środku | jak wyżej. `[wniosek]`, filmu nie znalazłem |
| Wspornik | u nasady, po stronie rozciąganej, zwykle u góry | dalej od nasady, zakrzywione ku ściskanemu narożu | jeden, u nasady | wolna część obraca się prawie jak sztywna (WSP-2 05:36) |
| Belka z wspornikiem | nad podporą, od góry | w przęśle od dołu | nad podporą albo w przęśle | przy sile na wsporniku druga podpora może ciągnąć belkę w dół `[wniosek]` |
| Dwuprzęsłowa | wg obliczeń nad podporą środkową, od góry | w przęsłach od dołu, ukośne po obu stronach podpory | dwa rodzaje: podpora i przęsła, kolejność zależy od zbrojenia | nad podporą środkową bez obrotu przy symetrii |
| Obustronnie utwierdzona | u utwierdzeń od góry albo w środku od dołu | w drugim z tych miejsc | trzy: dwa u utwierdzeń, jeden w przęśle | końce się nie obracają |
| Skręcanie | ukośna na szerszym boku | spirala na wszystkich ściankach | brak, belkę niszczy jedna spirala | obrót jest zerem na podporze, która go blokuje |

**Belka dwuprzęsłowa w laboratorium nie zawsze pęka najpierw nad podporą.** W [PMC8509602](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8509602/) podpora stała na podatnej podkładce i w 4 z 6 belek pierwsza rysa powstała w przęśle, w jednej równocześnie, a w jednej nad podporą. Autorzy sami podają tę przyczynę. `[sprawdzone]`

## 5. Sztywność i odkształcenia

### 5.1. Zginanie po zarysowaniu

- Wzór: κ = ζ·κII + (1 − ζ)·κI, ζ = 1 − β·(Mcr/M)², PN-EN 1992-1-1, (7.18) i (7.19). Silnik już go ma.
- UDES-PZ: po zarysowaniu nachylenie wykresu to 0,71 początkowego, a po uplastycznieniu 0,5% nachylenia po zarysowaniu. `[pomiar]`
- Belki utwierdzone NN i NC: EIef/EIg od ok. 0,23 do 0,32 `[sprawdzone]`, PMC12639117. Tekst i tablica 11 podają tam nieco różne wartości.

### 5.2. Skręcanie po zarysowaniu

**Przed rysą:** K = 0,30·Ecm·It, Model Code 1990, cytowany w [IJCE 13(3)](https://ijce.iust.ac.ir/article-1-770-en.pdf) `[sprawdzone]`. Dla rysy od zginania 0,10 i od skręcania 0,05 `[z pamięci]`, w źródle ich nie znalazłem.

**Po rysie**, kratownica pod 45°, strzemiona pionowe:

> K = 4·Es·Ak² / ( uk²/Asl + uk/(Asw/s) + 4·(Es/Ec)·uk/tef )

Asw to jedno ramię, Asl suma prętów podłużnych, Ak i uk pole i obwód linii środkowej ścianki.

**Skąd wiem, że ma być Es.** Wzór w podręczniku [RF-CONCRETE](https://www.dlubal.com/fr/webfile/003209/3866752/rf-concrete-members-manual-en.pdf?hash=4f967d5eb9ff75b834caf53f4f5b588c6238ad37), str. 47, ma na początku Ec. Wyprowadziłem go z energii kratownicy i wychodzi Es. Potwierdza to rys. 2.27 na str. 46: belki tracą sztywność do ok. 3 do 5%, a z Es wychodzi 2,5 do 3,0%, z Ec tylko 0,4%. `[obliczone]`

**Ile zostaje według źródeł** (za IJCE) `[sprawdzone]`: 5% (Priestley), poniżej 10% (Pillai i Menon), najwyżej 20% (AS 5100), ok. 25% (przewodnik do EN 1992-2). Rozrzut jest duży, bo wynik zależy od zbrojenia i od tego, czy mowa o belce tuż po rysie, czy przed zniszczeniem.

**Belka startowa programu**, 300×500, strzemiona φ8 co 150: przed rysą 28,9 MNm², w pełni zarysowana 1,1 MNm². Silnik podaje 27,7 MNm² i obrót 1,3 mrad/m przy rysie, 16 mrad/m przy nośności. `[obliczone]`

### 5.3. Ścinanie

- **Bez rys**, siła w środku belki swobodnej: wV/wM = 2,88·(h/L)². Dla L/h = 5 to 11,5%, dla 12 to 2%. Wspornik z siłą na końcu: 0,72·(h/L)². `[obliczone]`, ν = 0,2, κ = 5/6.
- **Po rysie ukośnej** zostaje 30 do 40% sztywności ścinania, przy płynących strzemionach ok. 10%. [PMC10342483](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10342483/) `[sprawdzone]`, belki dwuteowe o środniku 100 mm.
- **Wzory z tej pracy**, (3) i (14) do (17):
  - Ku = n·ρv·cot²θ / (1 + n·ρv/sin⁴θ) · Ec·Av
  - θ = arctg[ ((1 + 1/(4n·ρs)) / (1 + 1/(n·ρv)))^0,25 ]
  - Kef = Ku + ((Vu − V)/(Vu − Vcr))³·(Ke − Ku), nie więcej niż Ke
  - Vcr = 0,17·√fc'·bw·d, Vu = Vcr + ρv·fyv·bw·dv·cotθ
- **Zakres ważności:** belki ze strzemionami i rysami ukośnymi. Bez strzemion wzór daje zero.
- **Kiedy to widać:** ponad ok. 5% ugięcia przy L/h poniżej 8. W cienkich środnikach po zarysowaniu ponad 30% (praca cytowana tamże).

### 5.4. Ugięcie trwałe

- **Po uplastycznieniu:** wtrwałe ≈ wmax − wy·P/Py. Belka utwierdzona REF z [PMC13503886](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC13503886/): wzór daje 151 mm, zmierzono 157,5 mm z 169,4 mm. `[sprawdzone]` `[obliczone]`
- **Bez uplastycznienia:** 5 z 21 mm, czyli 24% (JCU, belka B). To jeden pomiar, nie reguła.
- **BOR po odciążeniu:** wygięcie 0,25 h, czyli L/43. `[pomiar]`

### 5.5. Silnik na zbadanych belkach `[obliczone]`

Funkcja `probaModelu`, średnie wytrzymałości, stan kodu z 30.12.2026 03:17.

| Belka | Siła: silnik / pomiar | Ugięcie końcowe | Uwagi |
|---|---|---|---|
| BN1, dwuprzęsłowa | 172 / 167 kN | 16,6 / 12,1 mm | podpora płynie przy 152 / 154 kN |
| BN2 | 153 / 153 kN | 20,1 / 19,3 mm | podpora 111 / 119, przęsło 142 / 138 kN |
| BN3 | 205 / 206 kN | 13,9 / 19,3 mm | przęsło 177 / 129, podpora 195 / 153 kN |
| TES-F | 73,2 / 73,4 kN | - | fy przyjęte 550 MPa |
| TES-S, bez strzemion | 60,8 / 56,5 kN | - | przed zmianą modelu ścinania 52,1 |
| JCU B, bez strzemion | 65,7 / 76 kN | 16,5 / 21 mm | fcm i fy przyjęte |
| JCU A | 48,3 / 61 kN | 64 / 95 mm | stal pewnie mocniejsza niż przyjęte 550 MPa |
| CAM-PZ | - | 37,8 / 34,8 mm | uplastycznienie 11,6 / 12 mm |

**Uwaga dla porównań z laboratorium:** gdy podaje się zmierzone fcm i Ecm, trzeba też przeliczyć εc1. Bez tego wykres betonu schodzi poniżej zera i silnik zgłasza zniszczenie przy pierwszej rysie. Nowa funkcja `betonZeSredniej` liczy εc1 sama, ale nie przyjmuje zmierzonego Ecm.

## 6. Luki

- **Obciążenie równomierne:** żadnego filmu. Wnioski dla niego pochodzą z obliczeń.
- **Kąt obrotu przy skręcaniu:** zmierzony tylko zgrubnie.
- **Wyboczenie prętów ściskanych:** na żadnym filmie nie jest wyraźnie widoczne. Nie rysować go.
- **Zerwanie pręta:** brak nagrania, na którym widać je na pewno. LTH-1 kończy się rozdzieleniem belki, ale pręta nie widać.
- **Większość filmów** nie podaje pełnych wymiarów i zbrojenia. Do porównania sił nadają się TES, JCU i belki z PMC8509602.
- **Wymiary DTU-S:** plansza końcowa mówi o betonie lekkim, więc do kalibracji siły się nie nadaje.
- **Nie otworzyłem:** raportów Lamperta i Leonhardta. Znam je tylko z cytowań.
- **Prawa do filmów:** tylko TES ma w opisie licencję CC. Klatek nie pokazywać w programie, wystarczą linki.

## 7. LISTA WYMAGAŃ

**F** = fizyka, ma wynikać z obliczeń. **S** = tylko schemat, trzeba go podpisać jako schematyczny. Przy **F+S** obliczona jest wielkość, a schematyczne jest dokładne miejsce albo kształt.

### Rysy od zginania

**W1. Pierwsza rysa powstaje tam, gdzie |M|/Mcr jest największe, po stronie rozciąganej.** F
- Dowód: UDES-PZ 00:27, WSP-1 04:46.
- Jak: stacja z największym |M|/Mcr. Między dwiema siłami wszystkie przekroje są równe, wtedy środek.
- Sprawdź: `x` pierwszego zdarzenia `zarysowanie` = położenie maksimum. Przy M < 0 rysa od góry.

**W2. Wierzchołek długiej rysy nie dochodzi do osi obojętnej.** F+S
- Dowód: 0,55-0,65 h pod obciążeniem, 0,66-0,76 h po uplastycznieniu (3.1).
- Jak: wysokość = 0,9·(h − x), po uplastycznieniu 0,95·(h − x), x z `yOsi`.
- Sprawdź: dla belki o x = 0,3 h wychodzi 0,63 h. Żadna rysa od zginania nie przecina osi obojętnej.

**W3. Rysy są na przemian długie i krótkie.** S
- Dowód: UDES-PZ 01:24: długie co 0,48 h, między nimi krótkie po 0,12-0,28 h.
- Jak: numer rysy parzysty = długa, nieparzysty = krótka, 0,2 h ± 0,08 h ze stałego ciągu.
- Sprawdź: dwie sąsiednie nigdy nie są obie długie. Rozstaw wszystkich = `rozstawRys`.

**W4. Rysy główne powstają wcześnie, potem tylko się otwierają.** F+S
- Dowód: UDES-PZ: komplet 4 rys głównych przy 0,21 siły niszczącej. Do 0,86 dochodzą tylko krótkie.
- Jak: położenia wyznaczyć raz dla belki, od siły zależy tylko widoczność, wysokość i szerokość.
- Sprawdź: przesunięcie suwaka siły nie przesuwa żadnej istniejącej rysy.

**W5. Po zarysowaniu ugięcie rośnie szybciej, po uplastycznieniu prawie bez wzrostu siły.** F
- Dowód: UDES-PZ: nachylenia 1 : 0,71 : 0,004.
- Jak: wzory (7.18), (7.19) i prawo moment-krzywizna.
- Sprawdź: wykres siła-ugięcie ma dwa załamania, przy Mcr i przy My.

### Uplastycznienie i zmiażdżenie

**W6. Po uplastycznieniu belka to dwie prawie proste części i przegub.** F+S
- Dowód: CAM-PZ 00:42-00:51,5: cały przyrost to obrót 48 mrad w jednym miejscu. PROFH 02:00.
- Jak: obrót z obliczeń (`przeguby[].obrot`) skupić na długości 0,8 h, a poza nią zostawić krzywiznę z chwili uplastycznienia. Suma obrotów się nie zmienia.
- Sprawdź: ponad 90% przyrostu obrotu leży na odcinku 2,5 h.

**W7. Między dwiema siłami powstaje jeden przegub, a po uplastycznieniu otwierają się tylko 1-2 rysy przy nim.** S
- Dowód: CAM-PZ 0,425 L, TES-F 0,44 L, UDES-PZ obok środka. DTU-F 00:25: po zmiażdżeniu otwierają się dwie rysy.
- Jak: miejsce stałe dla danej belki, np. środek odcinka. Fizyka go nie wyznacza, więc podpisać.
- Sprawdź: najszersza rysa jest w przegubie, pozostałe nie rosną po uplastycznieniu.

**W8. Zmiażdżony klin leży przy krawędzi ściskanej, dokładnie nad najszerszą rysą.** F+S
- Dowód: długość 0,55-0,98 h, średnio 0,76 h, głębokość od 0,11 h na początku do 0,29 h (3.4).
- Jak: długość 0,75 h, głębokość od obliczonej w chwili zmiażdżenia do 0,3 h na końcu. Kształt soczewki, najgłębszy w środku.
- Sprawdź: `zniszczenie.dlugosc`/h między 0,5 i 1,0, głębokość między 0,05 i 0,3 h.

**W9. Belka przezbrojona kruszy się bez szerokich rys i bez dużego ugięcia.** F
- Dowód: CAM-PRZ 00:55, PG-T 00:54, YAW.
- Jak: εc = εcu1 przy εs < fy/Es. Rysy z obliczonej szerokości, bez mnożnika.
- Sprawdź: brak zdarzenia `uplastycznienie` albo tuż przed końcem. Najszersza rysa poniżej ok. 0,4 mm `[wniosek]`.

**W10. Belka z za małą ilością stali pęka jedną rysą i od razu traci nośność.** F
- Dowód: UDES-NZ 00:42 przez całą wysokość, LTH-1.
- Jak: Mu < Mcr. Jedna rysa na całą wysokość albo do prętów po stronie ściskanej.
- Sprawdź: liczba rys = 1, siła spada w tym samym kroku.

### Ścinanie

**W11. Rysa ukośna przecina środek wysokości ok. 0,8 h od siły.** F+S
- Dowód: sześć rys, 0,49 do 1,22 h (3.2).
- Jak: przekrój w odległości d od siły, a gdy a < 2d, w środku odcinka.
- Sprawdź: |x środka − x siły| między 0,5 h i 1,25 h.

**W12. Rysa ukośna ma kształt litery S.** S
- Dowód: TES-S 04:07: 2-15° pod siłą, 39° w środku, 9-28° przy prętach.
- Jak: krzywa przez trzy punkty: przy sile na 0,9 h, środek z W11 pod 41°, poziom prętów 1,6 h od siły, dalej wzdłuż prętów.
- Sprawdź: nachylenie największe w środku wysokości, koniec na poziomie prętów, nie na spodzie belki.

**W13. Bez strzemion rysa i zniszczenie to jeden moment.** F
- Dowód: CAM-SC, DTU-S, TES-S: najwyżej 80 ms.
- Jak: rysa pojawia się w całości, bez animacji wzrostu, siła spada do zera. Pręty odrywają się od betonu aż do podpory.
- Sprawdź: `rysaUkosna` i `scinanie` mają ten sam mnożnik. Animacja nie dłuższa niż 100 ms.

**W14. Krótki odcinek ścinania ma zapas po rysie ukośnej.** F
- Dowód: a/d = 1,14: siła niszcząca 2,1-2,6 razy większa od siły przy rysie. Przy a/d ≥ 1,86 zwykle najwyżej 1,2 raza, raz 1,4 (3.3).
- Jak: osobno siła rysy i siła łuku ściskanego. Rysę pokazać wcześniej niż koniec.
- Sprawdź: przy a/d = 1,1 zdarzenie `rysaUkosna` poniżej 0,5 mnożnika granicznego.

**W15. Ze strzemionami jest wiele równoległych rys, a niszczy jedna.** F+S
- Dowód: TOR-2P: po pierwszej rysie siła rośnie 1,58 raza. Główna rysa 4,5-8,5 mm, pozostałe do 0,3 mm. Spadek schodkami po zerwaniu strzemion.
- Jak: rysy co ok. 0,14-0,4 h, wszystkie wąskie. Po uplastycznieniu strzemion rośnie tylko jedna.
- **Rzadkie strzemiona nie liczą się:** BUAP (co 2 h) i PROFH 3 i 4 (co 3,6 i 1,8 h) pękły jak belki bez strzemion. Rysa o rzucie z·cotθ musi przeciąć choć jedno.
- Sprawdź: przy s > z·cotθ nośność = nośność bez strzemion.

### Skręcanie

**W16. Rysy od skręcania pojawiają się także bez momentu zginającego.** F
- Dowód: UNI-14 i UNI-16, wzór na Tcr.
- Jak: przekrój zarysowany, gdy M > Mcr albo T > Tcr, a przy obu naraz T/Tcr + V/Vc > 1.
- Sprawdź: czyste skręcanie ponad Tcr daje ponad zero zarysowanych stacji.

**W17. Rysa spiralna przechodzi przez wszystkie ścianki bez przerwy na krawędzi.** F+S
- Dowód: UNI-22 00:18, UNI-14 03:58. Kąt 40-52°, rozstaw ok. 0,6 h.
- Jak: linia stałej fazy po obwodzie, 45° przed zniszczeniem. Przy utwierdzeniu dodać pochylenie od zginania, wychodzi ok. 60°.
- Sprawdź: na przeciwnych bokach nachylenie odwrotne. Zmiana znaku T odwraca spiralę.

**W18. Przekroje obracają się wokół osi belki, a po rysie obrót rośnie wielokrotnie szybciej.** F
- Dowód: spadek sztywności do 3-25% (5.2).
- Jak: obrót = suma T/K po długości, zero na podporze, która go blokuje. Obracać beton, pręty i strzemiona razem, ze wspólnym mnożnikiem powiększenia.
- Sprawdź: belka startowa: 1,3 mrad/m przy rysie, 16 mrad/m przy nośności.

**W19. Belkę ukręca jedna spirala, a przy krawędzi odpada beton.** F+S
- Dowód: UNI-16 05:12-05:25, UNI-18 10:12. Kąt 27-35°.
- Jak: miejsce o największym wykorzystaniu, cotθ z kratownicy, odprysk na krawędzi na długości ok. h.
- Sprawdź: jedna rysa szeroka, reszta bez zmian. Strzemiona widoczne w odprysku.

### Podpory

**W20. Wspornik pęka u nasady po stronie rozciąganej, a wolna część zostaje prawie prosta.** F
- Dowód: WSP-2 04:54 i 05:36, WSP-1 07:22: rysy zakrzywiają się ku ściskanemu narożu.
- Jak: ten sam model co przęsło, M < 0.
- Sprawdź: przegub w odległości do 0,5 h od utwierdzenia, a poza nim krzywizna poniżej 10% największej.

**W21. Belka ciągła i utwierdzona ma rysy z obu stron i kilka przegubów po kolei.** F
- Dowód: TOR-2P 00:40, BN1-BN3: przy słabej górze najpierw podpora, przy mocnej przęsło. Redystrybucja do 23%.
- Jak: rozkład momentów ze zgodności odkształceń.
- Sprawdź: BN2 153 ± 8 kN i podpora przed przęsłem, BN3 206 ± 10 kN i przęsło przed podporą.

**W22. Koniec belki obraca się na podporze przegubowej, nie obraca w utwierdzeniu, a odciążona podpora może się unieść.** F
- Dowód: CAM-PZ: 44 i 34 mrad na końcach. Unoszenie `[wniosek]` z równowagi.
- Jak: obrót z całkowania krzywizny. Przy R < 0 ostrzeżenie i oznaczenie podpory jako kotwionej.
- Sprawdź: wystający koniec idzie w górę, gdy przęsło idzie w dół. Siła na końcu wspornika daje R < 0 na dalszej podporze, gdy pomija się ciężar.

### Odkształcenia, które łatwo pominąć

**W23. Po zdjęciu obciążenia rysy się zwężają, ale nie znikają, a ugięcie wraca tylko częściowo.** F
- Dowód: REF z PMC13503886: 157,5 z 169,4 mm. JCU B 5 z 21 mm. BOR 00:57.
- Jak: odjąć część sprężystą wy·P/Py. Przed uplastycznieniem zostaje ok. 1/4, z podpisem „szacunek".
- Sprawdź: dla REF wynik 151 ± 10 mm.

**W24. W krótkich belkach część ugięcia pochodzi od ścinania.** F
- Dowód: wzory i pomiary z 5.3.
- Jak: w' = w'(zginanie) + V/K. K = G·Av przed rysą, Kef po niej.
- Sprawdź: L/h = 5, siła w środku, bez rys: dodatek 11,5%. L/h = 12: 2%.

**W25. W belce teowej rysy od zginania zostają w środniku, a rysa ukośna w półce się spłaszcza.** F+S
- Dowód: PG-T 00:51, CLSTU-T 00:07: 18° w półce.
- Jak: rysa z W12, w półce 18°. Półka ściskana bez rys, a gdy leży po stronie rozciąganej, z rysami na całej szerokości.
- Sprawdź: przy M > 0 i osi obojętnej w środniku półka nie ma rys od zginania.

## 8. Porównanie z kodem

**Stan z 30.12.2026 03:22.** Inni zmieniają te pliki na bieżąco, więc przy numerze wiersza podaję nazwę funkcji. Pliki silnika leżą w `pakiety/silnik/src/`, pliki sceny w `aplikacja/web/src/scena/`.

| Reguła | Stan | Gdzie | Co zmienić |
|---|---|---|---|
| W1 pierwsza rysa | jest | nieliniowa/proba.ts:316 `najbardziej` | nic |
| W2 wysokość rys | częściowo | scena/shadery.ts:132 | losowe 0,62-0,98 zamienić na 0,9 i 0,95. Oś brać z nowego `yOsi`, a nie ze `strefaSciskana` (scena/pola.ts:146) |
| W3 długie i krótkie | brak | scena/shadery.ts:132 | użyć parzystości `floor(r.y)` |
| W4 rysy stoją | częściowo | scena/pola.ts:126, 136 | faza zależy od rozstawu i maksimum momentu, więc przesuwana siła przesuwa też rysy. Liczyć ją z geometrii belki |
| W5 sztywność | jest | sgu/krzywizna.ts:37-52 | nic |
| W6 przegub | częściowo | nieliniowa/proba.ts:195 `przygotujPrzekroj`, 446 `znajdzPrzeguby` | przy sile skupionej dobrze, ok. 1 h. Między dwiema siłami rozłożony na ok. 5 h: do rysunku skupić na 0,8 h |
| W7 jeden przegub | częściowo | nieliniowa/proba.ts:316 `najbardziej` | zdarzenie wskazuje środek, ale rysy rosną na całym odcinku |
| W8 zmiażdżenie | częściowo | nieliniowa/proba.ts:406 `ZASIEG_ZMIAZDZENIA` | głębokość dobra na początek. Długość 0,8·x daje 0,08-0,34 h, a ma być ok. 0,75 h. Scena jeszcze tego nie rysuje |
| W9 przezbrojenie | jest | nieliniowa/proba.ts:368 `opiszZginanie` | nic w silniku |
| W10 krucha | częściowo | nieliniowa/proba.ts:368 `opiszZginanie`, kształt `pekniecie` | silnik gotowy, scena nie rysuje |
| W11 położenie | jest | nieliniowa/scinanie.ts:175 `przekrojeKrytyczne` | nic. Pomiar potwierdza regułę „d od siły" |
| W12 kształt S | brak | scena/shadery.ts:128, nieliniowa/proba.ts:415 `rysaUkosna` | shader rysuje proste, a silnik daje tylko x1 i x2. Dodać krzywą |
| W13 nagłość | częściowo | nieliniowa/proba.ts:432 | silnik ma jeden mnożnik i `odspojenieDo`. Brak rysunku |
| W14 zapas przy małym a/d | częściowo | nieliniowa/scinanie.ts:45 `nosnoscBetonu` | nośność rośnie jak trzeba, ale rysa i koniec mają ten sam mnożnik także przy a/d = 1,1 (sprawdzone uruchomieniem). Rozdzielić obie siły |
| W15 strzemiona | częściowo | nieliniowa/scinanie.ts:139 | strzemiona są rozsmarowane jako Asw/s. Belka 300×500 ze strzemionami co 1600 mm dostaje 19% nośności ponad siłę rysy, choć rysa ich nie przetnie. Przy s > z·cotθ wziąć zero |
| W16 rysy bez zginania | **brak** | sgu/pola.ts:124, scena/shadery.ts:136 | `zarysowany` patrzy tylko na M. Dodać T i V, dodać też rozstaw rys, bo teraz jest 0 |
| W17 spirala | częściowo | scena/shadery.ts:128, scena/pola.ts:133 | po obwodzie działa, ale dopiero gdy przekrój zarysuje zginanie |
| W18 obrót | częściowo | sgu/pola.ts:115, nieliniowa/skrecanie.ts:41-63 | silnik liczy, z poprawnym Es. `odksztalc` w shadery.ts:26 nie obraca przekroju |
| W19 ukręcenie | częściowo | nieliniowa/proba.ts:437 `rysaSpiralna` | silnik ma kształt, scena nie rysuje |
| W20 wspornik | jest | nieliniowa/proba.ts:446 `znajdzPrzeguby` | długość przegubu 0,78 h zgodna z pomiarem. Na końcu belki `przeguby[].x` wypada 0,11 m od nasady, a ma być w nasadzie. Rysy zakrzywić jak w W12 |
| W21 belka ciągła | jest | nieliniowa/zgodnosc.ts | nic. Dodać BN1-BN3 do testów |
| W22 podpory | częściowo | statyka/unoszenie.ts:10, scena/opis.ts:160 | ostrzeżenie i obrót są. Podpora wygląda tak samo, gdy trzyma i gdy podpiera |
| W23 ugięcie trwałe | brak | nieliniowa/proba.ts | próba tylko dociąża. Rysy po odciążeniu już zostają (`Mrys`) |
| W24 ścinanie w ugięciu | brak | sgu/pola.ts:155 | ugięcie tylko z krzywizny. Dodać V/K |
| W25 belka teowa | częściowo | scena/shadery.ts:122-138 | rysy idą po obwodzie, także po spodzie półki. Dodać łamanie rysy w półce |

**Od czego zacząć:**
1. W16 i W18: skręcanie w 3D, bo teraz belka się ukręca, a na obrazie nic się nie dzieje.
2. W8, W12 i W13: narysować gotowe pole `zniszczenie`, z poprawioną długością zmiażdżenia.
3. W6 i W7: załamanie w przegubie zamiast łuku między dwiema siłami.
4. W2, W3 i W4: rysy długie i krótkie, które nie przesuwają się razem z siłą.
5. W14 i W15: krótkie odcinki ścinania i rzadkie strzemiona.
6. W24 i W23.

## 9. Powtórzenie

Z `.tmp/08-belki`: `skrypty/film.sh ID` i `film2.sh` (pobieranie), `arkusz.py` i `klatka.py` (klatki), `pomiary.py`, `tor2.py`, `linia_ugiecia.py`, `przegub.py`, `naglosc.py` (pomiary). Z katalogu głównego: `node .tmp/08-belki/skrypty/porownanie.ts` (silnik), potem `zapisz.py` i `sprawdz.py` (dane). Skrypty Pythona uruchamiać przez `.venv/bin/python -I`.
