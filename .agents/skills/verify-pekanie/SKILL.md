---
name: verify-pekanie
description: "Sprawdza każdą kolejność zdarzeń przy pękaniu belki na bryle: ciągnięcie i puszczenie obciążenia, zmianę liczby, cofnięcie, otwarcie innej belki, pytanie „gdzie pęknie?”, odejście do innego widoku, późny wynik, film przerwany po 5 s, awarię obliczeń. Sięgnij po to, gdy zmieniasz zniszczenie.ts, liczydlo.ts, zniszczenie.worker.ts, pokaz.ts albo gest w projekt.ts, gdy `npm run modele` mówi o pękaniu, albo gdy ktoś widzi „pęka” przy belce, która niesie, lub film z innej belki."
---

# Czy to, co widać na bryle, dotyczy belki, która na niej jest

Wynik próby przychodzi z osobnego wątku, zwykle po 0,2 s, a przy cienkiej belce po kilku sekundach. W tym czasie można belkę zmienić, cofnąć, otworzyć inną albo kliknąć „Zgadnij, gdzie”. Tu komputer przechodzi wszystkie kolejności dla trzech belek: jednej, która niesie, i dwóch, które pękają.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `NiePeknieTylkoNiosaca` | Po policzeniu „choć by nie pękła” stoi tylko przy belce, która niesie. | Student oddaje belkę, która pęknie. |
| `NieZapewniaZaWczesnie` | To samo także wtedy, gdy program jeszcze liczy. | Przez chwilę widać zapewnienie bez pokrycia. |
| `PekaTylkoPekajaca` | Po policzeniu „Belka pęka” i pytanie stoją tylko przy belce, która pęka. | Student wzmacnia dobrą belkę i uczy się nieprawdy. |
| `PytaTylkoOPekajaca` | Program pyta „gdzie pęknie?” tylko o belkę, która pęknie. | Pytanie bez dobrej odpowiedzi, które znika samo. |
| `FilmTejBelki` | Po policzeniu kawałki i film pochodzą z belki na ekranie. | Zdanie mówi o jednej belce, a obraz pokazuje inną. |
| `NowaBelkaCala` | Nowo otwarta belka nie leży pęknięta, zanim program ją zbada. | Otwierasz dobrą belkę i widzisz gruzy. |
| `WyborTejBelki` | „Twój wybór” stoi tylko przy belce, przy której ktoś wybierał. | Program przypisuje odpowiedź, której nikt nie dał. |
| `PytanieBezPodpowiedzi` | Obok pytania nie leżą kawałki. | Nie ma czego zgadywać. |
| `PytanieGdyWidacBelke` | Pytanie stoi tylko wtedy, gdy widać całą belkę. | Wykres obok zdradza odpowiedź. |
| `WRuchuCala` | W trakcie ciągnięcia i wpisywania nic nie pęka. | Belka rozpada się pod ręką w połowie ruchu. |
| `PekajacaMaZdanie` | Belka, o której wiadomo, że pęka, dostaje pytanie albo zdanie. | Ktoś odpowiada i nic się nie dzieje. |
| `WynikTejBelki` | Po policzeniu program zna wynik belki z ekranu. | Następna zmiana nie pyta i nie pokazuje filmu. |

Dziś łamie się dziewięć z nich. Opis każdej drogi stoi w `model/opis.json` w polu `znane`, a odtwarza ją `aplikacja/web/testy/model-pekanie-znaleziska.test.ts`.

Jedna rzecz wygląda na złamaną obietnicę, a jest zamierzona: belka, która już leży pęknięta, po zmianie leży dalej, aż przyjdzie wynik. Inaczej przy każdej poprawce wstawałaby i padała. Model tego nie zgłasza, dopóki to ta sama belka po zmianie, a nie inna otwarta.

## Uruchomienie

- `npm run modele -- pekanie`: około minuty. Potrzebuje Javy, a TLC pobiera samo.
- `npx vitest run aplikacja/web/testy/model-pekanie`: kilka sekund. Przechodzi drogi z modelu na prawdziwym kodzie razem z kodem wątku i po każdym kroku porównuje ekran.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Pekanie.tla` i widokiem `model/widok.mjs`. Do rysunku są `Pekanie.cfg` (dokładasz ciężar) i `Pekanie-druga.cfg` (następna belka, gdy poprzednia leży).

| Konfiguracja | Zakres |
| --- | --- |
| `Pekanie.cfg` | jedna belka niesie, jedna pęka, ciągnięcie, dwie zmiany |
| `Pekanie-druga.cfg` | dwie pękające, jedna zmiana, awarie |
| `Pekanie-awarie.cfg` | dwie belki, wszystkie widoki, ciągnięcie, awarie, dowolnie wiele zmian |
| `Pekanie-widoki.cfg` | trzy belki, wszystkie widoki, awarie, bez ciągnięcia, dowolnie wiele zmian |
| `Pekanie-szeroko.cfg` | trzy belki, ciągnięcie, dowolnie wiele zmian |
| `Pekanie-naprawione.cfg` | trzy belki po naprawie wszystkich znalezisk: obietnice trzymają naraz, a brak każdej naprawy łamie swoją |

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `zniszczenie.ts` `ustal` i `useProjekt.subscribe` pod nią | Każda zmiana poza gestem zleca próbę. Pierwsza odpowiedź rozstrzyga, czy belka niesie, druga przynosi film. Odpowiedź o innej belce albo w trakcie gestu przepada. |
| `zniszczenie.ts` `useWidok.subscribe` | Odejście od belki w trakcie pytania kończy je i zamawia film bez ruchu. Ten kawałek nie ma nazwy, więc skróty go nie pilnują. Pilnuje go test dróg. |
| `zniszczenie.ts` `przyjmijRuch`, `przywrocCala`, `zapytaj` | Co dokładnie znika i co zostaje: `pokaz`, `wybor`, `pekniecie`, `pytanie`, `czekaNaRuch`. |
| `zniszczenie.ts` `zgadnij`, `Odtwarzacz` | „Zgadnij, gdzie” widać, gdy film stoi na końcu i nikt nie wybierał. |
| `zniszczenie.ts` `grupaZaslania` | Zawsze oddaje fałsz, więc `pytanieCzeka` nigdy nie jest prawdą i w modelu go nie ma. Zmienisz to, dopisz je. |
| `liczydlo.ts` | Wątek liczy jedno naraz. Od każdego pytającego czeka tylko najnowsze zlecenie, więc `pokazPekniecie` może wyprzeć zlecenie z `ustal`. Zbadana belka odpowiada od razu z pamięci. |
| `zniszczenie.worker.ts` | Najpierw próba, potem film, a film tylko dla belki, która pęka, albo dla pierwszego badania. |
| `projekt.ts`, `dokument.ts` `migawka` | Cofnięcie i „Wróć do tamtej” oddają tę samą belkę, a nie jej kopię. |

`npm run modele` pada, gdy któraś z tych funkcji się zmieniła. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, przelicz drogi przez `node .agents/skills/verify-pekanie/model/drogi.mjs` i dopiero wtedy: `npm run modele -- pekanie --potwierdz`.

## Gdy coś pada

- **Pada `model-pekanie.test.ts`:** program robi coś innego niż model. Komunikat podaje kroki i oba ekrany. Zmiana była zamierzona, to popraw `Pekanie.tla`. Nie była, to masz błąd w programie.
- **Pada obietnica w `npm run modele`:** narysuj drogę przez `/statechart`, opowiedz ją słowami użytkownika i dopisz do testu znalezisk. Odtwarza się, to błąd programu. Nie odtwarza się, to model kłamie: znajdź krok, którego program nie robi.
- **Pada znalezisko, bo program jest naprawiony:** dopisz naprawę do `Naprawy` we wszystkich konfiguracjach, usuń wpis z `znane`, przelicz drogi i zamień test znaleziska na obietnicę. Gdy `Naprawy` są wszędzie pełne, usuń przełącznik z modelu.

Naprawy, które razem wystarczają:

| Nazwa w `Naprawy` | Co zmienić w programie |
| --- | --- |
| `wynikPoZmianie` | Zmiana belki zeruje `mnoznik`, dopóki nie przyjdzie nowy wynik. |
| `otwarcie` | Otwarcie innej belki zawsze przywraca całą. |
| `kawalkiPo5s` | Film przerwany po 5 s zabiera też kawałki poprzedniej belki. |
| `wyborPoZmianie` | Zmiana belki zeruje `wybor`. |
| `zgadnij` | „Zgadnij, gdzie” działa tylko dla filmu belki z ekranu. |
| `staryOdbior` | Nowe `ustal` unieważnia odbiór z poprzedniego. |
| `awariaRuchu` | Awaria po udanej próbie znaczy „nie ma filmu”, a nie „nie ma próby”. |

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Pręta ramy i płyty ze stropu otwartych jak belka oraz pytania, które zostało, gdy ktoś otworzył ramę albo strop.
- Próby i „Błędu na budowie”, które korzystają z tego samego wątku. Mogą tylko wydłużyć czekanie.
- Wątku, którego kod się nie wczytał. Model zna awarię jednego obliczenia, po której wątek liczy dalej.
- Belek, których próba nie obejmuje (tarcza, zginanie w bok). Zachowują się jak belka bez wyniku.
- Pamięci na sześć ostatnich belek. W modelu są najwyżej trzy, więc żadna nie wypada.
- Tego, czy liczby, miejsce pęknięcia i sam obraz są dobre, oraz widoku dla kogoś, kto prosi system o mniej ruchu.
