# 21. Jak dokładnie da się przewidzieć siłę, która zniszczy belkę

Stan na 30.12.2026. Miarka: [weryfikacja/laboratorium/miarka](../weryfikacja/laboratorium/miarka/miarka.ts).
Dane: [poprawki](dane/poprawki-badan.json), [powtórzone badania](dane/powtorzone-badania.json), [zbiór odłożony](dane/zbior-zapieczetowany.json).

`[otwarte]` znaczy, że źródło jest dostępne bez opłat i sam je otworzyłem. `[wtórne]` znaczy, że liczbę podaje ktoś inny niż jej autor. `[nieotwarte]` znaczy, że nie miałem dostępu.

## 1. Wynik w skrócie

> **Po pierwszej rundzie pracy nad modelem (30.12.2026).** Tabela niżej to stan sprzed zmian. Dziś: zginanie 8,6%, ścinanie bez strzemion 10,8%, ze strzemionami 9,9%, skręcanie pełne 12,1%, skrzynki 10,6%, M+V+T 15,4%. Zginanie spadło przez poprawki danych, a nie modelu. Test na nowych belkach: [rozdział 8](#8-test-końcowy). Cel 5% przy zginaniu nie jest realny na tych danych: [21a](21a-dane-zginania.md).

| Rodzaj zniszczenia | Belek | Błąd dziś | Granica: doskonały model | Cel | W 5% dziś | W 5% doskonały model |
|---|---:|---:|---:|---:|---:|---:|
| Zginanie | 130 | 9,4% | 2,6% (1,3 do 4,0) | 5,0% | 36% | 85% |
| Ścinanie bez strzemion | 839 | 11,5% | 6,1% (5,0 do 7,2) | 7,0% | 30% | 54% |
| Ścinanie ze strzemionami | 50 | 10,4% | 5,9% (4,6 do 7,6) | 6,8% | 32% | 51% |
| Skręcanie, przekroje pełne | 157 | 14,5% | 5,6% (0,1 do 13,2) | 6,5% | 31% | 67% |
| Skręcanie, skrzynki | 44 | 12,4% | nieznana, przyjęta 5,6% | 6,5% | 36% | |
| Skręcanie ze ścinaniem i zginaniem | 19 | 21,8% | nieznana, przyjęta 5,6% | 6,5% | 0% | |

Błąd to średnia różnica między siłą przewidzianą a zmierzoną, bez znaku. W nawiasach są przedziały 95%.

1. **Żadna norma nie podaje dopuszczalnego błędu przewidywania.** Norma dolicza zapas na niedokładność wzorów.
2. **Dwie takie same belki niszczą się przy różnych siłach.** Dlatego 5% średniego błędu jest realne przy zginaniu, a przy ścinaniu nie osiągnąłby go nawet model, który zna prawdę.
3. **Przy ścinaniu bez strzemion cel 7% może być nieosiągalny.** Powód jest w rozdziale 6.
4. **To co innego niż liczenie według normy.** Miarka ocenia tylko przewidywanie siły niszczącej.

## 2. Co mówią normy i literatura

**Normy**

- EN 1990, załącznik D, każe porównać model z badaniami, policzyć poprawkę średniej i rozrzut, a potem z rozrzutu wyznaczyć zapas (D8.2). Przyczyny systematycznych odchyleń trzeba zbadać (D8.2.2.2). Granicy błędu nie ma. `[otwarte]` [kopia BS EN 1990](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1990.2002.pdf)
- EN 1990, załącznik C, traktuje niepewność modelu nośności jako jeden ze składników współczynnika materiałowego (rys. C3). `[otwarte]` jak wyżej
- EN 1992-1-1:2004: przeszukałem cały tekst pod kątem dokładności, niepewności i tolerancji. Wymagania co do błędu przewidywania nośności nie znalazłem. `[otwarte]` [kopia BS EN 1992-1-1](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf)
- EN 1992-1-1:2023, załącznik A: przy ścinaniu bez strzemion współczynnik ustalono dla rozrzutu modelu 10,7% i średniej 1,10. Sam załącznik zna więc rozrzut większy niż 5%. `[wtórne, otwarte]` [CivilEng 7(1), tablica 3](https://doi.org/10.3390/civileng7010008). Samej normy nie otwierałem.
- fib Model Code 2010 i 2020: `[nieotwarte]`. Nic z nich nie cytuję.

**Rozrzut znanych modeli.** Średnia to stosunek siły zmierzonej do obliczonej, V to współczynnik zmienności. Średni błąd bez przesunięcia to około 0,8 V.

| Zniszczenie | Model | Średnia | V | Źródło |
|---|---|---:|---:|---|
| Zginanie | EN 1992-1-1, 109 badań | 1,08 | 9,3% | [Sýkora i in. 2012, tab. 1](https://www.engmech.cz/improc/2012/200_Sykora_M-FT.pdf) `[wtórne, otwarte]` |
| Zginanie | zalecenie JCSS | 1,2 | 15% | [JCSS, część 3, tab. 3.9.1](https://www.jcss-lc.org/publications/jcsspmc/part_iii.pdf) `[otwarte]` |
| Ścinanie | zalecenie JCSS | 1,4 | 25% | jak wyżej `[otwarte]` |
| Ścinanie bez strzemion | EN 1992-1-1 | 0,94 do 1,02 | 13 do 22% | Sýkora, tab. 1 `[wtórne, otwarte]` |
| Ścinanie bez strzemion | metoda elementów skończonych, MCFT i DSFM | 1,00 i 1,07 | 20,3 i 16,9% | [MCFT: Then and Now](https://vectoranalysisgroup.com/journal_publications/jp113.pdf) `[otwarte]`, stosunek odwrotny |
| Ścinanie ze strzemionami | EN 1992-1-1 | 1,64 do 1,83 | 32 do 40% | Sýkora, tab. 1 `[wtórne, otwarte]` |
| Ścinanie płyt próbnych | MCFT i jej wersja uproszczona | 1,01 i 1,11 | 12,2 i 13,0% | [Bentz, Vecchio, Collins 2006](http://www.vectoranalysisgroup.com/journal_publications/jp58.pdf) `[otwarte]` |
| Skręcanie, wszystkie | najlepszy ze wzorów porównanych przez autorów | 1,01 | 13% | [Bernardo i in. 2022, tab. 2](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9181826/) `[otwarte]` |
| Skręcanie, pełne i skrzynki | jak wyżej | 1,01 | 14 i 9% | jak wyżej |

- O modelach, które przy belkach bez strzemion mają V od 17 do 20%, autorzy MCFT piszą, że to dobre wyniki.
- W konkursie w Toronto 66 zespołów przewidywało siłę dla jednej wysokiej belki. Podały od 250 do 3773 kN, a zmierzono 685 kN. `[otwarte]` [Červenka i in.](https://www.cervenkaconsulting.com/assets/files/papers/ic-framcos_9-cervenka_5_torontobeam.pdf)
- **Nie znalazłem modelu ścinania ani skręcania, który na szerokim zbiorze belek miałby średni błąd około 5%.**

## 3. Rozrzut samych badań

Takie same belki to belki z jednego źródła, których wymiary, stal i ustawienie sił różnią się najwyżej o 0,5%, a beton o 3%. Siłę sprowadziłem do jednego betonu. Przedziały są z losowania całych serii.

| Zniszczenie | Grup | Belek | Rozrzut badania | W 5% | W 10% | W 20% |
|---|---:|---:|---:|---:|---:|---:|
| Zginanie | 13 | 27 | 3,9% (1,7 do 5,5) | 85% | 96% | 100% |
| Ścinanie bez strzemion | 110 | 231 | 8,5% (6,6 do 10,4) | 54% | 82% | 98% |
| Ścinanie ze strzemionami | 31 | 74 | 7,8% (5,6 do 10,1) | 51% | 84% | 99% |
| Skręcanie, przekroje pełne | 4 | 9 | 9,2% (0,1 do 14,3) | 67% | 78% | 100% |

Trzy ostatnie kolumny mówią, jak często trafiałby doskonały model.

- **Beton prawie nic nie zmienia.** Gdy wytrzymałość z próbek myli się o 5% (moje założenie), błąd doskonałego modelu rośnie o najwyżej 0,1 punktu. Przy ścinaniu siła zależy od betonu w potędze 1/3.
- **Ścinanie ze strzemionami:** w starych danych jest tylko jedna taka para. 30 grup pochodzi z nowego źródła i dotyczy belek krótszych (małe a/d).
- **Skręcanie:** cztery grupy to za mało. Sprawdziłem granicę inną drogą: gdy każde laboratorium dostaje własny giętki wzór, zostaje 7,1% rozrzutu, czyli około 5,7% błędu. Obie drogi dają to samo.
- **Skrzynek i układu M+V+T nikt w tych danych nie powtórzył.** Granica jest pożyczona od przekrojów pełnych.
- **Granica jest raczej za niska.** Mówi o powtórzeniach w jednym laboratorium. Różnic między laboratoriami, na przykład w podparciu, nie obejmuje.

## 4. Jakość danych

**Poprawki.** Obie wynikają ze źródła i mają osobne commity. `badania.json` zostaje bez zmian, miarka nakłada je przy wczytaniu.

1. **56 belek zginanych ze zbioru Matthewsa.** Instrukcja zbioru mówi, że rozstaw strzemion dotyczy strefy zginania. Model brał go za rozstaw przy podporze i kończył próbę ścinaniem, którego nie było. Teraz porównujemy samo zginanie. Błąd grupy spadł z 10,1% do 9,4%.
2. **Belka D4 Hsu** wraca do porównania. Drugie źródło potwierdza jej zbrojenie.

**Sprawdzone, bez poprawki**

- **Skrzynki:** 29 z 30 belek z [drugiej otwartej tablicy](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6650917/) jest w naszych danych i zgadza się z nimi, poza jedną siłą: B065b ma 278 albo 265 kNm. Nie wiem, która liczba jest dobra.
- **Kostka i walec:** przelicznik 0,8 dotyczy 23 belek zginanych w porównaniu. Beton o 15% słabszy lub mocniejszy zmienia błąd zginania o mniej niż 1 punkt.
- **Stal na zerwanie:** brakuje jej dla 71 ze 130 belek zginanych. Model przyjmuje wtedy stal B500SP.
- **Ciężar własny:** dla 790 belek bez strzemion źródło nie podaje wysokości przekroju ani tego, czy ciężar jest w sile. Przy d ponad 1 m to od 3 do 47% siły, zwykle 10 do 20% (szacunek dla h = 1,1 d).
- **Zginanie zamiast ścinania:** 59 belek bez strzemion zniszczyło się przy ponad 95% nośności na zginanie. Mogły się zgiąć.
- **Belki Bindy 2026:** 14% belek zginanych i 24% błędu tej grupy. Belka z mocniejszym betonem uniosła tam 17,7 kN, a jej bliźniaczka ze słabszym 21,7 kN. Wygląda to na rozrzut badania, ale źródło nic o tym nie mówi, więc belki zostają.

## 5. Zbiór odłożony

287 belek, których nie ma w starych danych. Plik leży poza repozytorium. Błędu modelu na nim **nie policzyłem**.
SHA-256: `b89a7a0c33e79f6d44b9efd619584775c830c88846cad336093a0655fa73e16d`

| Zniszczenie | Belek | Serii | Cel 40 | Zakres |
|---|---:|---:|---|---|
| Ścinanie bez strzemion | 180 | 36 | jest | a/d od 1 do 2,5 |
| Ścinanie ze strzemionami | 98 | 17 | jest | a/d od 1 do 2,5 |
| Skręcanie, przekroje pełne | 9 | 1 | **nie ma** | b × h = 100 × 200 mm |
| Zginanie, skrzynki, M+V+T | 0 | 0 | **nie ma** | |

- Źródła mają licencję CC BY 4.0: [Zenodo 25176002](https://doi.org/10.5281/zenodo.25176002) (`data2.xlsx`), [PMC8269491](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8269491/), [CivilEng 4(1)](https://doi.org/10.3390/civileng4010004).
- Odrzuciłem belki z powodów ustalonych przed jakimkolwiek przewidywaniem. Liczby są w pliku. Najwięcej: poziome zbrojenie środnika (275), możliwe zginanie (159), a/d poniżej 1 (115).
- 28 wierszy skręcania to dwa kierunki tych samych belek skręcanych cyklicznie, a nie osobne badania.
- Rozstawu strzemion źródło nie podaje, więc go przyjąłem. Liczy się tylko pole na długość.
- **Zbiór sprawdza belki krótsze niż te, na których pracujemy.** Stare dane bez strzemion zaczynają się od a/d = 2,5. Dlatego podzieliłem go z góry na połowy A i B, całymi seriami. Proponuję odsłonić A (82 belki bez strzemion i 16 ze strzemionami), a B zostawić na koniec.
- **Wykonawcy nie powinni otwierać `data2.xlsx`.** Plik jest publiczny, więc tej zasady pilnuje człowiek, nie program.

**Tam, gdzie nowych belek brakuje: walidacja zagnieżdżona.** Laboratoria są podzielone na 5 części. Dla każdej części stałe dobiera się na pozostałych czterech (`--bez 3`), a błąd liczy na niej (`--tylko 3`). Wynikiem jest średnia z pięciu części. Układ M+V+T ma tylko dwa laboratoria, więc tam nie wolno dobierać żadnych stałych.

**Nie udało się:** pliki Mendeley ([strzemiona](https://doi.org/10.17632/8px35mx8r6.1), [belki wysokie](https://doi.org/10.17632/x7mnj7hmfp.1)) serwer blokuje dla skryptów (403), a opis obu podaje CC BY 4.0. Można je pobrać ręcznie w przeglądarce.

## 6. Skąd bierze się dzisiejszy błąd

Zysk to szacunek z prób na dzisiejszych danych: o ile punktów spadłby średni błąd grupy, gdyby dany mechanizm przestał się mylić. Zysków nie wolno dodawać.

| Nr | Zniszczenie | Hipoteza | Dowód | Zysk do |
|---:|---|---|---|---:|
| 1 | M+V+T | Model zaniża każde działanie osobno, a potem dodaje ścinanie i skręcanie wprost | Samo M, T i V: 0,86, 0,81 i 0,73 zmierzonej siły. Razem 0,58 do 0,90. | 11 pkt |
| 2 | Skręcanie, skrzynki | Za duża nośność przy mocnych strzemionach (ρw·fyw ponad 1,6 MPa) | 5 belek | 2,1 pkt |
| 3 | Ścinanie ze strzemionami | Efekt skali: ze strzemionami model go nie ma | Belki o d ponad 850 mm: +15% | 1,3 pkt |
| 4 | Skręcanie, pełne | Mocny beton: pasma słabną szybciej, niż zakłada model | Od 60 MPa: +18%, 42 belki | 1,3 pkt |
| 5 | Zginanie | Fałszywe ścięcia: belka się zgięła, a model ją ścina | 11 belek: 8 Rashida i 3 Breslera | 1,2 pkt |
| 6 | Skręcanie, pełne | Beton na zewnątrz strzemion odpada | Ibrahim: otulina 30 mm +24 i +49%, 45 mm +87 i +115% | 1,0 pkt |
| 7 | Zginanie | Wzmocnienie stali: przy fu/fy ponad 1,3 model zaniża o 10% | 34 belki | 0,9 pkt |
| 8 | Skręcanie, pełne | Smukły przekrój (h/b od 2,5): model zaniża o 11% | 14 belek | 0,4 pkt |
| 9 | Ścinanie bez strzemion | Praca łukowa przy małym a/d i za duża siła przy dużym | a/d do 2,7: −8%, od 4: +3% | 0,2 pkt |
| 10 | Ścinanie bez strzemion | Efekt skali i mocny beton | Osobno prawie nic, choć od 60 MPa błąd to 15% | 0,2 pkt |

- **Hipotezy 6 miarka jeszcze nie potwierdza.** Odjęcie otuliny grubszej niż 0,075 b zmniejsza błąd o 1 punkt, ale werdykt to „bez różnicy”.
- **Zginanie:** po usunięciu fałszywych ścięć zostaje 8,2%. Do 5% trzeba jeszcze stali i belek słabo zbrojonych.
- **Trzy belki Breslera** ze strzemionami dają 15% błędu swojej grupy (model zaniża je o 27%). Takie same belki powtórzyli po 40 latach Vecchio i Shim i tam model myli się o 3%, więc warto zacząć od porównania danych obu serii.
- **Ścinanie bez strzemion jest najtrudniejsze.** Poprawka na wysokość, beton, zbrojenie, a/d i kruszywo naraz, dobrana bez ocenianych laboratoriów, daje 11,4% zamiast 11,5%. Nawet osobny wzór dla każdego laboratorium zostawia 10% rozrzutu, czyli około 8% błędu. Potrzebny jest inny mechanizm, a nie inne stałe. Realny wynik to moim zdaniem 9 do 10%.
- Dwa laboratoria, Rasmussen i Ibrahim, dają 34% błędu skręcania przekrojów pełnych.

## 7. Miarka

```
npx tsx weryfikacja/laboratorium/miarka/miarka.ts      # wszystko, ok. 4 s
npx tsx weryfikacja/laboratorium/miarka/czulosc.ts     # czy miarka odróżnia lepszy model od gorszego
```

Skrót: `92759799a882bc03200cc0516127956677581c98ab56be167487920308f8cf36` (od 30.12.2026 z poprawkami danych z [21a](21a-dane-zginania.md) i [21b](21b-dane-skrecania.md); pierwszy skrót to `991edfb1…`). Obejmuje kod, dane i punkt wyjścia. Po każdej ich zmianie miarka pisze, że wyniki się nie liczą, i kończy kodem 2. Silnika nie obejmuje.

**Dowody, że mierzy**

- Dwa uruchomienia dają identyczny wynik. Liczy 1239 z 1239 belek, bez błędów.
- 36 z 36 prób ze znaną odpowiedzią wypada dobrze: model zepsuty wychodzi gorzej, a poprawiony o jedną czwartą lepiej.
- Reaguje na prawdziwą zmianę w silniku. Stała 0,55 zamiast 0,66 we wzorze na ścinanie: błąd większy o 6,8 punktu. Bez wpływu wysokości i kruszywa: o 5,4 punktu. Przy pierwszej zmianie żadna inna grupa się nie pogorszyła, przy drugiej liczyłem tylko tę jedną.
- Pierwsza wersja pisała „lepiej” przy niezmienionym silniku, przez zaokrąglenia. Teraz zmiana poniżej 0,1 punktu się nie liczy.

**Zasady dla wykonawców**

1. Zmiana zostaje tylko wtedy, gdy miarka napisze „lepiej” przy swoim rodzaju i nie napisze „gorzej” przy innym.
2. Koniec: średni błąd na częściach niewidzianych najwyżej 5% albo najwyżej 1,15 raza błąd doskonałego modelu, i co najmniej 15 prób na rodzaj zniszczenia.
3. Zbiór odłożony liczy się raz, na końcu.
4. Miarka woła `nosnoscProby`, `krzywaMK`, `przygotujScinanie` i `prawoSkrecania`. Ich wywołania muszą zostać takie same.

## 8. Test końcowy

**Plan, zapisany przed otwarciem zbioru.** Praca nad modelem jest zakończona: przyjęto 5 zmian w ścinaniu i 2 w skręcaniu, w zginaniu żadnej.

1. Liczymy raz: 180 belek na ścinanie z połowy B (98 bez strzemion, 82 ze strzemionami) i 9 belek skręcanych. Program: [koncowy.ts](../weryfikacja/laboratorium/koncowy.ts).
2. Liczymy dwa modele: sprzed zmian (commit 99ee66f) i dzisiejszy. Miara to średni błąd bez znaku, przedział 95% z losowania całych laboratoriów.
3. **Sukces:** dzisiejszy model jest lepszy przy obu rodzajach ścinania, a cały przedział zmiany leży poniżej zera.
4. Belki skręcane to jedna seria, więc podajemy wynik bez werdyktu.
5. Wszystkie te belki są krótkie, a/d od 1 do 2,5. O długich belkach test nic nie mówi. Nowych belek zginanych nie ma.
6. Wynik zapisujemy, jaki by nie był. Po teście nie zmieniamy modelu pod te belki.

**Wynik, 30.12.2026, policzony raz:**

| Belki, których nikt nie użył | Belek | Laboratoriów | Przed | Po | Zmiana, przedział 95% | Werdykt |
|---|---:|---:|---:|---:|---|---|
| Krótkie bez strzemion | 98 | 14 | 50,9% | **19,0%** | −31,9 (−38,0 do −25,0) | lepiej |
| Krótkie ze strzemionami | 82 | 11 | 13,6% | 12,4% | −1,3 (−4,2 do +0,8) | bez różnicy |
| Skręcane, przekrój pełny | 9 | 1 | 12,2% | 10,6% | −1,7, jedna seria | bez werdyktu |

- **Warunek sukcesu spełniony w połowie.** Bez strzemion poprawa jest duża i pewna. Ze strzemionami jej nie udowodniliśmy.
- **Na belkach, które widzieliśmy przy pracy, wyniki były lepsze:** 14,9 i 9,8% zamiast 19,0 i 12,4%. Tyle kosztuje wybieranie wzorów na tych samych belkach i dlatego podajemy liczby z tego testu.
- **Krótkie belki ze strzemionami model teraz raczej przecenia:** przesunięcie wynosi +7,4%, a przed zmianą −2,7%. Obliczeń według normy to nie dotyczy.
- **O długich belkach test nic nie mówi.** Tam poprawa z 11,5 do 10,8% i z 10,4 do 9,9% pochodzi z belek, na których model wybierano.
- Zbiór jest już odsłonięty i leży w [zbior-odlozony.json](dane/zbior-odlozony.json), więc test da się powtórzyć. Do następnej rundy potrzebne są nowe belki.
