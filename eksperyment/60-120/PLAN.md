# Plan: ile belek model musi zobaczyć

Krok 8 z [pierwszego planu](../PLAN.md). Zleceniodawca zgodził się 30.12.2026 na pełną wersję, czyli na najwyżej 41 zapytań do modelu.
Plan powstał przed pierwszą próbą. Jego skrót SHA-256 jest w `skroty.json` i od tej chwili plan się nie zmienia.
Skrypty czytają liczby z bloku `plan`, a polecenia z pierwszego planu.

## Pytanie

Czy kod wariantu A będzie tak samo dobry, gdy model zobaczy 60 albo 120 belek zamiast 240?

Wynik może zaskoczyć w obie strony. Model zna Eurokod 2 z pamięci, więc 60 belek może wystarczyć do odczytania współczynników. Ale w pierwszych 60 belkach jest tylko 8 takich, w których stal nie płynie, w 120 jest ich 14, a w 240 jest 30, więc łatwiej przeoczyć ten warunek.

## Liczby

```json plan
{
  "model": "claude-opus-5-5",
  "wysilek": "high",
  "prob": 5,
  "poprawek": { "A60": 3, "A120": 3 },
  "wyjatki": { "A60-5": 2, "A120-5": 2 },
  "zapytan": 41,
  "odniesienie": { "katalog": "..", "zamrozenie": "c739e36931e93077a3f8cfada246423ec6c4e9faee8562e5c1a4717a2139b220", "wariant": "A" },
  "ziarna": { "pokazowy": 1001, "sprawdzajacy": 2002, "kalibracyjny": 2003 },
  "zbiory": {
    "pokazowy": [{ "zakres": "podstawowy", "liczba": 216 }, { "zakres": "trudny", "liczba": 24 }],
    "sprawdzajacy": [{ "zakres": "podstawowy", "liczba": 200 }],
    "kalibracyjny": [{ "zakres": "podstawowy", "liczba": 200 }],
    "testowy": [{ "zakres": "podstawowy", "liczba": 2000 }],
    "poza_zakresem": [{ "zakres": "poza_zakresem", "liczba": 1000 }],
    "trudny": [{ "zakres": "trudny", "liczba": 300 }]
  },
  "progi": {
    "m_rd_knm": { "mape": 3, "p95": 8, "niebezpieczneOPonad5": 0.5, "najgorszy": 10, "mapeBezpieczna": 5 },
    "v_rd_kn": { "mape": 2, "p95": 10, "niebezpieczneOPonad5": 0.5, "najgorszy": 10, "mapeBezpieczna": 5 },
    "t_rd_knm": { "mape": 8, "p95": 20, "niebezpieczneOPonad5": 0.5, "najgorszy": 10, "mapeBezpieczna": 15 },
    "w_k_mm": { "mape": 10, "p95": 20, "niebezpieczneOPonad5": 2, "najgorszy": 15, "mapeBezpieczna": 20 },
    "f_mm": { "mape": 10, "p95": 25, "niebezpieczneOPonad5": 2, "najgorszy": 15, "mapeBezpieczna": 20 }
  }
}
```

`A60` to wariant A z tabelą 60 belek, `A120` z tabelą 120 belek, a `A240` to zamrożony kod A z pierwszego eksperymentu.

## Co się zmienia, a co nie

| Rzecz | Wartość |
| --- | --- |
| Wariant | A, bo miał najmniejszą karę przed testem |
| Belki pokazane modelowi | pierwsze 60 i pierwsze 120 ze zbioru `pokazowy` pierwszego eksperymentu. W każdym takim kawałku co najmniej 10% to belki, w których stal nie płynie |
| Polecenie | to samo, zmienia się tylko liczba przypadków w pierwszym zdaniu i tabela |
| Model, wysiłek, argumenty | bez zmian |
| Próby i poprawki | po 5 prób, najwyżej 3 poprawki, a w próbie 5 każdego rozmiaru najwyżej 2 |
| Wybór kodu i progi | bez zmian: najmniejsza kara na zbiorze sprawdzającym |
| Zbiory sprawdzający i kalibracyjny | nowe ziarna, bo wyniki na starych są już znane |
| Współczynnik k | liczony tak samo, dla wszystkich kodów na nowym zbiorze kalibracyjnym, także dla A240 |
| Test | nowe 2000, 1000 i 300 belek, z ziarnem z nowego skrótu, bez przekrojów, które były w którymkolwiek zbiorze pierwszego eksperymentu |
| Silnik | commit `2f175fe`. Wszystkie 3940 belek pierwszego eksperymentu wychodzą z niego bez różnic |

## Zapytania

Zapytanie to jedno uruchomienie pustej sesji. Każde rozpoczęte się liczy, także przerwane. Nie liczy się tylko takie, które serwer odrzucił, zanim model zaczął pisać: z powodu limitu użycia albo przeciążenia. Dziennik jest w `zapytania.tsv`, a skrypt odmawia, gdy było ich już 41.

| Część | Zapytań |
| --- | ---: |
| Kontrola pustej sesji | 2 |
| 60 belek: 4 próby po 1 kodzie i 3 poprawkach, 1 próba z 2 poprawkami | do 19 |
| 120 belek: tak samo | do 19 |
| Zapas na przerwaną sesję | 1 |
| **Razem** | **do 41** |

Propozycja zakładała jedno zapytanie kontrolne i po 20 na rozmiar. Kontrola poszła dwa razy przez pomyłkę: miała trafić do lokalnej atrapy, a trafiła do modelu. Żeby nie przekroczyć zgody, próba 5 ma w obu rozmiarach o jedną poprawkę mniej. Skrócenie jest takie samo dla 60 i 120 belek i zapisane, zanim powstał jakikolwiek kod.

- Najwyżej 5 sesji naraz, próby 60 i 120 belek na przemian.
- Przy limicie użycia czekamy na jego odnowienie. Modelu ani wysiłku nie zmieniamy.
- Przerwaną sesję powtarzamy, dopóki starczy zapytań. Gdy ich zabraknie, próba kończy się na rundzie, którą ma.
- Odpowiedzi nie losujemy ponownie, a kodu nikt nie poprawia.

## Jak czytamy wynik

Dla każdego rozmiaru zadajemy dwa pytania. Granice są ustalone przed próbami.

**1. Czy wybrany kod jest tak samo dobry?** Porównujemy średnią karę na zbiorze `testowy` z karą kodu A240 na tych samych belkach. Kara to średni błąd z pięciu wielkości, po niebezpiecznej stronie liczony potrójnie.

- do 1,25 raza kary A240: kod uznajemy za tak samo dobry,
- więcej niż 1,25 raza: gorszy,
- mniej niż 0,8 raza: lepszy.

Granica 25% jest umowna. Przy 240 belkach druga w kolejności próba miała karę o 42% większą od najlepszej, więc mniejszych różnic i tak nie da się przypisać liczbie belek.

**2. Czy to sprawa liczby belek, czy przypadku?** Porównujemy próby, a nie tylko wybrane kody. Z każdej próby bierzemy najlepszą rundę i liczymy jej karę na nowym zbiorze kalibracyjnym, którego wyników nie dostał żaden autor. Potem zestawiamy każdą próbę danego rozmiaru z każdą próbą z 240 belek, razem 25 par. Parę wygrywa mniejsza kara. Próba bez działającego kodu przegrywa z działającą, a dwie takie próby remisują i każda dostaje pół punktu.
Gdy jedna strona zbierze co najmniej 23 punkty z 25, różnicę przypisujemy liczbie belek. Samym przypadkiem taki wynik wychodzi rzadziej niż raz na 30 razy.

| Kod w teście | Pary | Co piszemy |
| --- | --- | --- |
| tak samo dobry | 22,5 lub mniej | nie widać różnicy, co nie dowodzi, że jej nie ma |
| tak samo dobry | co najmniej 23 | wybrany kod jest tak samo dobry, ale zwykła próba wypada inaczej |
| gorszy albo lepszy | 22,5 lub mniej | wybrany kod jest gorszy (lepszy), ale mógł to być przypadek |
| gorszy albo lepszy | co najmniej 23 po tej samej stronie | kod jest gorszy (lepszy) z powodu liczby belek |
| gorszy albo lepszy | co najmniej 23 po przeciwnej stronie | wyniki sobie przeczą, podajemy oba bez werdyktu |

**Gdy przy danym rozmiarze działają mniej niż 3 próby z 5, na pierwsze pytanie nie odpowiadamy.** Podajemy wtedy liczby i piszemy, że prób było za mało.

Bez wpływu na ten werdykt podajemy też błędy osobno dla każdej wielkości, spełnione progi, najgorsze belki i wynik zginania na zbiorze `trudny`, bo to tam widać przeoczony warunek ze stalą, która nie płynie.

## Przebieg

`STRZEMIE_EKSPERYMENT` wskazuje ten katalog. Skrypty są te same co w pierwszym eksperymencie.

1. `przygotuj.ts`: zbiory, polecenia i skróty.
2. `uruchom-probe.ts A60 1 0`, a po każdej odpowiedzi `sprawdz-probe.ts A60 1 0`.
3. `zamroz.ts`: wybór kodu, współczynniki k i skrót, z którego bierze się ziarno testu.
4. `test-koncowy.ts`: jedna ocena obu nowych kodów i A240. Drugie uruchomienie jest zablokowane.

Skrypty i silnik działają podczas całego przebiegu na zamrożonej kopii kodu, żeby równoległa praca nad programem nie zmieniła wzorca.

## Czego to nie pokaże

- Pięć prób na rozmiar wystarczy do zauważenia dużej różnicy, nie małej. W eksperymencie z 240 belkami najgorsza działająca próba A miała karę 1,7 raza większą od najlepszej.
- Próby z 240 belek dostawały poprawki na innym zbiorze sprawdzającym i wszystkie miały ich do trzech.
- Nie rozstrzygnie, ile model bierze z danych, a ile z pamięci. Do tego trzeba by danych policzonych z celowo zmienionymi współczynnikami, na przykład γ_C = 1,7.
