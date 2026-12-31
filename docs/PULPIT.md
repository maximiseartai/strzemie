# Aplikacja na komputer

Strzemię jako zwykły program: ikona, okno, projekty na dysku. Bez Node, terminala i przeglądarki. Kod leży w `aplikacja/pulpit`.
Interfejs i serwer są te same co po `npm start`. To jest Strzemię, które się pobiera: na laptopy i komputery. Telefony i tablety dostaną później własną aplikację.

Niczego jeszcze nie publikujemy. Paczki buduje się u siebie albo przyciskiem na GitHubie.

## Jak zbudować

```sh
npm install
npm install --prefix aplikacja/pulpit
npm run pulpit           # otwiera program z kodu
npm run pulpit:paczki    # paczki dla systemu, na którym się buduje, w aplikacja/pulpit/paczki
npm run pulpit:test      # testy zbudowanego programu, bez okien na ekranie
```

Pulpit ma własny `package-lock.json`, więc kto używa tylko `npm start`, nie pobiera Electrona.

| Plik | Dla kogo | Rozmiar |
| --- | --- | --- |
| `Strzemie-…-mac-arm64.dmg` | Mac z procesorem Apple, macOS 13 i nowszy | 92 MB |
| `Strzemie-…-mac-x64.dmg` | Mac z procesorem Intela | 105 MB |
| `Strzemie-…-windows-instalator.exe` | Windows 10 i 11, bez praw administratora | 116 MB |
| `Strzemie-…-windows-przenosne.exe` | pracownia i pendrive, bez instalacji | 105 MB |
| `Strzemie-…-linux-x64.AppImage` | Linux | 118 MB |

Wszystkie pięć buduje się na Macu (`npx electron-builder --mac --win --linux` w `aplikacja/pulpit`). Workflow [paczki.yml](../.github/workflows/paczki.yml) buduje je na trzech systemach i przechodzi na nich testy. Rusza tylko ręcznie: **Actions**, **Zbuduj aplikację na komputer**, **Run workflow**. Sam jeszcze nie był uruchomiony, ale 31.12.2026 te same kroki przeszły próbnie na Windowsie, macOS i Linuksie. Sam program bez instalatora buduje i sprawdza każda zmiana, na Windowsie i na Linuksie (`npm run bramka`).

## Dlaczego Electron, a nie Tauri

| Pytanie | Electron 45 | Tauri 2 |
| --- | --- | --- |
| Nasz serwer w Node z `node:sqlite` | działa bez zmian, bo Electron ma w sobie Node 24 | wymaga osobnego programu [obok aplikacji](https://v2.tauri.app/develop/sidecar/), czyli dołączenia Node, albo napisania zapisu od nowa w Ruście |
| Bryła w WebGL | ten sam Chromium na każdym systemie, ten sam, na którym chodzą testy | [trzy różne silniki](https://v2.tauri.app/reference/webview-versions/): WebView2, WebKit i WebKitGTK, każdy do osobnego sprawdzenia |
| Rozmiar do pobrania | 92 do 118 MB | sam program kilka MB, ale z dołączonym Node dla Windows (24 do 38 MB) około 30 do 45 MB |
| Wspólny kod z wersją w przeglądarce | cały | cały interfejs, serwer nie |
| Aktualizacje i podpis | te same certyfikaty | te same certyfikaty |

Tauri wygrywa tylko rozmiarem. Kosztowałoby to drugą wersję zapisu i sprawdzanie bryły w trzech silnikach, więc zostaje Electron. Tą samą drogą idzie T3 Code.

## Jak to działa

```
okno (Chromium, piaskownica)          proces główny                       proces serwera
strzemie://app/        ── pliki ──►   czyta z paczki
strzemie://app/api/…   ── zapis ──►   dokłada token        ── HTTP ──►    127.0.0.1:port, SQLite
```

- **Stały adres strony.** Port serwera bywa inny przy następnym starcie, a pamięć strony (kopia robocza, szerokość pasków) należy do adresu. Dlatego okno ma własny adres `strzemie://app/`.
- **Token** ma 32 losowe bajty, żyje do zamknięcia programu i nie trafia do strony ani na listę procesów. Kto pyta bez niego, dostaje 401.
- **Serwer w osobnym procesie.** Długie liczenie nie zatrzymuje okna. Gdy serwer padnie, program uruchamia go sam, najwyżej trzy razy w minucie.
- **Rozmiar okna.** Za pierwszym razem ma 1440 × 900, a gdy tyle się nie mieści, zajmuje cały ekran. Najmniejsze ma 616 × 520: na Windowsie zostaje wtedy 600 px na treść, czyli tyle, ile potrzebuje układ komputera, i mieści się ono na połowie laptopa ze skalowaniem 150%.
- **Okno pokazuje się dopiero wtedy, gdy strona i serwer są gotowe.** Gdy baza albo port zawiodą, zamiast okna jest jedno zdanie i przyciski. Uszkodzonej bazy program nie kasuje, tylko odkłada ją obok.
- **Zamknięcie czeka na zapis**, zwykle kilka milisekund, najwyżej 2 s.
- **Zamknięcie czeka też, aż strona się wyśle** (`wysylanie.ts`). Inaczej Electron 45 czyta z pamięci, której już nie ma, i na Windowsie program kończy się kodem `0xC0000005` ([electron#56484](https://github.com/electron/electron/issues/56484)). Gdy to naprawią, można tę część usunąć. Kod wyjścia sprawdza każdy test w `e2e`.
- **Strona wie o aplikacji w jednym pliku**, `aplikacja/web/src/api/pulpit.ts`. Stamtąd idą polecenia z menu, pliki i linki. Zapis do pliku robi tak jak w przeglądarce, a program zamienia go na okno systemu.

### Gdzie są dane

| System | Katalog |
| --- | --- |
| Windows | `C:\Users\nazwa\Strzemie` |
| macOS | `~/Library/Application Support/Strzemie` |
| Linux | `~/.config/Strzemie` |
| Wersja przenośna | `Strzemie-dane` obok pliku programu, a gdy nie da się tam pisać, katalog dla Windows |

Otwiera go **Pomoc, Pokaż folder z danymi**. Odinstalowanie programu nie usuwa projektów, a po ponownej instalacji są na miejscu. Nowsza wersja zakłada się na starszą także wtedy, gdy program jest otwarty.

### Od pobrania do pierwszej belki na Windowsie

Zmierzone na Windowsie z GitHuba, na koncie bez praw administratora, z polskimi znakami i spacją w nazwie i z Pulpitem i Dokumentami w OneDrive. Pilnuje tego `e2e/instalator`, co noc i przy budowaniu paczek.

| Krok | Czas |
| --- | --- |
| instalacja | 5 do 14 s, bez pytań i bez hasła administratora |
| pierwsze uruchomienie, od kliknięcia do pytania „Co chcesz policzyć?” | 2 s |
| nowsza wersja na starszą, przy otwartym programie | 6 do 8 s |
| odinstalowanie | 2 s |

Instalator ma 117 MB, a po instalacji program zajmuje 343 MB, z czego 251 MB to jeden plik Electrona. Do wycięcia zostaje tylko `dxcompiler.dll`, około 6 MB z pobierania. Nie wycinamy go, bo nowszy Chromium może go potrzebować do rysowania.

Instalator na Windowsie buduje inny kompilator NSIS niż na Macu (`pakuj.ts`). Nowszy uruchamia się tam przez plik `.cmd`, który gubi cudzysłowy i polskie litery.

**Projekty z `npm start`.** Przy pierwszym uruchomieniu program szuka dawnej bazy w katalogu domowym i pyta, czy skopiować projekty. Na Macu nie zagląda na Biurko, do Dokumentów ani Pobranych, bo system pytałby o zgodę. Wtedy zostaje **Plik, Dodaj projekty z innej bazy**. Tamta baza się nie zmienia, a powtórzenie niczego nie podwaja.

**Pliki `.json`.** Program dopisuje się do listy „Otwórz za pomocą”, ale nie zostaje domyślnym programem do `.json`, bo nie wszystkie są nasze.

### Nazwa plików bez „ę”

Program nazywa się Strzemię, a jego pliki `Strzemie`. Mac zapisuje „ę” na dwa sposoby, a Electron porównuje nazwy bajt po bajcie i przy różnicy pada na starcie. Pilnuje tego `e2e/przygotuj.ts`. Folder, w którym program leży, może mieć polskie litery.

## Bezpieczeństwo

| Zasada | Gdzie |
| --- | --- |
| Piaskownica, `contextIsolation`, bez Node na stronie. Most ma trzy funkcje | `okno.ts`, `preload.ts` |
| Ta sama ścisła polityka treści co w przeglądarce | `aplikacja/web/vite.config.ts` |
| Sieć zamknięta: strona nie połączy się z żadnym adresem poza paczką, nawet gdyby zawiodła polityka treści | `zabezpiecz` w `okno.ts` |
| Program sam nie łączy się z niczym poza tym komputerem. Chromium pobrałby od Google słownik pisowni, nawet gdy pisownia jest wyłączona, a na Windowsie szukał serwera proxy | `bez-internetu.ts`, pilnuje tego `e2e/system.test.ts` |
| Obca strona nie otworzy się w oknie. Odnośnik `https` idzie do przeglądarki, każdy inny przepada | jak wyżej |
| Zgody systemowe odrzucone, poza kopiowaniem do schowka | jak wyżej |
| Program ładuje kod tylko z `app.asar` i sprawdza jego skrót. `--inspect` i `NODE_OPTIONS` nie działają | bezpieczniki w `electron-builder.yml` |

**Bezpiecznik `runAsNode` zostaje włączony.** Tak uruchamia się polecenia po stdio, a na Windowsie nie ma innej drogi, bo proces okna nie dostaje tam standardowego wejścia. Cena: ktoś, kto i tak może uruchamiać programy na tym koncie, może użyć naszego pliku jako Node. Bez podpisu nic mu to nie daje. Po podpisaniu warto wrócić do tej decyzji.

## Podpis: co widzi student i ile kosztuje spokój

Paczki nie są podpisane, więc każdy system ostrzega przy pierwszym uruchomieniu. To normalne, ale wygląda groźnie.

**Mac.** Komunikat: „Apple nie może zweryfikować, czy „Strzemię” nie zawiera złośliwego oprogramowania”. Trzeba kliknąć **Gotowe**, wejść w **Ustawienia systemowe**, **Prywatność i ochrona**, na dole **Otwórz mimo to**, i potwierdzić **Otwórz**. Robi się to raz ([Apple](https://support.apple.com/pl-pl/102445)).

**Windows, zwykle.** Niebieskie okno „System Windows ochronił ten komputer”. Trzeba kliknąć **Więcej informacji**, a potem **Uruchom mimo to**. Na komputerze uczelni administrator może to wyłączyć ([Microsoft](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)).

**Windows 11 z Inteligentną kontrolą aplikacji.** Program się nie uruchomi i nie ma przycisku, który to obchodzi. Zostaje wyłączyć całą ochronę, czego nie wolno nam nikomu radzić, albo użyć wersji w przeglądarce ([Microsoft](https://support.microsoft.com/pl-pl/windows/smart-app-control-frequently-asked-questions-285ea03d-fa88-4d56-882e-6698afdb7003)). **To najmocniejszy powód, żeby przed rozdaniem programu studentom załatwić podpis albo Microsoft Store.**

**Linux.** Ostrzeżenia nie ma. Plikowi trzeba pozwolić na uruchamianie: prawy przycisk, **Właściwości**, albo `chmod +x`. Na Ubuntu 24.04 i nowszym system może zablokować piaskownicę Chromium ([Ubuntu](https://discourse.ubuntu.com/t/ubuntu-24-04-lts-noble-numbat-release-notes/39890)). Tego nie sprawdziliśmy.

| Droga | Cena | Co daje | Ograniczenia |
| --- | --- | --- | --- |
| [Apple Developer Program](https://developer.apple.com/help/account/membership/fee-waivers) | 99 USD rocznie. Uczelnia i organizacja pożytku mogą prosić o zwolnienie, osoba prywatna nie | Mac otwiera program po zwykłym pytaniu, działają aktualizacje | dane osoby albo firmy są w podpisie |
| [Microsoft Store](https://learn.microsoft.com/en-us/windows/apps/publish/get-started) | 0 zł, także dla osoby prywatnej | paczkę MSIX podpisuje Microsoft, nie ma żadnego ostrzeżenia, aktualizuje Windows | konto z dokumentem tożsamości, ocena przed publikacją, inny format paczki (`appx` w electron-builderze). Odinstalowanie kasuje tam wszystko, co program zapisał w `AppData`, bo Windows [trzyma to osobno](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes). Dlatego projekty leżą w folderze domowym, a w `AppData` zostaje tylko pamięć okna |
| [Certum Open Source](https://shop.certum.eu/code-signing.html) | 49 EUR za rok w chmurze | podpis z nazwiskiem autora. Ostrzeżenie zostaje, dopóki program nie zbierze pobrań | tylko osoba prywatna i otwarty kod, więc repozytorium potrzebuje licencji. Bez sprzedaży programu |
| [Azure Artifact Signing](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) | od 9,99 USD miesięcznie | jak wyżej, podpis prosto z GitHuba | w Unii tylko firmy i organizacje, nie osoby prywatne |
| Zwykły certyfikat, na przykład [Certum](https://shop.certum.eu/code-signing.html) | od 209 EUR rocznie | jak wyżej | droższy EV [nie usuwa już ostrzeżenia](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) |

Ceny sprawdzono 31.12.2026, bez VAT. Najtaniej i najskuteczniej na początek: Microsoft Store za darmo dla Windows i konto Apple dla Maca.

**Gdzie wpisać podpis.** Mac: `identity`, `hardenedRuntime: true` i `notarize: true` w `electron-builder.yml`, a w sekretach workflow `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. Windows: `win.azureSignOptions` albo `win.signtoolOptions`. Opis pól: [electron.build](https://www.electron.build/docs/features/code-signing).

## Aktualizacje, wyłączone

Program nie pyta o nowe wersje, a kod, który to robi, nie trafia do paczki. Na Windowsie wszystko poza certyfikatem jest gotowe i sprawdzone. Żeby włączyć:

1. Miej certyfikat (`CSC_LINK`, `CSC_KEY_PASSWORD`) i zbuduj paczki ze zmienną `STRZEMIE_AKTUALIZACJE=https://…`. Bez podpisu takie budowanie się nie uda.
2. Wystaw pod tym adresem instalator razem z plikiem `latest.yml`.
3. Dla Maca dodaj jeszcze `zip` do `mac.target`, bo z niego aktualizuje się Mac. Tej drogi nikt nie sprawdził.

Co widzi student: po uruchomieniu pytanie „Jest nowsza wersja Strzemienia: 0.2.0. Pobrać ją?”. Bez zgody nic się nie pobiera. Po zgodzie nowsza wersja zakłada się przy zamknięciu programu, a projekty zostają.

Plik uszkodzony, niepodpisany albo podpisany przez kogoś innego jest odrzucany, a program zostaje w starszej wersji. Biblioteka `electron-updater` przyjęłaby go, gdy paczka nie ma wydawcy albo gdy nie da się uruchomić PowerShella, więc podpis sprawdza własny kod (`podpis-windows.ts`). Pytanie o wersję nie zawiera numeru instalacji. Pilnuje tego `e2e/instalator/aktualizacja.test.ts`, co noc, z lokalnym serwerem zamiast prawdziwego adresu.

Nie aktualizują się same: wersja przenośna, wersja ze Sklepu (robi to Windows) i Linux, bo AppImage nie ma podpisu, który dałoby się sprawdzić.

## Agent

Strona „Agent” działa tak jak po `npm start` ([AGENT.md](AGENT.md)): w menu pod nazwą belki albo **Pomoc, Agent**. Polecenie do skopiowania uruchamia sam program w trybie Node, więc nikt nie instaluje Node:

```sh
# macOS
ELECTRON_RUN_AS_NODE=1 /Applications/Strzemie.app/Contents/MacOS/Strzemie \
  /Applications/Strzemie.app/Contents/Resources/app.asar/dist/agent.cjs "$HOME/Library/Application Support/Strzemie"
```

- **Polecenie nie zmienia się po aktualizacji ani po ponownym starcie.** Adres i token agent czyta z `agent.json` w katalogu danych. To inny token niż ten, którym okno rozmawia z serwerem.
- **Port zostaje ten sam**, dopóki agent jest włączony, więc działa też połączenie adresem. Gdy ktoś zajmie port, program bierze inny i robi nowy token, bo stary mógł trafić do tego, kto zajął port.
- **Agent najpierw sprawdza, kto odpowiada.** Wysyła losową liczbę, a Strzemię odsyła jej skrót HMAC z tokenem i portem (`dowod.ts`). Dopiero wtedy idzie token i polecenie. Klient, który łączy się samym adresem, tego nie potrafi, dlatego na wspólnym komputerze lepsze jest polecenie.
- **Wersja przenośna, AppImage i Mac przed przeniesieniem do Programów** nie mają stałej ścieżki, więc strona pokazuje tylko połączenie adresem (`agent.ts`).
- **Link od agenta** zaczyna się od `strzemie://app/` i sam uruchamia program.
- Strona rozmawia z serwerem przez `fetch` i strumień zdarzeń pod `/api`, ale nie przez WebSocket, bo własny adres go nie zna. Serwer co minutę wysyła do strumienia pusty wiersz, bo Node po pięciu minutach ciszy zrywa połączenie.

Skrypt, który nie jest agentem, dostaje adres i token otwartego programu poleceniem `dist/polaczenie.cjs`, uruchomionym tak samo. Program zapisuje je w `polaczenie.json` i usuwa przy zamknięciu.

## Gdy Electron nie potrafi się skończyć

Przy całkiem zajętym procesorze Electron na Macu i na Windowsie robi dwie rzeczy, które student zobaczy jako „program nie działa”. Pilnuje ich `e2e/instalator/zajety-procesor.test.ts`, co noc i bez podłączonego Playwrighta, bo ten podnosi oknu priorytet i ukrywa pierwszą z nich.

- **Nie rysuje ukrytego okna.** Program czekał na pierwszy rysunek, zanim pokazał okno, więc okno nie pojawiało się wcale. Teraz pokazuje je najpóźniej po 1,5 s.
- **Nie kończy się po zamknięciu okna** ([zgłoszenie 55647](https://github.com/electron/electron/issues/55647), otwarte 31.12.2026). Taki niewidoczny proces uchodziłby dalej za uruchomiony program i następny dwuklik nie otwierałby okna, więc program sam oddaje blokadę „jeden program naraz”, gdy tylko zamknie bazę. Na Macu, gdy strona potwierdzi, że wszystko jest w bazie, program kończy się też od razu, bez porządków Electrona (`koniec.ts`).

## Pomiary

MacBook z M4 Max, 31.12.2026, zapisana wcześniej belka, ekran o podwójnej gęstości.

| | Aplikacja | `npm start` |
| --- | --- | --- |
| Od uruchomienia do bryły na ekranie | 1,0 s | 0,9 s do startu serwera, 0,4 s strona i czas na otwarcie przeglądarki |
| Pierwsze uruchomienie po zainstalowaniu | około 2,5 s | budowanie strony, kilka sekund |
| Zamknięcie | 0,1 do 0,2 s | |
| Pamięć razem z kartą graficzną | 744 MB | 752 MB z przeglądarką |
| w tym serwer | 28 MB | 192 MB |

Czas liczy się od uruchomienia pliku programu, bez Findera. Najwięcej pamięci bierze bryła na karcie graficznej, w obu wersjach.

## Czego nie sprawdziliśmy

- **Windows okiem człowieka.** Instalację, zapis, aktualizację i odinstalowanie sprawdza automat na maszynie GitHuba. Ostrzeżenia SmartScreen, wersji przenośnej i płynności na zwykłym laptopie nie widział nikt.
- **Mac z procesorem Intela.** Paczka się buduje, ale nikt jej nie uruchomił.
- **Dwuklik w Finderze.** Program uruchamialiśmy wprost z pliku, 120 razy pod rząd bez awarii.
- **Okno wydruku systemu i skróty z prawdziwej klawiatury.** Testy chodzą bez okna na ekranie.

### Pięć minut na Windowsie

Reszty pilnują testy. To musi zobaczyć człowiek:

1. Pobierz instalator przeglądarką i uruchom go. Zapisz, co pokazał SmartScreen.
2. Skrót „Strzemię” ma ikonę, a program otwiera się bez pustego okna po drodze.
3. Obróć bryłę myszą. Ma się ruszać płynnie.
4. **Plik, Zapisz do pliku.** Otwiera się okno Windows, a nazwa ma polskie litery. Potem prawy przycisk na tym pliku, **Otwórz za pomocą**, Strzemię.
5. Zmień siłę i naciśnij Ctrl+Z. Ma cofnąć jeden krok, nie dwa. W polu z nazwą belki Ctrl+Z cofa litery.
6. **Plik, Drukuj.** Notka ma mieć jedną kartkę A4 bez uciętych brzegów.
7. Uruchom wersję przenośną z pendrive'a. Obok ma powstać `Strzemie-dane`. Zapisz, ile trwa start.

## Zanim ktoś to opublikuje

- Repozytorium nie ma licencji, a paczka zawiera cudze biblioteki na licencji MIT, których teksty trzeba dołączyć. Licencje Electrona i Chromium już w niej są.
- „Skopiuj link” daje w aplikacji adres `strzemie://app/#…`, który otworzy się tylko tam, gdzie jest Strzemię. Gdy powstanie publiczna strona, link powinien prowadzić na nią (`adresLinku` w `aplikacja/web/src/api/link.ts`).
