# Weryfikacja tarcz i płyt

Zadania losuje i liczy Python, silnik widzi je dopiero w porównaniu. Wspólny jest tylko opis zadania: siatka, elementy, podpory i rozwiązywanie są inne.

```
cd weryfikacja/powierzchnie && uv run powierzchnie.py   # odniesienie.json, ok. 15 s, ziarno 20261230
npx tsx weryfikacja/powierzchnie/porownaj.ts            # z katalogu głównego, ok. 4 s
npx tsx weryfikacja/powierzchnie/porownaj.ts --zadanie P15 --gestosc 2
npx tsx weryfikacja/powierzchnie/zbieznosc.ts           # tabele z rzędem zbieżności, ok. 4 s
```

Kod wyjścia porównania: 0 = zgodne, 1 = przekroczona tolerancja albo wielkość bez porównania, 2 = nie da się porównać.

| | Tarcze, 40 | Płyty, 40 |
|---|---|---|
| Obrys | prostokąt, czworokąt, L, do dwóch otworów, także okrągłych | prostokąt, czworokąt, L, T, najwyżej jeden otwór |
| Podpory | słupy sztywne i sprężyste, wspornik, krawędź | obwód, dwie krawędzie, wspornik, krawędź i słupy, 14 płyt tylko leży |
| Obciążenia | siły i trapezy pod kątem, ciężar | na całości, siła na śladzie, ciężar |
| Element wzorca | P2 na gęstej siatce, słup jako mnożnik Lagrange'a | Argyris, wielomian piątego stopnia o ciągłych pochodnych |

| Wielkość | Zwykle | Najgorzej | Tolerancja |
|---|---:|---:|---:|
| tarcza: reakcje | < 0,00001% | 0,15% | 0,5% |
| tarcza: przesunięcia w 6 punktach | 0,09% | 0,69% | 1% |
| tarcza: naprężenia w 6 punktach | 0,5% | 2,2% | 3% |
| płyta: reakcje | < 0,00001% | 0,12% | 2% |
| płyta: ugięcia w 6 punktach | 0,2% | 1,0% | 1% |
| płyta: momenty w 6 punktach | 0,7% | 2,3% | 3% |

Procent największej wartości w zadaniu. Tolerancje zapisano przed pierwszym porównaniem i nie zmieniały się. Punkty są losowe, ale nie bliżej niż 12% wymiaru od naroży, końców podpór i sił, bo tam oba rachunki idą do nieskończoności.

## Co wykazało pierwsze porównanie

Poza tolerancją były 34 z 80 zadań. Każdą przyczynę znaleziono osobno.

W silniku:

- **Wklęsłe naroże podpartej płyty.** Węzeł nie mógł się obracać, co usztywniało całą płytę o 3%.
- **Płyta, która tylko leży.** Węzeł dotykający podpory trzymał też obrót wzdłuż krawędzi, czyli utwierdzał płytę w jednym punkcie.
- **Za rzadka siatka** przy wklęsłych i rozwartych narożach.

We wzorcu:

- **E_cm** wpisane z tablicy zaokrąglonej do 1 GPa: stałe 1,5%.
- **Podpora jako sztywna sprężyna.** We wklęsłym narożu reakcja rośnie bez końca i sprężyna 10⁷·D/L³ jest tam miękka. Ugięcie wychodziło o 17% za duże, a zagęszczanie siatki tego nie pokazywało, bo wynik był zbieżny, tylko do innego zadania. Rozstrzygnął trzeci rachunek, na elemencie Morleya. Teraz jest 10¹⁴.
- **Szukanie styku przez włączanie i wyłączanie podpór** krążyło w kółko. Zastąpiło je zadanie z nieujemnymi reakcjami, które ma jedno rozwiązanie.

## Czego to nie sprawdza

- Płyty z wpływem ścinania na ugięcie, ściany wewnątrz płyty, obciążenia na linii i na wielokącie. Pierwsze dwie mają testy ze wzorami w `pakiety/powierzchnie/testy`, ostatnie dwa nie mają niezależnego sprawdzenia.
- Momentów na samej krawędzi. Sprawdza je płyta utwierdzona w `zbieznosc.ts`.
- Zbrojenia i kratownicy. Te mają testy z książek i z samej równowagi.
