# Interfejs Strzemienia

Podstawa: [research/04](../research/04-narzedzia-ui.md) część 7 (układ, interakcje, wymiary, zaokrąglenia) i [research/05](../research/05-glosy-branzy.md) (decyzje 1 do 18).
Obowiązują w całości, poza zmianami poniżej. Przy sprzeczności wygrywa ten plik.

## Zmiany względem rekomendacji

| Temat | Decyzja | Powód |
| --- | --- | --- |
| Widok startowy | `3D`, a pod bryłą pasek jednego wykresu na wspólnej osi x | Zleceniodawca stawia bryłę ze zbrojeniem i mapami na pierwszym miejscu. Wykres nadal reaguje na żywo |
| Kolory wykresów | M, V, T i ugięcie mają stałe kolory z `tokeny.css`. E_d ciągła w kolorze wielkości, R_d przerywana w `--tekst-2` | Kolor łączy kafelek, wykres i bryłę. Zestaw przeszedł test daltonizmu na wszystkich parach |
| Rozciąganie i ściskanie | `--rozciaganie` pomarańczowy, `--sciskanie` niebieski | Czerwony znaczy tylko przekroczenie |
| Rzeczy do chwycenia | Tylko one są w kolorze `--chwyt` | Użytkownik od razu widzi, co może ruszyć |
| Próba do zniszczenia | Osobny widok, nie dodatek | Pokazuje kolejność: rysa, uplastycznienie, zniszczenie. Pozwala porównać program z badaniem laboratoryjnym |
| Dobór zbrojenia | Jest, jako podpowiedź przy niespełnionym warunku, z uzasadnieniem. Nigdy nie zmienia belki sam | Projektant go potrzebuje, a student widzi skutek po zastosowaniu i może cofnąć |
| Motyw ciemny | Poza pierwszą wersją | Mniej, ale dopracowane |

## Strony i widoki

Nagłówek: `Belka`, `Szybki algorytm`, `Sprawdzenie`. Z prawej cofnij, ponów, projekty, notka.

`Belka` ma stały układ: pasek wykorzystania, panel danych, schemat z obciążeniami, przekrój. Zmienia się tylko środek pod schematem:

1. **3D**: bryła, mapa kolorów, legenda, pasek wykresu.
2. **Wykresy**: M, V, T, ugięcie jeden pod drugim, z nośnością lub granicą.
3. **Próba**: suwak obciążenia od zera do zniszczenia, bryła z rysami, krzywa obciążenie-ugięcie ze zdarzeniami.
4. **Obliczenia**: każdy warunek jako wzór, podstawienie, wynik i punkt normy.

`Szybki algorytm`: wynik uproszczony obok dokładnego dla bieżącej belki, zestaw przykładów, błąd na przykładach, których algorytm nie widział, czas obliczeń, treść algorytmu.
`Sprawdzenie`: przykłady z literatury i prawdziwe badania laboratoryjne, wartość źródłowa, wartość programu, różnica. Dane z testów, nie wpisane ręcznie.

## Podział plików w `aplikacja/web/src`

| Katalog | Zawartość |
| --- | --- |
| `styl/`, `ui/`, `format.ts`, `os-x.ts`, `stan/` | fundament wspólny |
| `powloka/` | nagłówek, układ, pasek wykorzystania, projekty |
| `dane/` | panel danych belki |
| `schemat/`, `wykresy/` | schemat z przeciąganiem i wykresy na wspólnej osi |
| `scena/` | bryła 3D |
| `przekroj/`, `obliczenia/` | przekrój z ε i σ, ślad obliczeń |
| `proba/`, `algorytm/`, `sprawdzenie/`, `notka/` | pozostałe widoki |

Każdy moduł wystawia jeden komponent z `index.tsx` i ma własny plik `*.module.css`. Moduły nie importują się nawzajem, rozmawiają przez `stan/`.

## Zasady wspólne

- Skala pozioma tylko z `os-x.ts`. Nikt nie liczy `x → px` po swojemu.
- Liczby tylko przez `format.ts`. Wartość nieskończona lub NaN to `–` z powodem.
- Teksty krótkie, zwykłym językiem, zdaniami. Bez wersalików jako stylu, bez ozdobników. Przycisk mówi, co zrobi.
- Dane się nie animują. Animują się naciśnięcia, dymki, listy, panele i okna, według tokenów i skilla emil-design-eng, zawsze z wariantem `prefers-reduced-motion` i `:hover` tylko dla myszy.
- Każda rzecz dostępna myszą jest dostępna z klawiatury. Fokus jest widoczny.
