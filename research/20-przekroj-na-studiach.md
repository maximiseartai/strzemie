# 20. Przekrój i belka na studiach: co student musi oddać i co z tego pokazuje program

Stan na 30.12.2026. Punkt wyjścia: uwaga zleceniodawcy, że na Politechnice Poznańskiej szukało się rdzenia przekroju i jeszcze jednej wartości, oznaczanej literą „jakby odwrócone, zaokrąglone E”.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[z wyszukiwarki]` = widziałem tylko fragment w wynikach. `[wyprowadzone]` = wynika z mechaniki lub normy. `[policzone]` = mój rachunek. `[wniosek]` = moja ocena.

## 0. Odpowiedź w skrócie

1. **Rdzeń jest w programie studiów wprost.** Projekt nr 5 Zakładu Wytrzymałości Materiałów Politechniki Poznańskiej każe wyznaczyć oś obojętną, wykres σ od siły w podanym punkcie, współrzędne rdzenia i go narysować ([opis][pp5]) `[sprawdzone]`. To samo oddają studenci w Krakowie, Wrocławiu, Rzeszowie i Gdańsku.
2. **„Odwrócone zaokrąglone E” to najpewniej ξ (ksi), a dokładnie ξ_eff**, względna wysokość strefy ściskanej. Liczy się ją w każdym projekcie belki żelbetowej i porównuje z ξ_eff,lim. Uzasadnienie w rozdziale 2. Pewność da dopiero pokazanie litery zleceniodawcy.
3. **Program miał prawie wszystko o belce, a prawie nic o samym kształcie przekroju.** Znał A, środek ciężkości i momenty bezwładności, ale ich nie pokazywał. Nie znał rdzenia, osi głównych, promieni, wskaźników ani ξ_eff.
4. Dodane: rdzeń dla wszystkich kształtów, siła do przesuwania, charakterystyki z krokami, ξ_eff, ξ_eff,lim, ζ_eff i stopień zbrojenia.
5. Dodane później: linie wpływu, wzory na siły w przedziałach, reakcje krok po kroku i wymiarowanie od momentu do prętów (rozdział 6).
6. Naprężenia główne z kołem Mohra oraz faza I i II też są już w przekroju.

## 1. Co student oddaje

### 1.1. Politechnika Poznańska, Budownictwo, studia I stopnia

| Przedmiot | Co trzeba oddać | Źródło |
|---|---|---|
| Wytrzymałość materiałów 1, semestr 2 | Projekty 1 do 4. Na ćwiczeniach osobny temat „mimośrodowe działanie siły normalnej, rdzeń przekroju” | [karta WM1][wm1] `[sprawdzone]` |
| Wytrzymałość materiałów 2, semestr 3 | Projekty 5 do 8. Piąty to rdzeń | [karta WM2][wm2] `[sprawdzone]` |
| Mechanika budowli 1 i 2 | Przemieszczenia z pracy wirtualnej, metoda sił, metoda przemieszczeń, dynamika. Na wykładzie linie wpływu | [MB1][mb1], [MB2][mb2] `[sprawdzone]` |
| Konstrukcje betonowe I, semestr 5 | Projekt stropu płytowo-belkowego. Na ćwiczeniach przekroje prostokątne i teowe, pojedynczo i podwójnie zbrojone, rysy i ugięcia. Na wykładzie metoda ogólna i uproszczona, obwiednia statyczna i materiałowa | [karta KB1][kb1] `[sprawdzone]` |

Karta Konstrukcji betonowych II nie dała się pobrać (serwer odmówił).

Projekty z wytrzymałości materiałów i to, co ma z nich program:

| Projekt | Wielkości i rysunki | Program przed zmianą | Teraz |
|---|---|---|---|
| [1][pp1], przekrój symetryczny | środek ciężkości, główne momenty bezwładności | liczył, nie pokazywał | jest, z krokami |
| [2][pp2], przekrój bez symetrii | momenty w osiach środkowych, moment dewiacji, kierunek osi głównych, momenty główne, kontrola niezmiennikami, rysunek osi | nie było | jest, z krokami i rysunkiem osi |
| [3][pp3], belka prosta | analiza kinematyczna, reakcje, funkcje V i M w przedziałach, wykresy | reakcje i wykresy są, funkcji i analizy kinematycznej nie ma | jest: stopień niewyznaczalności, równania równowagi, V(x) i M(x) w każdym przedziale |
| 3, przekrój belki | wykresy σ i τ | jest | jest |
| 3, przekrój belki | naprężenia główne w pięciu punktach, hipotezy Hubera i Treski, kostki naprężeń, stan odkształcenia | nie ma | nie ma, rozdział 6 |
| [4][pp4], zginanie ukośne | oś obojętna, wykres σ | jest | jest |
| [5][pp5], mimośrodowe działanie siły | oś obojętna, wykres σ, współrzędne i rysunek **rdzenia** | nie było | jest |
| [6][pp6], rama przestrzenna | wykresy N, V, M, T | belka tak, rama poza zakresem | bez zmian |
| [7][pp7], pręt wspornikowy 3D | N, V, M_y, M_z, T, oś obojętna, σ i τ, największe naprężenie zredukowane | wszystko poza zredukowanym | bez zmian |
| [8][pp8], słup | siła krytyczna | nie dotyczy belek | nie dotyczy |

### 1.2. Inne uczelnie

| Uczelnia | Co jest o przekroju | Źródło |
|---|---|---|
| Politechnika Krakowska | Projekt 17 „mimośrodowe rozciąganie” i projekt 18 „rdzeń”: określić i narysować rdzeń przekroju bez symetrii. Rozdział A. Bodnara ma cztery policzone rdzenie | [lista][pkl], [projekt 18][pk18], [rozdział 14][pk14] `[sprawdzone]` |
| Politechnika Wrocławska | Lista 19 zadań ze ściskania mimośrodowego, z tego osiem o rdzeniu (prostokąt, trójkąt, rura, dwuteownik I400). Zadanie egzaminacyjne: wyznaczyć i narysować rdzeń | [lista][pwrs], [egzamin][pwre] `[sprawdzone]` |
| Politechnika Rzeszowska | „Mimośrodowe rozciąganie. Rdzeń przekroju. Przykłady zastosowania rdzenia w projektowaniu” | [karta][prz] `[sprawdzone]` |
| Politechnika Gdańska, WM | Rdzeń i ściskanie z wyłączoną strefą rozciąganą. Ćwiczenie 6 podaje przepis: otoczka, oś obojętna wzdłuż boku, punkt siły | [karta][pgk], [ćwiczenie 6][pg6] `[sprawdzone]` |
| Politechnika Gdańska, żelbet | Belka teowa: ξ_eff = ξ_eff,lim = 0,493, moment rysujący, charakterystyki w fazie I i II, ugięcie z ζ | [zadanie][pgz] `[sprawdzone]` |
| TU Delft | Rdzeń przekroju niesymetrycznego i niejednorodnego. Zastosowanie: belka sprężona nie ma rozciągania, gdy cięgno leży w rdzeniu | [skrypt, 1.5][del] `[sprawdzone]` |

**Wspólny zestaw** `[wniosek]`: środek ciężkości, momenty bezwładności i osie główne, wykresy σ i τ, oś obojętna, rdzeń, a w żelbecie ξ_eff wobec ξ_eff,lim, d, z, A_s, ρ, moment rysujący, fazy I i II, rysa i ugięcie.

## 2. Która litera to „odwrócone zaokrąglone E”

| Miejsce | Litera | Wygląd | Gdzie stoi obok rdzenia | Gdzie stoi przy belce żelbetowej | Ocena |
|---|---|---|---|---|---|
| 1 | **ξ**, ksi | pisane ręcznie jak zaokrąglone E z ogonkami, łatwo je zapamiętać jako odwrócone | Kraków oznacza ξ i η główne osie środkowe, od których zaczyna się rdzeń ([teoria][pks]) `[sprawdzone]` | ξ_eff i ξ_eff,lim w każdym wymiarowaniu na zginanie ([Gdańsk][pgz], [hala][min]) `[sprawdzone]` | najpewniej |
| 2 | ε, epsilon | zaokrąglone E, ale zwykłe, nie odwrócone | nie występuje | odkształcenie betonu i stali w metodzie ogólnej | możliwe |
| 3 | ω, omega | zaokrąglone E położone na plecach | Wrocław: rdzeń i współrzędna wycinkowa są na tej samej liście egzaminacyjnej ([egzamin][pwre]) `[sprawdzone]` | rzadko, jako mechaniczny stopień zbrojenia | mało prawdopodobne |
| 4 | ζ, dzeta | haczyk, raczej C z ogonkiem niż E | nie występuje | ζ_eff = z/d, zawsze razem z ξ_eff | mało prawdopodobne jako litera, pewne jako wielkość |
| 5 | e, mimośród | zwykła litera, trudno zapomnieć jej nazwę | zawsze | przy słupach | odpada |

Dlaczego ξ przed ε `[wniosek]`:

- Zleceniodawca oglądał panel, na którym kolumna ε była już podpisana, i mimo to powiedział, że czegoś brakuje. ξ na tym ekranie nie było.
- Mówił o „wartości” obok rdzenia i naprężeń. ξ_eff to jedna liczba, którą się wyznacza i sprawdza. ε to rozkład.
- Zapomniał nazwy litery. Epsilon zna każdy z matematyki, ksi prawie nikt.

Dlaczego ω niżej: karty z Poznania mają tylko skręcanie swobodne prętów cienkościennych, więc współrzędnej wycinkowej tam nie ma.

ξ i ζ myli się nawet w materiałach. Zadanie z Gdańska liczy współczynnik ζ, a w ostatnim wzorze zapisuje go jako ξ `[sprawdzone]`. Dlatego na ekranie obie litery stoją obok siebie, a dymek zaczyna się od ich nazwy.

**Jak to rozstrzygnąć:** pokazać zleceniodawcy tabelę ξ_eff, ζ_eff, ρ w szczegółach przekroju i zapytać, czy to ta litera.

## 3. Rdzeń: jak go liczyć

### 3.1. Wzór `[wyprowadzone]`

Siła N w punkcie **e** od środka ciężkości daje w punkcie **r** naprężenie σ = (N/A)·(1 + **g**·**r**), gdzie **g** = A·J⁻¹·**e**, a J to macierz momentów bezwładności razem z momentem dewiacji.

- Punktowi siły odpowiada prosta **g**·**r** = −1, czyli oś obojętna. To biegunowość względem elipsy bezwładności.
- Oś wzdłuż boku otoczki wypukłej daje wierzchołek rdzenia. Obrót osi wokół naroża daje bok rdzenia. Rdzeń jest więc dokładnym wielokątem i ma tyle boków, ile otoczka.
- Osi głównych nie trzeba szukać. Wzór z J działa w dowolnych osiach środkowych, także dla kątownika. W osiach głównych upraszcza się do e_y = −i_z²/a_y i e_z = −i_y²/a_z z podręczników.
- Otwór zmienia A i J, ale nie otoczkę, więc rdzeń skrzynki bywa cały w pustce. To nie błąd.
- Pręty zamienione na beton dokładają (α_e − 1)·A_s. Program bierze α_e = E_s/E_cm, tak jak przy momencie rysującym.

### 3.2. Zadania ze źródeł `[policzone]`

| Przekrój | Źródło | Wierzchołki w źródle | Różnica |
|---|---|---|---|
| prostokąt | podręcznikowy | b/6 i h/6 | 0 |
| koło | podręcznikowy | promień d/8 | < 0,01 mm przy 720 bokach |
| teownik 150 × 160, środnik 50, półka 40 mm | [Politechnika Gdańska, skrypt do Matlaba][pgm] | (0; −37,78), (±13,89; 0), (±15,63; 14,17), (0; 22,67) | < 0,001 mm |
| teownik odwrócony 240 × 360, środnik i półka 120 mm | [Edupanda][edu] | (0; 74), (0; −52,9), (±25; 0), (±26,7; −24,7) | < 0,001 mm |
| kątownik 200 × 400 mm | [TU Delft, przykład 5][del] | pięć wierzchołków | < 0,5 mm, bo autorzy zaokrąglili środek ciężkości do milimetra |
| trapez prostokątny, osie obrócone o 29° | [Politechnika Krakowska, 14.5.10][pk14] | cztery wierzchołki | < 0,03 mm |

### 3.3. Niezależny rachunek `[policzone]`

`weryfikacja/rdzen.py`: 280 losowych przekrojów, po 40 z każdego z siedmiu kształtów, połowa z prętami. Charakterystyki liczy sectionproperties, a rdzeń powstaje inną drogą niż w silniku: jako część wspólna półpłaszczyzn „to naroże nie jest rozciągane”.

| Wielkość | Największa względna odchyłka |
|---|---:|
| A, środek ciężkości, I₁, I₂, kierunek osi | 5·10⁻⁹ |
| pole i wierzchołki rdzenia | 4·10⁻⁹ |
| naprężenia w narożach | 8·10⁻⁹ |
| oś obojętna | 4·10⁻⁸ |
| ξ_eff, ζ_eff | 5·10⁻⁹ |

Porównanie znalazło jeden błąd, już poprawiony: w trapezie ξ_eff było liczone na schodkach zamiast na pochyłym boku i różniło się o 0,7%.

### 3.4. Po co rdzeń w belce

- **Belka z siłą podłużną.** Siła i moment działają jak jedna siła na mimośrodzie e = M/N. Program zaczyna rysunek od tego punktu, więc od razu widać, czy przekrój jest rozciągany.
- **Zwykła belka.** Bez siły mimośród jest nieskończony, więc część przekroju jest zawsze rozciągana. Program podaje, od jakiej siły ściskającej rozciąganie by znikło. Dla belki startowej to 1487 kN. Tak działa sprężenie.
- **Granica.** Rdzeń dotyczy materiału, który cały pracuje, czyli betonu przed zarysowaniem.

## 4. ξ_eff, ζ_eff i stopień zbrojenia

| Wielkość | Wzór | Sens |
|---|---|---|
| ξ_eff | x_eff / d | jaka część wysokości użytecznej jest ściskana |
| ξ_eff,lim | λ·ε_cu3 / (ε_cu3 + f_yd/E_s) | poniżej stal płynie pierwsza i belka ostrzega. Dla stali 500 MPa i betonu do C50/60 to 0,493 |
| ζ_eff | z / d | względne ramię sił. Przy samych prętach rozciąganych w prostokącie ζ = 1 − 0,5·ξ |
| ρ_l | A_s1 / (b_w·d) | stopień zbrojenia |

Program liczy nośność metodą ogólną z wykresem paraboliczno-prostokątnym. Na zajęciach używa się metody uproszczonej z prostokątem naprężeń, 3.1.7(3). Wysokość strefy różni się o około 1%, więc ξ_eff liczymy osobno, metodą uproszczoną. Student dostaje wtedy tę samą liczbę co na kartce. W belce zginanej ukośnie albo z siłą podłużną tych wielkości nie podajemy, bo wzory są na zwykłe zginanie.

## 5. Decyzje o ekranie `[wniosek]`

- Rdzeń ma jeden przycisk w panelu przekroju. Pierwszy poziom się poza tym nie zmienia.
- Siła jest różowa, bo można ją chwycić. Zaczyna wewnątrz rdzenia, więc pierwszy ruch na zewnątrz pokazuje, po co on jest.
- Siła jest próbna i nie zmienia projektu.
- Osie główne, elipsa, charakterystyki i przekrój z prętami są pod „Szczegóły”.
- W prawo i w górę to plus. Litery osi są takie jak w reszcie programu: M_y zgina w pionie, M_z w bok.

## 6. Pozostałe pomysły ze studiów

Kolejność według wartości dla studenta. Praca: mała = jeden moduł, średnia = moduł i ekran, duża = kilka modułów.

| Nr | Co | Dlaczego | Praca |
|---|---|---|---|
| 1 | **Zrobione.** Naprężenia główne w wybranym punkcie przekroju: kostka naprężeń, kierunki, koło Mohra | Projekt 3 w Poznaniu. Tłumaczy, dlaczego rysy przy podporze są ukośne. Silnik ma σ i τ w każdym punkcie | średnia |
| 2 | Ściskanie siłą poza rdzeniem bez udziału rozciągania, jak pod fundamentem | Gdańsk ma to przy rdzeniu, Poznań uczy naprężeń pod fundamentem. Na tym samym rysunku wystarczy drugi tryb | mała |
| 3 | **Zrobione.** Fazy Ia i IIa obok siebie: x_I, x_II, I_I, I_II | Zadanie z Gdańska. Liczby są już w krokach ugięcia, brakuje rysunku | mała |
| 4 | Metoda sił krok po kroku dla belki ciągłej: układ podstawowy, δ₁₁, δ₁P, nadliczbowa | Projekt z mechaniki budowli. Program mówi, że liczy tą metodą, ale nie pokazuje drogi | duża |
| 5 | Naprężenia zredukowane Hubera i Treski | Projekty 3 i 7, ale dla stali. W betonie mówią niewiele | mała, niska wartość |

### 6.1. Co z tej listy już jest

| Co | Gdzie | Na czym sprawdzone |
|---|---|---|
| Linie wpływu reakcji, momentu podpory, M i V, z najgorszym ustawieniem siły i obciążenia rozłożonego | Wykresy, „Linie wpływu” | [Kuczma, Poznań][kuc]: belka na podporze sprężystej, wzory trzeciego stopnia i całki. [Gawęcki, Poznań][gaw15], rys. 15.14. [Bartoszek, Gliwice][bar]: pięć podpór i trzy przeguby |
| V(x) i M(x) w przedziałach, zera i ekstrema | Obliczenia, „Siły w przedziałach” | [Pakos, Wrocław][pak]: wzory i ekstremum 0,98 kNm |
| Stopień niewyznaczalności, reakcje z równań, sprawdzenie równowagi | Obliczenia, „Układ i reakcje” | Gawęcki, Pakos i Bartoszek |
| M_Ed → μ_eff → ξ_eff → ζ_eff → A_s1 → pręty, także teownik i zbrojenie podwójne | Obliczenia, „Wymiarowanie na zginanie” | [zadanie z Politechniki Gdańskiej][pgz]: 28,53 cm². J. Pędziwiatr, *Wstęp do projektowania konstrukcji żelbetowych wg PN-EN 1992-1-1:2008*, DWE, s. 99-106: 28,61, 28,23 i 15,7 cm² |

Do tego 240 losowych belek z PyNite i 240 przekrojów z równowagi (`weryfikacja/studia.py`), największa odchyłka 0,00005%.

- **Znak na rysunku.** Kuczma i Gawęcki rysują dodatnie rzędne w dół `[sprawdzone]`, Bartoszek w górę `[sprawdzone]`. Program robi jak w Poznaniu.
- **Pomyłka w źródle.** U Kuczmy w drugiej części wzoru (33) jest 118x, a powinno być 108x: tylko wtedy linia jest ciągła i zgadza się z dalszymi wynikami 64/123 i -4/41 `[policzone]`.
- **ζ_eff w teowniku** dotyczy samego środnika, tak jak na zajęciach. Ramię całego ściskanego betonu jest inne.

## 7. Luki

- Nie znalazłem publicznego projektu belki żelbetowej z Poznania, w którym widać literę ξ. Projekt ramy żelbetowej z tej uczelni ma ją według wyszukiwarki, ale strona się nie otworzyła `[z wyszukiwarki]`. Wniosek o ξ w Poznaniu opiera się na karcie przedmiotu i na innych uczelniach.
- Wykład J. Dębińskiego o mimośrodowym działaniu siły widziałem tylko jako tekst bez rysunków. Zgadza się z projektem 5.
- Kolokwiów z Poznania w sieci nie ma. Zadania egzaminacyjne znalazłem tylko z Wrocławia.

[pp1]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_01.pdf
[pp2]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_02.pdf
[pp3]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_03.pdf
[pp4]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_04.pdf
[pp5]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_05.pdf
[pp6]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_06.pdf
[pp7]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_07.pdf
[pp8]: https://zwm.put.poznan.pl/sites/default/files/projekty/projekt_08.pdf
[wm1]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/2/Wytrzyma%C5%82o%C5%9B%C4%87%20materia%C5%82%C3%B3w%20(WM1).pdf
[wm2]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/3/Wytrzyma%C5%82o%C5%9B%C4%87%20materia%C5%82%C3%B3w%20(WM2).pdf
[mb1]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/3/Mechanika%20budowli%20(MB1).pdf
[mb2]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/4/Mechanika%20budowli%20(MB2).pdf
[kb1]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/5/Konstrukcje%20betonowe%20I%20(KB1).pdf
[pkl]: http://limba.wil.pk.edu.pl/~az/projekt.php
[pk18]: http://limba.wil.pk.edu.pl/~az/proj/pr18_rdzen.pdf
[pk14]: http://limba.wil.pk.edu.pl/zwm/14mimroz.pdf
[pks]: http://limba.wil.pk.edu.pl/kpmoc/images/stories/kpmoc/pracownicy/PSz/MT/GM_teoria.pdf
[pwrs]: https://www.zwm.pwr.edu.pl/pdf/wm/wm%20II%20-%20sciskanie%20mimosrodowe.pdf
[pwre]: https://www.zwm.pwr.edu.pl/pdf/wm/WM%20II%20-%20zadania%20egzaminacyjne.pdf
[prz]: https://krk.prz.edu.pl/karta.pl?C=&format=html&mk=78
[pgk]: http://web-api.pg.gda.pl/public/file/ects/subject/270826/pl
[pg6]: https://pg.edu.pl/documents/3475966/102972642/WM06_20201102.pdf
[pgz]: https://wilis.pg.edu.pl/documents/20614119/0/KB-%C5%BBELBET-PJ_Paulina%20Janikowska.pdf
[pgm]: https://home.agh.edu.pl/~lesniak/wyklady/M_Skrypcik.pdf
[min]: http://minch.pl/projekt/Hala%20zelbetowa.pdf
[edu]: https://edupanda.org/pl/teoria/wytrzymalosc-materialow/rdzen-przekroju
[del]: https://icozct.tudelft.nl/TUD_CT/CT3109/collegestof/inhomogene_doorsneden/files/Dictaat-UK-v12.pdf
[kuc]: http://mieczyslaw.kuczma.pracownik.put.poznan.pl/linie-wplywu-w-belce-statycznie%20niewyznaczalnej_MKuczma.pdf
[gaw15]: https://mieczyslaw.kuczma.pracownik.put.poznan.pl/15.pdf
[bar]: https://repolis.bg.polsl.pl/Content/75623/Bartoszek_Marek_2025_MECHANIKA-BUDOWLI_Ustr-Stat-WYZNACZALNE_Linie-wplywu-i-obwiednie.pdf
[pak]: https://zdb.pwr.edu.pl/pakos/do_pobrania/MATERIALY%20DYDAKTYNCZE_BELKA_rev_01.pdf
