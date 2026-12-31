---
name: verify-zapis
description: "Sprawdza każdą kolejność zdarzeń przy zapisie pracy: zmianę, zapis w tle, brak serwera, drugie okno, pytanie o wersję, zamknięcie okna. Sięgnij po to, gdy zmieniasz zapis.ts, odlozone.ts, praca.ts, pochodzenie.ts albo baza.ts, gdy `npm run modele` mówi o zapisie, albo gdy ktoś zgłasza zgubioną lub podwójną belkę."
---

# Czy zapis pracy niczego nie gubi

Testy sprawdzają kolejności, które ktoś wymyślił. Tu komputer przechodzi wszystkie kolejności w małym świecie: jedno albo dwa okna, dwie zmiany, jedna awaria.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `NicNieGinie` | Zmiana zawsze gdzieś jest: na ekranie, na liście, w kopii albo odłożona na dysku. Znika tylko wtedy, gdy ktoś sam ją porzucił. | Student traci wieczór pracy i nie wie kiedy. |
| `ZapisaneZnaczyNaLiscie` | „Zapisano” znaczy, że belka jest na liście. | Zamyka program spokojny, a rano ma starą wersję. |
| `BezCichegoNadpisania` | Zapis nie usuwa cudzej zmiany bez pytania. | Praca z jednego okna kasuje pracę z drugiego. |
| `BezPodwojnych` | Program sam nie dokłada belki, która już jest na liście. | Dwie takie same belki i zgadywanie, która jest dobra. |
| `ZmianaDochodziNaListe` | Kto przestał zmieniać, ma belkę na liście albo widzi pytanie, także po awarii serwera. | Napis „Serwer nie odpowiada” zostaje, choć serwer już działa. |

## Uruchomienie

`npm run modele -- zapis` trwa około 20 sekund. Potrzebuje Javy, a TLC pobiera samo. Każda obietnica ma wersję zepsutą, przy której musi paść, więc zielony wynik znaczy też, że sprawdzenie umie złapać błąd.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Zapis.tla` i widokiem `model/widok.mjs`: rysuje drogi słowami użytkownika, a przy błędzie najkrótszą drogę do niego.

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `zapis.ts` `zapisz`, `wyslijToCoNaEkranie` | Zapisy idą po kolei. Między wysłaniem a odpowiedzią może stać się wszystko, a odpowiedź potwierdza wysłaną wersję, nie tę z ekranu. |
| `zapis.ts` `zamienPoZapisie`, `odlozNiezapisana` | Inna belka wchodzi na ekran dopiero po próbie zapisu, a niezapisana poprzednia jest najpierw odkładana. Liczba wpisana w pole bez Entera staje się zwykłą zmianą przed zapisem i jeszcze raz po czekaniu, zanim program sprawdzi, czy coś się zmieniło. |
| `zapis.ts` `rozwiazKonflikt` | „Weź nowszą” porzuca moją zmianę świadomie, więc jej nie odkłada. |
| `zapis.ts` `uruchomZapis`, `zapiszKopie`, `sprawdzKopieZLista`, `otworzOstatniZListyGdyPamiecOknaZniknela` | Zamknięcie okna zapisuje kopię karty i odkłada to, czego nie ma na liście. Po starcie kopia inna niż lista przestaje być zapisana, więc rozstrzyga ją zwykły zapis. Gdy kopii nie ma, otwiera się ostatnia belka z listy. |
| `zapis.ts` `ponawiajBezSerwera` | Bez serwera zapis ponawia się sam. |
| `odlozone.ts` | Odłożona praca trafia na listę, gdy jest serwer i choć jedno okno. |
| `pochodzenie.ts` `ocenZapis`, `polaczPochodzenie` | Serwer zna wersje, z których powstała obecna, i na tym opiera cztery odpowiedzi. Numer rewizji nic tu nie znaczy, bo na bazie z innego komputera bywa równy przypadkiem. |

`model/opis.json` trzyma nazwy tych funkcji i commit, na którym ktoś ostatnio potwierdził, że model je opisuje. Gdy funkcja albo kod, który działa sam przy wczytaniu pliku, zmieni się od tego commita, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, zapisz commit i dopiero wtedy: `npm run modele -- zapis --potwierdz`. Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, użyj `/maintain-formal-verification-skill`.

## Gdy obietnica pada

1. Narysuj drogę przez `/statechart` i opowiedz ją słowami użytkownika.
2. Odtwórz ją w `aplikacja/web/testy/model-zapis.test.ts`. Tam działa prawdziwa strona i prawdziwa baza, a sieć, zegar i liczba okien są w ręku testu.
3. Test też pada: to błąd programu. Popraw program, nie obietnicę.
4. Test przechodzi: model kłamie. Znajdź krok, którego program nie robi, i popraw model.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod.

## Czego model nie obejmuje

- Bazy podmienionej na inną i zapisów sprzed pochodzenia, w których rozstrzyga numer rewizji. Pierwszą sprawdza `karty-symulacja-noszona-baza.test.ts`.
- Usuwania belki z listy i cofania tego usunięcia.
- Dalszej pracy na belce zapisanej jako kopia i na drugiej belce. Każda belka ma własny zapis, więc model śledzi jedną.
- Pełnej pamięci przeglądarki, odmowy serwera i pliku bazy zepsutego na dysku.
- Okna, które pada bez pożegnania. Zmiana z ostatnich 0,4 s nie zdążyła wtedy trafić do kopii.
- Więcej niż dwóch okien i dwóch zmian. Większe światy sprawdzają losowo `karty-symulacja-*.test.ts` na prawdziwym kodzie.
