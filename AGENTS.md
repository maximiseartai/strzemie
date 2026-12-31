# Strzemię

Program do nauki i projektowania konstrukcji: belki, ramy, słupy, stopy, stropy, ściany, płyty i mechanika budowli. Dziś żelbet według PN-EN 1992-1-1, potem stal i drewno.

Zanim zaczniesz, przeczytaj trzy krótkie pliki:

- [cele](.agents/skills/project-goals/SKILL.md): co jest ważniejsze i kiedy coś jest skończone,
- [zasady](.agents/skills/design-principles/SKILL.md): shift left, czyli każdy złapany błąd kończy się blokadą całej klasy, i rzeczy, których nie wolno złamać,
- [badanie](.agents/skills/empirical-research/SKILL.md): jak sprawdzić pomysł, zanim powstanie kod.

Budowa pakietów i kontrakty: [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md). Ekran: [docs/INTERFEJS.md](docs/INTERFEJS.md).

## Prywatność

Repo jest publiczne. Nie wpisuj do niego nazw klientów, nazwisk ze stron studentów, ścieżek z własnego komputera ani linków do prywatnych rozmów. Cudze zadania i skrypty cytuj odnośnikiem i własnymi słowami.

## Gdzie wpisać powód zamiast komentarza

- jednostka i znak: typ albo nazwa pola,
- punkt normy: dane, pole `punkt`, żeby zobaczył go też student,
- dlaczego tak, a nie prościej: nazwa funkcji albo test, który się wywróci, gdy ktoś to uprości,
- zakaz dla wszystkich: reguła lintu,
- wyprowadzenie i decyzja: istniejący plik w `docs/`.

Badania i eksperymenty nie leżą w repo. Trafia do niego sam wniosek: dane, typ albo test. Nowego pliku `.md` lint nie przepuści.

Przejęty kawałek cudzego kodu ma jeden wiersz: `// Licencja MIT, © 2026 Autor, https://adres-źródła`.

## Nazwy, język, jednostki

- Nazwy w kodzie po polsku, bez znaków diakrytycznych. Teksty na ekranie po polsku, zwykłymi zdaniami.
- Wewnątrz funkcji nośności liczymy w N i mm. Zamiana na kN i kNm następuje na wyjściu funkcji publicznej.
- Test porównuje z normą, książką albo wzorem zamkniętym, nigdy z wynikiem samego silnika.

## Dług lintu

`narzedzia/lint/dlug.json` mówi, ile uwag wolno mieć staremu plikowi. Nowy plik nie może mieć żadnej. Po sprzątaniu uruchom `npm run lint:dlug`: zapisze mniejsze liczby, a większych nie przyjmie. Gdy dług się skończy, usuń ten mechanizm i zostaw sam lint.

## Zanim zmiana trafi do main

1. W trakcie pracy: `npm run szybko`, czyli typy, lint i testy dotknięte zmianą. Hook przed commitem sprawdza typy i lint. Gdy testów jest dużo, narzędzie porównuje czas tutaj z czasem na GitHubie i wskazuje szybsze miejsce. Na GitHubie liczy je `npm run zdalnie`: domyślnie testy, typy, lint i budowa, a po nazwie także `przegladarka`, `weryfikacja`, `pulpit`, `szybkosc`. Puszcza tylko to, czego dotyka zmiana od ostatniego commita, który przeszedł. Plik testu można podać wprost, a cały zestaw daje `--wszystko`. Nie wysyła maili.
2. Przed oddaniem wciągnij bieżący main i zapisz commit.
3. Koordynator wypycha commit na gałąź kandydata i uruchamia `npm run bramka`. Wszystko liczy GitHub na tym samym commicie: testy, szybkość wobec main, ekrany w Chromium i gotowy program na Windowsie i Linuksie. Na komputerze nic nie biegnie, a pojedyncze sprawdzenie można puścić u siebie po nazwie, na przykład `npm run bramka -- szybkosc`. Do main wchodzi tylko commit, przy którym wypisała PASS.
4. Test e2e pada tylko na GitHubie albo raz na jakiś czas: `npm run proba -- <plik testu>[:wiersz] --ile 40`. Puszcza go na maszynach GitHuba, mówi, ile razy przeszedł, i pokazuje zdarzenia przed porażką. Na Macu przeglądarki biegną po jednych w całym systemie: `npm run test:e2e -- --project=chromium <plik testu>`, a układ na małym laptopie z `--project=maly-laptop`. Kto zastanie zamek, używa próby.
5. Zapis pracy, agent, start i zamykanie, cofanie i inne rzeczy, które dzieją się w różnej kolejności, mają model w `.agents/skills/verify-<obszar>/`. Gdy zmieniasz ich kod, `npm run modele -- <obszar>` powie, czy model trzeba przeczytać na nowo. Zacznij od SKILL.md tego obszaru.
6. Nowe sprawdzenie dopisz do `narzedzia/bramka/sprawdzenia.ts`. Przebieg na GitHubie ma trwać do 5 minut, więc wolne sprawdzenie podziel albo przyspiesz.
