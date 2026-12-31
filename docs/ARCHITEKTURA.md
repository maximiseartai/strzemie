# Architektura Strzemienia

## Zasada

`Projekt` to jedyny dokument, który użytkownik zmienia. Wszystko inne jest czystą funkcją tego dokumentu: `analizuj(projekt) → Analiza`.
Ten sam silnik działa w przeglądarce (każdy ruch obciążenia) i na serwerze (zestaw przykładów, API, eksport), więc wyniki nie mogą się różnić.
Program nie zawiera AI, losowości bez jawnego ziarna ani zapytań do zewnętrznych usług.

## Rozważone kształty

| Kształt | Za | Przeciw | Decyzja |
| --- | --- | --- | --- |
| A. Silnik w Pythonie na serwerze, przeglądarka tylko rysuje | Biblioteki naukowe | Każdy ruch myszy to zapytanie, program bez serwera nie działa, wykres spóźnia się za obciążeniem | odrzucony |
| B. Silnik w TypeScript wspólny dla przeglądarki i serwera, Python tylko jako niezależny sprawdzający | Jedno źródło wyników, przeliczenie w tej samej klatce | Trzeba napisać własne całkowanie i MES 1D | wybrany |

## Pakiety

| Ścieżka | Odpowiada za | Zależy od |
| --- | --- | --- |
| `pakiety/silnik` | norma, statyka, nośności, użytkowalność, próba do zniszczenia, ślad obliczeń, a także słup (`slup/`), stopa i ława (`stopa/`, [STOPA.md](STOPA.md)) i płyta (`plyta/`), a część belki albo płyty krótszą niż trzy wysokości liczy `tarcza/` | zod |
| `pakiety/uklady` | ramy, kratownice i ruszty z prętów: model, statyka w przestrzeni, układy, które nie stoją. Opis: [ARCHITEKTURA-UKLADY.md](ARCHITEKTURA-UKLADY.md) | silnik, zod |
| `pakiety/powierzchnie` | tarcza i płyta metodą elementów skończonych: siatka, naprężenia i linie sił, zbrojenie, model kratownicowy. Opis: [POWIERZCHNIE.md](POWIERZCHNIE.md) | silnik, uklady, zod |
| `pakiety/strop` | teczka: płyta, żebro, podciąg, słup i stopa połączone siłami, droga siły do gruntu, rozstawienie z rzutu. Opis: [STROP.md](STROP.md) | silnik, uklady, zod |
| `pakiety/dokumenty` | jedna lista rodzajów, które program zapisuje. Nowy rodzaj to jeden wpis w `RODZAJE` | silnik, uklady, powierzchnie, strop |
| `pakiety/edycja` | to, co człowiek na ekranie i agent robią z dokumentem tą samą drogą, bez stanu okna: zmiany belki, układu, słupa, stopy, stropu, ściany i płyty, rygiel wycięty z ramy, pytanie dla `Znajdź belkę`, zapis liczb, kod linku i ślad zmian agenta | silnik, uklady, strop, powierzchnie, zadania, zestaw |
| `pakiety/narzedzia` | dziewięć narzędzi dla agenta AI: schematy, opisy, umowa z oknem i okno w pamięci. Bez ekranu i sieci. Opis: [AGENT.md](AGENT.md) | silnik, uklady, powierzchnie, strop, dokumenty, edycja, zadania, wymiana, zod |
| `pakiety/klimat` | śnieg i wiatr na ramę hali: ze stref, terenu i wymiarów gotowe schematy w kN/m na prętach układu, z krokami. Opis: [KLIMAT.md](KLIMAT.md) | silnik, uklady, zod |
| `pakiety/stal` | belka stalowa według PN-EN 1993-1-1:2006 z polskim załącznikiem: klasa, zginanie, ścinanie, zwichrzenie, ugięcie, kroki i dobór profilu. Moment krytyczny i kształt ucieczki w bok liczy z energii (`energia.ts`), więc zna każde rozmieszczenie stężeń. `pret.ts` liczy dowolny pręt z sześcioma siłami: przekrój (6.2), wyboczenie, zwichrzenie i ich interakcję metodą 2 z załącznika krajowego, metodą 1 dla porównania, skręcanie ze spaczeniem i smukły środnik | silnik/wspolne |
| `pakiety/wymiana` | układ i siły z innych programów i do nich: SAF sprawdzony na prawdziwych plikach, `.str` Robota na opisie składni i na odczycie własnego zapisu, Soldis na razie tylko na atrapach. Zapisuje też Excela i Worda bez bibliotek: `docx/wzory.ts` zamienia MathML z KaTeX-a na wzory Worda, a `zip.ts` pakuje. | silnik, uklady, zod |
| `pakiety/metody` | mechanika budowli krok po kroku na układach: przemieszczenia z pracy wirtualnej, metoda sił, metoda przemieszczeń klasyczna i macierzowa, nośność graniczna z mechanizmów i ze statyki, drgania z masami skupionymi, kontrola kinematyczna i statyczna, zapis z trzech uczelni | silnik, uklady |
| `pakiety/uproszczony` | `szybki.ts`: szybki algorytm, wersja 2. `szukaj.ts`: przegląd setek tysięcy belek tym algorytmem. `algorytmy.ts`: zamrożone kody A, B i C z pierwszego eksperymentu | nic, także nie silnik |
| `pakiety/zestaw` | zestaw przykładów i ich format, ocena algorytmów, `potwierdz.ts`: silnik potwierdza belkę znalezioną przez przegląd | silnik, uproszczony |
| `pakiety/zadania` | plik zadania, warianty z numeru na liście, klucz i sprawdzanie liczb studenta, opis w [ZADANIA.md](ZADANIA.md). Bez ekranu | silnik, zod |
| `pakiety/obrona` | pytania z obrony o policzoną ramę: rygiel, słup, stopa i śnieg. Liczba w odpowiedzi powstaje tylko ze śladu obliczeń, a „co się zmieni, gdy…” liczy całą ramę od nowa. Bez ekranu | silnik, uklady, klimat, edycja |
| `aplikacja/serwer` | zapis projektów (SQLite) po `npm start`, API, generator zestawu przykładów, eksport, serwer MCP i most do okna (`src/agent`). Wersja ze strony go nie ma | silnik, uklady, strop, uproszczony, narzedzia |
| `aplikacja/web` | interfejs, zapis w przeglądarce, belka w linku | silnik, uklady, strop, uproszczony, zadania, zestaw |
| `aplikacja/pulpit` | aplikacja na komputer: okno, menu, pliki i linki z systemu, paczki. Ten sam interfejs i serwer. Opis: [PULPIT.md](PULPIT.md) | serwer, a z web tylko umowa w `api/pulpit-umowa.ts` |
| `weryfikacja` | porównanie z bibliotekami Pythona i badaniami laboratoryjnymi | nic z powyższych w obliczeniach |

Start programu nie wczytuje wymiany plików, KaTeX-a ani bryły 3D. Lista jest w `aplikacja/web/leniwe.ts`. Gdy któryś z nich trafi do głównego pliku, budowa pada i wypisuje importy, które go tam zaprowadziły.

## Konwencje

- Jednostki i znaki: nagłówki `schemat.ts` i `wyniki.ts`. Wewnątrz funkcji nośności liczymy w N i mm, a zamiana na kN i kNm następuje na wyjściu funkcji publicznej.
- Liczbę na tekst zamienia tylko `zapis.ts` w silniku, z zewnątrz `@strzemie/silnik/zapis`: `pl` do zdania, `zapis` na ekran, `tex` do wzoru, `zKropka` do rysunku i klucza, `doMiejsc` i `doCyfr`, gdy wynik ma zostać liczbą. Dzięki temu ta sama liczba ma wszędzie to samo zaokrąglenie, a zero nie ma minusa. Pilnuje tego reguła `repo/jeden-zapis-liczb`.
- Liczbę pomijalną wobec reszty zestawienia (poniżej 1e-6 największej) zeruje rachunek, `bezResztek` albo `bezResztekRazem`, a nie zapis. Skalą jest cała rodzina: wszystkie X, cały wykres, cała macierz podatności, bo zapis widzi jedną liczbę i zgubiłby prawdziwe 0,4 obok EA = 4 500 000. Pręt nierozciągliwy zostawia ślad rzędu 1e-7. Pilnuje tego `resztki-zamiast-zera.test.ts` na losowych ramach.
- Nazwy domenowe po polsku bez znaków diakrytycznych, teksty dla użytkownika z pełną polszczyzną. Nowy kod nie ma komentarzy, a gdzie wpisać powód, mówi [AGENTS.md](../AGENTS.md).
- Bez klas, bez stanu globalnego, bez `any`. Funkcje publiczne modułu są eksportowane z jego pliku, reszta zostaje prywatna.
- Pole dodane do schematu później jest opcjonalne, a jego wartość domyślna stoi w `DOMYSLNE` w `domyslne.ts`. Stary projekt wczytuje się bez zmian.
- Walidacja tylko na granicy: `wczytajTresc` z `pakiety/dokumenty` w API, a w przeglądarce `sprawdzTresc` dla pliku, linku i zapisu w jej pamięci. Silnik ufa typom.
- Krok z polem `nazwa` pokazuje na ekranie samą nazwę, a `opis` ma w dymku. Bez niej `opis` stoi obok wzoru.
- Każda funkcja, która liczy wartość do notki, przyjmuje opcjonalny `slad?: Krok[]` i dopisuje do niego kroki w tej samej ścieżce kodu. Nie ma osobnej funkcji, która opisuje obliczenia.
- Każda liczba w dokumencie ma dolną i górną granicę z jednej tabeli, `silnik/src/dane/granice.ts`: schemat bierze ją przez `wGranicach('nazwa')`, a pole na ekranie przez `zGranic('nazwa')`. Plik, link i agent idą przez ten sam schemat, więc czego nie da się wpisać, tego nie da się też wczytać. Test `dokumenty/testy/granice-pol.test.ts` pada, gdy nowe pole nie ma granic, a reguła `repo/granice-z-tabeli`, gdy ekran ma własne.
- Krok zna źródła swoich liczb. Podstawienie pisze się szablonem ``...podstaw`\frac{${a}}{${b}}` `` z `liczba.ts`, a wstawić można tylko `Liczba`: z dokumentu (`Liczba.dane`), z normy z punktem (`Liczba.zNormy`), z innego kroku (`Liczba.zKroku`), z rachunku pośredniego (`Liczba.zRachunku`) albo przyjętą z powodem (`Liczba.przyjeta`). Tekst i źródła powstają więc razem i nie mogą się rozejść. `droga(liczba)` prowadzi od wyniku do pól dokumentu, a gdzie źródeł jeszcze nie ma, mówi to w `urwana`. Element policzony z ramy pyta o źródła jedną drogą, `zrodlaUkladu` w `pakiety/edycja`: rusza pojedyncze dane ramy i patrzy, co się zmienia, a liczy przy tym tylko siły, bez sprawdzeń. Idzie nią rygiel żelbetowy (`zrodla-rygla.ts`) i belka stalowa (`droga-stali.ts`).
- Źródłem jest tylko to, co naprawdę rozstrzyga: zmiana tej danej zmienia wynik. Gdy zależność idzie przez geometrię, źródeł nie wypisuje się ręcznie, tylko znajduje je `coZmienia`. Pilnuje tego `testy/sprawdz-droge.ts`: porusza każdą daną dokumentu i sprawdza, że zmienia się dokładnie to, co świeci. Nowy moduł z krokami woła tę samą funkcję na swoich losowych dokumentach. Gdy wzór pokazuje kilka liczb, a decyduje jedna, jak w `min(a; b)`, pozostałe wpisuje `nieDecyduje`. Kroki sprzed tej zasady liczy reguła `repo/krok-ze-zrodlami` w długu lintu.
- Moment obliczeniowy rozkłada się na współczynniki i momenty charakterystyczne pojedynczych obciążeń (`sgn/moment-kroki.ts`). Bierze miejsce i kombinację z tej samej wyszukiwarki co obwiednia, a gdy suma nie daje dokładnie M_Ed, krok mówi, że drogi nie zna.
- Ten sam numer punktu znaczy w każdej normie co innego, więc krok i sprawdzenie wychodzą z pakietu z polem `norma`, razem z wydaniem, na przykład `EC2-1-1:2008`. Wewnątrz modułu wystarcza `punkt`, a normę dokłada na wyjściu `wgNormy` z `normy.ts`. Typy `Krok` i `Sprawdzenie` widziane z zewnątrz bez normy się nie skompilują, a napis, po którym nie widać, czyj jest, zatrzymuje reguła `repo/punkt-z-norma`.
- Pakiet jednego materiału, na przykład `pakiety/stal`, bierze z silnika tylko `@strzemie/silnik/wspolne`: kombinacje, normy, przekroje i zapis liczb. Tego, że wspólna część nie sięga do żelbetu, pilnuje `narzedzia/lint/granica-materialow.ts`, które idzie po importach od wejścia.
- Belka, rygiel, słup i belka stalowa biorą siły z ramy tylko przez `ZuzyteSily` (`uklady/src/zuzycie-sil.ts`): dla każdej z sześciu sił w przekroju mówią, jak ją liczą albo że jej nie liczą. Bez tego wynik „ok” się nie skompiluje, a nowy rodzaj elementu nie skompiluje się bez wpisu w `RACHUNKI_ELEMENTOW`. Siła, której nikt nie liczy, daje zamiast wyniku zdanie z nazwą. Obciążenie, które rama pomija, zostawia liczby, trafia do `pominiete` w wyniku, a funkcje układające werdykt (`odpowiedz` w `werdykt.ts`) wymagają tej listy, więc nikt nie powie „wytrzyma”, dopóki coś jest pominięte. Belka stalowa liczy wszystkie sześć: swobodną z równym obciążeniem rachunkiem belki stropowej (`belka-stalowa.ts`), każdą inną rachunkiem pręta (`pret-stalowy.ts`). Pręt stalowy bez elementu w dokumencie dostaje domyślny (`elementyStalowe`), więc ocenę ma każdy. Siłę krytyczną słupa ramy podaje mnożnik krytyczny całego układu, a pręt kratownicy wybacza się na długości między węzłami. `elementy-zuzywaja-sily.test.ts` dokłada losowe siły do każdego z nich.
- Belka krótsza niż trzy wysokości (`silnik/src/tarcza/`): ściąg, krzyżulec (6.56), węzły 6.5.4, zakotwienie całego ściągu 9.7(3) i siatka 9.7. Ramię sił jest z zeszytu 240 DAfStb i wchodzi wszędzie tam, gdzie zwykła belka bierze ramię z przekroju, więc wykresy, zapas, dobór, rysy i pożar liczą się z jednej liczby. Bez odkształceń od ścinania moment nad podporą dwóch przęseł L = 2h jest o 33% za duży, dlatego w takiej belce statyka je ma (`calkowanie.ts`). Próba do zniszczenia zostaje przy ramieniu z przekroju: ściana Leonhardta i Walthera uniosła 1172 kN, próba daje 966, a samo ramię z normy 372. Próba sprawdza za to, czy beton nad podporą tarczy się nie zmiażdży (`nieliniowa/nad-podpora.ts`).
- Wytrzymałość węzła i krzyżulca kratownicy liczy tylko `silnik/src/kratownica/`, wspólnie dla belki, płyty i ściany z `powierzchnie`.
- Skręcanie słupa (`silnik/src/slup/skrecanie.ts`): najpierw wzór (6.31), a gdy beton sam nie wystarcza, krzyżulce (6.29), strzemiona i rozciąganie (6.28), które zmniejsza siłę podłużną przy sprawdzaniu zginania. Nachylenie krzyżulców jest takie, przy którym najsłabsza część ma największy zapas. Stopa zamienia moment, który obraca ją w poziomie, na siłę poziomą przez średnią odległość docisku od środka (`silnik/src/stopa/skrecanie.ts`).
- Kombinacja może mieć wagę zależną od czasu trwania obciążenia (`statyka/trwanie.ts`). Drewno bierze najgorszy iloraz siły i k_mod, a nie największą siłę.
- Testy porównują z wartością z normy, książki albo wzoru zamkniętego, nigdy z wynikiem samego silnika.
- Element dokumentu (podpora, obciążenie, pręt, połączenie) albo zmienia wynik, albo program nazywa go w uwagach. Pilnuje tego `cicheElementy` z `pakiety/silnik/testy/ciche-elementy.ts` w silniku, układach, powierzchniach i stropie. Nowy pakiet z dokumentem dostaje taki sam test.

## Ostrzeżenia rachunku

Układ może się policzyć i mimo to mieć ostrzeżenie: część obciążenia leży poza prętem albo wynik traci dokładność. `policzUklad` oddaje je w `uwagi`, a `ostrzezenia(...)` zbiera je z kilku rachunków bez powtórzeń. Kto liczy układ, oddaje je dalej, a pilnuje tego reguła `repo/ostrzezenia-rachunku`. Rachunek pomocniczy, którego ostrzeżenia pokaże inny, woła `policzBezOstrzezen`. Na ekranie stoją pod odpowiedzią: w metodach daje je `Arkusz`, w konstrukcji panel odpowiedzi, a w ryglu, słupie i stopie `PanelElementu`.

## Kontrakt modułów silnika

```ts
// model.ts, przekroj/, materialy.ts, schemat.ts, wyniki.ts: fundament, gotowe

// przekroj/geometria.ts  geometriaPrzekroju(przekroj): Geometria. Jedyne miejsce, które zna kształty. Pasma służą tylko do całek
//                        naprężeń, a szerokość b(y), obrys, otwór, środniki i półki są dokładne i biorą je też rysunki 2D i 3D.
//                        Nowy kształt to wariant w schemacie i gałąź w `opiszKsztalt`. Reszta silnika pyta o środniki i półki, nie o nazwę.
// przekroj/prety.ts      rozmiescPrety(projekt): położenia prętów w środnikach i półkach
// przekroj/kawalki.ts    kawalkiPreta(belka, grupa): pręt podzielony w przegubach. Kto pyta, gdzie pręt się kończy, bierze `model.kawalki`, a nie `odX` i `doX`
// przekroj/rury.ts       podziały na rury do skręcania, 6.3.1(3) i 6.3.2(1). Wybiera z nich sgn/skrecanie.ts
// przekroj/uwagi.ts      czego przy danym kształcie program nie liczy
// przekroj/kierunek.ts   skąd wiadomo, że belka zgina się też w bok albo ma siłę podłużną: przestrzenBelki(projekt), wynik w `model.przestrzen`
// przekroj/ukosnie.ts    przekrój przy dowolnym kierunku zginania i sile podłużnej: równowaga przez rysę i stany graniczne
// przekroj/rdzen.ts         rdzeń przekroju, oś obojętna i naprężenia w narożach przy sile w wybranym punkcie
// przekroj/charakterystyki.ts  pole, momenty i osie główne, wskaźniki, dla samego betonu i dla betonu z prętami
// przekroj/strefa-sciskana.ts  ξ_eff, ξ_eff,lim, ζ_eff i stopień zbrojenia
// przekroj/skrecanie-sprezyste.ts  τ od skręcania w betonie bez rys (de Saint-Venant). Rura z `rury.ts` opisuje przekrój po zarysowaniu
// przekroj/srodek-scinania.ts  na jakiej wysokości siła boczna nie skręca belki. Liczone dopiero na żądanie
// przekroj/w-miejscu.ts     silyWMiejscu(model, pola, x): siły w podanym x, a nie w najbliższej stacji. Pyta o nie `przekrojW` i `poleWMiejscu`

// Przekrój z klocków, bez belki i bez normy. Osie jak na rysunku: x w prawo, y w górę. Na ekranie i w krokach to y i z.
// przekroj/kontur.ts        brzeg z odcinków i łuków, całki po polu z twierdzenia Greena. Łuk nigdy nie jest wielokątem
// przekroj/profile.ts       501 kształtowników z tablic i ich brzeg z zaokrągleniami. Wymiary i pochodzenie w `profile-dane.ts`
// przekroj/klocki.ts        klocek, dokument strony (`zPrzekrojZKlockow`) i `zlozKlocki`: wkład każdego klocka i suma, tak jak na kartce
// przekroj/pasma-klockow.ts prawdziwy kształt: suma dodanych minus odjęte, podzielona na pasma dokładnie w miejscach przecięć. Z niego są część
//                           odcięta, szerokość, obrys, otoczka i to, które klocki na siebie zachodzą
// przekroj/naprezenia-klockow.ts  σ i τ w dowolnych osiach, punkty do sprawdzenia, znajdzWymiar z warunku σ ≤ f
// przekroj/wolny-brzeg.ts   w którą stronę może ścinać w danym punkcie: na wolnej ściance tylko wzdłuż niej, w wolnym narożu wcale
// przekroj/wytezenie.ts     naprężenie zredukowane Hubera i Treski, odkształcenia
// przekroj/scinanie-klockow.ts  środek ścinania i skręcanie metodą elementów brzegowych, około 30 ms, więc po puszczeniu klocka
// przekroj/klocki-kroki.ts  kroki od pola do niezmienników i rdzeń na dwa sposoby

// statyka/belka.ts
interface Przypadek { idObciazenia: string; dzialanie: IdOddzialywania; przeslo: number | null; sily: SilyWewnetrzne; ugiecie: Tablica; reakcje: Reakcja[] }
function przypadkiPodstawowe(model: Model): Przypadek[]            // każde obciążenie, zmienne podzielone na przęsła, EI fazy I
function rozwiazZeSztywnoscia(model, wspolczynniki, EI: Tablica): { sily: SilyWewnetrzne; ugiecie: Tablica; reakcje: Reakcja[] } // dla próby
function calkujKrzywizne(model, krzywizna: Tablica): Tablica       // ugięcie z krzywizny przy danych podporach

// podpory.ts             podpora to zestaw więzi, przegub oddaje ruch. Nazwy to gotowe zestawy. Silnik pyta tylko `oparta`, `zamocowana`, `trzyma`
// statyka/niezmiennosc.ts  czy belka w ogóle stoi, a gdy nie, jak się ruszy (`ruch`) i które zmiany wystarczą (`poprawki`). Wykonuje je `zmienUklad`,
//                          a wynik bez rozwiązania niesie je w `mechanizm`
// statyka/sztywnosc-podpory.ts  sztywność sprężystej podpory ze słupa albo z belki pod spodem, z betonu całego i zarysowanego
// statyka/ogolny.ts      belka z przegubem, łyżwą albo sprężyną. Zwykła idzie równaniem trzech momentów w belka.ts
// statyka/wzdluz.ts      siła podłużna przy podporach sprężystych i przegubach
// statyka/wyboczenie.ts  siła krytyczna, gdy nie pasuje żaden schemat z normy
// statyka/uwagi-podpor.ts  czego program przy podporach i przegubach nie sprawdza
// statyka/linie-wplywu.ts      liniaWplywu(model, wielkość): dokładne wielomiany metodą kinematyczną, najgorszeUstawienie(linia, znak), wynikZLinii(linia, obciążenia)
// statyka/sily-w-przedzialach.ts  silyWPrzedzialach(model, reakcje): V(x) i M(x) z reakcji i obciążeń, nie z wykresu. wzorPrzedzialu zaokrągla tak, żeby zapis dał liczbę z wykresu
// statyka/reakcje-krokami.ts   ukladKrokami(model, reakcje): stopień niewyznaczalności, reakcje po jednym równaniu, a w belce niewyznaczalnej sprawdzenie równowagi
//                              Wszystkie trzy biorą obciążenia z `obciazeniaPolozone` w belka.ts i dotyczą stanu `teraz`
// statyka/kombinacje.ts
function obwiedniaSgn(model, przypadki): Obwiednia
function wspolczynnikiStanu(model, przypadki, stan: IdStanu): Float64Array   // mnożnik każdego przypadku, układ do oglądania na belce
function obwiedniaReakcji(model, przypadki, stan): ZakresReakcji[]           // najmniejsza i największa, także EQU w obwiedniaRownowagi
function najgorszyUkladStanu(model, przypadki, stan, skutki): { skutek; mnozniki }   // układ, który decyduje o dowolnym skutku
function zlozStan(przypadki, wspolczynniki): { sily; ugiecie; reakcje }
// statyka/moment-podporowy.ts  moment nad podporą pośrednią, 5.3.2.2(3) i (4): w licu, gdy belka i podpora to jeden beton (`podpora.zespolona`), albo ze szczytem
//                     mniejszym o F·t/8. `sgn/sytuacje.ts` zmniejsza nim obwiednię, zanim cokolwiek z niej skorzysta, więc `analiza.sgn` jest już do wymiarowania,
//                     a wykres z osi zostaje w `sgn.nadPodporami`. Rysy i naprężenia biorą przez `sgu/uklady.ts` ten sam moment w licu ze swoją kombinacją, a stany
//                     do oglądania mają wtedy własne `nadPodporami`. Ugięcie to całka z pełnego wykresu, więc zostaje przy osi. Pożar, belka zginana też w bok
//                     i użytkowalność belki, która na podporze tylko leży, biorą moment z osi, po bezpiecznej stronie
// oparcie.ts             oparcieWModelu(model, podpora): lico, oś teoretyczna, krawędzie podpory i to, czy belka się na niej kończy, 5.3.2.2(1). Jedyny właściciel,
//                     pilnuje go `narzedzia/lint/wlasciciele.ts`. Podpora skrajna: min(h; t)/2. Pośrednia ma jedną oś dla dwóch przęseł, więc w środku: t/2.
//                     W płycie oś to zawsze środek podpory, bo strop podaje ją z rzutu (`model.osPodpor`, `oparcieWPlycie`).
//                     W utwierdzonym końcu przekrój krytyczny leży w osi, tak dla momentu, jak dla siły poprzecznej
// statyka/rozpietosc.ts        rozpietosciPrzesel(projekt): światło każdego przęsła z rozstawu osi i szerokości podpór, 5.3.2.2(1), i krok l_eff
// statyka/uklad-przesel.ts     ukladPrzesel(model, siła, stacja, znak): które przęsła są obciążone, gdy w tym miejscu jest najwięcej

// sgn/zginanie.ts     nosnoscZginania(model, sekcja, strona: 'dol' | 'gora', slad?): { MRd; x; epsS; d; z; ... }
// sgn/wymiarowanie.ts wymiarujZginanie(model, analiza, strona): od M_Ed do liczby prętów metodą uproszczoną, prostokąt i teownik. Osobna droga, niczego nie zmienia w wynikach. Miejsca do tabeli daje miejscaWymiarowania(model)
// sgn/wymiarowanie-scinania.ts zaprojektujStrzemiona(wynik): od siły w odległości d od lica do rozstawu i stref na całej belce. Nośności bierze z `nosnoscScinania`,
//                     a gotowe strefy sprawdza rachunkiem warunków „Ścinanie” i „Zginanie” i zagęszcza tam, gdzie nośności brakuje
// sgn/wymiary-wstepne.ts propozycjeWymiarow(model, MEd, ρ): wysokość prostokąta dla każdej szerokości, zanim znane są pręty
// sgn/rozrysowanie.ts rozrysujPrety(model, analiza): poziomy nośności opisane prętami, a dla końców prętów miejsce, w którym są zbędne, i najkrótszy dozwolony koniec
// sgn/zaklady.ts      zakladyPreta(model, analiza, grupa, pręt): miejsca i długości zakładów, każda z naprężenia w swoim miejscu
// sgn/scinanie.ts     stykiPolek(model, sekcja, strona), polaczeniePolki(model, sily, slad?): półka ściskana i rozciągana, 6.2.4
//                     Pręty na zginanie samej płyty podaje `zbrojenie.polki.zginaniePlyty`, cm²/m w jednej warstwie, i wtedy warunek liczy 6.2.4(5). Bez tego
//                     pola opis warunku mówi, że zginania nie doliczono. Belka sama go nie zna: w stropie jest to zbrojenie górne płyty nad żebrem
// sgn/scinanie.ts     nosnoscScinania(model, sekcja, sily: { VEd; MEd; TEd }, slad?): { VRdc; VRds; VRdmax; VRd; cotTheta; al }
//                     Przy podporze są dwie siły: `VEd`, pełna w licu, na beton i `VEdNaStrzemiona` z odległości d. cot θ dla warunku, projektowania i rady wybiera
//                     tylko `cotKratownicy`: przy nim strzemiona i beton są wykorzystane tak samo
// sgn/skrecanie.ts    nosnoscSkrecania(model, sekcja, cotTheta, slad?): { TRdc; TRdmax; TRdsStrzemiona; TRdsPodluzne; TRd; tef; Ak; uk; rury; udzialy }
// sgn/konstrukcja.ts  sprawdzeniaKonstrukcyjne(model, obwiednia): Sprawdzenie[]
// sgn/granice.ts      warunki poza nośnością przekroju: krzyżulec i siatka tarczy, smukłość boczna, docisk, podwieszenie, pręty górne. Nowy warunek dopisuje się do WARUNKI
// sgn/podwieszenie.ts  zasiegPodwieszenia_m(h, szerokoscZebra_mm): dokąd od osi żebra sięgają strzemiona, które je podnoszą, rys. 9.7. Szerokość żebra stoi przy sile
//                     (`szerokoscZebra_mm`), a w stropie wpisuje ją styk. Warunek liczy strzemiona na całej tej długości, a nie w każdym jej punkcie osobno
// sgn/sytuacje.ts     nośność osobno w sytuacji zwykłej i wyjątkowej (2.4.2.4), w każdym miejscu zostaje gorsza. Współczynniki materiałów daje
//                     wspolczynnikiMaterialow(parametry, sytuacja), także ekranowi. `analiza.sytuacjaSgn` mówi, z której jest stan `sgn`
// zapas.ts            zapasBelki(wynik): Zapas, dokładny, z drugiego sprawdzenia. W trakcie przeciągania wystarcza `analiza.zapas`
// sgn/przestrzennie.ts  to samo co wyżej dla belki z `model.przestrzen`. sgn/index.ts wybiera jedną z dwóch dróg
// sgn/bryla.ts        brylaNosnosci(przekroj, materialy, siły, trzymana): nośność (N, M, M_bok). Wytężenie to odwrotność mnożnika wszystkich obciążeń
// sgn/ukosnie.ts      najgorszy układ obciążeń przy zginaniu ukośnym;  sgn/scinanie-bok.ts  ścinanie w dwóch kierunkach, reguła P. Marka
// sgn/sciskanie.ts    mimośrody i drugi rząd przy ściskaniu, 5.8;  sgn/statecznosc.ts  przechylanie smukłej belki na bok, 5.9
// sgn/zakotwienie-przegubu.ts  siła w prętach przy przegubie, choć moment jest tam zerowy, i czy zagięty koniec ją zakotwi. Z tego samego rachunku jest ramię w wykazie
// sgn/trwalosc.ts     klasa betonu i stali do warunków, wiek betonu
// sgn/zakotwienie.ts  dlugoscZakotwienia(model, srednica, warunki, slad?): { lbd; lbrqd; l0 }

// sgu/stan-przekroju.ts  stanPrzekroju(model, sekcja, M, prawo: PrawoMaterialu): StanPrzekroju
// sgu/naprezenia-styczne.ts  naprezeniaStyczne(model, sekcja, { M, V, T }, zarysowany): NaprezeniaStyczne
// sgu/naprezenia-glowne.ts  poleWMiejscu(model, analiza, stan, x)(punkt): σ i τ w betonie bez rys;  naprezeniaGlowne(σ, τ): σ₁, σ₂ i kąt
// sgu/fazy.ts            fazyPrzekroju(model, sekcja, M, prawo): faza I i II pod tym samym momentem, liniowo, i moment rysujący
// sgu/pola.ts            polaStanu(model, sily, stan): PolaStanu
// sgu/uklady.ts          najgorsze układy obciążeń dla rys, naprężeń i ugięć. Sprawdzenia biorą się stąd, a nie z `stany`
// sgu/rysy.ts, sgu/ugiecia.ts, sgu/reologia.ts (pełzanie, skurcz)
// sgu/przekroj-ukosny.ts, sgu/pola-przestrzenne.ts, sgu/rysy-ukosne.ts, sgu/stan-ukosny.ts   te same stany, gdy belka zgina się w dwóch kierunkach

// sgu/dwie-drogi.ts      dwieDrogi(wynik): największa średnica z tablicy 7.2N i smukłość l/d obok dokładnej rysy i ugięcia, dla tego samego miejsca
// sgu/scianki.ts         sciankiNaBelce(projekt): czy na belce staną ścianki. Gdy nikt tego nie podał, sprawdzenie ma `przyjete` i jest pytaniem
// sgu/po-rysach.ts       sztywność przekroju po zarysowaniu z siłą podłużną i to, jak poprawka momentów z całej ramy wchodzi do ugięcia rygla.
//                        Zgodność węzłów liczą uklady/po-rysach.ts, a składa ją z rygli i słupów edycja/rama-po-rysach.ts
// sgu/w-czasie.ts        ugiecieWCzasie(wynik): ugięcie z zakresem od obciążenia do 50 lat. Kilkadziesiąt ugięć, więc tylko na żądanie

// nieliniowa/krzywa-mk.ts  krzywaMK(model, sekcja, strona, materialy): KrzywaMK
// nieliniowa/proba.ts      proba(projekt, opcje): Proba
// nieliniowa/osobno.ts     nosnosciOsobno(model): przy jakim obciążeniu belka się zegnie, a przy jakim zetnie. Mniejsza z nich to wynik próby
// nieliniowa/po-peknieciu.ts  fazyBelki(projekt): co belka ciągła niesie dalej, gdy pęknie nad podporą. Każde pęknięcie to nowy przegub i nowy rozkład sił
// pomylka/                 skutekPomylki(projekt, pomylka): ta sama belka z błędem z budowy. Projekt się nie zmienia, pomyłka to osobny projekt.
//                          rozklad.ts nakłada na wynik rozrzut z laboratoriów, a miarka.ts mówi, czy takie belki w ogóle badano. Bez tego nie ma jednej liczby

// pozar/index.ts      analizaPozarowa(model, zimna, ustawienia): AnalizaPozarowa;  sladPozaru(model, zimna, ustawienia, id). Bez ustawień pożar jest wyłączony
// pozar/pole.ts       temperatura w przekroju w czasie. Kształt bierze z `kawalki`, więc skrzynka ma prawdziwy otwór
// pozar/przekroj.ts   temperatury prętów i strzemion, beton wewnątrz izotermy 500°C
// pozar/w-pionie.ts   pozarBelki(model, zimna, ustawienia): wejście dla całego silnika. Siły z boku i wzdłuż pożar pomija i mówi o tym w wyniku
// pozar/wzdluz.ts     nośność całej belki w każdej chwili: zginanie, ścinanie, skręcanie

// analizuj.ts  analizuj(projekt, uproszczenia?, zUkladu?): Analiza, `zUkladu` to siły z ramy, której prętem jest belka;  przekrojW(projekt, stan, x): StanPrzekroju;  sladObliczen(projekt, idSprawdzenia): Krok[]
// porownanie.ts  porownajPrzekroje(projekt, przekroje): PorownanyPrzekroj[];  tenSamBeton(przekroj, ksztalt): TenSamBeton
// dobor/index.ts     dobierzZbrojenie(projekt): propozycja prętów i strzemion
// dopuszczalne.ts    ileUniesie(projekt, pytanie): największe obciążenie, przy którym warunki są jeszcze spełnione
// roznica/           skąd różnica między dwoma wynikami tej samej belki. przygotujRachunek(projekt): ta sama belka z cudzymi założeniami,
//                    rozpoznaj(rachunek, liczby): które znane powody pasują i na ile. Nowy powód dopisuje się do powody.ts. Opis: docs/ROZNICA.md
// import/            pliki z innych programów. czytajStr(tekst): surowy model z Robota, belkaZRobota: projekt z jednego ciągu prętów,
//                    czytajTabele(tekst): siły ze schowka. Czego nie rozumie, oddaje z numerem linii i powodem
// strop/             warstwy stropu zamienione na obciążenia belki
// wykaz/             pręty na budowę: kształty, wykaz stali, rysunek i DXF. `spis.ts` łączy sztuki w pozycje i liczy masy dla każdego elementu,
//                    a `kreski.ts` to cegiełki rysunku w mm: z tych samych linii powstaje kartka (`prety/Kreski.tsx`) i plik DXF.
//                    DXF jest w 1:1 i mm, w R12 i ASCII. `skalaDxf` dobiera wydruk, na którym rzut mieści się na A3, a napisy mają 2,5 mm.
//                    Belka ma tak widok i pręty, a przekroje zostają przy 1:20. Rzut płyty umie się podzielić (`CzescRysunku.podziel`):
//                    `okno.ts` tnie kreski do części i omija otwory, słupy i podpory, a każda część ma swoje podpisy prętów
//                    `slup.ts`, `stopa.ts` i `rzut.ts` oddają `RysunekZbrojenia`: wykaz i części do ułożenia. Pręty płyty z siatki tnie do obrysu
//                    `powierzchnie/src/rysunek.ts`, a rysunek składa z nich `rzut.ts`
// zniszczenie/       ruchZniszczenia(model, proba): jak części belki spadają po pęknięciu, trafienie(): czy użytkownik wskazał dobre miejsce
//                    polaczenia.ts: przegub, łyżwa i teleskop jako więzy między częściami, a `szczelina` mówi, gdzie kończy się przy nich beton, także scenie
```

### Przekrój z klocków

- Charakterystyki to suma klocków, a nie pole tego, co widać. Klocki, które na siebie zachodzą, liczą wspólne pole dwa razy, tak samo jak na kartce, a program mówi o tym zdaniem.
- σ i τ biorą kształt z `pasma-klockow.ts`. τ jest z równowagi części odciętej. W przekroju zamkniętym pozioma składowa wymaga osi symetrii, a bez niej jest `null`, nigdy zgadywana.
- Styk węższy niż 0,02 mm nie łączy klocków w jeden pręt.
- **Belka żelbetowa nie przyjmuje takiego przekroju.** Zginanie dałoby się policzyć od razu, bo potrzebuje tylko szerokości na każdej wysokości. Brakuje pięciu rzeczy, które `geometria.ts` zna tylko dla siedmiu kształtów: które części są środnikami i przenoszą ścinanie, gdzie idą strzemiona, w których miejscach leżą pręty z otuliną od pochyłego i krzywego brzegu, na jakie rury dzieli się przekrój przy skręcaniu i ile półki współpracuje. Do tego bryła 3D, rysy i pożar biorą kształt z kawałków o prostych bokach.
- W drugą stronę droga jest otwarta: `zBelki` rozkłada kształt belki na klocki.

### Belka zginana w dwóch płaszczyznach

- Nowe pola projektu są opcjonalne. Bez nich `model.przestrzen` jest `null`, a silnik idzie dotychczasową drogą i daje te same liczby co do bitu.
- W wynikach wielkości z boku i wzdłuż stoją obok starych jako pola opcjonalne albo `null`. Stare pola zachowują znaczenie: `M` i `V` to pion w osiach przekroju.
- Osie przekroju obracają się razem z belką (`belka.obrot`). Kąt siły w projekcie liczy się od pionu, a na składowe rozkłada go tylko `skladowe` z `przekroj/kierunek.ts`.
- Kto dodaje nowy warunek, sprawdza oba przypadki. Jeśli liczy tylko pion, mówi to w wyniku jednym zdaniem.

## Stan interfejsu

| Stan | Właściciel | Trwałość |
| --- | --- | --- |
| Projekt + historia cofania | `stan/projekt.ts` | lista belek (niżej), kopia robocza w przeglądarce |
| Konstrukcja z prętów + historia cofania, pręt otwarty jak belka | `stan/uklad.ts` | tak samo |
| Który z tych dwóch dokumentów jest otwarty | `stan/dokument.ts`, wyliczane | nie zapisywane |
| Wskazane x, zaznaczony element, płaszczyzna cięcia, wybrana mapa, stan obciążenia | `stan/widok.ts` | sesja |
| Dowolny przekrój i jego historia cofania | `klocki/stan.ts` | przeglądarka, bo nie należy do żadnej belki |
| Analiza | wyliczana z projektu, zapamiętana dla ostatniej wersji | nie zapisywana |

### Belka i konstrukcja z prętów

Otwarty jest jeden dokument: `Projekt` albo `Uklad`. Zapis, nazwa, cofanie i link pytają o niego `stan/dokument.ts` i nie wiedzą, który to. Belka nie zna konstrukcji i działa tak jak przed jej dodaniem.

Kroki, gest, Esc, Cofnij i Ponów układa jedno miejsce, `stan/kroki.ts`: dokumentu, dowolnego przekroju i zadania z mechaniki. Rygiel, żebro, płyta, słup i stopa otwarte z większego dokumentu nie mają własnej historii: to okna na ten sam dokument. `oknoNa` bierze dwie funkcje, `widok` (element z dokumentu) i `wpisz` (dokument po zmianie elementu), a resztę robi na dokumencie. Pilnują tego reguła `repo/jedna-historia` i model w `.agents/skills/verify-cofanie/`.

Rzecz w ręku trzyma też jedno miejsce, `gest/w-reku.ts`: w całym programie najwyżej jedną. Gest zna dokument i narzędzie, od których się zaczął, i zawsze się kończy: puszczeniem albo odwołaniem, które oddaje stan sprzed chwytu. Rysunki biorą rzecz przez `gestyRysunku`, `useCiagniecie` albo `Chwytany`, a miejsce pod wskaźnikiem przez `najechanie`. Pilnują tego reguła `repo/jeden-gest-palca` i model w `.agents/skills/verify-rysowanie/`.

Rygiel otwarty jak belka to zwykły `Projekt` w `stan/projekt.ts`, więc wszystkie widoki belki działają na nim bez zmian. `OtwartyPret` w `stan/uklad.ts` mówi, skąd ta belka bierze siły i jak jej zmiana wraca do pręta. Dokumentem zostaje konstrukcja: to ona się zapisuje i idzie w linku.

Rozważone: trzymać rygiel jako osobną belkę połączoną z ramą. Odrzucone, bo po zmianie ramy leżałyby na liście dwie różne prawdy o tym samym pręcie.

### Zmiany dokumentu

Człowiek i agent zmieniają dokument funkcjami z `pakiety/edycja`. Każda bierze dokument i oddaje nowy, który przechodzi przez schemat. Decyzje, których z kodu nie widać:

- **Belka.** Podpora i obciążenie z końca zostają na końcu, a zbrojenie trzyma podział na strefy. Usunięcie jednego obciążenia zebranego ze stropu usuwa wszystkie z tego stropu, bo reszta dawałaby fałszywy rachunek. Nowy przegub staje tam, gdzie moment i tak zmienia znak.
- **Konstrukcja.** Węzły powstają na końcach prętów, a pręt nazywa się literami swoich węzłów, więc zdania silnika mówią o tym, co widać. Obciążenie w pionie na pręcie ukośnym jest na metr rzutu. Wpisany wymiar rozsuwa wszystko, co leży dalej, więc słupy zostają pionowe.
- **Rygiel z ramy.** Stoi na dwóch podporach, a na końcach działa to, co oddaje rama. Ugięcie liczy się od cięciwy, w wsporniku od stycznej w zamocowaniu. Próba do zniszczenia bada go bez siły podłużnej, bo zgina belkę tylko w pionie. Poprawione obciążenie zostaje w swoim schemacie, bo dwa układy śniegu mają to samo pochodzenie.
- **Rysy i skrócenie słupa** (`slup/uzytkowanie.ts`). Moment, który działa stale, zawiera imperfekcję i drugi rząd z nośności, więc jest po bezpiecznej stronie. Bez kombinacji prawie stałej wchodzi najwyżej 1/γ_G sił z zestawu. Norma nie podaje granicy skrócenia, więc jest nią 1/500 wysokości: tyle wynosi dopuszczalny obrót przy nierównym osiadaniu, gdy sąsiednia podpora stoi nie bliżej niż wysokość słupa.
- **Słup.** Na ekranie moment jest dodatni, gdy siła leży na prawo od osi albo bliżej patrzącego. Silnik nazywa dodatnim ten, który rozciąga prawą stronę, a znak zmienia się tylko w `edycja/slup.ts` i `slup/wynik.ts`. Strzemiona dobiera się najrzadsze z 9.5.3, a spinki, gdy pręt leży dalej niż 150 mm od naroża, 9.5.3(6). Zbrojenie, które ktoś wybrał, ma odchyłkę otuliny zapisaną wprost i po tym różni się od przykładowego.
- **Stopa.** Opór dopuszczalny porównuje się z siłami charakterystycznymi, a każdy inny z obliczeniowymi. Przesunięta ręką siła to zmiana momentu M = V · e, tego większego: od stałych albo od zmiennych. Stopa w ramie nie ma sił w dokumencie, bierze je z obwiedni.
- **Ściana i płyta.** Między otworem a krawędzią zostaje 10 cm betonu, bo tyle zajmują dwa pręty z otuliną. Drzwi stają się wcięciem w obrysie. Każde obciążenie zmienne ma własny przypadek, bo tam, gdzie pomaga, norma każe je pominąć.
- **Przegląd belek.** Kończy się na 950 mm, bo od 1000 mm norma każe dodać pręty na bokach, a szybki algorytm ich nie zna. Ceny są przykładowe, nie z cennika.

### Zmiana od agenta

Agent zmienia dokument tą samą drogą co człowiek: przez `stan/dokument.ts`, jednym krokiem cofania. `agent/okno.ts` liczy wersje treści i odrzuca polecenie do starej, czeka na koniec gestu i nie wykonuje niczego po terminie. Otwarty rygiel albo element stropu liczy się wtedy na nowo z dokumentu, tak samo jak po Cofnij i po zmianie nazwy. Ślad zmian leży w dokumencie, w polu `agent`, więc znika po cofnięciu i jedzie z plikiem. Kod agenta przychodzi dopiero po włączeniu. Opis: [AGENT.md](AGENT.md).

### Gdzie leżą belki

Program buduje się w dwóch wersjach z tego samego kodu. Różnią się tylko miejscem zapisu i pracą bez sieci.

| | `npm start` | `npm run build:strona` |
| --- | --- | --- |
| Dla kogo | jedna osoba na swoim komputerze | grupa pod jednym adresem, bez instalacji i konta |
| Lista belek | baza na dysku, `serwer` w `api/klient.ts` | pamięć przeglądarki (IndexedDB), `przegladarka` w `api/przegladarka.ts` |
| Bez sieci | cała praca, zapis czeka na serwer | wszystko, pliki trzyma `sw.js` |

Rozważone: przenieść też `npm start` do przeglądarki i usunąć serwer. Odrzucone, bo Safari kasuje zapis strony po 7 dniach bez wejścia na nią, a każda przeglądarka ma własną listę. Baza na dysku nie znika i nie trzeba z niej niczego przenosić.

- Oba miejsca spełniają jeden interfejs `Magazyn`, a resztę (zapis sam z siebie, konflikt wersji, cofnięcie usunięcia) robi wspólny `api/zapis.ts`. Miejsce wybiera budowanie, a nie próba połączenia: wyłączony serwer nie może udawać pustej listy.
- Zapis podaje numer wersji, od której zaczął. Gdy druga karta zapisała nowszą, użytkownik wybiera. W przeglądarce porównanie i zapis to jedna transakcja.
- Nowy dokument ma numer od pierwszej zmiany, a nie od pierwszego zapisu, a każdy jego stan dostaje własny losowy numer (`api/praca.ts`). Zapis niesie numer stanu i jego poprzedników, więc serwer w jednym kroku rozstrzyga, czy to powtórka, dalszy ciąg, wersja już zawarta w nowszej czy cudza zmiana (`ocenZapis` w `pakiety/dokumenty`). Treści się do tego nie porównuje, bo ta sama wartość może wrócić z czyjejś ręki. Numer wersji też nie wystarcza: baza przyniesiona z innego komputera może mieć ten sam numer i inną belkę, więc rozstrzyga tylko wtedy, gdy któraś strona nie ma rodowodu. Belka i jej rodowód zapisują się w jednej transakcji. Pilnują tego `karty-symulacja-*.test.ts` (kilka kart, trzy wysokości, dwie nazwy, własny rodowód każdego stanu, także z noszonym plikiem bazy) i `karty-baza.test.ts`.
- Otwarcie innego dokumentu idzie przez `zamienPoZapisie`: zapis poprzedniego, przygotowanie nowego i jeszcze jedno sprawdzenie, czy nikt niczego w tym czasie nie zmienił. Karta zamknięta z niezapisaną zmianą odkłada ją w pamięci przeglądarki (`api/odlozone.ts`), a drugie okno albo następny start dopisuje ją do listy.
- Belki, której nie da się odczytać, program nie kasuje i nie nadpisuje. Mogła ją zapisać nowsza wersja.
- Na tej samej liście leżą konstrukcje z prętów, stropy, ściany i płyty. Granica czyta je wszystkie jedną funkcją: `wczytajTresc` na serwerze i w `sprawdzTresc` w przeglądarce. Jak dokument nazywa się w zdaniach i w linku, mówi jeden wpis w `stan/slowa.ts`.
- Dane inne niż belki, na przykład odpowiedzi do zadań, mają `szuflada` w `api/przegladarka.ts`. Każda odpowiedź studenta to osobny wpis, więc dwa okna i dwa numery niczego sobie nie nadpisują (`zadania/pamiec.ts`). Każda wersja zadania układanego przez prowadzącego to też osobny wpis, z rodowodem jak przy belce. Znika dopiero wtedy, gdy w pamięci stoi wersja, która ją zna, a dwie wersje, które o sobie nie wiedzą, to pytanie do prowadzącego (`zadania/wersje.ts`). Zapis nie potrzebuje przez to odczytu. Zapis zaczęty przy zamykaniu strony może nie dojść do IndexedDB, więc idzie też do `localStorage` i wraca przy najbliższym odczycie (`api/odlozone-w-szufladzie.ts`).

### Belka w linku

- `#belka=` i cały projekt: JSON, `deflate`, base64url (`api/kod.ts`). Części po `#` przeglądarka nie wysyła na serwer. Suma kontrolna odrzuca link ucięty albo zmieniony, a rozpakowanie kończy się na 1 MB.
- Belki z galerii mają od 890 do 1130 znaków, belka z 8 grupami prętów i 10 obciążeniami 1740, a największa, na jaką pozwala schemat, 4010. Wartości domyślnych nie pomijamy, bo po ich zmianie stary link znaczyłby co innego.
- Otwarty link niczego nie zastępuje. Poprzednia belka trafia na listę, a ta z linku dopiero po zmianie albo po „Zapisz u siebie”.
- Konstrukcja z prętów ma własny rodzaj, `#konstrukcja=`, więc starsza wersja programu powie, że nie zna linku, zamiast czytać go jak belkę.
- Nowy rodzaj linku to wiersz w `Z_LINKU` w `api/zapis.ts`.

### Co wolno stronie

Polityka treści stoi w `vite.config.ts` i obowiązuje w obu wersjach, więc pilnują jej wszystkie testy e2e. Strona korzysta tylko z własnych plików i nie tworzy kodu z tekstu. Adresy plików są względne, bo strona może stać w podkatalogu.
Publikację opisuje [PUBLIKACJA.md](PUBLIKACJA.md).

Długie obliczenia mają własne wątki. `stan/liczydlo.ts` pyta o próbę i ruch po pęknięciu, razem z gotową geometrią kawałków, i przerywa ruch po 5 s. Wszystkie wątki idą przez `stan/kolejka-watku.ts`. Wątek, który przez 30 s nie da znaku życia, jest zatrzymywany, program próbuje raz jeszcze, a potem mówi zdaniem, co zmienić. Granica mierzy ciszę, a nie całe liczenie, więc dobór dużego stropu może trwać minuty, jeśli po każdym kroku woła `liczyDalej`.
`zadania/useWarianty.ts` liczy warianty kawałkami i porzuca pracę, gdy zadanie się zmieni.
`roznica/useLicz.ts` szuka powodu różnicy, `uniesie/usePraca.ts` liczy, ile belka uniesie, propozycje zmian i ugięcie w czasie. Wszystkie robią jedną rzecz naraz, a z czekających zostaje najnowsza.

Wskazane `x` jest jedno dla całej aplikacji. Najechanie na wykres, belkę 3D albo schemat przesuwa ten sam kursor wszędzie.

## Kierunek wizualny

- Czytelnik: student, dyplomant i projektant, który patrzy na ten ekran godzinami. Scena to stanowisko badawcze: belka na środku, wykresy pod nią na tej samej osi x.
- Tło jest obojętne i betonowe. Kolor niesie tylko znaczenie.
- Jeden kolor jest zarezerwowany dla rzeczy, które użytkownik może chwycić: róż znakowania geodezyjnego. Obciążenia, uchwyty i zaznaczenie są różowe, nic innego nie jest.
- Krój: Sofia Sans, a w etykietach wykresów i tabelach Sofia Sans Semi Condensed z cyframi tabelarycznymi. Oba mają greckie litery z wzorów.
- Dane się nie animują. Wykres podąża za przeciąganym obciążeniem w tej samej klatce. Ruch mają tylko panele, okna i naciśnięcia, według skilla emil-design-eng.
