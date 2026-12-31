------------------------------ MODULE Cofanie ------------------------------
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS RODZAJE, ZDARZENIA, NAJWIECEJ_ZMIAN, LIMIT_HISTORII

VARIABLES rodzaj, dok, element, dymek, numer, wzor, szkoda

vars == <<rodzaj, dok, element, dymek, numer, wzor, szkoda>>

NOWY == [rysunek |-> 0, pierwszy |-> 0, drugi |-> 0, nazwa |-> 0, wymiary |-> 0]

Zbior(s) == {s[i] : i \in DOMAIN s}
Ostatni(s) == s[Len(s)]
BezOstatniego(s) == SubSeq(s, 1, Len(s) - 1)
Najmniej(a, b) == IF a < b THEN a ELSE b
Koncowka(s) == IF Len(s) > LIMIT_HISTORII THEN SubSeq(s, Len(s) - LIMIT_HISTORII + 1, Len(s)) ELSE s
Rozne(a, b) == {co \in DOMAIN a : a[co] /= b[co]}
Po(t, co, v) == IF co = "wymiary" THEN [t EXCEPT !.wymiary = v, !.rysunek = v] ELSE [t EXCEPT ![co] = v]

-----------------------------------------------------------------------------
Stan(d) == [teraz |-> d.teraz, przed |-> d.przed, po |-> d.po]
BezGestu(s) == [teraz |-> s.teraz, przed |-> s.przed, po |-> s.po, gest |-> "", przedGestem |-> <<>>]

Zakonczona(d) ==
  IF d.gest = "" THEN d
  ELSE IF d.przedGestem[1].teraz = d.teraz THEN BezGestu(d.przedGestem[1]) ELSE BezGestu(d)

Przerwana(d) == IF d.gest = "" THEN d ELSE BezGestu(d.przedGestem[1])

Zmieniona(byla, co, v, klucz) ==
  LET dalej == klucz /= "" /\ klucz = byla.gest
      d == IF dalej THEN byla ELSE Zakonczona(byla)
      teraz == Po(d.teraz, co, v)
  IN IF teraz = d.teraz THEN d
     ELSE IF dalej THEN [d EXCEPT !.teraz = teraz]
     ELSE [teraz |-> teraz, przed |-> Koncowka(Append(d.przed, d.teraz)), po |-> <<>>, gest |-> klucz, przedGestem |-> IF klucz = "" THEN <<>> ELSE <<Stan(d)>>]

Cofnieta(byla) ==
  LET d == Zakonczona(byla)
  IN IF d.przed = <<>> THEN d ELSE BezGestu([teraz |-> Ostatni(d.przed), przed |-> BezOstatniego(d.przed), po |-> <<d.teraz>> \o d.po])

Ponowiona(byla) ==
  LET d == Zakonczona(byla)
  IN IF d.po = <<>> THEN d ELSE BezGestu([teraz |-> Head(d.po), przed |-> Append(d.przed, d.teraz), po |-> Tail(d.po)])

NieWidac(k) ==
  CASE rodzaj = "strop" /\ k = "pierwszy" -> {"drugi"}
    [] rodzaj = "rama" /\ k = "drugi" -> {"rysunek"}
    [] OTHER -> {}
PoKroku(d) == IF element /= "" /\ d.teraz /= dok.teraz /\ Rozne(d.teraz, dok.teraz) \subseteq NieWidac(element) THEN "" ELSE element

-----------------------------------------------------------------------------
Czesc == IF element = "" THEN "rysunek" ELSE element

Skoncz(w, nowy) ==
  IF nowy = w.teraz THEN w
  ELSE [teraz |-> nowy, przed |-> Append(w.przed, w.teraz), po |-> <<>>, pamietane |-> Najmniej(w.pamietane + 1, LIMIT_HISTORII), poAgencie |-> w.poAgencie]

PoGescie(w) ==
  CASE dok.gest = "ruch" -> Skoncz(w, [w.teraz EXCEPT ![Czesc] = dok.teraz[Czesc]])
    [] dok.gest = "nazwa" -> Skoncz(w, [w.teraz EXCEPT !.nazwa = dok.teraz.nazwa])
    [] OTHER -> w

Mozna(w, co) == IF co = "cofnij" THEN w.przed /= <<>> /\ w.pamietane > 0 ELSE w.po /= <<>>
Swieci(d, co) == IF co = "cofnij" THEN d.przed /= <<>> ELSE d.po /= <<>>
Pamietane(w) == {w.przed[i] : i \in (Len(w.przed) - w.pamietane + 1)..Len(w.przed)} \cup Zbior(w.po)

Pola(t) == IF rodzaj = "gotowa" /\ t.rysunek = t.wymiary THEN <<t.wymiary>> ELSE <<>>
PolaNaEkranie(d) == Pola(d.teraz)

Szkoda(d, w) ==
  CASE d.teraz /= w.teraz -> "inne na ekranie"
    [] ~(Pamietane(w) \subseteq Zbior(d.przed) \cup Zbior(d.po)) -> "zginelo"
    [] Swieci(d, "cofnij") /= Mozna(w, "cofnij") \/ Swieci(d, "ponow") /= Mozna(w, "ponow") -> "przycisk klamie"
    [] PolaNaEkranie(d) /= Pola(w.teraz) -> "inne pola"
    [] OTHER -> "brak"

Zdrowo == szkoda = "brak"
Zdarza(zdarzenie) == zdarzenie \in ZDARZENIA /\ Zdrowo
Nowy == numer < NAJWIECEJ_ZMIAN /\ numer' = numer + 1

Dokument(d) == dok' = d /\ dymek' = (dymek /\ d.teraz = dok.teraz)
Spokojnie(d, w) == Dokument(d) /\ wzor' = w /\ szkoda' = Szkoda(d, w)
WTrakcie(d) == Dokument(d) /\ UNCHANGED <<wzor, szkoda>>

-----------------------------------------------------------------------------
Zmieniasz ==
  /\ Zdarza(IF element = "" THEN "zmiana rysunku" ELSE "zmiana") /\ dok.gest = "" /\ Nowy
  /\ UNCHANGED <<rodzaj, element>>
  /\ Spokojnie(Zmieniona(dok, Czesc, numer', ""), Skoncz(wzor, [wzor.teraz EXCEPT ![Czesc] = numer']))

ZmieniaszPole ==
  /\ Zdarza("pole") /\ dok.gest = "" /\ PolaNaEkranie(dok) /= <<>> /\ Nowy
  /\ UNCHANGED <<rodzaj, element>>
  /\ Spokojnie(Zmieniona(dok, "wymiary", numer', ""), Skoncz(wzor, Po(wzor.teraz, "wymiary", numer')))

Ciagniesz ==
  /\ Zdarza("gest") /\ dok.gest \in {"", "ruch"} /\ Nowy
  /\ UNCHANGED <<rodzaj, element>>
  /\ WTrakcie(Zmieniona(dok, Czesc, numer', "ruch"))

WracaszNaMiejsce ==
  /\ Zdarza("gest") /\ dok.gest = "ruch" /\ dok.teraz /= wzor.teraz
  /\ UNCHANGED <<rodzaj, element, numer>>
  /\ WTrakcie(Zmieniona(dok, Czesc, wzor.teraz[Czesc], "ruch"))

Puszczasz ==
  /\ Zdrowo /\ dok.gest = "ruch"
  /\ UNCHANGED <<rodzaj, element, numer>>
  /\ Spokojnie(Zakonczona(dok), PoGescie(wzor))

Przerywasz ==
  /\ Zdrowo /\ dok.gest = "ruch"
  /\ UNCHANGED <<rodzaj, element, numer>>
  /\ Spokojnie(Przerwana(dok), wzor)

PiszeszNazwe ==
  /\ Zdarza("nazwa") /\ dok.gest = "" /\ Nowy
  /\ UNCHANGED <<rodzaj, element>>
  /\ WTrakcie(Zmieniona(dok, "nazwa", numer', "nazwa"))

ZatwierdzaszNazwe ==
  /\ Zdrowo /\ dok.gest = "nazwa"
  /\ UNCHANGED <<rodzaj, element, numer>>
  /\ Spokojnie(Zakonczona(dok), PoGescie(wzor))

PorzucaszNazwe ==
  /\ Zdrowo /\ dok.gest = "nazwa"
  /\ UNCHANGED <<rodzaj, element, numer>>
  /\ Spokojnie(Przerwana(dok), wzor)

Otwieraj(k) == element' = k /\ UNCHANGED <<rodzaj, numer>> /\ Spokojnie(Zakonczona(dok), wzor)

OtwieraszElement == Zdarza(IF numer = 0 THEN "element" ELSE "ponowne otwarcie") /\ rodzaj \in {"rama", "strop"} /\ element = "" /\ dok.gest = "" /\ Otwieraj("pierwszy")
OtwieraszDrugi == Zdarza("drugi element") /\ rodzaj \in {"rama", "strop"} /\ element = "" /\ dok.gest = "" /\ Otwieraj("drugi")
AgentOtwieraInny == Zdarza("drugi element") /\ element /= "" /\ dok.gest = "" /\ Otwieraj(IF element = "pierwszy" THEN "drugi" ELSE "pierwszy")
WracaszZElementu == Zdrowo /\ element /= "" /\ dok.gest = "" /\ Otwieraj("")

AgentZmienia ==
  /\ Zdarza("agent") /\ dok.gest = "" /\ Nowy
  /\ UNCHANGED <<rodzaj, element>>
  /\ LET d == Zmieniona(dok, "rysunek", numer', "")
         w == [Skoncz(wzor, [wzor.teraz EXCEPT !.rysunek = numer']) EXCEPT !.poAgencie = d.teraz]
     IN dok' = d /\ wzor' = w /\ szkoda' = Szkoda(d, w) /\ dymek' = TRUE

Klik(co, d) ==
  LET w == PoGescie(wzor)
      cel == IF co = "cofnij" THEN Ostatni(w.przed) ELSE Head(w.po)
      po == IF co = "cofnij"
            THEN [w EXCEPT !.teraz = cel, !.przed = BezOstatniego(@), !.po = <<w.teraz>> \o @, !.pamietane = @ - 1]
            ELSE [w EXCEPT !.teraz = cel, !.po = Tail(@), !.przed = Append(@, w.teraz), !.pamietane = Najmniej(@ + 1, LIMIT_HISTORII)]
      ekran == PoKroku(d)
  IN /\ element' = ekran
     /\ UNCHANGED <<rodzaj, numer>>
     /\ Dokument(d)
     /\ IF ~Mozna(w, co) THEN wzor' = w /\ szkoda' = Szkoda(d, w)
        ELSE IF d.teraz /= cel THEN UNCHANGED wzor /\ szkoda' = (IF d.teraz = w.teraz THEN "nic" ELSE "nie to")
        ELSE IF ekran /= "" /\ Rozne(cel, w.teraz) \subseteq NieWidac(ekran) THEN wzor' = po /\ szkoda' = "nie widac"
        ELSE wzor' = po /\ szkoda' = Szkoda(d, po)

WGescie == dok.gest = "ruch" => "cofanie w gescie" \in ZDARZENIA
Cofasz == Zdrowo /\ dok.gest /= "nazwa" /\ WGescie /\ Swieci(dok, "cofnij") /\ Klik("cofnij", Cofnieta(dok))
Ponawiasz == Zdrowo /\ dok.gest = "" /\ Swieci(dok, "ponow") /\ Klik("ponow", Ponowiona(dok))
AgentCofa == Zdarza("agent") /\ dok.gest = "" /\ Swieci(dok, "cofnij") /\ Klik("cofnij", Cofnieta(dok))
AgentPonawia == Zdarza("agent") /\ dok.gest = "" /\ Swieci(dok, "ponow") /\ Klik("ponow", Ponowiona(dok))

CofaszWDymku ==
  /\ Zdarza("dymek") /\ dymek /\ dok.gest = ""
  /\ IF dok.teraz = wzor.poAgencie THEN Klik("cofnij", Cofnieta(dok))
     ELSE Dokument(Cofnieta(dok)) /\ szkoda' = "nie to" /\ UNCHANGED <<rodzaj, element, numer, wzor>>

WychodziszIWracasz ==
  /\ Zdarza("inny dokument") /\ element /= "" /\ dok.gest = ""
  /\ dymek' = FALSE
  /\ UNCHANGED <<rodzaj, dok, element, numer, wzor, szkoda>>

-----------------------------------------------------------------------------
Init ==
  /\ rodzaj \in RODZAJE
  /\ dok = BezGestu([teraz |-> NOWY, przed |-> <<>>, po |-> <<>>])
  /\ element = ""
  /\ dymek = FALSE
  /\ numer = 0
  /\ wzor = [teraz |-> NOWY, przed |-> <<>>, po |-> <<>>, pamietane |-> 0, poAgencie |-> NOWY]
  /\ szkoda = "brak"

Next ==
  \/ Zmieniasz \/ ZmieniaszPole \/ Ciagniesz \/ WracaszNaMiejsce \/ Puszczasz \/ Przerywasz
  \/ PiszeszNazwe \/ ZatwierdzaszNazwe \/ PorzucaszNazwe
  \/ OtwieraszElement \/ OtwieraszDrugi \/ WracaszZElementu
  \/ AgentZmienia \/ AgentOtwieraInny \/ AgentCofa \/ AgentPonawia
  \/ Cofasz \/ Ponawiasz \/ CofaszWDymku
  \/ WychodziszIWracasz

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
CofnijZabieraOstatniaZmiane == szkoda /= "nie to"
CofnijCosRobi == szkoda \notin {"nic", "przycisk klamie"}
NaEkranieToCoZrobiono == szkoda /= "inne na ekranie"
WidzianyStanWraca == szkoda /= "zginelo"
WidacCoSieCofnelo == szkoda /= "nie widac"
PolaJakPrzedZmiana == szkoda /= "inne pola"
=============================================================================
