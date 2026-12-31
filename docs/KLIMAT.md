# Śnieg i wiatr na ramę hali

Dotyczy pakietu `pakiety/klimat`. Podajesz strefy, wysokość nad poziomem morza, teren i wymiary hali, a dostajesz gotowe schematy obciążenia ramy w kN/m i każdy krok rachunku z punktem normy. Na ekranie to widok „Śnieg i wiatr” ramy: [INTERFEJS.md](INTERFEJS.md).

Normy: PN-EN 1991-1-3:2005 z załącznikiem NB (śnieg) i PN-EN 1991-1-4:2008 z załącznikiem NA (wiatr).

## Wywołanie

```ts
import { klimatRamy, polozKlimat, zKlimatem } from '@strzemie/klimat';

const ustawienia = {
  wysokoscNpm: 120,
  snieg: { strefa: 2, teren: 'normalny' },
  wiatr: { strefa: 1, teren: 'II' },
  hala: { dlugosc: 60, rozstaw: 6 },
};
const k = klimatRamy(uklad, ustawienia);     // { ok, dane, snieg, wiatr, przypadki, obciazenia } albo { ok: false, powod }
const r = polozKlimat(uklad, ustawienia);    // { ok, uklad } z układami na prętach i z ustawieniami w polu `klimat`
zKlimatem(zmienionaRama);                    // te same ustawienia policzone dla ramy po zmianie
```

Rozpiętość, okap i dach program odczytuje z ramy (`halaZRamy`). Resztę sprawdza `zUstawieniaKlimatu`, a całość `zDaneHali`. `wlasneSk` i `wlasneQp` zastępują wartość z załącznika i mówi o tym krok rachunku.

## Co wychodzi

- **`schematy`**: SN1, SN2… i WIATR1, WIATR2…. Każdy ma nazwę, pochodzenie do kombinacji, kroki i pasma na trzech powierzchniach: lewa ściana, prawa ściana, dach. Śnieg jest na metr rzutu i działa w dół. Wiatr jest na metr pręta i działa prostopadle do niego, dodatni pcha do środka hali.
- **`rozdzialy`**: kroki wspólne dla wszystkich schematów, w tym samym kształcie `Krok` co ślad obliczeń belki.
- **`uwagi`**: czego przy tej hali nie policzono albo co przyjęto.
- **`naRame`**: te same schematy jako `przypadki` i `obciazenia` dokumentu `Uklad`. Relację wpisuje samo: z układów śniegu działa jeden naraz i z układów wiatru jeden naraz, zawsze w całości. Śnieg i wiatr to dwie grupy, więc mogą działać razem.

### Rama się zmienia

Układ policzony przez program ma w dokumencie `zKlimatu`. Po każdej zmianie ramy liczy się od nowa, więc nikt nie zostaje z obciążeniem starej hali. Układ poprawiony ręką traci ten znak i zostaje taki, jaki jest, a układ usunięty trafia do `pominiete` i nie wraca. Gdy nowego kształtu program nie zna, ostatnie obciążenia zostają, a ekran mówi dlaczego.

## Zakres

| | Liczy | Nie liczy i mówi dlaczego |
| --- | --- | --- |
| Śnieg, dach | płaski, jednospadowy, dwuspadowy z trzema układami | wielopołaciowy, walcowy, przy wyższym budynku |
| Śnieg, dodatki | C_e, C_t ze wzoru (NB.1), attyka: μ₁ ≥ 0,8 i zaspa z 6.2, także przy ścianie szczytowej | zaspa na dachu powyżej 5°, nawis z 6.3, wyjątkowe zaspy z załącznika B |
| Wiatr, budynek | prostokątny, niższy niż 15 m razem z attyką, h/d ≤ 5 | wyższy: trzeba sprawdzić drgania, 6.2 |
| Wiatr, dach | płaski do 5°, dwuspadowy od 5° do 75° z kalenicą w środku | jednospadowy od 5° (7.2.4), zagłębiony, wiaty |
| Wiatr, kierunki | z lewej, z prawej, wzdłuż od obu szczytów | ukośny. Wartości w tablicach obejmują już wiatr do 45° w bok |
| Wiatr, reszta | c_pi = +0,2 i −0,3 albo podane, brak korelacji D i E na życzenie | c_pi z otworów, parcie na attykę (7.4), tarcie (5.3(4)), wzgórza i skarpy (4.3.3), wyższy budynek obok (4.3.4) |

Hala poza zakresem wiatru nadal dostaje swój śnieg.

## Założenia

- **Strefę wybiera użytkownik albo miasto z listy.** Na liście jest 21 miast, które obie mapy w normie zaznaczają punktem wyraźnie wewnątrz strefy. Szczecina, Opola, Rzeszowa, Koszalina, Bydgoszczy, Radomia i Elbląga na niej nie ma, bo na mapie mają do granicy stref najwyżej kilkanaście kilometrów. Listy z sieci się nie nadają: dla tych samych miast podają różne strefy. Wysokość to stacja meteorologiczna z bazy [NOAA ISD](https://www.ncei.noaa.gov/pub/data/noaa/isd-history.csv), do poprawienia na wysokość działki.
- **Wymiary w osiach ramy**, a ziemia na poziomie podstaw słupów.
- **Rama zbiera po pół odległości do sąsiednich ram.** Gdy to pasmo leży na dwóch polach, na przykład F i G, współczynnik jest średnią ważoną szerokością. Bez podania miejsca rama stoi w środku hali.
- **c_pe,10**, bo rama zbiera z więcej niż 10 m².
- **Jedno ciśnienie na ściany i dach**, z najwyższego punktu hali. Gdy hala jest wyższa niż dłuższa, norma pozwala na mniejsze przy ziemi. Program tego nie robi i mówi o tym.
- **q_p z tablicy NA.3**, tak jak na zajęciach. Załącznik dopuszcza ten sposób obok wzoru (4.8), który można wybrać. W terenie II, od 8 do 15 m, oba różnią się o około 1%. W terenie III na 3 do 5 m wzór daje o 8% więcej, a w terenie IV pod 15 m o 7% mniej.
- **q_b = ½·ρ·v_b²**, czyli 0,3025 kN/m² w strefie 1. Tablica NA.1 podaje to zaokrąglone do 0,30, więc wyniki przepisane z tablicy są o 0,8% mniejsze.
- **Brak korelacji** (7.2.2(3)) jest domyślnie wyłączony, po bezpiecznej stronie. Zmniejsza tylko zewnętrzne ciśnienie na ściany D i E, bo norma zaleca nie stosować tego do dachu.
- **Interpolacja** jest tam, gdzie pozwala na nią uwaga pod tablicą: h/d, spadek w obrębie jednego znaku i wysokość attyki. Między ostrą krawędzią a najniższą attyką z tablicy (2,5% wysokości) zostaje ostra krawędź.
- **Zaspa przy attyce** jest przy obu okapach naraz. Granica dachu „prawie poziomego”, 5°, jest nasza, bo norma śniegowa jej nie podaje.

### Pole I przy spadku od 5° do 15°

Schemat „zawietrzna bez ssania” bierze największe wartości z pól I i J. Przy 5° tablica 7.4a ma dla I tylko −0,6, a dla J także +0,2. Uwagi pod tablicą zabraniają mieszać znaki na jednej połaci i interpolować między różnymi znakami. Bierzemy więc I = 0, tak jak przy 15°. Rygiel jest wtedy mocniej dociskany, a pełne ssanie i tak ma własny schemat. Biblioteka eurocodepy czyta to inaczej: prowadzi prostą od −0,6 do 0.

## Skąd liczby

Każdą liczbę z tablicy sprawdziliśmy na obrazie strony polskiego wydania. Drugie źródła:

| Co | Drugie źródło |
| --- | --- |
| tablice 7.1, 7.2, 7.4a, 7.4b | angielskie EN 1991-1-4 z A1:2010, [phd.eng.br](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.4.2005.pdf), i dane biblioteki eurocodepy |
| NA.1, NA.3, c_dir, wzór (4.8) | przykłady [Politechniki Wrocławskiej](https://wbliw.pwr.edu.pl), plik `obciazenie_wiatrem_przyklady_5.pdf` |
| s_k w strefach | [strefyklimatyczne.pl](https://strefyklimatyczne.pl/strefy-obciazenia-sniegiem) i [wydruk Specbudu](https://www.specbud.pl/uploads/reports/SPECBUD_KONEN2_Notka.pdf) (strefa 3, 350 m: 1,5 kN/m²) |
| tablica 5.2 i układy śniegu | biblioteka eurocodepy |

Polski druk 5.3(4) ma błąd: według niego tarcie wolno pominąć, gdy powierzchnie równoległe do wiatru są co najmniej cztery razy większe od prostopadłych. W oryginale jest odwrotnie, najwyżej cztery razy. Program ostrzega według oryginału. [Lista Eurokodów ITB](https://www.itb.pl/wp-content/uploads/2023/07/Zalacznik-B_Eurokody.pdf) podaje, że tego akapitu dotyczy poprawka Ap3:2011.

## Czy mapy się zmieniły

- W wydaniach pierwszej generacji nie znaleźliśmy żadnej zmiany stref. Według listy ITB poprawki do śniegu są formalne, a do wiatru dotyczą załączników A i E, spisu norm i akapitu 5.3(4). Załączniki krajowe wydano osobno w 2010 r. [Dlubal](https://www.dlubal.com/pl/strefy-obciazenia-sniegiem-wiatrem-trzesieniem-ziemi/snieg-pn-en-1991-1-3.html) w 2026 r. dalej podaje śnieg według PN-EN 1991-1-3/NA:2010-09.
- Druga generacja, EN 1991-1-3:2025 i EN 1991-1-4:2026, w [zestawieniu PKN z czerwca 2026](https://www.pkn.pl/normalizacja/sektory-normalizacji/budownictwo-i-konstrukcje-budowlane/eurokody) jest opublikowana tylko w CEN. Polskiego wydania ani nowych map jeszcze nie było.

## Czego nie potwierdziliśmy

- Tekstu NA:2010, Ap1 do Ap3 i A1:2015 nie widzieliśmy. O ich treści wiemy z listy ITB. A1:2015 do śniegu pozwala państwu samemu ustalić μ₁ dachu płaskiego, co widać w [załączniku cypryjskim](https://www.cys.org.cy/wp-content/uploads/2024/08/Cyprus_National_Annex_CYS_EN_1991-1-3.pdf). Polskiej decyzji w tej sprawie nie znaleźliśmy, więc zostaje 0,8.
- Wzór (NB.1) na C_t znamy tylko z polskiego druku. Przy U tuż powyżej 1 skacze z 1 na około 0,6. Załącznik sam każe używać go ostrożnie.
- W strefie wiatru 3 gęstość powietrza maleje według tablicy dopiero powyżej 300 m, więc na 301 m ciśnienie jest o 3% mniejsze niż na 300 m. Tak jest w załączniku i tak liczy program.
- Wyższy numer strefy śniegu nie zawsze znaczy więcej śniegu. Tak jest do 328 m n.p.m. Wyżej strefa 1 ze wzoru 0,007·A − 1,4 wyprzedza strefę 2, która ma zawsze 0,9 kN/m².

## Sprawdzenie

- **Opublikowane przykłady** (`testy/przyklady.test.ts`): trzy z Politechniki Wrocławskiej i hala z Access Steel [SX016a](https://www.piks.com.pl/wp-content/uploads/2015/05/SX016a-PL-EU-corr.pdf), do ostatniej podanej cyfry. W SX016a ciśnienie szczytowe jest z innego wzoru na chropowatość, więc porównujemy obciążenia przeliczone na ciśnienie z przykładu. W jego ścianie nawietrznej jest samo ciśnienie z zewnątrz.
- **Niezależny rachunek** w Pythonie na 160 losowych halach: [weryfikacja/klimat](../weryfikacja/klimat/README.md).
- **Własności**: wiatr z prawej to lustro wiatru z lewej, pasma pokrywają cały dach, ramy razem zbierają ciśnienie razy pole każdego pola, a reakcje ramy równoważą obciążenie w każdym schemacie.
- **Od miejscowości do momentu**: sześć hal w sześciu miastach policzonych w Pythonie własną metodą elementów skończonych, z obwiednią 6.10a i 6.10b. Momenty w ryglu zgadzają się do 0,002%.
- **Zmiany w dowolnej kolejności**: test na losowych ciągach zmian pilnuje, że dokument zostaje poprawny, a dwa śniegi ani dwa wiatry nie działają naraz.
