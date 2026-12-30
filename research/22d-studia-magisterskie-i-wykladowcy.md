# 22d. Studia magisterskie i wykładowca: co się oddaje, jak się to sprawdza i jak opisać projekt danymi

Stan na 30.12.2026. Uzupełnia [20](20-przekroj-na-studiach.md), [22a](22a-studia-wytrzymalosc.md) i [22c](22c-studia-konstrukcje-betonowe.md), nie powtarza ich.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[z wyszukiwarki]` = widziałem tylko fragment w wynikach. `[policzone]` = mój rachunek. `[wniosek]` = moja ocena. Znacznik na końcu akapitu, wiersza tabeli albo pod tabelą dotyczy całości.

## 1. Odpowiedź w skrócie

1. **Na II stopniu belka to przede wszystkim belka sprężona.** Projekt albo ćwiczenia z niej ma 8 uczelni, których dokumenty otworzyłem, a Strzemię jej nie liczy `[sprawdzone]`.
2. **Drugi temat to nośność graniczna z przegubów plastycznych**: Poznań, Kraków i Kielce. W Kielcach to wprost dwuprzęsłowa belka żelbetowa `[sprawdzone]`.
3. **Tę belkę Strzemię już liczy, tylko tego nie pokazuje.** Ręczny mechanizm daje 70,2 kN/m, a Próba 70,1 kN/m `[policzone]`.
4. W Poznaniu „Konstrukcje betonowe” na II stopniu to zbiornik albo silos, nie belka. Belka jest w sprężonych, zespolonych, mostach i teorii plastyczności `[sprawdzone]`.
5. **Dane indywidualne wykładowcy rozdają ręcznie:** wpisują liczby w puste pola albo biorą je z numeru indeksu i liczby liter w nazwisku `[sprawdzone]`.
6. **Narzędzia dorabiają sobie sami:** arkusze, programy pod DOS, kod w Mathcadzie. To najmocniejszy dowód, czego brakuje `[sprawdzone]`.
7. W Poznaniu karta mówi wprost, że prowadzący „nie sprawdza obliczeń”. Student nie ma więc od kogo się dowiedzieć, gdzie się pomylił `[sprawdzone]`.
8. **Projekt da się opisać danymi.** Prototyp zrobił 240 wariantów belki z kluczem w 1,5 s, bez powtórzeń, a ten sam format obsłużył stopę fundamentową `[policzone]`.
9. Opracowanie wystawione na stronie wykładowcy jako wzór ma w tabeli wyników 82,6 kN/m zamiast 186,7 `[policzone]`. Klucz z programu by to wyłapał.
10. Dane indywidualne nie zastąpią obrony. Kto ma program, ten ma też wynik `[wniosek]`.

## 2. Co się oddaje

### 2.1. Przedmioty z belką i wokół niej

| Przedmiot, uczelnia | Element | Projekt | Co trzeba policzyć i pokazać | Źródło |
|---|---|---|---|---|
| Konstrukcje sprężone, Poznań, sem. 2 | belka | indywidualny dźwigar strunobetonowy, cały semestr | dobór przekroju, siła, straty, nośność, strefa zakotwień, naprężenia i ugięcie. Ustna obrona | [karta][ks] |
| Mosty betonowe, Poznań, sem. 2 | belka, most | most sprężony | kształt w przekroju, sprężenie, straty, program sprężania, strefy zakotwień, zespolenie beton-beton | [karta][mb] |
| Projektowanie i badania konstrukcji żelbetowych i sprężonych, Gliwice | belka, powłoka | belka kablobetonowa z rysunkami, obok przekrycie cienkościenne ręcznie i w MES | porównanie obu dróg i krytyczne omówienie różnic | [karta][gli] |
| Konstrukcje sprężone i prefabrykowane II, Kraków | belka | belka kablobetonowa, potem dźwigar strunobetonowy zespolony z płytą | projekt wykonawczy | [dyskusja z 2015][ib] |
| Konstrukcje sprężone, Wrocław (opis z 2011) | belka, płyta | belka podsuwnicowa, rygiel, dźwigar albo płyta, struno- lub kablobetonowa | obliczenia dla zadanej ekspozycji i odporności ogniowej, rysunek. W innym kursie badanie belki sprężonej w laboratorium | [opisy][pwr2] |
| Konstrukcje sprężone, Gdańsk (starszy program) | belka | 15 h projektu | **uogólniony rdzeń przekroju**, trasa cięgien i jej obwiednia, belka dwu- i trójprzęsłowa | [program][pg2] |
| Konstrukcje sprężone, Rzeszów, sem. 2 | belka, płyta | element wybrany z zestawienia tematów | najpierw ręcznie, potem „komputerowe sprawdzenie obliczeń” | [karta][prz] |
| Konstrukcje sprężone, Kielce, sem. 6 | belka, strop | strop zespolony na prefabrykowanych belkach sprężonych | moment dekompresji i rysujący, naprężenia od sprężenia, straty | [karta][kie1] |
| Konstrukcje sprężone, Częstochowa | belka, obiekt | obiekt sprężony | statyka i wytrzymałość, na wykładzie też zmęczenie | [sylabusy][pcz] |
| **Wybrane zagadnienia z konstrukcji betonowych, Kielce, II st.** | belka | dwuprzęsłowa belka prostokątna w trzech zadaniach | zaprojektować, policzyć nośność graniczną z przegubów plastycznych, policzyć ugięcie przy rosnącym obciążeniu | [karta][kie2] |
| Teoria sprężystości i plastyczności, Poznań, II st. | belka | ćwiczenie 3: nośność graniczna belek | 6 kształtów przekroju, 5 układów, W_pl i W_spr, mechanizm, obciążenie graniczne, zakres strefy sprężystej | [formularz][ts3] |
| Wytrzymałość materiałów II, Kraków, II st. | belka, łuk | cztery projekty: zginanie ze ściskaniem, belka na podłożu sprężystym, belka złożona i zespolona, nośność graniczna | wykresy, sprawdzenie naprężeń i stateczności, A_s dla pełnego wykorzystania betonu | [lista][pk] |
| Konstrukcje zespolone, Poznań, sem. 1 | belka, płyta | strop stalowo-betonowy: płyta, belka, podciąg | nośność, łączniki, ugięcie. Etapy zatwierdza prowadzący, obrona pisemna | [karta][kz] |
| Konstrukcje zespolone, Częstochowa i Bydgoszcz | belka, płyta | żebra i podciągi według Eurokodu 4 | jak wyżej | [sylabusy][pcz], [karta][pbs] |
| Naprawy i wzmacnianie, Częstochowa | belka, słup, fundament | dwa ćwiczenia: geometria, obciążenia, wzmocnienie, rysunek | stan przed i po wzmocnieniu | [sylabusy][pcz] |
| Mechanika konstrukcji inżynierskich, Poznań | belka, rama | belka na podłożu sprężystym i rama, oba w MES | macierze, siły, wykresy | [karta][mki] |
| Zaawansowana mechanika budowli, Poznań, sem. 1 | rama, powłoka | rama metodą przemieszczeń, stateczność i statyka z dużymi siłami osiowymi, zbiornik | macierze, przemieszczenia, wykresy, siła krytyczna, postać wyboczenia | [karta][zmb] |
| Inżynieria pożarowa, Poznań, sem. 2 | belka stalowa, słup betonowy | dwa kolokwia i raporty z laboratorium | temperatury i nośność w czasie | [karta][ipkb] |
| Metody komputerowe i Analiza numeryczna, Poznań | wspornik, tarcza, rama | projekt semestralny w Abaqusie | gęstość siatki, typ elementu, porównanie z rozwiązaniem analitycznym | [MK][mk], [AN][an] |
| Konstrukcje betonowe, Poznań i Szczecin, II st. | zbiornik, silos, kopuła | projekt powłoki, bez belki | siły błonowe i zgięciowe | [Poznań][kb2], [Szczecin][zut] |

Wszystkie wiersze `[sprawdzone]`. Belkę sprężoną mają też Łódź, Lublin i Warszawa `[z wyszukiwarki]`.

**Tarcza albo model ST** jest na wykładzie w Gliwicach, Szczecinie, Bydgoszczy i Wrocławiu, ale projektu tarczy nie znalazłem `[sprawdzone]`. W Warszawie zajęcia do wyboru uczą ścian, belek z otworami i naroży w [IDEA StatiCa][idea], a w Poznaniu modele S-T są tematem [prac dyplomowych][dem] `[sprawdzone]`.

**Czego chcą uczący.** W dyskusji o kształceniu z 2015 r. jeden z profesorów ocenił, że ze sprężaniem zetknie się w pracy 5 do 10% absolwentów, więc ważniejsza od technik jest prosta statyka i rozumienie pracy konstrukcji. Inny uznał za najważniejsze, żeby studenci rozumieli i dobrze wnioskowali ([źródło][ib]) `[sprawdzone]`. To pasuje do obrazu, a nie do kolejnego kalkulatora `[wniosek]`.

### 2.2. Prace dyplomowe i laboratoria

| Skąd | O czym | Program | Kłopot |
|---|---|---|---|
| Poznań, magisterska ([strona pracownika][demcv]) | belki i płyty ciągłe z plastyczną redystrybucją momentów | nie podano | |
| Warszawa, magisterska 2014 ([repozytorium][pwrepo]) | szerokość rys według dwóch norm, trzy zadania i wykresy od c, f_ck i ρ | Mathcad 14 | |
| Białystok, tematy 2025/26 ([lista][pbt]) | 4 tematy z badaniem belek: kruszywo lekkie, włókna, pręty GFRP zamiast stali | | trzeba zaprojektować belkę próbną i porównać ją z pomiarem |
| Zielona Góra, 2025 ([lista][uzt]) | belki z prętami kompozytowymi w MES, słup w pożarze | | |
| Chalmers 2018 ([praca][cha]) | belki-ściany: przekrój, model kratownicowy, MES | Mathcad, Abaqus | brak zbieżności. Trzeba było sprawdzać, czy model się zniszczył, czy tylko przestał liczyć |
| Aalborg 2019 ([praca][aal]) | belka i słup w 3D wobec wzorów normowych | Abaqus | dokładny model kosztuje bardzo dużo czasu |
| Turyn 2026 ([praca][tur]) | belka mostowa 25,9 m obciążona do zniszczenia | ATENA 3D | to samo: zniszczenie prawdziwe czy numeryczne |
| Rzeszów, artykuł ([tekst][tar]) | tarcza z modelu ST, dwa sposoby rozłożenia prętów | ATENA 2D | |

Wszystkie wiersze `[sprawdzone]`. Wspólny układ takiej pracy: wzór normowy, model, pomiar i rozmowa o różnicach `[wniosek]`. Próba w Strzemieniu daje dwie pierwsze części w sekundę i nie ma kłopotu ze zbieżnością, więc nadaje się na punkt odniesienia przed MES. Nie zastąpi MES tam, gdzie płaskie przekroje nie obowiązują `[wniosek]`.

**Laboratorium z niszczeniem belki** zaczyna się od przewidywania:

- Sacramento: student przed próbą oddaje obciążenie rysujące, uplastyczniające, zginające do końca i ścinające, a potem **obciążenie, rodzaj i miejsce zniszczenia** ([zadanie][csus]) `[sprawdzone]`.
- Konkurs w USA: 25 punktów za trafność przewidywania, 25 za ugięcie przed zniszczeniem i po 25 za obciążenie na pole stali i na pole przekroju ([artykuł][asee]) `[sprawdzone]`.

Strzemię ma te cztery obciążenia i pytanie „gdzie pęknie?”. Brakuje kartki, na której student zapisuje swoje liczby przed próbą i pomiar po niej `[wniosek]`.

### 2.3. Jak bardzo to się zmienia

- Temat jest stały latami, zmieniają się liczby i czasem układ. Formularze z Poznania i Krakowa mają te same rysunki i puste pola `[sprawdzone]`.
- Między uczelniami zmienia się element (dźwigar, belka podsuwnicowa, strop), a kroki są te same: dane, siły, straty, naprężenia, nośność, ugięcie `[sprawdzone]`.
- **Na stałe:** metoda i kroki. **Do ustawienia:** kształt, układ, zakresy liczb, γ_C, kombinacja, oznaczenia, które wielkości trzeba oddać, tolerancja `[wniosek]`.

## 3. Jak wyglądają rozwiązania

Pięć wzorców ze stron wykładowców. Wszystkie `[sprawdzone]`.

### 3.1. Poznań: nośność graniczna belki

[Formularz][ts3] i opracowania na [stronie M. Guminiaka][gum], 10 stron.

| Co | Jak |
|---|---|
| Kolejność | przekrój (A, S, I, W_pl, W_spr, ich stosunek), schemat, **podział belki w podporze na dwie osobne**, mechanizm każdej, tabela q od M₀, liczby, zakres strefy sprężystej |
| Metoda | każda belka dwa razy: statycznie (wykres od momentu podporowego plus wykres od obciążenia) i kinematycznie (praca zewnętrzna = wewnętrzna) |
| Oznaczenia | σ₀, M₀, x₀, prędkości ẏ₀ i φ̇, praca L_z i L_w |
| Rysunki | mechanizm jako łamana z kółkami w przegubach, pod nim wykresy momentów. Na końcu belka z zamalowaną strefą plastyczną |
| Dokładność | trzy miejsca po przecinku |
| Sprawdzenie | tylko zgodność dwóch metod. Liczby w ostatniej tabeli nikt nie sprawdził: jest 82,584 kN/m, a 0,444·420 = 186,7 `[policzone]` |

Formularz ma na pierwszej stronie tabelę „Data, Uwagi sprawdzającego, Podpis” z czterema wierszami, czyli przewiduje kilka rund poprawek.

### 3.2. Poznań: rama metodą przemieszczeń

[Opracowanie na stronie P. Litewki][lit] i podobne u [M. Guminiaka][gum]. Układ globalny i lokalny, macierz każdego pręta, tablica powiązań, macierz układu, warunki brzegowe, przemieszczenia, siły na końcach, wykresy M, T, N.

- M po stronie włókien rozciąganych, bez znaku. T i N ze znakiem w kółku. Kreskowanie prostopadłe do pręta, rzędne wpisane przy końcach i w ekstremum.
- **Na końcu dwie kontrole:** statyczna (ΣX, ΣY, ΣM, w drugim opracowaniu równowaga każdego węzła) i kinematyczna (znane przemieszczenie z pracy wirtualnej ma wyjść zero).
- Działania na macierzach studenci robią w Scilabie.

### 3.3. Poznań: linie wpływu belki ciągłej

[Opracowanie na stronie M. Guminiaka][gum]. Wszystkie linie jedna pod drugą na wspólnej osi, najpierw w układzie podstawowym, potem ostateczne. Nazwy lwX₁, lwR_A, lwT_α, lwM_α. Dodatnie w dół, rzędne co metr wpisane pionowo, dwa miejsca po przecinku. Zielona Góra wymaga tego samego: wszystkie linie jednego zadania na jednej stronie pod schematem ([temat][soc]).

### 3.4. Olsztyn: stopa fundamentowa

[Przykład I. Dyki][uwm], 35 stron. Numerowane punkty, przy każdym wzór normy, podstawienie i wynik. Każdy warunek kończy się zdaniem „warunek spełniony” i wykorzystaniem w procentach. Za dobre uznaje się wykorzystanie bliskie 90%: „wymiary przyjęte ekonomicznie i bezpiecznie”.

### 3.5. Kraków: jak zapisać obliczenia

[Standard A. Zaborskiego][pk0]: wzór, podstawienie w jednostkach SI, wynik, wymiar. Trzy do czterech cyfr znaczących, „nie mniej, ale i nie więcej”. Wykresy zawsze w skali. Margines zostaje dla oceniającego. Sprawdzenie bieżące i końcowe.

### 3.6. Porównanie ze Strzemieniem

| Na zajęciach | W Strzemieniu | Co zrobić |
|---|---|---|
| Wzór, podstawienie, wynik, jednostka | tak samo | nic |
| M po stronie rozciąganej, dodatnie w dół | tak samo dla belki | przy ramie trzymać się strony włókien rozciąganych, bo „w dół” nic tam nie znaczy |
| **T to siła poprzeczna** (mechanika w Poznaniu) | V, a T to skręcanie | wybór oznaczeń w zadaniu: V albo T. Skręcanie dostaje wtedy M_s |
| Kontrola na końcu | jest suma sił i momentów | przy układach niewyznaczalnych dodać kontrolę przemieszczenia |
| Mechanizm i wykres przy zniszczeniu | jest procent obciążenia i widok pękania | dodać rysunek mechanizmu (rozdział 4) |
| Wszystkie wykresy zadania na jednej stronie | na ekranie tak | dopilnować tego w notce |
| 3 do 4 cyfry znaczące | stała liczba miejsc po przecinku | w tolerancji klucza liczyć cyfry znaczące |

Ekran obejrzany w działającym programie, zachowanie ramy `[wniosek]`.

## 4. Luki

### 4.1. Czego Strzemię nie umie

Kolejność według pożytku dla studenta.

| Nr | Czego brakuje | Element | Kto używa | Praca | Jak to pokazać, żeby dało się chwycić |
|---|---|---|---|---|---|
| 1 | **Mechanizm plastyczny i redystrybucja** | belka, potem rama | 4 projekty na 3 uczelniach, praca magisterska w Poznaniu | mała dla belki, bo wynik już jest | Różowy przegub przesuwa się wzdłuż przęsła, a obok zmienia się obciążenie, które z niego wynika. Najmniejsze to prawdziwa nośność, przy równych momentach w 0,414·L od skrajnej podpory. Drugi suwak: wykres M sprężysty przechodzi w plastyczny |
| 2 | **Belka sprężona** | belka | 8 uczelni, 9 przedmiotów | duża, plan jest w [11](11-sila-podluzna-sprezenie.md) | Cięgno chwyta się na bryle i w przekroju. Rdzeń, który już rysujemy, staje się pasem dozwolonego położenia: gdy cięgno z niego wyjdzie, pojawia się rozciąganie. Osobny suwak czasu pokazuje straty |
| 3 | Zadanie z wariantami i kluczem | każdy | wszyscy | średnia | Rozdział 7 |
| 4 | Kartka do laboratorium: przewidywanie, pomiar, różnica | belka | Wrocław, Białystok, 2 uczelnie w USA | mała | Student stawia znacznik na osi obciążenia, zanim ruszy Próba. Punkty z pomiaru wkleja z arkusza na wykres ugięcia |
| 5 | Belka na podłożu sprężystym | belka, ława | Kraków, Poznań, 2 projekty | średnia | Podłoże jak gąbka pod belką. Pod spodem wykres odporu, który rusza się razem z siłą |
| 6 | Wzmocnienie: taśma, nadbeton, ściąg | belka, słup | Częstochowa, Kraków, Wrocław | średnia dla nadbetonu, duża dla taśmy | Dwa stany obok siebie, przed i po. Pasek pokazuje, ile taśma niesie i kiedy się odkleja |
| 7 | Pręty kompozytowe GFRP | belka | Białystok, Warszawa, Zielona Góra | mała do średniej | Ten sam przekrój, przełącznik stal i GFRP. W Próbie znika „pręty płyną” i belka pęka bez ostrzeżenia |
| 8 | Belka zespolona stalowo-betonowa | belka | Poznań, Częstochowa, Bydgoszcz, Kraków | duża, inna norma | Suwak zespolenia od 0 do 100%: dwa wykresy odkształceń zlewają się w jeden |
| 9 | Tarcza i model kratownicowy | tarcza, krótki wspornik, strefa przy podporze | wykład na 4 uczelniach, żadnego projektu | duża | Węzeł kratownicy się przeciąga, siły w prętach zmieniają się od razu, grubość pręta to siła |
| 10 | Zmęczenie belki podsuwnicowej | belka | Wrocław, Częstochowa | średnia, plan jest w [12](12-zmeczenie-drgania.md) | Suwnica przejeżdża, a przy pręcie rysuje się zakres naprężeń |

Kolumna „Kto używa” `[sprawdzone]`, „Praca” i „Jak pokazać” `[wniosek]`.

**Dowód do wiersza 1** `[policzone]`. Belka 2 × 5 m, 300 × 500, C30/37, dołem 4⌀16, obciążenie rozłożone na obu przęsłach, bez ciężaru własnego. Mechanizm ręczny: najmniejsze po x z q = 2·[M⁺/x + (M⁺ + M⁻)/(L − x)]/L, momenty z krzywej moment-krzywizna programu.

| Pręty górne | Pierwszy przegub, sprężyście | Mechanizm, obliczeniowe | Próba, obliczeniowe | Mechanizm, średnie | Próba, średnie |
|---|---:|---:|---:|---:|---:|
| 4⌀16 | 48,2 | 70,2 | 70,1 | 86,1 | 84,0 |
| 3⌀16 | 36,6 | 65,2 | 65,1 | 80,1 | 78,2 |
| 2⌀16 | 24,9 | 60,0 | 59,9 | 73,8 | 72,0 |

Wartości w kN/m. Przeguby w programie są nad podporą i w 2,06 do 2,25 m od skraju. Przy średnich wytrzymałościach Próba daje o 2,4% mniej niż wzór. Przyczyny nie badałem.

### 4.2. Program liczy, ale inaczej niż na zajęciach

| Co | Na zajęciach | W programie | Skutek |
|---|---|---|---|
| Nośność graniczna | q = 11,66·M₀/L² i podobne wzory, wynik w kN/m | mnożnik w procentach tego, co wpisano | student nie znajdzie swojej liczby. Obok procentu podać q i P |
| Wytrzymałości w Próbie | jedna σ₀ | „Prawdziwe” albo „Z zapasem normy” | do porównania z zajęciami trzeba wybrać „Z zapasem normy”. Zadanie powinno to ustawiać samo |
| Moment graniczny | W_pl·σ₀ z podziału pola na pół | z równowagi betonu i stali | różny materiał, nie błąd. Jednym zdaniem powiedzieć, że w żelbecie rolę W_pl·σ₀ gra M_Rd |
| Ugięcie przy rosnącym obciążeniu | kilka zadanych poziomów (Kielce) | ciągły wykres | dodać tabelę: poziom, M, krzywizna, ugięcie |
| Dwie drogi | statycznie i kinematycznie | jedna, przyrostowa | pokazać obie jako sprawdzenie |

Kolumna „Na zajęciach” `[sprawdzone]`, „Skutek” `[wniosek]`.

## 5. Poza belką

| Element | Gdzie na II stopniu | Co by to dało | Czy warto `[wniosek]` |
|---|---|---|---|
| Rama płaska | Poznań 2 z 3 projektów ZMB, dynamika ram, Lublin, Radom | te same wykresy co w belce, mechanizmy plastyczne, siła krytyczna, postacie drgań | **tak, pierwsza.** Rozwiązanie z Poznania odtworzyłem co do 0,03%, więc jest na czym testować (rozdział 8) |
| Kratownica | Kraków, Częstochowa, Zielona Góra | prosty wynik, kolor prętów mówi wszystko. Ten sam rachunek przyda się w modelu ST | tak, tanio po ramie |
| Słup | Kraków: zginanie ze ściskaniem, Kielce: interakcja M-N | silnik ma już bryłę nośności N, M, M_bok. Brakuje ekranu z punktem w środku krzywej, który się przeciąga | tak |
| Stopa i ława | Olsztyn, na innych uczelniach opisane w [22c](22c-studia-konstrukcje-betonowe.md) | naprężenia pod stopą to znany już rdzeń, tylko bez rozciągania | tak, mała stopa. Osiadania i palowanie nie |
| Tarcza | wykłady, prace dyplomowe | obraz przepływu sił, którego nie ma w podręczniku | później. Model ST jako rysunek, nie MES |
| Powłoka, zbiornik | Poznań, Gdańsk, Szczecin, Gliwice | dużo projektów | nie. Inna teoria i inny ekran |
| Rama 3D | Zielona Góra: metoda sił w 3D, Wrocław: cztery przykłady | sześć sił w pręcie, trudny do wyobrażenia obraz | po ramie płaskiej |

Kolumna „Gdzie” `[sprawdzone]`.

## 6. Wykładowca

### 6.1. Jak rozdaje dane

| Sposób | Gdzie | Wada |
|---|---|---|
| Puste pola wypełniane ręką | [Poznań][ts3] | praca przy każdym studencie, nie ma śladu, kto co dostał |
| Puste pola z zakresem, na przykład „l = … (0,5÷2 m)” | [Kraków][pk] | jak wyżej, ale zakresy to już gotowy opis parametrów |
| Liczby z nazwiska i indeksu | [Zielona Góra][soc]: a = liczba liter imienia / 2, b = liczba liter nazwiska / 2, c = średnia cyfr indeksu, P = suma cyfr, układ z ostatniej cyfry | długie nazwisko to długa belka. Przy sześciu cyfrach P = 6·c, a q₂ = 2·b, więc dane nie są niezależne `[policzone]` |
| Numerowane tematy | Wrocław, z numerem tematu w nazwie pliku ([instrukcja][pak]) | ktoś musi ułożyć tabelę |
| Cyfry numeru w Excelu | [USA][russ], [badanie z 2026][fro] | w badaniu trafiały się te same dane i trzeba było brać inne cyfry |
| Wybór z zestawienia | [Rzeszów][prz] | |

Wszystkie wiersze `[sprawdzone]`. Przy dwóch przypadkowych cyfrach w grupie 30 osób szansa na choć jedną parę z tymi samymi danymi to 99% `[policzone]`.

**Czy to pomaga?** W [badaniu 97 studentów][fro] dane indywidualne zmniejszyły różnicę między oceną z domu a egzaminem o 38 do 71%. Stało się tak, bo spadły oceny z domu. Egzaminy nie wypadły istotnie lepiej `[sprawdzone]`. Same warianty pokazują więc prawdę, ale nie uczą `[wniosek]`.

### 6.2. Jak sprawdza

- **Poznań:** „weryfikuje poprawność stosowanych metod, ale nie sprawdza obliczeń”, za które odpowiada wyłącznie student ([karta][zmb]) `[sprawdzone]`.
- **Lublin:** projekt na papierze, własne rysunki, nie skopiowane z Soldisa ani RM-Win, a obok wydruki sił z programu. „Przyjęty” znaczy bezbłędny, wolno poprawiać trzy razy. Do każdego projektu pisemna obrona ([zasady][lub]) `[sprawdzone]`.
- **Zielona Góra:** każde zadanie dwa razy, analitycznie i numerycznie. Ocena rośnie z liczbą konsultacji, przy oddaniu jest sprawdzian ([temat][soc]) `[sprawdzone]`.
- **Koszalin:** prowadzący mechanikę budowli mówi, że sztuczna inteligencja podważyła rutynowe sprawdzanie. Zrezygnował z kolokwiów i pozwala uczyć się na błędach ([konferencja 2026][ete]) `[sprawdzone]`.

Wzorzec jest jeden: **ręcznie, programem, porównanie, obrona** `[wniosek]`. Strzemię ma być drugim i trzecim krokiem, a do czwartego dawać pytania.

### 6.3. Narzędzia na zajęciach

| Narzędzie | Gdzie i do czego |
|---|---|
| RM-Win, Soldis | Częstochowa: kontrola reakcji i sił. Lublin: wydruki do projektu |
| Robot | Gliwice: dwa semestry laboratorium. Częstochowa: kratownice i linie wpływu. Radom: sprawdzenie projektów. Wrocław: własna instrukcja katedry |
| Mathcad | Częstochowa: równania kanoniczne. Lublin: dozwolony zamiast ręcznych. Szczecin i Warszawa: przykłady i prace |
| Scilab | Poznań: macierze ram |
| Abaqus | Poznań i Radom, II stopień |
| IDEA StatiCa | Warszawa, zajęcia do wyboru |

Źródła: [Częstochowa][pczm], [Lublin][lub], [Gliwice][cin], [Radom][rad], [Wrocław][k11], [Szczecin][web], [Poznań][lit], [Warszawa][idea] `[sprawdzone]`. SMath nie pojawił się ani razu.

### 6.4. Co wykładowcy dorabiają sami

| Kto | Co zrobił | Czego to dowodzi |
|---|---|---|
| A. Zaborski, Kraków | [arkusze „Sprawdź”][pk] do projektów: wpisuje się dane studenta, wychodzą wyniki i wykresy | potrzebny klucz do dowolnych danych |
| ten sam | [programy][pkods] Statyka, Przekrój (z rdzeniem), Winkler, Naprężenia pod DOS i Section w Javie. Tematy każą dołączyć ich wydruk | potrzebne małe narzędzie do jednego zagadnienia. Dziś uruchamia się je przez emulator DOS |
| ten sam | [16 ćwiczeń z metod numerycznych][pknum], nigdy nieużytych, bo „zwyciężyła koncepcja ćwiczeń papierowo-tablicowych” | nowe narzędzie musi pasować do papieru i tablicy |
| T. Socha, Zielona Góra | [arkusz do płaskiego stanu naprężenia][socm], listy zadań, „wykresy w pamięci” z odpowiedziami | potrzebne ćwiczenia ze szkicowania |
| Zakład Dynamiki Budowli, Wrocław | program [DYNLAB][zdb] | jak wyżej, dla drgań |
| Katedra w Krakowie | [kod w Mathcadzie][kpm], który pokazuje odkształcenie przy zadanych funkcjach | potrzebny obraz, nie liczba |
| L. Chodor | [arkusz żelbetu][cho] z przykładami do pobrania | żelbet w Excelu nadal jest potrzebny |

Wszystko `[sprawdzone]`, ostatnia kolumna `[wniosek]`.

Materiały znikają: karta z Poznania podaje adres, pod którym jest dziś serwis o budowie domów, inny pracownik odsyła do [platformy za logowaniem][dem], a działy z programami w Rzeszowie są puste `[sprawdzone]`. Zadanie zapisane jako plik przeżyje zmianę strony `[wniosek]`.

### 6.5. Czego brakuje i co z tym zrobić

| Potrzeba | Dziś | W Strzemieniu | Praca |
|---|---|---|---|
| Dane indywidualne | ręcznie | plik zadania i numer z listy (rozdział 7) | średnia |
| Klucz | własny arkusz do każdego tematu | tabela: numer, dane, wyniki. Do druku i do arkusza | mała po powyższym |
| Gdzie student się pomylił | uwagi na marginesie | wpisane liczby porównane po kolei, z nazwą typowego błędu | średnia |
| Rzutnik | tablica, slajdy | jeden krok na ekranie, duże pismo, wyniki zakryte. „Krok po kroku” już jest | mała |
| Obrona | pytania z głowy | trzy pytania z tej samej belki: „co się stanie, gdy…”, odpowiedź od razu na bryle | mała |
| Kontrola przez studenta | wydruk z Robota lub RM-Win | jedna strona z numerem wariantu, wykresami i sprawdzeniem równowagi | mała |

`[wniosek]`

**Na pokaz w Poznaniu** `[wniosek]`: wziąć ich własny formularz „nośność graniczna belek”, zamienić na plik, przy wykładowcy zrobić 30 wariantów z kluczem i chwycić przegub na ekranie. To ich temat i ich rysunki, a nie nasz przykład.

### 6.6. Co dobre programy dydaktyczne robią lepiej

| Program | Co robi | Co wziąć |
|---|---|---|
| [Structural playground][ply], Saloniki | 16 stron, każda to jeden plik do jednego zagadnienia, działa bez sieci. Przekrój, ε, σ i siły na wspólnych poziomach. Jest rdzeń, koło Mohra, ukośne zginanie, żelbet według Eurokodu 2 | **najbliższy nam.** Jedno zagadnienie na stronie i odnośnik, który je otwiera. Nie ma wariantów, klucza ani całej belki, i tu jest nasze miejsce |
| [PrairieLearn][prl], Illinois | student **rysuje wykres myszą**, a program sprawdza, czy leży blisko krzywej, czy rośnie i czy zera są na miejscu | szkic wykresu momentów i ocena kształtu bez sztucznej inteligencji |
| [Meclib][mec] do Moodle, Brandenburgia | rysunek belki powstaje z listy obiektów, bez programowania. Ponad 200 zadań. Sprawdza po kolei i przerywa na pierwszym błędzie. Mówi, czy to zaokrąglenie, jednostki, czy zły wzór | kolejność sprawdzania i te trzy odpowiedzi |
| [Engineering Statics][est] | GeoGebra: przesuwasz siłę, rysujesz V i M, dostajesz nowe zadanie | przycisk „następne zadanie” |
| [e-Task][sal], Australia | dane dla każdego, ocena bez udziału prowadzącego, niezależna od liczby osób. Ułożenie jednego zadania zajmuje 4 do 6 godzin | wadę: tyle nie ma nikt. U nas zadanie ma powstać z belki narysowanej na ekranie |
| Zestawy [Mola][ete] w Koszalinie | sprężysty model w ręku, widać odkształcenie | odkształcenie zawsze widoczne i duże |

Wszystkie `[sprawdzone]`, ostatnia kolumna `[wniosek]`. PhET ma dobre symulacje z fizyki, ale belki żelbetowej tam nie szukałem.

## 7. Projekt jako dane

### 7.1. Zasada

Zadanie to plik. Program nie zna żadnego tematu z nazwy: zna elementy (belka, stopa, rama) i umie wstawić liczby do pól. Nowy rocznik to nowy plik albo nowe zakresy.

| Część pliku | Co mówi | Skąd się bierze |
|---|---|---|
| `element` | co liczymy: belka, rama, kratownica, słup, stopa, tarcza | wybór |
| `wzor` | zwykły projekt Strzemienia, narysowany na ekranie | wykładowca buduje belkę jak zawsze |
| `parametry` | nazwa, jednostka i zakres z krokiem albo lista | klika liczbę przy belce i wpisuje „od, do, co” |
| `dane` | które pole dostaje który parametr, też wzorem: `=2*L` | powstaje samo przy kliknięciu |
| `dopuszczalne` | jakie warianty są rozsądne, na przykład ξ od 0,08 do 0,40 | domyślne, do zmiany |
| `pytania` | co oddać, z jaką tolerancją, za ile punktów | zaznacza na liście wielkości |
| `typoweBledy` | nazwa i **zmiana w danych**, która ten błąd odtwarza | lista gotowych, do dopisania |
| `zapis` | V czy T, γ_C, kombinacja, metoda, liczba cyfr | raz na przedmiot |
| `ziarno` | kolejność wariantów | losuje się raz i zostaje w pliku |

`wzor` i `zapis` to propozycja, reszta działa w prototypie `[wniosek]`.

```json
{
  "tytul": "Podciąg dwuprzęsłowy, zginanie",
  "element": "belka",
  "parametry": {
    "L": { "nazwa": "Rozpiętość przęsła", "jednostka": "m", "od": 5, "do": 7, "co": 0.25 },
    "p": { "nazwa": "Obciążenie użytkowe", "jednostka": "kN/m", "od": 8, "do": 24, "co": 2 },
    "beton": { "nazwa": "Beton", "z": ["C25/30", "C30/37"] }
  },
  "dane": { "belka.dlugosc": "=2*L", "belka.podpory.1.x": "=L", "obciazenia.1.q1": "=p", "materialy.beton": "=beton" },
  "dopuszczalne": { "ksi": [0.08, 0.4] },
  "pytania": [{ "wielkosc": "M_Ed", "tolerancja": 0.02, "punkty": 2 }, { "wielkosc": "A_s1", "tolerancja": 0.03, "punkty": 3 }],
  "typoweBledy": [
    { "nazwa": "pominięty ciężar własny", "zmiana": { "ciezarWlasny": false } },
    { "nazwa": "γC = 1,5 zamiast 1,4", "zmiana": { "parametry.gammaC": 1.5 } }
  ],
  "ziarno": 2027
}
```

### 7.2. Pięć decyzji

1. **Numer z listy, nie indeks.** Program ustawia wszystkie kombinacje w kolejności z ziarna i bierze po kolei te, które spełniają warunki. Wariant 7 to siódmy w kolejce, więc nikt nie ma tego samego. Nazwisk i indeksów program nie zna.
2. **Drugi rocznik to dalszy ciąg kolejki.** Grupa z 2027 bierze numery 1 do 120, następna 121 do 240. Dane nie powtórzą się, dopóki starczy kombinacji.
3. **Wariant sprawdza silnik, nie wykładowca.** Belka, której nie da się zazbroić, nigdy nie trafi do studenta.
4. **Typowy błąd to zmiana danych.** Program liczy tę samą belkę źle i porównuje z odpowiedzią. Nie trzeba do tego kodu ani sztucznej inteligencji.
5. **Wzory tylko z działań i nawiasów.** Plik od obcej osoby nie może niczego uruchomić.

Ocena odpowiedzi idzie w stałej kolejności: dobrze, zły znak, typowy błąd z nazwy, zła jednostka, nie zgadza się. Gdy student pomylił się w M_Ed, dalsze kroki trzeba liczyć od jego liczby, bo inaczej jeden błąd psuje całą ocenę `[wniosek]`. Prototyp tego nie robi.

### 7.3. Próba na dwóch elementach `[policzone]`

Prototyp poza repo: 66 wierszy części wspólnej, która nie zna ani belki, ani stopy, i 30 wierszy opisu obu elementów.

| | Podciąg dwuprzęsłowy | Stopa fundamentowa |
|---|---|---|
| Silnik | Strzemię bez zmian | wzory Eurokodu 7, załącznik D.4 |
| Kombinacji | 4536 | 5400 |
| Czas na 240 wariantów | 1,5 s | 0,01 s |
| Odrzucone po drodze | 81 | 369 |
| Powtórzenia | 0 | 0 |
| Dwa przebiegi | identyczne | identyczne |
| Rozrzut odpowiedzi | M_Ed 75 do 249 kNm, A_s1 4,5 do 13,8 cm² | R_d 1072 do 2847 kN |

Rozpoznawanie błędów na pierwszych 12 wariantach, odpowiedź zaokrąglona do trzech cyfr:

| Błąd | Rozpoznany | Nie do rozpoznania |
|---|---|---|
| pominięty ciężar własny | zawsze, z każdej z czterech wielkości | |
| obciążenia bez współczynników | zawsze | |
| bez najgorszego układu przęseł | z momentu w przęśle | z momentu nad podporą, bo tam najgorszy jest pełny układ |
| γ_C = 1,5 zamiast 1,4 | z ξ | z A_s1, bo pole stali zmienia się mniej niż tolerancja |
| stopa bez siły poziomej, bez spójności | zawsze z R_d | |
| stopa bez momentu | z długości efektywnej | z R_d w 10 z 12, zmiana mniejsza niż tolerancja |

Wniosek dla układającego: warto pytać o wielkość pośrednią, a nie tylko o wynik końcowy. Program może sam ostrzec, że żadne pytanie nie wykryje danego błędu `[wniosek]`. Na 60 wariantach błąd układu przęseł nie został nazwany w 2 do 4 przypadkach, a na 12 zawsze.

### 7.4. Zadania inne niż belka

Element dostarcza trzy rzeczy: pusty projekt, funkcję „dane na wielkości z nazwami” i rysunek. Reszta (warianty, klucz, sprawdzanie, wydruk) jest wspólna.

| Element | Parametry | Wielkości do klucza |
|---|---|---|
| Belka | rozpiętości, obciążenia, przekrój, układ podpór | reakcje, M, V, ξ, A_s, w_k, ugięcie, q graniczne |
| Rama, kratownica | współrzędne węzłów, przekroje, obciążenia, wybór schematu | przemieszczenia węzłów, siły na końcach prętów, siła krytyczna |
| Słup | wysokość, N, M, wymiary | mimośrody, efekt drugiego rzędu, A_s |
| Stopa, ława | wymiary, siły, grunt | mimośród, naprężenia w narożach, R_d, A_s |
| Tarcza | wymiary, siły, położenie węzłów | siły w prętach S i T, A_s, naprężenie w węźle |

Dwa typy zadań wymagają więcej niż liczb `[wniosek]`:

- **Wybór schematu**, jak pięć belek w formularzu z Poznania: parametr z listą, w której każda pozycja to osobny `wzor`.
- **Łańcuch**, jak strop opisany w [22c](22c-studia-konstrukcje-betonowe.md): reakcja jednego elementu jest obciążeniem następnego. W `dane` potrzebny jest zapis „wynik elementu 1”. Zrobić dopiero, gdy będą dwa elementy.

### 7.5. Czego to nie rozwiąże

- **Klucza nie da się ukryć.** Program jest otwarty i zawsze daje ten sam wynik, więc student też go dostanie. Klucz ma pomagać w nauce, a o ocenie decyduje obrona, tak jak dziś.
- Nie oceni rysunku zbrojenia, opisu ani doboru koncepcji.
- Wariant z tą samą liczbą kroków może być trudniejszy, gdy zmienia się przypadek, na przykład oś obojętna schodzi do środnika. Warunek w `dopuszczalne` może tego pilnować.

### 7.6. Kolejność

1. Mechanizm plastyczny w Próbie: przegub do przesuwania, q i P obok procentu. Mała praca, trafia w temat z Poznania.
2. Plik zadania, warianty, klucz do druku i arkusza, tylko dla belki.
3. „Wpisz swoje liczby”: zgodność, znak, jednostka, typowy błąd. Potem liczenie dalej od liczby studenta.
4. Rama i stopa jako kolejne elementy tego samego formatu.
5. Belka sprężona.

`[wniosek]`

## 8. Zadania z wynikami

„Moje” liczyłem osobnym skryptem, bez silnika Strzemienia.

| Nr | Element | Zadanie | Wynik źródła | Moje | Do czego |
|---|---|---|---|---|---|
| 1 | belka | [Kraków, arkusz do projektu 4][pk4]: trzy przęsła 2·1,1 m, siły 1,5P, 2P i P, teownik 7×30 i 35×9 cm, 90 MPa | M_pl 403,99 kNm, P 734,5 kN | 403,99 i 734,5, twierdzenie statyczne | mechanizm |
| 2 | belka | [Poznań, ćwiczenie 3][gum]: przęsła 3+2 i 4 m, P = 3qL, dwuteownik, 200 MPa | W_pl 2100 cm³, M₀ 420 kNm, q₁ 0,444·M₀, q₂ 0,728·M₀ | tak samo. **q₁ to 186,7 kN/m, w źródle błędnie 82,6** | mechanizm, wykrywanie pomyłek |
| 3 | belka | to samo, trójkąt o podstawie 30 i wysokości 31,6 cm | W_pl 2985 cm³ | **2928 cm³**, źródło podwaja jedną połówkę | przekrój plastyczny |
| 4 | belka | dwa przęsła 5 m, żelbet, rozdział 4.1 | brak | 70,2, 65,2 i 60,0 kN/m | Próba |
| 5 | belka ściskana | [Kraków, arkusz do projektu 1][pk1]: l = 4 m, N = 100 kN, P = 20 kN, 62×124 mm, 200 GPa | M 21,47 kNm, w 14,7 mm, σ 148,2 MPa | 21,47, 14,7 i 148,2 | drugi rząd |
| 6 | rama | [Poznań][lit]: słup 5 m, rygiel 5+4 m, sprężyna 236 262 kN/m, I 240 i I 260 | sprężyna 8,456 kN, utwierdzenie 14,606 kN i 11,528 kNm | 8,456, 14,606 i 11,528 | rama, przegub, sprężyna |
| 7 | stopa | [Olsztyn][uwm]: 2×3 m, V 1043,8 kN, H 118 kN, φ′ 15,9°, c′ 21,7 kPa | e 0,181 m, V_d 1422,6 kN, R_d z odpływem 1568,7 kN | 0,181, 1422,6 i **1531 kN**. Z liczb podstawionych w źródle też wychodzi 1531, więc to pomyłka rachunkowa | stopa |
| 8 | stopa | ta sama, bez odpływu i poślizg | 1662,4 i 177,4 kN | 1654 i 177,6 kN | stopa |
| 9 | tarcza | [Rzeszów][tar]: rozpiętość 5,7 m, grubość 0,3 m, C30/37, model ST | T 407,8, 181,6 i 900 kN, A_s 9,71, 4,32 i 21,42 cm², σ_Rd,max 11,3 MPa | 9,71, 4,32, 21,43 cm² i 11,3 MPa | model ST |
| 10 | belka zespolona | [Access Steel][acc]: 9 m, IPE 400 S355, płyta 14 cm, C25/30, 74 sworznie | nośność, łączniki i ugięcie na 16 stronach | nie liczyłem | zespolenie |
| 11 | belka sprężona | 44 przykłady zebrane w [11, rozdział 6](11-sila-podluzna-sprezenie.md) | tam | 34 zgodne | sprężenie |

Policzyłem zadania z pięciu źródeł: arkuszy z Krakowa, dwóch opracowań z Poznania, przykładu z Olsztyna i artykułu z Rzeszowa. W dwóch (Poznań, ćwiczenie 3, i Olsztyn) są pomyłki rachunkowe, a z obu uczą się studenci `[policzone]`.

## 9. Luki w badaniu

- **Strona wykładowcy z gotowym projektem belki sprężonej.** Szukałem w Poznaniu, Krakowie, Rzeszowie, Warszawie i Łodzi. Publicznie są karty i artykuły, a pełne projekty tylko w serwisach, z których nie korzystałem.
- **Większość stron z Poznania jest pusta.** Z 18 sprawdzonych adresów pracowników cztery mają treść, pozostałe, które otworzyłem, przenoszą na stronę główną uczelni. Tak jest u prowadzących sprężone, zespolone i mosty.
- **Mosty we Wrocławiu:** materiały prowadzącego istnieją, ale widziałem je tylko w wynikach wyszukiwarki.
- **Nie otworzyły się:** oferta prac dyplomowych z Krakowa (błąd serwera), program studiów z Lublina (przeciążony), prace z KTH, artykuł Huerty i innych o arkuszach w Moodle, tematy z Koszalina, karty Konstrukcji betonowych na stronie Politechniki Warszawskiej, strona koła naukowego z Gdańska.
- **Polskie prace magisterskie** są zwykle zamknięte. Pełny opis znalazłem dla jednej, dla drugiej tylko temat.
- Opisy z Wrocławia pochodzą z 2011 r., a z Gdańska ze starszego programu. Dyskusja o kształceniu jest z 2015 r.
- Żaden wykładowca nie widział prototypu. Rozdział 7 trzeba pokazać choć dwóm osobom, zanim powstanie ekran.

[ks]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/2/Konstrukcje%20spr%C4%99%C5%BCone%20(KS).pdf
[mb]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Budownictwo%20drogowe%2C%20mostowe%20i%20kolejowe/2/Mosty%20betonowe%20(MB).pdf
[mki]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Budownictwo%20drogowe%2C%20mostowe%20i%20kolejowe/1/Mechanika%20konstrukcji%20in%C5%BCynierskich%20(MKI).pdf
[kb2]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/1/Konstrukcje%20betonowe%20z%20elementami%20BIM%20(KBzeBIM).pdf
[kz]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/1/Konstrukcje%20zespolone%20(KZ).pdf
[mk]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/1/Metody%20komputerowe%20(MK).pdf
[zmb]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/1/Zaawansowana%20mechanika%20budowli%20(ZMB).pdf
[an]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/2/Analiza%20numeryczna%20(AN).pdf
[ipkb]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/2/In%C5%BCynieria%20po%C5%BCarowa%20konstrukcji%20budowlanych%20(IPKB).pdf
[gli]: https://www.polsl.pl/rb/wp-content/uploads/sites/56/2025/11/2025_BudB-BMIP_NM2PBKZS19_Projektowanie-i-badania-konstrukcji-zelbetowych-i.pdf
[ib]: https://www.inzynieriaibudownictwo.pl/images/dyskusje/inzyn_9_dyskusje_o_ksztalceniu_studentow_wydzialow_budowlanych_w_zakresie_konstrukcji_sprezonych.pdf
[pwr2]: https://wbliw.pwr.edu.pl/d/HGBUJIA1JEFR3CkV0ShNDPF0WUXJ_WEFAGRoIVURNFDgPW1ZpCBt1FSVcVnRKAkETFkgHOjkIQUAaLghBOQcKb1lDCD4BFW1aClkQelJSBVsCQ0N_YE8eEB9nWxMgBRUjFxUH/opisy_kursow_ii_st_stacjonarne.pdf
[pg2]: https://wilis.pg.edu.pl/documents/10683/32719158/studia_2_stopnia_stacjonarne.pdf
[prz]: https://krk.prz.edu.pl/karta.pl?mk=1287&format=html&C=2025
[kie1]: https://wbia.tu.kielce.pl/wp-content/uploads/2023/07/KB-N-712-Konstrukcje-sprezone.pdf
[kie2]: http://wbia.tu.kielce.pl/wp-content/uploads/2017/10/wybrane-zagadnienia-z-konstrukcji-betonowych_n2.doc
[pcz]: https://wb.pcz.pl/fcp/aGBUKOQtTKlQhbx08SlkTUQdLUWRuHQwFDBoIVURNWHRQFVZpCFghUHcKVigEQUw/239/public/wydzialy/programy_studiow/sylabusy_s2_bim.pdf
[pczm]: https://usosweb.pcz.pl/kontroler.php?_action=katalog2%2Fprzedmioty%2FpokazPrzedmiot&kod=WB-BIM-D1-MEBEB-04
[pbs]: https://sylabusy.pbs.edu.pl/pl/document/067f9fa0-e58f-4f1c-9c9d-037ddf1753a6.pdf
[zut]: https://prk.zut.edu.pl/pl/2020-2021/wydzial-budownictwa-i-inzynierii-srodowiska/budownictwo-S2/sylabus-190971-zlozone-konstrukcje-betonowe-ii.html
[ts3]: https://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/TS_03.pdf
[gum]: https://michal.guminiak.pracownik.put.poznan.pl/dydaktyka.html
[lit]: https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/proj170.pdf
[dem]: https://michal.demby.pracownik.put.poznan.pl/index.php/dydaktyka/
[demcv]: https://michal.demby.pracownik.put.poznan.pl/index.php/cv/
[pk]: http://limba.wil.pk.edu.pl/~az/projekt.php
[pk0]: http://limba.wil.pk.edu.pl/~az/proj/pr_0.pdf
[pk1]: http://limba.wil.pk.edu.pl/~az/proj/pr_1_st_2.xls
[pk4]: http://limba.wil.pk.edu.pl/~az/proj/pr_4_nst_2.xls
[pkods]: http://limba.wil.pk.edu.pl/~az/odsylacze.php
[pknum]: http://limba.wil.pk.edu.pl/~az/lab_num.php
[kpm]: http://limba.wil.pk.edu.pl/kpmoc/
[soc]: http://staff.uz.zgora.pl/tsocha/dydaktyczne/proj1mb2.pdf
[socm]: http://staff.uz.zgora.pl/tsocha/materialy_dydaktyczne.html
[uwm]: http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/stopa-2015.pdf
[pak]: https://zdb.pwr.edu.pl/pakos/do_pobrania/PSB_INFORMACJA.pdf
[zdb]: https://zdb.pwr.edu.pl/dydaktyka.html
[k11]: https://k11-wbliw.pwr.edu.pl/dydaktyka
[web]: https://weber.zut.edu.pl/index.php?id=6678
[lub]: https://wbia.pollub.pl/wydzial/struktura-wydzialu/katedra-mechaniki-budowli/pracownicy/jakub-gontarz/informacje-dla-studentow
[cin]: http://repolis.bg.polsl.pl/Content/76764/REPO-86313_-_Wprowadzenie-do-mode.pdf
[rad]: http://katedrabudownictwa2.uniwersytetradom.pl/index.php/baza-dydaktyczna/
[idea]: https://www.il.pw.edu.pl/oprogramowanie-idea-statica-na-wil/
[pwrepo]: https://repo.pw.edu.pl/info/master/WUTfc92e6a136f14374806a95a42904eae0/?r=diploma&tab=&lang=en
[pbt]: https://wb.pb.edu.pl/wp-content/uploads/2025/04/KKBiMB_tematy_1_stopien_2025_2026_BUD.pdf
[uzt]: https://ib.uz.zgora.pl/fcp/6HVEUFAgNARASPgMAUVFOS1VJSE4aEgYPOxoISVwdEQoLS0YfBw8NRklJHB9OR0YFGSwAGhQfBQgHBw0JCUVeBxQUDxk/89/public/dyplomowanie/tematyka_prac_dyplomowych_2025.pdf
[cha]: https://odr.chalmers.se/server/api/core/bitstreams/c35ac9e6-1a5a-4ad9-98f7-b6ab22234a82/content
[aal]: https://vbn.aau.dk/ws/files/307165023/Masters_thesis_BCM.pdf
[tur]: https://webthesis.biblio.polito.it/40515/1/tesi.pdf
[tar]: http://doi.prz.edu.pl/pl/pdf/biis/434
[csus]: https://athena.ecs.csus.edu/~ericm/ce113/RC-Beam-Assignment3.pdf
[asee]: https://peer.asee.org/implementation-of-a-laboratory-experience-in-reinforced-concrete-courses.pdf
[russ]: https://sites.asee.org/se/wp-content/uploads/sites/56/2021/04/2012ASEESE606.pdf
[fro]: https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2026.2000404/full
[ete]: https://cne.pg.edu.pl/kalendarium/etee/etee-2026/wystapienia
[cho]: https://chodor-projekt.net/encyclopedia/belki-zelbetowe-przyklady/
[ply]: https://github.com/rclab-auth/structural-playground
[prl]: https://docs.prairielearn.com/elements/pl-sketch/
[mec]: https://stack-assessment.org/CaseStudies/2025/Mechlib/
[est]: https://engineeringstatics.org/Chapter_08-geogebra-interactives.html
[sal]: https://aaee.net.au/wp-content/uploads/2018/10/AAEE2010-Saleh_Li-Innovative_assessment_and_feedback_system.pdf
[acc]: https://www.piks.com.pl/wp-content/uploads/2015/05/SX015a-PL-EU.pdf
