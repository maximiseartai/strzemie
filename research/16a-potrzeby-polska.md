# 16a. Potrzeby branży: Polska

Stan na 30.12.2026. Dane: [`dane/potrzeby-polska.json`](dane/potrzeby-polska.json), numery PL001-PL158.
Uzupełnia [`05-glosy-branzy.md`](05-glosy-branzy.md) i nie powtarza tamtych wypowiedzi.

## 10 ustaleń, które zmieniają produkt

1. **Norma i załącznik muszą stać przy każdym wyniku.** Polska PN-EN 1992-1-1:2008 jest wycofana od 17.05.2024. Zastąpiła ją wersja z 2024 r., na razie po angielsku `[sprawdzone]` ([sklep PKN](https://sklep.pkn.pl/pn-en-1992-1-1-2008p.html)). Stary załącznik krajowy wolno stosować tylko ze starą edycją, a okres przejściowy kończy się 31.03.2028 `[sprawdzone]` ([PKN](https://www.pkn.pl/normalizacja/sektory-normalizacji/budownictwo-i-konstrukcje-budowlane/eurokody)). Notka ma podawać edycję, załącznik i datę.
2. **Przełącznik γc 1,4 / 1,5 z różnicą na ekranie.** Projektanci kłócą się o tę jedną liczbę i część z nich świadomie liczy na 1,5 (PL120, PL121, PL122). Program powinien pokazać oba wyniki obok siebie.
3. **Tryb "ile uniesie ta belka" jako drugie wejście, nie jako dodatek.** W prawdziwej ekspertyzie wynikiem jest dopuszczalne obciążenie 5,3 kN/m² i wskazany pręt, który o tym decyduje (PL110, PL111). Autorzy zrobili to programem Specbud, wpisując zbrojenie z archiwalnego projektu.
4. **Założenie, które zmienia wynik, pokazać obok wyniku.** Spór o 2% zbrojenia minimalnego trwał kilka dni, bo program po cichu przyjął odchyłkę otulenia 10 mm (PL126, PL127). W innym teście każdy z trzech programów inaczej rozumiał rozpiętość 6 m (PL131).
5. **Zmiana liczby prętów ma od razu zmieniać naprężenia.** Wątek "3,7 pręta wyszło, dałem 4, jakie mam naprężenie?" ma co najmniej dwie strony i nie kończy się odpowiedzią (PL017, PL018, PL019).
6. **Skręcanie to luka na rynku małych programów.** Oficjalne opisy Specbud Belka EN i RM-Zelb-1992 wymieniają zginanie i ścinanie, a skręcania nie `[sprawdzone]`. Robi je arkusz za 199 zł, ale tylko dla przekroju prostokątnego. Ludzie skręcanie pomijają, bo "szkoda na to czasu" (PL076, PL077).
7. **Punktem odniesienia jest cena około 160-890 zł netto, a nie 14 000 zł.** Tyle kosztuje dziś w Polsce sam program do belki, zapłacony raz. Robot za około 14 000 zł rocznie konkuruje o inne zadanie.
8. **Licencja na zawsze i praca bez konta to argumenty sprzedażowe.** Niechęć do wynajmu wraca od 2011 do 2021 roku (PL034, PL139, PL147, PL148, PL153).
9. **Dowód poprawności na widoku.** O darmowym kalkulatorze belki napisano: projektant i tak policzy ręcznie, "chyba że to będzie mieć jakiś certyfikat" (PL116). Jeden z użytkowników sam porównał tę samą belkę w trzech programach (PL130). Taką stronę powinniśmy mieć gotową.
10. **Tryb nauki zaczynać od wykresu momentów i szkicu prętów.** Szefowie biur mówią, że absolwent nie rysuje wykresu belki swobodnie podpartej i nie umie z wykresu naszkicować zbrojenia (PL010, PL011, PL104).

## Jak czytać dowody

| | |
|---|---|
| Wszystkie wypowiedzi | 158 |
| Otwarte lub z archiwum, cytat potwierdzony skryptem co do słowa `[sprawdzone]` | 152 (65 otwartych, 87 z archiwum) |
| Tylko streszczenie wyszukiwarki, bez cytatu `[wyszukiwarka]` | 6 (PL151-PL156), słabszy dowód |
| Miejsca | 21 |
| Wydźwięk | skargi 114, neutralne 33, zadowolenie 11 |
| Siła | 3 (blokuje pracę albo ktoś płaci): 21, siła 2: 90, siła 1: 47 |

Zastrzeżenia, które osłabiają wnioski:

- **Ponad połowa głosów (90) pochodzi z jednego forum**, konstruktorbudowlany.fora.pl. 84 cytaty stamtąd napisało 55 różnych osób.
- **Dane są stare.** Tylko 38 wypowiedzi jest z lat 2020-2026. Najwięcej jest z 2010 i 2014 roku. Kopie archiwalne nowszych wątków zwykle nie istnieją.
- Część skarg jest już nieaktualna. Specbud i RM-WIN mają dziś Eurokody, a członkowie izby mają normy za darmo ([opis](https://uprawnieniabudowlane.pl/darmowe-normy-dla-czlonkow-piib-i-iarp/)) `[sprawdzone]`.
- To nie jest ankieta. Rolę autora wywnioskowałem z treści. Na forach częściej piszą niezadowoleni.
- Wybór wątków był mój: szukałem belek, programów, norm i pracy, więc te tematy są zawyżone.

Najuczciwsza miara to tytuły zarchiwizowanych wątków, bo nie zależy od mojego wyboru `[sprawdzone]`:

| Tytuł zawiera | Dział "Robot", 505 tytułów | Dział "Konstrukcje żelbetowe", 172 tytuły |
|---|---|---|
| płyta, strop | 7,3% | 28,5% |
| belka, podciąg, nadproże | 6,5% | 8,7% |
| zbrojenie | 3,4% | 15,7% |
| błąd, problem, dziwne wyniki | 8,7% | 0,6% |
| kombinacje, obwiednie | 4,0% | 0% |
| ugięcie, rysy, skurcz | 2,2% | 4,1% |
| ścinanie, skręcanie, przebicie | 1,0% | 7,0% |

Wniosek przeciwny do naszego założenia: polski konstruktor częściej pyta o płytę i strop niż o belkę. Belka jest dla niego częścią stropu.

## Odpowiedzi na pytania zlecenia

**Jak wygląda dzień i gdzie ucieka czas?**
Większość ofert pracy (86%) mówi o rysunkach i dokumentacji, a 29% wprost o obliczeniach statycznych lub wytrzymałościowych. Czas zabierają kolejno: rysunek i wykaz stali (PL035, PL080, PL087), wpisywanie tego samego w dwóch programach (PL024, PL084), zmiany i terminy "na wczoraj" (PL097). Połowa badanych inżynierów z uprawnieniami pracuje z nadgodzinami (33,2% + 13,3% + 3,5%, próba 3306, wszystkie branże) `[sprawdzone]` ([raport PIIB](https://www.piib.org.pl/images/stories/aktualnosci/2026-02/PIIB_raport_wynagrodzenia.pdf)). Nie znalazłem polskiego pomiaru, ile minut zajmuje jedna belka.

**Czego nie ufa w programach?**
Wartościom domyślnym (PL126), cichym brakom (PL055, PL124), belce w modelu 3D (PL072, PL073, PL145), obliczaniu rys (PL027) i swojej własnej pomyłce w schemacie (PL022).

**Dlaczego wciąż Excel i Mathcad?**
Excel jest pod ręką, daje się zmienić i nic nie kosztuje (PL001). Mathcad i SMath wygrywają czytelnością wzoru (PL002). Oba mają znane wady: arkusz może zmienić każdy w biurze (PL004), nie da się go łatwo wkleić do opisu (PL003), a autor po dwóch latach sam nie ręczy za liczby (PL123). Najtańszy polski program do belki też jest zabezpieczonym plikiem Excela i wymaga zainstalowanego Excela `[sprawdzone]`.

**Co boli w Eurokodach po polsku?**
Reguły rozrzucone po tablicach i uwagach, na przykład klasa S do otulenia (PL013, PL014, PL015), brak gotowych receptur (PL060), słabo wykorzystany załącznik krajowy: 19 z 53 parametrów wiatru i 3 z 20 dla kominów (PL094). Nowe: polska wersja wycofana, następca po angielsku za 590,50 zł netto i bez polskiego załącznika `[sprawdzone]`. To najbliższa duża zmiana dla każdego użytkownika.

**Co jest inne niż za granicą?**
Niższy γc (1,4), stare normy PN-B nadal w użyciu przy budynkach istniejących (PL061, PL062), dominacja firm jednoosobowych, sprzedaż na własność. Za załączniki innych krajów płaci się w Specbudzie osobno (490 zł), a jeden konstruktor nie dostał ich od polskiego oddziału producenta w ogóle (PL095).

**Co mówi osoba oceniająca stary budynek?**
Potrzebuje narzędzi "prostych i szybkich" (PL064). Pyta, ile brakuje nośności (PL142), a wynik podaje jako dopuszczalne obciążenie (PL110). Boi się, że dobry element nie przejdzie według nowej normy (PL061). Inwestorzy dodają brak dokumentacji i sprzeczne opinie (PL113, PL114, PL115).

**Czego chce student przed kolokwium i kandydat przed uprawnieniami?**
Student chce sprawdzić własne obliczenia, a nie dostać gotowe (PL041), i przeżyć projekty po około 150 stron (PL102). Część osób projekty kupuje za 1-2 tys. zł (PL103). Kandydat na uprawnienia walczy z ustawami i odpowiedziami ustnymi (PL070, PL071), a nie z belką. To osobny produkt i nie powinniśmy w niego wchodzić.

**Za co płacą, a za co nie?**
Płacą jednorazowo za małe moduły, za rysunek DXF, za raty. Nie chcą płacić abonamentu ani za pakiet, z którego używają dwóch programów (PL149). Podlaska izba zapytała 276 firm: 53% nie ma pieniędzy ani czasu na nowe narzędzia, 84% uważa ceny projektów za zbyt niskie `[sprawdzone]` ([ankieta](https://ba.pdl.piib.org.pl/finansowe-docenianie-inzyniera/)).

**Czego nie ma po polsku?**
Dobrych wzorów rysunków zbrojenia według Eurokodu (PL068, PL069), nowej EC2, przykładów z γc = 1,4 obok 1,5 i wyjaśnienia, skąd biorą się różnice między programami (PL130, PL132).

## Tematy według siły i liczby głosów

Punkty to suma sił (1-3). Dowód **mocny**: co najmniej 10 głosów z 4 miejsc. **Średni**: co najmniej 7 głosów albo 4 miejsca. **Słaby**: reszta.

| Temat | Głosy | Punkty | Miejsca | Dowód |
|---|---|---|---|---|
| Eurokody i załączniki | 20 | 37 | 5 | mocny |
| Cena i licencje | 19 | 33 | 3 | średni |
| Nauka i studenci | 11 | 22 | 6 | mocny |
| Czas, stawki, praca | 9 | 21 | 5 | średni |
| Zaufanie do programów | 12 | 20 | 4 | mocny |
| Istniejące budynki | 9 | 18 | 5 | średni |
| Zbrojenie i rysunek belki | 10 | 17 | 4 | mocny |
| Excel i Mathcad | 9 | 16 | 2 | średni |
| Sprawdzanie wyniku | 8 | 14 | 2 | średni |
| Ścinanie i skręcanie | 7 | 12 | 2 | średni |
| Model a rzeczywistość | 4 | 10 | 2 | słaby |
| Rysy, ugięcie, skurcz | 6 | 9 | 2 | słaby |
| Szybkość i prostota | 7 | 9 | 3 | średni |
| Zaufanie do projektu | 4 | 8 | 4 | średni |
| Założenia i domyślne | 3 | 7 | 1 | słaby |
| Piractwo | 3 | 7 | 2 | słaby |
| Uprawnienia | 3 | 6 | 1 | słaby |
| BIM i cyfryzacja | 3 | 6 | 3 | słaby |
| Naprężenia w prętach | 3 | 5 | 1 | słaby |
| Pozostałe (obciążenia, notka, interfejs, linie wpływu, oszczędność) | 8 | 13 | - | słaby |

### Czy ktoś to dziś rozwiązuje

| Potrzeba | Kto dziś | Jak dobrze | Cena netto |
|---|---|---|---|
| Belka wieloprzęsłowa EC2 z polskim załącznikiem | Specbud Belka EN | dobrze: przekroje T, stare gatunki stali, własne pręty | 890 zł |
| Rysunek belki z wykazem stali | Specbud, moduł CAD | dobrze | +590 zł |
| Rzeczywiste pręty z odgięciem i obwiednią nośności | RM-Win + RM-Zelb-1992 | dobrze, arkusz "w konwencji obliczeń ręcznych" | 2240 + 1370 + klucz 225 zł |
| Pojedynczy przekrój ze skręcaniem | Kalkulatory Inżynierskie | tylko prostokąt, wymaga Excela | 161,79 zł |
| Dopuszczalne obciążenie istniejącej belki jednym krokiem | nie znalazłem | w ekspertyzie zrobiono to zwykłym programem do projektowania | - |
| Porównanie γc 1,4 / 1,5 albo dwóch edycji normy | nie znalazłem | - | - |
| Naprężenie w każdym pręcie na żywo po zmianie prętów | nie znalazłem w opisach tych trzech programów | RM-Zelb ogranicza naprężenia według 7.2 | - |

## Bóle, obejścia, marzenia i blokady

**Najcięższe bóle (siła 3)**
- Brak czasu i pieniędzy na narzędzia (PL047, PL050, PL097) i kary za spóźnienie (PL009).
- Program nie ostrzega, że czegoś nie liczy. Skutek w jednym przypadku: ponad trzykrotne przeciążenie (PL055).
- Belka w modelu stropu liczona źle albo dwa razy (PL024, PL072, PL073).
- Ta sama belka, trzy programy, różna ilość stali (PL130).
- Rozpiętość zwiększona o prawie 25%, zbrojenie bez zmian (PL042).

**Obejścia, które ludzie sami budują**
- Drugi program albo własny programik do kontroli (PL021, PL125), szacunek gl²/8 przed obliczeniem (PL108, PL109).
- Dwa modele jednej belki: do sił i do ugięć (PL073). Belka sztucznie podwyższona do 1,5 m (PL072).
- Tabela z Robota do Excela i dalej do CAD: 3-4 godziny na jedną belkę mostową (PL040).
- Skręcanie pominięte lub zastąpione współczynnikiem (PL076, PL077).
- Mniej rysunków, opis zamiast szczegółu (PL051).

**Marzenia**
- Zapis, który da się skontrolować (PL002), i jedno narzędzie do liczenia i sprawdzania (PL007).
- Osobna granica ugięcia i strzałka dla każdego przęsła i wspornika (PL157, PL158).
- Podział prętów na długości handlowe z odpadem (PL033).
- Obciążenie belki wzięte z układu stropu (PL023, PL146).
- Dane wpisane tylko raz (PL143).

**Blokady: dlaczego nie zmieniają narzędzia mimo narzekań**
1. Program jest w biurze i wszyscy go znają (PL088).
2. Nauka kosztuje więcej niż licencja, a błędów nowego programu się nie zna (PL026).
3. Zmiana normy oznacza zakup. Jeden projektant przeszedł na Eurokody dopiero w 2017 roku (PL138).
4. Odpowiada projektant, a nie producent, więc stare i znane jest bezpieczniejsze (PL116).
5. Konkurencja na nielegalnych programach zaniża ceny (PL048, PL049).

**Głosy przeciwne i zadowoleni**
- RM-WIN, Specbud i Kalkulatory są chwalone za prostotę i cenę (PL036, PL064, PL065, PL136). Opinie o Kalkulatorach pochodzą ze strony producenta, więc są wybrane.
- Robot jest dobry, ale wymaga wiedzy (PL128). Eurokody to postęp, bo dają swobodę (PL093).
- Rynek prostych kalkulatorów uznano za zapełniony już w 2014 roku (PL081). Sam kalkulator belki nie wystarczy.
- Modele 3D mają przeciwników: generują więcej błędów niż schemat 2D (PL075).

## Czego wymagają pracodawcy: 92 oferty

Próba z 30.12.2026: Adzuna 63, OLX 13, Praca.pl 10, RocketJobs 5, Aplikuj.pl 1. Usunąłem powtórki i oferty dla mechaników `[sprawdzone]`. Kilka ofert dotyczy głównie stali.

| Program | Oferty | | Umiejętność | Oferty |
|---|---|---|---|---|
| AutoCAD | 51 (55%) | | rysunki, dokumentacja | 79 (86%) |
| Robot | 42 (46%) | | stal | 58 (63%) |
| Tekla | 35 (38%) | | język angielski | 49 (53%) |
| BIM (ogólnie) | 35 (38%) | | żelbet | 46 (50%) |
| Revit | 29 (32%) | | uprawnienia, wymóg lub atut | 45 (49%) |
| Excel, MS Office | 24 (26%) | | sprawdzanie, weryfikacja | 32 (35%) |
| Dlubal RFEM, RSTAB | 23 (25%) | | obliczenia | 27 (29%) |
| IDEA StatiCa | 13 (14%) | | ekspertyzy, obiekty istniejące | 17 (18%) |
| Advance (Graitec) | 12 (13%) | | Eurokody wymienione wprost | 15 (16%) |
| Allplan, Strakon | 11 (12%) | | | |
| AxisVM, RM-WIN | po 6 (7%) | | AI | 1 (1%) |
| ABC 4, Specbud 3, Mathcad lub SMath 2 | 2-4% | | | |

Co z tego wynika: oferty dają firmy, które zatrudniają, czyli większe. Polskie małe programy (9% ofert) żyją w firmach jednoosobowych, a te w ankiecie podlaskiej razem z mikrofirmami stanowią 92,4%. To inny klient niż w ogłoszeniach. 18% ofert wspomina o ekspertyzach lub obiektach istniejących, co wspiera ustalenie 3.

## Ceny i licencje w Polsce

| Program | Cena netto | Licencja | Źródło |
|---|---|---|---|
| Kalkulatory: Belka żelbetowa | 161,79 zł (199 zł brutto) | na zawsze | [producent](https://kalkulatoryinzynierskie.pl/kalkulator-belka-zelbetowa/) `[sprawdzone]` |
| Specbud: Belka Żelbetowa EN | 890 zł, CAD +590, załączniki innych krajów +490 | na zawsze | [cennik do 31.12.2026](https://www.specbud.pl/cennik) `[sprawdzone]` |
| Specbud: pakiet EUROKODY | 12 950 zł, w promocji 10 590 | na zawsze | jw. `[sprawdzone]` |
| RM-Win, RM-Zelb-1992, PL-Win | 2240, 1370, 4160 zł | na zawsze | [Cadsis](https://www.cadsis.pl/produkty/ceny) `[sprawdzone]` |
| Robot | około 14 030 zł za rok, tylko w kolekcji AEC | abonament | [sprzedawca](https://license.pl/blog/robot-structural-analysis-cena) `[sprawdzone]`, cena sprzedawcy |
| Dlubal RFEM 6, RSTAB 9 | 19 700 i 13 900 zł plus moduły | na zawsze | ten sam sprzedawca, nie producent |
| Soldis PROJEKTANT | 5200-9000 zł | na zawsze lub rocznie | ten sam sprzedawca |
| IDEA StatiCa | 1750-4990 EUR rocznie, 3490-9990 EUR na zawsze | obie | [producent](https://www.ideastatica.com/pl/pricing) `[sprawdzone]` |
| AxisVM, Tekla, ABC, FRILO, ArCADia | nie znalazłem jawnej ceny u producenta | - | AxisVM wysyła ofertę na zapytanie. Blogi podają sprzeczne kwoty, więc ich nie cytuję. |

Izby okręgowe dopłacają do programów: łódzka do 1000 zł w ciągu 5 lat, małopolska do 400 zł rocznie, opolska do 500, podkarpacka do 700 co dwa lata, podlaska do 200 rocznie, zwykle najwyżej połowę ceny ([zestawienie sprzedawcy](https://kalkulatoryinzynierskie.pl/dofinansowanie/), przed użyciem sprawdzić w regulaminach izb) `[sprawdzone]`.

**Piractwo.** Dwie firmy w ankiecie izby piszą o nim wprost (PL048, PL049). Trzeci głos znam tylko z wyszukiwarki: wycofanie aktywacji kupionej licencji kusi nieoficjalnymi kodami (PL154). Skali nie znalazłem.

## Uczelnie

- Podstawowe ćwiczenie to strop płytowo-żebrowy: płyta, żebro, czasem podciąg. ZUT przeznacza na projekt 27 godzin zajęć, z obliczeniami, stanami użytkowalności i rysunkami `[sprawdzone]` ([sylabus](https://prk.zut.edu.pl/pl/2015-2016/wydzial-budownictwa-i-architektury/budownictwo-N1/sylabus-70180-konstrukcje-betonowe-i.html)).
- Student PWr pyta, kto dziś buduje takie stropy (PL106), a absolwent uważa, że jeden lub dwa projekty ręczne wystarczą (PL105).
- Pomysł: gotowy przykład "żebro i podciąg ze stropu", bo to dokładnie to zadanie. Belka teowa jest w nim obowiązkowa.
- Tematów prac dyplomowych o belkach i ogłoszeń korepetycji nie zbadałem.

## Miejsca, w których nikt tego nie robi

"Nikt" znaczy: nie znalazłem tego w opisach Specbud Belka EN, RM-Zelb-1992 i Kalkulatorów. Programów nie uruchamiałem.

1. Od zastanych prętów do dopuszczalnego obciążenia jednym krokiem, ze wskazaniem, co decyduje.
2. Ten sam wynik dla γc 1,4 i 1,5 obok siebie, a później dla starej i nowej EC2.
3. Naprężenia w betonie i w każdym pręcie na żywo po dodaniu pręta.
4. Zginanie, ścinanie i skręcanie razem dla belki teowej wieloprzęsłowej, z radą, kiedy skręcanie można pominąć.
5. Lista "tego program nie sprawdza" przy wyniku.
6. Wyjaśnienie różnicy wobec innego programu: rozpiętość, otulenie, γc, kombinacja.
7. Darmowe działanie w przeglądarce, bez Excela, klucza USB i konta, z polskim załącznikiem.

## Czego nie udało się przeczytać

| Miejsce | Co się stało | Co tam prawdopodobnie jest |
|---|---|---|
| Facebook | strona grupy zwraca błąd bez logowania | Najświeższe rozmowy konstruktorów i kandydatów na uprawnienia. Adresy: [grupa portalu uprawnieniabudowlane.pl](https://www.facebook.com/groups/1086881652342545) oraz grupa GRAITEC o nowych Eurokodach (groups/2266796493705434, znana z wyszukiwarki). **Wielkości grup nie znam** i innych nazw nie potwierdziłem. |
| konstruktorbudowlany.fora.pl na żywo | 403, czytałem kopie z Wayback | Wątki z lat 2019-2024: programy w biurach, subskrypcje, proste elementy żelbetowe. Warto otworzyć ręcznie: 15113, 16075, 17629, 21107. |
| Reddit | Pullpush po pierwszej serii odmawiał (429) | Odpowiedzi pod wątkami r/praca z 2026 roku (48 i 33 komentarze). |
| Pracuj.pl, GoWork, 4programmers | 403 | Więcej ofert i opinie o biurach. |
| NoFluff, strony biur, GoldenLine, Instagram | nie przeszukałem | NoFluff to głównie IT. GoldenLine mogło mieć stare dyskusje konstruktorów. |
| forum.muratordom.pl, elektroda.pl, forumbudowlane.pl | na żywo zablokowane, po jednym wątku z archiwum | Głównie inwestorzy, mało projektantów. |
| YouTube | działał z przerwami, przejrzałem kilkanaście filmów | Pod filmami Specbudu i ArCADii prawie nie ma komentarzy. |
| Przewodnik Projektanta, Builder, Izolacje | pierwsza domena nie odpowiada, dwóch pozostałych nie przeszukałem | Artykuły producentów. |
| Warsztat Pracy Projektanta Konstrukcji | jest historia i programy, nie znalazłem wniosków | Referaty są w materiałach drukowanych. |
| Cyfryzacja (EBOIB, BDO) | o e-CRUB i ogólnie dwa głosy (PL143, PL144), o EBOIB i BDO nic | Temat słabo związany z belką. |

Najtańsze uzupełnienie: pokazać prototyp trzem osobom z firm jednoosobowych, jednemu rzeczoznawcy i trzem studentom. Najważniejsze pytanie brzmi: kiedy ostatnio liczyłeś samą belkę, a nie cały strop?

## Powtórzenie

Skrypty i pobrane strony są w `.tmp/16a-polska/` (poza repozytorium). `python -I skrypty/zbuduj.py --zapisz` składa plik danych i odrzuca każdy cytat, którego nie ma dosłownie w pobranej stronie. `skrypty/oferty_licz.py` liczy oferty.
