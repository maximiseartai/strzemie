---- MODULE Zadania ----
EXTENDS Integers, Sequences

CONSTANT Zakresy

VARIABLES zakres, dane, rozdane, zapisany, lista, uLudzi, zapomnial, cofnal, tryb, ekran, czyta, naglowek, pamiec, niezapisane, klopot, wpisane, zginelo, oddane, dokument, agent, agentZna, zaslonil, belka, rama, element, ulozone, rozmowa

prowadzacy == <<dane, rozdane, zapisany, lista, uLudzi, zapomnial, cofnal>>
wPamieci == <<naglowek, pamiec, niezapisane, klopot, wpisane, zginelo>>
student == <<tryb, ekran, czyta, wPamieci, oddane>>
zAgentem == <<dokument, agent, agentZna, zaslonil>>
obok == <<zakres, belka, rama, element, ulozone, rozmowa>>
vars == <<zakres, prowadzacy, student, zAgentem, belka, rama, element, ulozone, rozmowa>>

Okna == {1, 2}
Wersje == {1, 2}
UzywaneOkna == IF zakres = "dwa okna" THEN Okna ELSE {1}
Numery == IF zakres = "pamiec" THEN {7, 8} ELSE {7}
NumeryWLinkach == IF zakres = "pamiec" THEN {8} ELSE {}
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
  /\ dokument = [o \in Okna |-> "swoj"]
  /\ agent = Nikt
  /\ agentZna = {}
  /\ zaslonil = FALSE
  /\ belka = "nie szuka"
  /\ rama = "nie stoi"
  /\ element = 1
  /\ ulozone = <<"nic", 0>>
  /\ rozmowa = "nie zaczeta"

Teraz == [dane |-> dane, rozdane |-> rozdane]
Ostrzega == \E w \in rozdane : w # dane
GrupaMaInneBelki == \E w \in uLudzi : w # dane
Zapomina(przez) == zapomnial' = IF zapomnial = "nie" /\ ~(rozdane \subseteq rozdane') THEN przez ELSE zapomnial

KoniecDrogi == zakres = "droga" /\ oddane # NieOddane
TrwaOtwieranie == \E o \in Okna : czyta[o] # NieCzyta
UkladaZadanie == zakres = "uklad" \/ (zakres = "droga" /\ ~TrwaOtwieranie)
PracujeStudent(o) == o \in UzywaneOkna /\ (zakres \in {"dwa okna", "pamiec", "agent"} \/ (zakres = "droga" /\ ~TrwaOtwieranie))

Rozdaje ==
  /\ zakres \in {"dwa okna", "pamiec", "agent"} \/ UkladaZadanie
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

Zginely == ~(wpisane' \subseteq pamiec' \cup UNION {niezapisane'[o].liczby : o \in Okna})
Zginie(przez) == zginelo' = IF zginelo = "nic" /\ Zginely THEN przez ELSE zginelo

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

ZapisujeNumer(o, k) == ZapisUdany(o, [wersja |-> k.wersja, numer |-> k.numer], {}) \/ ZapisNieudany(o, TRUE, {})

ZapisujeLiczbe(o, k, liczba) ==
  \/ ZapisUdany(o, IF niezapisane[o].numer THEN [wersja |-> k.wersja, numer |-> k.numer] ELSE naglowek, {liczba})
  \/ ZapisNieudany(o, FALSE, {liczba})

Czyta(o, w, n) ==
  /\ ~KoniecDrogi
  /\ czyta[o] = NieCzyta
  /\ \E udany \in {TRUE} \cup (IF ZawodnaPamiec THEN {FALSE} ELSE {}) :
       czyta' = [czyta EXCEPT ![o] = [wersja |-> w, numer |-> n, udany |-> udany, naglowek |-> IF udany THEN naglowek ELSE BezNaglowka, liczby |-> IF udany THEN pamiec ELSE {}]]
  /\ UNCHANGED <<prowadzacy, tryb, ekran, wPamieci, oddane, zAgentem, obok>>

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
  /\ ekran' = [ekran EXCEPT ![o] = Otwarte(o)]
  /\ wpisane' = wpisane
  /\ IF Otwarte(o).numer = BezNumeru
     THEN klopot' = [klopot EXCEPT ![o].odczyt = ~czyta[o].udany] /\ UNCHANGED <<naglowek, pamiec, niezapisane>>
     ELSE \/ /\ naglowek' = [wersja |-> Otwarte(o).wersja, numer |-> Otwarte(o).numer]
             /\ pamiec' = Najnowsze(pamiec, niezapisane[o].liczby)
             /\ niezapisane' = [niezapisane EXCEPT ![o] = NicNieCzeka]
             /\ klopot' = [klopot EXCEPT ![o] = [zapis |-> FALSE, odczyt |-> ~czyta[o].udany]]
          \/ /\ ZawodnaPamiec
             /\ niezapisane' = [niezapisane EXCEPT ![o].numer = TRUE]
             /\ klopot' = [klopot EXCEPT ![o] = [zapis |-> TRUE, odczyt |-> ~czyta[o].udany]]
             /\ UNCHANGED <<naglowek, pamiec>>
  /\ zginelo' = IF zginelo # "nic" THEN zginelo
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
       /\ ekran' = [ekran EXCEPT ![o].numer = n]
       /\ wpisane' = wpisane
       /\ ZapisujeNumer(o, ekran'[o])
       /\ Zginie("inny numer")
  /\ UNCHANGED <<prowadzacy, tryb, czyta, oddane, zAgentem, obok>>

WpisujeLiczbe(o) ==
  /\ PracujeStudent(o)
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
  /\ UNCHANGED <<prowadzacy, tryb, czyta, oddane, zAgentem, obok>>

OdswiezaOkno(o) ==
  /\ PracujeStudent(o)
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ tryb' = [tryb EXCEPT ![o] = "bez zadania"]
  /\ ekran' = [ekran EXCEPT ![o] = Pusto]
  /\ czyta' = [czyta EXCEPT ![o] = NieCzyta]
  /\ agent' = IF agent.okno = o THEN Nikt ELSE agent
  /\ wpisane' = wpisane \ (niezapisane[o].liczby \ pamiec)
  /\ niezapisane' = [niezapisane EXCEPT ![o] = NicNieCzeka]
  /\ klopot' = [klopot EXCEPT ![o] = BezKlopotu]
  /\ UNCHANGED <<prowadzacy, naglowek, pamiec, zginelo, oddane, dokument, agentZna, zaslonil, obok>>

WychodziZZadania(o) ==
  /\ PracujeStudent(o)
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ tryb' = [tryb EXCEPT ![o] = "bez zadania"]
  /\ ekran' = [ekran EXCEPT ![o] = Pusto]
  /\ klopot' = [klopot EXCEPT ![o].odczyt = FALSE]
  /\ UNCHANGED <<prowadzacy, czyta, naglowek, pamiec, niezapisane, wpisane, zginelo, oddane, zAgentem, obok>>

Oddaje(o) ==
  /\ zakres = "droga"
  /\ PracujeStudent(o)
  /\ ~KoniecDrogi
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ NaEkranie(ekran[o]) = {<<p, ekran[o].numer, ekran[o].wersja>> : p \in Pytania}
  /\ oddane' = ekran[o].wersja
  /\ UNCHANGED <<prowadzacy, tryb, ekran, czyta, wPamieci, zAgentem, obok>>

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
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, element, ulozone, rozmowa>>

LiczydloOddaje ==
  /\ belka = "szuka"
  /\ belka' = "jest"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, element, ulozone, rozmowa>>

LiczydloPada ==
  /\ belka = "szuka"
  /\ belka' = "nie udalo sie"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, element, ulozone, rozmowa>>

BrakZadanych == rozmowa \in {"nie zaczeta", "bez pytan"}
SaPytania == ulozone = <<rama, element>>
PytaniaCzekajaNaStart == SaPytania /\ rama = "stoi" /\ BrakZadanych

UkladaPytania ==
  /\ zakres = "obrona"
  /\ ~SaPytania \/ PytaniaCzekajaNaStart
  /\ ulozone' = <<rama, element>>
  /\ rozmowa' = IF rama = "stoi" /\ BrakZadanych THEN "pyta" ELSE rozmowa
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama, element>>

ZmieniaRame ==
  /\ zakres = "obrona"
  /\ ~PytaniaCzekajaNaStart
  /\ rama' = IF rama = "stoi" THEN "nie stoi" ELSE "stoi"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, element, ulozone, rozmowa>>

OdpowiadaDobrze ==
  /\ rozmowa = "pyta"
  /\ rama = "stoi"
  /\ SaPytania
  /\ rozmowa' = "skonczona"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama, element, ulozone>>

WybieraElement ==
  /\ zakres = "obrona"
  /\ ~PytaniaCzekajaNaStart
  /\ element' = 3 - element
  /\ rozmowa' = "nie zaczeta"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama, ulozone>>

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
ObronaZadajePytania == rama = "stoi" /\ SaPytania => rozmowa # "bez pytan"
====
