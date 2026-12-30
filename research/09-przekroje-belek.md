# 09. Przekroje belek żelbetowych: co się stosuje, co zmienia kształt i jak to zaprogramować

Stan na 30.12.2026. Jednostki: mm, mm², mm⁴, MPa, kN, kNm.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[z pamięci]` = bez źródła. `[wyprowadzone]` = wynika z mechaniki lub równań normy. `[policzone]` = mój skrypt. Tag w nagłówku dotyczy całego punktu.

## 0. Odpowiedź w skrócie

1. **Dwuteowe i skrzynkowe belki betonowe istnieją.** Dwuteowe to głównie dźwigary dachowe hal, najczęściej sprężone, ale robi się je też jako zwykły żelbet. Skrzynkowe to głównie mosty. Dawniej budowano je jako zwykły żelbet, dziś prawie zawsze sprężone.
2. **Pierścieniowy to nie belka**, tylko słup, żerdź albo pal.
3. **Wykresy M, V i T belki swobodnie podpartej nie zależą od kształtu**, poza ciężarem własnym. Zmieniają się: σ i τ w przekroju, nośności, rysy i ugięcie.
4. **Przy tym samym betonie i tej samej stali kształt mało zmienia nośność na zginanie** (od −9% do +10%), bo decyduje stal i wysokość. Mocno zmienia ugięcie (od −25% do +18%), zmiażdżenie przy ścinaniu (do −52%) i skręcanie (od −74% do +131%).
5. **Zysk z dwuteownika bierze się z wysokości.** Ten sam beton ułożony w przekrój 1100 zamiast 800 mm daje +51% M_Rd i −60% ugięcia.
6. **Model „suma poziomych pasów” wystarcza** do σ, M_Rd i ugięć wszystkich kształtów. Do τ i do rysunku trzeba dodać dokładną szerokość b(y) i obrys.
7. Wprowadź w kolejności: dwuteowy, teowy odwrócony jako osobny wybór, skrzynkowy, kątowy, trapezowy. Pierścieniowy tylko do porównań. Korytowy i TT odrzuć na teraz.

Dane: [przekroje.json](dane/przekroje.json), [przyklady-przekroje.json](dane/przyklady-przekroje.json).

## 1. Co się stosuje w praktyce

Statystyki, jaki procent belek ma dany kształt, **nie znaleziono**. Kolumna „jak często” to ocena jakościowa na podstawie ofert producentów i podręcznika.

| Przekrój | Gdzie | Zwykły żelbet czy sprężony | Jak często | Typowe wymiary | Rysunek lub zdjęcie |
|---|---|---|---|---|---|
| Prostokątny | podciągi, nadproża, belki prefabrykowane R, belki podsuwnicowe | jedno i drugie | podstawowy | R: b 400-600, h 500-1200, do ok. 15 m `[sprawdzone]` | [Consolis, s. 3 i 13][cons] |
| Teowy | belka monolityczna z płytą stropu, żebra, mosty 10-25 m | zwykły żelbet | podstawowy w monolicie | półką jest strop, b_eff z 5.3.2.1 | [FHWA, tee beam][fhwa] |
| Teowy odwrócony | podciąg pod płyty kanałowe i TT, oczepy mostów | producent oferuje oba | częsty w prefabrykacji | RT: środnik 400-600, cała szerokość 800-1000, półka ≥ 200, h 500-1200, do ok. 15 m `[sprawdzone]` | [Consolis, rys. 5-7][cons] |
| Kątowy (L) | belka krawędziowa, RL z jednostronną półką | oba | częsty na obrzeżach | RL: środnik 400-600, cała szerokość 600-800 `[sprawdzone]` | [Pozbruk, s. 4][poz] |
| Dwuteowy | dźwigary i rygle dachowe, duże stropy, mosty | zwykle sprężony, w ryglach także żelbet | częsty w halach | półki 500, środnik 120, h do 2400, do 34-35,5 m `[sprawdzone]` | [Pozbruk, s. 4-5][poz], [SD Żelbet][sdr] |
| Skrzynkowy | mosty, elementy skręcane | dziś sprężony, dawniej żelbet | rzadki w budynkach | żelbet: przęsła 6-30 m, oszczędnie 12-23 m `[sprawdzone]` | [FHWA, zdjęcie][fhwabox] |
| Trapezowy | płatwie dachowe, belki podwalinowe | płatwie sprężone | niszowy | b 200-300, h 550-800, tabele do 18 m `[sprawdzone]` | [Consolis, rys. 1][cons] |
| Pierścieniowy | żerdzie, słupy, pale rurowe | wirowane i sprężone | jako belka praktycznie nie występuje | wierzchołek 150-308, długość 9-18 m, zbieżność 15 mm/m `[sprawdzone]` | [Betard][betard] |
| Korytowy, TT | odwodnienie dachu, płyty stropowe | koryta żelbetowe, TT sprężone | niszowy | koryto 500×600, do 12 m `[sprawdzone]` | [Pozbruk, s. 6][poz] |

Z pamięci są: pale rurowe, trapezowe belki podwalinowe i sprężenie płyt TT. Reszta tabeli pochodzi z podanych katalogów, FHWA i artykułu z „Inżyniera Budownictwa”.

### 1.1. Lista zleceniodawcy, wprost

- **Prostokątny i teowy:** zwykłe belki żelbetowe.
- **Dwuteowy:** skojarzenie ze stalą jest naturalne, ale kształt jest też betonowy. Consolis pisze, że przekrój I jest „typowy dla belek sprężonych” `[sprawdzone]`. Zwykły żelbet też istnieje: SD Żelbet produkuje rygle „z betonu zbrojonego”, a ich przekrój „zwykle jest dwuteowy, teowy lub prostokątny” `[sprawdzone]`. Polski podręcznik żelbetu Pędziwiatra podaje, jak dobrać wymiary belki dwuteowej, i zaleca sprawdzić jej cienki środnik na ścinanie ([druk s. 90-91][ped]) `[sprawdzone]`.
- **Skrzynkowy:** w żelbecie był normalnym mostem. FHWA podaje przęsła 20-100 stóp i że typ „stopniowo wypadł z łask”, zastąpiony przez sprężony `[sprawdzone]`. W budynkach rzadki.
- **Pierścieniowy:** słup albo pal. Belki pierścieniowej w ofertach nie znalazłem.

W polskich mostach prefabrykowane belki ze zwykłego żelbetu należą dziś „do nielicznych wyjątków” ([Consolis, Prefabrykacja 4, s. 11 PDF][cons4]) `[sprawdzone]`. Monolityczne belki żelbetowe 10-25 m są „rzadko stosowane” z powodu robocizny ([Inżynier Budownictwa][inz]) `[sprawdzone]`.

**Wniosek dla programu:** program nie liczy sprężenia. Przy dwuteowym i skrzynkowym pokaż jedno zdanie: „Takie belki zwykle się spręża. Tu liczymy wersję ze zwykłym zbrojeniem, więc wymiary z katalogów belek sprężonych mogą nie wystarczyć”.

### 1.2. Zbrojenie

Pełny opis dla każdego kształtu jest w `przekroje.json`, pole `zbrojenie`. Różnice względem prostokąta:

| Przekrój | Pręty główne | Strzemiona | Dodatkowo |
|---|---|---|---|
| Teowy | w środniku; nad podporą pręty górne rozłożone na b_eff, 9.2.1.2(2) `[sprawdzone]` | w środniku | pręty poprzeczne płyty, 6.2.4 |
| Teowy odwrócony, kątowy | na dole, także w półce | w środniku na całą wysokość | podwieszenie obciążenia z półki, 6.2.1(9) `[sprawdzone]`; pręty zginanego wspornika |
| Dwuteowy | w półce dolnej na całej szerokości | wąskie w środniku, od półki do półki | osobne zamknięte strzemiona obu półek |
| Skrzynkowy | w dolnej płycie, reszta po obwodzie | w każdej ściance, zwykle dwie warstwy | pręty poprzeczne obu płyt |
| Trapezowy | jak prostokąt | pochylone jak ścianki | brak |
| Pierścieniowy | równo po okręgu | spirala lub pierścienie | brak |

## 2. Co zmienia kształt przy tym samym obciążeniu

### 2.1. Które wykresy się zmienią `[wyprowadzone]`

| Wykres | Zmienia się? | Dlaczego |
|---|---|---|
| M, V od obciążeń | nie, także w belce ciągłej o stałym przekroju | stałe EI skraca się w równaniach |
| M, V od osiadania podpór i temperatury | tak, w belce niewyznaczalnej | od osiadania M rośnie z EI, od temperatury z EI/h |
| M, V od ciężaru własnego | tylko przez pole A | |
| T | nie, przy stałym przekroju | stałe GJ też się skraca; zmieni się tylko mimośród, gdy obciążenie stoi na półce |
| M_Rd, V_Rd, T_Rd | tak | |
| Ugięcie, krzywizna | tak | I przed rysą i po rysie |
| σ i τ po wysokości | tak, najbardziej widocznie | |
| Rysy | tak | M_cr, pole rozciągane, szerokość środnika |

### 2.2. Naprężenia normalne σ `[wyprowadzone]`

Zasada: im więcej betonu daleko od osi, tym mniejsze σ i większa sztywność.

- **Przed rysą** σ jest zawsze linią prostą. Kształt przesuwa oś ciężkości. W teowym oś idzie do półki, więc dół rozciąga się mocniej (9,8 zamiast 8,9 MPa w belce 6 m). W odwróconym jest na odwrót.
- **Po rysie** pracuje tylko beton nad osią obojętną. Szeroka półka na górze skraca strefę ściskaną i zmniejsza σ betonu: 9,5 zamiast 15,8 MPa.
- **Oś obojętna wchodzi w środnik**, gdy siła w stali przekracza to, co przeniesie półka: A_s·f_yd > b_f·h_f·f_cd (blok prostokątny). W teowym 12 m po zarysowaniu x = 154 mm jest już w środniku (h_f = 125), a w nośności x = 82 mm wraca do półki. Warto to pokazać na ekranie, bo student zwykle zakłada jedno położenie osi.
- **Półka po stronie rozciąganej** po rysie nie pomaga w M_Rd. Podnosi tylko M_cr i zbrojenie minimalne. Dlatego teowy odwrócony i prostokąt o szerokości jego środnika mają to samo M_Rd.

### 2.3. Naprężenia styczne τ przed rysą

```
τ(y) = V·S(y)/(I·b(y))          S(y) = moment statyczny części nad y względem osi ciężkości
```

- Na styku półki i środnika S jest ciągłe, a b skacze. **τ skacze dokładnie w stosunku szerokości.** W dwuteowniku 12 m z 0,45 na 1,74 MPa, czyli 700/180 = 3,9 raza `[policzone]`.
- **Środnik niesie większość V:** 78% w dwuteowniku, 89% w teowym i skrzynkowym (belki 12 m) `[policzone]`. Przybliżenie τ ≈ V/(b_w·h) zaniża maksimum: 1,56 zamiast 2,03 MPa.
- Maksimum leży na osi ciężkości, gdy b jest tam stałe. **W trapezie i trójkącie nie leży tam.** W trójkącie jest w połowie wysokości (przykład IGN-8.10).
- W szerokiej półce wzór daje średnią pionową składową. Rzeczywisty przepływ w półce jest poziomy i maleje liniowo do jej końca ([Dunn, s. 10-14][dunn]) `[sprawdzone]`. Podpisz wykres w półce jako „średnio”.

### 2.4. Ścinanie po zarysowaniu

- Między osią obojętną a prętami τ jest prawie stałe: τ = V/(b_w·z), z = 0,9d. Strumień ścinania to q = V/z `[wyprowadzone]`. Zamiast paraboli powstaje prostokąt, który w stronę krawędzi ściskanej spada do zera.
- **b_w w (6.2):** najmniejsza szerokość w strefie rozciąganej. **b_w w (6.8), (6.9):** najmniejsza szerokość między pasem ściskanym a rozciąganym `[sprawdzone]`. W skrzynce to suma ścianek, w trapezie szerokość dołu, w pierścieniu 2t (przybliżenie, reguły w EC2 nie znaleziono).
- V_Rd,s nie zależy od b_w, więc przy tych samych strzemionach jest takie samo. V_Rd,max jest proporcjonalne do b_w i to ono karze cienki środnik.

### 2.5. Styk półki ze środnikiem, 6.2.4

Raport 01 opisuje półkę ściskaną. Dochodzą dwa przypadki `[wyprowadzone]` z (6.20):

```
półka ściskana:   v_Ed = (b_wsp/b_f)·V_Ed/(z·h_f)          b_wsp = wysięg jednej strony, gdy x_eff ≤ h_f
półka rozciągana: v_Ed = (A_s,wsp/A_s)·V_Ed/(z·h_f)        A_s,wsp = pręty leżące poza środnikiem po jednej stronie
                  cot θ_f ≤ 1,25 zamiast 2,0               6.2.4(4) [sprawdzone]
skrzynka:         b_wsp = połowa płyty między ściankami; po jednej stronie ścianki dodaje się przepływ od skręcania, po drugiej odejmuje
```

W teowym odwróconym i dwuteowym pręty dolne leżą w półce, więc **drugi wzór jest konieczny**. Dziś `polaczeniePolki` liczy tylko półkę ściskaną.

### 2.6. Skręcanie: zamknięty kontra otwarty

- **Zamknięty** (skrzynka, pierścień, lity prostokąt): naprężenia krążą po obwodzie, nośność rośnie z polem A_k wewnątrz ścianek.
- **Otwarty** (I, T, L): każdy prostokąt skręca się osobno. Skrzynka 600×800 ma J 9 razy większe niż dwuteownik z tego samego betonu `[policzone]`.
- **EC2 6.3.1(3)-(5)** `[sprawdzone]`: przekrój złożony *można* podzielić na prostokąty, nośności się sumuje, a T rozdziela w stosunku sztywności przed zarysowaniem.
- **Skręcanie skrępowane, 6.3.3** `[sprawdzone]`: dla zamkniętych i litych zwykle się pomija. Dla otwartych cienkościennych „może być konieczne”. Program go nie liczy, więc przy I z dużym T dodaj ostrzeżenie.

**Pułapka znaleziona w obliczeniach.** Dosłowny podział dwuteownika 525/100/150/500 daje T_Rd,max = 6 kNm, a sam środnik 24 kNm. Powód: półka 100 mm ma t_ef = 2c = 96 mm, więc A_k jest prawie zerowe, a rozdział według sztywności i tak przydziela jej moment. Reguła do programu:

1. Prostokąt z t_ef ≥ krótszego boku odpada.
2. Policz warianty: sam środnik, środnik na całą wysokość z wysięgami, półki na całą szerokość ze środnikiem pomiędzy.
3. Dla podziału T_Rd = min po częściach z T_Rd,i·ΣJ/J_i.
4. Weź największy wynik. Każdy wariant spełnia równowagę, więc to dolne oszacowanie `[wyprowadzone]`.
5. Warianty z półkami dopuszczaj tylko, gdy półka ma własne zamknięte strzemiona.

### 2.7. Skrzynka: ścinanie i skręcanie razem

V_i = V_Ed/2 + T_Ed·z_i/(2·A_k) w najbardziej obciążonej ściance, sprawdzane z b_w = t tej ścianki ([ECP 6.6][ecp]) `[sprawdzone]`. Do zbrojenia ścianki liczą się wszystkie ramiona, które w niej są, więc przy dwóch warstwach dwa. W litym przekroju zostaje (6.29) z pełną szerokością środnika.

### 2.8. Rysy i ugięcie

- M_cr = f_ctm·I/y_dół. Dwuteownik 1,44 razy więcej niż prostokąt, skrzynka 1,23 razy, teowy odwrócony 1,19 razy (6 m).
- W przekrojach z półką i skrzynkowych zbrojenie minimalne liczy się osobno dla środnika i półki, 7.3.2(2) `[sprawdzone]`. Obecny kod już to robi.
- Cienki środnik ma większe τ, więc rysy ukośne pojawiają się wcześniej. Przy skręcaniu w skrzynce rysy idą spiralą po obwodzie, w dwuteowniku po każdym ramieniu osobno `[z pamięci]`.

## 3. Wzory do zaprogramowania

### 3.1. Geometria `[wyprowadzone]`

Pas trapezowy od y_0 do y_1 o szerokości b(y) = m·y + c, z F_n = (y_1ⁿ − y_0ⁿ)/n:

```
A = m·F_2 + c·F_1      S_0 = m·F_3 + c·F_2      I_0 = m·F_4 + c·F_3        (względem y = 0)
y_c = ΣS_0/ΣA          I = ΣI_0 − A·y_c²        S(y) = Σ po częściach nad y: S_0 − y_c·A
```

| Kształt | b_w do ścinania | Obwód zewnętrzny u |
|---|---|---|
| dwuteowy | b_w | 2h + 2b_g + 2b_d − 2b_w |
| skrzynkowy | 2t_w | 2(b + h), do wysychania dolicz część obwodu wewnętrznego |
| trapezowy | b_d, gdy rozciągany jest dół | b_g + b_d + 2√(h² + ((b_g − b_d)/2)²) |
| pierścieniowy | 2t | π·D |

Obecne `u = 2·(bMax + h)` jest dobre dla teownika. Dla dwuteownika pomija 2(b_f − b_w).

### 3.2. Szerokość efektywna i strefa rozciągana

- b_eff: (5.7), (5.7a), (5.7b), wzory w raporcie 01, 4.5. Dla półki rozciąganej norma daje tę samą szerokość do rozłożenia prętów, 9.2.1.2(2) `[sprawdzone]`.
- W dwuteowym i odwróconym T prefabrykowanym użyj rzeczywistej szerokości, gdy jest mniejsza niż b_eff.
- A_s,min (9.1N): b_t = średnia szerokość strefy rozciąganej; gdy półka jest ściskana, tylko b_w. Dla I, RT, L i skrzynki licz A_rozc/y_c.

### 3.3. Rura zastępcza przy skręcaniu, 6.3.2(1)

```
t_ef = max(A/u ; 2·c_osi), lecz ≤ rzeczywista ścianka      A i u z obrysu zewnętrznego RAZEM z otworem
```

| Kształt | A_k | u_k |
|---|---|---|
| prostokąt | (b − t)(h − t) | 2(b + h − 2t) |
| trapez | pole obrysu odsuniętego do środka o t/2 | jego obwód |
| skrzynka | (b − t_1)(h − t_2), osobne t dla ścianek i płyt | 2(b − t_1 + h − t_2) |
| pierścień | π(D − t)²/4 | π(D − t) |

- W T_Rd,max skrzynki użyj najcieńszej ścianki.
- Gdy 2·c_osi > ścianka, pręty nie mieszczą się w środku ścianki. To błąd danych, nie wynik. Pokaż komunikat.
- Dla skrzynki nie używaj (6.31), bo dotyczy przekrojów litych, 6.3.2(5) `[sprawdzone]`.

### 3.4. J przed zarysowaniem

| Kształt | Wzór | Błąd wobec rozwiązania numerycznego `[policzone]` |
|---|---|---:|
| prostokąt | β·h·b³, β z szeregu Saint-Venanta | 0% |
| trapez | jak prostokąt o średniej szerokości | do +0,9% |
| T, I, RT, L | Σβ_i·a_i·b_i³ dla sztywniejszego z dwóch podziałów | −6 do −24% |
| skrzynka | 4A_m²/Σ(s/t) + Σs·t³/3 | −6% |
| pierścień | π(D⁴ − d⁴)/32 | 0% (dokładny) |

Do rozdziału T liczą się tylko stosunki J, więc te przybliżenia wystarczą. Do pokazania kąta obrotu I i RT lepsze byłoby rozwiązanie numeryczne. Po zarysowaniu J spada wielokrotnie `[z pamięci]`, więc kąta przed rysą nie podpisuj jako ugięcia eksploatacyjnego.

### 3.5. Konstrukcja

| Warunek | Wzór | Punkt |
|---|---|---|
| rozstaw ramion w poprzek | ≤ min(0,75d; 600), w **każdym** środniku osobno | (9.8N) `[sprawdzone]` |
| strzemiona na skręcanie | s ≤ min(u/8; 0,75d; mniejszy bok), zamknięte | 9.2.3 `[sprawdzone]` |
| pręty na obwodzie | w każdym narożu, co ≤ 350 | 9.2.3(4) `[sprawdzone]` |
| zbrojenie poprzeczne półki | A_sf/s_f ≥ v_Ed·h_f/(f_yd·cot θ_f), pomijane przy v_Ed ≤ 0,4f_ctd | (6.21), 6.2.4(6) `[sprawdzone]` |
| podwieszenie obciążenia z dolnej półki | A_sw/s ≥ q_Ed,dół/f_ywd, **ponad** zbrojenie na V | 6.2.1(9) `[sprawdzone]`, wzór `[wyprowadzone]` |
| stateczność boczna | l_0t/b ≤ 50/(h/b)^(1/3) oraz h/b ≤ 2,5; b = szerokość półki ściskanej | (5.40a) `[sprawdzone]` |

### 3.6. Czego nie obejmie model belkowy

| Zjawisko | Kiedy | Co zrobić |
|---|---|---|
| **Zginanie ukośne** kątownika | brak podparcia bocznego | patrz niżej |
| Dystorsja skrzynki | mimośrodowe obciążenie bez przepon | ostrzeżenie. W EN 1992-1-1 nie znalazłem reguły (szukałem w tekście) |
| Smukłość cienkich ścianek | t mała wobec h | granicy w EN 1992-1-1 nie znaleziono; minimum technologiczne ok. 150 mm z dwiema siatkami `[z pamięci]` |
| Zginanie półki w poprzek | RT, L, skrzynka | osobne sprawdzenie wspornika, poza pierwszą wersją |
| Skręcanie skrępowane | I, T, L z dużym T | ostrzeżenie, 6.3.3(2) |

Kątownik 300×800 z półką 300×200, przed rysą, ten sam moment pionowy `[policzone]`: oś główna obrócona o 19°. Naprężenie w dolnym narożu środnika **33,0 zamiast 19,6** (+68%), a belka ucieka w bok o 0,66 ugięcia pionowego. Gdy strop trzyma belkę z boku, wolno liczyć jak teowy odwrócony. Dlatego kątowy wymaga pola „usztywniony stropem”. Bez usztywnienia program ma pokazać ostrzeżenie zamiast nośności.

## 4. Porównanie liczbowe `[policzone]`

**Założenia:** belka swobodnie podparta, C30/37, B500, γ_C = 1,4, cot θ ≤ 2, otulina 30, strzemiona φ8 co 150 dwuramienne, bez prętów górnych. Pole betonu i stali jest w każdej serii równe (różnica < 0,02%), więc ciężar własny też. Pręty na tej samej wysokości, poza pierścieniem.

- **6 m:** A = 150 000 mm², 4φ20 (1257 mm²), G = 12 i Q = 12 kN/m plus ciężar. M_Ed = 177 kNm, V_Ed = 118 kN.
- **12 m:** A = 300 000 mm², 7φ25 (3436 mm²), G = 15 i Q = 15 kN/m plus ciężar. M_Ed = 952 kNm, V_Ed = 317 kN.
- σ i τ dla G + Q. Ugięcie dla G + 0,3Q z pełzaniem φ = 2, bez skurczu. V_Rd,max i T_Rd,max przy cot θ = 1. T_Rd bez zginania i ścinania, przy zapewnionych prętach podłużnych.
- V_Rd,s jest równe: 237 kN (6 m) i 386 kN (12 m). Wyjątki: pierścień 226 i 369, wyższy dwuteownik 543.
- Kątowy policzony jako usztywniony stropem.

### Belka 6 m

| Przekrój | Wymiary, mm | y_c, mm od dołu | I / I prostokąta | M_cr, kNm | M_Rd, kNm | V_Rd,max, kN | T_Rd,max, kNm | T_Rd ze strzemionami, kNm | Ugięcie, mm |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Prostokątny | 300×500 | 250 | 1,00 | 40 | 223 | 690 | 90 | 48 | 12,3 |
| Trapezowy | góra 360, dół 240, h 500 | 267 | 0,99 | 38 | 227 | 552 | 89 | 48 | 11,8 |
| Teowy | bf 700, hf 100, bw 200, h 500 | 317 | 1,11 | 37 | 237 | 460 | 46 | 24 | 9,8 |
| Teowy odwrócony | bf 440, hf 150, bw 240, h 500 | 215 | 1,05 | 48 | 217 | 552 | 63 | 34 | 12,8 |
| Kątowy (L) | bf 440, hf 150, bw 240, h 500 | 215 | 1,05 | 48 | 217 | 552 | 68 | 36 | 12,8 |
| Dwuteowy | bf 525, hf 100, bw 150, h 500 | 250 | 1,48 | 58 | 233 | 345 | 24 | 13 | 9,3 |
| Skrzynkowy | b 400, h 500, ścianki 100, płyty 125 | 250 | 1,25 | 50 | 229 | 460 | 132 | 68 | 10,6 |
| Pierścieniowy | D 500, ścianka 128,5 | 250 | 0,93 | 37 | 204 | 563 | 156 | 64 | 14,5 |

| Przekrój | σ dół przed rysą | σ beton po rysie | σ stal | τ maks. przed rysą | gdzie, mm od dołu | τ po rysie | x po rysie | x w nośności | A_s,min, mm² | J, 10⁶ mm⁴ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Prostokątny | 8,9 | 15,8 | 243 | 0,83 | 250 | 0,68 | 128 | 105 | 204 | 2817 |
| Trapezowy | 9,5 | 14,4 | 241 | 0,83 | 242 | 0,85 | 120 | 90 | 163 | 2790 |
| Teowy | 9,8 | 9,5 | 235 | 1,21 | 317 | 1,02 | 89 | 45 | 136 | 1220 |
| Teowy odwrócony | 7,5 | 18,2 | 245 | 1,03 | 215 | 0,85 | 141 | 131 | 258 | 2020 |
| Kątowy (L) | 7,5 | 18,2 | 245 | 1,03 | 215 | 0,85 | 141 | 131 | 258 | 1933 |
| Dwuteowy | 6,2 | 11,2 | 238 | 1,46 | 250 | 1,36 | 101 | 60 | 204 | 783 |
| Skrzynkowy | 7,3 | 13,3 | 240 | 1,17 | 250 | 1,02 | 114 | 79 | 204 | 5050 |
| Pierścieniowy | 9,8 | 19,4 | 265 | 1,03 | 250 | 0,84 | 133 | 115 | 195 | 5782 |

### Belka 12 m

| Przekrój | Wymiary, mm | y_c, mm od dołu | I / I prostokąta | M_cr, kNm | M_Rd, kNm | V_Rd,max, kN | T_Rd,max, kNm | T_Rd ze strzemionami, kNm | Ugięcie, mm |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Prostokątny | 375×800 | 400 | 1,00 | 136 | 955 | 1403 | 240 | 97 | 44,5 |
| Trapezowy | góra 450, dół 300, h 800 | 427 | 0,99 | 128 | 976 | 1123 | 239 | 97 | 42,3 |
| Teowy | bf 1050, hf 125, bw 250, h 800 | 512 | 1,15 | 129 | 1047 | 936 | 134 | 68 | 33,3 |
| Teowy odwrócony | bf 600, hf 200, bw 300, h 800 | 340 | 1,08 | 166 | 920 | 1123 | 170 | 80 | 48,0 |
| Kątowy (L) | bf 600, hf 200, bw 300, h 800 | 340 | 1,08 | 166 | 920 | 1123 | 177 | 83 | 48,0 |
| Dwuteowy | bf 700, hf 150, bw 180, h 800 | 400 | 1,53 | 200 | 1022 | 674 | 101 | 52 | 35,8 |
| Dwuteowy wyższy | bf 520, hf 150, bw 180, h 1100 | 550 | 2,70 | 260 | 1444 | 949 | 108 | 55 | 17,8 |
| Skrzynkowy | b 600, h 800, ścianki 150, płyty 100 | 400 | 1,26 | 167 | 1008 | 1123 | 356 | 184 | 39,5 |
| Pierścieniowy | D 800, ścianka 146 | 400 | 1,05 | 139 | 908 | 1046 | 555 | 196 | 48,1 |

| Przekrój | σ dół przed rysą | σ beton po rysie | σ stal | τ maks. przed rysą | gdzie, mm od dołu | τ po rysie | x po rysie | x w nośności | A_s,min, mm² | J, 10⁶ mm⁴ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Prostokątny | 14,4 | 23,2 | 299 | 1,12 | 400 | 0,91 | 236 | 230 | 415 | 9922 |
| Trapezowy | 15,3 | 21,1 | 297 | 1,13 | 387 | 1,13 | 222 | 198 | 332 | 9879 |
| Teowy | 15,2 | 12,5 | 286 | 1,61 | 512 | 1,36 | 154 | 82 | 277 | 4009 |
| Teowy odwrócony | 11,8 | 26,9 | 303 | 1,37 | 340 | 1,13 | 258 | 287 | 527 | 6862 |
| Kątowy (L) | 11,8 | 26,9 | 303 | 1,37 | 340 | 1,13 | 258 | 287 | 527 | 6591 |
| Dwuteowy | 9,8 | 15,9 | 290 | 2,03 | 400 | 1,89 | 184 | 123 | 415 | 2783 |
| Dwuteowy wyższy | 7,5 | 11,6 | 205 | 1,49 | 550 | 1,34 | 266 | 168 | 425 | 2954 |
| Skrzynkowy | 11,7 | 18,6 | 290 | 1,28 | 400 | 1,13 | 206 | 165 | 415 | 25048 |
| Pierścieniowy | 14,1 | 24,4 | 318 | 1,45 | 400 | 1,22 | 224 | 200 | 397 | 33522 |

x mierzone od góry. „Przed rysą” to przekrój niezarysowany, „po rysie” przekrój przez rysę. Naprężenia w MPa.

**Kontrola:** dla prostokąta, teowego i teowego odwróconego 6 m obecny silnik daje te same M_Rd, V_Rd,c, V_Rd,s i T_Rd,max co mój niezależny skrypt.

### 4.1. Jedno zdanie na przekrój (gotowe na ekran)

- **Prostokątny:** najprostszy w wykonaniu, dobry we wszystkim, w niczym najlepszy.
- **Trapezowy:** zachowuje się jak prostokąt, tylko węższy dół szybciej wyczerpuje beton przy ścinaniu.
- **Teowy:** szeroka góra przejmuje ściskanie, więc belka ugina się o 20-25% mniej, ale przy skręcaniu jest o połowę słabsza.
- **Teowy odwrócony:** półka na dole podpiera płyty stropu, a po zarysowaniu nie dodaje nośności na zginanie.
- **Kątowy:** jak teowy odwrócony, ale obciążenie z jednej strony skręca belkę, a bez podparcia z boku wygina ją także w bok.
- **Dwuteowy:** beton jest tam, gdzie pracuje, więc belka jest sztywna, lecz cienki środnik ma największe τ, a skręcania prawie nie znosi.
- **Dwuteowy wyższy:** ten sam beton i stal, 300 mm wyżej, o połowę większa nośność na zginanie i 2,5 raza mniejsze ugięcie.
- **Skrzynkowy:** sztywniejszy od prostokąta, a przy skręcaniu prawie półtora raza mocniejszy, bo jest zamknięty.
- **Pierścieniowy:** najlepszy przy skręcaniu i najsłabszy przy zginaniu, bo część prętów leży blisko osi.

W serii 12 m prostokąt wykorzystuje M_Rd w 99,6%, teowy w 91%, a teowy odwrócony i pierścień przekraczają nośność (104% i 105%). To dobry gotowy przykład: ten sam materiał, a wynik raz „spełnione”, raz „przekroczone”.

Uwaga do porównania: w środniku 180-250 mm nie zmieści się 7φ25 w jednej warstwie. W teowym realne d będzie mniejsze i część zysku zniknie. Program policzy to sam, gdy rozmieszczenie prętów uwzględni szerokość na danej wysokości.

## 5. Przykłady z publikacji

**27 przykładów, 97 wartości, z 11 źródeł.** Największa odchyłka 2,06%, średnia 0,12%, bez jednej wartości błędnej w źródle.

| Przykład | Kształt | Co sprawdza | Największa odchyłka | Status |
|---|---|---|---:|---|
| DUN-2-dwuteowy | dwuteowy | Dwuteownik niesymetryczny, styk półki górnej ze środnikiem | 0,05% | zgodny |
| DUN-Z1-dwuteowy | dwuteowy | Ten sam dwuteownik: największe τ i styk półki dolnej | 0,25% | zgodny |
| DUN-3-teowy | teowy | Teownik, pełny rozkład τ po wysokości | 0,14% | zgodny |
| DUN-Z2-teowy | teowy | Teownik o ściankach 12 mm | 0,06% | zgodny |
| IGN-8.9-teowy | teowy | Teownik 150x50 + 50x150 | 0,09% | zgodny |
| IGN-Z3-teowy | teowy | Ten sam teownik, σ na krawędziach | 0,13% | zgodny |
| IGN-Z10-dwuteowy | dwuteowy | Dwuteownik symetryczny | 0,01% | zgodny |
| IGN-8.3-dwuteowy | dwuteowy | Dwuteownik niesymetryczny z szerszą półką dolną | 0,05% | zgodny |
| IGN-8.10-trojkat | trapezowy (trójkąt) | Trójkąt, czyli trapez o górnej szerokości 0. Największe τ leży w połowie wysokości, nie na osi ciężkości | 0,00% | zgodny |
| MAT-819-teowy-odwrocony | teowy odwrócony | Teownik odwrócony, cale | 0,00% | zgodny |
| NCD-II-dwuteowy | dwuteowy | Dźwigar mostowy AASHTO typ II ze skosami półek | 0,00% | zgodny |
| NCD-III-dwuteowy | dwuteowy | Dźwigar mostowy AASHTO typ III ze skosami półek | 0,02% | zgodny |
| NCD-IV-dwuteowy | dwuteowy | Dźwigar mostowy AASHTO typ IV ze skosami półek | 0,02% | zgodny |
| CON-SI-dwuteowy | dwuteowy | Dźwigar dachowy SI/I: pola półek ze skosami | 0,43% | zgodny |
| ECP-7.2-skrzynka | skrzynkowy | Skrzynka ze wspornikami płyty górnej | 0,03% | zgodny, błąd druku w źródle |
| ECP-7.2-zbrojenie-minimalne | skrzynkowy | Zbrojenie minimalne 7.3.2 osobno dla dolnej płyty i jednej ścianki | 0,23% | zgodny |
| ECP-6.6-skrzynka | skrzynkowy | Skrzynka 1000x1500, ścianki 200/150, V i T razem | 0,06% | zgodny na założeniach źródła |
| ACI-9.5-geometria | skrzynkowy | Skrzynka pomostu kolejki, ścianki pochyłe, wsporniki płyty pominięte | 0,24% | zgodny |
| ACI-9.5-nosnosc | skrzynkowy | Ta sama skrzynka: T_Rd,max, V_Rd,max i zbrojenie na skręcanie dla trzech kątów | 0,64% | zgodny |
| SOF-25-skrzynka | skrzynkowy | Skrzynka 1600x750: zbrojenie płyty od rozwarstwienia i od skręcania | 0,71% | zgodny na założeniach źródła |
| SOF-10-teowy | teowy | Teowy 1750/150/400/750: ścinanie na styku półki i środnika | 0,37% | zgodny |
| HK-3.16-teowy | teowy | Teowy 1500/400/400/1400: dwa sposoby podziału na prostokąty i rozdział T = 200 kNm | 2,06% | zgodny |
| BE9-4-rura | pierścieniowy | Rura D = 100, t = 10 | 0,00% | zgodny |
| BE9-5-teowy | teowy | Teownik 100x100x10, ścianki po 10 | 0,32% | zgodny |
| BE9-6-dwuteowy | dwuteowy | Dwuteownik 100x100x10 | 1,15% | zgodny |
| BE9-7-skrzynka | skrzynkowy | Skrzynka kwadratowa 100x100x10. Bredt i MES | 0,13% | zgodny |
| BE9-9-skrzynka | skrzynkowy | Skrzynka prostokątna 200x100x10 | 0,06% | zgodny |

- **ECP-7.2:** nagłówek podaje A = 1,925·10⁶ mm², a z rysunku i dalszych rachunków źródła wychodzi 1,825·10⁶. Literówka.
- **SOF-25:** źródło bierze A_k = 0,975 m², jakby ścianki miały 100 mm, choć mają 200 i 250. Wg 6.3.2(1) jest 0,7425 m², więc zbrojenia na skręcanie trzeba o 31% więcej. Dobry test na częsty błąd.
- **ECP-6.6:** ν = 0,7(1 − f_ck/250) zamiast 0,6. Ten przykład jest też w danych raportu 01.
- **HK-3.16:** β z zaokrąglonej tablicy, stąd 2%. W tym przekroju sztywniejszy jest podział z półką na całą szerokość. W smukłych teownikach z rozdz. 4 bywa odwrotnie, więc licz oba.
- **ACI-9.5, NCD, CON:** elementy sprężone. Używaj ich tylko do geometrii, A_k i T_Rd,max.

Nie znaleziono opublikowanego przykładu z wynikiem dla: M_Rd żelbetowego dwuteownika lub skrzynki wg EC2, zwykłego trapezu z τ, ścinania pierścienia. Trapez sprawdzają trójkąt i trzy dźwigary NCDOT ze skosami, a M_Rd zgodność z silnikiem i równowaga.

## 6. Rekomendacja

### 6.1. Co wprowadzić

| Kolejność | Kształt | Powód |
|---:|---|---|
| 1 | dwuteowy | o niego pyta zleceniodawca, najlepiej pokazuje skok τ i sens cienkiego środnika, a pasy już go obsłużą |
| 2 | teowy odwrócony | w kodzie już jest jako `polka: 'dol'`; brakuje osobnego przycisku, prętów w półce i podwieszenia |
| 3 | skrzynkowy | jedyny, który pokazuje siłę przekroju zamkniętego; wymaga nowego modelu skręcania i otworu na rysunkach |
| 4 | kątowy | prawdziwa belka krawędziowa, ale tylko z polem „usztywniony stropem” |
| 5 | trapezowy | mało nowej treści, tani po dodaniu b(y) |
| 6 | pierścieniowy | tylko w porównaniu, z napisem „to przekrój słupa lub pala” |
| – | korytowy, TT | odrzucić: σ i τ jak w teowniku o b_w równym sumie środników |

Skosy półek dwuteownika dodaj od razu jako pola z wartością 0. Bez nich pole katalogowego dźwigara SI jest wyraźnie zaniżone: skosy to 28% pola półki górnej i 44% dolnej `[policzone]` z wymiarów [Consolis][cons].

### 6.2. Schemat danych

```ts
export const zPrzekroj = z.discriminatedUnion('ksztalt', [
  z.object({ ksztalt: z.literal('prostokat'), b, h }),
  z.object({ ksztalt: z.literal('teowy'), bw, h, bf, hf, polka: z.enum(['gora', 'dol']) }),          // bez zmian
  z.object({ ksztalt: z.literal('dwuteowy'), h, bw, bg, hg, bd, hd, skosG: nieujemna, skosD: nieujemna }),
  z.object({ ksztalt: z.literal('skrzynkowy'), b, h, tw, tg, td, wspornik: nieujemna }),             // wysięg płyty górnej z każdej strony
  z.object({ ksztalt: z.literal('katowy'), bw, h, bf, hf, polka: z.enum(['gora', 'dol']), strona: z.enum(['lewa', 'prawa']), usztywniony: z.boolean() }),
  z.object({ ksztalt: z.literal('trapezowy'), bg, bd, h }),
  z.object({ ksztalt: z.literal('pierscieniowy'), D, t }),
]);
```

Nowe warianty nie psują zapisanych projektów, więc `wersja: 1` może zostać. Warunki do `superRefine`: hg + skosG + hd + skosD < h; bw ≤ min(bg, bd); 2·tw < b; tg + td < h; t < D/2; bf > bw. Wartości domyślne są w `przekroje.json`, pole `domyslny_przekroj`.

### 6.3. Czy pasy wystarczą

Tak, z jednym dodatkiem. Sprawdziłem zastąpienie skosów schodkami o tym samym polu `[policzone]`:

| Kształt | Pasów | Błąd I | Błąd M_Rd | Błąd τ ze schodków | Błąd τ z dokładnym b(y) |
|---|---:|---:|---:|---:|---:|
| trapez 240/360×500 | 8 | 0,04% | −0,05% | +2,4% | 0,00% |
| trapez 240/360×500 | 16 | 0,01% | −0,01% | +1,2% | 0,00% |
| pierścień 500/243 | 16 | 0,69% | 0,31% | −1,1% | −0,5% |
| pierścień 500/243 | 32 | 0,18% | 0,10% | −0,3% | −0,1% |

**Decyzja:** zostaw `Pasmo { y0, y1, b }` dla całek σ (zginanie, równowaga, faza I i II). Trapez 16 pasów, pierścień 32, skosy dwuteownika po 4. Do τ i rysunku dodaj dokładne `szerokosc(y)` i `obrys`. Zamknięte całki parabola-prostokąt dla szerokości zmiennej liniowo nie są potrzebne. Wpływu 32 pasów na czas przeliczania na żywo nie mierzyłem.

```ts
interface Geometria {
  pasma: readonly Pasmo[];                       // tylko do całek
  szerokosc(y: number): number;                  // beton, suma ścianek; do τ
  obrys: Punkt[]; otwor: Punkt[] | null;         // rysunek 2D i 3D
  srodniki: { z: number; b: number }[];          // 1, w skrzynce 2
  polki: { strona: Strona; y0: number; y1: number; wysiegi: number[] }[];
  bw: number; A: number; yc: number; I: number; u: number;
  rury(cOsi: number): Rura[][];                  // warianty z 2.6
}
```

### 6.4. Miejsca w kodzie, które dziś zakładają jeden środnik

| Plik | Problem po dodaniu kształtów |
|---|---|
| `sgn/skrecanie.ts`, `przekrojZastepczy` | bierze b_w × h jako przekrój lity. W skrzynce b_w = 2t_w da wynik bez sensu |
| `scena/geometrie.ts`, `obrys` i `dodajPrzekroj` | rysuje pas na środku, więc **skrzynka wyjdzie jako dwuteownik** |
| `scena/pola.ts`, `oporSkrecania` | t_ef z pola netto i b_w |
| `sgu/rysy.ts`, `zbrojenieMinimalne` | `pasma.length > 1` znaczy tam „ma półkę”. Trapez z 16 pasów zostanie źle rozpoznany; użyj `polki` |
| `sgu/ugiecia.ts`, `smuklosc` | szerokość ściskana ze skrajnego pasa; w pierścieniu będzie bliska zera |
| `sgn/konstrukcja.ts`, `zbrojenieMinimalne` | b_t liczone tylko dla `teowy` |
| `sgn/scinanie.ts`, `polaczeniePolki` | tylko `teowy` i tylko półka ściskana |
| `przekroj/geometria.ts`, `rozmiescPrety`; `scena/zbrojenie.ts`; `web/przekroj/uklad.ts` | pręty i strzemiona zawsze w szerokości b_w |

### 6.5. Pręty i strzemiona ogólnie

- **Dostępne miejsce:** funkcja `zakresyZ(y, odsuniecie)` zwraca odcinki, w których na wysokości y może leżeć pręt. Prostokąt i półka dają jeden odcinek, ścianki skrzynki dwa. Warstwa rozkłada pręty na te odcinki proporcjonalnie do długości, zaczynając od naroży.
- **`zGrupaPretow`:** dodaj `zasieg: 'srodnik' | 'polka'` z domyślnym `'srodnik'` (stare projekty bez zmian) i położenie `'obwod'` dla pierścienia. Przy `'bok'` bierz z = szerokość zewnętrzna na wysokości y / 2 − otulina, co obsłuży trapez.
- **`zStrefaStrzemion`:** `ramiona` niech znaczy „na jeden środnik”. Wtedy A_sw = ramiona × liczba środników × pole pręta, a w skrzynce do skręcania liczą się wszystkie ramiona jednej ścianki. Dla dzisiejszych kształtów nic się nie zmienia.
- **Zbrojenie półek:** nowe pole `polki: { srednica, rozstaw, zamkniete } | null`. Zasila 6.2.4 i decyduje, czy półka może brać udział w skręcaniu.
- **Obciążenie:** pole `poziom: 'gora' | 'dolna_polka'` przy sile i obciążeniu liniowym, do podwieszenia i mimośrodu.

### 6.6. Jak pokazać różnice na ekranie

1. **τ obok σ w panelu przekroju.** Trzecia kolumna o tej samej osi y co przekrój, odkształcenia i σ. Linia ciągła dla stanu bieżącego. Przełącznik „przed rysą / po rysie” zmienia parabolę ze skokiem w prostokąt V/(b_w·z). Na styku półki poziomy odcinek z dwiema liczbami i podpisem „ta sama siła, węższy beton”.
2. **Strzałki przepływu** na rysunku przekroju po włączeniu T: w skrzynce jedna pętla po obwodzie, w dwuteowniku małe pętle w każdym prostokącie. To najkrótsze wyjaśnienie różnicy zamknięty/otwarty.
3. **Porównanie dwóch przekrojów** pod tym samym obciążeniem: dwa przekroje w jednej skali obok siebie, pod nimi σ i τ na wspólnych osiach liczbowych, dalej pary słupków M_Rd, V_Rd, T_Rd, ugięcie, każda z różnicą w procentach. Wykresy M i V narysuj raz, z podpisem „takie same dla obu”.
4. **Przycisk „ten sam beton”** przy zmianie kształtu: program dobiera wymiary tak, by A zostało równe. Wzory: b_w = (A − pola półek)/(h − wysokości półek), skrzynka tak samo z t_w. Gdy wyjdzie b_w < 120 mm, zostaje 120 i komunikat.
5. **Gotowy przykład** z serii 12 m: prostokąt 99,6%, teowy 91%, teowy odwrócony 104%.

## 7. Luki

- Statystyki udziału kształtów: nie znaleziono.
- Tablic PCI z przekrojami RT i J dźwigarów AASHTO nie udało się otworzyć (serwer zwracał 404), więc nie ma ich w danych.
- Sprężenie, skurcz w ugięciach porównania i zginanie półek w poprzek są poza zakresem.
- Reguła wyboru wariantu skręcania z 2.6 jest moim wyprowadzeniem. Norma nie rozstrzyga, który podział brać.
- Minimalna grubość ścianki 150 mm i spadek J po zarysowaniu są `[z pamięci]`.

## 8. Skrypty

W `.tmp/09-przekroje/skrypty/`: `przekroj.py` (biblioteka), `test_bib.py` (kontrola na wzorach ścisłych i MES SOFiSTiK), `przyklady.py`, `porownanie.py`, `dodatki.py` (kątownik, schodki), `styk.py` (skok τ), `silnik.ts` (kontrola z silnikiem), `dane.py` (składa JSON i sprawdza granice). Wszystkie razem trwają kilka sekund.

[cons]: https://agluszko.v.prz.edu.pl/download/lzE1MDMwZwaxRxeRIiIUQQKlIIBCotEh4rGykAThcAHiIqSDM_F0MySG1WBig,vuBl0VLRQVPEY5WRI4HxMdUgJDXzsjQQgIBiNNA1JbTWFRGw/platwie_dzwigary_i_belki.pdf
[cons4]: https://www.consolis.pl/wp-content/uploads/2016/02/prefabrykacja-4.pdf
[poz]: https://pozbruk.pl/wp-content/uploads/2025/07/13.-KATALOG-SYSTEM-PREFABRYKOWANYCH-HAL-PRZEMYSLOWYCH.pdf
[sdr]: https://sdzelbet.pl/oferta/rygle-dachowe-do-hal/
[fhwa]: https://www.environment.fhwa.dot.gov/env_topics/historic_pres/post1945_engineering/this_bridge.aspx
[fhwabox]: https://www.environment.fhwa.dot.gov/env_topics/historic_pres/post1945_engineering/images/this_bridge05.jpg
[betard]: https://betard.pl/produkty/zerdzie-wirowane
[ped]: https://mjurkiewicz.weebly.com/uploads/2/5/1/8/25183076/wst%C4%99p_do_projektowania_konstrukcji_%C5%BCelbetowych_wg_pn-en_1992-1-1_2008_-_janusz_p%C4%99dziwiatr.pdf
[inz]: https://inzynierbudownictwa.pl/betonowe-obiekty-mostowe-o-rozpietosci-przesla-do-50-m-cz-i/
[dunn]: http://www.freestudy.co.uk/statics/beams/beam%20tut4.pdf
[ecp]: https://www.theconcreteinitiative.eu/images/ECP_Documents/Eurocode2_WorkedExamples.pdf
