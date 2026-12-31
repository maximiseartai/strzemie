---
name: verify-rysowanie
description: "Sprawdza każdą kolejność zdarzeń przy rysowaniu ramy, ściany, stropu i belki: wciśnięcie, ruch, puszczenie w innym oknie, Esc, klawisz narzędzia i liczbę w trakcie gestu, zmianę zakładki, zmianę od agenta. Sięgnij po to, gdy zmieniasz gesty.ts, klawisze.ts, wpisy.ts, Uchwyt.tsx, useGesty.ts, PoleWartosci.tsx albo trwaGest w agent/okno.ts, gdy `npm run modele` mówi o rysowaniu, albo gdy ktoś zgłasza rzecz przyklejoną do kursora, coś, czego nie narysował, lub zgubioną liczbę."
---

# Czy rysunek robi tylko to, co robi ręka

Gest to kilka zdarzeń, a między nimi może przyjść każde inne. Tu komputer przechodzi wszystkie kolejności: jedna rzecz w ręku, jedno pole z liczbą, jedna zmiana od agenta.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `NicNieJedzieSamo` | Gdy nie trzymasz przycisku, nic się nie przesuwa. | Rama zmienia kształt od samego ruchu myszy. |
| `PuszczoneKonczyKrok` | Gdy nic nie trzymasz i nic nie wpisujesz, krok cofania jest zamknięty. | Agent mówi, że okno jest zajęte, a jedno cofnięcie może zabrać dwie zmiany. |
| `OdwolanyGestNicNieZostawia` | Gest odwołany Esc albo przerwany przez system nic nie zostawia. | Na konstrukcji stoi siła, której nikt nie chciał. |
| `GestKonczyTymCzymZaczal` | Gest kończy się narzędziem, którym się zaczął. | Zamiast podpór są przeguby i rama liczy się inaczej. |
| `JednoPociagniecieJedenPret` | Jedno pociągnięcie to jeden pręt, także z wpisaną długością. | Dwa pręty tam, gdzie miał być jeden. |
| `WpisanaLiczbaNieGinie` | Wpisana liczba trafia do konstrukcji, dopóki nie odwoła jej Esc. | Człowiek myśli, że wpisał wymiar, a stoi inny. |
| `ZmianaAgentaNieZnika` | Zmiana agenta zostaje, choć ktoś coś trzymał. | Agent melduje, że zrobił, a w dokumencie tego nie ma. |
| `KazdyDokumentMaSwojaTresc` | W otwartym dokumencie jest jego treść. | Jedna belka nadpisuje drugą. |
| `EscZawszeWyprowadza` | Każde Esc coś zdejmuje. | Z narzędzia nie da się wyjść. |

Osiem pierwszych jest dziś złamanych. Które i jak, mówi pole `znane` w `model/opis.json`, a każde odtwarza test „naruszenia, które model znajduje w dzisiejszym programie” w `aplikacja/web/testy/model-rysowanie.test.ts`.

## Uruchomienie

1. `npm run modele -- rysowanie`, około 15 sekund.
2. `npx vitest run aplikacja/web/testy/model-rysowanie.test.ts`. Test montuje prawdziwe rysunki, robi to, co człowiek w drogach z modelu, i po każdym kroku porównuje program z modelem.
3. Po większej zmianie wszystkie drogi, do dwóch minut: `node .agents/skills/verify-rysowanie/model/drogi.ts wszystkie.json`, a potem `DROGI=wszystkie.json` przed poleceniem z punktu 2. Pliku nie zapisuj w repo.

Wynik modelu czytaj przez umiejętność `/statechart` z plikami `model/Rysowanie.tla`, `model/Rysowanie.cfg` i widokiem `model/widok.mjs`.

| Konfiguracja | Co sprawdza |
| --- | --- |
| `Rysowanie.cfg` | Jedną drogę „rysuję ramę” w kolejności człowieka, do wykresu. |
| `Rysowanie-szeroko.cfg` | Wszystkie rysunki i zdarzenia, dzisiejszy program. |
| `Rysowanie-bez-narzedzi.cfg` | Strop, belkę, uchwyt i pole w panelu, gdzie Esc i liczby działają już dziś. |
| `Rysowanie-po-naprawie.cfg` | Te same zdarzenia z siedmioma poprawkami. Wszystko trzyma, a bez którejkolwiek poprawki coś pada. |

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `uklad/gesty.ts`, `powierzchnia/gesty.ts`, `teczka/gesty.ts` | `wReku` żyje poza Reactem. Czyści je puszczenie, `pointercancel` albo następne wciśnięcie, a nie schowanie rysunku ani ruch bez przycisku. |
| te same, `zakoncz`, `maluj`, `przyloz`, `postaw` | Skutek zależy od narzędzia w chwili skutku, a nie w chwili wciśnięcia. |
| `uklad/klawisze.ts`, `powierzchnia/klawisze.ts` | Esc zdejmuje kolejno pręt, zaznaczenie i narzędzie i nie wie o `wReku`. Cyfra otwiera pole także w trakcie ciągnięcia. |
| `teczka/klawisze.ts`, `stal/klawisze.ts`, `useGesty.ts` | Esc najpierw odwołuje gest. |
| `wpisy.ts`, `PoleWpisu` | Enter, wciśnięcie na rysunku i utrata fokusu zatwierdzają liczbę. Esc ją odwołuje. |
| `Uchwyt.tsx`, `useGesty.ts`, `PoleWartosci.tsx` | Ruch i Esc liczą się od treści sprzed chwytu albo otwarcia pola. Dopóki coś jest w ręku, następny chwyt nie działa. |
| `useGesty.ts` | Schowany schemat sam kończy gest. |
| `dane/edycja.ts`, `dane/index.tsx` `klawiszPola` | Pole w panelu otwiera krok przy pierwszej cyfrze, a Esc cofa tylko ten krok. |
| `agent/okno.ts` `trwaGest` | Agent czeka na otwarty krok cofania. Wciśnięty przycisk bez ruchu i otwarte pole rysunku krokiem nie są. |

Każde zdarzenie to jeden niepodzielny krok, bo obsługa biegnie w `flushSync` i nie ma w niej `await`. Agent wchodzi między zdarzenia.

Gdy któraś z funkcji z `model/opis.json` się zmieni, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, puść test i dopiero wtedy: `npm run modele -- rysowanie --potwierdz`.

## Gdy coś pada

- Pada obietnica w modelu, a test zgodności przechodzi: to błąd programu. Opowiedz drogę słowami użytkownika i dopisz test.
- Pada test „po każdym kroku program jest tam, gdzie model”: komunikat podaje drogę i pole. Jeżeli program robi to, co miał, model jest stary. Popraw `Rysowanie.tla`, puść `node .agents/skills/verify-rysowanie/model/drogi.ts` i test jeszcze raz.
- Pada „drogi pochodzą z tego modelu”: zmienił się `Rysowanie.tla`, a `drogi.json` nie. Puść `drogi.ts`.

## Gdy naprawiasz znane naruszenie

Stała `NAPRAWIONE` ma nazwę na każdą poprawkę:

| Nazwa | Poprawka |
| --- | --- |
| `utrataWskaznika` | `lostpointercapture` kończy gest. |
| `schowanyRysunek` | Odmontowany rysunek i uchwyt kończą gest. |
| `escWGescie` | Esc najpierw odwołuje to, co jest w ręku. |
| `narzedzieWGescie` | Zmiana narzędzia odwołuje gest. |
| `liczbaWGescie` | Cyfra w trakcie gestu nie otwiera pola. |
| `agentCzeka` | `trwaGest` widzi też trzymaną rzecz i otwarte pole. |
| `malowanie` | Przerwane przeciąganie podpory cofa podpory. |

Popraw kod, dopisz nazwę do `NAPRAWIONE` w `Rysowanie.cfg` i `Rysowanie-szeroko.cfg`, wygeneruj drogi, odwróć oczekiwanie w teście naruszenia i usuń z `znane` obietnicę, która już trzyma. Inna poprawka niż w tabeli to zmiana modelu: najpierw zdanie w obietnicach, potem model, potem kod.

## Czego model nie obejmuje

- Miejsc na rysunku. Model wie, że pręt stanął, a nie gdzie. Przyciągania pilnują testy `uklad-*.test.ts`.
- Dwóch palców, kamery i obrotu obrazu.
- Kratownicy na ścianie, momentu, ramki zaznaczenia, wymiarów klikanych na rysunku, Enter bez otwartego pola i poprawiania długości świeżego pręta.
- Usuwania rzeczy trzymanej w ręku. Test „poza modelem” pokazuje, że kończy się to błędem.
- Otwierania pręta jak belki i lotu obrazu do niego.
- Prawdziwej przeglądarki. Test ma atrapę DOM, a to, że po puszczeniu w innym oknie nie przychodzi ani `pointerup`, ani `pointercancel`, jest założeniem.
- Trzech miejsc, które uprząż robi za ekran: wyzerowania narzędzia po otwarciu dokumentu, kliknięcia w wybrane narzędzie i Esc w polu panelu.
