# Weryfikacja silnika

Niezależny punkt odniesienia: 150 losowanych belek (ziarno 20261230) i 15 przypadków granicznych, policzonych bibliotekami innych autorów. Kod Pythona nie korzysta z obliczeń silnika. Wspólne są tylko format wejścia, reguła rozmieszczenia prętów i tabela gatunków stali.

## Jak odtworzyć

```
cd weryfikacja && uv run oblicz.py        # wartości odniesienia, ok. 50 s na 4 procesach, wynik powtarzalny co do bajtu
uv run reakcje.py                         # reakcje od pojedynczych obciążeń z PyNite, ok. 1 s
npx tsx weryfikacja/porownaj.ts           # z katalogu głównego: porównanie z silnikiem, ok. 1 s
npx tsx weryfikacja/porownaj.ts --belka L047
cd weryfikacja && uv run przestrzenne.py  # belki zginane w dwóch płaszczyznach, ok. 10 s
npx tsx weryfikacja/porownaj-przestrzenne.ts
cd weryfikacja && uv run rdzen.py         # rdzeń i charakterystyki 280 przekrojów
npx tsx weryfikacja/porownaj-rdzen.ts
cd weryfikacja && uv run klocki.py        # 240 przekrojów z klocków: figury, łuki, otwory, profile walcowane
npx tsx weryfikacja/porownaj-klocki.ts
cd weryfikacja && uv run glowne.py        # naprężenia główne w 840 punktach oraz faza I i II, ok. 20 s
npx tsx weryfikacja/porownaj-glowne.ts
cd weryfikacja && uv run podpory.py       # wszystkie rodzaje podpór i przeguby, ok. 1 s
npx tsx weryfikacja/porownaj-podpory.ts
cd weryfikacja && uv run studia.py        # linie wpływu, wzory w przedziałach, reakcje i wymiarowanie, ok. 3 s
npx tsx weryfikacja/porownaj-studia.ts
cd weryfikacja && uv run strzemiona.py   # projektowanie strzemion od siły do rozstawu, ok. 4 s
npx tsx weryfikacja/porownaj-strzemiona.ts
cd weryfikacja && uv run zajecia.py      # wymiary wstępne, uproszczone rysy i ugięcie, ok. 4 s
npx tsx weryfikacja/porownaj-zajecia.ts
cd weryfikacja && uv run przegub.py      # pręty przy przegubie i ruch na przegubach, ok. 1 s
npx tsx weryfikacja/porownaj-przegub.ts
cd weryfikacja && uv run lico.py         # moment w licu i ze ściętym wierzchołkiem nad podporą, ok. 1 s
npx tsx weryfikacja/porownaj-lico.ts
cd weryfikacja && uv run tarcze.py       # belka krótsza niż trzy wysokości jako tarcza, ok. 1 s
npx tsx weryfikacja/porownaj-tarcze.ts
cd weryfikacja && uv run przemieszczenia.py # metoda sił i przemieszczenia, ok. 2 s
npx tsx weryfikacja/porownaj-przemieszczenia.ts
cd weryfikacja && uv run metody.py       # metoda przemieszczeń, nośność graniczna i drgania, ok. 8 s
npx tsx weryfikacja/porownaj-metody.ts
cd weryfikacja && uv run skrecanie.py    # naprężenia od skręcania w przekrojach z klocków, ok. 12 s
npx tsx weryfikacja/porownaj-skrecanie.ts
cd weryfikacja && uv run wyboczenie.py   # siła krytyczna pręta z klocków, po klocki.py, ok. 2 s
npx tsx weryfikacja/porownaj-wyboczenie.ts
cd weryfikacja && uv run pomylki.py      # belki z błędem z budowy: zginanie na włóknach, ścinanie z publikowanych wzorów, ok. 30 s
npx tsx weryfikacja/porownaj-pomylki.ts
npx tsx weryfikacja/laboratorium/rozrzut.ts --zapisz   # rozrzut z laboratoriów dla silnika, po każdej zmianie laboratorium/wyniki.json
cd weryfikacja && uv run przedzialy.py   # N, T i M w przekrojach ram i reakcje, ok. 7 s
npx tsx weryfikacja/porownaj-przedzialy.ts
cd weryfikacja && uv run stopa.py # naprężenia pod stopą, momenty i przebicie
npx tsx weryfikacja/porownaj-stopa.ts
cd weryfikacja && uv run slup_na_stopie.py # docisk, rozszczepienie, styk i zakotwienie słupa w stopie, ok. 45 s
npx tsx weryfikacja/porownaj-slup-na-stopie.ts
cd weryfikacja && uv run rysy_stopy.py # rysy od spodu stóp płaskich i schodkowych
npx tsx weryfikacja/porownaj-rysy-stopy.ts
cd weryfikacja && uv run pelzanie_gruntu.py # torf i namuł pod stopą: osiadanie razem z pełzaniem
npx tsx weryfikacja/porownaj-pelzanie-gruntu.ts
cd weryfikacja && uv run rysy_slupa.py # rysy w słupie zginanym w dwóch kierunkach i jego skrócenie po latach
npx tsx weryfikacja/porownaj-rysy-slupa.ts
cd weryfikacja && uv run strop.py # stropy i płyty: siły między elementami
npx tsx weryfikacja/porownaj-strop.ts
cd weryfikacja && uv run opis_stropu.py # tabele obciążeń z opisu stropu, składnik po składniku
npx tsx weryfikacja/porownaj-opis-stropu.ts
npx tsx weryfikacja/roznica/calosc.ts      # czy program wskazuje prawdziwy powód różnicy, pół minuty, bez Pythona
```

`npm run weryfikacja` uruchamia naraz wszystkie pliki `porownaj*.ts` z tego katalogu.

Kod wyjścia porównania: 0 = zgodne, 1 = przekroczona tolerancja albo wielkość bez żadnego porównania, 2 = nie da się porównać.

| Plik | Zawartość |
|---|---|
| `odniesienie/belki.json` | dokumenty Projekt |
| `odniesienie/wartosci.json` | wartości w jednostkach i znakach z `wyniki.ts` |
| `odniesienie/reakcje.json` | reakcje od każdego obciążenia osobno, także stałych pociętych na przęsła |
| `odniesienie/zgodnosc.json` | wersje bibliotek, wzory zamknięte, różnice między bibliotekami |
| `odniesienie/przestrzenne.json` | 40 belek z obciążeniem z boku, pod kątem i wzdłuż, razem z wartościami odniesienia |
| `odniesienie/podpory.json` | 160 belek na dowolnych podporach i z przegubami oraz 80 układów, które nie stoją |
| `odniesienie/studia.json` | 240 belek z siłą 1 kN w 12 miejscach i 240 przekrojów do zwymiarowania |
| `odniesienie/strzemiona.json` | 240 belek swobodnych, ze wspornikiem i ciągłych, 893 końce przęseł do zaprojektowania strzemion |
| `odniesienie/zajecia.json` | 240 belek swobodnych do wymiarów wstępnych oraz uproszczonych rys i ugięcia |
| `odniesienie/przegub.json` | 120 wsporników z doczepioną belką i 12 podwójnych wahadeł |
| `odniesienie/lico.json` | 100 belek ciągłych z 230 podporami pośrednimi |
| `odniesienie/tarcze.json` | 120 belek o jednym do trzech przęsłach krótszych niż trzy wysokości |
| `odniesienie/przemieszczenia.json` | 160 belek, ram i kratownic z siłami, temperaturą i osiadaniami |
| `odniesienie/metody.json` | po 60 belek i ram dla metody przemieszczeń klasycznie, macierzowo, nośności granicznej i drgań |
| `odniesienie/opis-stropu.json` | tabele obciążeń każdej pozycji w 100 losowych stropach, obiema drogami, otulina 400 elementów z tablicami pożarowymi i momenty 200 płyt po wyrównaniu |
| `odniesienie/skrecanie.json` | 43 przekroje z rozwiązaniem zamkniętym i 10 profili z siatki trójkątów |
| `odniesienie/pomylki.json` | 30 belek wyznaczalnych, każda w projekcie i z pięcioma pomyłkami, i 12 belek o dwóch przęsłach po pęknięciu nad podporą |
| `odniesienie/wyboczenie.json` | 120 prętów o przekrojach z `klocki.json`, w dwóch płaszczyznach podpartych różnie |
| `odniesienie/przedzialy.json` | 80 belek, ram i kratownic: siły w siedmiu przekrojach każdego pręta i reakcje |
| `roznica/` | drugi program do belek i losowe pomyłki dla `roznica/porownaj-*.ts`, wyniki w [docs/ROZNICA.md](../docs/ROZNICA.md) |
| `belki.py`, `geometria.py` | generator zestawu, położenia prętów |
| `przekroje.py`, `norma.py`, `statyka.py` | nakładki na biblioteki |

## Skąd wartości

| Wielkość | Główna biblioteka | Druga | Największa różnica |
|---|---|---|---:|
| M_Rd | structuralcodes 0.8.0 | concreteproperties 0.8.0 | 0,09% |
| położenie osi x | structuralcodes | concreteproperties | 0,46% |
| krzywa M-κ | structuralcodes | concreteproperties | 0,48% |
| M_cr | structuralcodes | concreteproperties | 0,12% |
| naprężenia w przekroju zarysowanym | structuralcodes | concreteproperties | 0,48% |
| V_Rd,c, V_Rd,s, V_Rd,max, w_k | structuralcodes | Blueprints 0.8.0 | 0 |
| skręcanie | Blueprints, wzory (6.26), (6.28), (6.30) | brak | |
| pełzanie | structuralcodes, zał. B.1 | brak | |
| M, V | PyNite 3.4.0 | anastruct 1.7.1 | 0,00005% |
| T, ugięcia, reakcje, osiadanie | PyNite | wzory zamknięte | < 1e-8 |

Zerowa różnica przy ścinaniu i rysach znaczy tylko, że oba zespoły tak samo przepisały wzór z normy.

## Metoda sił i przemieszczenia

`przemieszczenia.py` nie ma ani macierzy sztywności, ani podziału na figury. Siły w układzie podstawowym wychodzą z równań równowagi prętów i węzłów, a całki z kwadratury Gaussa. Więzi do zdjęcia losuje Python, z rzędu macierzy równowagi.

| Wielkość, 160 układów od 0 do 5 razy niewyznaczalnych | Porównań | Największa różnica | Tolerancja |
|---|---:|---:|---:|
| δᵢₖ | 932 | < 0,00001% | 0,01% |
| wyrazy wolne od sił, temperatury i osiadań | 972 | < 0,00001% | 0,01% |
| X | 972 | < 0,00001% | 0,01% |
| przemieszczenie punktu, trzy składowe i trzy przyczyny | 1311 | < 0,00001% | 0,01% |
| to samo z twierdzenia redukcyjnego | 1311 | < 0,00001% | 0,01% |
| stopień niewyznaczalności | 160 | 0 | 0 |

Siedem zadań z zajęć jest porównanych krok po kroku z rozwiązaniami prowadzących w `pakiety/metody/testy/zadania.test.ts`.

## Wzory w przedziałach ramy i reakcje

`przedzialy.py` nie zna przedziałów: siły w każdym przekroju sumuje z tego, co leży przed nim. Porównanie liczy wzór z tekstu, który widzi student, więc sprawdza też zaokrąglenie współczynników.

| Wielkość, 80 układów od 0 do 4 razy niewyznaczalnych | Porównań | Największa różnica | Tolerancja |
|---|---:|---:|---:|
| N, T i M w przekroju | 11 319 | < 0,00001% | 0,001% |
| to samo z wypisanego wzoru | 11 319 | 0,016 kN i kNm | 0,045 |
| największy moment pręta | 539 | 0,00003% | 0,001% |
| reakcje | 385 | < 0,00001% | 0,001% |
| \|N\|/A + \|M\|/W w dwóch grupach prętów | 149 | 0,00004% | 0,001% |
| obrót pręta tuż przy przegubie, z odkształcenia i z pracy | 32 | < 0,00001% | 0,01% |

## Skręcanie przekrojów z klocków

Silnik ma na brzegu przekroju funkcję spaczenia i z niej bierze τ. `skrecanie.py` liczy prostokąty szeregiem Saint-Venanta, koła, rury i trójkąty wzorami zamkniętymi, a profile walcowane siatką sectionproperties, tuż pod powierzchnią ścianek.

| Wielkość | Porównań | Największa różnica | Tolerancja |
|---|---:|---:|---:|
| τ w prostokątach, kołach, rurach i trójkątach | 398 | 0,35% | 0,4% |
| moment bezwładności na skręcanie tych figur | 43 | 0,02% | 0,2% |
| τ w ściankach profili, do siatki | 144 | 0,54% | 1% |
| moment bezwładności profili, do siatki | 10 | 0,55% | 1% |

W ostrym narożu wklęsłym teoria daje τ nieskończone, więc liczba zależy tam od podziału brzegu. Program nie proponuje takich miejsc do sprawdzenia.

## Belka z błędem z budowy

`pomylki.py` sam wprowadza pomyłkę i sam liczy siły z równowagi. Nie liczy siły skupionej bliżej niż 2,5d od podpory ani obrotu przegubu przed pęknięciem.

| Wielkość, 30 belek w projekcie i z pomyłkami | Porównań | Największa różnica | Tolerancja |
|---|---:|---:|---:|
| obciążenie, przy którym belka się zgina | 179 | 0,21% | 0,5% |
| obciążenie, przy którym belka się ścina | 170 | 1,65% | 2% |
| dwa przęsła po pęknięciu nad podporą, 8·Mu/L² | 12 | poniżej 0,5% | 0,5% |

## Pręt ściskany osiowo

`wyboczenie.py` nie zna wzoru Eulera ani współczynników μ. Siłę krytyczną daje najmniejsza wartość własna belki z 40 elementów, osobno w dwóch płaszczyznach, a smukłość graniczną połowienie.

| Wielkość, 120 prętów, 81 smukłych i 39 krępych | Największa różnica | Tolerancja |
|---|---:|---:|
| większa z dwóch smukłości | 0,00003% | 0,002% |
| smukłość graniczna | < 0,00001% | 0,002% |
| siła krytyczna | 0,00009% | 0,002% |

Na liście ekranu μ dla utwierdzenia i przegubu to 0,7, jak na zajęciach. Dokładnie jest 0,69916, więc siła wychodzi o 0,24% mniejsza.

## Metoda przemieszczeń, nośność graniczna i drgania

`metody.py` nie układa macierzy sztywności i nie zna wzorów transformacyjnych ani mechanizmów. Siły bierze z równań równowagi i metody sił, przemieszczenia węzłów z pracy wirtualnej, a rᵢₖ z odwróconej macierzy podatności. Nośność graniczną liczy scipy: największy mnożnik, przy którym równania równowagi mają jeszcze rozwiązanie z |M| ≤ M_pl w 240 przekrojach każdego pręta. Dlatego jest o ułamek promila większa od dokładnej. Częstości wychodzą z podatności i mas.

| Wielkość, po 60 układów | Porównań | Największa różnica | Tolerancja |
|---|---:|---:|---:|
| klasycznie: obroty i przesuwy z | 576 | < 0,00001% | 0,01% |
| klasycznie: rᵢₖ | 216 | < 0,00001% | 0,01% |
| klasycznie: M i N na końcach | 2052 | < 0,00001% | 0,01% |
| macierzowo: wszystkie przemieszczenia q | 2538 | < 0,00001% | 0,01% |
| macierzowo: M i N na końcach | 2043 | 0,00001% | 0,01% |
| nośność graniczna ze statyki | 60 | 0,0014% | 0,02% |
| nośność graniczna z najmniejszego mechanizmu | 60 | 0,0014% | 0,02% |
| częstości drgań własnych | 135 | 0,001% | 0,1% |
| amplituda przy wymuszeniu | 60 | 0,002% | 0,2% |

Zadania z zajęć przeliczone krok po kroku są w `pakiety/metody/testy`. W dwóch źródłach liczby różnią się od dokładnych. W projekcie z drganiami belki z Poznania λ₂ i λ₃ są dobre, a ω₂ i ω₃ źle zamienione: ma być 46,53 i 133,37 rad/s, a nie 44,36 i 140,59. W wykładzie z dynamiki najmniejsza z trzech amplitud, 2,151·10⁻⁶ m, bierze się z macierzy zaokrąglonej do czterech cyfr, a dokładnie jest to 1,521·10⁻⁶ m.

## Linie wpływu, wzory w przedziałach i wymiarowanie

`studia.py` losuje 240 belek na wszystkich rodzajach podpór i z przegubami (ziarno 2030), po 120 statycznie wyznaczalnych i niewyznaczalnych. Linie wpływu liczy z definicji: siła 1 kN staje w 12 miejscach, a siły podaje PyNite. Silnik ma je z kształtu belki po usunięciu więzi. Zbrojenie 240 prostokątów i teowników, w tym 48 podwójnie zbrojonych, wychodzi z równowagi przez połowienie, bez wzorów z μ i ξ.

| Wielkość | Porównań | Największa odchyłka | Tolerancja |
|---|---:|---:|---:|
| linie wpływu reakcji, momentów podpór, M i V | 16 572 | 0,00005% | 0,01% |
| linia wpływu razy obciążenie belki | 1381 | 0,00005% | 0,01% |
| V(x) i M(x) ze wzoru w przedziale | 5760 | 0,00005% | 0,01% |
| reakcje z równań równowagi | 328 | 0,00004% | 0,01% |
| ξ_eff, ζ_eff, A_s1, A_s2 | 704 | 0,00004% | 0,01% |
| stopień niewyznaczalności, liczba prętów | 480 | 0 | 0 |

Odchyłka to zaokrąglenie pliku odniesienia do 7 cyfr. ζ_eff porównujemy tam, gdzie ściskany jest sam prostokąt.

## Projektowanie strzemion

`strzemiona.py` losuje 240 belek (ziarno 1231). Siły ma z metody przemieszczeń i równowagi przęseł. Zadania odwrotnego nie rozwiązuje wzorem: cot θ, rozstaw, koniec odcinka ze strzemionami z obliczeń i największe skuteczne pole znajduje połowienie, aż nośność zrówna się z siłą.

| Wielkość, 893 końce przęseł | Porównań | Największa odchyłka | Tolerancja |
|---|---:|---:|---:|
| siła w osi, w licu i w odległości d od lica, V_Rd,c | 3295 | 0,00005% | 0,01% |
| cot θ i V_Rd,max | 1232 | 0,00004% | 0,01% |
| potrzebny rozstaw, odcinek l_w, A_sw,max | 1604 | 0,00005% | 0,01% |
| rodzaj strzemion, przyjęty rozstaw, rozstaw poza odcinkiem | 1661 | 0 | 0 |

To, że wstawione strzemiona spełniają warunki ścinania i zginania w całej belce, sprawdza na losowych belkach `pakiety/silnik/testy/strzemiona-projekt.test.ts`. To, że projektowanie i warunek uznają te same belki, sprawdza `kat-krzyzulcow.test.ts`.

## Podwieszenie żebra

`podwieszenie.py` losuje 200 belek (ziarno 925) z żebrem dochodzącym z boku i strzemionami zagęszczonymi obok niego. Długość z rys. 9.7 to część wspólna dwóch odcinków, h/3 od boku żebra i h/2 od jego osi, a strzemiona są sumowane co ułamek milimetra.

| Wielkość | Porównań | Największa odchyłka | Tolerancja |
|---|---:|---:|---:|
| długość podwieszenia, strzemiona potrzebne i te, które stoją | 600 | 0,005% | 0,01% |

## Wymiary wstępne i uproszczone rysy i ugięcie

`zajecia.py` losuje 240 belek swobodnie podpartych, w tym 65 teowych (ziarno 1231). Wysokość do założonego stopnia zbrojenia znajduje połowienie na równowadze przekroju, a oś obojętną w rysie połowienie momentu statycznego. Pełzanie, tablica 7.2N i wzór (7.16) są napisane od nowa z tekstu normy.

| Wielkość | Porównań | Największa odchyłka | Tolerancja |
|---|---:|---:|---:|
| naprężenie w rysie, średnica z tablicy i największa średnica | 417 | 0,00009% | 0,01% |
| l/d, podstawowa granica, trzy mnożniki i granica | 1440 | 0,00006% | 0,01% |
| wysokość użyteczna ze stopnia zbrojenia | 131 | 0,00003% | 0,01% |
| czy tablica sięga, wysokość belki co 5 albo 10 cm | 270 | 0 | 0 |

## Przegub: pręty i ruch

`przegub.py` losuje 120 wsporników, na których leży belka (ziarno 23). Siłę w przegubie liczy z równowagi samej belki, a zakotwienie od nowa z tekstu normy. Ruch sprawdza na 12 podwójnych wahadłach: dwa pręty na przegubach, puszczone z poziomu. Silnik całkuje je tą samą pętlą co pękającą belkę, a odniesienie to równania Lagrange'a i DOP853 ze SciPy.

| Wielkość | Porównań | Największa odchyłka | Tolerancja |
|---|---:|---:|---:|
| siła w prętach przy zerowym momencie | 240 | 0,00005% | 0,01% |
| l_bd i długość zagiętego pręta | 408 | 0,00005% | 0,01% |
| wykorzystanie w najgorszym miejscu pręta | 360 | 0,53% | 1% |
| kąty wahadeł przez 0,6 s, rad | 288 | 0,0004 | 0,002 |

Wykorzystanie różni się najbardziej, bo silnik szuka najgorszego miejsca co kilka centymetrów, a Python co milimetr.

## Moment nad podporą

`timoszenko.py` dokłada do prętów PyNite odkształcenie od siły poprzecznej, którego biblioteka nie ma. `podpory.py` i `studia.py` liczą belki, które mogą być krótkie jak tarcza, na oba sposoby, a porównanie bierze ten, który wynika z 5.3.1(3).

`tarcze.py` losuje 120 belek krótszych niż trzy wysokości (ziarno 20261231). Siły liczy z elementów Timoszenki, a ściąg, krzyżulec, zakotwienie i siatkę od nowa z 5.3.1(3), 6.5 i 9.7 i z ramienia sił w zeszycie 240 DAfStb. Porównuje też kombinacje: każde obciążenie stałe raz z większym, raz z mniejszym współczynnikiem.

`lico.py` losuje 100 belek ciągłych (ziarno 20261230) z 230 podporami pośrednimi: część zespolona z belką, część ze słupem, który hamuje obrót, część zwykła. Siły liczy metodą przemieszczeń z węzłami w licach i przegląda po kolei wszystkie kombinacje 6.10a i 6.10b. Moment pełnego utwierdzenia bierze z osobnej belki o rozpiętości w świetle, a silnik z pola wykresu momentów.

| Wielkość | Porównań | Największa odchyłka | Tolerancja |
|---|---:|---:|---:|
| moment w osi podpory | 230 | 0,00004% | 0,01% |
| moment przyjęty do wymiarowania | 230 | 0,00001% | 0,01% |
| moment w obu licach | 460 | 0,00001% | 0,01% |
| moment w połowie między licem a osią | 188 | 0,00001% | 0,01% |
| 65% pełnego utwierdzenia | 136 | 0,00000% | 0,05% |

Porównanie sprawdza też jedną stronę osobno: nigdzie silnik nie przyjmuje mniej, niż pozwala 5.3.2.2(3) i (4). O 25 podporach decyduje granica 65%.

## Belki zginane w dwóch płaszczyznach

`przestrzenne.py` losuje 40 belek (ziarno 17): prostokąty, teowniki, dwuteowniki i kątowniki bez podparcia z boku, z podporami, które w bok trzymają inaczej niż w pionie, z siłą podłużną i z obrotem przekroju.

| Wielkość | Biblioteka | Największa odchyłka silnika | Tolerancja |
|---|---|---:|---:|
| M, V, N, T i reakcje w obu płaszczyznach | PyNite na osiach głównych | 0,012% | 0,1% |
| ugięcie bez rys w obu kierunkach | PyNite | 0,007% | 1% |
| krzywa M-M_bok, N = 0 | structuralcodes | 0,28% | 1% |
| krzywa M-M_bok ze ściskaniem | structuralcodes | 0,19% | 2% |
| naprężenie prętów przez rysę ukośną | concreteproperties | 0,62% | 2% |
| środek ścinania, część wysokości | sectionproperties | 0,39% | 2% |

- Nośności ukośnej z concreteproperties nie używamy. W kątowniku i teowniku daje do 1,5% mniej niż structuralcodes, a sumowanie po siatce 1 mm potwierdza structuralcodes.
- Podział momentów na podpory liczymy ze sztywności samego betonu, a ugięcie belki bez rys razem z prętami. Tak samo robi silnik.
- Ścinania w dwóch kierunkach, drugiego rzędu i rys na bokach żadna z tych bibliotek nie liczy. Sprawdzają je przykłady z podręczników i badania w `pakiety/silnik/testy/przestrzen-*.test.ts`.

## Podpory i przeguby

`podpory.py` losuje (ziarno 19) 80 belek statycznie wyznaczalnych, 80 niewyznaczalnych i 80 układów, które stać nie mogą. Trafiają się w nich wszystkie rodzaje podpór, także sprężyste we wszystkich trzech ruchach, osiadania i cztery rodzaje przegubów.

| Wielkość | Skąd | Największa odchyłka silnika | Tolerancja |
|---|---|---:|---:|
| M | PyNite | 0,015% | 0,1% |
| V | PyNite | 0,005% | 0,1% |
| ugięcie | PyNite | 0,019% | 0,1% |
| N, reakcje w pionie i wzdłuż, momenty podpór | PyNite | poniżej 0,0001% | 0,1% |
| stopień niewyznaczalności | r − 3 − p | 0 | 0 |
| czy układ stoi, ile więzi brakuje, czy jest chwiejny | rząd macierzy więzi z numpy | 0 | 0 |

- PyNite 3.4.0 przy zwolnionej sile poprzecznej ma dobre siły, ale ugięcie końca pręta prowadzi do węzła za łyżwą i gubi przesunięcie. Dla takich prętów `podpory.py` całkuje krzywiznę z momentu PyNite.
- Znak momentu podpory w PyNite jest przeciwny do kontraktu silnika, w którym to skok wykresu M przy przejściu w prawo.
- Temperatury w PyNite nie ma. Sprawdzają ją wzory zamknięte w `pakiety/silnik/testy/podpory-wzory.test.ts`.
- `belki.json` i `przestrzenne.json` zostały w zapisie sprzed zestawów więzi, więc każde porównanie sprawdza też wczytanie starego pliku.

## Założenia ustawione jawnie

- γ_C = 1,4, γ_S = 1,15, α_cc = α_ct = 1,0, 1 ≤ cot θ ≤ 2. structuralcodes domyślnie bierze γ_C = 1,5 i cot θ do 2,5.
- Beton: parabola z prostokątem, ε_c2, ε_cu2 i n ze wzorów tablicy 3.1.
- Stal: gałąź pozioma bez granicy odkształcenia, 3.2.7(2)b. Gałąź wznosząca z ε_ud = 0,9·ε_uk jest zapisana obok (`scWzmocnienie`, opcja `--stal wzmocniona`). Daje M_Rd większe zwykle o 6%, a dla dawnych stali nawet o 30%.
- Beton w miejscu prętów: `scNetto` go wycina, `scBrutto` zostawia. Różnica M_Rd do 2,5%, σ_c do 4,3%. Norma nie rozstrzyga, więc poprawne jest wszystko pomiędzy.
- Pręty ściskane liczą się do M_Rd tylko przy strzemionach co najwyżej co 15φ, 9.2.1.2(3).
- z = 0,9·d. d i A_sl z prętów dolnych albo górnych, bez bocznych.
- Skręcanie: sam środnik b_w × h jako przekrój pełny.
- Stan `teraz`: E_cm, bez pełzania i skurczu. Stan `quasiStala`: E_cm/(1 + φ(∞, t₀)), cement N.
- Beton ma wytrzymałość swojej klasy niezależnie od wieku w chwili obciążenia (`betonPo28Dniach` w silniku). Wiek wchodzi tylko do pełzania.
- Półka pracuje na całej podanej szerokości (`calaPolka` w silniku). Trzy belki, L010, L110 i L137, mają ją szerszą, niż przy ich rozpiętości pozwala 5.3.2.1. Biblioteki tego nie sprawdzają.
- Obwiednie reakcji: `porownaj.ts` sam składa wszystkie kombinacje 6.10a i 6.10b, 6.14b, 6.16b oraz EQU (1,1/0,9/1,5) z reakcji z PyNite, z własną tablicą ψ.
- Ciężar własny, gdy włączony, wchodzi do każdego stanu jako obciążenie stałe.

## Tolerancje

Wartości i krótkie uzasadnienia są w `TOLERANCJE` w `porownaj.ts`. Ustalono je przed pierwszym porównaniem i od tamtej pory się nie zmieniły.

| Wielkość | Tolerancja | Dlaczego tyle |
|---|---:|---|
| M, V, T, reakcje | 0,1% | solvery różnią się o 5e-7, interpolacja między stacjami silnika wnosi do 4e-5 |
| wzory na ścinanie i skręcanie | 0,1% | wzory zamknięte |
| M_Rd | 0,5% | biblioteki różnią się do 0,09%. Uproszczony blok prostokątny dałby do 0,7% i ma być widoczny |
| cot θ | 1% | szukanie numeryczne. Przy podporze strzemiona biorą siłę z odległości d, a beton pełną, więc kąt wychodzi z obu sił |
| ugięcie bez rys / z rysami | 1% / 5% | dyskretyzacja odniesienia 0,07%, reszta to wybór f_ctm albo f_ctm,fl i siatka |
| σ_s / σ_c | 2% / 5% | krzywoliniowy wykres betonu w silniku, porównanie σ_c tylko do 0,45·f_ck |
| w_k | 5% | 2% w σ_s zmienia w_k do 2,5 raza bardziej |

M, V, T i ugięcia odnosimy do największej wartości w belce, resztę do wartości odniesienia.

## Co zmieniło się w odniesieniu po pierwszym porównaniu

Silnik powstał równolegle, więc pierwsze porównanie wykazało odchyłki. Każdą sprawdzono na wejściu i wyjściu silnika, bez czytania jego kodu. Przyczyny leżały w odniesieniu albo w miejscach, których norma nie rozstrzyga:

1. Brakowało reguły 15φ dla prętów ściskanych.
2. Stan quasi-stały: silnik pomija obciążenia zmienne tam, gdzie działają korzystnie. Porównanie szuka teraz układu obciążeń, który pasuje do M i T, a V i reakcje muszą się zgodzić same.
3. T_Rd: norma nie podaje definicji. Dopuszczone są pręty liczone razem albo po słabszym pasie oraz dolna granica T_Rd,c.
4. V_Rd: dopuszczona jest nośność kratownicy albo V_Rd,c, gdy jest większe.
5. Pominięte są miejsca, gdzie liniowy model odniesienia nie działa: uplastyczniona stal, pręty boczne, pręt poza A_c,eff, koniec uciętego pręta.

Zgodność w punktach 2-4 jest więc słabszym dowodem niż w pozostałych. Porównanie nadal wykrywa błąd 0,5% w M i V stanu quasi-stałego oraz 1% w T_Rd i V_Rd.

## Czego te wartości nie sprawdzają

- Kombinacji obliczeniowych poza reakcjami, obwiedni M, V i T, stanu charakterystycznego, przesunięcia a_l, zapasu, wytężeń i listy sprawdzeń.
- Czy układ obciążeń w stanie quasi-stałym jest najniekorzystniejszy. Sprawdzone jest tylko, że to poprawna suma.
- Ugięć długotrwałych, skurczu i ugięć zarysowanych belek niewyznaczalnych.
- Współczynnika pełzania wprost, bo `Analiza` go nie podaje. Pośrednio sprawdzają go naprężenia w stanie quasi-stałym. Wartość φ jest w `wartosci.json` do testu jednostkowego.
- Krzywej M-κ i położenia osi w stanie granicznym: są w `wartosci.json`, ale `analizuj` ich nie zwraca.
- Pojazdów, temperatury i wirtualnej próby do zniszczenia.
- T_Rd przekrojów teowych i rys przy kilku warstwach prętów albo w półce rozciąganej.
- Danych wspólnych: błąd w tabeli gatunków stali, regule rozmieszczenia prętów albo odczytaniu załącznika krajowego byłby po obu stronach taki sam.

## Belki stalowe

```
cd weryfikacja/stal && uv run stal.py            # stal.json, ok. 10 s, ziarno 20261231
cd weryfikacja/stal && CCX=ccx uv run bryly.py   # bryly.json, ok. 10 s, wymaga programu CalculiX 2.24
cd weryfikacja/stal && uv run prety.py           # prety.json, ok. 5 s, ziarno 20270104
cd weryfikacja/stal && uv run rury.py            # rury.json, ok. 5 s, ziarno 20270105
cd weryfikacja/stal && uv run ksztalty.py        # ksztalty.json, ok. 6 s
npx tsx weryfikacja/stal/porownaj.ts             # z katalogu głównego
npx tsx weryfikacja/stal/porownaj-ksztalty.ts    # geometria wszystkich serii profili
npx tsx weryfikacja/stal/porownaj-prety.ts       # pręty z sześcioma siłami
```

| Wielkość | Porównań | Z czym | Największa odchyłka | Tolerancja |
|---|---:|---|---:|---:|
| A, I_y, I_z, W_el, W_pl wszystkich IPE, HEA i HEB | 330 | sectionproperties 3.10.2 | 0,04% | 0,1% |
| I_t, I_w | 132 | sectionproperties | 4,4% | 5% |
| siły, nośności przekroju, ugięcie, zginanie ze ścinaniem, 240 losowych belek | 1520 | drugi rachunek od normy | 0,0000% | 0,1% |
| M_cr z dowolnymi stężeniami | 205 | szereg sinusów, inna metoda niż w silniku | 0,13% | 0,5% |
| M_b,Rd | 240 | drugi rachunek od normy | 0,02% | 0,5% |
| skręcanie ze spaczeniem i wszystkie siły w przekroju, 160 losowych prętów | 320 | różnice skończone i drugi rachunek od normy | 0,10% | 0,5% |
| 120 losowych prętów z rur: klasa, przekrój, N_b,Rd, interakcja | 409 | drugi rachunek od normy, geometria z PN-EN 10210-2 | 0,10% | 0,5% |
| A, I, W i wskaźniki plastyczne 47 profili z 11 serii | 281 | sectionproperties | 3,0% | 3% |
| siła krytyczna giętno-skrętna i N_b,Rd | 110 | szereg sinusów | 0,00% | 0,5% |
| M_cr przy dowolnym wykresie momentów, χ_LT | 301 | szereg sinusów | 0,36% | 0,5% |
| ściskanie, zginanie w obu kierunkach i bimoment razem, metoda 2 | 160 | drugi rachunek od normy | 0,10% | 0,5% |
| M_cr, kontur przekroju sztywny | 13 | CalculiX, bryły C3D20R | 1,9% | 2,5% |

- **I_t i I_w są jak w tablicach profili,** bo z nimi porówna je student. Dla najmniejszych profili, do wysokości 120 mm, wzory z tablic zawyżają je o 3 do 4,4%. Tolerancję ustaloną najpierw na 4% i 3% podniesiono po pierwszym porównaniu. Pozostałych nie zmieniano.
- **Prawdziwa belka ucieka trochę wcześniej niż w teorii.** Bryły ze zwykłej stali dają M_cr o 1,6 do 5,3% mniejsze niż energia, najwięcej przy krótkich odcinkach między stężeniami. Gdy przekrój nie może zmienić kształtu, zostaje 0,2 do 1,9%, więc różnicę robi wyginanie się samego środnika. Teoria belki, na której stoją wzory na M_cr i krzywe normy, tego nie widzi.
- **Ceowniki, kątowniki i dwuteowniki I** mają w obu programach trochę inaczej pochylone półki i zaokrąglenia, stąd do 3% różnicy. I_t bez wyokrągleń jest do 16% za małe, czyli po bezpiecznej stronie.
- **Szczyt momentu tuż przy stężeniu** wypadał między punktami, w których program czytał wykres, i pięć prętów na 160 miało χ_LT za duże o 1 do 5%. Pokazało to dopiero to porównanie. Wykres jest teraz czytany w 400 punktach, a z odcinków prawie jednakowo obciążonych bierze się gorszy.
- Element powłokowy OpenSees się tu nie nadaje: w obu wersjach gubi część wpływu naprężeń w płaszczyźnie pasa i jako pierwszy wybacza się pas rozciągany.

## Błędy i pułapki bibliotek

- **structuralcodes 0.8.0:** gdy oś obojętna trafia dokładnie w poziomą krawędź wielokąta, siła w betonie wychodzi 0. Krawędzie są przesunięte o 1e-7 mm.
- **structuralcodes:** `ElasticPlastic(eps_su=None)` nie znaczy "bez granicy", tylko 2·ε_yd. Skręcania wg EN 1992-1-1:2004 nie ma.
- **concreteproperties 0.8.0:** `ultimate_bending_capacity` nie sprawdza zerwania pręta. Pas betonu o zerowej wysokości kończy proces błędem segmentacji.
- **indeterminatebeam 2.4.0** nie uruchamia się bez niezadeklarowanego pakietu pandas, więc nie jest używany.
