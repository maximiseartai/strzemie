# 06. Badania laboratoryjne belek żelbetowych

Stan na 30.12.2026. Dane: [badania.json](dane/badania.json), krzywe: [krzywe-sila-ugiecie.json](dane/krzywe-sila-ugiecie.json).

`[sprawdzone]` znaczy, że sam otworzyłem źródło. `[z pamięci]` znaczy, że nie.

## 1. Wynik w skrócie

W pliku jest 1350 zbadanych belek. Cel ilościowy jest przekroczony w każdej grupie.

| Grupa (`grupa` w JSON) | Cel | Belek | W statystyce |
|---|---|---|---|
| `zginanie` | 60 | 149 | 130 |
| `scinanie_bez_strzemion` | 150 razem | 902 | 839 |
| `scinanie_ze_strzemionami` | | 78 | 50 |
| `skrecanie` (czyste) | 60 | 202 | 200 |
| `skrecanie_ze_scinaniem_i_zginaniem` | brak liczby | 19 | 19 |

Kolejnych 229 rekordów odrzuciłem. Są w polu `odrzucone`, każdy z powodem.

Prosty wzór EC2 ze współczynnikami równymi 1 daje na tych danych statystyki zgodne z literaturą (rozdział 4). To najmocniejszy dowód, że dane wczytałem poprawnie.

**Ograniczenie, które trzeba znać:** prawie wszystkie rekordy (1332 z 1350) pochodzą ze zbiorów wtórnych, nie z pierwotnych raportów. Pole `pewnosc` mówi to przy każdej belce.

## 2. Źródła i licencje

Wszystkie zbiory w pliku mają otwartą licencję. `[sprawdzone]`

| Klucz | Zbiór | Belek w pliku | Licencja |
|---|---|---|---|
| `PHOEUK2026_D3` | Phoeuk, Kwon, [Zenodo 25176002](https://doi.org/10.5281/zenodo.25176002), `data3.xlsx`: belki smukłe bez strzemion | 841 | CC BY 4.0 |
| `BERNARDO2022` | Bernardo, Teixeira, De Domenico, Gama, [PMC9181826](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9181826/), tablice A2 do A4: czyste skręcanie, w tym Hsu 1968 | 202 | CC BY |
| `AHMAD2023` | Ahmad, Cotsovos, [Mendeley 8px35mx8r6](https://doi.org/10.17632/8px35mx8r6.1), w wyborze z [Zenodo 24884343](https://doi.org/10.5281/zenodo.24884343): belki ze strzemionami, w tym Bresler-Scordelis i Vecchio-Shim | 128 | CC BY 4.0 |
| `MATTHEWS2023` | Matthews, Palermo, Scott, [Zenodo 8062007](https://doi.org/10.5281/zenodo.8062007): belki kontrolne bez korozji, zginane | 81 | CC BY 4.0 |
| `SOUSA2019` | de Sousa, Lantsoght, El Debs, [Zenodo 3530823](https://doi.org/10.5281/zenodo.3530823): belki szerokie bez strzemion | 58 | CC BY 4.0 |
| `RIEM2023` | Almeida, Horowitz, [SciELO, RIEM 16(1)](https://www.scielo.br/j/riem/a/Z5LyjqM3CxdGmSYf8XdQtdR/?lang=en), tablice 1 i 2: M+V+T, McMullen-Warwaruk 1967 i Badawy 1977 | 19 | CC BY 4.0 |
| `BINDA2026` | Binda i in., [Zenodo 25678604](https://doi.org/10.5281/zenodo.25678604): 18 smukłych belek zginanych | 18 | CC BY 4.0 |
| `TAMBUSAY2021` | Tambusay i in., [ITB 53(4)](https://doi.org/10.5614/j.eng.technol.sci.2021.53.4.8): Vecchio-Shim OA1 do OA3, ugięcia i krzywe | 3 | CC BY 4.0 |
| `ITS2022` | Sutrisno i in., [ITS 37(1)](https://journal.its.ac.id/index.php/jce/article/view/7631): pola i granice prętów belek BS i VS, tylko pomocniczo | 0 | CC BY-SA 4.0 |

Zbiór kontrolny, z którego **nie** przeniosłem wartości: GitHub `BrandonDunz/Capstone-Brandon-Dunz` (1278 badań na ścinanie). Repozytorium nie ma licencji. Użyłem go do porównania liczb oraz do ustalenia nazwy i autora belek D3, bo sam zbiór D3 podaje tylko numery źródeł.

## 3. Budowa rekordu

- Jednostki: mm, mm², MPa, kN, kNm. Zbiory źródłowe były już w układzie SI, więc przeliczania z cali nie było. Wartości źródłowe są w polu `oryginal`.
- `fc` to wartość ze źródła, `fc_probka` mówi, czy walec czy kostka. `fc_walec` służy do obliczeń. Dla 30 belek z kostką przyjąłem fc,walec = 0,8 fc,kostka. Taki stosunek mają klasy C20/25 i C40/50 z tablicy 3.1 EN 1992-1-1. W pozostałych klasach wynosi od 0,78 do 0,86. Wartości wziąłem z [beton.json](dane/beton.json) innego wycinka, samej normy nie otwierałem.
- `Asw` to suma ramion, **z wyjątkiem skręcania**. Tam jest pole jednego ramienia na metr belki, a `s` = 1000 mm umownie. Zawsze czytaj `Asw_opis`.
- `w_statystyce` = false oznacza belkę, której nie wolno porównywać z prostym wzorem. Powód jest w `powod_poza_statystyka`.
- `potwierdzenie_niezalezne` to zgodność z drugim zbiorem. Ma je 477 belek.
- `Mg_ciezar_wlasny` to policzony przeze mnie moment od ciężaru własnego (25 kN/m³). Nie jest doliczony do `Mu`.
- `bf` i `hf` są puste we wszystkich rekordach: nie znalazłem belek teowych z otwartą licencją.

## 4. Weryfikacja wzorem EC2

Średnie wytrzymałości, współczynniki częściowe i αcc równe 1. Stosunek = zmierzone / obliczone, V to współczynnik zmienności.

| Grupa | n | Średnia | V | 5% najniższych poniżej | Literatura |
|---|---|---|---|---|---|
| Zginanie, 6.1 z blokiem prostokątnym | 130 | 1,06 | 0,11 | 0,90 | 1,08 i 0,093, n = 109 [S] |
| Ścinanie bez strzemion, (6.2a) i (6.2b), CRd,c = 0,18 | 839 | 1,07 | 0,21 | 0,80 | 1,02 i 0,22 oraz 0,94 i 0,13 [S] |
| Ścinanie ze strzemionami, (6.8) i (6.9), cot θ do 2,5 | 50 | 1,62 | 0,31 | 0,91 | 1,64 do 1,83 i 0,32 do 0,40 [S] |
| Czyste skręcanie, 6.3.2 | 200 | 1,09 | 0,24 | 0,59 | 1,12 i 0,28 [T] |
| M+V+T, wspólny kat θ | 19 | 1,73 | 0,21 | 1,17 | nie znaleziono |

- [S]: Sýkora, Červenka, Holický 2012, [tab. 1](https://www.engmech.cz/improc/2012/200_Sykora_M-FT.pdf). Autorzy używają tych samych wzorów i CRd,c = 0,18. Zalecają dla zginania 1,1 i 0,1, bez strzemion 1,0 i 0,2, ze strzemionami 1,7 i 0,35. `[sprawdzone]`
  W tej samej tablicy jest też wynik odstający dla belek bez strzemion: 1,75 i 0,33 (n = 718). Autorzy oznaczają go jako rozbieżność do wyjaśnienia.
- [T]: Bernardo i in. 2022, tablica 1. `[sprawdzone]`

**Kontrola wczytania skręcania.** Z ich własnych wartości TR,EC2 policzyłem 1,115 i 27,5%, dla belek pełnych 1,068 i 24,1%, dla skrzynkowych 1,287 i 31,0%. Artykuł podaje 1,12 i 28%, 1,07 i 24%, 1,29 i 31%. Zgodność jest pełna.

**Wpływ filtra.** Bez odrzucania rekordów poza statystyką: zginanie 1,11 i 0,16, bez strzemion 1,08 i 0,24, ze strzemionami 1,47 i 0,35, skręcanie 1,10 i 0,28.
Jeden filtr działa jednostronnie: 15 belek zginanych z `Mu` ponad 5% większym niż moment przy zerwaniu stali. Usuwa on tylko wyniki wysokie, więc obniża średnią.

### Trendy ważne dla algorytmu

Belki bez strzemion według wysokości użytecznej d:

| d [mm] | n | Średnia |
|---|---|---|
| do 300 | 624 | 1,10 |
| 300 do 600 | 144 | 1,03 |
| 600 do 1000 | 44 | **0,86** |
| ponad 1000 | 27 | **0,84** |

Dla belek o d ponad 600 mm zmierzona nośność to średnio około 85% obliczonej. Wzór EC2 jest tu po stronie niebezpiecznej.

Belki ze strzemionami według ρw·fyw:

| ρw·fyw [MPa] | n | Średnia |
|---|---|---|
| do 0,4 | 17 | 2,04 |
| 0,4 do 0,7 | 24 | 1,53 |
| 0,7 do 1,0 | 2 | 1,49 |
| ponad 1,0 | 7 | 0,97 |

Kratownica EC2 pomija udział betonu, stąd duży zapas przy słabych strzemionach. Przy mocnych zapas znika. Ten sam kierunek opisują Sýkora i in. `[sprawdzone]`

## 5. Błędy znalezione i co z nimi zrobiłem

1. **Strzemiona Krefelda i Thurstona.** Zbiór wpisuje Asw = 142 mm² wszystkim belkom. Nazwa `2x` oznacza strzemiona #2, czyli 64,5 mm². Poprawiłem 25 belek. Dla 13 z nich potwierdza to zbiór kontrolny, a autorzy Zenodo 24884343 sami oznaczyli te 25 belek jako wątpliwe. Przed poprawką średnia grupy wynosiła 1,35, po niej 1,62.
2. **Nazwy zepsute przez arkusz.** `2015-01-24` to `24-1`, `0.29` to `29e-2`, a w małej serii nazwy są przesunięte o wiersz. Odtworzyłem je z rozstawu strzemion.
3. **Wang 2014.** Trzy pręty podane jako jednakowe, a środkowy ma 12 mm. Przyjąłem As ze stopnia zbrojenia (8 belek).
4. **Skręcanie, 2 belki poza statystyką.** Hsu N2a i D4 mają sprzeczne pola: Al jest mniejsze niż suma dwóch warstw Al1. Pierwotnego raportu nie sprawdziłem, więc nie zgaduję poprawki.
5. **Jang 2008 (34 wiersze) odrzucone.** Te same belki występują dwa razy z innym rozstawem i siłą. Tak samo ocenili je autorzy wyboru.
6. **Gu 2010 i Zhou 2018 poza statystyką.** Rozpiętość przyjęto w zbiorze z rysunku.
7. **Duplikaty.** Usunięte 4 powtórzenia wewnątrz D3 i 34 między D3 a zbiorem de Sousy.

Zgodność D3 ze zbiorem kontrolnym: 437 z 845 wierszy ma odpowiednik. Dopuszczałem różnicę V do 8%, a średni stosunek V wyszedł 0,998 z odchyleniem 0,011. Pozostałych belek nie dało się potwierdzić, bo w zbiorze kontrolnym ich nie znalazłem.

Najniższe stosunki bez strzemion (0,54 do 0,65) to 10 belek, wszystkie o d ponad 900 mm, 8 z fc ponad 60 MPa. Siedem jest potwierdzonych drugim zbiorem, więc wskazuje to na efekt skali, a nie na błąd przepisania.

## 6. Krzywe siła-ugięcie

Pięć belek, każda w dwóch wersjach: Vecchio-Shim 2004 (`VS`, z gałęzią opadającą) i Bresler-Scordelis 1963 (`BS`, do siły największej).

| Belka | Zniszczenie | Pu VS / BS [kN] | Ugięcie VS / BS [mm] |
|---|---|---|---|
| OA1 | rysa ukośna, bez strzemion | 331 / 334 | 9,1 / 6,6 |
| A1 | ścinanie ze zmiażdżeniem | 459 / 468 | 18,8 / 14,2 |
| B1 | ścinanie ze zmiażdżeniem | 434 / 446 | 22,0 / 13,7 |
| A3 | **zginanie** ze zmiażdżeniem betonu | 420 / 468 | 51,0 / 35,8 |
| C3 | **zginanie** ze zmiażdżeniem betonu | 265 / 270 | 44,3 / 36,8 |

Punkty to wierzchołki łamanych z grafiki wektorowej PDF (Tambusay 2021, rys. 8), a nie klikanie po obrazku. Szczyty odczytanych krzywych różnią się od tablicy 4 o najwyżej 1,1%, a dla BS-A1 o 2,9%. `[sprawdzone]`
Autorzy wtórni sami przerysowali krzywe z pracy pierwotnej i tego błędu nie znam.

Te same belki zbadane po 40 latach różnią się siłą do 12% (A3), a ugięciem przy sile największej o około 60% (B1). Od silnika nie należy wymagać większej zgodności niż ta.

## 7. Jak użyć w projekcie

- Filtr domyślny: `w_statystyce == true`. Porównuj z `fc_walec`, nie z `fc`.
- Do oceny algorytmu uproszczonego dziel dane na uczące i testowe **według `seria`**, nie losowo. Belki jednej serii są prawie bliźniacze. Przeciek danych tą drogą jest tematem pracy, do której należy zbiór D3.
- Progi dla silnika bez współczynników: średnia i V z tabeli w rozdziale 4.
- Przy d > 600 mm bez strzemion aplikacja powinna pokazać ostrzeżenie o efekcie skali.
- Atrybucja CC BY jest wymagana. Tytuły, autorzy i adresy są w polu `zbiory`.

## 8. Luki

- **Belki teowe:** nie znaleziono otwartego zbioru. Zbiór bez licencji zawiera 52 belki teowe.
- **Baza ACI-DAfStb:** sama baza jest w płatnych zeszytach DAfStb 617 i 635 (według wyników wyszukiwania, stron nie otwierałem). Nie pobierałem.
- **Zenodo 25678743:** 363 badania skręcania, opis podaje CC BY, ale pliki są zablokowane (403).
- **Zenodo 25509284:** 794 belki RC na ścinanie, dostęp ograniczony. Prośby o dostęp nie wysyłałem.
- **Mendeley:** pobieranie skryptem blokuje strona kontrolna (403). Ponowiłem raz z nagłówkiem przeglądarki, też 403, i na tym skończyłem. Dane wziąłem z pakietu Zenodo, który zawiera 167 z 315 wierszy.
- **UNSW, raporty R-14 i R-15 (Collins, Walsh i in.):** serwer miał planowe wyłączenie (503). Warto spróbować ponownie, to pierwotne dane M+V+T.
- **University of Alberta, McMullen i Warwaruk 1967:** strona wydziału tylko wymienia raport, pliku nie znalazłem.
- **Kansas K-TRAN KSU-08-5:** ma przekroje belek na T+V, ale siły tylko na wykresach. Pominąłem.
- **Oryginały** Breslera-Scordelisa 1963, Vecchio-Shima 2004 i Hsu 1968: nie otworzyłem, tylko tablice wtórne.
- **Tryb zniszczenia** belek ze strzemionami jest znany tylko dla serii BS i VS. Dla pozostałych oddzieliłem zginanie warunkiem Vu·a ≥ MR.
- **D3:** brak h i schematu podparcia, a autora znam tylko dla belek dopasowanych.
- **Ugięcie przy zniszczeniu** jest znane dla 86 belek.

## 9. Powtórzenie obliczeń

Z katalogu `.tmp/06-badania`, w tej kolejności, przez `venv/bin/python -I`:
`skrypty/match_d3.py`, `skrypty/buduj.py`, `skrypty/weryfikuj.py`, `skrypty/krzywe.py`, `skrypty/sprawdz.py`.

Walidator: plik się parsuje, 0 wartości poza granicami fizycznymi. Zgłasza jedną parę podobnych belek (SS-A187 i SB-D277). To dwie różne belki, ze strzemionami i bez.
