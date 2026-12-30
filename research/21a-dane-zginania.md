# 21a. Czy błąd zginania bierze się z danych

Stan na 30.12.2026. Uzupełnia [rozdział 21](21-dokladnosc-przewidywania.md). Poprawki: [poprawki-badan.json](dane/poprawki-badan.json).

Kolejność pracy: najpierw zapisałem ustalenia ze źródeł, potem pierwszy raz policzyłem ich wpływ na błąd.

## 1. Wynik

1. **Dane przepisane ze zbiorów wtórnych nie tłumaczą błędu 9,4%.** Poprawki z prac pierwotnych zmieniają go z 9,43% na 9,40%.
2. **Jedna rzecz daje wyraźny zysk: strzemiona Rashida.** Podany rozstaw dotyczy strefy między siłami. Razem z mniejszą wysokością d jego belek błąd spada do 8,64%.
3. **5% na tych belkach nie jest realne.** Gdyby każde laboratorium dostało własną stałą, zostałoby 4,4%, a w laboratoriach z co najmniej dwiema belkami 5,0%. Żaden model tych stałych nie zna.

| Wariant | Belek | Błąd | Przesunięcie | W 5% | W 10% |
|---|---:|---:|---:|---:|---:|
| Przed | 130 | 9,43% | −6,4% | 36% | 56% |
| Poprawki z prac pierwotnych i danych autorów | 130 | 9,40% | −6,3% | 37% | 56% |
| Wszystkie poprawki, także z przedruku | 130 | 8,64% | −5,5% | 36% | 61% |
| Wszystkie poprawki, bez stali nominalnej i zaprawy (7 belek) | 123 | 8,22% | −4,9% | 38% | 63% |
| Wszystkie poprawki, bez tych 7 i bez Bindy | 105 | 7,25% | −4,3% | 42% | 70% |

Poprawki nie są pewną zmianą według miarki: pisze „bez różnicy”, bo zysk siedzi w jednym laboratorium. Dla wszystkich poprawek wychodzi −0,79 punktu, przedział od −2,26 do 0,07.

## 2. Co sprawdziłem

| Dostęp do źródła | Serii | Belek | Błąd przed | Błąd po |
|---|---:|---:|---:|---:|
| Praca pierwotna albo dane autorów | 8 | 33 | 12,2% | 12,1% |
| Przedruk albo zestawienie robione z pracy | 3 | 31 | 8,3% | 5,1% |
| Niesprawdzone | 27 | 66 | 8,5% | 8,5% |

- Z 11 serii 4 miały mały błąd: Dong 3,3%, Vecchio 5,8%, Ashour 2,6%, Rodriguez 3,1%. To 36%. Wśród ośmiu otwartych u źródła są to dwie.
- W drugim wierszu potwierdziłem 26 z 31 belek. Tablica z Delft nie ma belki B211 Rashida, a raport nordycki opisuje tylko 2 z 6 belek Rodrigueza.
- **Belki o potwierdzonych danych wypadają gorzej niż reszta.** Gdyby winne było przepisywanie, byłoby odwrotnie.

## 3. Poprawki

| Seria | Było | Jest | Dowód | Błąd serii |
|---|---|---|---|---|
| Rashid, 16 belek | rozstaw strzemion wzięty za rozstaw przy podporze | porównujemy samo zginanie | rysunek z pracy, przedruk: [de Putter 2020](https://repository.tudelft.nl/file/File_34b1139a-25f5-4620-85ec-84898b4272a7), rys. 4.3 | 13,6 → 7,3% razem z d |
| Rashid, 10 belek | d = 357,5 mm | 322 do 350,8 mm | tamże, tab. 4.1, s. 41 i 42 | sama zwiększa błąd |
| Oyado C1 | fy 345, fu 490 | 366 i 433 | [Oyado i in. 2006](https://www.jstage.jst.go.jp/article/jsceje/62/3/62_3_542/_pdf), tab. 5, s. 544 | 18,9 → 20,9% razem z polem |
| Oyado, 2 belki | As 265,5 mm² | 253,4 | tamże, rys. 1: 2 × D13, pole według JIS | |
| Dong, 4 belki | As 603 mm² | 595,8 | [Dong i in. 2011](https://doi.org/10.3151/jact.9.261), rys. 1: 3 × D16 | 3,3 → 4,3% |
| Njeem BF0 | As 190 mm² | 200 | [Njeem i in. 2019](https://legacy.csce.ca/elf/apps/CONFERENCEVIEWER/conferences/2019/pdfs/PaperPDFVersion_102_0301111148.pdf), tab. 1: 2-10M | 16,2 → 12,7% |
| Dang A2T | L 2860, a 1430 mm | 2800 i 1400 | [Dang 2013](https://theses.fr/2013ISAT0039), s. 136 | 9,9 → 7,9% |
| Vecchio, 3 belki | brak fu | 692 do 695 | [Vecchio i Shim 2004](http://www.vectoranalysisgroup.com/journal_publications/jp49.pdf), tab. 4, s. 463 | 5,8 → 4,7% |
| Bresler, 3 belki | brak fu | 933 | tamże, tab. 2, s. 462 | bez zmian |
| Binda, 18 belek | brak fu | 612 | [dane autorów](https://doi.org/10.5281/zenodo.25678604), „Materials Sections” | 14,1 → 13,9% |

- **Trzy poprawki zwiększają błąd.** Zostają, bo wynikają ze źródła.
- **Dwie poprawki Rashida trzeba włączać razem.** Sam rozstaw daje 8,41% i zaniża błąd.
- **Rashida nie otworzyłem.** Praca jest płatna. Na jej przedrukowanym rysunku strzemiona są co około 140 mm w strefie ścinania i co około 200 mm między siłami. Rysunek jest jeden dla wszystkich belek i nie ma na nim wymiaru rozstawu.

### Trzy belki Breslera: dane są dobre

Zbrojenie obu serii jest takie samo (Vecchio i Shim, tab. 5 i 6, s. 464), a wszystkie sześć belek zniszczyło zmiażdżenie betonu przy zginaniu.

| Belka | Strzemiona, % (Bresler / Vecchio) | fy strzemion, MPa | fy prętów, MPa | Siła, kN |
|---|---|---|---|---|
| A3 | 0,100 / 0,100 | 325 / 600 | 555 / 438 | 467 / 420 |
| B3 | 0,148 / 0,147 | 325 / 600 | 555 / 439 | 356 / 342 |
| C3 | 0,202 / 0,201 | 325 / 600 | 555 / 440 | 269 / 265 |

Model ścina belki Breslera, bo ich strzemiona są z prawie dwa razy słabszej stali, a pręty podłużne z mocniejszej. **To błąd modelu ścinania, a nie danych.**

### Sprawdzone i zgodne

- **Shen B:** wymiary, siły, beton z kostki. Granicy plastyczności praca nie podaje.
- **Ashour:** beton, a, zbrojenie i siły zgodne z tablicą z Delft. Podane tam d = 198 mm przeczy podanemu stopniowi zbrojenia, z którego wychodzi nasze 215 mm.
- **Rodriguez 111 i 112:** stal zgodna. [Raport nordycki nr 39](https://nordicconcrete.net/wp-content/uploads/2016/06/NCR-nr.-39.pdf), tab. 1, s. 24, nazywa 50 MPa wytrzymałością walca, a u nas to kostka. Oba źródła są wtórne, więc bez zmiany.
- **Siła i ciężar:** u Njeema siłomierz leżał pod siłownikiem, nad belką rozdzielającą. Pozostałe prace nie mówią, czy jej ciężar jest w sile.
- **Płytki pod siłą:** szerokość podają tylko Vecchio i Shim (rys. 2 i 5): 305 mm u Breslera i 150 mm w Toronto. Model liczy siłę w punkcie. Przy płycie 305 mm moment na jej krawędzi jest o 5% mniejszy niż w środku.

## 4. Propozycje wyłączenia

Decyduje koordynator. W grupie nie ma belek skorodowanych, wzmacnianych, obciążanych cyklicznie ani z kruszywem z odzysku.

| Belki | Dowód | Propozycja |
|---|---|---|
| Swamy DR20, DR30 | [streszczenie ACI](https://www.concrete.org/publications/internationalconcreteabstractsportal.aspx?m=details&ID=10525): „specified minimum yield strengths of 460 and 617 N/mm2” | wyłączyć: stal nominalna, a porównujemy ze zmierzoną |
| Oyado S-0N | zmierzona stal dotyczy tylko serii C, dla S-0N praca podaje gatunek SD345 | wyłączyć z tego samego powodu |
| Hansapinyo, 4 belki | uwaga w zbiorze Matthewsa: „No coarse aggregate used” | wyłączyć: to zaprawa, a nie beton. Pracy nie otworzyłem |
| Binda, 18 belek | patrz niżej | zostawić, ale podawać wynik z nimi i bez nich |

**Binda.** Ten sam przekrój osiągał od 0,88 do 1,30 momentu, przy którym płynie stal, choć fu/fy wynosi 1,22, a rozrzut fy 2,4%. Cztery belki nie doszły nawet do płynięcia (B18-H-30, B20-L-30, B20-M-30, B20-M-35). Zbiór mówi, że wykresów siły i ugięcia nie zawiera, i nie opisuje zniszczenia. To powód do ostrożności, ale nie dowód błędu.

**Belki z Tuluzy** mają w zbiorze oznaczenie długotrwałego obciążenia. Rozprawa Danga (s. 103) mówi, że belki kontrolne leżały w laboratorium, więc to zwykłe zginanie.

## 5. Skąd bierze się reszta

- **Model zaniża.** Po poprawkach przesunięcie wynosi −5,5%, a przy belkach potwierdzonych u źródła −9,1%.
- **Pręty pracowały powyżej granicy plastyczności.** Policzyłem naprężenie z samych zmierzonych liczb, bez silnika: Njeem 0,96 fu, Dang 1,02 fu, Oyado C1 1,09 fu, Dong 0,76 do 0,80 fu.
- **Naprężenia ponad fu nie da się wytłumaczyć przekrojem.** Zostaje stanowisko, na przykład tarcie na podporach, albo pole i stal prętów inne niż podane.
- **Jedna stała dla wszystkich belek nie pomaga:** 8,5% zamiast 8,6%. Laboratoria różnią się między sobą.

Realny wynik na tych belkach to moim zdaniem około 7 do 8%, zależnie od decyzji z rozdziału 4. Do 5% potrzebne są nowe belki ze zmierzoną stalą, wymiarami po rozkuciu i pełnym wykresem siły.

## 6. Czego nie dało się sprawdzić

27 serii i 66 belek zostaje bez zmian, w tym seria Wanga z 10% błędu grupy. Wyszukiwałem po DOI w OpenAlex i Semantic Scholar oraz w repozytoriach uczelni.

| Powód | Serie |
|---|---|
| Tylko płatny artykuł | Wang, Hansapinyo, Du (2007 i 2013), Ye, Swamy (jest streszczenie), Al-Sulaimani, Azad 2010, Chunxiang, Kormeling, Xia, Zhang, Biswas, Hu, Van Nguyen, Lee, Jin, Dasar |
| Kopia w repozytorium albo otwarty artykuł, ale serwer nie oddaje pliku | Alca (raport University of Alberta nr 186), Zhu i Yu (HAL), Jung, Tran, Liu, Li, Torres-Acosta (raport IMT), Azad 2007 (rozprawa KFUPM) |

Dla sześciu belek są poszlaki, ale nie dowód. Policzyłem je, ale nie wpisałem:

- **El Maaddawy:** siostrzane belki z tej samej uczelni mają 2 × No. 15, czyli 400 zamiast 353 mm² ([Soudki i in.](https://www.quakewrap.com/frp%20papers/FRP-Repair-of-Corrosion-Damaged-Reinforced-Concrete-Beams.pdf)). Błąd grupy −0,08 punktu.
- **Lee, Dasar, Jung i Biswas:** pręty 13 mm to pewnie D13 o polu 126,7 mm². Błąd grupy +0,05 punktu.
- **Khan A2T1:** pewnie ta sama rozpiętość 2800 mm co u Danga. Błąd grupy −0,02 punktu.

## 7. Co trzeba zrobić w miarce

Nie zmieniałem jej. Po dopisaniu poprawek pisze „zmieniona po zamrożeniu” i czyta tylko poprawkę rozstawu Rashida. Żeby liczyła wszystko:

1. W `dane.ts` wczytać `poprawkiWartosci` i podmienić pola `bylo` na `jest`.
2. Zapisać nowy punkt wyjścia i zamrozić miarkę w osobnym commicie. Zginanie powinno wyjść 8,64%.
