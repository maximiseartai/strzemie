# 22b. Mechanika budowli na studiach: co się oddaje, jak wygląda rozwiązanie i czego brakuje w Strzemieniu

Stan na 30.12.2026. Studia inżynierskie (semestry 3 do 6) i magisterskie. Uzupełnia [research/20](20-przekroj-na-studiach.md) i [22a](22a-studia-wytrzymalosc.md).

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło albo program. `[z wyszukiwarki]` = widziałem tylko fragment w wynikach. `[policzone]` = mój rachunek niezależnym programem MES. `[wniosek]` = moja ocena. Znacznik przy tabeli dotyczy wszystkich jej wierszy, chyba że wiersz ma własny.

## 1. Odpowiedź w skrócie

1. **Największa luka to droga, a nie wynik.** W belce statycznie niewyznaczalnej Strzemię podaje reakcje i jedno zdanie, że liczy równaniem trzech momentów. Student oddaje właśnie to, co jest pomiędzy: układ podstawowy, wykresy jednostkowe, δ, równania i kontrolę `[sprawdzone]`.
2. **Druga luka to rama.** W formularzach projektów ze stron prowadzących w Poznaniu jest 50 ram, 26 belek, 16 kratownic, 16 układów tarcz sztywnych i 4 łuki `[sprawdzone]`. Bez ramy program pomaga w mniejszej części projektu.
3. **Belki też nie da się dziś wprowadzić wiernie.** Wszystkie 8 belek z projektów metody sił i przemieszczeń ma dwie różne sztywności, I₁ i I₂, a Strzemię ma jeden przekrój na całej długości `[sprawdzone]`.
4. **Metody są stałe, dane się zmieniają.** W Poznaniu od 2023 roku są te same cztery projekty: przemieszczenia, metoda sił, metoda przemieszczeń, dynamika `[sprawdzone]`. Metody można wpisać na stałe, a schemat, przekrój, przyczynę i oznaczenia trzeba zostawić do ustawienia.
5. **Kontrola kinematyczna jest obowiązkowa**, z błędem w procentach i progiem około 1% `[sprawdzone]`. Strzemię sprawdza tylko równowagę.
6. **Rachunek w silniku jest dobry.** Belki ze stałym EI z Poznania, Wrocławia i Szczecina wychodzą tak samo jak w moim MES, a od źródeł różnią się tylko ich zaokrągleniem `[policzone]`.
7. **Student zaokrągla do 4 cyfr**, więc jego M_A = 2,156 kNm, a dokładnie jest 2,143 `[policzone]`. Program musi umieć powiedzieć, że to zaokrąglenie, a nie błąd.
8. **Konkurencja już jest.** mechanikabudowli.pl pokazuje metodę sił i przemieszczeń krok po kroku, a wyniki liczbowe daje za 19,99 zł miesięcznie. Na liście jej kalkulatorów nie ma dynamiki, stateczności ram ani linii wpływu w belkach ciągłych `[sprawdzone]`.
9. **Kolejność prac:** metoda sił na belce z chwytaniem więzi, różne EI w przęsłach, silnik ramy płaskiej z rysowaniem, metoda przemieszczeń, dynamika, stateczność `[wniosek]`.

## 2. Co trzeba oddać

### 2.1. Politechnika Poznańska

| Przedmiot, semestr | Projekt | Co trzeba oddać | Element | Źródło |
|---|---|---|---|---|
| Podstawy mechaniki, 1 | układy tarcz sztywnych, 16 schematów | niezmienność geometryczna, siły w więzach, rysunek z prawdziwymi zwrotami reakcji | tarcze sztywne | [formularz][gu-t] |
| to samo | belka przegubowa, 7 schematów | niezmienność, reakcje, wykresy N, M, T | belka | [formularz][gu-b] |
| to samo | rama, 6 schematów | jak wyżej i równowaga węzłów | rama | [formularz][gu-r] |
| to samo | kratownica, 12 schematów | wszystkie pręty metodą węzłów, zaznaczone metodą Rittera, rysunek zbiorczy | kratownica | [formularz][gu-k] |
| Mechanika budowli 1, 3 | P1, przemieszczenia z pracy wirtualnej, 6 ram i 4 kratownice | dobór jednego profilu z σ ≤ 200 MPa; przemieszczenia zaznaczone w tablicy: przyczyna (siły, temperatura, osiadanie) razy składowa (pozioma, pionowa, wypadkowa, obrót) | rama, kratownica | [formularz][lp1], [karta][mb1] |
| to samo | P2, metoda sił, 6 ram i 4 belki | rama od obciążenia, od temperatury i osiadań; belka od obciążenia; za każdym razem M, T, N, kontrola kinematyczna i jedno przemieszczenie z twierdzenia redukcyjnego; naprężenia wobec 215 MPa i wnioski | rama, belka | [formularz][lp2] |
| Mechanika budowli 2, 4 | P3, metoda przemieszczeń, 6 ram i 4 belki | rama SKN = 2 od sił i od osiadań; belka SKN = 2 ujęciem klasycznym i macierzowym; kontrola kinematyczna i statyczna | rama, belka | [formularz][lp3], [zasady 2024/25][lrs] |
| to samo | P4, dynamika, 6 belek i 6 ram | belka z 3 stopniami swobody i rama z 2, statycznie niewyznaczalna; częstości i postacie, amplitudy, siły bezwładności, obwiednia momentów dynamicznych, naprężenia z ciężarem mas | belka, rama | [formularz][lp4], [zasady][lrs] |
| Zaawansowana mechanika budowli, mgr 1 | rama wersją macierzową, 20 schematów | dwa razy: z redukcją statyczną i bez; numeracja, tablica powiązań, macierze, agregacja, reakcje, wykresy, kontrole z błędem w % | rama | [formularz][lz1], [karta][zmb] |
| to samo | stateczność i statyka z dużymi siłami osiowymi, te same 20 ram | siły osiowe, macierze geometryczne, mnożnik krytyczny, postać w skali, dwie iteracje II rzędu, naprężenia | rama | [formularz][stk] |
| to samo | powłoki zbiorników | siły w powłokach osiowosymetrycznych | powłoka | [karta][zmb] |
| Teoria sprężystości i plastyczności, mgr | nośność graniczna, 5 belek i 6 przekrojów | obciążenie graniczne i zasięg strefy sprężystej | belka | [formularz][gu-ng] |
| Advanced Structural Mechanics | łuk metodą sił, 4 schematy | całkowanie trapezami i Simpsonem, M, T, N, kontrola kinematyczna | łuk | [formularz][lex1] |

Wszystkie wiersze `[sprawdzone]`. Linie wpływu są w Poznaniu na wykładzie i w starszych projektach: belka, rama, kratownica, łuk, wartości ekstremalne i obwiednia ([spis][lprz]) `[sprawdzone]`.

Karta projektu magisterskiego punktuje 16 etapów. Do 11. etapu wszystko musi być bezbłędne, liczy się z 4 cyframi znaczącymi, a obie kontrole są obowiązkowe ([formularz][lz1]) `[sprawdzone]`.

### 2.2. Inne uczelnie

| Uczelnia, semestr | Co trzeba oddać | Element | Źródło |
|---|---|---|---|
| Warszawa, 5 (MK1) | praca domowa z obroną i dwa kolokwia: 1.x to metoda sił, 2.x to metoda przemieszczeń. Egzamin: łuk na słupach, ruszt przegubowy, linia ugięcia belki ciągłej | rama, łuk, ruszt, belka | [regulamin 2026/27][pwreg], [kolokwia i egzaminy][pwmk1] `[sprawdzone]` |
| Warszawa, 6 (MK2) | linia wpływu w ramie z twierdzenia Bettiego, drgania z dwoma stopniami swobody, pręt z dużą siłą osiową, wyboczenie słupa o skokowej sztywności | rama, słup | [zestawy][pwmk2] `[sprawdzone]` |
| Warszawa, mgr (MK3) | pręt zakrzywiony w planie, skręcanie nieswobodne z bimomentem | pręt przestrzenny | [zestawy][pwmk3] `[sprawdzone]` |
| Wrocław, statyka budowli | trzy projekty: metoda sił (belka, rama albo kratownica), metoda przemieszczeń, linie wpływu metodą statyczną i kinematyczną | belka, rama, kratownica | [wzory projektów][mis] `[sprawdzone]` |
| Wrocław, podstawy statyki | belka i rama: niezmienność, reakcje, funkcje i wykresy w skali; reakcja, M_α i T_α jeszcze raz z pracy wirtualnej na mechanizmie, z porównaniem wyników | belka, rama | [zawartość projektu][pakz] `[sprawdzone]` |
| Wrocław, mgr | rama przestrzenna metodą sił, układ cięgnowo-prętowy, stateczność ramy z imperfekcją i teorią II rzędu | rama 3D, cięgno, rama | [karta][pwr2] `[sprawdzone]` |
| Gdańsk, 4 | metoda sił i przemieszczeń, linie wpływu i obwiednie w układach niewyznaczalnych, symetria, nośność graniczna metodą prób kinematycznych, wyboczenie | belka, rama, kratownica, ruszt | [sylabus 2023/24][pgs] `[sprawdzone]` |
| Szczecin | belka ciągła i rama metodą sił, rama metodą przemieszczeń, linie wpływu w belce ciągłej, drgania, stateczność | belka, rama, kratownica | [strona][web] `[sprawdzone]` |
| Bydgoszcz, 3 i 4 | linie wpływu z obwiednią, rama metodą sił; ruszt metodą sił, rama metodą przemieszczeń | belka, rama, ruszt | [karta][pbs] `[sprawdzone]` |
| Kielce, 4 | przemieszczenia i metoda sił: siły, temperatura, osiadania | rama, belka | [karta][psk] `[sprawdzone]` |
| Kalisz, 3 | linie wpływu w belce i siły ekstremalne; rama metodą sił; rama metodą przemieszczeń | belka, rama | [karta][kal] `[sprawdzone]` |
| Zielona Góra | linie wpływu belki z kratownicą, zespół sił ruchomych, obwiednia. Dane z imienia i numeru indeksu | belka, kratownica | [temat][uz] `[sprawdzone]` |
| Gliwice, 3 | linie wpływu i obwiednie belki przegubowej; w sieci są też oddane sprawozdania z metody Crossa `[z wyszukiwarki]` | belka | [przykład prowadzącego][bar] `[sprawdzone]` |
| Łódź, część 2 | ruszt przegubowy metodą sił, metoda przemieszczeń, siły krytyczne | ruszt, rama | [karta][pl2] `[sprawdzone]` |
| Opole, 6 | belka metodą różnic skończonych i MES, rama płaska i przestrzenna MES, w Matlabie albo Pythonie | belka, rama, rama 3D | [karta][po] `[sprawdzone]` |
| Wrocław, Uniwersytet Przyrodniczy, 4 | linie wpływu, przemieszczenia także od błędów montażu, metoda sił; na wykładzie równanie trzech i pięciu momentów na podporach sprężystych | belka, rama, kratownica | [karta][upwr] `[sprawdzone]` |
| Olsztyn | macierz sztywności belki, agregacja, rozwiązanie w programie | belka | [materiał][uwm] `[sprawdzone]` |
| Delft | jakościowe linie wpływu z zasady Müllera-Breslaua, także przy przęśle nieskończenie sztywnym; metoda macierzowa, belka na podłożu sprężystym | belka | [zadania][del1], [kurs][del2] `[sprawdzone]` |

Lublin, Częstochowę i Białystok widziałem tylko w wynikach wyszukiwania. Pasują do tego obrazu: linie wpływu z obwiednią, metoda sił, metoda przemieszczeń, dynamika, stateczność `[z wyszukiwarki]`.

### 2.3. Jak bardzo to samo zadanie się różni

| Co | Między latami | Między uczelniami | Wniosek dla programu |
|---|---|---|---|
| Metoda | nie zmienia się: Poznań, karty MB1 z 2024/25 i 2025/26 oraz MB2 z 2023/24 i 2026/27 `[sprawdzone]` | ten sam zestaw, inna kolejność semestrów | na stałe |
| Schemat | w Warszawie co termin nowa rama, w Poznaniu numer z formularza, a zestawy bywają różne: 20 ram po polsku, 14 innych po angielsku `[sprawdzone]` | belki, ramy, kratownice | rysowanie, nie lista |
| Przyczyna | Warszawa, kolokwium 1.1: siły w 2018, temperatura w 2021 i 2023, siły w 2025 i 2026. Kolokwium 1.2: przesuw podpory w 2025 i 2026 `[sprawdzone]` | wszędzie trzy: siły, temperatura, osiadania | trzy przyczyny osobno, każda ze swoimi wykresami |
| Dane | długości i siły wpisuje prowadzący | w Warszawie same litery: l, q, P, EJ `[sprawdzone]` | liczby i litery |
| Przekroje | profile IN, IPE, HEB, HEA, E = 205 albo 210 GPa `[sprawdzone]` | w Warszawie i Szczecinie tylko krotności EJ | EI wpisane wprost, krotność albo profil |
| Oznaczenia | stałe u jednego prowadzącego | różne, tabela 4.2 | do wyboru |
| Zakres | linie wpływu wyszły w Poznaniu z projektów na wykład `[sprawdzone]` | w Bydgoszczy, Kaliszu, Wrocławiu i Zielonej Górze są projektem | zostają |

### 2.4. Co jest na stronach prowadzących

| Kto | Co tam jest | Dostęp |
|---|---|---|
| P. Litewka, Poznań | własne rozwiązania ćwiczeń C1 do C17, formularze, 16 zadań z kolokwiów z rozwiązaniami, około 200 przykładowych projektów, programy do układów równań i wartości własnych | [ćwiczenia][lmb], [formularze][lform], [projekty][lprz] `[sprawdzone]` |
| M. Guminiak, Poznań | formularze od podstaw mechaniki po studia magisterskie, przykładowe projekty, plan zajęć na 2025/26 | [strona][gum] `[sprawdzone]` |
| M. Kuczma, Poznań | linie wpływu w belce niewyznaczalnej, projekty MES z Zielonej Góry | [strona][kuc] `[sprawdzone]` |
| M. Łasecka-Plura, Poznań, koordynatorka MB1 i MB2 | wykłady, przykładowe kolokwia i egzaminy, programy do dynamiki `[z wyszukiwarki]` | błąd serwera 500 |
| A. Kaczor, Poznań | zadania, projekty i testy z lat 2002 do 2025 `[z wyszukiwarki]` | certyfikat na inną nazwę, a bez szyfrowania błąd 404 |
| O. Kawa, A. Knitter-Piątkowska, R. Lewandowski, Z. Pawlak, Poznań | nic: zgadnięte adresy oddają prawie pustą stronę | `[sprawdzone]` |
| K. Misiurek, Wrocław | wzory trzech projektów, wymagania, nagrania | [strona][mis] `[sprawdzone]` |
| W. Pakos, M. Podwórna, S. Żukowski, Wrocław | wymagania do projektu, przykłady belek i ram, dwa skrypty, ruszt | [Pakos][pak], [skrypt][sb2], [ruszt][zuk] `[sprawdzone]` |
| H. Weber, A. Jabłonka, Szczecin | rozwiązania metodą sił i przemieszczeń w kilku wariantach, linie wpływu | [Weber][web], [Jabłonka][jab] `[sprawdzone]` |
| Zespół Mechaniki Konstrukcji, Warszawa | kolokwia i egzaminy ze szkicami rozwiązań od 2013 do 2026, 385 plików | [MK1][pwmk1] `[sprawdzone]` |
| Lublin: Lipecki, Wielgos, Gontarz, Kawecki | przykłady linii wpływu, wymagania do projektów `[z wyszukiwarki]` | serwer oddaje 503 |

## 3. Jak wyglądają rozwiązania

Pięć wzorców. Każdy opisuję tak, żeby dało się odtworzyć kolejność i rysunki na ekranie, bez kopiowania.

### 3.1. Metoda sił, Poznań: belka i rama

Źródła: [belka, C4][c4], [rama, C5][c5], [temperatura i osiadania, C6][c6], [przemieszczenia, C7][c7], autor P. Litewka `[sprawdzone]`.

| Krok | Co stoi na kartce | Jaki rysunek |
|---|---|---|
| 1 | SSN = 3u + 2n + p − g − 3: utwierdzenia, podpory nieprzesuwne, przesuwne, przeguby | schemat z reakcjami H_A, V_A, M_A |
| 2 | układ podstawowy: usuwa się tyle więzów, ile wynosi SSN; pokazane są trzy możliwe wybory | cztery małe belki, przy usuniętej podporze strzałka X₁ |
| 3 | warunki zgodności, na przykład v_B = δ₁ = 0 | brak |
| 4 | superpozycja stanów X₁ = 1, X₂ = 1 i P | trzy belki z przerywaną linią ugięcia i zaznaczonym δ₁₁, δ₂₁, δ₁P |
| 5 | układ równań kanonicznych δ₁₁X₁ + δ₁₂X₂ + δ₁P = 0 | brak |
| 6 | wykresy M₁, M₂, M_P | jeden pod drugim, podzielone na trójkąty i prostokąty, z rzędnymi pod środkami ciężkości |
| 7 | każde δ jako suma „pole razy rzędna”, wszystko nad EJ; w ramie dochodzi R·R/k od sprężyny | brak |
| 8 | X₁ i X₂, minus znaczy, że zwrot jest odwrotny | belka z nadliczbowymi jako znanymi siłami |
| 9 | M⁽ⁿ⁾ = M_P + M₁X₁ + M₂X₂, tak samo T i N | M po stronie rozciąganej bez znaku, T i N z plusem i minusem w kółkach |
| 10 | **kontrola kinematyczna**: znane zerowe przemieszczenie policzone na innym układzie podstawowym | nowy wykres jednostkowy M̄⁽⁰⁾ |
| 11 | błąd = reszta przez największy składnik. W belce 0,38%, w ramie 1,1%, oba przyjęte | brak |

- Temperatura: podane są temperatury po obu stronach pręta i temperatura montażu t_a. Dla 25, −5 i 5 °C wychodzi Δt = 30 i t₀ = 5 `[sprawdzone]`.
- Osiadania to także przesuw poziomy i obrót utwierdzenia `[sprawdzone]`.
- W ramie sztywności są krotnościami jednej: rygiel z I260 ma 1,351 EI `[sprawdzone]`.

### 3.2. Metoda sił, Wrocław i Szczecin

Źródła: [Wrocław][mis], autorka K. Misiurek, i [Szczecin][webb], autorka H. Weber `[sprawdzone]`.

| Cecha | Wrocław | Szczecin |
|---|---|---|
| Stopień | n_h = e − 3t, więzi i tarcze, z rysunkiem tarcz i słownym warunkiem jakościowym | n_s = l_r − l_p − 3 |
| Indeksy | δ₁F, wykresy M̄¹ i M̄ᶠ z kreską | δ₁₀, wykresy M₁ i M₀ |
| Całki | Wereszczagin i wzór Simpsona | Wereszczagin z rozbiciem na trójkąt i parabolę ql²/8 |
| Belka ciągła | nadliczbowa to reakcja | nadliczbowe to momenty nad podporami, czyli przeguby w układzie podstawowym |
| Wykresy | rzędne ze znakiem w każdym punkcie, trzy wykresy M, T, N pod schematem | belka rozcięta na przęsła z siłami na końcach, potem T i M |
| Na końcu | równowaga całości i prętów, potem kontrola kinematyczna | sześć innych możliwych układów podstawowych do tego samego zadania |

Szczeciński sposób jest równaniem trzech momentów, czyli tym, co silnik Strzemienia robi w środku `[wniosek]`.

### 3.3. Linie wpływu

Źródła: Poznań, [belka ciągła][l100] i [M. Kuczma][kuclw]; Szczecin, [H. Weber][weblw] i [A. Jabłonka][jab]; Wrocław, [kratownica][mis] `[sprawdzone]`.

- **Poznań, układ niewyznaczalny:** układ podstawowy z X₁ nad podporą, δ₁₁ z wykresów, a δ₁P(x) z twierdzenia Maxwella jako linia ugięcia od X₁ = 1, całkowana przedziałami. Potem linia wpływu X₁, a reszta z superpozycji: lw R = lw R⁰ + R₁·lw X₁ `[sprawdzone]`.
- **Co się oddaje:** tablicę z rzędnymi co 1 m dla wszystkich wielkości, z kolumną dla układu podstawowego i ostateczną, oraz jedną stronę z liniami jedna pod drugą na wspólnej osi `[sprawdzone]`.
- **Szczecin:** najpierw szkic metodą kinematyczną, potem rzędne w środkach przęseł metodą przemieszczeń, każde położenie siły to osobny układ równań `[sprawdzone]`.
- **Wrocław, układ wyznaczalny:** metoda statyczna w kilku położeniach siły, potem kinematyczna: mechanizm i równanie pracy, wynik porównany `[sprawdzone]`.
- **Obwiednia:** belka podzielona co 1 m, w każdym przekroju linia wpływu, zestaw sił ustawiony na plus i na minus, wykres z dwóch łamanych. Bez współczynników `[sprawdzone]`.
- Znak: Poznań rysuje plus w dół, Gliwice w górę `[sprawdzone]`.

### 3.4. Metoda przemieszczeń

Źródła: [rama przesuwna, C12 i C13][c12], [wersja macierzowa dla belek, C14][c14], autor P. Litewka `[sprawdzone]`.

| Krok | Ujęcie klasyczne | Ujęcie macierzowe |
|---|---|---|
| 1 | niewiadome: obroty φ węzłów i niezależne przesuwy u, razem SKN | wszystkie ugięcia i obroty węzłów q₁, q₂… |
| 2 | układ podstawowy: w węźle blokada obrotu, a przy przesuwie dodatkowa podpora | trzy rodzaje elementów: utwierdzony z obu stron, z przegubem z lewej, z przegubem z prawej |
| 3 | łańcuch kinematyczny: przeguby w węzłach, kąty obrotu prętów ψ od przesuwu równego 1 | macierz K_e i wektor R₀ₑ każdego elementu |
| 4 | stany z₁ = 1, z₂ = 1 i p, momenty ze wzorów transformacyjnych | tablica powiązań: element, numery przemieszczeń |
| 5 | r₁ₖ z równowagi węzła, r₂ₖ z równania pracy | agregacja K i R₀ |
| 6 | r₁₁z₁ + r₁₂z₂ + R₁p = 0 | skreślenie wierszy i kolumn podpór |
| 7 | momenty na końcach, T z równowagi prętów, N z równowagi węzłów | siły z R_e = K_e·q_e + R₀ₑ |
| Kontrola | moment w węźle, suma sił i momentów, błąd do 1% | suma sił i kontrola kinematyczna |

- Rysunki: blokada to czarny trójkąt w węźle, dodana podpora jest czerwona, mechanizm czerwony na szarym schemacie `[sprawdzone]`.
- Moment na końcu pręta jest dodatni zgodnie z zegarem. To inna umowa niż strona rozciągana na wykresie i częste źródło pomyłek `[wniosek]`.
- Warszawa zapisuje to samo jako Φ, φ, ψ, liczy na schemacie połówkowym i kończy na równaniu w macierzach `[sprawdzone]`.

### 3.5. Dynamika

Źródło: [C17][c17], autor P. Litewka `[sprawdzone]`.

1. Stopnie swobody SSD i siły bezwładności −m·q̈ narysowane przy masach.
2. Współczynniki podatności δᵢₖ, takie same jak w metodzie sił, czyli wykresy od sił jednostkowych.
3. Podstawienie λ = mω²/EI, problem własny ([A] − λ[B]){X} = 0, rozwiązanie w programie, ω = √(λEI/m).
4. Postacie drgań na czerwono na szarym schemacie, z wartościami amplitud, każda kolejna bardziej powyginana.
5. Rezonans: częstość wymuszenia poza strefą od 0,8ω do 1,2ω.
6. Amplitudy, siły bezwładności, momenty dynamiczne dodane do statycznych, naprężenie i wniosek.

W układzie niewyznaczalnym najpierw rozwiązuje się pomocnicze zadanie metodą sił, żeby dostać δ₁₁ `[sprawdzone]`.

## 4. Luki

Mianownik „z 17” to uczelnie, których materiały otworzyłem: 16 polskich, w tym Kraków i Rzeszów tylko z wykładami, oraz Delft. Praca: mała = jeden moduł, średnia = moduł i ekran, duża = kilka modułów.

### 4.1. Czego Strzemię nie umie

Kolejność według pożytku dla studenta `[wniosek]`, liczby uczelni z tabel w rozdziale 2 `[sprawdzone]`.

| Nr | Czego nie ma | Element | Kto tego wymaga | Praca | Jak to chwycić i zobaczyć |
|---|---|---|---|---|---|
| 1 | **Metoda sił krok po kroku** | belka, potem rama | 11 z 17 uczelni; Poznań P2, wzory z Wrocławia i Szczecina | duża | Więź przy podporze jest różowa. Klik ją zdejmuje, a w jej miejscu staje X₁ i belka ugina się tam, gdzie podpory już nie ma. Ciągniesz X₁, a szczelina maleje. Gdy się zamknie, masz wynik, a równanie obok pokazuje zero. Zdjęcie więzi koniecznej puszcza belkę w ruch, bo silnik już wykrywa mechanizm |
| 2 | **Różne EI w przęsłach i EI wpisane wprost** | belka | wszystkie 8 belek w P2 i P3, Szczecin | średnia | Granica zmiany przekroju jest uchwytem na belce. Grubsze przęsło jest grubsze na schemacie. Wpisuje się „1,2 EI”, wartość albo profil |
| 3 | **Rama płaska: rysowanie, reakcje, M, T, N** | rama | 12 z 17; 50 schematów w Poznaniu | duża | Rozdział 5.2 |
| 4 | **Kontrola kinematyczna** | belka, rama | Poznań w każdym projekcie, Wrocław, Szczecin | mała przy nr 1 | Wybierasz podporę, w której przemieszczenie ma być zerem. Program bierze inny układ podstawowy i pokazuje resztę w % największego składnika |
| 5 | **Mnożenie wykresów (Wereszczagin, Mohr, Simpson)** | belka, rama | 10 z 17, w każdym δ | średnia | Dwa wykresy jeden pod drugim. Najeżdżasz na trójkąt, zapala się jego środek ciężkości i rzędna na drugim, a iloczyn wpada do sumy. Podział na figury można przesunąć i suma się nie zmienia |
| 6 | **Przemieszczenie w wybranym punkcie z pracy wirtualnej** | belka, rama, kratownica | 10 z 17; Poznań P1 | średnia | Stawiasz w punkcie jednostkową siłę albo moment. Obok tablica z formularza: przyczyna razy składowa |
| 7 | **Metoda przemieszczeń i ujęcie macierzowe** | belka, rama | 8 z 17; Poznań P3 i mgr | duża | W węźle stoi blokada. Obracasz ją ręką, a licznik momentu w blokadzie maleje do zera. W ujęciu macierzowym klik w pręt zapala jego pola w macierzy K |
| 8 | **Temperatura po obu stronach i montażu, przesuw i obrót podpory** | belka, rama | 7 z 17; trzy przyczyny osobno | mała w belce | Dwie temperatury po dwóch stronach pręta. Podporę ciągniesz w poziomie i obracasz, siły rosną od razu |
| 9 | **Kratownica: siły, metoda węzłów, Ritter, linie wpływu** | kratownica | 10 z 17; 16 schematów w Poznaniu | średnia po nr 3 | Przekrój Rittera to linia, którą przeciągasz przez trzy pręty. Odcięta część dostaje siły i punkt, względem którego liczysz moment |
| 10 | **Obwiednia od zestawu sił, bez współczynników** | belka | 7 z 17 | mała | Zestaw jedzie po belce, a za nim zostaje ślad największych i najmniejszych momentów. Siły i krótki odcinek obciążenia, bo tak jest w zadaniach |
| 11 | **Drgania z masami skupionymi** | belka, rama | 6 z 17; Poznań P4 | średnia | Masę stawiasz na belce i szarpiesz. Kręcisz częstością wymuszenia, a amplituda rośnie przy ω |
| 12 | **Linia wpływu jako odkształcenie i jej tablica co 1 m** | belka | 12 z 17 uczy linii wpływu | mała | Linie już są. Brakuje ruchu: przecinasz więź, ciągniesz o 1, a belka układa się w linię wpływu |
| 13 | **Stateczność ramy** | rama, słup | 6 z 17; Poznań mgr | średnia po nr 3 | Suwak mnożnika obciążenia. Im bliżej krytycznego, tym łatwiej wychylić ramę palcem. Podział pręta na 1, 2, 4 elementy pokazuje, skąd różnica |
| 14 | **Nośność graniczna i mechanizmy** | belka, rama | 4 z 17: Poznań, Gdańsk, Kraków, Rzeszów | średnia | Stawiasz przeguby plastyczne i wprawiasz mechanizm w ruch. Program pokazuje P z równania pracy, a najmniejsze zostaje. Zgodność ze statycznym oszacowaniem zamyka zadanie |
| 15 | **Wynik na literach: q, P, l, EJ** | belka, rama | Warszawa we wszystkich kolokwiach, które otworzyłem | średnia | Przełącznik: liczby albo litery. Wynik jako ułamek razy ql² |
| 16 | **Zasada prac na mechanizmie w układzie wyznaczalnym** | belka, rama | Wrocław, Bydgoszcz, Kalisz | mała | Reakcja puszczona o 1, trójkąty przesunięć, praca każdej siły obok |
| 17 | **Równanie trzech momentów wypisane** | belka | 2 z 17 wprost, w Szczecinie jako wybór układu | mała | Wariant nr 1 z przegubami nad podporami. Silnik już ma te liczby |
| 18 | **Metoda Crossa** | belka, rama | w kartach, które otworzyłem, ani razu; Gliwice i Wrocław `[z wyszukiwarki]` | mała po nr 7 | Zwalniasz węzeł po węźle, moment się rozdziela, a reszta idzie dalej, coraz mniejsza |
| 19 | **Podłoże sprężyste** | belka, ława | 2 z 17: Kraków, Delft | średnia | Suwak od gruntu miękkiego do skały, belka zapada się albo wygina |

### 4.2. Program liczy, ale inaczej, niż każą na zajęciach

| Rzecz | W Strzemieniu | Na zajęciach | Co zrobić |
|---|---|---|---|
| Stopień niewyznaczalności | n = r − 3 − p | SSN = 3u + 2n + p − g − 3 (Poznań), n_h = e − 3t (Wrocław), n_s = l_r − l_p − 3 (Szczecin). Wynik ten sam | wybór zapisu |
| Siła poprzeczna | V | T. W Poznaniu V to reakcja pionowa | zestaw oznaczeń: Poznań, Wrocław, Warszawa |
| Reakcje | R_A, H_A | V_A, H_A, M_A | jak wyżej |
| Belka niewyznaczalna | same reakcje i zdanie o metodzie | cała droga | luka nr 1 |
| Sprawdzenie | suma sił i momentów | także kontrola kinematyczna z błędem w % | luka nr 4 |
| Rzędne na wykresach | największe wartości i kursor | wartość w każdym punkcie charakterystycznym, T i N ze znakiem w kółku | opcja „podpisz wszystkie punkty” |
| Dokładność | pełna | 4 cyfry znaczące | przy porównaniu próg 1% i zdanie, skąd różnica |
| Ciężar własny | domyślnie włączony | w zadaniach z mechaniki go nie ma | tryb zadania: bez ciężaru, bez współczynników, bez normy |
| Ugięcie | z rysami, pełzaniem i skurczem | liniowe z EI | w trybie zadania w = f(EI) |
| Temperatura | różnica i zmiana średnia | temperatury z dwóch stron i montażu | przelicznik: Δt = t₁ − t₂, t₀ = (t₁ + t₂)/2 − t_a |
| Osiadanie | tylko w dół | także w poziomie i obrót | luka nr 8 |
| Obwiednia | z kombinacji normy | charakterystyczna, od ruchomego zestawu | luka nr 10 |
| Siła krytyczna | dokładna, metodą Vianella | macierz geometryczna, 1 pręt = 1 element | pokazać obie. W ramie z Poznania 158,5 wobec dokładnych 119,2 `[policzone]` |
| Linia wpływu | plus w dół | Poznań w dół, Gliwice w górę | przełącznik |
| Podpora ukośna | nie ma | w 4 z 7 belek na podstawach mechaniki w Poznaniu | dodać kąt podpory |

Kolumna „W Strzemieniu” `[sprawdzone]` w programie i w kodzie, „Na zajęciach” `[sprawdzone]` w źródłach z rozdziałów 2 i 3, „Co zrobić” `[wniosek]`.

### 4.3. Co już działa

- Belka przegubowa: reakcje po kolei od części, która ma dwie niewiadome, funkcje w przedziałach, ekstrema `[sprawdzone]`.
- Belka ciągła, łyżwa, sprężyny, osiadanie, różnica temperatur: liczby są, bez kroków `[sprawdzone]`.
- Linie wpływu R, M_podp, M i V, także w belkach niewyznaczalnych, z najgorszym ustawieniem `[sprawdzone]`.
- Mechanizm: belka, która nie stoi, pokazuje ruch i poprawki. To gotowy materiał na analizę kinematyczną i na kontrolę wyboru układu podstawowego `[wniosek]`.
- Tryb „Krok po kroku” z wynikami do odgadnięcia jest w Układzie i w Wymiarowaniu, więc metoda sił ma gdzie stanąć `[sprawdzone]`.

## 5. Poza belką

### 5.1. Co studenci naprawdę dostają

| Element | Kształty | Wielkość | Co nietypowego | Źródło |
|---|---|---|---|---|
| Rama, inżynierskie | słupy i rygiel, jeden słup albo zastrzał ukośny, wspornik, rygiel łamany | 3 do 6 prętów, 4 do 7 węzłów | przegub w ryglu, dwie sztywności I₁ i I₂ podpisane przy prętach | [P1][lp1], [P2][lp2], [P3][lp3] |
| Rama, magisterskie | portal, rama piętrowa na boku, zastrzał | 3 do 5 prętów | **sprężyna w każdym z 20 schematów**, pręt ukośny w 14 z 20, przegub często zwalnia tylko jeden pręt w węźle | [formularz][lz1] |
| Rama w Warszawie | układy na siatce, często symetryczne, dachy łamane | po redukcji symetrią 3 do 7 prętów | wymiary jako wielokrotność l, węzeł częściowo przegubowy, pręty nierozciągliwe | [kolokwia][pwmk1] |
| Kratownica | pasy równoległe, trapezowa, trójkątna, wisząca, z podwieszeniem | 3 do 6 pól, około 11 do 25 prętów | podpora w środku, krzyżulce X, belka połączona z kratownicą | [P1][lp1], [ćwiczenie][gu-k], [Zielona Góra][uz] |
| Belka | 2 do 4 przęsła, wspornik, 1 lub 2 przeguby | 9 do 24 m | różne EI, sprężyna, podpora ukośna, masa na belce | [P2][lp2], [P4][lp4] |
| Łuk | paraboliczny, kołowy, eliptyczny, ze ściągiem | jeden pręt | klucz z przegubem, całkowanie liczbowe | [formularz][lex1] |
| Ruszt | dwie lub trzy belki krzyżujące się | 3 do 6 odcinków | belki leżą na sobie, przekazują tylko siłę pionową | [Wrocław][zuk], [Warszawa][pwmk1] |
| Rama przestrzenna | łamana w trzech osiach | 4 lub 5 prętów | podpora trzymająca w jednym kierunku, pręt okrągły, GJ jako krotność EI | [spis projektów][lprz] |
| Układ tarcz | prostokąty połączone prętami i przegubami | 2 do 5 tarcz | to sztywne bryły, a nie tarcze sprężyste | [formularz][gu-t] |

Wszystkie wiersze `[sprawdzone]`. Liczby prętów policzyłem z rysunków, więc są przybliżone.

### 5.2. Co z tego wynika dla rysowania

Wszystko w tym punkcie to `[wniosek]` z tabeli wyżej.

- **Jedna ciągła łamana.** Klikasz węzeł po węźle, a pręt idzie za kursorem. Większość ram to 3 do 6 kliknięć, więc nie trzeba osobnych narzędzi „węzeł” i „pręt”.
- **Siatka i wymiary jak na kartce.** Pod rysunkiem i z boku stoi łańcuch wymiarów. Zmieniasz liczbę w łańcuchu, a rama się rozsuwa. Tak podane są dane we wszystkich formularzach z Poznania.
- **Długość w metrach albo w l.** Przełącznik potrzebny dla Warszawy.
- **Przegub ma stronę.** Trzeba umieć zwolnić jeden pręt w węźle, a pozostałe zostawić sztywno połączone. Tak jest w większości ram magisterskich.
- **Pręt ma typ 1 albo 2.** Typ niesie EI, EA, profil albo krotność. Klik w pręt przełącza typ.
- **Podpora ma kąt i sprężynę.** Oba występują stale, sprężyna w całym zestawie magisterskim.
- **Połowa zamiast całości.** Przy symetrii program proponuje schemat połówkowy z łyżwą w osi. Silnik zna już łyżwę.
- **Gotowe kształty** jako skrót: portal, portal z zastrzałem, rama z przegubem w ryglu, dach dwuspadowy, kratownica o n polach. Formularzy prowadzących nie kopiujemy.
- **Sygnał od razu.** Stopień niewyznaczalności i „nie stoi” widać w trakcie rysowania.

### 5.3. Czy warto

| Element | Co daje | Czy warto | Praca |
|---|---|---|---|
| Rama płaska | wejście w cały semestr 3 i 4 oraz w magisterskie | tak, najpierw | duża |
| Kratownica | ten sam silnik z przegubami w węzłach, do tego metoda węzłów i Rittera | tak, zaraz po ramie | średnia |
| Słup i stateczność ramy | macierz geometryczna w tym samym silniku; łączy się ze smukłością w żelbecie | tak | średnia |
| Dynamika ramy | te same δ co w metodzie sił | tak, po metodzie sił | średnia |
| Ruszt | w 6 z 17 uczelni, układ płaski obciążony prostopadle | tak, tanio po ramie | średnia |
| Rama przestrzenna | projekt we Wrocławiu, w Opolu i dawniej w Poznaniu; robi wrażenie na pokazie | tak, ale po płaskiej | duża |
| Łuk | na egzaminach w Warszawie, w starszych projektach w Poznaniu | później, jako łamana z wielu prętów | średnia |
| Tarcza MES | Opole i Olsztyn nie wychodzą poza belki i ramy, tarczę w projekcie miała Zielona Góra. W żelbecie to raczej belka-ściana | później | duża |
| Fundament | w mechanice tylko jako belka na podłożu | razem z ławą żelbetową | średnia |
| Powłoki zbiorników | projekt magisterski w Poznaniu | nie teraz | duża |

Kolumna „Czy warto” i praca to `[wniosek]`, reszta `[sprawdzone]`.

### 5.4. Wobec innych programów

| Program | Co daje | Czego nie daje |
|---|---|---|
| Soldis Projektant | za darmo dla studentów i prowadzących, jest na liście oprogramowania wydziału w Poznaniu, wymagany z nazwy jako przykład w Zielonej Górze ([licencja][sol], [lista][putsw]) `[sprawdzone]` | drogi do sił, na przykład metody sił `[wniosek]`. Raport belki ma wzory z podstawieniami, zob. [23](23-pozycja-wobec-programow.md) `[sprawdzone]` |
| mechanikabudowli.pl | belka, rama i kratownica krok po kroku, litery zamiast liczb, model ze zdjęcia; wzory po założeniu konta, wyniki i kontrola w abonamencie 19,99 zł ([cennik][mbp]) `[sprawdzone]` | na liście kalkulatorów nie ma dynamiki, stateczności ram i linii wpływu w układach niewyznaczalnych `[sprawdzone]`; podpory i obciążenia da się przeciągać, ale rysunek pokazuje siły, a nie to, co dzieje się z belką ([23](23-pozycja-wobec-programow.md)) `[sprawdzone]` |
| Robot | wyniki, na laboratoriach we Wrocławiu do sprawdzenia własnego rachunku ([strona][mis]) `[sprawdzone]` | drogi rozwiązania `[wniosek]` |

Miejsce dla Strzemienia: droga jak u prowadzącego, na układzie, który się rusza, i przejście z tego samego rysunku do zbrojenia. Tego połączenia nie znalazłem nigdzie `[wniosek]`.

## 6. Co przydałoby się wykładowcy

| Potrzeba | Skąd wiadomo | Pomysł |
|---|---|---|
| Dane indywidualne | Zielona Góra liczy wymiary z liter nazwiska i cyfr indeksu, Poznań wpisuje numer schematu i dane ręcznie w formularz `[sprawdzone]` | zestaw zadań z jednego schematu: numer studenta daje długości i siły, zawsze te same dla tego numeru `[wniosek]` |
| Klucz odpowiedzi | prowadzący w Poznaniu pomaga znaleźć błąd, ale nie sprawdza rachunków ([zasady][lrs]) `[sprawdzone]` | jedna strona na studenta: SSN, δ, X, momenty w punktach, dla układu podstawowego, który student wybrał `[wniosek]` |
| Sprawdzanie prac | w dwóch z 17 przeliczonych rozwiązań jest pomyłka rachunkowa, zadania 12 i 14 w rozdziale 7 `[policzone]` | student wpisuje swoje δ i X, a program mówi, w którym kroku pierwszy raz odbiega o ponad 1% `[wniosek]` |
| Karta punktów | formularz magisterski ma 16 etapów z punktami ([formularz][lz1]) `[sprawdzone]` | te same etapy jako lista kroków w programie, do ustawienia przez prowadzącego `[wniosek]` |
| Rzutnik | rozwiązania C4 do C17 rysują po kilka stanów tej samej ramy obok siebie `[sprawdzone]` | tryb pokazu: jeden krok na ekran, duże pismo, strzałka dalej, układ do chwycenia na oczach grupy `[wniosek]` |
| Wydruk | Wrocław podaje spis treści projektu i każe rysować w skali, z ekstremum na wykresie ([wymagania][pakw]) `[sprawdzone]` | notka w tej kolejności, z miejscem na nazwisko i numer tematu `[wniosek]` |
| Uczciwość | projekt broni się na kolokwium `[sprawdzone]` | tryb nauki pyta o następny krok, zanim go pokaże `[wniosek]` |

## 7. Zadania do sprawdzenia nowych funkcji

Drugą liczbę dostałem własnym programem MES, napisanym bez zaglądania do silnika. Wyjątki: zadanie 5 z linii wpływu, 11 z macierzy podanej w źródle, 16 i 17 z twierdzenia statycznego. Wszystkie wiersze `[policzone]`, dane ze źródeł `[sprawdzone]`.

| Nr | Zadanie | Wynik w źródle | Mój rachunek | Do czego |
|---|---|---|---|---|
| 1 | Belka: utwierdzona w 0, podpory w 4 i 8 m, P = 10 kN w 6 m, EI stałe ([C4][c4]) | X = 7,685 i 3,927 kN w górę, M_A = 2,156, M_B = −4,292, M_D = 7,854 kNm | 7,679; 3,929; 2,143; −4,286; 7,857. **Silnik Strzemienia: tak samo** | metoda sił, zaokrąglenie |
| 2 | Belka 5 m: utwierdzona, na końcu sprężyna k = 3EI, q = 5 kN/m na 3 m, moment 10 kNm na końcu ([Wrocław][mis]) | δ₁₁ = 42/EI, X₁ = 5,253 kN, M_A = −6,235 kNm | 5,253; −6,235. **Silnik: tak samo** | metoda sił ze sprężyną |
| 3 | Belka 4 + 4 + 4 m i wspornik 2 m, EI: 0,5, 2, 1, 1; q = 6 kN/m na dwóch przęsłach, 12 kN w 7 m, 9 kN na końcu ([Szczecin][webb]) | M_B = 13,28 górą, M_C = 1,59 dołem; R = 8,68, 34,04, 12,38, 13,9 | 13,284; 1,589; 8,679, 34,039, 12,385, 13,897 | różne EI |
| 4 | Linie wpływu, belka utwierdzona, przęsła 4, 6, 8 m ([Szczecin][weblw]) | siła w połowie AB: M_A = −0,6605, V_D = 0,00488; w połowie BC: M_B = −0,635, V_D = −0,043 | −0,6603, 0,00481; −0,6346, −0,0433. **Silnik: tak samo** | tablica linii wpływu |
| 5 | Obwiednia: belka 6 m ze wspornikiem 3 m, zestaw 10 kN, 30 kN i 10 kN/m na 1 m, odstępy 1 m ([Poznań][l495]) | co 1 m: 32,5, 55, 62,5, 55, 32,5; najmniejsze −110 nad podporą | to samo, gdy zestaw jedzie w obie strony | obwiednia ruchoma |
| 6 | Rama: słup ukośny AB, rygiel 6 m o 1,351 EI, słup 4 m, sprężyna EI/20 w A ([C5][c5]) | X₁ = 14,93, X₂ = 23,95 kN, M_E = 34,45 kNm | 14,946; 23,949; 34,455 | rama metodą sił |
| 7 | Ta sama rama, 25 °C i −5 °C, montaż 5 °C, EI = 8500 kNm² ([C6][c6]) | X₁ = −3,163, X₂ = 0,6582 kN | −3,166; 0,657 | temperatura |
| 8 | Rama przesuwna: słup 3 m, rygiel 5 m, 10, 12 i 16 kN, 4 kNm, 8 kN/m ([C12][c12]) | EIφ = 45,02, EIu = 108,04, M₀₁ = −48,02 kNm | 45,00; 108,00; −48,00 | metoda przemieszczeń |
| 9 | Belka 5 + 4 + 6 m, EI: 2, 1, 1, przegub w 9 m, oba końce utwierdzone ([C14][c14]) | q₄ = 43,26/EI, q₅ = 544,9/EI, R₂ = 64,19 kN, M = 81,72 kNm | 43,27; 544,9; 64,20; 81,73 | ujęcie macierzowe |
| 10 | Kratownica 4 × 4 m, h = 5 m, trzy podpory, krzyż w drugim polu, 30 i 20 kN ([Poznań][l90]) | S₆ = −27,936, S₂ = −11,217, S₃ = −15,449 kN | −27,933; −11,220; −15,449 | kratownica niewyznaczalna |
| 11 | Rama: słup 4 m z wysięgiem 1 m, dwie masy, EI = 6000 kNm² ([C17][c17]) | λ = 0,03243, 0,4218, 2,164; ω = 44,1, 159,1, 360,3 rad/s | 44,1; 159,1; 360,3 | dynamika |
| 12 | Belka 5 m ze wspornikiem 2 m, masy 200, 220, 180 kg w 2, 4 i 7 m, EI = 672,4 kNm² ([Poznań][l104]) | λ = 0,09774, 0,64386, 5,29097; ω = 18,13, **44,36, 140,59** | 18,13, **46,53, 133,37**. Wartości λ są dobre, pomyłka jest w zamianie na ω | dynamika, sprawdzanie prac |
| 13 | Rama z zastrzałem, I240 i I260, 1 pręt = 1 element ([Poznań][l188]) | mnożnik krytyczny 158,494 | 158,494; przy 2 elementach 121,1, przy 8 elementach **119,2** | stateczność |
| 14 | Ruszt z trzech belek, 2EI i EI ([Wrocław][zuk]) | X = −0,4839F, 0,0332Fm, 1,2880Fm | −0,4828; 0,0482; 1,2982. W źródle składniki δ₂₂ dają 2,790, a wpisano 3,790 | ruszt, sprawdzanie prac |
| 15 | Rama przestrzenna z pięciu prętów, GJ = 0,75 EI, 10 kN i 5 kN/m ([Poznań][l30]) | nadliczbowe 12,111 i 9,463 kN | 12,111; 9,463 | rama 3D |
| 16 | Nośność graniczna: utwierdzona, 2P w odległości l, podpora w 4l, P w górę w 6l, podpora w 7l ([Kraków][bod]) | P = 1,25 M/l | 1,25 | nośność graniczna |
| 17 | Nośność graniczna: podpory w 0 i 8 m, przegub w 10, utwierdzenie w 18, 2P w 4 i P w górę w 14 ([Kraków][bod]) | P = 0,25 M | 0,25 | wybór mechanizmu |

Wzory zamknięte na dodatek, wszystkie `[policzone]`: metoda Crossa na dwóch przęsłach l, drugie 2EI, utwierdzone i obciążone q, daje −ql²/44 i −5ql²/44 ([przykład][edu]). Belka na podłożu Winklera, 6 m, 300 × 500 mm, E = 30 GPa, k = 6000 kN/m², 100 kN w środku: w = 3,40 mm, M = 67,58 kNm, MES i wzór dają to samo.

## 8. Luki w badaniu

- **Strona A. Kaczor** nie otworzyła się: certyfikat jest na inną nazwę serwera uczelni, a bez szyfrowania jest błąd 404. Strona M. Łaseckiej-Plury oddaje błąd 500. Obie wyglądają na najbogatsze w zadania z kolokwiów, więc warto wrócić do nich za kilka dni.
- **Dawny adres ikb.poznan.pl** prowadzi dziś do bloga o budowie domów, a karta zaawansowanej mechaniki budowli na 2026/27 dalej go podaje `[sprawdzone]`. Materiały są pod adresami z tabeli 2.4.
- **Spis pracowników** zakładu w Poznaniu nie otworzył się, więc listę złożyłem z kart, formularzy i książek. Kogoś może brakować.
- **Lublin** (503), **Białystok** (brak odpowiedzi), strona J. Pamina w Krakowie i sylabusy Rzeszowa, Częstochowy oraz Gliwic: tylko fragmenty z wyszukiwarki.
- Karty Mechaniki budowli 1 z Łodzi nie odczytałem, jest tylko karta części 2.
- Metody Crossa nie potwierdziłem w żadnej karcie. Jeżeli zleceniodawca ją pamięta, warto zapytać, z którego przedmiotu.
- Kolokwia z Warszawy to w połowie skany pisma. Tematy opisałem z rysunków, wyników z nich nie przeliczałem.
- Z około 200 projektów na stronie P. Litewki obejrzałem około 75, głównie pierwsze strony i rozwiązania użyte w rozdziale 7.
- Nie znalazłem publicznego projektu, w którym rama z mechaniki jest potem zbrojona. To byłby najlepszy przykład na pokaz.

[mb1]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/3/Mechanika%20budowli%20(MB1).pdf
[zmb]: https://put.poznan.pl/cards/2026_2027/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/1/Zaawansowana%20mechanika%20budowli%20(ZMB).pdf
[lp1]: https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-01.pdf
[lp2]: https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-02.pdf
[lp3]: https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-03.pdf
[lp4]: https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj/proj-04n.pdf
[lz1]: https://przemyslaw.litewka.pracownik.put.poznan.pl/proj2_01_mpk.pdf
[stk]: https://przemyslaw.litewka.pracownik.put.poznan.pl/proj2_02_stk.pdf
[lrs]: https://przemyslaw.litewka.pracownik.put.poznan.pl/m-b-rules-s.pdf
[lex1]: https://przemyslaw.litewka.pracownik.put.poznan.pl/ex-1.pdf
[lmb]: https://przemyslaw.litewka.pracownik.put.poznan.pl/mech-bud.html
[lform]: https://przemyslaw.litewka.pracownik.put.poznan.pl/formproj.html
[lprz]: https://przemyslaw.litewka.pracownik.put.poznan.pl/przykproj.html
[c4]: https://przemyslaw.litewka.pracownik.put.poznan.pl/Metoda-sil-1-PL.pdf
[c5]: https://przemyslaw.litewka.pracownik.put.poznan.pl/Metoda-sil-2-PL.pdf
[c6]: https://przemyslaw.litewka.pracownik.put.poznan.pl/Metoda-sil-3-PL.pdf
[c7]: https://przemyslaw.litewka.pracownik.put.poznan.pl/Metoda-sil-4-PL.pdf
[c12]: https://przemyslaw.litewka.pracownik.put.poznan.pl/metoda-przemieszczen-przyklad3.pdf
[c14]: https://przemyslaw.litewka.pracownik.put.poznan.pl/macierzowa-met-prz.pdf
[c17]: https://przemyslaw.litewka.pracownik.put.poznan.pl/dynamika2.pdf
[l100]: https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/proj100.pdf
[l495]: https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/proj49-5.pdf
[l90]: https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/proj90.pdf
[l104]: https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/proj104.pdf
[l188]: https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/proj188.pdf
[l30]: https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/projekt30.pdf
[gum]: http://michal.guminiak.pracownik.put.poznan.pl/dydaktyka.htm
[gu-t]: http://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/ps_02_tarcze.pdf
[gu-b]: http://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/ps_03_belki.pdf
[gu-r]: http://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/ps_04_ramy.pdf
[gu-k]: http://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/ps_05_kraty.pdf
[gu-ng]: http://michal.guminiak.pracownik.put.poznan.pl/PROJEKTY/TS_03.pdf
[kuc]: http://mieczyslaw.kuczma.pracownik.put.poznan.pl/dydaktyka.html
[kuclw]: http://mieczyslaw.kuczma.pracownik.put.poznan.pl/linie-wplywu-w-belce-statycznie%20niewyznaczalnej_MKuczma.pdf
[pwreg]: https://mk.il.pw.edu.pl/images/Regulaminy/regulamin_2026-10-06.pdf
[pwmk1]: https://mk.il.pw.edu.pl/index.php/pl/materialy-pomocnicze/mk-1
[pwmk2]: https://mk.il.pw.edu.pl/index.php/pl/materialy-pomocnicze/mk-2
[pwmk3]: https://mk.il.pw.edu.pl/index.php/pl/materialy-pomocnicze/mk-kb
[mis]: https://dydaktyka.gitbook.io/materialy-dydaktyczne-dr-inz.-katarzyna-misiurek/statyka-budowli-laboratorium/przykladowe-projekty
[pak]: https://zdb.pwr.edu.pl/pakos/
[pakz]: https://zdb.pwr.edu.pl/pakos/do_pobrania/Zawartosc%20projektu_rev01.pdf
[pakw]: https://zdb.pwr.edu.pl/pakos/do_pobrania/wymagania%20do%20projektu.pdf
[sb2]: https://zdb.pwr.edu.pl/podworna/do_pobrania/SB2_AZON.pdf
[zuk]: https://k11-wbliw.pwr.edu.pl/d/xGBUXFA1dbQ1kBUVrXVYITxYAFisjHwk9ACFDC1JbWD0RaBMvRgN3AnkSBAcBBxNZBkdfaj8fG0BTZydDCRkOb08VFmleGz9bd00/uklad_przestrzenny_przyklad_1.pdf
[pwr2]: https://k11-wbliw.pwr.edu.pl/d/BGBUXFA1dbQ1kBE1qXFoFTxYAFisjHwk9ACFDC1dbWD0RaBMvRgN3AnkSBAcBBxNZBkdfaj8fG0BTZydDCRkOb08VFmleGz9bd00/bdb000421_mechanika-budowli_karta_przedmiotu.pdf
[pgs]: https://enauczanie.pg.edu.pl/moodle/mod/resource/view.php?id=1460074
[web]: https://weber.zut.edu.pl/index.php?id=4510
[webb]: https://weber.zut.edu.pl/fileadmin/Mechanika_budowli/Metoda_Sil_-_belka.pdf
[weblw]: https://weber.zut.edu.pl/fileadmin/Mechanika_budowli/Linie_wplywu_-przyklady_z_wykladow.pdf
[jab]: http://ajablonka.zut.edu.pl/fileadmin/mechanika_budowli_-_zadanie_6_-_Lw_belki_ciaglej.pdf
[pbs]: https://sylabusy.pbs.edu.pl/pl/document/771f7d61-4787-49a0-918e-1522d5e8e600.pdf
[psk]: https://wbia.tu.kielce.pl/wp-content/uploads/2023/07/402-Mechanika-budowli-1.pdf
[kal]: https://uniwersytetkaliski.edu.pl/wp-content/uploads/2025/11/C7_Mechanika-budowli_I_st_sem-3_NST.pdf
[uz]: http://staff.uz.zgora.pl/tsocha/dydaktyczne/proj1mb2.pdf
[bar]: https://repolis.bg.polsl.pl/Content/75623/Bartoszek_Marek_2025_MECHANIKA-BUDOWLI_Ustr-Stat-WYZNACZALNE_Linie-wplywu-i-obwiednie.pdf
[pl2]: https://programy.p.lodz.pl/ectslabel-web/przedmiot_4.jsp?l=pl&idPrzedmiotu=174716&pkId=1663&s=5&j=0&w=budownictwo&v=4
[po]: https://wbia.po.edu.pl/wp-content/uploads/sites/7/2021/07/25_S_1_2020_40742_28989_Metody_obliczeniowe_w_mechanice_budowli.pdf
[upwr]: https://sylabus.upwr.edu.pl/pl/document/da9d3014-acbe-494c-9177-48e9a2b4b5f2.pdf
[uwm]: http://pracownicy.uwm.edu.pl/i.dyka/informa_pliki/belka.pdf
[del1]: http://icozct.tudelft.nl/TUD_CT/CT3109/collegestof/invloedslijnen/files/opgavenUK.pdf
[del2]: https://icozct.tudelft.nl/TUD_CT/CM5/collegestof/
[bod]: http://limba.wil.pk.edu.pl/zwm/19ngra.pdf
[edu]: https://edupanda.org/pl/teoria/mechanika-budowli/metoda-crossa
[sol]: https://www.soldis.com.pl/pl/studenci/
[putsw]: https://wilit.put.poznan.pl/sites/default/files/2021-10/Oprogramowanie_Budownictwo.pdf
[mbp]: https://mechanikabudowli.pl/premium
