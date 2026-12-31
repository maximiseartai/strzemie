---
name: verify-cofanie
description: "Sprawdza każdą kolejność cofania i ponawiania: gest, przerwany gest, nazwę, belkę, słup i rygiel otwarte ze stropu albo ramy, zmiany agenta, powrót z innego dokumentu. Sięgnij po to, gdy zmieniasz projekt.ts, uklad.ts, teczka.ts, powierzchnia.ts, w-elemencie.ts, dokument.ts albo agent/okno.ts, gdy `npm run modele` mówi o cofaniu, albo gdy ktoś zgłasza, że Cofnij zabrało za dużo lub nic nie zrobiło."
---

# Czy Cofnij zabiera dokładnie jedną, ostatnią zmianę

Każda zmiana człowieka albo agenta to jeden krok cofania. Łatwo to złamać, bo belka otwarta ze stropu ma własną historię, a pod nią stoi historia stropu i obie muszą mówić to samo. Tu komputer przechodzi wszystkie kolejności: do trzech zmian w belce, ramie, stropie i płycie.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `CofnijZabieraOstatniaZmiane` | Cofnij zabiera jedną, ostatnią skończoną zmianę, na rysunku i w otwartym elemencie. | Ktoś cofa pomyłkę i traci godzinę pracy. |
| `CofnijCosRobi` | Cofnij i Ponów świecą wtedy i tylko wtedy, gdy mają co zrobić. | Ktoś klika, nic się nie dzieje, więc klika dalej i psuje więcej. |
| `NaEkranieToCoZrobiono` | Po zmianie, otwarciu i powrocie dokument ma dokładnie to, co w nim zrobiono. | Zmiana z otwartej belki nie trafia do stropu, a siły niżej są stare. |
| `WidzianyStanWraca` | Do każdego stanu, który ktoś widział, da się wrócić, dopóki po cofnięciu nie zmieni czegoś nowego. | Dobra wersja sprzed kwadransa przepada. |
| `NazwaCofaSiePrzyElemencie` | Nazwa zmieniona przy otwartym elemencie cofa się jak każda zmiana. | Esc w polu nazwy kasuje wymiar belki. |
| `NazwaRamyZostaje` | Nowa nazwa ramy zostaje po następnej zmianie w ryglu. | Na liście stoi stara nazwa, a kopia nazywa się jak oryginał. |
| `PrzerwanyGestZostawiaPonow` | Gest albo wpis porzucony klawiszem Esc nie zostawia śladu. | Ponów milczy albo wpisuje liczbę, z której ktoś zrezygnował. |
| `RuchTamIZPowrotemToNieKrok` | Gest zakończony tam, gdzie się zaczął, nie jest krokiem. | Cofnij świeci i nic nie zmienia. |
| `DymekAgentaCofa` | Cofnij w dymku agenta zabiera jego zmianę, dopóki dymek je pokazuje. | Zmiana agenta zostaje, choć ktoś ją odrzucił. |
| `DrugiElementMaSwojKrok` | Praca w dwóch elementach to dwa kroki, także gdy drugi otworzył agent. | Jedno Cofnij zabiera pracę w obu. |
| `InnyDokumentNieZmieniaCofania` | Po powrocie z innego dokumentu przyciski działają jak przed wyjściem. | Cofnij gaśnie albo sięga dalej niż przedtem. |
| `PonowieniePoAgencie` | Co człowiek przed chwilą cofnął w elemencie, to może ponowić. | Cofnięta na próbę zmiana nie wraca. |
| `DlugaPracaWElemencieSieDzieli` | Zmiana agenta nie zabiera cofania po długiej pracy w elemencie. | Po 200 zmianach jedno Cofnij zabiera wszystkie. |
| `PowrotNieSklejaZmian` | Po powrocie z elementu Cofnij zabiera jedną zmianę. | Cofając ostatnią poprawkę belki, ktoś traci całą pracę w niej. |
| `PowrotZostawiaPonow` | Co cofnięto w elemencie, da się ponowić po powrocie. | Zmiana cofnięta na chwilę przepada. |

Cztery pierwsze trzymają. Pozostałe łamie dzisiejszy program: `znane` w `model/opis.json` mówi jak, a `aplikacja/web/testy/model-cofanie-znane.test.ts` odtwarza każde naruszenie. Dwa ostatnie to decyzja z `docs/INTERFEJS.md` („po powrocie to jeden krok cofania”), więc zmienia je właściciel produktu, a nie poprawka.

## Uruchomienie

- `npm run modele -- cofanie`: około minuty. Potrzebuje Javy, a TLC pobiera samo. Każda obietnica ma wersję zepsutą, przy której musi paść.
- `npx vitest run aplikacja/web/testy/model-cofanie.test.ts`: przechodzi na prawdziwych funkcjach ponad 400 dróg z modelu i po każdym kroku porównuje dokument, historię cofania i ponawiania, przyciski i dymek. Drogi wybiera `model/drogi.mjs`: każdy rodzaj kroku przy dwóch zmianach ze wszystkimi zdarzeniami i przy trzech zmianach w otwartym elemencie.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Cofanie.tla`, konfiguracją `model/Cofanie.cfg` i widokiem `model/widok.mjs`. Rysuje jedną drogę: „otwieram belkę ze stropu, zmieniam ją, wracam i cofam”.

| Konfiguracja | Co sprawdza |
| --- | --- |
| `Cofanie.cfg` | droga do rysunku |
| `Cofanie-rama.cfg`, `Cofanie-strop.cfg` | wszystkie zdarzenia, trzy zmiany |
| `Cofanie-wiele-zmian.cfg` | więcej zmian, niż pamięta historia: limit 2 zamiast 200 |
| `Cofanie-po-poprawkach.cfg`, `Cofanie-wiele-zmian-po-poprawce.cfg` | ten sam program z włączonymi `POPRAWKI`: wtedy trzymają wszystkie obietnice |

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `zmienProjekt`, `zmienUklad`, `zmienTeczke`, `zmienPowierzchnie` | Ten sam klucz gestu to dalszy ciąg kroku. Każda zmiana kasuje Ponów. |
| `odwolajGest*`, `migawka` w `schemat/useGesty.ts`, `obroc` w `scena/index.tsx` | Esc w belce przywraca historię sprzed ruchu, a w pozostałych dokumentach tylko zdejmuje krok. |
| `klawiszPola` w `dane/index.tsx`, `PoleNazwy` w `Naglowek.tsx` | Esc w polu to zwykłe Cofnij tego, co jest na ekranie. |
| `przyjmij` w `teczka/elementy.ts`, `teczka/otworz.ts` i `uklad/otwarty-pret.ts` | Zmiana elementu od razu wchodzi do dokumentu pod kluczem `belka`. Strop bierze nazwę z teraz, a rama całą resztę sprzed otwarcia rygla. |
| `zakonczPraceWBelce`, `zakonczPraceWElemencie` | Powrót zostawia jeden krok, a gdy nic się nie zmieniło, żadnego. |
| `zmienPodElementem`, `rozdzielKroki` | Zmiana agenta rozdziela pracę na kroki, zamyka element, zmienia dokument i otwiera go na nowo, w jednym ciągu. |
| `moznaPodElementem`, `krokPodElementem`, `usePraca` | Człowiek w elemencie cofa do jego otwarcia, a agent dalej. |
| `migawka` w `stan/dokument.ts`, `powrot` w `zapis.ts` | „Wróć do tamtej” oddaje cztery dokumenty, ale nie `usePraca`. |
| `powiedzOZmianie` w `okno.ts` | Przycisk w dymku znika przy każdej następnej zmianie, a klika jak człowiek w elemencie. |

`model/opis.json` trzyma skróty tych funkcji i commit, na którym ktoś ostatnio potwierdził, że model je opisuje. Gdy funkcja się zmieni, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, i dopiero wtedy: `npm run modele -- cofanie --potwierdz`.

## Gdy coś pada

1. `model-cofanie.test.ts` pada, a `npm run modele` tylko każe przeczytać zmianę: program robi już coś innego niż model. Komunikat testu podaje całą drogę do różnicy.
2. Zapytaj, kto ma rację według tabeli obietnic. Nowe zachowanie łamie obietnicę: popraw program. Jest zamierzone: popraw `Cofanie.tla`, odśwież drogi poleceniem `node .agents/skills/verify-cofanie/model/drogi.mjs` i potwierdź.
3. `npm run modele` mówi, że obietnica pada: narysuj drogę przez `/statechart` i odtwórz ją na klasie `Ekran` z `aplikacja/web/testy/ruchy-cofania.ts`. Odtwarza się: to błąd programu. Nie odtwarza się: model kłamie.
4. `model-cofanie-znane.test.ts` pada: ktoś naprawił znane naruszenie. Zamień test na zwykły z wartością `powinno`, dopisz nazwę poprawki do `POPRAWKI` w pozostałych konfiguracjach i w `drogi.mjs`, skasuj wpis w `znane`, odśwież drogi.

`szkoda` w modelu ma dwa pola: `co` się stało i `kiedy`. Naruszenie z `kiedy` równym `zwykle` jest nowe. Każda inna wartość wskazuje znane, opisane w `znane`, dzięki czemu znane nie zasłania nowego.

## Czego model nie obejmuje

- Liczb: czy siły po cofnięciu są dobre. Model wie tylko, czy dokument jest tym samym dokumentem.
- Dymku „Cofnij” po podpowiedzi zbrojenia (`prety/zastosuj.ts`). Po powrocie z elementu też nic nie robi, co odtwarza ostatni test znanych naruszeń.
- Zapisu kopii pod nową nazwą (`podmien` w `zapis.ts`). Przy otwartym ryglu gubi nazwę tak samo jak `NazwaRamyZostaje`.
- Ctrl+Z naciśniętego dwa razy w połowie jednego ciągnięcia.
- Słupa i stopy otwartych w ramie. Nie mają własnej historii, więc cofają się jak rysunek, ale samo otwarcie stopy, której jeszcze nie było, jest zmianą i kasuje Ponów.
- Pierwszego dotknięcia rygla, które zapisuje w ramie jego przykładowe zbrojenie.
- Historii na stronach z dowolnym przekrojem i z przemieszczeniami. Są osobne.
- Dłuższych dróg. Losowe, do 24 kroków, sprawdza `cofanie-w-elemencie.test.ts`.
