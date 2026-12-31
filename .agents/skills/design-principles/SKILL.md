---
name: design-principles
description: Zasady, którymi rozstrzyga się spory o rachunek, ekran, dane i agenta w Strzemieniu. Czytaj przed wyborem między dwoma rozwiązaniami.
---

# Zasady projektowania

## Pierwsza zasada: shift left

Błąd, który ktoś zauważył, kończy się blokadą całej klasy, a nie samą poprawką. Kolejność: typ, reguła lintu, własność albo symulacja, test. Zdanie w dokumencie nie jest blokadą. Źródłem prawdy jest kod, a wolnego tekstu ma być jak najmniej.

## Niezmienniki

- Liczy tylko silnik. Ekran, dokument, zadanie i agent pokazują jego wynik i nie mają własnego wzoru.
- Jedno źródło każdej liczby. Tabela, wykres i sprawdzenie biorą ją z tej samej funkcji.
- Program działa w całości bez AI i bez internetu.
- „Wytrzyma” mówi tylko o tym, co sprawdzono. Obok stoi, czego nie sprawdzono.
- Każda zmiana człowieka albo agenta to jeden krok cofania.
- Stary zapis otwiera się zawsze.
- Repo jest publiczne: cudze projekty, normy, książki i nazwiska zostają poza nim.

## Gdy trzeba wybrać

- Norma przed podręcznikiem, podręcznik przed przyzwyczajeniem. Przy dwóch dopuszczalnych metodach program pokazuje obie albo mówi, którą wziął.
- Przy wątpliwości strona bezpieczna, ale nie kosztem odrzucania dobrych konstrukcji bez słowa.
- Reguła własna, której nie ma w normie, jest nazwana własną.
- Zdanie zamiast okna, wartość domyślna zamiast pytania, ruch ręką zamiast pola.
- Pomysł z innego narzędzia bierzemy, wygląd i słowa zostają nasze.
- Poprawka przyczyny zamiast wyjątku. Obejście nie wchodzi, nawet opisane.
- Powód siedzi w nazwie, typie albo teście. Kod nie ma komentarzy.
