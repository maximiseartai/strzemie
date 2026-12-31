---- MODULE Zadania ----
EXTENDS Naturals

CONSTANTS Zakresy, Poprawki

VARIABLES zakres, dane, rozdane, zapisany, lista, uLudzi, zapomnial, cofnal, tryb, ekran, czyta, pamiec, wpisane, zginelo, oddane, dokument, agent, agentZna, zaslonil, belka, rama, rozmowa

prowadzacy == <<dane, rozdane, zapisany, lista, uLudzi, zapomnial, cofnal>>
student == <<tryb, ekran, czyta, pamiec, wpisane, zginelo, oddane>>
zAgentem == <<dokument, agent, agentZna, zaslonil>>
obok == <<zakres, belka, rama, rozmowa>>
vars == <<zakres, prowadzacy, student, zAgentem, belka, rama, rozmowa>>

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
Pusto == [wersja |-> 0, numer |-> BezNumeru, liczby |-> {}, odlozone |-> {}]
NieCzyta == [wersja |-> 0, numer |-> BezNumeru, bylo |-> Pusto, wtedy |-> Pusto]
BezListy == [dane |-> 0, rozdane |-> NieRozdane]

PamietaKazdeRozdanie == "DrugieRozdanieOstrzega" \in Poprawki
PlikNiesieRozdanie == "PlikPamietaRozdanie" \in Poprawki
ListaCzytaNaNowo == "DrugieOknoPamietaRozdanie" \in Poprawki
MowiOInnychDanych == "StudentWieOInnychDanych" \in Poprawki
TrzymaLiczbyKazdegoNumeru == "LiczbyPrzezyjaZmianeNumeru" \in Poprawki
BierzeSwiezyZapis == "LiczbyPrzezyjaPonowneOtwarcie" \in Poprawki
ScalaZapisyOkien == "LiczbyPrzezyjaDrugieOkno" \in Poprawki
NieOtwieraNieczytelnego == "LiczbyPrzezyjaZlyOdczyt" \in Poprawki
MowiOBrakuMiejsca == "EkranMowiZeNieZapisal" \in Poprawki
MaListeZaczetych == "ZadanieWracaBezLinku" \in Poprawki
MaWyjscie == "ZadanieDaSieZamknac" \in Poprawki
AgentPytaDrugiRaz == "AgentNieZaslaniaZadania" \in Poprawki
DokumentWieZeZZadania == "AgentNieZnaBelkiZZadania" \in Poprawki
MowiOPorazceLiczenia == "PorazkeLiczeniaWidac" \in Poprawki
NieZaczynaBezPytan == "ChwaliDopieroPoPytaniach" \in Poprawki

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
  /\ pamiec = Pusto
  /\ wpisane = {}
  /\ zginelo = "nic"
  /\ oddane = NieOddane
  /\ dokument = [o \in Okna |-> "swoj"]
  /\ agent = Nikt
  /\ agentZna = {}
  /\ zaslonil = FALSE
  /\ belka = "nie szuka"
  /\ rama = "nie stoi"
  /\ rozmowa = "nie zaczeta"

Teraz == [dane |-> dane, rozdane |-> rozdane]
Ostrzega == \E w \in rozdane : w # dane
GrupaMaInneBelki == \E w \in uLudzi : w # dane
Zapomina(przez) == zapomnial' = IF zapomnial = "nie" /\ ~(rozdane \subseteq rozdane') THEN przez ELSE zapomnial

TrwaOtwieranie == \E o \in Okna : czyta[o] # NieCzyta
UkladaZadanie == zakres = "uklad" \/ (zakres = "droga" /\ ~TrwaOtwieranie)
PracujeStudent(o) == o \in UzywaneOkna /\ (zakres \in {"dwa okna", "pamiec", "agent"} \/ (zakres = "droga" /\ ~TrwaOtwieranie))

Rozdaje ==
  /\ zakres \in {"dwa okna", "pamiec", "agent"} \/ UkladaZadanie
  /\ dane \notin uLudzi \/ dane \notin rozdane
  /\ uLudzi' = uLudzi \cup {dane}
  /\ rozdane' = {dane} \cup (IF PamietaKazdeRozdanie THEN rozdane ELSE {})
  /\ Zapomina("drugie rozdanie")
  /\ UNCHANGED <<dane, zapisany, lista, cofnal, student, zAgentem, obok>>

ZmieniaDane ==
  /\ UkladaZadanie
  /\ \E w \in Wersje \ {dane} : dane' = w
  /\ UNCHANGED <<rozdane, zapisany, lista, uLudzi, zapomnial, cofnal, student, zAgentem, obok>>

WracaDoRozdanych ==
  /\ UkladaZadanie
  /\ Ostrzega
  /\ dane' \in rozdane \ {dane}
  /\ UNCHANGED <<rozdane, zapisany, lista, uLudzi, zapomnial, cofnal, student, zAgentem, obok>>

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
  /\ rozdane' = IF PlikNiesieRozdanie THEN rozdane ELSE NieRozdane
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
  /\ LET zListy == IF ListaCzytaNaNowo THEN Teraz ELSE lista
     IN /\ dane' = zListy.dane
        /\ rozdane' = zListy.rozdane
  /\ lista' = BezListy
  /\ Zapomina("drugie okno")
  /\ UNCHANGED <<uLudzi, cofnal, student, zAgentem, obok>>

Wszystkie(k) == k.liczby \cup k.odlozone

NaNumer(k, n) ==
  LET liczby == IF TrzymaLiczbyKazdegoNumeru THEN Wszystkie(k) ELSE {}
  IN [k EXCEPT !.numer = n, !.liczby = {l \in liczby : l[2] = n}, !.odlozone = {l \in liczby : l[2] # n}]

Scalone(co) ==
  LET zInnychOkien == IF ScalaZapisyOkien THEN {l \in Wszystkie(pamiec) : \A k \in Wszystkie(co) : k[1] # l[1] \/ k[2] # l[2]} ELSE {}
  IN [co EXCEPT !.liczby = @ \cup {l \in zInnychOkien : l[2] = co.numer}, !.odlozone = @ \cup {l \in zInnychOkien : l[2] # co.numer}]

Zginie(co, przez) == zginelo' = IF zginelo = "nic" /\ ~(wpisane' \subseteq Wszystkie(co)) THEN przez ELSE zginelo

Zapisuje(co, przez) ==
  \/ pamiec' = Scalone(co) /\ Zginie(Scalone(co), przez)
  \/ ZawodnaPamiec /\ pamiec # Scalone(co) /\ pamiec' = pamiec /\ Zginie(pamiec, "brak miejsca")

OtwieraLink(o) ==
  /\ PracujeStudent(o)
  /\ oddane = NieOddane
  /\ czyta[o] = NieCzyta
  /\ \E w \in uLudzi, n \in {BezNumeru} \cup NumeryWLinkach, bylo \in {pamiec} \cup (IF ZawodnaPamiec THEN {Pusto} ELSE {}) :
       czyta' = [czyta EXCEPT ![o] = [wersja |-> w, numer |-> n, bylo |-> bylo, wtedy |-> pamiec]]
  /\ UNCHANGED <<prowadzacy, tryb, ekran, pamiec, wpisane, zginelo, oddane, zAgentem, obok>>

NieczytelnyZapis(c) == c.bylo # c.wtedy

Otwarte(c) ==
  LET bylo == IF BierzeSwiezyZapis /\ pamiec # c.wtedy THEN pamiec ELSE c.bylo
  IN IF bylo = Pusto THEN [Pusto EXCEPT !.wersja = c.wersja, !.numer = c.numer]
     ELSE IF c.numer \in {BezNumeru, bylo.numer} THEN [bylo EXCEPT !.wersja = c.wersja]
     ELSE [NaNumer(bylo, c.numer) EXCEPT !.wersja = c.wersja]

CoMogloZgubic(c) ==
  IF pamiec # c.wtedy THEN "ponowne otwarcie"
  ELSE IF NieczytelnyZapis(c) THEN "zly odczyt"
  ELSE IF c.numer \notin {BezNumeru, c.bylo.numer} THEN "inny numer"
  ELSE "zwykla praca"

PokazujeZadanie(o) ==
  /\ czyta[o] # NieCzyta
  /\ czyta' = [czyta EXCEPT ![o] = NieCzyta]
  /\ wpisane' = wpisane
  /\ IF NieOtwieraNieczytelnego /\ NieczytelnyZapis(czyta[o])
     THEN UNCHANGED <<tryb, ekran, pamiec, zginelo>>
     ELSE /\ tryb' = [tryb EXCEPT ![o] = "zadanie"]
          /\ ekran' = [ekran EXCEPT ![o] = Otwarte(czyta[o])]
          /\ Zapisuje(Otwarte(czyta[o]), CoMogloZgubic(czyta[o]))
  /\ UNCHANGED <<prowadzacy, oddane, zAgentem, obok>>

WpisujeNumer(o) ==
  /\ PracujeStudent(o)
  /\ oddane = NieOddane
  /\ tryb[o] = "zadanie"
  /\ \E n \in Numery \ {ekran[o].numer} :
       LET nowe == NaNumer(ekran[o], n)
       IN /\ ekran' = [ekran EXCEPT ![o] = nowe]
          /\ wpisane' = wpisane
          /\ Zapisuje(nowe, IF ekran[o].liczby = pamiec.liczby THEN "inny numer" ELSE "drugie okno")
  /\ UNCHANGED <<prowadzacy, tryb, czyta, oddane, zAgentem, obok>>

WpisujeLiczbe(o) ==
  /\ PracujeStudent(o)
  /\ oddane = NieOddane
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ \E p \in Pytania :
       LET e == ekran[o]
           liczba == <<p, e.numer, e.wersja>>
           nowe == [e EXCEPT !.liczby = {l \in @ : l[1] # p} \cup {liczba}]
       IN /\ liczba \notin e.liczby
          /\ ekran' = [ekran EXCEPT ![o] = nowe]
          /\ wpisane' = {l \in wpisane : l[1] # p \/ l[2] # e.numer} \cup {liczba}
          /\ Zapisuje(nowe, IF e.liczby = pamiec.liczby THEN "zwykla praca" ELSE "drugie okno")
  /\ UNCHANGED <<prowadzacy, tryb, czyta, oddane, zAgentem, obok>>

OdswiezaOkno(o) ==
  /\ PracujeStudent(o)
  /\ oddane = NieOddane
  /\ tryb[o] = "zadanie"
  /\ tryb' = [tryb EXCEPT ![o] = "bez zadania"]
  /\ ekran' = [ekran EXCEPT ![o] = Pusto]
  /\ czyta' = [czyta EXCEPT ![o] = NieCzyta]
  /\ agent' = IF agent.okno = o THEN Nikt ELSE agent
  /\ UNCHANGED <<prowadzacy, pamiec, wpisane, zginelo, oddane, dokument, agentZna, zaslonil, obok>>

WychodziZZadania(o) ==
  /\ PracujeStudent(o)
  /\ oddane = NieOddane
  /\ MaWyjscie
  /\ tryb[o] = "zadanie"
  /\ tryb' = [tryb EXCEPT ![o] = "bez zadania"]
  /\ ekran' = [ekran EXCEPT ![o] = Pusto]
  /\ UNCHANGED <<prowadzacy, czyta, pamiec, wpisane, zginelo, oddane, zAgentem, obok>>

WracaDoZaczetego(o) ==
  /\ PracujeStudent(o)
  /\ oddane = NieOddane
  /\ MaListeZaczetych
  /\ tryb[o] # "zadanie"
  /\ czyta[o] = NieCzyta
  /\ pamiec # Pusto
  /\ tryb' = [tryb EXCEPT ![o] = "zadanie"]
  /\ ekran' = [ekran EXCEPT ![o] = pamiec]
  /\ UNCHANGED <<prowadzacy, czyta, pamiec, wpisane, zginelo, oddane, zAgentem, obok>>

Oddaje(o) ==
  /\ PracujeStudent(o)
  /\ oddane = NieOddane
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ ekran[o].liczby = {<<p, ekran[o].numer, ekran[o].wersja>> : p \in Pytania}
  /\ oddane' = ekran[o].wersja
  /\ UNCHANGED <<prowadzacy, tryb, ekran, czyta, pamiec, wpisane, zginelo, zAgentem, obok>>

OtwieraBelkeWProgramie(o) ==
  /\ zakres = "agent"
  /\ o \in UzywaneOkna
  /\ tryb[o] = "zadanie"
  /\ ekran[o].numer # BezNumeru
  /\ dokument[o] = "swoj"
  /\ dokument' = [dokument EXCEPT ![o] = "z zadania"]
  /\ UNCHANGED <<prowadzacy, student, agent, agentZna, zaslonil, obok>>

AgentWolnoPytac(o) == tryb[o] # "zadanie" /\ ~(DokumentWieZeZZadania /\ dokument[o] = "z zadania")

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
  /\ IF dokument[o] = agent.widzial /\ ~(AgentPytaDrugiRaz /\ tryb[o] = "zadanie")
     THEN /\ dokument' = [dokument EXCEPT ![o] = "swoj"]
          /\ zaslonil' = (zaslonil \/ tryb[o] = "zadanie")
     ELSE UNCHANGED <<dokument, zaslonil>>
  /\ UNCHANGED <<prowadzacy, student, agentZna, obok>>

LiczydloSzuka ==
  /\ zakres = "liczenie"
  /\ belka # "szuka"
  /\ belka' = "szuka"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, rozmowa>>

LiczydloOddaje ==
  /\ belka = "szuka"
  /\ belka' = "jest"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, rozmowa>>

LiczydloPada ==
  /\ belka = "szuka"
  /\ belka' = "nie udalo sie"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, rama, rozmowa>>

UkladaPytania ==
  /\ zakres = "obrona"
  /\ rozmowa = "nie zaczeta"
  /\ rama = "stoi" \/ ~NieZaczynaBezPytan
  /\ rozmowa' = IF rama = "stoi" THEN "pyta" ELSE "bez pytan"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama>>

ZmieniaRame ==
  /\ zakres = "obrona"
  /\ rama' = IF rama = "stoi" THEN "nie stoi" ELSE "stoi"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rozmowa>>

OdpowiadaDobrze ==
  /\ rozmowa = "pyta"
  /\ rama = "stoi"
  /\ rozmowa' = "skonczona"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama>>

WybieraInnyElement ==
  /\ zakres = "obrona"
  /\ rozmowa # "nie zaczeta"
  /\ rozmowa' = "nie zaczeta"
  /\ UNCHANGED <<zakres, prowadzacy, student, zAgentem, belka, rama>>

Next ==
  \/ Rozdaje
  \/ ZmieniaDane
  \/ WracaDoRozdanych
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
  \/ \E o \in Okna : AgentCzyta(o)
  \/ \E o \in Okna : AgentZaczynaOtwierac(o)
  \/ \E o \in Okna : AgentOtwiera(o)
  \/ LiczydloSzuka
  \/ LiczydloOddaje
  \/ LiczydloPada
  \/ UkladaPytania
  \/ ZmieniaRame
  \/ OdpowiadaDobrze
  \/ WybieraInnyElement

Spec == Init /\ [][Next]_vars

NapisPrzyBelce ==
  IF belka = "nie udalo sie" /\ MowiOPorazceLiczenia THEN "Nie udalo sie policzyc"
  ELSE IF belka \in {"szuka", "nie udalo sie"} THEN "Szukam belki"
  ELSE "Belka"

NapisNaObronie ==
  IF rama = "nie stoi" THEN "Najpierw popraw rame"
  ELSE IF rozmowa = "nie zaczeta" THEN "Ukladam pytania"
  ELSE IF rozmowa = "pyta" THEN "Pytanie"
  ELSE "Na kazde pytanie masz dobra odpowiedz"

ProwadzacyWieOZmianie == GrupaMaInneBelki /\ zapomnial = "nie" => Ostrzega
UkladWracaPoZamknieciu == ~cofnal
LiczbyWracaja == zginelo # "zwykla praca"
LiczbyPrzySwoimNumerze == \A o \in Okna : \A l \in ekran[o].liczby : l[2] = ekran[o].numer
AgentOdmawiaPrzyZadaniu == "zadanie" \notin agentZna

DrugieRozdanieOstrzega == GrupaMaInneBelki /\ zapomnial = "drugie rozdanie" => Ostrzega
PlikPamietaRozdanie == GrupaMaInneBelki /\ zapomnial = "plik" => Ostrzega
DrugieOknoPamietaRozdanie == GrupaMaInneBelki /\ zapomnial = "drugie okno" => Ostrzega
StudentWieOInnychDanych == \A o \in Okna : \A l \in ekran[o].liczby : l[3] = ekran[o].wersja \/ MowiOInnychDanych
LiczbyPrzezyjaZmianeNumeru == zginelo # "inny numer"
LiczbyPrzezyjaPonowneOtwarcie == zginelo # "ponowne otwarcie"
LiczbyPrzezyjaDrugieOkno == zginelo # "drugie okno"
LiczbyPrzezyjaZlyOdczyt == zginelo # "zly odczyt"
EkranMowiZeNieZapisal == zginelo = "brak miejsca" => MowiOBrakuMiejsca
ZadanieWracaBezLinku == \A o \in UzywaneOkna : tryb[o] = "bez zadania" /\ oddane = NieOddane /\ Wszystkie(pamiec) # {} => ENABLED WracaDoZaczetego(o) \/ (MaListeZaczetych /\ TrwaOtwieranie)
ZadanieDaSieZamknac == \A o \in UzywaneOkna : tryb[o] = "zadanie" /\ oddane = NieOddane => ENABLED WychodziZZadania(o) \/ (MaWyjscie /\ TrwaOtwieranie)
AgentNieZaslaniaZadania == ~zaslonil
AgentNieZnaBelkiZZadania == "belka z zadania" \notin agentZna
PorazkeLiczeniaWidac == belka = "nie udalo sie" => NapisPrzyBelce # "Szukam belki"
ChwaliDopieroPoPytaniach == NapisNaObronie = "Na kazde pytanie masz dobra odpowiedz" => rozmowa = "skonczona"
====
