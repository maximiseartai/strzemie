# 23. Pozycja wobec programów, których uczelnie już używają

Stan na 30.12.2026. Pytanie: co Strzemię ma dać studentom i wykładowcom budownictwa, czego nie dają Robot, Soldis, Revit, Tekla, Excel i AI.
Nie powtarza [16](16-potrzeby.md) (rynek i głosy biur) ani [22a](22a-studia-wytrzymalosc.md), [22b](22b-studia-mechanika-budowli.md), [22c](22c-studia-konstrukcje-betonowe.md), [22d](22d-studia-magisterskie-i-wykladowcy.md) (co się oddaje na zajęciach).

**Oznaczenia.** `[sprawdzone]` = otworzyłem źródło albo uruchomiłem program. `[z wyszukiwarki]` = znam tylko fragment z wyników. `[policzone]` = mój rachunek silnikiem Strzemienia. `[wniosek]` = moja ocena. Znak na końcu wiersza tabeli albo akapitu dotyczy całości.

## 1. Odpowiedź w skrócie

**Strzemię ma być pracownią jednego elementu żelbetowego: bierze belkę z kartki, z Robota albo z Soldisa i pokazuje, skąd wziął się wynik, dlaczego różni się od rachunku ręcznego i jak ten element naprawdę pęka.** `[wniosek]`

1. **Karta przedmiotu w Poznaniu wymaga dokładnie tego, czego programy nie uczą.** Po Konstrukcjach betonowych II student „potrafi krytycznie ocenić otrzymane wyniki analizy numerycznej” ([karta, semestr 6][kb2]) `[sprawdzone]`. Żaden program z tej listy nie jest zrobiony po to, żeby oceniać cudzy wynik `[wniosek]`.
2. **Najlepsze wejście na uczelnię już trwa.** Studenci II stopnia w Poznaniu projektują, wykonują i niszczą belkę żelbetową w czteropunktowym zginaniu, razem z firmą PEKABEX. Druga edycja miała w listopadzie 2026 gotowe kosze zbrojeniowe, a badania niszczące były następnym etapem ([aktualności][pek]) `[sprawdzone]`. Nasza Próba robi to samo na ekranie `[wniosek]`.
3. **Soldis jest w Poznaniu u siebie.** Jego współtwórca pracuje na Politechnice Poznańskiej ([program konferencji][fluid]), a wydział od 2024 roku prowadzi darmowe kursy, także dla pierwszego semestru ([aktualności][putakt]) `[sprawdzone]`. Strzemienia nie wolno tam przedstawiać jako zamiennika `[wniosek]`.
4. **Statyka ram i kratownic w przeglądarce jest już zajęta, i to po polsku.** Za darmo robią to EduBeam i Stabileo, częściowo płatnie EduPanda i mechanikabudowli.pl (rozdział 4) `[sprawdzone]`. Edytor ram 3D byłby spóźnioną kopią `[wniosek]`.
5. **Wolne miejsce jest w żelbecie.** Nie znalazłem narzędzia, które łączy polski załącznik, kroki jak na zajęciach, zarysowany przekrój, próbę do zniszczenia i porównanie z cudzym wynikiem `[wniosek]`.
6. **Dwie z trzech scen pokazowych działają dziś**, trzecia wymaga generatora zadań (rozdział 7) `[sprawdzone]`.
7. **Największa przeszkoda jest poza silnikiem: nie ma adresu, który student mógłby otworzyć.** Serwer przyjmuje tylko połączenia z tego samego komputera, a uruchomienie wymaga Node.js `[sprawdzone]`. Wykładowca, który powie „chcę to na zajęcia”, nie będzie miał czego dać grupie `[wniosek]`.
8. **Argument „AI się myli” jest nieaktualny.** Najlepszy model rozwiązał 97% zadań z kratownic ([badanie z grudnia 2026][truss]) `[sprawdzone]`. Zostają lepsze argumenty: ten sam wynik za każdym razem, widoczna droga i nic do zgłaszania w pracy `[wniosek]`.

## 2. Czego się używa i na którym semestrze

### 2.1. Politechnika Poznańska

| Semestr | Co | Program | Źródło |
|---|---|---|---|
| I st., 1 | kurs Soldis PROJEKTANT 2D, trzecia edycja, listopad 2024 | Soldis | [aktualności][putakt] `[sprawdzone]` |
| I st. | kurs Soldis 3D wiosną 2025, blisko 40 osób. Edycje z 2024: ponad 45 i blisko 40 | Soldis | [aktualności][putakt] `[sprawdzone]` |
| I st., 5 i 6 | Konstrukcje betonowe I i II. Karty mówią o programach wspomagających i BIM, ale żadnego nie nazywają | – | [KB I][kb1], [KB II][kb2] `[sprawdzone]` |
| I st. niestacjonarne, 6 | Komputerowe wspomaganie projektowania, 20 h wykładu i 20 h laboratorium. Nazwy programu nie znam | ? | [spis kart][putn] `[z wyszukiwarki]` |
| I st. niestacjonarne, 8 | Budownictwo przemysłowe: statyka i stateczność układów prętowych | Robot | [karta][putbp] `[z wyszukiwarki]` |
| II st., 1 i 2 | Metody komputerowe, Analiza numeryczna | Abaqus | [MK][mk], [AN][an] `[sprawdzone]` |
| II st., 3, do wyboru | hale: statyka i stateczność, przenoszenie danych między programami | Robot | [karta][nsp] `[sprawdzone]` |
| sale A2 | Abaqus 6.14, AutoCAD, Robot, Revit, Soldis, Axis VM, Mathcad 14, Geo5. Przy Tekli dopisek „nie odświeżony serwer licencji” | jak obok | [laboratorium][lab], [wykaz z 2021][putsw] `[sprawdzone]` |

### 2.2. Inne uczelnie

| Uczelnia, semestr | Program i zadanie | Źródło |
|---|---|---|
| Politechnika Wrocławska, 7 niestacjonarne | Robot: 10 h wykładu i 20 h laboratorium, pręty płaskie i przestrzenne, wymiarowanie. Wcześniej Excel z Solverem i VBA albo Matlab | [program][pwrn] `[sprawdzone]` |
| Politechnika Wrocławska, sale | Robot, Revit i AutoCAD 2027, RFEM 6, Abaqus, RM-Win, Frilo, Tekla, Allplan | [wykaz][pwrlab] `[sprawdzone]` |
| Uniwersytet Przyrodniczy we Wrocławiu, 2 i 5 | AutoCAD, potem Robot z płytą żelbetową i wymianą danych z Revitem | [program][upwr] `[sprawdzone]` |
| Politechnika Gdańska, 7 niestacjonarne | cały przedmiot o MES w Robocie, dwa projekty | [karta][pgrobot] `[sprawdzone]` |
| Politechnika Gdańska, 2018 | SOFiSTiK bez ograniczeń, Abaqus 30 licencji, Konstruktor i Rama | [raport PKA][pgpka] `[sprawdzone]` |
| Politechnika Śląska, II st. | Robot w metodach komputerowych, własne poradniki pracownika do belki i linii wpływu | [karta][slmk], [poradnik][cin1], [linie wpływu][cin2] `[sprawdzone]` |
| Politechnika Częstochowska, II st. BIM | Robot, RM-WIN i Soldis w mechanice, Tekla, Advance Design i IDEA StatiCa w stali, Mathcad jako wymagana umiejętność | [sylabusy][pcz] `[sprawdzone]` |
| Uniwersytet Radomski | Robot i ABC Płyta | [raport][uth] `[sprawdzone]` |
| SGGW, II st. | Robot i AutoCAD: komin stalowy i garaż żelbetowy | [program][sggw] `[sprawdzone]` |
| UWM Olsztyn, dyplomy | ABC Płyta. Osobne tematy: porównać belkę z programu z rachunkiem albo napisać własny program do żelbetu według EC2 | [I st.][uwm1], [II st.][uwm2] `[sprawdzone]` |

**Wzorzec** `[wniosek]`: na semestrach 1 do 5 liczy się ręcznie, a Soldis, RM-Win albo Robot służy do sprawdzenia. Robot jako osobny przedmiot przychodzi na 5 do 7 semestrze, Abaqus na II stopniu. Żelbet wymiaruje się poza programem.

Tak wygląda to w pracy dyplomowej z Warszawy: siły z Robota, „ręczne obliczenia” w Mathcadzie i Excelu, a odległość do zera momentu i wartość M „odczytano z wykresu z programu Robot” i przepisano do wzoru ([praca][wut]) `[sprawdzone]`. **To przepisywanie jest najlepszym miejscem dla Strzemienia** `[wniosek]`.

## 3. Program po programie

Cena „po studiach” pochodzi z [16a](16a-potrzeby-polska.md), jeśli nie podano inaczej.

| Program | Robi świetnie, nie ruszamy | Czego student po nim nie rozumie `[wniosek]` | Na co się skarżą | Student, potem absolwent | Mac, telefon |
|---|---|---|---|---|---|
| **Robot** | cały budynek, płyty, kombinacje, stal | skąd zbrojenie, w którym punkcie policzono, dlaczego moment nad podciągiem jest mały | 12,86 cm² w Robocie wobec 15,62 ręcznie ([wątek][rsa1]). Wymaganego zbrojenia nie da się dostać z krokami ([wątek][rsa2]) `[z wyszukiwarki]` | za darmo, niekomercyjnie ([poradnik][cin1]). Licencje studenckie Autodesku są na rok z odnowieniem ([wykaz][putsw]) `[sprawdzone]`. Potem 14 030 zł netto rocznie, tylko w kolekcji ([sprzedawca][licpl]) `[sprawdzone]` | Windows 11 ([wymagania][rsa27]) `[z wyszukiwarki]` |
| **Soldis** | ramy, płyty, ściany, stopy, stal, drewno i mur, EC i PN | jak dochodzi się do sił, co się dzieje w przekroju po zarysowaniu | rozdział 4.1 | za darmo, co rok od nowa ([licencja][solst]). Potem 5200 do 9000 zł netto raz albo 1450 do 2500 zł za pierwszy rok ([cennik][solcen]) `[sprawdzone]` | instalator Windows ([pobieranie][solpob]) `[sprawdzone]` |
| **RM-Win** | szybka rama płaska | jak wyżej | kłopoty z 64-bitowym systemem, obejściem jest maszyna wirtualna ([poradnik z 2020][rmblog]) `[sprawdzone]` | stara wersja 4.21 dla studentów ([strona][rmpob]) `[z wyszukiwarki]`. Potem 2240 zł i osobno żelbet 1370 zł | Windows `[wniosek]` |
| **RFEM, RSTAB** | MES i wymiana danych | jak Robot | zbrojenie wymagane i sprawdzenia mówią co innego (R211 w [16c](16c-potrzeby-rynek.md)) `[sprawdzone]` | rok za darmo, bez znaku wodnego, plik otwiera się w wersji płatnej ([Dlubal][dlu]) `[sprawdzone]`. Potem 19 700 i 13 900 zł | nie sprawdzałem |
| **ABC** | płyty i tarcze | jak Robot | nie znalazłem świeżych głosów | bezpłatne wypożyczenie do dyplomu, 3 do 12 miesięcy ([producent][abc]) `[sprawdzone]` | nie sprawdzałem |
| **SOFiSTiK** | mosty, sprężenie | jak Robot | – | za darmo do końca listopada, wydruki ze znakiem wodnym, pliki niezgodne z wersją płatną ([producent][sof]) `[sprawdzone]` | nie sprawdzałem |
| **Abaqus** | nieliniowość, badania | czy model się zniszczył, czy tylko przestał liczyć ([22d](22d-studia-magisterskie-i-wykladowcy.md)) | długa droga do pierwszego wyniku `[wniosek]` | darmowa wersja do 1000 węzłów ([producent][aba]) `[sprawdzone]` | tylko Windows `[sprawdzone]` |
| **Revit, Tekla, AutoCAD** | model, rysunek, zbrojenie na rysunku | nic o nośności, bo jej nie liczą `[wniosek]` | pręty trzeba rysować drugi raz (R225, R237 w [16c](16c-potrzeby-rynek.md)) `[sprawdzone]` | Tekla i Tedds: 365 dni, znak wodny, bez internetu 24 h ([warunki][tek]) `[sprawdzone]` | Revit bez wersji na Maca `[z wyszukiwarki]` |
| **Specbud** | belka z wykazem stali | – | brak skręcania w opisie ([16c](16c-potrzeby-rynek.md)) | bezpłatnie na rok, ale 200 zł kaucji za klucz USB ([FAQ][spec]) `[sprawdzone]`. Potem 890 zł | Windows `[wniosek]` |
| **Konstruktor** | belka, słup, stopa z tabel | – | – | w pakiecie studenckim na rok ([producent][inter]) `[sprawdzone]`. Potem od 585 zł | Windows `[wniosek]` |
| **IDEA StatiCa** | połączenia, detale | – | – | rok za darmo, niekomercyjnie ([producent][idea]) `[sprawdzone]`. Potem od 1750 EUR rocznie | nie sprawdzałem |
| **Mathcad, SMath** | czytelny wzór z jednostkami | nie powie, że wzór jest zły `[wniosek]` | trzeba wszystko napisać samemu ([16b](16b-potrzeby-swiat.md)) | Mathcad ok. 69 USD rocznie, tylko Windows `[z wyszukiwarki]`. SMath za darmo do użytku własnego ([strona][smath]) `[sprawdzone]` | SMath w chmurze działa na Macu ([opinia na stronie][smath]) `[sprawdzone]` |
| **Excel** | zmienisz wszystko w minutę | nie ma rysunku ani ostrzeżeń `[wniosek]` | cudzego arkusza nikt nie sprawdza ([05](05-glosy-branzy.md)) | jest wszędzie | tak |
| **Ftool, GeoGebra** | wykres ramy od ręki, geometria | żelbetu nie ma `[wniosek]` | – | Ftool ma darmową wersję ([strona][ftool]) `[sprawdzone]` | Ftool: Windows i Linux `[z wyszukiwarki]` |

**Wniosek o cenie.** Student ma prawie wszystko za darmo, więc „za darmo” nikogo nie przekona `[wniosek]`. Różnicę może zrobić brak konta, skanu legitymacji, klucza USB i corocznego odnawiania, działanie na Macu i telefonie oraz to, że dostęp nie wygasa po dyplomie `[wniosek]`. Ekran jest na to gotowy, także na telefonie, ale program działa dziś tylko na komputerze, na którym go zainstalowano `[sprawdzone]`. Bez publicznego adresu próg wejścia jest wyższy niż w Soldisie `[wniosek]`.

## 4. Najbliżsi rywale z bliska

### 4.1. Soldis PROJEKTANT

| Co robi dobrze | Czego brakuje do nauki |
|---|---|
| Ramy, kratownice, płyty, ściany, stopy i ławy w jednym programie, żelbet, stal, drewno i mur według Eurokodów i PN ([opis][sol2d]) `[sprawdzone]` | Nie znalazłem metody sił ani innej drogi do sił przekrojowych `[wniosek]` |
| Raport belki ma wzory z podstawionymi liczbami, a nie tylko procenty ([przykład, 7 stron, według PN-B-03264][solrap]) `[sprawdzone]` | Ten raport zaczyna się od tabeli 92 wierszy. Kto uczy się pierwszej belki, nie wie, od czego zacząć `[wniosek]` |
| Własne pręty w dowolnym miejscu przekroju, strefy strzemion, lista warunków z procentem przy belce ([poradnik][ssbelka]) `[sprawdzone]` | Kilka okien nad sobą i kilkanaście poleceń od ramy do wytężenia belki ([poradnik][ssbelka]) `[sprawdzone]` |
| Kombinacje, wiatr, śnieg, podkład DXF, linie wpływu, dynamika `[sprawdzone]` | Nie pokazuje pękania, kolejności „rysa, uplastycznienie, zniszczenie” ani porównania z badaniami `[wniosek]` |
| Asystent AI, który buduje ramę z opisu przez ChatGPT albo Claude ([strona][solai]) `[sprawdzone]` | Wymaga osobnej aplikacji i subskrypcji albo klucza API `[sprawdzone]` |
| Darmowe kursy na wydziale i spotkania o interpretacji wyników: „mało klikania, dużo obserwowania i rozmowy o wynikach” ([aktualności][putakt]) `[sprawdzone]` | – |

**Głosy** ([wątek z lat 2018 i 2019][solf1], [drugi][solf4]) `[sprawdzone]`: ktoś używał go na studiach „do prostych sprawdzeń projektów” i chwali czytelne zebranie obciążeń. Inni piszą, że do prostych obliczeń sprawdza się w pełni, szybko się rozwija i pozwala pisać skrypty w Pythonie. Przeciw: jedna osoba nie umiała się na niego przesiąść z RM-Wina, a druga uznała, że sporo mu brakuje. Nowszych opinii studentów nie znalazłem.

**W czym jest lepszy od nas** `[wniosek]`: we wszystkim, co wykracza poza belkę. Student zrobi w nim cały projekt ramy z semestru 6, a u nas nie. Ma też lata używania, wsparcie i człowieka na miejscu.

### 4.2. mechanikabudowli.pl

Nowy serwis jednej osoby: strony w mapie witryny mają daty od 26.11 do 8.12.2026 ([mapa][mbmap], [o stronie][mbo]) `[sprawdzone]`.

| Co robi dobrze `[sprawdzone]` | Czego brakuje |
|---|---|
| Metoda sił w krokach od 0 do 10, a przy każdym „co liczę” i „dlaczego” ([belka][mbb]) | Bez konta widać tylko kroki do układu podstawowego, po zalogowaniu wzory, a wyniki, wykresy i kontrolę dopiero w Premium `[sprawdzone]` |
| Ułamki zwykłe i litery zamiast liczb, więc zapis jest jak na kartce ([rama][mbr]) | Żelbetu i norm nie ma wcale ([lista kalkulatorów][mbk]) `[sprawdzone]` |
| Belki, ramy, belki ciągłe, kratownice, linie wpływu, ugięcia, przekroje, wyboczenie, skręcanie: 11 kalkulatorów, 36 artykułów, 42 przykłady | Nie znalazłem wariantów dla grupy ani klucza dla prowadzącego `[wniosek]` |
| Wczytanie schematu ze zdjęcia, PDF, arkusz „jeden wykres pod drugim” w Premium: 19,99 zł miesięcznie albo 24,99 zł za 30 dni ([cennik][mbp]) | Za zgodą nagrywa sesje w Microsoft Clarity `[sprawdzone]` |
| Podpory i obciążenia przeciąga się myszą | Rysunek jest płaski i pokazuje siły, a nie to, co dzieje się z belką `[wniosek]` |

Opinii użytkowników nie znalazłem `[z wyszukiwarki]`.

**W czym jest lepszy od nas** `[wniosek]`: w metodzie sił i przemieszczeń, ramach, kratownicach i zapisie na ułamkach. Do projektu z mechaniki budowli student wybierze jego. Nasza przewaga zaczyna się tam, gdzie moment zamienia się w pręty.

### 4.3. Pozostali

| Program | Co umie `[sprawdzone]` | Co to znaczy dla nas `[wniosek]` |
|---|---|---|
| [EduBeam][eb] | darmowy, otwarty, po polsku, bez konta. Belki, ramy i kratownice liczone przy każdej zmianie, model w linku. Losuje zadania i sprawdza odpowiedzi. Nauczyciel [drukuje inny test dla każdego z kluczem][ebfaq] | generator zadań ze statyki już istnieje. Nasz ma sens tylko dla żelbetu |
| [Stabileo][stab] | z kursów Uniwersytetu w Buenos Aires, otwarty, po polsku. Ramy 2D i 3D, płyty, import DXF, IFC i Excela, macierze sztywności krok po kroku. Tryb „nauczyciel daje zadanie w linku” i wymiarowanie żelbetu są według repozytorium [w budowie][stabr], choć strona reklamuje już 31 norm. Strona podaje 4894 użytkowników, z tego 4674 z ostatnich 30 dni. Edytor wymaga logowania przez Google | najgroźniejszy. Za rok może mieć to, co my, dla całych budynków. Publikuje też 143 ostrzeżenia o błędach, a to dobry wzór |
| [EduPanda][ep] | 65 kalkulatorów, w tym rama i MES krok po kroku. Kalkulatory Pro 49, 99 i 149 zł za 8, 31 i 120 dni ([cennik][epc]) | studenci płacą za kroki i za klucz przed kolokwium |
| [Structural Playground][play], Saloniki | darmowe strony do jednego zagadnienia: żelbet według EC2, rdzeń, koło Mohra | najbliższy duchem. Nie ma całej belki |

### 4.4. ChatGPT i inne modele

- W badaniu 200 zadań z kratownic sześć z trzynastu modeli przekroczyło 90%, najlepszy miał 97%, najsłabszy 64,5% ([TrussTutor-Bench][truss]) `[sprawdzone]`.
- Te same modele odrzucały poprawne rozwiązanie, gdy student upierał się, że jest złe, w 1,6 do 50% przypadków `[sprawdzone]`.
- Na jednym kursie statyki w USA odsetek używających AI co tydzień wzrósł w semestrze z 37 do 51% `[sprawdzone]`, w pracy przytoczonej przez to samo badanie.
- W innym badaniu dostęp do GPT-4 poprawił wyniki ćwiczeń, ale późniejszy egzamin bez pomocy wypadł o 17% gorzej. Wersja z podpowiedziami zamiast odpowiedzi prawie usunęła tę stratę `[sprawdzone]`, tak samo z drugiej ręki.
- Zasady Politechniki Poznańskiej z 2024 roku pozwalają prowadzącemu zakazać generatywnej AI na kolokwiach i w samodzielnych projektach, a jej użycie trzeba oznaczać ([uchwała][putai]) `[sprawdzone]`. Strzemię w działaniu jej nie używa, więc nie ma czego oznaczać `[wniosek]`.

## 5. Co ludzie dorabiają sami

To najlepszy ślad luki. Pełniejsza lista dla wykładowców jest w [22d, rozdział 6.4](22d-studia-magisterskie-i-wykladowcy.md).

| Kto | Co zrobił | Czego nie było w programie `[wniosek]` |
|---|---|---|
| Dyplomant, Warszawa | Robot do sił, Mathcad i Excel do żelbetu ([praca][wut]) `[sprawdzone]` | czytelnej drogi od M do prętów |
| Autor encyklopedii dla konstruktorów | darmowy arkusz żelbetu z pełzaniem i metodą nieliniową. Zablokował komórki „w związku z licznymi problemami użytkowników” ([strona][cho]) `[sprawdzone]` | żelbetu, który sam pilnuje, żeby go nie zepsuć |
| Wykładowca, Kraków | arkusze sprawdzające do projektów i małe programy, dziś uruchamiane przez emulator DOS ([22d](22d-studia-magisterskie-i-wykladowcy.md)) `[sprawdzone]` | klucza do dowolnych danych |
| Wykładowca, Gliwice | zestaw małych programów MES do podręcznika z 2001 roku, wciąż do pobrania ([strona][rmt4]) `[sprawdzone]` | narzędzia do jednego zagadnienia |
| Wykładowca, Gliwice | poradnik, jak zrobić linię wpływu w Robocie ([poradnik][cin2]) `[sprawdzone]` | linii wpływu od ręki |
| Uczelnia, Olsztyn | temat dyplomu: napisz program do wymiarowania żelbetu według EC2 i sprawdź go na przykładach ([lista][uwm2]) `[sprawdzone]` | otwartego silnika, od którego można zacząć |
| Studenci za granicą | na GitHubie jest co najmniej kilka programów do belki według EC2, jeden z pracy magisterskiej na Aalto ([repozytorium][aalto]) `[z wyszukiwarki]` | to samo |
| Korepetytor | radzi sprawdzać **każde** zadanie w RM-Winie przed oddaniem ([poradnik][rmblog]) `[sprawdzone]` | sprawdzenia, które mówi też, gdzie jest błąd |
| Rynek | projekt żelbetowy na zamówienie 400 do 600 zł ([cennik][proj]) `[z wyszukiwarki]`, a według studenta 1 do 2 tys. zł (PL103 w [16a](16a-potrzeby-polska.md)) `[sprawdzone]` | zrozumienia. Część kupuje, bo nie umie zacząć |

## 6. Tabela luk

Dowód: **mocny** = kilka niezależnych źródeł, które otworzyłem. **Średni** = jedno takie źródło albo kilka z wyszukiwarki. **Słaby** = wniosek.

### 6.1. Nikt tego nie robi

| Zadanie | Kto i jak dziś | Dlaczego programy nie wystarczają | Co zrobi Strzemię | Dowód |
|---|---|---|---|---|
| **Wyjaśnić, skąd różnica między programem a kartką** | student szuka na forum. Przykład: 15,62 i 12,86 cm², bo Robot policzył w 2,25 m, a nie w środku ([wątek][rsa1]) `[z wyszukiwarki]` | program zna tylko swoje założenia | wpisujesz cudze M i A_s, a program sprawdza po kolei znane powody i mówi, który pasuje | mocny: [16a](16a-potrzeby-polska.md) PL126, PL130, karta z Poznania, 64% wykładowców porównuje rachunek z programem ([ankieta][asee]) `[sprawdzone]` |
| **Zobaczyć, jak ten sam element pęka, i porównać z badaniem** | laboratorium. Absolwent wspomina „20 osób obserwuje, jak pęka betonowa kostka” ([wywiad][headd]) `[sprawdzone]` | Abaqus wymaga semestru, Robot i Soldis tego nie pokazują `[wniosek]` | jest: Próba i strona „Dokładność programu” | średni: wywiad, warsztaty PEKABEX `[sprawdzone]` |
| **Zadania z żelbetu z innymi danymi dla każdego i kluczem** | tabele i arkusze robione ręcznie ([22d](22d-studia-magisterskie-i-wykladowcy.md)) | EduBeam robi to tylko dla statyki | numer z listy daje belkę, prowadzący dostaje klucz z krokami | mocny `[sprawdzone]` |

Ile daje każdy powód, na belce 6 m z g = 25 i q = 20 kN/m, A_s = 16,2 cm² `[policzone]`: kombinacja 6.10 zamiast 6.10a i 6.10b +10,9%, brak ciężaru własnego −7,8%, moment w 2,25 m zamiast w środku −6,3%, otulina większa o 10 mm +5,1%, γ_C 1,5 zamiast 1,4 +1,2%. Każdy da się więc rozpoznać po wielkości, a kombinacja waży dziewięć razy więcej niż γ_C, o który kłócą się fora `[wniosek]`.

### 6.2. Robią to, ale źle

| Zadanie | Kto i jak dziś | Dlaczego nie wystarcza | Co zrobi Strzemię | Dowód |
|---|---|---|---|---|
| **Zrozumieć belkę na podatnej podporze** | w Robocie „znika” moment nad podciągiem. Ludzie podnoszą belkę do 1,5 m (PL072) albo mnożą sztywność przez dziesięć (S084, S085) | program liczy dobrze, ale nie mówi, dlaczego | jest: podpora sprężysta i „Policz z belki pod spodem” | mocny: [16a](16a-potrzeby-polska.md), [16b](16b-potrzeby-swiat.md). W Częstochowie to punkt projektu ([sylabus][pcz]) `[sprawdzone]` |
| **Przejść od momentu do prętów jak na zajęciach** | Mathcad i Excel obok programu | Robot daje samo pole stali, Soldis długi raport | jest, ale na końcu widoku Obliczenia | mocny: [22c](22c-studia-konstrukcje-betonowe.md) `[sprawdzone]` |
| **Zobaczyć, co zmienia jedna decyzja** | nowy model i nowe obliczenia | tylko około 27% wykładowców w ankiecie używa programu, żeby pokazać wpływ cech konstrukcji, a 91% do sprawdzania rachunków ([ankieta][asee]) `[sprawdzone]`. Wykładowców było 16, a procenty pasują do 11 odpowiedzi, czyli 3 i 10 osób `[wniosek]` | jest: wszystko reaguje na przeciąganie | średni |
| **Ocenić gotowy projekt** | absolwent: 50 stron, które prowadzący „kartkują bez dokładnego sprawdzania” ([wywiad][headd]) `[sprawdzone]`. W Poznaniu karta mówi, że prowadzący nie sprawdza obliczeń ([22d](22d-studia-magisterskie-i-wykladowcy.md)) | wydruk z programu nie wskazuje błędu | jedna strona: wariant, wynik studenta, wynik programu, pierwszy krok, który się różni | średni |

### 6.3. Robią to dobrze, zostawmy

| Zadanie | Kto | Dowód |
|---|---|---|
| Rama, kratownica, ruszt, budynek 3D | Robot, RFEM, Soldis, a w przeglądarce EduBeam i Stabileo | mocny `[sprawdzone]` |
| Metoda sił i przemieszczeń krok po kroku | mechanikabudowli.pl, EduPanda | mocny `[sprawdzone]` |
| Płyty, tarcze, ściany, stropy płaskie | Robot, ABC, Soldis | mocny `[sprawdzone]` |
| Model BIM i rysunek | Revit, Tekla, AutoCAD | mocny `[sprawdzone]` |
| Stal, drewno, połączenia | Robot, Soldis, IDEA | średni `[sprawdzone]` |
| Dowolny własny wzór | Excel, Mathcad, SMath | mocny, [16c](16c-potrzeby-rynek.md) |

**Co z ramami, o które prosi zleceniodawca** `[wniosek]`: w Poznaniu projekt semestru 6 to rama żelbetowa, a słupa wymaga 13 z 17 uczelni ([22c](22c-studia-konstrukcje-betonowe.md)). Dlatego warto dodać **słup z krzywą M-N, stopę, a potem prostą ramę płaską jako źródło sił dla rygla i słupa**. Rama 3D, kratownica i tarcza niech wchodzą z pliku albo z tabeli.

## 7. Trzy sceny na spotkanie, po 3 minuty

### Scena 1. „Gdzie pęknie?” Gotowa dziś

Dwie belki 300 × 500 mm, 6 m, siła 1,5 m od podpory. Różnią się tylko strzemionami. Najpierw sala zgaduje, potem przycisk „Dokładaj obciążenie”.

| | Bez strzemion | Ze strzemionami |
|---|---|---|
| Siła zniszczenia | 152 kN | 235 kN |
| Ostrzeżenie | brak: po rysie od razu pęka | najpierw płyną pręty |
| Ugięcie przy pęknięciu | 14 mm | 47 mm |

`[sprawdzone]` na ekranie. Dlaczego zadziała: uczy odróżniania kruchego od ciągliwego, a na wydziale studenci właśnie niszczą własną belkę `[wniosek]`. Dobre zakończenie: „podajcie wymiary belki z warsztatów, a zapiszemy przewidywanie przed badaniem”.
**Ryzyko:** średni błąd przewidywania to dziś 9,4% przy zginaniu i 10 do 12% przy ścinaniu ([21](21-dokladnosc-przewidywania.md)) `[sprawdzone]`. Trzeba to powiedzieć, zanim zapyta wykładowca.

### Scena 2. „Dlaczego w Robocie zniknął moment nad podciągiem?” Gotowa dziś

Żebro 2 × 5 m, g = 12 i q = 10 kN/m. Zmieniamy podporę B ze sztywnej na sprężystą i liczymy ją z podciągu o rozpiętości 6 m.

| Podpora B | Moment nad nią, kNm | Największy w przęśle, kNm |
|---|---:|---:|
| sztywna, jak na kartce | −103 | 67 |
| podciąg 400 × 1500 | −100 | 68 |
| podciąg 400 × 900 | −89 | 72 |
| podciąg 350 × 600 | −53 | 84 |
| podciąg 300 × 500 | −12 | 99 |

`[policzone]`, przebieg na ekranie `[sprawdzone]`. Liczby powtarzają głos z forum z 2008 roku: dopiero przy belce wysokiej na 1,5 m wynik wygląda jak oczekiwany (PL072). Wykładowca dostaje w minutę odpowiedź na pytanie, które słyszy co roku `[wniosek]`.
**Czego brakuje:** podciąg jest tu prostokątem bez płyty, więc prawdziwy będzie sztywniejszy. Tego samego układu nie policzyłem w Robocie, a trzeba to zrobić przed spotkaniem. Najlepiej wczytać go z pliku `.str` (rozdział 8).

### Scena 3. „Trzydzieści żeber, trzydzieści kluczy” Niegotowa

Prowadzący ustawia zakresy: rozpiętość, obciążenie, klasa betonu. Dostaje 30 tematów do druku, klucz z krokami i link dla każdego numeru z listy.
**Czego brakuje:** formatu zadania, generatora i otwierania belki z linku `[sprawdzone]`. Prototyp z [22d](22d-studia-magisterskie-i-wykladowcy.md) zrobił 240 wariantów z kluczem w 1,5 s, więc praca jest średnia. Do czasu zbudowania mówimy o niej, ale nie pokazujemy `[wniosek]`.

### Co naprawić, zanim ktoś z żelbetu usiądzie do programu

0. **Publiczny adres.** Serwer odmawia innym komputerom, a wszystkie zapisane belki leżą na jednej wspólnej liście: druga przeglądarka widzi cudze i może je usunąć `[sprawdzone]`. Na zajęcia belki muszą zostać w przeglądarce studenta albo w pliku `[wniosek]`.
1. **Moment w licu podpory.** Dziś program odrzuca żebro, które wykładowca uznaje za dobre: 194,9 kNm w osi zamiast 162 w licu ([22c](22c-studia-konstrukcje-betonowe.md)) `[sprawdzone]`. To zniszczyłoby spotkanie w pierwszej minucie `[wniosek]`.
2. **Obwiednia od razu na Wykresach** ([22c](22c-studia-konstrukcje-betonowe.md)) `[sprawdzone]`.
3. **Pierwszy przykład w galerii z ich zajęć:** żebro stropu płytowo-belkowego. Dziś galeria ma 14 belek i żebra wśród nich nie ma `[sprawdzone]`.

## 8. Współpraca zamiast zastępowania

Praca: mała = jeden moduł, średnia = moduł i ekran, duża = kilka modułów.

| Format | Co wiadomo | Po co nam | Praca, zalecenie `[wniosek]` |
|---|---|---|---|
| **Plik `.str` z Robota** | zwykły tekst z polskimi słowami: węzły, elementy, podpory, zwolnienia, obciążenia. Autor poradnika uprzedza, że nie zawiera wszystkiego ([przykład belki, s. 17][cin1]) `[sprawdzone]` | belka ciągła z Robota otwiera się w Strzemieniu | mała dla belki, średnia dla ramy. **Zrobić pierwsze** |
| **Tabela wklejona ze schowka** | RFEM zapisuje tabele do Excela i CSV ([instrukcja][rfemtab]) `[z wyszukiwarki]`. Z Robota i Soldisa trzeba sprawdzić | siły M, V, N z dowolnego programu, a u nas przekrój i pręty | mała. **Zrobić drugie**, działa dla każdego programu |
| **Belka w linku** | tak robią EduBeam i Stabileo `[sprawdzone]` | zadanie, pomoc, slajd | mała, potrzebna też do sceny 3 |
| **DXF** | rysunek prętów już zapisujemy `[sprawdzone]` | AutoCAD, Revit | jest. Dodać obrys przekroju z DXF |
| **SAF** | otwarty format w Excelu. W tabeli z 2022 roku 20 programów, między innymi SCIA, Dlubal, AxisVM i SOFiSTiK. Robota i Soldisa tam nie ma ([tabela][saf]) `[sprawdzone]` | ramy i siły z RFEM | średnia, po słupie i ramie |
| **IFC z prętami** | prośba o zbrojenie w Revicie ma 684 głosy (R237 w [16c](16c-potrzeby-rynek.md)) `[sprawdzone]` | belka z prętami w Revicie i Tekli | średnia, później |
| **IFC jako model obliczeniowy** | odpowiedź na forum Autodesk: IFC „is not the preferred data exchange format for Robot” ([wątek][ifcr]) `[z wyszukiwarki]` | – | nie robić |
| **Plik `.rtd` i API Robota** | `.rtd` jest binarny i zależy od wersji ([poradnik][cin1]) `[sprawdzone]`. API wymaga zainstalowanego Robota `[z wyszukiwarki]` | – | nie robić |

**Droga „z Robota do zrozumienia”** `[wniosek]`: zapisz w Robocie jako `.str`, upuść plik na belkę, wpisz A_s z Robota. Program pokaże swoje A_s i pierwszy powód różnicy. Tego dziś nie robi nikt, a Robotowi nic nie odbiera.

## 9. Czego nie robić

| Pomysł | Dlaczego przegra `[wniosek]` |
|---|---|
| Edytor ram i budynków 3D | Robot i Soldis są darmowe dla studenta, a Stabileo robi to w przeglądarce |
| Płyty i tarcze MES | lata pracy, a na studiach tarcza nie jest projektem w żadnej z 17 uczelni ([22c](22c-studia-konstrukcje-betonowe.md)) |
| Model BIM | nie liczy się na zajęciach z żelbetu, a Revit jest za darmo |
| Stal, drewno, połączenia według norm | osobne normy i silni konkurenci. Wystarczy własne E i f do zadań z wytrzymałości ([22a](22a-studia-wytrzymalosc.md)) |
| Kalkulator metody sił dla każdej ramy | mechanikabudowli.pl i EduPanda są dalej. U nas najwyżej dla belki, na której potem leżą pręty |
| Asystent AI i belka ze zdjęcia | mają to Soldis, Stabileo, EduPanda i mechanikabudowli.pl, a prowadzący może AI zakazać |
| Gotowy projekt jednym przyciskiem | to jest towar z ogłoszeń. Wykładowca zobaczy w nim ściąganie |
| Dziennik ocen i konta studentów | wchodzą dane osobowe i konkurencja z eKursami |

## 10. Co powie wykładowca i co odpowiedzieć

| Zastrzeżenie | Uczciwa odpowiedź |
|---|---|
| **Kto odpowiada za wynik?** | Student i prowadzący, tak jak przy Robocie. Program nie był oceniany przez osobę z uprawnieniami i mówi to w README `[sprawdzone]` |
| **Skąd wiem, że liczy dobrze?** | Strona „Dokładność programu”: 165 belek wobec bibliotek innych autorów, przykłady z książek, 1238 belek z laboratoriów i lista 9 otwartych błędów `[sprawdzone]`. Najlepiej dać prowadzącemu kwadrans na własną belkę `[wniosek]` |
| **Moja metoda jest inna** | To prawda. Dziś różni się między innymi moment w licu, wartość f_yd i ugięcie ([22c](22c-studia-konstrukcje-betonowe.md)) `[sprawdzone]`. Różnice trzeba pokazać na liście, a nie ukrywać `[wniosek]` |
| **Studenci będą ściągać** | Już dziś mogą, z Robota, ChatGPT albo ogłoszenia. „Krok po kroku” zakrywa wyniki `[sprawdzone]`. Uczciwie: inne dane dla każdego zmniejszyły różnicę między pracą domową a egzaminem o 38 do 71%, ale przez niższe oceny z domu, a egzaminów istotnie nie poprawiły ([badanie][front]) `[sprawdzone]`. Obrona zostaje potrzebna `[wniosek]` |
| **Dane studentów** | Do użycia belki nie trzeba konta ani nazwiska `[sprawdzone]`. Temat rozpoznaje się po numerze z listy, którą ma tylko prowadzący `[wniosek]`. Dziś jednak nie wolno postawić jednego serwera dla grupy, bo każdy zobaczyłby wszystkie nazwy belek `[sprawdzone]`. Belki trzeba trzymać w przeglądarce `[wniosek]`. Gdy zewnętrzna firma przetwarza dane studentów, uczelnie wymagają umowy powierzenia ([UW][uw]) `[z wyszukiwarki]` |
| **Jaka licencja?** | Dziś żadna: kod jest publiczny, ale repozytorium nie ma pliku licencji `[sprawdzone]`, więc uczelnia nie wie, na jakich prawach go używa `[wniosek]`. **To trzeba rozstrzygnąć przed spotkaniem**, choćby jednym zdaniem o bezpłatnym użyciu na zajęciach |
| **Kto to utrzyma za trzy lata?** | Na razie jedna osoba, i trzeba to powiedzieć `[wniosek]`. Zabezpieczenie: zadanie to plik, program działa bez internetu, kod jest dostępny |
| **Mamy Soldisa i Robota** | I niech zostaną. Pokazujemy plik z Robota otwarty u nas `[wniosek]` |
| **Norma się zmienia** | PN-EN 1992-1-1:2008 wolno stosować do 31.03.2028 ([16a](16a-potrzeby-polska.md)) `[sprawdzone]`. Druga generacja Eurokodu jest do zrobienia i trzeba podać plan `[wniosek]` |

## 11. Głosy przeciw całemu pomysłowi

1. **Studia mają uczyć programów z biur.** Absolwent z Wrocławia pisał w 2014 roku, że 1 do 2 projektów ręcznych wystarczy, a reszta powinna być w programach ([forum][polwro]) `[sprawdzone]`. Strzemienia nie ma w żadnym ogłoszeniu o pracę, a Robot jest w 46% ofert ([16a](16a-potrzeby-polska.md)) `[sprawdzone]`.
2. **Kolejny program to kolejna rzecz do nauki.** Około 71% wykładowców w ankiecie było przeciw uczeniu komercyjnych programów do wymiarowania ([ankieta][asee]) `[sprawdzone]`. Nowe narzędzie musi więc zmieścić się w trzech minutach wykładu `[wniosek]`.
3. **Kroki zabijają myślenie.** Przy podobnej aplikacji w USA część studentów czekała, aż wyprowadzi za nich wzory, zamiast przewidywać zachowanie belki ([praca o SAIL][sail]) `[sprawdzone]`. Dlatego pytanie ma stać przed wynikiem `[wniosek]`.
4. **Sam żelbet to mało.** Belkę ma 14 z 17 uczelni, ale na dwóch semestrach ([22c](22c-studia-konstrukcje-betonowe.md)) `[sprawdzone]`. Przez resztę studiów Strzemię będzie pomocą, a nie głównym programem `[wniosek]`.
5. **Stabileo rośnie szybciej.** Powstało w marcu 2026, a w grudniu ma 16 języków ([repozytorium][stabr]) `[sprawdzone]`. Przewaga w żelbecie jest czasowa `[wniosek]`.

## 12. Co zrobić przed spotkaniem

Kolejność `[wniosek]`:

1. Publiczny adres bez konta, z belkami trzymanymi w przeglądarce i w pliku.
2. Moment w licu i obwiednia od razu (tanie, chronią przed kompromitacją).
3. Licencja albo zdanie o użyciu na zajęciach.
4. Import belki z `.str` i „Porównaj z wynikiem z innego programu”.
5. Belka w linku i generator zadań z kluczem.
6. Sprawdzenie sceny 2 w prawdziwym Robocie.
7. Kontakt z prowadzącymi warsztaty PEKABEX i propozycja przewidywania przed badaniem. Dopiero potem rozmowa z zakładem mechaniki.
8. Potem słup, stopa i rama płaska według [22c](22c-studia-konstrukcje-betonowe.md).

## 13. Czego nie wiem

- **Karty z Poznania.** Serwer przestał odpowiadać w trakcie pobierania. Przejrzałem około 120 plików kart z różnych lat, ale I stopień jest niepełny. Karty Komputerowego wspomagania projektowania nie otworzyłem.
- **Prawdziwy Robot i Soldis.** Nie uruchamiałem ich. Opis opiera się na instrukcjach, raportach i zrzutach.
- **Fora Autodesk** odmówiły (403), więc oba wątki o zbrojeniu znam z wyszukiwarki.
- **Reddit, Wykop, YouTube.** Wyszukiwarka nie dała wątków studentów budownictwa o programach. Polskie głosy o Soldisie są z lat 2017 do 2019.
- **Wykaz sal w Poznaniu** jest z 2021 roku, a strona laboratorium nie ma daty.
- **Żaden wykładowca jeszcze tego nie widział.** Jedna rozmowa da więcej niż ten raport.

[kb1]: https://put.poznan.pl/cards/2026_2027/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/5/Konstrukcje%20betonowe%20I%20(KB1).pdf
[kb2]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20pierwszego%20stopnia/6/Konstrukcje%20betonowe%20II%20(KB2).pdf
[mk]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/1/Metody%20komputerowe%20(MK).pdf
[an]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/2/Analiza%20numeryczna%20(AN).pdf
[nsp]: https://put.poznan.pl/cards/2025_2026/Budownictwo/stacjonarne/studia%20drugiego%20stopnia/Konstrukcje%20budowlane/3/przedmioty%20obieralne/Nowoczesne%20sposoby%20projektowania%20hal%20wielkopowierzchniowych%20(NSPHW).pdf
[putn]: https://put.poznan.pl/karty-ects/2026_2027/Budownictwo/niestacjonarne/studia%20pierwszego%20stopnia
[putbp]: https://put.poznan.pl/cards/2023_2024/Budownictwo/niestacjonarne/studia%20pierwszego%20stopnia/8/Budownictwo%20przemys%C5%82owe%20(BP).pdf
[lab]: https://wilit.put.poznan.pl/node/3925
[putsw]: https://wilit.put.poznan.pl/sites/default/files/2021-10/Oprogramowanie_Budownictwo.pdf
[putakt]: https://wilit.put.poznan.pl/node/3908
[putai]: https://architektura.put.poznan.pl/sites/default/files/2025-02/Zasady%20stosowania%20AI%20-%20PP.pdf
[pek]: https://fcte.put.poznan.pl/instytut-budownictwa-aktualnosci
[fluid]: https://www.fluid-desk.com/bim-forum-2026-pl/
[pwrn]: https://bip.pwr.edu.pl/d/BGBUKOTtQKxVvBFh6GDxYBxZIRH54QU8OS39DQQpVVm8QRQxpXhsJFXkSGQcBBxNZBURFcXtfVR8/budownictwo_i_nst.pdf
[pwrlab]: https://wbliw.pwr.edu.pl/pracownicy/zei/laboratoria-komputerowe-wbliw
[upwr]: https://bip.upwr.edu.pl/download/UyNDk7Aix8AkQQeHpOZn4seCpsaEZMYzMrJgY_eRUyMkN1OWdSajlBawtzMhEnO0ImfHxlRlZjbWw1CCp4FTIyQ3U5b1d4I0E3W289BjImfio6ZH0CEi4vOmdFb20rLz5DdTkwDiRwEEdWbCobLip-O2sCcFI8bjEiGUYpeDk4JAg_bz8IJklMIkksbihrdygTN2wDS0JtYygsBSg_cHk0FCt0IQkhdhdsFkN1Ky0Qbjt3LjYBDh5sETYdLH4gNDgAPXUzOGVKE2kWeyoVKRBuO206NgsXbzEqI0thPyY6OAZtIXQXJDce/budownictwo_-_i_stopien_-_stacjonarne_-_program_studiow.pdf
[pgrobot]: https://ects.pg.edu.pl/en/subjects/402712/card.pdf
[pgpka]: https://backend.deqar.eu/reports/PKA/20181126_1454_gdansk_raport.pdf
[slmk]: https://www.polsl.pl/rb/wp-content/uploads/sites/56/2025/11/2025_BudB-BMIP_NM2MEKTK19_Metody-komputerowe-w-teorii-konstrukcji.pdf
[cin1]: http://repolis.bg.polsl.pl/Content/69132/REPO-78206_-_Wprowadzenie-do-prog_0000.pdf
[cin2]: http://repolis.bg.polsl.pl/Content/76767/REPO-86316_-_Praktyczny-poradnik-.pdf
[pcz]: https://wb.pcz.pl/fcp/aGBUKOQtTKlQhbx08SlkTUQdLUWRuHQwFDBoIVURNWHRQFVZpCFghUHcKVigEQUw/239/public/wydzialy/programy_studiow/sylabusy_s2_bim.pdf
[uth]: https://www.uth.edu.pl/files/uth/planowanie/RS_Budownictwo_UTH2025-sig.pdf
[sggw]: https://bip.sggw.edu.pl/attachments/10667/download
[uwm1]: https://wg.uwm.edu.pl/sites/default/files/public/uploads/others/prac_dyp/18_19/ssps_b.pdf
[uwm2]: https://wg.uwm.edu.pl/sites/default/files/public/uploads/others/prac_dyp/IB_ZMiKB-SNDS_2.pdf
[wut]: https://repo.pw.edu.pl/seam/resource/rest/download/WUTc684b9bb6bda4108a0846ae0105b3e17
[rmt4]: https://www.polsl.pl/rmt4/do-pobrania/
[cho]: https://chodor-projekt.net/encyclopedia/belki-zelbetowe/
[aalto]: https://github.com/Igert24/BeamReinforcementCalculation
[proj]: http://projektowniawbliw.cba.pl/?page=cennik
[rsa1]: https://forums.autodesk.com/t5/robot-structural-analysis-forum/required-reinforcement-for-a-beam/td-p/7543383
[rsa2]: https://forums.autodesk.com/t5/robot-structural-analysis-forum/calculation-note-for-the-required-reinforcement/td-p/8045628
[rsa27]: https://www.autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/System-requirements-for-Autodesk-Robot-Structural-Analysis-Professional-2027.html
[ifcr]: https://forums.autodesk.com/t5/robot-structural-analysis-forum/robot-ifc-file-import/td-p/6216804
[licpl]: https://license.pl/blog/robot-structural-analysis-cena
[rmblog]: https://www.dobrykorepetytor.pl/blog/jak-sprawdzic-zadanie-przy-pomocy-programu-rm-win
[rmpob]: https://www.rm-win.pl/pobierz
[dlu]: https://www.dlubal.com/en/education/free-structural-analysis-software-for-students/free-structural-analysis-software-for-students
[rfemtab]: https://www.dlubal.com/en/downloads-and-information/documents/online-manuals/rfem-6-interfaces/004034
[abc]: http://www.pro-soft.gliwice.pl/
[sof]: https://www.sofistik.com/en/downloads/educational-version
[aba]: https://www.3ds.com/edu/education/students/solutions/abaqus-le
[tek]: https://www.tekla.com/solutions/campus/student-subscription
[spec]: https://www.specbud.pl/faq
[inter]: https://www.intersoft.pl/index.php?programy-dla-budownictwa=studenci
[idea]: https://www.ideastatica.com/educational-license
[smath]: https://smath.com/en-US/
[ftool]: https://portal.ftool.com.br/
[solst]: https://www.soldis.com.pl/pl/studenci/
[solcen]: https://www.soldis.com.pl/pl/cennik-programu/
[solpob]: https://www.soldis.com.pl/pl/pobierz/
[sol2d]: https://www.soldis.com.pl/pl/soldis-projektant/2d/
[solrap]: http://www.soldis.com.pl/wp-content/uploads/2015/10/example_raport_12.pdf
[solai]: https://www.soldis.com.pl/pl/ai_assistant/
[ssbelka]: https://soldis-school.pl/docs/soldis-2d/hala-portalowa-zelbetowa/hala-zelbetowa-zbrojenie-belki/
[solf1]: https://web.archive.org/web/2023/http://www.konstruktorbudowlany.fora.pl/hyde-park,18/program-soldis-projektant,14241.html
[solf4]: https://web.archive.org/web/2023/http://www.konstruktorbudowlany.fora.pl/soldis-projektant,65/soldis-vs-rmwin,12965.html
[mbmap]: https://mechanikabudowli.pl/sitemap.xml
[mbo]: https://mechanikabudowli.pl/o-stronie
[mbb]: https://mechanikabudowli.pl/belka
[mbr]: https://mechanikabudowli.pl/rama
[mbk]: https://mechanikabudowli.pl/kalkulatory
[mbp]: https://mechanikabudowli.pl/premium
[eb]: https://www.edubeam.app/pl/
[ebfaq]: https://www.edubeam.app/faq/
[stab]: https://stabileo.com/pl/
[stabr]: https://github.com/lambdaclass/stabileo
[ep]: https://edupanda.org/pl/kalkulatory
[epc]: https://edupanda.org/pl/cennik
[play]: https://rclab-auth.github.io/structural-playground/
[truss]: https://arxiv.org/pdf/2610.38917
[asee]: https://peer.asee.org/to-teach-to-leverage-or-to-exclude-structural-software-in-analysis-and-design-classes.pdf
[sail]: https://peer.asee.org/47985.pdf
[front]: https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2026.2000404/pdf
[headd]: https://headdivided.pl/budownictwo-czy-warto-wywiad-z-mikolajem/
[polwro]: https://polwro.com/t,opinia-o-budownictwie-na-pwr-o-branzy-absolwent-radzi,24158
[saf]: https://github.com/StructuralAnalysisFormat/StructuralAnalysisFormat-Doc/blob/master/docs/getting-started/who-supports-saf.md
[uw]: https://odo.uw.edu.pl/2020/04/27/zajecia-zdalne-najczesciej-pojawiajace-sie-pytania/
