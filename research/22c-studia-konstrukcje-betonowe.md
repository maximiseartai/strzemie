# 22c. Konstrukcje betonowe na studiach inżynierskich: co się oddaje i czego z tego brakuje

Stan na 30.12.2026. Zakres: konstrukcje betonowe I, II i III, budownictwo ogólne w części o stropach i nadprożach, praca inżynierska z konstrukcją żelbetową. Uzupełnia [research/20](20-przekroj-na-studiach.md) i go nie powtarza.

**Oznaczenia.** `[sprawdzone]` = otworzyłem źródło, uruchomiłem program albo policzyłem od zera osobnym skryptem. `[z wyszukiwarki]` = widziałem tylko streszczenie wyniku. `[wniosek]` = moja ocena. W tabelach oznaczenie stoi w ostatniej kolumnie albo pod tabelą.

## 1. Odpowiedź w skrócie

1. **Projekt stropu płytowo-żebrowego jest wszędzie.** Płytę jednokierunkową ma 11 z 17 polskich uczelni, których dokumenty otworzyłem, a belkę lub żebro 14. W Poznaniu temat jest ten sam co najmniej od 2021/22 do 2026/27, zmieniają się tylko liczby `[sprawdzone]`.
2. **To łańcuch, nie trzy osobne belki.** Reakcja płyty obciąża żebro, reakcja żebra podciąg, podciąg słup, a słup stopę. Student przekazuje osobno wartość stałą i zmienną `[sprawdzone]`.
3. **Najważniejszy rysunek to jeden arkusz:** belka, pod nią na tej samej osi obwiednia momentów z poziomami nośności, a pod nią pręty wyciągnięte poza obrys. W Poznaniu student musi umieć to narysować na obronie `[sprawdzone]`.
4. **Strzemię ma wszystkie trzy części tego arkusza, ale na dwóch ekranach.** Obwiednia jest dodatkowo schowana za wyborem „Obliczeniowe” w zakładce Norma `[sprawdzone]`.
5. **Program odrzuca żebro, które wykładowca uznaje za dobre.** Na zajęciach moment bierze się w licu podpory (162 kNm), a program w osi (194,9 kNm) `[sprawdzone]`.
6. **Statyka programu jest dokładna.** Momenty płyty i żebra zgadzają się z moim rachunkiem do 0,1 kNm. Od wykładowcy różnią się o około 1%, bo on w przęsłach bez obciążenia zmiennego bierze ciężar bez współczynnika. Przy tej zasadzie mój rachunek daje dokładnie jego liczby `[sprawdzone]`.
7. **Poza belką najwięcej daje słup** (13 uczelni), potem stopa (10) i rama (5). Schody, ściana oporowa i krótki wspornik są po 2, a tarcza ani razu jako projekt `[sprawdzone]`.
8. Poznań ma otwartą listę **125 zagadnień na obronę projektu ramy**. To gotowa lista wymagań dla programu ([rozdział 3.4](#34-poznań-125-pytań-z-obrony)) `[sprawdzone]`.
9. Aplikacja nie musi być programem do wszystkiego. Wystarczy „strop” jako lista powiązanych elementów, z których każdy otwiera się jak dzisiejsza belka ([rozdział 6](#6-jak-poprowadzić-cały-projekt-stropu)) `[wniosek]`.

## 2. Co student oddaje

### 2.1. Projekty według uczelni

| Uczelnia | Przedmiot, semestr | Projekt i co trzeba oddać | Źródło | Pewność |
|---|---|---|---|---|
| Politechnika Poznańska | KB I, sem. 5, projekt 15 h | Monolityczny strop płytowo-belkowy. Etapy zatwierdza prowadzący, na końcu obrona. Kolokwium: przekrój zginany, ugięcie, rysy | [2026/27][p1], [2021/22][p1b] | sprawdzone |
| Politechnika Poznańska | KB II, sem. 6 | Monolityczny układ ramowy z obroną. Kolokwium: słup mimośrodowo ściskany ze smukłością i obciążeniem długotrwałym | [2025/26][p2], [2022/23][p2b], [lista na obronę][pob] | sprawdzone |
| Politechnika Wrocławska | KB, strop hali | Dwa warianty układu, zebranie obciążeń, statyka, wymiarowanie płyty, żebra, podciągu, słupa i stopy, rzut i przekrój, rysunki wykonawcze pięciu elementów, opis techniczny | [temat][w1], [przykład][w2] | sprawdzone |
| Politechnika Wrocławska | KB obiekty, sem. 7 | Słup hali prefabrykowanej ze wspornikiem: cztery przekroje, transport i montaż, rysunek szalunkowy i zbrojeniowy, zestawienie stali | [temat][w3], [przykład][w4] | sprawdzone |
| Politechnika Opolska | KB 1 i KB 2 | KB 1: przekrój prostokątny i teowy, belka stropu na zginanie i ścinanie, rysy i ugięcia, słup. KB 2: płyta 5 h, żebro 6 h, podciąg 5 h, słup 2 h, stopa 2 h, z rysunkami | [KB 1][o1], [KB 2][o2] | sprawdzone |
| Politechnika Rzeszowska | KB, sem. 5 i 6 | Strop płytowo-żebrowy w budynku przemysłowym, potem hala słupowo-ryglowa z prefabrykatów | [karta][r1] | sprawdzone |
| Politechnika Rzeszowska, architektura | Konstrukcje budowlane II | Płyta, żebro, podciąg i słup z harmonogramem na 15 tygodni, potem ta sama hala ze stali | [temat i konspekt][r2] | sprawdzone |
| Uniwersytet Kaliski | KB 1, projekt 35 h | Warstwy i geometria, siły **sprężyście i plastycznie**, SGN i SGU osobno dla płyty, żebra i podciągu, rysunki, obrona | [karta][k1] | sprawdzone |
| Uniwersytet Kaliski | KB 2, sem. 5 zaoczne | Rama hali: rygle, słupy górne i dolne, wspornik, stopa, model w programie | [karta][k2] | sprawdzone |
| Politechnika Częstochowska | KB II, sem. 6 zaoczne | Rozplanowanie słupów, żeber i podciągów, wstępny dobór, płyta, żebro, podciąg, słup, stopa, rysunki | [karta][c1] | sprawdzone |
| ZUT Szczecin | KB I | Płyta i żebro wieloprzęsłowe, rysy i ugięcie, rysunki, 27 h | [2020/21][z1] | sprawdzone |
| ZUT Szczecin | KB | Rama dwukondygnacyjna i dwunawowa pod stropem: rygiel, słup, stopa, rysy i ugięcie rygla | [2024/25][z2], [2017/18][z3] | sprawdzone |
| Uniwersytet Przyrodniczy we Wrocławiu | KB I sem. 5, KB II sem. 6 | Strop w magazynie z SGU i rysunkami. Potem słup, stopa, schody, ściana oporowa, belka zespolona i krzywa interakcji M-N | program studiów w BIP uczelni | sprawdzone |
| Politechnika Świętokrzyska | KB 1 | Belka: zginanie metodą uproszczoną, ścinanie, **obwiednia nośności**, ugięcie i rysa **metodą dokładną**, rysunek. Potem słup. Od 2023 belka teowa | [2017][s1], [2023][s2] | sprawdzone |
| Politechnika Śląska | KB, studia zaoczne I stopnia | Trzy małe zadania: zginanie prostokąta i teownika, ściskanie na dużym i małym mimośrodzie, strzemiona w belce | [karta][g1] | sprawdzone |
| Politechnika Bydgoska | KB obiekty, sem. 5 | Główny ustrój nośny obiektu przemysłowego, obliczenia i rysunki | [karta][b1] | sprawdzone |
| Politechnika Gdańska, WILiŚ | KB I | Elementy jednokierunkowo pracujące, zbrojenie belek i płyt, rysunek w CAD | [karta][d1] | sprawdzone |
| Politechnika Gdańska, architektura | Konstrukcje żelbetowe | Siedem oddań za 50 punktów: rysunki 5, obciążenia 5, statyka z tablic Winklera 10, płyta 10, żebro 10, słup 5, stopa 5 | [harmonogram][d2] | sprawdzone |
| SGGW | KB I i II | Budynek z płytami jednokierunkowymi i belkami ciągłymi, w drugiej części słupy i fundamenty | [program][sg] | sprawdzone |
| WISBiOP w Radomiu | KB | Płyta, belka, rygiel, słup i stopa, obliczenia i rysunki | [karta][wi] | sprawdzone |
| UWM Olsztyn | Fundamentowanie, sem. 5 | Stopa pod słup hali i ściana oporowa, każdy student ma własny wiersz danych | [stopa][u1], [ściana][u2] | sprawdzone |
| Politechnika Warszawska | KB I i II | Jeden budynek na dwa semestry: płyta i żebro, potem podciąg, słup i stopa | karty w katalogu ECTS | z wyszukiwarki |
| Politechnika Krakowska | KB, projekt P1 | Płyta jednokierunkowa i podciąg, SGU podciągu metodą uproszczoną, rysunki | karta w portalu uczelni | z wyszukiwarki |
| Politechnika Łódzka | KB I i pokrewne | Dwa warianty układu, potem rzut, schody, płyta i belka dwuprzęsłowa na osobnych arkuszach | karty w katalogu | z wyszukiwarki |
| Uniwersytet Zielonogórski | KB | Płyty jedno- i dwukierunkowe oraz rama ze stopą | sylabus | z wyszukiwarki |
| Brno, Czechy | BLA101, BLA103 | Płyta ciągła z redystrybucją, belka teowa, skracanie prętów, nadproże, wieniec. Potem rama, podciąg z prętami odgiętymi, stopa, słup | [101][br1], [103][br2] | sprawdzone |
| Praga, Czechy | 124SDP1 | Wstępny dobór płyty, belki i słupa ze smukłości i obciążenia | [skrypt][pr] | sprawdzone |

### 2.2. Ile uczelni wymaga którego elementu

Liczę tylko projekty i zadania z dokumentów, które otworzyłem (17 polskich uczelni). Sam wykład się nie liczy.

| Element | Uczelnie | Które |
|---|---:|---|
| Belka, żebro | 14 | wszystkie poza Bydgoszczą, Olsztynem i Białymstokiem, gdzie temat jest ogólniejszy |
| Słup mimośrodowo ściskany | 13 | Poznań, PWr, UPWr, Opole, Rzeszów, Kalisz, Częstochowa, Szczecin, Kielce, Gliwice, Gdańsk, Radom, Warszawa (dyplom) |
| Płyta jednokierunkowa | 11 | Poznań, PWr, UPWr, Opole, Rzeszów, Kalisz, Częstochowa, Szczecin, Gdańsk, SGGW, Radom |
| Stopa fundamentowa | 10 | PWr, UPWr, Opole, Kalisz, Częstochowa, Szczecin, Gdańsk, Radom, Olsztyn, Warszawa (dyplom) |
| Podciąg, rygiel | 8 | Poznań, PWr, Opole, Rzeszów, Kalisz, Częstochowa, Szczecin, Radom |
| Rama płaska | 5 | Poznań, Kalisz, Szczecin, Białystok (dyplom), PWr (podciąg liczony jako rama) |
| Hala z prefabrykatów albo słupowo-ryglowa | 4 | PWr, Rzeszów, Kalisz, Białystok (dyplom) |
| Schody | 2 | UPWr, Warszawa (dyplom) |
| Ściana oporowa | 2 | UPWr, Olsztyn |
| Krótki wspornik | 2 | PWr, Kalisz |
| Zbiornik albo silos | 2 | PWr, Poznań na studiach II stopnia |
| Płyta krzyżowo zbrojona, strop płaski | 1 | Białystok (dyplom) |
| Ława fundamentowa | 1 | Gdańsk, przykład na ćwiczeniach |
| Tarcza | 0 | na wykładach w Poznaniu, Bydgoszczy i Rzeszowie |

Oznaczenie całej tabeli: `[sprawdzone]`. Wyszukiwarka dodaje schody w Łodzi oraz ścianę oporową i ławy w Warszawie `[z wyszukiwarki]`.

### 2.3. Praca inżynierska

- **Białystok, tematy na 2024/25 i 2025/26.** Około 120 tematów. 28 to projekty konstrukcji żelbetowej, a 24 z nich każą oddać wykaz stali. Typowy zakres: koncepcja, kombinacje SGN i SGU, statyka ręcznie albo w programie, wymiarowanie **wybranych** elementów, rysunki ([2025/26][bi1], [2024/25][bi2]) `[sprawdzone]`.
- **Badania belek w Białymstoku.** 10 tematów to nośność i odkształcalność belek żelbetowych, na przykład z kruszywem lekkim albo włóknami. To zadanie dla widoku Próba `[sprawdzone]`.
- **Warszawa.** Praca z otwartego repozytorium ma 101 stron. Idzie ścieżką obciążenia: płyta, najmocniej wytężona belka, schody, słup pod tą belką, stopa pod tym słupem ([repozytorium][wa]) `[sprawdzone]`.
- Autor użył czterech programów: Robota do sił, Mathcada i Excela do wzorów, AutoCAD-a do rysunków `[sprawdzone]`. Tu jest miejsce dla Strzemienia: jeden rachunek zamiast przepisywania liczb `[wniosek]`.

### 2.4. Budownictwo ogólne: stropy i nadproża

- Zakres na obronę w Poznaniu obejmuje klasyfikację stropów i technologię stropu gęstożebrowego ([lista][pin]) `[sprawdzone]`. Obliczania belki tam nie ma `[sprawdzone]`.
- Nadproża uczy się głównie jako szczegółu: układ belek L-19, oparcie, podpory montażowe ([Zielona Góra][zg]) `[sprawdzone]`. W Gdańsku nadproże jest pytaniem na obronie ([lista][d3]) `[sprawdzone]`.
- Wylewane nadproże to belka jednoprzęsłowa, którą program już liczy. Brakuje obciążenia trójkątem muru nad otworem `[wniosek]`.

### 2.5. Jak bardzo to się zmienia

| Rzecz | Między latami | Między uczelniami | Wpisać na stałe czy dać do wyboru |
|---|---|---|---|
| Temat i kolejność kroków | nie zmienia się | prawie taka sama | na stałe |
| Wymiary, obciążenie, klasy | inne dla każdego studenta | inne | dane, najlepiej z tabeli tematów |
| Statyka | – | tablice Winklera, Robot, sprężyście albo plastycznie | redystrybucja jako przełącznik |
| f_yd stali 500 MPa | – | 420 MPa (Wrocław, Rzeszów) albo 435 MPa (Gdańsk) | pole f_yd, dziś tylko przez γ_S |
| γ_C | – | 1,4 (Wrocław) albo 1,5 (Gdańsk) | już jest |
| ψ₀ dla magazynu | – | 0,7 (przykład z Wrocławia) albo 1,0 (tabela z Rzeszowa, norma) | już jest, przez kategorię |
| Metoda ugięcia | – | dokładna (Kielce) albo L/d (Kraków, podciąg we Wrocławiu) | obie obok siebie |
| Pręty odgięte | – | Wrocław, Rzeszów i Brno tak, gdzie indziej same strzemiona | do wyboru |

Pierwsze dwie kolumny `[sprawdzone]`, poza Krakowem `[z wyszukiwarki]`. Ostatnia `[wniosek]`.

## 3. Jak wyglądają rozwiązania

### 3.1. Wrocław: pełny strop hali, 42 strony i 5 rysunków

Autorem strony jest prowadzący z Katedry Konstrukcji Betonowych. Sam uprzedza, że w przykładzie mogą być błędy ([strona][w2], [obliczenia][w5]) `[sprawdzone]`.

| Krok | Co jest na stronie | Oznaczenia i zaokrąglenia |
|---|---|---|
| 1. Opis | warstwy podłogi z ciężarem i grubością, klasa ekspozycji, materiały, otulina 25 mm | f_cd = 17,9, f_yd = 420 MPa |
| 2. Dwa warianty | szacunek M = 0,1·q·l², wymiary z założonego ρ (żebro 1,2%, podciąg 1,5%), sprawdzenie L/d, zużycie betonu 100 i 103 m³ | wybór uzasadniony jednym zdaniem |
| 3. Płyta | belka 1 m, 6 przęseł, cztery układy obciążeń na rysunkach z Robota, jedna tabela wyników | kolumny M_Ed, A, ξ_eff, ρ, A_s |
| 4. Żebro | reakcje płyty jako obciążenie, trzy układy, przęsło jako teownik, podpora w licu, ścinanie z podziałem odcinka, styk z płytą, ugięcie, rysa | A = M/(f_cd·b·d²), ξ = 1 − √(1 − 2A) |
| 5. Podciąg | siły skupione z żeber, schemat ramy, to samo co w żebrze plus strzemiona przy oparciu żebra | ugięcie i rysa tylko z tablic |
| 6. Słup | dwa zestawy N i M z ramy, zbrojenie symetryczne, smukłość | e₀ = 20 mm + 3 mm |
| 7. Stopa | nośność gruntu, momenty wspornika, zbrojenie, przebicie | trzy znaki, wymiary w metrach |

Wszystko w tabeli `[sprawdzone]`. Strona obliczeń to zwykle: jedno zdanie, wzór, od razu podstawienie i wynik w tym samym wierszu, a obok schemat belki z wykresem momentów. Moment dodatni leży pod osią `[sprawdzone]`.

**Arkusz żebra i podciągu** ma format A1, widok w skali 1:25, przekroje i szalunek 1:10. Od góry stoją `[sprawdzone]`:

1. widok belki z osiami, strzemionami i opisem „8 nr5 co 300”, znaki przekrojów A-A, B-B, C-C,
2. pręty wyciągnięte poza obrys, każdy z numerem, średnicą i długością,
3. obwiednia momentów na tej samej osi, z kreskowaniem i poziomami nośności „2Φ20 M_Rd = 119 kNm”, „3Φ20 M_Rd = 178 kNm”,
4. pionowe skoki linii nośności tam, gdzie pręt się kończy albo odgina, i osobno moment w osi i w licu podpory,
5. przekroje, kształt strzemienia z wymiarami, schemat statyczny, zestawienie stali, tabelka rysunkowa.

Rysunek zestawczy ma skalę 1:200 na A2, płyta 1:25 na A1, słup ze stopą 1:25 na A2 `[sprawdzone]`.

**Zestawienie stali** ma kolumny: nr pręta, średnica, długość, liczba w elemencie, długość łączna osobno dla każdej średnicy. Pod spodem długość łączna, masa metra, masa i masa razem `[sprawdzone]`.

**Błędy, które w nim znalazłem** `[sprawdzone]`:

| Miejsce | W źródle | Powinno być |
|---|---|---|
| rysa żebra | odkształcenie 1,21‰, w_k = 0,22 mm | z tych samych liczb 0,98‰ i 0,18 mm |
| ugięcie żebra | obwód wysychania bez szerokości żebra, h₀ = 216 mm | 196 mm, ugięcie 10,3 zamiast 10,07 mm |
| zakład φ8 w płycie | f_bd = 3,21 MPa | 2,89 MPa jak obok, więc 436 zamiast 392 mm |
| smukłość graniczna słupa | pole liczone z d zamiast h | 30,8 zamiast 29,87 |
| podpora B podciągu | ramię d − 2a₂ zamiast d − a₂ | A_s1 = 24,4 zamiast 25,3 cm² |
| zbrojenie stopy | dzielone przez f_yk | przez f_yd |

Wniosek dla programu: przykład wykładowcy to wzór układu i kolejności, a nie wzorzec liczb `[wniosek]`.

### 3.2. Wrocław: słup hali prefabrykowanej ze wspornikiem

- Strona tytułowa z tabelką oceny, spis treści, 28 stron ([przykład][w4]) `[sprawdzone]`.
- Cztery przekroje charakterystyczne, dla każdego ten sam blok: smukłość, smukłość graniczna, decyzja o II rzędzie, mimośrody, równowaga, dobór prętów. Na końcu jedna tabela zbiorcza `[sprawdzone]`.
- Trzy zestawy sił do sprawdzenia: N_max z odpowiadającym M, M_max z N i M_min z N `[sprawdzone]`. To samo pytanie jest na liście z Poznania `[sprawdzone]`.
- II rząd metodą nominalnej krzywizny z c = 10. Taką metodę ma silnik Strzemienia, a przy momencie stałym na wysokości słupa bierze mniejsze c, 5.8.8.2(4) `[sprawdzone]`.
- Wspornik policzono według starej PN-B-03264 `[sprawdzone]`. Faza transportu i podnoszenia ma współczynnik dynamiczny 1,4 `[sprawdzone]`.
- Rysunek 1:20, przekroje i szczegóły 1:10 `[sprawdzone]`.

### 3.3. Rzeszów: konspekt do projektu

- Pierwsza strona to karta tematu: przeznaczenie, wymiary, liczba kondygnacji i 15 zadań z datami ([konspekt][r2]) `[sprawdzone]`.
- Wymiary wstępne: płyta d ≥ l/40 albo l/50, żebro h ≥ l/15, podciąg l/14 do l/10, silnie obciążony l/9 do l/7, wymiary co 5 cm `[sprawdzone]`.
- Obciążenia w tabeli „rodzaj, wartość na metr” dla pasma płyty 1 m i pasma żebra `[sprawdzone]`.
- Statyka z **tablic Winklera** dla 2 do 5 przęseł. Płytę wieloprzęsłową sprowadza się do pięciu przęseł `[sprawdzone]`.
- Cztery pytania, czy wolno liczyć żebro jako teownik, potem b_eff z odcinków l₀ = 0,85l, 0,15(l₁ + l₂), 0,7l `[sprawdzone]`.
- Schemat blokowy wymiarowania: rozgałęzienie według ξ_eff i ξ_eff,lim `[sprawdzone]`.

### 3.4. Poznań: 125 pytań z obrony

Strona prowadzącego projekty z żelbetu ma listę zagadnień na obronę ramy ([lista][pob]) `[sprawdzone]`. Same materiały do zajęć są na eKursach za logowaniem `[sprawdzone]`.

| Część | Pytań | Co dziś daje Strzemię |
|---|---:|---|
| Założenia | 15 | otulina, wytrzymałości, ξ_lim i ζ_lim są. Brak A₀,lim, dylatacji, stężeń, zaspy śnieżnej |
| Stropodach, strop, ściany | 3 | warstwy stropu są, siatki żeber nie ma |
| Żebra usztywniające | 5 | wykres i obwiednia są, tablic Winklera nie ma |
| Rama: obciążenia i statyka | 7 | nie ma ramy ani imperfekcji globalnych |
| Rygiel | 35 | większość jest. Brak odcinka ścinania w stylu zajęć, obwiedni z wyciągniętymi prętami na jednym rysunku i porównania z ugięciem sprężystym |
| Słup | 25 | w silniku jest smukłość, II rząd i nośność przy N i M. Nie ma słupa jako elementu, zbrojenia symetrycznego i krzywej M-N |
| Fundament | 25 | nie ma |
| Rysunek i węzły | 10 | belka jest, węzłów i słupa nie ma |

Trzecia kolumna to przegląd programu `[sprawdzone]`. Kilka pytań pokazuje, jak wykładowca myśli o programach: różnica między wykresem a obwiednią, kiedy który układ obciążeń, czym ugięcie z programu różni się od rzeczywistego `[sprawdzone]`.

### 3.5. Wspólny wzorzec

Kolejność na pięciu uczelniach jest ta sama: wymiary wstępne, obciążenia, schemat, siły, przęsło, podpora, przyjęcie prętów, strzemiona, rozrysowanie, SGU, rysunek `[wniosek]`. Strzemię działa odwrotnie: najpierw są pręty, potem sprawdzenia `[sprawdzone]`. Droga studenta istnieje, ale zaczyna się na końcu widoku Obliczenia, w części „Jak na studiach” `[sprawdzone]`.

## 4. Co Strzemię robi dziś

Wpisałem żebro z Wrocławia: 6,625 + 7,0 + 6,625 m, teownik 1770/250 × 500, g = 10,76, q = 15,89 kN/m, C25/30, 3φ20 górą i dołem.

| Wielkość | Wykładowca | Mój rachunek | Strzemię | Skąd różnica |
|---|---:|---:|---:|---|
| Moment w przęśle skrajnym, 6.10b | 150,1 | 148,4 | – | wykładowca daje 1,15·g tylko tam, gdzie jest obciążenie zmienne, a 1,0·g w innych przęsłach. Tak policzone daje 150,15 |
| Ten sam moment, magazyn z ψ₀ = 1,0 | – | 155,7 | 155,6 | program bierze gorsze 6.10a |
| Moment w przęśle środkowym | 108,3 | 104,9 / 108,1 | 108,1 | 6.10b i 6.10a |
| Moment nad podporą, w osi | 186,2 | 185,0 / 194,9 | 194,9 | 6.10b i 6.10a |
| Moment w licu podpory | 162 | 161,2 | nie podaje | brak 5.3.2.2(3) |
| Nośność 3φ20 górą | 163,8 | 163,4 | 173,5 | f_yd 420 zamiast 435 MPa |
| Zginanie nad podporą | spełnione | spełnione w licu | **112%, przekroczone** | oś zamiast lica |
| Ugięcie | 10,1 mm | 10,3 mm | 15,1 mm | program całkuje krzywizny i dodaje skurcz |
| Rysa w przęśle | 0,22 mm | 0,18 mm | – | błąd w źródle |
| Rysa nad podporą | nie sprawdza | – | 0,56 mm | program sprawdza też górę |
| Zakład prętów górnych w przęśle | 300 mm | – | 1490 mm | program zakłada pełne naprężenie |

Oznaczenie całej tabeli: `[sprawdzone]`.

Co jeszcze widać na ekranie `[sprawdzone]`:

- **Wykresy** po otwarciu pokazują obciążenie „jak położone”, bez obwiedni. Po wyborze „Obliczeniowe” jest wszystko: obwiednia, obwiednia przesunięta o a_l i linia nośności, która rośnie na długości zakotwienia. To dokładniejszy wykres materiałowy niż na zajęciach.
- **Pręty na budowę** wyciągają pręty poza obrys, wstawiają zakłady i liczą wykaz. Nie ma na nim obwiedni, skali do wyboru, numeru przy strzemionach w opisie rozstawu i tabelki rysunkowej.
- **Płytę** da się policzyć jako belkę 1000 × 100 mm. Momenty są dokładne, ale program żąda strzemion, a pręty wpisuje się sztukami zamiast „φ8 co 190”.
- **Podciąg** liczy się poprawnie, gdy wpisać 16 sił ręcznie.
- Najwięcej podpór: 8. Dwunastoprzęsłowa płyta się nie zmieści, ale na zajęciach i tak redukuje się ją do 5 lub 6 przęseł.

## 5. Luki

### 5.1. Czego nie ma, według pożytku dla studenta

„Użycie” to projekty z tabeli 2.1, które tego wymagają wprost albo pokazują w przykładzie, na liczbie uczelni.

| Nr | Czego brakuje | Element | Użycie | Praca | Jak to chwycić i zobaczyć |
|---:|---|---|---|---|---|
| 1 | **Jeden arkusz „Rozrysowanie prętów”:** belka, obwiednia z a_l, poziomy M_Rd z opisem „2φ20”, pod spodem pręty | belka | wszystkie projekty belki, 14 uczelni; wprost Poznań, Kielce, Wrocław | średnia | łapiesz koniec pręta na rysunku, a skok linii nośności jedzie z nim. Gdy linia wejdzie w obwiednię, odcinek robi się czerwony i widać, ile brakuje |
| 2 | **Obwiednia od razu na Wykresach** | belka, płyta | 14 uczelni | mała | przełącznik „To obciążenie / Obwiednia” przy tytule wykresu momentów. Pod kursorem mały schemat, które przęsła są obciążone w tym miejscu |
| 3 | **Moment w licu podpory** | belka, płyta | Wrocław, w normie dla wszystkich | mała | na wykresie szczyt ucięty na szerokości podpory, obie liczby podpisane: w osi i w licu. Szerokość podpory już się przeciąga |
| 4 | **Przekazanie reakcji do następnego elementu** | płyta, żebro, podciąg, słup, stopa | 11 projektów, 9 uczelni | średnia | strzałka reakcji pod podporą jest uchwytem: przeciągasz ją na następny element i staje się obciążeniem |
| 5 | **Słup mimośrodowo ściskany z krzywą M-N** | słup | 13 uczelni | średnia, silnik ma II rząd i nośność przy N i M | punkt (M, N) na krzywej do przesuwania. Obok przekrój z osią obojętną. Drugi punkt pokazuje, dokąd przesuwa go II rząd |
| 6 | **Płyta jednokierunkowa jako element** | płyta | 11 uczelni | mała | pasek 1 m, pręty „φ8 co 190” z suwakiem rozstawu, pręty rozdzielcze, bez strzemion, warunki dla płyt |
| 7 | **Wymiarowanie w każdym przęśle i nad każdą podporą** w jednej tabeli | belka, płyta | Wrocław, układ tabeli wspólny | mała | tabela M_Ed, μ, ξ_eff, A_s, przyjęte pręty. Wiersz podświetla miejsce na belce |
| 8 | **Stopa fundamentowa** | stopa | 10 uczelni | średnia | siła do przesuwania po stopie, pod nią bryła odporu i rdzeń. Rdzeń już mamy. Obwód przebicia jako linia wokół słupa |
| 9 | **Rama płaska z ryglem i słupami** | rama | 5 uczelni, w Poznaniu cały semestr 6 | duża | wykres momentów na prętach ramy, klik w pręt otwiera go jak belkę |
| 10 | **Rysunek jak na zajęciach:** wybór skali, A2 i A1, tabelka rysunkowa, zestawienie w układzie z zajęć, opis „8 nr5 co 300” | belka, słup, płyta | każdy projekt z rysunkiem, 15 uczelni | mała | podgląd arkusza, na którym zmienia się skala |
| 11 | **Pręt odgięty** | belka | Wrocław, Rzeszów, Brno | średnia | uchwyt w miejscu odgięcia. Ten sam pręt znika z linii dolnej i pojawia się na górnej |
| 12 | **Redystrybucja momentów** | belka, płyta | Kalisz, Brno, według wyszukiwarki Warszawa | średnia | ciągniesz szczyt momentu nad podporą w dół, a przęsło rośnie. Granica δ z x/d jako kreska, której nie da się przekroczyć |
| 13 | **Współczynniki Winklera** obok sił | belka, płyta | Rzeszów, Gdańsk, pytanie w Poznaniu | mała | przy momencie dopisek „0,101·q·l²”. Suwak układu obciążeń przełącza wiersze tablicy |
| 14 | **Wymiary wstępne** z rozpiętości i obciążenia | płyta, belka, słup | Wrocław, Rzeszów, Częstochowa, Gdańsk, Praga | mała | na bryle zakres wysokości jako jasna strefa, w której stoi górna krawędź |
| 15 | **Zakład z naprężeniem w miejscu zakładu** | belka | Wrocław | mała | przeciągasz zakład, a jego długość maleje tam, gdzie moment jest mały |
| 16 | **Strzemiona na odcinkach** jak na zajęciach: odcinek ścinania, podział, s dla każdej części | belka | Opole, Kielce, Gliwice, Wrocław, Poznań | mała | odcinek na wykresie V z uchwytem, pod nim rozstaw |
| 17 | **Dodatkowe strzemiona przy oparciu żebra** na podciągu | podciąg | Wrocław, pytanie w Poznaniu | mała | pokazują się przy sile oznaczonej jako „od innej belki” |
| 18 | **Schody** | płyta łamana | Warszawa (dyplom), UPWr | średnia | bieg o zmiennym nachyleniu, stopnie jako ciężar. Statycznie to belka na spadku |
| 19 | **Krótki wspornik** | słup | Wrocław, Kalisz | średnia | kratownica w środku wspornika, siła do przesuwania, kąt krzyżulca zmienia się na żywo |
| 20 | **Płyta krzyżowo zbrojona** | płyta | Białystok (dyplom) | średnia | mapa momentów, proporcje boków do ciągnięcia |
| 21 | **Ściana oporowa** | ściana | UPWr, Olsztyn | duża, dochodzi grunt | wysokość naziomu do ciągnięcia, parcie jako trójkąt |
| 22 | **Tarcza** | tarcza | żaden projekt | duża | – |

Kolumna „Użycie” `[sprawdzone]`, poza Warszawą w wierszu 12 `[z wyszukiwarki]`. Praca i obraz `[wniosek]`.

### 5.2. Program liczy, ale inaczej niż na zajęciach

| Rzecz | Na zajęciach | W Strzemieniu | Co zrobić |
|---|---|---|---|
| Kolejność | moment, zbrojenie, potem sprawdzenie | zbrojenie, potem sprawdzenie | tryb „Zacznij od momentu” na początku Zbrojenia, z tabelą z wiersza 7 |
| Moment podporowy | w licu | w osi | podać obie liczby, sprawdzać w licu |
| Ciężar w przęśle bez obciążenia zmiennego | 1,0·g we Wrocławiu | ten sam współczynnik na całej belce | przełącznik przy kombinacjach. Różnica 1 do 3%, ale student musi umieć ją wyjaśnić |
| Obciążenie żebra | największa reakcja płyty, 15,89 kN/m (Wrocław) albo pasmo, 13,5 kN/m (Rzeszów) | tylko pasmo | wybór: „pasmo” albo „reakcja płyty”, różnica 18% |
| Litera przy M/(f_cd·b·d²) | A we Wrocławiu, A₀ w Poznaniu, μ gdzie indziej | μ_eff | w dymku pokazać, że to ta sama wielkość |
| f_yd | 420 lub 435 MPa | 435, przez γ_S | wpis f_yd wprost, z notą, skąd 420 |
| Ugięcie | jedno M, wzór α·M·l²/B, ζ | całkowanie krzywizn ze skurczem | obok wyniku „Na zajęciach” z tym samym układem kroków |
| Ugięcie uproszczone | L/d jako pierwszy krok | jest, jako informacja na liście | pokazać wyżej, gdy wystarcza |
| Rysa uproszczona | średnica z tablicy 7.2N | tylko szerokość | dodać wiersz „bez liczenia rysy” |
| Granica rysy | 0,4 mm dla XC1 we Wrocławiu | 0,3 mm | podpowiedź z klasą ekspozycji |
| Rozciąganie na wykresie nośności | skok pionowy tam, gdzie pręt się kończy, długość doliczana osobno | skos na długości zakotwienia | zostawić skos, dorysować punkt „tu pręt przestaje być potrzebny” |
| Zakład | l₀,min = 15φ, gdy pręt nie jest potrzebny | pełna długość | wiersz 15 tabeli luk |
| Schemat podciągu | rama ze słupami | belka na podporach, słup jako sprężyna | już jest „Policz ze słupa”, dodać słup nad i pod |

Dwie środkowe kolumny `[sprawdzone]`, ostatnia `[wniosek]`.

## 6. Jak poprowadzić cały projekt stropu

### 6.1. Jak siły idą przez projekt

Odtworzyłem przekazywanie z Wrocławia. Wyszło co do setnej `[sprawdzone]`:

| Skąd, dokąd | Stałe | Zmienne | Jak powstaje |
|---|---:|---:|---|
| Płyta na żebro, kN/m | 8,26 | 15,89 | największa reakcja, zmienne w najgorszym układzie. Z pasma: 7,51 i 13,50 |
| Żebro na podciąg, kN | 80,82 | 129,25 | to samo. Z pasma: 73,30 i 108,25 |
| Ciężar własny podciągu | 12,80 | – | zamieniony na siły w osiach żeber |
| Podciąg na słup | N i M z ramy | dwa zestawy | dach i cztery stropy razem |
| Słup na stopę | V, H, M | – | moment w spodzie: M + H·h |

Z tego wynikają cztery zasady `[wniosek]`:

1. **Przekazuje się wartości charakterystyczne, osobno stałe i zmienne.** Kombinacje robi dopiero element, który je dostaje. Program ma dziś reakcje charakterystyczne, ale tylko razem.
2. **Największe reakcje dwóch podpór nie występują naraz.** Suma największych reakcji zawyża słup. Trzeba to powiedzieć jednym zdaniem i dać wybór „jak na zajęciach” albo „z tego samego układu”.
3. **Słup potrzebuje zestawów, nie jednej liczby:** N_max z M, M_max z N, M_min z N.
4. **Zmiana idzie w dół sama.** Student podnosi grubość płyty i widzi, że stopa się powiększa.

### 6.2. Propozycja

- **Strop to teczka, nie nowy program.** W menu pod nazwą pojawia się lista: Płyta, Żebro, Podciąg, Słup, Stopa. Każdy element otwiera się w tych samych czterech widokach co belka `[wniosek]`.
- **Wejście to rzut.** Prostokąt hali i dwie siatki linii: ciągniesz słupy i żebra, a obok od razu widać rozpiętości i zużycie betonu. To jest krok „dwa warianty”, który Wrocław i Łódź każą oddać `[wniosek]`.
- **Na bryle jeden pasek obciążenia:** kliknięcie w punkt podłogi podświetla drogę do gruntu, z liczbą na każdym styku. Tego nie pokazuje Robot ani Excel, a tłumaczy cały projekt `[wniosek]`.
- **Stan elementu:** trzy znaki: policzony, przekroczony, nieaktualny, bo coś nad nim się zmieniło `[wniosek]`.
- **Element z zewnątrz.** Student, który ma tylko żebro, dalej otwiera samo żebro i wpisuje obciążenie. Teczka nigdy nie jest obowiązkowa `[wniosek]`.

### 6.3. Gdzie postawić granicę

| W środku | Na zewnątrz |
|---|---|
| płyta jednokierunkowa, żebro, podciąg, słup, stopa, rama płaska | dowolna płyta w rzucie, stropy płaskie, budynek 3D, wiatr na bryłę |
| siły z własnej statyki prętowej | model MES powłok, import z Robota i Revita |
| rysunek jednego elementu | rzut architektoniczny i zestawczy |

Uzasadnienie `[wniosek]`: lewa kolumna pokrywa projekty z 15 uczelni. Prawa to teren Robota i Revita, których program ma nie zastępować.

**Kolejność prac** `[wniosek]`: wiersze 1, 2, 3 i 7 z tabeli luk poprawiają samą belkę i są tanie. Potem 6 i 4, czyli płyta i przekazywanie sił, bo dopiero wtedy projekt stropu składa się w całość. Potem słup, stopa i rama.

## 7. Poza belką: co to da

| Element | Ile uczelni | Co jest już w programie | Czy warto |
|---|---:|---|---|
| Słup | 13 | nośność przy N, M_y i M_z, smukłość, nominalna krzywizna, przekrój z naprężeniami | tak, jako pierwszy. Trzeba dodać pionowy widok, zestawy sił, krzywą M-N, dobór symetryczny |
| Płyta jednokierunkowa | 11 | cała statyka i zginanie | tak, prawie za darmo |
| Stopa | 10 | rdzeń i siła do przesuwania, oś obojętna | tak. Brakuje przebicia i nośności gruntu. Zacząć od podanego oporu gruntu, bez EC7 |
| Rama płaska | 5 | belka na sprężynach ze słupa | tak, bo to cały semestr 6 w Poznaniu |
| Hala, krótki wspornik | 4 i 2 | nic | wspornik dopiero po słupie |
| Schody | 2 | belka na spadku | tanie po płycie |
| Ściana oporowa | 2 | nic | później, bo wymaga gruntu |
| Płyta krzyżowa | 1 | rozdział obciążenia na belki pod 45° | później |
| Ława | 1 | rdzeń, docisk | razem ze stopą |
| Tarcza | 0 | ostrzeżenie, że belka jest tarczą | nie teraz |

Druga i trzecia kolumna `[sprawdzone]`, ostatnia `[wniosek]`.

## 8. Co przyda się wykładowcy

- **Tabela tematów.** Olsztyn ma około 30 wierszy danych na stopę i tyle samo na ścianę oporową ([dane stóp][u3], [dane ścian][u4]), a Wrocław 18 wierszy na słup i zbiornik `[sprawdzone]`. Wykładowca wkleja tabelę, program robi z każdego wiersza osobną belkę z odnośnikiem i kluczem `[wniosek]`.
- **Klucz odpowiedzi** z każdą liczbą po drodze, a nie tylko wynikiem. Pytania z Poznania zaczynają się od „interpretacja poszczególnych rezultatów” `[sprawdzone]`.
- **Etapy.** W Poznaniu etapy zatwierdza prowadzący, a w Gdańsku każdy ma punkty `[sprawdzone]`. Przydałby się wydruk jednego etapu, na przykład samej statyki `[wniosek]`.
- **Sprawdzanie prac.** Pole „wpisz swoje M, A_s, V” i wskazanie pierwszego kroku, który się rozjechał. Z błędów w rozdziale 3.1 widać, że nawet w gotowym przykładzie łatwo o pomyłkę `[wniosek]`.
- **Pytania na obronę.** Z listy z Poznania około 40 dałoby się zadać na żywej belce: „co się stanie, gdy dwa rzędy prętów?”, „grube czy cienkie pręty dadzą większą rysę?” `[wniosek]`.
- **Rzutnik.** Układ „To obciążenie / Obwiednia” i ciągnięty koniec pręta działają z ostatniej ławki. Podpisy na wykresach mają dziś 13 px, więc przyda się tryb z większym pismem `[wniosek]`.

## 9. Zadania do sprawdzania nowych funkcji

Każdą liczbę w kolumnie „Wynik” policzyłem od zera osobnym skryptem, bez kodu Strzemienia, chyba że napisano inaczej `[sprawdzone]`.

| Nr | Zadanie | Wynik | Źródło | Do czego |
|---:|---|---|---|---|
| 1 | Winkler, trzy równe przęsła, obciążenie na wszystkich i najgorszy układ | 0,080, 0,025, −0,100 oraz 0,101, 0,075, −0,117. Zgodne z tablicą | [konspekt][r2] | luka 13 |
| 2 | Winkler, cztery przęsła, najgorsze układy | 0,100, 0,0805, −0,1205, −0,107. W tablicy 0,081 i −0,121 | [konspekt][r2] | luka 13 |
| 3 | Płyta 2,225 + 4 × 2,1 + 1,955 m, 1,15·3,34 i 1,5·6 kN/m | przęsła 5,87, 3,69, 4,13, 4,01, 3,75, 4,60. Podpora B −7,04. **Strzemię daje to samo.** Z ciężarem 1,0·g w przęsłach bez zmiennego: 5,92 i −7,07, jak w źródle | [obliczenia][w5] | luka 6 |
| 4 | Zbrojenie tej płyty, d = 72 mm, f_yd = 420 | M = 5,92: ξ = 0,0660, 2,02 cm²/m. M = 7,07: 0,0793, 2,43 cm²/m | [obliczenia][w5] | luki 6 i 7 |
| 5 | Reakcja płyty na żebro B | G = 8,26, Q = 15,89 kN/m | [obliczenia][w5] | luka 4 |
| 6 | Reakcja żebra na podciąg B | G = 80,82, Q = 129,25 kN | [obliczenia][w5] | luka 4 |
| 7 | Żebro nad podporą, 6.10b, a = 175 mm | oś −185,0, lico −161,2, wierzchołek ścięty o F·t/8 −172,4 kNm. Zasada wykładowcy: przęsła 150,15 i 108,29, oś −186,18 | [obliczenia][w5] | luka 3 |
| 8 | Poziomy nośności żebra, f_yd = 420 | dół 2φ20 119,5 i 3φ20 178,4. Góra 112,8 i 163,4 kNm | [obliczenia][w5] | luka 1 |
| 9 | Podpora podciągu, 551 kNm, 350 × 585, A_s2 = 9,81 cm² | x = 97,9 mm, A_s1 = 24,4 cm². W źródle 25,3, bo odjęto 2a₂ zamiast a₂ | [obliczenia][w5] | luka 7 |
| 10 | Redystrybucja żebra, układ z największym M_B | δ = 0,85: −157,2. δ = 0,7: −129,5. Przęsło dalej wymiaruje 148,4 kNm | dane z [obliczeń][w5], wynik mój | luka 12 |
| 11 | Zakotwienie φ20, warunki złe, σ = 280 MPa, C25/30, γ_C = 1,4 | 691 mm. Źródło 690 | [obliczenia][w5] | luki 1 i 15 |
| 12 | Ugięcie żebra, M = 93,24 kNm, wzór z 1/12 | ζ = 0,82, 10,3 mm. Źródło 10,07 z błędnym h₀ | [obliczenia][w5] | tryb „Na zajęciach” |
| 13 | Słup 300 × 300, N = 1620 kN, a = 49 mm, f_cd = 17, f_yd = 435 | λ = 36,8, λ_lim = 40,4, M_Ed = 51,4 (źródło). Dla 1296 mm² M_Rd = 51,7 kNm | [Concrete Centre][tcc], 5.1 | luka 5 |
| 14 | Słup 450 × 450, 4φ32, N = 4463 kN | M_Rd = 83 do 91 kNm, zależnie od f_yd. Potrzeba 89 do 103. Na granicy, wynik zależy od modelu betonu | [obliczenia][w5] | luka 5 |
| 15 | Płyta krzyżowa kwadratowa, swobodna, ν = 0. Potem boki 1 : 1,5 | 0,0368·q·l². Dalej 0,0728 i 0,0280 | wzór Naviera | luka 20 |

Dane do zadań 3 do 12 i 14 są kompletne w jednym projekcie, więc nadają się na przykład „Strop hali” w galerii `[wniosek]`.

## 10. Luki w badaniu

- **Nie ma otwartego pełnego projektu z Poznania.** Sprawdziłem 32 adresy stron pracowników. 27 przekierowuje na stronę uczelni, w tym prowadzących żelbet podanych w kartach. Prowadzący projekty trzyma materiały na eKursach z logowaniem `[sprawdzone]`. Pełny przykład pochodzi więc z Wrocławia, z 2012 roku `[sprawdzone]`.
- Podręcznik, który Poznań poleca do tego projektu (Knauff, Golubińska, Knyziak, *Budynek ze stropami płytowo-żebrowymi*), znam tylko ze [spisu treści][kn]. Ma płytę, belkę, słupy środkowe i skrajne, stopy i komentarz o redystrybucji `[sprawdzone]`. Warto go kupić, bo na nim student będzie się wzorował `[wniosek]`.
- Nie otworzyły się: katalog ECTS w Warszawie (tylko z sieci uczelni), portal kart w Krakowie (błąd 500), karty w Łodzi (strona główna zamiast karty), Elbląg, Zielona Góra, notatki o schodach z Gdańska `[sprawdzone]`.
- Nic nie znalazłem o Lublinie i Koszalinie. Z Gliwic mam tylko kartę zaoczną i kartę semestru 8 `[sprawdzone]`.
- Skale rysunków znam z Wrocławia (1:25, 1:20, 1:10, 1:200), Rzeszowa (zestawczy 1:100) i Olsztyna (1:50, 1:10 lub 1:20) `[sprawdzone]`. Poznań w kartach skali nie podaje `[sprawdzone]`.
- Prace z serwisów, które handlują cudzymi projektami, pominąłem celowo.
- Redystrybucji nie sprawdziłem z polskim załącznikiem krajowym. Przed wpisaniem granic δ trzeba to zrobić `[wniosek]`.
- Zliczenia z rozdziału 2.2 opierają się na kartach. Karta mówi, co ma być, a nie co prowadzący naprawdę wymaga `[wniosek]`.

[p1]: https://put.poznan.pl/cards/2026_2027/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/5/Konstrukcje%20betonowe%20I%20(KB1).pdf
[p1b]: https://put.poznan.pl/cards/2021_2022/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/5/Konstrukcje%20betonowe.pdf
[p2]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/6/Konstrukcje%20betonowe%20II%20(KB2).pdf
[p2b]: https://put.poznan.pl/cards/2022_2023/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/6/Konstrukcje%20betonowe%20II.pdf
[pob]: https://michal.demby.pracownik.put.poznan.pl/index.php/obrona-projektu/
[pin]: https://wilit.put.poznan.pl/sites/default/files/2022-12/2022_inz_Budownictwo%20(1).pdf
[w1]: http://minch.pl/strop_zelbetowy1.htm
[w2]: http://minch.pl/strop_przyklad.htm
[w3]: http://minch.pl/elementy_prefabrykowane.htm
[w4]: http://minch.pl/fpdb/plik.m.pdf
[w5]: http://minch.pl/projekt/Hala%20zelbetowa.pdf
[o1]: https://wbia.po.edu.pl/wp-content/uploads/sites/7/2021/07/25_S_1_2020_40758_28772_Konstrukcje_betonowe_1.pdf
[o2]: https://wbia.po.edu.pl/wp-content/uploads/sites/7/2021/07/25_N_1_2020_41015_28776_Konstrukcje_betonowe_2.pdf
[r1]: https://usos.prz.edu.pl/kontroler.php?_action=katalog2/przedmioty/pokazPrzedmiot&kod=BB0-DI%3EKB1
[r2]: https://wiesku.v.prz.edu.pl/materialy-do-pobrania/konstrukcje-budowlane-projekty-architektura-4.html
[k1]: https://uniwersytetkaliski.edu.pl/wp-content/uploads/2023/04/konstrukcje-betonowe-1.pdf
[k2]: https://uniwersytetkaliski.edu.pl/wp-content/uploads/2025/11/C11_Konstrukcje-betonowe-2_I_st_sem-5_NST.pdf
[c1]: https://usosweb.pcz.pl/kontroler.php?_action=katalog2%2Fprzedmioty%2FpokazPrzedmiot&kod=WB-BUD-Z1-KONBE-06
[z1]: https://prk.zut.edu.pl/pl/2020-2021/wydzial-budownictwa-i-inzynierii-srodowiska/budownictwo-N1/sylabus-190908-konstrukcje-betonowe-i.html
[z2]: https://prk.zut.edu.pl/pl/2024-2025/wydzial-budownictwa-i-inzynierii-srodowiska/budownictwo-N1/sylabus-275831-konstrukcje-betonowe.html
[z3]: http://krk.zut.edu.pl/pl/2017-2018/wydzial-budownictwa-i-architektury/budownictwo-inzynier-europejski-S1/sylabus-167868-konstrukcje-betonowe-2.html
[s1]: http://wbia.tu.kielce.pl/wp-content/uploads/2017/10/Konstrukcje-betonowe-1.doc
[s2]: https://wbia.tu.kielce.pl/wp-content/uploads/2023/07/N-503-Konstrukcje-betonowe-1.pdf
[g1]: https://www.polsl.pl/rb/wp-content/uploads/sites/56/2025/11/2025_BudB_NI3KONBET19_Konstrukcje-betonowe.pdf
[b1]: https://sylabusy.pbs.edu.pl/pl/document/51e42ec1-e62d-4904-b17b-45089f54589a.pdf
[d1]: https://ects.pg.edu.pl/pl/subjects/390578/card.pdf
[d2]: https://arch.pg.edu.pl/documents/175777/22912776/KONSTRUKCJE%20%C5%BBELBETOWE%20-%20harmonogram%202020.pdf
[d3]: https://cdn.files.pg.edu.pl/wilis/Studenci/Dyplomy/Budownictwo%20I_st_od%20czerwca%202026.pdf
[sg]: https://bip.sggw.edu.pl/attachments/8936/download
[wi]: https://wisbiop.pl/wp-content/uploads/2024/10/Konstrukcje-betonowe-i-zelbetowe.pdf
[u1]: http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/Karta_zad1.pdf
[u2]: http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/Karta_zad3.pdf
[u3]: http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/ZADANIE1-dane.pdf
[u4]: http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/Dane_zad3.pdf
[bi1]: https://wb.pb.edu.pl/wp-content/uploads/2025/04/KKBiMB_tematy_1_stopien_2025_2026_BUD.pdf
[bi2]: https://wb.pb.edu.pl/wp-content/uploads/2024/05/KKBiMB_tematy_1_stopien_2024_2025_BUD.pdf
[wa]: https://repo.pw.edu.pl/info/bachelor/WUT6ef924a05195438f9261cd19f909bbd8/
[zg]: http://staff.uz.zgora.pl/gmisztal/files/NADPRO-A-L19.pdf
[br1]: https://www.fce.vutbr.cz/en/students/courses/299103
[br2]: https://www.fce.vutbr.cz/en/students/courses/299115
[pr]: https://people.fsv.cvut.cz/~bilypet1/vyuka/SDP1/Preliminary_design_of_concrete_structures.pdf
[tcc]: https://www.concretecentre.com/TCC/media/TCCMediaLibrary/Events/Online%20course/CCIP_Worked_Examples_EC2.pdf
[kn]: https://www.biblos.pk.edu.pl/ST/2016/10/100000298170/100000298170_Knauff_PrzykladyObliczania.pdf
