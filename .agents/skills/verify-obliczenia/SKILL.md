---
name: verify-obliczenia
description: "Sprawdza każdą kolejność zdarzeń między ekranem a wątkiem, który liczy: szybkie zmiany, odejście ze strony, awarię, brak kodu, limit czasu, otwarcie innego dokumentu. Sięgnij po to, gdy zmieniasz kolejka-watku.ts, liczydlo.ts, znajdz/praca.ts, teczka/sprawdzanie.ts, powierzchnia/wynik.ts, useWarianty.ts, useWidziany.ts albo wykonawca-w-watku.ts, gdy dodajesz nowy Worker, gdy `npm run modele` mówi o obliczeniach, albo gdy ktoś zgłasza złą liczbę lub „liczę” bez końca."
---

# Czy liczba z wątku pasuje do pytania, które stoi obok

Program liczy w dziesięciu miejscach poza wątkiem ekranu. Każde z nich to ten sam pomysł: licz jedno naraz, a z czekających weź najnowsze. Różnią się tym, co robią, gdy coś pójdzie źle. Model ma jedną kolejkę i tabelę `Dzis`, która mówi, co umie każde miejsce.

Są dwie szkody: liczba stoi przy innym pytaniu niż to, z którego powstała, albo wynik nie przychodzi nigdy i ekran zostaje przy „liczę”.

## Obietnice

„Odpowiedź” to liczba dla obecnego pytania albo zdanie, że się nie udało. Liczy się chwila, gdy nic już nie jest w drodze. W trakcie ruchu ręki na ekranie zostaje poprzednia liczba i tak ma być.

| Nazwa w modelu | Co obiecuje program | Szkoda | Dziś |
| --- | --- | --- | --- |
| `LiczbaMaSwojPodpis` | Liczba nie jest podpisana cudzym pytaniem. | Student przepisuje liczbę z innej belki. | trzyma |
| `SuwakMaOdpowiedz` | Kto puścił suwak, ma odpowiedź: „Ile uniesie”, propozycje zmian, ugięcie w czasie, pomyłki, porównanie wyników, stopa. | Zła liczba albo wieczne czekanie. | trzyma |
| `AgentMaOdpowiedz` | Każde polecenie agenta kończy się wynikiem albo powodem. | Agent wisi i nikt nie wie dlaczego. | trzyma |
| `PrzegladMaOdpowiedz` | „Znajdź belkę” kończy przegląd dla obecnych liczb. | „Przeglądam belki” bez końca. | trzyma |
| `PrzegladZJednegoPytania` | Przegląd nie miesza pytań i nie pomija wywróconej porcji. | Najtańsza belka wybrana z niepełnej listy. | trzyma |
| `ObwiedniaMaOdpowiedz` | Pod nazwą obwiedni stoi obwiednia. | Moment mniejszy od prawdziwego. | złamana |
| `ProbaMaOdpowiedz` | Wiadomo, czy belka pęka. | Ekran mówi o poprzedniej belce. | złamana |
| `ProbaPoAwariiLiczyOdNowa` | Awaria nie jest odpowiedzią. | Dobra belka zostaje „nie do zbadania”. | złamana |
| `ZnalezionaBelkaMaOdpowiedz` | Znaleziona belka pasuje do liczb obok. | Belka na 4 m stoi przy pytaniu o 5 m. | złamana |
| `StropMaOdpowiedz` | Po zmianie sprawdzony jest cały strop. | „Wytrzyma” o stropie sprzed zmiany. | złamana |
| `DoborDoTegoStropu` | Dobór dotyczy stropu, dla którego go zamówiono. | Znika zmiana zrobiona w trakcie doboru. | złamana |
| `ZadanieMaOdpowiedz` | Zadanie ma belki albo zdanie, że się nie udało. | „Szukam belki” bez końca. | złamana |
| `ScianaMaOdpowiedz` | Wynik ściany i płyty jest z obecnego kształtu. | Siła z grubszej ściany przy cieńszej. | złamana |
| `ScianaZTegoDokumentu` | Nowo otwarta ściana nie pokazuje wyniku poprzedniej. | Cudza liczba przez chwilę liczenia. | złamana |
| `SzczytPodSwojaSiatka` | Liczba stoi przy siatce, z której jest. | Wniosek o siatkach odwraca się. | złamana |
| `SzczytMaOdpowiedz` | Przy każdej siatce jest liczba albo powód. | „liczę” bez końca, także bez żadnej awarii. | złamana |

Drogi do złamanych opisuje `znane` w `model/opis.json`, a odtwarza je `aplikacja/web/testy/obliczenia-znaleziska.test.ts` na prawdziwym kodzie.

## Uruchomienie

`npm run modele -- obliczenia` trwa około 25 sekund. Każda obietnica ma wersję zepsutą, przy której musi paść.

Zgodność modelu z programem sprawdzają testy:

```sh
npx vitest run aplikacja/web/testy/model-kolejki.test.ts aplikacja/web/testy/model-kolejek-w-programie.test.ts aplikacja/web/testy/model-obwiedni.test.ts aplikacja/web/testy/model-powierzchni.test.ts aplikacja/web/testy/model-szukania-belki.test.ts aplikacja/web/testy/model-stropu.test.ts
```

TLC zapisuje wszystkie drogi małego świata w `model/drogi.json`, a testy przechodzą nimi prawdziwe haki Reacta i po każdym kroku porównują ekran i to, co czeka w wątku. W ręku testu jest tylko wątek. Po zmianie `Obliczenia.tla` albo `Obliczenia-drogi.cfg` ułóż drogi od nowa: `node .agents/skills/verify-obliczenia/drogi.mjs`.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Obliczenia.tla`, konfiguracją `model/Obliczenia.cfg` i widokiem `model/widok.mjs`. Rysuje drogę „ciągnę suwak i patrzę na liczbę”.

## Czy Twoja zmiana tego dotyczy

| Miejsce w `Dzis` | Kod | Na czym opiera się model |
| --- | --- | --- |
| `wspolna` | `stan/kolejka-watku.ts`, a przez nią `uniesie/usePraca.ts`, `roznica/useLicz.ts`, `stopa/dobor.ts` | Jedno zlecenie w wątku, po jednym czekającym od każdego pytającego. Awaria oddaje `null` i zwalnia wątek. Odejście ze strony odbiera wynik, ale wątek liczy do końca. |
| `obwiednia` | `uklad/obwiednia-w-tle.ts`, `uklad/useWidziany.ts` | Druga kolejka przed wspólną. Wynik idzie do pamięci ramy, także `null` po awarii, a wtedy `widziany` oddaje wszystkie obciążenia naraz. |
| `proby` | `stan/liczydlo.ts`, `stan/zniszczenie.worker.ts` | Dwie odpowiedzi na pytanie: próba i ruch. Limit czasu biegnie dopiero od próby. `onerror` nie wymienia wątku i zapamiętuje awarię. |
| `przeglad` | `znajdz/praca.ts` `zamow` | Kilka wątków bierze kolejne porcje jednego pytania. Następne pytanie rusza, gdy wróci ostatnia porcja. |
| `wybor` | `znajdz/praca.ts` `useUstalone`, `ustalajKolejne` | Oceny są w pamięci, ale bierze się je dopiero w swojej kolejności. Nieudane sprawdzenie przepada bez słowa, tak samo wybór po nieudanym przeglądzie. |
| `strop` | `teczka/sprawdzanie.ts`, `teczka/pracownik.ts` | Nie ma kolejki: `nastepny` pyta stan, co jest nieaktualne. Dobór idzie do tego samego wątku obok sprawdzania i nie ma numeru. Zdanie nad listą zostaje, aż ocena będzie pełna. |
| `zadania` | `zadania/useWarianty.ts`, `zadania/pracownik.ts` | Zlecenia idą od razu, a wątek sam porzuca starsze. Wyjątek w asynchronicznej obsłudze nie wywołuje `error` na wątku. |
| `powierzchnia` | `powierzchnia/wynik.ts` `kolejka`, `useLiczenie` | Długie zlecenie jest przerywane, krótkie dobiega do końca. Nowy dokument gasi wynik, ale nie odwołuje liczenia. |
| `szczyt` | `powierzchnia/wynik.ts` `useSzczyt`, `Szczyt.tsx` | Osobny wątek na pytanie, trzy zlecenia naraz, wynik według kolejności nadejścia. |
| `serwer` | `serwer/src/agent/wykonawca-w-watku.ts`, `watek.ts` | Wiele poleceń naraz, każde z numerem. Awaria i limit czasu odrzucają wszystkie i wymieniają wątek. |

`model/opis.json` trzyma skróty tych funkcji. Gdy któraś się zmieni, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, puść testy zgodności i dopiero wtedy: `npm run modele -- obliczenia --potwierdz`.

## Gdy obietnica pada

1. Odczytaj drogę przez `/statechart` i opowiedz ją słowami użytkownika.
2. Puść testy zgodności. Pokazują pierwszy krok, w którym program robi co innego niż model.
3. Testy przechodzą, a obietnica pada: to błąd programu. Popraw program, nie obietnicę.
4. Testy padają: model nie opisuje programu. Popraw model i ułóż drogi od nowa.

## Gdy naprawiasz znane naruszenie

`PoNaprawie` w modelu mówi, co wystarczy umieć, żeby obietnica trzymała. Napraw program, przenieś wiersz miejsca z `PoNaprawie` do `Dzis`, usuń obietnicę ze `znane`, zmień jej test w `obliczenia-znaleziska.test.ts` na zwykły i ułóż drogi od nowa.

Dwie pułapki:

- Strop nie może po awarii zapytać o ten sam element bez końca. Musi zapamiętać, że się nie udał, aż coś się zmieni.
- Wymieniony wątek trzeba zatrzymać przez `terminate`, bo inaczej odda jeszcze zlecenia, które już miał.

Najkrótszą drogą jest wspólna kolejka. `obwiednia`, `wybor`, `strop` i dobór stropu mogą przejść na `kolejkaWatku` bez zmian w niej. `proby`, `zadania`, `powierzchnia` i `szczyt` potrzebują dwóch dodatków: odpowiedzi w kawałkach i przerwania po czasie albo na życzenie. `przeglad` dzieli pracę na kilka wątków, a `serwer` prowadzi rozmowę z oknem w trakcie polecenia, więc zostają osobno.

## Czego model nie obejmuje

- Obliczenia, które nigdy się nie kończy. Limit czasu mają tylko `proby` po pierwszej odpowiedzi i `serwer`. Wszędzie indziej model zakłada, że wątek kiedyś odda wynik.
- Sensu liczb. Model wie, z którego pytania jest liczba, a nie, czy jest dobra.
- Kratownicy podpowiadanej ścianie. Ma tę samą funkcję `kolejka`, więc po awarii zostaje przy „Szukam kratownicy”.
- Braku pamięci, który zamyka całą stronę, i odpowiedzi, której przeglądarka nie umie skopiować.
- Zgodności `serwer` krok w krok. Podział odpowiedzi, limit czasu i zamknięcie sprawdza `aplikacja/serwer/testy/wykonawca-w-watku.test.ts` na prawdziwym wątku, a awarię w środku tylko model.
- Więcej niż czterech zmian, trzech pytań i dwóch awarii.
