# Weryfikacja słupów, siły krytycznej i drugiego rzędu

Przekroje i ramy losuje i liczy Python programami innych autorów. Silnik widzi je dopiero w porównaniu. Położenia prętów, własności betonu, osie i znaki `slupy.py` wyprowadza od nowa z opisu dokumentu.

```
cd weryfikacja/slupy && uv run slupy.py przekroje   # slupy.json, ok. 1 min, ziarno 20261231
cd weryfikacja/slupy && uv run slupy.py ramy        # ramy.json, ok. 5 s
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
- Smukłości, imperfekcji, nominalnej krzywizny i sztywności, warunków 9.5 i długości wyboczeniowej żadna z tych bibliotek nie liczy. Sprawdzają je przykłady z książek i własności w `pakiety/silnik/testy/slup-*.test.ts` i `pakiety/uklady/testy/slup.test.ts`.
