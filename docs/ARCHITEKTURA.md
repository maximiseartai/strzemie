# Architektura Strzemienia

## Zasada

`Projekt` to jedyny dokument, który użytkownik zmienia. Wszystko inne jest czystą funkcją tego dokumentu: `analizuj(projekt) → Analiza`.
Ten sam silnik działa w przeglądarce (każdy ruch obciążenia) i na serwerze (zestaw przykładów, API, eksport), więc wyniki nie mogą się różnić.
Program nie zawiera AI, losowości bez jawnego ziarna ani zapytań do zewnętrznych usług.

## Rozważone kształty

| Kształt | Za | Przeciw | Decyzja |
| --- | --- | --- | --- |
| A. Silnik w Pythonie na serwerze, przeglądarka tylko rysuje | Biblioteki naukowe | Każdy ruch myszy to zapytanie, program bez serwera nie działa, wykres spóźnia się za obciążeniem | odrzucony |
| B. Silnik w TypeScript wspólny dla przeglądarki i serwera, Python tylko jako niezależny sprawdzający | Jedno źródło wyników, przeliczenie w tej samej klatce | Trzeba napisać własne całkowanie i MES 1D | wybrany |

## Pakiety

| Ścieżka | Odpowiada za | Zależy od |
| --- | --- | --- |
| `pakiety/silnik` | norma, statyka, nośności, użytkowalność, próba do zniszczenia, ślad obliczeń | zod |
| `pakiety/uproszczony` | zamrożone algorytmy uproszczone z eksperymentu, same wzory | nic, także nie silnik |
| `aplikacja/serwer` | zapis projektów (SQLite), API, generator zestawu przykładów, eksport | silnik, uproszczony |
| `aplikacja/web` | interfejs | silnik, uproszczony |
| `weryfikacja` | porównanie z bibliotekami Pythona i badaniami laboratoryjnymi | nic z powyższych w obliczeniach |

## Konwencje

- Jednostki i znaki: nagłówki `schemat.ts` i `wyniki.ts`. Wewnątrz funkcji nośności liczymy w N i mm, a zamiana na kN i kNm następuje na wyjściu funkcji publicznej.
- Nazwy domenowe po polsku bez znaków diakrytycznych, komentarze i teksty dla użytkownika z pełną polszczyzną.
- Bez klas, bez stanu globalnego, bez `any`. Funkcje publiczne modułu są eksportowane z jego pliku, reszta zostaje prywatna.
- Pole dodane do schematu później jest opcjonalne, a jego wartość domyślna stoi w `DOMYSLNE` w `domyslne.ts`. Stary projekt wczytuje się bez zmian.
- Walidacja tylko na granicy (`zProjekt.parse` w API i przy wczytaniu pliku). Silnik ufa typom.
- Każda funkcja, która liczy wartość do notki, przyjmuje opcjonalny `slad?: Krok[]` i dopisuje do niego kroki w tej samej ścieżce kodu. Nie ma osobnej funkcji, która opisuje obliczenia.
- Testy porównują z wartością z normy, książki albo wzoru zamkniętego, nigdy z wynikiem samego silnika.

## Kontrakt modułów silnika

```ts
// model.ts, przekroj/, materialy.ts, schemat.ts, wyniki.ts: fundament, gotowe

// przekroj/geometria.ts  geometriaPrzekroju(przekroj): Geometria. Jedyne miejsce, które zna kształty. Pasma służą tylko do całek
//                        naprężeń, a szerokość b(y), obrys, otwór, środniki i półki są dokładne i biorą je też rysunki 2D i 3D.
//                        Nowy kształt to wariant w schemacie i gałąź w `opiszKsztalt`. Reszta silnika pyta o środniki i półki, nie o nazwę.
// przekroj/prety.ts      rozmiescPrety(projekt): położenia prętów w środnikach i półkach
// przekroj/rury.ts       podziały na rury do skręcania, 6.3.1(3) i 6.3.2(1). Wybiera z nich sgn/skrecanie.ts
// przekroj/uwagi.ts      czego przy danym kształcie program nie liczy

// statyka/belka.ts
interface Przypadek { idObciazenia: string; dzialanie: IdOddzialywania; przeslo: number | null; sily: SilyWewnetrzne; ugiecie: Tablica; reakcje: Reakcja[] }
function przypadkiPodstawowe(model: Model): Przypadek[]            // każde obciążenie, zmienne podzielone na przęsła, EI fazy I
function rozwiazZeSztywnoscia(model, wspolczynniki, EI: Tablica): { sily: SilyWewnetrzne; ugiecie: Tablica; reakcje: Reakcja[] } // dla próby
function calkujKrzywizne(model, krzywizna: Tablica): Tablica       // ugięcie z krzywizny przy danych podporach

// statyka/kombinacje.ts
function obwiedniaSgn(model, przypadki): Obwiednia
function wspolczynnikiStanu(model, przypadki, stan: IdStanu): Float64Array   // mnożnik każdego przypadku, układ do oglądania na belce
function obwiedniaReakcji(model, przypadki, stan): ZakresReakcji[]           // najmniejsza i największa, także EQU w obwiedniaRownowagi
function najgorszyUkladStanu(model, przypadki, stan, skutki): { skutek; mnozniki }   // układ, który decyduje o dowolnym skutku
function zlozStan(przypadki, wspolczynniki): { sily; ugiecie; reakcje }

// sgn/zginanie.ts     nosnoscZginania(model, sekcja, strona: 'dol' | 'gora', slad?): { MRd; x; epsS; d; z; ... }
// sgn/scinanie.ts     stykiPolek(model, sekcja, strona), polaczeniePolki(model, sily, slad?): półka ściskana i rozciągana, 6.2.4
// sgn/scinanie.ts     nosnoscScinania(model, sekcja, sily: { VEd; MEd; TEd }, slad?): { VRdc; VRds; VRdmax; VRd; cotTheta; al }
// sgn/skrecanie.ts    nosnoscSkrecania(model, sekcja, cotTheta, slad?): { TRdc; TRdmax; TRdsStrzemiona; TRdsPodluzne; TRd; tef; Ak; uk; rury; udzialy }
// sgn/konstrukcja.ts  sprawdzeniaKonstrukcyjne(model, obwiednia): Sprawdzenie[]
// sgn/granice.ts      warunki poza nośnością przekroju: tarcza, smukłość boczna, docisk, podwieszenie, pręty górne. Nowy warunek dopisuje się do WARUNKI
// sgn/trwalosc.ts     klasa betonu i stali do warunków, wiek betonu
// sgn/zakotwienie.ts  dlugoscZakotwienia(model, srednica, warunki, slad?): { lbd; lbrqd; l0 }

// sgu/stan-przekroju.ts  stanPrzekroju(model, sekcja, M, prawo: PrawoMaterialu): StanPrzekroju
// sgu/naprezenia-styczne.ts  naprezeniaStyczne(model, sekcja, { M, V, T }, zarysowany): NaprezeniaStyczne
// sgu/pola.ts            polaStanu(model, sily, stan): PolaStanu
// sgu/uklady.ts          najgorsze układy obciążeń dla rys, naprężeń i ugięć. Sprawdzenia biorą się stąd, a nie z `stany`
// sgu/rysy.ts, sgu/ugiecia.ts, sgu/reologia.ts (pełzanie, skurcz)

// nieliniowa/krzywa-mk.ts  krzywaMK(model, sekcja, strona, materialy): KrzywaMK
// nieliniowa/proba.ts      proba(projekt, opcje): Proba

// pozar/index.ts      analizaPozarowa(model, zimna, ustawienia): AnalizaPozarowa;  sladPozaru(model, zimna, ustawienia, id). Bez ustawień pożar jest wyłączony
// pozar/pole.ts       temperatura w przekroju w czasie. Kształt bierze z `kawalki`, więc skrzynka ma prawdziwy otwór
// pozar/przekroj.ts   temperatury prętów i strzemion, beton wewnątrz izotermy 500°C
// pozar/wzdluz.ts     nośność całej belki w każdej chwili: zginanie, ścinanie, skręcanie

// analizuj.ts  analizuj(projekt, uproszczenia?): Analiza;  przekrojW(projekt, stan, x): StanPrzekroju;  sladObliczen(projekt, idSprawdzenia): Krok[]
// porownanie.ts  porownajPrzekroje(projekt, przekroje): PorownanyPrzekroj[];  tenSamBeton(przekroj, ksztalt): TenSamBeton
// dobor.ts     dobierzZbrojenie(projekt): propozycja prętów i strzemion
```

## Stan interfejsu

| Stan | Właściciel | Trwałość |
| --- | --- | --- |
| Projekt + historia cofania | `stan/projekt.ts` | serwer (SQLite), kopia robocza w przeglądarce |
| Wskazane x, zaznaczony element, płaszczyzna cięcia, wybrana mapa, stan obciążenia | `stan/widok.ts` | sesja |
| Analiza | wyliczana z projektu, zapamiętana dla ostatniej wersji | nie zapisywana |

Wskazane `x` jest jedno dla całej aplikacji. Najechanie na wykres, belkę 3D albo schemat przesuwa ten sam kursor wszędzie.

## Kierunek wizualny

- Czytelnik: student, dyplomant i projektant, który patrzy na ten ekran godzinami. Scena to stanowisko badawcze: belka na środku, wykresy pod nią na tej samej osi x.
- Tło jest obojętne i betonowe. Kolor niesie tylko znaczenie.
- Jeden kolor jest zarezerwowany dla rzeczy, które użytkownik może chwycić: róż znakowania geodezyjnego. Obciążenia, uchwyty i zaznaczenie są różowe, nic innego nie jest.
- Krój: Sofia Sans, a w etykietach wykresów i tabelach Sofia Sans Semi Condensed z cyframi tabelarycznymi. Oba mają greckie litery z wzorów.
- Dane się nie animują. Wykres podąża za przeciąganym obciążeniem w tej samej klatce. Ruch mają tylko panele, okna i naciśnięcia, według skilla emil-design-eng.
