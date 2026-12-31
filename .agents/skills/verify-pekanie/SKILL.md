---
name: verify-pekanie
description: "Sprawdza każdą kolejność zdarzeń przy pękaniu belki na bryle: ciągnięcie i puszczenie obciążenia, zmianę liczby, cofnięcie, otwarcie innej belki, pytanie „gdzie pęknie?”, odejście do innego widoku, późny wynik, film przerwany po 5 s, awarię obliczeń. Sięgnij po to, gdy zmieniasz pekanie.ts, zniszczenie.ts, liczydlo.ts, zniszczenie.worker.ts, pokaz.ts albo gest w projekt.ts, gdy `npm run modele` mówi o pękaniu, albo gdy ktoś widzi „pęka” przy belce, która niesie, lub film z innej belki."
---

# Czy to, co widać na bryle, dotyczy belki, która na niej jest

Wynik próby przychodzi z osobnego wątku, zwykle po ułamku sekundy, a film cienkiej belki liczy się kilka sekund. W tym czasie można belkę zmienić, cofnąć, otworzyć inną albo kliknąć „Zgadnij, gdzie”. Tu komputer przechodzi wszystkie kolejności dla trzech belek: jednej, która niesie, i dwóch, które pękają.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `NiePeknieTylkoNiosaca` | Po policzeniu „choć by nie pękła” stoi tylko przy belce, która niesie. | Student oddaje belkę, która pęknie. |
| `NieZapewniaZaWczesnie` | To samo, gdy program jeszcze liczy. | Przez chwilę widać zapewnienie bez pokrycia. |
| `PekaTylkoPekajaca` | „Belka pęka” i „Gdzie pęknie?” stoją tylko przy belce, która pęka. | Student wzmacnia dobrą belkę i uczy się nieprawdy. |
| `PytaTylkoOPekajaca` | Program pyta „gdzie pęknie?” tylko o belkę, która pęknie. | Pytanie bez dobrej odpowiedzi, które znika samo. |
| `NowaBelkaCala` | Nowo otwarta belka nie leży pęknięta, zanim program ją zbada. | Otwierasz dobrą belkę i widzisz gruzy. |
| `FilmTejBelki` | Kawałki i film pochodzą z belki na ekranie. | Zdanie mówi o jednej belce, a obraz pokazuje inną. |
| `WyborTejBelki` | „Twój wybór” stoi tylko przy belce, przy której ktoś wybierał. | Program przypisuje odpowiedź, której nikt nie dał. |
| `PytanieBezPodpowiedzi` | Obok pytania nie leżą kawałki. | Nie ma czego zgadywać. |
| `PytanieGdyWidacBelke` | Pytanie stoi tylko wtedy, gdy widać całą belkę. | Wykres obok zdradza odpowiedź. |
| `WRuchuCala` | W trakcie ciągnięcia i wpisywania nic nie pęka. | Belka rozpada się pod ręką w połowie ruchu. |
| `PekajacaMaZdanie` | Belka, o której wiadomo, że pęka, dostaje pytanie albo zdanie, także bez filmu. | Ktoś odpowiada i nic się nie dzieje. |
| `WynikTejBelki` | Po policzeniu program zna wynik belki z ekranu albo wie, że jej nie zbada. | Następna zmiana nie pyta i nie pokazuje filmu. |
| `FilmuNieMaNaprawde` | „Filmu nie ma” nie stoi, gdy film właśnie się liczy. | Ktoś przestaje czekać na film, który zaraz będzie. |
| `NieudanaProbaMaZdanie` | Gdy samej próby nie udało się policzyć, program to mówi. | Milczenie wygląda jak „sprawdzone, nie pęka”. |

Naruszenie znane i jeszcze nienaprawione stoi w `model/opis.json` w polu `znane`, a w teście obietnic jako `it.fails`.

Na jednej rzeczy obietnica się kończy: w trakcie ciągnięcia „choć by nie pękła” może dotyczyć położenia sprzed kilku milisekund. Inaczej zdanie migałoby przy każdym ruchu. Po puszczeniu liczy się tylko pomiar belki z ekranu.

## Uruchomienie

- `npm run modele -- pekanie`: poniżej minuty. Potrzebuje Javy, a TLC pobiera samo.
- `npx vitest run aplikacja/web/testy/model-pekanie`: do pół minuty. `model-pekanie.test.ts` przechodzi drogi z modelu na prawdziwym kodzie razem z kodem wątku i po każdym kroku porównuje ekran. `model-pekanie-plyta-i-rygiel.test.ts` i `model-pekanie-zebro-i-podciag.test.ts` robią to samo z elementem otwartym jak belka, na drogach, które razem mają każdy rodzaj kroku. `model-pekanie-obietnice.test.ts` opowiada najważniejsze z nich słowami użytkownika i sprawdza zdania.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Pekanie.tla` i widokiem `model/widok.mjs`. Do rysunku są `Pekanie.cfg` (dokładasz ciężar) i `Pekanie-druga.cfg` (następna belka, gdy poprzednia leży). Pozostałe trzy sprawdzają dowolnie wiele zmian:

| Konfiguracja | Belki | Widoki | Ciągnięcie | Awarie |
| --- | --- | --- | --- | --- |
| `Pekanie-szeroko.cfg` | jedna niesie, dwie pękają | bryła i wykresy | nie | tak |
| `Pekanie-ciagniecie.cfg` | jedna niesie, dwie pękają | bryła | tak | nie |
| `Pekanie-widoki.cfg` | jedna niesie, jedna pęka | bryła, bryła z paskiem, wykresy | tak | tak |

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `pekanie.ts` `poZmianie`, `nowoOtwarta` | Każda zmiana belki zaczyna zapis od nowa. Przechodzi tylko to, czy poprzednia niosła, bo od tego zależy pytanie. |
| `pekanie.ts` `poBadaniu`, `ocen`, `zFilmem` | Odpowiedź wątku można przyjąć dwa razy i nic to nie zmieni. Pierwsza udana próba rozstrzyga, a film dochodzi po pytaniu. Czy film jest, będzie, czy go nie będzie, mówi zawsze ostatnia odpowiedź. |
| `pekanie.ts` `poPytaniu`, `pytajJeszczeRaz` | Odpowiedź rusza film albo czeka na niego. Powrót do pytania zabiera kawałki. |
| `scena/Odtwarzacz.tsx` | „Zgadnij, gdzie” widać dopiero, gdy film stoi na końcu, i tylko gdy nikt nie wybierał. „Jeszcze raz” puszcza ten sam film. |
| `pokaz.ts` | Film ma początek i koniec, a puszczony dochodzi do końca sam. |
| `zniszczenie.ts` `oTej` | Zapisu nie da się odczytać bez podania belki. Dla innej niż jego własna nic nie wiadomo. |
| `zniszczenie.ts` `poZmianieBelki`, `zbadajBelke`, `zmierz` | Zmiana poza gestem zleca próbę, zmiana w geście szybki pomiar. Odpowiedź o innej belce albo w trakcie gestu przepada. |
| `zniszczenie.ts` `odejdzOdPytania` | Odejście od belki w trakcie pytania kończy je, a po powrocie belka leży pęknięta. |
| `liczydlo.ts` | Zbadana belka odpowiada od razu z pamięci. Próba przychodzi raz, film po niej. Awaria nie zostaje w pamięci. |
| `kolejka-watku.ts` | Wątek liczy jedno naraz, a od każdego pytającego czeka tylko najnowsze pytanie. Kto wraca do liczonej belki, dostaje od razu to, co już policzono. Film, na który nikt nie czeka, wątek porzuca po próbie. Po awarii kolejka raz próbuje sama. |
| `wykonawcy.ts`, `pracownik.ts` | Wątek po awarii jest nowy, a wiadomość ze starego przepada. Wątek, który milczy 30 s, liczy się jak awaria. W trakcie filmu wcześniej mija granica 5 s. |
| `zniszczenie.worker.ts` | Najpierw próba, potem film, a film tylko dla belki, która pęka, albo dla pierwszego badania. |
| `kroki.ts` `oknoNa`, `uklad.ts` `otworzPret`, `doProby` | Płyta, żebro i podciąg ze stropu oraz rygiel ramy otwarte jak belka przychodzą po jednej zmianie raz, a ten sam dokument oddaje tę samą belkę. Dlatego dla modelu są zwykłą belką. |
| `scena/pola.ts` `wMiejscu`, `utworzPola` | Obraz czyta wartości próby w punktach, w których je policzono. Płyta na ekranie ma inne punkty niż w próbie. |
| `projekt.ts`, `dokument.ts` `migawka` | Cofnięcie i „Wróć do tamtej” oddają tę samą belkę, a nie jej kopię. |

`npm run modele` pada, gdy któraś z tych funkcji się zmieniła. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, przelicz drogi przez `node .agents/skills/verify-pekanie/model/drogi.mjs` i dopiero wtedy: `npm run modele -- pekanie --potwierdz`.

Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, użyj `/maintain-formal-verification-skill`.

## Gdy coś pada

- **Pada `model-pekanie.test.ts`:** program robi coś innego niż model. Komunikat podaje kroki i oba ekrany. Zmiana była zamierzona, to popraw `Pekanie.tla`. Nie była, to masz błąd w programie.
- **Pada obietnica w `npm run modele`:** narysuj drogę przez `/statechart`, opowiedz ją słowami użytkownika i dopisz do `model-pekanie-obietnice.test.ts`. Tam też pada, to błąd programu. Przechodzi, to model kłamie: znajdź krok, którego program nie robi.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Belki stalowej. Ma własny ekran i nie trafia do próby.
- Próby i „Błędu na budowie”, które korzystają z tego samego wątku. Mogą tylko wydłużyć czekanie.
- Belek, których próba nie rozstrzyga (tarcza, zginanie w bok). Zachowują się jak belka, której nie da się zbadać.
- Pamięci na sześć ostatnich belek. W modelu są najwyżej trzy, więc żadna nie wypada.
- Tego, czy liczby, miejsce pęknięcia i sam obraz są dobre, oraz widoku dla kogoś, kto prosi system o mniej ruchu.
