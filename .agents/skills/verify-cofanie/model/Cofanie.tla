------------------------------ MODULE Cofanie ------------------------------
EXTENDS Naturals, Integers, Sequences, FiniteSets

CONSTANTS RODZAJE, ZDARZENIA, POPRAWKI, NAJWIECEJ_ZMIAN, LIMIT_HISTORII

VARIABLES rodzaj, dok, el, praca, chwyt, dymek, numer, wzor, szkoda

vars == <<rodzaj, dok, el, praca, chwyt, dymek, numer, wzor, szkoda>>

NIC == [rysunek |-> -1, pierwszy |-> -1, drugi |-> -1, nazwa |-> -1]
NOWY == [rysunek |-> 0, pierwszy |-> 0, drugi |-> 0, nazwa |-> 0]
ZAMKNIETY == [jest |-> FALSE, ktory |-> "pierwszy", start |-> NIC, teraz |-> [v |-> -1, dok |-> NIC], przed |-> <<>>, po |-> <<>>, gest |-> ""]
PUSTA_REKA == [dok |-> <<>>, el |-> <<>>, praca |-> <<>>]
BEZ_PRACY == [odOtwarcia |-> NIC, doPonowienia |-> 0]
Poprawione(co) == co \in POPRAWKI
PoprawionyLimit == Poprawione("limit")

BRAK_SZKODY == [co |-> "brak", kiedy |-> ""]

Zbior(s) == {s[i] : i \in DOMAIN s}
Ostatni(s) == s[Len(s)]
BezOstatniego(s) == SubSeq(s, 1, Len(s) - 1)
Najmniej(a, b) == IF a < b THEN a ELSE b
Najwiecej(a, b) == IF a > b THEN a ELSE b
Koncowka(s) == IF Len(s) > LIMIT_HISTORII THEN SubSeq(s, Len(s) - LIMIT_HISTORII + 1, Len(s)) ELSE s
OstatnieMiejsce(s, x) == LET gdzie == {i \in DOMAIN s : s[i] = x} IN IF gdzie = {} THEN 0 ELSE CHOOSE i \in gdzie : \A j \in gdzie : j <= i
BezPowtorzen(s) == LET F[i \in 0..Len(s)] == IF i = 0 THEN <<>> ELSE IF i > 1 /\ s[i] = s[i - 1] THEN F[i - 1] ELSE Append(F[i - 1], s[i]) IN F[Len(s)]
Dokumenty(s) == [i \in DOMAIN s |-> s[i].dok]

-----------------------------------------------------------------------------
Zmien(s, nowy, klucz) ==
  [s EXCEPT !.teraz = nowy, !.gest = klucz, !.po = <<>>,
            !.przed = IF klucz /= "" /\ klucz = s.gest THEN @ ELSE Koncowka(Append(@, s.teraz))]

Cofnij(s) == IF s.przed = <<>> THEN s ELSE [s EXCEPT !.teraz = Ostatni(s.przed), !.gest = "", !.przed = BezOstatniego(@), !.po = <<s.teraz>> \o @]
Ponow(s) == IF s.po = <<>> THEN s ELSE [s EXCEPT !.teraz = Head(s.po), !.gest = "", !.przed = Append(@, s.teraz), !.po = Tail(@)]
OdwolajGest(s) == IF s.gest /= "" /\ s.przed /= <<>> THEN [s EXCEPT !.teraz = Ostatni(s.przed), !.przed = BezOstatniego(@), !.gest = ""] ELSE s

Przyjmij(d, e, v) ==
  Zmien(d, IF rodzaj = "rama" THEN [e.start EXCEPT ![e.ktory] = v] ELSE [d.teraz EXCEPT ![e.ktory] = v], "belka")

ZmienElement(d, e, v, klucz) ==
  LET po == Przyjmij(d, e, v) IN [dok |-> po, el |-> Zmien(e, [v |-> v, dok |-> po.teraz], klucz)]

PoKrokuElementu(d, e) == [dok |-> Przyjmij(d, e, e.teraz.v), el |-> e]

Otworz(d, ktory) == [jest |-> TRUE, ktory |-> ktory, start |-> d.teraz, teraz |-> [v |-> d.teraz[ktory], dok |-> d.teraz], przed |-> <<>>, po |-> <<>>, gest |-> ""]
PoOtwarciu(d) == IF rodzaj = "rama" THEN [d EXCEPT !.gest = ""] ELSE d

ZakonczPrace(d) ==
  IF d.przed /= <<>> /\ Ostatni(d.przed) = d.teraz THEN [d EXCEPT !.gest = "", !.przed = BezOstatniego(@)] ELSE [d EXCEPT !.gest = ""]

RozdzielKroki(d, e) ==
  LET skutki == Dokumenty(e.przed)
      od == IF skutki = <<>> THEN 0 ELSE OstatnieMiejsce(d.przed, skutki[1])
  IN IF od = 0 /\ skutki /= <<>> /\ PoprawionyLimit THEN [d EXCEPT !.gest = "", !.przed = Koncowka(@ \o BezPowtorzen(skutki))]
     ELSE IF od = 0 THEN [d EXCEPT !.gest = ""] ELSE [d EXCEPT !.gest = "", !.przed = SubSeq(@, 1, od - 1) \o BezPowtorzen(skutki)]

ZmienPodElementem(d, e, p, Zmiana(_)) ==
  IF ~e.jest THEN [dok |-> Zmiana(d), el |-> e, praca |-> p]
  ELSE LET po == Zmiana(ZakonczPrace(RozdzielKroki(d, e)))
           pamieta == p.odOtwarcia \in Zbior(po.przed) \cup {po.teraz}
           wypadlo == PoprawionyLimit /\ ~pamieta /\ p.odOtwarcia \notin Zbior(po.po) /\ po.przed /= <<>>
       IN [dok |-> po, el |-> Otworz(po, e.ktory), praca |-> [odOtwarcia |-> IF wypadlo THEN po.przed[1] ELSE IF pamieta THEN p.odOtwarcia ELSE po.teraz, doPonowienia |-> 0]]

Zamknij(d, e) ==
  IF Poprawione("powrot") THEN [ZakonczPrace(RozdzielKroki(d, e)) EXCEPT !.po = Dokumenty(e.po) \o @] ELSE ZakonczPrace(d)

MoznaPozaElementem(co) ==
  /\ el.jest
  /\ el[co] = <<>>
  /\ IF co = "po" THEN dok.po /= <<>> ELSE \E d \in Zbior(dok.przed) : d /= el.teraz.dok

MoznaPodElementem(co) ==
  /\ MoznaPozaElementem(co)
  /\ IF co = "po" THEN praca.doPonowienia > 0 ELSE el.teraz.dok /= praca.odOtwarcia

Przycisk(co) == MoznaPodElementem(co) \/ (IF el.jest THEN el[co] /= <<>> ELSE dok[co] /= <<>>)

KrokPodElementem(co) ==
  LET cofniete == Dokumenty(el.po)
      od(d) == OstatnieMiejsce(d.przed, el.teraz.dok)
      Przenies(d) == [d EXCEPT !.po = cofniete \o @, !.teraz = IF od(d) > 0 THEN el.teraz.dok ELSE @, !.przed = IF od(d) > 0 THEN SubSeq(@, 1, od(d) - 1) ELSE @]
      Zmiana(d) == IF co = "przed" THEN Cofnij(Przenies(d)) ELSE Ponow(d)
      po == ZmienPodElementem(dok, el, praca, Zmiana)
  IN [po EXCEPT !.praca.doPonowienia = IF co = "przed" THEN praca.doPonowienia + Len(cofniete) + 1 ELSE Najwiecej(praca.doPonowienia - 1, IF Poprawione("ponowienie agenta") THEN 0 ELSE -1)]

KrokNaEkranie(co) ==
  IF MoznaPodElementem(co) THEN KrokPodElementem(co)
  ELSE IF ~el.jest THEN [dok |-> IF co = "przed" THEN Cofnij(dok) ELSE Ponow(dok), el |-> el, praca |-> praca]
  ELSE IF el[co] = <<>> THEN [dok |-> dok, el |-> el, praca |-> praca]
  ELSE LET po == PoKrokuElementu(dok, IF co = "przed" THEN Cofnij(el) ELSE Ponow(el)) IN [dok |-> po.dok, el |-> po.el, praca |-> praca]

KrokAgenta(co) == IF MoznaPozaElementem(co) THEN KrokPodElementem(co) ELSE KrokNaEkranie(co)

-----------------------------------------------------------------------------
Czesc == IF el.jest THEN el.ktory ELSE "rysunek"
TrwaRuch == IF el.jest THEN el.gest /= "" ELSE dok.gest = "ruch"
PiszeNazwe == dok.gest = "nazwa"
AgentCzeka == IF el.jest THEN el.gest /= "" ELSE dok.gest /= ""

Skoncz(w, nowy) ==
  IF nowy = w.teraz THEN w
  ELSE [w EXCEPT !.teraz = nowy, !.po = <<>>, !.doPonowienia = 0, !.przed = Append(@, [dok |-> w.teraz, ile |-> 1]),
                 !.obiecane = Najmniej(@ + 1, LIMIT_HISTORII), !.obcieto = @ \/ w.obiecane = LIMIT_HISTORII]

SkonczRuch(w) ==
  IF TrwaRuch THEN Skoncz(w, [w.teraz EXCEPT ![Czesc] = IF el.jest THEN el.teraz.v ELSE dok.teraz.rysunek])
  ELSE IF PiszeNazwe THEN Skoncz(w, [w.teraz EXCEPT !.nazwa = dok.teraz.nazwa])
  ELSE w

WzorKrok(w, co) ==
  IF co = "przed"
  THEN [w EXCEPT !.teraz = Ostatni(w.przed).dok, !.przed = BezOstatniego(@), !.po = <<[dok |-> w.teraz, ile |-> Ostatni(w.przed).ile]>> \o @,
                 !.granica = Najmniej(@, Len(w.przed) - 1), !.doPonowienia = @ + 1, !.obiecane = Najwiecej(@ - 1, 0)]
  ELSE [w EXCEPT !.teraz = Head(w.po).dok, !.po = Tail(@), !.przed = Append(@, [dok |-> w.teraz, ile |-> Head(w.po).ile]),
                 !.doPonowienia = Najwiecej(@ - 1, 0), !.obiecane = Najmniej(@ + 1, LIMIT_HISTORII)]

Wolno(w, e, co, kto) ==
  IF co = "przed" THEN Len(w.przed) > (IF e.jest /\ kto = "czlowiek" THEN w.granica ELSE 0)
  ELSE Len(w.po) > 0 /\ (e.jest /\ kto = "czlowiek" => w.doPonowienia > 0)

Powtorzone(s) == \E i \in 1..(Len(s) - 1) : s[i] = s[i + 1]
Wartosci(s) == [i \in DOMAIN s |-> s[i].v]
Obiecane(w, co) == co = "po" \/ w.obiecane > 0

PustyKrok(d, e) ==
  \/ d.gest /= "belka" /\ Powtorzone(Append(d.przed, d.teraz) \o d.po)
  \/ Powtorzone(Wartosci(Append(e.przed, e.teraz) \o e.po))

Porzucone(d, e, w) == ~(Zbior(d.po) \cup Zbior(Dokumenty(e.po)) \subseteq {w.teraz} \cup Zbior(Dokumenty(w.przed)) \cup Zbior(Dokumenty(w.po)))

Kiedy(w, jak) ==
  CASE w.nazwano -> "nazwa przy elemencie"
    [] w.bezZamkniecia -> "drugi element"
    [] w.wrocono -> "inny dokument"
    [] w.ponowilAgent -> "ponowienie agenta"
    [] w.naMiejsce -> "tam i z powrotem"
    [] w.obcieto -> "ponad limit"
    [] jak \in {"przerwanie", "dymek"} -> jak
    [] OTHER -> "zwykle"

Osiagalne(d, e) == Zbior(d.przed) \cup Zbior(d.po) \cup {d.teraz} \cup (IF e.jest THEN Zbior(Dokumenty(e.przed)) \cup Zbior(Dokumenty(e.po)) \cup {e.teraz.dok} ELSE {})

SzkodaStanu(n, w) ==
  LET swieci(co) == IF n.el.jest THEN Przycisk(co)' ELSE n.dok[co] /= <<>>
      swiatla == <<swieci("przed"), swieci("po")>>
      wolno == <<Wolno(w, n.el, "przed", "czlowiek"), Wolno(w, n.el, "po", "czlowiek")>>
      powinny == <<wolno[1] /\ Obiecane(w, "przed"), wolno[2]>>
      pamietane == SubSeq(w.przed, Len(w.przed) - w.obiecane + 1, Len(w.przed))
      osiagalne == Osiagalne(n.dok, n.el)
  IN CASE n.dok.teraz /= w.teraz -> "inne na ekranie"
       [] ~(Zbior(Dokumenty(pamietane)) \subseteq osiagalne /\ Zbior(Dokumenty(w.po)) \subseteq osiagalne) -> "zginelo"
       [] PustyKrok(n.dok, n.el) -> "pusty krok"
       [] Porzucone(n.dok, n.el, w) -> "wraca porzucone"
       [] \E i \in 1..2 : powinny[i] /\ ~swiatla[i] -> "zgasl przycisk"
       [] \E i \in 1..2 : swiatla[i] /\ ~wolno[i] -> "swieci na prozno"
       [] OTHER -> "brak"

Szkoda(co, w, jak) == IF co = "brak" THEN BRAK_SZKODY ELSE [co |-> co, kiedy |-> IF co = "inne na ekranie" /\ w.nazwano THEN "nazwa ramy" ELSE Kiedy(w, jak)]

Stan(n) ==
  /\ dok' = n.dok
  /\ el' = n.el
  /\ praca' = n.praca
  /\ dymek' = (dymek /\ n.dok.teraz = dok.teraz)
  /\ UNCHANGED rodzaj

Spokojnie(n, w, jak) == Stan(n) /\ chwyt' = PUSTA_REKA /\ wzor' = w /\ szkoda' = Szkoda(SzkodaStanu(n, w), w, jak)
WTrakcie(n) == Stan(n) /\ UNCHANGED wzor /\ szkoda' = BRAK_SZKODY

PominZapomniane(w, co, cel) ==
  LET od == OstatnieMiejsce(Dokumenty(w.przed), cel) IN IF Obiecane(w, co) \/ od = 0 THEN w ELSE [w EXCEPT !.przed = SubSeq(@, 1, od)]

Klik(co, kto, n, jak) ==
  LET w == PominZapomniane(SkonczRuch(wzor), co, n.dok.teraz)
      krok == IF co = "przed" THEN w.przed ELSE w.po
      cel == IF co = "przed" THEN Ostatni(krok) ELSE Head(krok)
      wolno == Wolno(w, el, co, kto)
      bylo == Przycisk(co) \/ jak = "dymek"
  IN /\ Stan(n)
     /\ UNCHANGED numer
     /\ chwyt' = PUSTA_REKA
     /\ IF n.dok.teraz = dok.teraz
        THEN /\ UNCHANGED wzor
             /\ szkoda' = Szkoda(IF bylo \/ (wolno /\ Obiecane(w, co)) THEN "nic" ELSE "brak", w, jak)
        ELSE IF krok = <<>> \/ n.dok.teraz /= cel.dok
        THEN /\ UNCHANGED wzor
             /\ szkoda' = Szkoda("nie to", w, jak)
        ELSE IF ~wolno
        THEN /\ UNCHANGED wzor
             /\ szkoda' = Szkoda("za daleko", w, jak)
        ELSE LET po == [WzorKrok(w, co) EXCEPT !.ponowilAgent = @ \/ (kto = "agent" /\ co = "po" /\ el.jest /\ w.doPonowienia = 0)]
             IN /\ wzor' = po
                /\ szkoda' = IF cel.ile > 1 /\ co = "przed" THEN [co |-> "kilka naraz", kiedy |-> "powrot z elementu"] ELSE Szkoda(SzkodaStanu(n, po), po, jak)

-----------------------------------------------------------------------------
Zdrowo == szkoda.co = "brak" \/ szkoda.kiedy = "powrot z elementu"
Mozna(zdarzenie) == zdarzenie \in ZDARZENIA /\ Zdrowo
Nowy == numer < NAJWIECEJ_ZMIAN /\ numer' = numer + 1

PoZmianie(v, klucz) ==
  IF el.jest THEN LET po == ZmienElement(dok, el, v, klucz) IN [dok |-> po.dok, el |-> po.el, praca |-> praca]
  ELSE [dok |-> Zmien(dok, [dok.teraz EXCEPT !.rysunek = v], klucz), el |-> el, praca |-> praca]

Zmieniasz ==
  /\ Mozna(IF el.jest THEN "zmiana" ELSE "zmiana rysunku") /\ ~TrwaRuch /\ ~PiszeNazwe /\ Nowy
  /\ Spokojnie(PoZmianie(numer', ""), Skoncz(wzor, [wzor.teraz EXCEPT ![Czesc] = numer']), "")

Ciagniesz ==
  /\ Mozna("gest") /\ ~PiszeNazwe /\ Nowy
  /\ WTrakcie(PoZmianie(numer', "ruch"))
  /\ chwyt' = IF TrwaRuch THEN chwyt ELSE [dok |-> dok, el |-> el, praca |-> praca]

WracaszNaMiejsce ==
  /\ Mozna("tam i z powrotem") /\ TrwaRuch /\ dok.teraz[Czesc] /= wzor.teraz[Czesc]
  /\ UNCHANGED <<numer, chwyt>>
  /\ Stan(PoZmianie(wzor.teraz[Czesc], "ruch"))
  /\ wzor' = [wzor EXCEPT !.naMiejsce = TRUE]
  /\ szkoda' = BRAK_SZKODY

Puszczasz ==
  /\ TrwaRuch /\ Zdrowo
  /\ UNCHANGED numer
  /\ LET w == SkonczRuch(wzor)
         n == IF Poprawione("tam i z powrotem") /\ w = wzor THEN chwyt
              ELSE IF el.jest THEN [dok |-> dok, el |-> [el EXCEPT !.gest = ""], praca |-> praca]
              ELSE [dok |-> [dok EXCEPT !.gest = ""], el |-> el, praca |-> praca]
     IN Spokojnie(n, w, "")

PoprawionyEsc == Poprawione("esc")
PamietaSprzedRuchu == rodzaj = "belka" \/ (el.jest /\ ~(rodzaj = "strop" /\ el.ktory = "drugi"))
SprzedRuchu(s) == [(IF el.jest THEN chwyt.el ELSE chwyt.dok) EXCEPT !.gest = ""]

Porzucasz(Wroc(_)) ==
  /\ TrwaRuch /\ Zdrowo
  /\ UNCHANGED numer
  /\ LET e == Wroc(el)
         n == IF PoprawionyEsc THEN chwyt
              ELSE IF el.jest THEN [dok |-> Przyjmij(dok, e, e.teraz.v), el |-> e, praca |-> praca]
              ELSE [dok |-> Wroc(dok), el |-> el, praca |-> praca]
     IN Spokojnie(n, [wzor EXCEPT !.naMiejsce = FALSE], "przerwanie")

Przerywasz == IF PamietaSprzedRuchu THEN Porzucasz(SprzedRuchu) ELSE Porzucasz(OdwolajGest)
PorzucaszWpis == PamietaSprzedRuchu /\ Porzucasz(Cofnij)

PiszeszNazwe ==
  /\ Mozna("nazwa") /\ wzor.teraz.nazwa = 0 /\ ~TrwaRuch /\ ~PiszeNazwe /\ Nowy
  /\ LET Zmiana(d) == Zmien(d, [d.teraz EXCEPT !.nazwa = numer'], "nazwa")
     IN Stan(IF Poprawione("nazwa") THEN ZmienPodElementem(dok, el, praca, Zmiana) ELSE [dok |-> Zmiana(dok), el |-> el, praca |-> praca])
  /\ wzor' = [wzor EXCEPT !.nazwano = @ \/ el.jest]
  /\ chwyt' = [dok |-> dok, el |-> el, praca |-> praca]
  /\ szkoda' = BRAK_SZKODY

ZatwierdzaszNazwe ==
  /\ PiszeNazwe /\ Zdrowo
  /\ UNCHANGED numer
  /\ Spokojnie([dok |-> [dok EXCEPT !.gest = ""], el |-> el, praca |-> praca], SkonczRuch(wzor), "")

PorzucaszNazwe ==
  /\ PiszeNazwe /\ Zdrowo
  /\ UNCHANGED numer
  /\ LET k == KrokNaEkranie("przed")
         n == IF PoprawionyEsc THEN chwyt ELSE [k EXCEPT !.dok.gest = ""]
     IN IF n.dok.teraz = wzor.teraz THEN Spokojnie(n, wzor, "przerwanie")
        ELSE Stan(n) /\ chwyt' = PUSTA_REKA /\ UNCHANGED wzor /\ szkoda' = Szkoda("nie to", wzor, "przerwanie")

OtwieraszElement ==
  /\ Mozna(IF numer = 0 THEN "element" ELSE "ponowne otwarcie") /\ rodzaj \in {"strop", "rama"} /\ ~el.jest /\ dok.gest = ""
  /\ UNCHANGED numer
  /\ Spokojnie([dok |-> PoOtwarciu(dok), el |-> Otworz(dok, "pierwszy"), praca |-> [odOtwarcia |-> dok.teraz, doPonowienia |-> 0]],
               [wzor EXCEPT !.granica = Len(wzor.przed), !.doPonowienia = 0], "")

Sklejone(w, przed) ==
  LET zostaje(i) == i <= w.granica + 1 \/ w.przed[i].dok \in Zbior(przed)
      F[i \in 0..Len(w.przed)] == IF i = 0 THEN <<>>
        ELSE IF zostaje(i) THEN Append(F[i - 1], w.przed[i])
        ELSE Append(BezOstatniego(F[i - 1]), [Ostatni(F[i - 1]) EXCEPT !.ile = @ + w.przed[i].ile])
  IN F[Len(w.przed)]

PoSklejeniu(w, n) ==
  LET jestDalej(k) == k.dok \in Zbior(n.dok.po)
      przed == Sklejone(w, n.dok.przed)
  IN [w EXCEPT !.przed = przed, !.po = SelectSeq(@, jestDalej), !.granica = 0, !.doPonowienia = 0, !.obiecane = Najwiecej(@ + Len(przed) - Len(w.przed), 0)]

Opuszczono(n, w) ==
  LET co == SzkodaStanu(n, w)
  IN /\ Stan(n)
     /\ UNCHANGED <<numer, chwyt>>
     /\ wzor' = w
     /\ szkoda' = IF co = "brak" /\ Len(w.po) < Len(wzor.po) THEN [co |-> "bez ponowienia", kiedy |-> "powrot z elementu"] ELSE Szkoda(co, w, "")

WracaszZElementu ==
  /\ el.jest /\ ~TrwaRuch /\ ~PiszeNazwe /\ Zdrowo
  /\ LET n == [dok |-> Zamknij(dok, el), el |-> ZAMKNIETY, praca |-> BEZ_PRACY]
         w == PoSklejeniu(wzor, n)
     IN Opuszczono(n, IF SzkodaStanu(n, w) = "brak" THEN [w EXCEPT !.bezZamkniecia = FALSE, !.wrocono = FALSE, !.ponowilAgent = FALSE] ELSE w)

AgentZmienia ==
  /\ Mozna("agent") /\ ~AgentCzeka /\ Nowy
  /\ LET Zmiana(d) == Zmien(d, [d.teraz EXCEPT !.rysunek = numer'], "")
         w == SkonczRuch(wzor)
         n == ZmienPodElementem([dok EXCEPT !.gest = ""], el, praca, Zmiana)
         po == Skoncz(w, [w.teraz EXCEPT !.rysunek = numer'])
     IN /\ dok' = n.dok /\ el' = n.el /\ praca' = n.praca
        /\ dymek' = ("dymek" \in ZDARZENIA)
        /\ UNCHANGED <<rodzaj, chwyt>>
        /\ wzor' = po
        /\ szkoda' = Szkoda(SzkodaStanu(n, po), po, "")

AgentOtwieraInny ==
  /\ Mozna("drugi element") /\ el.jest /\ el.ktory = "pierwszy" /\ ~AgentCzeka /\ ~PiszeNazwe
  /\ LET d == IF Poprawione("drugi element") THEN Zamknij(dok, el) ELSE dok
         n == [dok |-> PoOtwarciu(d), el |-> Otworz(d, "drugi"), praca |-> [odOtwarcia |-> d.teraz, doPonowienia |-> 0]]
         w == PoSklejeniu(wzor, n)
     IN Opuszczono(n, [w EXCEPT !.granica = Len(w.przed), !.bezZamkniecia = TRUE])

AgentCofa == Mozna("agent") /\ ~AgentCzeka /\ (MoznaPozaElementem("przed") \/ Przycisk("przed")) /\ Klik("przed", "agent", KrokAgenta("przed"), "")
AgentPonawia == Mozna("agent") /\ ~AgentCzeka /\ (MoznaPozaElementem("po") \/ Przycisk("po")) /\ Klik("po", "agent", KrokAgenta("po"), "")

Cofasz == Zdrowo /\ ~PiszeNazwe /\ (TrwaRuch => Mozna("cofanie w gescie")) /\ Przycisk("przed") /\ Klik("przed", "czlowiek", KrokNaEkranie("przed"), "")
Ponawiasz == Zdrowo /\ ~PiszeNazwe /\ ~TrwaRuch /\ Przycisk("po") /\ Klik("po", "czlowiek", KrokNaEkranie("po"), "")
CofaszWDymku == Mozna("dymek") /\ dymek /\ ~TrwaRuch /\ ~PiszeNazwe /\ Klik("przed", "agent", IF Poprawione("dymek") THEN KrokAgenta("przed") ELSE KrokNaEkranie("przed"), "dymek")

WychodziszIWracasz ==
  /\ Mozna("inny dokument") /\ el.jest /\ ~wzor.wrocono /\ ~TrwaRuch /\ ~PiszeNazwe
  /\ UNCHANGED <<rodzaj, dok, el, chwyt, numer>>
  /\ praca' = IF Poprawione("inny dokument") THEN praca ELSE [odOtwarcia |-> IF rodzaj = "rama" THEN dok.teraz ELSE NIC, doPonowienia |-> 0]
  /\ dymek' = FALSE
  /\ LET w == [wzor EXCEPT !.wrocono = TRUE]
     IN wzor' = w /\ szkoda' = Szkoda(SzkodaStanu([dok |-> dok, el |-> el], w), w, "")

-----------------------------------------------------------------------------
Init ==
  /\ rodzaj \in RODZAJE
  /\ dok = [teraz |-> NOWY, przed |-> <<>>, po |-> <<>>, gest |-> ""]
  /\ el = ZAMKNIETY
  /\ praca = BEZ_PRACY
  /\ chwyt = PUSTA_REKA
  /\ dymek = FALSE
  /\ numer = 0
  /\ wzor = [teraz |-> NOWY, przed |-> <<>>, po |-> <<>>, granica |-> 0, doPonowienia |-> 0, obiecane |-> 0, nazwano |-> FALSE, bezZamkniecia |-> FALSE, wrocono |-> FALSE, ponowilAgent |-> FALSE, naMiejsce |-> FALSE, obcieto |-> FALSE]
  /\ szkoda = BRAK_SZKODY

Next ==
  \/ Zmieniasz \/ Ciagniesz \/ WracaszNaMiejsce \/ Puszczasz \/ Przerywasz \/ PorzucaszWpis
  \/ PiszeszNazwe \/ ZatwierdzaszNazwe \/ PorzucaszNazwe
  \/ OtwieraszElement \/ WracaszZElementu
  \/ AgentZmienia \/ AgentOtwieraInny \/ AgentCofa \/ AgentPonawia
  \/ Cofasz \/ Ponawiasz \/ CofaszWDymku
  \/ WychodziszIWracasz

Spec == Init /\ [][Next]_vars
-----------------------------------------------------------------------------
Zwykla(co) == szkoda.co \in co /\ szkoda.kiedy = "zwykle"

CofnijZabieraOstatniaZmiane == ~Zwykla({"nie to", "za daleko"})
CofnijCosRobi == ~Zwykla({"nic", "pusty krok", "zgasl przycisk", "swieci na prozno"})
NaEkranieToCoZrobiono == ~Zwykla({"inne na ekranie"})
WidzianyStanWraca == ~Zwykla({"zginelo", "wraca porzucone"})

NazwaCofaSiePrzyElemencie == szkoda.kiedy /= "nazwa przy elemencie"
NazwaRamyZostaje == szkoda.kiedy /= "nazwa ramy"
PrzerwanyGestZostawiaPonow == szkoda.kiedy /= "przerwanie"
RuchTamIZPowrotemToNieKrok == szkoda.kiedy /= "tam i z powrotem"
DymekAgentaCofa == szkoda.kiedy /= "dymek"
DrugiElementMaSwojKrok == szkoda.kiedy /= "drugi element"
InnyDokumentNieZmieniaCofania == szkoda.kiedy /= "inny dokument"
PonowieniePoAgencie == szkoda.kiedy /= "ponowienie agenta"
DlugaPracaWElemencieSieDzieli == szkoda.kiedy /= "ponad limit"
PowrotNieSklejaZmian == szkoda.co /= "kilka naraz"
PowrotZostawiaPonow == szkoda.co /= "bez ponowienia"
=============================================================================
