---- MODULE Zapis ----
EXTENDS Naturals, FiniteSets

CONSTANTS Okna, Moje, Cudze, NajwiecejAwarii, ZListy, InneBelki

VARIABLES karta, lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte

vars == <<karta, lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

Nic == [co |-> "nic"]

PustaKarta == [zyje |-> TRUE, inna |-> FALSE, tresc |-> {}, przod |-> {}, rew |-> 0, zapisana |-> TRUE, lot |-> Nic, pyta |-> Nic, brak |-> FALSE, powrot |-> Nic]

Zamknieta == [PustaKarta EXCEPT !.zyje = FALSE]

InnaBelka == [PustaKarta EXCEPT !.inna = TRUE]

Pierwotna == {0}

Praca(k) == [co |-> "praca", tresc |-> k.tresc, przod |-> k.przod, rew |-> k.rew]

Ocena(moja) ==
  IF lista.rew = 0 THEN "zapisz"
  ELSE IF lista.tresc = moja.tresc THEN "jestJuzZapisana"
  ELSE IF lista.tresc \in moja.przod THEN "zapisz"
  ELSE IF moja.tresc \in lista.przod THEN "jestWNowszej"
  ELSE "konflikt"

PoZapisie(moja) == [rew |-> lista.rew + 1, tresc |-> moja.tresc, przod |-> moja.przod \cup lista.przod \cup {lista.tresc}]

Init ==
  /\ karta = [w \in Okna |-> IF w # 1 THEN Zamknieta ELSE IF ZListy THEN [PustaKarta EXCEPT !.tresc = Pierwotna, !.rew = 1] ELSE PustaKarta]
  /\ lista = IF ZListy THEN [rew |-> 1, tresc |-> Pierwotna, przod |-> {}] ELSE [rew |-> 0, tresc |-> {}, przod |-> {}]
  /\ kopie = {}
  /\ odlozone = {}
  /\ schowek = Nic
  /\ sieroty = {}
  /\ dziala = TRUE
  /\ awarie = 0
  /\ porzucone = {}
  /\ uzyte = {}

Zmieniasz(w) ==
  /\ karta[w].zyje
  /\ ~karta[w].inna
  /\ karta[w].pyta = Nic
  /\ \E z \in Moje \ uzyte :
       /\ \A y \in Moje \ uzyte : z <= y
       /\ uzyte' = uzyte \cup {z}
       /\ karta' = [karta EXCEPT ![w].tresc = @ \cup {z}, ![w].przod = @ \cup {karta[w].tresc}, ![w].zapisana = FALSE]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone>>

ZapisWychodzi(w) ==
  /\ karta[w].zyje
  /\ ~karta[w].zapisana
  /\ karta[w].lot = Nic
  /\ karta[w].pyta = Nic
  /\ karta' = [karta EXCEPT ![w].lot = [Praca(karta[w]) EXCEPT !.co = "zapytanie"], ![w].brak = FALSE]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

SerwerZapisuje(w) ==
  /\ dziala
  /\ karta[w].lot.co = "zapytanie"
  /\ LET moja == karta[w].lot
         ocena == Ocena(moja)
         po == IF ocena = "zapisz" THEN PoZapisie(moja) ELSE lista
     IN /\ lista' = po
        /\ karta' = [karta EXCEPT ![w].lot = [co |-> "odpowiedz", ocena |-> ocena, wyslane |-> moja.tresc, rew |-> po.rew, tresc |-> po.tresc, przod |-> po.przod]]
  /\ UNCHANGED <<kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

PoOdpowiedzi(k, o) ==
  LET bezZmian == k.tresc = o.wyslane IN
  CASE o.ocena \in {"zapisz", "jestJuzZapisana"} -> [k EXCEPT !.lot = Nic, !.brak = FALSE, !.rew = o.rew, !.zapisana = bezZmian]
    [] o.ocena = "jestWNowszej" /\ bezZmian -> [k EXCEPT !.lot = Nic, !.brak = FALSE, !.rew = o.rew, !.zapisana = TRUE, !.tresc = o.tresc, !.przod = o.przod]
    [] o.ocena = "jestWNowszej" /\ ~bezZmian -> [k EXCEPT !.lot = Nic, !.brak = FALSE]
    [] o.ocena = "konflikt" -> [k EXCEPT !.lot = Nic, !.brak = FALSE, !.pyta = [co |-> "pytanie", rew |-> o.rew, tresc |-> o.tresc, przod |-> o.przod]]

OdpowiedzWraca(w) ==
  /\ karta[w].lot.co = "odpowiedz"
  /\ LET k == PoOdpowiedzi(karta[w], karta[w].lot)
     IN /\ karta' = [karta EXCEPT ![w] = k]
        /\ schowek' = IF karta[w].lot.ocena \in {"zapisz", "jestJuzZapisana"} THEN [Praca(k) EXCEPT !.co = IF k.zapisana THEN "zapisana" ELSE "niezapisana"] ELSE schowek
  /\ UNCHANGED <<lista, kopie, odlozone, sieroty, dziala, awarie, porzucone, uzyte>>

OdpowiedzNieDochodzi(w) ==
  /\ \/ ~dziala /\ karta[w].lot.co = "zapytanie"
     \/ awarie < NajwiecejAwarii /\ karta[w].lot.co = "odpowiedz"
  /\ awarie' = IF karta[w].lot.co = "odpowiedz" THEN awarie + 1 ELSE awarie
  /\ karta' = [karta EXCEPT ![w].lot = Nic, ![w].brak = TRUE]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, porzucone, uzyte>>

SerwerPada ==
  /\ dziala
  /\ awarie < NajwiecejAwarii
  /\ dziala' = FALSE
  /\ awarie' = awarie + 1
  /\ UNCHANGED <<karta, lista, kopie, odlozone, schowek, sieroty, porzucone, uzyte>>

SerwerWstaje ==
  /\ ~dziala
  /\ dziala' = TRUE
  /\ UNCHANGED <<karta, lista, kopie, odlozone, schowek, sieroty, awarie, porzucone, uzyte>>

InneOknoZapisuje ==
  /\ lista.rew > 0
  /\ \E z \in Cudze \ uzyte :
       /\ uzyte' = uzyte \cup {z}
       /\ lista' = PoZapisie([tresc |-> lista.tresc \cup {z}, przod |-> {}])
  /\ UNCHANGED <<karta, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone>>

ZostawiaszMoja(w) ==
  /\ karta[w].zyje
  /\ karta[w].pyta # Nic
  /\ porzucone' = porzucone \cup (karta[w].pyta.tresc \ karta[w].tresc)
  /\ karta' = [karta EXCEPT ![w].pyta = Nic, ![w].rew = karta[w].pyta.rew, ![w].przod = @ \cup {karta[w].pyta.tresc}]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, uzyte>>

BierzeszNowsza(w) ==
  /\ karta[w].zyje
  /\ karta[w].pyta # Nic
  /\ LET n == karta[w].pyta
     IN /\ porzucone' = porzucone \cup (karta[w].tresc \ n.tresc)
        /\ karta' = [karta EXCEPT ![w] = [PustaKarta EXCEPT !.tresc = n.tresc, !.przod = n.przod, !.rew = n.rew]]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, uzyte>>

ZapisujeszKopie(w) ==
  /\ dziala
  /\ karta[w].zyje
  /\ karta[w].pyta # Nic
  /\ kopie' = kopie \cup {karta[w].tresc}
  /\ karta' = [karta EXCEPT ![w] = InnaBelka]
  /\ UNCHANGED <<lista, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

OtwieraszInna(w) ==
  /\ InneBelki
  /\ karta[w].zyje
  /\ karta[w].tresc # {}
  /\ ~karta[w].inna
  /\ karta[w].lot = Nic
  /\ karta[w].pyta = Nic
  /\ karta[w].zapisana \/ karta[w].brak
  /\ karta' = [karta EXCEPT ![w] = [InnaBelka EXCEPT !.powrot = IF karta[w].zapisana THEN Nic ELSE Praca(karta[w])]]
  /\ schowek' = [co |-> "inna", tresc |-> {}]
  /\ odlozone' = IF karta[w].zapisana THEN odlozone ELSE odlozone \cup {Praca(karta[w])}
  /\ UNCHANGED <<lista, kopie, sieroty, dziala, awarie, porzucone, uzyte>>

WracaszDoTamtej(w) ==
  /\ karta[w].zyje
  /\ karta[w].powrot # Nic
  /\ LET p == karta[w].powrot
     IN karta' = [karta EXCEPT ![w] = [PustaKarta EXCEPT !.tresc = p.tresc, !.przod = p.przod, !.rew = p.rew, !.zapisana = FALSE]]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

PrzyciskPowrotuZnika(w) ==
  /\ karta[w].powrot # Nic
  /\ karta' = [karta EXCEPT ![w].powrot = Nic]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

ZamykaszOkno(w) ==
  /\ karta[w].zyje
  /\ karta' = [karta EXCEPT ![w] = Zamknieta]
  /\ schowek' = IF karta[w].inna THEN [co |-> "inna", tresc |-> {}] ELSE IF karta[w].tresc = {} THEN schowek ELSE [Praca(karta[w]) EXCEPT !.co = IF karta[w].zapisana THEN "zapisana" ELSE "niezapisana"]
  /\ odlozone' = IF karta[w].zapisana THEN odlozone ELSE odlozone \cup {Praca(karta[w])}
  /\ sieroty' = IF dziala /\ karta[w].lot.co = "zapytanie" THEN sieroty \cup {karta[w].lot} ELSE sieroty
  /\ UNCHANGED <<lista, kopie, dziala, awarie, porzucone, uzyte>>

OtwieraszOkno(w) ==
  /\ ~karta[w].zyje
  /\ karta' = [karta EXCEPT ![w] = IF schowek = Nic THEN PustaKarta ELSE IF schowek.co = "inna" THEN InnaBelka ELSE [PustaKarta EXCEPT !.tresc = schowek.tresc, !.przod = schowek.przod, !.rew = schowek.rew, !.zapisana = schowek.co = "zapisana"]]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

KopiaPoStarcieInnaNizLista(w) ==
  /\ dziala
  /\ karta[w].zyje
  /\ ~karta[w].inna
  /\ karta[w].zapisana
  /\ karta[w].tresc # {}
  /\ karta[w].lot = Nic
  /\ karta[w].pyta = Nic
  /\ lista.rew > 0
  /\ lista.tresc # karta[w].tresc
  /\ karta' = [karta EXCEPT ![w].zapisana = FALSE]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

OstatniaZListyPoStarcie(w) ==
  /\ dziala
  /\ karta[w].zyje
  /\ karta[w].tresc = {}
  /\ ~karta[w].inna
  /\ karta[w].zapisana
  /\ karta[w].lot = Nic
  /\ karta[w].pyta = Nic
  /\ lista.rew > 0
  /\ karta' = [karta EXCEPT ![w] = [PustaKarta EXCEPT !.tresc = lista.tresc, !.przod = lista.przod, !.rew = lista.rew]]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

OtwieraszZListy(w) ==
  /\ dziala
  /\ karta[w].zyje
  /\ karta[w].inna
  /\ lista.rew > 0
  /\ karta' = [karta EXCEPT ![w] = [PustaKarta EXCEPT !.tresc = lista.tresc, !.przod = lista.przod, !.rew = lista.rew]]
  /\ UNCHANGED <<lista, kopie, odlozone, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

SerwerKonczyDlaZamknietego ==
  \E s \in sieroty :
    /\ sieroty' = sieroty \ {s}
    /\ lista' = IF dziala /\ Ocena(s) = "zapisz" THEN PoZapisie(s) ELSE lista
    /\ UNCHANGED <<karta, kopie, odlozone, schowek, dziala, awarie, porzucone, uzyte>>

OdlozoneTrafiaNaListe ==
  /\ dziala
  /\ \E w \in Okna : karta[w].zyje
  /\ \E o \in odlozone :
       /\ odlozone' = odlozone \ {o}
       /\ lista' = IF Ocena(o) = "zapisz" THEN PoZapisie(o) ELSE lista
       /\ kopie' = IF Ocena(o) = "konflikt" THEN kopie \cup {o.tresc} ELSE kopie
  /\ UNCHANGED <<karta, schowek, sieroty, dziala, awarie, porzucone, uzyte>>

Next ==
  \/ \E w \in Okna : Zmieniasz(w)
  \/ \E w \in Okna : ZapisWychodzi(w)
  \/ \E w \in Okna : SerwerZapisuje(w)
  \/ \E w \in Okna : OdpowiedzWraca(w)
  \/ \E w \in Okna : OdpowiedzNieDochodzi(w)
  \/ \E w \in Okna : ZostawiaszMoja(w)
  \/ \E w \in Okna : BierzeszNowsza(w)
  \/ \E w \in Okna : ZapisujeszKopie(w)
  \/ \E w \in Okna : OtwieraszInna(w)
  \/ \E w \in Okna : WracaszDoTamtej(w)
  \/ \E w \in Okna : KopiaPoStarcieInnaNizLista(w)
  \/ \E w \in Okna : OstatniaZListyPoStarcie(w)
  \/ \E w \in Okna : OtwieraszZListy(w)
  \/ \E w \in Okna : PrzyciskPowrotuZnika(w)
  \/ \E w \in Okna : ZamykaszOkno(w)
  \/ \E w \in Okna : OtwieraszOkno(w)
  \/ SerwerPada
  \/ SerwerWstaje
  \/ InneOknoZapisuje
  \/ SerwerKonczyDlaZamknietego
  \/ OdlozoneTrafiaNaListe

Uczciwie ==
  /\ \A w \in Okna : WF_vars(ZapisWychodzi(w)) /\ WF_vars(SerwerZapisuje(w)) /\ WF_vars(OdpowiedzWraca(w) \/ OdpowiedzNieDochodzi(w))
  /\ WF_vars(SerwerWstaje)
  /\ WF_vars(OdlozoneTrafiaNaListe)

Spec == Init /\ [][Next]_vars /\ Uczciwie

GdziesJest(z) ==
  \/ z \in lista.tresc
  \/ \E k \in kopie : z \in k
  \/ \E o \in odlozone : z \in o.tresc
  \/ schowek # Nic /\ z \in schowek.tresc
  \/ \E w \in Okna : karta[w].zyje /\ (z \in karta[w].tresc \/ (karta[w].powrot # Nic /\ z \in karta[w].powrot.tresc))

NicNieGinie == \A z \in uzyte \ porzucone : GdziesJest(z)

ZapisaneZnaczyNaLiscie ==
  \A w \in Okna : (karta[w].zyje /\ karta[w].zapisana) => karta[w].tresc \subseteq lista.tresc \cup porzucone \cup UNION kopie

BezCichegoNadpisania == [][lista.tresc \subseteq lista'.tresc \cup porzucone']_vars

BezPodwojnych == [][odlozone' # odlozone => \A k \in kopie' \ kopie : ~(k \subseteq lista.tresc)]_vars

ZmianaDochodziNaListe ==
  \A w \in Okna : (karta[w].zyje /\ ~karta[w].zapisana) ~> (~karta[w].zyje \/ karta[w].zapisana \/ karta[w].pyta # Nic)

====
