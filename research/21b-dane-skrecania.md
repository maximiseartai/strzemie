# 21b. Czy błąd skręcania bierze się z danych

Stan na 30.12.2026. Uzupełnia [rozdział 21](21-dokladnosc-przewidywania.md). Poprawki: [poprawki-badan.json](dane/poprawki-badan.json).

Liczby są dla modelu z main (750a020), czyli sprzed zmian z hill climbu skręcania. Najpierw zapisałem ustalenia, potem liczyłem.

## 1. Wynik

1. **U Ibrahima dane były błędne, ale nie tak, jak wyglądało.** Otulina 30 i 45 mm liczy się do osi pręta podłużnego. Oś strzemion leży 20 i 35 mm od krawędzi, a u nas było 16 i 31.
2. **Ważniejszy jest beton Ibrahima.** Badano kostki, a wpisano walec. Ta poprawka zmniejsza błąd serii z 68 do 49%, a grupy z 14,47 do 13,97%.
3. **Model na main nie używa osi strzemion w przekroju pełnym.** Przesunięcie ich od 16 do 70 mm od krawędzi nie zmienia wyniku ani o bit. Samą poprawką otuliny nic się tu nie zyska.
4. **Reszta błędu pięciu serii nie wygląda na dane.** Ju zgadza się z pracą. Koutchoukali i Rasmussen zgadzają się z drugim zestawieniem poza jedną liczbą, a pracy Kima nie da się otworzyć.

| Wariant | Belek | Błąd | Przesunięcie |
|---|---:|---:|---:|
| Pełne, przed | 157 | 14,47% | +5,9% |
| Pełne, poprawki z prac pierwotnych | 157 | 13,97% | +5,4% |
| Pełne, poprawki i bez MT30-1.32 | 156 | 13,93% | +5,3% |
| Skrzynki, bez poprawek | 44 | 12,38% | +5,5% |

Miarka pisze „bez różnicy”: −0,50 punktu, przedział od −1,96 do 0,00.

## 2. Pięć serii o dużym błędzie

| Seria | Belek | Błąd | Źródło | Co wyszło |
|---|---:|---:|---|---|
| Ibrahim | 4 | 68% | otwarte: [artykuł autorów z 2024](https://repository.tudelft.nl/file/File_9e9c1691-ae35-421d-8332-f319997d7aaf), [rozprawa z 2019](https://etd.aau.edu.et/server/api/core/bitstreams/077a1366-c193-4a30-a1e4-58f190764709/content) | dwie poprawki |
| Ju | 4 | 20% | otwarte: [praca w repozytorium uczelni](https://nur.nu.edu.kz/handle/123456789/4433) | zgodne, jedna belka do wyłączenia |
| Rasmussen | 12 | 41% | płatne | drugie zestawienie podaje strzemiona o 9% słabsze |
| Koutchoukali | 9 | 24% | artykuł płatny, rozprawa z 1998 zamknięta | 8 z 9 belek zgodnych z drugim zestawieniem |
| Kim | 10 i 10 skrzynek | 26% i 13% | płatne | trzy momenty i jedna stal niezgodne |

Drugie zestawienie to [Haroon i in. 2021](https://doi.org/10.3390/app11104465), tablica A1. Nie jest pracą pierwotną, więc na jego podstawie nic nie poprawiam.

**Ibrahim**

- Tab. 1, s. 6 artykułu z 2024 r.: „Clear cover” 16 mm (C30) i 31 mm (C45). Do osi strzemienia fi 8 dochodzą 4 mm. Liczba 30 z nazwy to 16 + 8 + 6.
- Rozprawa, s. 20 i 21: kostki 150 mm, tab. 3-5 „Mean cube compressive strength”. Wartości 42,1 i 60,75 to te same liczby, które u nas były walcem. Przelicznik 0,8 jest taki jak w reszcie danych.
- Stal zmierzona, pręty, rozstaw 80 mm i momenty są zgodne. Rozprawa podaje momenty mniejsze o 1 do 2% niż artykuł.
- Przy C45 otulina odpadła przed osiągnięciem nośności (rozprawa, s. 36). Tego zjawiska model nie ma.

**Ju**

- Zgodne: przekrój, osie strzemion 300 × 450 mm (rys. 1), pręty, rozstaw, stal zmierzona, beton i momenty (tab. 1 i 3).
- Dwie belki, MT30-0.77 i MT40-1.32, zniszczyły się w chwili zarysowania. Ich moment niszczący to moment rysujący.
- Praca przeczy sama sobie w stali podłużnej MT40-1.89: 489,8 w tablicy, 500,4 MPa w tekście. Zostawiam tablicę.

## 3. Serie o małym błędzie

Żadnej nie dało się otworzyć u źródła. Porównałem je z drugim zestawieniem.

| Seria | Błąd | Wspólnych belek | Różnic |
|---|---:|---:|---|
| Hsu | 7,5% | 40 | 2: M6 i J3 |
| Fang | 7,1% | 16 | 1: N-12-16, fy 520 albo 420 |
| Lee | 6,3% | 7 | 0 |
| McMullen | 5,4% | 6 | 0 |

- **Hsu M6** ma u nas strzemiona co do liczby takie jak M5 (15,63 cm²/m). Drugie zestawienie podaje 18,44. Wygląda to na powieloną wartość.
- **Hsu J3:** stal podłużna 388,6 albo 339 MPa.
- Obie razem zmieniają błąd grupy o 0,01 punktu, więc nie wpływają na wnioski.

## 4. Do decyzji koordynatora

| Belki | Dowód | Propozycja |
|---|---|---|
| Ju MT30-1.32 (SK-142) | s. 8: „failed prematurely as the torsional moment was applied rapidly to the member due to the malfunction of the actuator” | wyłączyć: awaria siłownika |
| Hsu M6, J3; Fang N-12-16 | dwa zestawienia podają co innego | sprawdzić w ACI SP-18 i pracy Fanga |
| Kim H12-5-72.5 (SK-202) | fy podłużne 404 u nas i 543 w drugim zestawieniu, a oznaczenie „5” to stal około 540 MPa | sprawdzić w pracy Kima. Poprawka zwiększyłaby błąd skrzynek do 12,68% |
| Kim S10-4-72.5, S10-5-100, S10-5-90 | moment 109, 108 i 106 u nas, 105,6, 109,9 i 117,2 w drugim zestawieniu | jak wyżej |
| Rasmussen, 12 belek | strzemiona 8,73 albo 7,93 cm²/m | sprawdzić w pracy. Mniejsze pole zmienia błąd serii tylko z 41,2 na 38,6% |

**Najlepszy trop w modelu to odpadanie otuliny.** Oś strzemion nie wpływa dziś na wynik, a u Ibrahima różnica między 20 a 35 mm zmniejszyła zmierzony moment o około jedną trzecią.
