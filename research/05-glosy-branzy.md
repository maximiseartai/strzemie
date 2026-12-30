# 05. Głosy branży: co męczy, co cieszy i czego brakuje w programach do żelbetu

Stan na 30.12.2026. Dane: [`dane/wypowiedzi.json`](dane/wypowiedzi.json).

## Najważniejsze

1. Praktycy nie odrzucają programów. Odrzucają wynik, którego nie da się prześledzić. Chcą widzieć wzór, podstawione liczby, wynik i punkt normy (W001, W031, W071, W081).
2. Przy skręcaniu skargi dotyczą głównie tego, że zbrojenie się nie sumuje, a program nie tłumaczy dlaczego (W093, W094), albo że skręcanie zostało pominięte po cichu (W095, W096).
3. Istniejąca belka to osobne zadanie. Pytanie brzmi "ile uniesie to, co jest", a nie "ile zbrojenia potrzeba" (W108, W110).
4. Za długi wydruk szkodzi tak samo jak jego brak. Sprawdzający czyta podsumowanie (W103, W104, W105).
5. W sprawie AI głosy dzielą się wyraźnie: nie dla LLM, który liczy, tak dla LLM, który pomaga pisać kod sprawdzany potem przez człowieka. To pasuje do założeń projektu, w którym algorytm jest zamrożonym kodem.

## Jak czytać dowody

- `[sprawdzone]`: sam pobrałem treść, a skrypt potwierdził, że cytat zgadza się co do słowa. Takich wypowiedzi jest 63.
- `[wyszukiwarka]`: znam tylko streszczenie albo fragment z wyszukiwarki, bo serwis blokuje pobieranie. Takich jest 65. To słabszy dowód: streszczenie mogło zgubić kontekst, a daty z "ok." są szacowane z wieku wątku. Przed cytowaniem w pracy dyplomowej trzeba otworzyć wątek.
- `[z pamięci]`: moja wiedza, bez otwarcia źródła.
- Razem 128 wypowiedzi, najwyżej 125 różnych autorów (powtórzenia autora umiałem wykryć tylko na GitHubie i Hacker News), 17 serwisów.
- To nie jest ankieta. Na forach piszą częściej niezadowoleni, a liczba głosów mówi o tym, co wraca w rozmowach, a nie jaki procent branży tak myśli.

Siła dowodu liczona jest regułą, nie na oko. **Mocna**: co najmniej 12 autorów, 4 serwisy i 5 źródeł otwartych przeze mnie. **Średnia**: co najmniej 7 autorów i 2 serwisy. **Słaba**: reszta.

## Tematy

Jedna wypowiedź może należeć do kilku tematów.

| Temat | Wypowiedzi | Autorzy | Serwisy | Otwarte przeze mnie | Siła dowodu |
|---|---|---|---|---|---|
| AI i LLM w obliczeniach | 24 | 24 | 7 | 16 | mocna |
| Wydruk i notka obliczeniowa | 23 | 23 | 8 | 12 | mocna |
| Wprowadzanie danych | 24 | 22 | 8 | 17 | mocna |
| Zaufanie i weryfikacja | 22 | 21 | 7 | 10 | mocna |
| Czarna skrzynka i brak śladu obliczeń | 17 | 17 | 7 | 4 | średnia |
| Praca z arkuszami Excel | 17 | 17 | 4 | 7 | mocna |
| Błędy | 15 | 15 | 7 | 11 | mocna |
| Nauka studentów | 15 | 15 | 6 | 8 | mocna |
| Szybkość | 14 | 14 | 9 | 5 | mocna |
| Licencje i cena | 12 | 12 | 8 | 6 | mocna |
| Ocena istniejącej belki | 11 | 11 | 4 | 2 | średnia |
| Skręcanie i ścinanie | 10 | 10 | 3 | 1 | średnia |
| 3D | 6 | 6 | 4 | 1 | słaba |
| Norma i załącznik krajowy | 6 | 6 | 5 | 3 | słaba |

### Czarna skrzynka i brak śladu obliczeń

- Excel ukrywa wzory w komórkach, a recenzent dostaje sam wydruk (W083, W084). Program też potrafi ukryć założenie: domyślna odchyłka otulenia 10 mm dała pozorny błąd zbrojenia minimalnego (W065).
- Najostrzejsza uwaga: nawet Mathcad nie pokazuje podstawienia liczb, a to ono pozwala szybko sprawdzić wynik (W001).
- Głos przeciwny: dobry program z pełnymi krokami i odwołaniami jest czytelniejszy niż arkusz (W081, W082, W121).

### Wprowadzanie danych

- Powtarzają się rzeczy drobne i kosztowne: brak jednostki przy liczbie (W025), brak przecinka dziesiętnego (W032), niejasny kierunek osi (W043, W052), utrata danych po przełączeniu okna (W026).
- Brakuje łączenia obciążeń (W027), belek ze wspornikiem (W029), przekroju teowego (W038) i zbrojenia ściskanego (W033).
- Użytkownicy nie chcą sami liczyć momentu, żeby wpisać go do programu (W036).
- Chwalone są proste formularze (W098). Nadmiar ustawień zniechęca (W120).

### Zaufanie i weryfikacja

- Zaufanie buduje porównanie ze znanym programem albo podręcznikiem (W044, W064, W068) i lata używania (W069). Niszczy je sprzeczność wewnątrz jednego programu (W067).
- Część biur używa programu do sił wewnętrznych, ale nie do wymiarowania żelbetu (W002, W079).
- Doświadczona osoba od razu widzi, że wynik jest cztery razy za duży. Absolwent nie (W006).
- Głos przeciwny: pełne liczenie ręczne dużych układów też rodzi błędy i się nie opłaca (W087).

### Wydruk i notka obliczeniowa

- Dwie skrajności: raport z pustymi tabelami (W050) i raport na tysiące stron (W104).
- Potrzebne są PDF (W037), podgląd podziału na strony A4 (W055), czytelny zapis podstawienia (W057) oraz kN i kNm zamiast N i mm (W047).
- Szkic zbrojenia, którego nie da się przenieść do CAD, uznano za bezużyteczny w projekcie (W063).

### Szybkość

- Szybkość to głównie krótki czas od pomysłu do wyniku: około 2 minut na element (W074), formularz zamiast modelu (W098). Kilka minut oszczędności na elemencie uzasadnia zakup (W002).
- W kodzie granicą jest interaktywność: 5 s zamiast kilkuset ms to za wolno (W053). Szukanie osi obojętnej w pętli bywa wąskim gardłem (W048).

### Licencje i cena

- Małe firmy skarżą się na cenę (W100), dopłaty (W102) i uzależnienie od dostawcy (W101). Złości też opłata przed pierwszym obliczeniem (W035) i logowanie bez powodu (W034).
- Głos przeciwny: abonament obniża próg wejścia (W075).

### Błędy

- Najgorsze są błędy ciche: wynik dla układu, który nie stoi (W051), zmienna nadpisana bez ostrzeżenia (W056), norma, której program w rzeczywistości nie ma (W059, skutek: ponad trzykrotne przeciążenie).
- Dwa błędy z otwartej biblioteki EC2 warto mieć w testach: pomylenie fcm z fck (W040) i zła jednostka nośności na ścinanie VRd,c (W039).

### Skręcanie i ścinanie

- Suma składników nie zgadza się z podanym zbrojeniem całkowitym, bo składniki pochodzą z różnych kombinacji (W093) albo program tego nie wyjaśnia (W094).
- Stary przykład z polskiego forum: dwukrotna różnica przy skręcaniu wobec podręcznika, a przy samym ścinaniu zgodność (W064).
- Dowód jest średni: prawie wszystkie głosy znam tylko z wyszukiwarki.

### 3D

- Dowód jest słaby i dotyczy programów BIM, nie aplikacji do liczenia belki. Nie znalazłem głosu, w którym ktoś prosi o 3D w kalkulatorze belki.
- Plusy: kolizje i zrozumienie układu (W125, W127). Minusy: pręty niewykonalne (W124), pręty nieidące za zmianą belki (W126), duży nakład pracy (W125).
- Wniosek: 3D uzasadnia temat pracy i nauka, a nie popyt w biurach. Ma być pochodną danych, a nie osobnym modelem.

### Nauka studentów

- Starsi inżynierowie boją się klikania na oślep, aż warunek zrobi się zielony (W091), i braku wyczucia wielkości (W006, W089).
- Zmienianie parametrów i patrzenie na skutek uczy szybko, jeśli towarzyszy temu proste sprawdzenie (W092).
- Uczelnia wymaga pokazania podstawionych liczb (W071).

### Praca z arkuszami Excel

- Excel to stan zastany, a nie wróg: jest wszędzie i jest elastyczny (W003, W007, W009). Psuje się przy kopiowaniu i dziedziczeniu (W004, W005).
- Aplikacja konkuruje z własnym arkuszem użytkownika, więc musi być szybsza i bardziej przejrzysta od niego.

### Norma i załącznik krajowy

- Temat dodany, bo wracał sam. Użytkownicy pytają o załączniki krajowe (W041), a program potrafi udawać zgodność z normą (W059) albo dawać dokładną notkę tylko dla starej PN-B (W066).

## Trzy grupy użytkowników

| | Student i dyplomant | Projektant w biurze | Osoba oceniająca istniejącą belkę |
|---|---|---|---|
| Pytanie | Skąd się wziął ten wynik? | Czy to przejdzie i jak to szybko pokazać? | Ile uniesie to, co jest? |
| Najważniejsze potrzeby | podstawione liczby (W071), zgodność z podręcznikiem (W030), wykresy M i V (W028), bezpieczne eksperymenty (W092) | około 2 minut na element (W074), krótka notka (W105), jednostki kN i kNm (W047), punkty normy (W031, W081) | wpisanie prętów zastanych, także górnych (W108), stare strzemiona o za dużym rozstawie (W109), naprężenia przy zadanych siłach (W046) |
| Główny lęk | brak wyczucia i zaufanie na ślepo (W058, W088, W089) | podpis pod wynikiem, którego nie rozumie (W059, W061) | nieznane zbrojenie i beton (W076, W077, W106) |
| Czego nie chce | rozbudowanego programu (W030) | setek stron wydruku (W103) | odpowiedzi "potrzeba x cm²" (W108) |
| Dowód | słaby: tylko W028 i W030 to głosy, które sam otworzyłem, a większość pozostałych mówi o studentach, nie od nich | mocny | średni: prawie wszystko z wyszukiwarki |

Osoba oceniająca zaczyna zwykle od ostrożnych założeń: słaby beton, minimalne zbrojenie, brak strzemion, porównanie z momentem rysującym (W107). Potem zawęża je odkrywką, odwiertem albo archiwalnym rysunkiem (W077, W078, W106).

## AI i LLM w obliczeniach konstrukcyjnych

Głosów jest 24: 11 krytycznych, 6 mieszanych, 6 przychylnych, 1 neutralny. Uwaga na próbę: wszystkie 9 głosów z Reddita pochodzi z jednego zapytania "ChatGPT calculations", więc temat był z góry ustawiony na obliczenia.

**Odrzucane: model językowy, który sam liczy.**
Powody to błędne działania i jednostki (W019, W023, W115), złe wzory (W018), większość zadań egzaminacyjnych rozwiązana źle (W016) i zmyślanie zamiast przyznania się do niewiedzy (W022). Jedna osoba ocenia trafność odpowiedzi o ACI 318-25 na około 85% i uważa to za niepokojące (W111). Groźny jest zwłaszcza wynik częściowo dobry: jeden przypadek poprawny, drugi bezsensowny (W112).

**Akceptowane: model, który pomaga pisać kod lub ustalić kroki, a człowiek to sprawdza.**
Tak mówią W017, W024, W113, W114 i W116. Uzasadnienie jest proste: obliczenia są już określone normą (W017), a kod ma twardsze reguły niż projektowanie (W116). Przepisanie programu zajęło 2 godziny zamiast 2 dni, razem ze sprawdzeniem (W113).

**Odpowiedzialność zostaje przy człowieku** (W014, W061). Trzeba umieć ocenić odpowiedź (W010).

**Głosy przychylne samodzielnemu AI** pochodzą głównie spoza branży (W012, W013).

**Co z tego wynika dla pracy dyplomowej:**

- Opisać rolę AI wprost: LLM pomógł stworzyć algorytm na etapie budowy, a w działaniu program wykonuje zwykły, jawny kod.
- Pokazać dowód, a nie deklarację: rozkład błędu względem obliczeń według normy, największy błąd po stronie niebezpiecznej, zakres ważności i czas działania.
- Wydzielić przypadki, których algorytm nie widział. Podobny schemat (część znanych danych do nauki, reszta do testu) jeden z praktyków podaje jako dobry przykład (W024).
- Szukać błędów na granicach zakresu i w nietypowych przypadkach, bo tam AI zawodziło (W112).
- Nie pisać, że "AI oblicza nośność". Ten skrót uruchamia całą powyższą krytykę.

## REKOMENDACJA: decyzje produktowe

Kolejność od najważniejszej. Progi liczbowe w kolumnie sprawdzenia to moje propozycje projektowe, nie wartości ze źródeł.

| Nr | Decyzja | Dowód | Zachowanie w aplikacji | Jak sprawdzić, że działa |
|---|---|---|---|---|
| 1 | Pełny ślad każdej liczby | W001, W005, W031, W066, W071, W081, W083, W121 | Kliknięcie wyniku rozwija: wzór, podstawione liczby, wynik z jednostką, punkt normy. Ślad powstaje w tym samym kodzie co wynik. | Test: każdy wynik na ekranie ma ślad, a ponowne przeliczenie śladu daje tę samą wartość. |
| 2 | Składniki zawsze sumują się do całości | W067, W093, W094 | Zbrojenie podłużne pokazane jako zginanie + skręcanie + dodatek od ścinania = razem, dla jednej nazwanej kombinacji. Obwiednia ma osobny opis. | Test na losowych belkach: suma składników równa się wartości całkowitej. Dwa widoki nigdy nie podają różnych liczb. |
| 3 | Skręcanie nigdy nie znika po cichu | W064, W093, W095, W096, W097 | Ścinanie, skręcanie i ich współdziałanie mają własne wiersze, także gdy TEd = 0. Pominięcie skręcania wymaga świadomego wyboru i jest widoczne w notce. | Przykłady z literatury na V, T oraz V+T. Test: przy TEd > 0 wiersz skręcania jest zawsze na ekranie i w wydruku. |
| 4 | Tryb "istniejąca belka" | W046, W076, W106, W107, W108, W109, W110 | Użytkownik wpisuje pręty zastane, także górne, i rozstaw strzemion. Wynik to nośność, wykorzystanie i dopuszczalne obciążenie. Dane nieznane podaje się jako wariant ostrożny i prawdopodobny. | Test: obciążenie dopuszczalne wpisane z powrotem daje wykorzystanie 100%. Dodanie prętów górnych zmienia wynik. |
| 5 | Założenia i wartości domyślne na wierzchu | W041, W059, W065, W086 | Pasek założeń: norma, załącznik krajowy, współczynniki, otulenie z odchyłką. Wartości zmienione są oznaczone, jest powrót do domyślnych. | Test: każdy parametr użyty w śladzie jest na liście założeń i w notce. |
| 6 | Program mówi, czego nie sprawdza, i odmawia, gdy nie umie | W049, W051, W059, W066, W096 | Stały wykaz "sprawdzono / nie sprawdzono". Układ zmienny lub dane spoza zakresu dają komunikat z przyczyną, a nie liczbę. | Zestaw złych danych: żaden przypadek nie zwraca liczby, NaN ani pustego pola bez wyjaśnienia. |
| 7 | Pola odporne na pomyłki | W006, W025, W032, W042, W047, W073, W088 | Jednostka stoi przy każdej liczbie, działa przecinek i kropka, stałe jednostki mm, MPa, kN, kNm. Nietypowa wartość daje ostrzeżenie, a rysunek zmienia się od razu. | Testy pól: "0,5" i "0.5" dają to samo. Próba z 5 osobami: wpisanie belki z kartki bez błędu. |
| 8 | Kilka obciążeń naraz i siły liczone przez program | W027, W029, W036 | Dowolna liczba sił skupionych, obciążeń rozłożonych i momentów skręcających, także na wsporniku. M, V i T powstają same. | Porównanie z rozwiązaniami zamkniętymi. Test superpozycji: wynik sumy równa się sumie wyników. |
| 9 | Notka w dwóch poziomach | W037, W050, W055, W063, W103, W104, W105 | Strona 1: dane, szkic, wykorzystania, wniosek. Dalej krótka notka, a pełny ślad jako załącznik na życzenie. Podgląd stron A4. | Typowa belka mieści podsumowanie na 1 stronie. Test: brak pustych tabel, wartości z PDF równe wartościom z ekranu. |
| 10 | Widoczna weryfikacja programu | W002, W044, W060, W064, W068, W079 | Strona "Sprawdzenie" z przykładami z literatury: wartość źródłowa, wartość programu, różnica w procentach. | Ta sama tabela powstaje z testów automatycznych. Przekroczenie tolerancji przerywa budowanie wersji. |
| 11 | Szybki szacunek obok wyniku dokładnego | W006, W010, W025, W087, W092 | Uproszczony algorytm pokazuje wartość, różnicę i znany błąd. Duża różnica to sygnał do sprawdzenia danych. Decyduje zawsze wynik według normy. | Raport błędu na danych testowych. Test: szacunek nie występuje jako wynik rozstrzygający. |
| 12 | Reakcja na żywo | W048, W053, W074, W098, W099 | Przesuwanie obciążenia od razu zmienia wykresy i wykorzystanie. Cięższe mapy 3D mogą dojść chwilę później. | Pomiar: przeliczenie belki poniżej 50 ms, odświeżenie widoku poniżej 100 ms na zwykłym laptopie. |
| 13 | Naprężenia i oś obojętna dla obciążeń użytkowych | W046, W107 | Dla wybranego przekroju: naprężenie w betonie i w każdym pręcie, oś obojętna, informacja, czy przekrój jest zarysowany. | Równowaga: suma sił w przekroju bliska zera, moment równy zadanemu. Porównanie z przykładem z literatury. |
| 14 | Tryb nauki | W028, W030, W071, W089, W091, W092 | Kroki odsłaniane po kolei i zadanie "oszacuj, zanim zobaczysz". Przy każdej zmianie widać, który składnik się zmienił i dlaczego. | Próba z kilkoma studentami: po ćwiczeniu potrafią wskazać, co decyduje o nośności. |
| 15 | Umowa znaków i kierunków na rysunku | W043, W052 | Strzałki obciążeń, znak momentu i strona rozciągana są narysowane przy wykresie i zapisane w notce. | Test: siła w dół na belce swobodnie podpartej daje rozciąganie dołem w wykresie, przekroju i 3D. |
| 16 | Bez konta, z zapisem i otwartym eksportem | W026, W034, W035, W083, W101 | Działa od razu, zapisuje się samo i eksportuje JSON oraz CSV. Zapisany plik odtwarza ten sam wynik. | Test: odświeżenie strony niczego nie gubi. Eksport i import dają identyczne wyniki. |
| 17 | 3D jako widok tych samych danych | W052, W124, W125, W126 | Pręty i strzemiona rysowane z modelu obliczeniowego, zawsze zgodne z przekrojem. Ostrzeżenie o zbyt małym odstępie prętów. | Test: liczba, średnica i położenie prętów w 3D i w obliczeniach są takie same po każdej zmianie. |
| 18 | Jasna informacja o roli AI | W014, W016, W017, W022, W061, W113 | Krótki opis: program nie używa AI w działaniu, uproszczony algorytm powstał z pomocą LLM, jest zamrożony i ma podany błąd oraz zakres. | Test: aplikacja działa bez sieci zewnętrznej, a te same dane dają bit w bit ten sam wynik. |

Decyzje 1, 2, 3, 6 i 10 tworzą rdzeń zaufania i powinny wejść jako pierwsze. Decyzje 13, 15 i 17 mają słaby dowód (po 2 do 4 głosów). Uzasadnia je temat pracy, więc warto je robić prosto.

Podstawa do decyzji 3: warunek współdziałania TEd/TRd,max + VEd/VRd,max ≤ 1,0 z PN-EN 1992-1-1, 6.3.2(4) `[z pamięci]`. Potwierdza to wycinek o nośności, nie ten raport.

## Czego nie robić

1. **Nie dodawać czatu ani modelu AI, który podaje nośność.** To najczęściej odrzucany pomysł (W016, W018, W019, W022).
2. **Nie pokazywać samego "OK" lub "nie OK".** Zachęca do klikania na oślep (W091). Obok ma być wykorzystanie i to, co o nim decyduje.
3. **Nie drukować wszystkiego domyślnie** (W103, W104).
4. **Nie ukrywać wartości domyślnych w ustawieniach** (W065, W086).
5. **Nie deklarować zgodności z normą w części, której program nie liczy** (W059).
6. **Nie pokazywać wyłącznie zbrojenia potrzebnego.** W istniejącej belce to zła odpowiedź (W108).
7. **Nie dodawać wielu norm naraz.** Jedna norma z polskim załącznikiem, zrobiona dokładnie, jest warta więcej niż lista nazw (W059, W066).
8. **Nie robić modelu całego budynku ani BIM.** Brak głosów za tym w narzędziu do belki, a 3D w BIM jest pracochłonne (W125, W126).
9. **Nie wymagać konta ani opłaty przed pierwszym wynikiem** (W034, W035).
10. **Nie uzależniać PDF od zewnętrznego programu.** Wystarczy HTML i druk z przeglądarki (W054).
11. **Nie obiecywać, że program zastępuje sprawdzenie przez projektanta** (W059, W061).

## Czego nie udało się przeczytać

| Źródło | Co się stało | Skutek |
|---|---|---|
| Reddit | reddit.com 403, old.reddit przekierowuje na logowanie, wyszukiwarka nie ma dostępu, arctic-shift zgłasza awarię. Pullpush odpowiedział na jedno zapytanie (28 komentarzy), reszta przekroczyła limit czasu. | Tylko r/StructuralEngineering i tylko temat ChatGPT. Z r/civilengineering i r/EngineeringStudents nie ma nic. |
| Eng-Tips | 403, w Wayback Machine brak kopii dwóch sprawdzonych wątków | Tylko streszczenia z wyszukiwarki. |
| konstruktorbudowlany.fora.pl | 403 | Tylko streszczenia, w większości wątki z lat 2006-2021. |
| G2, Capterra | 403 | Tylko streszczenia, często bez dat i ze zbiorczymi etykietami. |
| Wayback Machine | podczas większości prób komunikat "Temporarily Offline" | Warto powtórzyć innego dnia. |
| muratordom, forumbudowlane, elektroda | 403 lub zerwane połączenie. Wyszukiwarka nie dała głosu o programach do żelbetu. | nie znaleziono |
| Podcast Inżyniera Budownictwa (W060) | jest tylko opis redakcji, bez zapisu rozmowy | To nie są słowa profesora. |
| Komentarze pod filmami, grupy na Facebooku | nie sprawdzałem: wymagają logowania albo osobnego narzędzia | luka |
| Issues Calcpad | pierwotnego repozytorium nie ma pod sprawdzonym adresem, użyłem CalcpadCE | Głosy tylko z 2026 r. |

Największe luki to bezpośrednie głosy studentów i aktualne głosy polskich projektantów. Najtaniej uzupełni je rozmowa z 3 do 5 osobami z każdej grupy na działającym prototypie.

## Wszystkie wypowiedzi

Bez nazwisk i nicków. Kolumna "Treść": cytat w cudzysłowie, po nim streszczenie.

| Nr | Serwis i data | Treść | Dowód |
|---|---|---|---|
| W001 | [Hacker News](https://news.ycombinator.com/item?id=23736389), 2020-07-05 | "none of these software packages show the numerical substitution, critical for quickly checking correctness of calculations" Autor biblioteki handcalcs, projektant: Excel ukrywa wzór, a Mathcad i SMath nie pokazują podstawienia liczb, które jest potrzebne do szybkiego sprawdzenia. | `[sprawdzone]` |
| W002 | [Hacker News](https://news.ycombinator.com/item?id=13147793), 2016-12-10 | "It is foolhardy to trust the automated RC design in these software." Biuro liczy siły w ETABS, ale żelbet wymiaruje osobno. Program do jednego elementu zwraca się, gdy oszczędza choć kilka minut na element. | `[sprawdzone]` |
| W003 | [Hacker News](https://news.ycombinator.com/item?id=7804107), 2014-05-27 | "most civil engineering organisations use spreadsheets for the majority of design calculations" Belki i słupy liczy się zwykle w Excelu, a programy kupuje do zadań trudniejszych. | `[sprawdzone]` |
| W004 | [Hacker News](https://news.ycombinator.com/item?id=13907187), 2017-03-19 | "spreadsheets are very hard to test, audit and version-track, and errors will inevitably sneak in" Analiza wytrzymałościowa w około 200 prawie takich samych arkuszach, z których część ktoś po cichu zmienił. | `[sprawdzone]` |
| W005 | [Hacker News](https://news.ycombinator.com/item?id=22396921), 2020-02-23 | "inherited spreadsheets that went through several hands, with magical things added, that the past two people using it never checked" Osoba sprawdzająca obliczenia woli narzędzia, które znają jednostki i pokazują równania, i przelicza każdą liczbę na wydruku. | `[sprawdzone]` |
| W006 | [Hacker News](https://news.ycombinator.com/item?id=46269420), 2025-12-15 | "the calculator/software will blindly give you an answer and only an experienced engineer will spot it a first glance" Zła jednostka, literówka albo zły wzór dają wynik bez ostrzeżenia. Świeży absolwent nie zauważy, że nośność jest cztery razy za duża. | `[sprawdzone]` |
| W007 | [Hacker News](https://news.ycombinator.com/item?id=18049616), 2018-09-23 | "Excel is the engineer's scratchpad." Excel jest dobry do ręcznych obliczeń i ich pokazania, nie każde zadanie wymaga programowania. | `[sprawdzone]` |
| W008 | [Hacker News](https://news.ycombinator.com/item?id=13965279), 2017-03-27 | "When we found the existing spreadsheets (purchased) weren't good enough, I wrote an entire library of analysis and design spreadsheets" Kupione arkusze nie wystarczały, więc powstała własna biblioteka, w tym słupy żelbetowe w setkach linii VBA. | `[sprawdzone]` |
| W009 | [Hacker News](https://news.ycombinator.com/item?id=13145050), 2016-12-10 | "An absolute majority of those that work for the larger firms don't require anything more than Excel spreadsheets." Rynek na program do samych przekrojów żelbetowych jest mały, bo większości wystarcza arkusz. | `[sprawdzone]` |
| W010 | [Hacker News](https://news.ycombinator.com/item?id=46043850), 2025-11-25 | "if you don't understand the material there's no way you can evaluate the LLMs answer" LLM przyspiesza to, co już umiesz. Znajomi konstruktorzy poznają zły wynik po tym, że wypada z oczekiwanego zakresu. | `[sprawdzone]` |
| W011 | [Hacker News](https://news.ycombinator.com/item?id=35461959), 2023-04-05 | "it really cocked up when I asked a question about normal beam strength" Osoba po studiach budowlanych: ChatGPT pomylił się w prostym pytaniu o wytrzymałość belki. | `[sprawdzone]` |
| W012 | [Hacker News](https://news.ycombinator.com/item?id=45119854), 2025-09-03 | "LLM's are great at taking the uncertain language you input and finding all the sources, and the calculations" Laik chwali LLM za znalezienie źródeł i wzorów, ale mostu wiszącego by mu nie powierzył. | `[sprawdzone]` |
| W013 | [Hacker News](https://news.ycombinator.com/item?id=50310443), 2026-10-30 | "it's a part of the process where we're rapidly going to get there" Osoba spoza branży: konstrukcje to matematyka i procedury, więc maszyna to przejmie, choć inżynier zostaje w procesie. | `[sprawdzone]` |
| W014 | [Hacker News](https://news.ycombinator.com/item?id=45525933), 2025-10-09 | "an ai model cannot hold a civil engineering license and be held liable for structural collapse" Model nie ma uprawnień i nie poniesie odpowiedzialności. | `[sprawdzone]` |
| W015 | [Hacker News](https://news.ycombinator.com/item?id=27128044), 2021-05-12 | "full units of measurements support, very good for engineering calculations and documentation" SMath Studio chwalony za jednostki i czytelną dokumentację. | `[sprawdzone]` |
| W016 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1n4aqpc/hand_calcs_new_grads/nbjrxvm/), 2025-08-30 | "AI also makes errors in engineering code calculations and judgements pretty frequently" ChatGPT 5 rozwiązał źle większość zadań egzaminacyjnych. Nadaje się do szukania ze źródłami, które można sprawdzić. | `[sprawdzone]` |
| W017 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1jz0ba4/is_there_any_actual_use_case_for_ai_for/mn2n6ad/), 2025-04-14 | "I find it hard to imagine any competent engineer will be using AI for actual calculations anytime soon." Obliczenia są już określone normą. AI pomaga pisać i poprawiać kod w Pythonie, może też optymalizować przez gotowe wzory. | `[sprawdzone]` |
| W018 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1jz0ba4/is_there_any_actual_use_case_for_ai_for/oa6iadr/), 2026-03-13 | "the calculations and formulas used can sometimes be incorrect" Dobry do tekstów i pytań, zawodny przy wymiarowaniu elementów. | `[sprawdzone]` |
| W019 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1hbthqz/the_next_time_you_think_about_posting_to_ask_how/m1jmllb/), 2024-12-11 | "it failed basic calculations and conversions pretty regularly but was right occasionally" Przydatny do znajdowania źródeł i niczego więcej. | `[sprawdzone]` |
| W020 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1boarbe/structural_design_engineer_with_ai/kwo75zy/), 2024-03-26 | "AI is much more useful for learning than designing right now." Pomaga w nauce programowania, nikt nie powinien mu ufać w obliczeniach projektowych. | `[sprawdzone]` |
| W021 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1vuqawe/new_engineer_feeling_lost_and_depressed/p5736nz/), 2026-08-22 | "Not for calculations obviously but there's A LOT of things you can make easier" Szybko znajduje wyjaśnienia norm i pomaga w skryptach, ale nie w obliczeniach. | `[sprawdzone]` |
| W022 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1stsfe5/ai_what_does_the_future_look_like/ohvzco3/), 2026-04-23 | "most LLMs will straight up make stuff up to get something passing for a result out" Model zmyśla zamiast przyznać, że nie umie. | `[sprawdzone]` |
| W023 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/13dcenj/chatgpt_vs_simple_beam_round_002/jjk6ja9/), 2023-05-10 | "ChatGPT is notoriously bad at math" Komentarz pod próbą policzenia prostej belki: mylą się kolejność działań i jednostki. | `[sprawdzone]` |
| W024 | [Reddit (przez pullpush)](https://www.reddit.com/r/StructuralEngineering/comments/1k2v1z4/how_do_you_use_ai_as_a_structural_designer/mnxj23x/), 2025-04-19 | "It’s not going to do analysis and design calculations (not yet anyways)." Dobry do e-maili i kodu. Jako dobry przykład podaje model uczony na znanych danych i testowany na reszcie. | `[sprawdzone]` |
| W025 | [App Store](https://apps.apple.com/us/app/ibeams/id398882202), 2011-10-29 | "Please make it so units show next to the numbers on the main screen." Narzędzie do sprawdzania wyników większych modeli i zabawy danymi. Jednostka przy liczbie daje pewność, że dane są dobre. | `[sprawdzone]` |
| W026 | [App Store](https://apps.apple.com/us/app/ibeams/id398882202), 2011-07-05 | "you lose all your work when returning to iBeams as it defaults back to a blank entry calc" Przełączenie aplikacji kasuje dane, brakuje też eksportu wyników. | `[sprawdzone]` |
| W027 | [App Store](https://apps.apple.com/us/app/ibeams/id398882202), 2015-01-24 | "You can't do combined loading with this app so it is not very helpful." Zapłaci za łączenie siły skupionej z obciążeniem rozłożonym na części i na całości belki. | `[sprawdzone]` |
| W028 | [App Store](https://apps.apple.com/us/app/ibeams/id398882202), 2014-10-08 | "this app was a lifesaver to find for my homework!" Student architektury chwali wykresy sił tnących, momentów i ugięcia. | `[sprawdzone]` |
| W029 | [App Store](https://apps.apple.com/us/app/ibeams/id398882202), 2011-09-15 | "How about saving to PDF?" Chce też belki ze wspornikiem i własnego ustawiania podpór. | `[sprawdzone]` |
| W030 | [App Store](https://apps.apple.com/us/app/beam-hpc/id1447917199), 2019-11-24 | "follows the same methodology taught in mechanics books without being distracting like most other programs of similar type" Prosty program z ładnymi wykresami, zgodny z podręcznikiem i bez zbędnych dodatków. | `[sprawdzone]` |
| W031 | [App Store](https://apps.apple.com/us/app/structural-engineering-calc/id590507987), 2019-03-13 | "No code references, this is quite useless when you are asked to enter all parts of any equation." Brak odwołań do normy i konieczność wpisania wszystkich składników wzoru. | `[sprawdzone]` |
| W032 | [App Store](https://apps.apple.com/us/app/concrete-calculator-all-in-one/id1587170686), 2024-12-07 | "has no decimal point so the least you can enter for depth is 1m" Pole nie przyjmuje ułamków, więc płyty 100 mm nie da się wpisać. | `[sprawdzone]` |
| W033 | [App Store](https://apps.apple.com/us/app/a-beam/id477748904), 2015-04-15 | "there is no double beam reinforcement calculation, there is only single beam reinforcement calculation" Program się zawiesza i nie liczy zbrojenia ściskanego. | `[sprawdzone]` |
| W034 | [App Store](https://apps.apple.com/us/app/crsi-rebar-reference/id1423271565), 2021-10-07 | "Why would this app start with a sign-in screen?" Wynik nie zależy od tego, kto pyta, więc logowanie tylko przeszkadza. | `[sprawdzone]` |
| W035 | [App Store](https://apps.apple.com/us/app/beam-engineering-lite/id1048358824), 2016-04-13 | "Could not do any calculations as it offers in app purchase before I was able to see if it worked." Płatność pojawia się, zanim można sprawdzić działanie. | `[sprawdzone]` |
| W036 | [Google Play](https://play.google.com/store/apps/details?id=com.eigenplus.www.beamdesign), 2020-11-10 | "user have to calculate load manually" Chce, by program sam wyznaczał moment i siłę poprzeczną z obciążeń. Opinię uznało za pomocną 27 osób. | `[sprawdzone]` |
| W037 | [Google Play](https://play.google.com/store/apps/details?id=com.eigenplus.www.beamdesign), 2020-11-11 | "plz provide the design should be converted into pdf format" Prośba o eksport do PDF. | `[sprawdzone]` |
| W038 | [Google Play](https://play.google.com/store/apps/details?id=com.eigenplus.www.beamdesign), 2023-01-27 | "i can't find a T section for section capacity sector" Brakuje przekroju teowego przy sprawdzaniu nośności. | `[sprawdzone]` |
| W039 | [GitHub](https://github.com/fib-international/structuralcodes/issues/322), 2026-03-05 | "The docstring states the return value is in MPa" Opis nośności na ścinanie VRdc podawał MPa, a wzór 6.2 z EC2 daje siłę w N. | `[sprawdzone]` |
| W040 | [GitHub](https://github.com/fib-international/structuralcodes/issues/305), 2025-12-15 | "expects fck as an input, NOT fcm" Odkształcenie graniczne liczone ze średniej zamiast z charakterystycznej wytrzymałości betonu. | `[sprawdzone]` |
| W041 | [GitHub](https://github.com/fib-international/structuralcodes/issues/190), 2024-10-10 | "if there are plans to implement national annexes in the future" Pytanie o załączniki krajowe do EC2. Opiekunowie: jest plan, ale jeszcze nic nie wdrożono. | `[sprawdzone]` |
| W042 | [GitHub](https://github.com/fib-international/structuralcodes/issues/139), 2024-08-19 | "Some descriptions and results lack information about units." Wyniki nie mówią, w jakich są jednostkach. Głosy w dyskusji wolą stały zestaw jednostek niż dowolność. | `[sprawdzone]` |
| W043 | [GitHub](https://github.com/fib-international/structuralcodes/issues/137), 2024-08-19 | "Improved documentation would clarify this behavior." Umowa znaków jest inna niż w programach komercyjnych i trzeba ją opisać. (ten sam autor co W042) | `[sprawdzone]` |
| W044 | [GitHub](https://github.com/fib-international/structuralcodes/issues/144), 2024-08-19 | "discrepancies were found compared to established software" Użytkownik porównuje wykres moment-krzywizna ze znanym programem i zgłasza różnice. (ten sam autor co W042) | `[sprawdzone]` |
| W045 | [GitHub](https://github.com/fib-international/structuralcodes/issues/136), 2024-08-19 | "Creating rectangular reinforced concrete sections is a common task." Prostokąt ze zbrojeniem powinien powstawać jednym krótkim poleceniem. (ten sam autor co W042) | `[sprawdzone]` |
| W046 | [GitHub](https://github.com/robbievanleeuwen/concrete-properties/issues/159), 2026-02-09 | "How to find concrete and steel stresses given external serviceability actions N, Mx and My" Potrzeba naprężeń w betonie i stali dla zadanych sił użytkowych. | `[sprawdzone]` |
| W047 | [GitHub](https://github.com/robbievanleeuwen/concrete-properties/issues/48), 2022-09-30 | "As typically you're interested in the answer in these units?" Wyniki w N i mm są niewygodne, inżynier chce kN i kNm. | `[sprawdzone]` |
| W048 | [GitHub](https://github.com/robbievanleeuwen/concrete-properties/issues/154), 2025-09-02 | "So far I’ve found a method that works, but it’s too slow." Szukanie osi obojętnej dla wielu trójek N, Mx, My jest zbyt wolne. | `[sprawdzone]` |
| W049 | [GitHub](https://github.com/robbievanleeuwen/concrete-properties/issues/155), 2025-09-26 | "crashes Python without generating any error" Wykres interakcji M-N wyłącza program bez komunikatu. | `[sprawdzone]` |
| W050 | [GitHub](https://github.com/JWock82/Pynite/issues/247), 2025-03-10 | "are displaying the headings but no content" Raport PDF ma nagłówki reakcji i sił, ale puste tabele. | `[sprawdzone]` |
| W051 | [GitHub](https://github.com/JWock82/Pynite/issues/275), 2025-07-09 | "give erroneous reactions, moments, shears, and displacements" Układ geometrycznie zmienny (przegub w środku belki) daje liczby zamiast błędu. | `[sprawdzone]` |
| W052 | [GitHub](https://github.com/JWock82/Pynite/issues/277), 2025-08-14 | "Why is the direction of the load on one beam opposite to the other three?" Niejasny układ osi lokalnych odwraca kierunek obciążenia. | `[sprawdzone]` |
| W053 | [GitHub](https://github.com/JWock82/Pynite/issues/251), 2025-04-03 | "It usually takes about 5 seconds on my machine compared to a couple hundred ms with OpenSees" Zbyt wolny silnik do aplikacji interaktywnej. | `[sprawdzone]` |
| W054 | [GitHub](https://github.com/JWock82/Pynite/issues/279), 2025-08-19 | "I am finding it difficult to install PDFKit" Raport zależny od zewnętrznego programu do PDF nie działa na części komputerów. Prośba o czysty HTML. | `[sprawdzone]` |
| W055 | [GitHub](https://github.com/imartincei/CalcpadCE/issues/334), 2026-10-28 | "I frequently need to export the PDF just to check page breaks, tables, headings and overall layout." Długie raporty konstrukcyjne wymagają podglądu stron A4 takiego jak w PDF. | `[sprawdzone]` |
| W056 | [GitHub](https://github.com/imartincei/CalcpadCE/issues/345), 2026-10-30 | "reusing a name by accident silently changes all results that follow, and the error is hard to find" Prośba o ostrzeżenie, gdy zmienna zostaje nadpisana. | `[sprawdzone]` |
| W057 | [GitHub](https://github.com/imartincei/CalcpadCE/issues/187), 2026-08-14 | "It be useful to have control over whether units are displayed in numerical expressions." Zapis M = F·L = 10·1 = 1 kNm jest czytelniejszy niż jednostka przy każdej liczbie. | `[sprawdzone]` |
| W058 | [Inżynier Budownictwa](https://inzynierbudownictwa.pl/refleksje-po-chorzowsko-katowickiej-katastrofie-budowlanej-2/), 2007-04-10 | "Młodzi projektanci konstrukcji często bezkrytycznie ufają wydrukom komputerowym" Zasada ograniczonego zaufania: łatwo o błąd we wprowadzaniu, a model nie zawsze wiernie oddaje rzeczywistość. | `[sprawdzone]` |
| W059 | [Inżynier Budownictwa](https://inzynierbudownictwa.pl/zakres-odpowiedzialnosci-autorow-programow-komputerowych/), 2016-10-14 | "program nie ostrzegł jednoznacznie o możliwych błędach i niepełnym zaimplementowaniu normy PN-EN-1999" Program bez pełnej normy dał wyniki, przez które urządzenie było przeciążone ponad trzykrotnie. Odpowiada projektant. | `[sprawdzone]` |
| W060 | [Inżynier Budownictwa](https://inzynierbudownictwa.pl/nowoczesne-technologie-a-odpowiedzialnosc-inzyniera/), 2026-12-01 | "samo uzyskanie wyniku obliczeń jest dopiero początkiem pracy inżyniera" Redakcyjny opis podcastu z profesorem: czarna skrzynka programów, walidacja i weryfikacja, sterowanie promptami. | `[sprawdzone]` |
| W061 | [PIIB](https://www.piib.org.pl/aktualnosci/informacje-biezace/5875-fundament-i-algorytm-polskie-budownictwo-w-epoce-sztucznej-inteligencji-strukturalna-transformacja-sektora-suwerennosc-danych-oraz-redefinicja-rol-uczestnikow-procesu-budowlanego), 2026-06-22 | "To człowiek pozostaje punktem, w którym dane przekształcają się w decyzję, a decyzja w odpowiedzialność." Omówienie raportu na stronie izby: AI wzmacnia rolę inżyniera jako osoby krytycznie oceniającej wyniki. | `[sprawdzone]` |
| W062 | [Opinie na stronie producenta](https://kalkulatoryinzynierskie.pl/opinie/), 2022-11-22 | "Ocena istniejących konstrukcji wymaga narzędzi prostych i szybkich w użyciu" Biuro robiące ekspertyzy. Opinia wybrana przez producenta, więc słaby dowód. Data dotyczy strony, nie opinii. | `[sprawdzone]` |
| W063 | [3dcad.pl](https://3dcad.pl/forum/ogolne-forum-cae/298/specbud/), 2008-04-28 | "Program Specbudu generuje szkic zbrojenia, ale to jest w zasadzie do niczego nie przydatne" Porównanie cen belki żelbetowej: 793 i 752 zł brutto. Szkic bez eksportu do CAD nic nie daje. | `[sprawdzone]` |
| W064 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/robot,8/kalkulator-zelbetu-robot-office-robot-expert-v-19-0,35.html), 2006 | Kalkulator żelbetu w Robocie porównany z przykładami z podręcznika: przy skręcaniu dwukrotna różnica w rozstawie strzemion i zbrojeniu podłużnym, samo ścinanie zgodne. | `[wyszukiwarka]` |
| W065 | [konstruktorbudowlany.fora.pl](https://konstruktorbudowlany.fora.pl/robot,8/minimalne-zbrojenie-dla-1992-1-1,2106.html), ok. 2010 | Zbrojenie z Robota to 0,98 minimum liczonego ręcznie. Winna domyślna odchyłka otulenia 10 mm, której użytkownik nie zauważył. | `[wyszukiwarka]` |
| W066 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/robot,8/notka-obliczeniowa-belki-ukosne,8039.html), ok. 2012 | Student martwi się, że w notce belki według Eurokodu brakuje sprawdzeń. Odpowiedź: szczegółowa jest tylko wersja PN-B. | `[wyszukiwarka]` |
| W067 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/graitec-advance,56/wymiarowanie-slupow-zelbetowych_roznice-wynikow,21401.html), 2024-11 | Dwie funkcje jednego modułu dają sprzeczne wyniki dla tych samych prętów. Producent uznał to za normalne, zaufanie spadło. | `[wyszukiwarka]` |
| W068 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/robot,8/ugiecie-w-robocie,1767.html), 2009-12 | Porównanie z PL-Win, RM-Win i Specbudem: Robot miał zawyżać zbrojenie z warunku ugięcia kilka razy. | `[wyszukiwarka]` |
| W069 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/nowe-programy,3/nowy-pl-win,980-15.html), ok. 2009 | "To czemu ufamy zależy od projektanta i jego doświadczenia." Zaufanie do programu bierze się z lat używania. Opisanej metody ugięć użytkownik nie umie sprawdzić. | `[wyszukiwarka]` |
| W070 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/hyde-park,18/chat-gpt-czy-nam-zagraza,19993.html), 2023-04 | Wątpliwości, czy ChatGPT zastąpi ocenę inżynierską. Obawa przed utratą umiejętności. | `[wyszukiwarka]` |
| W071 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/inne-programy,10/programy-do-obliczen-mathcad-matlab-mathematica-maple,6451.html), 2013 | Studenci wybierają Mathcada, bo w projekcie trzeba pokazać liczby podstawione do każdego wzoru. | `[wyszukiwarka]` |
| W072 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/programowanie,14/program-do-recznych-przeliczen-excel-czy-mathc,7546.html), 2014 | Excel mimo niewygodnych wzorów albo darmowy SMath, który łatwo sprawdzić. | `[wyszukiwarka]` |
| W073 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/konstrukcje-zelbetowe,31/konstrukcje-zelbetowe,50.html), 2006 | Uwagi do udostępnionego arkusza: wyraźnie oznaczyć pola danych i dodać stronę gotową do druku. | `[wyszukiwarka]` |
| W074 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/nowe-programy,3/pakiet-programow-prosba-o-rade,4516-15.html), 2009-2017 | Zwykłe elementy liczy w Specbudzie po około 2 minuty każdy, a RM-Win zostawia na nietypowe schematy. | `[wyszukiwarka]` |
| W075 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/nowe-programy,3/subskrypcja,17629.html), ok. 2021 | Abonament boli w miesiącach bez zleceń, ale obniża próg wejścia dla małych biur. | `[wyszukiwarka]` |
| W076 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/konstrukcje-zelbetowe,31/nosnosc-istniejacego-stropu-zelbetowego,7409.html), ok. 2014 | Zbrojenie nieznane: zamiast zgadywać trzeba je odkuć. Przy założonym C12/15 nośność wyszła, a ugięcie nie, choć strop nie był ugięty. | `[wyszukiwarka]` |
| W077 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/konstrukcje-zelbetowe,31/nosnosc-plyty-fundamentowe-bez-zbrojenia,21299.html), 2024-10 | Odwierty dały grubość i wytrzymałość, a zbrojenia nie znaleziono. Trzeba wtedy liczyć jak beton niezbrojony. | `[wyszukiwarka]` |
| W078 | [konstruktorbudowlany.fora.pl](http://www.konstruktorbudowlany.fora.pl/konstrukcje-zelbetowe,31/strop-zelbetowy-w-istniejacym-budynku,17001-15.html), ok. 2020 | Dane z archiwalnych obliczeń (gładkie pręty 12 mm co 24 cm), grubość potwierdzona jednym otworem. | `[wyszukiwarka]` |
| W079 | [konstruktorbudowlany.fora.pl](https://konstruktorbudowlany.fora.pl/robot,8/autodesk-robot-structural-analysis-2013-standard,17597.html), ok. 2021 | Robot dobry do stali, bardzo słaby do żelbetu. Polecany AxisVM. | `[wyszukiwarka]` |
| W080 | [Eng-Tips](https://www.eng-tips.com/threads/concrete-software.297088/), ok. 2011 | Niechęć do narzędzi, których nie widać od środka. Wskazane błędy w Enercalc i TEDDS, preferencja dla własnych arkuszy. | `[wyszukiwarka]` |
| W081 | [Eng-Tips](https://www.eng-tips.com/threads/what-type-of-software-do-you-use-for-connection-design.521273/), ok. 2024 | Arkusz potrafi ukryć więcej niż program, który drukuje pełne kroki z numerami punktów normy. | `[wyszukiwarka]` |
| W082 | [Eng-Tips](https://www.eng-tips.com/threads/minor-calculations-as-a-structural-engineer.521248/), ok. 2024 | ClearCalcs i SkyCiv podane jako przykłady programów, w których widać obliczenia. | `[wyszukiwarka]` |
| W083 | [Eng-Tips](https://www.eng-tips.com/threads/excel-is-evil.476984/page-2), 2020-12 | "Its impossible to really review an excel sheet unless the raw sheet is provided" Recenzent rzadko dostaje sam plik arkusza, więc nie widzi wzorów. | `[wyszukiwarka]` |
| W084 | [Eng-Tips](https://www.eng-tips.com/threads/calculation-presentation-formatting.508107/), ok. 2023 | "It's these hidden equations in Excel that make me cautious about trusting spreadsheets produced by others" Ukryte wzory obniżają zaufanie do cudzych arkuszy. | `[wyszukiwarka]` |
| W085 | [Eng-Tips](https://www.eng-tips.com/threads/excel-is-evil.476984/), 2020-12 | Ufa prostym arkuszom z odwołaniami, które drukują równania w zwykłym zapisie. | `[wyszukiwarka]` |
| W086 | [Eng-Tips](https://www.eng-tips.com/threads/extent-of-software-validation.447733/), ok. 2018 | Przykłady zaskakujących ustawień domyślnych i braków w STAAD, RISA, ETABS i SAP2000. | `[wyszukiwarka]` |
| W087 | [Eng-Tips](https://www.eng-tips.com/threads/other-than-checking-qa-qc-how-much-hand-calcs-are-you-doing.501549/), ok. 2023 | Pełne liczenie ręczne większych układów jest nieopłacalne i też rodzi błędy. Program wystarcza, jeśli użytkownik go rozumie. | `[wyszukiwarka]` |
| W088 | [Eng-Tips](https://www.eng-tips.com/threads/pencil-paper-vs-software-for-calcs.137936/), 2005 | Praktykant ufał komputerowi, dopóki własne obliczenia ręczne nie pokazały złych danych wejściowych. | `[wyszukiwarka]` |
| W089 | [Eng-Tips](https://www.eng-tips.com/threads/doing-engineering-calculations-from-first-principles.492797/), 2022 | Bez umiejętności ręcznych nie da się ocenić, czy wynik ma sens. | `[wyszukiwarka]` |
| W090 | [Eng-Tips](https://www.eng-tips.com/threads/resources-to-study-structural-software-applications.490597/), 2022-01 | "I think your path is backwards." Odpowiedź dla osoby, która chce zacząć od programów. Inny głos: samouczki razem ze sprawdzaniem ręcznym. | `[wyszukiwarka]` |
| W091 | [Eng-Tips](https://www.eng-tips.com/threads/new-engineers.497744/), 2022-08 | Młodzi zmieniają dane na ślepo, aż program pokaże, że warunek jest spełniony. | `[wyszukiwarka]` |
| W092 | [Eng-Tips](https://www.eng-tips.com/viewthread.cfm?qid=426463), 2017-06 | Zmienianie rozpiętości, przekrojów i obciążeń uczy szybciej niż żmudne liczenie, jeśli sprawdza się reakcje i kształt ugięcia. | `[wyszukiwarka]` |
| W093 | [Eng-Tips](https://www.eng-tips.com/threads/total-longitudinal-reinf-reported-by-etabs-is-not-equal-to-flexure-shear-torsion.516988/), ok. 2024 | ETABS według EC2: suma składników zbrojenia podłużnego mniejsza o 705 mm² od podanego całkowitego, bo pochodzą z różnych kombinacji. | `[wyszukiwarka]` |
| W094 | [Eng-Tips](https://www.eng-tips.com/threads/etabs-ultimate-c-21-0-0-beam-design-using-aci-318-14.518907/), ok. 2024 | 642 mm² na zginanie i 766 mm² na skręcanie nie zgadza się z podanymi 934 mm². Program nie tłumaczy skąd. | `[wyszukiwarka]` |
| W095 | [Eng-Tips](https://www.eng-tips.com/threads/analysis-and-design-the-compatibility-torsion-on-the-concrete-beams.424329/), ok. 2017 | Prawie zerowa sztywność skrętna w modelu ukrywa też skręcanie potrzebne do równowagi. Drugi rozmówca się nie zgadza. | `[wyszukiwarka]` |
| W096 | [Eng-Tips](https://eng-tips.com/viewthread.cfm?qid=464512), ok. 2020 | Sprawdzane programy do słupów w ogóle nie liczą skręcania. | `[wyszukiwarka]` |
| W097 | [Eng-Tips](https://www.eng-tips.com/threads/existing-spandrel-does-not-meet-torsional-code-requirements.583369/), ok. 2025-12 | Istniejąca belka krawędziowa ma za duży rozstaw strzemion na skręcanie i trzeba zdecydować, co dalej. | `[wyszukiwarka]` |
| W098 | [Eng-Tips](https://www.eng-tips.com/threads/enercalc.322513/), 2012 | Enercalc wygrywa z TEDDS dzięki wprowadzaniu jak w formularzu i szybkości. | `[wyszukiwarka]` |
| W099 | [Eng-Tips](https://www.eng-tips.com/threads/clear-calcs.583371/), ok. 2025 | ClearCalcs ładuje się szybciej i działa stabilniej niż Enercalc, ale ma mniej modułów. | `[wyszukiwarka]` |
| W100 | [Eng-Tips](https://www.eng-tips.com/threads/structural-steel-design-software-opinions.445143/), 2018 | "for most small firms the cost of analysis software has gotten out of hand." Mała firma z małymi zleceniami nie udźwignie ceny programu. | `[wyszukiwarka]` |
| W101 | [Eng-Tips](https://www.eng-tips.com/threads/structural-analysis-design-software-licensing-of-older-versions.470745/), 2020 | Uzależnienie od dostawcy: w połowie projektu nie ma obrony przed podwyżką. Autor pracował u producentów, więc nie jest neutralny. | `[wyszukiwarka]` |
| W102 | [Eng-Tips](https://www.eng-tips.com/viewthread.cfm?qid=460333), 2019 | Niespodziewana dopłata około 25 tys. dolarów sprawiła, że firma zrezygnowała z dostawcy. | `[wyszukiwarka]` |
| W103 | [Eng-Tips](https://www.eng-tips.com/threads/shop-drawing-review-question.497436/), ok. 2022 | 400 stron obliczeń zniechęciło do sprawdzania. Rada: strona wstępna z danymi i kryteriami. | `[wyszukiwarka]` |
| W104 | [Eng-Tips](https://www.eng-tips.com/threads/is-a-calculation-package-required-per-ibc.573838/), ok. 2025 | Zestawy po 3600 i 10 000 stron, bo program drukuje wszystko. Tego nikt nie sprawdzi. | `[wyszukiwarka]` |
| W105 | [Eng-Tips](https://www.eng-tips.com/threads/calculation-packs.483293/), ok. 2021 | Sprawdzający czyta głównie krótkie podsumowanie. | `[wyszukiwarka]` |
| W106 | [Eng-Tips](https://www.eng-tips.com/threads/analyzing-structural-capacity-of-old-concrete-beams.128775/), 2005 | Stara belka bez rysunków: odwierty, prześwietlenie, odkucie strzemion, a awaryjnie ścinanie przenoszone przez sam beton. | `[wyszukiwarka]` |
| W107 | [Eng-Tips](https://www.eng-tips.com/threads/point-load-added-to-unknown-existing-beam-with-new-column-under-point-load.493670/), 2022 | Pierwsze przybliżenie: słaby beton, minimalne zbrojenie, zero strzemion. Potem porównanie z momentem rysującym. | `[wyszukiwarka]` |
| W108 | [Eng-Tips](https://www.eng-tips.com/threads/designing-a-beam-as-doubly-reinforced-though-it-could-be-done-single-reinforced.468337/page-2), 2020 | Program podaje zbrojenie potrzebne i pomija istniejące pręty górne, więc belka niesłusznie trafia na listę do wzmocnienia. | `[wyszukiwarka]` |
| W109 | [Eng-Tips](https://www.eng-tips.com/threads/existing-beam-added-shear-capacity.221830/), 2008 | Strzemiona w istniejącej belce mają rozstaw większy niż d/2 i nie wiadomo, ile można im przypisać. | `[wyszukiwarka]` |
| W110 | [Eng-Tips](https://www.eng-tips.com/threads/concrete-beam-end-moments.320413/), 2012 | Obliczenie wstecz z wykazu prętów dało dopuszczalne obciążenie użytkowe niższe o około 60%. | `[wyszukiwarka]` |
| W111 | [Eng-Tips](https://www.eng-tips.com/threads/why-i-so-distrust-ai-ae-in-buried-concrete.574252/), 2025-09 | Codziennie pyta ChatGPT o ACI 318-25, trafność ocenia na około 85% i uważa to za niepokojące. | `[wyszukiwarka]` |
| W112 | [Eng-Tips](https://www.eng-tips.com/threads/testing-frontier-ai-models-on-real-engineering-tasks-%E2%80%94-what-should-i-throw-at-them.586294/), 2026-04 | Zbiornik: sprawdzenie na ciecz dobre, a przypadek wiatru na pusty zbiornik dał bezsensowne 9 mm ściany. | `[wyszukiwarka]` |
| W113 | [Eng-Tips](https://www.eng-tips.com/threads/time-for-another-ai-discussion.589097/), 2026-09 | Przepisanie programu funkcja po funkcji z AI: 2 godziny zamiast 2 dni, razem ze sprawdzeniem. | `[wyszukiwarka]` |
| W114 | [Eng-Tips](https://www.eng-tips.com/threads/any-reliable-ai-can-comply-question-and-perform-detail-calculation.580293/page-2), 2025-11 | AI wypisuje kroki z wgranej normy, a inżynier sam buduje i testuje arkusz. | `[wyszukiwarka]` |
| W115 | [Eng-Tips](https://www.eng-tips.com/threads/how-are-you-using-ai-in-your-engineering-practice.589737/), 2026-11 | AI podało, że 101°C to 350°F. Inni w wątku chwalą AI jako drugie sprawdzenie. | `[wyszukiwarka]` |
| W116 | [Eng-Tips](https://www.eng-tips.com/threads/artificial-intelligence-in-structural-engineering.525754/page-2), 2025-01 | Kod VBA od ChatGPT oceniony wysoko, bo kod ma twardsze reguły niż projektowanie. | `[wyszukiwarka]` |
| W117 | [Materiały Budowlane](https://science.materialybudowlane.info.pl/wp-content/uploads/2026/09/s113-119.pdf), 2026-09 | Artykuł przeglądowy: ChatGPT użyty do pisania kodu Pythona dla geometrii prętów. Wśród ograniczeń odpowiedzialność projektanta. | `[wyszukiwarka]` |
| W118 | [G2](https://www.g2.com/categories/civil-engineering-design/f/structural-engineering), 2026 | SkyCiv: powtarzane minusy to funkcje za dopłatą i wolne tworzenie raportu. To zbiorcze etykiety, liczone jako jeden głos. | `[wyszukiwarka]` |
| W119 | [Capterra](https://www.capterra.com/p/173974/ClearCalcs/reviews/), bez daty | ClearCalcs: duża oszczędność czasu wobec arkuszy, ale błędy widoku wymagają odświeżenia strony. | `[wyszukiwarka]` |
| W120 | [G2](https://www.g2.com/products/tekla-tedds/reviews), bez daty | Tedds: przy betonie za dużo ustawień, prośba o prowadzenie krok po kroku. | `[wyszukiwarka]` |
| W121 | [G2](https://g2.com/products/structural-engineering-library/reviews), bez daty | Enercalc: ceniony wydruk, który człowiek może prześledzić, i sprawdzanie jednego elementu naraz. | `[wyszukiwarka]` |
| W122 | [Capterra](https://www.capterra.com/p/231463/RISA-3D/), bez daty | RISA-3D: główny minus to wolne działanie dużych modeli. | `[wyszukiwarka]` |
| W123 | [Capterra](https://www.capterra.com/p/147474/SkyCiv-Structural-3D/reviews/), bez daty | Chciał tylko narzędzia do belek, a musiał płacić za większy pakiet. | `[wyszukiwarka]` |
| W124 | [McNeel Forum](https://discourse.mcneel.com/t/3d-reinforcement-components/143526), bez daty | Kosze zbrojenia w 3D bywają niezgodne z normą albo niewykonalne, bo modelujący nie zna zasad konstruowania. | `[wyszukiwarka]` |
| W125 | [Revit Forum](https://revitforum.org/showthread.php/38681-rebar-to-model-or-to-detail), ok. 2018 | Widok 3D się przydaje, ale zmiany projektu są uciążliwe bez dodatków. | `[wyszukiwarka]` |
| W126 | [Revit Forum](https://www.revitforum.org/forum/revit-structure-forum-rst/structure-general-questions/1591-rebar-modeling), ok. 2015 | Pliki puchną, a pręty nie podążają za przesuniętą belką. | `[wyszukiwarka]` |
| W127 | [Autodesk Community](https://forums.autodesk.com/t5/revit-structure-forum/rebar-modelling-in-revit-better-and-faster-than-2d-or-not/td-p/10422141), bez daty | Pręty w 3D miały zmniejszyć o połowę poprawki po pytaniach z budowy. Zwolennicy przyznają, że 2D bywa szybsze. | `[wyszukiwarka]` |
| W128 | [Autodesk Community](https://forums.autodesk.com/t5/revit-structure-forum/us-engineering-requirements-for-reinforcement-opinions/td-p/5886224), bez daty | Uproszczone pręty wystarczą do szacunku i częściowego sprawdzenia kolizji, szczegóły robi osobna osoba. | `[wyszukiwarka]` |
