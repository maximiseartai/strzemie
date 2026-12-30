# 13. Strefy, w których zwykła belka nie wystarcza, i szczegóły zbrojenia

Podstawa do zaprogramowania. Stan na 30.12.2026.

**Jednostki:** mm, mm², MPa, N, Nmm, chyba że podano kN i kNm. Kąt θ to nachylenie krzyżulca do osi belki.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[wyprowadzone]` = wynika z równowagi albo ze wzorów normy, ale norma nie ma takiego wzoru wprost. `[policzone]` = własny rachunek. `[wyciąg]` = widziałem tylko fragment w wynikach wyszukiwania. `[z pamięci]` = bez otwartego źródła. Tag w nagłówku dotyczy całego punktu.

**Norma:** EN = EN 1992-1-1:2004 z AC:2008 i AC:2010, [kopia PDF](https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf), wzory czytane z obrazu strony. NA = załącznik krajowy [Ap3:2018](https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7859).

## 0. Najważniejsze

1. **Polska zmienia jeszcze jeden współczynnik.** We wsporniku krótkim k₁ = **0,5**, a nie zalecane 0,25 (NA.2.9 do J.3(2)). Poziome strzemiona są więc dwa razy mocniejsze niż w przykładach zagranicznych. Raport 01 tego nie wymienia `[sprawdzone]`.
2. **Program zmniejsza dziś siłę blisko podpory, ale nie sprawdza warunku, który na to pozwala.** β = a_v/2d wolno użyć tylko przy zbrojeniu podłużnym w pełni zakotwionym na podporze (6.2.2(6), 6.2.3(8)). Kod (`sgn/index.ts:268-289`) stosuje β, a zakotwienie liczy z siły V·a_l/z. Przy a/d = 2 daje to 300 kN zamiast 673 kN `[policzone]`, rozdz. 2.3.
3. **Pakiet prętów odgiętych liczy się raz.** V = A_sb·f_ywd·sin α. Przyjęcie s = z, jak w przykładzie CHO-S3b z raportu 01, zawyża nośność 2 do 3 razy (rozdz. 4.1).
4. **Płaski krzyżulec miażdży beton nad podporą skrajną.** Przy cot θ = 2 naprężenie w krzyżulcu jest do 5 razy większe niż nacisk na podporę (rozdz. 2.2).
5. **Wieszak przy podciętym końcu może dostać więcej niż reakcję.** W przykładzie ECP 6.11 to 1,33·R.
6. **Hak nie zawsze pomaga.** Skraca zakotwienie o 30% tylko przy c_d > 3ø. Przy otulinie 25 mm i ø16 nie daje nic.
7. **Docisk 6.7 zwykle nie daje belce premii.** Gdy podkładka ma szerokość belki, nacisk nie ma się gdzie rozejść w poprzek i zostaje sama f_cd.
8. **EN nie ma wzoru na szerokość rysy ukośnej**, tylko regułę 7.3.3(5). Wzór z wycofanej PN-B-03264:2002 odtworzyłem na trzech belkach z dokładnością 0,7%.

Dane: [`przyklady-strefy.json`](dane/przyklady-strefy.json), **46 przykładów**, 24 typy, 186 porównanych wyników. 179 bez błędu źródła: średnia odchyłka 0,18%, największa 5,39% (tablica zaokrąglona do całych średnic). Błędy wykryto w 4 źródłach.

## 1. Kiedy belka przestaje być belką

Obszar B (Bernoulli): przekroje pozostają płaskie, działa dotychczasowy silnik. Obszar D (disturbed): odcinek o długości h w każdą stronę od podpory, siły skupionej, otworu lub skoku wysokości (5.6.4(1)) `[sprawdzone]`. Tam siły idą jak w kratownicy: ściskane krzyżulce z betonu (struts), rozciągane cięgna ze stali (ties), a w miejscach spotkań węzły (nodes).

| Sytuacja | Kryterium | Model |
|---|---|---|
| podpora skrajna i pośrednia | zawsze | 2.2 |
| siła blisko podpory | a_v < 2d, a_v od lica do krawędzi płytki | 2.3 |
| belka wysoka | L < 3h, 5.3.1(3) | 2.4 |
| podcięty koniec | h_k < h przy podporze | 2.5 |
| otwór | każdy otwór w środniku | 2.6 |
| obciążenie na dolnej półce, belka oparta na belce | 6.2.1(9), 9.2.5 | 2.7 |
| wspornik krótki przy belce | a_c < z_0, J.3(1) | 2.8 |
| skok wysokości | zmiana h | 2.9 |

Metoda daje dolne oszacowanie. Każdy układ w równowadze, który nie przekracza wytrzymałości, jest bezpieczny, jeśli pręty są zakotwione. Potwierdzają to badania 12 podciętych końców: model dał od 43% do 84% siły niszczącej ([Desnerck, Lees, Morley 2018](https://api.repository.cam.ac.uk/server/api/core/bitstreams/848a7801-6b94-4ee4-840e-c298433cf322/content), tabl. 6) `[sprawdzone]`.

## 2. Metoda kratownicowa

### 2.1. Wytrzymałości i geometria `[sprawdzone]` (EN 6.5, s. 107-110)

```
ν' = 1 − f_ck/250                                             (6.57N)
krzyżulec bez rozciągania poprzecznego   σ_Rd,max = f_cd       (6.55)
krzyżulec z rozciąganiem poprzecznym     σ_Rd,max = 0,6·ν'·f_cd (6.56)
węzeł CCC, same krzyżulce                σ_Rd,max = 1,0·ν'·f_cd (6.60)
węzeł CCT, cięgno w jednym kierunku      σ_Rd,max = 0,85·ν'·f_cd (6.61)
węzeł CTT, cięgna w dwóch kierunkach     σ_Rd,max = 0,75·ν'·f_cd (6.62)
cięgno                                   F_td ≤ A_s·f_yd        6.5.3(1)
```

NA nie zmienia tych liczb (NA.2.10). σ_Rd,max w MPa dla γ_C = 1,4 `[policzone]`:

| Klasa | CCC | CCT | CTT | krzyżulec 0,6 |
|---|---:|---:|---:|---:|
| C20 | 13,1 | 11,2 | 9,9 | 7,9 |
| C25 | 16,1 | 13,7 | 12,1 | 9,6 |
| C30 | 18,9 | 16,0 | 14,1 | 11,3 |
| C35 | 21,5 | 18,3 | 16,1 | 12,9 |
| C40 | 24,0 | 20,4 | 18,0 | 14,4 |
| C50 | 28,6 | 24,3 | 21,4 | 17,1 |

Węzeł wolno podnieść o 10%, gdy spełniony jest choć jeden warunek z 6.5.4(5): ściskanie trójosiowe, wszystkie kąty ≥ 55°, równomierny nacisk i węzeł objęty strzemionami, pręty w kilku warstwach, pewne skrępowanie łożyskiem lub tarciem. Domyślnie wyłącz.

**Szerokość krzyżulca w węźle** (rys. 6.27): a₂ = a₁·sin θ + u·cos θ. a₁ to długość docisku. u to wysokość, na której rozłożone są pręty: dwie odległości od spodu do osi prętów, gdy wystają za węzeł o co najmniej 2·s₀, a **u = 0**, gdy jedna warstwa kończy się w obrębie węzła `[wyprowadzone]`.

**Rozrywanie krzyżulca butelkowego**, 6.5.3(3): b ≤ H/2: T = ¼·F·(b − a)/b (6.58). b > H/2: T = ¼·F·(1 − 0,7·a/h), h = H/2 (6.59). Bezpiecznie T = 0,25·F. Zbrojenie siatką w obu kierunkach.

**Rozwiązanie sił.** Modele poniżej są statycznie wyznaczalne i mają wzory zamknięte. Do testów i do modeli własnych użytkownika wystarczy ogólny program: dwa równania równowagi na węzeł, macierz 2n × (pręty + reakcje), eliminacja Gaussa. Sprawdziłem tak ECP 6.11 i FHWA 1, reszta równowagi < 1e-6 kN `[policzone]`.

**Pułapki.** ν' w 6.5 nie ma mnożnika 0,6, a ν w 6.2 ma. Przykłady ECP używają k = 1,18; 1,0; 0,88 z α_cc = 0,85, co daje te same naprężenia co norma z α_cc = 1. Przepisanie samych k do polskich danych zawyżyłoby wytrzymałość o 18%.

### 2.2. Podpora skrajna i pośrednia

**Podpora skrajna, węzeł CCT** `[wyprowadzone]` z 6.5.4 i (9.3):

```
C = R/sin θ;   F_t = R·cot θ/2 (rozłożone strzemiona) albo R·cot θ (krzyżulec bezpośredni)
σ₁ = R/(a₁·b)                       σ₂ = C/(a₂·b)
σ₂/σ₁ = 1/[sin θ·(sin θ + (u/a₁)·cos θ)]
warunek: max(σ₁; σ₂) ≤ 0,85·ν'·f_cd  oraz zakotwienie l_bd od wewnętrznego lica, 6.5.4(7)
```

| cot θ | u = 0 | u = 0,5·a₁ | u = a₁ |
|---:|---:|---:|---:|
| 1,0 | 2,00 | 1,33 | 1,00 |
| 1,5 | 3,25 | 1,86 | 1,30 |
| 2,0 | 5,00 | 2,50 | 1,67 |
| 2,5 | 7,25 | 3,22 | 2,07 |

Algorytm: weź θ ze ścinania. Gdy σ₂ przekracza granicę, zmniejszaj cot θ ostatniego krzyżulca do 1,0 i przelicz strzemiona przy podporze oraz F_t. Gdy nadal za dużo, zdanie: „poszerz podporę albo daj drugą warstwę prętów”. Ostatni krzyżulec wolno prowadzić stromiej niż w przęśle, zaleca to też [Sétra](https://www.eurocodes.fi/wp-content/uploads/1992/sahkoinen1992/Guide_EC2_EN.pdf) `[sprawdzone]`.

**Podpora pośrednia, węzeł CCC:** R = R_l + R_p, docisk dzieli się w stosunku R_l : R_p. Warunek R/(t·b) ≤ 1,0·ν'·f_cd. Dolne pręty tylko wchodzą na ≥ 10ø (9.2.1.5(2)), chyba że moment nad podporą może zmienić znak.

**Podpora pośrednia belką (indirect):** nie ma docisku od dołu, więc α₅ = 1, nie wolno redukować V_Ed w odległości d, a całą reakcję trzeba podwiesić (2.7).

### 2.3. Siła blisko podpory, a_v < 2d

Dwie drogi, norma dopuszcza obie (6.2.2(7)) `[sprawdzone]`:

**A. Reguła β**, już w kodzie: β = a_v/2d, V_Ed,red ≤ A_sw·f_ywd ze środkowych 0,75·a_v (6.19), pełna V ≤ 0,5·b_w·d·ν·f_cd (6.5).

**B. Kratownica.** Potrzebna do trzech rzeczy, których reguła A nie daje: siły w prętach nad podporą, naprężeń w węzłach i rysunku.

```
a = odległość osi siły od osi reakcji
y = d − √(d² − 2·V·a/(b·σ_CCC));   z = d − y/2          strefa ściskana pod siłą
θ = atan(z/a);   C = V/sin θ;   F_t,podpora = V·a/z       cięgno pełne aż do podpory
F_w = V·(2·a/z − 1)/3,  0 ≤ F_w ≤ V                       część siły idąca przez strzemiona, 0,5 ≤ a/z ≤ 2
```

Wzór na F_w pochodzi z przykładu ECP 6.10, który wyprowadza go z dwóch skrajnych układów `[sprawdzone]`. Przykład dla 300 × 600, C30, d = 550, płytki 200 mm, V = 300 kN, cot θ = 2 `[policzone]`:

| a/d | θ | F_t nad podporą | F_t wg V·a_l/z | F_w | β·V | V, przy której miażdży się węzeł |
|---:|---:|---:|---:|---:|---:|---:|
| 0,5 | 63° | 154 | 300 | 3 | 75 | 944 kN |
| 1,0 | 44° | 316 | 300 | 111 | 95 | 658 kN |
| 1,5 | 32° | 488 | 300 | 226 | 170 | 453 kN |
| 2,0 | 24° | 673 | 300 | 300 | 245 | 333 kN |

Wnioski dla kodu:

- **Gdy użyto β, wymagaj zakotwienia dla max(V·a_l/z; V·a/z).** Inaczej licz bez β. To jedyny punkt tego raportu, który poprawia dzisiejszy wynik.
- F_w > β·V powyżej a/d ≈ 0,9. Pokaż regułę A jako wynik, a B jako obraz i kontrolę węzłów. Nie mieszaj V z A z F_w z B.
- Wymaganie W14 z raportu 08 (siła niszcząca 2,1 do 2,6 razy większa od siły rysy przy a/d = 1,14) wynika z tego modelu: rysę daje V_Rd,c, koniec daje węzeł albo cięgno.
- W zbiorze badań są tylko dwie belki z a/d < 2 (SB-W073 i SB-W156). Przy wytrzymałościach średnich badanie/model = 0,95 i 0,88, w obu decyduje cięgno `[policzone]`. Bez współczynników bezpieczeństwa model nie ma zapasu.

**Pułapki.** a do kratownicy mierzy się między osiami, a_v do β między krawędziami. Powyżej a = 2z krzyżulec bezpośredni jest niedopuszczalnie płaski (θ < 27°), wstaw pośredni wieszak. Siła przyłożona od dołu nie korzysta z β.

### 2.4. Belka wysoka, L < 3h

**Ramię sił wewnętrznych** (DAfStb Heft 240) `[wyciąg]`, [skrypt M. Röslera](https://docplayer.org/21725838-Beuth-hochschule-fuer-technik-berlin.html):

| Schemat | h/L poniżej 1 | h/L od 1 |
|---|---|---|
| jedno przęsło | z = 0,3·h·(3 − h/L), od h/L = 0,5 | 0,6·L |
| przęsło skrajne i pierwsza podpora | z = 0,5·h·(1,9 − h/L), od h/L = 0,4 | 0,45·L |
| przęsło środkowe i dalsze podpory | z = 0,5·h·(1,8 − h/L), od h/L = 0,3 | 0,4·L |

Wzory są ciągłe w h/L = 1. ECP 6.8 przyjmuje 0,67·h dla L/h = 1,8, wzór daje 0,73·h. Między L/h = 2 i 3 weź min(z; 0,9·d), żeby przejście do zwykłej belki było ciągłe `[wyprowadzone]`.

```
F_t = M_Ed/z       A_s = F_t/f_yd, cała ilość doprowadzona do podpór i zakotwiona (9.7(3))
pręty na wysokości u ≈ 0,12·min(h; L) od dołu
krzyżulec: wypadkowa połowy obciążenia w L/4, tan θ = z/(L/4 − przesunięcie osi reakcji)
węzeł podporowy: σ₁, σ₂ ≤ 0,85·ν'·f_cd, u jak wyżej
obciążenie dolne: A_sw/s = q_dół/f_yd na całej wysokości, dodatkowo do siatki
siatka na każdej powierzchni i w każdym kierunku: max(0,001·A_c; 150 mm²/m), rozstaw ≤ min(2b; 300)   9.7(1), (2)
```

Sprawdzone na ECP 6.8 i Structville. W tym drugim źródło pomyliło szerokość krzyżulca: 532,8 mm zamiast 460,8, więc naprężenie to 9,58, a nie 8,29 MPa.

**Pułapki.** Momenty i reakcje belki ciągłej wysokiej zmieniają się mocno od osiadania i od ścinania, a rozkład z belki Bernoulliego jest tylko przybliżeniem. Nie skracaj prętów w przęśle. Wykresu σ i ε z płaskiego przekroju nie pokazuj: jest fałszywy.

### 2.5. Podcięty koniec (dapped end, half joint), 10.9.4.6

Dane: h_k wysokość zęba, R, H (gdy nieznane, H = 0,2·R, tak robi [Chodor](https://chodor-projekt.net/encyclopedia/krotki-wspornik-zelbetowy) `[sprawdzone]`), a_c od reakcji do osi wieszaka, z_k ramię w zębie, l₂ od wieszaka do końca cięgna poziomego.

**Układ prostokątny** (rys. 10.4 lewy) `[wyprowadzone]`, zgodne z ECP 6.11:

```
α = atan(z_k/a_c);   β = atan(z_k/l₂)
C₁ = R/sin α                        krzyżulec w zębie
T₂ = R·cot α + H                    pętle poziome w zębie, zakotwione l_bd za wieszakiem
C₂ = T₂/(sin β + cos β)             C₃ = C₂·sin β/sin 45°
T₁ = R + C₂·sin β                   WIESZAK, większy od R
```

**Układ ukośny** (rys. 10.4 prawy): T₁' = R/sin α, przy 45° to 1,41·R. Cięgno dolne T₂' = 2·R·cot α.

**Oba naraz:** podziel R w stosunku nośności, domyślnie po połowie. ECP radzi, żeby układ prostokątny niósł co najmniej połowę, bo sam ukośny zostawia dolne naroże bez zbrojenia. Potwierdzają to badania: bez ukośnych nośność spadła z 402 do 245 kN, bez pętli do 296 kN (Desnerck, tabl. 5) `[sprawdzone]`.

Sprawdź po kolei: docisk i węzeł CCT, C₁ ≤ 0,6·ν'·f_cd na szerokości krzyżulca, T₂, T₁ (strzemiona skupione tuż za uskokiem), zakotwienie pętli z obu stron, zakotwienie dolnych prętów belki przed wieszakiem siłą R·cot θ.

**Pułapki.** Zgięcie pręta ukośnego sprawdź na (8.1). Rysa wychodzi z naroża wklęsłego wcześnie: najmniejsza siła opisana przy rysach na rys. 14 Desnercka to 125 kN z 402 kN, więc w SGU ogranicz naprężenie w wieszaku. „Nowy model” Chodora ze ściskanym górnym odcinkiem pręta nie ma badań, sam autor pisze, że wymaga potwierdzenia. Nie wdrażać.

### 2.6. Otwór w środniku

Podział `[wniosek]`: **mały**, gdy wysokość d_o ≤ h/3, długość ≤ h/3 i cały leży poza strefą ściskaną. Wtedy działa kratownica belki. **Duży** w pozostałych przypadkach, belka staje się ramą z dwoma pasami. Podstawą jest wniosek z [Materials 2020](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7766011/): średnica najwyżej d/3, odległość między otworami co najmniej 3 średnice, otwór poza strefą przy podporze `[sprawdzone]`.

**Mały otwór** (idea Mansura 1998, zapis na wzory EN) `[wyprowadzone]`:

```
V_Rd,s   = f_ywd·(A_sw/s)·(z − d_o)·1,0 + A_d·f_yd·sin α_d      strzemiona w obu pasach, pręty ukośne przy otworze; cot θ = 1
V_Rd,max = V_Rd,max(belki)·(z − d_o)/z
bez strzemion: V_Rd,c z d zastąpionym przez d − d_o
```

Artykuł zastosował wzór Mansura bez odjęcia otworu w składniku strzemion. Wyszło 187 kN wobec 151,9 i 179,8 kN z badań. Pełny wzór daje 122,7 kN, czyli bezpiecznie `[policzone]`. Odejmuj otwór w obu składnikach.

**Duży otwór**, długość l_o, pasy górny i dolny `[wyprowadzone]` (założenie przegubu w połowie długości pasa to metoda Tana i Mansura `[wyciąg]`):

```
N = ± M_m/z_p                    M_m = moment w środku otworu, z_p = odległość środków pasów
V_g = V·I_g/(I_g + I_d),  V_d = V − V_g        I pasa rozciąganego po zarysowaniu
M_g = V_g·l_o/2,  M_d = V_d·l_o/2             znak zmienia się wzdłuż pasa
pas ściskany: M_Rd(N) i ścinanie z N > 0;  pas rozciągany: M_Rd(N) z N < 0, V_Rd,c obniżone przez rozciąganie
wieszaki po obu stronach otworu: A_s ≥ V_Ed/f_ywd z każdej strony (ostrożnie), zamknięte, w odległości ≤ 50 mm
pręty ukośne lub podłużne w narożach: przedłużone l_bd poza otwór
```

Ponieważ podział V jest niepewny, licz trzy warianty i bierz gorszy: z I niezarysowanego, z pasem rozciąganym zarysowanym i z całą V w pasie ściskanym. Ugięcie: dodaj V_g·l_o³/(12·E·I_g) na otwór.

**Luka:** nie znalazłem otwartego przykładu liczbowego dla dużego otworu. Przed włączeniem sprawdź model testem równowagi (suma V, moment w czterech narożach) i porównaniem z ramą w PyNite.

### 2.7. Podwieszenie: dolna półka i belka na belce

`[sprawdzone]` 6.2.1(9): obciążenie przyłożone blisko dołu trzeba podnieść strzemionami do góry, **dodatkowo** do strzemion na ścinanie. 9.2.5: przy belce opartej na belce strzemiona przenoszą całą wzajemną reakcję.

```
obciążenie ciągłe:  (A_sw/s)_pion = q_d/f_ywd            suma: A_sw/s = V/(z·f_ywd·cot θ) + q_d/f_ywd
siła skupiona F:    A_w = F/f_ywd na długości b_w,zas = min(W + 2·d_f; rozstaw sił; 2·c)
półka jako wspornik: F_t = F·a_f/z_f + H;  strzemiona półki na długości min(W + 5·a_f; 2·c)
belka na belce (rys. 9.7): w belce podpierającej (h₁) do h₁/3 od lica i h₁/2 od osi drugiej belki,
                w belce podpieranej (h₂) do h₂/3 od lica i h₂/2 od osi pierwszej
```

W długość podkładki, d_f od wierzchu półki do osi dolnego ramienia strzemienia, c od siły do końca półki, a_f od siły do strzemion środnika. Zasięgi W + 2·d_f i W + 5·a_f są z AASHTO ([FHWA](https://www.fhwa.dot.gov/bridge/concrete/nhi17071.pdf), przykład 3), EN ich nie podaje. Przy skręcaniu (obciążona jedna półka) dolicz ramię od T.

### 2.8. Wspornik krótki przy belce, J.3

`[sprawdzone]` a_c < z₀, 1,0 ≤ tan θ ≤ 2,5. Kratownica z przykładu Chodora i ECP 6.9:

```
x₁ = F/(b·σ_CCC);   e = a_H·H/F;   a = a_c + x₁/2 + e
y = d − √(d² − 2·F·a/(b·σ_CCC));   z = d − y/2
F_t = F·a/z + H·(1 + a_H/z)             zbrojenie główne A_s,main = F_t/f_yd
a_c ≤ 0,5·h_c:  poziome zamknięte strzemiona A_s,lnk ≥ 0,5·A_s,main   (NA.2.9; zalecane 0,25)
                siła w nich wg MC90: F_wd = F_c·(2z/a − 1)/(3 + F/F_c)
a_c > 0,5·h_c i F > V_Rd,c:  pionowe A_s,lnk ≥ 0,5·F/f_yd;   F_w = F·(2a/z − 1)/3
```

Zbrojenie główne kotwi się od wewnętrznej krawędzi płytki (J.3(4)), miejsca prawie nigdy nie wystarcza na pręt prosty. Program ma więc od razu proponować pętlę poziomą albo pręt przyspojony (5.3). Płytka nie może sięgać łuku pręta.

### 2.9. Skok wysokości `[wyprowadzone]`

Dół belki zmienia poziom o e. Pręty z płytszej części przechodzą prosto w głąb wyższej na l_bd, liczone od miejsca, gdzie przejął je krzyżulec. Siłę F_s przekazują krzyżulce pod kątem θ na dolne pręty wyższej części. Pionowe zbrojenie w uskoku:

```
F_pion = F_s·tan θ,  30° ≤ θ ≤ 45°, rozłożone na długości e·cot θ;   bezpiecznie F_pion = F_s
```

Przykład ECP 6.13 daje to samo przy 45°: T₂ = T₃. Nigdy nie zginaj pręta rozciąganego w narożu wklęsłym: wyrywa otulinę. Dla skosu (haunch) do 1:10 wystarczy teoria belki z V_ccd i V_td (6.2.1(1)). Ściskany pas ze skokiem u góry nie wymaga wieszaka, tylko krzyżulca 1:2 i 0,25·F_c na rozrywanie.

## 3. Podpory: docisk, podkładki, moment w licu

### 3.1. Docisk, 6.7 `[sprawdzone]`

```
F_Rdu = A_c0·f_cd·√(A_c1/A_c0) ≤ 3,0·f_cd·A_c0        (6.63)
A_c1 podobne kształtem do A_c0, ta sama oś, b₂ ≤ 3b₁, d₂ ≤ 3d₁, h ≥ b₂ − b₁ i h ≥ d₂ − d₁
```

Algorytm: k = min(3; b_betonu/b₁; d_betonu/d₁), gdzie wymiar betonu to dwukrotność odległości osi podkładki od najbliższej krawędzi. Wtedy √(A_c1/A_c0) = k. Płytka 200 × 300 na belce o szerokości 300 mm daje k = 1 i F_Rdu = 1286 kN dla C30 `[policzone]`. ECP 6.14 bierze b₂ = 750 mm w słupie o boku 500 mm, czyli poza beton: nie powtarzać.

Rozrywanie pod dociskiem: T z (6.58) lub (6.59), strzemiona lub siatka na długości b (6.7(4)). Przy nierównym nacisku albo dużej sile poprzecznej zmniejsz F_Rdu (6.7(3)). Decyduje zwykle węzeł z 2.2, a nie (6.63), więc pokaż mniejszą z dwóch.

### 3.2. Długość podparcia elementu prefabrykowanego, 10.9.5 `[sprawdzone]`

```
a = a₁ + a₂ + a₃ + √(Δa₂² + Δa₃²)                         (10.6)
a₁ = F_Ed/(b₁·f_Rd), nie mniej niż tabl. 10.2;  b₁ ≤ 600 mm bez podkładki wyrównującej
f_Rd = 0,4·f_cd na sucho;  f_bed ≤ 0,85·f_cd na zaprawie lub podkładce
Δa₃ = l_n/2500;  Δa₂: stal i prefabrykat 10 ≤ l/1200 ≤ 30, mur i beton na miejscu 15 ≤ l/1200 + 5 ≤ 40
element bez połączenia z sąsiednimi: a + 20 mm (10.9.5.3)
```

| σ_Ed/f_cd | ≤ 0,15 | 0,15 do 0,4 | > 0,4 |
|---|---:|---:|---:|
| min a₁, belki (podpora skupiona) | 90 | 110 | 140 |
| a₂, stal | 5 | 10 | 15 |
| a₂, żelbet od C30/37 | 10 | 15 | 25 |
| a₂, beton słabszy lub niezbrojony | 20 | 25 | 35 |
| a₂, mur | 20 | 25 | potrzebna poduszka |

a₃ dla belek: pręty ciągłe 0; pręty proste i pętle poziome 15, lecz nie mniej niż otulina czołowa; pętle pionowe: otulina czołowa + promień gięcia.

### 3.3. Podkładki elastomerowe

**Zwykła, niezbrojona:** rozpycha beton. Zbrojenie poprzeczne przy powierzchni A_s = 0,25·(t/h)·F_Ed/f_yd (10.5), t grubość, h wymiar podkładki w kierunku prętów `[sprawdzone]`. Nośność samej podkładki bierz z karty producenta.

**Zbrojona blachami**, EN 1337-3, wzory z [przewodnika Sétra](https://piles.cerema.fr/IMG/pdf/setra_appareils_appui_elastomere_frette_guide_technique_juillet_2007_cle591722.pdf) `[sprawdzone]`, samej normy nie otwierałem:

```
S = a'b'/[2·t_i·(a' + b')]       A_r = a'b'·(1 − v_x/a')        G = 0,9 MPa
ε_c = 1,5·F_z/(G·A_r·S)          ε_q = v_x/T_q ≤ 1,0            ε_α = a'²·α·t_i/(2·Σt_i³)
ε_c + ε_q + ε_α ≤ 7              F_z/A_r ≤ 2·a'·G·S/(3·T_e)     (stateczność)
```

W belce budynku ważniejszy jest skutek dla statyki: podkładka przesuwa reakcję, dopuszcza obrót i wyklucza zaokrąglenie momentu na szerokości ściany (t = szerokość łożyska, uwaga do 5.3.2.2(4)).

### 3.4. Moment nad podporą, 5.3.2.2 `[sprawdzone]`

| Podpora | Moment do wymiarowania | Punkt |
|---|---|---|
| swobodna (ściana, łożysko) | \|M_oś\| − F_Ed,sup·t/8 | (4), (5.9) |
| monolityczna (słup, podciąg) | moment w licu: \|M_oś\| − \|V\|·t/2 + q·t²/8 | (3) |
| monolityczna, dolna granica | ≥ 0,65 momentu pełnego utwierdzenia | uwaga do (3) |

Sprawdzone na PED: −149 + 123,2·0,175 − 32,6·0,175²/2 = −128 kNm. Rozpiętość efektywna: l_eff = l_n + a₁ + a₂, a_i = min(h/2; t/2) (5.8). Program ma podpory w osiach, więc wystarczy ostrzeżenie, gdy oś leży dalej niż min(h/2; t/2) od lica.

**Pułapki.** Nie łącz obu redukcji. Redukcja dotyczy tylko momentu ujemnego. Sił do słupa ani reakcji nie zmniejszaj. Przy t = 0 wynik ma być identyczny jak dziś.

## 4. Pręty odgięte i strzemiona ukośne

### 4.1. Wzory

Rozłożone równomiernie, kąt α (6.13), (6.14) `[sprawdzone]`, zob. raport 01, 5.4. **Pojedynczy pakiet** `[wyprowadzone]`: rysa o rzucie z·cot θ przecina odcinek ukośny o rzucie z·cot α najwyżej raz.

```
V_Rd,odg = A_sb·f_ywd·sin α            gdy przekrój leży w zasięgu pakietu
zasięg = z·(cot θ + cot α), wyśrodkowany na środku odcinka ukośnego
kilka pakietów: sumuj te, których zasięg obejmuje przekrój. Przy stałym rozstawie s_b średnio daje to dokładnie (6.13)
V_Rd = min(V_Rd,strz + V_Rd,odg ; V_Rd,max),   V_Rd,odg ≤ V_Rd,strz        (β₃ = 0,5, 9.2.2(4))
V_Rd,max: z (6.9), czyli dla strzemion pionowych, bezpiecznie przy zbrojeniu mieszanym
odległość pakietów ≤ 0,6·d·(1 + cot α) (9.7N),  45° ≤ α ≤ 90°
```

Dwa pręty ø16 pod 45°, z = 495, f_ywd = 435 `[policzone]`: jedno przecięcie 124 kN, a zapis s = z daje 247 kN przy cot θ = 1 i 371 kN przy cot θ = 2. Normy IS 456 i PN liczyły tak jak tu, sprawdzone na czterech przykładach.

Zakotwienie za punktem zgięcia: 1,3·l_bd w strefie rozciąganej, 0,7·l_bd w ściskanej (9.2.1.3(4)). Trzpień dla pręta wykorzystanego w 100%, C30, γ_C = 1,4, z (8.1): 23,9ø przy rozstawie 2ø, 18,6ø przy 3ø, 15,9ø przy 4ø, 14,3ø przy 5ø `[policzone]`. Zwykłe 7ø z tablicy 8.1N nie wystarcza.

**Skutek dla zginania.** Pręt odgięty przestaje być dolnym w miejscu zgięcia, a za górnym zgięciem staje się górnym. W przekroju ukośnym nie liczy się do M_Rd.

### 4.2. Belki istniejące

- Do lat sześćdziesiątych pręty odgięte były podstawowym zbrojeniem na ścinanie, potem przewagę zyskały strzemiona ([Douma, TU Delft](https://phoogenboom.nl/MSc_projects/reportDouma.pdf)) `[sprawdzone]`. Ta praca wskazuje, że decyduje beton przy łuku, nie stal, i dopuszcza zwykłą kratownicę dla τ_Ed ≤ 0,1·f_ck, a górną granicę szacuje na 0,3·f_ck.
- Badania 12 belek z prętami odgiętymi, także gładkimi: nawet rzadko rozstawione dają nośność większą niż brak zbrojenia na ścinanie ([Engineering Structures 2023](https://www.sciencedirect.com/science/article/pii/S0141029623002079)) `[wyciąg]`.
- EN nie pozwala liczyć samych prętów odgiętych bez strzemion. Dla istniejącej belki pokaż dwie liczby: „wg dzisiejszej normy” (V_Rd,odg ograniczone przez strzemiona albo V_Rd,c) i „szacunek z prętami odgiętymi” z ostrzeżeniem.

**Jak rozpoznać** `[z pamięci]`: skan boku belki w L/7 do L/4 od podpory pokazuje pręt biegnący ukośnie, zwykle pod 45°, w wysokich belkach 60°, w płytach 30°. W przęśle jest więcej prętów dolnych niż nad podporą, a nad podporą pojawiają się górne o tej samej średnicy. Strzemiona są cienkie (ø6) i rzadkie. Pręty gładkie kończą się hakiem półkolistym. Potwierdzenie: jedna odkrywka przy zgięciu, średnica suwmiarką, próbka stali.

**Jak wprowadzić:** przycisk „odegnij” na istniejącej grupie prętów. Użytkownik podaje liczbę prętów, miejsce górnego zgięcia od lica podpory i kąt. Program sam rysuje resztę: pręt dolny, ukos, pręt górny.

### 4.3. Pręty gładkie

```
f_bd = η₁·0,36·√f_ck/γ_C      ENV 1992-1-1, 5.2.2.2, już w kodzie
```

| f_ck | gładki, MPa | żebrowany (8.2), MPa | l_b,rqd gładki, St0S, w ø |
|---:|---:|---:|---:|
| 12 | 0,89 | 1,77 | 54 |
| 16 | 1,03 | 2,14 | 47 |
| 20 | 1,15 | 2,49 | 42 |
| 25 | 1,29 | 2,89 | 37 |

Bez haka gładki pręt trzyma mniej więcej połowę tego, co żebrowany `[policzone]`. Hak: α₁ = 0,7. W badaniach starych belek haki przenosiły średnio 84% siły z normy szwedzkiej i 64% z ACI ([Chalmers](https://odr.chalmers.se/items/31caa402-23ac-4418-9963-1fbdc4d0c3e1/full)) `[sprawdzone]`, więc przy gładkich prętach nie dodawaj do haka korzyści z α₂, α₃ i α₅. Po uplastycznieniu przyczepność prawie znika, dlatego redystrybucja i analiza plastyczna są przy prętach gładkich wyłączone.

## 5. Zakotwienia i zakłady do końca

### 5.1. Kształt końca pręta, 8.4 i 8.5 `[sprawdzone]`

Wzory podstawowe: raport 01, rozdz. 7. Tu to, czego kod jeszcze nie ma.

| Koniec | α₁ | α₂ | Warunek geometrii |
|---|---|---|---|
| prosty | 1,0 | 1 − 0,15(c_d − ø)/ø | c_d = min(a/2; c₁; c) |
| zagięcie 90 do 150°, hak od 150° (rys. 8.1) | 0,7 gdy c_d > 3ø, inaczej 1,0 | 1 − 0,15(c_d − 3ø)/ø | c_d = min(a/2; c₁); odcinek prosty za łukiem ≥ 5ø |
| pętla | 0,7 gdy c_d > 3ø, inaczej 1,0 | jak wyżej | c_d = c |
| przyspojony pręt poprzeczny ≥ 0,6ø | 1,0 | jak prosty | α₄ = 0,7, pręt ≥ 5ø od końca |

α₂ zawsze w granicach 0,7 do 1,0, α₂·α₃·α₅ ≥ 0,7. Haki nie działają na ściskanie (8.4.1(3)). l_bd mierzy się po osi pręta, uproszczenie l_b,eq = α₁·l_b,rqd mierzy się w rzucie, od lica do zewnętrznej krawędzi zagięcia.

**Podpora skrajna, przykład** `[policzone]`: V = 150 kN, cot θ = 2, 2ø20, C30. F = 150 kN, σ_sd = 239 MPa. Pręt prosty 371 mm, z hakiem 260 mm, z hakiem i dociskiem p = 5 MPa 208 mm.

**α₃:** λ = (ΣA_st − ΣA_st,min)/A_s, K = 0,1 dla pręta w narożu strzemienia, 0,05 i 0 dla pozostałych. **α₅** = 1 − 0,04·p tylko na podporze bezpośredniej, p = R/(a₁·b) na długości l_bd.

### 5.2. Średnica gięcia, 8.3 `[sprawdzone]`

Minimum: 4ø dla ø ≤ 16, 7ø dla ø > 16. Dodatkowo z betonu:

```
ø_m ≥ F_bt·(1/a_b + 1/(2ø))/f_cd            (8.1), f_cd nie większe niż dla C55/67
a_b = połowa rozstawu osi prętów prostopadle do płaszczyzny gięcia, przy powierzchni c + ø/2
```

Sprawdzenia (8.1) nie trzeba, gdy pręt za łukiem potrzebuje najwyżej 5ø **albo** nie leży przy powierzchni i ma w łuku pręt ≥ ø, a przy tym ø_m ≥ z tablicy 8.1N. F_bt to siła na początku łuku: odejmij to, co zakotwił odcinek prosty. Dlatego hak na podporze zwykle przechodzi, a wieszak w podcięciu nie.

### 5.3. Pręty spajane poprzecznie, 8.6 `[sprawdzone]`

```
F_btd = l_td·ø_t·σ_td ≤ F_wd ≈ 0,5·A_s·f_yd      (8.8N), ø_t = 14 do 32
l_td = 1,16·ø_t·√(f_yd/σ_td) ≤ l_t
σ_td = (f_ctd + σ_cm)/y ≤ 3·f_cd;   y = 0,015 + 0,14·e^(−0,18x);   x = 2c/ø_t + 1
dwa pręty po przeciwnych stronach: ×2;   dwa po tej samej stronie, odstęp ≥ 3ø: ×1,41
σ_sd zmniejsza się o F_btd/A_s
```

W przykładzie Chodora l_td = 125,6 mm jest błędem rachunkowym, poprawnie 48,3 mm. Nośność czterech prętów spada z 302 do 263 kN.

### 5.4. Zakłady, 8.7 `[sprawdzone]`

l₀ dla C30, B500, 100% łączonych, pręt w pełni wykorzystany `[policzone]`:

| ø | dół (warunki dobre) | góra (warunki złe) |
|---:|---:|---:|
| 12 | 609 | 870 |
| 16 | 812 | 1159 |
| 20 | 1014 | 1449 |
| 25 | 1268 | 1812 |

Reguły do programu:

1. Zakład poza największym momentem i poza przegubem plastycznym (8.7.2(2)). Dół łącz przy podporze lub w ćwiartce przęsła, górę w środku przęsła.
2. ρ₁ = udział zakładów, których środek leży bliżej niż 0,65·l₀. Zakłady przesunięte o 1,3·l₀ to dwie osobne grupy.
3. 100% wolno łączyć tylko, gdy pręty leżą w jednej warstwie, w kilku warstwach 50% (8.7.2(4)). Pręty ściskane i rozdzielcze zawsze 100%.
4. Odstęp łączonych prętów > 4ø lub 50 mm: l₀ zwiększ o ten odstęp. Między sąsiednimi zakładami ≥ 2ø i ≥ 20 mm.
5. Zbrojenie poprzeczne: ø ≥ 20 i udział ≥ 25%: ΣA_st ≥ A_s jednego pręta, po połowie w skrajnych l₀/3, rozstaw ≤ 150 mm. Udział > 50% i odstęp zakładów a ≤ 10ø: strzemiona lub pętle zakotwione w środku przekroju (8.7.4.1).
6. Ściskanie: dodatkowy pręt poprzeczny do 4ø za każdym końcem zakładu.
7. Na długości zakładu A_s,max = 0,04·A_c nie obowiązuje, ale odstępy z 8.2 tak.
8. ø > 32: nie łączyć na zakład, chyba że wymiar przekroju ≥ 1 m albo σ ≤ 80% (8.8(4)).

### 5.5. Wiązki, 8.9 `[sprawdzone]`

ø_n = ø·√n_b ≤ 55 mm (8.14), n_b ≤ 3, w zakładzie i przy ściskaniu ≤ 4, stosunek średnic ≤ 1,7. Do otuliny, odstępów, l_bd i l₀ podstaw ø_n. Dwa pręty stykające się **jeden nad drugim** w dobrych warunkach nie są wiązką (8.9.1(4)). Wiązka 3 prętów albo ø_n ≥ 32: zakłady pojedynczych prętów przesunięte o ≥ 1,3·l₀ z czwartym prętem.

### 5.6. Długość handlowa

12 m, bywa 9 m, pręty z kręgów (ø < 12) bez ograniczenia (PED, 3.6) `[sprawdzone]`. Algorytm: gdy grupa jest dłuższa niż 12 m, znajdź najmniej wytężone miejsce wśród tych, które dzielą ją na odcinki ≤ 12 m, wstaw zakład długości l₀ z rzeczywistym σ_sd, połowę prętów przesuń o 1,3·l₀. Nowa grupa danych nie powstaje: zakład to wynik, a nie wejście.

## 6. Belki ciągłe: redystrybucja, analiza plastyczna, obrót

### 6.1. Redystrybucja, 5.5 `[sprawdzone]`

Warunki: głównie zginanie, stosunek sąsiednich przęseł 0,5 do 2, SGN. Wartości w PL zalecane:

```
f_ck ≤ 50:  δ ≥ 0,44 + 1,25·x_u/d                       (0,6 + 0,0014/ε_cu2 = 1)
f_ck > 50:  δ ≥ 0,54 + 1,25·(0,6 + 0,0014/ε_cu2)·x_u/d
δ ≥ 0,7 stal B i C;   δ ≥ 0,8 stal A
```

| x_u/d | 0,10 | 0,20 | 0,25 | 0,30 | 0,40 |
|---|---:|---:|---:|---:|---:|
| δ_min, C30, stal B/C | 0,70 | 0,70 | 0,75 | 0,82 | 0,94 |
| δ_min, C60, stal B/C | 0,70 | 0,81 | 0,88 | 0,95 | bez redystrybucji |

Algorytm:

1. Obwiednia sprężysta. Dla każdej podpory pośredniej M_max.
2. Użytkownik podaje jedną liczbę: „zmniejsz momenty nad podporami o p%”, 0 do 30. δ = 1 − p/100.
3. Dla **każdego** przypadku obciążenia osobno: M'_podp = −min(\|M_podp\|; δ·\|M_max\|). Różnicę dodaj jako wykres liniowy między podporami, z niej popraw V i reakcje. Równowaga jest wtedy spełniona z konstrukcji.
4. Obwiednia z poprawionych przypadków. Policz x_u przekroju nad podporą, sprawdź δ_min. Gdy nie przechodzi, podaj największe dozwolone p.
5. Do słupa podaj większą z wartości przed i po (5.3.2.2(3)). SGU, zmęczenie i ugięcia zawsze ze sprężystej.

**Pułapki.** Redystrybucję licz na momencie w osi, zaokrąglenie (5.9) dopiero potem. Podpis „δ = 0,7” znaczy zmniejszenie o 30%, a nie do 30%. Zwiększenie momentu nad podporą (δ > 1) też jest redystrybucją i wymaga zapasu w przęśle.

### 6.2. Analiza plastyczna, 5.6.2

Bez sprawdzania obrotu, gdy `[sprawdzone]`: x_u/d ≤ 0,25 (≤ C50) lub 0,15 (≥ C55), stal B lub C, stosunek momentów podpora/przęsło 0,5 do 2. Obciążenie graniczne przęsła z q na całej długości, m₁ i m₂ nośności nad podporami, m nośność przęsła `[wyprowadzone]`:

```
q_u = 2·(√(m + m₁) + √(m + m₂))²/L²
utwierdzona z dwóch stron, m₁ = m₂ = m:  q_u = 16·m/L²
```

Ogólnie: mnożnik λ z programu liniowego: maksymalizuj λ przy równowadze i −M_Rd,góra(x) ≤ M(x) ≤ M_Rd,dół(x). Dla belki wystarczy przegląd mechanizmów przęsłowych, bo każde przęsło załamuje się osobno. Projekt ma już `nieliniowa/proba.ts`: przy tych samych wytrzymałościach i stali bez wzmocnienia analiza plastyczna daje górne oszacowanie jej wyniku i jest dobrym testem.

### 6.3. Zdolność do obrotu, 5.6.3

θ_s ≤ k_λ·θ_pl,d, k_λ = √(λ/3), λ = M_Ed/(V_Ed·d) po redystrybucji. x_u/d ≤ 0,45 (≤ C50), 0,35 (≥ C55) `[sprawdzone]`. Rys. 5.6N odczytany z obrazu, dokładność ok. ±0,3 mrad, między punktami liniowo:

| Stal | Beton | x_u/d = 0 | szczyt | x_u/d = 0,45 |
|---|---|---:|---|---:|
| B | ≤ C50 | 7,1 | 13,7 przy 0,16 | 5,3 |
| B | C90 | 7,1 | 13,2 przy 0,09 | 2,9 |
| C | ≤ C50 | 17,0 | 32,9 przy 0,09 | 7,8 |
| C | C90 | 17,0 | 32,4 przy 0,045 | 4,2 |

C55 do C90 interpoluj. Stal A odpada. θ_s licz całkując krzywiznę (φ − φ_y) na długości 1,2·h przy średnich własnościach materiałów i obliczeniowym obciążeniu (5.6.3(1), (3)). Kod ma to jako `przeguby[].obrot`. Praca z Chalmers odczytała 31 mrad dla x_u/d = 0,124, moja tabela daje 30,5.

Dla B500SP (klasa C) dopuszczalny obrót jest przy x_u/d = 0,25 dwa razy większy niż dla B500B (21,7 wobec 11,1 mrad). To dobry argument dla użytkownika.

## 7. Równowaga, odrywanie, wspornik

- **EQU:** γ_G = 1,10 niekorzystnie, 0,90 korzystnie, γ_Q = 1,5 lub 0 (EN 1990 tabl. A1.2(A), raport 03) `[sprawdzone]`. Ciężar własny wolno i trzeba podzielić na część niekorzystną (wysięg) i korzystną (przęsło), tak robi przykład 2.12.3 z [CCIP-041](https://www.concretecentre.com/TCC/media/TCCMediaLibrary/Events/Online%20course/CCIP_Worked_Examples_EC2.pdf) `[sprawdzone]`.

```
belka z wysięgiem c, przęsło l, obciążenie równomierne g, q:
R_min = 0,9·g·l/2 − (1,1·g + 1,5·q)·c²/(2l) − 1,1·P·c/l
R_min < 0 → kotwa na siłę |R_min|, wymiarowana także z STR
```

- Algorytm: linia wpływu R_A(x). Każdy odcinek obciążenia stałego z ujemną rzędną dostaje 1,1, z dodatnią 0,9, zmienne tylko tam, gdzie rzędna jest ujemna. Kod dziś szuka R < 0 w układach STR (`unoszenie.ts`), gdzie γ_G,inf = 1,0 i jeden współczynnik na całą belkę. EQU jest ostrzejsze.
- Podpora z polem „kotwiona” daje sprawdzenie nośności kotwy zamiast ostrzeżenia. Bez niego po oderwaniu układ trzeba policzyć ponownie bez tej podpory: gdy zostaje mechanizm, wynik to utrata równowagi.
- **Wspornik wysunięty ze ściany:** moment wywracający ≤ 0,9·(ciężar ściany i stropu na ramieniu). Użytkownik podaje obciążenie przytrzymujące, program sam go nie zgaduje.
- **Stateczność boczna smukłej belki**, 5.9(3) `[sprawdzone]`: pominąć wolno, gdy l₀t/b ≤ 50/(h/b)^(1/3) i h/b ≤ 2,5 (montaż: 70 i 3,5). l₀t to odległość podpór skrętnych, b szerokość pasa ściskanego. Dla wspornika pas ściskany jest na dole, a swobodny koniec bez stężenia przyjmij l₀t = 2·wysięg `[wniosek]`.

## 8. Rysy ukośne, zbrojenie boków, wysokie belki

### 8.1. Rysy w strefie ścinania

EN: rysy od ścinania uznaje się za ograniczone, gdy spełnione są 9.2.2 i 9.2.3 (7.3.3(5)). Wzór (7.15) dotyczy siatki ortogonalnej i kierunku naprężeń głównych odchylonego o ponad 15° `[sprawdzone]`. Do liczby na ekranie nadaje się PN-B-03264:2002 `[sprawdzone]` przez [Jensen, Lapko 2009](https://journals.vilniustech.lt/index.php/JCEM/article/download/6454/5593) i trzy wydruki:

```
w_k = 4·τ²·λ/(ρ_w·E_s·f_ck)
τ = V_k/(b_w·d);   ρ_w = A_sw/(s·b_w);   λ = 1/(3·ρ_w/(η·ø_w)),  η = 1,0 gładkie, 0,7 żebrowane
ważne po zarysowaniu ukośnym (V_k > V_R,c), strzemiona pionowe
```

Przykład 300 × 500, C30, ø8 co 200 `[policzone]`: V_k = 60, 90, 120, 150 kN daje 0,09; 0,19; 0,34; 0,54 mm. Szerokość rośnie z kwadratem siły. Opis na ekranie: „szacunek wg wycofanej PN-B-03264, Eurokod nie wymaga”. Zapis w = ε₁·s_θ z raportu 02 zostaw jako kontrolę rzędu wielkości.

Skąd biorą się szerokie rysy ukośne w użytkowaniu: cot θ = 2 w SGN przy małych strzemionach. Sétra zaleca, by w SGN nie odchodzić daleko od 45°. Praktyczna wskazówka: gdy w_k > 0,3 mm, zaproponuj cot θ ≤ 1,5 albo gęstsze strzemiona.

### 8.2. Zbrojenie przypowierzchniowe

| Kiedy | Ile | Gdzie | Punkt |
|---|---|---|---|
| h ≥ 1000 mm | A_s = k_c·0,5·f_ct,eff·A_ct/f_yk, k_c = 0,4 przy zginaniu | boki, od zbrojenia głównego do osi obojętnej, **wewnątrz** strzemion | 7.3.3(3) |
| ø > 32 lub ø_n > 32 | 0,01·A_ct,ext w obu kierunkach | siatka **na zewnątrz** strzemion, rozstaw ≤ 150, wysokość (d − x) ≤ 600 | J.1(1), (2) |
| otulina > 70 mm | 0,005·A_ct,ext w obu kierunkach | jak wyżej | J.1(3) |

`[sprawdzone]`. Rozstaw prętów bocznych z tablicy 7.3N dla czystego rozciągania i połowy naprężenia zbrojenia głównego. Belka 300 × 1200 z x = 250: 331 mm², czyli np. 4ø12 na obu bokach `[policzone]`. Pręty boczne wolno wliczyć do zginania z ich rzeczywistym odkształceniem (J.1(5)). Siatka na zewnątrz strzemion potrzebuje własnej otuliny z 4.4.1.2.

**Grube otuliny.** s_r,max = 3,4·c + … rośnie z otuliną, więc duża otulina daje szerszą rysę na powierzchni, choć nie szerszą przy pręcie. Nie „naprawiaj” tego mniejszą otuliną. Gdy odstęp prętów przekracza 5·(c + ø/2), obowiązuje s_r,max = 1,3·(h − x) (7.14).

## 9. Zestawienie stali

### 9.1. Co jest potrzebne na budowie

Numer pręta, gatunek, średnica, kształt z wymiarami, długość pojedynczego pręta, liczba w elemencie, liczba elementów, długość łączna wg średnic, masa wg średnic, suma. Do tego średnica gięcia, sposób ułożenia, położenie zakładów i liczba prętów handlowych z odpadem. PN-EN ISO 3766 wymaga na rysunku lub w wykazie kształtu, długości odcinków i ewentualnie kątów (6.1, [próbka normy](https://cdn.standards.iteh.ai/samples/34171/3a43c9a895634c6081447d5a36b0b5e5/ISO-3766-2003.pdf)) `[sprawdzone]`. Tablicy 5 z kształtami nie otwierałem.

### 9.2. Długość i masa `[wyprowadzone]`

Wymiary podaje się po zewnętrznej krawędzi, pręt ma stałą długość w osi. Potrącenie na jedno zagięcie o kąt β, r = ø_m/2:

```
Δ(β) = 2·(r + ø)·tan(β/2) − β·(r + ø/2)          β w radianach, β ≤ 90°
90°: Δ = 0,43·r + 1,21·ø        45°: Δ = 0,043·r + 0,44·ø
L = Σ wymiarów zewnętrznych − ΣΔ + haki
masa = 0,00617·ø² kg/m   (7850 kg/m³)
```

| ø | ø_m | Δ przy 45° | Δ przy 90° | BS 8666: r/2 + ø | kg/m |
|---:|---:|---:|---:|---:|---:|
| 8 | 32 | 4 | 17 | 16 | 0,395 |
| 12 | 48 | 6 | 25 | 24 | 0,888 |
| 16 | 64 | 8 | 33 | 32 | 1,578 |
| 20 | 140 | 12 | 54 | 55 | 2,466 |
| 25 | 175 | 15 | 68 | 69 | 3,853 |
| 32 | 224 | 19 | 87 | 88 | 6,313 |

Hak strzemienia: łuk 135° i odcinek prosty ≥ max(5ø; 50 mm), zagięcie 90° ≥ max(10ø; 70 mm) (rys. 8.5) `[sprawdzone]`. Pręt odgięty: przyrost długości h_odg·(1/sin α − cot α), czyli 0,41·h_odg przy 45° i 0,58·h_odg przy 60°.

### 9.3. Kształty belki

Oznaczenia dwucyfrowe `[z pamięci]`, wspólne z BS 8666, do sprawdzenia w tablicy 5 normy: 00 prosty, 11 z jednym zagięciem 90°, 21 w kształcie U, 15 i 26 z odgięciem, 44 i 46 odgięty dwustronnie, 51 strzemię zamknięte (BS), 13 i 33 z hakiem półkolistym. Na ekranie rysuj kształt i wymiary, a kod dodaj dopiero po sprawdzeniu w normie.

Algorytm: z rozmieszczenia (`prety`, `strzemiona`, zakłady, haki) utwórz pozycje, połącz identyczne (gatunek, ø, kształt, wymiary zaokrąglone do 5 mm), nadaj numery od najdłuższych podłużnych do strzemion. Liczba strzemion w strefie = ⌊długość/rozstaw⌋ + 1, wspólne strzemię na granicy stref licz raz. Rozkrój: pręty malejąco na odcinki 12 m (first fit decreasing), pokaż liczbę sztuk i odpad.

**Pułapki.** Masa z objętości modelu 3D i masa z wykazu różnią się o haki i zakłady: jedna funkcja `pozycje(model)` ma zasilać wykaz, bryłę i masę. Sumuj długości zaokrąglone, bo tak tnie zbrojarnia. Praktyka indyjska (stałe 2ø na 90°) daje inny wynik niż ISO.

## 10. Jak to narysować

Jeden wspólny opis `ModelST` zasila bryłę, schemat i ślad obliczeń. Model liczy w płaszczyźnie x-y, bryła dodaje szerokość b.

| Element | Rysunek w 3D | Dane |
|---|---|---|
| krzyżulec | graniastosłup w kolorze `--sciskanie`, półprzezroczysty, szerokość końców z węzłów (a₂), przy butelkowym grubszy w środku o połowę | oś, szerokości, siła |
| cięgno | podświetlone **prawdziwe pręty** w kolorze `--rozciaganie`, bez dodatkowej kreski | id grup prętów |
| cięgno bez prętów | linia przerywana w kolorze przekroczenia: „tu brakuje stali” | siła, brakujące A_s |
| węzeł | bryła o kształcie wieloboku z boków a₁, a₂, u, ciemniejsza | σ/σ_Rd |
| docisk | prostokąt na styku z podporą, strzałka reakcji | σ₁, wymiary |
| odcinek zakotwienia | pręt w dwóch odcieniach: potrzebne l_bd i reszta | l_bd, dostępne |
| pręt odgięty | rura po łamanej z łukami o promieniu ø_m/2 | punkty zgięcia |

Zasady:

- Beton na czas pokazywania kratownicy przygasa do ok. 20% krycia. Mapa ciepła i kratownica nigdy razem.
- Domyślnie widać jedną strefę, tę zaznaczoną. Wszystkie naraz to nieczytelny las.
- Grubość krzyżulca to jego rzeczywista szerokość, nie siła. Siłę podaje etykieta przy zaznaczeniu.
- Krzyżulec nie może wyjść poza beton. To test rysunku i obliczeń naraz: każdy narożnik wieloboku leży w obrysie.
- Rozłożone strzemiona rysuj jako wachlarz 3 do 5 krzyżulców, a nie jeden wieszak.
- Przy przeciąganiu siły model przelicza się w tej samej klatce. Progi a/z = 0,5 i 2 są ciągłe (F_w = 0 i F_w = V), więc nic nie skacze.
- Na schemacie 2D ta sama kratownica: ściskanie linią przerywaną, rozciąganie ciągłą, tak jak w normie (rys. 10.4) i w FHWA.

## 11. REKOMENDACJA

### 11.1. Kolejność wdrożenia

| Nr | Co | Dlaczego teraz | Zależy od |
|---:|---|---|---|
| 1 | Warunek zakotwienia przy β, hak i zagięcie jako wybór, α₃, α₅ | poprawia wynik po stronie niebezpiecznej, dotyczy każdej belki z siłą przy podporze | nic |
| 2 | Węzeł nad podporą, docisk, moment w licu i zaokrąglenie, EQU i kotwa | każda belka ma podpory, dane (szerokość) już są | 1 |
| 3 | Zestawienie stali, zakłady, 12 m, średnice gięcia | tego projektant potrzebuje na budowę, a student do rysunku | 1 |
| 4 | Podwieszenie: obciążenie dolne, belka na belce | proste wzory, częsty błąd w praktyce | pole `poziom` z raportu 09 |
| 5 | Kratownica przy sile blisko podpory z rysunkiem 3D | pierwsza widoczna kratownica, pokazuje zlecone „strut and tie” | 2 |
| 6 | Redystrybucja, potem analiza plastyczna i obrót | belki ciągłe, porównanie z próbą do zniszczenia | nic |
| 7 | Pręty odgięte i strzemiona ukośne, pręty gładkie | ocena istniejących belek | 1, 3 |
| 8 | Podcięty koniec | prefabrykacja, najtrudniejszy detal | 5 |
| 9 | Otwór mały, potem duży | częste w praktyce, duży wymaga M-N z raportu 11 | 5 |
| 10 | Zbrojenie boków, rysy ukośne | belki od 1 m | nic |
| 11 | Belka wysoka, wspornik krótki, skok wysokości | rzadsze, wspólny kod węzłów już gotowy | 5 |
| 12 | Pełne EN 1337-3 | potrzebne w mostach, w budynku karta producenta | 2 |

### 11.2. Pola w `zProjekt`

Wszystkie z `.default()`, więc stary plik z `wersja: 1` wczytuje się bez zmian, a wynik jest identyczny. Po `parse` pola są obowiązkowe w typie `Projekt`: literały w `domyslne.ts` i w testach przepuść przez `zProjekt.parse` albo uzupełnij.

```ts
// zPodpora
polaczenie: z.enum(['swobodne', 'monolityczne']).default('swobodne'),
podparcie: z.enum(['bezposrednie', 'posrednie']).default('bezposrednie'),     // posrednie = belka na belce
kotwiona: z.boolean().default(false),
docisk: z.object({ a: dodatnia, b: dodatnia, warstwa: z.enum(['zaprawa', 'sucho', 'elastomer']), t: nieujemna }).nullable().default(null),
                                                                              // null = szerokosc podpory × b belki

// zGrupaPretow
koniecLewy:  zKoniec.default('prosty'),   koniecPrawy: zKoniec.default('prosty'),   // 'prosty' | 'zagiety' | 'hak' | 'petla' | 'spojony'
wiazka: z.number().int().min(1).max(3).default(1),
odgiecia: z.array(z.object({ x: nieujemna, kat: z.number().min(30).max(90), ile: z.number().int().min(1), kierunek: z.enum(['lewo', 'prawo']) })).max(8).default([]),

// zStrefaStrzemion
kat: z.number().min(45).max(90).default(90),

// zbrojenie
dozbrojenie: z.array(zDozbrojenie).max(20).default([]),                       // { id, rodzaj: 'wieszak' | 'petlaPozioma' | 'ukosne' | 'siatkaBokow', x, dlugosc, srednica, liczba, kat }

// belka
podciecia: z.array(z.object({ koniec: z.enum(['lewy', 'prawy']), hk: dodatnia, dlugosc: dodatnia, H: nieujemna.nullable() })).max(2).default([]),
otwory: z.array(z.object({ id, x: nieujemna, y: dodatnia, l: dodatnia, h: dodatnia, okragly: z.boolean() })).max(6).default([]),
uskoki: z.array(z.object({ id, x: nieujemna, h: dodatnia, rowna: z.enum(['gora', 'dol']) })).max(4).default([]),
wsporniki: z.array(z.object({ id, x: nieujemna, ac: dodatnia, hc: dodatnia, b: dodatnia, F: nieujemna, H: nieujemna })).max(4).default([]),

// zObciazenie 'sila' i 'liniowe', nazwa jak w raporcie 09
poziom: z.enum(['gora', 'dolna_polka']).default('gora'),

// zParametry
analiza: z.enum(['sprezysta', 'plastyczna']).default('sprezysta'),
redystrybucja: z.number().min(0).max(30).default(0),                          // %
momentWLicu: z.boolean().default(false),
dlugoscHandlowa: dodatnia.default(12),                                        // m
kWspornika: dodatnia.default(0.5),                                            // NA.2.9
```

Nowe projekty (`nowyProjekt()`) dostają `momentWLicu: true` i końce `'zagiety'` na podporach skrajnych. Stare zachowują dotychczasowe wartości.

Reguły `superRefine`: odgięcie leży wewnątrz grupy i `ile` < liczba; otwór mieści się w betonie z zapasem otuliny i nie nachodzi na podporę; h_k < h; suma odgięć ≤ liczba prętów − 2 (dwa pręty zostają na dole w narożach).

### 11.3. Funkcje i typy

```ts
// strefy/typy.ts
type RodzajWezla = 'CCC' | 'CCT' | 'CTT';
interface WezelST { id: string; x: number; y: number; rodzaj: RodzajWezla; obrys: Punkt[]; sigma: number; sigmaRd: number }
interface PretST {
  id: string; od: string; do: string; sila: number;                  // kN, + rozciąganie
  rodzaj: 'krzyzulec' | 'ciegno'; szerokoscOd: number; szerokoscDo: number;
  grupy: string[]; Apotrzebne: number; Ajest: number; wytezenie: number;
}
interface ModelST {
  id: string; rodzaj: 'podporaSkrajna' | 'podporaPosrednia' | 'silaPrzyPodporze' | 'belkaWysoka' | 'podciecie' | 'otwor' | 'podwieszenie' | 'wspornik' | 'uskok';
  odX: number; doX: number; wezly: WezelST[]; prety: PretST[]; sprawdzenia: Sprawdzenie[]; zdanie: string;
}

// strefy/wytrzymalosc.ts   sigmaWezla(model, rodzaj): number;  szerokoscKrzyzulca(a1, u, theta): number;  strefaSciskana(M, b, d, sigma): { y; z; F } | null
// strefy/kratownica.ts     rozwiaz(wezly, prety, sily, podpory): { sily: number[]; reakcje: number[]; reszta: number }
// strefy/{podpora,sila,tarcza,podciecie,otwor,podwieszenie,wspornik,uskok}.ts    model(model, obwiednia, opis, slad?): ModelST
// strefy/index.ts          strefyBelki(model, obwiednia): ModelST[]          wykrywa i woła powyższe
// podpory/docisk.ts        docisk(model, podpora, R, slad?): { FRdu; k; T; As }
// podpory/moment.ts        momentPodporowy(model, obwiednia): Obwiednia      lico albo zaokrąglenie, tylko gdy momentWLicu
// podpory/rownowaga.ts     rownowagaEQU(model, przypadki): { idPodpory; Rmin; kotwa }[]
// statyka/redystrybucja.ts redystrybuuj(model, przypadki, p): { przypadki; delta; deltaMin; najwieksze }
// statyka/plastyczna.ts    mnoznikGraniczny(model): { mnoznik; przeguby: { x; strona }[] };  obrotDopuszczalny(xd, klasa, fck, lambda)
// sgn/odgiete.ts           nosnoscOdgietych(model, x, cotTheta, slad?): { VRd; pakiety: string[] }
// sgn/zakotwienie.ts       WarunkiZakotwienia + { koniec; ksztalt; K; Ast; p; spojony; wiazka };  srednicaGiecia(...);  zaklady(model): Zaklad[]
// sgu/rysy-ukosne.ts       rysaUkosna(model, V, sekcja): number
// zestawienie/pozycje.ts   pozycje(model): Pozycja[];  rozkroj(pozycje, dlugosc): Rozkroj
interface Pozycja { nr: number; ksztalt: string; wymiary: number[]; srednica: number; gatunek: GatunekStali; dlugosc: number; liczba: number; masa: number; srednicaGiecia: number; grupy: string[] }

// wyniki.ts   Analiza + { strefy: ModelST[]; zaklady: Zaklad[]; stal: { pozycje: Pozycja[]; masa: number } }
```

`Sprawdzenie.id` nowych warunków: `docisk`, `wezelPodpory`, `ciegnoNaPodporze`, `srednicaGiecia`, `podwieszenie`, `rownowaga`, `redystrybucja`, `obrot`, `rysaUkosna`, `zbrojenieBokow` oraz `strefa:<id>` dla modeli.

### 11.4. Kiedy program włącza model sam i co mówi

| Model | Warunek włączenia | Zdanie dla początkującego |
|---|---|---|
| podpora | podpora ma szerokość > 0 | „Podpora A wytrzyma nacisk, wykorzystane 45%.” / „Beton nad podporą A się kruszy. Poszerz podporę do 300 mm.” |
| siła blisko podpory | a_v < 2d i siła stoi w miejscu | „Siła idzie ukosem prosto w podporę, dlatego pręty dolne muszą być mocno zakotwione na jej końcu.” |
| zakotwienie | zawsze | „Pręty kończą się za wcześnie. Zagnij je do góry nad podporą.” |
| belka wysoka | przęsło krótsze niż 3h | „Ta belka jest tak wysoka, że pracuje jak ściana. Liczymy ją inaczej.” |
| podcięcie, otwór, wspornik, uskok | użytkownik go narysował | „Przy wycięciu brakuje strzemion: dodaj 3ø12 tuż za nim.” |
| podwieszenie | `poziom = dolna_polka` albo podpora pośrednia belką | „Obciążenie wisi na dole belki. Strzemiona muszą je podnieść, dodaj ø8 co 150.” |
| równowaga | belka ma wysięg | „Koniec belki chce się unieść. Przytrzymaj go siłą 12 kN.” |
| redystrybucja | tylko na życzenie, gdy ≥ 2 przęsła | „Zmniejszono moment nad podporą o 15%. Stal na to pozwala, najwięcej można 24%.” |
| zbrojenie boków | h ≥ 1000, otulina > 70 lub ø > 32 | „Belka jest wysoka. Bez prętów na bokach powstaną tam szerokie rysy.” |
| pręty odgięte | grupa ma odgięcia | „Odgięte pręty przejmują 80 kN siły poprzecznej, resztę strzemiona.” |
| pręty dłuższe niż 12 m | długość grupy | „Pręt ma 14 m, trzeba go połączyć. Najlepsze miejsce: 2,1 m od podpory B.” |

Liczby w zdaniach są przykładowe. Belka wysoka ma ukryć wykresy σ i ε przekroju. Reszta modeli niczego nie ukrywa.

### 11.5. Poziomy odsłaniania (docs/INTERFEJS.md)

| Poziom | Co widać z tego raportu |
|---|---|
| 0 | nic nowego. Najgorszy z nowych warunków wchodzi do tego samego jednego zdania i procentu |
| 1 | w liście warunków jedna pozycja „Podpory” zamiast pięciu. Kliknięcie podpory na belce pokazuje kratownicę w bryle i jedno zdanie. Końce prętów i odgięcie zmienia się przy zaznaczonym pręcie |
| 2 | siły w krzyżulcach i cięgnach, naprężenia w węzłach, wzory, l_bd z rozbiciem na współczynniki, wykaz stali |
| 3 | redystrybucja, analiza plastyczna, k wspornika, docisk ręcznie, siła H, długość handlowa |

Podcięcie, otwór, wspornik i uskok dodaje się jednym przyciskiem „Dodaj” przy belce, obok siły i podpory. Wykaz stali należy do strony notki, nie do ekranu głównego.

### 11.6. Testy do napisania

1. 46 rekordów z `przyklady-strefy.json` ze współczynnikami źródła (`dane`), tolerancja z pola `tolerancja_proc`. Klucze z `bledy_zrodla` porównuj z `obliczenie_wlasne`.
2. Równowaga: każdy `ModelST` przepuszczony przez `rozwiaz` ma resztę < 1e-6 kN i te same siły co wzór zamknięty.
3. Zgodność wsteczna: stare projekty z zestawu weryfikacji dają co do bajtu te same nośności, poza belkami z β, gdzie zmiana jest zamierzona.
4. Ciągłość: przesuwanie siły co 1 cm od podpory do 3d nie daje skoku F_w ani F_t.
5. Granice: L/h = 3 (belka i tarcza), a/z = 0,5 i 2, p = 0% (redystrybucja bez skutku), t = 0 (moment bez zmian).
6. Geometria: wszystkie wierzchołki krzyżulców i węzłów leżą w betonie.

## 12. Przykłady

Pełne dane, wszystkie 186 wyników i odchyłki są w JSON. Odchyłka = 100·(własne/źródło − 1), największa w przykładzie z pominięciem błędów źródła.

| Przykład | Punkt | Wielkość | Źródło | Własne | Wyników | Odch. maks. % | Błąd źródła |
|---|---|---|---:|---:|---:|---:|---|
| ECP-6.8-tarcza | 6.5, 9.7 | T1 | 526 | 526,5 | 10 | +0,11 |  |
| ECP-6.9-wspornik | 6.5, J.3 | F_t | 411 | 409,5 | 8 | −0,37 |  |
| ECP-6.10-wspornik | 6.5, J.3 | F_t | 556 | 555,4 | 7 | −0,19 |  |
| ECP-6.11a-podciecie | 6.5, 10.9.4.6 | T1 | 663 | 662,8 | 7 | +0,26 |  |
| ECP-6.11b-podciecie | 6.5, 10.9.4.6 | T1u | 707 | 707,1 | 3 | +0,02 |  |
| ECP-6.12-oczep | 6.5 | T11 | 1544 | 1544 | 7 | +0,10 |  |
| ECP-6.13-skok-wysokosci | 6.5, 9.7 | C2 | 1647 | 1647 | 11 | −0,20 |  |
| ECP-6.14-docisk | 6.7, 6.5.3(3) | F_Rdu | 3825 | 3825 | 3 | +0,01 |  |
| STR-tarcza | 6.5, 9.7 | T | 596,2 | 596,2 | 9 | +0,35 | a2, sigma_c2 |
| CHO-1-wspornik | 6.5, J.3 | F_td | 424,6 | 423,6 | 9 | −2,07 |  |
| CHO-1-trzpien | 8.3(3) | fi_m_20 | 272 | 271,9 | 2 | +0,23 |  |
| CHO-1-spojone | 8.6(2) | F_btd_16 | 43,7 | 43,73 | 5 | +0,07 | l_td, F_btd_20, F_suma |
| CHO-1-alfy | 8.4.4, tabl. 8.2 | alfa3 | 0,897 | 0,897 | 2 | −0,89 |  |
| FHWA-1-bezposredni | AASHTO 5.8.2 | T | 4506 | 4504 | 8 | +0,14 |  |
| FHWA-1-dwa-pola | AASHTO 5.8.2 | C_AD | 3492 | 3492 | 6 | +0,65 |  |
| FHWA-3-wieszak | AASHTO 5.8.4.3.5; EN 6.2.1(9) | A_EK | 11116 | 11117 | 7 | +0,52 |  |
| NPTEL-TQ1-odgiete | IS 456; EN (6.13) | V_odg | 250,5 | 250,4 | 5 | −0,01 |  |
| NPTEL-3-odgiete | IS 456; EN (6.13) | V_odg | 206,5 | 205,3 | 5 | −0,60 |  |
| CST-1-odgiete | IS 456; EN (6.13) | V_odg | 48,29 | 48,29 | 5 | +0,41 |  |
| CST-2-odgiete | IS 456; EN (6.13) | V_odg | 160 | 160,3 | 5 | +0,24 |  |
| TCC-L9-prosty | 8.4 | l_bd | 592 | 591,4 | 4 | −0,10 |  |
| TCC-L9-hak | 8.4 | l_bd | 646 | 645,9 | 3 | −0,01 |  |
| SETRA-trzpien-10 | 8.3(3) | fi_m_przez_fi | 10 | 9,879 | 1 | −1,22 |  |
| SETRA-trzpien-tabela | 8.3(3) | tabela | tablica | tablica | 2 | +5,39 | tabela_C60 |
| SETRA-hak-90 | 8.4.4, 8.3 | l_prosty_fi | 18,6 | 18,61 | 3 | +0,15 |  |
| SETRA-zaklad-hak | 8.7.3 | k_l0 | 0,4 | 0,3977 | 2 | −0,58 |  |
| SETRA-przypowierzchniowe | 7.3.3(3) | A_s | 350 | 348 | 2 | −0,57 |  |
| SETRA-lozysko-1 | EN 1337-3, 5.3.3 | eps_t | 5,629 | 5,629 | 8 | +0,04 |  |
| SETRA-lozysko-2 | EN 1337-3, 5.3.3 | eps_t | 4,932 | 4,93 | 6 | −0,07 |  |
| PED-2.1-redystrybucja | 5.5 | M_podp | 0,0875 | 0,0875 | 5 | −0,03 |  |
| PED-2.4-tabela | 5.5(4) | tabela | tablica | tablica | 1 | −0,57 |  |
| PED-2.5-tabela | 5.5(4) | tabela | tablica | tablica | 1 | +0,35 |  |
| PED-2.6-tabela | 5.6.2(2) | tabela | tablica | tablica | 1 | −0,99 |  |
| TCC-4.2-redystrybucja | 5.5 | delta2 | 0,92 | 0,9181 | 2 | +0,29 |  |
| TCC-A1-Kprim | 5.5(4), NA UK | tabela | tablica | tablica | 1 | −0,62 |  |
| MCF-8.3-obrot | 5.6.3 | theta_dop | 45 | 44,06 | 3 | −2,08 |  |
| PED-6.5-lico | 5.3.2.2(3) | M_lico | −128 | −127,9 | 1 | −0,05 |  |
| PMC-otwor-1 | Mansur 1998 | V_n | 215,5 | 215,5 | 1 | −0,02 |  |
| PMC-otwor-2 | Mansur 1998 | V_n | 187 | 122,7 | 1 | – | V_n |
| PMC-otwor-3 | Mansur 1998 | V_sd | 13,4 | 13,41 | 1 | +0,05 |  |
| MUR-rysa-1 | PN-B-03264:2002, 6.4 | w_k | 0,181 | 0,1823 | 1 | +0,73 |  |
| MUR-rysa-2 | PN-B-03264:2002, 6.4 | w_k | 0,16 | 0,161 | 1 | +0,63 |  |
| MUR-rysa-3 | PN-B-03264:2002, 6.4 | w_k | 0,115 | 0,1155 | 1 | +0,44 |  |
| BBS-belka | EN ISO 3766 | suma | 48,01 | 48 | 7 | −0,09 |  |
| DEV-ksztalt-11 | BS 8666, kształt 11 | L | 4082 | 4082 | 1 | +0,00 |  |
| CEO-odrywanie | EN 1990, EQU | R_A | −10 | −10 | 2 | +0,00 |  |

T, C, F, V, R w kN, A w mm², l i w w mm. Wyniki PED-2.1 w qL².

**Błędy źródeł:** STR-tarcza (szerokość krzyżulca), CHO-1-spojone (l_td), SETRA-trzpien-tabela (kolumna C60 bez ograniczenia do C55/67), PMC-otwor-2 (otwór nieodjęty w składniku strzemion). Poza tabelą: ECP 6.14 rozkłada docisk poza beton, a CHO-S3b z raportu 01 przyjmuje s = z dla jednego pakietu prętów.

**Sprawdzenie samego skryptu:** po zepsuciu wyniku, f_ck, adresu źródła, granicy wymiaru i po usunięciu opisu błędu za każdym razem kończył się błędem.

## 13. Luki

- **Duży otwór:** brak otwartego przykładu liczbowego. Artykuły Mansura (CORE, SEFI) i badania podcięć NTOU i Florencji zwróciły kod 403, nie obchodziłem tego.
- **Zaokrąglenie (5.9), α₃ z K < 0,1, wiązki, EQU ze współczynnikami, zakład z ρ₁ pośrednim:** wzory z normy, bez opublikowanego przykładu z liczbą.
- **Zdolność do obrotu:** wykres 5.6N odczytany z obrazu. Kompletnego przykładu z θ_s nie znaleziono.
- **Rysy ukośne:** zgodność tylko z programem do PN-B-03264, nie z pomiarem.
- **Ramię tarczy** (Heft 240): znam z fragmentu skryptu w wynikach wyszukiwania, strona skryptu nie odpowiadała. Przed wdrożeniem potwierdź w Heft 240 lub Heft 631.
- **EN ISO 3766, tablica 5** oraz **EN 1337-3:** płatne, nie otwierałem. Kody kształtów wymagają sprawdzenia.
- **Strut-and-tie Models (The Concrete Centre):** najlepszy zbiór przykładów do EC2, ale płatny. W sieci są tylko kopie nieautoryzowane, nie użyłem ich.
- **Belki z a/d < 2 w zbiorze badań:** dwie. Przed pokazaniem kratownicy jako prognozy zniszczenia potrzebny jest zbiór badań belek wysokich.
- **Rozpoznawanie prętów odgiętych w starych belkach:** z wiedzy ogólnej, bez źródła.

## 14. Skrypty

W `.tmp/13-strefy/skrypty/` (katalog poza gitem): `strefy.py` (wzory), `buduj.py` (dane przepisane ze źródeł), `sprawdz.py` (weryfikacja), `modele.py` i `liczby.py` (tabele z tego raportu).

```
cd .tmp/13-strefy && uv venv --python 3.12 venv && uv pip install --python venv/bin/python numpy pymupdf && cd ../..
.tmp/13-strefy/venv/bin/python .tmp/13-strefy/skrypty/sprawdz.py          # PASS, poniżej 1 s
```
