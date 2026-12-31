# Architektura układów prętowych

Dotyczy pakietu `pakiety/uklady`: ram płaskich i przestrzennych, kratownic, rusztów i belek ciągłych. Zasady wspólne dla całego programu są w [ARCHITEKTURA.md](ARCHITEKTURA.md) i obowiązują także tutaj: jeden dokument, reszta to czyste funkcje, bez stanu globalnego, walidacja tylko na granicy.

## Zasada

`Uklad` to dokument: węzły, pręty i to, co na nie działa. `policzUklad(uklad)` jest czystą funkcją. Płaska rama, kratownica i ruszt to ten sam dokument z ograniczeniem, a nie osobne programy.

Trzy warstwy, każda wie tylko o tej pod sobą:

```
element konstrukcyjny   belka, słup i stopa, później tarcza: zbrojenie, środowisko, warunki normy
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
  rodzaj: 'uklad'; wersja: 2; nazwa: string;
  ruchy?: Ruch[];                 // które ruchy węzły w ogóle mają. Brak = wszystkie sześć
  wezly: { id; x; y; z; podpora?: { wiezy: Record<Ruch, Wiez>; obrot?; szerokosc?; zakotwienie?; kotwa? } }[];
  materialy: ({ rodzaj: 'beton'; beton: KlasaBetonu; ... } | { rodzaj: 'wlasny'; E; G?; ... })[];
  przekroje: ({ rodzaj: 'ksztalt'; ksztalt: Przekroj } | { rodzaj: 'kolo'; srednica } | { rodzaj: 'wlasny'; A; I; ... } | { rodzaj: 'sztywnosc'; EI?; EA?; ... })[];
  prety: { id; od; do; przekroj; material?; obrot?; praca?: 'osiowa'; koniecOd?; koniecDo?: Partial<Record<RuchPreta, Wiez>> }[];
  przypadki: { id; nazwa; dzialanie: IdOddzialywania; ciezarWlasny?; obustronny?; grupa? }[]; // śnieg i wiatr: grupa albo dowolnie: true, zKlimatu?
  obciazenia: ObciazenieUkladu[]; // każde należy do przypadku
  kombinacje?: { id; nazwa; mnozniki: Record<idPrzypadku, number> }[];
  obwiednia?: { kombinacja?; gammaGsup?; gammaGinf?; gammaQ?; ksi?; szachownica?; przechyl?: 'norma' | 'zajecia' };
  elementy?: ElementUkladu[];     // belka albo słup na ciągu prętów, stopa pod węzłem
  laczniki?: { id; a; b; wiezy: Partial<Record<Ruch, Wiez>> }[]; // dwa węzły w jednym miejscu
  scinanie?: boolean;             // czy ścinanie też wygina pręty
  zapis?: { l?; EI? };            // ile metrów ma l i ile kNm² ma EI, gdy zadanie jest na literach
}
```

### Osie i znaki

- Osie globalne są takie jak w belce: x w prawo, y w górę, z ku patrzącemu.
- Oś pręta biegnie od `od` do `do`. Wysokość przekroju leży w płaszczyźnie pionowej i góra zostaje górą także wtedy, gdy pręt narysowano od prawej. W pręcie pionowym góra przekroju patrzy w lewo. `obrot` obraca przekrój tak samo jak `belka.obrot`.
- N, V, M, T i `bok` znaczą w pręcie dokładnie to, co w belce (`wyniki.ts` silnika). Pręt poziomy narysowany w prawo jest belką.
- Rama płaska (`ruchy` z `OGRANICZENIA`) obciążona w bok, skręcana albo ze stropem na mimośrodzie liczy się w przestrzeni: w bok trzymają ją podpory i węzły, w których spotykają się pręty różnych kierunków, a węzeł wstawiony w prosty pręt nie. Gdy bez tego pręt kręciłby się wokół osi, podpory trzymają też obrót. Stopień niewyznaczalności zostaje z płaszczyzny (`modelWPlaszczyznie`). Robi to `policzKonstrukcje`, którego używa wszystko, co sprawdza elementy, a `policzUklad` zostaje ścisły dla metod mechaniki i wymiany plików. Pilnuje tego `w-bok.test.ts`.
- Dokument nie przyjmuje obciążenia poza prętem (z luzem 1 cm na zaokrąglenia), ani nierównego ogrzania przekroju bez wysokości. `zUklad` mówi, co wpisać zamiast. Zapis sprzed tego zakazu otwiera `poprawStaryUklad`: usuwa to, co i tak na nic nie działało, więc siły zostają te same, a ekran pokazuje listę poprawek. Bez niego każdy nowy zakaz w schemacie zamykałby stare pliki. Agent i serwer przy zapisie dostają odmowę, a nie poprawkę. Oś pojazdu może stać poza prętem i wtedy na niego nie działa: ekran mówi to przy polu, a agent czyta to w opisie pojazdu. Tylko pojazdu, który stoi w całości obok, nie da się wpisać.
- Przejazd pojazdu to osobny przypadek na każde położenie, a w kombinacji działa najwyżej jedno (`przejazd.ts`). Każda z trzech najcięższych osi staje co 1/80 pręta i tuż przy węzłach, więc w tych miejscach siły są dokładne, a między nimi najwyżej o 1,3% za małe. `przejazd.test.ts` porównuje to ze wzorami PL/4 i P(2L - c)²/8L, z belką policzoną osobno i z losowymi położeniami. Reszta obciążeń schematu działa razem z pierwszym pojazdem, a kolejne pojazdy jeżdżą niezależnie. Pilnują tego `nie-da-sie-wpisac.test.ts` i `stary-zapis.test.ts`.

### Jeden język więzi

`Wiez` z `podpory.ts` (`wolny`, `zablokowany`, `{ sztywnosc }`) opisuje trzy rzeczy, każdą w sześciu kierunkach:

- **podporę**, w osiach globalnych albo obróconych, np. wałek na pochyłej ścianie,
- **koniec pręta**: przegub to `wolny` obrót, połączenie podatne to sprężyna. Przegub należy do końca pręta, bo w jednym węźle część prętów może być połączona sztywno, a część nie,
- później **stopę na gruncie**, która jest podporą sprężystą.

### Zadania z mechaniki budowli

Wymagania z zajęć z mechaniki budowli:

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
| sztywność gruntu pod stopą | `podpora.wiezy`, tak jak dziś sztywność słupa trafia do podpory belki | moduł podłoża. Sama stopa już jest: [STOPA.md](STOPA.md) |
| tarcza | nowa lista `tarcze`: obrys, otwory, grubość, węzły na brzegu | własna siatka, której węzły i macierze dochodzą do tej samej `Siatka` |
| cięgno, podpora tylko dociskająca | pole pręta albo podpory | powtarzanie obliczeń |
| mimośród pręta w węźle | pole pręta | sztywne ramię w macierzy pręta |

## Kombinacje i obwiednia całej ramy

Student ma kilka schematów śniegu i wiatru, z których działa najwyżej jeden, i chce wiedzieć, która kombinacja decyduje w każdym miejscu ramy. Zapisują to dwa pola dokumentu. Śnieg i wiatr muszą mieć relację wprost, `grupa` albo `dowolnie: true`, bo bez niej kilka układów działałoby naraz. Pilnuje tego typ i schemat danych, a układy tej samej pogody w dwóch grupach dokument odrzuca. Stary plik daje te same liczby co przedtem.

| Pole | Znaczenie | Brak pola |
| --- | --- | --- |
| `przypadki[].grupa` | przypadki z tą samą grupą wykluczają się i każdy działa w całości, na całej ramie naraz. Muszą mieć to samo `dzialanie`, a stałe nie mogą mieć grupy | przypadek dodaje się do pozostałych, a zmienny dzieli się na rygle |
| `obwiednia` | współczynniki kombinacji i przechył dla całej ramy, wspólne dla obwiedni i każdego elementu. Pominięte pole w środku to załącznik krajowy | każdy element bierze współczynniki ze swoich `parametry`, a rama jest prosta |

Relacje z zajęć w tym zapisie: stałe „i” to zwykłe przypadki `G`, użytkowe „lub” to przypadki bez grupy, śnieg i wiatr „albo” to jedna grupa na każde pochodzenie.

Użytkowe dachu (kategoria H) nie działa razem ze śniegiem ani z wiatrem na dachu, PN-EN 1991-1-1, 3.3.2(1). Tej relacji nikt nie wpisuje: dana `NA_DACHU_OSOBNO` w silniku dzieli każdą regułę kombinacji na dwie, raz bez klimatu i raz bez użytkowego dachu. Bierze ją belka, rama, strop i płyta, bo wszystkie szukają najgorszego układu tą samą funkcją. Wiatr, który w swoim schemacie nie obciąża prętów z użytkowym dachu, działa razem z nim. Gdy tylko część schematów wiatru z jednej grupy omija dach, cała grupa zostaje razem, co jest po bezpiecznej stronie.

**Rygiel podzielony węzłami** jest jeden (`ciagi.ts`): biegnie prosto, z tym samym przekrojem i sztywnym połączeniem, aż do podpory, słupa albo zastrzału od spodu. Goły węzeł i słup stojący na ryglu go nie kończą. Kombinacje, zestawienie, element żelbetowy i podpisy obwiedni biorą cały rygiel, więc wstawiony węzeł nie zmienia żadnej liczby. Słup na razie dzieli się na pręty.

**Kombinacja wyjątkowa** (6.11b) wchodzi do obwiedni nośności sama, gdy rama ma przypadek `wyjatkowe`. Działa jeden naraz, z mnożnikiem 1.

### Jedno źródło sił

`rama.ts` liczy ramę raz i wybiera najgorszy układ dla dowolnego skutku, który jest liniową funkcją stanu: momentu w miejscu x, reakcji, nacisku pod krawędzią stopy. Regułę 6.10, 6.10a i 6.10b zna tylko `kombinacje.ts` silnika.

```
Uklad ── ramaWKombinacjach ──> RamaWKombinacjach ──┬─ obwiedniaRamy, skrajnaNaPrecie     wykres i podpis
         przypadki, prosta i dwie krzywe           ├─ zestawienieRygli, Slupow, Stop      tabele
                                                   ├─ przypadkiElementu ──> analizuj      rygiel
                                                   ├─ policzSlupUkladu ──> policzSlup     słup
                                                   └─ silyNaStope ──> policzStope         stopa
```

- **Kombinacji nie wypisujemy.** Sześć rygli z użytkowym, trzy układy śniegu i dwa wiatru to już tysiące kombinacji. Z grupy bierze się jeden schemat, ten, który najbardziej szkodzi, a wiodące obciążenie wybiera się po tym, ile dodaje.
- **Przechył** to siły θ·N w węzłach, policzone osobno dla każdego przypadku, więc rama krzywa w prawo i w lewo dalej jest liniowa. To samo co przesunięcie węzłów o y/200. Obwiednia obejmuje trzy ramy, a przy każdej liczbie stoi, z której pochodzi. Słup w takiej ramie nie dostaje imperfekcji drugi raz. Użytkowalność bierze ramę prostą, 5.2(3).
- **Wersje w silniku.** Rygiel dostaje te trzy ramy jako jedną listę `Przypadek[]` z polem `wersja`. W jednym układzie działają tylko przypadki jednej wersji. Dzięki temu wszystkie sprawdzenia belki biorą przechył bez zmian w sobie.
- **Siła podłużna i zginanie w bok** z ramy są w przypadkach rygla zawsze, gdy nie są zerem, a `analizuj` włącza wtedy sprawdzenia ze ściskaniem i zginaniem ukośnym. Wcześniej ginęły, gdy na samym ryglu nic nie leżało w tym kierunku.
- **Stopa bez pola `sily`** bierze zestawy z ramy przy każdym przeliczeniu. Każdy ma siły stałe i zmienne charakterystyczne dla gruntu oraz `zRamy.razem`, czyli dokładnie tę kombinację obliczeniową, którą pokazuje zestawienie. Poza skrajną siłą i momentem są tam największy i najmniejszy nacisk pod każdą krawędzią, bo o stopie potrafi zdecydować układ bez żadnej siły największej.
- **Kombinacja z zestawienia w ryglu.** `analizuj(projekt, …, pokazany)` rysuje w stanie `sgn` podany układ zamiast najgorszego. Sprawdzenia dalej biorą wszystkie układy, więc wynik się od tego nie zmienia.
- Trzy ostatnie policzone ramy są zapamiętane. Zmiana zbrojenia albo wymiarów stopy nie liczy ramy od nowa.

## Belka jako układ

`ukladZBelki(projekt)` i `belkaZUkladu(uklad, idElementu)` są swoimi odwrotnościami.

- Podpory, przeguby i końce belki stają się węzłami. Podpora bez zmian trzyma to, co trzymała. Wszystkie obciążenia zostają, każde we własnym przypadku, bo tak liczy je belka.
- Zbrojenie, środowisko, pożar i współczynniki idą do elementu `belka`. Beton idzie do materiału, bo decyduje o sztywności.
- `Projekt` nie znika. Zwykła belka dalej idzie swoją szybką drogą i ma pełny zestaw ekranów. Zamiana następuje dopiero wtedy, gdy ktoś dorysuje do niej słup.

## Pręt układu w sprawdzeniach żelbetu

Sprawdzenia silnika biorą siły z listy `Przypadek[]` na stacjach `model.x`. `przypadkiElementu(...)` oddaje dokładnie taką listę, tylko policzoną przez ramę, a `analizuj(projekt, uproszczenia, zUkladu)` ją przyjmuje. Lista zostaje w wyniku jako `zUkladu`, więc `sladObliczen`, `zapasBelki` i `ugiecieWCzasie` liczą z tych samych sił. Bez trzeciego argumentu belka liczy siły sama, tak jak dotąd.

| Sprawdzenie | Rygiel ramy | Co trzeba |
| --- | --- | --- |
| zginanie, ścinanie, skręcanie, zginanie ukośne z siłą podłużną | działa | tylko wejście na przypadki |
| kombinacje i obwiednie | działa | tylko wejście na przypadki |
| warunki konstrukcyjne, rysy, naprężenia | działa | tylko wejście na przypadki |
| redukcja siły przy podporze, zakotwienie, moment w licu | działa, gdy słup pod ryglem jest podporą elementu o swojej szerokości | element ustawia podpory w węzłach, w których coś rygiel trzyma |
| szerokość współpracująca | przybliżona | l₀ między zerami momentu z ramy zamiast z tablicy |
| ugięcie zarysowanej belki | wymaga zmiany | silnik dopasowuje krzywiznę do nieruchomych podpór, a węzły ramy się przesuwają i obracają. Trzeba podać ich ruch, tak jak dziś `podatne` |
| smukłość i drugi rząd (`sciskanie.ts`) | wymaga zmiany | l₀ bierze się tam z podpór belki. Dla słupa liczy je już `dlugosc.ts`, tę samą funkcję może dostać ściskany rygiel |
| próba do zniszczenia, pożar niewyznaczalnej belki | nie działa | przejście momentów między prętami całej ramy |

## Słup

### Rozważone kształty

| Pytanie | A. Słup jako pionowa belka (`Projekt` z siłą podłużną) | B. Element układu, a norma w osobnej funkcji silnika |
| --- | --- | --- |
| Skąd siły i l₀ | podpory belki udają ramę | z prawdziwej ramy |
| Pręty na obwodzie i koło | `dol`, `gora`, `bok` na odcinkach belki, koła nie ma | własny opis |
| Słup samodzielny | drugi rodzaj dokumentu | układ z jednym prętem |
| Zmiana zbrojenia | cała analiza belki | 0,3 ms, bez ramy |
| Ryzyko dla belek | każda zmiana dotyka ich drogi | żadne |

**Wybór: B.** Granica biegnie tam, gdzie kończy się wiedza: silnik zna przekrój i normę, ale nie wie, w czym słup stoi. Układ zna ramę, ale nie zna normy. Łączy je `DaneSlupa`.

```
Uklad ── slup.ts ──> DaneSlupa ── silnik/slup ──> WynikSlupa, RozdzialSlupa[]
         siły zestawów, l₀, przechył      smukłość, momenty, krzywa M-N, 9.5, dobór
```

### Element

```ts
interface ElementSlup {
  id; rodzaj: 'slup'; prety: string[];                 // ciąg prętów o jednym przekroju: prostokąt albo koło, beton
  stalPodluzna; stalStrzemion; srodowisko; parametry;  // te same pola co w belce
  zbrojenie: {
    otulina; odchylkaOtuliny?;
    prety: { uklad: 'boki'; dol; gora; przod; tyl: { liczba; srednica } }   // dol i gora razem z narożnymi
         | { uklad: 'okrag'; liczba; srednica };
    strzemiona: { srednica; rozstaw; rozstawPrzyKoncach; odcinekPrzyKoncach?; spinki };
  };
  zestawy?: 'norma' | 'wpisane';                       // wpisane = `kombinacje` dokumentu są już obliczeniowe
  wyboczenie?: { pion?; bok?: { droga?: 'tablica' | 'wezly' | 'silaKrytyczna'; l0?; stezony? } };
  sztywnoscRygli?; wSwietle?; metoda?: 'krzywizna' | 'sztywnosc';
  imperfekcja?: 'mimosrod' | 'uproszczona' | 'przechyl'; przyblizoneAB?; pelzanie?; udzialDlugotrwaly?;
}
```

- `pion` to zginanie na wysokości h przekroju (moment wokół osi y), a `bok` na szerokości b (wokół z). W słupie płaskiej ramy bez obrotu `pion` leży w płaszczyźnie ramy.
- Strony przekroju nazywają się jak w belce. W pionowym słupie `gora` patrzy w lewo, a `dol` w prawo.
- W całym module słupa **ściskanie jest dodatnie**. W reszcie programu dodatnie jest rozciąganie. Zamienia je tylko `slup.ts`.
- Słup z podpór: `slupNaPodporach({ dol, gora, sily: [{ N, H, M }] })`. Słup z sił przepisanych z zadania: `slupZSilami({ l0, stezony, sily: [{ N, M: [góra, dół] }] })`. Oba oddają zwykły `Uklad`.

### Siła krytyczna i drugi rząd

1. **Pręt ściskany jest dokładny** (`statyka/pret-sciskany.ts`). Moment ma dodatkowy wyraz N·w', a rozwiązanie jest szeregiem potęgowym. Jeden pręt wystarcza, bez dzielenia na elementy, także przy sile zmiennej na długości.
2. **Mnożnik krytyczny** to pierwszy, przy którym macierz układu przestaje być dodatnia. Liczba ujemnych wyrazów na przekątnej mówi, ile postaci wyboczenia minęło, więc żadnej nie da się przeskoczyć. Obok jest wynik z macierzą geometryczną i podziałem na 1, 2, 4 elementy, bo tak liczy się na zajęciach. W ramie z Poznania daje to 158,5 wobec dokładnych 119,2.
3. **Drugi rząd** idzie krokami: siły podłużne z poprzedniego kroku, nowa sztywność, nowe siły. Wynik jest zwykłym `Policzony`, więc wykresy i odkształcenie rysują te same funkcje.
4. **Pręt mocno naciągnięty**, na przykład stalowy ściąg, składa się z połówek (`statyka/pret-naciagniety.ts`). Szereg rośnie w nim jak e^(kL), więc policzony naraz gubi wszystkie cyfry: przy k·L powyżej 14 wynik był przypadkowy. Kawałek ma k·L najwyżej 6 i błąd poniżej 10⁻⁶.
5. **Szukanie zawsze się kończy.** Gdy wyznacznik nie jest liczbą albo kroków jest za dużo, wynik ma `uwagi` ze zdaniem dla człowieka zamiast mnożnika.
6. Przechyły są małe, materiał sprężysty. Rysy i pełzanie uwzględniają dopiero metody normy dla słupa.
7. **Cała rama** (`statecznosc-ramy.ts`) bierze kombinację, w której mnożnik jest najmniejszy. Praca sił podłużnych na postaci wyboczenia jest liniowa, więc najgorszą kombinację dla danej postaci wybiera ta sama funkcja co dla momentu, a potem postać liczy się od nowa, aż przestanie się zmieniać. Start jest z sumy ściskania i z najbardziej ściskanych prętów. Długość wyboczeniowa opisuje tylko pręt, w którym postać naprawdę wykonuje pracę.
8. **Czy trzeba liczyć drugi rząd:** stal od mnożnika 10 nie musi (PN-EN 1993-1-1, 5.2.1(3)). Żelbet nie musi, gdy momenty od przechyłu rosną o mniej niż 10% (PN-EN 1992-1-1, 5.8.2(6)), a wzrost to 1/(1 − 1/α).

### Nośność graniczna ramy

1. Rachunek jest w `pakiety/metody` (`nosnosc.ts`), ten sam dla zadania w Mechanice i dla ramy. Oszacowanie od dołu to programowanie liniowe, a mechanizm bierze się z miejsc, w których moment dochodzi do granicy.
2. `nosnoscRamy.ts` zamienia ciężar własny na obciążenie prętów i szuka najgorszej kombinacji. Praca obciążeń na mechanizmie to suma momentów sprężystych w przegubach razy ich załamania, więc jest liniowa i wybiera ją ta sama funkcja co dla momentu. Start jest z mechanizmów belkowych każdego pręta i z przechyłu każdego piętra.
3. Nazwa wynika z ruchu: węzły stoją (belkowy), węzły jadą, a pręty są proste (przechyłowy), jedno i drugie (złożony).
4. Siła podłużna nie zmniejsza nośności przekroju, a odchyłki od pionu rachunek nie zna. Ekran mówi o obu.

### Długość wyboczeniowa trzema drogami

| Droga | Jak |
| --- | --- |
| rysunek 5.7 | schemat rozpoznany z podatności końców. Dla węzłów podatnych rysunek podaje tylko zakres |
| (5.15), (5.16) | słup wyjęty z ramy, węzły bez przesuwu, w węźle moment 1 kNm. Obrót to θ/M z definicji normy. Słup z sąsiedniego piętra dolicza się do słupa, 5.8.3.2(4) |
| (5.17) | siła krytyczna całej ramy |

- Rygle mają połowę sztywności, bo są zarysowane, 5.8.3.2(5). To przyjęcie własne, do zmiany w `sztywnoscRygli`. Skręcania rygli nie liczymy.
- **Stężony czy przechyłowy** program poznaje sam: liczy siłę krytyczną jeszcze raz z węzłami, które nie mogą się przesunąć. Gdy różnica jest mniejsza niż 10%, układ jest stężony.
- **Połowę sztywności traci tylko rygiel, który pęka.** Mówi o tym `material-preta.ts`: beton pęka, a materiał własny o module powyżej 60 GPa nie, bo tak sztywnego betonu nie ma. Pozostały materiał własny może być betonem, więc zostaje przy połowie, a krok mówi dlaczego.
- Gdy o wyboczeniu ramy decyduje inny słup, długość z siły krytycznej jest za duża. Program o tym mówi, a domyślnie bierze wzory z podatności węzłów.
- Płaska rama nie zna swojej drugiej płaszczyzny. Przyjmujemy l₀ = l i mówimy o tym w wyniku.

### Rozstrzygnięcia normy

| Miejsce | Co robimy |
| --- | --- |
| załącznik krajowy | γ_C = 1,4. θ₀, λ_lim, γ_CE i całe 9.5 zostają zalecane, bo Ap3 nie daje im własnych punktów |
| C w (5.13N) | 0,7, gdy słup jest przechyłowy, gdy moment z obciążeń jest mniejszy niż od imperfekcji albo gdy coś obciąża słup na długości |
| 6.1(4) | e₀ to dolna granica gotowego M_Ed, a nie dodatek |
| 5.8.9(2) | imperfekcja tylko w jednym, gorszym kierunku. Sprawdzamy oba układy |
| zginanie ukośne | decyduje dokładny rachunek z ukośną osią obojętną. (5.38) i (5.39) stoją obok |
| beton w miejscu prętów | odejmujemy, tak jak w belce. Nomogramy go zwykle nie odejmują i dają kilka procent więcej |
| stal przy samym ściskaniu | 400 MPa, bo skrócenie nie przekracza 2‰ |
| ścinanie | siła poprzeczna z pierwszego rzędu. W kole szerokość jest najmniejsza między pasami, czyli na poziomie rozciąganych prętów, a okrągłe strzemię liczy się z π/4 |
| zapas | siły rosną razem z imperfekcją i drugim rzędem, więc to nie jest odwrotność wytężenia |
| zestawy sił | N_max, N_min, M_max i M_min na obu końcach i między nimi, a do tego siła i moment rosnące razem w kilku proporcjach, bo najgorszy punkt nie musi mieć żadnej z sił największej |

### Kontrakt dla ekranu

```ts
policzSlupUkladu(uklad, idElementu): { ok: true; dane; wynik; dlugosci; przechyl; mnozniki; strony; rama } | { ok: false; uwagi }
zestawZKombinacji(slup, kombinacja): number | null // który zestaw słupa jest tą komórką zestawienia ramy
policzSlup({ ...dane, zbrojenie })                 // po zmianie samych prętów, 0,3 ms
wynik.krzywe.pion.punkty                           // zamknięta krzywa M-N, kN i kNm
wynik.krzywe.pion.charakterystyczne                // punkty z nazwami z PUNKTY_KRZYWEJ
wynik.zestawy[i].kierunki.pion: { M0; MEd; MRd; smuklosc; krzywizna; sztywnosc; mimosrody; wytezenie }
wynik.zestawy[i].ukosne, wynik.sprawdzenia, wynik.miarodajny
wynik.zestawy[i].scinanie.pion                     // V_Ed, V_Rd,c, V_Rd,s, V_Rd,max z 6.2
zapasSlupa(dane): { mnoznik; zestaw }              // ile razy mogą wzrosnąć wszystkie siły naraz
ocenaZestawow(dane)(skalujZestaw(zestaw, k))       // ten sam słup przy k-krotnych siłach, do próby
nosnoscPrzySile(geometria, materialy, N, M, Mbok)  // oś obojętna i siły w dowolnym punkcie krzywej
wymiarujSlup(dane, sytuacja, kierunek, N, M, 'symetryczne' | 'niesymetryczne')
dobierzZbrojenieSlupa(slup, 'obie' | 'brak'), krokiSlupaUkladu(slup, nrZestawu?)

wyboczenie(wynik, mnozniki?, { elementy: [1, 2, 4] }): { mnoznik; naZajeciach; postac; N }
drugiRzad(wynik, mnozniki?): { ok; wynik; stan; pierwszy; kroki; krytyczny }
rozdzialSilyKrytycznej(wynik, wyboczenie), rozdzialDrugiegoRzedu(wynik, drugiRzad)
```

`(M0, N)` i `(MEd, N)` to dwa punkty na jednym wykresie. Odległość między nimi dokłada imperfekcja i drugi rząd.

## Zapis i wersje

- `Uklad` ma `rodzaj: 'uklad'` i własny numer wersji. `Projekt` belki nie ma pola `rodzaj` i zostaje przy swojej wersji 1, więc stare pliki i baza są ważne bez zmian.
- `wczytajDokument(json)` rozpoznaje belkę albo układ i podnosi stary układ do bieżącej wersji listą funkcji `MIGRACJE`, tak jak baza podnosi swój schemat.
- Pole dodane później jest opcjonalne i nie zmienia wersji. Wersja rośnie tylko wtedy, gdy stare pole zmienia znaczenie. Układ ma wersję 2: brak relacji przy śniegu i wietrze znaczył kiedyś „dowolnie”, a dziś jest błędem.
- Serwer i przeglądarka zapisują wszystkie rodzaje na jednej liście. Baza nie potrzebowała migracji. Wołają `wczytajTresc` z `@strzemie/dokumenty`, które ma jedną listę rodzajów, a belkę i układ oddaje tej funkcji.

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
| `przemieszczenie.ts` | przemieszczenie punktu, także z wykresem jednostkowym z układu podstawowego, a w przegubie obrót każdej strony i wzajemny |
| `wiezi.ts` | więzi do zdjęcia i kilka sprawdzonych układów podstawowych |
| `metodaSil.ts` | δ, wyrazy wolne, równania, nałożenie, szczelina i kontrola kinematyczna |
| `silyWPretach.ts` | wzory N, T i M w przedziałach każdego pręta, x od wybranego końca |
| `reakcje.ts` | reakcje i równania, z których wychodzą. Wartości bierze z silnika, a równania, które dałyby co innego, odrzuca |
| `linia.ts` | linia ugięcia belki o stałym EI jednym wzorem, z nawiasami Clebscha |
| `stopien.ts`, `zapis.ts` | wzory i oznaczenia z Poznania, Wrocławia i Szczecina, cztery cyfry znaczące |
| `profile.ts` | grupy prętów z własnym profilem, E i naprężeniem dopuszczalnym, naprężenia w każdej grupie i dobór |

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

### Skąd liczby profili

Mechanika budowli i dowolny przekrój biorą profile z jednego miejsca, `silnik/przekroj/profile-dane.ts`, a A, I i W liczą z tego samego brzegu z zaokrągleniami.

- UPE: h, b, t_w i t_f z EN 10365, takie same jak w DIN 1026-2:2002-10. UPE 200 ma środnik 6,0 mm, a UPE 300 9,5 mm. Tak samo podają je [Peiner Träger](https://www.peiner-traeger.de/fileadmin/mediadb/ptg/produkte/lieferprogramm/ptg_technlp_upe.pdf) i [stahlhandel.pl](https://www.stahlhandel.pl/upload/public/strona/dokumenty/upe.pdf).
- Na uczelniach krążą też tablice UPE z grubszym środnikiem i większym polem. W normach i katalogach, które udało się znaleźć, takich wymiarów nie ma, więc ich źródła nie znamy. Kto ma liczyć z takich tablic, wybiera „Z innych tablic” i przepisuje A, I, W i h.
- Przy ceownikach liczymy zginanie względem osi mocniejszej. Skręcania od siły poza środkiem ścinania nie ma.
- Profil na początek i „Dobierz profile” to najlżejsze z rodziny, przy których |N|/A + |M|/W od sił nie przekracza σ dopuszczalnego. Nowy profil zmienia stosunek sztywności, więc rachunek się powtarza, aż się ustali.

### Metoda przemieszczeń

Ujęcie klasyczne jest osobnym rachunkiem, a nie rozpisanym silnikiem: momenty wychodzą ze wzorów transformacyjnych, reakcje w blokadach z równowagi węzła i z pracy na łańcuchu kinematycznym. Silnik daje tylko siły pręta utwierdzonego pod dowolnym obciążeniem (`silyWyjsciowe`) i wykresy do narysowania. Dlatego test, który porównuje oba na 200 układach, naprawdę coś sprawdza.

| Plik | Co robi |
| --- | --- |
| `kartka.ts` | jedyne miejsce, w którym znaki silnika zamieniają się na znaki z zeszytu: y w dół, obrót i moment na końcu pręta zgodnie z zegarem |
| `lancuch.ts` | sztywne pręty z przegubami w węzłach: ile mają ruchów i jakie kąty ψ daje przesuw o 1 |
| `metodaPrzemieszczen.ts` | niewiadome, stany z = 1, p, t i Δ, rᵢₖ, równania, M, T i N na końcach oraz kontrola statyczna |

- Pręty są nierozciągliwe i nie odkształcają się od ścinania, tak jak na zajęciach. `bezWydluzen` robi taki układ z każdego zadania, a różnicę wobec prawdziwego EA widać dopiero w ujęciu macierzowym.
- Wspornik i koniec pręta w węźle, którego nic więcej nie obraca, nie mają niewiadomych. Ich moment jest znany z równowagi.
- Kontrola kinematyczna jest w tej metodzie spełniona dla każdych z, bo zgodność przesunięć zakłada się z góry. Łapie błąd we wzorach, a błąd w równaniach pokazuje dopiero kontrola statyczna. Ekran mówi to wprost.
- Ujęcie macierzowe (`macierzowa.ts`) ma wzory czterech rodzajów elementu w jednej tablicy i z niej bierze i LaTeX, i liczby. Belka ma w węźle v i φ, rama także u, a kratownica u i v. Obrót w przegubie znika przez redukcję statyczną. Wersji bez redukcji nie ma.
- Rama bez podanego EA dostaje EA = 100 EI : m², tyle co dwuteownik 240, bo w macierzy coś musi stać. Ekran mówi, że to przyjęto. Silnik przyjąłby pręt nierozciągliwy, więc siły różnią się o ułamek procenta.
- Ujęcie klasyczne nie obejmuje kratownic, łyżwy w przęśle, połączeń sprężystych i belek leżących na sobie. Wynikiem jest wtedy powód, a nie liczby.

### Nośność graniczna

`nosnosc.ts` ma dwa rachunki, które nic o sobie nie wiedzą. `mechanizm(...)` składa ruch sztywnych kawałków z samych więzi i liczy mnożnik z równania pracy. `nosnoscStatyczna(...)` szuka największego mnożnika, przy którym |M| ≤ M_pl, programowaniem liniowym (`simpleks.ts`). Pod obciążeniem ciągłym oba same znajdują miejsce przegubu. Test na 200 losowych belkach i ramach porównuje ich wyniki.

- Obciążenia rosną razem. Temperatura, osiadanie i sprężyny nie zmieniają obciążenia granicznego, więc odpadają.
- Warunkiem jest sam moment. Siła podłużna i poprzeczna nie zmniejszają M_pl.
- `rozkladMechanizmu(...)` daje oszacowanie od dołu dla mechanizmu, który ktoś postawił: w przegubach M_pl, a reszta ułożona najlepiej, jak się da.
- `zelbet.ts` bierze M_pl z krzywej moment-krzywizna belki, osobno dołem i górą, i porównuje mechanizm z Próbą bez ciężaru własnego. Mechanizm zakłada, że przegub obróci się o tyle, ile trzeba, a Próba to liczy.

### Drgania z masami skupionymi

`drgania.ts` stawia masę w węźle, dzieląc pręt, i szuka współrzędnych, których przesunięcia nie wynikają z pozostałych. Dwie masy na nierozciągliwym ryglu idą w bok razem, więc są jedną współrzędną z sumą mas. Podatności δ to te same rozpisane iloczyny co w metodzie sił, a problem własny ([1] − ω²·δ·M)·A = 0 rozwiązują obroty Jacobiego po rozkładzie δ = L·Lᵀ. Tłumienia w rachunku nie ma, jak na zajęciach. Ruch na ekranie ma 5% tłumienia, żeby szarpnięta konstrukcja się uspokoiła. Kratownic z masami nie liczymy, bo tam decyduje wydłużenie prętów.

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
ramaWKombinacjach(uklad, parametry?, przechyl?): { ok: true; rama; opis; wersje; przechyl; ... } | { ok: false; uwagi }
obwiedniaRamy(r, stan?, sily?): { prety: { x, przedzial, sily: { M: { min, max }, V, N } }[] } // wykres
skrajnaNaPrecie(r, stan, sila, nr, znak), skrajnaWMiejscu(r, stan, sila, miejscePreta(r, nr, x), znak): { wartosc; x; kombinacja }
skladKombinacji(r, kombinacja): { przypadek; nazwa; mnoznik; prety }[] // „1,35·STA1 + 1,5·EKSP1”
stanKombinacjiRamy(r, kombinacja): Stan, silyOdpowiadajace(r, kombinacja, miejsce, ['N', 'V', 'M'])
zestawienieRygli(r, stan?), zestawienieSlupow(r, stan?), zestawienieStop(r, stan?), silyNaStope(r, wezel, podstawa?)
mnoznikiElementu(r, kombinacja) // ta sama kombinacja jako mnożniki listy `Przypadek[]` rygla, dla `analizuj(..., pokazany)`
// słup, siła krytyczna i drugi rząd: rozdział „Słup”
ukladZBelki(projekt), belkaZUkladu(uklad, idElementu), przypadkiElementu(uklad, idElementu, model)
```

`nr` to numer pręta albo węzła w dokumencie. `zUklad.parse` jest tylko na granicy, przy przeciąganiu nie jest potrzebny.

## Co sprawdzono

| Co | Z czym | Wynik |
| --- | --- | --- |
| 231 losowych ram i kratownic, płaskich i przestrzennych | PyNite 3.4.0 i OpenSees 3.8.0 | siły do 0,0004% i 0,011% |
| 60 układów z podporami pod kątem, połączeniami podatnymi, łącznikami i ścinaniem | OpenSees | jak wyżej |
| 200 układów, które nie stoją | rząd macierzy więzi, numpy | wszystkie wykryte, liczba więzi ta sama |
| 80 ram i słupów: mnożnik krytyczny | OpenSees 3.8.0, wzory Eulera | do 0,05% |
| te same w drugim rzędzie | OpenSees z transformacją PDelta | przesunięcia do 0,008%, momenty do 0,07% |
| krzywa M-N 200 słupów, także ukośnie, 11 765 punktów | structuralcodes 0.8.0 | do 0,05% |
| słupy z [przykładów](../pakiety/silnik/testy/slup-przyklady.test.ts) | Concrete Centre 5.1 do 5.4, JRC B2, hala z Wrocławia | zgodne, różnice opisane w testach |
| obwiednie M, V, N 40 losowych ram z trzema śniegami, dwoma wiatrami i przechyłem, 17 490 wartości | siły z PyNite i 69 312 kombinacji wypisanych po kolei | do 0,0001% |
| te same obwiednie w 24 ramach, a w nich rygiel, słup i stopa | wszystkie kombinacje wypisane w teście, zestawienia i sprawdzenia elementów | te same liczby |
| 13 zadań z wykładów | wyniki z zajęć | zgodne |
| losowe belki silnika i przykłady jako układy | silnik belek | te same siły, reakcje, ugięcia, obwiednie i sprawdzenia nośności |
| równowaga, praca wirtualna, metoda sił, Maxwell, obrót całości, podział pręta | same prawa mechaniki | bez wyjątków |

Szczegóły i pułapki bibliotek: [weryfikacja/uklady](../weryfikacja/uklady/README.md) i [weryfikacja/slupy](../weryfikacja/slupy/README.md).

Różnica względem belki: silnik belek ogranicza rozciąganie od ochłodzenia, bo beton wtedy pęka. Układ jest liniowy i tego nie robi.

## Czego tu nie ma

- Dużych przemieszczeń, zarysowania w ramie, wyboczenia skrętnego i zwichrzenia, cięgien i podpór tylko dociskających.
- W słupie: zakładów i zakotwienia w stopie, rys, pożaru, krótkiego wspornika, metody ogólnej 5.8.6 i przekrojów innych niż prostokąt i koło.
- Skrępowanego skręcania przekrojów otwartych. Skręcanie jest swobodne, jak w belce.
- Mimośrodu między środkiem ciężkości a środkiem ścinania pręta w węźle. Siła bez podanej wysokości nie skręca, tak jak w belce.
- Kombinacji sejsmicznej i drugiego rzędu całej ramy w obwiedni. Słup dolicza drugi rząd u siebie.
- Układu tarcz sztywnych i łuku. Łuk da się dziś narysować jako łamaną.
