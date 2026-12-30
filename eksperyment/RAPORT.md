# Raport: czy model językowy napisze prosty wzór na nośność belki

Eksperyment zamknięty 30.12.2026. Pytanie, progi i polecenia zapisano przed pierwszą próbą w [PLAN.md](PLAN.md) i od tamtej pory się nie zmieniły.
Tabele i liczby w ramkach `tabela` wpisuje skrypt `publikuj.ts` z pliku [wyniki/ocena.json](wyniki/ocena.json), a test pilnuje, żeby się z nim zgadzały.

## Odpowiedź

Pytanie brzmiało: czy model, który widzi 240 policzonych belek, napisze prosty kod szacujący nośność na zginanie, ścinanie i skręcanie oraz rysę i ugięcie, o błędzie mniejszym niż wzory z książek?

<!-- tabela:odpowiedz -->

1. **Średnio tak, jeśli model widział dane.** W teście kod A ma mniejszy średni błąd niż wzór z książki w 5 z 5 wielkości, kod B w 4, a kod C, który danych nie widział, w 2.
2. **W najgorszych belkach nie.** Po niebezpiecznej stronie kod A nie jest lepszy od książki w żadnej wielkości, a w 4 z 5 jest gorszy. Nośność na skręcanie potrafi zawyżyć o 92%, na zginanie o 18%, a w niektórych belkach nie widzi rysy.
3. **Żaden kod nie spełnił kompletu wymagań zapisanych przed testem.** Kod A spełnił je w 1 z 5 wielkości, kod B w 1, kod C w 2.

<!-- koniec -->

„Wzór z książki” to dla każdej wielkości najlepszy z prostych wzorów, wybrany w planie, przed testem. Zapis 4 / 1 / 0 znaczy: w czterech wielkościach kod ma mniejszy błąd, w jednej taki sam, w żadnej większy.

<!-- tabela:wygrane -->

| Błąd mniejszy / taki sam / większy niż wzór z książki | Belki | A | B | C |
| --- | --- | ---: | ---: | ---: |
| średnio | w zakresie | 5 / 0 / 0 | 4 / 0 / 1 | 2 / 0 / 3 |
| średnio | poza zakresem | 4 / 1 / 0 | 4 / 0 / 1 | 3 / 0 / 2 |
| w 19 belkach na 20 | w zakresie | 5 / 0 / 0 | 4 / 0 / 1 | 2 / 0 / 3 |
| w 19 belkach na 20 | poza zakresem | 4 / 1 / 0 | 3 / 0 / 2 | 2 / 0 / 3 |
| w najgorszej belce | w zakresie | 0 / 1 / 4 | 0 / 1 / 4 | 3 / 1 / 1 |
| w najgorszej belce | poza zakresem | 0 / 3 / 2 | 0 / 2 / 3 | 3 / 1 / 1 |

<!-- koniec -->

## Jak to sprawdzono

1. Dokładny silnik Strzemienia policzył belki według PN-EN 1992-1-1 z polskim załącznikiem. To jest wzorzec. Mierzymy zgodność z normą, nie z prawdziwą belką.
2. Model `claude-opus-5-5` pisał kod w pustych sesjach, bez narzędzi, plików i sieci. Nie mógł niczego uruchomić.
3. Były trzy warianty, każdy po 5 niezależnych prób:
   - **A** dostał tabelę 240 belek z kolumnami x1 do x15 i y1 do y5, bez słowa o betonie,
   - **B** dostał tę samą tabelę z nazwami i krótkim opisem mechaniki,
   - **C** dostał sam opis, bez danych. Pokazuje, ile model zna z pamięci.
4. Próby A i B miały po trzy poprawki. Model widział tylko zbiorcze błędy na 200 innych belkach. Razem powstało 45 odpowiedzi i wszystkie są w `proby/`.
5. Z każdego wariantu wybrano kod o najmniejszej karze i zamrożono go. Dopiero ze skrótu tego pliku powstało ziarno losowania belek do testu, więc nikt nie mógł się pod nie dopasować.
6. Test odbył się raz, na 3300 belkach: 2000 w zakresie, 1000 większych i 300 takich, w których beton miażdży się, zanim stal popłynie.

## Wynik

W tabelach pogrubiony jest błąd mniejszy niż wzoru z książki. Wszystko w procentach.

### Średni błąd

<!-- tabela:srednia -->

| Wielkość | Belki | Wzór z książki | A | B | C |
| --- | --- | ---: | ---: | ---: | ---: |
| Zginanie | w zakresie | 1,55 | **1,41** | 3,41 | 2,07 |
| Zginanie | poza zakresem | 0,38 | 0,38 | 0,69 | 0,60 |
| Ścinanie | w zakresie | 3,20 | **0,05** | **0,05** | **1,47** |
| Ścinanie | poza zakresem | 1,16 | **0,00** | **0,00** | **0,61** |
| Skręcanie | w zakresie | 30,54 | **10,86** | **11,06** | 31,33 |
| Skręcanie | poza zakresem | 47,34 | **39,98** | **39,98** | **31,96** |
| Rysa | w zakresie | 21,90 | **2,33** | **6,55** | **6,64** |
| Rysa | poza zakresem | 29,17 | **2,79** | **9,18** | **8,17** |
| Ugięcie | w zakresie | 21,81 | **7,60** | **11,36** | 41,10 |
| Ugięcie | poza zakresem | 15,85 | **7,31** | **11,80** | 36,36 |

<!-- koniec -->

### Błąd, którego nie przekracza 19 z 20 belek

<!-- tabela:p95 -->

| Wielkość | Belki | Wzór z książki | A | B | C |
| --- | --- | ---: | ---: | ---: | ---: |
| Zginanie | w zakresie | 5,96 | **5,89** | 12,66 | 7,82 |
| Zginanie | poza zakresem | 1,63 | 1,63 | 2,77 | 2,28 |
| Ścinanie | w zakresie | 19,68 | **0,00** | **0,00** | **6,40** |
| Ścinanie | poza zakresem | 10,23 | **0,00** | **0,00** | **4,70** |
| Skręcanie | w zakresie | 65,78 | **48,39** | **48,39** | 98,19 |
| Skręcanie | poza zakresem | 78,09 | **76,00** | **76,00** | 88,67 |
| Rysa | w zakresie | 36,53 | **3,08** | **18,08** | **9,62** |
| Rysa | poza zakresem | 50,34 | **2,61** | 59,59 | **39,90** |
| Ugięcie | w zakresie | 57,56 | **28,70** | **42,90** | 115,47 |
| Ugięcie | poza zakresem | 35,59 | **19,25** | **34,85** | 91,97 |

<!-- koniec -->

### Najgorsza belka po niebezpiecznej stronie

Niebezpieczna jest nośność za duża albo rysa i ugięcie za małe. „Brak” znaczy, że żadna belka nie wychodzi na tę stronę o więcej niż 0,05%. Rysa 100 znaczy, że kod nie widzi rysy, która jest.

<!-- tabela:najgorsza -->

| Wielkość | Belki | Wzór z książki | A | B | C |
| --- | --- | ---: | ---: | ---: | ---: |
| Zginanie | w zakresie | 0,9 | 17,7 | 26,7 | **brak** |
| Zginanie | poza zakresem | 0,4 | 0,4 | 3,0 | **brak** |
| Ścinanie | w zakresie | brak | brak | brak | brak |
| Ścinanie | poza zakresem | brak | brak | brak | brak |
| Skręcanie | w zakresie | brak | 92,1 | 96,0 | 282,7 |
| Skręcanie | poza zakresem | brak | brak | brak | 189,3 |
| Rysa | w zakresie | 71,4 | 100,0 | 100,0 | **61,4** |
| Rysa | poza zakresem | 81,7 | 100,0 | 100,0 | **73,8** |
| Ugięcie | w zakresie | 35,1 | 41,3 | 42,1 | **brak** |
| Ugięcie | poza zakresem | 29,4 | 39,8 | 45,4 | **brak** |

<!-- koniec -->

Trzeba uważać na dwie rzeczy:

- **Wzór z książki na skręcanie nigdy nie jest niebezpieczny, bo prawie zawsze mocno zaniża.** Kod A jest średnio bliżej prawdy, ale czasem zawyża.
- **Wariant C wypada tu dobrze, bo zaniża.** Jego ugięcia są średnio za duże o tyle, że po niebezpiecznej stronie nie ma żadnej belki.

### Wymagania zapisane przed testem

<!-- tabela:progiLiczby -->

| Wielkość | Średni błąd | p95 | Średni błąd po k | Niebezpieczne o ponad 5%, po k | Najgorsza po k |
| --- | ---: | ---: | ---: | ---: | ---: |
| Zginanie | ≤ 3% | ≤ 8% | ≤ 5% | ≤ 0,5% | ≤ 10% |
| Ścinanie | ≤ 2% | ≤ 10% | ≤ 5% | ≤ 0,5% | ≤ 10% |
| Skręcanie | ≤ 8% | ≤ 20% | ≤ 15% | ≤ 0,5% | ≤ 10% |
| Rysa | ≤ 10% | ≤ 20% | ≤ 20% | ≤ 2% | ≤ 15% |
| Ugięcie | ≤ 10% | ≤ 25% | ≤ 20% | ≤ 2% | ≤ 15% |

<!-- koniec -->

Dwie pierwsze kolumny dotyczą wyniku kodu bez zmian, trzy ostatnie wyniku pomnożonego przez współczynnik bezpieczeństwa k. Które wielkości spełniły wszystkie wymagania swojego zbioru:

<!-- tabela:progi -->

| Zbiór | Belek | A spełnia | B spełnia | C spełnia |
| --- | ---: | --- | --- | --- |
| `testowy` | 2000 | ścinanie | ścinanie | zginanie, ścinanie |
| `poza_zakresem` | 1000 | zginanie, ścinanie, ugięcie | zginanie, ścinanie, ugięcie | zginanie, ścinanie |
| `trudny` | 300 | ścinanie, ugięcie | ścinanie, rysa, ugięcie | wszystko |

<!-- koniec -->

O wyniku rozstrzyga zbiór `testowy`. Zbiór `trudny` sprawdza tylko bezpieczeństwo, dlatego ostrożny wariant C spełnia tam wszystko, mimo dużych błędów.

Współczynnik k nie pomógł, bo najgorsze pomyłki nie są przesunięciem, które da się przemnożyć. Rysy oszacowanej na zero nie naprawi żaden mnożnik, a w pozostałych belkach k prawie podwaja rysę:

<!-- tabela:bezpieczna -->

| Wielkość | A: k | A: średni błąd | A: najgorsza | B: k | B: średni błąd | B: najgorsza | C: k | C: średni błąd | C: najgorsza |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zginanie | 0,994 | 1,9 | 16,9 | 0,963 | 6,6 | 22,0 | 1,000 | 2,1 | brak |
| Ścinanie | 1,000 | 0,1 | brak | 1,000 | 0,1 | brak | 1,000 | 1,5 | brak |
| Skręcanie | 0,983 | 12,3 | 88,8 | 0,904 | 19,0 | 77,3 | 0,331 | 59,6 | 26,8 |
| Rysa | 1,948 | 94,7 | 100,0 | 2,292 | 133,4 | 100,0 | 2,229 | 130,7 | 14,0 |
| Ugięcie | 1,131 | 20,1 | 33,6 | 1,130 | 24,4 | 34,6 | 1,000 | 41,1 | brak |

<!-- koniec -->

### Rozrzut prób

Liczba to kara na zbiorze sprawdzającym: średni błąd, po niebezpiecznej stronie liczony potrójnie. Pogrubiony jest kod wybrany do testu.

<!-- tabela:proby -->

| Próba | Pierwszy kod | Poprawka 1 | Poprawka 2 | Poprawka 3 |
| --- | ---: | ---: | ---: | ---: |
| A-1 | 8,9 | 7,6 | 7,8 | nie działa |
| A-2 | nie działa | nie działa | nie działa | nie działa |
| A-3 | nie działa | 7,9 | 6,8 | 6,8 |
| A-4 | nie działa | nie działa | 6,3 | **4,8** |
| A-5 | 9,6 | 8,2 | nie działa | 8,2 |
| B-1 | 10,2 | nie działa | **7,6** | 7,6 |
| B-2 | 9,0 | 9,0 | 9,0 | 9,2 |
| B-3 | nie działa | nie działa | nie działa | nie działa |
| B-4 | 10,6 | 10,6 | 10,6 | 10,6 |
| B-5 | nie działa | nie działa | 8,5 | 8,5 |
| C-1 | **28,2** |  |  |  |
| C-2 | 28,7 |  |  |  |
| C-3 | 31,9 |  |  |  |
| C-4 | 39,0 |  |  |  |
| C-5 | 40,2 |  |  |  |

<!-- koniec -->

„Nie działa” znaczy, że kod przekroczył limit działań albo stałych, a raz, że w odpowiedzi nie było kodu. Dwie próby, A-2 i B-3, nie dały działającego kodu ani razu. Kto uruchomi model tylko raz, może więc nie dostać nic.

### Czas

<!-- tabela:czas -->

| Co | Na belkę |
| --- | ---: |
| kod A, pięć wielkości | 36 ns |
| kod B, pięć wielkości | 26 ns |
| kod C, pięć wielkości | 25 ns |
| silnik, trzy nośności przekroju | 1,2 µs |
| silnik, cała belka | 1,3 ms |

<!-- koniec -->

Kod jest dużo szybszy, ale dokładne nośności i tak liczą się w ułamku milisekundy. Zysk widać dopiero przy milionach wariantów.

## Gdzie kod A myli się najbardziej

<!-- tabela:belki -->

| Belka | Wielkość | Przekrój, beton | Silnik | Kod A | Błąd | Strona | Dlaczego |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| T-001925 | Zginanie | 300×400, C20/25, dołem 4φ28, górą 4φ12 | 194,8 kNm | 229,2 | +18% | niebezpieczna | Prętów jest tak dużo, że beton miażdży się, zanim stal popłynie. Kod zawsze zakłada, że stal płynie. |
| T-000890 | Skręcanie | 200×350, C20/25, dołem 4φ14, górą 3φ16 | 20,3 kNm | 39,0 | +92% | niebezpieczna | O nośności decyduje zmiażdżenie betonu (20,3 kNm). Kod tego warunku nie ma i bierze strzemiona z prętami. |
| T-000112 | Rysa | 250×450, C30/37, dołem 2φ12, górą 3φ10 | 0,42 mm | 0,00 | −100% | niebezpieczna | Moment 25,7 kNm jest tuż nad rysującym (25,3 kNm). Kod ma próg 26,1 kNm, więc uznaje belkę za całą i podaje rysę 0. |
| T-001112 | Ugięcie | 400×450, C30/37, dołem 3φ12, górą 4φ10 | 5,2 mm | 3,0 | −41% | niebezpieczna | Ten sam próg: moment 41,5 kNm, silnik rysuje belkę przy 40,5 kNm, a kod dopiero przy 41,8 kNm. Ugięcie liczy jak dla belki bez rys. |
| T-001448 | Ścinanie | 400×400, C25/30, dołem 3φ32, górą 4φ20 | 109,1 kN | 85,5 | −22% | bezpieczna | Rzadkie, cienkie strzemiona dają mniej niż sam beton (109 kN). Norma pozwala wziąć beton, kod o tym nie wie. |
| T-001877 | Skręcanie | 350×750, C50/60, dołem 3φ16, górą 2φ10 | 70,7 kNm | 17,3 | −75% | bezpieczna | Strzemiona i pręty dają 17 kNm, a niezarysowany beton 71 kNm. Kod nie zna nośności samego betonu. |
| T-001392 | Ugięcie | 300×350, C35/45, dołem 2φ12, górą 4φ20 | 0,4 mm | 3,2 | +661% | bezpieczna | Belka jest cała, a dużo stali u góry sprawia, że skurcz wygina ją w górę. Silnik to odejmuje, kod nie. |

<!-- koniec -->

Pierwsze cztery wiersze to najgorsze belki całego testu po niebezpiecznej stronie, pozostałe po bezpiecznej. Przyczyny sprawdzono w krokach obliczeń silnika. Są trzy:

1. **Brakujący sposób zniszczenia.** Kod nie zna zmiażdżenia betonu przy zginaniu i skręcaniu ani nośności samego betonu przy ścinaniu i skręcaniu.
2. **Próg zarysowania.** Tuż przy nim pół kiloniutonometra decyduje, czy rysa jest, czy jej nie ma, a ugięcie rośnie wtedy o ponad połowę.
3. **Skurcz w belce bez rys.** Kod go pomija.

Przed drugim i trzecim model sam ostrzegł na liście przypadków, w których wzór może być zły. Pierwszego nie nazwał.

## Czy model to odkrył, czy pamiętał

**Pamiętał.** Świadczą o tym cztery rzeczy:

- Wszystkie pięć prób wariantu A już w pierwszej odpowiedzi nazwało Eurokod 2, choć polecenie nie mówiło, czego dotyczą dane. Ukrycie nazw nie zadziałało.
- Po teście zapytaliśmy model w nowej sesji, co to były za dane. Rozpoznał belkę żelbetową swobodnie podpartą według Eurokodu 2 i poprawnie nazwał wszystkie 20 kolumn. Postać wzorów przypisał normie, a danym dopasowanie stałych. Całość: [po-tescie/odpowiedz.md](po-tescie/odpowiedz.md). Ta odpowiedź jest słabszym dowodem niż poprzedni punkt, bo zamrożony kod ma w komentarzach nazwy wielkości i numer punktu normy.
- W kodzie B zginanie ma współczynnik γ_C = 1,5, czyli wartość zalecaną w Eurokodzie, choć dane policzono z 1,4. Wariant C ma 1,5 we wszystkich nośnościach. Kąta ctgθ = 2,5 nie ma nigdzie.
- W żadnym z trzech kodów nie ma nowego wzoru na nośność. Tabela wszystkich wzorów: [WZORY.md](WZORY.md). Oznaczenia są wstępne i czekają na potwierdzenie autora pracy.

Dane mimo to pomogły. Wariant C, bez danych, ma w zakresie większy średni błąd niż A w każdej wielkości, najbardziej w skręcaniu i ugięciu. Model wziął postać wzorów z pamięci, a z tabeli odczytał współczynniki i to, jak silnik rozumie miejsca, które norma zostawia otwarte.

Eksperyment nie dowodzi więc, że model potrafi odkrywać prawa mechaniki. Pokazuje, że potrafi złożyć ze znanej normy i przykładów krótki kod o małym średnim błędzie, i że taki kod bez sprawdzenia bywa niebezpieczny.

## Ograniczenia

- Jeden model, jedno ustawienie wysiłku, jeden dzień. Inny model może wypaść inaczej.
- Belki prostokątne, swobodnie podparte, jedna warstwa prętów, stal 500 MPa, obciążenie równomierne. Dla innych belek błąd nie jest znany.
- Wzorcem jest silnik, a nie badania laboratoryjne.
- Około 10% belek ma za małą otulinę dla swoich prętów. Na badane wielkości to nie wpływa.
- Wzorzec liczy pełzanie proporcjonalne do naprężenia. Silnik uwzględnia dziś także szybsze pełzanie mocno ściśniętego betonu, więc na ekranie „Szybki algorytm” różnica ugięcia bywa większa niż w tym raporcie. Pozostałych wielkości to nie zmienia.
- Limit 120 działań i 25 stałych zmusił model do wyrzucenia części warunków. W odpowiedziach sam o tym pisze.

## Co poszło nie tak po drodze

- **Restart sesji przerwał pierwsze uruchomienie.** Przepadło osiem odpowiedzi, których nikt nie obejrzał, i te próby zaczęto od nowa. Opis commita `e8c4528` mówi o restarcie komputera, to pomyłka.
- **Ocena próby A-4 w rundzie 3 raz się nie udała**, bo ktoś równolegle zmieniał silnik. Policzono ją potem na czystej kopii. To jest kod, który wygrał w wariancie A.
- Z tego powodu oceny wszystkich 45 rund przeliczono drugi raz na czystej kopii. Wyszły identyczne.
- Pełne zapisy sesji (`rozmowa.json`) nie są w repozytorium, bo zawierają numery sesji i koszty. Treść odpowiedzi, nazwa modelu, data i ustawienia są w `odpowiedz.md` i `autor.json`.
- Po teście wydzielono z `uruchom-probe.ts` plik `sesja.ts`, żeby pytanie z kroku 7 poszło z tymi samymi argumentami. Skrypt porównuje je z zapisanymi przy zamrożonym kodzie.

## Zestaw przykładów i format wymiany

Zestaw to 3940 belek w `zbiory/`. Każdy zbiór jest w trzech wersjach: JSON z założeniami, CSV dla programów i CSV dla polskiego Excela (`.excel.csv`: średnik i przecinek dziesiętny). Obok leży `.meta.json` z założeniami i przebiegiem losowania.

| Zbiór | Belek | Do czego |
| --- | ---: | --- |
| `pokazowy` | 240 | widział je model w wariantach A i B |
| `sprawdzajacy` | 200 | zbiorcze błędy do poprawek |
| `kalibracyjny` | 200 | współczynniki k |
| `testowy` | 2000 | wynik główny |
| `poza_zakresem` | 1000 | większe przekroje |
| `trudny` | 300 | beton miażdży się, zanim stal popłynie |

Format nazywa się `strzemie-belka/1.0.0`: jeden płaski rekord na belkę, te same nazwy w JSON i CSV, jednostka na końcu nazwy.

- **Dane:** `b_mm`, `h_mm`, `l_eff_mm`, `beton`, `c_nom_mm`, pręty (`n_dol_szt`, `fi_dol_mm`, `n_gora_szt`, `fi_gora_mm`), strzemiona (`fi_strz_mm`, `n_ciec_strz`, `s_strz_mm`) i moment prawie stały `m_qp_knm`.
- **Wielkości pomocnicze:** `d_mm`, `d2_mm`, `as_dol_mm2`, `as_gora_mm2`, `asw_s_mm2_m`, `f_ck_mpa`, `f_yk_mpa`.
- **Wyniki:** `m_rd_knm`, `v_rd_kn`, `t_rd_knm`, `w_k_mm` (0 = belka bez rys), `f_mm`.
- **Dla człowieka, nie dla modelu:** `ctg_v`, `stal_plynie`, `zarysowana`, `ogranicza_v`.

Zmiana nazwy albo jednostki podnosi pierwszą liczbę wersji, nowe pole drugą. Pełny opis pól pilnowany przez program: `pakiety/zestaw/src/rekord.ts`.

## Jak powtórzyć

Potrzebny jest Node 24, a do modelu GBR także `uv`.

| Co | Polecenie |
| --- | --- |
| tabele, funkcje i dane ekranu z zapisanych wyników | `node eksperyment/publikuj.ts --sprawdz` |
| zamrożony kod na wszystkich belkach, błędy porównane z oceną | `npx vitest run pakiety/uproszczony` |
| cały test od nowa | skopiuj katalog `eksperyment`, usuń z kopii `wyniki/ocena.json`, a potem `STRZEMIE_EKSPERYMENT=<kopia> node eksperyment/test-koncowy.ts` |

Test od nowa uruchomiono 30.12.2026 na czystej kopii commita `098aecf`. Zbiory miały te same skróty, a wszystkie 258 wierszy oceny było identycznych. Różnią się tylko czasy.

Odpowiedzi modelu nie da się powtórzyć co do słowa. Zamrożony kod jest w `pakiety/uproszczony` jako zwykłe funkcje `obliczA`, `obliczB` i `obliczC`. Funkcja `szacuj` sprawdza też zakres i dla belki spoza niego mówi, że za wynik nie odpowiada.

Krok 8 planu, czyli próba na 60 i 120 belkach, to osobny eksperyment. Jego zamrożony plan jest w [60-120/PLAN.md](60-120/PLAN.md), a próby trwają od 30.12.2026.
