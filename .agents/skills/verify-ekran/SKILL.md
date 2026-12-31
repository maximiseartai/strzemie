---
name: verify-ekran
description: "Sprawdza każdą kolejność zdarzeń na ekranie: zakładki, otwarcie rygla, słupa i stopy, „Wróć”, strony z menu, polecenia aplikacji na komputer, podgląd kartek, druk, PDF i Worda. Sięgnij po to, gdy zmieniasz widok.ts, otworz.ts w slup, stopa, uklad albo obrona, gotowosc.ts, pulpit.ts, docx, zapiszPdf w main.ts, gdy `npm run modele` mówi o ekranie, albo gdy ktoś zgłasza zły powrót lub zły wydruk."
---

# Czy widać to, co otwarto, i czy drukuje się to, co widać

Komputer przechodzi wszystkie kolejności kliknięć w siedmiu małych światach. Na papierze i na ekranie nie może stać nic, czego człowiek nie otworzył.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `RygielOddajeWidok`, `SlupOddajeMiejsce`, `StopaOddajeMiejsce` | „Wróć” prowadzi tam, skąd ktoś wszedł. Ze stopy otwartej ze słupa wraca się do zestawienia, w którym stoją jej siły. | Student szuka tabeli, z której wyszedł, i zaczyna od początku. |
| `StronaOddajeMiejsce` | Strona z menu niczego nie rusza. | Po obejrzeniu strony znika otwarty słup. |
| `WidacToCoOtwarto` | Widać ten element, który ktoś otworzył. | Czyta obliczenia rygla, myśląc, że to słup. |
| `OtwartyDokumentZostaje` | Dokument, który wszedł na ekran, zostaje na nim. | Otwarty plik zastępuje rygiel z poprzedniej ramy. |
| `BelkaNadSlupemNieGinie`, `SlupPodBelkaNieGinie`, `StopaPodSlupemNieGinie` | Zmiana zostaje, gdy ktoś przejdzie z belki do słupa, ze słupa do stopy albo z powrotem: na ekranie, na liście albo odłożona na dysku. | Ginie praca, a program nic nie mówi. |
| `KazdyDokumentNaSwoimMiejscu` | „Zostaw moją” zapisuje dokument, o który program pytał. | Słup zapisuje się w miejscu stopy i giną obie wersje stopy. |
| `OsobnyOddajeWidok` | Powrót do belki albo słupa oddaje zakładkę, z której ktoś wyszedł. | Szuka miejsca, w którym pracował. |
| `NaKartkachOtwartyDokument`, `DrukujeszToCoWybrano`, `DrukujeszToCoKliknieto` | Na kartkach jest dokument z ekranu, wybrany przez człowieka, a drukuje się ta wersja, przy której ktoś kliknął. | Do projektu trafia cudza belka albo wersja, której nikt nie widział. |
| `DrukCzekaNaKartki`, `ZamkniecieKasujeDruk`, `PoZamknieciuNicSieNieDrukuje` | Drukuje się tylko otwarty podgląd ułożony do końca. | Ucięte wzory albo druk samego okna programu. |
| `PdfJestTymCoWPodgladzie`, `WordJestZJednejWersji` | Plik to jedna wersja: ta z podglądu. | Pierwsze strony są o jednej belce, a ostatnie o drugiej. |
| `ZlecenieNieGinie` | Każde kliknięte „Drukuj” i „Zapisz jako PDF” kończy się drukiem, plikiem albo zdaniem, dlaczego nic nie wyszło. | Przycisk, który nic nie robi. |

## Uruchomienie

1. `npm run modele -- ekran`: około 20 sekund. Każda obietnica ma wersję zepsutą, przy której musi paść.
2. `npx vitest run aplikacja/web/testy/model-ekran aplikacja/pulpit/testy/model-ekran-pdf.test.ts`: około 15 sekund. `model-ekran.test.ts` idzie drogami z modelu na prawdziwych funkcjach i po każdym kroku porównuje ekran.

Drogi leżą w `model/drogi.json`. Po każdej zmianie `Ekran.tla` albo `.cfg` zrób je od nowa: `node .agents/skills/verify-ekran/model/drogi.mjs`. Test pilnuje, że pasują do modelu.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Ekran.tla`, konfiguracją `model/Ekran.cfg` i widokiem `model/widok.mjs`. Wykres pokazuje drogę „od pustego programu do wydrukowanych obliczeń”.

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `stan/uklad.ts` `pokazSlup`, `pokazStope`, `otworzPret`, `slupNaEkranie`, `stopaNaEkranie` | Otwarty rygiel, słup i stopa to trzy osobne pola. Słup i stopa wykluczają się, a rygiel zasłania oba. |
| `slup/otworz.ts` `skad`, `stopa/otworz.ts` `skad` | Adres powrotu to zmienna modułu. Przeżywa zamknięcie elementu i zmianę dokumentu. |
| `uklad/otworz.ts`, `uklad/otwarty-pret.ts`, `obrona/otworz.ts` | Rygiel oddaje widok tylko wtedy, gdy otwierający nadpisał `zamknij`. |
| `slup/z-belki.ts` `otworzSlupPodpory` | Słup otwarty z rygla najpierw zamyka rygiel. Słup pod zwykłą belką to osobny dokument. |
| `powloka/Paski.tsx` `wroc` | Powrót ze strony z menu zmienia tylko stronę. |
| `uklad/widok.ts` `podjedzDoPreta`, `kamera/ekran.ts` `gdyDojedzie` | Między dwuklikiem a otwarciem rygla jedzie kamera i dokument może się zmienić. |
| `agent/ekran.ts` `otworzNaEkranie` | Agent woła `pokazSlup` i `otworzPret` wprost, a stopę otwiera tak jak człowiek. |
| `api/obok.ts`, `slup/otworz.ts` `otworzSlupPodBelka`, `stopa/otworz.ts` `otworzZeSlupa` | Słup pod belką i stopa pod słupem to osobne dokumenty. W obie strony idzie się tą samą drogą: przez `zamienPoZapisie`. |
| `api/praca.ts` `rozpoznajTenDokument` | Droga powrotu należy do dokumentu, także po „Weź nowszą”, gdy zmienia się sesja. |
| `api/zapis.ts` `zamienPoZapisie`, `wrocPoZapisie`, `rozwiazKonflikt` | Najpierw zapis, potem wejście. Zmiana dopisana w trakcie zaczyna próbę od nowa, a niezapisany dokument idzie na dysk. Powrót czeka na odpowiedź o wersję, bo odpowiedź dotyczy tego, co jest na ekranie. |
| `api/zapis.ts` `naEkranie`, `powrot` | Belka otwarta na ekran zostaje w swojej zakładce, a powrót oddaje zakładkę sprzed wyjścia. |
| `druk/okno-kartek.ts`, `powloka/index.tsx` `KARTKI`, `stan/wydruk.ts` `wydruk` | Kartki otwierają się tylko wtedy, gdy jest co drukować i ktoś wybrał, co liczy. Gdy rysunek zrobi się pusty, podgląd się zamyka. |
| `druk/zlecenia.ts` | Zlecenia czekają w kolejce i pamiętają wersję kartek z chwili kliknięcia. Inna wersja albo zamknięty podgląd odwołuje je zdaniem. Gdy kartki są gotowe, ruszają w następnym zadaniu przeglądarki, a przy każdym kroku pytają o to od nowa. |
| `druk/wydanie.ts` `Wydanie` | Wydanie to kopia kartek poza Reactem. Nie zmieni jej dokument ani zamknięte okno. |
| `druk/ListaRysunkow.tsx`, `druk/zapis.ts`, `druk/obraz.ts` | Komplet rysunków bierze wydanie z chwili kliknięcia, a pojedynczy rysunek kopiuje się cały, zanim program na cokolwiek zaczeka. |
| `notka/index.tsx`, `opis/Okno.tsx` `wersja` | Wersja kartek to dokument i wybór użytkownika. Sam podział na kartki jej nie zmienia. |
| `notka/Strony.tsx` `usePodzial` | Kartki są gotowe dopiero wtedy, gdy zmierzono dokładnie tę treść, która jest na ekranie. |
| `api/pulpit.ts` | „Drukuj” z menu najpierw otwiera kartki. Przy otwartych kartkach działa jak przycisk. PDF dostaje wydanie, które stoi na stronie, aż plik będzie w pamięci. |
| `docx/Przycisk.tsx`, `docx/index.ts` `pobierzDoWorda` | Strony czyta po kolei, a między rysunkami czeka. Dlatego przyjmuje tylko `Wydanie`. |
| `pulpit/src/main.ts` `zapiszPdf` | Plik powstaje od razu, a potem program pyta, gdzie go zapisać. |

`model/opis.json` trzyma skróty tych funkcji i commit, na którym ktoś ostatnio potwierdził model. Gdy funkcja się zmieni, `npm run modele` ją wymieni. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, i dopiero wtedy: `npm run modele -- ekran --potwierdz`. Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, użyj `/maintain-formal-verification-skill`.

## Światy

`Ruchy` w pliku `.cfg` mówią, co wolno robić. W światach spokojnych (`powroty`) trzymają wszystkie obietnice, więc nowy błąd widać tam od razu. Pozostałe dokładają jedną rzecz: agenta, stronę „Przed obroną”, podjazd kamery. Tam stoją znane naruszenia z `opis.json`. W `osobne` jest wszystko naraz: pośpiech, brak serwera i drugie okno. W `druk` też: agent zmienia dokument, ktoś otwiera plik, cofa z menu i zleca druk razem z PDF.

## Gdy obietnica pada

1. Narysuj drogę przez `/statechart` i opowiedz ją słowami użytkownika.
2. Przejdź ją w `aplikacja/web/testy/model-ekran-znaleziska.test.ts`. Kroki nazywają się tak jak w modelu, a pod spodem działają prawdziwe funkcje.
3. Test też pada: to błąd programu. Popraw program, nie obietnicę.
4. Test przechodzi albo `model-ekran.test.ts` pokazuje inny ekran: model kłamie. Popraw krok w `Ekran.tla`.

Znane naruszenia mają testy `it.fails`. Po naprawie taki test robi się czerwony. Zmień go na `it`, popraw krok w modelu i usuń wpis ze `znane`. Mutacja zostaje.

Trzy naruszenia powrotu i `WidacToCoOtwarto` mają wspólną przyczynę: trzy pola i trzy adresy zamiast jednego otwartego elementu z jednym adresem. W modelu z jednym takim miejscem wszystkie te obietnice trzymają.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Stropu, ściany, płyty, belki stalowej i elementów otwartych ze stropu. Mają własne drogi w `teczka/otworz.ts`.
- Prawego paska, zaznaczenia i chowania pasków (`powloka/Krawedz.tsx`, `powloka/uklad.ts`).
- Tego, co dzieje się w środku stron: rozmowy w `obrona/stan.ts` i zadania w `przemieszczenia/stan.ts`. O przycisku „Cofnij” na stronie „Mechanika budowli” jest osobny test w `model-ekran-znaleziska.test.ts`.
- Drugiego okna kartek: rozrysowania prętów, rysunku zbrojenia i zadań. Biorą te same zlecenia i to samo wydanie, ale model ma jedno okno.
- Wyglądu kartek. Test mówi, kiedy rusza druk, a nie jak wygląda. To sprawdza `e2e/wydruk-gotowy.test.ts`.
- Kliknięcia zakładki w czasie, gdy kamera podjeżdża.
- „Cofasz” to w modelu cofanie aż do pustej kartki, a „rysujesz” to cała policzona rama. Zapis w tle jest jednym krokiem, bo jego środek sprawdza `verify-zapis`.
