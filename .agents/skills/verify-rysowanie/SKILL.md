---
name: verify-rysowanie
description: "Sprawdza każdą kolejność zdarzeń przy rysowaniu ramy, ściany, stropu i belki: wciśnięcie, ruch, puszczenie w innym oknie, Esc, Delete, klawisz narzędzia i liczbę w trakcie gestu, zmianę zakładki i dokumentu, zmianę od agenta. Sięgnij po to, gdy zmieniasz cokolwiek w src/gest/, gesty.ts, klawisze.ts, wpisy.ts, kopia.ts, Uchwyt.tsx, useGesty.ts, PoleWartosci.tsx albo trwaGest w agent/okno.ts, gdy `npm run modele` mówi o rysowaniu, albo gdy ktoś zgłasza rzecz przyklejoną do kursora, kopię, która zniknęła albo stanęła dwa razy, coś, czego nie narysował, lub zgubioną liczbę."
---

# Czy rysunek robi tylko to, co robi ręka

Gest to kilka zdarzeń, a między nimi może przyjść każde inne. W całym programie w ręku jest najwyżej jedna rzecz i trzyma ją jedna maszyna, `src/gest/w-reku.ts`. Kopię niesie się bez wciśniętego przycisku i ta sama maszyna wie, kiedy ją odłożyć. Tu komputer przechodzi wszystkie kolejności: jedna rzecz w ręku, jedna kopia, jedno pole z liczbą, jedna zmiana od agenta.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `NicNieJedzieSamo` | Gdy nie trzymasz przycisku, nic się nie przesuwa. | Rama zmienia kształt od samego ruchu myszy. |
| `PuszczoneKonczyKrok` | Gdy niczego nie trzymasz i nie wpisujesz, krok cofania jest zamknięty. | Agent mówi, że okno jest zajęte, a jedno cofnięcie zabiera dwie zmiany. |
| `OdwolanyGestNicNieZostawia` | Gest odwołany Esc albo przerwany przez system, inne okno, inny ekran lub inny dokument nic nie zostawia. | Na konstrukcji stoi siła, której nikt nie chciał. |
| `GestKonczyTymCzymZaczal` | Gest kończy się narzędziem, którym się zaczął. | Zamiast podpór są przeguby i rama liczy się inaczej. |
| `JednoPociagniecieJedenPret` | Jedno pociągnięcie to jeden pręt, także z długością zatwierdzoną Enterem albo kliknięciem. | Dwa pręty tam, gdzie miał być jeden. |
| `WpisanaLiczbaNieGinie` | Wpisana liczba trafia do konstrukcji, dopóki nie odwoła jej Esc. | Człowiek myśli, że wpisał wymiar, a stoi inny. |
| `ZmianaAgentaNieZnika` | Zmiana agenta zostaje, choć ktoś coś trzymał. | Agent melduje, że zrobił, a w dokumencie tego nie ma. |
| `KazdyDokumentMaSwojaTresc` | W otwartym dokumencie jest jego treść. | Jedna belka nadpisuje drugą. |
| `EscZawszeWyprowadza` | Każde Esc coś zdejmuje. | Z narzędzia nie da się wyjść. |
| `UsuniecieToJedenKrok` | Delete na ciągniętej rzeczy usuwa ją jednym krokiem cofania, z miejsca sprzed ruchu. | Po Cofnij rzecz wraca nie tam, gdzie stała. |
| `KopiaStajeRaz` | Kopia wzięta do ręki staje na rysunku raz, także po dwukliku i po liczbie zatwierdzonej kliknięciem. | Dwie ramy leżą jedna na drugiej i każda niesie połowę siły. |
| `KopiaCzekaWRece` | Kopia zostaje w ręku, gdy przesuwasz albo przybliżasz obraz, Esc zamyka pole z rozstawem, system przerywa gest albo agent coś zmienia. | Na dużej ramie kopii nie da się donieść na drugi koniec. |

## Uruchomienie

1. `npm run modele -- rysowanie`, około 10 sekund. Każda obietnica ma wersję zepsutą, przy której musi paść.
2. `npx vitest run aplikacja/web/testy/model-rysowanie.test.ts`. Test montuje prawdziwe rysunki, robi to, co człowiek w drogach z modelu, i po każdym kroku porównuje program z modelem. Pod spodem są te same obietnice słowami użytkownika.
3. Po większej zmianie wszystkie drogi, około minuty: `node .agents/skills/verify-rysowanie/model/drogi.ts wszystkie.json`, a potem `DROGI=wszystkie.json` przed poleceniem z punktu 2. Pliku nie zapisuj w repo.

Puść oba pierwsze. Model sam nie zobaczy błędu w kodzie, a test sam nie zna wszystkich kolejności.

Wynik modelu czytaj przez umiejętność `/statechart` z plikami `model/Rysowanie.tla`, `model/Rysowanie.cfg` i widokiem `model/widok.mjs`.

| Konfiguracja | Co sprawdza |
| --- | --- |
| `Rysowanie.cfg` | Jedną drogę „rysuję ramę” w kolejności człowieka, do wykresu. |
| `Rysowanie-szeroko.cfg` | Wszystkie rysunki i wszystkie zdarzenia. |

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `gest/w-reku.ts` | Jedna rzecz w ręku. Koniec to `pusc` albo `odwolaj`, a po każdym krok cofania jest zamknięty. Odwołują: Esc, `pointercancel`, wyjście z okna, rysunek zdjęty z ekranu, inny dokument albo element. Utrata wskaźnika bez wciśniętego przycisku to puszczenie, którego zdarzenie zginęło, więc rzecz zostaje tam, dokąd dojechała. Każdy inny klawisz najpierw puszcza rzecz, a rysunek może poprosić o coś innego przez `klawisz`. Rzecz niesioną bez przycisku bierze `podnies`, a kończy `postawNiesiona` albo `odlozNiesiona`. Odkładają ją: Esc, Cofnij, Delete, klawisz, który jej nie prowadzi, wyjście z okna, inny dokument i chwyt na innym elemencie. Ruch obrazu, drugi palec i `pointercancel` jej nie ruszają. |
| `gest/rysunek.ts` | Wciśnięcie najpierw zatwierdza otwarte pole. Gdy liczba postawiła pręt, klik jest zużyty i gest się nie zaczyna. |
| `gest/bez-ruchu.ts` | Suwak i stuknięcie zgłaszają się tej samej maszynie, więc agent na nie czeka. |
| `gest/obraz.ts` | Obracany albo przesuwany obraz to też rzecz w ręku. Puszczony klawiszem nie jest kliknięciem w tło. |
| `uklad/gesty.ts`, `powierzchnia/gesty.ts` | Rzecz pamięta narzędzie, pióro i zaznaczenie z chwili chwytu i oddaje je przy odwołaniu. Cyfra przy pręcie albo obrysie kończy gest i zostawia pióro. Delete na ciągniętej rzeczy odwołuje i usuwa. |
| `teczka/gesty.ts`, `schemat/useGesty.ts`, `uklad/Uchwyt.tsx` | To samo dla stropu, belki i uchwytu. Belka i uchwyt liczą ruch od treści z chwili chwytu, więc nikt inny nie może jej wtedy zmienić. |
| `uklad/kopia.ts`, `uklad/schowek.ts` | Kopia pamięta wycięty kawałek, a nie pręty dokumentu, więc agent może w tym czasie zmieniać konstrukcję. Klik, Enter i liczba stawiają ją przez `postawKopie`: jedna zmiana i jeden krok cofania. Kopia w miejscu wzoru nic nie stawia i zostaje w ręku. |
| `uklad/klawisze.ts`, `powierzchnia/klawisze.ts`, `teczka/klawisze.ts` | Dostają klawisz dopiero wtedy, gdy nic nie jest w ręku. Esc zdejmuje kolejno pręt, zaznaczenie i narzędzie. |
| `uklad/wpisy.ts`, `powierzchnia/wpisy.ts`, `uklad/Plotno.tsx`, `powierzchnia/Plotno.tsx` | Enter, wciśnięcie na rysunku i utrata fokusu zatwierdzają liczbę, Esc ją odwołuje. Długość idzie w stronę kursora. Otwarte pole zgłasza się przez `otwartePole`. |
| `schemat/PoleWartosci.tsx`, `dane/edycja.ts`, `dane/index.tsx` | Pole zmienia belkę od pierwszej cyfry, a Esc oddaje treść sprzed wpisywania. |
| `agent/okno.ts` | `trwaGest` widzi trzymaną rzecz, otwarte pole rysunku i otwarty krok. Agent wchodzi dopiero po nich. |

Każde zdarzenie to jeden niepodzielny krok, bo obsługa biegnie w `flushSync` i nie ma w niej `await`. Agent wchodzi między zdarzenia.

Reguła lintu `repo/jeden-gest-palca` nie wpuści drugiego miejsca, które śledzi wskaźnik albo samo pamięta, co trzyma. `model/opis.json` trzyma skróty wymienionych funkcji i commit, na którym ktoś ostatnio potwierdził, że model je opisuje. Gdy funkcja się zmieni, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, puść test, zapisz kod w commicie i dopiero wtedy: `npm run modele -- rysowanie --potwierdz`.

Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, użyj `/maintain-formal-verification-skill`.

## Gdy coś pada

- Pada obietnica w modelu, a test zgodności przechodzi: to błąd programu. Opowiedz drogę słowami użytkownika i dopisz test.
- Pada test „po każdym kroku program jest tam, gdzie model”: komunikat podaje drogę i pole. Zapytaj tabelę obietnic, kto ma rację. Gdy program robi to, co miał, popraw `Rysowanie.tla`, puść `node .agents/skills/verify-rysowanie/model/drogi.ts` i test jeszcze raz.
- Pada „drogi pochodzą z tego modelu”: zmienił się `Rysowanie.tla`, a `drogi.json` nie. Puść `drogi.ts`.

`szkoda` w modelu mówi, co się stało: `samo`, `slad`, `mimoEsc`, `inneNarzedzie`, `drugiPret`, `liczba`, `agent`, `cudzaTresc`, `escBezSkutku`, `dwaKroki`, `drugaKopia`, `kopiaZnikla`.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Miejsc na rysunku. Model wie, że pręt stanął, a nie gdzie. Przyciągania pilnują testy `uklad-*.test.ts`.
- Drugiego palca. Przejście z jednego palca na dwa odwołuje rzecz z ręki, ale sprawdza to tylko `kamera-reka.test.ts` od strony kamery. Ruch obrazu jest w modelu tylko przy kopii w ręku.
- Lustra, obrotu, liczby kopii i sklejania węzłów. Sprawdzają je `powiel.test.ts` i `kopia-w-reku.test.ts`.
- Kratownicy na ścianie, momentu, ramki zaznaczenia, wymiarów klikanych na rysunku i Enter bez otwartego pola.
- Poprawiania długości świeżego pręta i Delete poza ramą. Mają osobne testy w `model-rysowanie.test.ts`.
- Innych rysunków z uchwytami: przekroju belki, krzywej słupa, kostki naprężeń i wykresów. Korzystają z tej samej maszyny przez `useCiagniecie` i `Chwytany`, ale nie mają swojego ekranu w teście. Słup, stopa, klocki i punkt na ramie z przemieszczeń mają i chodzą drogami uchwytu. Klocki i przemieszczenia nie należą do dokumentu, więc nie ma w nich drogi z Cofnij w trakcie gestu.
- Suwaków `input type="range"` i stuknięć palcem z `gest/bez-ruchu.ts`. Ruch należy do przeglądarki, a maszyna czeka tylko na koniec.
- Prawdziwej przeglądarki. Test ma atrapę DOM, a zdarzenia, które udaje, są zmierzone.

## Co robi prawdziwa przeglądarka, gdy puścisz przycisk poza programem

Zmierzone w Chromium na Linuksie, Windowsie i macOS 31.12.2026, myszą sterowaną przez system:

| Co się dzieje | Zdarzenia |
| --- | --- |
| Puszczasz nad innym oknem, nasze zostaje na wierzchu | `pointerup`, jak zwykle. Na macOS bywa przed nim `lostpointercapture` bez wciśniętego przycisku. |
| W trakcie na wierzch wychodzi inne okno albo komunikat | Od razu `blur`, przycisk jest nadal wciśnięty. |
| Potem puszczasz nad tym innym oknem | Linux i macOS: `pointerup`. Windows: nic, a dopiero po powrocie `lostpointercapture`, bez przechwycenia sam ruch bez wciśniętego przycisku. |
| Element znika w trakcie | `lostpointercapture` na dokumencie, a ruch i `pointerup` idą do tego, co jest pod spodem. |

Playwright udaje, że okno zawsze ma fokus, więc `blur` w testach przeglądarkowych trzeba wysłać samemu.
