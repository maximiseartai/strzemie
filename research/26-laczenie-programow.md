# 26. Łączenie z Soldisem, Robotem i innymi programami

Stan na 30.12.2026. Pytanie: jak belka albo rama z programu, którego student już używa, ma się otworzyć w Strzemieniu razem z siłami i jak wynik ma wrócić, bez przepisywania liczb.
Uzupełnia rozdział 8 z [23](23-pozycja-wobec-programow.md) i w dwóch miejscach go poprawia (rozdział 7).

**Oznaczenia.** `[sprawdzone]` = otworzyłem źródło albo uruchomiłem kod. `[atrapa]` = działa z programem udającym tamten, a nie z prawdziwym. `[z wyszukiwarki]` = znam tylko fragment z wyników. `[wniosek]` = moja ocena. Znak na końcu wiersza tabeli albo akapitu dotyczy całości.

## 1. Odpowiedź w skrócie

1. **Jedna droga zamiast dziesięciu już działa.** W środku jest nasz `Uklad` i jedna tabela sił. Każdy program to cienka wtyczka, która tłumaczy na nie i z nich. Kod jest w `pakiety/wymiana` `[sprawdzone]`.
2. **SAF nadaje się na wtyczkę, a nie na środek.** Przenosi układ, obciążenia i siły, ale nie zbrojenie, podpory skośne ani odkształcalność od ścinania. Robot i Soldis same go nie czytają `[sprawdzone]`.
3. **Z Soldisem da się rozmawiać bez AI, ale inaczej, niż zakładaliśmy.** Jego serwer MCP nie ma funkcji „dodaj węzeł” ani „policz”. Ma sześć narzędzi, a wśród nich opis API i `execute`, które wykonuje skrypt `[sprawdzone]`. Skrypt może napisać zwykły program. Brakuje nam tylko opisu API, a tego producent nie publikuje `[wniosek]`.
4. **Robot daje się czytać i pisać skryptem na Windows.** Skrypt jest gotowy i sprawdzony na atrapie. Przed użyciem potrzebna jest jedna próba w prawdziwym Robocie `[atrapa]`.
5. **Każde wczytanie samo się sprawdza.** Liczymy ten sam układ naszym silnikiem i porównujemy z siłami z pliku. Program mówi wtedy „zgadza się” albo „moment ma odwrotny znak” `[sprawdzone]`. To ważne, bo Robot, Soldis i SAF umawiają się co do znaków każdy inaczej.

## 2. Co sprawdzone naprawdę, a co na atrapie

| Co | Na czym | Wynik |
|---|---|---|
| SAF tam i z powrotem | 100 losowych układów: ramy i kratownice, płaskie i przestrzenne, z przegubami, sprężynami, osiadaniem i temperaturą | te same siły w 21 260 miejscach, największa różnica 3·10⁻¹² `[sprawdzone]` |
| SAF, belki Strzemienia | 8 belek z galerii i 61 losowych | te same siły, różnica poniżej 10⁻⁶ `[sprawdzone]` |
| Od pliku do sprawdzonej belki | dwa przęsła po 6 m, 30 kN/m, z pliku SAF | belka otwiera się jako projekt i przechodzi całą analizę. Moment nad podporą −182,25 kNm = 1,35 · q·L²/8 `[sprawdzone]` |
| Znaki sił w SAF | liczby z rysunku w opisie formatu | zgodne: N = 3, V_z = 3, M_y = 4,5, M_z = −4,5 `[sprawdzone]` |
| Odczyt publicznych plików SAF | 11 plików z [repozytorium formatu][safex], wersje 1.0.5 do 2.2.0 | 8 hal stalowych: wszystkie 47 prętów. Suma reakcji od ciężaru to 73,768911 kN, tyle samo co masa z pliku policzona osobno. Od wersji 1.0.6 program ostrzega, że 16 prętów ma odsuniętą oś, a my czytamy ją bez odsunięcia. 3 pliki „dom” opierają się na płytach, więc wczytują się częściowo i bez płyt nie stoją. Program wymienia, co pominął `[sprawdzone]` |
| Plik SAF od nas | biblioteka openpyxl, nie nasz czytnik | otwiera się, arkusze i liczby na miejscu `[sprawdzone]` |
| Klient MCP, sam protokół | serwer na oficjalnym SDK w Pythonie, `mcp` 2.4.1 | połączenie, lista narzędzi, wywołanie, polskie litery i błąd działają `[sprawdzone]` |
| Klient MCP z Soldisem | atrapa serwera i 100 losowych ram płaskich, 18 656 miejsc | te same siły, różnica 2·10⁻⁹ `[atrapa]` |
| Most do Robota | atrapa RobotOM, 100 losowych układów i 51 belek, siły z osobnego solvera w Pythonie | te same siły, różnica 1·10⁻⁹ `[atrapa]` |
| SCIA, RFEM, AxisVM, Robot, Soldis | – | **niesprawdzone.** Tych programów nie ma na Macu, na którym powstawał kod |

Co atrapy oznaczają `[wniosek]`:

- **Robot:** nazwy metod i stałych pochodzą z [przewodnika Autodesku][rguide] oraz otwartych projektów [BHoM][bhom] i [pyrobotstructural][pyrob]. Atrapa nie zna innych, więc literówka kończy się błędem. Nie dowodzi, że prawdziwy Robot robi dokładnie to, co opisano.
- **Soldis:** nazwy narzędzi, jednostki i znak momentu są z materiałów producenta. Język skryptów jest zmyślony. Atrapa dowodzi drogi, a nie tego, że Soldis zrozumie nasze skrypty.

Test znalazł po drodze pięć błędów, których opis formatu nie pokazuje: łączenie prętów, których plik nie łączy, zgubioną sztywność na skręcanie, osiadanie podpory sprężystej, siły od ogrzania w układzie płaskim i belkę uznaną za płaską. Wszystkie są naprawione. Sześć celowo wprowadzonych usterek testy wykryły `[sprawdzone]`.

## 3. Program po programie

**Zasięg** to liczba uczelni z tabel w [23](23-pozycja-wobec-programow.md), rozdział 2, na których ten program występuje. Uczelni jest dziewięć. To próbka, a nie spis `[wniosek]`.

| Program | Co da się odczytać i zapisać | Droga | Licencja studencka | Windows | Z samej przeglądarki | Zasięg |
|---|---|---|---|---|---|---|
| **Robot** | cały model i siły w obie strony przez API COM ([przewodnik][rguide]). Tekst `.str`: układ i obciążenia, bez sił. Tabele wyników do CSV ([pomoc z 2021][rcsv]) `[z wyszukiwarki]` | skrypt, plik, schowek | nie znalazłem zakazu ani zgody na API. Strona warunków odmówiła (403) | API: tak, z otwartym Robotem | `.str`, tabela i plik z naszego skryptu | 8 z 9 |
| **Soldis** | budowa ramy, obliczenia i siły w punktach przez serwer MCP. Tylko 2D od 3.5, składnik „Rama płaska (obc. 3D)”, bez kombinacji ([instrukcja][solins]). DXF jako podkład, raport RTF ([opis 2D][sol2d]), reakcje do CSV w 3D ([nowości][solnow]) `[sprawdzone]` | MCP | program za darmo do nauki ([licencja][solst]), a asystent bezpłatny w v3 ([cennik][solcen]). Wersja studencka ma jednak „ograniczone funkcjonalności” ([regulamin][solreg]) i nie wiadomo, czy asystent do nich należy `[sprawdzone]` | tak | nie | 2 z 9 |
| **RFEM, RSTAB** | SAF w obie strony ([Dlubal][dlusaf]) `[z wyszukiwarki]`, ale bez sił. API: dane i wyniki | SAF, API, Excel | API wolno używać na licencji studenckiej, 500 zapytań miesięcznie za darmo ([warunki][dluapi]) `[sprawdzone]` | program tak | SAF tak | 1 z 9 |
| **AxisVM** | SAF w obie strony, bez sił ([tabela][saf]). COM z Pythonem, wymaga licencji ([opis][axis]) `[sprawdzone]` | SAF | nie sprawdzałem | tak | SAF tak | 1 z 9 |
| **SOFiSTiK** | SAF w obie strony, także siły w prętach ([tabela][saf]). Baza wyników bez licencji, na studenckiej osobne biblioteki `_edu` ([opis][soflic]) `[sprawdzone]` | SAF | tak, z bibliotekami `_edu` | tak | SAF tak | 1 z 9 |
| **RM-Win** | projekt to para plików `.rmt` i `.rms`. Wydruk i wykresy idą do schowka jako RTF ([instrukcja, s. 42][rmwin]) `[sprawdzone]`. Opisu plików nie znalazłem | schowek | wersja edukacyjna istnieje `[z wyszukiwarki]` | tak | wklejona tabela, do sprawdzenia | 2 z 9 |
| **ABC** | pliki tekstowe węzłów i prętów w obie strony przez nakładkę do CAD ([opis][abcbb]). Zapisu sił nie znalazłem `[z wyszukiwarki]` | – | Rama3D dla studentów do 33 węzłów `[z wyszukiwarki]` | nie sprawdzałem | nie | 2 z 9 |
| **Tekla** | model i pręty przez Open API w .NET | IFC, DXF, API | producent zachęca studentów do Open API ([strona][tek]), ale nie pisze wprost o licencji `[sprawdzone]` | tak | DXF tak | 3 z 9 |
| **Revit** | pręty z IFC wchodzą jako zwykłe bryły, a nie zbrojenie ([Autodesk][revifc]) `[z wyszukiwarki]` | DXF, dodatek .NET | jak Robot | tak | DXF tak | 3 z 9 |
| **AutoCAD, ZWCAD** | rysunek prętów w DXF już zapisujemy `[sprawdzone]` | DXF | – | nie zawsze | tak | 4 z 9 |
| **BiK** | moduł do Soldisa przenosił zbrojenie belek i słupów prostokątnych. Dziś „program archiwalny, obecnie niedostępny” ([sprzedawca][bik]) `[sprawdzone]` | – | – | tak | – | – |
| **Excel** | wszystko, co jest tabelą. Mamy własny zapis i odczyt xlsx bez biblioteki `[sprawdzone]` | xlsx, schowek | – | nie | tak | wszędzie `[wniosek]` |
| **Mathcad, SMath** | Mathcad czyta Excela składnikiem albo funkcją, SMath wtyczką `[z wyszukiwarki]` | xlsx | – | Mathcad tak | przez Excela | nie liczyłem |

## 4. Soldis z bliska

**Co wiadomo na pewno** `[sprawdzone]`:

- Serwer nazywa się `soldis-mcp`, a uruchamia go program czatu na tym samym komputerze ([instrukcja][solins]). Tak działa odmiana `stdio`: klient uruchamia serwer jako swój proces i wymienia z nim wiersze tekstu ([specyfikacja][mcp]). Klientem może być więc każdy program, także nasz.
- Zrzut w instrukcji pokazuje „6 narzędzi” i trzy nazwy: `get-specification`, `get-cross-reference`, `get-next-output-page`. Na [filmie producenta][solfilm] widać też `Get-template-scripts` i `Execute`. Szóstego nie widać.
- Okno konfiguracji ma pozycję „Połączenie: MCP <-> API”, więc za serwerem stoi API programu.
- Na filmie jedno `Execute` trwa około minuty, a sztywność sprężyny jest w N/m.
- **Pułapka:** moment, który rozciąga dół belki, ma w tym składniku znak minus. Na wykresie z instrukcji jest −67,642 dla belki 7 m z 6 kN/m i 20 kN. Nasz silnik daje dla niej +67,642.

**Co z tego wynika** `[wniosek]`:

- Model językowy pisze dziś skrypt według opisu API. Gdy znamy opis, ten sam skrypt pisze zwykła funkcja, za każdym razem tak samo, bez subskrypcji i bez wysyłania czegokolwiek.
- Klient jest gotowy. Wszystko, co zależy od API Soldisa, siedzi w jednym miejscu (`Dialekt`): skrypt budowy, skrypt odczytu sił i znaki.
- Wersja Strzemienia działająca jako sama strona nie uruchomi programu na komputerze studenta. Potrzebna jest wersja z lokalnym serwerem albo mały program pomocniczy. Chrome pyta użytkownika o zgodę, gdy strona łączy się z jego komputerem `[z wyszukiwarki]`.

**Czego nie wiadomo:** jaki jest język skryptów i jak stałe jest API, czy serwer działa na licencji studenckiej i czy producent zgadza się na klienta innego niż czat. Tekst licencji pokazuje się dopiero przy instalacji. Instalatora nie pobierałem ani nie rozpakowywałem, bo to wymagałoby zaglądania do cudzego programu bez zgody.

## 5. Jedna wspólna droga

```
Robot (skrypt)  ─┐                                   ┌─ Robot (skrypt)
Robot (.str)    ─┤                                   ├─ SAF
SAF             ─┼─►  Uklad  +  tabela sił  ─► ... ─►┤
Soldis (MCP)    ─┤      silnik sprawdza zgodność     ├─ Soldis (MCP)
schowek         ─┘                                   └─ DXF, Excel
```

- **`Uklad`** z `pakiety/uklady` ma węzły, pręty, przekroje, materiały, obciążenia i elementy żelbetowe ze zbrojeniem. Drugiego formatu nie robimy `[sprawdzone]`.
- **`WierszSil`**: pręt, przypadek, x i do sześciu sił, w naszych znakach. Brak liczby znaczy „program nie podał”, a nie zero.
- **`sprawdzSily`** liczy układ naszym silnikiem i porównuje.
- **`dodajBelke`** zamienia wskazane pręty w belkę żelbetową. Zbrojenia w cudzym pliku nie ma, więc wchodzi przykładowe i program to mówi.
- **Odmowa zamiast cichej zmiany.** Czego format nie uniesie, jest w `uwagi` jednym zdaniem. Gdy zmieniłoby to siły, zapis się nie udaje.

### Czy SAF może być środkiem

| | SAF | `Uklad` |
|---|---|---|
| węzły, pręty, przeguby, sprężyny, obciążenia | tak | tak |
| siły w prętach | tak, ale w [tabeli][saf] z 2022 roku obsługują je 4 programy z 20: SCIA, SOFiSTiK, IDEA i NextFEM. RFEM i AxisVM nie, więc z nich przyjdzie sam model | tak |
| zbrojenie | **nie** | tak |
| podpora skośna w węźle | **nie** | tak |
| ścinanie wygina pręt | **nie** | tak |
| łączniki, z których jest ruszt | nie zapisujemy | tak |

`[sprawdzone]`

Wniosek: SAF jest dobrym wyjściem na świat dla programów, które go znają. Środkiem zostaje `Uklad` `[wniosek]`.

## 6. Kolejność

Praca: mała = ekran do gotowego kodu, średnia = kod i próba na prawdziwym programie. Wszystko `[wniosek]`.

| | Wtyczka | Komu pomoże | Co zostało | Praca |
|---|---|---|---|---|
| **1** | **Robot, plik `.str` i tabela ze schowka** | 8 z 9 uczelni, od razu, bez instalowania | robi to „Skąd różnica”. Od nas: `sprawdzSily` po wczytaniu | mała |
| **2** | **SAF: „Otwórz” i „Zapisz”** | 3 z 9 uczelni, ale kod jest skończony | dwa przyciski i lista uwag. Próba w darmowym [podglądzie SAF][safview] i w RFEM | mała |
| **3** | **Robot, skrypt** | te same 8 uczelni. Siły w 11 miejscach każdego pręta bez przepisywania i droga powrotna | jedna próba w prawdziwym Robocie, potem jeden plik `.exe` zamiast Pythona | średnia |
| **4** | **Soldis przez MCP** | 2 z 9 uczelni, za to tam, gdzie jest najbliżej | opis API i zgoda producenta, potem dialekt | średnia, po odpowiedzi |
| – | IFC, Tekla, Revit, ABC, RM-Win | – | nic teraz. DXF wystarcza do rysunku, a tabela ze schowka do sił | – |

**Dlaczego Soldis nie jest pierwszy:** to jedyna wtyczka, której nie dokończymy sami. **Dlaczego warto zapytać teraz:** odpowiedź nic nie kosztuje, a bez niej nie ruszymy.

**Co to oszczędza.** Rama z instrukcji Soldisa ma pięć grup obciążeń. Jeden rygiel w trzech przekrojach, M i V, to 3 · 2 · 5 = 30 liczb do przepisania, a przy każdej można pomylić znak. Z pliku jest ich zero. Czasu nie mierzyłem, bo nie mam tych programów.

### Próba w prawdziwym Robocie

1. Komputer z Windows, Robotem i Pythonem. Raz: `pip install pywin32`.
2. Otwórz policzoną belkę i uruchom `python strzemie_robot.py czytaj model.json`.
3. Wczytaj `model.json` funkcją `wczytajRobot` i puść `sprawdzSily`. Ma być zgodność i żadnego odwrotnego znaku.
4. Zapisz ramę ze Strzemienia funkcją `zapiszRobot` i uruchom `python strzemie_robot.py pisz model.json`. Porównaj wykres z naszym.
5. Najbardziej prawdopodobne kłopoty: nazwa stałej w danej wersji Robota, rzutowanie obiektów w pywin32, znak momentu skupionego i punkt, w którym Robot czyta siłę przy skoku.

## 7. Co to zmienia w rozdziale 8 z 23

- „API Robota: nie robić” → **robić jako trzecie.** To jeden skrypt, a nie osobny program, i tylko on przenosi siły w obie strony `[wniosek]`.
- „Robota nie ma w tabeli SAF” → nie ma go wśród programów, które czytają SAF same. Tabela wymienia jednak osobny [konwerter][safconv], który importuje SAF do Robota, w starej wersji 1.0.5 `[sprawdzone]`. Nie uruchamiałem go.
- Eksport z Soldisa do BiK nie jest drogą, na której można coś oprzeć, bo moduł wycofano `[sprawdzone]`.

## 8. Czego nie wiem

- Czy prawdziwy Robot, RFEM, SCIA i AxisVM przyjmą nasze pliki. Zgodność z opisem to nie to samo.
- Jaki znak ma w SAF moment skręcający. Rysunek go nie pokazuje. Przyjąłem prawoskrętny na końcu pręta.
- Którą stronę pręta Robot uważa za cieplejszą. Dlatego nierównego ogrzania nie przenosimy i mówimy o tym.
- Czy student Autodesku może używać API. Praktyka na forach mówi, że tak, ale warunków nie przeczytałem.
- Ilu studentów naprawdę używa każdego programu. Mam liczbę uczelni, nie osób.

[safex]: https://github.com/StructuralAnalysisFormat/StructuralAnalysisFormat-Examples
[saf]: https://www.saf.guide/en/stable/getting-started/who-supports-saf.html
[safview]: https://autoconverter.structuraltoolkit.com/en-GB/saf-viewer
[safconv]: https://safconverter.structuraltoolkit.com/robot
[rguide]: https://forums.autodesk.com/autodesk/attachments/autodesk/robot-structural-analysis-forum-en/1707/1/Getting%20Started%20Guide%20Robot%20API.pdf
[rcsv]: https://knowledge.autodesk.com/support/robot-structural-analysis-products/learn-explore/caas/CloudHelp/cloudhelp/2021/ENU/RSAPRO-UsersGuide/files/GUID-975BD845-7193-4198-95E3-05C63E0353AC-htm.html
[bhom]: https://github.com/BHoM/Robot_Toolkit
[pyrob]: https://github.com/m-wolin/pyrobotstructural
[solins]: https://www.soldis.com.pl/pl/asystent-ai-instrukcja/
[solfilm]: https://www.youtube.com/watch?v=XrtEXVe1ukI
[sol2d]: https://www.soldis.com.pl/pl/soldis-projektant/2d/
[solnow]: https://www.soldis.com.pl/storage/Soldis_PROJEKTANT_v3_nowosci.pdf
[solst]: https://www.soldis.com.pl/pl/studenci/
[solcen]: https://www.soldis.com.pl/pl/cennik-programu/
[solreg]: https://www.soldis.com.pl/pl/regulamin/
[mcp]: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
[dlusaf]: https://www.dlubal.com/en/support-and-learning/support/product-features/002256
[dluapi]: https://www.dlubal.com/en/products/dlubal-api/api-documentation/subscriptions_and_pricing
[axis]: https://axisvm.github.io/pyaxisvm-docs/getting_started.html
[soflic]: https://docs.sofistik.com/2025/en/cdb_interfaces/introduction/about_cdb/required__license_dlls.html
[rmwin]: https://www.cadsis.pl/pdf/Instrukcja-RM-Win.pdf
[abcbb]: http://www.biurobudowlane.pl/abcnarzedzia/modelepretowe/
[tek]: https://www.tekla.com/solutions/campus/students
[revifc]: https://www.autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/Revit-Reinforcement-bars-from-IFC-exported-from-Tekla-Structures-show-up-as-generic-geometry.html
[bik]: https://www.zwcad.pl/nakladki-na-zwcad/1-bik/72-bik-impek-soldis.html?pid=1
