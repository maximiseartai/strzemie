---- MODULE Pekanie ----
EXTENDS Naturals, Sequences

CONSTANTS Belki, Niosace, Pierwsze, Miejsca, Gesty, Awarie, NajwyzejZmian, Naprawy, NIC

VARIABLES belka, gest, gdzie, bezPytan, niosla, czekaNaRuch, pokaz, wybor, pytanie, pekniecie, mnoznik, liczone, czekajace, pamiec, zmiany

vars == <<belka, gest, gdzie, bezPytan, niosla, czekaNaRuch, pokaz, wybor, pytanie, pekniecie, mnoznik, liczone, czekajace, pamiec, zmiany>>

Teraz == [belka |-> belka, gest |-> gest, gdzie |-> gdzie, bezPytan |-> bezPytan, niosla |-> niosla, czekaNaRuch |-> czekaNaRuch, pokaz |-> pokaz,
          wybor |-> wybor, pytanie |-> pytanie, pekniecie |-> pekniecie, mnoznik |-> mnoznik, liczone |-> liczone, czekajace |-> czekajace, pamiec |-> pamiec, zmiany |-> zmiany]

Potem(s) ==
  /\ belka' = s.belka
  /\ gest' = s.gest
  /\ gdzie' = s.gdzie
  /\ bezPytan' = s.bezPytan
  /\ niosla' = s.niosla
  /\ czekaNaRuch' = s.czekaNaRuch
  /\ pokaz' = s.pokaz
  /\ wybor' = s.wybor
  /\ pytanie' = s.pytanie
  /\ pekniecie' = s.pekniecie
  /\ mnoznik' = s.mnoznik
  /\ liczone' = s.liczone
  /\ czekajace' = s.czekajace
  /\ pamiec' = s.pamiec
  /\ zmiany' = s.zmiany

Naprawione(co) == co \in Naprawy

MozePytac(s) == s.gdzie = "belka"

PrzywrocCala(s) == [s EXCEPT !.czekaNaRuch = "nie", !.pokaz = NIC, !.wybor = IF s.pokaz = NIC THEN @ ELSE NIC, !.pekniecie = NIC, !.pytanie = FALSE]

Zapytaj(s) == [s EXCEPT !.pytanie = TRUE, !.pekniecie = NIC]

PrzyjmijRuch(s, b, w) ==
  IF s.czekaNaRuch = "nie" \/ ~w.proba \/ w.ruch = "brak" \/ s.belka # b THEN s
  ELSE IF w.ruch = "przerwany" THEN [(IF Naprawione("kawalkiPo5s") THEN PrzywrocCala(s) ELSE s) EXCEPT !.czekaNaRuch = "nie", !.pekniecie = [belka |-> b, zFilmem |-> FALSE]]
  ELSE [s EXCEPT !.czekaNaRuch = "nie", !.pokaz = [belka |-> b, koniec |-> s.czekaNaRuch = "lezy"], !.pekniecie = [belka |-> b, zFilmem |-> TRUE]]

Pominieta(s, z) == s.belka # z.belka \/ s.gest

Rozstrzygnij(s, z, w) ==
  LET wynik == IF w.proba THEN z.belka ELSE NIC
      niesie == wynik = NIC \/ wynik \in Niosace
      t == [s EXCEPT !.mnoznik = wynik, !.niosla = IF niesie THEN "tak" ELSE "nie"]
  IN IF niesie THEN PrzywrocCala(t)
     ELSE PrzyjmijRuch(IF z.przedtem /\ ~s.bezPytan /\ MozePytac(s) THEN Zapytaj(t) ELSE [t EXCEPT !.czekaNaRuch = IF z.przedtem THEN "film" ELSE "lezy"], z.belka, w)

OdbiorUstal(s, z, w) == IF Pominieta(s, z) THEN s ELSE IF z.pierwsza THEN Rozstrzygnij(s, z, w) ELSE PrzyjmijRuch(s, z.belka, w)

OdbiorNosnosci(s, z, w) == IF s.gest THEN [s EXCEPT !.mnoznik = IF w.proba THEN z.belka ELSE NIC] ELSE s

Odbior(s, z, w) ==
  CASE z.odbior = "ustal" -> OdbiorUstal(s, z, w)
    [] z.odbior = "pokazPekniecie" -> PrzyjmijRuch(s, z.belka, w)
    [] z.odbior = "nosnosc" -> OdbiorNosnosci(s, z, w)
    [] z.odbior = "nikt" -> s

Wynik(p) == [proba |-> p # "awaria", ruch |-> CASE p = "ruch" -> "jest" [] p = "przerwany" -> "przerwany" [] OTHER -> "brak"]

ZRuchem(z) == z.ruch = "zawsze" \/ z.belka \notin Niosace

JestWPamieci(s, z) == z.odbior # "nosnosc" /\ s.pamiec[z.belka] # "nic" /\ ~(s.pamiec[z.belka] = "proba" /\ ZRuchem(z))

RECURSIVE WezNastepne(_)
WezNastepne(s) ==
  IF s.liczone # NIC \/ s.czekajace = <<>> THEN s
  ELSE LET z == Head(s.czekajace)
           t == [s EXCEPT !.czekajace = Tail(@)]
       IN IF JestWPamieci(t, z) THEN WezNastepne(Odbior(t, z, Wynik(t.pamiec[z.belka]))) ELSE [t EXCEPT !.liczone = z]

BezPytajacego(s, kto) == SelectSeq(s.czekajace, LAMBDA q : q.kto # kto)

Zlec(s, z) == WezNastepne([s EXCEPT !.czekajace = Append(BezPytajacego(s, z.kto), z)])

Zbadaj(s, z) ==
  IF JestWPamieci(s, z) THEN Odbior([s EXCEPT !.czekajace = BezPytajacego(s, z.kto)], z, Wynik(s.pamiec[z.belka])) ELSE Zlec(s, z)

Zlecenie(kto, b, ruch, odbior, przedtem) == [kto |-> kto, belka |-> b, ruch |-> ruch, odbior |-> odbior, przedtem |-> przedtem, pierwsza |-> odbior = "ustal", etap |-> "proba"]

BezStaregoOdbioru(s) ==
  IF ~Naprawione("staryOdbior") \/ s.liczone = NIC THEN s
  ELSE IF s.liczone.kto = "nosnosc" THEN s ELSE [s EXCEPT !.liczone.odbior = "nikt"]

Ustal(s, nowaBelka) ==
  Zbadaj([BezStaregoOdbioru(s) EXCEPT !.niosla = IF nowaBelka THEN "nikt" ELSE @, !.mnoznik = IF Naprawione("wynikPoZmianie") THEN NIC ELSE @],
         Zlecenie("belka", s.belka, IF nowaBelka THEN "zawsze" ELSE "gdyPeka", "ustal", ~nowaBelka /\ s.niosla # "nie"))

PokazPekniecie(s, od) == Zbadaj([s EXCEPT !.czekaNaRuch = od], Zlecenie("belka", s.belka, "gdyPeka", "pokazPekniecie", FALSE))

KoniecPoprzedniej(s) == IF (s.pokaz # NIC /\ ~s.pokaz.koniec) \/ s.pytanie THEN PrzywrocCala(s) ELSE s

Pusto(b) == [belka |-> b, gest |-> FALSE, gdzie |-> "belka", bezPytan |-> FALSE, niosla |-> "nikt", czekaNaRuch |-> "nie", pokaz |-> NIC,
          wybor |-> NIC, pytanie |-> FALSE, pekniecie |-> NIC, mnoznik |-> NIC, liczone |-> NIC, czekajace |-> <<>>, pamiec |-> [q \in Belki |-> "nic"], zmiany |-> 0]

Init ==
  \E b \in Pierwsze :
    LET s == Ustal(Pusto(b), TRUE)
    IN /\ belka = s.belka
       /\ gest = s.gest
       /\ gdzie = s.gdzie
       /\ bezPytan = s.bezPytan
       /\ niosla = s.niosla
       /\ czekaNaRuch = s.czekaNaRuch
       /\ pokaz = s.pokaz
       /\ wybor = s.wybor
       /\ pytanie = s.pytanie
       /\ pekniecie = s.pekniecie
       /\ mnoznik = s.mnoznik
       /\ liczone = s.liczone
       /\ czekajace = s.czekajace
       /\ pamiec = s.pamiec
       /\ zmiany = s.zmiany

InnaBelka(b) == [Teraz EXCEPT !.belka = b, !.wybor = IF Naprawione("wyborPoZmianie") THEN NIC ELSE @, !.zmiany = IF NajwyzejZmian = NIC THEN 0 ELSE @ + 1]

MoznaZmienic(b) == b # belka /\ IF NajwyzejZmian = NIC THEN TRUE ELSE zmiany < NajwyzejZmian

Zmien(b) ==
  /\ MoznaZmienic(b)
  /\ Potem(Ustal(KoniecPoprzedniej([InnaBelka(b) EXCEPT !.gest = FALSE]), FALSE))

Znana(b) ==
  \/ pamiec[b] # "nic"
  \/ IF liczone = NIC THEN FALSE ELSE liczone.belka = b
  \/ \E i \in 1..Len(czekajace) : czekajace[i].belka = b

PoOtwarciu(b) ==
  LET s == [InnaBelka(b) EXCEPT !.gest = FALSE]
  IN Ustal(IF Naprawione("otwarcie") THEN PrzywrocCala(s) ELSE KoniecPoprzedniej(s), TRUE)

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
  /\ Potem(Zlec(PrzywrocCala([InnaBelka(b) EXCEPT !.gest = TRUE]), Zlecenie("nosnosc", b, "gdyPeka", "nosnosc", FALSE)))

Pusc ==
  /\ gest
  /\ Potem(Ustal(KoniecPoprzedniej([Teraz EXCEPT !.gest = FALSE]), FALSE))

Wskaz ==
  /\ pytanie
  /\ Potem(PokazPekniecie([Teraz EXCEPT !.bezPytan = FALSE, !.pytanie = FALSE, !.wybor = belka], "film"))

PokazOdRazu ==
  /\ pytanie
  /\ Potem(PokazPekniecie([Teraz EXCEPT !.bezPytan = TRUE, !.pytanie = FALSE, !.wybor = NIC], "film"))

Zgadnij ==
  /\ pokaz # NIC
  /\ pokaz.koniec
  /\ wybor = NIC
  /\ IF Naprawione("zgadnij") THEN pokaz.belka = belka ELSE TRUE
  /\ ~pytanie
  /\ gdzie # "inny"
  /\ Potem(Zapytaj([Teraz EXCEPT !.bezPytan = FALSE, !.pokaz = NIC, !.wybor = NIC, !.gdzie = "belka"]))

FilmDobiegaKonca ==
  /\ pokaz # NIC
  /\ ~pokaz.koniec
  /\ gdzie # "inny"
  /\ Potem([Teraz EXCEPT !.pokaz.koniec = TRUE])

OgladaOdNowa ==
  /\ pokaz # NIC
  /\ ~pytanie
  /\ IF gdzie = "inny" THEN pekniecie # NIC /\ pekniecie.zFilmem ELSE pokaz.koniec
  /\ Potem([Teraz EXCEPT !.pokaz.koniec = FALSE, !.gdzie = IF @ = "inny" THEN "belka" ELSE @])

Przejdz(m) ==
  /\ m # gdzie
  /\ ~gest
  /\ LET s == [Teraz EXCEPT !.gdzie = m]
     IN Potem(IF pytanie /\ ~MozePytac(s) THEN PokazPekniecie([s EXCEPT !.pytanie = FALSE], "lezy") ELSE s)

Zapamietaj(co) == [Teraz EXCEPT !.pamiec[liczone.belka] = co]

PrzychodziProba ==
  /\ liczone # NIC
  /\ liczone.kto = "belka"
  /\ liczone.etap = "proba"
  /\ LET z == liczone
         nadalPierwsza == z.pierwsza /\ Pominieta(Teraz, z)
         dalej == IF ZRuchem(z) THEN [z EXCEPT !.etap = "ruch", !.pierwsza = nadalPierwsza, !.przedtem = @ /\ nadalPierwsza] ELSE NIC
     IN Potem(WezNastepne(Odbior([Zapamietaj("proba") EXCEPT !.liczone = dalej], z, Wynik("proba"))))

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
  /\ liczone.kto = "belka"
  /\ LET co == IF Naprawione("awariaRuchu") /\ liczone.etap = "ruch" THEN "przerwany" ELSE "awaria"
     IN Potem(WezNastepne(Odbior([Zapamietaj(co) EXCEPT !.liczone = NIC], liczone, Wynik(co))))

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

Policzone == liczone = NIC /\ czekajace = <<>> /\ ~gest

MowiZePeka == pytanie \/ pekniecie # NIC

MowiZeNiePeknie == mnoznik # NIC /\ mnoznik \in Niosace

NiePeknieTylkoNiosaca == Policzone /\ MowiZeNiePeknie => belka \in Niosace

PekaTylkoPekajaca == Policzone /\ MowiZePeka => belka \notin Niosace

WynikTejBelki == Policzone => mnoznik \in {belka, NIC}

WRuchuCala == gest => pokaz = NIC /\ ~MowiZePeka

PytanieGdyWidacBelke == pytanie => gdzie = "belka"

PytaTylkoOPekajaca == pytanie => belka \notin Niosace

PytanieBezPodpowiedzi == pytanie => pokaz = NIC

FilmTejBelki == Policzone /\ pokaz # NIC => pokaz.belka = belka

WyborTejBelki == Policzone /\ pokaz # NIC /\ wybor # NIC => wybor = belka

PekajacaMaZdanie == Policzone /\ mnoznik = belka /\ belka \notin Niosace => MowiZePeka

NowaBelkaCala == niosla = "nikt" => pokaz = NIC /\ pekniecie = NIC

NieZapewniaZaWczesnie == ~gest /\ MowiZeNiePeknie => belka \in Niosace
====
