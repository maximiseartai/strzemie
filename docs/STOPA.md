# Stopa fundamentowa

Kod: `pakiety/silnik/src/stopa/`. Liczy stopę i ławę tak, jak student oddaje je w projekcie: siły ze słupa, naprężenia pod stopą, nośność gruntu, przesuw, zbrojenie, zakotwienie, przebicie i ścinanie. Ekran jest w `aplikacja/web/src/stopa/` i opisuje go [INTERFEJS.md](INTERFEJS.md). Zasady wspólne są w [ARCHITEKTURA.md](ARCHITEKTURA.md).

## Rozważone kształty

| | A. Stopa jako dwie belki | B. Jedno pole odporu |
| --- | --- | --- |
| Pomysł | dwa `Projekt` ze wspornikiem, sprawdzenia belki bez zmian | odpór gruntu jest funkcją na podstawie, a każde sprawdzenie to całka z niego po swoim obszarze |
| Siła w dwóch kierunkach i odrywanie | trzeba wymyślić obciążenie każdej belki osobno | wychodzi samo |
| Przebicie | nie mieści się | wnętrze obwodu to kolejny obszar |
| Zgodność sum | dwa rachunki tej samej siły | jedna liczba, sprawdzona równowagą |

**Wybór: B.** Odpór liczy się raz na kombinację (`odpor.ts`), a zginanie, ścinanie, przebicie i zakotwienie tylko pytają o niego.

Płaszczyznę nacisku znajduje `dociskPodstawy` (`docisk.ts`) dla dowolnego obrysu, także z otworem. Grunt nie ciągnie, więc σ = max(0; p₀ + L·x + B·y), a trzy liczby wynikają z trzech równań równowagi. To najniższy punkt wypukłej funkcji ½∫σ² − V·p(e), dlatego rozwiązanie jest jedno i metoda Newtona zawsze do niego dochodzi. Z tej samej funkcji korzystają strona „Nacisk na grunt” i rdzeń dowolnego przekroju.

## Dane

Bryła, grunt i głębokości w m, słup i pręty w mm, siły w kN, naprężenia w gruncie w kPa.

```ts
interface DaneStopy {
  stopa: {
    rodzaj: 'stopa' | 'lawa';
    stopnie: { L; B; h }[];                  // od spodu. Jeden = stopa płaska
    slup: { ksztalt: 'prostokat'; L; B } | { ksztalt: 'kolo'; srednica };
    przesuniecie: { L; B };                  // słupa od środka podstawy, mimośród zamierzony
    glebokosc; zasypka; poziomSil?;          // poziomSil = ramię siły poziomej, brak = wierzch stopy
    naziom?; naziomZObuStron?; naziomZmienny?;  // posadzka: stała, czy leży na stałe z obu stron, zmienna
    przemarzanie?: { glebokosc: 0.8 | 1 | 1.2 | 1.4; miejscowosc? };
    zbrojenie: { otulina; wprostNaGruncie?; dolem: 'L' | 'B'; L: { liczba; srednica }; B: { liczba; srednica }; zagiecie? };
  };
  grunt: { rodzaj: 'opor'; q; wartosc: 'obliczeniowy' | 'dopuszczalny'; tarcie? }
       | { rodzaj: 'parametry'; ciezar; ciezarPod?; fi; c; cu?; tarcie?; woda?; slabsza?: { strop; ciezar; fi; c; cu? } }
       | { rodzaj: 'profil'; warstwy: { rodzaj; strop; ciezar; ciezarPodWoda?; fi; c; cu?; M0?; M?; wodaUstabilizowana?; stan?; konsolidacja?; wilgotnosc? }[]; woda?; tarcie? };   // M0 i M w MPa
  zestawy: ZestawSilStopy[];
  beton; stal; ciezar; kruszywo; parametry; wspolczynniki; opcje;
}
interface SilyStopy { V; H: { L; B }; M: { L; B } }
interface ZestawSilStopy {
  id; nazwa; sytuacja;
  sily: { rodzaj: 'charakterystyczne'; stale: SilyStopy; zmienne: SilyStopy; psi0?; zRamy? } | { rodzaj: 'obliczeniowe'; razem: SilyStopy; srednia? };
}
```

- **Znaki.** Dodatnie H i M dociskają krawędź po dodatniej stronie, więc M i H·h się dodają. `silyZReakcji(reakcjaWezla(...))` zamienia reakcję układu: L leży wzdłuż x, B wzdłuż z.
- **Zestaw** to siły, które występują naraz, jak w słupie. Największe V i największe M z różnych układów to dwa zestawy. Każdy liczy się z większym i mniejszym współczynnikiem przy stałych, ze zmiennymi i bez nich.
- **Posadzka** zawsze waży na stopie. Opór gruntu podnosi tylko ta, która leży na stałe z obu stron. Zmienna oporu nie podnosi i nie trzyma stopy przed przesuwem ani obrotem. W starym zapisie brak pola znaczy „nie wiadomo”, więc opór wychodzi mniejszy niż dawniej, a uwaga podaje obie liczby.
- **Grunt ma jeden model** (`podloze.ts`): warstwy, a w nich naprężenie całkowite i ciśnienie wody na każdej głębokości. Naprężenie efektywne to ich różnica. Parametry bez warstw zamieniają się na ten sam model, więc opór pod stopą i pod każdą głębszą warstwą liczy jedna funkcja.
- **Woda pod ciśnieniem** należy do warstwy, z której wypływa: jej strop to zwierciadło nawiercone, a `wodaUstabilizowana` poziom, do którego się podnosi. W warstwie nad nią ciśnienie zmienia się liniowo, więc przepływ w górę sam zmniejsza ciężar gruntu.
- **Cecha wiodąca.** `stan` to I_D gruntu sypkiego albo I_L spoistego. `odczytajZTablic` wpisuje z niego do warstwy ciężary, φ, c i moduły (`z-tablic.ts`). Liczby zapisują się w dokumencie, więc każdą można zmienić ręcznie, a program pozna, że nie jest już z tablicy.
- **Głębsze warstwy** sprawdza się do dwóch szerokości pod spodem. O tych niżej mówi uwaga. Nacisk rozchodzi się tak jak w gruncie spoistym, gdy choć jedna warstwa po drodze jest spoista.
- **Ława** to pasek ściany o długości 1 m: `L = 1`, słup `L = 1000`. Ten sam kod, bez przebicia i bez kierunku L, a B′/L′ jest w niej zerem.

## Kontrakt dla ekranu

```ts
policzStope(dane): WynikStopy              // ok. 2 ms na zestaw, więc nadąża za przeciąganiem
krokiStopy(dane, wynik): RozdzialStopy[]   // { id; tytul; uwaga; czesci: { nazwa; kroki: Krok[] }[] }, jak w słupie. Kolejność jak na konsultacjach: opór pod spodem, głębsze warstwy, osiadanie
dobierzStope(dane, opcje?): { ok: true; stopa; wynik } | { ok: false; powod }  // zwykle do 0,5 s, duża stopa na pięciu warstwach 1,3 s, w osobnym wątku
przebicieNaObwodzie(dane, wynik.ciezar, kombinacja, a): ObwodPrzebicia   // obwód wskazany palcem
liniaObwodu(dane, a): PunktRzutu[][]       // sam rysunek obwodu, już przycięty do stopy
odporGruntu({ L, B }, V, e): Odpor | null  // naroża, płaszczyzna, dociskana część, jej udział
```

`wynik.osiadanie` ma sumę, zasięg, tabelę warstewek i podłoże, z którego je policzono. `przyjete` to lista warstw, którym program sam dobrał grunt z tablic. Gdy nie jest pusta, uwaga `grunt.M0` nazywa ten grunt, a warunek ma `przyjete: 'grunt.warstwy'`: ponad granicą jest pytaniem o warstwy, a nie przekroczeniem, więc nie zmienia doboru stopy. `null` zostaje tylko dla gruntu bez modułu i bez tablic, na przykład torfu. Wtedy ostrzeżenie mówi, której warstwie wpisać M₀.

`wynik.kombinacje[wynik.miarodajna]` to kombinacja do pierwszego rysunku. Każdy wynik niesie numer swojej kombinacji, bo zbrojenie, przebicie i grunt mogą mieć różne. `sprawdzenia` to zwykłe `Sprawdzenie[]` belki.

### Co pokazać i jak to chwycić

1. **Rzut z różowym punktem siły.** Pod nim romb rdzenia i elipsa 1/3. Ciągnięcie punktu zmienia M = V·e. Po wyjściu z rombu część podstawy blednie (`odpor.docisk`), a `udzial` mówi, ile zostało.
2. **Przekrój z wykresem odporu pod stopą.** Krawędzie zmieniają L i B, wierzch zmienia h, słup zmienia `przesuniecie`. Przesunięcie słupa pod siłę wyrównuje odpór i to jest najładniejsza lekcja z całej stopy.
3. **Obwód przebicia jako obręcz.** Ciągnie się ją od lica do 2d. Obok wykres dwóch linii, v_Ed i v_Rd od odległości: obie maleją, a najgorsze miejsce leży między nimi.
4. **Wspornik do wyboru:** lico albo 0,15 za licem, prostokąt albo trapez, z podświetlonym polem. `zginanie.L.inaczej` ma wszystkie momenty naraz.
5. **Ciężary na rysunku:** beton, zasypka, posadzka, wypór, każdy z liczbą.

### Element w układzie

`zElementStopa` w `pakiety/uklady/src/schemat.ts`, obliczenia w `pakiety/uklady/src/stopa.ts`.

```ts
interface ElementStopa {
  id; nazwa?; rodzaj: 'stopa';
  wezel;                                  // węzeł, w którym słup kończy się na wierzchu stopy
  stopa;                                  // jak w DaneStopy, bez słupa
  grunt; beton; stal; ciezar; kruszywo; parametry;
  wspolczynniki?; opcje?;                 // tylko to, co ktoś zmienił
  sily?: ZestawSilStopy[];                // co najmniej jeden. Brak = z obwiedni ramy
  skadSily?: { nazwa; uwaga? };           // gdy oddał je słup
}
nowaStopa({ slup, stopa, grunt, sily, ... }): Uklad        // samodzielna, z kawałkiem słupa
policzStopeUkladu(uklad, id): { ok: true; element; dane; wynik } | { ok: false; element; uwagi }
slupStopy(uklad, element), zmienSlupStopy(uklad, element, slup)
```

- **Przekrój słupa ma jednego właściciela: pręt, który stoi w tym węźle.** Osobne pole ze wskazaniem słupa nie jest potrzebne, bo pręt wynika z węzła, a po podziale słupa na dwa pręty wskazanie i tak by się zepsuło.
- **Siły samodzielnej stopy są u niej.** Zestaw dla gruntu to pary stałe i zmienne z różnych układów obciążeń, więc nie jest jednym stanem konstrukcji. Słup oddaje je przy przejściu (`stan/na-stope.ts`). Stopa w ramie nie ma pola `sily` i czyta je z obwiedni przy każdym przeliczeniu ([ARCHITEKTURA-UKLADY.md](ARCHITEKTURA-UKLADY.md), „Kombinacje i obwiednia całej ramy”). Jej zestaw ma `zRamy`: gotową kombinację obliczeniową, której stopa nie składa drugi raz z innych współczynników.
- **Wersja dokumentu zostaje 1**, bo nowy rodzaj elementu nie zmienia znaczenia żadnego starego pola. Dokumenty sprzed stopy czytają się tak samo.
- Czy słup mieści się na stopie, sprawdzają obliczenia, a nie zapis. Inaczej dokument z za grubym słupem nie dałby się otworzyć i poprawić.
- Sztywność gruntu do `podpora.wiezy` wymaga modułu podłoża, którego tu nie ma.

## Skąd wzory

| Rzecz | Wzór | Skąd i czy potwierdzone |
| --- | --- | --- |
| Odrywanie | σ = max(0, płaszczyzna), trzy równania równowagi | mechanika, sprawdzone rachunkiem |
| Pole efektywne, nośność z odpływem i bez | EC7, zał. D.3 i D.4 | wzory zgodne w pięciu źródłach |
| γ_G = 1,35 i γ_Q = 1,5 | EC7, tabl. A.3, zestaw A1 | norma |
| γ_R;v = 1,4 i γ_R;h = 1,1 | EC7, tabl. A.5, zestaw R2 | norma |
| Podejście 2* | zał. krajowy Ap2:2010, NA.2.6 | **z drugiej ręki:** cytat w materiałach uczelni, [Olsztyn][o], [InterSoft][a], [SGGW][sg]. Tekstu Ap2 nie otworzyłem, sklep PKN ma przerwę do 3.01.2027 |
| Słabsza warstwa: trzeba sprawdzić | EC7, 6.5.2.2(5) | norma. Nie mówi, jak daleko rozchodzi się nacisk |
| Fundament zastępczy: b = h/4, a głębiej niż bok h/3, w gruncie sypkim h/3 i 2h/3 | metoda z PN-81/B-03020 | z materiałów uczelni. Opór liczy ta sama funkcja co pod stopą |
| Głębsze warstwy do 2B pod spodem | zasada z zajęć | norma nie podaje głębokości |
| Wyparcie dna wykopu, 1,0 i 0,9 | EC7, 10.2 i tabl. A.15 | norma |
| Parametry z I_D i I_L | PN-81/B-03020, tabl. 1 do 3, rys. 3 do 7 | krzywe odczytane z rysunków śledzeniem linii, co 0,05, z dokładnością do 0,3 kPa i 0,5 MPa. Norma podaje φ i c dla naprężeń całkowitych, a na zajęciach przyjmuje się je jako φ′ i c′: mówi o tym uwaga |
| Ciężar pod wodą, (1 − n)(ρ_s − ρ_w)g | mechanika | porowatość z wiersza „mokre” tej samej tablicy |
| Głębokość: przemarzanie tylko w gruntach wysadzinowych | EC7, 6.4(2) | norma. Strefy i najmniejsze 0,5 m są z PN-81/B-03020, 2.2.2 |
| Wysokość 0,8 do 0,9 wysięgu, h/B ≥ 1/7, K ≤ 1 | zasady z zajęć | stoją w krokach i w uwadze, a nie w warunkach, bo o wysokości decyduje przebicie |
| Osiadanie: suma warstewek, z obciążeniem wtórnym i modułem M | PN-81/B-03020, 3.5 | norma wycofana, ale jej metody uczy się na zajęciach |
| Zasięg osiadania, 20% naprężenia pierwotnego | EC7, 6.6.2(6) | norma. Do spągu miękkiej warstwy nad co najmniej dwa razy sztywniejszą: PN-81, 3.5.3 |
| Rozkład nacisku pod stopą | średnia z rozwiązania Boussinesqa pod całą podstawą | wzór zamknięty, sprawdzony całkowaniem |
| Największe osiadanie 50 mm | EC7, zał. H(4) | norma, dla zwykłych konstrukcji na osobnych stopach. Można zmienić |
| Posadzka w oporze tylko stała | EC7, zał. D.2, q′ | norma liczy q′ jako nacisk nadkładu, a warunek „na stałe i z obu stron” to własny wniosek |
| Strefy przemarzania 0,8 do 1,4 m | PN-81/B-03020, rys. 1 | odczytane z mapy dla 51 miast. Na granicy stref program bierze głębszą, to reguła własna |
| Obrót 1,1 / 0,9 / 1,5 | EQU, zał. A | z drugiej ręki: [InterSoft][a] |
| Mimośród od wszystkich obciążeń do 1/3 | EC7, 6.5.4 | norma nie zabrania dalej, tylko każe uważać. Warunek dla dwóch kierunków naraz, √(u² + w²) ≤ 1/3, to praktyka niemiecka, **niepotwierdzona** |
| Rdzeń od samych stałych | zasada z [Olsztyna][o] | nie z normy, można wyłączyć |
| Rdzeń od stałych i zmiennych | zasada z zajęć, w PN-81 2.3b i 2.3d | nie z Eurokodu, ostrzejsza niż 1/3, można włączyć |
| Wspornik 0,15 za licem, z = 0,9d | EC2, 9.8.2.2(3) | [Olsztyn][s], [Wrocław][w], [JRC][j] |
| Zakotwienie od h/2 | EC2, 9.8.2.2(5) | [JRC][j] |
| Pręty przy ścinaniu | EC2, 6.2.2(1), rys. 6.3 | liczą się tylko te, które sięgają l_bd + d za przekrój, razem z zagięciem. Ta sama funkcja co w belce |
| Przebicie, β, W | EC2, 6.4.4(2), (6.51), (6.40) | [Knauff i Knyziak][k] |
| v_Rd,max = 0,4·ν·f_cd | EC2, 6.4.5(3) po poprawce z 2011 | przyjmują ją [Knauff i Knyziak][k]. W tekście Ap3:2018 **nie sprawdziłem** |
| Rozstaw do 2h i 250 mm | EC2, 9.3.1.1(3), dla płyt | przyjęcie własne, rozdział 9.8 o rozstawie milczy |
| Otulina 40 i 75 mm | EC2, 4.4.1.3(4) | norma |

### Przyjęcia

- **Ciężar stopy i gruntu** schodzi wprost w podłoże, więc do zginania i przebicia się go odejmuje. Gdy stopa się oderwie, zostaje na niej i rozciąga górę: program podaje ten moment, ale górnych prętów nie dobiera.
- **Moment przy przebiciu** wchodzi do (6.51) cały, tak jak w obu źródłach z Olsztyna i Wrocławia. To bezpieczne, bo część przejmuje grunt wewnątrz obwodu.
- **Dwa przekroje na ścinanie.** Pierwszy jest d od lica, drugi tam, gdzie pręta zostaje za mało, żeby się liczył. Siła jest w nim mniejsza, ale nośność spada do v_min, więc bywa gorszy.
- **Pręty przy przebiciu** liczą się wszystkie. 6.4.4(1) wymaga tylko, żeby miały przyczepność, i nie podaje długości jak 6.2.2(1). Własny, ostrzejszy warunek (l_bd za najgorszym obwodem) zmieniłby odpowiedź w 2 z 300 losowych stóp, a obie i tak nie przechodzą innych warunków.
- **Obwód ucięty krawędzią stopy.** Norma o nim nie mówi. Liczy się tylko część w betonie, a moment wynika z równowagi wyciętego stożka. Przy krawędzi naprężenie skacze, bo obwód traci naraz cały bok.
- **Momenty z dwóch kierunków** dodają się w β. Norma ma wzór przybliżony (6.43) tylko dla obwodu 2d.
- **Stopa schodkowa:** każdy stopień jest podparciem dla niższego, z jego wysokością. Ścinanie bierze lepszy z dwóch prostokątów, które mieszczą się w przekroju.
- **Woda** odejmuje wypór i zmniejsza ciężar gruntu, a poniżej spodu działa stopniowo na głębokość równą szerokości stopy.
- **Docisk słupa** (6.7) działa na część słupa, w której środku stoi siła. Gdy sam beton nie wystarcza, liczy się najmniejszy nacisk, przy którym beton i pręty niosą razem siłę i moment, a środkiem docisku jest wypadkowa samego betonu.
- **Rozszczepienie** wymaga strzemion dopiero wtedy, gdy nacisk słupa przekracza f_cd stopy albo grunt naciska mocniej niż 5 MPa (9.8.4(1)). Dwa strzemiona są zawsze, bo trzymają pręty startowe.
- **Pręty startowe** przy ściskaniu oddają stopie tyle, na ile starcza prostego odcinka, bo zagięcie wtedy nie pomaga (8.4.1(3)). Zakład ma długość na pełne wykorzystanie pręta.
- **Rysy od spodu** (7.3.4) liczą się dopiero wtedy, gdy największy moment w użytkowaniu przekracza M_cr. Szerokość zależy od części obciążenia, która działa stale: z ramy i stropu bierze się prawdziwe ψ₂, a wpisane ręką bez ψ₂ wchodzi całe. Pełzanie jest przyjęte jak w suchym powietrzu, bo wtedy rysy są najszersze. Dobór dokłada pręty, gdy rysy są za szerokie.
- **Nieznane pręty słupa.** Program przyjmuje najmniejsze, które przenoszą siły, i mówi o tym w uwadze.
- **Kąt tarcia pod stopą** bez podanej wartości to 2/3 φ′. Parcia na bok stopy nie liczymy.
- **Warstewki** mają najwyżej 1/8 krótszego boku, choć PN-81 pozwala na 1/2. Osiadanie wychodzi wtedy do 3% większe niż przy bardzo gęstym podziale.
- **Odprężenie** od wykopu liczy się tak jak nacisk pod sztywną stopą, bo to daje osiadanie większe niż rozkład pod wiotkim wykopem. Oba sposoby i pominięcie przy budowie do roku są w założeniach.
- **Torf i namuł** osiadają dalej, choć nacisk już nie rośnie (6.6.2(4)). Norma nie podaje wzoru, więc C_α to część C_c z badań Mesriego ([2006][me]), po bezpiecznej stronie 0,07 w torfie i 0,06 w namule, a C_c wynika z modułu: 2,303·σ′/M₀. Czas liczy się od 3 miesięcy do 50 lat.
- **Osiadanie bez podanych warstw** (`grunt-przyjety.ts`). Dla każdego gruntu z tablic PN-81, w każdej grupie i wilgotności, program szuka najsłabszego stanu, który pod tą stopą, przy sile w środku, ma jeszcze podany opór razy γ_R;v (zał. D.4). Gdy podano φ i c zamiast oporu, szuka stanu o tej samej nośności, w gruncie sypkim albo spoistym, zależnie od c i c_u. Bierze ten grunt, w którym stopa osiądzie najbardziej, i przyjmuje go także głębiej. Osiadanie jest więc górnym oszacowaniem dla gruntów z tablic. Stan jest odczytany co 0,01, co zmienia wynik o mniej niż 4%. Opór dopuszczalny porównuje się z siłami charakterystycznymi, więc prawdziwy grunt ma większy zapas i osiądzie mniej. Gdy opór jest mniejszy niż w najsłabszym gruncie z tablic, zdanie mówi, że stopa może osiąść bardziej.
- **Ława** osiada jak nieskończone pasmo. Podstawienie długości 1 m, na którą zbiera się obciążenie, daje osiadanie od 2,5 do 4 razy za małe.
- **Dobór** szuka najmniejszego rzutu przy najniższej stopie, która wystarcza. Nad słabszą warstwą większa stopa bywa gorsza, bo nacisk rozchodzi się wtedy mniej, więc szerokości sprawdza po kolei. Prętami nie ratuje przebicia, a przy ścinaniu próbuje najpierw zagiąć ich końce. Wynik jest zawsze płaski.

## Co sprawdzono

`weryfikacja/stopa.py` losuje 300 stóp (97 z odrywaniem, 493 obwody ucięte krawędzią) i liczy je osobnym kodem: równowaga na 20 000 pasków i na siatce 500 × 500, obwody z shapely, najgorszy obwód przeglądem.

| Wielkość | Porównań | Największa odchyłka | Tolerancja |
| --- | ---: | ---: | ---: |
| naprężenia w narożach | 1200 | 0,000001% | 0,1% |
| nośność gruntu z odpływem i bez | 600 | 0,000001% | 0,0001% |
| nośność głębszych warstw z odpływem i bez, z wodą pod ciśnieniem | 556 | 0,000002% | 0,0001% |
| osiadanie i jego zasięg | 200 | 0,000001% | 0,0001% |
| moment wspornika prostokątnego | 600 | 0,001% | 0,2% |
| moment wspornika trapezowego | 600 | 0,19% | 1% |
| ścinanie, przegląd wszystkich przekrojów, co czwarta stopa z zagiętymi prętami | 289 | 0,001% | 0,3% |
| długość i wskaźnik obwodu | 3342 | 0,011% | 0,1 i 0,2% |
| naprężenie na obwodzie | 1114 | 0,24% | 0,3% |
| wykorzystanie na najgorszym obwodzie | 300 | 0,15% | 0,3% |

`weryfikacja/slup_na_stopie.py` liczy tak samo osobno 120 połączeń słupa ze stopą: nośność z siatki włókien, a pole docisku jako część słupa wspólną z jego odbiciem względem siły. Największa odchyłka to 0,1% w docisku i momencie styku, 0,2% w sile rozpychającej i 0,5% w zakotwieniu. Porównanie znalazło błąd: środek docisku liczył się razem ze ściskanymi prętami, więc siła rozpychająca wychodziła do 10% za mała.

`weryfikacja/rysy_stopy.py` liczy osobno rysy 200 stóp płaskich i schodkowych, sumami po paskach co 0,25 mm. Największa odchyłka szerokości rysy to 0,001%.

Porównanie stóp znalazło trzy błędy, już poprawione: łuk obwodu był zbyt zgrubny, przegląd gubił drugi szczyt tam, gdzie obwód dochodzi do krawędzi, a grunt poniżej zwierciadła, z którego woda przesiąka w dół, liczył się jako suchy. Oba rachunki tak samo rozumieją obwód ucięty, więc to przyjęcie sprawdza tylko równowaga, a nie badania.

Własności w `stopa-wlasnosci.test.ts`: zgodność z `rdzen.ts` w rdzeniu, wzór trójkąta i ostrosłupa poza nim, równowaga przy 2000 mimośrodach, ciągłość przy wyjściu z rdzenia, symetria, większa stopa nie jest gorsza dla gruntu, ława jako granica długiej stopy, dobór bez zapasu większego niż moduł.

### Zadania ze źródeł

Dziesięć źródeł w `stopa-zrodla.test.ts`.

| Źródło | Co | Zgodność |
| --- | --- | --- |
| [Olsztyn, geotechnika][o] | e, q, R_d z odpływem i bez, przesuw | R_d z odpływem 1531 zamiast 1568,7 kN, bo **źródło źle pomnożyło**. Reszta do 0,6% |
| [Olsztyn, zbrojenie][s] | momenty 433,2 i 222,8 kNm, A_s | 0,1% |
| [Wrocław][w] | cała stopa pod słupem hali | momenty 1%. Pomyłki niżej |
| [InterSoft][a] | słup z boku, H w dwóch kierunkach, woda | R_d do 1,2% |
| [wzorcowe rozwiązanie, Dublin 2005][m] | najmniejszy bok 1,57 i 1,87 m | 0,2% |
| [JRC, stopa B-2][j] | siła w prętach, A_s, zakotwienie w h/2 | 0,1% |
| [The Concrete Centre][c] | moment w licu, ścinanie, obwód 2d | 0,5%, ścinanie 2% |
| [EurocodeCalculator][e] | 16 obwodów po kolei, najgorszy, zakotwienie | 0,004 MPa |
| [Knauff i Knyziak][k] | krytyczny obwód, β | 0,4% |
| [I. Smith][i] | ciężary, opór charakterystyczny | 0,2% |

**Pomyłki we Wrocławiu:**

- Zbrojenie dzielone przez f_yk zamiast f_yd: 43,8 zamiast 50,6 cm². Przyjęte 46,2 cm² nie wystarcza.
- Przebicie sprawdzone tylko na obwodzie 2d, który cały leży poza stopą. Bliżej słupa, w odległości 0,39 m, beton jest wykorzystany w 108%.
- R_d podane dwa razy, 5023 i 4949 kN, a z podstawionych liczb wychodzi 4963.
- Ścinanie na całej szerokości, którego źródło nie sprawdza, wychodzi 122%.

To dobry przykład do galerii: gotowe rozwiązanie z czterema miejscami do znalezienia.

## Czego program nie sprawdza

Lista jest daną, a nie zdaniem w tekście. `pakiety/silnik/src/zakres.ts` ma ją dla każdego rodzaju elementu, a `stopa/zakres.ts` dla każdego sprawdzenia stopy: `{ id; dopelniacz; tresc; punkt? }`. Wynik niesie je w `wynik.nieObejmuje` i `sprawdzenie.nieObejmuje`, a zdanie pod odpowiedzią składa `czegoNieSprawdza`. Nowy rodzaj elementu albo nowe sprawdzenie bez listy nie przejdzie przez typy.

Każda uwaga silnika musi stanąć w rozdziale kroków. Pilnuje tego `stopa-zakres.test.ts` na losowych stopach.

## Czego nie ma

- Obrotu od nierównego osiadania i wpływu sąsiednich stóp. Olsztyn liczy obrót.
- Zbrojenia na przebicie, górnych prętów, stopy kielichowej, trapezowej i betonowej bez zbrojenia.
- Rozdziału prętów na pasma środkowe i skrajne, o który pytają Olsztyn i Wrocław.
- Koło zamienia się przy zginaniu na kwadrat o tym samym polu.

[me]: https://doi.org/10.1061/(ASCE)1090-0241(2006)132:6(817)
[o]: http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/stopa-2015.pdf
[s]: https://uwm.edu.pl/edu/piotrsrokosz/stopa_EC7.pdf
[w]: http://minch.pl/projekt/Hala%20zelbetowa.pdf
[a]: http://pobierz.intersoft.pl/konkurs/EUROKODY/EUROKODY-Projektowanie-posadowien-bezposrednich.pdf
[sg]: http://iks.pn.sggw.pl/PN60/A9/art9.pdf
[m]: https://www.is-argebau.de/Dokumente/42310413.pdf
[j]: https://eurocodes.jrc.ec.europa.eu/publications/eurocode-2-background-appications-design-concrete-buildings-worked-examples
[c]: https://www.concretecentre.com/TCC/media/TCCMediaLibrary/PDF%20attachments/Lecture-10-Foundations-jb-23-Nov-17.pdf
[e]: https://www.eurocodecalculator.com/blog/pad-footing-design-and-punching-shear-eurocode-2/
[k]: https://www.przegladbudowlany.pl/2013/12/2013-12-PB-19-23-Knauff.pdf
[i]: http://www.profiansmith.com
