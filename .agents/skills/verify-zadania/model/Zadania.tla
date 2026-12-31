---- MODULE Zadania ----
EXTENDS Integers, Sequences, FiniteSets

CONSTANT Zakresy

VARIABLES zakres, dane, rozdane, zapisany, lista, uLudzi, zapomnial, cofnal, tryb, ekran, czyta, naglowek, pamiec, niezapisane, klopot, wpisane, zginelo, oddane, pole, dokument, agent, agentZna, zaslonil, belka, rama, element, ulozone, rozmowa, uklady, wersje, zmian, wydane, porzucone, kopie

prowadzacy == <<dane, rozdane, zapisany, lista, uLudzi, zapomnial, cofnal>>
wPamieci == <<naglowek, pamiec, niezapisane, klopot, wpisane, zginelo>>
student == <<tryb, ekran, czyta, wPamieci, oddane, pole>>
zAgentem == <<dokument, agent, agentZna, zaslonil>>
wDwochUkladach == <<uklady, wersje, zmian, wydane, porzucone, kopie>>
obok == <<zakres, belka, rama, element, ulozone, rozmowa, wDwochUkladach>>
vars == <<prowadzacy, student, zAgentem, obok>>

Okna == {1, 2}
Wersje == {1, 2}
UzywaneOkna == IF zakres = "dwa okna" THEN Okna ELSE {1}
Numery == IF zakres \in {"pamiec", "pole"} THEN {7, 8} ELSE {7}
NumeryWLinkach == IF zakres \in {"pamiec", "pole"} THEN {8} ELSE {}
Pytania == IF zakres = "dwa okna" THEN {"M", "A"} ELSE {"M"}
ZawodnaPamiec == zakres = "pamiec"

BezNumeru == 0
NieRozdane == {}
NieOddane == 0
Nikt == [okno |-> 0, widzial |-> "nic"]
BezNaglowka == [wersja |-> 0, numer |-> BezNumeru]
Pusto == [wersja |-> 0, numer |-> BezNumeru, liczby |-> {}]
NieCzyta == [wersja |-> 0, numer |-> BezNumeru, udany |-> TRUE, naglowek |-> BezNaglowka, liczby |-> {}]
NicNieCzeka == [numer |-> FALSE, liczby |-> {}]
BezKlopotu == [zapis |-> FALSE, odczyt |-> FALSE]
BezListy == [dane |-> 0, rozdane |-> NieRozdane]
PustePole == {}
NajwiecejZmian == 2
NajwiecejRozdan == 1
Najpozniej == 99
BezPytania == [nr |-> 0, kiedy |-> 0, zna |-> {}, tresc |-> {}, rozdane |-> {}]
PierwszaWersja == [nr |-> 1, kiedy |-> 1, zna |-> {}, tresc |-> {}, rozdane |-> {}]
OtwartyUklad(w) == [zyje |-> TRUE, nr |-> w.nr, kiedy |-> w.kiedy, zna |-> w.zna, tresc |-> w.tresc, rozdane |-> w.rozdane, zapisany |-> TRUE, pyta |-> BezPytania]
ZamknietyUklad == [OtwartyUklad(BezPytania) EXCEPT !.zyje = FALSE]

Init ==
  /\ zakres \in Zakresy
  /\ dane = 1
  /\ rozdane = NieRozdane
  /\ zapisany = [dane |-> 1, rozdane |-> NieRozdane]
  /\ lista = BezListy
  /\ uLudzi = {}
  /\ zapomnial = "nie"
  /\ cofnal = FALSE
  /\ tryb = [o \in Okna |-> "bez zadania"]
  /\ ekran = [o \in Okna |-> Pusto]
  /\ czyta = [o \in Okna |-> NieCzyta]
  /\ naglowek = BezNaglowka
  /\ pamiec = {}
  /\ niezapisane = [o \in Okna |-> NicNieCzeka]
  /\ klopot = [o \in Okna |-> BezKlopotu]
  /\ wpisane = {}
  /\ zginelo = "nic"
  /\ oddane = NieOddane
  /\ pole = PustePole
  /\ dokument = [o \in Okna |-> "swoj"]
  /\ agent = Nikt
  /\ agentZna = {}
  /\ zaslonil = FALSE
  /\ belka = "nie szuka"
  /\ rama = "nie stoi"
  /\ element = 1
  /\ ulozone = <<"nic", 0>>
  /\ rozmowa = "nie zaczeta"
  /\ uklady = [o \in Okna |-> IF zakres = "dwa uklady" THEN OtwartyUklad(PierwszaWersja) ELSE ZamknietyUklad]
  /\ wersje = {PierwszaWersja}
  /\ zmian = 0
  /\ wydane = {}
  /\ porzucone = {}
  /\ kopie = [tresc |-> {}, rozdane |-> {}]

Teraz == [dane |-> dane, rozdane |-> rozdane]
Ostrzega == \E w \in rozdane : w # dane
GrupaMaInneBelki == \E w \in uLudzi : w # dane
Zapomina(przez) == zapomnial' = IF zapomnial = "nie" /\ ~(rozdane \subseteq rozdane') THEN przez ELSE zapomnial

KoniecDrogi == zakres = "droga" /\ oddane # NieOddane
TrwaOtwieranie == \E o \in Okna : czyta[o] # NieCzyta
UkladaZadanie == zakres = "uklad" \/ (zakres = "droga" /\ ~TrwaOtwieranie)
PracujeStudent(o) == o \in UzywaneOkna /\ (zakres \in {"dwa okna", "pamiec", "agent", "pole"} \/ (zakres = "droga" /\ ~TrwaOtwieranie))

Rozdaje ==
  /\ zakres \in {"dwa okna", "pamiec", "agent", "pole"} \/ UkladaZadanie
  /\ dane \notin uLudzi \/ dane \notin rozdane
  /\ uLudzi' = uLudzi \cup {dane}
  /\ rozdane' = rozdane \cup {dane}
  /\ Zapomina("drugie rozdanie")
  /\ UNCHANGED <<dane, zapisany, lista, cofnal, student, zAgentem, obok>>

ZmieniaDane ==
  /\ UkladaZadanie
  /\ \E w \in Wersje \ {dane} : dane' = w
  /\ UNCHANGED <<rozdane, zapisany, lista, uLudzi, zapomnial, cofnal, student, zAgentem, obok>>

WracaDoRozdanych ==
  /\ UkladaZadanie
  /\ dane \notin rozdane
  /\ dane' \in rozdane
  /\ UNCHANGED <<rozdane, zapisany, lista, uLudzi, zapomnial, cofnal, student, zAgentem, obok>>

WszyscyMajaTeDane ==
  /\ UkladaZadanie
  /\ dane \in rozdane
  /\ Ostrzega
  /\ rozdane' = {dane}
  /\ uLudzi' = {dane}
  /\ UNCHANGED <<dane, zapisany, lista, zapomnial, cofnal, student, zAgentem, obok>>

MijaCisza ==
  /\ zakres = "uklad"
  /\ zapisany # Teraz
  /\ zapisany' = Teraz
  /\ UNCHANGED <<dane, rozdane, lista, uLudzi, zapomnial, cofnal, student, zAgentem, obok>>

ZamykaIWracaDoUkladu ==
  /\ zakres = "uklad"
  /\ zapisany # Teraz
  /\ LET naZamknieciu == Teraz
     IN /\ zapisany' = naZamknieciu
        /\ dane' = naZamknieciu.dane
        /\ rozdane' = naZamknieciu.rozdane
        /\ cofnal' = (cofnal \/ naZamknieciu # Teraz)
  /\ UNCHANGED <<lista, uLudzi, zapomnial, student, zAgentem, obok>>

OtwieraZadanieZPliku ==
  /\ zakres = "uklad"
  /\ rozdane # NieRozdane
  /\ zapisany' = Teraz
  /\ rozdane' = rozdane
  /\ Zapomina("plik")
  /\ UNCHANGED <<dane, lista, uLudzi, cofnal, student, zAgentem, obok>>

DrugieOknoPokazujeListe ==
  /\ zakres = "uklad"
  /\ lista = BezListy
  /\ lista' = zapisany
  /\ UNCHANGED <<dane, rozdane, zapisany, uLudzi, zapomnial, cofnal, student, zAgentem, obok>>

OtwieraZDawnejListy ==
  /\ lista # BezListy
  /\ zapisany' = Teraz
  /\ LET zListy == Teraz
     IN /\ dane' = zListy.dane
        /\ rozdane' = zListy.rozdane
  /\ lista' = BezListy
  /\ Zapomina("drugie okno")
  /\ UNCHANGED <<uLudzi, cofnal, student, zAgentem, obok>>

TaSama(l, k) == l[1] = k[1] /\ l[2] = k[2]
Najnowsze(dawne, nowe) == {l \in dawne : \A k \in nowe : ~TaSama(l, k)} \cup nowe
NaEkranie(k) == {l \in k.liczby : l[2] = k.numer}

ZatwierdzonePrzyWyjsciu == pole
ZginelaZPola == ~(pole \subseteq pamiec')
Zginely == ~(wpisane' \subseteq pamiec' \cup UNION {niezapisane'[o].liczby : o \in Okna})
Zginie(przez) == zginelo' = IF zginelo # "nic" THEN zginelo ELSE IF ZginelaZPola THEN "z pola" ELSE IF Zginely THEN przez ELSE "nic"
TylkoZPolaMozeZginac == zginelo' = IF zginelo = "nic" /\ ZginelaZPola THEN "z pola" ELSE zginelo

ZapisUdany(o, nowyNaglowek, liczby) ==
  /\ naglowek' = nowyNaglowek
  /\ pamiec' = Najnowsze(pamiec, Najnowsze(niezapisane[o].liczby, liczby))
  /\ niezapisane' = [niezapisane EXCEPT ![o] = NicNieCzeka]
  /\ klopot' = [klopot EXCEPT ![o].zapis = FALSE]

ZapisNieudany(o, zNumerem, liczby) ==
  /\ ZawodnaPamiec
  /\ niezapisane' = [niezapisane EXCEPT ![o] = [numer |-> @.numer \/ zNumerem, liczby |-> Najnowsze(@.liczby, liczby)]]
  /\ klopot' = [klopot EXCEPT ![o].zapis = TRUE]
  /\ UNCHANGED <<naglowek, pamiec>>

ZapisujeNumer(o, k) == ZapisUdany(o, [wersja |-> k.wersja, numer |-> k.numer], ZatwierdzonePrzyWyjsciu) \/ ZapisNieudany(o, TRUE, {})

ZapisujeLiczbe(o, k, liczba) ==
  \/ ZapisUdany(o, IF niezapisane[o].numer THEN [wersja |-> k.wersja, numer |-> k.numer] ELSE naglowek, {liczba})
  \/ ZapisNieudany(o, FALSE, {liczba})

Czyta(o, w, n) ==
  /\ ~KoniecDrogi
  /\ czyta[o] = NieCzyta
  /\ \E udany \in {TRUE} \cup (IF ZawodnaPamiec THEN {FALSE} ELSE {}) :
       czyta' = [czyta EXCEPT ![o] = [wersja |-> w, numer |-> n, udany |-> udany, naglowek |-> IF udany THEN naglowek ELSE BezNaglowka, liczby |-> IF udany THEN pamiec ELSE {}]]
  /\ UNCHANGED <<prowadzacy, tryb, ekran, wPamieci, oddane, pole, zAgentem, obok>>

OtwieraLink(o) ==
  /\ PracujeStudent(o)
  /\ \E w \in uLudzi, n \in {BezNumeru} \cup NumeryWLinkach : Czyta(o, w, n)

WracaDoZaczetego(o) ==
  /\ PracujeStudent(o)
  /\ tryb[o] # "zadanie"
  /\ naglowek # BezNaglowka
  /\ Czyta(o, naglowek.wersja, naglowek.numer)

Pierwszy(numery) == LET niezerowe == SelectSeq(numery, LAMBDA n : n # BezNumeru) IN IF niezerowe = <<>> THEN BezNumeru ELSE Head(niezerowe)

Otwarte(o) == [wersja |-> czyta[o].wersja, numer |-> Pierwszy(<<czyta[o].numer, ekran[o].numer, czyta[o].naglowek.numer>>), liczby |-> Najnowsze(Najnowsze(czyta[o].liczby, niezapisane[o].liczby), ekran[o].liczby)]

PokazujeZadanie(o) ==
  /\ czyta[o] # NieCzyta
  /\ czyta' = [czyta EXCEPT ![o] = NieCzyta]
  /\ tryb' = [tryb EXCEPT ![o] = "zadanie"]
  /\ ekran' = [ekran EXCEPT ![o] = [Otwarte(o) EXCEPT !.liczby = Najnowsze(@, ZatwierdzonePrzyWyjsciu)]]
  /\ wpisane' = Najnowsze(wpisane, pole)
  /\ pole' = PustePole
  /\ IF Otwarte(o).numer = BezNumeru
     THEN klopot' = [klopot EXCEPT ![o].odczyt = ~czyta[o].udany] /\ UNCHANGED <<naglowek, pamiec, niezapisane>>
     ELSE \/ /\ naglowek' = [wersja |-> Otwarte(o).wersja, numer |-> Otwarte(o).numer]
             /\ pamiec' = Najnowsze(pamiec, Najnowsze(niezapisane[o].liczby, ZatwierdzonePrzyWyjsciu))
             /\ niezapisane' = [niezapisane EXCEPT ![o] = NicNieCzeka]
             /\ klopot' = [klopot EXCEPT ![o] = [zapis |-> FALSE, odczyt |-> ~czyta[o].udany]]
          \/ /\ ZawodnaPamiec
             /\ niezapisane' = [niezapisane EXCEPT ![o].numer = TRUE]
             /\ klopot' = [klopot EXCEPT ![o] = [zapis |-> TRUE, odczyt |-> ~czyta[o].udany]]
             /\ UNCHANGED <<naglowek, pamiec>>
  /\ zginelo' = IF zginelo # "nic" THEN zginelo
                ELSE IF ZginelaZPola \/ ~(pole \subseteq ekran'[o].liczby) THEN "z pola"
                ELSE IF ~(ekran[o].liczby \subseteq ekran'[o].liczby) THEN "ponowne otwarcie"
                ELSE IF Zginely THEN (IF czyta[o].udany THEN "ponowne otwarcie" ELSE "zly odczyt")
                ELSE IF ~(Najnowsze(Najnowsze(czyta[o].liczby, niezapisane[o].liczby), ekran[o].liczby) \subseteq ekran'[o].liczby) THEN "zwykla praca"
                ELSE "nic"
  /\ UNCHANGED <<prowadzacy, oddane, zAgentem, obok>>

WpisujeNumer(o) ==
  /\ PracujeStudent(o)
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ \E n \in Numery \ {ekran[o].numer} :
       /\ ekran' = [ekran EXCEPT ![o].numer = n, ![o].liczby = Najnowsze(@, ZatwierdzonePrzyWyjsciu)]
       /\ wpisane' = Najnowsze(wpisane, pole)
       /\ pole' = PustePole
       /\ ZapisujeNumer(o, ekran'[o])
       /\ Zginie("inny numer")
  /\ UNCHANGED <<prowadzacy, tryb, czyta, oddane, zAgentem, obok>>

PiszeWPolu(o) ==
  /\ zakres = "pole"
  /\ PracujeStudent(o)
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ pole = PustePole
  /\ LET liczba == <<"M", ekran[o].numer, ekran[o].wersja>>
     IN /\ liczba \notin ekran[o].liczby
        /\ pole' = {liczba}
  /\ UNCHANGED <<prowadzacy, tryb, ekran, czyta, wPamieci, oddane, zAgentem, obok>>

ZatwierdzaPole(o) ==
  /\ PracujeStudent(o)
  /\ pole # PustePole
  /\ ekran' = [ekran EXCEPT ![o].liczby = Najnowsze(@, pole)]
  /\ wpisane' = Najnowsze(wpisane, pole)
  /\ pole' = PustePole
  /\ ZapisUdany(o, naglowek, pole)
  /\ TylkoZPolaMozeZginac
  /\ UNCHANGED <<prowadzacy, tryb, czyta, oddane, zAgentem, obok>>

WpisujeLiczbe(o) ==
  /\ PracujeStudent(o)
  /\ zakres # "pole"
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ \E p \in Pytania :
       LET liczba == <<p, ekran[o].numer, ekran[o].wersja>>
       IN /\ liczba \notin ekran[o].liczby
          /\ ekran' = [ekran EXCEPT ![o].liczby = Najnowsze(@, {liczba})]
          /\ wpisane' = Najnowsze(wpisane, {liczba})
          /\ ZapisujeLiczbe(o, ekran[o], liczba)
          /\ Zginie(IF ekran[o].liczby = pamiec THEN "zwykla praca" ELSE "drugie okno")
  /\ UNCHANGED <<prowadzacy, tryb, czyta, oddane, pole, zAgentem, obok>>

OdswiezaOkno(o) ==
  /\ PracujeStudent(o)
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ tryb' = [tryb EXCEPT ![o] = "bez zadania"]
  /\ ekran' = [ekran EXCEPT ![o] = Pusto]
  /\ czyta' = [czyta EXCEPT ![o] = NieCzyta]
  /\ agent' = IF agent.okno = o THEN Nikt ELSE agent
  /\ wpisane' = Najnowsze(wpisane \ (niezapisane[o].liczby \ pamiec), pole)
  /\ pamiec' = Najnowsze(pamiec, ZatwierdzonePrzyWyjsciu)
  /\ pole' = PustePole
  /\ TylkoZPolaMozeZginac
  /\ niezapisane' = [niezapisane EXCEPT ![o] = NicNieCzeka]
  /\ klopot' = [klopot EXCEPT ![o] = BezKlopotu]
  /\ UNCHANGED <<prowadzacy, naglowek, oddane, dokument, agentZna, zaslonil, obok>>

WychodziZZadania(o) ==
  /\ PracujeStudent(o)
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ tryb' = [tryb EXCEPT ![o] = "bez zadania"]
  /\ ekran' = [ekran EXCEPT ![o] = Pusto]
  /\ klopot' = [klopot EXCEPT ![o].odczyt = FALSE]
  /\ wpisane' = Najnowsze(wpisane, pole)
  /\ pamiec' = Najnowsze(pamiec, ZatwierdzonePrzyWyjsciu)
  /\ pole' = PustePole
  /\ TylkoZPolaMozeZginac
  /\ UNCHANGED <<prowadzacy, czyta, naglowek, niezapisane, oddane, zAgentem, obok>>

Oddaje(o) ==
  /\ zakres = "droga"
  /\ PracujeStudent(o)
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ NaEkranie(ekran[o]) = {<<p, ekran[o].numer, ekran[o].wersja>> : p \in Pytania}
  /\ oddane' = ekran[o].wersja
  /\ UNCHANGED <<prowadzacy, tryb, ekran, czyta, wPamieci, pole, zAgentem, obok>>

OtwieraBelkeWProgramie(o) ==
  /\ zakres = "agent"
  /\ o \in UzywaneOkna
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ dokument[o] = "swoj"
  /\ dokument' = [dokument EXCEPT ![o] = "z zadania"]
  /\ agent' = IF agent.okno = o THEN [agent EXCEPT !.widzial = "zmieniony"] ELSE agent
  /\ UNCHANGED <<prowadzacy, student, agentZna, zaslonil, obok>>

OtwieraSwojaBelke(o) ==
  /\ zakres = "agent"
  /\ dokument[o] = "z zadania"
  /\ dokument' = [dokument EXCEPT ![o] = "swoj"]
  /\ agent' = IF agent.okno = o THEN [agent EXCEPT !.widzial = "zmieniony"] ELSE agent
  /\ UNCHANGED <<prowadzacy, student, agentZna, zaslonil, obok>>

AgentWolnoPytac(o) == tryb[o] # "zadanie" /\ dokument[o] # "z zadania"

AgentCzyta(o) ==
  /\ zakres = "agent"
  /\ o \in UzywaneOkna
  /\ AgentWolnoPytac(o)
  /\ agentZna' = agentZna \cup (IF tryb[o] = "zadanie" THEN {"zadanie"} ELSE {}) \cup (IF dokument[o] = "z zadania" THEN {"belka z zadania"} ELSE {})
  /\ UNCHANGED <<prowadzacy, student, dokument, agent, zaslonil, obok>>

AgentZaczynaOtwierac(o) ==
  /\ zakres = "agent"
  /\ o \in UzywaneOkna
  /\ agent = Nikt
  /\ AgentWolnoPytac(o)
  /\ agent' = [okno |-> o, widzial |-> dokument[o]]
  /\ UNCHANGED <<prowadzacy, student, dokument, agentZna, zaslonil, obok>>

AgentOtwiera(o) ==
  /\ agent.okno = o
  /\ agent' = Nikt
  /\ IF dokument[o] = agent.widzial /\ AgentWolnoPytac(o)
     THEN /\ dokument' = [dokument EXCEPT ![o] = "swoj"]
          /\ zaslonil' = (zaslonil \/ tryb[o] = "zadanie")
     ELSE UNCHANGED <<dokument, zaslonil>>
  /\ UNCHANGED <<prowadzacy, student, agentZna, obok>>

LiczydloSzuka ==
  /\ zakres = "liczenie"
  /\ belka # "szuka"
  /\ belka' = "szuka"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, element, ulozone, rozmowa, wDwochUkladach>>

LiczydloOddaje ==
  /\ belka = "szuka"
  /\ belka' = "jest"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, element, ulozone, rozmowa, wDwochUkladach>>

LiczydloPada ==
  /\ belka = "szuka"
  /\ belka' = "nie udalo sie"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, element, ulozone, rozmowa, wDwochUkladach>>

BrakZadanych == rozmowa \in {"nie zaczeta", "bez pytan"}
SaPytania == ulozone = <<rama, element>>
PytaniaCzekajaNaStart == SaPytania /\ rama = "stoi" /\ BrakZadanych

UkladaPytania ==
  /\ zakres = "obrona"
  /\ ~SaPytania \/ PytaniaCzekajaNaStart
  /\ ulozone' = <<rama, element>>
  /\ rozmowa' = IF rama = "stoi" /\ BrakZadanych THEN "pyta" ELSE rozmowa
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama, element, wDwochUkladach>>

ZmieniaRame ==
  /\ zakres = "obrona"
  /\ ~PytaniaCzekajaNaStart
  /\ rama' = IF rama = "stoi" THEN "nie stoi" ELSE "stoi"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, element, ulozone, rozmowa, wDwochUkladach>>

OdpowiadaDobrze ==
  /\ rozmowa = "pyta"
  /\ rama = "stoi"
  /\ SaPytania
  /\ rozmowa' = "skonczona"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama, element, ulozone, wDwochUkladach>>

WybieraElement ==
  /\ zakres = "obrona"
  /\ ~PytaniaCzekajaNaStart
  /\ element' = 3 - element
  /\ rozmowa' = "nie zaczeta"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama, ulozone, wDwochUkladach>>

Niezastapione(w) == {v \in w : \A x \in w : v.nr \notin x.zna}
Najnowsza(w) == CHOOSE x \in w : \A y \in w : y.kiedy < x.kiedy \/ (y.kiedy = x.kiedy /\ y.nr <= x.nr)

ZapamietajUklady(okna, zapisane) ==
  LET zywe == {okna[o] : o \in {i \in Okna : okna[i].zyje}}
      obecne == zapisane \cup zywe \cup {u.pyta : u \in zywe}
      miejsce(x, wsrod) == Cardinality({y \in wsrod : 0 < y /\ y <= x})
      nr(x) == miejsce(x, {v.nr : v \in obecne})
      kiedy(x) == miejsce(x, {v.kiedy : v \in obecne})
      znane(zna) == {nr(x) : x \in zna \cap {v.nr : v \in obecne}}
      odNowa(v) == [v EXCEPT !.nr = nr(@), !.kiedy = kiedy(@), !.zna = znane(@)]
  IN /\ wersje' = {odNowa(v) : v \in zapisane}
     /\ uklady' = [o \in Okna |-> IF okna[o].zyje THEN [odNowa(okna[o]) EXCEPT !.pyta = odNowa(@)] ELSE ZamknietyUklad]

WersjaOkna(u) == [nr |-> Najpozniej, kiedy |-> u.kiedy, zna |-> u.zna \cup {u.nr}, tresc |-> u.tresc, rozdane |-> u.rozdane]
WPamieciPo(u) == Niezastapione(wersje \cup {WersjaOkna(u)})
ZInnegoOkna(u) == {x \in WPamieciPo(u) : x.nr # Najpozniej}
Inne(u, w) == {x \in w : x.tresc # u.tresc}
TakieSame(u, w) == {x \in w : x.tresc = u.tresc}

Rozstrzyga(u, w) ==
  LET razem == u.rozdane \cup UNION {x.rozdane : x \in TakieSame(u, w)}
  IN [u EXCEPT !.zna = @ \cup UNION {x.zna \cup {x.nr} : x \in TakieSame(u, w)}, !.rozdane = razem, !.zapisany = razem = u.rozdane,
               !.pyta = IF Inne(u, w) = {} THEN BezPytania ELSE Najnowsza(Inne(u, w))]

ZapisujeZeZmianami(o, u) ==
  ZapamietajUklady([uklady EXCEPT ![o] = Rozstrzyga([u EXCEPT !.nr = Najpozniej, !.zna = @ \cup {u.nr}], ZInnegoOkna(u))], WPamieciPo(u))

UkladaBezPytania(o) == uklady[o].zyje /\ uklady[o].pyta = BezPytania
PozaUkladami == <<prowadzacy, student, zAgentem, zakres, belka, rama, element, ulozone, rozmowa>>

ZmieniaUklad(o) ==
  /\ UkladaBezPytania(o)
  /\ zmian < NajwiecejZmian
  /\ zmian' = zmian + 1
  /\ ZapamietajUklady([uklady EXCEPT ![o].tresc = @ \cup {zmian + 1}, ![o].kiedy = Najpozniej, ![o].zapisany = FALSE], wersje)
  /\ UNCHANGED <<PozaUkladami, wydane, porzucone, kopie>>

RozdajeUklad(o) ==
  /\ UkladaBezPytania(o)
  /\ uklady[o].tresc \notin wydane
  /\ Cardinality(wydane) < NajwiecejRozdan
  /\ wydane' = wydane \cup {uklady[o].tresc}
  /\ uklady' = [uklady EXCEPT ![o].rozdane = @ \cup {uklady[o].tresc}, ![o].zapisany = FALSE]
  /\ UNCHANGED <<PozaUkladami, wersje, zmian, porzucone, kopie>>

ZapisujeUklad(o) ==
  /\ UkladaBezPytania(o)
  /\ ~uklady[o].zapisany
  /\ ZapisujeZeZmianami(o, uklady[o])
  /\ UNCHANGED <<PozaUkladami, zmian, wydane, porzucone, kopie>>

ZamykaUklad(o) ==
  /\ uklady[o].zyje
  /\ ZapamietajUklady([uklady EXCEPT ![o] = ZamknietyUklad], IF uklady[o].zapisany THEN wersje ELSE WPamieciPo(uklady[o]))
  /\ UNCHANGED <<PozaUkladami, zmian, wydane, porzucone, kopie>>

OtwieraUklad(o) ==
  /\ zakres = "dwa uklady"
  /\ ~uklady[o].zyje
  /\ wersje # {}
  /\ LET w == Najnowsza(wersje)
     IN ZapamietajUklady([uklady EXCEPT ![o] = Rozstrzyga(OtwartyUklad(w), wersje \ {w})], wersje)
  /\ UNCHANGED <<PozaUkladami, zmian, wydane, porzucone, kopie>>

ZeZnana(u, x) == [u EXCEPT !.kiedy = Najpozniej, !.zna = @ \cup x.zna \cup {x.nr}, !.rozdane = @ \cup x.rozdane, !.pyta = BezPytania]

ZostawiaMoja(o) ==
  /\ uklady[o].pyta # BezPytania
  /\ ZapisujeZeZmianami(o, ZeZnana(uklady[o], uklady[o].pyta))
  /\ porzucone' = porzucone \cup (uklady[o].pyta.tresc \ uklady[o].tresc)
  /\ UNCHANGED <<PozaUkladami, zmian, wydane, kopie>>

BierzeDruga(o) ==
  /\ uklady[o].pyta # BezPytania
  /\ LET nowsze == {x \in wersje : uklady[o].pyta.nr \in x.zna}
         druga == IF nowsze = {} THEN uklady[o].pyta ELSE Najnowsza(nowsze)
     IN /\ ZapisujeZeZmianami(o, [ZeZnana(uklady[o], druga) EXCEPT !.tresc = druga.tresc])
        /\ porzucone' = porzucone \cup (uklady[o].tresc \ druga.tresc)
  /\ UNCHANGED <<PozaUkladami, zmian, wydane, kopie>>

ZostawiaObie(o) ==
  /\ uklady[o].pyta # BezPytania
  /\ kopie' = [tresc |-> kopie.tresc \cup uklady[o].tresc, rozdane |-> kopie.rozdane \cup uklady[o].rozdane]
  /\ ZapamietajUklady([uklady EXCEPT ![o] = ZamknietyUklad], {x \in wersje : x.nr # uklady[o].nr})
  /\ UNCHANGED <<PozaUkladami, zmian, wydane, porzucone>>

Next ==
  \/ Rozdaje
  \/ ZmieniaDane
  \/ WracaDoRozdanych
  \/ WszyscyMajaTeDane
  \/ MijaCisza
  \/ ZamykaIWracaDoUkladu
  \/ OtwieraZadanieZPliku
  \/ DrugieOknoPokazujeListe
  \/ OtwieraZDawnejListy
  \/ \E o \in Okna : OtwieraLink(o)
  \/ \E o \in Okna : PokazujeZadanie(o)
  \/ \E o \in Okna : WpisujeNumer(o)
  \/ \E o \in Okna : WpisujeLiczbe(o)
  \/ \E o \in Okna : OdswiezaOkno(o)
  \/ \E o \in Okna : WychodziZZadania(o)
  \/ \E o \in Okna : WracaDoZaczetego(o)
  \/ \E o \in Okna : Oddaje(o)
  \/ \E o \in Okna : OtwieraBelkeWProgramie(o)
  \/ \E o \in Okna : OtwieraSwojaBelke(o)
  \/ \E o \in Okna : AgentCzyta(o)
  \/ \E o \in Okna : AgentZaczynaOtwierac(o)
  \/ \E o \in Okna : AgentOtwiera(o)
  \/ \E o \in Okna : PiszeWPolu(o)
  \/ \E o \in Okna : ZatwierdzaPole(o)
  \/ \E o \in Okna : ZmieniaUklad(o)
  \/ \E o \in Okna : RozdajeUklad(o)
  \/ \E o \in Okna : ZapisujeUklad(o)
  \/ \E o \in Okna : ZamykaUklad(o)
  \/ \E o \in Okna : OtwieraUklad(o)
  \/ \E o \in Okna : ZostawiaMoja(o)
  \/ \E o \in Okna : BierzeDruga(o)
  \/ \E o \in Okna : ZostawiaObie(o)
  \/ LiczydloSzuka
  \/ LiczydloOddaje
  \/ LiczydloPada
  \/ UkladaPytania
  \/ ZmieniaRame
  \/ OdpowiadaDobrze
  \/ WybieraElement

Spec == Init /\ [][Next]_vars

NapisPrzyLiczbie(l, k) == IF l[3] = k.wersja THEN "Ocena" ELSE "Ta liczba jest do poprzednich danych"

NapisPrzyBelce ==
  IF belka = "nie udalo sie" THEN "Nie udalo sie policzyc"
  ELSE IF belka = "szuka" THEN "Szukam belki"
  ELSE "Belka"

NapisNaObronie ==
  IF ~SaPytania THEN "Ukladam pytania"
  ELSE IF rama = "nie stoi" THEN "Najpierw popraw rame"
  ELSE IF BrakZadanych THEN "Ukladam pytania"
  ELSE IF rozmowa = "pyta" THEN "Pytanie"
  ELSE "Na kazde pytanie masz dobra odpowiedz"

ProwadzacyWieOZmianie == GrupaMaInneBelki /\ zapomnial = "nie" => Ostrzega
UkladWracaPoZamknieciu == ~cofnal
LiczbyWracaja == zginelo # "zwykla praca"
LiczbyPrzySwoimNumerze == \A o \in Okna : \A l \in NaEkranie(ekran[o]) : l[2] = ekran[o].numer
AgentOdmawiaPrzyZadaniu == "zadanie" \notin agentZna

DrugieRozdanieOstrzega == GrupaMaInneBelki /\ zapomnial = "drugie rozdanie" => Ostrzega
PlikPamietaRozdanie == GrupaMaInneBelki /\ zapomnial = "plik" => Ostrzega
DrugieOknoPamietaRozdanie == GrupaMaInneBelki /\ zapomnial = "drugie okno" => Ostrzega
StudentWieOInnychDanych == \A o \in Okna : \A l \in NaEkranie(ekran[o]) : l[3] # ekran[o].wersja => NapisPrzyLiczbie(l, ekran[o]) = "Ta liczba jest do poprzednich danych"
LiczbyPrzezyjaZmianeNumeru == zginelo # "inny numer"
LiczbyPrzezyjaPonowneOtwarcie == zginelo # "ponowne otwarcie"
LiczbyPrzezyjaDrugieOkno == zginelo # "drugie okno"
LiczbyPrzezyjaZlyOdczyt == zginelo # "zly odczyt"
EkranMowiZeNieZapisal == \A o \in Okna : niezapisane[o] # NicNieCzeka => klopot[o].zapis
ZadanieWracaBezLinku == \A o \in UzywaneOkna : tryb[o] = "bez zadania" /\ pamiec # {} => czyta[o] # NieCzyta \/ ENABLED WracaDoZaczetego(o)
ZadanieDaSieZamknac == \A o \in UzywaneOkna : tryb[o] = "zadanie" => ENABLED WychodziZZadania(o)
AgentNieZaslaniaZadania == ~zaslonil
AgentNieZnaBelkiZZadania == "belka z zadania" \notin agentZna
PorazkeLiczeniaWidac == belka = "nie udalo sie" => NapisPrzyBelce # "Szukam belki"
ChwaliDopieroPoPytaniach == NapisNaObronie = "Na kazde pytanie masz dobra odpowiedz" => rozmowa = "skonczona"
LiczbaZPolaWraca == zginelo # "z pola"
ZmianaZDrugiegoOknaNieGinie == \A z \in 1..zmian : z \in porzucone \cup kopie.tresc \cup UNION {v.tresc : v \in wersje} \cup UNION {uklady[o].tresc : o \in {i \in Okna : ~uklady[i].zapisany}}
RozdanieZDrugiegoOknaZostaje == wydane \subseteq kopie.rozdane \cup UNION {v.rozdane : v \in wersje} \cup UNION {uklady[o].rozdane : o \in {i \in Okna : ~uklady[i].zapisany}}
ObronaZadajePytania == rama = "stoi" /\ SaPytania => rozmowa # "bez pytan"
====
