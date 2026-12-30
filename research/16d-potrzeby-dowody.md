# 16d. Twarde dowody: co naprawdę psuje belki, na co idzie czas i co działa w nauce

Stan na 30.12.2026. Dane: [`dane/potrzeby-dowody.json`](dane/potrzeby-dowody.json), 103 rekordy. Uzupełnia raport [05](05-glosy-branzy.md) (głosy) i [14](14-kompletnosc.md) (braki programu).

## Jak czytać

- `[sprawdzone]`: otworzyłem źródło, a skrypt potwierdził cytat słowo w słowo (99 rekordów). Część z archiwum Wayback.
- `[wyszukiwarka]`: znam tylko streszczenie (4 rekordy). Słabszy dowód.
- `[policzone]`: mój rachunek. `[ocena]`: mój osąd, nie pomiar.
- Numery P01–P32 to polskie przypadki awarii, D01–D78 to pozostałe dowody.

## 1. Dziesięć ustaleń, które zmieniają produkt

1. **Żelbet rzadko się zawala, a częściej wymaga drogiej naprawy.** W latach 2019–2021 konstrukcję żelbetową miało 17 z 992 obiektów, które uległy katastrofie, czyli 1,7% (D02–D04) `[sprawdzone]`. Osobno GUNB liczy 164 konstrukcje mieszane, a w nich mogły być stropy żelbetowe. Program nie powinien reklamować się ratowaniem życia. Sprzedaje uniknięcie rys, ugięć, wzmocnień i sporów.
2. **Wzór rzadko jest winny. Winne jest to, co do niego weszło.** Jedyną polską katastrofę z 2020 r. przypisaną projektowi spowodowało „błędne przyjęcie schematów statycznych” (D02) `[sprawdzone]`.
3. **Doświadczeni inżynierowie dają bardzo różne wyniki dla tego samego budynku.** Obciążenie tego samego słupa różniło się 2,9 do 4,4 raza. Reakcje belki na trzech podporach różniły się około 2 razy, bo prawie połowa pominęła podatność podpór (D11) `[sprawdzone]`.
4. **Skręcanie i ścinanie to realne polskie awarie, nie temat akademicki.** Rampa pod Krakowem miała T_Ed = 2735 kNm przy nośności 983 kNm (P29). Zawalona belka krawędziowa miała źle zaprojektowane ścinanie i skręcanie (P31) `[sprawdzone]`.
5. **Najczęstszy błąd projektu w polskich przypadkach to detal:** oparcie, zakotwienie, zakład, podcięcie, naroże. Wystąpił w 8 z 16 przypadków z udziałem projektu `[policzone]`.
6. **Pręty górne opadają przy betonowaniu.** W jednej płycie otulina miała 130 mm (P17), w innej wysokość użyteczna spadła miejscami nawet o ponad 25% (P30) `[sprawdzone]`. Program może pokazać skutek, zanim to się stanie.
7. **Samo oglądanie nie uczy.** W badaniu na 854 odpowiedziach studenci, którzy tylko patrzyli na pokaz, wyjaśniali zjawisko tak samo dobrze jak ci, którzy go nie widzieli (24% i 22%). Ci, którzy najpierw przewidywali wynik, osiągnęli 30% (D40) `[sprawdzone]`.
8. **Ładny program może uczyć błędu.** Studenci zmieniali dobre odpowiedzi na złe, gdy kazała im zepsuta symulacja (D42) `[sprawdzone]`. Widok 3D musi więc mówić, czego nie liczy.
9. **Od grudnia 2026 przepisy każą sprawdzać nośność balkonu pod panele i magazyn energii** (D61, D62) `[sprawdzone]`. To pytanie „ile jeszcze można dołożyć”. W 128 głosach raportu 05 balkon i fotowoltaika nie padają ani razu.
10. **Biura nie mają czasu na nowe narzędzie.** 53% pracowni mówi, że brakuje im pieniędzy i czasu na rozwój metod pracy (D48) `[sprawdzone]`. Pierwsza belka musi dać wynik bez szkolenia i instalacji.

## 2. Gdzie rozjeżdża się to, co ludzie mówią, i to, co szkodzi

| Temat | Co mówią (raport 05) | Co pokazują dowody | Wniosek |
|---|---|---|---|
| Czarna skrzynka | 17 głosów: nie widać wzoru | W 20 zgłoszeniach CROSS o programach 10 to zły model, dane lub użycie, 7 to wada programu lub arkusza, 2 niejasny wydruk, 1 AI `[policzone]` | Ślad wzoru buduje zaufanie, ale nie wykryje złej podpory. Potrzebna jest też kontrola założeń |
| AI | 24 głosy, najgłośniejszy temat | Jedno zgłoszenie CROSS (D32) | Głośność nie mierzy szkody. Zasada „bez AI w działaniu” zostaje |
| Wydruk | Za długi albo pusty | Ponad 40 stron wydruku i brak wykazanej równowagi (D22). Niejasne „45 N/mm²” skończyło się zamówieniem niższej klasy betonu (D30) | Na pierwszej stronie: równowaga, C35/45 w pełnym zapisie, założenia |
| Podpory | 1 głos na 128 (szukane po słowach) | Około 2 razy inny wynik (D11), strop na 1 ha do wzmocnienia (P25) | Największa cicha luka |
| Budowa | 1 głos na 128 (szukane po słowach) | Wykonanie ma udział w 17 z 32 przypadków `[policzone]` | Program powinien pokazać, które wymiary są krytyczne na budowie |
| Zmiana projektu | Mówi się o szybkości | Zmiana bez pełnego przeliczenia: 4 z 16 (P01, P07, P23, P30). W USA najczęściej wymieniany błąd to niezauważona zmiana układu (D36) | Porównanie „przed i po” ma chronić, nie tylko przyspieszać |
| Zielony wynik | Obawa przed klikaniem, aż warunek przejdzie | Zmierzone stalowe belki pracują średnio na 40% nośności (D51). Dla żelbetu nie znaleziono pomiaru | Pokazać, co decyduje i ile zostało, a nie tylko „OK” |

## 3. Skąd biorą się szkody

### Katastrofy w Polsce (GUNB)

Lata 2019–2025: 2378 katastrof. Z 2148 spraw z ustaloną przyczyną 82,5% to zdarzenia losowe, 12,9% błędy utrzymania, 4,3% błędy budowy (D08, zestawienie wtórne). Błąd dokumentacji był główną przyczyną 5 razy. Tę liczbę sprawdziłem w siedmiu oryginalnych raportach `[sprawdzone]`.

**Ograniczenie:** rejestr obejmuje tylko gwałtowne zniszczenie. Rysa, ugięcie i wzmocnienie nowego stropu do niego nie trafiają. Dlatego 0,2% nie znaczy, że projekty są bezbłędne.

### Polskie przypadki belek i stropów

Nie znalazłem polskiej statystyki błędów dla belek, więc policzyłem ją sam. Przejrzałem 85 referatów o konstrukcjach żelbetowych z sześciu konferencji Awarie Budowlane (2009, 2011, 2013, 2015, 2017, 2022). Wybrałem 30 polskich przypadków belek, stropów i wsporników. Dodałem artykuł z 2024 r. i wyrok sądu, razem 32.

| Przyczyna | Miała udział | Jedyna przyczyna |
|---|---|---|
| Wykonanie | 17 | 5 |
| Projekt | 16 | 7 |
| Użytkowanie i utrzymanie | 8 | 5 |
| Pożar | 2 | 1 |
| Nieustalona | 2 | 2 |

W 12 przypadkach zawiodło kilka rzeczy naraz. Błędy projektu (16 przypadków, możliwe kilka naraz): detal 8, za mało zbrojenia 5, użytkowalność 5, pominięte obciążenie 4, zmiana bez przeliczenia 4, zły model 3.

**Czy dobry program do belek by to wychwycił?** `[ocena]` Tak: 6. Częściowo: 11. Nie: 15 (płyty na słupach, stemplowanie, korozja, mróz). To uczciwa granica obietnicy.

**Ograniczenia:** eksperci opisują ciekawe przypadki, więc projekt jest tu pewnie nadreprezentowany. Przyczyny przypisałem sam, na podstawie wniosków autorów. Brakuje konferencji z 2019, 2024 i 2026 r.

### Starsze dane z zagranicy

W 295 awariach z błędem fazy projektu 34% to błędy koncepcji, 34% analiza statyczna, 19% rysunki (D10, badanie z 1976 r.) `[sprawdzone]`. Analiza ITB za lata 1962–2020 wymienia wśród błędów stropów i słupów „pomyłki pomiędzy obliczeniami a rysunkami” (D09) `[sprawdzone]`.

## 4. Pięć najgroźniejszych błędów i jak im zapobiec

Kolejność to `[ocena]`: skala szkody, to, czy belka ostrzega rysami, i czy ktoś dziś o to pyta.

### 1. Podpora, której nie ma

- **Dowód:** D11, P25, D02. CROSS: ściana z bloczków zamodelowana jak żelbetowa zostawiła w stropie około połowy potrzebnego zbrojenia (D14).
- **Zanim ktoś popełni błąd:** przy każdej podporze program pyta „na czym leży belka?”: ściana, słup, inna belka, stal. Dla belki i stali pokazuje dwa wyniki, dla podpory sztywnej i podatnej, oraz różnicę.
- **Stała kontrola:** suma reakcji równa się sumie obciążeń, a ugięta oś jest zawsze widoczna. CROSS radzi patrzeć właśnie na te dwie rzeczy (D13, D15).

### 2. Obciążenie albo faza budowy, o które nikt nie zapytał

- **Dowód:** pominięta dynamika schodów stadionu (P09), maszyny na świeżym stropie (P12), belka zabetonowana do 40 z 88 cm i obciążona stropem (P32), kolejność budowy (D16).
- **Zanim ktoś popełni błąd:** krótka lista „jest / nie ma / nie wiem”: ścianki, instalacje, panele, drgania, temperatura, montaż. „Nie wiem” trafia do notki. Osobny stan „budowa” z wiekiem betonu.

### 3. Ścinanie i skręcanie potraktowane jak dodatek

- **Dowód:** P29, P31, D45. Grubą belkę bez strzemion 59 osób z 23 krajów oceniło średnio 1,5 raza za wysoko (mediana 1,15 raza), a zmienność prognoz wyniosła 0,74. Ze strzemionami spadła do 0,35 (D44) `[sprawdzone]`.
- **Wiedza:** miejsce największego naprężenia stycznego w belce wskazało poprawnie tylko 19 do 40% konstruktorów (D38) `[sprawdzone]`.
- **Zanim ktoś popełni błąd:** każde obciążenie ma pole „odległość od osi belki”. Belka krawędziowa i łukowa dostaje pytanie o skręcanie. Wiersz T jest widoczny także przy zerze. Brak strzemion zmienia opis na „zniszczenie bez ostrzeżenia”.

### 4. Koniec pręta i oparcie

- **Dowód:** oparcie 0 do 4 cm (P13), za krótkie zakotwienie odsłonięte przez pożar (P22), brak zbrojenia tam, gdzie żebro wchodzi w podciąg (P11), podcięte belki (P02, D34).
- **Zanim ktoś popełni błąd:** „głębokość oparcia” i „ile pręta za licem” to pola obowiązkowe, bez wartości domyślnej, która przechodzi. Belka na belce od razu rysuje strzemiona podwieszające. Zgadza się to z punktami 2, 5 i 6 listy w raporcie 14.

### 5. Pręty górne nie tam, gdzie na rysunku

- **Dowód:** P17, P30.
- **Skala** `[policzone]`: płyta wspornikowa 180 mm, ø12 co 200, C25/30, d = 149 mm. Opadnięcie prętów o 20 mm zabiera 14% nośności, o 30 mm 21%, o 50 mm 35%.
- **Zanim ktoś popełni błąd:** suwak „pręty górne opadły o…” przy wsporniku i podporze pośredniej. Na rysunku i w notce wymiar d z dopiskiem „krytyczny, sprawdzić przed betonowaniem”.

**Tuż za piątką:** zmiana funkcji i przeciążenie starego stropu (P10, P06) oraz korozja.

**Jak ostrzegać:** nie samym czerwonym okienkiem. W programach medycznych lekarze odrzucali około 62% nawet łagodnych ostrzeżeń (D72) `[wyszukiwarka]`. Lepsze jest pytanie zadane przed wynikiem i brak werdyktu bez odpowiedzi `[ocena]`.

## 5. Sprawdzanie wyników

- Większość inżynierów z badania w Lund widzi w swojej praktyce brak sprawdzania obliczeń (D12) `[sprawdzone]`.
- 35 konstruktorów opisało 64 sposoby znalezienia błędu: doświadczenie 19, porównanie z innym wynikiem 14, dopiero na budowie 12, reguły kciuka 7 (D35) `[sprawdzone]`.
- Porównywania da się nauczyć: trafność wyboru wzrosła z 50% do 67%, a uzasadnienia z 49% do 70% (D37, 34 i 48 studentów) `[sprawdzone]`.
- Panel CROSS uważa ugięcie „21,7 mm” za fałszywą dokładność i woli przedział 10 do 30 mm (D13) `[sprawdzone]`.

**Dla produktu:** szybki algorytm z pracy dyplomowej jest dokładnie tym, czego brakuje: drugim, niezależnym wynikiem do porównania. Ugięcie trzeba podawać jako przedział.

## 6. Na co idzie czas i dlaczego ludzie nie zmieniają narzędzi

| Dowód | Wynik | Słabość |
|---|---|---|
| Ankieta w dużej firmie, 50 osób (D46) | 54% czasu na zarządzanie informacją, 36% na wykonanie, 8% na rozumowanie, 6% na ustalanie zadań | 2007 r., jedna firma, wykres podaje 32% zamiast 36% |
| PIIB, 1936 osób (D47) | biurokracja 63%, przeciążenie 60%, częsta presja 48%, 75% chce zniżek, zwłaszcza na oprogramowanie | wszyscy inżynierowie, nie sami konstruktorzy |
| Podlaska OIIB, 276 odpowiedzi (D48) | 84% uważa ceny projektów za niewystarczające, 53% nie ma środków i czasu na rozwój narzędzi | próba niepewna |
| Autodesk i Kantar, 347 firm (D77) | BIM używa 34% badanych, w firmach projektowych 41% | zlecił producent programu |
| EFCA, Europa (D78) | problem nr 1 to brak ludzi, nr 2 koszty pracy | dane z Polski niepełne |
| NCSEA, USA (D49) | prawie 30% używa AI co tydzień, 85% wskazuje przejrzystość, 26% ma zasady w firmie | brak liczby osób na stronie |

Polskiej ankiety z podziałem czasu na model, sprawdzanie, notkę i poprawki **nie znaleziono**.

**Co decyduje o wymiarach:** w ankiecie 106 konstruktorów 54% wskazało w betonie zarysowanie, a 31% nigdy nie dopuściłoby przekroczenia rys (D50) `[sprawdzone]`. Rysy i ugięcie powinny stać obok nośności, nie pod nią.

## 7. Co udowodniono o wizualizacji i interakcji

| Twierdzenie | Status | Dowód |
|---|---|---|
| Symulacja poprawia wiedzę w porównaniu z jej brakiem | udowodnione, ale w szkołach | g = 0,62 z 46 wyników (D41) |
| Symulacja poprawia rozumowanie | nieudowodnione | g = 0,26, wynik nieistotny (D41) |
| Samo patrzenie wystarcza | obalone w fizyce | 24% wobec 22% dobrych wyjaśnień (D40) |
| Przewidywanie przed wynikiem pomaga | udowodnione w fizyce | 77% wobec 61% trafnych wyników, koszt około 2 minut (D40) |
| Ćwiczenie „czy to ma sens?” pomaga | dobry sygnał, bez losowania | D37 |
| Program uczy też swoich błędów | mała próba, 34 osoby | D42 |
| Gogle i modele 3D uczą belek lepiej | wrażenie | 24 osoby, ocena głównie z wypowiedzi (D43) |
| Realistyczny widok jest lepszy od prostego | raczej odwrotnie | ludzie wolą realizm, a pracują lepiej na widoku uproszczonym (D73) `[wyszukiwarka]` |
| Mapy naprężeń i rysy w 3D pomagają zrozumieć żelbet | **nie znaleziono żadnego badania** | luka |
| Interakcja zmniejsza liczbę błędów w biurze | **nie znaleziono żadnego badania** | luka |

**Dla trybu nauki:** najpierw pytanie („gdzie pojawi się pierwsza rysa?”, „co pęknie pierwsze?”), potem animacja, na końcu pokazanie różnicy. Dwie luki z tabeli to gotowy temat małego badania: dwie grupy studentów, jedna z przewidywaniem, druga bez.

## 8. Istniejące budynki

- 6,8 mln budynków z mieszkaniami. 1,9 mln pochodzi z lat 1945–1978 i mieści 4,9 mln mieszkań (D70) `[sprawdzone]`. Ile z nich ma belki żelbetowe: **nie znaleziono**, spis o to nie pyta.
- W budownictwie uprzemysłowionym jest ponad 6,5 mln balkonów i loggii, a danych o ich stanie brakuje (P28) `[sprawdzone]`.
- Stary strop z za małą liczbą prętów ugiął się do 141 mm i stał (P26). Zwykłe sprawdzenie da tu tylko „nie spełnia”. Rzeczoznawca potrzebuje odpowiedzi, ile strop niesie i z jakim zapasem.
- Poradnik ITB 500/2022 o ocenie konstrukcji żelbetowych jest płatny, treści nie czytałem. Od marca 2026 istnieje EN 1990-2, pierwszy Eurokod o ocenie istniejących konstrukcji (D68) `[wyszukiwarka]`.
- Środowisko już pracuje nad małą liczbą odwiertów: to temat referatu plenarnego z maja 2026 (D71) `[sprawdzone]`.

**Czego brakuje w narzędziach** (z raportu 14): wytrzymałości z odwiertów, ubytku pręta, nieznanego zakotwienia i wyniku w kN/m².

## 9. Co nadchodzi i kiedy uderzy w belkę

| Data | Zmiana | Skutek dla liczącego belkę |
|---|---|---|
| 1.12.2026, już działa | Nowe warunki techniczne, Dz.U. 2026 poz. 1579 | Stosuje się najnowszą normę **po polsku** (D60). Nowy EC2 bez tłumaczenia nie wchodzi z automatu |
| 1.12.2026, już działa | § 309 i § 318: panele i magazyn energii na balkonie | Trzeba wykazać nośność wspornika, także na wiatr |
| 31.12.2026 | § 358 ust. 2 i 4: instalacje słoneczne na nowych budynkach niemieszkalnych ponad 250 m² i na użytkowanych ponad 500 m² przy robotach z pozwoleniem | Nowy ciężar na starych dachach. Są wyjątki techniczne i ekonomiczne (ust. 5) |
| 30.09.2027 | PKN ma wprowadzić drugą edycję Eurokodów | Załączniki krajowe „w czasie późniejszym”, edycji nie wolno mieszać (D64) |
| 1.01.2028 | GWP w świadectwie nowych budynków ponad 1000 m² | Potrzebne kg betonu i stali na belkę. Polska dyrektywy jeszcze nie wdrożyła (D65, D66) |
| 31.03.2028 | Koniec pierwszej edycji Eurokodów | Dwa zestawy wzorów obok siebie. Nowe są ścinanie bez strzemion, rysy i ugięcie (D76) |
| 31.12.2029 | § 358 ust. 3: instalacje słoneczne na budynkach mieszkalnych | Jak wyżej, dla domów |
| 1.01.2030 | GWP dla wszystkich nowych budynków, elektroniczny dziennik budowy (D75) | Notka jako plik z danymi |
| 31.12.2031 | Stare książki obiektu przechodzą na c-KOB (D67) | Wiele stron podaje nieaktualny termin 1.01.2027 |
| bez daty | BIM w zamówieniach | Brak powszechnego obowiązku (D69) `[wyszukiwarka]`. Nie budować pod niego produktu |

Paragrafy WT czytałem w kopii na stronie branżowej. Przed cytowaniem w pracy trzeba sprawdzić Dziennik Ustaw.

## 10. Popyt, którego dziś nikt nie zgłasza

Kolejność według siły podstawy `[ocena]`:

1. **„Czy ten balkon albo dach uniesie jeszcze X kg?”** Pytanie zada wspólnota, instalator i zarządca. Wynik: zapas w kN/m² i lista założeń.
2. **Dwie edycje Eurokodu obok siebie.** Od 2027 r. każdy zapyta, czy stara belka przechodzi w nowej normie i dlaczego nie.
3. **Kilogramy CO₂ na belkę** z podanym źródłem wskaźnika, jako skutek uboczny wymiarowania.
4. **Ocena według EN 1990-2:** zmierzone dane zamiast klasy, mało odwiertów, jawna niepewność.
5. **Kontrola cudzego obliczenia,** także zrobionego przez AI (D32): wpisuję wynik, program mówi, czy jest możliwy.
6. **Karta na budowę:** pięć wymiarów, które trzeba zmierzyć przed betonowaniem.

## 11. Bóle, obejścia, marzenia i blokady w świetle dowodów

| | Dowód | Kto to dziś rozwiązuje |
|---|---|---|
| **Ból:** rozrzut założeń między osobami | D11, D36 | Nie znalazłem programu, który pokazuje wpływ założenia na wynik |
| **Ból:** nikt nie sprawdza | D12, D25 | Procedury w firmach, z różnym skutkiem |
| **Obejście:** porównanie z arkuszem | D35, D26. Arkusz milczy poza swoim zakresem (D23) | Każdy robi własny |
| **Obejście:** zapas „na wszelki wypadek” | D51, D52 | Nikt, bo nie widać, ile go jest |
| **Marzenie:** tańsze oprogramowanie | D47 | Ceny bada raport o rynku (16c) |
| **Marzenie:** przejrzystość | D49, raport 05 | Częściowo Specbud i SkyCiv (raport 14) |
| **Blokada:** brak czasu i pieniędzy | D48 | Narzędzie bez instalacji i szkolenia |
| **Blokada:** odpowiedzialność za podpis | raport 05 | Jawny zakres „sprawdzono / nie sprawdzono” |

**Głosy przeciwne w dowodach:** stal, dla której to zmierzono, ma duży niewykorzystany zapas, więc nie każda nieścisłość szkodzi. Żelbet ostrzega rysami i przenosi siły w inne miejsce (P26). W jednym przypadku obliczenia były dobre, a belkę ktoś uderzył (P20).

## 12. Miejsca, w których nikt tego nie robi

W źródłach tego raportu i w tabeli programów z raportu 14 nie znalazłem narzędzia do belki, które:

1. liczy od razu wynik dla podpory sztywnej i podatnej i pokazuje różnicę,
2. pokazuje utratę nośności po opadnięciu prętów górnych,
3. każe przewidzieć wynik przed jego pokazaniem,
4. podaje ugięcie jako przedział z powodem jego szerokości,
5. odpowiada „ile kg na m² jeszcze” dla balkonu z niepewnym zakotwieniem,
6. ma opublikowane badanie, że wizualizacja żelbetu czegoś uczy.

Brak na liście nie dowodzi, że takiego programu nie ma. Rynek sprawdza raport 16c.

## 13. Czego nie udało się przeczytać

| Źródło | Co się stało | Co tam pewnie jest |
|---|---|---|
| Referaty Awarie Budowlane 2019 | są w otwartym czasopiśmie MATEC Web of Conferences, nie przejrzałem ich | kolejne przypadki do tabeli z rozdziału 3 |
| Referaty Awarie Budowlane 2024 i 2026 | znalazłem tylko programy | nowe przypadki, w tym pełny opis zawalonej belki (P31) |
| Audyt 249 ocen mostów, Wielka Brytania | serwer uczelni nie odpowiada | udział błędów analizy i normy. CROSS potwierdza, że były (D13) |
| Audyt około 500 ocen mostów, Queensland | artykuł tylko w streszczeniu | lista błędów: modele 3D, złe ustawienia domyślne, złe obciążenia |
| Raport końcowy o wiadukcie de la Concorde | znam tylko streszczenia, nie używam go jako dowodu | najlepiej opisany przypadek złego zakotwienia |
| Poradnik ITB 500/2022, EN 1990-2, EN 1992-1-1:2023 | płatne | procedura oceny i nowe wzory |
| Ankieta BIM wśród członków Śląskiej OIIB (2025) | serwis odrzucił pobranie (403) | bariery cyfryzacji w polskich biurach |
| Ankiety ECEC „Digitalisation in Civil Construction” i „BIM in Construction” | znana tylko wzmianka na stronie chorwackiego ministerstwa, bez liczb | cyfryzacja i braki w izbach krajowych |
| Ankieta IStructE o AI, raport PMR o biurach projektowych | po dwa i jedno zapytanie, nie znaleziono | stosunek do AI, wielkość rynku |

Portal orzeczeń sądów jest otwarty. Trafiłem tam na jeden wyrok z pełnym opisem zawalenia belki (P32), a systematycznie go nie przeszukałem. To dobre miejsce na dalsze szukanie.

## 14. Powtórzenie

```
cd .tmp/16d-dowody
venv/bin/python -I skrypty/buduj.py "$PWD" ../../research/dane/potrzeby-dowody.json
```

Skrypt sprawdza każdy cytat w pobranym tekście, zakresy liczb i liczy tabele z rozdziału 3. Próba z celowo zmienionym cytatem kończy się błędem. Katalog `.tmp` nie trafia do repozytorium.

## 15. Źródła

Pełne cytaty i ograniczenia są w pliku danych.

- **P01**: strop z płyt kanałowych, Awarie Budowlane, referaty ZUT 2009, [adres](https://awarie.zut.edu.pl/files/ab2009/referaty/06_konstrukcje_zelbetowe/01_Ajdukiewicz_A_i_inni_Strunobetonowe_plyty_kanalowe-bledy_projektowe_i_wykonawcze.pdf)
- **P02**: belki podcięte na krótkich wspornikach, Awarie Budowlane, referaty ZUT 2009, [adres](https://awarie.zut.edu.pl/files/ab2009/referaty/06_konstrukcje_zelbetowe/03_Godycki-cwirko_T_Stan_awaryjny_i_sposob_wzmocnienia_betonowego_stropu_auli_SPZOZ-u_w_Sztumie.pdf)
- **P03**: dźwigary i płyty dachowe hali, Awarie Budowlane, referaty ZUT 2011, [adres](https://awarie.zut.edu.pl/files/ab2011/referaty/T2_05_Konstrukcje_zelbetowe/01_Ajdukiewicz_A_i_inni_Skutki_oddzialywania_pozaru_na_strunobetonowe_elementy_konstrukcji_hali_wystawowej.pdf)
- **P04**: strop płaski, Awarie Budowlane, referaty ZUT 2011, [adres](https://awarie.zut.edu.pl/files/ab2011/referaty/T2_05_Konstrukcje_zelbetowe/04_Godycki-Cwirko_T_i_inni_Awaryjne_zarysowanie_oraz_bledy_projektowe_stropu_plaskiego_hali_widowiskowo-sportowej.pdf)
- **P05**: strop zespolony na stalowym ruszcie, Awarie Budowlane, referaty ZUT 2011, [adres](https://awarie.zut.edu.pl/files/ab2011/referaty/T2_05_Konstrukcje_zelbetowe/08_Kubiak_J_i_inni_Analiza_przyczyn_zarysowania_plyty_zelbetowej_w_zespolonym_stropie_stalowo-zelbetowym.pdf)
- **P06**: płyta, żebra i podciągi, Awarie Budowlane, referaty ZUT 2011, [adres](https://awarie.zut.edu.pl/files/ab2011/referaty/T2_05_Konstrukcje_zelbetowe/11_Majewski_T_i_inni_Degradacja_stropu_nad_kotlownia_po_okresie_wieloletniej_eksploatacji_oraz_sposob_jego_naprawy.pdf)
- **P07**: strop płaski, Awarie Budowlane, referaty ZUT 2011, [adres](https://awarie.zut.edu.pl/files/ab2011/referaty/T2_05_Konstrukcje_zelbetowe/17_Slowek_G_i_inni_Bledy_projektowe_w_analizie_stropu_plaskiego_jako_przyczyny_stanu_przedawaryjnego.pdf)
- **P08**: stropy monolityczne, Awarie Budowlane, referaty ZUT 2011, [adres](https://awarie.zut.edu.pl/files/ab2011/referaty/T2_05_Konstrukcje_zelbetowe/18_Wesolowski_M_Naprawa_wadliwie_wykonanych_stropow_zelbetowych.pdf)
- **P09**: centralna belka schodów, skręcana, Awarie Budowlane, referaty ZUT 2013, [adres](https://awarie.zut.edu.pl/files/ab2013/referaty/06_Konstrukcje_zelbetowe/01_Ajdukiewicz_A_i_inni_Kaskada_bledow_wiodaca_do_awarii_-_schody_kaskadowe_stadionu_narodowego.pdf)
- **P10**: strop belkowy DZ-3, Awarie Budowlane, referaty ZUT 2013, [adres](https://awarie.zut.edu.pl/files/ab2013/referaty/06_Konstrukcje_zelbetowe/09_Malczyk_A_i_inni_Awaria_stropow_DZ-3_przyczyny_awarii_i_sposob_naprawy_stropow.pdf)
- **P11**: żebra oparte na podciągach, Awarie Budowlane, referaty ZUT 2013, [adres](https://awarie.zut.edu.pl/files/ab2013/referaty/06_Konstrukcje_zelbetowe/12_Niedostatkiewicz_M_i_inni_Stan_awaryjny_stropu_nad_przyziemiem_w_budynku_magazynu_plodow_rolnych.pdf)
- **P12**: strop garażu, Awarie Budowlane, referaty ZUT 2013, [adres](https://awarie.zut.edu.pl/files/ab2013/referaty/06_Konstrukcje_zelbetowe/14_Przybysz_P_i_inni_Stany_awaryjne_stropow_ustrojow_plytowo-slupowych_na_przykladzie_stropu_garazu_podziemnego.pdf)
- **P13**: płyta oparta na murze, Awarie Budowlane, referaty ZUT 2013, [adres](https://awarie.zut.edu.pl/files/ab2013/referaty/06_Konstrukcje_zelbetowe/16_Skarzynski_L_i_inni_Stan_awaryjny_stropu_w_budynku_uzytecznosci_publicznej_bedacy_nastepstwem_bledow_projektowych_i_wykonawczych.pdf)
- **P14**: strop budynku poprzemysłowego, Awarie Budowlane, referaty ZUT 2013, [adres](https://awarie.zut.edu.pl/files/ab2013/referaty/06_Konstrukcje_zelbetowe/18_Scigallo_J_Zagrozenia_bezpieczenstwa_konstrukcji_wynikajace_z_wymiany_stropu_w_budynku_szkieletowym.pdf)
- **P15**: strop hali, Awarie Budowlane, referaty ZUT 2015, [adres](https://awarie.zut.edu.pl/files/ab2015/referaty/06_Konstrukcje_zelbetowe/02_B%c5%81ASZCZY%c5%83SKI_T_i_inni_Naprawa%20i%20wzmocnienie%20stropu%20hali%20rozw%c5%82%c3%b3kniania%20pod%20nowy%20ci%c4%85g%20technologiczny.pdf)
- **P16**: płyty wielokanałowe, Awarie Budowlane, referaty ZUT 2015, [adres](https://awarie.zut.edu.pl/files/ab2015/referaty/06_Konstrukcje_zelbetowe/03_GRYGO_R_i_inni_Nietypowe%20uszkodzenie%20stropu%20o%20konstrukcji%20z%20%c5%bcelbetowych%20p%c5%82yt%20wielokana%c5%82owych.pdf)
- **P17**: płyta nad garażem, zbrojenie nad podporą, Awarie Budowlane, referaty ZUT 2015, [adres](https://awarie.zut.edu.pl/files/ab2015/referaty/06_Konstrukcje_zelbetowe/06_KA%c5%81U%c5%bbA_M_i_inni_Historia%20wzmocnie%c5%84%20i%20napraw%20%c5%bcelbetowego%20stropu%20nad%20gara%c5%bcem.pdf)
- **P18**: wspornikowe belki trybun, Awarie Budowlane, referaty ZUT 2015, [adres](https://awarie.zut.edu.pl/files/ab2015/referaty/06_Konstrukcje_zelbetowe/07_HULIMKA_J,KRZYWO%c5%83_R_Typowe%20uszkodzenia%20prefabrykowanych%20belek%20wspornikowych,%20podpieraj%c4%85cych%20p%c5%82yty%20trybun%20stadionu.pdf)
- **P19**: strop podczas betonowania ściany, Awarie Budowlane, referaty ZUT 2015, [adres](https://awarie.zut.edu.pl/files/ab2015/referaty/06_Konstrukcje_zelbetowe/14_RUNKIEWICZ_L_i_inni_Awaria%20%c5%bcelbetowego%20stropu%20w%20trakcie%20budowy%20galerii%20handlowej.pdf)
- **P20**: prefabrykowana belka antresoli, Awarie Budowlane, referaty ZUT 2017, [adres](https://awarie.zut.edu.pl/files/ab2017/referaty/07/07-01%20-%20Babiak%20M,%20Blaszczynski%20T,%20Wielentejczyk%20P%20-%20Awaria%20prefabrykowanej%20belki%20zelbetowej%20podpierajacej%20strop%20antresoli.pdf)
- **P21**: dźwigary i płyty panwiowe 12 m, Awarie Budowlane, referaty ZUT 2017, [adres](https://awarie.zut.edu.pl/files/ab2017/referaty/07/07-02%20-%20Blaszczynski%20T,%20Babiak%20M,%20Wielentejczyk%20P%20-%20Naprawa%20prefabrykowanego%20stropodachu%20o%20duzej%20rozpietosci%20pokrywajacego.pdf)
- **P22**: belki i żebra Teriva, Awarie Budowlane, referaty ZUT 2017, [adres](https://awarie.zut.edu.pl/files/ab2017/referaty/07/07-03%20-%20Bodzak%20P,%20Sowa%20L%20-%20Stan%20techniczny%20zelbetowej%20konstrukcji%20budynku%20magazynowego%20oraz%20jej%20przydatnosc%20do%20uzytko-wania%20po%20pozarze.pdf)
- **P23**: strop płytowy szpitala, Awarie Budowlane, referaty ZUT 2017, [adres](https://awarie.zut.edu.pl/files/ab2017/referaty/07/07-04%20-%20Buda-Ozog%20L,%20Wolinski%20S,%20Kujda%20J%20-%20Ocena%20bezpieczenstwa%20plytowego%20stropu%20zelbetowego.pdf)
- **P24**: belki krawędziowe z jednostronną półką, Awarie Budowlane, referaty ZUT 2017, [adres](https://awarie.zut.edu.pl/files/ab2017/referaty/07/07-05%20-%20Drobiec%20L,%20Hulimka%20J,%20Krzywon%20R,%20Pajak%20Z%20-%20Przyczyny%20uszkodzen%20wznoszonego%20budynku%20o%20prefabrykowanej%20konstrukcji%20szkieletowej.pdf)
- **P25**: strop na stalowych belkach, Awarie Budowlane, referaty ZUT 2017, [adres](https://awarie.zut.edu.pl/files/ab2017/referaty/07/07-12%20-%20Urban%20T,%20Goldyn%20M,%20Krawczyk%20L%20-%20Bledy%20projektowe%20zelbetowego%20stropu%20opartego%20na%20konstrukcji%20stalowej.pdf)
- **P26**: strop z połowy XX w., Awarie Budowlane, referaty ZUT 2022, [adres](https://awarie.zut.edu.pl/files/ab2022/sesja6/06-02%20Drobiec%20L%20i%20in%20-%20Zachowanie%20sie%20konstrukcji%20zelbetowych%20w%20warunkach%20znacznego%20wytezenia.pdf)
- **P27**: głowica słupa w garażu, Awarie Budowlane, referaty ZUT 2022, [adres](https://awarie.zut.edu.pl/files/ab2022/sesja6/06-02%20Drobiec%20L%20i%20in%20-%20Zachowanie%20sie%20konstrukcji%20zelbetowych%20w%20warunkach%20znacznego%20wytezenia.pdf)
- **P28**: balkony wspornikowe, Awarie Budowlane, referaty ZUT 2022, [adres](https://awarie.zut.edu.pl/files/ab2022/sesja6/06-06%20Ostanska%20A%20-%20Ocena%20bezpieczenstwa%20balkonow%20na%20wybranych%20przykladach%20budynkow%20z%20elementow%20prefabrykowanych.pdf)
- **P29**: belki rampy łukowej, Awarie Budowlane, referaty ZUT 2022, [adres](https://awarie.zut.edu.pl/files/ab2022/sesja6/06-07%20Szydlowski%20R%20i%20in%20-%20Awaria%20zelbetowej%20rampy%20najazdowej%20w%20budynku%20centrum%20handlowego.pdf)
- **P30**: strop płaski, Awarie Budowlane, referaty ZUT 2022, [adres](https://awarie.zut.edu.pl/files/ab2022/sesja6/06-09%20Urban%20T%20i%20in%20-%20Wzmocnienie%20stropu%20na%20przebicie%20%e2%80%93%20studium%20przypadku.pdf)
- **P31**: belka krawędziowa, Inżynieria i Budownictwo (streszczenie z Crossref) 2024, [adres](https://doi.org/10.5604/01.3001.0054.7118)
- **P32**: podciąg nad oknem, 7,20 m, Portal Orzeczeń, VII P 18/15 2018, [adres](https://orzeczenia.krakow.so.gov.pl/content/$N/152010000003518_VII_P_000018_2015_Uz_2018-06-12_001)
- **D01**: GUNB, 2025-07, [adres](https://www.gov.pl/attachment/54af74cb-e6d7-463b-a103-a81556a788d4)
- **D02**: GUNB, 2021, [adres](https://www.gov.pl/attachment/d925cd7a-09d2-4cb7-8ae1-0ae1ec90308d)
- **D03**: GUNB, 2020, [adres](https://www.gov.pl/attachment/39b687d6-d8fe-4cd4-8a33-f7d55b524460)
- **D04**: GUNB, 2022, [adres](https://www.gov.pl/attachment/aa82f40b-0980-4778-a8bd-0a33c2986c08)
- **D05**: GUNB, 2023, [adres](https://www.gov.pl/attachment/046a7b32-e28e-427f-9585-287b3e8968f3)
- **D06**: GUNB, 2024, [adres](https://www.gov.pl/attachment/8c380bf8-82f2-44dc-b1e0-b3f4f7649223)
- **D07**: GUNB, 2026, [adres](https://www.gov.pl/attachment/abce74b2-06d8-44e4-8788-ce17c482c968)
- **D08**: zestawienie firmy na danych GUNB, 2026-09-01, [adres](https://www.kontrole.com.pl/katastrofy-budowlane/)
- **D09**: Przegląd Budowlany 3-4/2023 (ITB), 2023, [adres](https://przegladbudowlany.pl/images/archiwum/2023/3-4/2023_3-4_Runkiewicz_PB30-38.pdf)
- **D10**: Lund University, raport o awariach, 2007, [adres](https://lup.lub.lu.se/search/files/4514061/1553909.pdf)
- **D11**: Lund University, praca doktorska, 2014, [adres](https://lup.lub.lu.se/search/files/5365955/4814933.pdf)
- **D12**: Lund University, streszczenie, 2014, [adres](https://lup.lub.lu.se/search/publication/200aed0d-3cb4-4b84-9b3b-02731a332e79)
- **D13**: CROSS 994, 2022-08-02, [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/modelling-structures-994)
- **D14**: CROSS 886, b.d., [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/unconservative-design-flat-slab-due-software-886)
- **D15**: CROSS 1144, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/incorrect-modelling-cantilever-1144)
- **D16**: CROSS 1073, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/concern-over-modelling-concrete-frame-building-1073)
- **D17**: CROSS 1145, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/further-example-incorrect-finite-element-modelling-1145)
- **D18**: CROSS 1082, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/inadequate-modelling-existing-building-1082)
- **D19**: CROSS 989, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/dangerous-design-retaining-wall-989)
- **D20**: CROSS 1212, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/incorrect-use-software-wind-loads-solar-panels-1212)
- **D21**: CROSS 527, b.d., [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/incorrectly-designed-safety-system-527)
- **D22**: CROSS 1210, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/unqualified-engineers-unsafe-computer-aided-design-1210)
- **D23**: CROSS 830, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/punching-shear-design-spreadsheets-830)
- **D24**: CROSS 391, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/proprietary-software-cantilevers-391)
- **D25**: CROSS 538, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/failure-check-designs-produced-software-538)
- **D26**: CROSS 1504, b.d., [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/incorrect-steel-section-properties-structural-1504)
- **D27**: CROSS 10, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/computer-aided-design-10)
- **D28**: CROSS 1170, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/combination-load-cases-proprietary-software-cause-1170)
- **D29**: CROSS 1075, b.d., [adres](https://www.cross-safety.org/us/safety-information/cross-safety-report/potentially-unsafe-buckling-resistance-checks-using-1075)
- **D30**: CROSS 788, b.d., [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/concrete-grade-confusion-software-788)
- **D31**: CROSS 1252, b.d., [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/disagreement-over-interpretation-forces-fem-1252)
- **D32**: CROSS 1554, 2026, [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/inappropriate-use-artificial-intelligence-ai-structural-design-1554)
- **D33**: CROSS 1285, b.d., [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/unauthorised-slot-cut-crucial-rc-member-site-1285)
- **D34**: CROSS 88, b.d., [adres](https://www.cross-safety.org/uk/safety-information/cross-safety-report/concrete-half-joints-88)
- **D35**: Advances in Engineering Education 3(1), 2012, [adres](https://advances.asee.org/wp-content/uploads/vol03/issue01/papers/aee-vol03-issue01-p10.pdf)
- **D36**: Practice Periodical on Structural Design and Construction, 2021, [adres](https://scholar.rose-hulman.edu/civil_fac/180/)
- **D37**: ASEE 2006, 2006, [adres](https://peer.asee.org/teaching-students-how-to-evaluate-the-reasonableness-of-structural-analysis-results.pdf)
- **D38**: ASEE 2021, 2021, [adres](https://peer.asee.org/comparison-of-conceptual-knowledge-of-shear-stress-in-beams-between-civil-engineering-undergraduates-and-practitioners.pdf)
- **D39**: strona autora testu, b.d., [adres](https://davidbrohn.com/brohn-method/)
- **D40**: American Journal of Physics 72(6), 2004, [adres](https://www.otffeo.on.ca/wp-content/uploads/sites/2/2014/11/Mazur_demo-article.pdf)
- **D41**: SRI International, metaanaliza, 2014-03, [adres](https://www.sri.com/wp-content/uploads/2021/12/simulations-for-stem-learning-full-report.pdf)
- **D42**: Utah State University, doktorat, 2023, [adres](https://digitalcommons.usu.edu/etd2023/14/)
- **D43**: arXiv 2607.00979, 2026-07, [adres](https://arxiv.org/pdf/2607.00979)
- **D44**: PEER, UC Berkeley, 2021-12, [adres](https://peer.berkeley.edu/sites/default/files/initial_report_foundation_mat_test_prediction_winners.pdf)
- **D45**: UNC Charlotte, studia awarii, 1955, [adres](https://engineering.charlotte.edu/research/areas/case-studies/asce-failure-case-studies/building-failure-cases/)
- **D46**: CIB W78 2007, 2007, [adres](https://itc.scix.net/pdfs/w78-2007-095-031-Flager.pdf)
- **D47**: PIIB, raport satysfakcji, 2025, [adres](https://inzynierbudownictwa.pl/inzynierowie-budownictwa-o-swojej-pracy-i-piib-raport-satysfakcji-w-2025-r/)
- **D48**: Podlaska OIIB, 2025, [adres](https://ba.pdl.piib.org.pl/finansowe-docenianie-inzyniera/)
- **D49**: NCSEA, 2024-12, [adres](https://www.ncsea.com/news-post/a-transformative-era-survey-highlights-ais-growing-role-in-structural-engineering-and-the-built-environment/)
- **D50**: University of Cambridge, ankieta MEICON 2, 2022, [adres](https://api.repository.cam.ac.uk/server/api/core/bitstreams/1e4c0dd4-5f90-4de0-91f1-9f02a3db6e61/content)
- **D51**: Proceedings of the Royal Society A, 2014, [adres](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4075790/)
- **D52**: The Good Builder o preprincie, 2026-12, [adres](https://thegoodbuilder.com.au/the-setting-behind-your-beams-what-1-4-million-structural-calcs-reveal/)
- **D60**: Dz.U. 2026 poz. 1579, zał. 1 (kopia tekstu), 2026-11-20, [adres](https://www.ppoz.opole.pl/inne/war_tech.html)
- **D61**: Dz.U. 2026 poz. 1579, § 309 (kopia tekstu), 2026-11-20, [adres](https://www.ppoz.opole.pl/inne/war_tech.html)
- **D62**: Dz.U. 2026 poz. 1579, § 318 (kopia tekstu), 2026-11-20, [adres](https://www.ppoz.opole.pl/inne/war_tech.html)
- **D63**: Dz.U. 2026 poz. 1579, § 358 (kopia tekstu), 2026-12-31, [adres](https://www.ppoz.opole.pl/inne/war_tech.html)
- **D64**: PKN, 2026-06, [adres](https://www.pkn.pl/normalizacja/sektory-normalizacji/budownictwo-i-konstrukcje-budowlane/eurokody)
- **D65**: Dyrektywa (UE) 2024/1275, art. 7 ust. 2, 2024-05-08, [adres](https://eur-lex.europa.eu/legal-content/PL/TXT/HTML/?uri=OJ:L_202401275)
- **D66**: Newsweek, 2026-12, [adres](https://www.newsweek.pl/zielony-newsweek/slad-weglowy-szykuja-sie-nowe-wymagania-dotyczace-budynkow/kb2l3hl)
- **D67**: KCBO, 2026, [adres](https://www.kcbo.org/baza-wiedzy/c-kob-po-nowelizacji-2026-co-sie-zmienilo)
- **D68**: katalogi norm, 2026-03-18, [adres](https://genorma.com/en/standards/en-1990-2-2026) `[wyszukiwarka]`
- **D69**: mum.pl i budowlany360.pl, 2026-05, [adres](https://budowlany360.pl/obowiazek-bim-w-zamowieniach-publicznych-co-i-kiedy/) `[wyszukiwarka]`
- **D70**: GUS, NSP 2021 (omówienie INFORLEX), 2022, [adres](https://www.inforlex.pl/dok/tresc,FOB0000000000006457794,Informacja-na-temat-budynkow-w-Polsce-warunki-mieszkaniowe-w-swietle-wynikow-Narodowego-Spisu-Powszechnego.html)
- **D71**: Program konferencji Awarie Budowlane 2026, 2026-05-21, [adres](https://ekotechnika.org/wp-content/uploads/2026/07/Program-szczegolowy_2026_PL_v15-mp0wgfqf.pdf)
- **D72**: PMC7761179, 2020, [adres](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7761179/) `[wyszukiwarka]`
- **D73**: Topics in Cognitive Science, 2011, [adres](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1756-8765.2010.01114.x) `[wyszukiwarka]`
- **D74**: Červenka Consulting o konkursie w Toronto, 2015, [adres](https://www.cervenkaconsulting.com/projects/success-stories/winner-of-the-prediction-contest-in-toronto-2015)
- **D75**: Ministerstwo Rozwoju i Technologii, 2023, [adres](https://www.gov.pl/web/rozwoj-technologia/kolejny-krok-milowy-w-cyfryzacji-procesu-budowlanego)
- **D76**: stufib, wykład o EC2:2023, 2024-09-17, [adres](https://stufib.nl/wp-content/uploads/2024/09/2024-09-17-The-2nd-Generation-Eurocode2-Key-Updates-in-Concrete-Structures-Alejandro-Perez-Caldentey-FHECOR.pdf)
- **D77**: Autodesk i Kantar, BIM w Polsce, 2023, [adres](https://damassets.autodesk.net/content/dam/autodesk/www/pdfs/autodesk_raport_bim_23_a4_pion_2610.pdf)
- **D78**: EFCA Barometer, 2024-05, [adres](https://www.efca.eu/sites/default/files/2024-05/EFCA_Barometer_Spring_2024.pdf)
