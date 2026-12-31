---- MODULE Obliczenia ----
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS Miejsca, Pytajacy, Pytania, Dlugie, DrugiDokument, Watki, IlePorcji, NajwiecejZmian, NajwiecejAwarii, NIC

VARIABLES miejsce, pytanie, zmian, awarii, watek, liczone, czeka, ekran, pamiec, porcje, milczy

vars == <<miejsce, pytanie, zmian, awarii, watek, liczone, czeka, ekran, pamiec, porcje, milczy>>

Zasady == [
  suwak |-> {"kodZSieci", "rozgrzewa", "odchodzi", "stojacaZostaje"},
  obwiednia |-> {"pamieta"},
  rama |-> {"pamieta", "pamietaPorazke"},
  wybor |-> {"odchodzi", "pamieta"},
  strop |-> {"pamietaOstatni", "pokazujeTylkoObecne"},
  zadania |-> {"kodZSieci", "odchodzi", "stojacaZostaje", "kawalki", "przerywaPoKawalku"},
  proby |-> {"kodZSieci", "kawalki", "przerywaPoKawalku", "limitPoKawalku", "pamieta"},
  sciana |-> {"kazdePytanieNowe", "kawalki", "zatrzymujeDlugie", "nowyDokumentOdwoluje"},
  szczyt |-> {"kazdePytanieNowe", "odchodzi", "gasiStara", "kawalki", "zatrzymujeKazde"},
  przeglad |-> {"odchodzi", "stojacaZostaje", "pula"},
  serwer |-> {"wieleNaraz"}
]

Ma(zasada) == zasada \in Zasady[miejsce]

PUSTY == [co |-> "liczy", z |-> NIC, podpis |-> NIC, prob |-> 0]

Pokaz(co, z, podpis, prob) == [co |-> co, z |-> z, podpis |-> podpis, prob |-> prob]

BEZ_PORCJI == [w \in Watki |-> 0]

ZADEN == 0

JEDYNY == 1

Uruchomiony == IF watek = "brak" THEN "nowy" ELSE watek

InnyDokument(a, b) == a # NIC /\ (a \in DrugiDokument) # (b \in DrugiDokument)

Zatrzymuje(z) == Ma("zatrzymujeKazde") \/ (Ma("zatrzymujeDlugie") /\ z \in Dlugie)

Wielokawalkowe(z) == Ma("kawalki") /\ z \in Dlugie

Nowe(z, kto, prob) == [z |-> z, wWatku |-> z, kto |-> kto, prob |-> prob, przerywane |-> FALSE, kawalek |-> FALSE, zebrane |-> <<>>]

Init ==
  /\ miejsce \in Miejsca
  /\ pytanie = [k \in Pytajacy |-> NIC]
  /\ zmian = 0
  /\ awarii = 0
  /\ watek = IF Ma("rozgrzewa") THEN "nowy" ELSE "brak"
  /\ liczone = NIC
  /\ czeka = [k \in Pytajacy |-> NIC]
  /\ ekran = [k \in Pytajacy |-> PUSTY]
  /\ pamiec = [q \in Pytania |-> NIC]
  /\ porcje = BEZ_PORCJI
  /\ milczy = ZADEN

NaPorcje == [w \in Watki |-> w]

Bierz(c, w) ==
  /\ milczy' = ZADEN
  /\ LET czekajacy == {k \in Pytajacy : c[k] # NIC} IN
     IF czekajacy = {} THEN
       /\ liczone' = NIC
       /\ watek' = w
       /\ czeka' = c
       /\ porcje' = BEZ_PORCJI
     ELSE \E k \in czekajacy :
       LET razem == IF Ma("kazdePytanieNowe") THEN {k} ELSE {j \in Pytajacy : c[j] = c[k]} IN
       /\ liczone' = Nowe(c[k], razem, 1)
       /\ watek' = IF w = "brak" THEN "nowy" ELSE w
       /\ czeka' = [j \in Pytajacy |-> IF j \in razem THEN NIC ELSE c[j]]
       /\ porcje' = IF Ma("pula") THEN NaPorcje ELSE BEZ_PORCJI

NiktNieCzeka(l, c) == \A k \in l.kto : c[k] # NIC

UstapNowszym(l, c, w) ==
  IF l = NIC THEN Bierz(c, w)
  ELSE IF NiktNieCzeka(l, c) /\ Zatrzymuje(l.z) THEN Bierz(c, "brak")
  ELSE
    /\ liczone' = IF NiktNieCzeka(l, c) /\ Ma("przerywaPoKawalku") THEN [l EXCEPT !.przerywane = TRUE] ELSE l
    /\ watek' = w
    /\ czeka' = c
    /\ UNCHANGED <<porcje, milczy>>

BezPytajacego(l, k) == IF l = NIC THEN NIC ELSE [l EXCEPT !.kto = @ \ {k}]

Zapytaj(k, q, l) ==
  IF l # NIC /\ ~Ma("kazdePytanieNowe") /\ ~l.przerywane /\ l.z = q THEN
    /\ liczone' = [l EXCEPT !.kto = @ \cup {k}]
    /\ czeka' = [czeka EXCEPT ![k] = NIC]
    /\ UNCHANGED <<watek, porcje, milczy>>
  ELSE UstapNowszym(l, [czeka EXCEPT ![k] = q], watek)

Zmieniasz(k, q) ==
  /\ ~Ma("wieleNaraz")
  /\ zmian < NajwiecejZmian
  /\ q # pytanie[k]
  /\ zmian' = zmian + 1
  /\ pytanie' = [pytanie EXCEPT ![k] = q]
  /\ UNCHANGED <<miejsce, awarii, pamiec>>
  /\ LET nowyDokument == Ma("nowyDokumentOdwoluje") /\ InnyDokument(pytanie[k], q)
         e == ekran[k]
         juzStoi == Ma("stojacaZostaje") /\ e.co = "liczba" /\ e.z = q
     IN
     /\ ekran' = [ekran EXCEPT ![k] = IF pamiec[q] # NIC THEN Pokaz(pamiec[q], q, q, IF pamiec[q] = "nieudane" THEN 2 ELSE 0) ELSE IF nowyDokument \/ e.co = "nieudane" \/ Ma("gasiStara") THEN PUSTY ELSE e]
     /\ IF juzStoi \/ pamiec[q] # NIC THEN UstapNowszym(BezPytajacego(liczone, k), [czeka EXCEPT ![k] = NIC], watek)
        ELSE Zapytaj(k, q, IF nowyDokument THEN BezPytajacego(liczone, k) ELSE liczone)

Odchodzisz(k) ==
  /\ Ma("odchodzi")
  /\ pytanie[k] # NIC
  /\ pytanie' = [pytanie EXCEPT ![k] = NIC]
  /\ ekran' = [ekran EXCEPT ![k] = PUSTY]
  /\ UstapNowszym(BezPytajacego(liczone, k), [czeka EXCEPT ![k] = NIC], watek)
  /\ UNCHANGED <<miejsce, zmian, awarii, pamiec>>

NaEkranach(co, kto) == [k \in Pytajacy |-> IF k \in kto /\ (Ma("pokazujeTylkoObecne") => pytanie[k] = liczone.z) THEN Pokaz(co, liczone.wWatku, liczone.z, liczone.prob) ELSE ekran[k]]

PrzychodziKawalek ==
  /\ liczone # NIC
  /\ milczy = ZADEN
  /\ Wielokawalkowe(liczone.z)
  /\ ~liczone.kawalek
  /\ liczone' = [liczone EXCEPT !.kawalek = TRUE]
  /\ watek' = "dziala"
  /\ ekran' = NaEkranach("kawalek", liczone.kto)
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, czeka, pamiec, porcje, milczy>>

WatekUstepuje ==
  /\ liczone # NIC
  /\ milczy = ZADEN
  /\ liczone.przerywane
  /\ liczone.kawalek
  /\ Bierz(czeka, "dziala")
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, ekran, pamiec>>

CzekaNaToSamo == {k \in Pytajacy : ~Ma("kazdePytanieNowe") /\ czeka[k] = liczone.z}

BezCzekajacychNaToSamo == [k \in Pytajacy |-> IF k \in CzekaNaToSamo THEN NIC ELSE czeka[k]]

Zapamietane(co, kto) ==
  IF Ma("pamieta") /\ (co = "liczba" \/ Ma("pamietaPorazke")) THEN [pamiec EXCEPT ![liczone.z] = co]
  ELSE IF Ma("pamietaOstatni") /\ kto # {} THEN [q \in Pytania |-> IF q = liczone.z THEN co ELSE NIC]
  ELSE pamiec

PrzychodziCalosc ==
  /\ liczone # NIC
  /\ milczy = ZADEN
  /\ ~Ma("pula")
  /\ Wielokawalkowe(liczone.z) => liczone.kawalek
  /\ ekran' = NaEkranach("liczba", liczone.kto \cup CzekaNaToSamo)
  /\ pamiec' = Zapamietane("liczba", liczone.kto \cup CzekaNaToSamo)
  /\ Bierz(BezCzekajacychNaToSamo, "dziala")
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii>>

PrzychodziPorcja(w) ==
  /\ porcje[w] # 0
  /\ milczy # w
  /\ LET zebrane == Append(liczone.zebrane, [nr |-> porcje[w], z |-> liczone.wWatku])
         nastepna == Len(zebrane) + Cardinality({v \in Watki : v # w /\ porcje[v] # 0}) + 1
         caly == \A i \in DOMAIN zebrane : zebrane[i].z = liczone.z
     IN
     IF Len(zebrane) = IlePorcji THEN
       /\ ekran' = NaEkranach(IF caly THEN "liczba" ELSE "zlepek", liczone.kto)
       /\ Bierz(czeka, "dziala")
     ELSE
       /\ liczone' = [liczone EXCEPT !.zebrane = zebrane]
       /\ porcje' = [porcje EXCEPT ![w] = IF nastepna > IlePorcji THEN 0 ELSE nastepna]
       /\ UNCHANGED <<ekran, czeka, watek, milczy>>
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, pamiec>>

PoAwarii ==
  IF NiktNieCzeka(liczone, czeka) THEN
    /\ Bierz(czeka, "brak")
    /\ UNCHANGED <<ekran, pamiec>>
  ELSE IF liczone.prob = 1 THEN
    /\ liczone' = Nowe(liczone.z, liczone.kto, 2)
    /\ watek' = "nowy"
    /\ porcje' = IF Ma("pula") THEN NaPorcje ELSE BEZ_PORCJI
    /\ milczy' = ZADEN
    /\ UNCHANGED <<czeka, ekran, pamiec>>
  ELSE
    /\ ekran' = NaEkranach("nieudane", {k \in liczone.kto : czeka[k] = NIC})
    /\ pamiec' = Zapamietane("nieudane", {k \in liczone.kto : czeka[k] = NIC})
    /\ Bierz(czeka, "brak")

WatekMilknie(w) ==
  /\ milczy = ZADEN
  /\ awarii < NajwiecejAwarii
  /\ IF Ma("pula") THEN porcje[w] # 0 ELSE w = JEDYNY /\ (liczone # NIC \/ \E k \in Pytajacy : czeka[k] # NIC)
  /\ milczy' = w
  /\ awarii' = awarii + 1
  /\ UNCHANGED <<miejsce, pytanie, zmian, watek, liczone, czeka, ekran, pamiec, porcje>>

LiczenieSieWywraca ==
  /\ liczone # NIC
  /\ milczy = ZADEN
  /\ awarii < NajwiecejAwarii
  /\ awarii' = awarii + 1
  /\ PoAwarii
  /\ UNCHANGED <<miejsce, pytanie, zmian>>

KodSieNiePobiera ==
  /\ Ma("kodZSieci")
  /\ watek = "nowy"
  /\ milczy = ZADEN
  /\ awarii < NajwiecejAwarii
  /\ awarii' = awarii + 1
  /\ IF liczone # NIC THEN PoAwarii
     ELSE
       /\ watek' = "brak"
       /\ UNCHANGED <<liczone, czeka, ekran, porcje, pamiec, milczy>>
  /\ UNCHANGED <<miejsce, pytanie, zmian>>

MijaCisza ==
  /\ liczone # NIC
  /\ milczy # ZADEN
  /\ ~(Ma("limitPoKawalku") /\ liczone.kawalek)
  /\ PoAwarii
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii>>

MijaCzas ==
  /\ Ma("limitPoKawalku")
  /\ liczone # NIC
  /\ liczone.kawalek
  /\ ekran' = NaEkranach("liczba", liczone.kto \cup CzekaNaToSamo)
  /\ pamiec' = Zapamietane("liczba", liczone.kto \cup CzekaNaToSamo)
  /\ Bierz(BezCzekajacychNaToSamo, "brak")
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii>>

AgentZleca(k, q) ==
  /\ Ma("wieleNaraz")
  /\ zmian < NajwiecejZmian
  /\ czeka[k] = NIC
  /\ zmian' = zmian + 1
  /\ pytanie' = [pytanie EXCEPT ![k] = q]
  /\ czeka' = [czeka EXCEPT ![k] = q]
  /\ ekran' = [ekran EXCEPT ![k] = PUSTY]
  /\ watek' = Uruchomiony
  /\ UNCHANGED <<miejsce, awarii, liczone, pamiec, porcje, milczy>>

SerwerOddaje(k) ==
  /\ Ma("wieleNaraz")
  /\ czeka[k] # NIC
  /\ milczy = ZADEN
  /\ ekran' = [ekran EXCEPT ![k] = Pokaz("liczba", czeka[k], czeka[k], 1)]
  /\ czeka' = [czeka EXCEPT ![k] = NIC]
  /\ watek' = "dziala"
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, liczone, pamiec, porcje, milczy>>

SerwerOdrzucaWszystko ==
  /\ Ma("wieleNaraz")
  /\ \E k \in Pytajacy : czeka[k] # NIC
  /\ ekran' = [k \in Pytajacy |-> IF czeka[k] = NIC THEN ekran[k] ELSE Pokaz("nieudane", czeka[k], czeka[k], 2)]
  /\ czeka' = [k \in Pytajacy |-> NIC]
  /\ watek' = "brak"
  /\ milczy' = ZADEN
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, liczone, pamiec, porcje>>

WatekIdzieDalej ==
  \/ PrzychodziKawalek
  \/ WatekUstepuje
  \/ PrzychodziCalosc
  \/ \E w \in Watki : PrzychodziPorcja(w)
  \/ MijaCisza
  \/ MijaCzas
  \/ \E k \in Pytajacy : SerwerOddaje(k)
  \/ SerwerOdrzucaWszystko

Next ==
  \/ \E k \in Pytajacy, q \in Pytania : Zmieniasz(k, q)
  \/ \E k \in Pytajacy : Odchodzisz(k)
  \/ PrzychodziKawalek
  \/ WatekUstepuje
  \/ PrzychodziCalosc
  \/ \E w \in Watki : PrzychodziPorcja(w)
  \/ \E w \in Watki : WatekMilknie(w)
  \/ LiczenieSieWywraca
  \/ KodSieNiePobiera
  \/ MijaCisza
  \/ MijaCzas
  \/ \E k \in Pytajacy, q \in Pytania : AgentZleca(k, q)
  \/ \E k \in Pytajacy : SerwerOddaje(k)
  \/ SerwerOdrzucaWszystko

Spec == Init /\ [][Next]_vars /\ WF_vars(WatekIdzieDalej)

Cisza == liczone = NIC /\ (Ma("wieleNaraz") => \A k \in Pytajacy : czeka[k] = NIC)

Odpowiada == \A k \in Pytajacy : Cisza /\ pytanie[k] # NIC => ekran[k].z = pytanie[k] /\ ekran[k].co \in {"liczba", "nieudane"}

LiczenieMaKoniec == []<>Cisza

LiczbaMaSwojPodpis == \A k \in Pytajacy : ekran[k].z = ekran[k].podpis

SuwakMaOdpowiedz == ~Ma("wieleNaraz") => Odpowiada

AgentMaOdpowiedz == Ma("wieleNaraz") => Odpowiada

ZdanieOPorazceDotyczyObecnego == \A k \in Pytajacy : ekran[k].co = "nieudane" => ekran[k].z = pytanie[k]

NajpierwDrugaProba == \A k \in Pytajacy : ekran[k].co = "nieudane" => ekran[k].prob = 2

GotowaLiczbaNieZnika == \A k \in Pytajacy : pytanie[k] # NIC /\ pamiec[pytanie[k]] = "liczba" => ekran[k].co # "nieudane"

PrzegladZJednegoPytania == \A k \in Pytajacy : ekran[k].co # "zlepek"

NowyDokumentBezStarejLiczby == Ma("nowyDokumentOdwoluje") => \A k \in Pytajacy : ekran[k].z = NIC \/ ~InnyDokument(ekran[k].z, pytanie[k])
====
