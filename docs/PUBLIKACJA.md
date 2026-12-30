# Publikacja strony

Publicznego adresu na razie nie ma, tak zdecydował właściciel repozytorium. Wszystko jest gotowe, a workflow [publikuj.yml](../.github/workflows/publikuj.yml) nie uruchamia się sam.

## Co kliknąć

Na GitHubie otwórz repozytorium, wejdź w **Settings**, potem **Pages**, i w polu **Source** wybierz **GitHub Actions** (to robi się raz). Potem wejdź w zakładkę **Actions**, z lewej wybierz **Opublikuj stronę**, kliknij **Run workflow** i jeszcze raz zielone **Run workflow**. Po kilku minutach strona działa pod adresem `https://maximiseartai.github.io/strzemie/`, a dokładny adres stoi przy zakończonym zadaniu. Ten adres daje się grupie. Każdą następną wersję publikuje się tym samym przyciskiem, a wyłącza stronę **Unpublish site** w **Settings**, **Pages**.

## Co dostaje student

- Otwiera adres i pracuje. Nie instaluje niczego i nie zakłada konta.
- Jego belki są tylko w jego przeglądarce. Nie widzi ich prowadzący, inny student ani właściciel strony.
- Po pierwszym otwarciu program działa bez internetu, także otwarty ponownie.
- Belkę oddaje jako plik albo link z menu pod nazwą belki. W linku jest cała belka, więc kto ma link, ten ją widzi.

Trzeba o tym powiedzieć na zajęciach:

- **Safari usuwa zapis strony po 7 dniach używania przeglądarki bez wejścia na tę stronę** ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). Inne przeglądarki robią to, gdy brakuje miejsca na dysku. Ważną belkę trzeba zapisać do pliku.
- Okno prywatne i komputer w pracowni, który czyści się po wylogowaniu, tracą belki od razu po zamknięciu.

## Co widzi osoba postronna

- Strona nie pyta żadnego obcego serwera. Krój pisma jest w paczce, a analityki i plików cookie nie ma. Pilnuje tego polityka treści wpisana w stronę i test `aplikacja/web/e2e/strona.test.ts`.
- Belka z linku stoi po znaku `#`. Tej części adresu przeglądarka nie wysyła na serwer.
- Hosting widzi to, co zawsze: adres IP i pobrane pliki. Przy GitHub Pages jest to GitHub.
- W paczce jest tylko to, co w publicznym repozytorium.

## Inny hosting, na przykład uczelniany

`npm run build:strona` tworzy katalog `aplikacja/web/dist-strona`. Wystarczy skopiować go w całości na dowolny serwer plików z HTTPS, także do podkatalogu. Bez HTTPS strona działa, ale nie zapamięta się do pracy bez internetu.

Nagłówki nie są potrzebne. Jeżeli da się je ustawić, te pomagają:

| Pliki | Nagłówek | Po co |
| --- | --- | --- |
| `assets/*` | `Cache-Control: public, max-age=31536000, immutable` | nazwa pliku zmienia się razem z treścią, więc nie trzeba o niego pytać drugi raz |
| `index.html`, `sw.js` | `Cache-Control: no-cache` | nowa wersja dociera od razu |
| wszystkie | `X-Content-Type-Options: nosniff` | przeglądarka nie zgaduje rodzaju pliku |
| `.js`, `.css`, `.svg` | kompresja gzip albo brotli | trzy razy mniejsze pobranie |

## Rozmiar

Zmierzone w Chromium na ekranie telefonu, z procesorem spowolnionym cztery razy i kompresją gzip.

| Łącze | Odpowiedź i dane belki | Bryła 3D |
| --- | --- | --- |
| wolne 4G, 1,6 Mb/s | 3,2 s, 0,5 MB | 7,2 s, 0,9 MB |
| dobre 4G, 9 Mb/s | 1,0 s | 1,8 s |
| bez ograniczeń | 0,2 s | 0,6 s |

Cała paczka do pracy bez internetu ma 1,8 MB i pobiera się w tle, po bryle. Następne otwarcie bierze ją z pamięci.
