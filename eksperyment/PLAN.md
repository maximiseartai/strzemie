# Plan eksperymentu: prosty algorytm nośności belek napisany przez LLM

Stan na 30.12.2026. Plan powstał przed pierwszą próbą i po jej rozpoczęciu się nie zmienia. Podstawa: `research/07-algorytm-uproszczony.md`.
Skrypty czytają z tego pliku liczby (blok `plan`) i polecenia (pozostałe oznaczone bloki), więc nie ma drugiego miejsca, w którym mogłyby się różnić.

## Pytanie

Czy LLM, który widzi 240 policzonych belek, napisze prosty kod szacujący nośność na zginanie, ścinanie i skręcanie oraz rysę i ugięcie, o błędzie mniejszym niż wzory z książek?
Wzorcem jest silnik Strzemienia, czyli obliczenie według PN-EN 1992-1-1 z polskim załącznikiem. Mierzymy zgodność z normą, a nie z prawdziwą belką.

## Liczby

```json plan
{
  "model": "claude-opus-5-5",
  "wysilek": "high",
  "prob": 5,
  "poprawek": { "A": 3, "B": 3, "C": 0 },
  "ziarna": { "pokazowy": 1001, "sprawdzajacy": 1002, "kalibracyjny": 1003 },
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

- Zbiory pokazowy, sprawdzający, kalibracyjny i testowy mają wspólny zakres. `poza_zakresem` to większe przekroje, a `trudny` to te same belki co w zakresie podstawowym, ale tylko takie, w których beton miażdży się, zanim stal popłynie.
- Ziarna zbiorów testowych nie są znane. Weźmiemy je z pierwszych 8 znaków skrótu zamrożonego pliku z algorytmami.

## Zakresy

| Zmienna | Zakres podstawowy | Poza zakresem |
|---|---|---|
| b | 200, 250, 300, 350, 400 mm | 450, 500, 600 mm |
| h | 300 do 800 mm co 50 | 850 do 1200 mm co 50 |
| beton | C20/25 do C50/60 | bez zmian |
| stal | f_yk = 500 MPa | bez zmian |
| otulina c_nom | 25, 30, 35, 40 mm | bez zmian |
| pręty dolne | 2 do 6 sztuk, φ12, 14, 16, 20, 25, 28, 32 | bez zmian |
| pręty górne | 2 do 4 sztuk, φ10, 12, 14, 16, 20 | bez zmian |
| strzemiona | φ6, 8, 10, 12, 2 lub 4 cięcia, co 75 do 300 mm co 25 | bez zmian |
| L/d | 8 do 22, L zaokrąglone do 50 mm | bez zmian |
| M_qp/M_Rd | 0,35 do 0,70, M_qp zaokrąglone do 0,1 kNm | bez zmian |

Belkę odrzucamy, gdy h/b wychodzi poza 1 do 3 albo gdy silnik zgłasza przekroczenie jednego z warunków: odstęp prętów (8.2), zbrojenie minimalne i maksymalne (9.2.1.1),
rozstaw strzemion 0,75d i minimalny stopień zbrojenia strzemionami (9.2.2). Odpada około połowy losowań.
Filtr jest taki jak w raporcie 07, więc nie pilnuje wszystkiego: około 10% przyjętych belek ma za małą otulinę dla swojej średnicy prętów, a 6% za szeroko rozstawione ramiona strzemion. Aplikacja pokaże przy nich ostrzeżenie. Na pięć badanych wielkości te warunki nie wpływają.

## Założenia obliczeń

- Belka swobodnie podparta. Całe obciążenie jest równomierne i prawie stałe, dobrane tak, żeby w środku dać M_qp.
- γC = 1,4, γS = 1,15, αcc = 1,0, 1 ≤ ctgθ ≤ 2. T_Rd dotyczy samego skręcania, z kątem dobranym do niego.
- Pełzanie końcowe z załącznika B (wilgotność 50%, obciążenie po 28 dniach) i skurcz.
- Pełzanie jest liniowe także wtedy, gdy beton jest ściskany ponad 0,45·f_ck. Dotyczy to około 31% belek w zakresie podstawowym i wszystkich w zbiorze `trudny`. Silnik sam ostrzega wtedy, że prawdziwe ugięcie będzie większe, więc wzorcem jest tam wynik silnika, a nie najlepsza znana wartość.

## Progi

Wersja środkowa to wynik algorytmu bez zmian, a bezpieczna to ten sam wynik razy k. Współczynnik k liczymy raz, na zbiorze kalibracyjnym, tak żeby poza jedną belką na 200 wszystkie były bezpieczne.

| Stan | MAPE, środkowa | p95, środkowa | Niebezpieczne o ponad 5%, bezpieczna | Najgorszy, bezpieczna | MAPE, bezpieczna |
|---|---:|---:|---:|---:|---:|
| Zginanie | ≤ 3% | ≤ 8% | ≤ 0,5% | ≤ 10% | ≤ 5% |
| Ścinanie | ≤ 2% | ≤ 10% | ≤ 0,5% | ≤ 10% | ≤ 5% |
| Skręcanie | ≤ 8% | ≤ 20% | ≤ 0,5% | ≤ 10% | ≤ 15% |
| Rysa | ≤ 10% | ≤ 20% | ≤ 2% | ≤ 15% | ≤ 20% |
| Ugięcie | ≤ 10% | ≤ 25% | ≤ 2% | ≤ 15% | ≤ 20% |

- `testowy` rozstrzyga i musi spełnić wszystkie progi.
- `poza_zakresem`: MAPE do dwóch razy większego progu i do 1% belek niebezpiecznych o ponad 5% (dla rysy i ugięcia 2%, żeby próg nie był ostrzejszy niż w zakresie).
- `trudny`: tylko bezpieczeństwo, czyli dwa progi „niebezpieczne” i „najgorszy”. Pytamy, czy algorytm rozpoznaje inny sposób zniszczenia.
- R² i zgodność decyzji (w ≤ 0,3 mm, f ≤ L/250) podajemy bez progu.

### Skąd te progi

Raport 07 wyznaczył je na pilotażu, więc sprawdziliśmy je na właściwym silniku (2000 belek, ziarna 101 do 105, nieużywane nigdzie indziej: `node eksperyment/linie-bazowe.ts --pilotaz`).

| Stan | Najlepszy wzór z książki | MAPE w pilotażu 07 | MAPE na silniku | p95 na silniku | Próg MAPE / p95 |
|---|---|---:|---:|---:|---:|
| Zginanie | blok naprężeń z limitem | 1,9% | 1,5% | 6,4% | 3 / 8 |
| Ścinanie | min(strzemiona ; beton), ctgθ = 2 | 2,0% | 3,2% | 19,7% | 2 / 10 |
| Skręcanie | min(strzemiona ; pręty ; beton), ctgθ = 1 | 21,6% | 30,6% | 65,6% | 8 / 20 |
| Rysa | 0,9d i 0,6·σs/Es | 17,8% | 21,7% | 35,6% | 10 / 20 |
| Ugięcie | interpolacja ζ, φ = 2, bez skurczu | 6,8% | 21,5% | 58,9% | 10 / 25 |

**Żaden próg się nie zmienia.** Uzasadnienie z raportu („pobić prostą linię bazową”, 5% jako granica istotnego zawyżenia, luźniej dla użytkowalności) trzyma się na silniku, a dla ścinania i ugięcia nawet mocniej niż w pilotażu.
Wzór potęgowy i GBR też nie przechodzą żadnego kompletu progów.
Jedno zastrzeżenie: **zginanie spełnia progi już zwykły wzór blokowy.** Dobry wynik LLM na zginaniu sam niczego nie dowodzi, więc przy tym stanie podajemy też porównanie z tym wzorem.

## Miary

Stosunek q = szacunek / wynik silnika. Błąd to |q − 1|. Dla nośności niebezpieczne jest q > 1, dla rysy i ugięcia q < 1.

- Percentyl to wartość o numerze ⌈p·n⌉ po posortowaniu.
- Belka niezarysowana ma rysę 0 i nie wchodzi do błędów rysy. Osobno liczymy, jak często algorytm trafnie rozróżnia zero od wartości dodatniej.
- Różnicy poniżej 0,005% nie uznajemy za niebezpieczną, bo tyle wynosi zaokrąglenie danych.
- Kara, według której wybieramy próbę: średnia z |q − 1|·100, po stronie niebezpiecznej razy 3, a potem średnia z pięciu wielkości.
- Czas: ns na belkę, mediana, minimum i rozstęp ćwiartkowy z 25 powtórzeń, obok czas pustej pętli.
- Działania to operatory arytmetyczne, porównania i wywołania `Math`. Stałe to liczby w kodzie poza 0, 1, 2 i potęgami dziesięciu.

## Przebieg

1. `node eksperyment/przygotuj.ts`: zbiory, polecenia i skróty. Potem commit.
2. `node eksperyment/linie-bazowe.ts`: linie bazowe na zbiorze sprawdzającym.
3. Trzy warianty po 5 niezależnych prób: `node eksperyment/uruchom-probe.ts A 1`, a po każdej `node eksperyment/sprawdz-probe.ts A 1`.
4. Najwyżej 3 rundy poprawek dla A i B: te same dwa polecenia z numerem rundy, np. `A 1 1`. Wariant C nie dostaje poprawek.
5. `node eksperyment/zamroz.ts`: wybór próby o najmniejszej karze w każdym wariancie, współczynniki k, skrót. Potem commit.
6. `node eksperyment/test-koncowy.ts`: zbiory testowe z ziarna ze skrótu i jedna ocena. Drugie uruchomienie jest zablokowane.
7. Po teście pytamy model z wariantu A, co to były za dane, i zapisujemy odpowiedź. Człowiek oznacza każdy wzór: „jak w normie”, „uproszczenie normy” albo „nowa postać”.
8. Próba czułości: najlepszy wariant na pierwszych 60 i 120 belkach zbioru pokazowego. To osobny eksperyment z nowym planem i nowym testem.

Gdy wariant nie ma ani jednej działającej próby, to też jest wynik. Trafia do raportu i nie blokuje pozostałych.

## Zasady ślepej próby

1. Algorytm pisze osobna, pusta sesja: bez narzędzi, plików, sieci, pamięci i instrukcji projektu. Widzi tylko `wejscie/<wariant>/polecenie.md`.
2. Każda runda to nowa sesja, która dostaje całe polecenie, poprzedni kod i zbiorcze miary. Model nie pamięta niczego spoza tego tekstu.
3. LLM nie uruchamia kodu i nie dopasowuje stałych programem.
4. LLM nie widzi pól diagnostycznych, numerów belek, nazw zbiorów ani pojedynczych belek ze zbioru sprawdzającego.
5. Odpowiedzi nie wolno wylosować ponownie. Skrypt odmawia nadpisania.
6. Wszystkie próby, także nieudane, zostają w `proby/` z pełną odpowiedzią, nazwą modelu i datą.
7. Człowiek nie poprawia kodu.
8. Agent, który budował silnik i ten eksperyment, nie pisze ani nie podpowiada algorytmu.

Czego to nie wyklucza: model zna Eurokod 2 z danych uczących. Mierzymy to wariantem C (bez danych) i wariantem A (bez nazw). Dane używają γC = 1,4 i ctgθ ≤ 2, a wartości zalecane w EC2 to 1,5 i 2,5, więc ich pojawienie się w kodzie wskazuje na cytat z pamięci.

## Skróty SHA-256

| Co | Gdzie | Kiedy powstaje |
|---|---|---|
| ten plan, trzy zbiory jawne, trzy polecenia | `skroty.json` | krok 1 |
| kod każdej wybranej próby, k, skróty planu i poleceń | `zamrozenie.json` | krok 5 |
| skrót pliku `zamrozenie.json`, z którego bierze się ziarno testu | `zamrozenie.sha256` | krok 5 |
| zbiory testowe | `wyniki/ocena.json` | krok 6 |

Skrypty sprawdzają te skróty przed każdym krokiem. Przed testem generują też zbiór pokazowy od nowa: inny plik znaczyłby, że silnik liczy inaczej niż w chwili, gdy LLM oglądał dane.

## Czym plan różni się od raportu 07

- Funkcja nazywa się `oblicz(b)`, nie `szacuj(p)`.
- Pełzanie i skurcz liczy silnik, więc φ zależy od belki, a skurcz jest włączony. Pilotaż miał stałe φ = 2 bez skurczu. Polecenia B i C mówią o tym jednym zdaniem.
- Strzemiona czterocięte są dozwolone w każdej szerokości, jak w tabeli 4.1. Pilotaż dawał je dopiero od b = 350 mm, stąd większe błędy linii bazowych przy ścinaniu i skręcaniu.
- Z testu usuwamy przekroje, które powtarzają się w którymkolwiek z trzech jawnych zbiorów, nie tylko w pokazowym.
- W poleceniu słowo „norma” zastępuje „źródło”, żeby nie podpowiadać dziedziny w wariancie A. Wprost podajemy, które stałe się liczą i że wolno używać `**` oraz `?:`.
- Brytyjskiego wzoru na ramię nie oceniamy: służy do doboru stali do znanego momentu i ma w stałej 3,53 współczynniki inne niż polskie.

## Polecenia

W blokach `{{koncowka}}` oznacza wspólną końcówkę, a `{{dane}}` tabelę ze zbioru pokazowego.

### Wspólna końcówka

```text koncowka
ZASADY KODU
- Zwróć jeden blok kodu JavaScript (moduł ES) z jedną funkcją: export function oblicz(b) { ... }
- Dozwolone: + - * / **, porównania, && || !, Math.min, Math.max, Math.sqrt, Math.pow, Math.abs, if, else, ?:, stałe i zmienne lokalne.
- Zabronione: pętle, rekurencja, dodatkowe funkcje, tablice, teksty, import, sieć, pliki, losowość, data i czas.
- Limit: 60 linii, 120 działań (operatory, porównania i wywołania Math), 25 stałych liczbowych. Do stałych nie liczą się 0, 1, 2 i potęgi dziesięciu.
- Funkcja działa dla każdej dodatniej wartości wejścia i zawsze zwraca skończone liczby nieujemne.
- Ostatnią instrukcją funkcji jest return z obiektem, który ma dokładnie wymagane pola.
- Nie zapisuj w kodzie wierszy z danych.

OCENA
- Kod oceni program na nowych przypadkach, których nie widzisz. Część leży poza typowym zakresem.
- Dla każdego wyniku liczymy q = twoja wartość / wartość prawdziwa.
- Kara to |q - 1|. Po stronie niebezpiecznej kara jest trzy razy większa.
- Prostszy kod wygrywa, gdy błędy są podobne.

ODPOWIEDŹ
1. Kod.
2. Dla każdego wyniku jedno zdanie: skąd wzięła się postać wzoru (z danych, z wiedzy ogólnej czy z konkretnego źródła, i jakiego).
3. Lista przypadków, w których wzór może być zły.
```

### Wariant A: same dane

```text A
Masz tabelę 240 przypadków pewnego układu fizycznego. Kolumny x1 do x15 to wejścia, y1 do y5 to wyniki.
Wszystkie wartości są dodatnie, z wyjątkiem y4, które może być zerem.
Wyniki policzono dokładnym, deterministycznym programem, więc w danych nie ma szumu, jest tylko zaokrąglenie.

Znajdź proste zależności i zapisz je jako szybki kod, który z x1..x15 szacuje y1..y5.
Wskazówki:
- Zależność może mieć kilka reżimów. Szukaj miejsc, w których wynik przestaje rosnąć.
- Część wejść może nie wpływać na dany wynik.
- Sprawdź wzór na co najmniej 10 wierszach, także skrajnych.

Wejście funkcji: b.x1 ... b.x15. Wynik: { y1, y2, y3, y4, y5 }.
Strona niebezpieczna: dla y1, y2, y3 to q > 1, dla y4 i y5 to q < 1.

{{koncowka}}

DANE (CSV)
{{dane}}
```

Klucz, którego LLM nie widzi: x1 `b_mm`, x2 `h_mm`, x3 `d_mm`, x4 `d2_mm`, x5 `f_ck_mpa`, x6 `as_dol_mm2`, x7 `as_gora_mm2`, x8 `asw_s_mm2_m`, x9 `n_ciec_strz`, x10 `fi_dol_mm`, x11 `fi_strz_mm`,
x12 `s_strz_mm`, x13 `c_nom_mm`, x14 `l_eff_mm`, x15 `m_qp_knm`, y1 `m_rd_knm`, y2 `v_rd_kn`, y3 `t_rd_knm`, y4 `w_k_mm`, y5 `f_mm`.

### Wariant B: dane i krótka wiedza o mechanice

```text B
Masz tabelę 240 belek żelbetowych o przekroju prostokątnym. Dokładny program policzył dla nich nośności, rysę i ugięcie.
Napisz prosty, szybki kod, który szacuje te wyniki.

WEJŚCIA (mm, MPa, mm2, mm2/m, kNm)
b_mm, h_mm, d_mm, d2_mm, f_ck_mpa, as_dol_mm2, as_gora_mm2, asw_s_mm2_m, n_ciec_strz, fi_dol_mm, fi_strz_mm, s_strz_mm,
c_nom_mm, l_eff_mm, m_qp_knm
WYNIKI
m_rd_knm (zginanie), v_rd_kn (ścinanie), t_rd_knm (czyste skręcanie), w_k_mm (rysa), f_mm (ugięcie w środku przęsła)

MECHANIKA
- Zginanie: siła w stali dolnej razy ramię. Ramię maleje, gdy stali jest dużo, a beton słaby.
  Przy bardzo dużej ilości stali decyduje beton.
- Ścinanie: działa kratownica. Nośność ogranicza słabszy element: strzemiona albo ukośny ściskany beton.
  Kąt nachylenia betonu może się w pewnych granicach dopasować.
- Skręcanie: działa zamknięta rura przy obwodzie przekroju. Ograniczają ją strzemiona, pręty podłużne albo beton.
  Jedno ramię strzemienia liczy się osobno: asw_s_mm2_m / n_ciec_strz.
- Rysa: rośnie z naprężeniem stali i otuliną, maleje z ilością stali w strefie rozciąganej. Bez zarysowania wynosi 0.
- Ugięcie: belka swobodnie podparta, obciążenie równomierne i długotrwałe. Sztywność leży między przekrojem
  niezarysowanym a w pełni zarysowanym. Beton z czasem pełza i się kurczy, co powiększa ugięcie.

Stal ma f_yk = 500 MPa. Wytrzymałości w wynikach są obliczeniowe, a współczynniki trzeba odczytać z danych.
Nie zakładaj wartości z żadnej normy, jeśli dane im przeczą.

Wejście funkcji: obiekt b z podanymi nazwami. Wynik: { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm }.
Strona niebezpieczna: dla nośności q > 1, dla rysy i ugięcia q < 1.

{{koncowka}}

DANE (CSV)
{{dane}}
```

### Wariant C: mechanika bez danych, kontrola pamięci modelu

```text C
Dokładny program liczy dla belek żelbetowych o przekroju prostokątnym nośności, rysę i ugięcie.
Napisz prosty, szybki kod, który szacuje te wyniki.

WEJŚCIA (mm, MPa, mm2, mm2/m, kNm)
b_mm, h_mm, d_mm, d2_mm, f_ck_mpa, as_dol_mm2, as_gora_mm2, asw_s_mm2_m, n_ciec_strz, fi_dol_mm, fi_strz_mm, s_strz_mm,
c_nom_mm, l_eff_mm, m_qp_knm
WYNIKI
m_rd_knm (zginanie), v_rd_kn (ścinanie), t_rd_knm (czyste skręcanie), w_k_mm (rysa), f_mm (ugięcie w środku przęsła)

MECHANIKA
- Zginanie: siła w stali dolnej razy ramię. Ramię maleje, gdy stali jest dużo, a beton słaby.
  Przy bardzo dużej ilości stali decyduje beton.
- Ścinanie: działa kratownica. Nośność ogranicza słabszy element: strzemiona albo ukośny ściskany beton.
  Kąt nachylenia betonu może się w pewnych granicach dopasować.
- Skręcanie: działa zamknięta rura przy obwodzie przekroju. Ograniczają ją strzemiona, pręty podłużne albo beton.
  Jedno ramię strzemienia liczy się osobno: asw_s_mm2_m / n_ciec_strz.
- Rysa: rośnie z naprężeniem stali i otuliną, maleje z ilością stali w strefie rozciąganej. Bez zarysowania wynosi 0.
- Ugięcie: belka swobodnie podparta, obciążenie równomierne i długotrwałe. Sztywność leży między przekrojem
  niezarysowanym a w pełni zarysowanym. Beton z czasem pełza i się kurczy, co powiększa ugięcie.

Stal ma f_yk = 500 MPa. Wytrzymałości w wynikach są obliczeniowe.

Wejście funkcji: obiekt b z podanymi nazwami. Wynik: { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm }.
Strona niebezpieczna: dla nośności q > 1, dla rysy i ugięcia q < 1.

{{koncowka}}
```

### Polecenie poprawki

`{{polecenie}}` to całe polecenie wariantu, `{{kod}}` poprzedni kod, a `{{wynik}}` tabela zbiorczych miar albo lista błędów, gdy kod nie przeszedł sprawdzenia.

````text poprawka
{{polecenie}}

TWÓJ POPRZEDNI KOD
```js
{{kod}}
```

WYNIK SPRAWDZENIA NA PRZYPADKACH, KTÓRYCH NIE WIDZISZ
{{wynik}}

Popraw kod. Zmień najpierw wynik z największą karą. Zasady bez zmian.
````
