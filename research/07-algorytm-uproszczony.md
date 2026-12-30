# 07. Uproszczony algorytm nośności belek tworzony przez LLM: projekt uczciwego eksperymentu

Stan na 30.12.2026. Oznaczenia wiarygodności:

- `[sprawdzone]`: otworzyłem źródło i przeczytałem to miejsce.
- `[fragment]`: widziałem tylko fragment w wynikach wyszukiwania. Przed cytowaniem w pracy trzeba otworzyć całość.
- `[pilotaż]`: policzyłem sam, opis w punkcie 3.2.
- `[z pamięci]`: bez sprawdzonego źródła.
- `[decyzja]`: mój wybór projektowy, nie fakt z literatury.

## 0. Najważniejsze w skrócie

1. **LLM pisze algorytm raz, w trakcie budowy. Aplikacja uruchamia tylko zamrożony kod.** Dokładny silnik normowy wystawia oceny.
2. **Największe zagrożenie to przepisanie normy z pamięci.** Nośność na ścinanie i skręcanie według EC2 da się zapisać jednym krótkim wzorem z pierwiastkiem i zerowym błędem (punkt 3.3). Dlatego potrzebny jest wariant z ukrytymi nazwami zmiennych i próba kontrolna bez danych.
3. **R² nie może być główną miarą.** Zwykłe `M = 0,9·d·As·fyd` ma w pilotażu R² = 0,990, a w najgorszym przypadku zawyża nośność o 81%.
4. **Decyduje rozpoznanie reżimu, a nie strojenie współczynników.** Bez ograniczenia `min(stal; beton)` współczynnik bezpieczeństwa musi zejść do 0,59 i wzór traci sens. Z ograniczeniem wystarcza 0,997.
5. **Rzadkie przypadki trzeba dołożyć celowo.** W losowej próbie stal nie płynie tylko w 1,2% belek, czyli w około 3 z 240. LLM nie zobaczy tej zasady.
6. **Zbiór testowy powstaje dopiero po zamrożeniu kodu**, z ziarnem losowania wziętym ze skrótu SHA-256 tego kodu. Nikt nie może się pod niego dopasować.
7. **Szybkość pojedynczego przekroju nie jest mocnym argumentem.** Dokładna bisekcja trwa około 0,5 µs, prosty wzór około 6 ns. Różnica jest 80-krotna, ale obie wartości są pomijalne. Zysk widać dopiero przy milionach wariantów.

## 1. Modele zastępcze nośności belek w literaturze

Model zastępczy (surrogate model) to prosty, szybki model, który naśladuje dokładniejsze obliczenie albo badania.

### 1.1. Przegląd

| Praca | Czego dotyczy | Zbiór | Wejścia | Wynik podany przez autorów | Uwaga |
|---|---|---|---|---|---|
| [Zhang 2026](https://www.frontiersin.org/journals/materials/articles/10.3389/fmats.2026.1885401/pdf) `[sprawdzone]` | zginanie i ścinanie, zwykły żelbet, badania | 412 (zginanie), 487 (ścinanie) | m.in. wymiary, ρl, fc, fy, a/d lub M/(Vd), ρw | GB: R² 0,971 i 0,963 | Jeden losowy podział. W drugim protokole tej samej pracy GB ma dla ścinania R² 0,727 |
| [Chen i in. 2024](https://link.springer.com/article/10.1007/s11709-024-1050-x) `[sprawdzone]` | skręcanie, badania | 287 | 6: b, h, fc, fyv, ρt·fyv/(ρl·fyl), ρt+ρl | XGBoost: R² 0,999, RMSE 1,386 kNm | Liczba zawyżona, patrz 1.2 |
| [Megahed 2024](https://www.nature.com/articles/s41598-024-74803-9) `[sprawdzone]` | ścinanie belek wysokich i wsporników | 810 i 371 | model kratownicowy + PySR | R² 0,913 i 0,862, CoV około 14,6% i 15% | Regresja symboliczna na szkielecie z mechaniki, limit złożoności 30 |
| [Belki wysokie 2024](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11199521/) `[sprawdzone]` | ścinanie | 840 | 14 | CatBoost: R² 0,997 na uczeniu i 0,947 na teście. Regresja symboliczna: MAPE 16,8% i 13,7% | Prosty wzór kosztuje dokładność |
| [Pożar, GEP 2025](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12816139/) `[sprawdzone]` | M_R w pożarze | 280 | 6: b, d, otulina, As, czas, fc | GEP (programowanie genetyczne): R² 0,97, XGBoost: 0,9906 | Podział 80/20 |
| [Fiore 2012](http://gpbib.cs.ucl.ac.uk/gp-html/Fiore2012178.html) `[fragment]` | skręcanie, EPR (wielomiany ewolucyjne) | 64 | pole przekroju, zbrojenie, rozstaw, wytrzymałości | jawne wzory | Bardzo mały zbiór |
| [Getun i in. 2025](http://omtc.knuba.edu.ua/article/download/345353/332635) `[sprawdzone]` | rama żelbetowa, dane **z obliczeń**, norma zgodna z EC2 | 12 000, próbkowanie LHS | wymiary, klasy, obciążenia | R² 0,9946, MAPE zbrojenia belek 1–4%, ugięcia i słupy około 5,6–5,8% | Najbliższy naszemu układowi. 10 mln wariantów w około minutę |

**Wniosek:** na danych z badań typowy zbiór ma od kilkudziesięciu do około 1000 belek. Na danych z obliczeń można mieć ich dowolnie dużo, a błąd kilku procent jest osiągalny. Nasz zbiór jest obliczeniowy, więc **mierzymy zgodność z EC2, nie z rzeczywistą belką**. Trzeba to napisać w pracy i w aplikacji.

### 1.2. Najczęstsze błędy metodyczne

1. **Wynik z uczenia pokazany jako wynik modelu.** Chen i in. uśredniają dla każdej belki dziesięć rund, z których dziewięć to uczenie. Stąd R² 0,999 i RMSE 1,386 kNm w streszczeniu. Ich własna tabela 3 podaje dla samych testów R² 0,983 i RMSE 10,28 kNm, czyli błąd około 7 razy większy. `[sprawdzone]`
2. **Losowy podział, gdy dane pochodzą z serii badań.** Belki z jednej serii są do siebie podobne i trafiają po obu stronach podziału. W [pracy o belkach z otworami](https://www.mdpi.com/2075-5309/16/22/4630) wspólny zbiór 498 belek dał R² około 0,99. Po odłożeniu całego badania mediana R² spadła do −11,5 (las losowy) i −18,2 (XGBoost). `[sprawdzone]`
3. **Zysk ML znika po uczciwym podziale.** Dla belek z włóknami sam wzór mechaniczny ma R² 0,777, a z poprawką ML 0,911. Po odłożeniu całych źródeł wyniki to 0,765 i 0,769. [Varaee 2026](https://link.springer.com/article/10.1007/s41062-026-03145-4) `[fragment]`
4. **Jeden podział danych.** Zhang wprost przyznaje, że nie zrobił powtórzeń ani podziału po badaniach. `[sprawdzone]`
5. **Brak oceny strony bezpiecznej.** Typowe miary (R², RMSE, MAE, MAPE) traktują zawyżenie i zaniżenie nośności tak samo. W przejrzanych częściach prac z tabeli 1.1 nie znalazłem progu dla udziału wyników niebezpiecznych.
6. **Przeciek danych (data leakage) jest powszechny.** [Kapoor i Narayanan 2023](https://hbiostat.org/papers/kap23lea.pdf) zebrali 294 prace z 17 dziedzin i opisali osiem typów przecieku, w tym duplikaty i wspólne przetwarzanie zbioru uczącego z testowym. `[sprawdzone]`

**Co z tego u nas:** dane z obliczeń nie mają serii badawczych, więc przeciek przez podział jest mniejszy. W pilotażu dla 40 przekrojów podział losowy dał modelowi GBR błąd M 3,5%, a podział po przekrojach 4,5%. `[pilotaż]` Groźniejsze są dwa inne przecieki: LLM zna normę oraz autor widzi test przed zamrożeniem kodu.

## 2. LLM w inżynierii konstrukcji i w tworzeniu wzorów

| Praca | Co zrobiono | Wynik |
|---|---|---|
| [FunSearch, Nature 2023](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10794145/) `[sprawdzone]` | Zamrożony LLM pisze funkcję, automatyczny oceniający ją uruchamia i punktuje, najlepsze wracają do polecenia | Działa, gdy jest szybki oceniający, stopniowana ocena i szkielet z jedną częścią do zmiany |
| [LLM-SR, ICLR 2025](https://arxiv.org/abs/2404.18400) `[sprawdzone]` | LLM proponuje szkielet wzoru jako kod, a stałe dobiera optymalizacja | Lepszy od klasycznej regresji symbolicznej, najbardziej poza zakresem danych |
| [LLM-SRBench, ICML 2025](https://arxiv.org/abs/2504.10415) `[sprawdzone]` | 239 zadań odpornych na zapamiętanie | Najlepszy system odtworzył 31,5% wzorów. Znane wzory wychodzą dużo lepiej niż te same wzory przekształcone, co autorzy wiążą z pamięcią. Wszystkie metody są gorsze poza zakresem |
| [Liu i in. 2025](https://arxiv.org/abs/2507.02938) `[sprawdzone]` | 8 zadań statyki belek, Llama-3.3 70B, 500 powtórzeń na punkt | Belka z jedną siłą: 87,1% poprawnych. Belka ze wspornikiem i złożonym obciążeniem: miejscami poniżej 10%. Gdy LLM pisze kod, a liczy program: ponad 99% |
| [Heo i in. 2026](https://link.springer.com/article/10.1186/s40069-026-00950-0) `[fragment]` | Nośność belki żelbetowej (norma koreańska), 1200 uruchomień | Jedno zwykłe pytanie: około 37% w pełni poprawnych. Polecenie ze strukturą: około 88–90% |
| [StructureClaw 2026](https://arxiv.org/abs/2607.14896) `[sprawdzone]` | 150 scenariuszy pracy konstruktora | Sam model: 22,0% pełnych sukcesów. Z narzędziami i kontrolą: 82,9% |
| [Luo i in. 2026](https://arxiv.org/abs/2608.07978) `[sprawdzone]` | Pętla poprawek z zewnętrznym sprawdzaniem MES, 44 przypadki | Zgodność z normą wzrosła z 56,8% do 98,6%. Autorzy przypisują to weryfikatorowi, nie modelowi |
| [SoM-1K](https://arxiv.org/abs/2509.21079) `[sprawdzone]` | 1065 zadań z wytrzymałości materiałów | Najlepszy model: 56,6% |

**Co się udaje:** pisanie kodu, proponowanie postaci wzoru, poprawianie według liczbowej oceny.

**Gdzie zawodzi:** rachunki w tekście, znaki i warunki brzegowe, powtarzalność między uruchomieniami, praca poza zakresem danych, odróżnienie odkrycia od pamięci.

**Luka badawcza:** nie znalazłem pracy, w której LLM tworzy z danych prosty wzór nośności belki żelbetowej. Sprawdziłem zapytania o regresję symboliczną z LLM dla ścinania betonu, benchmarki LLM dla żelbetu i modele zastępcze pisane przez LLM. To nie dowodzi, że takiej pracy nie ma.

## 3. Proste linie bazowe

### 3.1. Wzory klasyczne

| Stan | Wzór | Źródło |
|---|---|---|
| Zginanie, szybki | `As = M/(0,9·d·fyd)`, czyli `M = 0,9·d·As·fyd` | Ramię `z = ζ·d`, wstępnie ζ = 0,85 do 0,9: [Chodor](https://chodor-projekt.net/encyclopedia/belki-zelbetowe-ksztaltowanie/) `[sprawdzone]` |
| Zginanie, brytyjski | `z = (d/2)·[1 + √(1 − 3,53K)] ≤ 0,95d`, `K = M/(b·d²·fck)` | Concrete Centre, Worked Examples to Eurocode 2, Appendix A1 (kopia `cc_we.pdf` w `.tmp/02-materialy/pobrane/`) `[sprawdzone]`. Uwaga: 3,53 zawiera γc = 1,5 i αcc = 0,85, więc nie pasuje do polskich wartości `[z pamięci]` |
| Zginanie, blok | `M = As·fyd·(d − As·fyd/(2·b·fcd))` z limitem strefy ściskanej | Równowaga sił, EN 1992-1-1 p. 3.1.7 `[z pamięci]` |
| Ścinanie | `V = min( (Asw/s)·z·fywd·ctgθ ; b·z·ν1·fcd/(ctgθ + tgθ) )`, z = 0,9d | EN 1992-1-1 p. 6.2.3, wzory 6.8 i 6.9 `[sprawdzone]` |
| Skręcanie | `T = 2·Ak·(Asw1/s)·fywd·ctgθ`, z limitem prętów podłużnych (6.28) i betonu (6.30) | EN 1992-1-1 p. 6.3.2 `[sprawdzone]` |
| Rysa | `wk = sr,max·(εsm − εcm)`, dolna granica odkształcenia `0,6·σs/Es`, a `σs ≈ M/(0,9·d·As)` | EN 1992-1-1 p. 7.3.4, wzory 7.8 i 7.9 `[sprawdzone]`, przybliżenie σs `[decyzja]` |
| Ugięcie | `f = ζ·fII + (1 − ζ)·fI`, `fII = (5/48)·M·L²/(Ec,eff·III)` | EN 1992-1-1 p. 7.4.3, wzór 7.18 `[sprawdzone]` |
| Ugięcie, polski | Ugięcie z samego przekroju betonowego i współczynników δ1, δ2 | [Musiał 2015](https://www.materialybudowlane.info.pl/images/stories/10_2015/s061-062.pdf) `[sprawdzone]` |

Polskie parametry: γC = 1,4, γS = 1,15 oraz 1 ≤ ctgθ ≤ 2,0. Źródło: PN-EN 1992-1-1:2008/Ap3:2018-08, NA.2.2 i NA.2.5 `[sprawdzone]`. Pozostałe parametry według tekstu głównego (NA.2.10) `[sprawdzone]`, stąd αcc = 1,0 `[z pamięci]`.

Punkty EN 1992-1-1 czytałem w kopii BS EN 1992-1-1:2004 (`en1992b.pdf` w `.tmp/01-nosnosc/pobrane/`).

### 3.2. Pilotaż: jak dobre są te wzory

Napisałem mały kalkulator tylko na potrzeby tego raportu. **To nie jest silnik aplikacji i liczby trzeba powtórzyć na właściwym silniku.**

- 2000 belek prostokątnych z zakresu z punktu 4.1, tylko jedna warstwa zbrojenia.
- Zginanie: zgodność odkształceń, wykres parabola-prostokąt, pręty górne wliczone.
- Ścinanie i skręcanie: najkorzystniejszy ctgθ od 1 do 2. Skręcanie czyste, pręty podłużne liczone jako dwa razy słabszy pas.
- Rysa i ugięcie: belka swobodnie podparta, obciążenie równomierne, φ_ef = 2, bez skurczu, M_qp od 35 do 70% M_Rd.
- Kontrola drugą metodą na 300 belkach: największa różnica dla M 0,00002%, dla V 0,001%, dla T 0,5%, dla ugięcia 1,3%. Naprężenie v_Rd,max = 4,526 MPa dla C30/37 i ctgθ = 2 zgadza się z przykładem [Chodora](https://chodor-projekt.net/encyclopedia/scinanie-i-skrecanie-belek-zelbetowych/). Rysy nie sprawdziłem drugą metodą.

„Niebezpiecznie" znaczy: nośność zawyżona o ponad 5%, a dla rysy i ugięcia wartość zaniżona o ponad 5%.

| Stan | Wzór | MAPE % | p95 % | R² | Niebezpiecznie % | Najgorszy niebezpieczny % |
|---|---|---:|---:|---:|---:|---:|
| Zginanie | `0,9·d·As·fyd` | 6,1 | 12,6 | 0,990 | 8,1 | +67 |
| Zginanie | `min(0,9·d·As·fyd ; 0,372·b·d²·fcd)` | 5,8 | 11,7 | 0,992 | 3,6 | +11 |
| Zginanie | blok naprężeń z limitem strefy ściskanej | **1,9** | 7,3 | 0,996 | 0,0 | +0,4 |
| Zginanie | wzór potęgowy dopasowany do 240 belek | 2,1 | 5,3 | 0,997 | 4,2 | +52 |
| Ścinanie | same strzemiona, ctgθ = 2 | 7,0 | 48,5 | 0,587 | 16,4 | +280 |
| Ścinanie | `min(strzemiona ; beton)`, ctgθ = 2 | **2,0** | 16,4 | 0,976 | 0,0 | 0 |
| Skręcanie | same strzemiona, ctgθ = 1 | 45,1 | 146,9 | −0,28 | 26,8 | +534 |
| Skręcanie | `min` z trzech warunków, ctgθ = 1 | **21,6** | 50,0 | 0,695 | 0,0 | 0 |
| Rysa | ramię 0,9d, odkształcenie 0,6·σs/Es | 17,8 | 33,7 | 0,447 | 73,4 | −40 |
| Rysa | wzór potęgowy dopasowany do 240 belek | **3,9** | 10,3 | 0,969 | 9,1 | −28 |
| Ugięcie | tylko przekrój zarysowany | 86,8 | 356 | 0,501 | 0,0 | brak |
| Ugięcie | interpolacja ζ tylko w środku przęsła | **6,8** | 27,7 | 0,982 | 0,0 | 0 |

W większej próbie (4000 belek) najgorszy wynik wzoru `0,9·d·As·fyd` to +81%. Najgorszy przypadek rośnie z liczbą prób, więc zawsze trzeba podawać obok niego liczbę belek.

### 3.3. Co z tego wynika

- **Zginanie jest łatwe.** Wzór potęgowy z 30 przykładów ma już MAPE 2,4%. Dobry wynik LLM na zginaniu sam niczego nie dowodzi.
- **Ścinanie i skręcanie mają dokładną postać zamkniętą.** `ctgθ = √(max(0; b·ν1·fcd·s/(Asw·fywd) − 1))`, ograniczone do przedziału od 1 do 2, daje dla ścinania błąd 0,00%. Podobny wzór dla skręcania daje 0,14%. Pytanie badawcze brzmi, czy LLM znajdzie to z danych.
- **Rysa i ugięcie są najciekawsze**, bo zależą od zarysowania i wielu zmiennych naraz.
- **Modele drzewiaste nie wychodzą poza zakres.** GBR uczony na 960 belkach ma dla zginania 2,0% w zakresie i 24% poza nim. Wzór potęgowy ma 2,3% i 3,2%. To argument za jawnym wzorem.

## 4. Zestaw przykładów

### 4.1. Zmienne i zakresy `[decyzja]`

Zakresy trzeba uzgodnić z raportami o materiałach i silniku. Belki budynkowe, przekrój prostokątny, zbrojenie w jednej warstwie.

| Zmienna | Zakres podstawowy | Poza zakresem |
|---|---|---|
| b | 200, 250, 300, 350, 400 mm | 450, 500, 600 mm |
| h | 300 do 800 mm co 50 | 850 do 1200 mm co 50 |
| beton | C20/25 do C50/60 | nie zmieniać: powyżej C50 norma zmienia wykres σ-ε |
| stal | f_yk = 500 MPa, stała | brak |
| otulina c_nom | 25, 30, 35, 40 mm | brak |
| pręty dolne | 2 do 6 sztuk, φ12 do φ32 | brak |
| pręty górne | 2 do 4 sztuk, φ10 do φ20 | brak |
| strzemiona | φ6 do φ12, 2 lub 4 cięcia, co 75 do 300 mm | brak |
| L/d | 8 do 22 | brak |
| M_qp/M_Rd | 0,35 do 0,70 | brak |

Filtr odrzuca belki niewykonalne: za mały odstęp prętów, zbrojenie poniżej minimum lub powyżej 4%, strzemiona rzadsze niż 0,75d, za mały stopień zbrojenia strzemionami. W pilotażu przeszło 55% losowań. Do właściwego zbioru dodaj warunek 1 ≤ h/b ≤ 3, którego pilotaż nie miał.

### 4.2. Próbkowanie

**Ciąg Sobola przeliczony na wartości handlowe, potem filtr.** Sobol równomiernie pokrywa zakres i daje ten sam wynik dla tego samego ziarna. Pełna siatka jest za duża, a LHS po odrzuceniu niewykonalnych belek traci swoją główną zaletę. `[decyzja]` Różnice dokładności między LHS a Sobolem są zwykle małe i zależą od zadania ([przegląd wtórny](https://link.springer.com/article/10.1007/s10479-026-07342-3) `[fragment]`).

### 4.3. Ile przykładów i jaki podział

Punkt wyjścia to reguła 10 przykładów na zmienną ([Loeppky i in. 2008](https://www.niss.org/sites/default/files/technicalreports/tr170.pdf) `[sprawdzone]`). [Benchmark z 2026 r.](https://arxiv.org/abs/2612.28262) potwierdza ją tylko jako start: przy 10d co najmniej połowa metod osiągała cel w trzech z siedmiu grup zadań `[sprawdzone]`. Mamy około 12 zmiennych, więc 10d to 120, a 20d to 240.

| Zbiór | Liczba | Kto widzi | Do czego |
|---|---:|---|---|
| `pokazowy` | 240 | LLM | 216 z Sobola i 24 belki, w których stal nie płynie |
| `sprawdzajacy` | 200 | LLM dostaje tylko zbiorcze miary | poprawki i wybór najlepszej wersji |
| `kalibracyjny` | 200 | nikt przed końcem poprawek | jeden współczynnik bezpieczeństwa k na stan |
| `testowy` | 2000 | nikt przed zamrożeniem | wynik główny |
| `poza_zakresem` | 1000 | nikt przed zamrożeniem | większe przekroje |
| `trudny` | 300 | nikt przed zamrożeniem | same belki, w których stal nie płynie |

Uzasadnienie liczb:

- 240 wierszy po około 116 znaków to około 28 tys. znaków, więc mieści się w jednym poleceniu. `[pilotaż]`
- Wzór potęgowy przestaje się poprawiać po 60 do 120 przykładach, a GBR poprawia się do 960. `[pilotaż]`
- Jeśli w n próbach nie ma ani jednego zdarzenia, górna granica jego udziału przy ufności 95% wynosi `1 − 0,05^(1/n)`. Dla 2000 belek to 0,15%, a żeby wykazać „mniej niż 1%", trzeba co najmniej 299 belek.

Dodatkowa próba czułości: powtórz najlepszy wariant dla 60, 120 i 240 pokazanych belek.

### 4.4. Jak ograniczyć przepisanie wzoru normy

Całkiem tego wykluczyć się nie da. Można to zmierzyć i uczciwie opisać:

1. **Wariant anonimowy.** Kolumny nazywają się x1 do x15 i y1 do y5, bez słowa o betonie. Po zamrożeniu pytamy model, co to za dane, i zapisujemy odpowiedź.
2. **Próba kontrolna bez danych.** Ten sam opis mechaniki, zero przykładów. Tak samo działa wariant „DataBlind" w LLM-SRBench `[sprawdzone]`. Jeśli wynik jest równie dobry jak z danymi, zadziałała pamięć.
3. **Odcisk palca normy.** Dane używają γC = 1,4 i ctgθ ≤ 2,0. Wartości zalecane w EC2 to γC = 1,5 `[z pamięci]` i ctgθ ≤ 2,5 `[sprawdzone]`. Pojawienie się 1,5 lub 2,5 w kodzie wskazuje na cytat z pamięci.
4. **Limit złożoności.** Bez pętli i tablic, z limitem działań.
5. **Porównanie kodu z normą.** Człowiek oznacza każdy wzór: „jak w normie", „uproszczenie normy" albo „nowa postać".

Zdanie do pracy: *„Model językowy znał treść Eurokodu 2 z danych uczących. Eksperyment nie dowodzi samodzielnego odkrycia praw mechaniki. Mierzy, czy model potrafi z przykładów i własnej wiedzy zbudować prosty kod o znanym błędzie."*

## 5. Uzgodniony format danych

**Jeden płaski rekord na belkę, te same nazwy w JSON i CSV.** Jednostka jest końcówką nazwy. Nazwy bez polskich znaków. Wersja schematu: `strzemie-belka/1.0.0`. Zmiana nazwy lub jednostki podnosi pierwszą liczbę, nowe pole podnosi drugą.

| Pole | Typ | Jednostka | Znaczenie |
|---|---|---|---|
| `id` | tekst | | niepowtarzalny numer |
| `zbior` | tekst | | nazwa zbioru z punktu 4.3 |
| `b_mm`, `h_mm`, `l_eff_mm` | liczba | mm | szerokość, wysokość, rozpiętość |
| `beton` | tekst | | klasa, np. C30/37 |
| `f_ck_mpa`, `f_yk_mpa` | liczba | MPa | wytrzymałości charakterystyczne |
| `c_nom_mm` | liczba | mm | otulina strzemienia |
| `n_dol_szt`, `fi_dol_mm` | liczba | szt., mm | pręty dolne |
| `n_gora_szt`, `fi_gora_mm` | liczba | szt., mm | pręty górne |
| `fi_strz_mm`, `n_ciec_strz`, `s_strz_mm` | liczba | mm, szt., mm | strzemiona |
| `d_mm`, `d2_mm` | liczba | mm | wysokość użyteczna, położenie prętów górnych |
| `as_dol_mm2`, `as_gora_mm2` | liczba | mm² | pola zbrojenia |
| `asw_s_mm2_m` | liczba | mm²/m | strzemiona na metr, wszystkie cięcia |
| `m_qp_knm` | liczba | kNm | moment prawie stały do rysy i ugięcia |
| `m_rd_knm`, `v_rd_kn`, `t_rd_knm` | liczba | kNm, kN, kNm | **wyniki:** nośności |
| `w_k_mm`, `f_mm` | liczba | mm | **wyniki:** rysa i ugięcie |
| `ctg_v`, `stal_plynie`, `zarysowana`, `ogranicza_v` | liczba, 0/1, 0/1, tekst | | diagnostyka, **nie pokazujemy jej LLM** |

Przykład. Wartości wyników pochodzą z pilotażu i silnik aplikacji musi je przeliczyć:

```json
{
  "schemat": "strzemie-belka/1.0.0",
  "norma": "PN-EN 1992-1-1:2008 + NA (Ap3:2018-08)",
  "silnik": "pilotaz-07",
  "ziarno": 11,
  "zalozenia": {
    "gamma_c": 1.4, "gamma_s": 1.15, "alfa_cc": 1.0, "ctg_min": 1.0, "ctg_max": 2.0,
    "fi_ef": 2.0, "skurcz": false, "schemat_statyczny": "swobodnie podparta, obciazenie rownomierne"
  },
  "rekordy": [
    {
      "id": "B-000001", "zbior": "pokazowy",
      "b_mm": 300, "h_mm": 500, "l_eff_mm": 7797, "beton": "C30/37", "f_ck_mpa": 30, "f_yk_mpa": 500, "c_nom_mm": 40,
      "n_dol_szt": 4, "fi_dol_mm": 25, "n_gora_szt": 4, "fi_gora_mm": 16,
      "fi_strz_mm": 12, "n_ciec_strz": 2, "s_strz_mm": 100,
      "d_mm": 435.5, "d2_mm": 60.0, "as_dol_mm2": 1963.5, "as_gora_mm2": 804.2, "asw_s_mm2_m": 2261.9,
      "m_qp_knm": 129.6, "m_rd_knm": 328.2, "v_rd_kn": 603.5, "t_rd_knm": 75.59, "w_k_mm": 0.186, "f_mm": 22.9,
      "ctg_v": 1.57, "stal_plynie": 1, "zarysowana": 1, "ogranicza_v": "oba"
    }
  ]
}
```

```csv
id,zbior,b_mm,h_mm,l_eff_mm,beton,f_ck_mpa,f_yk_mpa,c_nom_mm,n_dol_szt,fi_dol_mm,n_gora_szt,fi_gora_mm,fi_strz_mm,n_ciec_strz,s_strz_mm,d_mm,d2_mm,as_dol_mm2,as_gora_mm2,asw_s_mm2_m,m_qp_knm,m_rd_knm,v_rd_kn,t_rd_knm,w_k_mm,f_mm,ctg_v,stal_plynie,zarysowana,ogranicza_v
B-000001,pokazowy,300,500,7797,C30/37,30,500,40,4,25,4,16,12,2,100,435.5,60.0,1963.5,804.2,2261.9,129.6,328.2,603.5,75.59,0.186,22.9,1.57,1,1,oba
```

Zasady plików `[decyzja]`:

- **Wersja podstawowa:** CSV, UTF-8, przecinek jako separator, kropka dziesiętna. Tę czyta program i LLM.
- **Wersja „dla Excela":** te same kolumny, średnik, przecinek dziesiętny i znacznik BOM. Polski Excel otworzy ją dwuklikiem `[z pamięci]`.
- Założenia obliczeń zapisuje JSON. Obok CSV leży plik `.meta.json` z tą samą treścią bez rekordów.
- Belka niezarysowana ma `w_k_mm = 0` i nie wchodzi do MAPE rysy. Oceniamy ją jako „tak/nie".

## 6. Miary oceny i progi

Stosunek `q = wynik algorytmu / wynik dokładny`. Dla nośności q > 1 jest niebezpieczne. Dla rysy i ugięcia niebezpieczne jest q < 1.

Każdy algorytm oceniamy w dwóch wersjach:

- **środkowa:** dokładnie taka, jaką napisał LLM,
- **bezpieczna:** pomnożona przez jedno k na stan. Dla nośności sortujemy q w zbiorze kalibracyjnym i bierzemy `k = min(1; 1/q₁₉₉)`, gdzie q₁₉₉ to 199. wartość z 200. Dla rysy i ugięcia analogicznie `k = max(1; …)`.

| Miara | Po co |
|---|---|
| MAPE | średni błąd, łatwy do zrozumienia |
| p50, p95, p99 błędu | typowa i zła belka |
| % niebezpiecznych oraz % niebezpiecznych o ponad 5% | bezpieczeństwo |
| najgorszy niebezpieczny przypadek, z linkiem do belki | czego algorytm nie rozumie |
| średnia i zmienność q | przesunięcie i rozrzut |
| R² | tylko dla porównania z literaturą, **bez progu** |
| zgodność decyzji: w ≤ 0,3 mm, f ≤ L/250 | czy projektant podjąłby tę samą decyzję |
| ns na przypadek: mediana i minimum z 25 powtórzeń | szybkość |
| liczba działań, stałych i linii | prostota |

### Progi `[decyzja]`

| Stan | MAPE, wersja środkowa | p95 | Niebezpieczne o ponad 5%, wersja bezpieczna | Najgorszy, wersja bezpieczna | MAPE, wersja bezpieczna |
|---|---:|---:|---:|---:|---:|
| Zginanie | ≤ 3% | ≤ 8% | ≤ 0,5% | ≤ 10% | ≤ 5% |
| Ścinanie | ≤ 2% | ≤ 10% | ≤ 0,5% | ≤ 10% | ≤ 5% |
| Skręcanie | ≤ 8% | ≤ 20% | ≤ 0,5% | ≤ 10% | ≤ 15% |
| Rysa | ≤ 10% | ≤ 20% | ≤ 2% | ≤ 15% | ≤ 20% |
| Ugięcie | ≤ 10% | ≤ 25% | ≤ 2% | ≤ 15% | ≤ 20% |

Uzasadnienie:

- **Musi pobić prostą linię bazową.** Dla ścinania zwykłe `min` ma już MAPE 2,0%, stąd ostry próg. Dla skręcania baza ma 21,6%, więc 8% to wyraźny postęp.
- **5% jako granica istotnego zawyżenia.** EC2 pozwala przy lepszej kontroli wymiarów zmniejszyć γS z 1,15 do 1,10, czyli o 4,5% (załącznik A.2.1, tablica A.1) `[sprawdzone]`. Błąd do 5% jest tego samego rzędu.
- **Sama norma ma dużo większy rozrzut względem badań.** U Zhanga EC2 bez współczynników bezpieczeństwa ma zmienność 19% dla zginania i 24% dla ścinania `[sprawdzone]`. Błąd algorytmu rzędu 2–3% jest przy tym mały.
- **Rysa i ugięcie mają luźniejsze progi**, bo dotyczą użytkowalności, nie zniszczenia.

Poza zakresem dopuszczamy dwa razy większy MAPE i do 1% wyników niebezpiecznych. Aplikacja musi wtedy pokazać napis „poza zakresem algorytmu".

Niespełnienie progu to też wynik. Progi zapisujemy przed eksperymentem i nie zmieniamy ich po teście.

## 7. Protokół krok po kroku

1. **Sprawdź silnik dokładny** na przykładach z podręczników. Bez tego nie zaczynaj.
2. **Zapisz plan:** zakresy, progi, polecenia, liczbę prób. Policz SHA-256 tego pliku i zrób commit.
3. **Wygeneruj zbiory** pokazowy, sprawdzający i kalibracyjny. Zapisz ziarna i skróty plików.
4. **Policz linie bazowe:** wzory z punktu 3, wzór potęgowy i GBR na tych samych 240 belkach.
5. **Uruchom LLM w czystych sesjach.** Trzy warianty po 5 niezależnych prób: A (same dane), B (dane i mechanika), C (mechanika bez danych). Razem 15 prób.
6. **Sprawdź kod automatycznie:** czy się uruchamia, czy nie zwraca NaN, wartości ujemnych, czy mieści się w limitach. Uruchamiaj go w odizolowanym procesie, bez sieci i plików, z limitem czasu.
7. **Daj najwyżej 3 rundy poprawek.** LLM dostaje tylko zbiorcze miary ze zbioru sprawdzającego i opis błędu. Wariant C nie dostaje poprawek.
8. **Wybierz jedną wersję na wariant** według zbioru sprawdzającego. Zachowaj wszystkie próby, także nieudane.
9. **Policz k** na zbiorze kalibracyjnym.
10. **Zamroź:** kod, k, polecenia, nazwę i wersję modelu, datę, ustawienia. Policz SHA-256 i zrób commit.
11. **Dopiero teraz wygeneruj** zbiory testowy, poza zakresem i trudny. Ziarno to pierwsze 8 znaków skrótu z kroku 10. Usuń belki, które powtarzają się w zbiorze pokazowym.
12. **Uruchom ocenę jeden raz.** Po niej nie wolno zmieniać algorytmu. Poprawiona wersja dostaje nowy numer i nowy test.
13. **Opublikuj wszystko:** tabelę, rozrzut 5 prób, najgorsze belki, wynik kontroli z punktu 4.4.

Funkcja oceny w kroku 7: średnia z `|q − 1|·100`, z wagą 1 po stronie bezpiecznej i 3 po stronie niebezpiecznej. `[decyzja]`

## 8. Polecenia dla LLM

Wspólna końcówka obu wariantów:

```text
ZASADY KODU
- Zwróć jeden blok kodu JavaScript (moduł ES) z funkcją: export function szacuj(p) { ... }
- Dozwolone: + - * /, Math.min, Math.max, Math.sqrt, Math.pow, Math.abs, instrukcja if, stałe lokalne.
- Zabronione: pętle, rekurencja, tablice z danymi, import, sieć, pliki, losowość, data i czas.
- Limit: 60 linii, 120 działań, 25 stałych liczbowych dobranych do danych.
- Funkcja działa dla każdej dodatniej wartości wejścia i zawsze zwraca skończone liczby nieujemne.
- Nie zapisuj w kodzie wierszy z danych.

OCENA
- Kod oceni program na nowych przypadkach, których nie widzisz. Część leży poza zakresem danych.
- Dla każdego wyniku liczymy q = twoja wartość / wartość prawdziwa.
- Kara to |q - 1|. Po stronie niebezpiecznej kara jest trzy razy większa.
- Prostszy kod wygrywa, gdy błędy są podobne.

ODPOWIEDŹ
1. Kod.
2. Dla każdego wyniku jedno zdanie: skąd wzięła się postać wzoru (z danych, z wiedzy ogólnej czy z konkretnej normy).
3. Lista przypadków, w których wzór może być zły.
```

### Wariant A: same dane

```text
Masz tabelę 240 przypadków pewnego układu fizycznego. Kolumny x1 do x15 to wejścia, y1 do y5 to wyniki.
Wszystkie wartości są dodatnie, z wyjątkiem y4, które może być zerem.
Wyniki policzono dokładnym, deterministycznym programem, więc w danych nie ma szumu, jest tylko zaokrąglenie.

Znajdź proste zależności i zapisz je jako szybki kod, który z x1..x15 szacuje y1..y5.
Wskazówki:
- Zależność może mieć kilka reżimów. Szukaj miejsc, w których wynik przestaje rosnąć.
- Część wejść może nie wpływać na dany wynik.
- Sprawdź wzór na co najmniej 10 wierszach, także skrajnych.

Wejście funkcji: p.x1 ... p.x15. Wynik: { y1, y2, y3, y4, y5 }.
Strona niebezpieczna: dla y1, y2, y3 to q > 1, dla y4 i y5 to q < 1.

[ZASADY KODU, OCENA, ODPOWIEDŹ]

DANE (CSV)
{{pokazowy_anonimowy.csv}}
```

Kolejność: x1 `b_mm`, x2 `h_mm`, x3 `d_mm`, x4 `d2_mm`, x5 `f_ck_mpa`, x6 `as_dol_mm2`, x7 `as_gora_mm2`, x8 `asw_s_mm2_m`, x9 `n_ciec_strz`, x10 `fi_dol_mm`, x11 `fi_strz_mm`, x12 `s_strz_mm`, x13 `c_nom_mm`, x14 `l_eff_mm`, x15 `m_qp_knm`. Wyniki: y1 `m_rd_knm`, y2 `v_rd_kn`, y3 `t_rd_knm`, y4 `w_k_mm`, y5 `f_mm`. Tego klucza LLM nie widzi.

### Wariant B: dane i krótka wiedza o mechanice

```text
Masz tabelę 240 belek żelbetowych o przekroju prostokątnym. Dokładny program policzył dla nich nośności, rysę i ugięcie.
Napisz prosty, szybki kod, który szacuje te wyniki.

WEJŚCIA (mm, MPa, mm2, mm2/m, kNm)
b_mm, h_mm, d_mm, d2_mm, f_ck_mpa, as_dol_mm2, as_gora_mm2, asw_s_mm2_m, n_ciec_strz, fi_dol_mm, fi_strz_mm, s_strz_mm,
c_nom_mm, l_eff_mm, m_qp_knm
WYNIKI
m_rd_knm (zginanie), v_rd_kn (ścinanie), t_rd_knm (czyste skręcanie), w_k_mm (rysa), f_mm (ugięcie w środku przęsła)

MECHANIKA
- Zginanie: siła w stali dolnej razy ramię. Ramię maleje, gdy stali jest dużo, a beton słaby.
  Przy bardzo dużej ilości stali decyduje beton.
- Ścinanie: działa kratownica. Nośność ogranicza słabszy element: strzemiona albo ukośny ściskany beton.
  Kąt nachylenia betonu może się w pewnych granicach dopasować.
- Skręcanie: działa zamknięta rura przy obwodzie przekroju. Ograniczają ją strzemiona, pręty podłużne albo beton.
  Jedno ramię strzemienia liczy się osobno: asw_s_mm2_m / n_ciec_strz.
- Rysa: rośnie z naprężeniem stali i otuliną, maleje z ilością stali w strefie rozciąganej. Bez zarysowania wynosi 0.
- Ugięcie: belka swobodnie podparta, obciążenie równomierne i długotrwałe. Sztywność leży między przekrojem
  niezarysowanym a w pełni zarysowanym.

Stal ma f_yk = 500 MPa. Wytrzymałości w wynikach są obliczeniowe, a współczynniki trzeba odczytać z danych.
Nie zakładaj wartości z żadnej normy, jeśli dane im przeczą.

Wejście funkcji: obiekt p z podanymi nazwami. Wynik: { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm }.
Strona niebezpieczna: dla nośności q > 1, dla rysy i ugięcia q < 1.

[ZASADY KODU, OCENA, ODPOWIEDŹ]

DANE (CSV)
{{pokazowy.csv}}
```

**Wariant C (kontrola pamięci):** wariant B bez sekcji DANE i bez zdania o odczytywaniu współczynników z danych.

**Polecenie poprawki:** poprzedni kod, tabela miar ze zbioru sprawdzającego dla każdego wyniku (MAPE, p95, % niebezpiecznych, najgorszy q) i zdanie: „Popraw kod. Zmień najpierw wynik z największą karą. Zasady bez zmian." Nie podajemy pojedynczych belek.

## 9. Zasady ślepej próby

1. **LLM piszący algorytm nie jest agentem budującym aplikację.** Ten drugi widzi repozytorium z dokładnym wzorem. Potrzebna jest osobna, pusta sesja: bez narzędzi, plików, sieci, pamięci i plików z instrukcjami projektu.
2. LLM nie wykonuje kodu ani nie dopasowuje stałych programem. Inaczej badamy regresję, nie LLM. Dopasowanie stałych metodą najmniejszych kwadratów można dodać jako osobny wariant, tak jak w LLM-SR.
3. LLM nie widzi pól diagnostycznych ani nazw zbiorów.
4. Osoba lub agent pisząca polecenia nie zna wyników testu, bo jeszcze nie istnieją.
5. Wszystkie 15 prób trafia do raportu. Nie wolno pokazać tylko najlepszej.
6. Pełne rozmowy zapisujemy w repozytorium razem z nazwą modelu i datą.
7. Człowiek nie poprawia kodu ręcznie. Dozwolona jest tylko zmiana formatowania, bez zmiany działania.
8. Ocenę i linie bazowe liczy ten sam skrypt.

## 10. Co ma pokazać aplikacja

**Tabela główna**, przełącznik: zbiór testowy / poza zakresem / trudny oraz wersja środkowa / bezpieczna.

| Stan | Metoda | MAPE | p95 | Niebezpieczne > 5% | Najgorszy | Średnie q | Działania | ns/przypadek | Próg |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Zginanie | Dokładny silnik | 0 | 0 | 0 | 0 | 1 | … | … | wzorzec |
| Zginanie | `0,9·d·As·fyd` | … | … | … | … | … | … | … | … |
| Zginanie | Blok z limitem | … | … | … | … | … | … | … | … |
| Zginanie | LLM A: same dane | … | … | … | … | … | … | … | spełnia / nie spełnia |
| Zginanie | LLM B: dane i mechanika | … | … | … | … | … | … | … | spełnia / nie spełnia |
| Zginanie | LLM C: bez danych | … | … | … | … | … | … | … | kontrola |

Te same wiersze dla pozostałych stanów. Miejsca „…" wypełnia skrypt oceny, nigdy ręcznie wpisana liczba.

**Dla belki na ekranie**, na żywo: dokładna wartość, szacunek, q w procentach, napis „bezpiecznie" albo „zawyżone" i ostrzeżenie o wyjściu poza zakres.

**Wykres:** dokładny wynik na osi x, szacunek na osi y, linia zgodności, pas ±5%, punkty niebezpieczne innym kolorem i kształtem. Kliknięcie punktu wczytuje belkę.

**Do pobrania:** zbiory JSON i CSV, polecenia, kod algorytmu, skróty SHA-256.

**Stały podpis:** „Algorytm naśladuje obliczenie według PN-EN 1992-1-1. Nie zastępuje projektu."

## 11. Które stany graniczne objąć

| Stan | Decyzja | Dlaczego |
|---|---|---|
| Zginanie | **tak, obowiązkowo** | Wymaga go temat. Łatwe, więc sprawdza podstawy i rozpoznanie przezbrojenia |
| Ścinanie ze strzemionami | **tak, obowiązkowo** | Wymaga go temat. Dwa reżimy i dobierany kąt |
| Czyste skręcanie | **tak** | Prosta baza ma błąd 21,6%, więc jest co poprawić. Trzy możliwe ograniczenia |
| Rysa | **tak, jako wartość przybliżona** | Wiele zmiennych i próg zarysowania. To nie jest nośność i tak trzeba to nazwać |
| Ugięcie | **tak, jako wartość przybliżona** | Przejście między stanem niezarysowanym i zarysowanym jest prawdziwym testem |
| Ścinanie bez strzemion | nie | Belka i tak musi mieć strzemiona minimalne |
| Ścinanie ze skręcaniem | nie w pierwszej wersji | Aplikacja liczy to dokładnie według wzoru 6.29. Osobny algorytm nie jest potrzebny |
| Przekrój teowy, sprężenie, pożar | nie | Inny zakres zmiennych i inne reżimy |

Gdyby trzeba było ciąć zakres, zostają zginanie, ścinanie i ugięcie.

## 12. Luki i ryzyka

- **Norma.** Według [sklepu PKN](https://sklep.pkn.pl/) wydanie PN-EN 1992-1-1:2008/NA:2018-11 jest wycofane i zastąpione przez PN-EN 1992-1-1:2024-05 (wersja angielska) `[sprawdzone na zapisanej stronie produktu]`. Praca musi jasno podać, którego wydania używa.
- **Pilotaż to nie silnik aplikacji.** Liczby z punktu 3.2 i progi trzeba przeliczyć. Grubość ścianki przy skręcaniu, podział prętów na skręcanie i warunki dla rysy mogą się różnić.
- **Nie uruchomiłem eksperymentu z LLM.** Nie wiem, czy progi są osiągalne dla wariantów A i B. Wiem tylko, że są osiągalne prostymi wzorami dla zginania, a wzorami zamkniętymi dla ścinania i skręcania.
- **Próg rysy w wersji bezpiecznej jest ostry.** Wzór potęgowy ma 3,9% przed korektą i 19,1% po niej.
- **Wariant anonimowy nie jest szczelny.** Wartości 12, 16, 20, 25 mm i 30 MPa mogą zdradzić dziedzinę.
- **Nieotwarte w całości:** Heo i in. 2026, Varaee 2026 oraz Fiore 2012. Springer i strona biblioteki nie oddały treści.
- **Nie znaleziono:** strony polskiego podręcznika z dosłownym wzorem `As = M/(0,9·d·fyd)`. Najbliżej jest Chodor (ζ od 0,85 do 0,9). Do sprawdzenia na papierze: Knauff, „Obliczanie konstrukcji żelbetowych według Eurokodu 2".
- **Czas** zmierzyłem w Node 24 na jednym komputerze, tylko dla zginania: 479 ns i 6 ns na przypadek.

## 13. Pliki pomocnicze

Skrypty pilotażu są w `.tmp/07-algorytm/skrypty/`, wyniki w `.tmp/07-algorytm/wyniki/`. Ten katalog jest pomijany przez git.

- `pilot.py`: losowanie belek, wzory dokładne i linie bazowe
- `kontrola.py`: sprawdzenie drugą metodą
- `krzywa.py`: krzywa uczenia i przeciek danych
- `kalibracja.py`, `dodatek.py`: współczynnik k, wzory z limitem, przykładowy rekord
- `czas.mjs`: pomiar czasu
- `sprawdz_raport.py`: kontrola bloków JSON i CSV w tym raporcie
