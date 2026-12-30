# Plan: szybki algorytm, wersja 2

Zapisany 30.12.2026 przed pierwszą zmianą w kodzie. Po zamrożeniu kodu się nie zmienia.

## Czym to się różni od pierwszego etapu

W pierwszym etapie ([PLAN.md](../PLAN.md), [RAPORT.md](../RAPORT.md)) model pisał kod po ciemku: widział 240 belek albo opis, nie znał silnika i nie mógł niczego uruchomić. Ten pomiar zostaje w pracy bez zmian.
Teraz AI pracuje jak inżynier: czyta normę i kod silnika, widzi każdą pomyłkę, poprawia jedną rzecz naraz i mierzy. **Dobry wynik nie dowodzi więc, że model coś odkrył.** Pokazuje, jak dokładny i jak szybki może być krótki kod.

## Liczby

```json plan
{
  "cel": { "srednia": 1, "najgorsza": 5, "nsNaBelke": 1000 },
  "najmniejProb": 15,
  "zbiory": { "testowy": 2000, "poza_zakresem": 1000, "trudny": 300, "rozszerzenie": 500 },
  "ziarnoRozwojowe": 2001,
  "przyProguProc": 1
}
```

## Cel

W każdej z pięciu wielkości (zginanie, ścinanie, skręcanie, rysa, ugięcie) i w każdym z trzech zbiorów (w zakresie, poza zakresem, trudny):

1. średni błąd do 1%,
2. najgorsza belka po niebezpiecznej stronie do 5%,

bez współczynnika bezpieczeństwa. Razem to 30 warunków. Miary liczy ta sama funkcja co w pierwszym etapie: q = szacunek / silnik, błąd |q − 1|.

Wzorcem jest silnik z tymi samymi założeniami co w pierwszym etapie, także z pełzaniem proporcjonalnym do naprężenia. Inaczej wersji 1 i 2 nie dałoby się porównać. Dzisiejszy silnik liczy dodatkowo szybsze pełzanie mocno ściśniętego betonu (3.7), więc zgodność z nim ma osobny wiersz.

## Belki tuż przy progu zarysowania

Rysa skacze od zera do około 0,1 mm, gdy moment przekroczy rysujący. Jeśli szacowany moment rysujący różni się choć trochę, belka z tej szczeliny ma błąd 100% i żaden wzór tego nie uniknie. Dlatego:

- cel dotyczy **wszystkich** belek, niczego nie wyrzucamy,
- osobno podajemy, ile belek ma moment w odległości do 1% od rysującego i w ilu z nich algorytm źle rozpoznał rysę,
- dla belki źle rozpoznanej podajemy, o ile procent trzeba by zmienić obciążenie, żeby obie odpowiedzi się zgodziły. To uczciwszy opis takiej pomyłki niż „100%”.

W 640 belkach ze zbiorów jawnych przy progu do 1% leży 5 belek, do 0,1% żadna.

Podobnie jest z ugięciem bliskim zera, gdy skurcz wygina belkę w górę i odejmuje się od obciążenia. Obok procentów podajemy więc najgorszą pomyłkę w milimetrach.

## Zbiory

| Zbiór | Skąd | Do czego |
| --- | --- | --- |
| rozwojowy | wszystkie 3940 belek pierwszego etapu. Test wersji 1 już się odbył, więc wolno na nie patrzeć | każda próba |
| rozwojowe rozszerzeń | nowe belki, ziarno 2001 | próby rozszerzeń |
| testowy, poza zakresem, trudny | nowe belki, ziarno z pierwszych 8 znaków skrótu zamrożonego kodu, bez przekrojów z pierwszego etapu | jeden test na końcu |
| cztery zbiory rozszerzeń po 500 belek | tak samo | ten sam jeden test |

Zakresy i filtr wykonalności są takie jak w pierwszym etapie.

## Zasady kodu i szybkości

- Wzory zamknięte. Bez iteracji, bez pętli po długości belki, bez tablic z wynikami.
- Mniej niż 1 µs na belkę za wszystkie pięć wielkości. Czas mierzymy jak w pierwszym etapie: mediana z 25 powtórzeń, obok pusta pętla, w jednym wątku.
- Działania to operatory arytmetyczne, porównania i wywołania `Math`, liczone z kodu tak samo jak w pierwszym etapie. Limitu 120 działań i 25 stałych nie ma, bo to on wymusił pominięcie warunków. Liczbę działań podajemy.
- Każdy wzór ma obok punkt normy albo zdanie, skąd się wziął.
- Kod sam mówi, za jakie belki odpowiada.

## Przebieg wspinaczki

Kod startowy to kod A przepisany na czytelne nazwy, z tymi samymi wynikami. Potem jedna zmiana, jeden pomiar.

- **Ocena** próby to średnia z 30 stosunków: średni błąd / 1% i najgorsza / 5%. Wartość 1 znaczy „przeciętnie dokładnie na granicy celu”. Obok stoi liczba niespełnionych warunków z 30.
- Zmiana **zostaje**, gdy ocena maleje o co najmniej 0,5% i nie przybywa niespełnionych warunków.
- Uproszczenie **zostaje**, gdy ubywa działań, żaden średni błąd nie rośnie o więcej niż 0,05 punktu procentowego, żaden najgorszy o więcej niż 0,5 punktu i nie przybywa niespełnionych warunków.
- W przeciwnym razie zmiana **wraca** w całości.
- Każda próba, także cofnięta, ma wiersz w [dziennik.tsv](dziennik.tsv).

Kolejność pierwszych prób bierze się z przyczyn w raporcie: brakujący sposób zniszczenia, próg zarysowania, skurcz.

**Koniec:** wszystkie 30 warunków spełnione na belkach rozwojowych, co najmniej 15 prób i żaden tani pomysł nie został niesprawdzony.

## Rozszerzenia

Przekrój teowy, dwie warstwy prętów dolnych, wspornik i belka utwierdzona na obu końcach. Każde ma własny zbiór i własny wynik, z tym samym celem. Rozszerzenie, które celu nie osiąga, zostaje opisane razem z tym, w czym zawodzi.

**Dopisane 30.12.2026, przed zamrożeniem kodu i przed losowaniem belek do testu:**

- piąty zbiór `szeroki`: 500 belek prostokątnych o dużo szerszych wymiarach (b od 150 do 1000 mm, h od 200 do 1500 mm, C12/15 do C50/60, L/d od 5 do 30, moment od 5% do 95% nośności). Mówi, gdzie wolno zaufać wzorom poza zakresem pierwszego etapu,
- dla belki utwierdzonej algorytm nie podaje ugięcia, bo próba 24 pokazała, że bez kolejnych przybliżeń myli się nawet o 65%,
- w belkach, które skurcz wygina w górę prawie tak mocno, jak obciążenie w dół, największe ugięcie bywa gdzie indziej niż w środku przęsła albo na końcu wspornika. Algorytm podaje wtedy ugięcie środka albo końca. Na belkach rozwojowych dotyczyło to ugięć do 0,2 mm.

## Test

1. Kod dostaje skrót SHA-256. Ze skrótu bierze się ziarno.
2. Skrypt losuje belki, liczy je silnikiem i ocenia raz. Drugie uruchomienie jest zablokowane.
3. Po teście kodu się nie poprawia. Jeśli cel nie wyszedł, raport to mówi.
4. Obok stoją kod A, wzory z książek wybrane w planie pierwszego etapu i silnik.

## Po co to jest

Osobny pomiar, już po teście: ile wariantów belki na sekundę przeszukuje szybki algorytm, a ile silnik, jak często silnik potwierdza wybraną belkę i ile ona kosztuje w porównaniu z „Zaproponuj zmiany” i z belką narysowaną na oko.
