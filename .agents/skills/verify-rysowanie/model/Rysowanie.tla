---- MODULE Rysowanie ----
EXTENDS Naturals

CONSTANTS EKRANY, NARZEDZIA, ZDARZENIA

VARIABLES ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, przed, pole, dok, otwarty, szkoda

vars == <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, przed, pole, dok, otwarty, szkoda>>

Zdarza(co) == co \in ZDARZENIA

ZNarzedziami == ekran \in {"rama", "sciana"}
LiczyOdChwytu == ekran \in {"belka", "uchwyt"}
PoleZmieniaOdRazu == ekran \in {"belka", "panel"}

BEZ_DOKUMENTU == [prety |-> FALSE, stanelo |-> "nic", agent |-> FALSE, tresc |-> 0, usunieta |-> FALSE]
NIC_W_REKU == [co |-> "nic", czym |-> "brak", ruszyl |-> FALSE, ciag |-> FALSE, wybrane |-> "nic", dok |-> BEZ_DOKUMENTU, odwolana |-> FALSE, zLiczba |-> FALSE]
BEZ_POLA == [co |-> "brak", wpisane |-> FALSE, wGescie |-> FALSE]

Stan == [narzedzie |-> narzedzie, pioro |-> pioro, domkniety |-> domkniety, wybrane |-> wybrane, reka |-> reka, krok |-> krok, przed |-> przed, pole |-> pole, dok |-> dok, szkoda |-> "nic"]

Zostaje(s) ==
  /\ narzedzie' = s.narzedzie
  /\ pioro' = s.pioro
  /\ domkniety' = s.domkniety
  /\ wybrane' = s.wybrane
  /\ reka' = s.reka
  /\ krok' = s.krok
  /\ przed' = s.przed
  /\ pole' = s.pole
  /\ dok' = s.dok
  /\ szkoda' = s.szkoda

Trzyma == reka.co # "nic"
OtwartePole == pole.co # "brak"
Wpisana == OtwartePole /\ pole.wpisane

Szkodzi(s, czy, co) == IF czy /\ s.szkoda = "nic" THEN [s EXCEPT !.szkoda = co] ELSE s

ZakonczKrok(s) == [s EXCEPT !.krok = FALSE, !.przed = BEZ_DOKUMENTU]
ZmienWKroku(s, nowy) == [s EXCEPT !.dok = nowy, !.przed = IF s.krok THEN @ ELSE s.dok, !.krok = TRUE]
ZmienRaz(s, nowy) == ZakonczKrok([s EXCEPT !.dok = nowy])
PrzerwijKrok(s) == IF s.krok THEN ZmienRaz(s, s.przed) ELSE s

PusteRece(s) == ZakonczKrok([s EXCEPT !.reka = NIC_W_REKU])

EscOdwoluje == TRUE
CyfraOddajePioro == TRUE
KlikPoLiczbieJestZuzyty == TRUE
UsuwanieOdwoluje == TRUE
KlawiszPuszcza == TRUE
NarzedzieGestu(s) == s.reka.czym

CoStawia(czym) ==
  IF ekran = "rama" THEN IF czym = "rozlozone" THEN "rozlozone" ELSE "sila"
  ELSE IF czym \in {"podpora", "sila"} THEN czym ELSE "rozlozone"
CoMaluje(czym) == IF czym = "podpora" THEN "podpora" ELSE "przegub"
CoChwyta(cel, czym) ==
  CASE czym = "brak" -> cel
    [] czym = "pret" -> "pret"
    [] ekran = "rama" /\ czym \in {"podpora", "przegub"} -> "maluje"
    [] OTHER -> "stawia"

Odwolane(s) ==
  IF s.reka.co = "nic" THEN s
  ELSE LET p == [PrzerwijKrok(s) EXCEPT !.wybrane = s.reka.wybrane, !.pioro = IF s.reka.co = "pret" THEN s.reka.ciag ELSE @]
       IN PusteRece(Szkodzi(p, p.dok # s.reka.dok, "slad"))

Pomalowane(s) ==
  LET co == CoMaluje(NarzedzieGestu(s))
      p == [ZmienWKroku(s, [s.dok EXCEPT !.stanelo = co]) EXCEPT !.wybrane = IF co = "podpora" THEN "wezel" ELSE @]
  IN Szkodzi(Szkodzi(p, s.reka.odwolana, "mimoEsc"), co # CoMaluje(s.reka.czym), "inneNarzedzie")

PoKsztalcie(s) == IF ekran = "sciana" /\ s.dok.prety THEN "wezel" ELSE "nic"

Pret(s) == [ZmienRaz(s, [s.dok EXCEPT !.prety = TRUE]) EXCEPT !.wybrane = PoKsztalcie(s), !.domkniety = FALSE]

PuszczonyPret(s, cel) ==
  LET jeden == s.reka.ruszyl /\ (ekran = "rama" \/ ~s.reka.ciag)
      p == Szkodzi(Szkodzi(Pret(s), s.reka.zLiczba \/ s.pole.wGescie, "drugiPret"), s.reka.odwolana, "mimoEsc")
  IN CASE jeden -> [p EXCEPT !.pioro = FALSE, !.narzedzie = IF ekran = "sciana" THEN "brak" ELSE @]
       [] ~jeden /\ ~s.pioro -> [s EXCEPT !.pioro = TRUE, !.domkniety = FALSE]
       [] ~jeden /\ s.pioro /\ cel = "toSamo" -> [s EXCEPT !.pioro = (ekran = "sciana")]
       [] OTHER -> [p EXCEPT !.pioro = (ekran = "rama" /\ cel = "puste"), !.domkniety = (ekran = "rama" /\ cel = "stojace"), !.narzedzie = IF ekran = "sciana" THEN "brak" ELSE @]

PuszczoneObciazenie(s) ==
  LET co == CoStawia(NarzedzieGestu(s))
      p == [ZmienRaz(s, [s.dok EXCEPT !.stanelo = co]) EXCEPT !.wybrane = IF co = "podpora" THEN "wezel" ELSE "obciazenie"]
  IN Szkodzi(Szkodzi(p, s.reka.odwolana, "mimoEsc"), co # CoStawia(s.reka.czym), "inneNarzedzie")

Puszczone(s, cel, klik) ==
  CASE s.reka.co = "nic" -> s
    [] s.reka.co = "rzecz" -> PusteRece(IF ~s.reka.ruszyl /\ ZNarzedziami THEN [s EXCEPT !.wybrane = "wezel"] ELSE s)
    [] s.reka.co = "tlo" -> PusteRece(IF klik THEN [s EXCEPT !.wybrane = "nic"] ELSE s)
    [] s.reka.co = "maluje" -> PusteRece(s)
    [] s.reka.co = "stawia" -> PusteRece(PuszczoneObciazenie(s))
    [] s.reka.co = "pret" -> PusteRece(PuszczonyPret(s, cel))

PoInnymKlawiszu(s) == IF KlawiszPuszcza THEN Puszczone(s, "puste", FALSE) ELSE s

PoLiczbie(s) ==
  LET p == [s EXCEPT !.pole = BEZ_POLA]
  IN CASE s.pole.co = "brak" -> s
       [] s.pole.co = "wartosc" /\ ~ZNarzedziami -> ZakonczKrok(p)
       [] s.pole.co = "wartosc" /\ ZNarzedziami -> ZmienRaz(p, [s.dok EXCEPT !.stanelo = "liczba"])
       [] s.pole.co = "dlugosc" /\ ~s.pioro -> Szkodzi(p, TRUE, "liczba")
       [] s.pole.co = "dlugosc" /\ s.pioro -> Szkodzi([Pret(p) EXCEPT !.pioro = (ekran = "rama"), !.narzedzie = IF ekran = "sciana" THEN "brak" ELSE @], s.pole.wGescie, "drugiPret")

Init ==
  /\ ekran \in EKRANY
  /\ rysunek = TRUE
  /\ mysz = FALSE
  /\ narzedzie = IF ZNarzedziami THEN "pret" ELSE "brak"
  /\ pioro = FALSE
  /\ domkniety = FALSE
  /\ wybrane = "nic"
  /\ reka = NIC_W_REKU
  /\ krok = FALSE
  /\ przed = BEZ_DOKUMENTU
  /\ pole = BEZ_POLA
  /\ dok = [prety |-> ~ZNarzedziami, stanelo |-> "nic", agent |-> FALSE, tresc |-> 1, usunieta |-> FALSE]
  /\ otwarty = 1
  /\ szkoda = "nic"

WybieraszNarzedzie(n) ==
  /\ ZNarzedziami
  /\ n # narzedzie
  /\ ~OtwartePole
  /\ mysz => Zdarza("klawiszWGescie") /\ n # "brak"
  /\ Zostaje([PoInnymKlawiszu(Stan) EXCEPT !.narzedzie = n, !.pioro = FALSE, !.wybrane = "nic"])
  /\ rysunek' = (rysunek \/ (ekran = "sciana" /\ n # "brak"))
  /\ UNCHANGED <<ekran, mysz, otwarty>>

Wciskasz(cel) ==
  /\ ekran # "panel"
  /\ rysunek
  /\ ~mysz
  /\ mysz' = TRUE
  /\ cel = "tlo" => ZNarzedziami
  /\ OtwartePole => ZNarzedziami
  /\ LET p == PoLiczbie(Stan)
         liczbaPostawilaPret == pole.co = "dlugosc" /\ Wpisana
         co == CoChwyta(cel, p.narzedzie)
         wzieta == [ZakonczKrok(p) EXCEPT !.reka = [co |-> co, czym |-> p.narzedzie, ruszyl |-> FALSE, ciag |-> p.pioro, wybrane |-> p.wybrane, dok |-> p.dok, odwolana |-> FALSE, zLiczba |-> liczbaPostawilaPret]]
     IN IF liczbaPostawilaPret /\ KlikPoLiczbieJestZuzyty
        THEN /\ cel = "rzecz"
             /\ Zostaje(p)
        ELSE /\ co \in {"rzecz", "maluje", "stawia"} => p.dok.prety
             /\ co = "rzecz" => ~p.dok.usunieta
             /\ p.narzedzie # "brak" => cel = "rzecz"
             /\ Zostaje(IF co = "maluje" THEN Pomalowane(wzieta) ELSE wzieta)
  /\ UNCHANGED <<ekran, rysunek, otwarty>>

Ruszasz ==
  /\ rysunek
  /\ reka.co \in {"rzecz", "maluje"} \/ (reka.co \in {"pret", "stawia"} /\ ~reka.ruszyl)
  /\ LET s == [Stan EXCEPT !.reka.ruszyl = TRUE]
         p == CASE reka.co = "rzecz" /\ LiczyOdChwytu -> ZmienWKroku(s, [dok EXCEPT !.agent = reka.dok.agent, !.tresc = reka.dok.tresc])
                [] reka.co = "rzecz" /\ ~LiczyOdChwytu -> ZmienWKroku(s, dok)
                [] reka.co = "maluje" -> Pomalowane(s)
                [] reka.co = "pret" -> [s EXCEPT !.pioro = TRUE]
                [] OTHER -> s
     IN Zostaje(Szkodzi(Szkodzi(Szkodzi(p, p.dok.tresc # otwarty, "cudzaTresc"), dok.agent /\ ~p.dok.agent, "agent"), ~mysz /\ reka.co \in {"rzecz", "maluje"}, "samo"))
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

Puszczasz(cel) ==
  /\ mysz
  /\ mysz' = FALSE
  /\ cel # "puste" => rysunek /\ reka.co = "pret" /\ ~reka.ruszyl /\ pioro
  /\ cel = "stojace" => ekran = "rama" /\ dok.prety
  /\ Zostaje(IF rysunek THEN Puszczone(Stan, cel, TRUE) ELSE Stan)
  /\ UNCHANGED <<ekran, rysunek, otwarty>>

WychodziszZOkna ==
  /\ Zdarza("inneOkno")
  /\ Trzyma
  /\ Zostaje(Odwolane(Stan))
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

PuszczenieGinie ==
  /\ Zdarza("inneOkno")
  /\ mysz
  /\ mysz' = FALSE
  /\ Zostaje(Puszczone(Stan, "puste", FALSE))
  /\ UNCHANGED <<ekran, rysunek, otwarty>>

SystemPrzerywaGest ==
  /\ Zdarza("przerwanie")
  /\ Trzyma
  /\ rysunek
  /\ mysz' = FALSE
  /\ Zostaje(Odwolane(Stan))
  /\ UNCHANGED <<ekran, rysunek, otwarty>>

Poziom(s) == (IF s.pioro THEN 1 ELSE 0) + (IF s.narzedzie = "pret" /\ s.domkniety THEN 1 ELSE 0) + (IF s.wybrane # "nic" THEN 1 ELSE 0) + (IF s.narzedzie # "brak" THEN 1 ELSE 0) + (IF s.reka.co # "nic" THEN 1 ELSE 0)

WciskaszEsc ==
  /\ ~OtwartePole
  /\ Zdarza("esc")
  /\ ekran # "panel"
  /\ LET s == [Stan EXCEPT !.reka.odwolana = Trzyma]
         p == CASE Trzyma /\ EscOdwoluje -> Odwolane(Stan)
                [] ~(Trzyma /\ EscOdwoluje) /\ pioro -> [s EXCEPT !.pioro = FALSE]
                [] ~(Trzyma /\ EscOdwoluje) /\ ~pioro /\ narzedzie = "pret" /\ domkniety -> [s EXCEPT !.domkniety = FALSE]
                [] ~(Trzyma /\ EscOdwoluje) /\ ~pioro /\ ~(narzedzie = "pret" /\ domkniety) /\ wybrane # "nic" -> [s EXCEPT !.wybrane = "nic"]
                [] OTHER -> [s EXCEPT !.narzedzie = "brak"]
     IN Zostaje(Szkodzi(p, Poziom(Stan) > 0 /\ Poziom(p) >= Poziom(Stan), "escBezSkutku"))
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

UsuwaszTrzymana ==
  /\ Zdarza("usuwanie")
  /\ ekran = "rama"
  /\ reka.co = "rzecz"
  /\ LET p == IF UsuwanieOdwoluje THEN Odwolane(Stan) ELSE Puszczone(Stan, "puste", FALSE)
     IN Zostaje([ZmienRaz(Szkodzi(p, reka.ruszyl /\ ~UsuwanieOdwoluje, "dwaKroki"), [p.dok EXCEPT !.usunieta = TRUE]) EXCEPT !.wybrane = "nic"])
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

OtwieraszPole ==
  /\ PoleZmieniaOdRazu
  /\ ~OtwartePole
  /\ ~mysz
  /\ rysunek
  /\ Zostaje([Stan EXCEPT !.pole.co = "wartosc"])
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

WpisujeszLiczbe ==
  /\ rysunek
  /\ mysz => Zdarza("klawiszWGescie")
  /\ IF PoleZmieniaOdRazu
     THEN /\ OtwartePole
          /\ ~pole.wpisane
          /\ Zostaje([ZmienWKroku(Stan, dok) EXCEPT !.pole.wpisane = TRUE])
     ELSE /\ ZNarzedziami
          /\ ~OtwartePole
          /\ LET ciagniePret == reka.co = "pret" /\ pioro
                 p == CASE ciagniePret /\ CyfraOddajePioro -> PusteRece(Stan)
                        [] ciagniePret /\ ~CyfraOddajePioro -> Stan
                        [] OTHER -> PoInnymKlawiszu(Stan)
                 widacDokad == ekran = "sciana" \/ (narzedzie = "pret" /\ pioro)
             IN /\ p.wybrane = "obciazenie" \/ (p.pioro /\ widacDokad)
                /\ Zostaje([p EXCEPT !.pole = [co |-> IF p.wybrane = "obciazenie" THEN "wartosc" ELSE "dlugosc", wpisane |-> TRUE, wGescie |-> p.reka.co = "pret"]])
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

WciskaszEnter ==
  /\ Wpisana
  /\ Zostaje(PoLiczbie(Stan))
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

EscWPolu ==
  /\ OtwartePole
  /\ Zdarza("esc")
  /\ Zostaje([PrzerwijKrok(Stan) EXCEPT !.pole = BEZ_POLA])
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

ZmieniaszZakladke ==
  /\ Zdarza("zakladka")
  /\ rysunek
  /\ ~OtwartePole
  /\ ekran # "panel"
  /\ rysunek' = FALSE
  /\ Zostaje(PoInnymKlawiszu(Stan))
  /\ UNCHANGED <<ekran, mysz, otwarty>>

RysunekZnika ==
  /\ Zdarza("zakladka")
  /\ rysunek
  /\ Trzyma
  /\ rysunek' = FALSE
  /\ Zostaje(Odwolane(Stan))
  /\ UNCHANGED <<ekran, mysz, otwarty>>

WracaszNaRysunek ==
  /\ ~rysunek
  /\ ~mysz
  /\ rysunek' = TRUE
  /\ Zostaje(Stan)
  /\ UNCHANGED <<ekran, mysz, otwarty>>

CofaszWTrakcieGestu ==
  /\ Zdarza("cofanie")
  /\ krok
  /\ reka.co = "rzecz"
  /\ Zostaje([PoInnymKlawiszu(Stan) EXCEPT !.dok = przed])
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

InnyDokument == [prety |-> TRUE, stanelo |-> "nic", agent |-> FALSE, tresc |-> 2, usunieta |-> FALSE]

Otwarty(s) == [s EXCEPT !.dok = InnyDokument, !.narzedzie = "brak", !.pioro = FALSE, !.domkniety = FALSE, !.wybrane = "nic"]

InnyDokumentWGescie ==
  /\ Zdarza("innyDokument")
  /\ Trzyma
  /\ otwarty = 1
  /\ ~dok.agent
  /\ otwarty' = 2
  /\ Zostaje(Otwarty(Odwolane(Stan)))
  /\ UNCHANGED <<ekran, rysunek, mysz>>

AgentMoze == ~krok /\ ~Trzyma /\ (OtwartePole => ekran = "panel")

AgentZmienia ==
  /\ Zdarza("agent")
  /\ ekran = "sciana" => dok.prety
  /\ AgentMoze
  /\ ~dok.agent
  /\ otwarty = 1
  /\ Zostaje([Stan EXCEPT !.dok.agent = TRUE])
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

AgentOtwieraInny ==
  /\ Zdarza("agent")
  /\ AgentMoze
  /\ otwarty = 1
  /\ ~dok.agent
  /\ otwarty' = 2
  /\ rysunek' = (rysunek \/ ekran # "belka")
  /\ Zostaje(Szkodzi([Otwarty(Stan) EXCEPT !.pole = IF PoleZmieniaOdRazu THEN @ ELSE BEZ_POLA], Wpisana /\ ~PoleZmieniaOdRazu, "liczba"))
  /\ UNCHANGED <<ekran, mysz>>

Next ==
  \/ \E n \in NARZEDZIA : WybieraszNarzedzie(n)
  \/ Ruszasz
  \/ \E cel \in {"puste", "stojace", "toSamo"} : Puszczasz(cel)
  \/ WpisujeszLiczbe
  \/ WciskaszEnter
  \/ \E cel \in {"rzecz", "tlo"} : Wciskasz(cel)
  \/ WciskaszEsc
  \/ EscWPolu
  \/ OtwieraszPole
  \/ WychodziszZOkna
  \/ PuszczenieGinie
  \/ SystemPrzerywaGest
  \/ UsuwaszTrzymana
  \/ ZmieniaszZakladke
  \/ RysunekZnika
  \/ WracaszNaRysunek
  \/ CofaszWTrakcieGestu
  \/ InnyDokumentWGescie
  \/ AgentZmienia
  \/ AgentOtwieraInny

Spec == Init /\ [][Next]_vars

RamaPoKolei ==
  /\ reka.co # "tlo"
  /\ ~domkniety
  /\ ~dok.usunieta
  /\ CASE narzedzie = "pret" -> dok.stanelo = "nic"
       [] narzedzie = "podpora" -> dok.prety /\ dok.stanelo \in {"nic", "podpora"}
       [] narzedzie = "sila" -> dok.stanelo # "nic" /\ (wybrane = "nic" => dok.stanelo # "sila")
       [] OTHER -> dok.stanelo = "liczba"

NicNieJedzieSamo == szkoda # "samo"
PuszczoneKonczyKrok == ~Trzyma /\ ~OtwartePole => ~krok
OdwolanyGestNicNieZostawia == szkoda \notin {"mimoEsc", "slad"}
GestKonczyTymCzymZaczal == szkoda # "inneNarzedzie"
JednoPociagniecieJedenPret == szkoda # "drugiPret"
WpisanaLiczbaNieGinie == szkoda # "liczba"
ZmianaAgentaNieZnika == szkoda # "agent"
KazdyDokumentMaSwojaTresc == szkoda # "cudzaTresc"
EscZawszeWyprowadza == szkoda # "escBezSkutku"
UsuniecieToJedenKrok == szkoda # "dwaKroki"

====
