# Weryfikacja śniegu i wiatru

Python losuje 160 hal (ziarno 20261230) i liczy je bez silnika. Współczynniki i pola bierze z biblioteki eurocodepy, a polskie wzory z załączników krajowych ma wpisane od nowa. Nie zna prętów: siły działają na ściany i dach w przestrzeni, a wynikiem jest wypadkowa i jej moment. Po stronie programu ten sam schemat idzie na ramę portalową, a porównujemy reakcje jej podpór. Tak sprawdzają się naraz ciśnienie, granice pól, znaki i położenie obciążeń na prętach.

```
cd weryfikacja/klimat && uv run klimat.py   # odniesienie.json, kilka sekund
cd weryfikacja/klimat && uv run momenty.py  # momenty.json
npx tsx weryfikacja/klimat/porownaj.ts      # z katalogu głównego
npx tsx weryfikacja/klimat/porownaj-momenty.ts
npx tsx weryfikacja/klimat/porownaj.ts --id H017
```

`momenty.py` idzie dalej: od miasta przez strefy i obciążenia do momentu w ryglu. Strefy sześciu miast ma przepisane z map osobno, ramę liczy własną metodą elementów skończonych, a obwiednię składa z wypisanych kombinacji. `porownaj-momenty.ts` porównuje to z programem.

Kod wyjścia: 0 = zgodne, 1 = przekroczona tolerancja, wielkość bez porównania albo schemat, który ma tylko jedna strona.

| Wielkość | Porównań | Największa odchyłka | Tolerancja |
|---|---:|---:|---:|
| ciśnienie szczytowe, oba sposoby | 136 | < 0,00001% | 0,01% |
| wiatr na dachu w 12 miejscach | 28 128 | 0,021% | 0,05% |
| wiatr: siła pozioma, pionowa i moment | 7032 | 0,005% | 0,05% |
| śnieg: siła pozioma, pionowa i moment | 1221 | < 0,00001% | 0,1% |
| moment w ryglu od każdego układu, 6 hal | 276 | 0,002% | 0,1% |
| obwiednia momentu w ryglu, 6.10a i 6.10b | 12 | 0,002% | 0,1% |

Są tu wszystkie strefy i tereny, dachy od 0° do 70°, attyki, ramy skrajne i środkowe oraz brak korelacji. 24 hale mają 15 m albo więcej i sprawdzają, że program odmawia.

## Co zmieniło się po pierwszym porównaniu

1. **Tolerancja wiatru** była 0,01%. Biblioteka zaokrągla c_pe do czterech cyfr, a to daje do 0,021%, więc jest 0,05%.
2. **Pole I przy spadku od 5° do 15°**, gdy połać zawietrzna nie jest ssana. Biblioteka interpoluje tam między −0,6 i +0,0, a uwaga 2 pod tablicą 7.4a pozwala na to tylko w obrębie jednego znaku. `klimat.py` bierze więc 0, jak program. To jedyna zmieniona liczba z biblioteki. Bez tej zmiany wypadkowe tych schematów różnią się do 30%.

## Czego to nie sprawdza

- Śniegu na dachu jednospadowym i wiatru na taki dach do 5°. Są w testach pakietu.
- Danych wspólnych: gdyby załącznik krajowy był źle odczytany, błąd byłby po obu stronach. Przed tym chronią przykłady Politechniki Wrocławskiej w `pakiety/klimat/testy/przyklady.test.ts`.
