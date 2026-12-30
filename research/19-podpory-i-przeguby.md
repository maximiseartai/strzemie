# 19. Podpory i przeguby

Podstawa do modelu podpór w silniku. Stan na 30.12.2026. Jednostki: m, kN, kNm, kN/m, kNm/rad.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[wyprowadzone]` = wynika z mechaniki. `[policzone]` = sprawdza to test w repo. `[przyjęcie własne]` = nie ma tego w normie ani w źródłach. `[z pamięci]` = bez źródła.

## 0. Odpowiedź w skrócie

1. **Dwie podpory, których nazw brakowało, to dwa utwierdzenia przesuwne.** Obie nie dają się belce obrócić. Jedna puszcza ją **wzdłuż** i trzyma w pionie: teleskop. Druga puszcza **w poprzek** i trzyma wzdłuż: łyżwa.
2. **Podpora to lista zabranych ruchów, a nie nazwa.** W płaszczyźnie są trzy: w pionie, wzdłuż i obrót. Nazwy z wykładów to gotowe zestawy. Sprężyna to ruch zabrany tylko częściowo.
3. **Przegub to odwrotność podpory:** oddaje ruch, który ciągła belka miała zabrany, więc odpowiednia siła jest w nim zerowa.
4. **W prawdziwej belce żelbetowej** są podpory przegubowe, utwierdzenie w ścianie, słup połączony z belką, belka na belce i przegub Gerbera. Łyżwa jest osią symetrii, a nie podporą.
5. **Łyżwa pozwala sprawdzić cały program:** połowa belki z łyżwą musi dać te same rysy, ugięcie, nośność i czas w pożarze co cała belka. Daje, z różnicą poniżej 0,5%.

## 1. Rodzaje podpór

Trzy ruchy przekroju w płaszczyźnie pionowej: w poprzek belki (w), wzdłuż (u) i obrót (φ).

| Nazwa na ekranie | Inne nazwy | w | u | φ | Reakcje | Symbol |
|---|---|---|---|---|---|---|
| Przegubowa nieprzesuwna | przegubowo-nieprzesuwna | trzyma | trzyma | puszcza | V, H | trójkąt na kreskowaniu |
| Przegubowa przesuwna | przegubowo-przesuwna, rolkowa | trzyma | puszcza | puszcza | V | trójkąt nad linią |
| Utwierdzenie | utwierdzenie sztywne, pełne | trzyma | trzyma | trzyma | V, H, M | ściana kreskowana |
| Utwierdzenie przesuwne wzdłuż | **teleskop**, podpora teleskopowa | trzyma | puszcza | trzyma | V, M | gniazdo albo ściana na rolkach |
| Utwierdzenie przesuwne w poprzek | **łyżwa**, podpora ślizgowa | puszcza | trzyma | trzyma | H, M | dwie równoległe kreski |
| Podpora sprężysta | | sprężyna k | puszcza | puszcza | V = k·w | sprężyna |
| Utwierdzenie sprężyste | | trzyma | trzyma | sprężyna c | V, H, M = c·φ | spirala |
| wolny koniec | | puszcza | puszcza | puszcza | brak | brak |

Skąd nazwy `[sprawdzone]`:

- **Politechnika Poznańska**, A. Gawęcki, rozdz. 14, rys. 14.3 ([PDF][gaw14]): utwierdzenie, podpora teleskopowa (w = φ = 0, reakcje M i V), przegubowa nieprzesuwna, przegubowa przesuwna i podpora „ślizgowa” (u = φ = 0, reakcje M i H).
- **Politechnika Wrocławska**, D. Bryja, wykład 9, s. 11 ([PDF][bry]): „utwierdzenie sztywne poprzecznie przesuwne («łyżwa»)” i „utwierdzenie sztywne podłużnie przesuwne”.
- **Politechnika Krakowska** ([PDF][pk]): jak wyglądają prawdziwe łożyska przesuwne i nieprzesuwne.

**Uwaga na słowa.** Źródła zgadzają się co do ruchów, a nie co do słów. W Poznaniu teleskop jeździ wzdłuż belki. Na stronie z korepetycjami ([podpory][kor]) teleskop, łyżwa i wspornik przesuwny znaczą to samo. Dlatego na ekranie pierwsza jest nazwa opisowa, która mówi, dokąd belka jedzie, a „teleskop” i „łyżwa” stoją obok.

## 2. Przeguby w belce

| Nazwa na ekranie | Części mogą się | Zerowa siła | Skąd |
|---|---|---|---|
| Przegub | obrócić | M | belka Gerbera |
| Przegub przesuwny wzdłuż | obrócić i rozsunąć | M, N | Gerber na podkładce, dylatacja |
| Łyżwa | minąć w poprzek | V | linie wpływu siły poprzecznej |
| Teleskop | rozsunąć wzdłuż | N | połączenie tulejowe |

- Bryja nazywa przegub zwykły właściwym, a łyżwę niewłaściwym, bo jego środek obrotu leży w nieskończoności `[sprawdzone]`.
- Łyżwę wstawia się w przekrój, żeby narysować linię wpływu siły poprzecznej metodą kinematyczną (M. Podwórna i in., p. 4.1.2.2, [PDF][pod]) `[sprawdzone]`.
- **Siła dokładnie w przegubie** działa na jedną część, a nie na obie (H. Weber, s. 3, [PDF][web]) `[sprawdzone]`. Pionowa daje ten sam wynik niezależnie od wyboru. Moment i siła w łyżwie nie, więc silnik oddaje je części po prawej `[przyjęcie własne]`.

## 3. Czy to w ogóle stoi

- Warunek ilościowy: n = r − 3 − p, gdzie r to reakcje, a p przeguby. n < 0: układ chwiejny, n = 0: statycznie wyznaczalny, n > 0: niewyznaczalny ([ZUT, wykład 7][oko], [Weber][web]) `[sprawdzone]`.
- **To nie wystarcza.** Potrzebny jest też warunek jakościowy, twierdzenie o dwóch tarczach ([Pakos][pak], s. 1-2) `[sprawdzone]`. Dwie podpory nieprzesuwne i przegub między nimi mają n = 0, a belka i tak opadnie, bo trzy przeguby leżą na jednej prostej.
- W belce prostej ruchy w poprzek i wzdłuż są niezależne `[wyprowadzone]`. Silnik bada je osobno, więc takie układy wykrywa sam: szuka ruchu sztywnych części, którego nie blokuje żadna więź. Potem próbuje kolejnych poprawek i proponuje tylko te, które naprawdę wystarczają.

## 4. Co z tego istnieje w żelbecie i co mówi norma

Punkty PN-EN 1992-1-1 sprawdzone w tekście EN 1992-1-1:2004 ([PDF][ec2]) `[sprawdzone]`.

| Schemat | W budynku | Co trzeba sprawdzić | Co robi program |
|---|---|---|---|
| Przegubowa | ściana murowana, podkładka, belka prefabrykowana | docisk 6.7, zakotwienie 9.2.1.4, pręty górne na 15% momentu 9.2.1.2(1) | liczy wszystko |
| Nieprzesuwna na obu końcach | belka między trzonami | skurcz i temperatura, 2.3.3. Wolno je pominąć przy gęstych dylatacjach, 2.3.3(3), zalecane 30 m | mówi o tym, siłę liczy po dodaniu obciążenia temperaturą |
| Utwierdzenie | ściana żelbetowa, wspornik | zakotwienie prętów górnych 8.4.4 | liczy |
| Teleskop | belka wpuszczona w gniazdo bez zakotwienia (Bryja, s. 11) | jak utwierdzenie | liczy jak utwierdzenie, bez siły wzdłuż |
| Łyżwa na końcu | nie ma takiej podpory, to oś symetrii | nic, pręty biegną dalej | liczy połowę belki, zakotwienia nie żąda |
| Podpora sprężysta | belka na podciągu | jak przegubowa | liczy, osiadanie bierze ze sztywności |
| Utwierdzenie sprężyste | słup połączony z belką | moment w licu, co najmniej **0,65** momentu pełnego utwierdzenia, 5.3.2.2(3) | ostrzega, gdy sprężyna daje mniej |
| Przegub | Gerber, strop prefabrykowany | krótkie wsporniki metodą kratownicową, 10.9.4.6 i rys. 10.4, oparcie 10.9.5, zakotwienie prętów 9.2.1.4 | dzieli pręty, sprawdza ich zakotwienie (rozdział 9) i podaje siłę w przegubie. Krótkich wsporników nie liczy |
| Łyżwa w belce | nie istnieje, bo belka by się rozjechała | – | mówi, że to schemat do zadań |
| Teleskop w belce | trzpienie w tulejach | poza normą dla belek | mówi, że nie sprawdza |

**Dwie decyzje:**

- 5.3.2.2(2) pozwala liczyć belkę ciągłą tak, jakby podpory nie hamowały obrotu. Sprężyna na obrót jest więc wyborem użytkownika, a nie wartością domyślną.
- Belkę zespoloną z podporą liczymy od lica, tak jak utwierdzenie. Moment z osi słupa nie jest zmniejszany, więc wynik jest bezpieczny `[przyjęcie własne]`.

## 5. Skąd wziąć sztywność

Wzory `[wyprowadzone]`. Czynniki 4 i 3 to współczynniki a_ij z metody przemieszczeń: pręt utwierdzony na drugim końcu i pręt przegubowy ([Podwórna][pod], s. 22-23) `[sprawdzone]`.

```
Obrót na słupie:        c = Σ α·E·I/h        po wszystkich słupach w węźle, nad i pod belką
                        α = 4, gdy drugi koniec słupa jest utwierdzony,  3, gdy przegubowy
                        I = b·h_s³/12, gdzie h_s to wymiar słupa wzdłuż belki
Obrót na ścianie:       ten sam wzór, I liczone dla szerokości ściany, która współpracuje z belką
W pionie na słupie:     k = E·A/h             300×300, 3 m: 985 000 kN/m, czyli prawie sztywno
W pionie na podciągu:   k = 48·E·I/L³         siła w środku, podciąg swobodny
                        k = 3·E·I·L/(a²·b²)   siła w odległości a i b od jego podpór
Wzdłuż, głowica słupa:  k = 12·E·I/h³ utwierdzony z obu stron,  3·E·I/h³ gdy głowica się obraca
```

| Przykład, C30/37, E = 32,8 GPa | Beton cały | Po zarysowaniu |
|---|---:|---:|
| słup 300×300, h = 3 m, przegub na dole | c = 22 200 kNm/rad | ok. 11 000 |
| ten sam słup, dół utwierdzony | c = 29 600 | ok. 15 000 |
| podciąg 300×500, L = 6 m, belka w środku | k = 22 800 kN/m | ok. 8 000 do 11 000 |

- **Zarysowanie trzeba uwzględnić.** 5.8.3.2(5) każe to robić przy długościach wyboczeniowych `[sprawdzone]`. Połowa sztywności dla słupa i jedna trzecia do połowy dla podciągu to przyjęcie własne, rząd jak w ACI 318 (0,70·I_g słup, 0,35·I_g belka `[z pamięci]`).
- **Sprawdź dwie wartości.** Twardsza sprężyna daje większy moment nad podporą, miększa w przęśle. Bezpiecznie jest policzyć obie.
- Mała sprężyna nie zwalnia z 65% momentu, zob. p. 4.

## 6. Jak liczy silnik

- **Zwykła belka** idzie starą drogą, równaniem trzech momentów. Wyniki są te same co do bitu.
- **Belka z przegubem, łyżwą albo sprężyną** idzie do układu ogólnego: niewiadome to momenty i ugięcia końców każdego odcinka, a w każdym węźle są cztery równania. Obie drogi zgadzają się do 1e-6, gdy sprężyna jest bardzo sztywna `[policzone]`.
- **Obciążenie zmienne** dzielimy w podporach i w łyżwach, bo tam linia wpływu zmienia znak. W przegubie go nie zmienia `[policzone]`.
- **Przejście momentów w próbie i w pożarze:** zmieniać mogą się tylko rozkłady momentów, które same są w równowadze. Jest ich tyle, ile wynosi stopień niewyznaczalności.
- **Szerokość współpracująca:** l₀ to odległość między zerami momentu (5.3.2.1(2)). Przegub jest takim zerem dokładnie, łyżwa działa jak lustro.
- **Wyboczenie:** l₀ = π·√(EI/N_B), 5.8.3.2(6) (5.17), a N_B szukamy metodą Vianella.
- **Siła wzdłuż:** sprężyna wzdłuż zmniejsza siłę od temperatury, ΔN = αΔT·L/(L/EA + 1/k).

## 7. Co sprawdzono

| Co | Z czym | Wynik |
|---|---|---|
| Reakcje, M, V, N belki z dwoma przegubami i pięć linii wpływu | Gawęcki, rozdz. 15, przykład 4 i rys. 15.14 ([PDF][gaw15]) | zgodne |
| Utwierdzenie, łyżwa w środku, podpora i przegub | [Pakos][pak], cały przykład | zgodne |
| 80 belek wyznaczalnych i 80 niewyznaczalnych | PyNite 3.4.0 | M 0,015%, V 0,005%, ugięcie 0,019%, reakcje poniżej 0,0001% |
| 80 układów, które nie stoją | rząd macierzy więzi w numpy | wszystkie wykryte, liczba brakujących więzi ta sama |
| Każdy rodzaj podpory i przegubu | wzory zamknięte | poniżej 1e-9 |
| Połowa belki z łyżwą | cała belka | rysy, ugięcie, próba, zapas i pożar poniżej 0,5% |
| Wyboczenie: łyżwa, sprężyna na obrót, wspornik z wahaczem | równania przestępne | poniżej 0,1% |
| Pręty przy przegubie w 120 belkach | osobny rachunek w Pythonie z 8.4 i 9.2.1.4 | siła i l_bd zgodne, wykorzystanie do 0,53% |

W podręczniku Gawęckiego na s. 10 jest M₈ = 30 kNm. To pomyłka w druku: równanie (h), wynik na s. 9 i wykres dają 87 kNm.

PyNite przy zwolnionej sile poprzecznej podaje dobre siły, ale ugięcie końca pręta prowadzi do węzła za łyżwą i gubi przesunięcie. `podpory.py` liczy je w tym miejscu z momentu.

## 8. Czego program nie robi

- Nie projektuje styku w przegubie: krótkich wsporników, podkładki ani trzpieni.
- Po pęknięciu traktuje przegub jak niezniszczalny. W prawdziwej belce Gerbera część może się zsunąć ze wspornika.
- Skręcanie podpora blokuje albo nie, bez sprężyny. Przegub przenosi je dalej.
- Sprężyna jest liniowa i działa w obie strony. Gdy reakcja wychodzi ujemna, mówi o tym sprawdzenie odrywania.
- Przegub puszcza obrót tak samo w pionie i w bok.
- Obciążenie zmienne dzieli przęsłami, jak norma. Tuż przy utwierdzeniu dokładna linia wpływu dałaby moment większy o kilka procent największego. Tak samo było dotąd w belkach ciągłych.

## 9. Pręty przy przegubie

**Co wolno.** Koniec części przy przegubie działa jak koniec belki na podporze. Moment jest tam zerowy, ale siła w prętach nie:

- 9.2.1.4(2), wzór (9.3): F = V · a_l/z + N. Trzeba ją zakotwić na długości l_bd z 8.4.4 `[sprawdzone]`.
- 9.2.1.3(2): a_l = z · ctg θ/2, a bez strzemion a_l = d `[sprawdzone]`.
- 10.9.4.6 i rys. 10.4a: siłę V niosą w górę pręty pionowe przy czole. Z ich dolnego końca odchodzi ukośny krzyżulec, a węzeł zamykają dolne pręty belki `[sprawdzone]`. Przy krzyżulcu pod 45° ciągnie je całe V, więc program bierze co najmniej tyle: **F = V · max(a_l/z; 1)**. Przy zwykłym ctg θ = 2 oba wzory dają to samo `[wyprowadzone]`.
- 8.4.3(3) i rys. 8.1a: długość zagiętego pręta mierzy się po jego osi. 10.9.4.7 i rys. 10.5 pokazują pętle i pręty zagięte w pionie `[sprawdzone]`.

**Co mówią źródła o podciętych końcach:**

- [Mattock, PCI Journal 1979][mat]: dolne pręty przy wieszakach muszą być zakotwione na końcu, a ich pole nie może być mniejsze od pola wieszaków `[wyszukiwarka]`.
- [Badania z Teksasu, raport 1127-1][tex]: na końcu belki o pełnej wysokości prętów nie dało się zakotwić na prosto, więc zakończono je hakami `[sprawdzone]`.
- [Przykłady do Eurokodu 2, 6.11][ecp]: belka Gerbera policzona obiema kratownicami z rys. 10.4. Autorzy odradzają samą kratownicę b, bo zostawia dolną krawędź bez prętów `[sprawdzone]`.

**Która strona jest rozciągana.** Część, która leży na drugiej, ma rozciągany dół. Część, która ją niesie, jest wspornikiem i ma rozciąganą górę. Decyduje znak siły poprzecznej w przegubie, a z obwiedni sprawdzamy oba.

**Co robi program:**

1. Sam dzieli każdy pręt, który mija przegub. Nośności, wykaz stali, rysunek i bryła korzystają z tego samego podziału. Pręt, któremu do osi brakuje najwyżej 10 cm, kończy się przy przegubie, więc belka z prętami zakończonymi ręcznie daje te same wyniki.
2. Przyjmuje, że koniec pręta jest zagięty w głąb belki albo zrobiono z niego pętlę, i mówi, jak długie ma być ramię. Dostępna długość to h - 2·(c + φ_w) - φ. Nad podporą dochodzi połowa jej szerokości bez otuliny `[przyjęcie własne]`.
3. Warunek „Zakotwienie prętów przy przegubie” jest czerwony, gdy l_bd nie mieści się na tej długości, gdy pręty by popłynęły i gdy po rozciąganej stronie nie ma ich wcale. Sprawdzamy całą drogę od przegubu do miejsca, w którym pręt ma już pełne zakotwienie, bo dalej dochodzi moment.
4. Zmniejszenia siły przy podporze (β, 6.2.2(6)) nie stosuje, gdy przegub stoi tak blisko, że pręt razem z zagięciem nie ma nad podporą pełnej długości.

Łyżwa i teleskop przenoszą moment, więc biorą od prętów całą siłę. Takiego połączenia program nie sprawdza i mówi o tym.

[mat]: https://www.pci.org/PCI_Docs/Publications/PCI%20Journal/1979/November-1979/Design%20and%20Behavior%20of%20Dapped-End%20Beams.pdf
[tex]: https://library.ctr.utexas.edu/digitized/texasarchive/phase2/1127-1.pdf
[ecp]: https://www.theconcreteinitiative.eu/images/ECP_Documents/Eurocode2_WorkedExamples.pdf
[gaw14]: https://mieczyslaw.kuczma.pracownik.put.poznan.pl/14.pdf
[gaw15]: https://mieczyslaw.kuczma.pracownik.put.poznan.pl/15.pdf
[bry]: https://zits.pwr.edu.pl/bryja/MO%20Wyklad%209.pdf
[pk]: http://limba.wil.pk.edu.pl/kpmoc/images/stories/kpmoc/pracownicy/PSz/MT/REAKCJE.pdf
[kor]: https://www.dobrykorepetytor.pl/wiedza/podpory/
[pod]: https://zdb.pwr.edu.pl/podworna/do_pobrania/SB2_AZON.pdf
[web]: https://weber.zut.edu.pl/fileadmin/wytrzymalosc/BELKI_GERBERA1.pdf
[oko]: https://okopczynska.zut.edu.pl/fileadmin/semestr_1_wyklady/wyklad_07_nowy_belki_ciagle_przegubowe.pdf
[pak]: https://zdb.pwr.edu.pl/pakos/do_pobrania/MATERIALY%20DYDAKTYNCZE_BELKA_rev_01.pdf
[ec2]: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf
