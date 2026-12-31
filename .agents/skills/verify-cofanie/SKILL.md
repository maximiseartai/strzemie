---
name: verify-cofanie
description: "Sprawdza każdą kolejność cofania i ponawiania: gest, przerwany gest, nazwę, belkę, słup i rygiel otwarte ze stropu albo ramy, zmiany agenta, powrót z innego dokumentu. Sięgnij po to, gdy zmieniasz kroki.ts, projekt.ts, uklad.ts, teczka.ts, powierzchnia.ts, dokument.ts albo okno agenta, gdy `npm run modele` mówi o cofaniu, albo gdy ktoś zgłasza, że Cofnij zabrało za dużo lub nic nie zrobiło."
---

# Czy Cofnij zabiera dokładnie jedną, ostatnią zmianę

Każda zmiana człowieka albo agenta to jeden krok cofania. Dokument ma jedną historię, a otwarte żebro, rygiel, słup i stopa to okna na ten sam dokument. Testy sprawdzają kolejności, które ktoś wymyślił. Tu komputer przechodzi wszystkie: do czterech zmian w belce, ramie, gotowej ramie z polami, stropie i płycie.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `CofnijZabieraOstatniaZmiane` | Cofnij zabiera jedną, ostatnią skończoną zmianę: na rysunku, w otwartym elemencie, po powrocie z niego i w dymku agenta. | Ktoś cofa pomyłkę i traci godzinę pracy. |
| `CofnijCosRobi` | Cofnij i Ponów świecą wtedy i tylko wtedy, gdy mają co zrobić, a kliknięcie zawsze zmienia dokument. | Ktoś klika, nic się nie dzieje, więc klika dalej i psuje więcej. |
| `NaEkranieToCoZrobiono` | Po każdej zmianie, przerwanym geście, otwarciu i powrocie dokument ma dokładnie to, co w nim zrobiono. | Wraca stara nazwa ramy albo siły niżej są stare. |
| `WidzianyStanWraca` | Do każdego stanu, który ktoś widział, da się wrócić, dopóki po cofnięciu nie zmieni czegoś nowego. Program pamięta co najmniej 200 ostatnich kroków. | Dobra wersja sprzed kwadransa przepada. |
| `WidacCoSieCofnelo` | Gdy krok nie dotyczył otwartego elementu, ekran wraca na rysunek. | Ktoś cofa coś, czego nie widzi, i nie wie, że to zrobił. |
| `PolaJakPrzedZmiana` | Po Cofnij, Ponów i Esc ekran wygląda jak wtedy, łącznie z polami gotowej ramy. | Ktoś cofa rozpiętość i znikają mu wszystkie pola, więc ramę musi zaczynać od nowa. |

## Uruchomienie

- `npm run modele -- cofanie`: kilkanaście sekund. Potrzebuje Javy, a TLC pobiera samo. Każda obietnica ma wersję zepsutą, przy której musi paść, więc zielony wynik znaczy też, że sprawdzenie umie złapać błąd.
- `npx vitest run aplikacja/web/testy/model-cofanie.test.ts aplikacja/web/testy/cofanie-obietnice.test.ts`: pierwszy przechodzi na prawdziwych funkcjach drogi z modelu i po każdym kroku porównuje dokument, historię, otwarty element i jego ekran, przyciski, dymek i pola gotowej ramy. Drugi ma przykłady słowami użytkownika.

Puść oba. Model sam nie zobaczy błędu w kodzie, a test sam nie zna wszystkich kolejności.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Cofanie.tla`, konfiguracją `model/Cofanie.cfg` i widokiem `model/widok.mjs`. Rysuje drogę „otwieram belkę ze stropu, zmieniam ją, wracam i cofam”.

| Konfiguracja | Zakres |
| --- | --- |
| `Cofanie.cfg` | droga do rysunku: jeden element, dwie zmiany |
| `Cofanie-szeroko.cfg` | wszystkie zdarzenia i pięć rodzajów dokumentów, cztery zmiany |
| `Cofanie-wiele-zmian.cfg` | więcej zmian, niż pamięta historia: limit 2 zamiast 200 |

Drogi do testu wybiera `model/drogi.mjs`: każdy rodzaj kroku przy dwóch zmianach ze wszystkimi zdarzeniami i przy trzech w otwartym elemencie. Po zmianie modelu odśwież je: `node .agents/skills/verify-cofanie/model/drogi.mjs`.

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `stan/kroki.ts` | Cała historia: ten sam klucz gestu to dalszy ciąg kroku, koniec gestu bez zmiany nie jest krokiem, Esc oddaje stan sprzed gestu razem z Ponów, nowa zmiana kasuje Ponów. `oknoNa` robi z elementu widok liczony z dokumentu. |
| `stan/projekt.ts`, `stan/uklad.ts` | Zmiana, gest i Cofnij w otwartym elemencie idą do dokumentu przez `okno`. Zamknięcie elementu nie dotyka historii. |
| `stan/teczka.ts`, `stan/powierzchnia.ts` | Historia stropu, ściany i płyty z tego samego modułu. |
| `stan/dokument.ts` | Cofnij i Ponów robią krok w dokumencie, a gdy otwarty element się nie zmienił, zamykają go. `migawka` oddaje dokument razem z historią i otwartym elementem. |
| `stan/magazyn.ts` | Zmiana stanu i powiadomienie o niej to jeden niepodzielny krok. |
| `powloka/historia.ts` | Przycisk i skrót pytają o tę samą historię. Strona z dowolnym przekrojem ma swoją, a w „Mechanice budowli” najpierw cofa się zadanie, potem dokument, o ile go tam widać. |
| `powloka/Naglowek.tsx`, `dane/index.tsx`, `scena/index.tsx` | Esc w polu nazwy, w polu liczby i przy obracaniu siły przerywa gest, a nie cofa krok. |
| `api/dymek-cofania.ts` | Przycisk w dymku znika przy następnej zmianie dokumentu, a wcześniej cofa tak jak ten w nagłówku. |
| `api/zapis.ts` | „Wróć do tamtej” oddaje migawkę. Zapis kopii zmienia nazwę w całej historii. |
| `agent/okno.ts`, `agent/ekran.ts` | Agent czeka na koniec gestu dokumentu, a także na wciśnięty przycisk i otwarte pole, zmienia i cofa tymi samymi funkcjami co człowiek, a drugi element otwiera w miejsce pierwszego. |
| `teczka/elementy.ts`, `teczka/otworz.ts` | Żebro, płyta, słup i stopa: `widok` liczy je ze stropu, `wpisz` zmienia w stropie tylko ten element. |
| `uklad/otwarty-pret.ts`, `edycja/src/rygiel.ts` | Rygiel: to samo dla ramy. Ta sama belka oddaje tę samą ramę. |
| `edycja/src/zaczatki.ts`, `uklad/Narzedzia.tsx` | Dokument pamięta, z jakiego wzoru i wymiarów powstał. Pola widać wtedy, gdy rysunek jest dokładnie tym wzorem, więc nic obok dokumentu nie trzeba pamiętać. |
| `edycja/src/slad.ts` | `teSame` mówi, czy dwa dokumenty to dla człowieka to samo. |

Reguła lintu `repo/jedna-historia` nie wpuści drugiej historii obok. `model/opis.json` trzyma skróty wymienionych funkcji i commit, na którym ktoś ostatnio potwierdził, że model je opisuje. Gdy funkcja się zmieni, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, zapisz kod w commicie i dopiero wtedy: `npm run modele -- cofanie --potwierdz`.

Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, użyj `/maintain-formal-verification-skill`.

## Gdy coś pada

1. `model-cofanie.test.ts` pada: program robi co innego niż model. Komunikat podaje całą drogę do różnicy, na przykład „OtwieraszElement > Zmieniasz > AgentZmienia”.
2. Zapytaj tabelę obietnic, kto ma rację. Nowe zachowanie łamie obietnicę: popraw program. Jest zamierzone: popraw `Cofanie.tla`, odśwież drogi i potwierdź.
3. `npm run modele` mówi, że obietnica pada: narysuj drogę przez `/statechart`, opowiedz ją słowami użytkownika i odtwórz w `cofanie-obietnice.test.ts` na klasie `Ekran` z `ruchy-cofania.ts`. Odtwarza się: to błąd programu. Nie odtwarza się: model kłamie, więc znajdź krok, którego program nie robi.

`szkoda` w modelu mówi, co się stało: `nie to`, `nic`, `przycisk klamie`, `inne na ekranie`, `zginelo`, `nie widac`. Po szkodzie droga się kończy, więc zawsze widać najkrótszą.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Czekania agenta na koniec gestu. Model je zakłada, a pilnuje go `cofanie-obietnice.test.ts`.
- Liczb: czy siły po cofnięciu są dobre. Model wie tylko, czy to ten sam dokument.
- Rodzajów zmian. Zmiana to zawsze nowa wartość w rysunku, w elemencie albo w nazwie.
- Które zmiany widać w którym elemencie, poza dwoma przypadkami: słup przy otwartym żebrze i obciążenie jednego rygla przy otwartym drugim.
- Słupa i stopy otwartych w ramie. To widoki tego samego dokumentu bez okna. Gdy cofnięcie usunie taki słup albo stopę z ramy, element się zamyka, a pilnuje tego `verify-ekran`. Samo otwarcie stopy, której jeszcze nie było, jest zmianą i kasuje Ponów.
- Adresu powrotu: na który ekran wraca zamknięty element.
- Zaznaczenia, otwartej grupy, oglądanego schematu i zdań po doborze. `stan/wybory.ts` i `stan/przy-dokumencie.ts` trzymają je przy stanie dokumentu, więc wracają razem z nim. Pilnują tego `cofanie-na-ekranie-*.test.ts`: na każdym ekranie zmieniają każde pole i klikają każdy przycisk, a po Cofnij i Ponów porównują całą kolumnę. Nowy ekran dopisz do `kolumny-ekranow.ts`.
- Zadań z mechaniki. Stoją na tym samym `kroki.ts`, ale ich kroki są osobne od dokumentu: Cofnij na tym ekranie cofa najpierw zadanie. Kopia zadania i jej kroki liczą się tylko przy belce, z której powstały. Pilnuje tego `cofanie-zadania.test.ts`.
- Dłuższych dróg. Losowe, po 30 kroków, sprawdza `cofanie-w-elemencie.test.ts`.
