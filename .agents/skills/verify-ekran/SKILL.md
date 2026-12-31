---
name: verify-ekran
description: "Sprawdza każdą kolejność zdarzeń na ekranie: zakładki, otwarcie rygla, słupa i stopy, „Wróć”, strony z menu, kliknięcie w otwarte menu, polecenia aplikacji na komputer, podgląd kartek, druk, PDF i Worda. Sięgnij po to, gdy zmieniasz widok.ts, ui/Menu.tsx, uklad/powrot.ts, otworz.ts w slup, stopa, uklad albo obrona, gotowosc.ts, pulpit.ts, docx, zapiszPdf w main.ts, gdy `npm run modele` mówi o ekranie, albo gdy ktoś zgłasza zły powrót lub zły wydruk."
---

# Czy widać to, co otwarto, i czy drukuje się to, co widać

Komputer przechodzi wszystkie kolejności kliknięć w pięciu małych światach. Na papierze i na ekranie nie może stać nic, czego człowiek nie otworzył.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `RygielOddajeWidok`, `SlupOddajeMiejsce`, `StopaOddajeMiejsce` | „Wróć” prowadzi tam, skąd ktoś wszedł. Ze stopy otwartej ze słupa wraca się do zestawienia, w którym stoją jej siły. | Student szuka tabeli, z której wyszedł, i zaczyna od początku. |
| `StronaOddajeMiejsce` | Strona z menu niczego nie rusza. | Po obejrzeniu strony znika otwarty słup. |
| `WidacToCoOtwarto` | Widać ten element, który ktoś otworzył. | Czyta obliczenia rygla, myśląc, że to słup. |
| `ZakladkaIstnieje` | Otwarta zakładka należy do tego, co widać. | Rama stoi na „Próbie”, której nie ma, i żadna zakładka nie jest podświetlona. |
| `PodjazdNieZabieraEkranu` | Element, do którego podjeżdża kamera, otwiera się tylko wtedy, gdy ktoś dalej patrzy na ten sam rysunek. | Ktoś wszedł w obliczenia, a po chwili ekran przeskakuje na rygiel. |
| `OtwartyDokumentZostaje` | Dokument, który wszedł na ekran, zostaje na nim. | Otwarty plik zastępuje rygiel z poprzedniej ramy. |
| `KlikniecieWMenuCosRobi` | Otwiera się ta pozycja menu, którą ktoś nacisnął: także gdy menu dopiero się pojawia albo agent zmienia dokument. | Kliknięcie ginie albo otwiera się sąsiednia strona. |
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
| `stan/uklad.ts` `otworzPret`, `pokazSlup`, `pokazStope`, `zdejmijElement`, `zamknijElement` | Otwarty jest najwyżej jeden element i ma jeden adres powrotu. Każde otwarcie najpierw zdejmuje poprzedni element, a bez nowego adresu bierze stary. |
| `stan/uklad.ts` `zniknalZDokumentu` | Słup albo stopa, których nie ma już w ramie, zamykają się same i oddają widok. |
| `stan/uklad.ts` `slupNaEkranie`, `stopaNaEkranie`, `otworzUklad`, `zamknijUklad` | Rygiel zasłania słup i stopę, a inny dokument zamyka wszystko. |
| `uklad/powrot.ts` | Adres to strona i widok z chwili otwarcia. Element otwarty z elementu zostawia stary adres, a stopa otwarta ze słupa wraca do zestawienia. Gdy ktoś jest na innej stronie, powrót zmienia sam widok. |
| `uklad/otworz.ts`, `uklad/otwarty-pret.ts`, `slup/otworz.ts`, `stopa/otworz.ts`, `obrona/otworz.ts`, `agent/ekran.ts` | Człowiek, pytanie „Przed obroną” i agent otwierają tymi samymi funkcjami, więc każdy daje adres. |
| `slup/z-belki.ts` `otworzSlupPodpory` | Słup otwarty z rygla to słup tej samej ramy. Słup pod zwykłą belką to osobny dokument. |
| `stan/widok.ts` `wrocDoDokumentu` | Powrót ze strony z menu, strzałką i Esc, zmienia tylko stronę. |
| `ui/Menu.tsx`, `powloka/Naglowek.tsx` `Rozwiniete` | Każde menu to `ListaMenu`. Od otwarcia do zamknięcia pamięta, które pozycje ma i w jakiej kolejności, a ich działanie bierze z chwili kliknięcia. Znikając, nie zabiera fokusu warstwie, która otworzyła się po nim. |
| `ui/ui.module.css` i style okien | Warstwa pojawia się samą przezroczystością, więc pozycje stoją od pierwszej klatki. Pilnuje tego reguła `repo/warstwa-stoi` i strażnik `pilnujWarstw` w każdym teście przeglądarkowym. |
| `uklad/otworz.ts` `otworzPretRamy`, `odwolajGdyZmieniSieEkran`, `uklad/widok.ts`, `kamera/ekran.ts` `gdyDojedzie` | Między dwuklikiem a otwarciem jedzie kamera. Zmiana dokumentu, strony, widoku, elementu albo podgląd kartek od razu odwołuje otwarcie. |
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

`Ruchy` w pliku `.cfg` mówią, co wolno robić. W `powroty` są wszystkie drogi do elementu naraz: rysunek, tabela, „Przed obroną”, agent, plik i cofanie. W `osobne` jest pośpiech, brak serwera i drugie okno. W `druk` agent zmienia dokument, ktoś otwiera plik, cofa z menu i zleca druk razem z PDF. W `menu` jest samo otwarte menu: pojawia się i dostaje pozycję od agenta. `Ekran.cfg` to najkrótsza droga na wykres.

## Gdy obietnica pada

1. Narysuj drogę przez `/statechart` i opowiedz ją słowami użytkownika.
2. Przejdź ją w `aplikacja/web/testy/model-ekran-znaleziska.test.ts`. Kroki nazywają się tak jak w modelu, a pod spodem działają prawdziwe funkcje.
3. Test też pada: to błąd programu. Popraw program, nie obietnicę.
4. Test przechodzi albo `model-ekran.test.ts` pokazuje inny ekran: model kłamie. Popraw krok w `Ekran.tla`.

Znanych naruszeń nie ma. Gdy znajdziesz nowe, a naprawa musi poczekać, wpisz je do `znane` w `opis.json` i zapisz test jako `it.fails`. Po naprawie taki test robi się czerwony: zmień go na `it`, popraw krok w modelu i usuń wpis. Mutacja zostaje.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Stropu, ściany, płyty, belki stalowej i elementów otwartych ze stropu. Mają własne drogi w `teczka/otworz.ts`.
- Prawego paska, zaznaczenia i chowania pasków (`powloka/Krawedz.tsx`, `powloka/uklad.ts`).
- Tego, co dzieje się w środku stron: rozmowy w `obrona/stan.ts`, drogi obliczeń w lewym pasku (`droga/stan.ts`) i zadania w `przemieszczenia/stan.ts`. O tym, że „Cofnij” na stronie „Mechanika budowli” cofa najpierw zadanie, jest test w `model-ekran-znaleziska.test.ts`.
- Drugiego okna kartek: rozrysowania prętów, rysunku zbrojenia i zadań. Biorą te same zlecenia i to samo wydanie, ale model ma jedno okno.
- Menu na prawdziwych funkcjach tą samą drogą co reszta, bo potrzebuje przeglądarki. Pozycje sprawdza `stojace-pozycje.test.ts`, a kolejności `e2e/klikniecie-w-menu.test.ts` i `e2e/agent.test.ts`. Tam też jest poprzednie menu, które jeszcze znika: nie zabiera fokusu nowemu.
- Paska z boku, który wjeżdża z brzegu. Nie jest warstwą nad ekranem, ale w ruchu też przesuwa przyciski.
- Wyglądu kartek. Test mówi, kiedy rusza druk, a nie jak wygląda. To sprawdza `e2e/wydruk-gotowy.test.ts`.
- Zmiany samej treści ramy w czasie podjazdu. Odwołuje go tak samo jak inny dokument, a pilnuje tego test w `model-ekran-znaleziska.test.ts`.
- „Cofasz” to w modelu cofanie aż do pustej kartki, a „rysujesz” to cała policzona rama. Zapis w tle jest jednym krokiem, bo jego środek sprawdza `verify-zapis`.
