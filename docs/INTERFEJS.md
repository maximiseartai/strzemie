# Interfejs Strzemienia

Podstawa: [research/04](../research/04-narzedzia-ui.md) część 7 (układ, interakcje, wymiary, zaokrąglenia) i [research/05](../research/05-glosy-branzy.md) (decyzje 1 do 18).
Obowiązują w całości, poza zmianami poniżej. Przy sprzeczności wygrywa ten plik.

## Zmiany względem rekomendacji

| Temat | Decyzja | Powód |
| --- | --- | --- |
| Widok startowy | `3D`: sama bryła, bez schematu i bez wykresu | Zleceniodawca stawia bryłę na pierwszym miejscu, a dwa rysunki tej samej belki to tłok. Schemat należy do wykresów, bo dzieli z nimi oś x |
| Kolory wykresów | M, V, T i ugięcie mają stałe kolory z `tokeny.css`. E_d ciągła w kolorze wielkości, R_d przerywana w `--tekst-2` | Kolor łączy wykres i tabelę przekroju. Zestaw przeszedł test daltonizmu na wszystkich parach |
| Rozciąganie i ściskanie | `--rozciaganie` pomarańczowy, `--sciskanie` niebieski | Czerwony znaczy tylko przekroczenie |
| Rzeczy do chwycenia | Tylko one są w kolorze `--chwyt` | Użytkownik od razu widzi, co może ruszyć |
| Spełnione | Nie ma koloru. Kolor pojawia się dopiero przy granicy i po przekroczeniu | Ekran bez problemów jest spokojny, a czerwony od razu widać |
| Zapis | Dzieje się sam, 1,2 s po ostatniej zmianie. Nagłówek pokazuje stan, nie przycisk | Nikt nie traci pracy i nie musi o niej pamiętać |
| Próba do zniszczenia | Osobny widok, nie dodatek | Pokazuje kolejność: rysa, uplastycznienie, zniszczenie. Pozwala porównać program z badaniem laboratoryjnym |
| Dobór zbrojenia | Jest, jako podpowiedź przy niespełnionym warunku, z uzasadnieniem. Nigdy nie zmienia belki sam | Projektant go potrzebuje, a student widzi skutek po zastosowaniu i może cofnąć |
| Motyw ciemny | Poza pierwszą wersją | Mniej, ale dopracowane |

## Stopniowe odsłanianie

Najważniejsza zasada, nadrzędna wobec reszty tego pliku i research/04. Zleceniodawca ocenił pierwszą wersję jako zbyt tłoczną.
Osoba, która otwiera program pierwszy raz, ma zobaczyć belkę, obciążenie i jedną odpowiedź. Reszta pojawia się, gdy o nią poprosi.

| Poziom | Co widać | Jak się tam dochodzi |
| --- | --- | --- |
| 0, po otwarciu | Bryła z obciążeniami, jedno zdanie: czy wytrzyma i z jakim zapasem, pięć wierszy danych z bieżącą wartością | nic nie trzeba robić |
| 1, jedno pytanie | Lista warunków z procentem, jedna grupa danych, przekrój z naprężeniami, wykresy | jedno kliknięcie w rzecz, której dotyczy pytanie |
| 2, dlaczego | Wzory i podstawienia, tabele prętów i sił, odkształcenia, wartości wzdłuż belki, rzadziej zmieniane pola | drugie kliknięcie |
| 3, dla specjalisty | Stany obciążeń, współczynniki, kombinacje, warunki konstrukcyjne, tabela wyników | `Menu`, `Dla specjalisty` |

- Na jednym ekranie jest jedna główna rzecz. Reszta jej ustępuje rozmiarem i miejscem.
- Element, bez którego początkujący nadal rozumie ekran, nie należy do poziomu 0.
- Nic nie ginie: każda funkcja zostaje, ale schowana ma widoczne, przewidywalne wejście.
- Przekroczony warunek zawsze przebija się na poziom 0: z nazwą, miejscem i przyciskiem, który otwiera rzecz do zmiany.
- To, co belki nie dotyczy, nie istnieje na ekranie. Skręcanie pojawia się dopiero wtedy, gdy coś ją skręca, a nowe grupy warunków (pożar, zmęczenie) dopiero po włączeniu.
- Ta sama liczba stoi na ekranie w jednym miejscu.
- Podpis pomocniczy to znak, że układ nie działa. Najpierw popraw układ.

### Trzy polecenia zleceniodawcy

Obowiązują przy każdej zmianie interfejsu, nie tylko przy sprzątaniu.

1. Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout.
2. Remove the 75% of this UI that's agent slop.
3. Open every page in Chrome and screenshot it. List the 5 biggest hierarchy and density problems first. One spacing scale, one type scale, max 5 color tokens, nothing outside them. No gradients. Screenshot at 1440 and 390, fix what looks off.

Pięć tokenów koloru dotyczy interfejsu. Mapa ciepła, naprężenia i serie wykresów to dane: mają osobne kolory, jak najmniej, i tylko tam gradient ma sens (legenda mapy).

## Układ

```
nazwa projektu        3D  Wykresy  Obliczenia                  cofnij  Menu
Belka wytrzyma,    |
zapas 37%          |
                   |
Belka      6,00 m  |              bryła                      | panel
Przekrój  300×500  |                                         | na życzenie
...                |                       Wytężenie 0 ▬ 100% |
```

Jedno tło na wszystko. Kolumnę od bryły dzieli odstęp, nie linia. Linię ma tylko panel, bo leży na bryle.

| Miejsce | Co tam jest | Zasady |
| --- | --- | --- |
| Nagłówek | Nazwa, stan zapisu, zakładki, cofnij, `Menu` | Stan zapisu i cofanie pojawiają się po pierwszej zmianie. Projekty, przykłady, notka i strony dodatkowe są w menu |
| Odpowiedź | Jedno zdanie, po kliknięciu lista warunków | „Nie wytrzyma” mówimy tylko o nośności. Za duże ugięcie to „wytrzyma, ale za bardzo się ugnie”. Klik w warunek prowadzi do jego obliczeń |
| Dane | Pięć wierszy, otwarta najwyżej jedna rzecz: grupa albo lista warunków | Podkreślona wartość znaczy, że da się ją zmienić. Klik w rzecz na bryle lub schemacie otwiera jej grupę |
| Bryła | Etykiety obciążeń, uchwyt przekroju, jedna kontrolka z legendą | Obciążenia i podpory przeciąga się wprost, także za etykietę. Mapy, skala ugięcia i kamera są w tej jednej kontrolce |
| Panel | Przekrój albo rzeczy dla specjalisty | Wysuwa się z brzegu, kamera odsuwa belkę. Przecięcie belki jest w panelu przekroju |

Od 1100 px panel stoi z prawej, od 768 px pod bryłą. Na telefonie pod bryłą jest jedno miejsce: dane, otwarta grupa albo panel. Zakładki są na dole.

Klik w belkę otwiera przekrój, klik w pręt przekrój i edycję pręta. Na telefonie pręt jest cieńszy niż palec, więc dotknięcie belki otwiera przekrój, a pręt wybiera się w nim.

### Klawiatura

Tab przechodzi przez etykiety obciążeń i podpór na bryle: strzałki przesuwają (Shift 0,5 m, Alt 1 cm), Enter otwiera edycję, Delete usuwa. Enter na uchwycie otwiera przekrój. Esc cofa po jednym poziomie: panel, zaznaczenie, grupa.

## Strony i widoki

1. **3D**: bryła. Nic poza nią.
2. **Wykresy**: schemat z przeciąganiem, a pod nim M, V, T i ugięcie, z nośnością lub granicą. T tylko przy skręcaniu.
3. **Obliczenia**: warunki, które dotyczą belki, jeden pod drugim. Po otwarciu wzór, podstawienie, wynik i punkt normy. Warunki konstrukcyjne są zwinięte.
4. **Próba** (jeszcze pusta): suwak obciążenia od zera do zniszczenia, bryła z rysami, krzywa obciążenie-ugięcie ze zdarzeniami.

Z menu: `Szybki algorytm` (jeszcze pusty): wynik uproszczony obok dokładnego dla bieżącej belki, zestaw przykładów, błąd na przykładach, których algorytm nie widział, czas obliczeń, treść algorytmu.
`Sprawdzenie` (jeszcze puste): przykłady z literatury i prawdziwe badania laboratoryjne, wartość źródłowa, wartość programu, różnica. Dane z testów, nie wpisane ręcznie.

Zakres obliczeń, czyli czego program nie sprawdza, stoi tylko w drukowanej notce, przy założeniach. Na żadnym ekranie.

### Gdzie wpiąć nowe rzeczy

| Rzecz | Miejsce |
| --- | --- |
| Nowa zakładka albo strona | `powloka/widoki.ts`. Moduł z polem `pusty` nie ma wejścia, po zbudowaniu widoku pole się usuwa |
| Pękająca belka | `useWidok.setState({ pekniecie: { zdanie, odtworz } })`. Odpowiedź pokaże zdanie i przycisk „Obejrzyj od początku”. `null` przywraca zwykłą odpowiedź |
| Nowe sprawdzenie w silniku | Pojawia się samo na liście warunków i w Obliczeniach, gdy jego status jest inny niż `nieDotyczy`. Nowa grupa wymaga nazwy w `obliczenia/index.tsx` i wagi w `powloka/werdykt.ts`, kompilator o tym przypomni |
| Rzecz do zmiany przy przekroczeniu | `coZmienic` w `powloka/werdykt.ts` |
| Kilka przekrojów, naprężenia styczne, porównanie | Panel przekroju: `przekroj/index.tsx`. Kolumna naprężeń stycznych obok σ na poziomie 1 tylko wtedy, gdy ścinanie jest istotne, reszta pod „Szczegóły” |
| Siła podłużna, cięgna | Siła: rodzaj w „Dodaj obciążenie”. Cięgna: element w grupie Zbrojenie, widoczny dopiero po dodaniu |

## Podział plików w `aplikacja/web/src`

| Katalog | Zawartość |
| --- | --- |
| `styl/`, `ui/`, `format.ts`, `os-x.ts`, `stan/` | fundament wspólny |
| `powloka/` | nagłówek, układ, odpowiedź z listą warunków, panel dla specjalisty, spis widoków |
| `api/` | zapis, projekty, konflikt wersji, powiadomienia |
| `dane/` | lista danych belki i założenia normowe |
| `schemat/`, `wykresy/` | schemat z przeciąganiem i wykresy na wspólnej osi |
| `scena/` | bryła 3D |
| `przekroj/`, `obliczenia/` | przekrój z naprężeniami, ślad obliczeń |
| `proba/`, `algorytm/`, `sprawdzenie/`, `notka/` | pozostałe widoki |

Każdy moduł wystawia jeden komponent z `index.tsx` i ma własny plik `*.module.css`. Moduły nie importują się nawzajem, rozmawiają przez `stan/`. Składa je `powloka/`.

## Zasady wspólne

- Skala pozioma tylko z `os-x.ts`. Nikt nie liczy `x → px` po swojemu.
- Liczby tylko przez `format.ts`. Wartość nieskończona lub NaN to `–` z powodem.
- Teksty krótkie, zwykłym językiem, zdaniami. Bez wersalików jako stylu, bez ozdobników. Przycisk mówi, co zrobi.
- Dane się nie animują. Listy rosną spod klikniętego wiersza, menu z przycisku, panel wysuwa się z brzegu, 180 do 240 ms, i każdy ruch da się zawrócić w połowie, według tokenów i skilla emil-design-eng, zawsze z wariantem `prefers-reduced-motion` i `:hover` tylko dla myszy.
- Każda rzecz dostępna myszą jest dostępna z klawiatury. Fokus jest widoczny.
