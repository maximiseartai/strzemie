# 16c. O co użytkownicy proszą producentów i gdzie rynek ma luki

Stan na 30.12.2026. Dane: [potrzeby-rynek.json](dane/potrzeby-rynek.json) (250 wypowiedzi), [mapa-rynku.json](dane/mapa-rynku.json) (32 narzędzia, 9 firm, 10 notatek wydań).

**Wiarygodność:** `[sprawdzone]` = otworzyłem stronę albo plik. `[wyszukiwarka]` = znam tylko streszczenie. `[policzone]` = wyszło ze skryptu. `[ocena]` = mój wniosek. Numery R001 do R250 prowadzą do rekordów z cytatem i linkiem.

## 1. Dziesięć ustaleń, które zmieniają produkt

1. **Ludzie nie proszą o to, z czego Strzemię jest najbardziej dumne.** Wśród 990 publicznych próśb do SkyCiv nie ma ani jednej o pożar konstrukcji, AI, zbrojenie w 3D ani porównanie z badaniami `[policzone]`. To wyróżniki dla nauki i zaufania, a nie odpowiedź na skargi biur.
2. **Najczęstsza skarga dotyczy notki.** Użytkownik chce jednej lub dwóch stron na początek i pełnych kroków na żądanie (R019, R021, R022, R023, R024). Raport ma 20 wypowiedzi i 123 głosy.
3. **Najwięcej głosów zbiera zbrojenie na rysunku:** 684 głosy za prętami w rodzinach Revita (R237), 19 za przeniesieniem ich z Robota (R225), 9 za eksportem do CAD ze SkyCiv (R040). Strzemię dziś tego nie ma.
4. **Skręcanie belki żelbetowej to prawdziwa luka u konkurencji.** W SkyCiv proszą o nie cztery osoby od lutego 2023 r., łącznie 19 głosów, i nic nie wydano (R001 do R004). Specbud nie wymienia skręcania w opisie. Strzemię je liczy i powinno to mówić od razu.
5. **Wynik bez przyczyny niszczy zaufanie.** Robot pisze „Not OK” i nie mówi dlaczego (R233), a notka „nie pokazuje, jak policzono nośność” (R231). Najwyżej ocenioną skargą na aplikację do żelbetu jest brak punktów normy i kroków: 57 oznaczeń „pomocne” (R099).
6. **Dwa widoki nie mogą sobie przeczyć.** W RFEM 6 sprawdzenia przechodzą, a wymagane zbrojenie mówi co innego (R211). Pręty boczne liczą się jako dolne (R213). Ten sam model daje dwa różne zbrojenia (R204).
7. **„Pierwsi na świecie” z próbą do zniszczenia to nieprawda.** ATENA robi to od 2000 r. i działa też na zdalnym pulpicie, a laboratorium VR w Belfaście opisano w 2023 r. Do obrony zostaje węższe zdanie (rozdział 7).
8. **Statiko ma już podobny widok 3D i ogłosiło go cztery dni temu.** 26 grudnia 2026 r. pokazało belkę żelbetową w 3D z prętami, rysami i strefą ściskaną, a pożar ma w tym samym raporcie `[sprawdzone]`. Nie ma polskiego języka, przeglądarki ani porównania z badaniami.
9. **Darmowy kalkulator EC2 po polsku w przeglądarce już istnieje.** FEMonline liczy zbrojenie, rysy i ugięcie bez konta. EurocodeApplied ma polskie parametry krajowe, ale dla jednego przekroju `[sprawdzone]`. Sama darmowość nie wyróżnia.
10. **Dyplomanci są niedocenioną grupą.** 12 z 60 wątków, głównie o betonie, które otworzyłem na forum Dlubal, pisze student lub dyplomant `[policzone]`. Jeden robi nieliniową analizę belki żelbetowej i obliczenia nie chcą się zbiec (R205). To dokładnie zadanie dla naszej próby.

**Zalecenie `[ocena]`:** najpierw krótka notka z przyczyną każdego „nie”, skręcanie na wierzchu i wykaz z rysunkiem prętów. Próba do zniszczenia zostaje twarzą produktu dla studentów. Pożar i kolejne kształty przekrojów nie powinny wyprzedzić tych trzech rzeczy.

## 2. Skąd są dane i jak im ufać

| Źródło | Wypowiedzi | Co widać |
|---|---|---|
| SkyCiv, publiczna lista życzeń | 93 z 990 | głosy, stan, data |
| Google Play, 350 opinii o 28 aplikacjach | 49 | gwiazdki, „pomocne” |
| GitHub, 9 projektów | 33 | reakcje, odpowiedzi |
| Forum Dlubal, 60 wątków | 26 | polubienia, wyświetlenia |
| App Store, 102 opinie | 19 | gwiazdki |
| Autodesk, Eng-Tips, G2, PTC | 30 | tylko streszczenia, głosy z kopii |

- **220 cytatów** skrypt znalazł słowo w słowo w pobranej treści. **30** pochodzi ze streszczeń wyszukiwarki i jest słabszych.
- Dodatnią liczbę głosów ma 172 z 250 rekordów. Dziesięć najsilniej popieranych próśb SkyCiv ma tylko od 22 do 46 głosów, więc to mała społeczność.
- **To nie jest głos Polski.** Polskich wypowiedzi jest tu kilka. Od tego jest wycinek 16a.
- Prośby o normy w SkyCiv dotyczą głównie obu Ameryk, Australii i Azji. Przeniesienie wniosków na polskie biuro to przypuszczenie.
- 15 wypowiedzi to pochwały, zapisane celowo.

**Jak producent traktuje prośby.** SkyCiv wydał 207 z 990 próśb, czyli 21%. Prośby nierozpatrzone mają medianę wieku 2,5 roku, a 260 czeka co najmniej 3 lata. W dziale żelbetu wydano 4 z 58 `[policzone]`.

## 3. Bóle, od najmocniejszych

| Ból | Dowód | Kto to dziś rozwiązuje i za ile | Jak dobrze |
|---|---|---|---|
| **Rysunek i wykaz prętów trzeba robić drugi raz** | 17 wypowiedzi, w tym R237 (684), R225, R039, R040 | Specbud: 890 zł + 590 zł za rysunek. BuildSoft ConCrete Plus: ceny nie znaleziono | dobrze, w programie na Windows |
| **Notka za długa albo bez kroków** | 20 wypowiedzi, 123 głosy: R019, R020, R024 | FRILO i AxisVM mają raport krótki i pełny. TensorNode od 42 EUR/mies. pokazuje podstawienie | dobrze, każdy inaczej |
| **Brak własnej normy lub załącznika** | 18 wypowiedzi. W SkyCiv około 190 próśb zawiera słowa o normach | IDEA, RFEM, FIN EC i Specbud mają polski załącznik | dobrze na Windows, słabo w przeglądarce |
| **Wynik, któremu nie da się zaufać** | 14 wypowiedzi, 4 z siłą 3: R163, R195, R204, R211 | nikt w pełni. IDEA 26.1 rozwija wzory przy kotwach | słabo |
| **Jednostki** | 10 wypowiedzi: R052 (23), R098 (27), R155 | większość programów | dobrze |
| **Nieczytelne wykresy** | 10 wypowiedzi: R125 (36), R131, R139 | różnie | średnio |
| **Skręcanie** | 8 wypowiedzi, 26 głosów | Kalkulatory Inżynierskie 199 zł, IDEA, Tedds, TensorNode | dobrze, ale nie w Specbud ani SkyCiv |
| **Ciche błędy** | R109, R129, R170, R180 | nikt nie obiecuje odmowy z przyczyną | słabo |
| **Obciążenia zbierane ręcznie** | R092, R153, R154, R161 | Specbud z osobnym kalkulatorem, Calcs.com 58 EUR/mies. | dobrze |
| **Osiadanie, przeguby, sprężyny** | R058, R117 (42), R152 | RM-Win, FRILO, FIN EC 350 EUR/rok | dobrze |

Strzemię ma już osiadanie podpór, momenty skręcające, przejazd osi i jednostki kN i kNm. Brakuje mu rysunku, wykazu, przegubów, sprężyn i zebrania obciążeń (raport 14).

## 4. Obejścia, czyli co ludzie robią naprawdę

- **Liczą ręcznie obok programu**, bo notka nie pokazuje nośności (R231), albo używają programu tylko do kontroli (R101).
- **Sprawdzają drogi program darmowym.** Użytkownik RFEM porównał nośność z EurocodeApplied i dostał inny wynik (R195).
- **Zostają przy dwóch wersjach.** RFEM 5 rozdzielał zbrojenie z SGN i SGU, a RFEM 6 już nie (R196).
- **Rysują zbrojenie od nowa** w Revicie po obliczeniach w Robocie (R225) i wstawiają obrazek pręta do wykazu (R241).
- **Pobierają raporty po jednym** i łączą pliki (R029, R030).
- **Piszą własny kod**, bo biblioteka nie ma ich normy (R164) albo praca dyplomowa wymaga programu (R192).
- **Kupują kilka programów.** Jedna osoba podaje około 9 tys. USD rocznie, inna poniżej 4 tys. (R245) `[wyszukiwarka]`.

## 5. Marzenia

| Marzenie | Dowód | Kto najbliżej | Strzemię |
|---|---|---|---|
| Dwie strony: wykresy i dane | R022, R023, R027 | AxisVM, FRILO | notka jest, układ dwustopniowy do sprawdzenia |
| Obciążać aż do zniszczenia i widzieć krzywą | R015, R016, R190, R205 | Response-2000, ATENA | silnik działa, widok pusty |
| Animacja krzywizny na zajęcia | R189 | nie znaleziono gotowej | w planie |
| Linie wpływu i pojazdy | R008 (28), R009, R010, R118 (22) | SCIA 2026, SkyCiv 3D | obliczenia są, wykresu brak |
| Opisane pręty na modelu | R221 (24) | Specbud, RFEM | 3D jest, etykiet nie sprawdzałem |
| Kilka propozycji zbrojenia do wyboru | R091, R150, R224 (38) | Simplex Beam, Specbud | brak |
| Własne domyślne wartości i zapis u siebie | R065, R067, R068 | programy na Windows | zapis jest |
| Zdrowe i skorodowane pręty obok siebie | R198 | RFEM z dodatkiem | brak |

**Głosy przeciwne:** przeciąganie bez możliwości wpisania liczby drażni (R114, R115). Wykres 3D bywa „trudny do użycia w praktyce” (R162). Ktoś chce wyłączać warunki konstrukcyjne (R214).
**Co cieszy:** droga obliczeń (R111, R146), eksperyment na modelu (R145), szybkie „co, jeśli” (R157), dobry PDF (R141, R149), zgodność z pomiarem ugięcia (R156).

## 6. Blokady: dlaczego ludzie nie zmieniają narzędzia

1. **Płacą za cały pakiet, a chcą jednego modułu** (R243). Wyjątek to Struct4U: 12 EUR za godzinę.
2. **Konto i opłata przed pierwszym wynikiem** (R107, R136, R159). Program odpada po minucie.
3. **Cena dla studenta** (R135, 24 głosy).
4. **Nauka trwa godziny** (R124, R197).
5. **Brak własnej normy.** Bez załącznika narzędzie nie wchodzi w grę (R080, R202).
6. **Boją się utraty plików**, dlatego chcą mieć komplet na firmowym serwerze (R065).
7. **Nie wierzą w AI, które samo liczy** (R246 do R248). Producenci to rozumieją: CalcsAI „nigdy nie liczy sam”, tylko uruchamia zwykły kalkulator `[sprawdzone]`.

## 7. „Pierwsi na świecie”: co wolno powiedzieć

Szukałem po angielsku i polsku: wirtualna próba belki, próba w przeglądarce, animacja rys w WebGL, baza badań obok wyniku, aplikacje ML do ścinania, pożar belki online, belka 3D z naprężeniami, nośność istniejącej belki ze stalą St0S, 18G2 i 34GS. Sprawdziłem też 32 narzędzia z mapy, GitHub i sklepy z aplikacjami. Nie szukałem po niemiecku, chińsku i japońsku ani w bazach patentów.

| Hasło | Co znalazłem | Wolno mówić? |
|---|---|---|
| Pierwsza wirtualna próba belki do zniszczenia | ATENA (od 2000 r.), Response-2000, VecTor2, DIANA, [laboratorium VR w Belfaście](https://www.mdpi.com/2227-7102/14/1/6), a strona z apletem Java i dźwiękiem pękania jeszcze [z początku lat 2000](https://www.irbnet.de/daten/iconda/CIB20236.pdf) | **Nie** |
| Pierwsza belka 3D z prętami i rysami | Statiko, RFEM (naprężenia przekroju w 3D), Specbud (pręty), Rebar3D w przeglądarce | **Nie** |
| Pierwszy pożar belki w przeglądarce | StruSoft Simplex Beam z rozkładem temperatury; NovaSolver `[wyszukiwarka]` | **Nie** |
| Pierwszy jawny zapis wzór, liczby, punkt normy | TensorNode, Tedds, Simplex Beam, SkyCiv | **Nie** |
| Pierwsza próba do zniszczenia liczona na żywo w samej przeglądarce, z rysami i prętami w 3D | nie znalazłem. ATENA Cloud wymaga zdalnego pulpitu, aplikacja COMSOL w opisie nie pokazuje rys | **Ostrożnie:** „nie znaleźliśmy drugiego takiego” |
| Wynik zestawiony z podobnymi belkami z laboratoriów | nie znalazłem w żadnym programie. Są artykuły i bazy, a ATENA pisze o setkach prób poza ekranem użytkownika | **Najmocniejsze**, gdy widok powstanie |
| Pełna belka EC2 z polskim załącznikiem i skręcaniem w przeglądarce | nie znalazłem. FEMonline nie podaje załączników, EurocodeApplied liczy jeden przekrój | **Tak, „pierwsza w Polsce, jaką znaleźliśmy”** |

Próba, sprawdzenie i szybki algorytm to dziś w kodzie puste widoki po trzy linie `[sprawdzone]`. Do czasu ich zbudowania żadnego z tych haseł nie wolno użyć.

## 8. Luki: popyt, brak i nasza szansa

| Luka | Popyt | Kto najbliżej i czego mu brakuje | Szansa Strzemienia `[ocena]` |
|---|---|---|---|
| **A. Belka z polskim załącznikiem w przeglądarce, ze skręcaniem i podstawieniem liczb** | 4 prośby o skręcanie od 2023 r., 5 o załączniki od 2024 r.; polski popyt potwierdza dopiero 16a | TensorNode: tylko wartości zalecane. Simplex: 5 innych krajów. Specbud: Windows, bez skręcania | **Duża.** Silnik już to liczy |
| **B. Przyczyna i odmowa zamiast „Not OK”** | R129, R163, R170, R231, R233; skargi od 2017 r. | IDEA 26.0 pokazuje elementy, które zawodzą. Statiko nazywa blokujący warunek, ale przy stopach fundamentowych | **Duża i tania**, ale tylko po zamknięciu cichych przypadków z raportu 14 |
| **C. Próba do zniszczenia dla dyplomanta** | R016, R189, R190, R192, R205; w SkyCiv 7 próśb o nieliniowość, 43 głosy, zero wydanych od 2022 r. | Response-2000: stary, bez EC2. ATENA: płatna i trudna | **Duża dla nauki**, mała dla biur |
| **D. Istniejąca belka według EC2 ze starą stalą: „ile dołożyć”** | słaby tutaj: R085, R086, R198 i 2 z 990 próśb; w raporcie 05 11 głosów | spBeam: tylko ACI i CSA. RCsolver: z 2012 r. EurocodeApplied: jeden przekrój | **Dobra w Polsce**, stale dawne już są. Najpierw potwierdzić popyt rozmową |
| **E. Porównanie z badaniami przy wyniku** | prawie brak: tylko R156 i R191 | nikt | **Pierwsi, ale nikt nie prosi.** Traktować jako dowód zaufania, nie funkcję do sprzedaży |
| **F. Linie wpływu i przejazd w prostym programie do belki** | R008 do R012, R118: 74 głosy, od 2021 r. | SkyCiv ma linie wpływu w programie 3D, nie w belce | **Tania**, obliczenia są |

## 9. Co wygląda na lukę, ale nią nie jest

| Pomysł | Dlaczego nie |
|---|---|
| **3D dla samego 3D** | Zero próśb w SkyCiv. Prośba z Robota (24 głosy) dotyczy liczby prętów na modelu, a nie urody. 3D ma odpowiadać na pytanie „który pręt i dlaczego” |
| **Pożar jako haczyk** | Zero próśb, a mają go Specbud, IDEA, AxisVM, RFEM, Simplex i Statiko. Potrzebny do kompletności, nie do wyróżnienia |
| **Czat z AI** | Zero próśb w SkyCiv. Wprowadzają go SCIA, Calcs.com, Statiko i CalcpadCE. Oceny są ostrożne |
| **Dużo norm z całego świata** | Prośby są liczne, ale każdy chce tylko swojej. Polskiemu użytkownikowi to nic nie da |
| **Darmowy kalkulator przekroju** | Są FEMonline, EurocodeApplied, CalcForge i Prontubeam |
| **Pasek niepewności lub prawdopodobieństwo** | Zero próśb. Dobre w pracy dyplomowej, na ekranie głównym będzie przeszkadzać |
| **Edytor własnych obliczeń** | Zajęte przez Calcpad, CalcTree (34 USD/mies.), Blockpad i Mathcad |

## 10. Mapa rynku

Pełne dane z eksportem, nauką i źródłami dla 32 narzędzi są w JSON. „?” = nie dało się sprawdzić, „–” = nie znaleziono u producenta.

| Narzędzie | Cena | PL język | PL załącznik | Kroki | 3D prętów | Skręcanie | Pożar belki | Istniejąca | Badania | Przeglądarka |
|---|---|---|---|---|---|---|---|---|---|---|
| Specbud | 890 zł | tak | tak | tak | tak | – | moduł przekroju | część. | – | nie |
| Konstruktor | 585–1170 zł | tak | tak | tabele | – | – | – | ? | – | nie |
| Kalkulatory Inżynierskie | 199 zł | tak | ? | tak | nie | tak | – | część. | – | nie |
| RM-Win | – | tak | tak | ? | – | ? | ? | ? | – | nie |
| FIN EC | 350 EUR/rok | ? | tak | raport | – | – | ? | ? | – | nie |
| IDEA StatiCa | 1750–4990 EUR/rok* | tak | tak | tak | tak | tak | tak | część. | ? | nie |
| Robot | – | tak** | tak | słabe | tak | ? | tylko słupy | ? | – | nie |
| RFEM 6 | ? | tak** | tak*** | tak | tak | ? | tablice | część. | ? | nie |
| SCIA 2027 | – | ? | ? | raport | konstrukcja | tak | ? | ? | – | nie |
| FRILO | – | ? | tak | raport | – | ? | ? | ? | – | nie |
| AxisVM | ? | ? | ? | raport | tak | ? | tak | ? | – | nie |
| Tedds | – | nie** | ? | tak | – | tak | ? | ? | – | nie |
| ETABS | ? | ? | ? | raport | tak | tak | – | ? | – | nie |
| SkyCiv | 139 USD/mies. | nie | nie | tak | część. | nie | nie | – | – | tak |
| Calcs.com | 58 EUR/mies. | nie | ? | tak | nie | ? | – | ? | – | tak |
| Simplex Beam | – | – | nie | tak | nie*** | ? | tak | ? | – | tak |
| TensorNode | od 42 EUR/mies. | – | nie | tak | ? | tak | nie | – | nie | tak |
| Statiko | beta za darmo | nie | ? | tak | tak | tak | tak | – | – | nie |
| FEMonline | 0 | tak | – | ? | konstrukcja | ? | nie | – | – | tak |
| EurocodeApplied | 0 | nie | tak | część. | nie | nie | nie | przekrój | – | tak |
| spBeam*** | – | nie | nie | raport | ? | tak | – | tak | – | nie |
| Response-2000 | od autora | nie | nie | wykresy | nie | ? | nie | tak | ? | nie |
| ATENA | ok. 5 USD/h w chmurze | – | nie dot. | pola | tak | tak** | tak | tak | tak | zdalny pulpit |
| **Strzemię dziś** | nie ustalono | tak | tak | tak | tak | tak | w budowie | stale są, trybu brak | dane są, widoku brak | tak |

\* zakres dla wszystkich produktów. \** z pamięci. \*** z wyszukiwarki.

Poza tabelą, a w JSON: CalcTree, ConCrete Plus, XBeam2D, RCsolver, ADAPT-PT/RC, Calcpad, concreteproperties, structuralcodes i Genia. W całej mapie nie udało się ustalić 55 pól, najczęściej trybu istniejącej belki (15) i polskiego załącznika (12).

## 11. Co producenci dodają, a czego nie

| Program | Dodał | Czego nie widać mimo próśb |
|---|---|---|
| IDEA StatiCa 23.0–26.1 | pożar z polem temperatury, EC2:2023, zestawienie stali, rozwijane wzory | – |
| Robot 2024–2027 | polski załącznik z 2018 r. dopiero w 2024 r., potem głównie stal i trzęsienia ziemi | sprężenie (119 głosów od 2017 r.), pręty do Revita, nowy interfejs |
| RFEM 6 | EC2:2023, tabele sprężenia `[wyszukiwarka]` | rozdział zbrojenia SGN i SGU |
| SCIA 2026–2027 | obciążenia ruchome, EC2:2023, analiza w czasie, asystent AI | – |
| FRILO 2026 | belka sprężona, kratownice, cztery załączniki | – |
| Tedds 2026 | wiatr, ugięcia lokalne | nic nowego dla belki EC2 poza poprawką skręcania |
| ETABS v21–v24 | rysy EC2, EC2:2023, edytor raportów | – |
| RISA-3D v21–v23 | normy, skróty, eksport do Excela | – |
| Specbud 14 | Belka Żelbetowa EN z 3D i CAD, pożar przekroju | skręcanie, przeglądarka |
| SkyCiv | 207 z 990 próśb | skręcanie belki, zbrojenie do CAD, linie wpływu w belce |

**Wspólny kierunek:** druga generacja Eurokodów (stara traci ważność 30.03.2028), pożar, krótsze i edytowalne raporty oraz AI jako pomocnik. Strzemię potrzebuje planu na EC2:2023, zanim ukaże się polski załącznik.

## 12. Nowe firmy

| Firma | Co robi | Pieniądze | Co mówią użytkownicy |
|---|---|---|---|
| Spacial (US) | AI i inżynierowie robią projekt domu | 10 mln USD `[wyszukiwarka]` | nie znaleziono |
| Buildcheck (US) | AI szuka błędów na rysunkach | 5,9 mln USD `[sprawdzone]` | nie znaleziono |
| Structured AI (US) | AI sprawdza dokumentację | 4,2 mln USD, razem 5 mln `[sprawdzone]` | nie znaleziono |
| Calcs.com (AU) | kalkulatory i CalcsAI | 2,5 mln w 2022 r., razem 5 mln, waluty nie podano `[sprawdzone]` | szybkie, żelbet rozczarował (R244) |
| Genia (US) | AI układa konstrukcję | 3 mln USD `[sprawdzone]` | za drogo i tylko proste budynki (R246, R247); dziś 1 USD za kredyt albo plan za 750 USD/mies. |
| CalcTree (AU) | arkusze w przeglądarce | 3,8 mln AUD `[wyszukiwarka]` | bez ocen |
| Statiko, TensorNode, Stru AI | belki EC, moduły norm, model z rozmowy | nie znaleziono | nie znaleziono |

**Wniosek `[ocena]`:** duże pieniądze idą w rysunki i całe budynki, a nie w belkę żelbetową. Najgroźniejsi są mali: Statiko i TensorNode. Nie znalazłem polskiej firmy z tej grupy.

## 13. Czego nie udało się przeczytać

| Miejsce | Co się stało | Co tam pewnie jest |
|---|---|---|
| Autodesk Ideas i fora | 403, znam tylko streszczenia | 568 pomysłów do Robota z głosami. **Najcenniejsze do przejrzenia ręcznie**, sortowanie „most kudoed” |
| G2, Capterra, TrustRadius, GetApp, Trustpilot | 403 | oceny 2 i 3 gwiazdki dużych programów. Dla Robota wyszukiwarka nic nie dała |
| Reddit | archiwum stale odpowiadało 429 | rozmowy twórców nowych narzędzi z użytkownikami |
| Komentarze na YouTube | wymagają zalogowanych ciasteczek | pytania pod filmami Specbudu i Robota |
| Pomysły PTC Mathcad, fora INTERsoft | 403 albo zamknięte dla klientów | prośby polskich użytkowników |
| Tekla | pusta odpowiedź 202 | portal pomysłów. Podręcznik Tedds 2026 pobrałem |
| Microsoft Store, Bentley, Graitec, Blockpad | nie sprawdzałem opinii albo strony nie działały | luka |

- **Kopie głosów z Autodesk** mogą mieć kilka lat, a wyszukiwarka bywa niespójna co do autora i daty.
- **Programów biurkowych nie uruchamiałem.** Mapa opiera się na stronach producentów, więc „nie znaleziono” nie znaczy „nie ma”.
- **Statystyki tematów SkyCiv** wynikają z wzorca słów. Cztery tematy „zero” przejrzałem też ręcznie.

## 14. Powtórzenie

```
cd .tmp/16c-rynek
python3 -I skrypty/final_json.py   # wypowiedzi z cytatami sprawdzonymi w pobranej treści
python3 -I skrypty/mapa.py         # mapa rynku i statystyka SkyCiv
python3 -I skrypty/sprawdz.py      # kontrola: pola, długość cytatów, daty, powtórki
```

Pobrane strony leżą w `.tmp/16c-rynek/pobrane/` i nie trafiają do repozytorium.
