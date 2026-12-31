---- MODULE Agent ----
EXTENDS Naturals

CONSTANTS Polecenia, Ruchy, Awarie, GestNaStarcie, ZnaOkno, Prace, Rozmowy, Wywolania, Proby, Poprawki

VARIABLES rozmowa, okno, ekran, ty, pamiec

vars == <<rozmowa, okno, ekran, ty, pamiec>>

Nic == {"konflikt", "zajete", "niePotwierdzono", "nieUsunieto", "nieOtwarto", "nieZapisanoKopii", "oknaJuzNieMa", "programZamkniety"}

Doczytywane == {"cofnij", "otworz", "kopia", "usun"}

Pusto == [co |-> "nic", wersja |-> 0]

Poprzedzone == {"zapisz", "cofnij", "uloz"}

Obecny == [co |-> ekran.co, twoje |-> ekran.twoje, kopia |-> ekran.kopia]

Init ==
  /\ \E zna \in ZnaOkno: rozmowa = [stan |-> "mysli", co |-> "nic", slyszy |-> "nic", weszlo |-> FALSE, urwana |-> FALSE, znaOkno |-> zna, wersja |-> 1, widzial |-> [co |-> "moja", twoje |-> 1, kopia |-> FALSE]]
  /\ okno = [polaczenie |-> "jest", krok |-> "brak", niesie |-> Pusto, minelo |-> FALSE, skutek |-> 0, obce |-> FALSE, podReka |-> FALSE, poCzasie |-> FALSE, wziete |-> [co |-> "nic", twoje |-> 0, kopia |-> FALSE]]
  /\ \E g \in GestNaStarcie: ekran = [co |-> "moja", twoje |-> 1, kopia |-> FALSE, wersja |-> 1, gest |-> g]
  /\ ty = [ruchy |-> 0, awarie |-> 0, otwierasz |-> FALSE, przy |-> 0, moje |-> 1, zapisane |-> 0, zapisuje |-> 0, zadanie |-> "wspolne"]
  /\ pamiec = [przeniesione |-> 0, naEkranie |-> [praca |-> 0, wersja |-> 0], wersje |-> [p \in 1..Prace |-> 1], otwarte |-> [p \in 1..Prace |-> [v \in 1..2 |-> 0]], twoje |-> [p \in 1..Prace |-> [v \in 1..2 |-> FALSE]], rozmowy |-> [r \in Rozmowy |-> [krok |-> "wolna", wersja |-> 0, praca |-> 0, ile |-> 0, proby |-> 0, slyszy |-> "nic", wywolania |-> 0]]]

Trwa == rozmowa.stan # "wie" \/ okno.krok # "brak"

OknoZyje == okno.polaczenie \in {"jest", "zerwane", "nowe"}

Odpowiada(o, slowo, wersja) ==
  IF rozmowa.stan = "czeka"
  THEN [o EXCEPT !.krok = "odpowiada", !.niesie = [co |-> slowo, wersja |-> wersja]]
  ELSE [o EXCEPT !.krok = "brak", !.niesie = Pusto]

Wchodzi == [okno EXCEPT !.skutek = @ + 1, !.obce = @ \/ Obecny # rozmowa.widzial, !.podReka = @ \/ (ekran.gest /\ ekran'.gest)]

Zacznij(e) ==
  CASE rozmowa.co \in {"zapisz", "cofnij"} ->
         /\ ekran' = [e EXCEPT !.wersja = @ + 1]
         /\ okno' = Odpowiada(Wchodzi, "zrobiono", e.wersja + 1)
         /\ ty' = ty
    [] rozmowa.co = "uloz" ->
         /\ ekran' = [e EXCEPT !.wersja = @ + 1]
         /\ ty' = [ty EXCEPT !.zadanie = IF @ = "zTwojaZmiana" THEN "bezTwojejZmiany" ELSE "odAgenta"]
         /\ okno' = Odpowiada(Wchodzi, "zrobiono", e.wersja + 1)
    [] OTHER ->
         /\ okno' = [okno EXCEPT !.krok = CASE rozmowa.co = "otworz" -> (IF ty.zapisuje = 0 /\ ty.zapisane = e.twoje THEN "przygotowuje" ELSE "zapisujePoprzedni") [] rozmowa.co = "kopia" -> (IF ty.zapisuje = 0 THEN "kopiuje" ELSE "czekaNaZapis") [] rozmowa.co = "usun" -> "szukaNaLiscie", !.wziete = Obecny]
         /\ ekran' = e
         /\ ty' = ty

ZajalCzlowiek == IF ekran.wersja = rozmowa.wersja THEN "zajete" ELSE "konflikt"

PoSprawdzeniu(e) ==
  IF e.wersja # rozmowa.wersja
  THEN okno' = Odpowiada(okno, "konflikt", e.wersja) /\ ekran' = e /\ ty' = ty
  ELSE IF okno.minelo
  THEN okno' = Odpowiada(okno, "nieWiadomo", 0) /\ ekran' = e /\ ty' = ty
  ELSE Zacznij(e)

BezTegoOkna ==
  CASE okno.polaczenie = "nowe" -> "oknaJuzNieMa"
    [] okno.polaczenie = "wylaczone" -> IF rozmowa.znaOkno THEN "programZamkniety" ELSE "oknaJuzNieMa"
    [] OTHER -> IF rozmowa.znaOkno THEN "bezOkna" ELSE "oknaJuzNieMa"

AgentZleca ==
  /\ rozmowa.stan = "mysli"
  /\ \E co \in Polecenia:
       IF okno.polaczenie = "jest"
       THEN /\ rozmowa' = [rozmowa EXCEPT !.stan = "czeka", !.co = co, !.znaOkno = @ \/ co \in Poprzedzone]
            /\ okno' = [okno EXCEPT !.krok = "wDrodze"]
       ELSE /\ rozmowa' = [rozmowa EXCEPT !.stan = "wie", !.co = co, !.slyszy = BezTegoOkna]
            /\ okno' = okno
  /\ UNCHANGED <<ekran, ty, pamiec>>

PolecenieDochodzi ==
  /\ okno.krok = "wDrodze"
  /\ IF ekran.gest /\ ekran.wersja = rozmowa.wersja
     THEN okno' = [okno EXCEPT !.krok = "czekaNaGest"] /\ UNCHANGED <<ekran, ty>>
     ELSE PoSprawdzeniu(ekran)
  /\ UNCHANGED <<rozmowa, pamiec>>

GestTrwaZaDlugo ==
  /\ okno.krok = "czekaNaGest"
  /\ okno' = Odpowiada(okno, "zajete", 0)
  /\ UNCHANGED <<rozmowa, ekran, ty, pamiec>>

PoprzedniZapisany ==
  /\ okno.krok = "zapisujePoprzedni"
  /\ ty.zapisuje = 0
  /\ okno' = [okno EXCEPT !.krok = "przygotowuje"]
  /\ \/ ty' = [ty EXCEPT !.zapisane = okno.wziete.twoje]
     \/ ty.awarie < Awarie /\ ty' = [ty EXCEPT !.awarie = @ + 1]
  /\ UNCHANGED <<rozmowa, ekran, pamiec>>

NoweGotowe ==
  /\ okno.krok = "przygotowuje"
  /\ IF ekran.wersja # rozmowa.wersja \/ ekran.gest
     THEN okno' = Odpowiada(okno, ZajalCzlowiek, ekran.wersja) /\ ekran' = ekran
     ELSE IF ekran.co = "moja" /\ ty.zapisane # ekran.twoje
     THEN okno' = Odpowiada(okno, "nieOtwarto", 0) /\ ekran' = ekran
     ELSE /\ ekran' = [ekran EXCEPT !.co = "agenta", !.twoje = 0, !.kopia = FALSE, !.wersja = @ + 1]
          /\ okno' = Odpowiada(Wchodzi, "zrobiono", ekran.wersja + 1)
  /\ UNCHANGED <<rozmowa, ty, pamiec>>

KopiaZapisana ==
  /\ okno.krok = "kopiuje"
  /\ LET taSama == ekran.co = okno.wziete.co
         bezZmian == taSama /\ ekran.twoje = okno.wziete.twoje
     IN /\ ekran' = IF taSama THEN [ekran EXCEPT !.kopia = TRUE, !.wersja = @ + 1] ELSE ekran
        /\ okno' = Odpowiada([okno EXCEPT !.skutek = @ + 1], "zrobiono", IF bezZmian THEN ekran'.wersja ELSE rozmowa.wersja)
        /\ ty' = IF okno.wziete.co = "moja" THEN [ty EXCEPT !.zapisane = okno.wziete.twoje] ELSE ty
  /\ UNCHANGED <<rozmowa, pamiec>>

KopiaNieZapisana ==
  /\ okno.krok = "kopiuje"
  /\ ty.awarie < Awarie
  /\ ty' = [ty EXCEPT !.awarie = @ + 1]
  /\ \/ okno' = Odpowiada(okno, "nieZapisanoKopii", 0)
     \/ \E dotarla \in BOOLEAN: okno' = Odpowiada([okno EXCEPT !.skutek = IF dotarla THEN @ + 1 ELSE @], "nieWiadomo", 0)
  /\ UNCHANGED <<rozmowa, ekran, pamiec>>

ListaPrzyszla ==
  /\ okno.krok = "szukaNaLiscie"
  /\ okno' = [okno EXCEPT !.krok = IF okno.minelo THEN "brak" ELSE "pyta"]
  /\ UNCHANGED <<rozmowa, ekran, ty, pamiec>>

KlikaszUsun ==
  /\ okno.krok = "pyta"
  /\ okno' = IF okno.minelo THEN [okno EXCEPT !.krok = "brak"] ELSE [okno EXCEPT !.krok = "usuwa", !.poCzasie = okno.minelo]
  /\ UNCHANGED <<rozmowa, ekran, ty, pamiec>>

PytanieZnika ==
  /\ okno.krok = "pyta"
  /\ okno' = Odpowiada(okno, "niePotwierdzono", 0)
  /\ UNCHANGED <<rozmowa, ekran, ty, pamiec>>

ProjektUsuniety ==
  /\ okno.krok = "usuwa"
  /\ okno' = Odpowiada([okno EXCEPT !.skutek = @ + 1], "zrobiono", rozmowa.wersja)
  /\ UNCHANGED <<rozmowa, ekran, ty, pamiec>>

ProjektNieUsuniety ==
  /\ okno.krok = "usuwa"
  /\ ty.awarie < Awarie
  /\ ty' = [ty EXCEPT !.awarie = @ + 1]
  /\ \/ okno' = Odpowiada(okno, "nieUsunieto", 0)
     \/ \E dotarlo \in BOOLEAN: okno' = Odpowiada([okno EXCEPT !.skutek = IF dotarlo THEN @ + 1 ELSE @], "nieWiadomo", 0)
  /\ UNCHANGED <<rozmowa, ekran, pamiec>>

OdpowiedzDochodzi ==
  /\ okno.krok = "odpowiada"
  /\ okno' = [okno EXCEPT !.krok = "brak", !.niesie = Pusto]
  /\ rozmowa' =
       IF okno.niesie.co = "zrobiono"
       THEN [rozmowa EXCEPT !.weszlo = TRUE, !.znaOkno = TRUE, !.wersja = okno.niesie.wersja,
              !.widzial = CASE rozmowa.co = "otworz" -> [co |-> "agenta", twoje |-> 0, kopia |-> FALSE] [] rozmowa.co = "kopia" -> [@ EXCEPT !.kopia = TRUE] [] OTHER -> @,
              !.stan = IF rozmowa.co \in Doczytywane THEN "doczytuje" ELSE "wie",
              !.slyszy = IF rozmowa.co \in Doczytywane THEN @ ELSE "zrobiono"]
       ELSE [rozmowa EXCEPT !.stan = "wie", !.slyszy = okno.niesie.co]
  /\ UNCHANGED <<ekran, ty, pamiec>>

OdpowiedzGinie ==
  /\ okno.krok = "odpowiada"
  /\ ty.awarie < Awarie
  /\ ty' = [ty EXCEPT !.awarie = @ + 1]
  /\ okno' = [okno EXCEPT !.krok = "brak", !.niesie = Pusto]
  /\ UNCHANGED <<rozmowa, ekran, pamiec>>

SerwerMaDosc ==
  /\ rozmowa.stan = "czeka"
  /\ rozmowa' = [rozmowa EXCEPT !.stan = "wie", !.slyszy = "nieWiadomo"]
  /\ okno' = [okno EXCEPT !.minelo = TRUE, !.krok = IF @ = "odpowiada" THEN "brak" ELSE @, !.niesie = Pusto]
  /\ UNCHANGED <<ekran, ty, pamiec>>

AgentDoczytuje ==
  /\ rozmowa.stan = "doczytuje"
  /\ rozmowa' = IF okno.polaczenie = "jest" THEN [rozmowa EXCEPT !.stan = "czyta"] ELSE [rozmowa EXCEPT !.stan = "wie", !.slyszy = "nieWiadomo"]
  /\ UNCHANGED <<okno, ekran, ty, pamiec>>

OdczytDochodzi ==
  /\ rozmowa.stan = "czyta"
  /\ rozmowa' = [rozmowa EXCEPT !.stan = "wie", !.slyszy = "zrobiono"]
  /\ UNCHANGED <<okno, ekran, ty, pamiec>>

PoZniknieciuOkna ==
  CASE rozmowa.stan = "czeka" -> [rozmowa EXCEPT !.stan = "wie", !.slyszy = "nieWiadomo", !.urwana = TRUE]
    [] rozmowa.stan = "czyta" -> [rozmowa EXCEPT !.stan = "wie", !.slyszy = "nieWiadomo"]
    [] OTHER -> rozmowa

MozeSieZepsuc == Prace = 0 /\ okno.polaczenie = "jest" /\ rozmowa.stan # "wie" /\ ty.awarie < Awarie

PolaczenieSieZrywa ==
  /\ MozeSieZepsuc
  /\ ty' = [ty EXCEPT !.awarie = @ + 1]
  /\ rozmowa' = PoZniknieciuOkna
  /\ okno' = [okno EXCEPT !.polaczenie = "zerwane", !.krok = IF @ \in {"wDrodze", "odpowiada"} THEN "brak" ELSE @, !.niesie = Pusto]
  /\ UNCHANGED <<ekran, pamiec>>

OknoLaczySieOdNowa ==
  /\ okno.polaczenie = "zerwane"
  /\ okno' = [okno EXCEPT !.polaczenie = "nowe"]
  /\ rozmowa' = [rozmowa EXCEPT !.wersja = 0]
  /\ UNCHANGED <<ekran, ty, pamiec>>

Ruszasz == ty.ruchy < Ruchy /\ Trwa /\ okno.polaczenie = "jest" /\ Prace = 0

OknoZnika(polaczenie) ==
  /\ okno' = [okno EXCEPT !.polaczenie = polaczenie, !.krok = "brak", !.niesie = Pusto]
  /\ ekran' = [ekran EXCEPT !.gest = FALSE]
  /\ UNCHANGED pamiec

ZamykaszAlboOdswiezasz ==
  /\ Ruszasz
  /\ \E polaczenie \in {"brak", "nowe", "wylaczone"}: OknoZnika(polaczenie)
  /\ rozmowa' = PoZniknieciuOkna
  /\ ty' = [ty EXCEPT !.ruchy = @ + 1, !.otwierasz = FALSE]

ProgramPada ==
  /\ MozeSieZepsuc
  /\ OknoZnika("wylaczone")
  /\ rozmowa' = PoZniknieciuOkna
  /\ ty' = [ty EXCEPT !.awarie = @ + 1, !.otwierasz = FALSE]

PoTwojejZmianie(gest) ==
  /\ ekran' = [ekran EXCEPT !.twoje = @ + 1, !.wersja = @ + 1, !.gest = gest]
  /\ ty' = [ty EXCEPT !.ruchy = @ + 1, !.moje = IF ekran.co = "moja" THEN ekran.twoje + 1 ELSE @]
  /\ UNCHANGED <<rozmowa, okno, pamiec>>

ZmieniaszCos == Ruszasz /\ ~ekran.gest /\ PoTwojejZmianie(FALSE)

Przesuwasz == Ruszasz /\ PoTwojejZmianie(TRUE)

Chwytasz ==
  /\ Ruszasz
  /\ ~ekran.gest
  /\ ekran' = [ekran EXCEPT !.gest = TRUE]
  /\ ty' = [ty EXCEPT !.ruchy = @ + 1]
  /\ UNCHANGED <<rozmowa, okno, pamiec>>

ZmieniaszPole ==
  /\ Ruszasz
  /\ ekran.gest
  /\ okno.krok = "czekaNaGest"
  /\ ekran' = ekran
  /\ okno' = [okno EXCEPT !.krok = "czekaNaGest"]
  /\ ty' = [ty EXCEPT !.ruchy = @ + 1]
  /\ UNCHANGED <<rozmowa, pamiec>>

Puszczasz ==
  /\ ekran.gest
  /\ OknoZyje
  /\ LET po == [ekran EXCEPT !.gest = FALSE]
     IN IF okno.krok = "czekaNaGest" THEN PoSprawdzeniu(po) ELSE ekran' = po /\ UNCHANGED <<okno, ty>>
  /\ UNCHANGED <<rozmowa, pamiec>>

ZapisWolny == ty.zapisuje = 0 /\ okno.krok \notin {"zapisujePoprzedni", "czekaNaZapis", "kopiuje", "usuwa"}

ZapisujeSieSamo ==
  /\ rozmowa.co \in {"otworz", "kopia"}
  /\ Trwa
  /\ OknoZyje
  /\ ekran.co = "moja"
  /\ ty.zapisane # ekran.twoje
  /\ ZapisWolny
  /\ ty' = [ty EXCEPT !.zapisuje = ekran.twoje]
  /\ UNCHANGED <<rozmowa, okno, ekran, pamiec>>

SamoSieZapisalo ==
  /\ ty.zapisuje # 0
  /\ OknoZyje
  /\ ty' = [ty EXCEPT !.zapisane = ty.zapisuje, !.zapisuje = 0]
  /\ okno' = CASE okno.krok = "czekaNaZapis" -> (IF ekran.wersja # rozmowa.wersja \/ ekran.gest THEN Odpowiada(okno, ZajalCzlowiek, ekran.wersja) ELSE [okno EXCEPT !.krok = "kopiuje", !.wziete = Obecny])
                [] okno.krok = "zapisujePoprzedni" /\ ty.zapisuje = ekran.twoje -> [okno EXCEPT !.krok = "przygotowuje"]
                [] okno.krok = "zapisujePoprzedni" -> [okno EXCEPT !.wziete = Obecny]
                [] OTHER -> okno
  /\ UNCHANGED <<rozmowa, ekran, pamiec>>

ZapisujeszPrzedOtwarciem == [ty EXCEPT !.otwierasz = TRUE, !.przy = ekran.wersja, !.zapisane = IF ekran.co = "moja" THEN ekran.twoje ELSE @]

OtwieraszInny ==
  /\ Ruszasz
  /\ ~ekran.gest
  /\ ~ty.otwierasz
  /\ ekran.co # "druga"
  /\ ZapisWolny
  /\ ty' = [ZapisujeszPrzedOtwarciem EXCEPT !.ruchy = @ + 1]
  /\ UNCHANGED <<rozmowa, okno, ekran, pamiec>>

InnySieOtwiera ==
  /\ ty.otwierasz
  /\ OknoZyje
  /\ IF ekran.wersja = ty.przy
     THEN /\ ekran' = [co |-> "druga", twoje |-> 0, kopia |-> FALSE, wersja |-> ekran.wersja + 1, gest |-> FALSE]
          /\ ty' = [ty EXCEPT !.otwierasz = FALSE, !.przy = 0]
          /\ okno' = IF okno.krok = "czekaNaGest" THEN Odpowiada(okno, "konflikt", ekran.wersja + 1) ELSE okno
     ELSE ZapisWolny /\ ekran' = ekran /\ ty' = ZapisujeszPrzedOtwarciem /\ okno' = okno
  /\ UNCHANGED <<rozmowa, pamiec>>

ZmieniaszZadanie ==
  /\ Ruszasz
  /\ rozmowa.co = "uloz"
  /\ ty.zadanie = "wspolne"
  /\ ty' = [ty EXCEPT !.ruchy = @ + 1, !.zadanie = "zTwojaZmiana"]
  /\ ekran' = [ekran EXCEPT !.wersja = @ + 1]
  /\ UNCHANGED <<rozmowa, okno, pamiec>>

WPamieci(r, po) == pamiec' = [pamiec EXCEPT !.rozmowy[r] = po]

Przenosi(r) == pamiec.rozmowy[r].krok \notin {"wolna", "czekaNaKolej", "wie"}

JegoKolej(stan, q) == IF stan.przeniesione < Prace THEN [q EXCEPT !.krok = "pyta"] ELSE [q EXCEPT !.krok = "wie", !.slyszy = "przeniesiono"]

Konczy(stan) == [stan EXCEPT !.rozmowy = [r \in Rozmowy |-> IF stan.rozmowy[r].krok = "czekaNaKolej" THEN JegoKolej(stan, stan.rozmowy[r]) ELSE stan.rozmowy[r]]]

AgentWola(r) ==
  /\ pamiec.rozmowy[r].krok \in {"wolna", "wie"}
  /\ pamiec.rozmowy[r].wywolania < Wywolania
  /\ pamiec.przeniesione < Prace
  /\ WPamieci(r, [pamiec.rozmowy[r] EXCEPT !.krok = IF \E inna \in Rozmowy: Przenosi(inna) THEN "czekaNaKolej" ELSE "pyta", !.wywolania = @ + 1, !.ile = 0, !.proby = 1, !.slyszy = "nic"])
  /\ UNCHANGED <<rozmowa, okno, ekran, ty>>

OknoPodajeStan(r) ==
  /\ pamiec.rozmowy[r].krok = "pyta"
  /\ WPamieci(r, [pamiec.rozmowy[r] EXCEPT !.krok = "maStan", !.wersja = ekran.wersja])
  /\ UNCHANGED <<rozmowa, okno, ekran, ty>>

StanWrocil(r) ==
  /\ pamiec.rozmowy[r].krok = "maStan"
  /\ WPamieci(r, [pamiec.rozmowy[r] EXCEPT !.krok = "otwiera", !.praca = pamiec.przeniesione + 1])
  /\ UNCHANGED <<rozmowa, okno, ekran, ty>>

NaLiscie(praca, wersja) ==
  LET stare == pamiec.otwarte[praca]
  IN IF stare[wersja] > 0 THEN stare
     ELSE IF wersja = 2 /\ stare[1] > 0 /\ ~pamiec.twoje[praca][1] THEN [stare EXCEPT ![1] = 0, ![2] = 1]
     ELSE [stare EXCEPT ![wersja] = 1]

OknoOtwieraPrace(r) ==
  /\ pamiec.rozmowy[r].krok = "otwiera"
  /\ LET praca == pamiec.rozmowy[r].praca
         wersja == pamiec.wersje[praca]
         jest == pamiec.naEkranie = [praca |-> praca, wersja |-> wersja]
     IN IF pamiec.rozmowy[r].wersja # ekran.wersja
        THEN ekran' = ekran /\ WPamieci(r, [pamiec.rozmowy[r] EXCEPT !.krok = "konflikt"])
        ELSE /\ ekran' = IF jest THEN ekran ELSE [ekran EXCEPT !.wersja = @ + 1]
             /\ pamiec' = [pamiec EXCEPT !.otwarte[praca] = NaLiscie(praca, wersja), !.naEkranie = [praca |-> praca, wersja |-> wersja], !.rozmowy[r].krok = "otwarte", !.rozmowy[r].wersja = ekran'.wersja, !.rozmowy[r].ile = @ + 1]
  /\ UNCHANGED <<rozmowa, okno, ty>>

OtwarcieWrocilo(r) ==
  /\ pamiec.rozmowy[r].krok = "otwarte"
  /\ LET po == [pamiec EXCEPT !.przeniesione = @ + 1]
     IN pamiec' = IF pamiec.rozmowy[r].praca = Prace
                  THEN Konczy([po EXCEPT !.rozmowy[r].krok = "wie", !.rozmowy[r].slyszy = "przeniesiono"])
                  ELSE [po EXCEPT !.rozmowy[r].krok = "otwiera", !.rozmowy[r].praca = @ + 1]
  /\ UNCHANGED <<rozmowa, okno, ekran, ty>>

BezPelnegoPrzeniesienia(r, slowo) == Konczy([pamiec EXCEPT !.rozmowy[r].krok = "wie", !.rozmowy[r].slyszy = slowo])

KonfliktWrocil(r) ==
  /\ pamiec.rozmowy[r].krok = "konflikt"
  /\ pamiec' = IF pamiec.rozmowy[r].proby < Proby
               THEN [pamiec EXCEPT !.rozmowy[r].krok = "pyta", !.rozmowy[r].proby = @ + 1]
               ELSE BezPelnegoPrzeniesienia(r, IF pamiec.rozmowy[r].ile = 0 THEN "konflikt" ELSE "nieWiadomo")
  /\ UNCHANGED <<rozmowa, okno, ekran, ty>>

PrzenoszenieBezOdpowiedzi(r) ==
  /\ pamiec.rozmowy[r].krok \in {"otwiera", "otwarte"}
  /\ ty.awarie < Awarie
  /\ ty' = [ty EXCEPT !.awarie = @ + 1]
  /\ pamiec' = BezPelnegoPrzeniesienia(r, "nieWiadomo")
  /\ UNCHANGED <<rozmowa, okno, ekran>>

ZmieniaszWCzasiePrzenoszenia ==
  /\ Prace > 0
  /\ ty.ruchy < Ruchy
  /\ \E r \in Rozmowy: Przenosi(r)
  /\ ekran' = [ekran EXCEPT !.wersja = @ + 1]
  /\ ty' = [ty EXCEPT !.ruchy = @ + 1]
  /\ pamiec' = IF pamiec.naEkranie.praca = 0 THEN pamiec ELSE [pamiec EXCEPT !.twoje[pamiec.naEkranie.praca][pamiec.naEkranie.wersja] = TRUE]
  /\ UNCHANGED <<rozmowa, okno>>

AgentPoprawiaBezOkna ==
  /\ Poprawki > 0
  /\ pamiec.przeniesione < Prace
  /\ pamiec.wersje[Prace] = 1
  /\ \A r \in Rozmowy: pamiec.rozmowy[r].krok \in {"wolna", "wie"}
  /\ \E r \in Rozmowy: pamiec.rozmowy[r].slyszy = "nieWiadomo"
  /\ pamiec' = [pamiec EXCEPT !.wersje[Prace] = 2]
  /\ UNCHANGED <<rozmowa, okno, ekran, ty>>

Koniec ==
  /\ IF Prace = 0 THEN ~Trwa ELSE \A r \in Rozmowy: pamiec.rozmowy[r].krok \in {"wolna", "wie"}
  /\ UNCHANGED vars

Next ==
  \/ AgentZleca \/ PolecenieDochodzi \/ GestTrwaZaDlugo \/ PoprzedniZapisany \/ NoweGotowe
  \/ ZapisujeSieSamo \/ SamoSieZapisalo \/ KopiaZapisana \/ KopiaNieZapisana
  \/ ListaPrzyszla \/ KlikaszUsun \/ PytanieZnika \/ ProjektUsuniety \/ ProjektNieUsuniety
  \/ OdpowiedzDochodzi \/ OdpowiedzGinie \/ SerwerMaDosc \/ AgentDoczytuje \/ OdczytDochodzi
  \/ PolaczenieSieZrywa \/ OknoLaczySieOdNowa \/ ProgramPada \/ ZamykaszAlboOdswiezasz
  \/ ZmieniaszCos \/ Przesuwasz \/ Chwytasz \/ ZmieniaszPole \/ Puszczasz \/ OtwieraszInny \/ InnySieOtwiera \/ ZmieniaszZadanie
  \/ \E r \in Rozmowy: \/ AgentWola(r) \/ OknoPodajeStan(r) \/ StanWrocil(r) \/ OknoOtwieraPrace(r) \/ OtwarcieWrocilo(r) \/ KonfliktWrocil(r) \/ PrzenoszenieBezOdpowiedzi(r)
  \/ ZmieniaszWCzasiePrzenoszenia \/ AgentPoprawiaBezOkna
  \/ Koniec

Spec == Init /\ [][Next]_vars

SlyszyNic == rozmowa.stan = "wie" /\ rozmowa.slyszy \in Nic

SlyszyZrobiono == rozmowa.stan = "wie" /\ rozmowa.slyszy = "zrobiono"

WOdpowiedziZOkna == ~rozmowa.weszlo /\ ~rozmowa.urwana

NicNieZmieniono == SlyszyNic /\ WOdpowiedziZOkna /\ rozmowa.co \in {"zapisz", "cofnij", "otworz", "uloz"} => okno.skutek = 0

NicNieUsunieto == SlyszyNic /\ WOdpowiedziZOkna /\ rozmowa.co = "usun" => okno.skutek = 0

SpoznionyKlikNicNieUsuwa == ~okno.poCzasie

KopiiNieMa == SlyszyNic /\ WOdpowiedziZOkna /\ rozmowa.co = "kopia" => okno.skutek = 0

PoZmianieNieMowiNic == SlyszyNic => ~rozmowa.weszlo

PoUrwaniuNieMowiNic == SlyszyNic /\ rozmowa.urwana => okno.skutek = 0

ZrobionoZnaczyZrobiono == SlyszyZrobiono /\ rozmowa.co # "usun" => okno.skutek = 1

UsunietoZnaczyUsunieto == SlyszyZrobiono /\ rozmowa.co = "usun" => okno.skutek = 1

NajwyzejRaz == okno.skutek <= 1

ZmieniaTylkoToCoWidzial == ~okno.obce

WersjaMowiOZnanym == SlyszyZrobiono /\ okno.polaczenie = "jest" /\ rozmowa.wersja = ekran.wersja => Obecny = rozmowa.widzial

NicPodReka == ~okno.podReka

KonfliktZnaczyZmiane == rozmowa.stan = "wie" /\ rozmowa.slyszy = "konflikt" => rozmowa.wersja # ekran.wersja

TwojaPracaZostaje == ekran.co = "moja" \/ ty.zapisane = ty.moje

TwojeZadanieZostaje == ty.zadanie # "bezTwojejZmiany"

KazdaPracaRaz == \A p \in 1..Prace, v \in 1..2: pamiec.otwarte[p][v] <= 1

PracaZPamieciNieGinie == \A p \in 1..Prace: p <= pamiec.przeniesione => pamiec.otwarte[p][pamiec.wersje[p]] >= 1

PoprawionaZastepujeDawna == \A p \in 1..Prace: pamiec.otwarte[p][1] > 0 /\ pamiec.otwarte[p][2] > 0 => pamiec.twoje[p][1]

TwojaZmianaWPracyZostaje == \A p \in 1..Prace, v \in 1..2: pamiec.twoje[p][v] => pamiec.otwarte[p][v] >= 1

NicNiePrzeniesiono == \A r \in Rozmowy: pamiec.rozmowy[r].krok = "wie" /\ pamiec.rozmowy[r].slyszy = "konflikt" => pamiec.rozmowy[r].ile = 0
====
