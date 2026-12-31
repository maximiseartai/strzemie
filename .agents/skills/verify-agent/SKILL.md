---
name: verify-agent
description: "Sprawdza każdą kolejność zdarzeń, gdy agent AI pracuje w oknie, a człowiek w tym czasie też coś robi: polecenie, ruch ręką, zamknięcie okna, pytanie o usunięcie, zerwane połączenie, praca bez okna. Sięgnij po to, gdy zmieniasz most.ts, okno-programu.ts, okno.ts, polaczenie.ts, otwieranie, kopię albo usuwanie w zapis.ts, czasy i komunikaty w narzedzia/okno.ts, albo gdy agent mówi co innego, niż się stało."
---

# Czy agent mówi prawdę o tym, co zrobił

Agent wysyła polecenie, a odpowiedź wraca po chwili. W tej chwili człowiek przesuwa siłę, otwiera inną belkę albo zamyka okno. Model przechodzi wszystkie takie kolejności i pilnuje dwóch rzeczy: zmiana agenta nie psuje pracy człowieka, a zdanie „Nic nie zrobiono” jest prawdą teraz i później.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `NicNieZmieniono` | Po „nic nie zmieniono” i „niczego nie otwarto” rysunek i lista są takie, jak były. | Agent powtarza zmianę i wchodzi ona dwa razy. |
| `NicNieUsunieto` | Po „nie potwierdził, nic nie zrobiono” projekt zostaje na liście, także później. | Agent mówi, że projekt jest, a jego nie ma. |
| `SpoznionyKlikNicNieUsuwa` | Klik w pytanie, na które agent już nie czeka, niczego nie usuwa. | Projekt znika długo po rozmowie, o której nikt nie pamięta. |
| `KopiiNieMa` | Po „nie zapisano kopii” kopii nie ma na liście. | Dwie takie same kopie. |
| `PoZmianieNieMowiNic` | Gdy okno potwierdziło zmianę, agent nie usłyszy, że nic nie zrobiono. | Jak wyżej: druga taka sama zmiana. |
| `PoUrwaniuNieMowiNic` | Po urwanej rozmowie „nic nie zrobiono” pada tylko wtedy, gdy to prawda. | Jak wyżej. |
| `ZrobionoZnaczyZrobiono` | Po „zrobiono” zmiana, otwarcie albo kopia naprawdę są. | Człowiek pokazuje projekt, którego nie ma. |
| `UsunietoZnaczyUsunieto` | Po „usunięto” projektu nie ma na liście. | Lista rośnie, a agent twierdzi, że posprzątał. |
| `NajwyzejRaz` | Jedno polecenie działa najwyżej raz. | Dwie siły zamiast jednej, zły wynik. |
| `ZmieniaTylkoToCoWidzial` | Zmiana wchodzi tylko na taki dokument, jaki agent widział. | Znika to, co człowiek wpisał przed chwilą. |
| `WersjaMowiOZnanym` | Wersja z odpowiedzi dotyczy dokumentu, o którym mówi odpowiedź. | Następna zmiana agenta wchodzi w inną belkę. |
| `NicPodReka` | Gdy coś trzymasz albo wpisujesz, agent niczego pod ręką nie zmienia, także gdy przechodzisz z pola do pola. | Element ucieka spod kursora, a liczba trafia do innej belki. |
| `KonfliktZnaczyZmiane` | „Dokument ma już inną wersję” pada tylko wtedy, gdy dokument się zmienił. Gdy tylko coś trzymasz, agent słyszy, że okno jest zajęte. | Agent szuka zmiany, której nie było, i mówi o niej człowiekowi. |
| `TwojaPracaZostaje` | Zanim otworzy się inny dokument, praca jest na liście. | Ginie praca człowieka. |
| `TwojeZadanieZostaje` | Zmiana w układanym zadaniu nie znika, gdy agent układa to samo zadanie. | Wykładowca rozdaje zadanie bez swojej poprawki. |
| `KazdaPracaRaz` | Praca bez okna przechodzi do okna raz, także gdy odpowiedź zginie albo agent woła dwa narzędzia naraz. | Ta sama belka dwa razy na liście. |
| `PracaZPamieciNieGinie` | Praca znika z pamięci agenta dopiero, gdy jest w oknie. | Ginie praca, o której agent mówił, że jest gotowa. |
| `PoprawionaZastepujeDawna` | Praca poprawiona bez okna po zgubionej odpowiedzi zajmuje miejsce swojej dawnej wersji. Obie stoją tylko wtedy, gdy człowiek też ją zmienił. | Dwie prawie takie same belki i zgadywanie, która jest dobra. |
| `TwojaZmianaWPracyZostaje` | Zmiana człowieka w przeniesionej pracy nie znika, gdy agent przenosi jej nowszą wersję. | Ginie praca człowieka. |
| `NicNiePrzeniesiono` | Po „nic nie zmieniono” przy przenoszeniu żadna praca nie weszła na ekran. | Na ekranie jest belka, o której agent nie wie. |

`NicNieZmieniono`, `NicNieUsunieto`, `KopiiNieMa`, `PoZmianieNieMowiNic` i `PoUrwaniuNieMowiNic` razem znaczą: „nic” to zawsze „nic”. Są osobno, żeby znane naruszenie jednej nie zasłoniło nowego błędu w drugiej.

## Dwa rodzaje zdań

Zdanie „Nic nie zrobiono” tworzy tylko `nic`, a „Nie wiadomo, wywołaj stan i sprawdź” tylko `nieWiadomo` (`pakiety/narzedzia/src/zdanie.ts`). To dwa różne typy: `odmowa` przyjmuje pierwszy, `niepewna` drugi. Most po wysłaniu polecenia może sam oddać tylko `Niepewna`, a wynik „nie wiadomo” z zapisu musi stać się `Niepewna`. Narzędzie po zmianie nie ma okna w ręku: `zlec` i `zlecIOdczytaj` oddają wynik zwykłej funkcji, a każdy błąd po udanej zmianie zamieniają na „to polecenie jest wykonane, nie powtarzaj”. Lint `repo/nic-tylko-z-dowodem` nie przepuści zdania „Nic nie…” napisanego inaczej niż przez `nic`.

## Uruchomienie

- `npm run modele -- agent`, około 20 sekund. Potrzebuje Javy, TLC pobiera samo.
- `npx vitest run aplikacja/web/testy/agent-model.test.ts aplikacja/web/testy/model-agent.test.ts`. Pierwszy plik przechodzi drogi z modelu na prawdziwym moście, oknie, zapisie i bazie, i po każdym kroku porównuje stan. Drugi puszcza te same sytuacje na zbudowanej stronie, z prawdziwą siecią, zegarem i drugim oknem.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Agent.tla`, konfiguracją `model/Agent.cfg` i widokiem `model/widok.mjs`.

| Konfiguracja | Świat |
| --- | --- |
| `Agent.cfg` | Agent zmienia rysunek, a Ty robisz jedną rzecz. To jest wykres. |
| `Agent-szeroko.cfg` | Wszystkie polecenia, trzy ruchy człowieka, jedna awaria. |
| `Agent-usuwa.cfg` | Pytanie o usunięcie. |
| `Agent-pamiec.cfg` | Dwie prace bez okna i dwa wywołania agenta. |

## Znane naruszenia

Dziś nie ma żadnego. Gdyby doszło, wpisz je do `znane` w `model/opis.json` z drogą w `model/drogi.mjs` i testem, który pokazuje szkodę.

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `serwer/src/agent/most.ts` `nowyMost` | Odlicza 15 s, a przy usuwaniu 45 s. Po tym czasie i po zniknięciu okna odpowiada sam, zawsze „nie wiadomo”, a okno pracuje dalej. |
| `serwer/src/agent/okno-programu.ts` `oknoProgramu` | Urwane połączenie przy zmianie daje „nie wiadomo”, także w procesie, który nie widział jeszcze okna. Praca bez okna przechodzi w jednej kolejce i liczy się dopiero po odpowiedzi. Przy konflikcie próbuje trzy razy, a zapis w pamięci czeka na koniec przenoszenia. |
| `serwer/src/agent/index.ts` `utworzAgenta` | Zerwany strumień odłącza okno, a zamknięcie programu najpierw kończy rozpoczęte odpowiedzi. |
| `web/src/agent/okno.ts` `wykonaj`, `koniecGestu`, `trwaGest` | Wersja jest sprawdzana przed czekaniem na koniec ruchu i po nim. Po każdym obudzeniu okno pyta jeszcze raz, czy ręka jest wolna, a wszystkie czekania razem trwają najwyżej 2 s. Między ostatnim sprawdzeniem a zmianą rysunku nic się nie wciśnie. |
| `web/src/agent/okno.ts` `zajalCzlowiek` | Gdy otwarcie albo kopia nie doszły do skutku przez człowieka, ta sama wersja znaczy „zajęte”, a inna „konflikt”. |
| `web/src/gest/w-reku.ts` `zajete`, `otwartePole` | Trzymany element i otwarte pole rysunku zajmują rękę, choć rysunek się jeszcze nie zmienił. Co wtedy robi sam gest, sprawdza `verify-rysowanie`. |
| `web/src/agent/okno.ts` `PO_USUNIECIU`, `PO_KOPII` | Brak odpowiedzi serwera to „nie wiadomo”, a jego odmowa to „nic”. Kopia, której nie ma na ekranie, oddaje starą wersję. |
| `web/src/agent/okno.ts` `pilnujZadania` | Zmiana zadania widocznego w oknie podnosi wersję tak samo jak zmiana dokumentu. |
| `web/src/agent/polaczenie.ts` `polacz`, `obsluz` | Polecenia idą po kolei, a usuwanie nie trzyma kolejki. Po ponownym połączeniu okno ma nowy numer, więc stare wersje przestają pasować. |
| `web/src/api/pytanie.ts` `pytanieZTerminem` | Pytanie ma własny termin, 2 s przed końcem czekania serwera. Uśpione okno może je pokazać dłużej, ale klik po terminie znaczy „nie”. |
| `web/src/api/powiadomienia.tsx` `zapytaj` | Powiadomienia zatrzymują odliczanie, gdy okno jest w tle, więc pytanie nie korzysta z ich zegara. |
| `web/src/api/zapis.ts` `zamienPoZapisie`, `zapiszJako`, `usunZListy` | Zapis, kopia i usuwanie stoją w jednej kolejce. Przed otwarciem i przed kopią okno pyta jeszcze raz, czy wolno. Brak odpowiedzi serwera to „nie wiadomo”. |
| `web/src/api/zapis.ts` `otworzPraceAgenta`, `miejsceDlaPracy` | Okno najpierw zapisuje to, co na ekranie, a potem pyta o wpis z numerem pracy. Starszą wersję zastępuje, tej samej i nowszej nie rusza, a gdy człowiek i agent zmienili ją osobno, zostawia obie. |
| `narzedzia/src/pamiec.ts` `nastepnaWersja` | Praca bez okna ma stały numer, a każda zmiana, także cofnięcie, nową wersję z listą poprzednich. |
| `dokumenty/src/pochodzenie.ts` `ocenZapis` | Ta sama reguła rozstrzyga zapis i przenoszenie. |
| `narzedzia/src/okno.ts` | Czasy czekania, i to, że każde zdanie w `KOMUNIKATY` ma typ zgodny z tym, co wtedy wiadomo. |
| `narzedzia/src/typ.ts` `zlecanie`, `narzedzia/src/zrobione.ts` | Po otwarciu, kopii, usunięciu i cofnięciu narzędzie czyta dokument drugi raz. Nieudany odczyt nie zmienia tego, że polecenie jest wykonane. |
| `narzedzia/src/czytaj.ts` `czytaj`, `narzedzia/src/narzedzia/zmien.ts`, `zadanie.ts` | Przed zmianą narzędzie czyta okno, więc proces agenta już je zna. |
| `narzedzia/src/narzedzia/dokument.ts` | Wysyła polecenie bez czytania, więc może trafić na nowy proces, który okna jeszcze nie widział. |

Gdy któraś z tych funkcji się zmieni, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, i dopiero wtedy zapisz commit z kodem, a po nim `npm run modele -- agent --potwierdz`. Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, użyj umiejętności `/maintain-formal-verification-skill`.

## Gdy coś pada

1. Pada obietnica: opowiedz drogę słowami użytkownika i dopisz ją do `OPOWIESCI` w `model/drogi.mjs`.
2. `node .agents/skills/verify-agent/model/drogi.mjs` zapisuje drogi od nowa. Rób to po każdej zmianie `Agent.tla` albo konfiguracji, inaczej pierwszy test w `agent-model.test.ts` padnie.
3. Uruchom `agent-model.test.ts`. Zgadza się z modelem: to błąd programu. Popraw program, nie obietnicę.
4. Test pokazuje dwa różne stany, z modelu i z programu: model kłamie w tym kroku. Popraw krok, nie test.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod. Nowe polecenie agenta to nowa nazwa w `Polecenia`, krok w `Zacznij` i wywołanie w `agent-model/program.ts`.

## Czego model nie obejmuje

- Samych liczb i treści zmian. Pilnują ich testy narzędzi.
- Zadania od prowadzącego otwartego w chwili, gdy agent czeka: to `verify-zadania`.
- Pytania „którą wersję zostawić” i dwóch okien z tą samą belką: to `verify-zapis`. Drugie okno liczy się tu tylko jako „tamtego okna nie ma, a inne jest”.
- Poleceń `ekran`, `pobierz` i `notka`, bo nie zmieniają dokumentu.
- Przerwania przez agenta i limitu 90 s na jedno narzędzie w wątku serwera.
- Awarii samego serwera, gdy okno żyje. Awaria w modelu zabiera program razem z oknem.
- Tego, jak często dana kolejność się zdarza. Losowe światy z zegarem i siecią sprawdza `agent-symulacja-*.test.ts`.
