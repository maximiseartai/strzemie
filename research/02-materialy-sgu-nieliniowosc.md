# 02. Materiały, stany graniczne użytkowalności, symulacja do zniszczenia

Stan na 30.12.2026. Oznaczenia: `[sprawdzone]` = otworzyłem źródło, `[z pamięci]` = wiedza ogólna bez otwartego źródła, `[obliczone]` = wynik własnego skryptu, `[wniosek]` = moja decyzja projektowa.
Skróty źródeł w nawiasach kwadratowych, np. [EC2], są rozwinięte na końcu. Jednostki: mm, MPa, kN, kNm, chyba że podano inaczej.

Pliki danych: `dane/beton.json`, `dane/stal.json`, `dane/przyklady-sgu.json`.

## 1. Najważniejsze decyzje

1. **Norma bazowa: PN-EN 1992-1-1:2008 z załącznikiem NA:2018-11.** Wydanie drugiej generacji (PN-EN 1992-1-1:2024-05) jest dostępne tylko po angielsku i nie ma polskiego załącznika. Nowe warunki techniczne każą stosować Eurokody opublikowane po polsku (rozdz. 8).
2. **Polski załącznik zmienia k1 w 7.2(2) z 0,6 na 1,0.** Biblioteki z wartościami zalecanymi dadzą w Polsce zły wynik.
3. **Nośność liczyć w przekroju przez rysę, bez betonu rozciąganego.** Praca betonu między rysami (tension stiffening) wpływa tylko na krzywiznę średnią i ugięcie. W prototypie złamanie tej zasady podniosło moment zniszczenia słabo zbrojonej belki z ok. 25 do 45 kNm.
4. **Kruche zniszczenie to osobna postać:** jeśli nośność zarysowanego przekroju Mu < Mcr, belka pęka i traci nośność od razu przy pierwszej rysie.
5. **Dwa zestawy materiałów:** obliczeniowy (γC, γS) do sprawdzania nośności i średni (fcm, wykres 3.14) do symulacji. Interfejs musi pokazywać, który zestaw jest aktywny.
6. **Liczyć na wartościach ze wzorów,** a tablicę 3.1 tylko wyświetlać. Dla C90/105 wzory dają εc2 = 2,6005‰ > εcu2 = 2,6‰, więc trzeba przyjąć `min(εc2, εcu2)`.

## 2. Beton

### 2.1. Tablica 3.1 i wzory [EC2, tabl. 3.1] `[sprawdzone]`

| Wielkość | Wzór | Zakres |
|---|---|---|
| fcm | fck + 8 | wszystkie |
| fctm | 0,30·fck^(2/3) | ≤ C50/60 |
| fctm | 2,12·ln(1 + fcm/10) | > C50/60 |
| fctk,0,05 i fctk,0,95 | 0,7·fctm i 1,3·fctm | wszystkie |
| Ecm [GPa] | 22·(fcm/10)^0,3 | wszystkie |
| εc1 [‰] | 0,7·fcm^0,31 ≤ 2,8 | wszystkie |
| εcu1 [‰] | 3,5; powyżej C50/60: 2,8 + 27·[(98 − fcm)/100]⁴ | |
| εc2 [‰] | 2,0; powyżej C50/60: 2,0 + 0,085·(fck − 50)^0,53 | |
| εcu2 = εcu3 [‰] | 3,5; powyżej C50/60: 2,6 + 35·[(90 − fck)/100]⁴ | |
| n | 2,0; powyżej C50/60: 1,4 + 23,4·[(90 − fck)/100]⁴ | |
| εc3 [‰] | 1,75; powyżej C50/60: 1,75 + 0,55·(fck − 50)/40 | |
| λ | 0,8; powyżej C50/60: 0,8 − (fck − 50)/400 | (3.19), (3.20) |
| η | 1,0; powyżej C50/60: 1,0 − (fck − 50)/200 | (3.21), (3.22) |

Wszystkie 14 klas jest w `beton.json`, osobno wartości tablicowe i ze wzorów. Największa różnica wynosi 3,2% (fctk,0,05 dla C20/25) i wynika z zaokrągleń w tablicy `[obliczone]`.

Polska: γC = 1,4 (wyjątkowa 1,2), αcc = αct = 1,0, kt w 3.1.2(4) = 1,0 [NA, NA.2.2, NA.2.3, NA.2.10] `[sprawdzone]`.

### 2.2. Kruszywo i czas `[sprawdzone]`

- Ecm z tablicy dotyczy kruszywa kwarcytowego. Mnożniki: wapień 0,9, piaskowiec 0,7, bazalt 1,2 [EC2, 3.1.3(2)].
- fcm(t) = βcc(t)·fcm, βcc(t) = exp{s·[1 − (28/t)^0,5]}; s = 0,20 (cement R), 0,25 (N), 0,38 (S) [EC2, (3.1), (3.2)].
- fck(t) = fcm(t) − 8 dla 3 < t < 28 dni, potem fck [EC2, 3.1.2(5)].
- fctm(t) = βcc(t)^α·fctm, α = 1 dla t < 28, α = 2/3 dla t ≥ 28 [EC2, (3.4)].
- Ecm(t) = (fcm(t)/fcm)^0,3·Ecm [EC2, (3.5)].
- Wytrzymałość na zginanie: fctm,fl = max{(1,6 − h/1000)·fctm; fctm} [EC2, (3.23)].

### 2.3. Pełzanie, załącznik B.1 [EC2, (B.1)-(B.10)] `[sprawdzone]`

```
h0   = 2*Ac/u                                  # u: obwód wysychający
t0   = max(t0T * (9/(2 + t0T^1.2) + 1)^alfa, 0.5)    # alfa: S -1, N 0, R +1
t0T  = suma( dt_i * exp(-(4000/(273+T_i) - 13.65)) ) # przy 20 stopniach t0T = t0
a1, a2, a3 = (35/fcm)^0.7, (35/fcm)^0.2, (35/fcm)^0.5   # TYLKO gdy fcm > 35, inaczej 1
phi_RH = (1 + (1-RH/100)/(0.1*h0^(1/3)) * a1) * a2
phi_0  = phi_RH * 16.8/sqrt(fcm) * 1/(0.1 + t0^0.2)
beta_H = min(1.5*(1+(0.012*RH)^18)*h0 + 250*a3, 1500*a3)
phi(t,t0) = phi_0 * ((t-t0)/(beta_H+t-t0))^0.3      # t = inf: phi = phi_0
```

- Pełzanie nieliniowe, gdy σc > 0,45·fck(t0): φnl = φ·exp[1,5·(kσ − 0,45)], kσ = σc/fck(t0) [EC2, 3.1.4(4)]. `[sprawdzone]`, postać wzoru (3.7) potwierdzona w bibliotece [BP], bo w odczytanym tekście normy wzór wypadł.
- Rozrzut modelu: współczynnik zmienności ok. 20%. Program nie powinien pokazywać φ z większą dokładnością niż dwa miejsca po przecinku `[wniosek]`.
- Częsty błąd: użycie α1..α3 przy fcm ≤ 35. Robi to podręcznik Dlubal (φ zawyżone o 2,8%).

### 2.4. Skurcz [EC2, 3.1.4(6), (3.8)-(3.13), B.2] `[sprawdzone]`

```
eps_cs  = eps_cd + eps_ca
beta_RH = 1.55*(1 - (RH/100)^3)
eps_cd0 = 0.85*(220 + 110*ads1)*exp(-ads2*fcm/10)*1e-6*beta_RH   # S: 3; 0.13  N: 4; 0.12  R: 6; 0.11
eps_cd(t) = (t-ts)/((t-ts) + 0.04*sqrt(h0^3)) * kh * eps_cd0
kh: h0 = 100: 1.0;  200: 0.85;  300: 0.75;  >=500: 0.70 (liniowo)
eps_ca(t) = (1 - exp(-0.2*sqrt(t))) * 2.5*(fck-10)*1e-6
```

Wzór odtwarza całą tablicę 3.2 z różnicą do 0,005‰ `[obliczone]`. W `beton.json` jest też siatka 108 wartości φ(∞,t0) i εcs(∞) do testów regresji.

## 3. Stal zbrojeniowa

### 3.1. Klasy ciągliwości [EC2, tabl. C.1] `[sprawdzone]`

| Klasa | fyk | k = (ft/fy)k | εuk |
|---|---|---|---|
| A | 400-600 | ≥ 1,05 | ≥ 2,5% |
| B | 400-600 | ≥ 1,08 | ≥ 5,0% |
| C | 400-600 | 1,15 do 1,35 | ≥ 7,5% |

Polska: γS = 1,15, fyk ≤ 600 MPa. Klasa C ma być zgodna z PN-H-93220, klasa B z PN-H-93250. Klasa C jest wymagana przy obciążeniach wyjątkowych, dynamicznych i na terenach górniczych [NA, NA.2.4] `[sprawdzone]`. Zalecane εud = 0,9·εuk.

### 3.2. Gatunki

| Gatunek | Klasa | fyk | ftk | k | εuk | Średnice | Powierzchnia | Źródło |
|---|---|---|---|---|---|---|---|---|
| B500A | A | 500 | 525 | 1,05 | 2,5% | 6-16 | żebrowana | [EC2] C.1, [PS] |
| B500B | B | 500 | 540 | 1,08 | 5,0% | 6-40 | żebrowana | [EC2] C.1, [PS] |
| B500C | C | 500 | 575 | 1,15 | 7,5% | 8-40 | żebrowana | [EC2] C.1 |
| B500SP | C | 500 (Re ≤ 625) | 575 | 1,15-1,35 | 8,0% | 8-40 | żebrowana | [CPJS-1], [CPJS-2] |
| RB500W | B, A-IIIN | 500 | 550 | 1,08 | 5,0% | 6-40 | żebrowana | [PS], [CPJS-1] |
| BSt500S | B, A-IIIN | 500 | 550 | 1,08 | 5,0% | 6-28 (32) | żebrowana | [PS], [CPJS-1] |
| St0S-b | A-0 | 220 | 300 | 1,36 | > 5% | 5,5-40 | gładka | [PS], [B02], [B99] |
| St3SX-b | A-I | 240 | 320 | 1,33 | > 5% | 5,5-40 | gładka | jw. |
| 18G2-b | A-II | 355 | 480 | 1,35 | > 5% | 6-32 | żebrowana jednoskośnie | jw. |
| 25G2S | A-III | 395 | 530 | 1,34 | > 5% | 6-40 | żebrowana w jodełkę | jw. |
| 34GS | A-III | 410 | 550 | 1,34 | > 5% | 6-32 | żebrowana w jodełkę | jw. |
| 20G2VY-b | A-IIIN | 490 | 590 | 1,20 | > 2,5% | 6-28 | żebrowana, dodatkowe żebra podłużne | jw. |

W `stal.json` są też St50B, 20G2Y-b i 35G2Y. Wartości `[sprawdzone]` w podanych źródłach wtórnych; tekstów norm PN-H i PN-B-03264 nie otwierałem bezpośrednio.

Uwagi do stali historycznych:

- **ftk zależy od wydania normy.** PN-B-03264:1999 podaje 260/310/410/500/500 MPa dla klas od A-0 do A-IIIN, wydanie 2002: 300/320/480/530-550/590. JSON ma oba, domyślnie 2002.
- **εuk to dolna granica normowa,** nie pomiar. Normy wyrobu podawały wydłużenie A5 (13-24%), które nie jest tym samym co εuk [PS]. Program ma to napisać przy wyniku.
- Pręty gładkie: k1 = 1,6 we wzorze na rozstaw rys zamiast 0,8 [EC2, 7.3.4(3)] `[sprawdzone]`.
- fyk < 400 MPa jest poza zakresem reguł EC2 [EC2, 3.2.2(3)] `[sprawdzone]`. Dla St0S, St3SX, 18G2 i 25G2S trzeba pokazać ostrzeżenie.

### 3.3. Średnice i pola

As = π·φ²/4, masa = As·0,00785 kg/m. Typoszereg EPSTAL: 8, 10, 12, 14, 16, 20, 25, 28, 32, 40 [CPJS-1] `[sprawdzone]`. Średnice 18 i 22 mm są w JSON jako nietypowe. Pełna tabela w `stal.json`, pole `prety`.

## 4. Zależności σ-ε

### 4.1. Beton ściskany `[sprawdzone]`

- **Do symulacji, (3.14):** σc = fcm·(kη − η²)/(1 + (k − 2)η), η = εc/εc1, k = 1,05·Ecm·εc1/fcm, ważne do εcu1. Ma gałąź opadającą.
- **Do nośności, (3.17), (3.18):** σc = fcd·[1 − (1 − εc/εc2)^n] do εc2, potem fcd do εcu2.
- Dla fck ≤ 50 MPa bryła paraboliczno-prostokątna ma wypełnienie 0,810 i środek 0,416·x [S4U] `[sprawdzone]`. To dobry test jednostkowy.

### 4.2. Stal

- **Obliczeniowa, rys. 3.8 EC2** `[sprawdzone]`: gałąź pozioma bez limitu odkształcenia albo nachylona od fyd do k·fyk/γS przy εuk, z limitem εud.
- **Do symulacji** `[wniosek]`: dwuliniowa ze wzmocnieniem: fy do εy, potem liniowo do k·fy przy εuk, dalej zerwanie. Dla klasy A daje to zerwanie przy 2,5%.
- **Stal rzeczywista** `[z pamięci]`: gorącowalcowana (B, C) ma półkę plastyczną do ok. 1,5-2,5%, potem krzywoliniowe wzmocnienie; ciągniona na zimno (A) półki nie ma. Źródła liczbowego nie znalazłem, więc w wersji pierwszej wystarczy model dwuliniowy.

### 4.3. Beton rozciągany między rysami

| Model | Zastosowanie | Ocena |
|---|---|---|
| ζ z (7.18), (7.19) | krzywizna średnia, ugięcie | **zalecany**: normowy, bez iteracji |
| kt we wzorze (7.9) | szerokość rysy | normowy, obowiązkowy |
| σ = fcr/(1 + √(500·ε1)) [MCFT] | element w złożonym stanie naprężeń | nie dodawać do nośności na zginanie |

Wzór MCFT ma pierwotnie 200 zamiast 500; 500 zalecono dla większych elementów [MCFT, wzór 17] `[sprawdzone]`. Sama teoria ogranicza to naprężenie rezerwą zbrojenia w rysie (wzór 10), co potwierdza decyzję nr 3.
Dla belki 300×500, 3φ20, przy M = 60 kNm model włóknowy z tym wzorem dał κ = 1,25, a metoda ζ 1,55 (1/km) `[obliczone]`. Różnice rzędu 10-30% między modelami są normalne.

## 5. Stany graniczne użytkowalności

### 5.1. Charakterystyki przekroju

Oznaczenia: αe = Es/Ec,eff, półka beff × hf, środnik bw, zbrojenie As1 na d, As2 na d2. Prostokąt: hf = 0, beff = bw.

**Faza I (niezarysowana)**

```
A  = bw*h + (beff-bw)*hf + ae*As1 + ae*As2
xI = [bw*h^2/2 + (beff-bw)*hf^2/2 + ae*As1*d + ae*As2*d2] / A
II = bw*h^3/12 + bw*h*(h/2-xI)^2 + (beff-bw)*hf^3/12 + (beff-bw)*hf*(xI-hf/2)^2
     + ae*As1*(d-xI)^2 + ae*As2*(xI-d2)^2
Mcr = fct,eff * II/(h-xI)
```

**Faza II (zarysowana)**, najpierw próba xII ≤ hf z szerokością beff, potem:

```
bw*x^2/2 + (beff-bw)*hf*(x-hf/2) + ae*As2*(x-d2) - ae*As1*(d-x) = 0
III = bw*x^3/3 + (beff-bw)*[hf^3/12 + hf*(x-hf/2)^2] + ae*As1*(d-x)^2 + ae*As2*(x-d2)^2
sigma_c = M*x/III      sigma_s = ae*M*(d-x)/III
```

Dla stali w betonie niezarysowanym lub ściskanym ściślej jest użyć (αe − 1). ECP i Pędziwiatr używają αe, Dlubal αe − 1. Zalecenie: silnik liczy z (αe − 1), a testy mają przełącznik `[wniosek]`.
Przy momencie nad podporą półka jest rozciągana. Przekrój należy odwrócić, a szerokość strefy ściskanej równa się bw.

### 5.2. Ograniczenie naprężeń [EC2, 7.2] + [NA] `[sprawdzone]`

| Warunek | Kombinacja | Zalecane | Polska |
|---|---|---|---|
| σc ≤ k1·fck (rysy podłużne; XD, XF, XS) | charakterystyczna | k1 = 0,6 | **k1 = 1,0** |
| σc ≤ k2·fck (pełzanie liniowe) | prawie stała | 0,45 | 0,45 |
| σs ≤ k3·fyk | charakterystyczna | 0,8 | 0,8 |
| σs ≤ k4·fyk (odkształcenia wymuszone) | charakterystyczna | 1,0 | 1,0 |

### 5.3. Zarysowanie [EC2, 7.3] `[sprawdzone]`

**Minimalne zbrojenie:** As,min·σs = kc·k·fct,eff·Act (7.1).
- k = 1,0 dla h ≤ 300, 0,65 dla h ≥ 800, liniowo pomiędzy.
- kc = 1,0 przy rozciąganiu; w prostokącie i środniku kc = 0,4·[1 − σc/(k1·(h/h\*)·fct,eff)] ≤ 1 (czyste zginanie prostokąta: 0,4), h\* = min(h; 1000), k1 = 1,5 przy ściskaniu i 2h\*/(3h) przy rozciąganiu.
- Półka rozciągana: kc = 0,9·Fcr/(Act·fct,eff) ≥ 0,5.
- W przekroju teowym σc to średnie naprężenie w rozważanej części. Bez tego nie odtworzy się przykładu ECP 7.2.

**Szerokość rysy:**

```
wk = sr,max * (eps_sm - eps_cm)                                             (7.8)
eps_sm-eps_cm = max{ [ss - kt*fct,eff/rho*(1 + ae*rho)]/Es ; 0.6*ss/Es }    (7.9)   ae = Es/Ecm
rho = As/Ac,eff,  Ac,eff = b*hc,ef,  hc,ef = min(2.5(h-d); (h-x)/3; h/2)
sr,max = 3.4*c + 0.425*k1*k2*fi/rho                                         (7.11)
sr,max = 1.3*(h-x)   gdy rozstaw prętów > 5(c + fi/2)                       (7.14)
fi_eq = suma(n*fi^2)/suma(n*fi)                                             (7.12)
```

- kt = 0,6 krótkotrwale, 0,4 długotrwale. k1 = 0,8 (żebrowane), 1,6 (gładkie). k2 = 0,5 (zginanie), 1,0 (rozciąganie), (ε1 + ε2)/(2ε1) pośrednio.
- c to otulina **prętów podłużnych**, czyli otulina strzemienia + średnica strzemienia.
- αe w (7.9) to Es/Ecm, a do σs i x używa się Es/Ec,eff. Kilka źródeł wstawia wszędzie wartość z pełzaniem, co zaniża wk.

**Wartości graniczne wmax w Polsce**, kombinacja prawie stała: X0, XC1: 0,4 mm; XC2-XC4, XD1-XD3, XS1-XS3: 0,3 mm. NA w punkcie NA.2.10 przyjmuje wartości z tablicy 7.1N. Dla X0 i XC1 limit dotyczy tylko wyglądu.

### 5.4. Ugięcia [EC2, 7.4] `[sprawdzone]`

**Metoda dokładna, zalecana w programie:**

```
Ec,eff = Ecm/(1 + phi(inf,t0))                                   (7.20)
dla każdego przekroju i:
  kI  = M/(Ec,eff*II)  + eps_cs*ae*SI/II                          (7.21)
  kII = M/(Ec,eff*III) + eps_cs*ae*SII/III      S = As1*(d-x) - As2*(x-d2)
  zeta = 0 gdy |M| <= Mcr, inaczej 1 - beta*(Mcr/M)^2             (7.19)
  k = zeta*kII + (1-zeta)*kI                                      (7.18)
ugięcie = całka po długości z k*m_jedn (Simpson) albo podwójne całkowanie z warunkami podpór
```

- β = 1,0 dla jednego obciążenia krótkotrwałego, 0,5 dla długotrwałego lub powtarzalnego.
- fct,eff = fctm. Wartość fctm,fl wolno przyjąć, gdy nie ma rozciągania osiowego (np. od skurczu) i gdy As,min liczono z tej samej wartości [EC2, 7.1(2), 7.4.3(4)].
- Ugięcie jednokrotne (ζ z przekroju krytycznego dla całej belki) norma dopuszcza w większości przypadków, ale zawyża ono wynik. W ECP 7.6 całkowanie dało ok. 0,93 wartości dla fazy II.
- Zarysowanie jest nieodwracalne. Dla stanu po odciążeniu ζ należy liczyć z największego momentu w historii `[wniosek]`. Podobną opcję ma Dlubal (KB 001992) `[sprawdzone]`.
- W belce ciągłej sztywność zależy od M, a M od sztywności, więc trzeba iterować.

**Granice:** L/250 dla obciążenia prawie stałego, L/500 dla przyrostu po wykonaniu elementów wrażliwych [EC2, 7.4.1(4), (5)].

**Metoda L/d, (7.16):** ρ0 = 10⁻³·√fck

```
rho <= rho0: l/d = K*[11 + 1.5*sqrt(fck)*rho0/rho + 3.2*sqrt(fck)*(rho0/rho - 1)^1.5]
rho >  rho0: l/d = K*[11 + 1.5*sqrt(fck)*rho0/(rho-rho') + sqrt(fck)/12*sqrt(rho'/rho0)]
```

K: 1,0 belka swobodna, 1,3 przęsło skrajne, 1,5 wewnętrzne, 1,2 płyta płaska, 0,4 wspornik. Mnożniki: 310/σs; 0,8 gdy beff/bw > 3; 7/Leff gdy Leff > 7 m i są wrażliwe ścianki. Brytyjski limit 1,5 dla 310/σs nie obowiązuje w Polsce.

## 6. Moment-krzywizna i postacie zniszczenia

### 6.1. Algorytm (sprawdzony prototypem)

1. Przekrój na włókna (200 warstw wystarcza), każdy pręt osobno, przekroje płaskie.
2. Dla rosnącej κ szukać bisekcją εgóra z warunku N = 0. **Bez betonu rozciąganego.** Wynik: M, σs i εs w rysie, x, κII.
3. Krzywizna średnia: κm = ζ·κII + (1 − ζ)·κI do uplastycznienia. Po uplastycznieniu utrzymać stałe przesunięcie z chwili My `[z pamięci, podejście Model Code 90]`.
4. Koniec: εgóra > εcu1 albo εs > εuk.
5. Belka: sterować **przemieszczeniem lub krzywizną, nie siłą**. Po osiągnięciu Mu siła spada i sterowanie siłą traci zbieżność.

Czas prototypu w Pythonie: 16 pełnych krzywych w ok. 3 s `[obliczone]`. Krzywą warto policzyć raz na przekrój i interpolować przy przesuwaniu obciążeń.

### 6.2. Rozpoznawanie postaci zniszczenia

| Postać | Warunek deterministyczny | Obraz w programie |
|---|---|---|
| Kruche przy zarysowaniu | Mu (w rysie) < Mcr | jedna rysa, natychmiastowy koniec |
| Uplastycznienie, potem zmiażdżenie | εs ≥ fy/Es wcześniej niż εgóra = εcu1 | szerokie rysy, duże ugięcie, odprysk u góry |
| Uplastycznienie, potem zerwanie prętów | εs osiąga εuk przed εcu1 | jedna bardzo szeroka rysa |
| Zmiażdżenie bez uplastycznienia (przezbrojenie) | εgóra = εcu1 przy εs < fy/Es | wąskie rysy, nagły koniec, małe ugięcie |
| Ścinanie, rozciąganie ukośne | V ≥ VR,c i brak strzemion | rysa ukośna do strefy ściskanej |
| Ścinanie, strzemiona | V ≥ (Asw/s)·z·fyw·cotθ | rysy ukośne, uplastycznione strzemiona w kolorze |
| Ścinanie, miażdżenie krzyżulców | V ≥ VR,max | zmiażdżony środnik między rysami |
| Zakotwienie | Fs + ΔFtd > nośność zakotwienia przy podporze | wysunięcie pręta |

Decyduje warunek osiągnięty przy najmniejszym mnożniku obciążenia. Wzory na ścinanie są w wycinku 01.

Wyniki prototypu, 300×500, d = 450, C30/37, fy = 500, wartości średnie betonu `[obliczone]`:

| ρ | Klasa | Mcr | My | Mu | κu/κy | Postać |
|---|---|---|---|---|---|---|
| 0,08% | A, B, C | 36,6 | 23,8 | 25,1-27,7 | - | krucha przy zarysowaniu |
| 0,15% | B | 36,9 | 43,9 | 48,5 | 16,3 | zerwanie zbrojenia |
| 0,30% | A | 37,6 | 86,0 | 93,1 | 8,3 | zerwanie zbrojenia |
| 0,30% | C | 37,6 | 86,0 | 98,2 | 18,0 | zmiażdżenie po uplastycznieniu |
| 0,70% | B | 39,3 | 194,2 | 208,0 | 7,3 | zmiażdżenie po uplastycznieniu |
| 1,50% | B | 42,9 | 395,4 | 410,0 | 2,9 | zmiażdżenie po uplastycznieniu |
| 2,50% | B | 47,2 | 625,3 | 625,3 | 1,0 | na granicy przezbrojenia |
| 4,50% | B | 55,7 | brak | 763,6 | - | zmiażdżenie bez uplastycznienia |

Kontrola: normowe As,min (9.1N) daje tu ρ = 0,151%. Prototyp daje przy 0,08% zniszczenie kruche, a przy 0,15% już nie. Ta sama belka pokazuje znaczenie klasy stali: przy ρ = 0,30% klasa A zrywa się, a klasa C dochodzi do zmiażdżenia betonu.

### 6.3. Obrót plastyczny [EC2, 5.6.3] `[sprawdzone]`

- Strefa obrotu ma długość ok. 1,2·h. Warunek: θs ≤ θpl,d·kλ. Stali klasy A się nie zaleca.
- Warunek stosowania: xu/d ≤ 0,45 (do C50/60) i ≤ 0,35 (od C55/67).
- kλ = √(λ/3), λ = MEd/(VEd·d). Wzory (5.11N) i (5.12N) potwierdzone w bibliotece [BP] `[sprawdzone]`.
- θpl,d z rys. 5.6N, odczyt własny z dokładnością ok. ±0,5 mrad, między punktami liniowo:

| Stal, beton | xu/d ; θ [mrad] |
|---|---|
| B, ≤ C50/60 | 0 ; 7 → 0,16 ; 14 → 0,45 ; 5,3 |
| B, C90/105 | 0 ; 7 → 0,09 ; 13,3 → 0,45 ; 3 |
| C, ≤ C50/60 | 0 ; 17 → 0,09 ; 33 → 0,45 ; 7,6 |
| C, C90/105 | 0 ; 17 → 0,05 ; 32 → 0,45 ; 4,2 |

## 7. Rysy: kolejność, położenie, szerokość do wizualizacji

### 7.1. Etapy

1. **M < Mcr:** brak rys, naprężenia liniowe na całej wysokości.
2. **Powstawanie rys (ok. 1,0-1,3·Mcr):** pierwsza rysa w przekroju największego M/Mcr, kolejne w obie strony. Granica 1,3 `[z pamięci]`.
3. **Rysy ustabilizowane:** nowych rys w strefie stałego momentu prawie nie ma, rosną szerokości. W strefach mniejszego momentu rysy nadal przybywają.
4. **Rysy ukośne:** w strefach ścinania rysy prostopadłe zakręcają ku sile. W badaniach pierwsza rysa ukośna pojawiała się przy 28-57% siły niszczącej [ZAK, tabl. 4] `[obliczone z danych źródła]`.
5. **Uplastycznienie i zniszczenie:** odkształcenie skupia się w 1-2 rysach przy maksimum momentu.

### 7.2. Rysy prostopadłe: algorytm

Rozstaw średni: sr,m = sr,max/1,7, bo normowe sr,max powstało jako 1,7·sr,m [ECP-K, C7.3.4, wzory 7.35 i 7.36] `[sprawdzone]`.

1. Raz na geometrię wyznaczyć listę kandydatów co ok. sr,m, z jedną rysą dokładnie w przekroju krytycznym. Pozostałe przesunąć o maks. ±15% sr,m ciągiem van der Corputa. Jest powtarzalny, więc ten sam układ daje zawsze ten sam rysunek.
2. Każdy kandydat dostaje próg pi z przedziału 1,0-1,3. Rysa i pojawia się, gdy |M(xi)| ≥ pi·Mcr.
3. Raz powstała rysa zostaje (pamięć historii); po odciążeniu tylko się zwęża.
4. Szerokość rysunkowa: wi = (połowa odległości do sąsiadów z obu stron, każda odległość najwyżej sr,max)·(εsm − εcm)(xi).
5. Wysokość rysy: od krawędzi rozciąganej do osi obojętnej, h − x(M).
6. **wk normowe pokazywać osobno.** Szerokość na rysunku to ilustracja, a do warunku wk ≤ wmax idzie tylko wzór (7.8).

Test na belce ECP 7.6 (500×700, L = 10 m), sr,max = 210, sr,m = 123 mm `[obliczone]`: przy M/Mcr = 1,0 / 1,3 / 2,0 / 4,0 powstaje 1 / 25 / 53 / 69 rys, największa szerokość rysunkowa 0,046 / 0,055 / 0,064 / 0,157 mm, a wk 0,046 / 0,059 / 0,105 / 0,257 mm. Liczba rys nigdy nie maleje, a szerokość na rysunku nie przekracza wk.
W widoku 3D szerokości trzeba przeskalować (np. ×50) i podać skalę na ekranie.

### 7.3. Rysy ukośne: algorytm

Dane z 15 odcinków ścinania belek o d = 160-669 mm, a/d = 2-3, strzemiona co 100-200 mm [ZAK, tabl. 1 i 4] `[sprawdzone]`, porównanie `[obliczone]`:

- Średni kąt nachylenia: 43,5° (średnie odcinków od 37,9 do 48,6°), pojedyncze rysy od 30 do 59°. **Do rysunku przyjąć 45°** przy osi obojętnej, bardziej stromo przy krawędzi rozciąganej. Nie używać θ z modelu kratownicowego: to założenie obliczeniowe, a nie kąt pierwszej rysy.
- Rozstaw prostopadły do rysy: prosta reguła **sθ = 0,38·d** ma rozrzut 17%. Wzór 1/(sinθ/smx + cosθ/smy) [MCFT, wzór 9] ze średnimi rozstawami z EC2 trafia średnio dobrze (pomiar/obliczenie 1,04), ale z rozrzutem 31%. Zalecam regułę prostą, z zastrzeżeniem zakresu danych.
- Szerokość: w = ε1·sθ [MCFT, wzór 8]. EC2 nie podaje wzoru na szerokość rys ukośnych, więc wynik trzeba oznaczyć jako ilustracyjny. Przybliżenie `[wniosek]`: ε1 ≈ σsw/Es/cos²θ po zarysowaniu ukośnym.
- Próg pojawienia się: V > VR,c ze współczynnikiem 0,18 i bez γC. Wzór jest ostrożny: w tych badaniach zmierzona siła była średnio 2,3 razy większa. Belki miały jednak mały stosunek a/d i dużo zbrojenia (ρ = 1,6-3,6%), więc nie kalibrować do nich progu.

## 8. Druga generacja: EN 1992-1-1:2023

### 8.1. Co się zmienia

| Temat | EN 1992-1-1:2004 | EN 1992-1-1:2023 | Źródło |
|---|---|---|---|
| Zakres | fck 12-90, fyk 400-600 | fck 12-100, fyk 400-700 | [GANZ] 14, 15 |
| fcd | αcc·fck/γC | ηcc·ktc·fck/γC, ktc 0,85-1,0; ηcc obniża fcd powyżej fck = 40 | [GANZ] 14, 18 |
| Zginanie | εc2, εcu2, λ, η zależne od klasy | stałe εc2 = 2,0‰, εcu = 3,5‰, blok 0,8·xu | [GANZ] 18 |
| Ścinanie bez strzemion | 0,18/γC·k·(100ρfck)^(1/3) | τRd,c = 0,66/γV·(100ρl·fck·ddg/d)^(1/3) ≥ 11/γV·√(fck·ddg/(fyd·d)); zależy od kruszywa i M/V | [GANZ] 19, 20 |
| Ścinanie ze strzemionami | cotθ 1-2,5, ν = 0,6(1 − fck/250) | τRd,sy = ρw·fywd·cotθ; ν może zależeć od odkształceń; granica cotθ zależy od siły osiowej | [GANZ] 21 |
| Skręcanie | TRd | ten sam przekrój cienkościenny, ale w naprężeniach: minimum ze strzemion, prętów podłużnych i krzyżulców | [BP] 8.81-8.85 |
| Rysy | wk = sr,max·Δε, hc,ef z (h − x)/3 | wk,cal = kw·k1/r·sr,m,cal·Δε; sr,m,cal = 1,5c + kfl·kb/7,2·φ/ρ ≤ 1,3(h − x)/kw; kw = 1,7; dolna granica (1 − kt)σs/Es | [GANZ] 25, [STU] 26 |
| Ugięcia | L/d z (7.16), metoda ζ | L/d z tablicy zależnej od udziału obciążenia zmiennego; ζ zostaje; nowa metoda uproszczona | [STU] 35, 36 |
| Skurcz | załącznik B | wartości wyraźnie większe | [GANZ] 14 |

Wszystko `[sprawdzone]` w prezentacjach autorów normy i bibliotece BP, które opierają się na projekcie końcowym FprEN. Samej normy EN 1992-1-1:2023 nie otwierałem.

Skala różnic w ścinaniu według IDEA StatiCa (też FprEN) `[sprawdzone]`: bez strzemion stosunek nowe/stare od 0,86 do 1,20, przy d ≈ 2 m o 32% mniej; strzemiona bez zmian przy tym samym kącie; krzyżulce od +30% do −58%.

### 8.2. Status w Polsce pod koniec 2026 `[sprawdzone]`

- PN-EN 1992-1-1:2024-05 opublikowano 17.05.2024 i zastąpiła części 1-1, 2 i 3 pierwszej generacji. Dostępna **tylko wersja angielska** [PKN-S], [PKN-E].
- PN-EN 1992-1-1:2008 jest formalnie wycofana, ale zachowuje aktualność w ocenie zgodności **do 31.03.2028** [PKN-10].
- PKN: nie mieszać generacji; jeśli brakuje kompletu norm drugiej generacji, stosować pierwszą; stary załącznik krajowy działa tylko z pierwszą generacją; nowe załączniki powstaną później. W CEN trwają prace nad zmianami A1 do niemal wszystkich nowych Eurokodów [PKN-E], stan na czerwiec 2026.
- Nowe warunki techniczne (Dz.U. 2026 poz. 1579, ogłoszone 30.11.2026) powołują „PN-EN 1992" bez daty. Przypis: przy normie niedatowanej stosuje się najnowszą **opublikowaną w języku polskim** [WT, s. 153, 162].

Wniosek `[wniosek, nie opinia prawna]`: dziś właściwa jest PN-EN 1992-1-1:2008 z NA:2018-11. NA:2018-11 to wersja z wprowadzoną poprawką Ap3, którą przeczytałem.

### 8.3. Czy dodać drugi wariant

**Nie w pierwszej wersji.** Powody: brak wersji polskiej, brak załącznika krajowego (γV, kw i granice cotθ są lub mogą być parametrami krajowymi), zapowiedziane A1 i brak dostępu do tekstu normy.
Warto natomiast od razu:
- trzymać parametry krajowe i wzory za jednym interfejsem `norma`, z identyfikatorem w każdym wyniku,
- przekazywać do funkcji ścinania także MEd i Dlower kruszywa, bo nowa norma ich potrzebuje,
- wrócić do tematu po publikacji wersji polskiej lub załącznika. Wtedy zacząć od ścinania i rys, bo tam różnice są największe. Wymaga to zakupu normy (726,32 zł brutto w sklepie PKN).

## 9. Przykłady do testów

29 przykładów w `dane/przyklady-sgu.json`: naprężenia 5, As,min 2, rysy 9, ugięcia 3, pełzanie 4, skurcz 2, charakterystyki 1, moment-krzywizna 2, L/d 1.
Kolumna „odchyłka" to największa odchyłka mojego wyniku od źródła. „Po odtworzeniu" to odchyłka po przyjęciu błędu lub konwencji źródła; jest mała, więc przyczyna rozbieżności jest znana.

| Id | Strona | Wielkość główna: źródło / własny | Odchyłka maks. | Po odtworzeniu | Status |
|---|---|---|---|---|---|
| ECP-7.1a | 99-100 | sigma_c: 13,5 / 13,5 | -0,01% | - | zgodny |
| ECP-7.1b | 100 | sigma_s: 360 / 360 | -0,04% | - | zgodny |
| ECP-7.1c | 100 | sigma_s: 251,18 / 251 | -0,06% | - | zgodny |
| ECP-7.1e | 101 | sigma_s: 295,69 / 295,1 | -0,18% | - | zgodny |
| ECP-7.1f | 101-102 | sigma_s: 105,95 / 105,9 | -0,00% | - | zgodny |
| ECP-7.2a | 103-104 | As_min_srodnik: 1123 / 1126 | +0,30% | - | zgodny |
| ECP-7.2b | 104-105 | As_min_srodnik: 248 / 248,3 | +0,11% | - | zgodny |
| ECP-7.3 | 106-107 | wk: 0,184 / 0,1849 | +0,47% | - | zgodny |
| ECP-7.5-w03 | 112-113 | wk: 0,306 / 0,3064 | +0,12% | - | zgodny |
| ECP-7.5-w02 | 113 | wk: 0,213 / 0,2131 | -0,07% | - | zgodny |
| ECP-7.5-w01 | 113-114 | wk: 0,12 / 0,1207 | +0,57% | - | zgodny |
| ECP-7.6-q | 116-119 | v: 35,71 / 35,7 | +0,33% | - | zgodny |
| ECP-7.6-P | 118-119 | v: 27 / 27,33 | +1,23% | - | zgodny |
| ECP-6.15-pelzanie | 79-80 | phi: 1,5708 / 1,47 | -6,56% | +0,08% | inna konwencja |
| GRAITEC-pelzanie | 1-4 | phi: 2,56 / 2,554 | -0,32% | - | zgodny |
| DLUBAL-2.2-pelzanie | 25-26 | phi: 2,595 / 2,524 | -2,73% | +0,10% | błąd w źródle |
| DLUBAL-2.2-skurcz | 27-28 | eps_cs: 0,378 / 0,3776 | -0,14% | - | zgodny |
| DLUBAL-9.1 | 170-175 | f: 18,6 / 18,48 | -0,65% | - | zgodny |
| WILEY-A1-pelzanie | 4-8 | phi_90: 1,55 / 1,546 | -0,37% | - | zgodny |
| WILEY-A1-skurcz | 8-12 | eps_cs_inf: 0,529 / 0,5198 | -3,96% | -0,66% | błąd w źródle |
| PEDZIWIATR-3 | 109-111 | wk: 0,153 / 0,1917 | +25,30% | +4,28% | błąd w źródle |
| PEDZIWIATR-4 | 111-113 | I_II: 1,09e+10 / 1,09e+10 | +0,60% | - | zgodny |
| JRC-3.3.2-podpora | 98-99 | wk: 0,24 / 0,2373 | -1,14% | - | zgodny |
| JRC-3.3.2-przeslo | 99-100 | wk: 0,2 / 0,2041 | +2,05% | - | zgodny |
| GRAITEC-rysa | 1-7 | wk: 0,026 / 0,02822 | +8,56% | +1,72% | inna konwencja |
| STRUCT4U-SGU | rozdz. 5 (strona www) | kappa: 1,668 / 1,668 | -0,09% | - | zgodny |
| STRUCT4U-SGN | rozdz. 5 (strona www) | M_Rd: 170 / 170 | -0,21% | - | zgodny |
| TCC-C10 | 202 | rho0.5_C30: 20,5 / 20,52 | -0,19% | - | zgodny |
| JAROMSKA | 68-72 | wk: 0,222 / 0,2223 | +0,77% | - | dane niepełne |

**Test silnika ma porównywać się z polem `wynik_wlasny`, nie ze źródłem, gdy status to `blad_w_zrodle` lub `inna_konwencja`.** Znalezione błędy źródeł:

- **Pędziwiatr, przykład 3:** φ = 2,88 w tekście i 2,38 w rachunku, średnica 20 zamiast 25 mm, Ac,eff 400 zamiast 500 cm². wk wychodzi 0,192 zamiast 0,153 mm.
- **Dlubal, pełzanie:** współczynniki α użyte mimo fcm ≤ 35 MPa.
- **Wiley, skurcz:** fck = 25 zamiast 20 MPa w skurczu autogenicznym.
- **ECP 6.15:** pełzanie wg Model Code 90. Podanej obok wartości 1,5754 „wg rozdziału 3" nie odtworzyłem (z załącznika B wychodzi 1,470).

## 10. Luki i zastrzeżenia

- Tekst EC2 czytałem z kopii BS EN na serwerze zewnętrznym [EC2], a podręcznik Pędziwiatra ze skanu na stronie prywatnej. Przed wydaniem programu wzory trzeba porównać z legalnym egzemplarzem PN-EN 1992-1-1:2008. Skanów nie dołączać do repozytorium.
- Treści zmiany A1 z 2014 r. (PN-EN 1992-1-1:2008/A1:2015-03) nie znalazłem. Sprawdziłem stronę sklepu PKN; opis nie mówi, co zmieniono.
- Nie znaleziono: zmierzonych εuk dla stali historycznych, źródła liczbowego dla rzeczywistego wykresu stali, wzoru interakcji skręcania ze ścinaniem w nowej normie.
- Praca Péreza Caldenteya i in. o SGU w nowej normie (Hormigón y Acero 2023, DOI 10.33586/hya.2023.3104) nie pobrała się z serwera wydawcy.
- Serwisy JRC są wyłączone do 4.01.2027. Raport JRC wziąłem z kopii law.resource.org.
- Symulacja nie została porównana z pełnym badaniem belki do zniszczenia (wykres siła-ugięcie). Sprawdzono ją z rozwiązaniami ręcznymi i As,min. To zadanie dla etapu walidacji; krzywe siła-ugięcie zebrał wycinek 06 (`dane/krzywe-sila-ugiecie.json`, pliku nie sprawdzałem).
- Przykład Jaromskiej nie podaje otuliny. Przyjąłem c = h − d − φ/2.

## Źródła

- [EC2] EN 1992-1-1:2004 z AC, kopia BS EN: https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf
- [NA] PN-EN 1992-1-1:2008/Ap3:2018-08, PKN: https://sklep.pkn.pl/fileuploader/download/download/?d=0&fileId=7859 ; wersja ujednolicona NA:2018-11: https://sklep.pkn.pl/pn-en-1992-1-1-2008-na-2018-11p.html
- [ECP] Eurocode 2 Worked Examples, rev. A 2017: https://www.theconcreteinitiative.eu/images/ECP_Documents/Eurocode2_WorkedExamples.pdf
- [ECP-K] Eurocode 2 Commentary, rev. A 2017: https://www.theconcreteinitiative.eu/images/ECP_Documents/Eurocode2_Commentary.pdf
- [PS] Przegląd Spawalnictwa 8/2012, tabl. I: https://distantreader.org/stacks/journals/pspaw/pspaw-369.pdf
- [CPJS-1] Jak projektować odpowiedzialnie?: https://epstal.pl/lib/uep7m0/jak-projektowac-odpowiedzialnie-lozjzje5.pdf
- [CPJS-2] STWiORB dla B500SP: https://epstal.pl/lib/uep7m0/stwiorb_stal-zbrojeniowa-b500sp-lo8n3d6y.pdf
- [B02] PN-B-03264:2002, tabl. 5, za: https://poradnikinzyniera.pl/charakterystyka-stali-wlasciwosci-klasyfikacja-i-zastosowania-w-inzynierii/ i https://epstal.pl/lib/uep7m0/nr-1-lozk2yuh.pdf
- [B99] PN-B-03264:1999, tabl. 5, za: https://zanotowane.pl/210/2033/
- [S4U] Struct4U, M-N-κ: https://struct4u.com/learn/m-n-kappa-diagram/
- [MCFT] The Modified Compression Field Theory: Then and Now, ACI SP-328: https://carleton.ca/sadeghian/wp-content/uploads/The-Modified-Compression-Field-Theory-Then-and-Now.pdf
- [ZAK] Zakaria, Ueda, Wu, Meng, J. Adv. Concrete Technology 7(1), 2009, 79-96: https://j-act.org/headers/7_79.pdf
- [GANZ] H. R. Ganz, 2nd Generation of Eurocode 2, 8.12.2023 (numery slajdów): http://fib.bme.hu/2023-12-08-Webinar/2nd%20Generation%20Eurocode%202%20Concrete%20Structures%20-%20GANZ%202023-12-08-final.pdf
- [STU] A. Pérez Caldentey, stufib, 17.09.2024 (numery slajdów): https://stufib.nl/wp-content/uploads/2024/09/2024-09-17-The-2nd-Generation-Eurocode2-Key-Updates-in-Concrete-Structures-Alejandro-Perez-Caldentey-FHECOR.pdf
- [BP] Blueprints, biblioteka wzorów w Pythonie, licencja MIT: https://github.com/Blueprints-org/blueprints . Zawiera wzory z rozdz. 3 i 7 normy z 2004 r., więc nadaje się do niezależnego sprawdzenia silnika.
- IDEA StatiCa, ścinanie w nowym EC2: https://www.ideastatica.com/support-center/support-center-knowledge-base/shear-in-the-new-eurocode-2-where-do-the-results-really-change
- [PKN-S] https://sklep.pkn.pl/normy/pn-en-1992-1-1-2024-05e.html
- [PKN-E] https://www.pkn.pl/normalizacja/sektory-normalizacji/budownictwo-i-konstrukcje-budowlane/eurokody (aktualizacja: czerwiec 2026)
- [PKN-10] Komunikat Prezesa PKN nr 10/2026 z 1.10.2026: https://pkn.pl/sites/default/files/sites/default/files/imce/files/komunikaty/Komunikat_nr%2010_2026.pdf
- [WT] Dz.U. 2026 poz. 1579: https://dziennikustaw.gov.pl/D2026000157901.pdf
- Źródła przykładów (JRC, Dlubal, Wiley, Graitec, Pędziwiatr, Jaromska, Concrete Centre) mają adres i stronę w `przyklady-sgu.json`.

Skrypty: `.tmp/02-materialy/skrypty/` (`ec2.py` wzory, `przyklady.py` przeliczenie, `dane.py` generator JSON, `waliduj.py` kontrola, `symul2.py` M-κ, `uklad_rys.py` i `rysy_ukosne.py` rysy).
