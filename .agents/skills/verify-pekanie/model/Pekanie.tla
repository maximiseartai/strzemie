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
  CASE z.stan = "liczy" -> IF z.poprzednia = "otwarto" THEN "niosla" ELSE z.poprzednia
    [] z.stan \in {"bezOceny", "niesie"} -> "niosla"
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
  IN IF ~w.proba THEN [z EXCEPT !.stan = "bezOceny"]
     ELSE IF b \in Niosace THEN [z EXCEPT !.stan = "niesie", !.wynik = b]
     ELSE IF naOczach /\ ~s.bezPytan /\ MozePytac(s) THEN [z EXCEPT !.stan = "pytanie", !.wynik = b]
     ELSE [z EXCEPT !.stan = "czekaNaFilm", !.wynik = b, !.filmOd = IF naOczach THEN "dokladaCiezar" ELSE "poWszystkim"]

NowszyRuch(z, b, w) ==
  IF z.ruch # NIC /\ z.ruch.co = "jest" THEN z.ruch
  ELSE IF w.ruch = "brak" THEN NIC ELSE [co |-> w.ruch, belka |-> b]

OInnej(s, b) == s.zapis.belka # b

PoBadaniu(s, b, w) ==
  IF s.gest \/ OInnej(s, b) THEN s
  ELSE LET z == IF s.zapis.stan \in {"liczy", "bezOceny"} THEN Ocen(s, b, w) ELSE s.zapis
       IN [s EXCEPT !.zapis = ZFilmem([z EXCEPT !.ruch = NowszyRuch(s.zapis, b, w)])]

PoPomiarze(s, b, w) ==
  IF s.zapis.stan # "liczy" \/ (~s.gest /\ s.belka # b) THEN s
  ELSE [s EXCEPT !.zapis.pomiar = IF w.proba /\ b \in Niosace THEN b ELSE NIC]

Odbior(s, z, w) == IF z.kto = "belka" THEN PoBadaniu(s, z.belka, w) ELSE PoPomiarze(s, z.belka, w)

Wynik(p) == [proba |-> p # "nic", ruch |-> CASE p = "ruch" -> "jest" [] p = "przerwany" -> "przerwany" [] OTHER -> "brak"]

ZRuchem(z) == z.ruch = "zawsze" \/ z.belka \notin Niosace

JestWPamieci(s, z) == z.kto = "belka" /\ s.pamiec[z.belka] # "nic" /\ ~(s.pamiec[z.belka] = "proba" /\ ZRuchem(z))

RECURSIVE WezNastepne(_)
WezNastepne(s) ==
  IF s.liczone # NIC \/ s.czekajace = <<>> THEN s
  ELSE LET z == Head(s.czekajace)
           t == [s EXCEPT !.czekajace = Tail(@)]
       IN IF JestWPamieci(t, z) THEN WezNastepne(Odbior(t, z, Wynik(t.pamiec[z.belka]))) ELSE [t EXCEPT !.liczone = z]

BezPytajacego(s, kto) == SelectSeq(s.czekajace, LAMBDA q : q.kto # kto)

Zlec(s, z) == WezNastepne([s EXCEPT !.czekajace = Append(BezPytajacego(s, z.kto), z)])

Zlecenie(kto, b, ruch) == [kto |-> kto, belka |-> b, ruch |-> ruch, etap |-> "proba"]

ZbadajBelke(s) ==
  LET z == Zlecenie("belka", s.zapis.belka, IF s.zapis.poprzednia = "otwarto" THEN "zawsze" ELSE "gdyPeka")
  IN IF JestWPamieci(s, z) THEN Odbior([s EXCEPT !.czekajace = BezPytajacego(s, z.kto)], z, Wynik(s.pamiec[z.belka])) ELSE Zlec(s, z)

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
  /\ Potem(Zlec([InnaBelka(b) EXCEPT !.gest = TRUE, !.zapis = PoZmianie(zapis, b, TRUE)], Zlecenie("nosnosc", b, "gdyPeka")))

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

Zapamietaj(co) == [Teraz EXCEPT !.pamiec[liczone.belka] = co]

PrzychodziProba ==
  /\ liczone # NIC
  /\ liczone.kto = "belka"
  /\ liczone.etap = "proba"
  /\ LET dalej == IF ZRuchem(liczone) THEN [liczone EXCEPT !.etap = "ruch"] ELSE NIC
     IN Potem(WezNastepne(Odbior([Zapamietaj("proba") EXCEPT !.liczone = dalej], liczone, Wynik("proba"))))

PrzychodziRuch ==
  /\ liczone # NIC
  /\ liczone.etap = "ruch"
  /\ Potem(WezNastepne(Odbior([Zapamietaj("ruch") EXCEPT !.liczone = NIC], liczone, Wynik("ruch"))))

RuchPrzerwany ==
  /\ liczone # NIC
  /\ liczone.etap = "ruch"
  /\ Potem(WezNastepne(Odbior([Zapamietaj("przerwany") EXCEPT !.liczone = NIC], liczone, Wynik("przerwany"))))

AwariaObliczen ==
  /\ Awarie
  /\ liczone # NIC
  /\ Potem(WezNastepne(Odbior([Teraz EXCEPT !.liczone = NIC], liczone, [proba |-> liczone.etap = "ruch", ruch |-> "awaria"])))

PrzychodziNosnosc ==
  /\ liczone # NIC
  /\ liczone.kto = "nosnosc"
  /\ Potem(WezNastepne(Odbior([Teraz EXCEPT !.liczone = NIC], liczone, Wynik("proba"))))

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

FilmTejBelkiSieLiczy == IF liczone = NIC THEN FALSE ELSE liczone.etap = "ruch" /\ liczone.belka = belka

FilmuNieMaNaprawde == Widac.stan = "bezFilmu" => ~FilmTejBelkiSieLiczy
====
