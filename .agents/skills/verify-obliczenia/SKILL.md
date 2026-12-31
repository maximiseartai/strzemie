---
name: verify-obliczenia
description: "Sprawdza każdą kolejność zdarzeń między ekranem a wątkiem, który liczy: szybkie zmiany, odejście ze strony, awarię, brak kodu, limit czasu, otwarcie innego dokumentu. Sięgnij po to, gdy zmieniasz kolejka-watku.ts, wykonawcy.ts, pracownik.ts, liczydlo.ts, znajdz/praca.ts, teczka/sprawdzanie.ts, powierzchnia/wynik.ts, useWarianty.ts, useWidziany.ts, uklad/poprawki.ts albo wykonawca-w-watku.ts, gdy dodajesz coś, co liczy się w tle, gdy `npm run modele` mówi o obliczeniach, albo gdy ktoś zgłasza złą liczbę lub „liczę” bez końca."
---

# Czy liczba z wątku pasuje do pytania, które stoi obok

Wszystko, co na ekranie trwa dłużej niż klatkę, liczy się w wątku i wraca przez jedną kolejkę: `stan/kolejka-watku.ts`. Kolejka liczy jedno naraz, z czekających zostawia najnowsze, po awarii sama próbuje jeszcze raz na nowym wątku, a dopiero po drugiej mówi, że się nie udało. Wątek, który przez 30 s nie daje znaku życia, traktuje tak samo jak wywrócony. Miejsca w programie różnią się tylko zasadami, które jej podają. Model ma tę kolejkę i tabelę `Zasady`.

Są dwie szkody: liczba stoi przy innym pytaniu niż to, z którego powstała, albo wynik nie przychodzi nigdy i ekran zostaje przy „liczę”.

## Obietnice

„Odpowiedź” to liczba dla obecnego pytania albo zdanie, że się nie udało. W trakcie ruchu ręki na ekranie zostaje poprzednia liczba i tak ma być.

| Nazwa w modelu | Co obiecuje program | Szkoda, gdy złamie |
| --- | --- | --- |
| `LiczenieMaKoniec` | Każde liczenie kiedyś się kończy: liczbą albo zdaniem. | Wieczne „liczę”, z którego wychodzi się tylko przez zamknięcie programu. |
| `SuwakMaOdpowiedz` | Gdy nic już się nie liczy, każdy, kto pytał, ma odpowiedź na swoje ostatnie pytanie. | Wieczne „liczę” albo liczba z innej belki, na przykład mniejszy moment pod nazwą obwiedni. |
| `LiczbaMaSwojPodpis` | Liczba nie jest podpisana pytaniem, z którego nie powstała. | Student przepisuje cudzą liczbę. Dobór prętów cofa zmianę zrobioną po nim. |
| `ZdanieOPorazceDotyczyObecnego` | „Nie udało się” stoi tylko przy pytaniu, którego dotyczy. | Dobra belka wygląda na zepsutą. |
| `NajpierwDrugaProba` | Program mówi o porażce dopiero po własnej drugiej próbie. | Jedna chwilowa awaria przerywa pracę. |
| `GotowaLiczbaNieZnika` | Policzonej liczby nie zabiera późniejsza awaria tego samego pytania. | Znika coś, co już było na ekranie. |
| `PrzegladZJednegoPytania` | Przegląd belek jest cały i z jednego pytania. | Najtańsza belka wybrana z niepełnej listy. |
| `NowyDokumentBezStarejLiczby` | Nowo otwarta ściana nie pokazuje wyniku poprzedniej. | Cudza liczba przez cały czas liczenia. |
| `AgentMaOdpowiedz` | Każde polecenie agenta kończy się wynikiem albo powodem. | Agent wisi i nikt nie wie dlaczego. |

## Uruchomienie

`npm run modele -- obliczenia` trwa około 15 sekund. Każda obietnica ma wersję zepsutą, przy której musi paść.

Zgodność modelu z programem sprawdza `npx vitest run aplikacja/web/testy/model- aplikacja/web/testy/kolejka-watku.test.ts aplikacja/web/testy/po-awarii.test.ts aplikacja/serwer/testy/wykonawca-w-watku.test.ts`.

- `model-*.test.ts` przechodzą drogami z `model/drogi.json` prawdziwe haki Reacta i po każdym kroku porównują ekran i to, co liczy wątek. W ręku testu jest tylko wątek.
- `kolejka-watku.test.ts` losuje kolejność dla kilku pytających naraz, z awariami i odejściami.
- `po-awarii.test.ts` czyta zdania, które widzi człowiek.

Po zmianie `Obliczenia.tla` albo `Obliczenia-drogi.cfg` ułóż drogi od nowa: `node .agents/skills/verify-obliczenia/drogi.mjs`.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Obliczenia.tla`, konfiguracją `model/Obliczenia.cfg` i widokiem `model/widok.mjs`. Rysuje drogę „ciągnę suwak i patrzę na liczbę”.

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `stan/kolejka-watku.ts` | Jedno pytanie w wątku i po jednym czekającym od każdego pytającego. Kto pyta o to samo, dołącza. Awaria: druga próba, potem `nieudane`, a gdy wszyscy zapytali już o coś innego, cisza. Hak gasi zdanie o porażce przy każdej zmianie pytania, a o liczbę, która już stoi, nie pyta. |
| `stan/wykonawcy.ts` | Po awarii wątek jest zatrzymany, więc nie odda niczego więcej. Granica `NAJDLUZSZA_CISZA_MS` liczy się od ostatniej wiadomości z wątku, nie od początku pytania, a w puli osobno dla każdego wątku. Pula oddaje całość dopiero po ostatniej porcji, a awaria jednej porcji zatrzymuje wszystkie wątki. |
| `stan/pracownik.ts` | Między kawałkami wątek sprawdza prośbę o przerwę. Błąd w trakcie liczenia na raty wraca jako wiadomość `blad`, bo przeglądarka sama go nie zgłosi. `liczyDalej` tylko przesuwa granicę ciszy i nie dochodzi do kolejki. |
| `stan/liczydlo.ts` | Miejsce `proby`: próba, a po niej ruch, na który czeka się najwyżej 5 s. Pamięć ma tylko udane wyniki. |
| `zadania/useWarianty.ts`, `zadania/licz.ts` | Miejsce `zadania`: postęp w kawałkach, a między nimi wątek może przerwać. `postep: null` znaczy, że tego zlecenia nie udało się policzyć. Zdania na ekranach zadań sprawdza `verify-zadania`. |
| `powierzchnia/wynik.ts`, `powierzchnia/pracownik.ts` | Miejsca `sciana` i `szczyt`: obraz przychodzi najpierw zgrubny, a szczyt po jednej siatce. Długie liczenie zatrzymuje się od razu, a nowy dokument odwołuje stare. |
| `znajdz/praca.ts` | Miejsca `przeglad` (pula) i `wybor`: ocena belki zostaje w pamięci, także gdy nikt już na nią nie czekał. |
| `uklad/useWidziany.ts`, `uklad/wynik.ts` | Miejsce `obwiednia`: wynik zostaje przy ramie. Liczenie i porażka to osobne stany bez żadnych liczb. |
| `uklad/poprawki.ts` | Miejsce `rama`: rama po zarysowaniu zostaje przy dokumencie, a po drugiej awarii zostaje przy nim liczba z momentów bez rys. Poprzednia liczba stoi z podpisem i tylko w tej samej ramie, a że nowo otwarta jej nie dostaje, sprawdza `rama-w-tle.test.ts`. |
| `uklad/stal-w-tle.ts` | Pręty stalowe dużej ramy. Zasady kolejki takie jak w miejscu `zadania`: postęp w kawałkach, a między nimi wątek może przerwać. Oddane pręty zostają w pamięci ramy, także po przerwie, a po drugiej awarii ocenia je sam ekran. Sprawdza to `stal-w-tle.test.ts`. |
| `teczka/sprawdzanie.ts`, `teczka/Kolumna.tsx` | Miejsce `strop`: każdy element pyta osobno, a program pamięta tylko ostatnią ocenę i ostatnią porażkę elementu. Dobór to jeszcze jeden pytający. Nagłówek trzyma ostatnie zdanie, ale nie zdanie o porażce. |
| `proba/index.tsx` | Zdanie o porażce znika, gdy zmieni się belka. |
| `serwer/src/agent/wykonawca-w-watku.ts`, `watek.ts` | Miejsce `serwer`: wiele poleceń naraz, każde z numerem. Awaria i limit czasu odrzucają wszystkie i wymieniają wątek. |

Miejsce `suwak` to wszystko, co podaje kolejce sam wątek, bez zasad: ile uniesie, propozycje zmian, ugięcie w czasie, pomyłki, porównanie wyników i dobór stopy.

`model/opis.json` trzyma nazwy tych funkcji i commit, w którym ktoś ostatnio potwierdził, że model je opisuje. Gdy funkcja albo kod, który działa sam przy wczytaniu pliku, zmieni się od tego commita, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, puść testy zgodności, zapisz commit z kodem i dopiero wtedy: `npm run modele -- obliczenia --potwierdz`. Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, sięgnij po `/maintain-formal-verification-skill`.

## Nowe obliczenie w tle

Podaj wątek wprost do `kolejkaWatku`, `kolejkaKawalkow` albo `kolejkaPuli` i czytaj go przez `useWynikZWatku`. Obie strony dostają jeden typ umowy. Reguła lintu `repo/jedna-kolejka` nie przepuści własnego wątku, własnej rozmowy z nim ani drugiej kolejki przed wspólną. Rachunek, który na szybkim komputerze liczy się jednym ciągiem dłużej niż 1,5 s, ma wołać `liczyDalej` po każdym kroku. Porażka niesie `powod`, a zdanie składa `poPorazce` ze `stan/porazka.ts`: co się stało i co zmienić. Jeżeli podajesz zasady, dopisz miejsce do `Zasady` w modelu i jego przejście w testach.

## Gdy obietnica pada

1. Odczytaj drogę przez `/statechart` i opowiedz ją słowami użytkownika.
2. Puść testy zgodności. Pokazują pierwszy krok, w którym program robi co innego niż model.
3. Testy przechodzą, a obietnica pada: to błąd programu. Popraw program, nie obietnicę.
4. Testy padają: model nie opisuje programu. Popraw model z kodu i ułóż drogi od nowa.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Rachunku, który bez końca daje znać, że liczy dalej. Znak wolno dać tylko w pętli, która ma koniec.
- Tego, czy 30 s wystarczy. Pilnuje tego `cisza-rachunkow.test.ts` na największej ramie z suwaków i stropie 60 × 60 m, przeliczając czas na laptop 8 razy wolniejszy.
- Sensu liczb. Model wie, z którego pytania jest liczba, a nie, czy jest dobra.
- Stropu w całości. Model śledzi jeden element. Kolejność wielu elementów, dobór i przerwę na czas ciągnięcia sprawdza `po-awarii.test.ts`.
- Szukania kratownicy. Ma te same zasady co `suwak`, a zdanie po awarii sprawdza `po-awarii.test.ts`.
- Zgodności `serwer` krok w krok. Podział odpowiedzi, limit czasu i zamknięcie sprawdza `wykonawca-w-watku.test.ts` na prawdziwym wątku, a awarię w środku polecenia tylko model.
- Braku pamięci, który zamyka całą stronę.
- Więcej niż czterech zmian, trzech pytań, trzech awarii i dwóch pytających naraz.
