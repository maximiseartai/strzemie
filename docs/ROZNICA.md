# Skąd różnica: porównanie z innym wynikiem

Ktoś wpisuje wynik z Robota, Soldisa albo z kartki, a program mówi, skąd wzięła się różnica.

## Jak to działa

1. `roznica/rachunek.ts` liczy tę samą belkę z cudzymi założeniami. Nie ma tu drugiego silnika: zmienia się projekt albo miejsce odczytu, a liczą te same funkcje co zawsze. Nowe są tylko wzory z prostokątnym wykresem naprężeń (`blok.ts`).
2. `roznica/powody.ts` to lista znanych powodów, każdy z wariantami, na przykład otulina 25, 30 i 35 mm. Powód z nieznanym parametrem, czyli miejsce odczytu albo sztywność podpory, to rodzina próbek.
3. `roznica/rozpoznaj.ts` porównuje każdy powód i każdą parę z wpisanymi liczbami wzorem Bayesa. Gdy działa kilka naraz, każdy ma na ekranie własny przełącznik.

| Zasada | Dlaczego |
| --- | --- |
| Obok powodów stoi zawsze „coś spoza listy” | Bez niej przypadkowa zgodność jednej liczby wyglądałaby na pewność |
| Powód z parametrem dostaje średnią po całym zakresie | Podpora o dowolnej sztywności pasuje prawie do wszystkiego, więc sama zgodność nic nie znaczy |
| Bez „najpewniej” program mówi tylko wtedy, gdy powód potwierdzają dwie niezależne liczby | Siły większe wszystkie o 10% to jeden dowód: tak samo wygląda źle wpisane obciążenie, i ekran mówi to wprost |
| Zbrojenie policzone z podanego momentu nie jest drugim dowodem | Wynika z tego samego momentu |
| Dokładność bierze się z liczby wpisanych cyfr | „165” i „165,0” to dwie różne informacje |
| Przy każdym niepewnym wyniku stoi następna liczba do sprawdzenia | To ta, przy której powody najbardziej się rozchodzą |

### Moment nad podporą

Silnik sam zmniejsza moment nad podporą pośrednią (5.3.2.2): belka, która na niej leży, ma szczyt mniejszy o F·t/8, a zespolona moment w licu. Robot i Soldis podają zwykle moment w osi. To umowa programu, a nie pomyłka, więc może stać obok każdego innego powodu i każdej pary.

| Sposób | Szansa, że cudzy wynik go ma |
| --- | ---: |
| taki jak w tej belce | reszta do 100% |
| w osi | 45% |
| w licu | 12% |
| szczyt mniejszy o F·t/8 | 8% |

Szanse to ocena własna `[wniosek]`. Na liście stoją tylko sposoby, których belka sama nie stosuje. „W licu” znaczy odczyt z wykresu w krawędzi podpory, bez dolnej granicy 65% pełnego utwierdzenia, której silnik pilnuje. Obok podpory wszystkie sposoby dają to samo i wtedy program żadnego nie wymienia.

Dwa powody są nie do odróżnienia co do cyfry: wzór 6.10 i ψ₀ = 1 (magazyn), a także samo 6.10b i małe ψ₀. Program podaje je razem.

## Czy ma rację

`npx tsx weryfikacja/roznica/calosc.ts`, około pół minuty. W `npm run weryfikacja` te same belki idą w dziewięciu częściach, `weryfikacja/roznica/porownaj-*.ts`, a każda sama pilnuje progów. Cudze liczby daje osobny program (`weryfikacja/roznica/cudzy.ts`): macierz sztywności zamiast równania trzech momentów, przegląd wszystkich układów obciążeń i przekrój liczony od nowa. Domyślnie zmniejsza szczyt nad podporą o F_Ed,sup·t/8, wzorem z normy. Bez wprowadzonego powodu oba zgadzają się na 25 losowych belkach do 0,3% w przęśle, a nad podporą i w M_Rd co do 0,001%. Zbrojenie różni się tam, gdzie pręty nie mieszczą się w jednym rzędzie, i takie belki próba pomija.

| Grupa, po 400 prób | Prawdziwy powód pierwszy | W pierwszych trzech | „Prawie na pewno” | Mylny z przekonaniem | Mylny przy „najpewniej” | Żaden |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| jeden powód, pełny zapis | 94,2% | 97,5% | 38,8% | **0,0%** | 1,5% | 1,0% |
| jeden powód, trzy cyfry | 92,8% | 96,0% | 32,8% | **0,0%** | 1,8% | 0,8% |
| dwa powody, pełny zapis | 71,0% | 83,2% | 20,2% | **0,2%** | 3,5% | 9,0% |
| dwa powody, trzy cyfry | 68,0% | 82,8% | 17,0% | **0,2%** | 4,5% | 8,8% |
| powód spoza listy, pełny zapis | nie dotyczy | nie dotyczy | 0,0% | **0,0%** | 7,0% | 68,5% |
| powód spoza listy, trzy cyfry | nie dotyczy | nie dotyczy | 0,0% | **0,0%** | 9,2% | 66,0% |

Po 200 belek, na których dobrano progi, i 200 nowych (`--ziarno 2027`). Obie połowy dają to samo z dokładnością do kilku procent.

- **Mylny** znaczy: na pierwszym miejscu stoi coś, czego nikt nie zrobił.
- **Powód spoza listy** to dłuższe przęsła, inne obciążenie, dodatkowa siła, inna wysokość albo szerokość belki, inne współczynniki, utwierdzony koniec. Dobra odpowiedź to „żaden” albo kilka możliwości.
- Najsłabiej wypadają otulina, klasa betonu i metoda, bo zmieniają zbrojenie o 1 do 3% i przy trzech cyfrach naprawdę wyglądają tak samo.
- Sprawdzenie nie dowodzi, że prawdziwy Robot daje takie liczby. Prawdziwego Robota nikt tu nie uruchomił.

Prawdziwy przykład: liczby wykładowcy z Wrocławia wpisane przy belce „Strop hali, żebro” z galerii.

| | Przęsło 1 | Przęsło 2 | Nad podporą |
| --- | ---: | ---: | ---: |
| wykładowca, w osi i w licu | 150,1 | 108,3 | −186,2 i −162 |
| Strzemię | 155,6 | 108,1 | −169,9 w licu |
| Strzemię z powodami, które wskazał program | 150,0 | 108,2 | −186,0 i −162,1 |

Przy momencie w osi program podaje trzy powody naraz: samo 6.10b, ciężar osobno w każdym przęśle i moment w osi. Przy 162 w licu dwa pierwsze. To są te same powody, które badanie znalazło ręcznie.

## Plik `.str` z Robota

Format nie ma publicznego opisu, a autor poradnika ostrzega, że plik nie zawiera wszystkiego. Czytnik (`import/str.ts`) powstał z tych źródeł:

| Źródło | Co dało |
| --- | --- |
| [poradnik z Gliwic, rys. 23](http://repolis.bg.polsl.pl/Content/69132/REPO-78206_-_Wprowadzenie-do-prog_0000.pdf) | cały polski plik belki z przegubem, obok rysunek tej samej belki |
| [plik zapisany przez Robota](https://github.com/freddupont/ogaca/blob/6f1f7fe41b1f2981844bf9a4cc7d705c29709ac1/poutre/blindopti/grandtopmesh22.m3.robot.str) | 1207 węzłów i 4651 prętów, listy `8to29By3`, podpory `RX RY RZ` |
| [plik napisany przez skrypt](https://github.com/freddupont/ogaca/blob/6f1f7fe41b1f2981844bf9a4cc7d705c29709ac1/poutre/blindopti/grandtopmesh22.m3.str) | ta sama siatka bez przekrojów i podpór, lista prętów w kilku liniach |
| [zapis ramy w otwartym programie](https://github.com/kuisidu/metku/blob/7a36ba04b669e540aaf6b34ed7a60066db7ba38c/metku/raami/raami.py) i [starsza wersja](https://github.com/kuisidu/metku/blob/7a36ba04b669e540aaf6b34ed7a60066db7ba38c/metku/frame2d/frame2d.py) | milimetry i niutony, obciążenie trapezowe z `TILl`, zwolnienia obu końców |
| [wątek na forum Autodesk](https://forums.autodesk.com/t5/robot-structural-analysis-forum/different-manual-combination-table/td-p/13253396) | ciężar własny i kombinacje z mnożnikami |
| [podręcznik po polsku](https://wbliw.pwr.edu.pl/fcp/BGBUKOQtTKlQhbx08SlkTUAFQX2o8DAoHNiwFE1wZDyEPG1gnBVcoFW8SBDRKTxMKRy0SODwBBAEIMQheCFVAORFCHzY/_users/code_FCEUDOBBAIVZ7Uw49BRNdCl9XR3g8Gh9MDCEUHxYb/jszolomicki/robot_podr_pl_2010.pdf) z 2010 roku, rozdział o listach | `6DO10K2`, `4P3K2`, `BEZ` |
| [pomoc Robota, zapis wartości obciążeń](https://help.autodesk.com/cloudhelp/2019/PLK/RSAPRO-UsersGuide/files/GUID-510E97ED-10F8-49C8-82D1-F7CA1AF5FB3F.htm) | `TX=15 TZ=20`, `UX UY`, `X=… PZ=… DO X=… PZ=…`, siły w osiach pręta i na rzut |

Pliki w `pakiety/silnik/testy/pliki-str/` są własne, ułożone na ten wzór, bo cudzych nie wolno tu wstawić. Oba duże pliki czytnik przeszedł bez ani jednej niezrozumianej linii.

- **Najłatwiej o pomyłkę przy podporach.** `1 RY` znaczy, że w węźle 1 wolny jest obrót, a nie że jest zablokowany. Pokazuje to rysunek obok pliku w poradniku.
- Czytnik ma dwie warstwy: `czytajStr` oddaje model tak, jak stoi w pliku, a `belkaZRobota` robi z wybranego ciągu prętów projekt.
- Pręty, szerokości podpór i często przekrój w pliku nie stoją. Program podaje, co przyjął.
- Rodzaj obciążenia bierze się z nazwy przypadku (STA1, EKSP1, SN1), a gdy nazwa nic nie mówi, program pyta.
- Zapis (`pakiety/wymiana/src/robot/str.ts`) nie wypuści pliku, który po odczycie daje inne siły. Ciężar własny stoi w nim jako obciążenie prętów, bo zastępczy przekrój ze stali ważyłby w Robocie co innego niż u nas.
- Nagłówków tabel z temperaturą i osiadaniem podpory nie ma w żadnym z tych źródeł. Zapis ich nie zgaduje, tylko podaje wiersze do wklejenia w „Edycji tekstowej”.
- Belka z ramy: wybiera się jeden poziomy ciąg prętów. Słupy stają się zwykłymi podporami i mówi o tym uwaga.

## Tabela ze schowka

`import/tabela.ts` rozpoznaje tabulator, średnik i odstępy, przecinek i kropkę, jednostki w nagłówku i kolumnę „Pręt/Punkt/Przypadek” z Robota. Znak momentu rozstrzyga kształt obu wykresów, a wybór stoi na ekranie, bo w Soldisie moment rozciągający dół ma minus. Siły z tabeli sprawdzają też przekrój, także z siłą podłużną.

## Żebro na podciągu

Momenty na tej stronie są w osi podciągu, bo tak podaje je Robot, i strona to mówi. Strzemię wymiaruje żebro na mniejszy moment, w licu.

Scena z rozdziału 7: żebro 2 × 5 m, g = 12 i q = 10 kN/m, podciąg o rozpiętości 6 m, żebro w jego środku. Płyta 100 mm współpracuje z podciągiem na 2,44 do 2,52 m (5.3.2.1(3), podciągi co 5 m, l₀ = 6 m).

| Podpora B | Nad nią, sam podciąg | Nad nią, podciąg z płytą | W przęśle, sam | W przęśle, z płytą |
| --- | ---: | ---: | ---: | ---: |
| sztywna, jak na kartce | −103 | −103 | 67 | 67 |
| 400 × 1500 | −100 | −102 | 68 | 68 |
| 400 × 900 | −89 | −96 | 72 | 70 |
| 350 × 600 | −53 | −78 | 84 | 75 |
| 300 × 500 | −12 | −57 | 99 | 83 |

Płyta zwiększa sztywność podciągu od 1,7 do 2,2 razy. Zjawisko zostaje, ale jest łagodniejsze: przy podciągu 300 × 500 znika 45% momentu, a nie 89%. Kto pokazuje tę scenę, powinien powiedzieć, że Robot liczy sam prostokąt, dopóki ktoś nie poda szerokości współpracującej `[wniosek]`. Podciąg zarysowany jest podatniejszy: 300 × 500 z płytą daje wtedy nad podporą prawie zero.
