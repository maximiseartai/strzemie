# Praca z agentem AI

Agent (Claude Code, Codex, T3 Code, Antigravity albo inny klient MCP) pracuje w swoim programie i na koncie użytkownika. Strzemię daje mu dziewięć narzędzi do dokumentu otwartego w oknie. Zmiana od razu jest na ekranie i cofa się jednym krokiem. Liczy zawsze silnik.

## Jak połączyć

1. Otwórz aplikację na komputer albo uruchom `npm start`, potem menu pod nazwą belki, `Agent`, `Włącz agenta`.
2. Skopiuj polecenie dla swojego programu i wklej je w terminalu.
3. Napisz agentowi na przykład „zrób strop 20 na 13 metrów i dobierz pręty”.

Aplikacja na komputer nie potrzebuje do tego Node ([PULPIT.md](PULPIT.md)). Zmianę położenia katalogu z programem albo danych poznaje się po tym, że agent nie startuje: trzeba skopiować polecenie jeszcze raz. Po aktualizacji Strzemienia agenta uruchamia się ponownie. W wersji na stronie agenta nie ma, bo potrzebuje on programu na tym samym komputerze.

## Czego nie zrobi

- Nie policzy niczego sam. Liczby, której nie ma w wyniku narzędzia, nie zna.
- Nie dobierze pojedynczego rygla ramy ani prętów w ścianie. Śnieg i wiatr położy na ramie hali: zna strefy większych miast, a gdzie indziej trzeba podać strefy i wysokość.
- Nie usunie projektu bez kliknięcia w oknie, nie wydrukuje i niczego nie wyśle w sieć.
- Nie czyta plików z dysku i nie uruchamia poleceń.
- Nie pomaga przy zadaniu od prowadzącego, dopóki jest otwarte. Nie powstrzyma to nikogo, kto przepisze liczby ręcznie.

## Budowa

```
agent -- stdio --> dist/agent.mjs -- POST /okno --> serwer -- SSE --> okno w przeglądarce
agent -- HTTP ---> /mcp (liczy wątek serwera) ----------^
```

| Co | Gdzie |
| --- | --- |
| Narzędzia, ich opisy i instrukcja | `pakiety/narzedzia/src`: opisy powstają ze schematów, więc nie ma ich nigdzie indziej |
| Nazwy i jednostki pól | `pakiety/narzedzia/src/pola.ts`: czyta je `opis` dla agenta i ślad zmian dla człowieka |
| Most, token, oba wejścia MCP | `aplikacja/serwer/src/agent` |
| Wykonanie w oknie i strona „Agent” | `aplikacja/web/src/agent` |

Narzędzie bierze migawkę dokumentu, liczy na niej poza oknem i odsyła gotową treść razem z `wersja`. Okno przyjmuje ją tylko wtedy, gdy nic się w nim nie zmieniło. Bez otwartego okna proces stdio liczy w pamięci i oddaje link, a po otwarciu programu przenosi do okna każdy dokument z tej pracy, razem ze śladem. Gdy agent widział już okno, a program zniknął, proces odmawia. Nowy proces bez okna też: dopóki agent nie zacznie dokumentu, w pamięci jest tylko belka startowa, więc działają `stan` i `dokument`, a reszta mówi, co zrobić (`czytaj.ts`). Na pustym rysunku działa jeszcze `zmien`, bo od niego zaczyna się rysowanie (`pusty.ts`).

## Reguły i co ich pilnuje

| Reguła | Pilnuje |
| --- | --- |
| Liczba w wyniku pochodzi z silnika albo z dokumentu | typ `LiczbyZeZrodlem` w `typ.ts`: narzędzie z gołą liczbą się nie skompiluje |
| `spelnione` to prawda tylko wtedy, gdy sprawdzono każdą część | wymagane `niesprawdzone` i `nieObejmuje` w `Rachunek`, `werdykt.test.ts` |
| Ekran i agent mówią to samo o tym, czego program nie sprawdza | jeden plik `pakiety/edycja/src/zastrzezenia.ts`, lint `repo/jedno-zastrzezenie`, e2e `agent.test.ts` |
| Liczba z nagłówka ramy, każda tabela sił, mnożnik krytyczny, naprężenia i dobrany profil belki stalowej są u agenta takie jak na ekranie | `aplikacja/web/testy/agent-ekran.test.ts` |
| Każdy warunek i krok ma normę z wydaniem, a wycofana także termin | `norma.test.ts` |
| Po zmianie agenta okno niczego nie przelicza po swojemu | `agent-ekran.test.ts`: jedno `przeliczStropyRamy` dla obu |
| Opis zmiany czyta wartości z dokumentu po zmianie, nigdy z prośby | `slowami.ts`, `losowe.test.ts` |
| Tekst z dokumentu wchodzi do zdania błędu tylko jako cytat | typ `Zdanie` w `zdanie.ts` |
| Narzędzie do odczytu nie zmienia dokumentu | typ i lista `DOZWOLONE` w `typ.ts` |
| Jedno wywołanie to jeden krok cofania | `umowa.test.ts`, `zmien.test.ts` |
| Każde cofnięcie i ponowienie to dokładnie jedna zmiana, także w otwartym elemencie, po powrocie i na zmianę z człowiekiem | `aplikacja/web/testy/cofanie-w-elemencie.test.ts` |
| Każde pole ma polską nazwę, a liczba jednostkę | `umowa.test.ts` |
| Opisy mieszczą się w 12 000 znaków, a wynik w 8 KB | `umowa.test.ts` |
| Dowolne wartości kończą się zmianą albo zdaniem, co poprawić | `losowe.test.ts`, więcej ziaren: `STRZEMIE_ZIAREN=60` |
| Nic nie ginie przy dwóch oknach, spóźnionych odpowiedziach, zamkniętej karcie, restarcie programu i ruchu człowieka | `aplikacja/web/testy/agent-symulacja-*.test.ts` |
| Tylko ten komputer, z tokenem, bez obcych stron | `aplikacja/serwer/testy/agent.test.ts` |
| Obcy program, który zajął nasz port, nie dostaje tokenu ani belki, a agent go nie słucha | `aplikacja/serwer/testy/agent-obcy.test.ts` |
| To, co agent dodał, naprawdę jest w dokumencie | typ `IdCzesci` w `rodzaje/typ.ts`, `losowe.test.ts` |
| Wyłączony agent nie ma adresu, pliku ani kodu na stronie | `aplikacja/web/e2e/agent-most.test.ts` |
| Polecenie ze strony działa w zainstalowanej aplikacji, bez Node | `aplikacja/pulpit/e2e/agent.test.ts` |

## Nowe narzędzie

Najpierw sprawdź, czy nie wystarczy nowe pytanie w `policz` albo działanie w `zmien`: każde narzędzie zajmuje miejsce w pamięci agenta. Jeśli nie, dopisz je na końcu `NARZEDZIA` w `index.ts`. Opis mówi, co robi, kiedy go użyć i czego nie robi. Potem daj prawdziwemu agentowi zadanie jednym zdaniem i policz wywołania.
