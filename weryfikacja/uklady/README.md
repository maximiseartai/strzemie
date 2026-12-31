# Weryfikacja ram i kratownic

Układy losuje i liczy Python, silnik widzi je dopiero w porównaniu. Osie prętów, znaki, stopień niewyznaczalności i to, czy układ stoi, `uklady.py` wyprowadza od nowa z opisu dokumentu.

```
cd weryfikacja/uklady && uv run uklady.py    # odniesienie.json, ok. 30 s, ziarno 20261230
npx tsx weryfikacja/uklady/porownaj.ts       # z katalogu głównego, ok. 2 s
npx tsx weryfikacja/uklady/porownaj.ts --uklad R3-07
```

Kod wyjścia: 0 = zgodne, 1 = przekroczona tolerancja albo wielkość bez porównania.

| Zestaw | Ile | Co w nim jest | Z czym |
|---|---:|---|---|
| `stoja` | 231 | ramy i kratownice, płaskie i przestrzenne. Przeguby, sprężyny, osiadania, obrócone przekroje, siły i trapezy w dowolnym miejscu i kierunku. 53 statycznie wyznaczalne | PyNite i OpenSees |
| `dodatkowe` | 60 | podpory pod kątem, połączenia podatne, łączniki węzłów, podatność na ścinanie | OpenSees |
| `leza` | 200 | układy, które nie stoją | rząd macierzy więzi, numpy |

| Wielkość | PyNite 3.4.0 | OpenSees 3.8.0 | Tolerancja |
|---|---:|---:|---:|
| przesunięcia węzłów | 0,00004% | 0,024% | 0,1% |
| obroty węzłów | 0,00004% | 0,007% | 0,1% |
| reakcje | 0,0003% | | 0,1% |
| siły na końcach prętów | | 0,011% | 0,1% |
| momenty na końcach prętów | | 0,003% | 0,1% |
| N, V, M, T w środku pręta | 0,0004% | | 0,1% |
| ugięcie w środku pręta | 0,00005% | | 0,1% |
| stopień niewyznaczalności, 291 układów | 0 | | 0 |
| czy stoi (491) i ile więzi brakuje (200) | 0 | | 0 |

Procent największej wartości w układzie. Tolerancje są te same co dla belek i ustalono je przed pierwszym porównaniem. Różnica z OpenSees to przybliżenie trapezu paskami, zob. niżej.

## Obwiednia kombinacji

```
cd weryfikacja/uklady && uv run obwiednia.py       # obwiednia.json, ok. 7 s, ziarno 20261231
npx tsx weryfikacja/uklady/porownaj-obwiednia.ts   # z katalogu głównego, ok. 1 s
```

40 losowych ram: od jednej do trzech naw, jedno albo dwa piętra, dach płaski albo ze spadkiem. Stałe, użytkowe na każdym ryglu, trzy układy śniegu i dwa wiatru, które się wykluczają, w co trzeciej rama krzywa w obie strony. Siły każdej części liczy PyNite, a Python wypisuje wszystkie 69 312 kombinacji i bierze z nich najmniejszą i największą siłę. Silnik wybiera najgorszy układ wprost, bez wypisywania. W 17 490 miejscach różnica nie przekracza 0,0001% największej siły w ramie, przy tolerancji 0,1%.

## Pułapki bibliotek

Pierwsze porównanie wykazało różnice. Każdą sprawdzono na belce ze wzorem zamkniętym i przyczyna leżała w użyciu biblioteki:

- **OpenSees 3.8** z obciążenia trapezowego czyta tylko pierwszą wartość. Dostaje je jako 120 równomiernych pasków.
- **OpenSees 3.8** stosuje zwolnienia `-releasez` i `-releasey` tylko do obciążenia równomiernego na całej długości. Przy sile i obciążeniu częściowym liczy pręt utwierdzony. Przegub jest więc osobnym węzłem ze sprężynami.
- **OpenSees 3.8**: belka Timoszenki przyjmuje tylko obciążenie równomierne na całej długości.
- **PyNite 3.4** łączy pręt z każdym węzłem, który na nim leży, także z obcym. Takich prętów nie losujemy.
- **PyNite 3.4** w tablicach sił chce punktów rosnąco.

Jeden błąd był w silniku: układ L132 z pierwszego losowania uznał za stojący, bo po drodze zebrała się niedokładność większa od progu. Od tej pory podejrzany ruch ma liczoną energię.

## Czego to nie sprawdza

- Temperatury. Sprawdzają ją wzory zamknięte, zadanie z wykładu i praca wirtualna w `pakiety/uklady/testy`.
- Sił i trapezów w środku pręta podatnego na ścinanie. Sprawdza je praca wirtualna i podział pręta na dwa.
- Przekrojów bez osi symetrii. Sprawdza je zgodność z silnikiem belek.
- Prawie chwiejnych układów o przemieszczeniach powyżej 1 m.
