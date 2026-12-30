# Weryfikacja słupów, siły krytycznej i drugiego rzędu

Przekroje i ramy losuje i liczy Python programami innych autorów. Silnik widzi je dopiero w porównaniu. Położenia prętów, własności betonu, osie i znaki `slupy.py` wyprowadza od nowa z opisu dokumentu.

```
cd weryfikacja/slupy && uv run slupy.py przekroje   # slupy.json, ok. 1 min, ziarno 20261231
cd weryfikacja/slupy && uv run slupy.py ramy        # ramy.json, ok. 5 s
cd weryfikacja/slupy && uv run rozklad_krzywizny.py # tabela dla współczynnika c, ok. 15 s
npx tsx weryfikacja/slupy/porownaj.ts               # z katalogu głównego, ok. 3 s
npx tsx weryfikacja/slupy/porownaj.ts --id S017
```

Kod wyjścia: 0 = zgodne, 1 = przekroczona tolerancja albo wielkość bez porównania.

| Wielkość | Porównań | Z czym | Największa odchyłka | Tolerancja |
|---|---:|---|---:|---:|
| M przy danym N, cztery kierunki główne | 8006 | structuralcodes 0.8.0 | 0,053% | 0,5% |
| M przy danym N, trzy kierunki ukośne | 3759 | structuralcodes 0.8.0 | 0,040% | 0,5% |
| największa siła ściskająca | 92 | structuralcodes 0.8.0 | 0,0000% | 0,1% |
| M przy danym N | 400 | concreteproperties 0.8.0 | 0,46% | 1% |
| M przy danym N | 24 | suma po siatce włókien, numpy | 0,030% | 1% |
| mnożnik krytyczny, 80 układów | 80 | OpenSees 3.8.0 i scipy | 0,049% | 0,2% |
| przesunięcia węzłów w drugim rzędzie | 1794 | OpenSees, PDelta | 0,008% | 0,5% |
| momenty w dziewięciu miejscach pręta | 11 970 | OpenSees, PDelta | 0,073% | 0,5% |

Tolerancje ustalono przed pierwszym porównaniem i się nie zmieniły. 200 słupów to 150 prostokątów, w tym 50 z różnymi prętami na każdym boku, i 50 kół, z betonu od C20/25 do C80/95. Układy to 64 ramy płaskie i 16 słupów przestrzennych z obróconym przekrojem.

## Współczynnik c w nominalnej krzywiźnie

5.8.8.2(4) daje c = 10 zwykle, każe wziąć mniej przy stałym momencie pierwszego rzędu, a 8 podaje jako najmniejszą wartość. Tego, co pomiędzy, norma nie mówi, więc reguła jest nasza:

**c = max(8; 10 − 2,5·s)**, gdzie s to moment z obciążeń, który jest na całej wysokości słupa po tej samej stronie, podzielony przez największy moment pierwszego rzędu razem z imperfekcją.

- Przegub na końcu, zmiana strony momentu albo siła na osi: s = 0 i zostaje 10, jak w przykładach z książek.
- Imperfekcja nie powiększa stałej części, bo słup usztywniony wygina się w łuk, zerowy na końcach (rys. 5.1 a2).
- Przy takich samych momentach na obu końcach wychodzi 8, gdy są co najmniej cztery razy większe od momentu z imperfekcji, a przy mniejszych trochę więcej.

`rozklad_krzywizny.py` szuka momentu, który zniesie słup zarysowany, metodą ogólną 5.8.6, i dzieli przez niego moment z nominalnej krzywizny. Więcej niż 1 = metoda uproszczona obiecuje za dużo. 300 × 300 i 300 × 400 mm, C30/37, od 4 do 7 m, bez pełzania.

| M₀₁/M₀₂ | słupów | zawsze 10 | max(8; 10 - 2,5 s) | zawsze 8 |
|---:|---:|---:|---:|---:|
| 0 | 24 | 0,99, najwyżej 1,15 | 0,99, najwyżej 1,15 | 0,95, najwyżej 1,04 |
| 0,3 | 24 | 1,02, najwyżej 1,18 | 1,00, najwyżej 1,11 | 0,95, najwyżej 1,02 |
| 0,6 | 24 | 1,05, najwyżej 1,22 | 1,00, najwyżej 1,06 | 0,96, najwyżej 1,03 |
| 0,8 | 24 | 1,07, najwyżej 1,25 | 0,98, najwyżej 1,04 | 0,97, najwyżej 1,02 |
| 1 | 24 | 1,08, najwyżej 1,27 | 0,99, najwyżej 1,04 | 0,98, najwyżej 1,04 |

Przy stałym momencie nasza reguła jest tak samo bezpieczna jak 8, czyli najmniej, na co pozwala norma, a przy momencie, który spada do zera, jak samo 10 z normy. W słupie sprężystym, gdzie rozwiązanie jest znane dokładnie, sprawdza ją `pakiety/silnik/testy/norma-tekst.test.ts`.

## Co zmieniło się po pierwszym porównaniu

Każdą różnicę sprawdzono osobno.

1. **Silnik.** Gdy pręty po obu stronach są różne, koniec krzywej ma swój moment, a sama siła wychodzi z krzywej wcześniej. `najwiekszaSila` tego nie rozróżniała. Teraz szuka siły, przy której przekrój przestaje przenosić moment w którąkolwiek stronę.
2. **OpenSees.** Podział pręta na 8 i 16 elementów był za rzadki dla smukłych prętów, które wybaczają się same. Teraz jest 12 i 24, z usunięciem błędu malejącego z kwadratem długości elementu.
3. **structuralcodes** całkuje dokładnie tylko parabolę, n = 2. Powyżej C50/60 zastępuje krzywą łamaną i gubi do 0,6% momentu. Dla tych betonów włączone jest całkowanie po włóknach. Suma po siatce z numpy potwierdza silnik.
4. **concreteproperties** wycina pręty z betonu, więc nie mogą na siebie zachodzić. Generator tego pilnuje.

## Czego nie porównujemy

- structuralcodes kończy krzywą na skróceniu 2‰ także powyżej C50/60, choć tablica 3.1 daje tam więcej. Dla tych betonów pomijamy punkty, w których cały przekrój jest ściskany.
- concreteproperties nie zna obrotu odkształceń wokół punktu C, więc bierzemy z niego tylko punkty z osią obojętną w przekroju.
- Przy różnych prętach po obu stronach pomijamy końce krzywej, na których prosta w danym kierunku przecina ją dwa razy.
- Smukłości, imperfekcji, nominalnej krzywizny (poza c) i sztywności, warunków 9.5 i długości wyboczeniowej żadna z tych bibliotek nie liczy. Sprawdzają je przykłady z książek i własności w `pakiety/silnik/testy/slup-*.test.ts` i `pakiety/uklady/testy/slup.test.ts`.
