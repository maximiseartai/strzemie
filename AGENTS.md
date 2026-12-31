# Strzemię

Program do projektowania i badania belek żelbetowych według PN-EN 1992-1-1. Budowa pakietów i kontrakty: [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md). Ekran: [docs/INTERFEJS.md](docs/INTERFEJS.md).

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

1. W trakcie pracy: `npm run szybko`, czyli typy, lint i testy dotknięte zmianą. Hook przed commitem sprawdza typy i lint.
2. Przed oddaniem wciągnij bieżący main i zapisz commit.
3. Koordynator wypycha commit na gałąź kandydata i uruchamia `npm run bramka`. Wynik łączy dwie części: GitHub na tym samym commicie oraz WebKit i testy szybkości na jego komputerze. Do main wchodzi tylko commit, przy którym wypisała PASS.
4. Nowe sprawdzenie dopisz do `narzedzia/bramka/sprawdzenia.ts`. Przebieg na GitHubie ma trwać do 5 minut, więc wolne sprawdzenie podziel albo przyspiesz.
