# Architektura układów prętowych

Dotyczy pakietu `pakiety/uklady`: ram płaskich i przestrzennych, kratownic, rusztów i belek ciągłych. Zasady wspólne dla całego programu są w [ARCHITEKTURA.md](ARCHITEKTURA.md) i obowiązują także tutaj: jeden dokument, reszta to czyste funkcje, bez stanu globalnego, walidacja tylko na granicy.

## Zasada

`Uklad` to dokument: węzły, pręty i to, co na nie działa. `policzUklad(uklad)` jest czystą funkcją. Płaska rama, kratownica i ruszt to ten sam dokument z ograniczeniem, a nie osobne programy.

Trzy warstwy, każda wie tylko o tej pod sobą:

```
element konstrukcyjny   belka, później słup, stopa, tarcza: zbrojenie, środowisko, warunki normy
        │ wskazuje pręty i węzły
układ                   węzły, pręty, podpory, obciążenia: to, co się rysuje i przeciąga
        │ zamienia się na
siatka                  ruchy węzłów i macierze elementów: to, co się rozwiązuje, nikt jej nie zapisuje
```

## Rozważone kształty

### A. Rama z belek

`Projekt` dostaje listę belek i połączeń między nimi. Słup to pionowa belka, a węzeł to miejsce, w którym belka 1 w x = 6 m styka się z belką 2 w x = 3 m.

```ts
interface Projekt { belki: Belka[]; polaczenia: { a: [idBelki, x]; b: [idBelki, x]; zwalnia: ... }[] }
```

### B. Węzły i pręty, a elementy konstrukcyjne nad nimi

```ts
interface Uklad { wezly: Wezel[]; prety: Pret[]; obciazenia: Obciazenie[]; elementy: Element[] }
```

### C. Ogólny MES

Dokument to od razu siatka: elementy skończone dowolnego rodzaju z listą węzłów. Belka to 20 krótkich elementów, tarcza to kilkaset trójkątów.

```ts
interface Siatka { wezly: Wezel[]; elementy: { rodzaj: 'pret' | 'tarcza'; wezly: id[]; dane: ... }[] }
```

| Pytanie | A. Rama z belek | B. Węzły i pręty | C. Ogólny MES |
| --- | --- | --- | --- |
| Kto jest właścicielem położenia węzła | nikt, wynika z długości i kątów belek, a zamknięta rama może się nie zejść | węzeł | węzeł |
| Przeciągnięcie węzła | zmienia kilka belek naraz | zmienia trzy liczby | zmienia siatkę |
| Kratownica o 30 prętach | 30 belek ze zbrojeniem i środowiskiem | 30 prętów bez niczego więcej | dobrze |
| Istniejące sprawdzenia żelbetu | od razu | przez element, który wskazuje pręty | trzeba składać siły z kawałków |
| Dokładne wykresy między węzłami | tak | tak, wielomiany | nie, tylko w węzłach siatki |
| Tarcza | nie mieści się | nowy element, który sam robi sobie siatkę | naturalna |
| Co widzi student | belki | to, co rysuje na kartce | siatkę, której nikt go nie uczył |

**Wybór: B, a wewnątrz solvera warstwa z C.** Węzeł ma jednego właściciela, dokument wygląda jak schemat z kartki, a solver przyjmuje macierze dowolnych elementów, więc tarcza nie wymaga przebudowy. A odpada, bo położenie węzła wynika w nim z kilku belek naraz. C odpada jako dokument, bo pręt pocięty na kawałki traci dokładny wykres i sens dla studenta.

## Kształt danych

Pełna definicja: `pakiety/uklady/src/schemat.ts`. Jednostki jak w belce: m, mm w przekroju, kN, kNm, kN/m, °C.

```ts
interface Uklad {
  rodzaj: 'uklad'; wersja: 1; nazwa: string;
  ruchy?: Ruch[];                 // które ruchy węzły w ogóle mają. Brak = wszystkie sześć
  wezly: { id; x; y; z; podpora?: { wiezy: Record<Ruch, Wiez>; obrot?; szerokosc?; zakotwienie?; kotwa? } }[];
  materialy: ({ rodzaj: 'beton'; beton: KlasaBetonu; ... } | { rodzaj: 'wlasny'; E; G?; ... })[];
  przekroje: ({ rodzaj: 'ksztalt'; ksztalt: Przekroj } | { rodzaj: 'wlasny'; A; I; ... } | { rodzaj: 'sztywnosc'; EI?; EA?; ... })[];
  prety: { id; od; do; przekroj; material?; obrot?; praca?: 'osiowa'; koniecOd?; koniecDo?: Partial<Record<RuchPreta, Wiez>> }[];
  przypadki: { id; nazwa; dzialanie: IdOddzialywania; ciezarWlasny?; obustronny? }[];
  obciazenia: ObciazenieUkladu[]; // każde należy do przypadku
  kombinacje?: { id; nazwa; mnozniki: Record<idPrzypadku, number> }[];
  elementy?: ElementUkladu[];     // dziś tylko belka
  laczniki?: { id; a; b; wiezy: Partial<Record<Ruch, Wiez>> }[]; // dwa węzły w jednym miejscu
  scinanie?: boolean;             // czy ścinanie też wygina pręty
  zapis?: { l?; EI? };            // ile metrów ma l i ile kNm² ma EI, gdy zadanie jest na literach
}
```

### Osie i znaki

- Osie globalne są takie jak w belce: x w prawo, y w górę, z ku patrzącemu.
- Oś pręta biegnie od `od` do `do`. Wysokość przekroju leży w płaszczyźnie pionowej i góra zostaje górą także wtedy, gdy pręt narysowano od prawej. W pręcie pionowym góra przekroju patrzy w lewo. `obrot` obraca przekrój tak samo jak `belka.obrot`.
- N, V, M, T i `bok` znaczą w pręcie dokładnie to, co w belce (`wyniki.ts` silnika). Pręt poziomy narysowany w prawo jest belką.

### Jeden język więzi

`Wiez` z `podpory.ts` (`wolny`, `zablokowany`, `{ sztywnosc }`) opisuje trzy rzeczy, każdą w sześciu kierunkach:

- **podporę**, w osiach globalnych albo obróconych, np. wałek na pochyłej ścianie,
- **koniec pręta**: przegub to `wolny` obrót, połączenie podatne to sprężyna. Przegub należy do końca pręta, bo w jednym węźle część prętów może być połączona sztywno, a część nie,
- później **stopę na gruncie**, która jest podporą sprężystą.

### Zadania z mechaniki budowli

Wymagania z [research/22b](../research/22b-studia-mechanika-budowli.md):

| Potrzeba | Zapis |
| --- | --- |
| pręty typu 1 i 2, EI i 1,351 EI | dwa przekroje `sztywnosc`, bez materiału |
| pręt nierozciągliwy | `sztywnosc` bez `EA`. Liczymy go 10⁷ razy sztywniejszym niż na przechył, więc wynik różni się od idealnego w siódmej cyfrze |
| przegub, który zwalnia jeden pręt | koniec pręta |
| podpora pod kątem i sprężysta | `podpora.obrot`, `{ sztywnosc }` |
| osiadanie w poziomie, w pionie i obrót | `osiadanie.ruch` |
| temperatury z dwóch stron i montażu | `temperaturaZPomiarow` |
| wymiary w l | dokument trzyma metry, `zapis.l` mówi, ile ma l, a `zmienMiare` przelicza wszystko |
| ruszt z belek leżących na sobie | łącznik dwóch węzłów ze wspólnym `y` |

### Ograniczenia zamiast osobnych programów

| Układ | `ruchy` | Pręty |
| --- | --- | --- |
| rama przestrzenna | wszystkie sześć | zginane |
| rama płaska | x, y, wokolZ | zginane |
| kratownica płaska | x, y, wokolZ | `praca: 'osiowa'` |
| ruszt | y, wokolX, wokolZ | zginane |
| belka | te, które podpory naprawdę trzymają | zginane |

`praca: 'osiowa'` to skrót: przegub na obu końcach we wszystkich trzech obrotach. Solver nie ma osobnej drogi dla kratownicy. Ruchy, których nie ma na liście, są zablokowane w osiach węzła, a pręt prowadzony w jednej płaszczyźnie nie wygina się w drugiej na całej długości. Obrót węzła, do którego nic nie jest sztywno przymocowane, nie jest niewiadomą ani mechanizmem.

### Obciążenia

Obciążenie pręta to **to samo obciążenie co w belce** (te same pola: `x`, `P`, `kat`, `pochylenie`, `mimosrod`, `wysokosc`), tylko mówi jeszcze, na których prętach leży i do którego przypadku należy.

- `prety` to ciąg prętów, a `x` liczy się wzdłuż całego ciągu. Obciążenie równomierne na belce ciągłej jest więc jedno i da się je przeciągnąć przez podporę. Wstawienie węzła w pręt wydłuża ciąg o jeden wpis i nie zmienia `x`.
- `wzgledem: 'preta'` liczy kąt od osi pręta zamiast od pionu. `naRzut` liczy obciążenie na metr rzutu, jak śnieg na połaci.
- Węzeł dostaje `silaWezla`, `momentWezla` i `osiadanie`.

### Co się zmieści później

| Rzecz | Gdzie | Co dochodzi |
| --- | --- | --- |
| słup | `elementy`, `rodzaj: 'slup'`, wskazuje ciąg prętów | zbrojenie na obwodzie, l₀ z ramy |
| stopa, ława | `elementy`, `rodzaj: 'stopa'`, wskazuje węzeł z podporą | wymiary i grunt. Sztywność gruntu trafia do `podpora.wiezy`, tak jak dziś sztywność słupa trafia do podpory belki |
| tarcza | nowa lista `tarcze`: obrys, otwory, grubość, węzły na brzegu | własna siatka, której węzły i macierze dochodzą do tej samej `Siatka` |
| cięgno, podpora tylko dociskająca | pole pręta albo podpory | powtarzanie obliczeń |
| mimośród pręta w węźle | pole pręta | sztywne ramię w macierzy pręta |

## Belka jako układ

`ukladZBelki(projekt)` i `belkaZUkladu(uklad, idElementu)` są swoimi odwrotnościami.

- Podpory, przeguby i końce belki stają się węzłami. Podpora bez zmian trzyma to, co trzymała. Wszystkie obciążenia zostają, każde we własnym przypadku, bo tak liczy je belka.
- Zbrojenie, środowisko, pożar i współczynniki idą do elementu `belka`. Beton idzie do materiału, bo decyduje o sztywności.
- `Projekt` nie znika. Zwykła belka dalej idzie swoją szybką drogą i ma pełny zestaw ekranów. Zamiana następuje dopiero wtedy, gdy ktoś dorysuje do niej słup.

## Pręt układu w sprawdzeniach żelbetu

Sprawdzenia silnika biorą siły z listy `Przypadek[]` na stacjach `model.x`. `przypadkiElementu(...)` oddaje dokładnie taką listę, tylko policzoną przez ramę. Jedyne, czego brakuje w silniku, to wejście na nią.

**Potrzebna zmiana w silniku:** `analizuj(projekt, uproszczenia?, przypadki?)`. Dziś `analizuj`, `sladObliczen`, `zapasBelki` i `przygotujUzytkowanie` same wołają `przypadkiPodstawowe(model)`. Lista podana z zewnątrz musi zostać w `WynikAnalizy`, żeby ślad liczył z tych samych sił.

| Sprawdzenie | Rygiel ramy | Co trzeba |
| --- | --- | --- |
| zginanie, ścinanie, skręcanie, zginanie ukośne z siłą podłużną | działa | tylko wejście na przypadki |
| kombinacje i obwiednie | działa | tylko wejście na przypadki |
| warunki konstrukcyjne, rysy, naprężenia | działa | tylko wejście na przypadki |
| redukcja siły przy podporze, zakotwienie, moment w licu | działa, gdy słup pod ryglem jest podporą elementu o swojej szerokości | element ustawia podpory w węzłach, w których coś rygiel trzyma |
| szerokość współpracująca | przybliżona | l₀ między zerami momentu z ramy zamiast z tablicy |
| ugięcie zarysowanej belki | wymaga zmiany | silnik dopasowuje krzywiznę do nieruchomych podpór, a węzły ramy się przesuwają i obracają. Trzeba podać ich ruch, tak jak dziś `podatne` |
| smukłość i drugi rząd (`sciskanie.ts`) | wymaga zmiany | l₀ bierze się tam z podpór belki. Musi przyjść z zewnątrz: z siły krytycznej ramy, 5.8.3.2(6), albo z podatności węzłów, 5.8.3.2(3) |
| próba do zniszczenia, pożar niewyznaczalnej belki | nie działa | przejście momentów między prętami całej ramy |

**Słup** potrzebuje czterech nowych rzeczy: prętów na całym obwodzie i ich rozstawu (9.5), imperfekcji ramy (5.2), l₀ z ramy i momentów drugiego rzędu na obu końcach (5.8.8.2(2)). Nośność M-N i zginanie ukośne już są: `brylaNosnosci`.

## Zapis i wersje

- `Uklad` ma `rodzaj: 'uklad'` i własny numer wersji. `Projekt` belki nie ma pola `rodzaj` i zostaje przy swojej wersji 1, więc stare pliki i baza są ważne bez zmian.
- `wczytajDokument(json)` rozpoznaje jeden z dwóch dokumentów i podnosi stary układ do bieżącej wersji listą funkcji `MIGRACJE`, tak jak baza podnosi swój schemat.
- Pole dodane później jest opcjonalne i nie zmienia wersji. Wersja rośnie tylko wtedy, gdy stare pole zmienia znaczenie.
- **Potrzebna zmiana w serwerze:** `baza.ts` i `api.ts` parsują `zProjekt`. Mają wołać `wczytajDokument` i zapisywać oba rodzaje w tej samej tabeli. Migracja bazy nie jest potrzebna.

## Obliczenia

1. **Metoda przemieszczeń, dokładna w pręcie.** Pole sił i ugięć w pręcie to wielomiany między miejscami, w których coś się zmienia. Jedna funkcja prowadzi je od początku pręta do końca. Używamy jej dwa razy: do sił wyjściowych w utwierdzonym pręcie i do gotowych wykresów. Dzięki temu wykres i macierz nie mogą się rozejść.
2. **Przeguby i połączenia podatne** znikają z macierzy pręta przez kondensację, a ruch końca pręta odzyskujemy potem z tych samych liczb.
3. **Macierz** jest symetryczna i pasmowa, rozkład LDLᵀ w profilu, węzły ułożone tak, żeby profil był mały.
4. **Czy to stoi.** Osobny rachunek na samych kształtach, bez sztywności, przy każdym przeliczeniu. Kosztuje tyle co jeden rozkład macierzy. Gdy coś w nim jest podejrzanie miękkie, liczymy energię tego ruchu i dopiero ona rozstrzyga. Wynikiem jest ruch, którego nic nie blokuje, i poprawki. Każda poprawka jest sprawdzona ponownym rachunkiem, tak jak w `statyka/niezmiennosc.ts` silnika.
5. **Wynik** trzyma wielomiany, a nie punkty. Kombinacja to suma współczynników, największy moment to miejsce zerowe pochodnej, a ekran sam wybiera, ile punktów narysuje.

## Przebieg krok po kroku

`kroki/` oddaje rozdziały złożone z `Krok` silnika, więc ekran obliczeń belki pokaże je bez zmian. Są cztery: stopień niewyznaczalności, równowaga całości, równowaga każdego węzła i w kratownicy metoda węzłów. Przekrój Rittera liczy się na żądanie dla wskazanego pręta. Przy każdej części stoją węzły, pręty i siły do narysowania.

### Metoda sił i przemieszczenia

Rozpisuje je osobny pakiet, `pakiety/metody`. Korzysta z klocków tego silnika i niczego nie liczy drugi raz: dokłada podział wykresów na figury, zapis równań i kontrolę, czyli to, co student oddaje. Silnik o nim nie wie.

| Plik | Co robi |
| --- | --- |
| `zadanie.ts` | trzy przyczyny jako trzy przypadki, wybrany punkt, siła jednostkowa |
| `figury.ts` | dzieli wykres na prostokąty, trójkąty i parabole, a każde pole mnoży przez rzędną pod środkiem ciężkości |
| `praca.ts` | równanie pracy rozpisane na figury, sprężyny, ogrzanie i osiadania. Test porównuje sumę z `pracaWirtualna` |
| `przemieszczenie.ts` | przemieszczenie punktu, także z wykresem jednostkowym z układu podstawowego |
| `wiezi.ts` | więzi do zdjęcia i kilka sprawdzonych układów podstawowych |
| `metodaSil.ts` | δ, wyrazy wolne, równania, nałożenie, szczelina i kontrola kinematyczna |
| `linia.ts` | linia ugięcia belki o stałym EI jednym wzorem, z nawiasami Clebscha |
| `stopien.ts`, `zapis.ts` | wzory i oznaczenia z Poznania, Wrocławia i Szczecina, cztery cyfry znaczące |
| `profile.ts` | profile i naprężenie do doboru w projekcie |

Z czego składa się krok:

| Krok na kartce | Z czego |
| --- | --- |
| wybór układu podstawowego | `zdejmijWiez(uklad, wiez)`. Czy wybór jest dobry, mówi `policzUklad`: mechanizm znaczy, że zdjęto więź konieczną |
| stan X = 1 i jego wykres | `obciazenieWiezi(...)` w osobnym przypadku, potem `przedzialyPreta` |
| δ jako suma z podziałem na zginanie, siłę podłużną, sprężyny, temperaturę i osiadania | `pracaWirtualna(wynik, i, k)` |
| nałożenie M = M_P + M₁X₁ + ... | `zlozStany(stany, [1, X₁, ...])` |
| kontrola kinematyczna z błędem w % | `pracaWirtualna` stanu końcowego ze stanem jednostkowym innego układu podstawowego |
| przemieszczenie punktu | siła 1 w węźle, `wstawWezel` tam, gdzie go nie ma |

Test `wlasnosci.test.ts` przechodzi tę drogę na losowych układach: zdejmuje losowe więzi, liczy δ, rozwiązuje równania i dostaje te same wykresy co solver.

Stan z układu podstawowego nie ma reakcji w miejscu zdjętej więzi, bo siła X jest tam obciążeniem. `nalozenie` wpisuje ją z powrotem jako reakcję, więc sprężyna, którą zdjęto, liczy się w kontroli tak jak na kartce.

Metoda przemieszczeń dojdzie do tego samego pakietu. Potrzebuje jeszcze publicznego dostępu do macierzy pręta (`macierzPreta`, `silyWyjsciowe`) i blokad w węzłach, czyli podpór dodanych przez `zmienUklad`.

## Kontrakt dla ekranu

```ts
wczytajDokument(json): { rodzaj: 'belka'; projekt } | { rodzaj: 'uklad'; uklad }
policzUklad(uklad): { ok: true; stany; wyznaczalnosc; uwagi; ... } | { ok: false; uwagi; mechanizm: UkladZmienny | null }

stanTeraz(wynik), stanKombinacji(wynik, id), zlozStany(stany, mnozniki): Stan
wykresPreta(wynik, stan, nr): WykresPreta        // te same typy, znaki i jednostki co wykresy belki
skrajne(wynik, stan, nr, 'M'): { min; max }      // dokładnie, także w środku przedziału
przedzialyPreta(wynik, stan, nr, 'M'): Przedzial[] // wielomiany do wzorów w przedziałach
osOdksztalcona(wynik, stan, nr): Float32Array    // przesunięcia osi w przestrzeni, mm
ruchWezla(stan, nr), reakcjaWezla(stan, nr)

zmienUklad(uklad, zmiany), wstawWezel, zmienMiare // mechanizm.poprawki wykonuje zmienUklad
GOTOWE, wartosciStartowe(id), zbudujGotowy(id, wartosci)
krokiUkladu(wynik), przekrojRittera(rachunek(wynik), idPreta)
ukladZBelki(projekt), belkaZUkladu(uklad, idElementu), przypadkiElementu(uklad, idElementu, model)
```

`nr` to numer pręta albo węzła w dokumencie. `zUklad.parse` jest tylko na granicy, przy przeciąganiu nie jest potrzebny.

## Co sprawdzono

| Co | Z czym | Wynik |
| --- | --- | --- |
| 231 losowych ram i kratownic, płaskich i przestrzennych | PyNite 3.4.0 i OpenSees 3.8.0 | siły do 0,0004% i 0,011% |
| 60 układów z podporami pod kątem, połączeniami podatnymi, łącznikami i ścinaniem | OpenSees | jak wyżej |
| 200 układów, które nie stoją | rząd macierzy więzi, numpy | wszystkie wykryte, liczba więzi ta sama |
| 12 zadań z wykładów | research/22b i materiały | zgodne |
| losowe belki silnika i przykłady jako układy | silnik belek | te same siły, reakcje, ugięcia, obwiednie i sprawdzenia nośności |
| równowaga, praca wirtualna, metoda sił, Maxwell, obrót całości, podział pręta | same prawa mechaniki | bez wyjątków |

Szczegóły i pułapki bibliotek: [weryfikacja/uklady](../weryfikacja/uklady/README.md).

Różnica względem belki: silnik belek ogranicza rozciąganie od ochłodzenia, bo beton wtedy pęka. Układ jest liniowy i tego nie robi.

## Czego tu nie ma

- Drugiego rzędu, wyboczenia ramy, dużych przemieszczeń, zarysowania w ramie, cięgien i podpór tylko dociskających.
- Skrępowanego skręcania przekrojów otwartych. Skręcanie jest swobodne, jak w belce.
- Mimośrodu między środkiem ciężkości a środkiem ścinania pręta w węźle. Siła bez podanej wysokości nie skręca, tak jak w belce.
- Przejazdu pojazdu i obwiedni kombinacji normy dla całego układu. Element żelbetowy bierze je z silnika belek przez `przypadkiElementu`.
- Układu tarcz sztywnych i łuku. Łuk da się dziś narysować jako łamaną.
