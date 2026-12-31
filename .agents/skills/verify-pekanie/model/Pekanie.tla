---- MODULE Pekanie ----
EXTENDS Naturals, Sequences

CONSTANTS Belki, Niosace, Pierwsze, Miejsca, Gesty, Awarie, NajwyzejZmian, NIC

VARIABLES belka, gest, gdzie, bezPytan, zapis, liczone, czekajace, pamiec, zmiany

vars == <<belka, gest, gdzie, bezPytan, zapis, liczone, czekajace, pamiec, zmiany>>

Teraz == [belka |-> belka, gest |-> gest, gdzie |-> gdzie, bezPytan |-> bezPytan, zapis |-> zapis, liczone |-> liczone, czekajace |-> czekajace, pamiec |-> pamiec, zmiany |-> zmiany]

Potem(s) ==
  /\ belka' = s.belka
  /\ gest' = s.gest
  /\ gdzie' = s.gdzie
  /\ bezPytan' = s.bezPytan
  /\ zapis' = s.zapis
  /\ liczone' = s.liczone
  /\ czekajace' = s.czekajace
  /\ pamiec' = s.pamiec
  /\ zmiany' = s.zmiany

NowoOtwarta(b) == [belka |-> b, poprzednia |-> "otwarto", ruch |-> NIC, stan |-> "liczy", pomiar |-> NIC, wynik |-> NIC, wybor |-> NIC, filmOd |-> NIC, film |-> NIC]

JakaByla(z) ==
  CASE z.stan \in {"liczy", "nieudana"} -> IF z.poprzednia = "otwarto" THEN "niosla" ELSE z.poprzednia
    [] z.stan = "niesie" -> "niosla"
    [] OTHER -> "pekala"

PomiarNiesie(z) == IF z.stan = "niesie" THEN z.belka ELSE z.pomiar

PoZmianie(z, b, wGescie) ==
  LET pomiar == PomiarNiesie(z)
  IN [NowoOtwarta(b) EXCEPT !.poprzednia = JakaByla(z), !.pomiar = IF wGescie \/ pomiar = b THEN pomiar ELSE NIC]

ZFilmem(z) ==
  IF z.stan \notin {"czekaNaFilm", "bezFilmu"} THEN z
  ELSE IF z.ruch = NIC THEN [z EXCEPT !.stan = "czekaNaFilm"]
  ELSE IF z.ruch.co = "jest" THEN [z EXCEPT !.stan = "film", !.film = [belka |-> z.ruch.belka, koniec |-> z.filmOd = "poWszystkim"], !.filmOd = NIC]
  ELSE [z EXCEPT !.stan = "bezFilmu"]

MozePytac(s) == s.gdzie = "belka"

Ocen(s, b, w) ==
  LET z == [s.zapis EXCEPT !.pomiar = NIC]
      naOczach == z.poprzednia = "niosla"
  IN IF ~w.proba THEN [z EXCEPT !.stan = "nieudana"]
     ELSE IF b \in Niosace THEN [z EXCEPT !.stan = "niesie", !.wynik = b]
     ELSE IF naOczach /\ ~s.bezPytan /\ MozePytac(s) THEN [z EXCEPT !.stan = "pytanie", !.wynik = b]
     ELSE [z EXCEPT !.stan = "czekaNaFilm", !.wynik = b, !.filmOd = IF naOczach THEN "dokladaCiezar" ELSE "poWszystkim"]

NowszyRuch(z, b, w) ==
  IF z.ruch # NIC /\ z.ruch.co = "jest" THEN z.ruch
  ELSE IF w.ruch = "brak" THEN NIC ELSE [co |-> w.ruch, belka |-> b]

OInnej(s, b) == s.zapis.belka # b

PoBadaniu(s, b, w) ==
  IF s.gest \/ OInnej(s, b) THEN s
  ELSE LET z == IF s.zapis.stan \in {"liczy", "nieudana"} THEN Ocen(s, b, w) ELSE s.zapis
       IN [s EXCEPT !.zapis = ZFilmem([z EXCEPT !.ruch = NowszyRuch(s.zapis, b, w)])]

PoPomiarze(s, b, w) ==
  IF s.zapis.stan # "liczy" \/ (~s.gest /\ s.belka # b) THEN s
  ELSE [s EXCEPT !.zapis.pomiar = IF w.proba /\ b \in Niosace THEN b ELSE NIC]

Odbior(s, z, w) == IF z.kto = "belka" THEN PoBadaniu(s, z.belka, w) ELSE PoPomiarze(s, z.belka, w)

Wynik(p) == [proba |-> p # "nic", ruch |-> CASE p = "ruch" -> "jest" [] p = "przerwany" -> "przerwany" [] OTHER -> "brak"]

ZRuchem(z) == z.ruch = "zawsze" \/ z.belka \notin Niosace

JestWPamieci(s, z) == s.pamiec[z.belka] # "nic" /\ ~(s.pamiec[z.belka] = "proba" /\ ZRuchem(z))

BezPytajacego(s, kto) == SelectSeq(s.czekajace, LAMBDA q : q.kto # kto)

Czeka(s, kto) == \E i \in 1..Len(s.czekajace) : s.czekajace[i].kto = kto

CzekaNaTo(s) == s.liczone.odbiera /\ ~Czeka(s, s.liczone.kto)

UstapNowszym(s) == IF s.liczone = NIC THEN s ELSE IF CzekaNaTo(s) THEN s ELSE [s EXCEPT !.liczone.przerywane = TRUE]

Zacznij(z, ponowione, powiedziane) ==
  [kto |-> z.kto, belka |-> z.belka, ruch |-> z.ruch, etap |-> "proba", przerywane |-> FALSE, ponowione |-> ponowione, odbiera |-> TRUE, powiedziane |-> powiedziane]

WezNastepne(s) == IF s.liczone # NIC \/ s.czekajace = <<>> THEN s ELSE [s EXCEPT !.liczone = Zacznij(Head(s.czekajace), FALSE, FALSE), !.czekajace = Tail(@)]

ToSamo(a, b) == a.kto = b.kto /\ a.belka = b.belka /\ a.ruch = b.ruch

NaSwoimMiejscu(s, z) == IF Czeka(s, z.kto) THEN [i \in 1..Len(s.czekajace) |-> IF s.czekajace[i].kto = z.kto THEN z ELSE s.czekajace[i]] ELSE Append(s.czekajace, z)

LiczySieToSamo(s, z) == IF s.liczone = NIC THEN FALSE ELSE ~s.liczone.przerywane /\ ToSamo(s.liczone, z)

Zapytaj(s, z) ==
  IF LiczySieToSamo(s, z)
  THEN LET dotad == s.liczone.etap = "ruch"
           t == [s EXCEPT !.czekajace = BezPytajacego(s, z.kto), !.liczone.odbiera = TRUE, !.liczone.powiedziane = dotad]
       IN IF dotad THEN Odbior(t, z, Wynik("proba")) ELSE t
  ELSE WezNastepne(UstapNowszym([s EXCEPT !.czekajace = NaSwoimMiejscu(s, z)]))

Odwolaj(s, kto) ==
  LET t == [s EXCEPT !.czekajace = BezPytajacego(s, kto)]
  IN UstapNowszym(IF t.liczone = NIC THEN t ELSE IF t.liczone.kto = kto THEN [t EXCEPT !.liczone.odbiera = FALSE, !.liczone.powiedziane = FALSE] ELSE t)

Zlecenie(kto, b, ruch) == [kto |-> kto, belka |-> b, ruch |-> ruch]

ZbadajBelke(s) ==
  LET z == Zlecenie("belka", s.zapis.belka, IF s.zapis.poprzednia = "otwarto" THEN "zawsze" ELSE "gdyPeka")
  IN IF JestWPamieci(s, z) THEN Odbior(Odwolaj(s, z.kto), z, Wynik(s.pamiec[z.belka])) ELSE Zapytaj(s, z)

NaPoczatku(b) == [belka |-> b, gest |-> FALSE, gdzie |-> "belka", bezPytan |-> FALSE, zapis |-> NowoOtwarta(b), liczone |-> NIC, czekajace |-> <<>>, pamiec |-> [q \in Belki |-> "nic"], zmiany |-> 0]

Init ==
  \E b \in Pierwsze :
    LET s == ZbadajBelke(NaPoczatku(b))
    IN /\ belka = s.belka
       /\ gest = s.gest
       /\ gdzie = s.gdzie
       /\ bezPytan = s.bezPytan
       /\ zapis = s.zapis
       /\ liczone = s.liczone
       /\ czekajace = s.czekajace
       /\ pamiec = s.pamiec
       /\ zmiany = s.zmiany

InnaBelka(b) == [Teraz EXCEPT !.belka = b, !.gest = FALSE, !.zmiany = IF NajwyzejZmian = NIC THEN 0 ELSE @ + 1]

MoznaZmienic(b) == b # belka /\ IF NajwyzejZmian = NIC THEN TRUE ELSE zmiany < NajwyzejZmian

Zmien(b) ==
  /\ MoznaZmienic(b)
  /\ Potem(ZbadajBelke([InnaBelka(b) EXCEPT !.zapis = PoZmianie(zapis, b, FALSE)]))

Znana(b) ==
  \/ pamiec[b] # "nic"
  \/ IF liczone = NIC THEN FALSE ELSE liczone.belka = b
  \/ \E i \in 1..Len(czekajace) : czekajace[i].belka = b

PoOtwarciu(b) == ZbadajBelke([InnaBelka(b) EXCEPT !.zapis = NowoOtwarta(b)])

Otworz(b) ==
  /\ MoznaZmienic(b)
  /\ ~Znana(b)
  /\ Potem(PoOtwarciu(b))

WrocDoTamtej(b) ==
  /\ MoznaZmienic(b)
  /\ Znana(b)
  /\ Potem(PoOtwarciu(b))

Ciagnij(b) ==
  /\ Gesty
  /\ MoznaZmienic(b)
  /\ Potem(Zapytaj([InnaBelka(b) EXCEPT !.gest = TRUE, !.zapis = PoZmianie(zapis, b, TRUE)], Zlecenie("nosnosc", b, "gdyPeka")))

Pusc ==
  /\ gest
  /\ Potem(ZbadajBelke([Teraz EXCEPT !.gest = FALSE, !.zapis = PoZmianie(zapis, belka, FALSE)]))

PoPytaniu(s, wybor, filmOd) == [s EXCEPT !.zapis = ZFilmem([@ EXCEPT !.stan = "czekaNaFilm", !.wybor = wybor, !.filmOd = filmOd])]

CoWiadomo == IF zapis.belka = belka THEN zapis ELSE NowoOtwarta(belka)

Wskaz ==
  /\ CoWiadomo.stan = "pytanie"
  /\ Potem(PoPytaniu([Teraz EXCEPT !.bezPytan = FALSE], belka, "tuzPrzedPeknieciem"))

PokazOdRazu ==
  /\ CoWiadomo.stan = "pytanie"
  /\ Potem(PoPytaniu([Teraz EXCEPT !.bezPytan = TRUE], NIC, "tuzPrzedPeknieciem"))

Zgadnij ==
  /\ CoWiadomo.stan = "film"
  /\ zapis.film.koniec
  /\ zapis.wybor = NIC
  /\ gdzie # "inny"
  /\ Potem([Teraz EXCEPT !.bezPytan = FALSE, !.gdzie = "belka", !.zapis.stan = "pytanie", !.zapis.film = NIC])

FilmDobiegaKonca ==
  /\ CoWiadomo.stan = "film"
  /\ ~zapis.film.koniec
  /\ gdzie # "inny"
  /\ Potem([Teraz EXCEPT !.zapis.film.koniec = TRUE])

OgladaOdNowa ==
  /\ CoWiadomo.stan = "film"
  /\ gdzie = "inny" \/ zapis.film.koniec
  /\ Potem([Teraz EXCEPT !.zapis.film.koniec = FALSE, !.gdzie = IF @ = "inny" THEN "belka" ELSE @])

Przejdz(m) ==
  /\ m # gdzie
  /\ ~gest
  /\ LET s == [Teraz EXCEPT !.gdzie = m]
     IN Potem(IF zapis.stan = "pytanie" /\ ~MozePytac(s) THEN PoPytaniu(s, NIC, "poWszystkim") ELSE s)

Porzuc(s) == WezNastepne([s EXCEPT !.liczone = NIC])

CzekaTez(s) == \E i \in 1..Len(s.czekajace) : ToSamo(s.czekajace[i], s.liczone)

Zakoncz(s, co) ==
  LET z == s.liczone
      odbiera == z.odbiera \/ CzekaTez(s)
      t == [s EXCEPT !.liczone = NIC, !.czekajace = SelectSeq(@, LAMBDA q : ~ToSamo(q, z)), !.pamiec[z.belka] = IF odbiera /\ z.kto = "belka" THEN co ELSE @]
  IN WezNastepne(IF odbiera THEN Odbior(t, z, Wynik(co)) ELSE t)

PrzychodziProba ==
  /\ liczone # NIC
  /\ liczone.kto = "belka"
  /\ liczone.etap = "proba"
  /\ LET dalej == [Teraz EXCEPT !.liczone.etap = "ruch", !.liczone.powiedziane = @ \/ liczone.odbiera]
     IN Potem(IF ~ZRuchem(liczone) THEN Zakoncz(Teraz, "proba")
              ELSE IF liczone.odbiera /\ ~liczone.powiedziane THEN Odbior(dalej, liczone, Wynik("proba")) ELSE dalej)

PrzychodziRuch ==
  /\ liczone # NIC
  /\ liczone.etap = "ruch"
  /\ Potem(Zakoncz(Teraz, "ruch"))

RuchPrzerwany ==
  /\ liczone # NIC
  /\ liczone.etap = "ruch"
  /\ Potem(Zakoncz(Teraz, "przerwany"))

WatekUstepuje ==
  /\ liczone # NIC
  /\ liczone.etap = "ruch"
  /\ liczone.przerywane
  /\ Potem(Porzuc(Teraz))

AwariaObliczen ==
  /\ Awarie
  /\ liczone # NIC
  /\ Potem(IF ~CzekaNaTo(Teraz) THEN Porzuc(Teraz)
           ELSE IF liczone.ponowione THEN WezNastepne(Odbior([Teraz EXCEPT !.liczone = NIC], liczone, [proba |-> liczone.powiedziane, ruch |-> "awaria"]))
           ELSE [Teraz EXCEPT !.liczone = Zacznij(liczone, TRUE, liczone.powiedziane)])

PrzychodziNosnosc ==
  /\ liczone # NIC
  /\ liczone.kto = "nosnosc"
  /\ Potem(LET t == [Teraz EXCEPT !.liczone = NIC, !.czekajace = SelectSeq(@, LAMBDA q : ~ToSamo(q, liczone))] IN WezNastepne(Odbior(t, liczone, Wynik("proba"))))

Next ==
  \/ \E b \in Belki : Zmien(b)
  \/ \E b \in Belki : Otworz(b)
  \/ \E b \in Belki : WrocDoTamtej(b)
  \/ \E b \in Belki : Ciagnij(b)
  \/ Pusc
  \/ Wskaz
  \/ PokazOdRazu
  \/ Zgadnij
  \/ FilmDobiegaKonca
  \/ OgladaOdNowa
  \/ \E m \in Miejsca : Przejdz(m)
  \/ PrzychodziProba
  \/ PrzychodziRuch
  \/ RuchPrzerwany
  \/ WatekUstepuje
  \/ AwariaObliczen
  \/ PrzychodziNosnosc

Spec == Init /\ [][Next]_vars

Widac == CoWiadomo

Policzone == liczone = NIC /\ czekajace = <<>> /\ ~gest

MowiZePeka == Widac.stan \in {"pytanie", "czekaNaFilm", "film", "bezFilmu"}

MowiZeNiesie == Widac.stan = "niesie" \/ (Widac.stan = "liczy" /\ Widac.pomiar # NIC)

NiePeknieTylkoNiosaca == Policzone /\ MowiZeNiesie => belka \in Niosace

NieZapewniaZaWczesnie == ~gest /\ MowiZeNiesie => belka \in Niosace

PekaTylkoPekajaca == MowiZePeka => belka \notin Niosace

PytaTylkoOPekajaca == Widac.stan = "pytanie" => belka \notin Niosace

NowaBelkaCala == MowiZePeka => Widac.wynik = belka

FilmTejBelki == Widac.film # NIC => Widac.film.belka = belka

WyborTejBelki == Widac.wybor # NIC => Widac.wybor = belka

PytanieBezPodpowiedzi == Widac.stan = "pytanie" => Widac.film = NIC

PytanieGdyWidacBelke == Widac.stan = "pytanie" => gdzie = "belka"

WRuchuCala == gest => ~MowiZePeka

PekajacaMaZdanie == Policzone /\ zapis.wynik = belka /\ belka \notin Niosace => Widac.stan \in {"pytanie", "film", "bezFilmu"}

WynikTejBelki == Policzone => Widac.stan # "liczy" /\ Widac.wynik \in {belka, NIC}

FilmZarazPrzyjdzie == IF liczone = NIC THEN FALSE ELSE liczone.etap = "ruch" /\ liczone.belka = belka /\ CzekaNaTo(Teraz) /\ ~liczone.przerywane

FilmuNieMaNaprawde == Widac.stan = "bezFilmu" => ~FilmZarazPrzyjdzie
NieudanaProbaMaZdanie == CoWiadomo.ruch # NIC /\ CoWiadomo.wynik = NIC => IF CoWiadomo.ruch.co = "awaria" THEN Widac.stan = "nieudana" ELSE TRUE
====
