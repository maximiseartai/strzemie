# Strop: elementy, które przekazują sobie siły

Dotyczy pakietu `pakiety/strop`, płyty w `pakiety/silnik/src/plyta` i ekranu w `aplikacja/web/src/teczka`. Jak ten ekran wygląda, mówi [INTERFEJS.md](INTERFEJS.md), rozdział „Strop”. Zasady wspólne są w [ARCHITEKTURA.md](ARCHITEKTURA.md). Skąd wymagania: [research/22c](../research/22c-studia-konstrukcje-betonowe.md), rozdział 6.

## Zasada

Projekt stropu to łańcuch: płyta obciąża żebro, żebro podciąg, podciąg słup, słup stopę. `Teczka` to dokument z elementami i połączeniami. Siły między elementami nigdzie nie są zapisane, zawsze wynikają z teczki. Dlatego nie mogą się zestarzeć ani rozjechać z tym, co je wywołało.

Teczka nie jest obowiązkowa. Element `belka` to zwykły `Projekt`, ten sam, który otwiera się dziś, i nic w nim nie wskazuje na teczkę.

## Rozważone kształty

### A. Strop o stałych polach

```ts
interface Strop { plyta: Plyta; zebro: Projekt; podciag: Projekt; slup: Slup; stopa: Stopa }
```

### B. Elementy i połączenia

```ts
interface Teczka { elementy: Element[]; polaczenia: { z: { element; podpora }; do: { element; x? } }[] }
```

### C. Obciążenie, które pamięta źródło

```ts
type Obciazenie = ... | { rodzaj: 'zElementu'; projekt: idProjektu; podpora: id }
```

### D. Jeden układ prętów dla całego stropu

Żebra, podciągi i słupy to pręty jednego `Uklad` z pakietu `uklady`, a płyta obciąża go powierzchnią.

| Pytanie | A. Stałe pola | B. Elementy i połączenia | C. Obciążenie ze źródłem | D. Jeden układ |
| --- | --- | --- | --- | --- |
| Drugie żebro, belka na belce, słup na podciągu | nowe pole za każdym razem | nowe połączenie | tak | tak |
| Kto jest właścicielem siły na styku | nikt, jest wyliczana | nikt, jest wyliczana | kopia w projekcie belki, może być stara | nikt |
| Samo żebro bez teczki | trzeba je z niej wyjąć | to ten sam `Projekt` | projekt wskazuje dokument, którego może nie być | trzeba je wyjąć z ramy |
| Zmiana w `Projekt` i starych plikach | brak | brak | nowy rodzaj obciążenia w całym silniku | brak |
| Liczby jak na zajęciach (8,26 i 15,89 kN/m) | tak | tak | tak | nie: żebra uginają się na podciągu, a na zajęciach leżą na sztywnych podporach |
| Pętla połączeń | niemożliwa | wykrywana w jednym miejscu | trzeba przejść po wszystkich dokumentach | nie dotyczy |

**Wybór: B.** A nie mieści żadnego stropu poza podręcznikowym. C trzyma kopię cudzej siły w dokumencie belki i psuje belkę otwartą bez teczki. D liczy dokładniej, ale inaczej, niż student oddaje, i zabiera mu osobne elementy. Rama płaska z ryglem i słupami zostaje w pakiecie `uklady`.

## Kształt danych

```ts
interface Teczka {
  rodzaj: 'teczka'; wersja: 1; nazwa: string;
  elementy: ({ id; ile? } & (
    | { rodzaj: 'plyta'; plyta: Plyta }
    | { rodzaj: 'belka'; projekt: Projekt }
    | { rodzaj: 'slup'; slup: Slup }
    | { rodzaj: 'stopa'; stopa: Stopa }))[];
  polaczenia: { id; z: { element; nr?; podpora }; do: { element; nr?; x? }; droga?; szerokosc? }[];
  ustawienia: { droga: 'reakcja' | 'pasmo'; skladanie: 'zajecia' | 'uklad' };
}
```

- **Element to rzecz, którą się projektuje**, a nie sztuka. Siedem jednakowych żeber to jeden element z `ile: 7`, jednym przekrojem i jednym zbrojeniem. `nr` w połączeniu mówi, o którą sztukę chodzi, bo każda dostaje inną siłę. Brak `ile` i `nr` = jedna sztuka, więc łańcuch złożony ręcznie ich nie potrzebuje.
- **Połączenie** idzie od podpory do miejsca na następnym elemencie. `x` to miejsce na belce. Płyta obciąża belkę na całej długości, więc `x` nie ma. Słup bierze siłę w głowicy, stopa pod słupem.
- **Rzut nie jest zapisany.** Położenie każdej sztuki wynika z połączeń: żebro stoi tam, gdzie płyta ma podporę, a podciąg tam, gdzie podporę ma żebro. `polozenia(teczka)` odtwarza rzut, a `rzutTeczki(teczka)` jego linie, więc nie ma dwóch prawd o rozpiętości.
- **Podpora bez połączenia** to ściana albo coś spoza teczki. Jej reakcja idzie do gruntu i liczy się w bilansie.

### Płyta

`Plyta` to `Projekt` pasma 1 m, w którym inaczej zapisuje się tylko przekrój i pręty: `grubosc` zamiast `przekroj`, a grupa prętów ma `rozstaw` zamiast `liczba`. Materiały, środowisko, podpory i obciążenia mają te same pola pod tymi samymi nazwami, więc służą im te same pola na ekranie. Obciążenia są w kN/m pasma, czyli liczbowo w kN/m².

`analizujPlyte(plyta)` oddaje ten sam typ co `analizuj(projekt)`, więc wykresy, przekrój, ślad obliczeń i zapas działają bez zmian. Różnice:

- pręty „φ8 co 190” mają w pasmie dokładnie 1000/190 pręta. Pole, średnica i rozstaw są prawdziwe, niczego nie zaokrąglamy do sztuk,
- zamiast warunków dla belek (strzemiona, naroża, ramiona) są warunki z 9.3,
- otulina ma klasę konstrukcji o jeden niższą, bo tak mówi tablica 4.3N o płytach.

### Zapis

Teczka to trzeci rodzaj zapisywanego dokumentu, obok belki i układu. Poznaje się ją po `rodzaj: 'teczka'`, więc stare belki i ramy są ważne bez zmian. `wczytajDokument` z tego pakietu czyta wszystkie trzy. Mieszka tutaj, a nie w `uklady`, bo teczka mieści w sobie pozostałe dokumenty, a pakiety nie mogą zależeć od siebie nawzajem. Program woła `wczytajTresc` z `@strzemie/dokumenty`, które zna jeszcze ścianę i płytę.

## Jak idą siły

### Składniki, a nie jedna liczba

Reakcja na styku to lista składników: stałe i każde pole obciążenia zmiennego osobno, ze swoją kategorią. Wszystkie są charakterystyczne. Współczynniki i kombinacje nakłada dopiero element, który siłę dostaje.

**Pole** to kawałek podłogi między dwiema podporami płyty i dwiema podporami żebra. Obciążone jest całe albo wcale. To najmniejsza rzecz, o której decyduje układ obciążeń, i ta sama dla wszystkich elementów, na które działa.

Belka jest liniowa, więc dla każdego elementu wystarcza raz policzyć reakcje od jednostkowych obciążeń w miejscach styków. Reszta to dodawanie. Dlatego całe siły stropu mieszczą się w jednej klatce, a siedem żeber kosztuje tyle co jedno.

### Dwa wybory

| Ustawienie | Wartość | Znaczenie |
| --- | --- | --- |
| `droga` | `reakcja` | reakcja belki ciągłej, jak we Wrocławiu |
| | `pasmo` | każde przęsło jak belka swobodnie podparta, więc na podporę idzie połowa przęsła z każdej strony, jak w Rzeszowie |
| `skladanie` | `zajecia` | na każdym styku zostaje największa reakcja i idzie dalej jako jedna liczba |
| | `uklad` | dalej idą pola, więc wszystkie siły w słupie pochodzą z jednego układu obciążeń |

Połączenie może mieć własną `droga`, a przy pasmie także `szerokosc`, gdy na zajęciach pasmo mierzy się w osiach, a rozpiętość płyty w świetle.

Obie drogi `skladanie` to ten sam rachunek. `zajecia` po prostu zwija pola na każdym styku. Dlatego program zawsze zna obie liczby i mówi, o ile suma największych reakcji zawyża słup (`zdanieZawyzenia`). W hali 27 × 18 m to 9%.

- Przy `zajecia` ujemna reakcja, czyli unoszenie, nie idzie dalej, bo na zajęciach się jej nie przekazuje.
- Przy `uklad` słup dostaje siły dokładne, a podciąg sprawdza się na skrajne wartości z każdego żebra osobno, po bezpiecznej stronie. Dokładnie będzie po scaleniu `analizuj(projekt, uproszczenia, zUkladu)` z gałęzi ramy: wystarczy podać mu pola jako przypadki.
- Łańcuch złożony ręcznie, w którym jedno żebro obciąża podciąg w kilku miejscach, nie wie, co stoi obok. Jego pola są w każdym miejscu osobne, więc obie liczby wychodzą prawie takie same. Prawdziwe zawyżenie pokazuje teczka z rzutu.

### Słup i stopa

Słup dostaje zestawy obliczeniowe: N_max z towarzyszącym M, M_max z N i M_min z N. Układ wybiera ta sama funkcja, która szuka kombinacji belki. Do stopy schodzi N z ciężarem słupa, moment w spodzie i siła pozioma.

Nośności słupa i stopy ten pakiet nie liczy. Liczy je silnik, a wejdą w jednym miejscu: `sprawdzElement`. Ich ekrany też podłącza się w jednym miejscu: `EKRANY` w `aplikacja/web/src/teczka/ekrany.ts`. Dopóki stoi tam `null`, strop pokazuje przy nich same siły i to mówi.

### Ciężar liczony raz

Płyta ma już w ciężarze beton nad żebrem. Dlatego belka teowa, która stoi pod płytą z tej samej teczki, dostaje „Ciężar własny bez płyty”, czyli sam środnik pod nią. Belka bez teczki waży tyle co dotąd.

## Co liczy się po zmianie

Dwa poziomy, bo różnią się czasem kilkadziesiąt razy:

1. **Siły całego stropu**, przy każdym ruchu myszy.
2. **Sprawdzenia elementu**, tylko tego, którego coś dotknęło. Element dotknęła zmiana wtedy, gdy zmienił się jego dokument albo siły, które dostaje. Zmiana prętów w żebrze nie rusza podciągu, bo reakcja zostaje ta sama.

Stan elementu:

| Stan | Kiedy |
| --- | --- |
| `policzony` | sprawdzenia pasują do obecnych sił i wszystkie są spełnione |
| `przekroczony` | jak wyżej, ale coś jest przekroczone, albo elementu nie da się policzyć |
| `nieaktualny` | coś nad nim albo w nim się zmieniło i sprawdzeń jeszcze nie powtórzono |

O elemencie decyduje sztuka z największym wytężeniem nośności albo użytkowania. Spełniony przepis konstrukcyjny, na przykład otulina, ma zawsze około 100% i w każdej sztuce tyle samo, więc wybierałby pierwszą z brzegu.

Pętla połączeń (żebro na podciągu, a podciąg na żebrze) nie ma rozwiązania. Teczka z pętlą nie liczy się wcale, a wynik wymienia jej elementy po kolei.

## Rozstawienie z rzutu

`Rzut` to prostokąt hali, kierunek podciągów i osie w środku: podciągów, słupów i żeber. `policzWariant(rzut, zalozenia)` jest czystą funkcją do wołania przy przeciąganiu linii. Oddaje rozpiętości, wymiary wstępne, beton i uwagi, na przykład że pole płyty jest za mało wydłużone na jeden kierunek (5.3.1(5)).

- Wysokość wynika z dwóch warunków i widać oba: smukłość ze wzoru (7.16) i moment 0,1·q·l² przy założonym zbrojeniu (płyta 0,5%, żebro 1,2%, podciąg 1,5%). Decyduje większa.
- `dwaWarianty(hala)` daje podciągi wzdłuż i w poprzek hali. Taką parę oddaje się na zajęciach.
- `teczkaZRzutu(rzut, zalozenia, dotychczasowa?)` robi z wariantu teczkę. Po przesunięciu linii w istniejącej teczce zostają materiały, przekroje i pręty.
- `rzutTeczki(teczka)` czyta z niej linie i założenia z powrotem. Mówi też, czy strop ma jeszcze same wymiary wstępne. `null` = strop złożono ręcznie.
- `zRzutem(teczka, rzut)` przesuwa linie w gotowym stropie. Wymiary wstępne dobierają się wtedy od nowa, wybrane przez kogoś zostają, a elementy dołożone ręcznie przechodzą bez zmian.
- `ustawGrubosc(teczka, id, h)` zmienia płytę razem z półkami belek teowych pod nią, bo to ten sam beton.
- `zazbroj(strop)` dobiera pierwsze zbrojenie. Trwa od 1 do 4 s, więc idzie na życzenie i do osobnego wątku.

## Kontrakt dla ekranu

```ts
// @strzemie/silnik
analizujPlyte(plyta): WynikPlyty            // ten sam kształt co analizuj(projekt)
sladPlyty(wynik, idSprawdzenia): Krok[]     // zamiast sladObliczen, bo warunki `plyta-…` ma tylko płyta
wymiarujPlyte(wynik): WierszPlyty[]         // tabela z zajęć: M, μ, ξ, A_s i „⌀8 co 190” w każdym przęśle i nad każdą podporą
nowaPlyta(), projektPlyty(plyta), zPlyta

// @strzemie/strop, przy każdym ruchu
policzSily(teczka): Sily                    // { ok: false, petla, uwagi } albo siły każdej sztuki, położenia i elementy, których nie da się policzyć
silySztuki(sily, element, nr): SilySztuki   // dostaje, oddaje, a w słupie i stopie przekroje: góra i dół
skrajneStyku(skladniki): { stale; zmienne: { dzialanie; max; min }[] }   // podpis strzałki na styku
zestawySil(przekroje, skladanie, parametry, stan?): ZestawSil[]          // N_max z M, M_max z N, M_min z N
zawyzenie(przekroje, parametry), zdanieZawyzenia(z)
drogaDoGruntu(teczka, sily, { x, z }): { styki; glowna }
bilans(sily): { polozono; naGruncie; pozaTeczka; powielone }
policzWariant(rzut, zalozenia), dwaWarianty(hala)
rzutTeczki(teczka), zRzutem(teczka, rzut), ustawGrubosc(teczka, id, h)
betonStropu(teczka, sily)                                                 // z prawdziwych wymiarów, a nie ze wstępnych
stropHali()                                                               // przykład z Wrocławia, gotowy od razu
wczytajDokument(json)                                                     // belka, układ albo teczka

// @strzemie/strop, w wolnej chwili, po jednym elemencie
doSprawdzenia(teczka, sily, sprawdzone): string[]     // od góry w dół
sprawdzElement(teczka, sily, id): WynikElementu
stanElementu(teczka, sily, sprawdzone, id): { stan; powod }
przelicz(teczka, poprzedni?): PoliczonyStrop          // to samo naraz, dla testów i eksportu
projektZSilami(teczka, silySztuki): Projekt           // belka do otwarcia na ekranie. Wszystko, co dołożyła teczka, poznaje zeStropu(o)
```

- Dokumenty są niezmienne. Po tożsamości obiektu poznajemy, że element się nie zmienił, więc edycja podmienia tylko zmieniony element.
- Obciążenia ze styków są do oglądania. Zapisuje się `element.projekt`, a nigdy `projektZSilami`.
- `sprawdzone` trzyma ekran. Wystarcza mu `SkrotWyniku`, bo pełny wynik ma megabajty tablic. W osobnym wątku wejście wraca jako kopia, więc `wejscie.dokument` trzeba po powrocie podmienić na własny obiekt.
- Słup i stopa mają dziś stan `policzony` także wtedy, gdy nikt nie sprawdził ich nośności. Mówi o tym `powod`. Nośność podłącza się w `sprawdzElement`, w gałęziach `slup` i `stopa`.

## Co sprawdzono

`weryfikacja/strop.py` liczy wszystko od nowa: belki metodą przemieszczeń, a najgorszy układ z definicji, pole po polu. `weryfikacja/porownaj-strop.ts` porównuje, a `npm run weryfikacja` uruchamia go razem z resztą.

| Co | Z czym | Porównań | Największa odchyłka |
| --- | --- | ---: | ---: |
| siły na stykach w 100 losowych stropach, obiema drogami i na oba sposoby składania | Python | 39 004 | 0,0000002% |
| zestawy sił 950 słupów, także z momentem | Python, wszystkie kombinacje 6.10a i 6.10b | 30 500 | 0,0000001% |
| udział siły 1 kN na gruncie | Python, siła postawiona wprost | 3 024 | 0,00000004% |
| suma na gruncie wobec wszystkiego, co położono | same wymiary i obciążenia | 400 | zaokrąglenie |
| moment i potrzebne zbrojenie 80 płyt | Python | 987 | 0,05% |
| nośność 80 płyt na zginanie i ścinanie | całkowanie w 4000 warstw, wzór (6.2) | 233 | 0,0000004% |
| warunki z 9.3 i otulina | przepisane z normy | 400 | zaokrąglenie |

Łańcuch z Wrocławia (`pakiety/strop/testy/wroclaw.test.ts`):

| Styk | Źródło | Program |
| --- | ---: | ---: |
| płyta na żebro, kN/m | 8,26 i 15,89 | 8,26 i 15,89 |
| z pasma 2,25 m, kN/m | 7,51 i 13,50 | 7,51 i 13,50 |
| żebro na podciąg, kN, z liczbami zaokrąglonymi jak w źródle | 80,82 i 129,25 | 80,82 i 129,25 |
| to samo bez zaokrągleń po drodze | – | 80,84 i 129,24 |
| żebro na podciąg z pasma, kN | 73,30 i 108,25 | 73,30 i 108,25 |

Czas po zmianie grubości płyty, M4 Max obciążony innymi testami:

| Co | Łańcuch 5 elementów | Hala 27 × 18 m: 11 żeber, 2 podciągi, 6 słupów |
| --- | ---: | ---: |
| siły na wszystkich stykach | 1,1 ms | 1,4 ms |
| siły i wszystkie sprawdzenia | 58 ms | 224 ms |

Siły mieszczą się w klatce, sprawdzenia nie. Dlatego są osobno, a do ich końca element jest `nieaktualny`.

Ten sam łańcuch wczytany z pliku pokazuje na ekranie 8,3 + 15,9 kN/m i 80,8 + 129,2 kN (`aplikacja/web/e2e/teczka.test.ts`). Gotowy przykład „Strop hali” ma rozpiętości w osiach, 2,25 m zamiast 2,1 m w świetle, więc z reakcji wychodzi w nim 8,5 i 16,5, a z pasma to samo co w źródle, 7,5 i 13,5.

## Czego tu nie ma

- Nośności słupa i stopy, nośności gruntu i przebicia.
- Ugięcia podciągu pod żebrem. Żebra leżą na nieruchomych podporach, jak na zajęciach. Dokładniej liczy to ruszt w pakiecie `uklady`.
- Sił poziomych, skręcania i momentu, które jedna belka oddaje drugiej. Moment z belki dostaje tylko słup.
- Ramy ze słupem nad belką i pod nią. Moment dostaje w całości słup pod belką, a siły z wyższych kondygnacji wpisuje się w słupie.
- Zmniejszenia obciążenia użytkowego dużej powierzchni i wielu kondygnacji, αA i αn.
- Rozpiętości efektywnej z rozpiętości w świetle, 5.3.2.2(1). Płyta we Wrocławiu ma przęsła 2,1 m przy żebrach co 2,25 m i takie trzeba wpisać. Obciążenie nad samym żebrem wtedy ginie, więc bilans się nie domknie.
- Mniejszego współczynnika ciężaru w przęsłach bez obciążenia zmiennego (1,0·g we Wrocławiu).
- Prętów górnych płyty nad podciągiem, który biegnie wzdłuż pasma, naroży i swobodnych krawędzi (9.3.1.3 i 9.3.1.4), wykazu stali i rysunku płyty.
- Płyty dwukierunkowej, otworów i żeber o różnym rozstawie w sąsiednich polach.
