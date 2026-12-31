---- MODULE Rysowanie ----
EXTENDS Naturals

CONSTANTS EKRANY, NARZEDZIA, ZDARZENIA, NAPRAWIONE

VARIABLES ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, pole, dok, otwarty, szkoda

vars == <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, pole, dok, otwarty, szkoda>>

BezTegoCoStanelo == <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, pole, [dok EXCEPT !.stanelo = "nic"], otwarty, szkoda>>

Zdarza(co) == co \in ZDARZENIA
Naprawiono(co) == co \in NAPRAWIONE

ZNarzedziami == ekran \in {"rama", "sciana"}
LiczyOdMigawki == ekran \in {"belka", "uchwyt"}
EscPuszcza == ekran \in {"strop", "belka", "uchwyt"}
JedenNaraz == ekran \in {"belka", "uchwyt"}
PoleZmieniaOdRazu == ekran \in {"belka", "panel"}

NIC_W_REKU == [co |-> "nic", czym |-> "brak", ruszyl |-> FALSE, odwolana |-> FALSE, zLiczba |-> FALSE, zCelem |-> FALSE, ciag |-> FALSE, przed |-> [agent |-> FALSE, tresc |-> 0], przedRuchem |-> [agent |-> FALSE, tresc |-> 0]]
BEZ_POLA == [co |-> "brak", wpisane |-> FALSE, wGescie |-> FALSE, przed |-> [agent |-> FALSE, tresc |-> 0]]

Trzyma == reka.co # "nic"
OtwartePole == pole.co # "brak"
Wpisana == OtwartePole /\ pole.wpisane
Teraz == [agent |-> dok.agent, tresc |-> dok.tresc]
Migawka == IF LiczyOdMigawki THEN Teraz ELSE NIC_W_REKU.przed
ZMigawki(d, m) == [d EXCEPT !.agent = m.agent, !.tresc = m.tresc]
CoZginelo(nowy) == CASE nowy.tresc # otwarty -> "cudzaTresc" [] dok.agent /\ ~nowy.agent -> "agent" [] OTHER -> "nic"
PoOdwolaniu == CASE ekran = "belka" -> ZMigawki(dok, reka.przed) [] ekran = "uchwyt" /\ krok -> ZMigawki(dok, reka.przedRuchem) [] OTHER -> dok
PioroPoOdwolaniu == pioro /\ (reka.co = "pret" => reka.ciag)
MalowanieZostaje == reka.co = "maluje" /\ ~Naprawiono("malowanie")
CoZlego(skutek, zamiar) == CASE reka.odwolana -> "mimoEsc" [] skutek # zamiar -> "inneNarzedzie" [] OTHER -> "nic"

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
  /\ pole = BEZ_POLA
  /\ dok = [prety |-> ~ZNarzedziami, stanelo |-> "nic", agent |-> FALSE, tresc |-> 1]
  /\ otwarty = 1
  /\ szkoda = "nic"

PoKsztalcie == IF ekran = "sciana" /\ dok.prety THEN "wezel" ELSE "nic"

PoWpisie ==
  CASE pole.co = "wartosc" -> [dok |-> IF ZNarzedziami THEN [dok EXCEPT !.stanelo = "liczba"] ELSE dok, pioro |-> pioro, domkniety |-> domkniety, wybrane |-> wybrane, narzedzie |-> narzedzie, szkoda |-> "nic"]
    [] pole.co = "dlugosc" /\ ekran = "rama" -> [dok |-> [dok EXCEPT !.prety = TRUE], pioro |-> TRUE, domkniety |-> FALSE, wybrane |-> "nic", narzedzie |-> narzedzie, szkoda |-> IF pole.wGescie /\ ~Trzyma THEN "drugiPret" ELSE "nic"]
    [] pole.co = "dlugosc" /\ ekran = "sciana" /\ pioro -> [dok |-> [dok EXCEPT !.prety = TRUE], pioro |-> FALSE, domkniety |-> FALSE, wybrane |-> PoKsztalcie, narzedzie |-> "brak", szkoda |-> "nic"]
    [] pole.co = "dlugosc" /\ ekran = "sciana" -> [dok |-> dok, pioro |-> FALSE, domkniety |-> FALSE, wybrane |-> wybrane, narzedzie |-> narzedzie, szkoda |-> "liczba"]
    [] OTHER -> [dok |-> dok, pioro |-> pioro, domkniety |-> domkniety, wybrane |-> wybrane, narzedzie |-> narzedzie, szkoda |-> "nic"]

CoChwyta(cel, czym) ==
  CASE czym = "brak" -> cel
    [] czym = "pret" -> "pret"
    [] ekran = "rama" /\ czym \in {"podpora", "przegub"} -> "maluje"
    [] OTHER -> "stawia"

CoMaluje(czym) == IF czym = "podpora" THEN "podpora" ELSE "przegub"

CoStawia(czym) ==
  IF ekran = "rama" THEN IF czym = "rozlozone" THEN "rozlozone" ELSE "sila"
  ELSE IF czym \in {"podpora", "sila"} THEN czym ELSE "rozlozone"
Stawia(d, co) == [d EXCEPT !.stanelo = co]

WybieraszNarzedzie(n) ==
  /\ ZNarzedziami
  /\ n # narzedzie
  /\ ~OtwartePole
  /\ mysz => Zdarza("narzedzieWGescie") /\ n # "brak"
  /\ narzedzie' = n
  /\ pioro' = FALSE
  /\ wybrane' = "nic"
  /\ LET puszcza == Trzyma /\ Naprawiono("narzedzieWGescie")
     IN /\ reka' = IF puszcza THEN NIC_W_REKU ELSE reka
        /\ krok' = IF puszcza THEN FALSE ELSE krok
  /\ rysunek' = (rysunek \/ (ekran = "sciana" /\ n # "brak"))
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, mysz, domkniety, pole, dok, otwarty>>

Wciskasz(cel) ==
  /\ ekran # "panel"
  /\ rysunek
  /\ ~mysz
  /\ mysz' = TRUE
  /\ cel = "tlo" => ZNarzedziami
  /\ OtwartePole => ZNarzedziami
  /\ IF JedenNaraz /\ Trzyma
     THEN /\ szkoda' = "nic"
          /\ UNCHANGED <<narzedzie, pioro, domkniety, wybrane, reka, krok, pole, dok>>
     ELSE LET p == PoWpisie
              co == CoChwyta(cel, p.narzedzie)
              maluje == co = "maluje"
          IN /\ co \in {"rzecz", "maluje", "stawia"} => p.dok.prety
             /\ p.narzedzie # "brak" => cel = "rzecz"
             /\ narzedzie' = p.narzedzie
             /\ pioro' = p.pioro
             /\ domkniety' = p.domkniety
             /\ wybrane' = IF maluje /\ p.narzedzie = "podpora" THEN "wezel" ELSE p.wybrane
             /\ reka' = [co |-> co, czym |-> p.narzedzie, ruszyl |-> FALSE, odwolana |-> FALSE, zLiczba |-> FALSE, zCelem |-> co = "pret" /\ ~OtwartePole, ciag |-> p.pioro, przed |-> Migawka, przedRuchem |-> NIC_W_REKU.przed]
             /\ krok' = (maluje \/ (krok /\ ~OtwartePole))
             /\ dok' = IF maluje THEN Stawia(p.dok, CoMaluje(p.narzedzie)) ELSE p.dok
             /\ pole' = BEZ_POLA
             /\ szkoda' = p.szkoda
  /\ UNCHANGED <<ekran, rysunek, otwarty>>

ZaczynaPret == reka.co = "pret" /\ (ekran = "rama" \/ ~reka.ciag)

Ruszasz ==
  /\ rysunek
  /\ reka.co \in {"rzecz", "pret", "maluje", "stawia"}
  /\ reka.co \in {"pret", "stawia"} => ~reka.ruszyl \/ (ZaczynaPret /\ ~pioro) \/ (ekran = "rama" /\ reka.co = "pret" /\ ~reka.zCelem)
  /\ reka' = [reka EXCEPT !.ruszyl = TRUE, !.zCelem = (reka.co = "pret"), !.przedRuchem = IF LiczyOdMigawki /\ ~krok THEN Teraz ELSE @]
  /\ LET nowy == CASE reka.co = "rzecz" /\ LiczyOdMigawki -> ZMigawki(dok, reka.przed)
                   [] reka.co = "maluje" -> Stawia(dok, CoMaluje(narzedzie))
                   [] OTHER -> dok
         zmienia == reka.co \in {"rzecz", "maluje"}
         zgubione == CoZginelo(nowy)
     IN /\ dok' = nowy
        /\ krok' = (krok \/ zmienia)
        /\ pioro' = (pioro \/ ZaczynaPret)
        /\ wybrane' = IF reka.co = "maluje" /\ narzedzie = "podpora" THEN "wezel" ELSE wybrane
        /\ szkoda' = CASE ~zmienia -> "nic"
                       [] zgubione # "nic" -> zgubione
                       [] ~mysz -> "samo"
                       [] reka.co = "maluje" -> CoZlego(CoMaluje(narzedzie), CoMaluje(reka.czym))
                       [] OTHER -> CoZlego("rzecz", "rzecz")
  /\ UNCHANGED <<ekran, rysunek, mysz, narzedzie, domkniety, pole, otwarty>>

KoniecPreta(cel) ==
  CASE reka.ruszyl /\ ZaczynaPret -> [prety |-> TRUE, pioro |-> FALSE, domkniety |-> FALSE, narzedzie |-> IF ekran = "sciana" THEN "brak" ELSE narzedzie, wybrane |-> PoKsztalcie, stawia |-> TRUE]
    [] ~pioro -> [prety |-> dok.prety, pioro |-> TRUE, domkniety |-> FALSE, narzedzie |-> narzedzie, wybrane |-> wybrane, stawia |-> TRUE]
    [] cel = "toSamo" -> [prety |-> dok.prety, pioro |-> ekran = "sciana", domkniety |-> domkniety, narzedzie |-> narzedzie, wybrane |-> wybrane, stawia |-> FALSE]
    [] OTHER -> [prety |-> TRUE, pioro |-> ekran = "rama" /\ cel = "puste", domkniety |-> ekran = "rama" /\ cel = "stojace", narzedzie |-> IF ekran = "sciana" THEN "brak" ELSE narzedzie, wybrane |-> PoKsztalcie, stawia |-> TRUE]

Puszczasz(cel) ==
  /\ mysz
  /\ mysz' = FALSE
  /\ cel # "puste" => rysunek /\ reka.co = "pret" /\ ~reka.ruszyl /\ pioro
  /\ cel = "stojace" => ekran = "rama" /\ dok.prety
  /\ cel = "toSamo" => ~OtwartePole
  /\ IF ~rysunek \/ ~Trzyma
     THEN /\ szkoda' = "nic"
          /\ UNCHANGED <<narzedzie, pioro, domkniety, wybrane, reka, krok, dok>>
     ELSE /\ reka' = NIC_W_REKU
          /\ krok' = (krok /\ ekran = "strop" /\ ~reka.ruszyl)
          /\ CASE reka.co = "rzecz" ->
                    /\ wybrane' = IF ~reka.ruszyl /\ ZNarzedziami THEN "wezel" ELSE wybrane
                    /\ szkoda' = CoZlego("rzecz", "rzecz")
                    /\ UNCHANGED <<narzedzie, pioro, domkniety, dok>>
               [] reka.co = "tlo" ->
                    /\ wybrane' = "nic"
                    /\ szkoda' = "nic"
                    /\ UNCHANGED <<narzedzie, pioro, domkniety, dok>>
               [] reka.co = "maluje" ->
                    /\ szkoda' = "nic"
                    /\ UNCHANGED <<narzedzie, pioro, domkniety, wybrane, dok>>
               [] reka.co = "stawia" ->
                    LET co == CoStawia(narzedzie)
                    IN /\ dok' = Stawia(dok, co)
                       /\ wybrane' = IF co = "podpora" THEN "wezel" ELSE "obciazenie"
                       /\ szkoda' = CoZlego(co, CoStawia(reka.czym))
                       /\ UNCHANGED <<narzedzie, pioro, domkniety>>
               [] reka.co = "pret" ->
                    LET k == KoniecPreta(cel)
                    IN /\ dok' = [dok EXCEPT !.prety = k.prety]
                       /\ pioro' = k.pioro
                       /\ domkniety' = k.domkniety
                       /\ narzedzie' = k.narzedzie
                       /\ wybrane' = k.wybrane
                       /\ szkoda' = CASE ~k.stawia -> "nic"
                                      [] reka.zLiczba /\ (ekran = "rama" \/ ~reka.ruszyl) -> "drugiPret"
                                      [] OTHER -> CoZlego(narzedzie, IF reka.ruszyl THEN narzedzie ELSE reka.czym)
  /\ UNCHANGED <<ekran, rysunek, pole, otwarty>>

PuszczaszWInnymOknie ==
  /\ Zdarza("inneOkno")
  /\ mysz
  /\ ~OtwartePole
  /\ mysz' = FALSE
  /\ LET puszcza == Trzyma /\ Naprawiono("utrataWskaznika")
     IN /\ reka' = IF puszcza THEN NIC_W_REKU ELSE reka
        /\ krok' = IF puszcza THEN FALSE ELSE krok
        /\ pioro' = IF puszcza THEN PioroPoOdwolaniu ELSE pioro
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, rysunek, narzedzie, domkniety, wybrane, pole, dok, otwarty>>

SystemPrzerywaGest ==
  /\ Zdarza("przerwanie")
  /\ mysz
  /\ rysunek
  /\ Trzyma
  /\ mysz' = FALSE
  /\ reka' = NIC_W_REKU
  /\ krok' = (krok /\ ekran = "strop" /\ ~reka.ruszyl)
  /\ pioro' = PioroPoOdwolaniu
  /\ dok' = PoOdwolaniu
  /\ szkoda' = CASE CoZginelo(dok') # "nic" -> CoZginelo(dok')
                 [] MalowanieZostaje -> "slad"
                 [] OTHER -> "nic"
  /\ UNCHANGED <<ekran, rysunek, narzedzie, domkniety, wybrane, pole, otwarty>>

Poziom(puszcza) ==
  (IF pioro THEN 1 ELSE 0) + (IF narzedzie = "pret" /\ domkniety THEN 1 ELSE 0) + (IF wybrane # "nic" THEN 1 ELSE 0) + (IF narzedzie # "brak" THEN 1 ELSE 0) + (IF puszcza THEN 1 ELSE 0)

WciskaszEsc ==
  /\ ~OtwartePole
  /\ Zdarza("esc")
  /\ ekran # "panel"
  /\ LET odwoluje == Trzyma /\ (reka.ruszyl \/ ekran = "uchwyt" \/ reka.co \in {"pret", "maluje", "stawia"})
         puszcza == odwoluje /\ (EscPuszcza \/ Naprawiono("escWGescie"))
     IN /\ reka' = IF puszcza THEN NIC_W_REKU ELSE [reka EXCEPT !.odwolana = @ \/ (odwoluje /\ mysz)]
        /\ krok' = IF puszcza THEN FALSE ELSE krok
        /\ dok' = IF puszcza THEN PoOdwolaniu ELSE dok
        /\ CASE puszcza -> pioro' = PioroPoOdwolaniu /\ UNCHANGED <<narzedzie, domkniety, wybrane>>
             [] ~puszcza /\ pioro -> pioro' = FALSE /\ UNCHANGED <<narzedzie, domkniety, wybrane>>
             [] ~puszcza /\ ~pioro /\ narzedzie = "pret" /\ domkniety -> domkniety' = FALSE /\ UNCHANGED <<narzedzie, pioro, wybrane>>
             [] ~puszcza /\ ~pioro /\ ~(narzedzie = "pret" /\ domkniety) /\ wybrane # "nic" -> wybrane' = "nic" /\ UNCHANGED <<narzedzie, pioro, domkniety>>
             [] OTHER -> narzedzie' = "brak" /\ UNCHANGED <<pioro, domkniety, wybrane>>
        /\ szkoda' = CASE CoZginelo(dok') # "nic" -> CoZginelo(dok')
                       [] puszcza /\ MalowanieZostaje -> "slad"
                       [] Poziom(puszcza) > 0 /\ Poziom(FALSE)' >= Poziom(puszcza) -> "escBezSkutku"
                       [] OTHER -> "nic"
  /\ UNCHANGED <<ekran, rysunek, mysz, pole, otwarty>>

OtwieraszPole ==
  /\ PoleZmieniaOdRazu
  /\ ~OtwartePole
  /\ ~mysz
  /\ ~Trzyma
  /\ rysunek
  /\ pole' = [co |-> "wartosc", wpisane |-> FALSE, wGescie |-> FALSE, przed |-> IF ekran = "belka" THEN Teraz ELSE NIC_W_REKU.przed]
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, dok, otwarty>>

WpisujeszLiczbe ==
  /\ rysunek
  /\ mysz => Zdarza("liczbaWGescie") /\ ~Naprawiono("liczbaWGescie")
  /\ IF PoleZmieniaOdRazu
     THEN /\ OtwartePole
          /\ ~pole.wpisane
          /\ pole' = [pole EXCEPT !.wpisane = TRUE]
          /\ krok' = TRUE
     ELSE /\ ~OtwartePole
          /\ ZNarzedziami
          /\ wybrane = "obciazenie" \/ (pioro /\ reka.co \in {"nic", "pret"} /\ (ekran = "rama" => (narzedzie = "pret" /\ ~Trzyma) \/ reka.zCelem))
          /\ pole' = [co |-> IF wybrane = "obciazenie" THEN "wartosc" ELSE "dlugosc", wpisane |-> TRUE, wGescie |-> wybrane # "obciazenie" /\ reka.co = "pret" /\ mysz, przed |-> NIC_W_REKU.przed]
          /\ UNCHANGED krok
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, dok, otwarty>>

WciskaszEnter ==
  /\ Wpisana
  /\ LET p == PoWpisie
     IN /\ dok' = p.dok
        /\ pioro' = p.pioro
        /\ domkniety' = p.domkniety
        /\ wybrane' = p.wybrane
        /\ narzedzie' = p.narzedzie
        /\ szkoda' = p.szkoda
  /\ reka' = IF Trzyma /\ pole.co = "dlugosc" THEN [reka EXCEPT !.zLiczba = TRUE, !.zCelem = FALSE] ELSE reka
  /\ pole' = BEZ_POLA
  /\ krok' = FALSE
  /\ UNCHANGED <<ekran, rysunek, mysz, otwarty>>

EscWPolu ==
  /\ OtwartePole
  /\ Zdarza("esc")
  /\ pole' = BEZ_POLA
  /\ krok' = IF PoleZmieniaOdRazu THEN FALSE ELSE krok
  /\ dok' = IF ekran = "belka" THEN ZMigawki(dok, pole.przed) ELSE dok
  /\ szkoda' = CoZginelo(dok')
  /\ UNCHANGED <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, otwarty>>

ZmieniaszZakladke ==
  /\ Zdarza("zakladka")
  /\ rysunek
  /\ ~OtwartePole
  /\ ekran # "panel"
  /\ rysunek' = FALSE
  /\ LET puszcza == Trzyma /\ (ekran = "belka" \/ Naprawiono("schowanyRysunek"))
     IN /\ reka' = IF puszcza THEN NIC_W_REKU ELSE reka
        /\ krok' = IF puszcza THEN FALSE ELSE krok
        /\ pioro' = IF puszcza THEN PioroPoOdwolaniu ELSE pioro
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, mysz, narzedzie, domkniety, wybrane, pole, dok, otwarty>>

WracaszNaRysunek ==
  /\ ~rysunek
  /\ ~mysz
  /\ rysunek' = TRUE
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, pole, dok, otwarty>>

CofaszWTrakcieGestu ==
  /\ Zdarza("cofanie")
  /\ mysz
  /\ rysunek
  /\ krok
  /\ reka.co = "rzecz"
  /\ krok' = FALSE
  /\ dok' = IF LiczyOdMigawki THEN ZMigawki(dok, reka.przedRuchem) ELSE dok
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, pole, otwarty>>

AgentMoze == ~krok /\ (Naprawiono("agentCzeka") => ~OtwartePole /\ ~Trzyma)

AgentZmienia ==
  /\ Zdarza("agent")
  /\ ekran = "sciana" => dok.prety
  /\ AgentMoze
  /\ ~dok.agent
  /\ otwarty = 1
  /\ dok' = [dok EXCEPT !.agent = TRUE]
  /\ szkoda' = "nic"
  /\ UNCHANGED <<ekran, rysunek, mysz, narzedzie, pioro, domkniety, wybrane, reka, krok, pole, otwarty>>

AgentOtwieraInny ==
  /\ Zdarza("agent")
  /\ AgentMoze
  /\ otwarty = 1
  /\ ~dok.agent
  /\ otwarty' = 2
  /\ dok' = [prety |-> TRUE, stanelo |-> "nic", agent |-> FALSE, tresc |-> 2]
  /\ rysunek' = (rysunek \/ ekran # "belka")
  /\ narzedzie' = "brak"
  /\ pioro' = FALSE
  /\ domkniety' = FALSE
  /\ wybrane' = "nic"
  /\ pole' = IF PoleZmieniaOdRazu THEN pole ELSE BEZ_POLA
  /\ szkoda' = IF Wpisana /\ ~PoleZmieniaOdRazu THEN "liczba" ELSE "nic"
  /\ UNCHANGED <<ekran, mysz, reka, krok>>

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
  \/ PuszczaszWInnymOknie
  \/ SystemPrzerywaGest
  \/ ZmieniaszZakladke
  \/ WracaszNaRysunek
  \/ CofaszWTrakcieGestu
  \/ AgentZmienia
  \/ AgentOtwieraInny

Spec == Init /\ [][Next]_vars

RamaPoKolei ==
  /\ szkoda = "nic"
  /\ reka.co # "tlo"
  /\ ~domkniety
  /\ Trzyma /\ ~mysz => reka.co = "rzecz"
  /\ Trzyma /\ reka.czym # narzedzie => (reka.co = "maluje" /\ ~reka.odwolana) \/ reka.co = "stawia"
  /\ reka.co = "maluje" => ~reka.odwolana
  /\ reka.co = "stawia" => ~OtwartePole
  /\ reka.co = "pret" => ~reka.odwolana
  /\ pole.co = "dlugosc" => pole.wGescie
  /\ CASE narzedzie = "pret" -> dok.stanelo = "nic"
       [] narzedzie = "podpora" -> dok.prety /\ dok.stanelo \in {"nic", "podpora"}
       [] narzedzie = "sila" -> dok.stanelo # "nic" /\ (wybrane = "nic" => dok.stanelo # "sila")
       [] OTHER -> dok.stanelo = "liczba" \/ reka.odwolana

NicNieJedzieSamo == szkoda # "samo"
PuszczoneKonczyKrok == ~mysz /\ ~OtwartePole => ~krok
OdwolanyGestNicNieZostawia == szkoda \notin {"mimoEsc", "slad"}
GestKonczyTymCzymZaczal == szkoda # "inneNarzedzie"
JednoPociagniecieJedenPret == szkoda # "drugiPret"
WpisanaLiczbaNieGinie == szkoda # "liczba"
ZmianaAgentaNieZnika == szkoda # "agent"
KazdyDokumentMaSwojaTresc == szkoda # "cudzaTresc"
EscZawszeWyprowadza == szkoda # "escBezSkutku"

====
