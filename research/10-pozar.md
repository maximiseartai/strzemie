# 10. Odporność ogniowa belek żelbetowych: podstawa do zaprogramowania

Stan na 30.12.2026. Jednostki: mm, MPa, kN, kNm, °C, minuty.

**Wiarygodność:** `[sprawdzone]` = otworzyłem źródło. `[policzone]` = mój skrypt. `[wyprowadzone]` = wynika z normy lub mechaniki, ale norma nie ma tego wprost. `[z pamięci]` = bez źródła. `[wniosek]` = moja propozycja. Tag w nagłówku dotyczy całego punktu.

Dane: [pozar.json](dane/pozar.json), [przyklady-pozar.json](dane/przyklady-pozar.json).

## 0. Odpowiedź w skrócie

1. **Da się to policzyć w całości i na żywo.** Pole temperatury przez 240 minut pożaru, w 48 klatkach, liczy się w 30-57 ms w TypeScript. Zależy tylko od przekroju, więc przesuwanie obciążenia go nie przelicza.
2. **Model temperatury jest dokładny.** Na 48 odczytach z rysunku A.2 normy średnia różnica to 0,1°C, największa 8°C. Izotermy belek z rysunków A.5-A.8 leżą średnio 0,1 mm od normowych, najgorszy z 68 odczytów o 5,7 mm.
3. **Jedna metoda wystarczy na wszystkie kształty:** zsumować beton komórka po komórce, każdą z jej własną wytrzymałością. Dla zginania daje to samo co izoterma 500°C i metoda strefowa.
4. **Ścinania nie wolno pominąć.** W nowej belce programu (300×500) zginanie wystarcza na 154 minuty, a strzemiona tylko na 129.
5. **Tablica i obliczenie to dwie równoprawne drogi.** Ta sama belka ma z tablicy tylko R 60.
6. **Nowe warunki techniczne od 1.12.2026** nie zmieniają R dla klas budynku A-D. Nowe jest R 15 dla klasy E.
7. **Izoterma 500°C znika z nowej normy.** Metoda komórkowa jest zgodna z obiema wersjami, dlatego ją polecam.
8. **Polskiego wyboru krzywej przewodności nie znalazłem.** Różnica między dwiema rozsądnymi krzywymi to najwyżej 3°C w pręcie, więc nie blokuje to pracy.
9. **Nośność to nie to samo co wynik próby w piecu.** Z siedmiu prawdziwych prób obliczenie w dwóch wyszło za długie, w najgorszym wariancie o jedną trzecią. Dane tych prób są niepełne (rozdz. 7).

## 1. Wymagania i status norm

### 1.1. Norma `[sprawdzone]`

| Dokument | Status |
|---|---|
| PN-EN 1992-1-2:2008 | wycofana 17.05.2024, ale aktualna w ocenie zgodności do 31.03.2028 ([Komunikat PKN 10/2026][kom], poz. 18) |
| PN-EN 1992-1-2:2024-05 | druga generacja, wprowadza EN 1992-1-2:2023, tylko po angielsku ([karta PKN][pkn24]) |
| [Ap1:2010][ap1] | w tablicy 5.5 dla R 240, kolumna 3: a = 80, nie 70 |
| [Ap2:2016-09][ap2] | poprawia wzory k_s w 4.2.4.3 i 5.2(6). Kto przepisze wzory ze starszego druku, dostanie złe wyniki |
| NA:2010 | dwie strony, płatny. Treści nie otwierałem |

Wzory czytałem z [EN 1992-1-2:2004][en], a tablice sprawdziłem na obrazach stron. Decyzja: programuj wersję z 2008 r., a tam, gdzie nowa coś zmienia, wybierz wariant zgodny z obiema.

**Co zmienia druga generacja** ([CERIB][cerib], na podstawie wersji FprEN) `[sprawdzone]`:
- jedna krzywa przewodności zamiast dwóch;
- brak metody izotermy 500°C, zostaje ulepszona metoda strefowa;
- wzory na temperaturę zamiast wykresów;
- brak progu wilgotności przy odpryskiwaniu;
- parametrów krajowych 4 zamiast 18.

Czy zmieniły się tablice dla belek: nie znaleziono.

### 1.2. Warunki techniczne `[sprawdzone]`

[Dz.U. 2026 poz. 1579][wt26], w mocy od 1.12.2026. Porównałem z [tekstem z 2022 r.][wt22].

| Klasa budynku | R belki w głównej konstrukcji | Dawniej | R konstrukcji dachu |
|---|---:|---:|---:|
| A | 240 | 240 | 30 |
| B | 120 | 120 | 30 |
| C | 60 | 60 | 15 |
| D | 30 | 30 | brak |
| E | **15** (nowe) | brak | brak |

Klasa budynku mieszkalnego i użyteczności publicznej, § 223 ust. 2:

| Wysokość | ZL I | ZL II | ZL III | ZL IV | ZL V |
|---|---|---|---|---|---|
| niski | B | B | C | D | C |
| średniowysoki | B | B | B | C | B |
| wysoki | B | B | B | B | B |
| wysokościowy | A | A | A | B | A |

- **Bez wymagań** (§ 224): między innymi dom jednorodzinny do 3 kondygnacji nadziemnych.
- **R 15 dla klasy E** nie dotyczy budynków z tryskaczami i stref produkcyjnych do 500 MJ/m².
- **Tryskacze** (§ 225): w budynku niskim i średniowysokim klasa o jedną niższa, poza ZL II. W wysokościowym do 200 m wystarczy R 180.
- **Belka stropowa** spełnia też kryteria stropu, § 227, przypis 3. Belka dachowa: osobna kolumna.
- **Stare sprawy** (§ 394): gdy wniosek o pozwolenie jest sprzed 1.12.2026, obowiązują warunki z 2002 r.
- Tabela dla budynków produkcyjnych (PM) jest w `pozar.json`.

R 90 nie wynika z żadnej klasy budynku. Zostaje na liście, bo bywa w umowach i w innych krajach `[wniosek]`.

## 2. Metoda tabelaryczna `[sprawdzone]`

Każda para to najmniejsza szerokość b i najmniejsza odległość **osi** pręta od powierzchni a. To nie jest otulina.

| | Swobodnie podparta, tablica 5.5 | Ciągła, tablica 5.6 | Środnik b_w, klasa WA |
|---|---|---|---:|
| R 30 | 80/25, 120/20, 160/15, 200/15 | 80/15, 160/12 | 80 |
| R 60 | 120/40, 160/35, 200/30, 300/25 | 120/25, 200/12 | 100 |
| R 90 | 150/55, 200/45, 300/40, 400/35 | 150/35, 250/25 | 110 |
| R 120 | 200/65, 240/60, 300/55, 500/50 | 200/45, 300/35, 450/35, 500/30 | 130 |
| R 180 | 240/80, 300/70, 400/65, 600/60 | 240/60, 400/50, 550/50, 600/40 | 150 |
| R 240 | 280/90, 350/80, 500/75, 700/70 | 280/75, 500/60, 650/60, 700/50 | 170 |

Tablica 5.7 (belka ciągła, przy pierwszej podporze pośredniej b i b_w): R 120 → 220, R 180 → 380, R 240 → 480. Obowiązuje, gdy skrajna podpora nie przenosi momentu **i** V_Ed > 2/3 V_Rd,max.

Klasy WA, WB, WC to wybór krajowy. Polskiego nie znam, więc przyjmij WA, najostrzejszą.

### Reguły do kodu

| Reguła | Wzór | Punkt |
|---|---|---|
| kilka warstw | a_m = ΣA_si·a_i / ΣA_si, a_i do najbliższej nagrzewanej powierzchni | 5.2(15) |
| pojedynczy pręt | a ≥ wartość dla R 30 (jedna warstwa) albo a ≥ a_m/2 (kilka) | 5.2(17) |
| pręt narożny, jedna warstwa | a_sd = a + 10, gdy b ≤ szerokość z kolumny 4 (5.5) lub 3 (5.6) | 5.6.1(8) |
| interpolacja | liniowo między parami w wierszu | 5.2(12) |
| inne wykorzystanie stali | Δa = 0,1·(500 − T_cr), gdy 350 < T_cr < 700 | 5.2(7), (8) |
| bardzo wysokie wykorzystanie | b ≥ b_min + 0,8·(400 − T_cr), gdy T_cr < 400 | 5.2(10) |
| ciągła | redystrybucja najwyżej 15%, inaczej tablica 5.5 | 5.6.3(2) |
| ciągła od R 90 | A_s(x) ≥ A_s(0)·(1 − 2,5x/l_eff) do x = 0,3·l_eff | 5.6.3(3) |
| dwuteowa | d_eff = d_1 + 0,5·d_2 ≥ b_min | 5.6.1(5) |
| dwuteowa, szeroka stopka | gdy b > 1,4b_w i b·d_eff < 2b_min²: a_eff = a·(1,85 − d_eff/b_min·√(b_w/b)) ≥ a | 5.6.1(6) |
| dwuteowa ciągła | 2h od podpory: b_w ≥ b_min z kolumny 2 tablicy 5.6 | 5.6.3(5) |
| cztery strony | h ≥ b_min i A_c ≥ 2b_min² | 5.6.4 |
| a ≥ 70 | siatka przypowierzchniowa ø4 co 100 | 4.5.2(2) |
| beton C55 i wyżej | a·k, szerokość + 2(k − 1)a; k = 1,1 (C55-C60), 1,3 (C70-C80) | 6.4.3 |

T_cr odczytaj z krzywej 5.1 dla σ_s,fi/f_yk = (E_d,fi/E_d)·(A_s,req/A_s,prov)/γ_s.

- Tablice zaczynają się od R 30. Dla R 15 użyj wiersza R 30 albo policz.
- Gdy tablica jest spełniona, norma nie wymaga sprawdzania ścinania, skręcania, zakotwienia ani odpryskiwania, 5.1(3) i (4).
- Skrzynki tablice nie obejmują. Tam tylko obliczenie.

**Kontrola tablic** `[policzone]`. Dla belki 300×600 z 3ø20 i obciążenia 0,7 obliczenie daje 91 minut przy a = 40 (tablica: R 90) i 122 przy a = 50 (tablica: R 120 dopiero od a = 55). Wyjątek to szerokie belki z małą liczbą prętów: przy 400/35 i R 90 narożny pręt ma 681°C, a trzem prętom zostaje razem 48% wytrzymałości, choć tablica zakłada 60%. Pokaż wtedy oba wyniki.

## 3. Obciążenie w pożarze

```
E_d,fi = ΣG_k + ψ_fi·Q_k,1 + Σψ_2,i·Q_k,i          γ_c,fi = γ_s,fi = 1,0
```

- EN 1991-1-2, 4.3.1(2) zaleca ψ_2, ale pozwala krajowi wybrać ψ_1 `[sprawdzone]`. Polska wybrała **ψ_1**, według [INBEPO, s. 9][inb] `[sprawdzone, źródło wtórne]`. Samego NA nie otwierałem. ψ_1 jest ostrzejsze, więc to bezpieczny wybór.
- Pożar nie zwiększa sił. Obciążenie z chwili t = 0 działa przez cały pożar, 2.4.2 `[sprawdzone]`.
- Uproszczenie η_fi = 0,7 nie jest potrzebne, bo silnik i tak ma kombinacje.

Prawdziwe η_fi = E_d,fi/E_d przy 6.10a/b `[policzone]`:

| Q/G | mieszkanie, biuro | sklep, sala | magazyn | śnieg |
|---|---:|---:|---:|---:|
| 0 | 0,74 | 0,74 | 0,74 | 0,74 |
| 0,5 | 0,66 | 0,71 | 0,69 | 0,58 |
| 1 | 0,57 | 0,64 | 0,67 | 0,45 |
| 2 | 0,48 | 0,58 | 0,64 | 0,34 |

Przy samym ciężarze stałym η_fi przekracza 0,7, na którym oparto tablice. Dlatego regułę z T_cr trzeba stosować w obie strony.

## 4. Temperatura w przekroju

### 4.1. Równania `[sprawdzone]`

| Wielkość | Wzór | Źródło |
|---|---|---|
| gaz | θ_g = 20 + 345·log₁₀(8t + 1) | [EN 1991-1-2][en1], (3.4) |
| strumień na powierzchni | 25·(θ_g − θ) + 0,7·5,67e-8·((θ_g + 273)⁴ − (θ + 273)⁴) | 3.1, 3.2.1 oraz EN 1992-1-2, 2.2(2) |
| góra nienagrzewana | 9·(20 − θ) | 3.1(5) |
| λ dolna | 1,36 − 0,136(θ/100) + 0,0057(θ/100)² | 3.3.3 |
| λ górna | 2 − 0,2451(θ/100) + 0,0107(θ/100)² | 3.3.3 |
| λ z 2023 r. | górna do 140°C, potem 5,324 − 0,02604θ, od 160°C dolna | [CERIB][cerib], (5.1a-c) |
| c_p | 900 → 1000 → 1100 J/kgK, szczyt 1470 między 100 i 115°C przy wilgotności 1,5% | 3.3.2 |
| ρ | 2300, spada do 88% w 1200°C | 3.3.2(3) |

Zbrojenie w polu temperatury wolno pominąć, 4.3.2(4). Pręt ma temperaturę betonu w swojej osi.

**Która λ.** Norma zostawia to krajowi. Szukałem polskiego wyboru w bezpłatnych poprawkach PKN, dokumentacji SCIA i SPECBUD oraz kilku polskich artykułach i **nie znalazłem**. Przyjmij dolną: na niej oparto załącznik A, a norma pisze, że lepiej pasuje do pomiarów w betonie. Górna pochodzi z prób konstrukcji zespolonych.

Belka 300×600, pręt narożny 45/45 / środkowy 150/45 `[policzone]`:

| Założenie | R 30 | R 60 | R 90 | R 120 |
|---|---|---|---|---|
| **dolna, wilgotność 1,5%** | 214/127 | 428/265 | 567/371 | 667/459 |
| krzywa z 2023 r. | 215/128 | 428/263 | 567/372 | 667/461 |
| górna | 261/157 | 471/304 | 602/413 | 696/503 |
| wilgotność 0% | 235/144 | 442/282 | 578/388 | 676/475 |
| wilgotność 3% | 192/114 | 414/250 | 556/356 | 658/444 |

### 4.2. Algorytm

Metoda objętości skończonych, krok jawny. Trzy pomysły, które robią ją prostą i szybką `[wyprowadzone]`:

1. **Stan węzła to entalpia** H = ∫ρc dT, nie temperatura. Szczyt ciepła parowania wody nie ucieknie między krokami.
2. **Przewodzenie liczy się na Φ = ∫λ dT.** Strumień między węzłami to g·(Φ_j − Φ_i), a g zależy tylko od geometrii.
3. **Węzły leżą na powierzchni**, więc temperatura powierzchni jest znana od razu.

```
tablice T(H) i Φ(H), 8192 punkty, równy krok          odczyt = jedno indeksowanie
dla każdej komórki betonu: ćwiartki objętości do 4 węzłów, przewodności g do 4 krawędzi
dla każdej ściany bez sąsiada: L do 2 węzłów (ogień, zimna góra albo nic)
powtarzaj:  Q_i = Σ g·(Φ_j − Φ_i) + L_ogień·q(θ_g, T_i) + L_zimna·9·(20 − T_i)
            H_i += dt·Q_i/V_i
dt = 0,9 · min_i  V_i·(ρc)_min / (λ_max·Σg + h_max·L_i),    h_max = 25 + 4·0,7·σ·1473³
```

- **Kształty.** Maska „czy komórka jest betonem” wystarcza dla prostokąta, teownika, dwuteownika i skrzynki. Pasy z research/09 pasują wprost, trapez i skosy wyjdą schodkami.
- **Symetria.** Licz połowę przekroju.
- **Szeroka półka.** Utnij ją 150 mm od środnika. Dalej temperatura nie zmienia się w poprzek.
- **Skrzynka.** Ściany pustej komory nie wymieniają ciepła. Promieniowanie w komorze pominięte, więc górna płyta jest w modelu za chłodna.
- **Belka z trzech stron.** Prostokąt ma górę pod stropem, więc przyjmij ją jako nienagrzewaną. Różnica między odpływem 9 W/m²K a izolacją jest widoczna tylko przy górze.

Prototyp: `.tmp/10-pozar/skrypty/pozar.ts` (kod dla silnika) i `cieplo.py` (niezależna wersja do sprawdzania). Dają te same temperatury z dokładnością do 0,5°C.

### 4.3. Dowód `[policzone]`

| Sprawdzenie | Wynik |
|---|---|
| rozwiązanie ścisłe, półprzestrzeń z konwekcją | błąd 1,2 / 0,5 / 0,15°C dla siatki 10 / 5 / 2,5 mm |
| drugi integrator (niejawny BDF, bez entalpii) | różnica do 0,5°C przez 240 minut |
| siatka 20 / 10 / 5 mm wobec 2,5 mm, w prętach | do 16,5 / **0,7** / 0,1°C |
| krok 3 s wobec 1 s | do 0,13°C |
| rysunek A.2, płyta 200, 48 odczytów | średnio +0,1°C, od −4,6 do +8,1 |
| rysunki A.5-A.8, belki 160×300 i 300×600, 68 odczytów | średnio 0,12 mm i −0,2°C, odchylenie standardowe 9°C |
| te same rysunki z λ górną | średnio +26°C, czyli pasuje dolna, tak jak pisze norma |
| belka JRC w ANSYS, 120 minut | naroże 679 wobec 679, środek 501 wobec 500 |

Izoterma 500°C, głębokość w mm:

| Belka | Czas | bok: norma / program | spód: norma / program |
|---|---:|---|---|
| 300×600 | 60 | 21,3 / 21,3 | 22,2 / 21,5 |
| 300×600 | 90 | 29,7 / 29,6 | 30,5 / 30,8 |
| 300×600 | 120 | 34,5 / 36,9 | 40,8 / 40,5 |
| 160×300 | 60 | 22,6 / 22,0 | 27,9 / 27,3 |
| 160×300 | 90 | 34,9 / 34,0 | 49,5 / 49,0 |

**Decyzja: siatka 10 mm**, krok ok. 7 s z warunku stateczności.

### 4.4. Czas liczenia `[policzone]`

Node 24, Apple M4 Max, komputer obciążony innymi zadaniami. Pole 240 minut, 48 klatek co 5 minut:

| Przekrój | Węzłów | Siatka 10 mm | Siatka 5 mm |
|---|---:|---:|---:|
| prostokąt 300×600 | 976 | 36 ms | 284 ms |
| teowy 250/2611×400 | 1189 | 30 ms | 213 ms |
| dwuteowy 400/140×900 | 1911 | 39 ms | 311 ms |
| skrzynka 600×900 | 2821 | 57 ms | 487 ms |

Nośność w 48 klatkach dla jednego przekroju zbrojenia: poniżej 1 ms. Na słabszym laptopie lub telefonie będzie wolniej, nie mierzyłem.

## 5. Materiały w ogniu `[sprawdzone]`

Pełne tabele, także ε_c1, ε_cu1, f_sp i C55-C90, są w `pozar.json`.

| °C | beton krzem. | beton wap. | stal na gorąco | stal na zimno | strzemiona i pręty ściskane |
|---:|---:|---:|---:|---:|---:|
| 200 | 0,95 | 0,97 | 1,00 | 1,00 | 0,90 |
| 300 | 0,85 | 0,91 | 1,00 | 1,00 | 0,80 |
| 400 | 0,75 | 0,85 | 1,00 | 0,94 | 0,70 |
| 500 | 0,60 | 0,74 | 0,78 | 0,67 | 0,57 |
| 600 | 0,45 | 0,60 | 0,47 | 0,40 | 0,34 |
| 700 | 0,30 | 0,43 | 0,23 | 0,12 | 0,10 |
| 800 | 0,15 | 0,27 | 0,11 | 0,11 | 0,08 |

- **Klasa N czy X.** Norma zaleca N, a X tylko z dowodem z badań. Przyjmij N.
- **Na gorąco czy na zimno.** Różnica jest duża: przy 700°C 23% wobec 12%. Domyślnie B500A na zimno, reszta na gorąco `[z pamięci]`. To musi być pole do zmiany.
- **Druga krzywa stali.** Pręty ściskane, strzemiona i pręty o odkształceniu poniżej 2% mają niższą krzywą (ostatnia kolumna), 4.2.4.3.
- **Beton rozciągany:** k = 1 − (θ − 100)/500 do 600°C, 3.2.2.2.
- **C55 i wyżej:** osobne krzywe, tablica 6.1N. Dla C70 zostaje tylko 75% już przy 100°C.

### Odpryskiwanie (spalling)

| Sytuacja | Norma z 2008 r., 4.5 i 6.2 | Norma z 2024 r., rozdz. 10 |
|---|---|---|
| tablica spełniona | nie sprawdzaj | nie sprawdzaj, gdy f_ck < 70 |
| X0, XC1 | przyjmij, że nie wystąpi | nie sprawdzaj, gdy f_ck < 70 i pył krzemionkowy < 6% |
| wilgotno, ponad ok. 3% wody | policz belkę bez otuliny na jednym pręcie | brak progu; ocena tylko w środowisku nasyconym wodą |
| C70 i wyżej | C90: siatka, włókna, osłona albo beton zbadany | ocena albo włókna 2 kg/m³ |

**Co ma robić program** `[wniosek]`:
- XC1 i X0, do C60: nic.
- Inna ekspozycja: policz drugi raz bez jednego pręta narożnego i pokaż gorszy wynik. Pomiń to przy b > 400 i ponad 8 prętach rozciąganych, 4.5.1(5).
- C70 i wyżej: uwaga „dodaj włókna polipropylenowe 2 kg/m³”.

## 6. Nośność w pożarze

### 6.1. Zginanie: jedna metoda zamiast czterech

Metoda komórkowa `[wyprowadzone]` z 4.2.4 i 6.1:

```
F_s = Σ A_si·f_yk·k_s(θ_i)
idź od krawędzi ściskanej, sumuj f_ck·k_c(θ)·dA, aż zrównoważysz F_s
M_Rd,fi = F_s · odległość środków obu sił
```

Belka 300×600 C30, 3ø20 dołem i 4ø20 górą `[policzone]`, M w kNm:

| | izoterma 500 | strefowa | **komórkowa** | z odkształceniami |
|---|---:|---:|---:|---:|
| R 60, dół rozciągany | 238 | 238 | **238** | 235 |
| R 120, dół rozciągany | 126 | 126 | **126** | 125 |
| R 60, nad podporą | 306 | 309 | **310** | 307 |
| R 120, nad podporą | 279 | 288 | **287** | 284 |
| R 240, nad podporą | 180 | 203 | **197** | 194 |

- W przęśle decyduje stal, więc metoda nie ma znaczenia.
- Nad podporą ściskany jest gorący dół. Izoterma 500°C jest tu ostrzejsza o 1-9%. Do notki pokaż ją jako wartość kontrolną.
- **Mocno zbrojona belka to wyjątek.** Gdy pręty nie osiągną 2% odkształcenia, komórkowa zawyża nośność. W belce Lund E.1b (4909 mm² na przekrój 300×500) o 22% przy R 60. Wtedy użyj metody z odkształceniami: przekrój płaski, ε całkowite = termiczne + od naprężenia, krzywe z rys. 3.1 i 3.3.
- Izoterma 500°C wymaga b ≥ 90 / 120 / 160 / 200 / 280 dla R 60 / 90 / 120 / 180 / 240.

### 6.2. Belka ciągła

W pożarze moment przechodzi z gorącego przęsła na podpory, gdzie górne pręty są chłodne. Warunek dla przęsła `[sprawdzone]`, E.3 i [JRC 2014][j14], s. 168:

```
M_Rd,fi,przęsło + (M_Rd,fi,lewa + M_Rd,fi,prawa)/2 ≥ q_fi·l²/8
```

Ogólnie, dla dowolnego obciążenia `[wyprowadzone]`: znajdź momenty podporowe w granicach ich nośności, przy których cały wykres mieści się między −M_Rd,fi,góra(x) i M_Rd,fi,dół(x). Górne pręty muszą sięgać dalej niż na zimno, bo punkt zerowy momentu się przesuwa. Zakotwienie w pożarze: l_bd,fi = (γ_s/1,0)·(1,0/γ_c)·l_bd, czyli 0,82·l_bd (E.5).

Załącznik E daje to samo ze wzoru na proporcję M_Ed. Silnik ma dokładniejsze pole temperatury, więc zostaw go tylko jako kontrolę.

### 6.3. Ścinanie i skręcanie, załącznik D `[sprawdzone]`

1. Przekrój zredukowany jak przy zginaniu. Dla V_Rd,max i skręcania b_fi z izotermy 500°C.
2. Temperatura strzemienia w punkcie P: tam, gdzie strzemię przecina górę efektywnej strefy rozciąganej, h_c,ef = min(2,5(h − d); (h − x)/3; h/2).
3. f_ywd,fi = k_s·f_yk z niższej krzywej stali.
4. Dalej wzory z EN 1992-1-1, z tym samym kątem θ co na zimno.

Norma zastrzega, że te metody nie są w pełni sprawdzone, a zniszczenia przez ścinanie w pożarze są bardzo rzadkie. Mimo to w [przykładzie JRC][j12] belka nie spełnia R 120 właśnie przez strzemiona: 64 < 69,3 kN.

**Nowa belka programu, 300×500, 6 m** `[policzone]`: M_Ed,fi = 93 kNm wyczerpuje się po 154 minutach. Strzemiona co 300 mm w x = 1,5 m wyczerpują się po 129. Wynik: ok. 125 minut.

## 7. Przykłady z publikacji

23 rekordy w `przyklady-pozar.json`: 21 zgodnych w przyjętej tolerancji, 2 to prawdziwe próby bez oceny. Tolerancje ustawiłem sam, są przy każdym rekordzie.

| Przykład | Źródło | Program | Różnica |
|---|---:|---:|---:|
| [JRC 2012][j12], przęsło R 120 | 46 kNm | 47,7 | +3,7% |
| JRC 2012, podpora pośrednia / skrajna | 123,8 / 101,3 | 122,9 / 100,9 | −0,7 / −0,4% |
| [JRC 2014][j14], przęsło, stal na zimno | 36 | 36,5 | +1,4% |
| JRC 2014, podpora pośrednia / skrajna | 130 / 101 | 122,9 / 100,9 | −5,5 / −0,1% |
| JRC 2012, strzemiona, V_Rd,s,fi | 64 kN | 64,0 | 0% |
| JRC 2012, tablica 5.6 | R 90 | R 90 | zgodne |
| JRC 2014, η_fi | 0,65 | 0,648 | −0,3% |
| [CERIB 2011][c11], przęsło | 121,0 | 127,2 | +5,1% |
| CERIB 2011, podpory | 206,6 / 172,6 | 206,2 / 170,5 | −0,2 / −1,2% |
| CERIB 2011, tablica 5.6 | R 120 | R 120 | zgodne |
| [Lund][lund], 4 prostokąty, R 30-R 120 | 211-1262 | 187-1264 | +0,9 do −12,9% |
| Lund E.2, temperatury ze źródła | 703 / 683 / 600 / 472 | 704 / 682 / 600 / 473 | do 0,2% |
| Lund, teowy, R 30-R 120 | 907-731 | 907-754 | 0 do +3,1% |
| Lund, wąskie belki 160 i 200 | 45 / 22 | 43,3 / 23,3 | −3,8 / +5,9% |

**Uwagi:**
- Tolerancję dla Lund ustawiłem na 15%, bo tamten program przyjmował inną przewodność i dawał pręty chłodniejsze o ok. 25-55°C. Po podstawieniu ich temperatur nośność zgadza się co do 0,2%.
- JRC 2014 ma przy stali k_s = 0,65 i 0,18. To kolumna stali na zimno, choć źródło tego nie pisze.
- Ta sama belka JRC ma w dwóch wydaniach różne b_fi: 180 i 160 mm.
- W Lund tabela temperatur belki E.1 jest skopiowana z belki E.2.
- W punkcie P strzemienia mam 580°C, a JRC 547. Z moją temperaturą nośność strzemion spadłaby do 53 kN.

**Próby w piecu:**

| Belka | Próba | Obliczenie |
|---|---|---|
| 200×600, 3ø22, obciążona do 26% ([Kodur][kod] za Dotreppe i Franssenem) | 120 min | 159 min, z ciężarem własnym 141 |
| 150×450, 4ø12, a = 31 ([ITB][itb]) | ugięcie L/30 po 73 min, pręty 528°C po 60 min | 52 min, 606°C, bez tynku |

W pierwszej obliczenie jest po **niebezpiecznej** stronie. Dane są niepełne: źródło nie mówi, czy 26% obejmuje ciężar własny, a wytrzymałości pochodzą z listu od autora. Model autorów dał 145 minut z nośności i 123 z ugięcia. W drugiej tynk chronił belkę przez pierwsze 9 minut, więc obliczenie jest ostrzejsze.

Pięć dalszych prób zestawili [Feng i in. 2026][feng]. Średnic prętów nie podają, więc przyjąłem trzy pręty i dwa położenia osi: otulina + 10 i otulina + 18 mm `[policzone]`:

| Belka | Obciążenie | Próba | Obliczenie |
|---|---:|---:|---:|
| 200×400, otulina 35 | 0,5 | 124 min | 108-126 |
| 200×400, otulina 45 | 0,5 | 148 | 131-148 |
| 200×400, otulina 35 | **0,7** | **78** | **87-104** |
| 200×350, otulina 30, 1% zbrojenia | 0,6 | 108 | 85-103 |
| 200×350, otulina 30, 2% zbrojenia | 0,55 | 98 | 91-109 |

Trzy próby mieszczą się w przedziale, czwarta trwała dłużej niż obliczenie. Dla mocno obciążonej belki obliczenie jest o 12-33% za długie, czyli po niebezpiecznej stronie. To dane z drugiej ręki, więc nie ma ich w JSON.

**Wniosek:** wynik opisuj jako „nośność wystarcza na ok. … minut”, nie „belka przetrwa … minut w piecu”.

## 8. Jak to pokazać

### 8.1. Inne programy

| Program | Co pokazuje |
|---|---|
| [FEM-Design][fem] | jawny solver nieliniowy, izoterma 500 i strefowa, pole temperatury |
| [IDEA StatiCa][idea] | siatka na przekroju, pole temperatury w chwili R, dalej analiza nieliniowa |
| [SPECBUD][spec] | temperatury prętów i przekrój zredukowany metodą izotermy 500 |

FEM-Design i IDEA StatiCa opisują stan na końcu wymaganego czasu. W przeczytanych opisach nie trafiłem na suwak czasu ani wykres spadku nośności `[sprawdzone]`, ale samych programów nie uruchamiałem. To jest miejsce, w którym Strzemię może być czytelniejsze.

### 8.2. Co widać w prawdziwych próbach `[sprawdzone]`

Filmu z obciążoną belką w piecu nie znalazłem, choć szukałem trzema zapytaniami, w tym po samym YouTube. Zostają zdjęcia i dzienniki prób:

- **Belki 350 mm szerokości z prętami z włókien** ([Abbasi i Hogg][gfrp]; pręty inne niż stalowe, więc czasy nie dotyczą żelbetu): 12-25 min drobne odpryski w narożach, 75-80 min podłużne rysy i płomienie z rys, potem duże kawałki betonu, na końcu rysa 35 mm wokół całego przekroju.
- **ITB**: tynk bez siatki odpadał dużymi płatami w pierwszych 10 minutach.
- **[Belki na palenisku, bez obciążenia][nat]**: po 3 i 6 godzinach bez dużych pęknięć, z płytkimi odpryskami na bokach.

**Co z tego dla rysunku:** pierwsze niszczą się naroża od dołu, dokładnie tam, gdzie leżą skrajne pręty. To najważniejszy obraz dla początkującego.

### 8.3. Widok

1. **Suwak czasu 0-240 minut** z dwoma znacznikami: „wymagane 60” i „koniec nośności 125”. Startuje na wymaganym czasie.
2. **Przekrój** z mapą temperatury i jedną linią 500°C. Przy każdym pręcie jego temperatura i ile procent siły zostało.
3. **Bryła 3D**: temperatura na płaszczyźnie cięcia, beton powyżej 500°C półprzezroczysty, pręty zabarwione resztą wytrzymałości. Temperatura jest taka sama na całej długości, więc to jeden obraz powielony wzdłuż belki.
4. **Jeden wykres**: nośność spada, pozioma linia to potrzebna siła. Miejsce przecięcia to wynik.

Zakres kolorów stały, 20-1200°C, żeby klatki dało się porównać. To mapa danych, więc gradient legendy jest dozwolony. Suwak zmienia obraz od razu, bez animacji.

## 9. Istniejąca belka z za małą otuliną

Kolejność od najtańszego `[wniosek]`:

1. **Policz zamiast czytać tablicę.** Nowa belka programu zyskuje w ten sposób z R 60 na ok. 125 minut.
2. **Wstaw prawdziwe obciążenie i pole prętów.** Zmniejszenie wykorzystania z 0,7 do 0,5 daje belce 300×600 z a = 40 dodatkowe 24 minuty `[policzone]`.
3. **Belka ciągła:** uwzględnij górne pręty.
4. **Dopiero potem osłona.**

Osłony opisuje się grubością równoważną betonu ε według EN 13381-3 `[sprawdzone]`:

| Osłona | Równoważnik betonu | Uwagi |
|---|---|---|
| tynk gipsowy lekki 21,6 mm **na siatce stalowej** | 2,2-3,3 mm na 1 mm, dla belek 75% tego | trzymał 355 min ([ITB][itb]) |
| tynk bez siatki | 1:1, tylko do R 30 | odpadał po 8-33 min, na belce po 9 |
| płyty z wełny skalnej 150 kg/m³ | z tabel producenta | [Rockwool][rock]: T_kr = 500°C dla R 30 i R 60, 450°C dla R 120 i R 240, b ≥ 150 |

Ile daje osłona, belka 200×400, a = 30, czas do spadku siły prętów do 60% `[policzone]`:

| ε | 0 | 10 | 20 | 30 mm |
|---|---:|---:|---:|---:|
| minuty | 61 | 86 | 115 | 147 |

**W programie:** jedno pole „osłona, równoważna grubość betonu”. Pole temperatury licz dla przekroju powiększonego o ε z nagrzewanych stron, a tej warstwy nie wliczaj do nośności. Program może też odwrócić pytanie: „brakuje osłony równej 20 mm betonu”. Nazwy produktów i grubości płyt zostaw producentowi.

## 10. Rekomendacja

### 10.1. Kolejność

| | Co | Dlaczego teraz |
|---:|---|---|
| 1 | wymagane R, kombinacja pożarowa, tablice 5.5-5.7 z regułami | mało kodu, a projektant dostaje odpowiedź zgodną z normą |
| 2 | pole temperatury i zginanie metodą komórkową, belka swobodnie podparta i ciągła | daje czas w minutach i cały obraz 3D |
| 3 | ścinanie i skręcanie z załącznika D | bez tego krok 2 zawyża czas (129 zamiast 154) |
| 4 | widok z suwakiem czasu | potrzebuje kroków 2 i 3 |
| 5 | osłona i podpowiedź, ile brakuje | mało kodu po kroku 2 |
| 6 | metoda z odkształceniami dla belek mocno zbrojonych, odpryskiwanie, C55-C90 | rzadsze przypadki; do tego czasu pokazuj uwagę |

Nie wydawaj kroku 2 bez kroku 3. Pożary naturalne, ugięcie w pożarze i siły od wydłużenia belki zostaw na później.

### 10.2. Dane wejściowe

Pożar jest domyślnie wyłączony (`null`), zgodnie z zasadą z `docs/INTERFEJS.md`, że ta grupa pojawia się dopiero po włączeniu. Po włączeniu są dwa pola, reszta w miejscu dla specjalisty. Stare projekty działają bez zmian.

```ts
export const zPozar = z.object({
  /** Wymagana klasa R, min. null = brak wymagania, program podaje sam czas. */
  wymagana: z.union([z.literal(15), z.literal(30), z.literal(60), z.literal(90), z.literal(120), z.literal(180), z.literal(240)]).nullable(),
  /** trzy = góra pod stropem. */
  strony: z.enum(['trzy', 'cztery']),
  // dalej tylko poziom 3
  kruszywo: z.enum(['krzemionkowe', 'wapienne']),
  /** null = z gatunku stali. */
  stalNaZimno: z.boolean().nullable(),
  /** Osłona jako równoważna grubość betonu, mm. */
  oslona: nieujemna,
});
// w zProjekt:  pozar: zPozar.nullable().default(null)
// po włączeniu: { wymagana: null, strony: 'trzy', kruszywo: 'krzemionkowe', stalNaZimno: null, oslona: 0 }
```

- `wymagana` zaczyna od `null`, bo program nie zna budynku. Dom jednorodzinny często nie ma wymagań. Wtedy program podaje sam czas.
- Pomoc przy wyborze: „rodzaj budynku i wysokość” → klasa → R, z tabeli w `pozar.json`.
- λ, wilgotność i ψ_fi to stałe w kodzie, widoczne w śladzie, nie pola.

### 10.3. Funkcje i wyniki

Osobny moduł, wołany obok `analizuj`, nie w środku.

```ts
// pozar/materialy.ts   kBetonu(T, beton, kruszywo), kStali(T, rodzaj, krzywa: 'rozciagany' | 'niska')
// pozar/pole.ts        poleTemperatury(geometria, pozar): PoleTemperatury      zapamiętane, zależy tylko od przekroju i pożaru
// pozar/tablice.ts     klasaZTablicy(model, sekcja, obwiednia, slad?): { klasa: number | null; brakuje: string }
// pozar/nosnosc.ts     nosnoscPozar(model, sekcja, pole, nrChwili): { MRdDol; MRdGora; VRds; VRdmax; TRd }
// statyka/kombinacje.ts  obwiedniaPozaru(model, przypadki): Obwiednia           G + psi1·Q1 + psi2·Qi
// pozar/index.ts       pozar(model, przypadki): Pozar

export interface PoleTemperatury {
  /** Połowa przekroju, z od osi symetrii, y od spodu, mm. */
  z: Tablica; y: Tablica;
  /** Minuty: 5, 10, … 240. */
  czasy: Tablica;
  /** °C, jedna tablica na chwilę, indeks nrY·z.length + nrZ. NaN poza betonem. */
  T: Float32Array[];
}
export interface ChwilaPozaru {
  t: number;
  /** °C i reszta wytrzymałości 0..1, jak `projekt.zbrojenie.prety`, potem numer pręta. */
  temperaturaPretow: Tablica[]; resztaStali: Tablica[];
  nosnosci: Pick<Nosnosci, 'MRdDol' | 'MRdGora' | 'VRd' | 'TRd'>;
}
export interface Pozar {
  pole: PoleTemperatury;
  sily: Obwiednia;
  chwile: ChwilaPozaru[];
  /** Minuty do wyczerpania nośności. 240 = co najmniej 240. */
  czas: number;
  przyczyna: 'zginanie' | 'scinanie' | 'skrecanie';
  x: number;
  klasaZTablicy: number | null;
  sprawdzenia: Sprawdzenie[];
  uwagi: Uwaga[];
}
```

- `Sprawdzenie.grupa` dostaje wartość `'pozar'`, warunek `'min'`, jednostka `min`, granica = wymagane R.
- **Kiedy spełnione:** gdy spełnia tablica **albo** obliczenie, bo norma traktuje je jako równoprawne, 4.1(1). Opis mówi, która droga wystarczyła.
- Czas między klatkami: interpolacja liniowa wykorzystania, wynik w dół do 5 minut.
- Gdy beton nie zrównoważy stali, nośność to 0, nie NaN.
- Przeliczanie: zmiana obciążenia lub prętów → tylko nośności. Zmiana wymiarów, osłony albo stron → pole, 30-60 ms. Podczas przeciągania wymiaru pokaż poprzedni obraz i przelicz po puszczeniu.

### 10.4. Testy

1. Temperatury: 116 odczytów z załącznika A w `pozar.json`, granica ±10°C średnio i ±30°C pojedynczo. ANSYS: 679 i 500 ± 5°C.
2. Nośności: rekordy ze statusem `zgodny` w `przyklady-pozar.json`, z ich tolerancją.
3. Tablice: wszystkie pary dokładnie, interpolacja 250 mm przy R 120 → a = 40.
4. Własności: temperatura rośnie w czasie, nośność nie rośnie, cztery strony nigdy nie dają dłuższego czasu niż trzy.

### 10.5. Zdania dla początkującego

- Spełnione: „W pożarze ta belka utrzyma obciążenie przez ok. 125 minut. Wymagane jest 60.”
- Niespełnione: „W pożarze ta belka straci nośność po ok. 45 minutach, a wymagane jest 60. Pręty są za blisko powierzchni: odsuń je o 10 mm.”
- Bez wymagania: „W pożarze ta belka utrzyma obciążenie przez ok. 125 minut.”

### 10.6. Poziomy odsłaniania

Według `docs/INTERFEJS.md` w wersji z 30.12.2026. Włączenie: `Menu`, „Sprawdź pożar”.

| Poziom | Co widać |
|---|---|
| 0 | Wyłączony: nic. Włączony: wiersz „Pożar” w danych z wymaganym R. Gdy belka nie spełnia R, zdanie w odpowiedzi z przyciskiem do otuliny |
| 1 | Pożar na liście warunków. Przekrój w panelu z mapą temperatury i suwakiem czasu. Na bryle mapa „Temperatura” w istniejącej kontrolce map. Edycja: wymagane R i strony |
| 2 | Tabela prętów (temperatura, reszta siły), wykres spadku nośności, wynik z tablicy, wzory z punktami normy |
| 3 | Kruszywo, stal na zimno, osłona. Założenia (λ, wilgotność, ψ_1, norma z 2008 r.) także w notce |

## 11. Luki

- **Polski załącznik krajowy NA:2010**: płatny, nie otwarty. Załącznik drukowany razem z normą w 2008 r. zaleca klasę WA (5.6.1(1)) i wartości zalecane w 4.5.1(2), a o λ (3.3.3(1)) nic nie postanawia. ψ_fi mam ze źródła wtórnego. Dwie strony normy rozstrzygnęłyby wszystko.
- **Tablice belek w EN 1992-1-2:2023**: nie znaleziono, czy się zmieniły.
- **Film z próbą obciążonej belki żelbetowej**: nie znaleziono.
- **Próby w piecu**: siedem, wszystkie z niepełnymi danymi. Za mało, by podać dokładność czasu wobec rzeczywistości. Warto zdobyć oryginał Dwaikata i Kodura z 2009 r.
- **Dwuteownik i skrzynka**: oba moje kody dają to samo do 0,1°C, ale zewnętrznego wzorca nie znalazłem.
- **Promieniowanie w pustej komorze skrzynki** pominięte.
- **Wzory temperatury z normy 2023**: sprawdziłem tylko jednowymiarowy, zgadza się do 17°C. Parametru narożnego a_c artykuł nie podaje.

## 12. Skrypty

W `.tmp/10-pozar/skrypty/`: `pozar.ts` (prototyp dla silnika), `cieplo.py`, `nosnosc.py` (niezależna wersja), `dowod.py` (rozdz. 4.3), `badania.py` (tablice, wpływ założeń, metody, η_fi), `przyklady.py`, `dodatki.py`, `proby5.py`, `start.py`, `start2.py`, `kontrola.ts` i `kontrola.py` (dwuteownik, skrzynka), `dane.py` (składa JSON i sprawdza granice). Każdy trwa do 15 sekund.

[en]: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.2.2004.pdf
[en1]: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1991.1.2.2002.pdf
[kom]: https://pkn.pl/sites/default/files/sites/default/files/imce/files/komunikaty/Komunikat_nr%2010_2026.pdf
[pkn24]: https://sklep.pkn.pl/pn-en-1992-1-2-2024-05e.html
[ap1]: https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=6362
[ap2]: https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7554
[cerib]: https://www.cerib.com/wp-content/uploads/2023/05/Some-Highlights-on-the-New-Version-of-EN-1992-1-2.pdf
[wt26]: https://api.sejm.gov.pl/eli/acts/DU/2026/1579/text.pdf
[wt22]: https://api.sejm.gov.pl/eli/acts/DU/2022/1225/text.pdf
[inb]: https://www.inbepo.pl/wp-content/uploads/2019/08/ArtykulOP-Eurokody.pdf
[j12]: https://web.archive.org/web/2023/https://eurocodes.jrc.ec.europa.eu/sites/default/files/2022-06/06-ROBERT-EC-FireDesign-WS.pdf
[j14]: https://law.resource.org/pub/eu/eurocode/guidance/1110_WS_EC2.pdf
[c11]: https://web.archive.org/web/2023/https://eurocodes.jrc.ec.europa.eu/sites/default/files/2022-06/07_EC2WS_Robert_Conceptual_Fire_Design.pdf
[lund]: https://lup.lub.lu.se/luur/download?func=downloadFile&recordOId=1687190&fileOId=1691824
[kod]: https://staff-old.najah.edu/sites/default/files/A_Numerical_Model_for_Predicting_the_Fire_Resistance_of_Reinforced_Concrete_Beams.pdf
[itb]: https://www.materialybudowlane.info.pl/images/2024/05/s09-13.pdf
[rock]: https://www.rockwool.com/syssiteassets/rw-pl/materialy-do-pobrania/broszury-i-ulotki/katalogi/zeszyt-8-konstrukcje-budowlane-ochrona-ogniowa.pdf
[fem]: https://wiki.fem-design.strusoft.com/xwiki/bin/view/Manuals/User%20Manual/RC%20Design/RC%20Fire%20Design/
[idea]: https://assets-us-01.kc-usercontent.com/1ca05609-4ad1-009e-bc40-2e1230b16a75/1ac0fd42-d0c9-4f54-a18e-83051bd8a2f8/Release%20notes%20IDEA%20StatiCa%2022.1%20EN.pdf
[spec]: https://www.specbud.pl/uploads/pdf/SPECBUD_14_Nowosci.pdf
[gfrp]: https://www.barton.com.ar/assets/pdf/normas/ensayoFuego.pdf
[nat]: https://www.nature.com/articles/s41598-025-00146-8.pdf
[feng]: https://www.frontiersin.org/journals/materials/articles/10.3389/fmats.2025.1732117/pdf
