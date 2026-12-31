---- MODULE Obliczenia ----
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS Obsluga, Miejsca, Pytajacy, Pytania, Dlugie, DrugiDokument, NieStoi, Watki, IlePorcji, NajwiecejZmian, NajwiecejAwarii, NIC

VARIABLES miejsce, pytanie, zmian, awarii, watek, wToku, liczone, czeka, ekran, pamiec, kawalek, dobor, cudzyDobor, porcje

vars == <<miejsce, pytanie, zmian, awarii, watek, wToku, liczone, czeka, ekran, pamiec, kawalek, dobor, cudzyDobor, porcje>>

Dzis == [
  wspolna |-> {"kodZSieci", "rozgrzewa", "nowyWatekPoAwarii", "mowiONieudanym", "bierzeNastepne", "odwoluje"},
  obwiednia |-> {"nowyWatekPoAwarii", "bierzeNastepne", "pomijaToSamo", "pamieta", "pamietaAwarie", "mowiONieudanym", "gasiNieudane"},
  proby |-> {"kodZSieci", "mowiONieudanym", "bierzeNastepne", "pamieta", "pamietaAwarie", "tylkoBiezace", "kawalki", "przerywaKawalek"},
  przeglad |-> {"mowiONieudanym", "bierzeNastepne", "dzieliNaWatki"},
  wybor |-> {"bierzeNastepne", "pamieta", "pamiecPoKolei"},
  strop |-> {"pytaOStan", "pamietaOstatni", "tylkoBiezace", "dobiera"},
  zadania |-> {"kodZSieci", "nowyWatekPoAwarii", "wysylaOdRazu", "nieSlyszyWyjatku"},
  powierzchnia |-> {"bierzeNastepne", "kawalki", "przerywaDlugie", "gasiPrzyDokumencie", "tylkoTenDokument"},
  szczyt |-> {"gasiStara", "liczyNaSiatkach", "mowiOBraku"},
  serwer |-> {"nowyWatekPoAwarii", "mowiONieudanym", "wysylaOdRazu", "gasiStara", "odrzucaWszystko", "przerywaWszystko"}
]

PoNaprawie == [Dzis EXCEPT
  !.obwiednia = {"nowyWatekPoAwarii", "bierzeNastepne", "pomijaToSamo", "pamieta", "mowiONieudanym", "gasiNieudane"},
  !.proby = {"kodZSieci", "nowyWatekPoAwarii", "mowiONieudanym", "bierzeNastepne", "pamieta", "tylkoBiezace", "kawalki", "przerywaKawalek"},
  !.wybor = {"bierzeNastepne", "pamieta", "pamiecPoKolei", "mowiONieudanym"},
  !.strop = {"pytaOStan", "pamietaOstatni", "tylkoBiezace", "dobiera", "nowyWatekPoAwarii", "bierzeNastepne", "mowiONieudanym", "pamietaAwarie"},
  !.zadania = {"kodZSieci", "nowyWatekPoAwarii", "wysylaOdRazu", "mowiONieudanym"},
  !.powierzchnia = {"bierzeNastepne", "kawalki", "przerywaDlugie", "gasiPrzyDokumencie", "tylkoTenDokument", "mowiONieudanym"},
  !.szczyt = {"gasiStara", "liczyNaSiatkach", "mowiOBraku", "mowiONieudanym"}
]

Umie(co) == co \in Obsluga[miejsce]

PUSTY == [co |-> "liczy", z |-> NIC, podpis |-> NIC, reszta |-> FALSE]

Pokaz(co, z, podpis, reszta) == [co |-> co, z |-> z, podpis |-> podpis, reszta |-> reszta]

Ustepuje(co) == co = "innyWidok" \/ (Umie("gasiNieudane") /\ co \in {"nieudane", "nieudaneZPamieci"})

Zlecenie(co, kto, z) == [co |-> co, kto |-> kto, z |-> z]

Uruchomiony == IF watek = "brak" THEN "nowy" ELSE watek

BEZ_PORCJI == [zostalo |-> 0, nastepna |-> 1, blad |-> FALSE, watki |-> [w \in Watki |-> NIC], zebrane |-> <<>>]

NowyPrzeglad(q) == [zostalo |-> IlePorcji, nastepna |-> Cardinality(Watki) + 1, blad |-> FALSE, watki |-> [w \in Watki |-> [nr |-> w, z |-> q]], zebrane |-> <<>>]

InnyDokument(a, b) == a # NIC /\ (a \in DrugiDokument) # (b \in DrugiDokument)

Init ==
  /\ miejsce \in Miejsca
  /\ pytanie = [k \in Pytajacy |-> NIC]
  /\ zmian = 0
  /\ awarii = 0
  /\ watek = IF Umie("rozgrzewa") THEN "nowy" ELSE "brak"
  /\ wToku = <<>>
  /\ liczone = NIC
  /\ czeka = [k \in Pytajacy |-> NIC]
  /\ ekran = [k \in Pytajacy |-> PUSTY]
  /\ pamiec = [q \in Pytania |-> NIC]
  /\ kawalek = FALSE
  /\ dobor = NIC
  /\ cudzyDobor = FALSE
  /\ porcje = BEZ_PORCJI

ZPamieci(q, p) == Pokaz(IF p[q] = "nieudane" THEN "nieudaneZPamieci" ELSE p[q], q, q, FALSE)

ZapytajPule(k, q) ==
  /\ UNCHANGED <<wToku, watek, kawalek>>
  /\ IF liczone = NIC THEN
       /\ liczone' = [kto |-> k, z |-> q]
       /\ porcje' = NowyPrzeglad(q)
       /\ UNCHANGED czeka
     ELSE
       /\ czeka' = [czeka EXCEPT ![k] = q]
       /\ UNCHANGED <<liczone, porcje>>

ZapytajSiatki(k) ==
  /\ wToku' = [nr \in 1..IlePorcji |-> Zlecenie("siatka", k, nr)]
  /\ watek' = "nowy"
  /\ porcje' = BEZ_PORCJI
  /\ UNCHANGED <<liczone, czeka, kawalek>>

ZapytajOdRazu(k, q) ==
  LET cudze(j) == j.kto # k IN
  /\ wToku' = Append(SelectSeq(wToku, cudze), Zlecenie("liczba", k, q))
  /\ watek' = Uruchomiony
  /\ UNCHANGED <<liczone, czeka, kawalek, porcje>>

ZapytajKolejke(k, q) ==
  LET porzucone == liczone # NIC /\ Umie("tylkoTenDokument") /\ InnyDokument(pytanie[k], q)
      poZmianie == IF porzucone THEN [liczone EXCEPT !.kto = NIC] ELSE liczone
  IN
  /\ UNCHANGED porcje
  /\ IF liczone = NIC /\ dobor = NIC THEN
       /\ liczone' = [kto |-> k, z |-> q]
       /\ wToku' = Append(wToku, Zlecenie("liczba", k, q))
       /\ watek' = Uruchomiony
       /\ UNCHANGED <<czeka, kawalek>>
     ELSE IF Umie("przerywaDlugie") /\ liczone.z \in Dlugie THEN
       /\ liczone' = [kto |-> k, z |-> q]
       /\ wToku' = <<Zlecenie("liczba", k, q)>>
       /\ watek' = "nowy"
       /\ kawalek' = FALSE
       /\ UNCHANGED czeka
     ELSE
       /\ czeka' = [czeka EXCEPT ![k] = IF Umie("pytaOStan") \/ (Umie("pomijaToSamo") /\ liczone.z = q) THEN NIC ELSE q]
       /\ liczone' = poZmianie
       /\ UNCHANGED <<wToku, watek, kawalek>>

Zapytaj(k, q) ==
  IF Umie("dzieliNaWatki") THEN ZapytajPule(k, q)
  ELSE IF Umie("liczyNaSiatkach") THEN ZapytajSiatki(k)
  ELSE IF Umie("wysylaOdRazu") THEN ZapytajOdRazu(k, q)
  ELSE ZapytajKolejke(k, q)

Zmieniasz(k, q) ==
  /\ zmian < NajwiecejZmian
  /\ q # pytanie[k]
  /\ zmian' = zmian + 1
  /\ pytanie' = [pytanie EXCEPT ![k] = q]
  /\ UNCHANGED <<miejsce, awarii, pamiec, dobor, cudzyDobor>>
  /\ IF pamiec[q] # NIC /\ (Umie("pamiecPoKolei") => liczone = NIC) THEN
       /\ ekran' = [ekran EXCEPT ![k] = ZPamieci(q, pamiec)]
       /\ czeka' = [czeka EXCEPT ![k] = NIC]
       /\ UNCHANGED <<watek, wToku, liczone, kawalek, porcje>>
     ELSE
       /\ ekran' = [ekran EXCEPT ![k] = IF Umie("gasiStara") \/ (Umie("gasiPrzyDokumencie") /\ InnyDokument(pytanie[k], q)) \/ Ustepuje(ekran[k].co) THEN PUSTY ELSE @]
       /\ Zapytaj(k, q)

Odchodzisz(k) ==
  /\ UNCHANGED porcje
  /\ Umie("odwoluje")
  /\ pytanie[k] # NIC
  /\ pytanie' = [pytanie EXCEPT ![k] = NIC]
  /\ czeka' = [czeka EXCEPT ![k] = NIC]
  /\ ekran' = [ekran EXCEPT ![k] = PUSTY]
  /\ liczone' = IF liczone # NIC /\ liczone.kto = k THEN [liczone EXCEPT !.kto = NIC] ELSE liczone
  /\ UNCHANGED <<miejsce, zmian, awarii, watek, wToku, pamiec, kawalek, dobor, cudzyDobor>>

KlikaszDobierz(k) ==
  /\ UNCHANGED porcje
  /\ Umie("dobiera")
  /\ dobor = NIC
  /\ pytanie[k] # NIC
  /\ dobor' = pytanie[k]
  /\ wToku' = Append(wToku, Zlecenie("dobor", k, pytanie[k]))
  /\ watek' = Uruchomiony
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, liczone, czeka, ekran, pamiec, kawalek, cudzyDobor>>

Stoi(w, reszta, e) ==
  /\ ekran' = e
  /\ liczone' = NIC
  /\ wToku' = reszta
  /\ watek' = w
  /\ UNCHANGED czeka

Dalej(w, reszta, e, p) ==
  LET potrzebne == [k \in Pytajacy |-> IF ~Umie("pytaOStan") THEN czeka[k] ELSE IF pytanie[k] = NIC \/ p[pytanie[k]] # NIC THEN NIC ELSE pytanie[k]]
      czekajacy == {k \in Pytajacy : potrzebne[k] # NIC}
      znani == {k \in czekajacy : p[potrzebne[k]] # NIC}
      nieznani == czekajacy \ znani
      naEkranie == [k \in Pytajacy |-> IF k \in znani THEN ZPamieci(potrzebne[k], p) ELSE e[k]]
  IN
  IF dobor' # NIC \/ czekajacy = {} THEN Stoi(w, reszta, e)
  ELSE IF nieznani = {} THEN
    /\ ekran' = naEkranie
    /\ liczone' = NIC
    /\ wToku' = reszta
    /\ watek' = w
    /\ czeka' = [k \in Pytajacy |-> NIC]
  ELSE \E k \in nieznani :
    /\ ekran' = naEkranie
    /\ liczone' = [kto |-> k, z |-> potrzebne[k]]
    /\ wToku' = Append(reszta, Zlecenie("liczba", k, potrzebne[k]))
    /\ watek' = IF w = "brak" THEN "nowy" ELSE w
    /\ czeka' = [j \in Pytajacy |-> IF j = k \/ j \in znani THEN NIC ELSE czeka[j]]

NaEkranie(z, co, reszta) ==
  LET kto == IF Umie("wysylaOdRazu") THEN z.kto ELSE IF liczone = NIC THEN NIC ELSE liczone.kto
      podpis == IF Umie("wysylaOdRazu") THEN z.z ELSE IF liczone = NIC THEN NIC ELSE liczone.z
  IN IF kto = NIC \/ (Umie("tylkoBiezace") /\ podpis # pytanie[kto]) \/ (Umie("pamieta") /\ pytanie[kto] # NIC /\ pamiec[pytanie[kto]] # NIC) THEN ekran
     ELSE [ekran EXCEPT ![kto] = IF Ustepuje(co) /\ podpis # pytanie[kto] THEN PUSTY ELSE Pokaz(co, z.z, podpis, reszta)]

Zapamietane(co) ==
  IF liczone = NIC THEN pamiec
  ELSE IF Umie("pamietaOstatni") THEN [q \in Pytania |-> IF q = liczone.z THEN co ELSE NIC]
  ELSE IF Umie("pamieta") THEN [pamiec EXCEPT ![liczone.z] = co]
  ELSE pamiec

PrzychodziKawalek ==
  /\ UNCHANGED porcje
  /\ watek # "martwy"
  /\ wToku # <<>>
  /\ Umie("kawalki")
  /\ ~kawalek
  /\ Head(wToku).z \in Dlugie
  /\ kawalek' = TRUE
  /\ watek' = "dziala"
  /\ ekran' = NaEkranie(Head(wToku), "liczba", TRUE)
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, wToku, liczone, czeka, pamiec, dobor, cudzyDobor>>

PrzychodziWynik ==
  /\ UNCHANGED porcje
  /\ watek # "martwy"
  /\ wToku # <<>>
  /\ Head(wToku).co = "liczba"
  /\ Umie("kawalki") /\ Head(wToku).z \in Dlugie => kawalek
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, dobor, cudzyDobor>>
  /\ LET e == NaEkranie(Head(wToku), "liczba", FALSE)
         p == Zapamietane("liczba")
     IN
     /\ pamiec' = p
     /\ Dalej("dziala", Tail(wToku), e, p)
  /\ kawalek' = FALSE

KoniecPorcji(w, blad) ==
  LET p == porcje
      zostalo == p.zostalo - 1
      zebrane == IF blad THEN p.zebrane ELSE Append(p.zebrane, p.watki[w])
      zle == p.blad \/ blad
      caly == Len(zebrane) = IlePorcji /\ \A i \in DOMAIN zebrane : zebrane[i].z = liczone.z
      k == liczone.kto
  IN
  /\ porcje.watki[w] # NIC
  /\ UNCHANGED <<miejsce, pytanie, zmian, watek, wToku, pamiec, kawalek, dobor, cudzyDobor>>
  /\ IF zostalo > 0 THEN
       /\ porcje' = [zostalo |-> zostalo, nastepna |-> p.nastepna + 1, blad |-> zle, zebrane |-> zebrane,
            watki |-> [p.watki EXCEPT ![w] = IF p.nastepna > IlePorcji THEN NIC ELSE [nr |-> p.nastepna, z |-> liczone.z]]]
       /\ UNCHANGED <<liczone, czeka, ekran>>
     ELSE
       /\ ekran' = [ekran EXCEPT ![k] = Pokaz(IF zle THEN "nieudane" ELSE IF caly THEN "liczba" ELSE "zlepek", liczone.z, liczone.z, FALSE)]
       /\ czeka' = [czeka EXCEPT ![k] = NIC]
       /\ liczone' = IF czeka[k] = NIC THEN NIC ELSE [kto |-> k, z |-> czeka[k]]
       /\ porcje' = IF czeka[k] = NIC THEN BEZ_PORCJI ELSE NowyPrzeglad(czeka[k])

PrzychodziPorcja(w) == KoniecPorcji(w, FALSE) /\ UNCHANGED awarii

PorcjaSieWywraca(w) == awarii < NajwiecejAwarii /\ awarii' = awarii + 1 /\ KoniecPorcji(w, TRUE)

ZSiatki(co) == porcje' = [porcje EXCEPT !.zebrane = Append(@, [nr |-> Head(wToku).z, co |-> co])]

PrzychodziSiatka ==
  /\ wToku # <<>>
  /\ Head(wToku).co = "siatka"
  /\ ZSiatki(IF pytanie[Head(wToku).kto] \notin NieStoi THEN "liczba" ELSE IF Umie("mowiOBraku") THEN "nieudane" ELSE "liczy")
  /\ wToku' = Tail(wToku)
  /\ watek' = "dziala"
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, liczone, czeka, ekran, pamiec, kawalek, dobor, cudzyDobor>>

SiatkaSieWywraca ==
  /\ awarii < NajwiecejAwarii
  /\ wToku # <<>>
  /\ Head(wToku).co = "siatka"
  /\ awarii' = awarii + 1
  /\ IF Umie("mowiONieudanym") THEN ZSiatki("nieudane") ELSE UNCHANGED porcje
  /\ wToku' = Tail(wToku)
  /\ watek' = "dziala"
  /\ UNCHANGED <<miejsce, pytanie, zmian, liczone, czeka, ekran, pamiec, kawalek, dobor, cudzyDobor>>

BezWyniku ==
  IF liczone = NIC THEN Dalej("dziala", Tail(wToku), ekran, pamiec)
  ELSE
    /\ wToku' = Tail(wToku)
    /\ watek' = "dziala"
    /\ UNCHANGED <<liczone, czeka, ekran>>

PrzychodziDobor ==
  /\ watek # "martwy"
  /\ wToku # <<>>
  /\ Head(wToku).co = "dobor"
  /\ cudzyDobor' = (cudzyDobor \/ (dobor # NIC /\ dobor # Head(wToku).z))
  /\ dobor' = NIC
  /\ BezWyniku
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, pamiec, kawalek, porcje>>

PrzychodziPorzucony ==
  /\ wToku # <<>>
  /\ Head(wToku).co = "porzucony"
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, pamiec, kawalek, dobor, cudzyDobor, porcje>>
  /\ BezWyniku

Porzucone(zadania) == [i \in DOMAIN zadania |-> IF zadania[i].co = "liczba" THEN [zadania[i] EXCEPT !.co = "porzucony"] ELSE zadania[i]]

PoAwarii(poAwarii, reszta) ==
  LET z == Head(wToku)
      p == IF Umie("pamietaAwarie") THEN Zapamietane("nieudane") ELSE IF Umie("zastepujeInnymWidokiem") THEN Zapamietane("innyWidok") ELSE pamiec
      e == IF Umie("mowiONieudanym") THEN NaEkranie(z, "nieudane", FALSE) ELSE IF Umie("zastepujeInnymWidokiem") THEN NaEkranie(z, "innyWidok", FALSE) ELSE ekran
  IN
  /\ kawalek' = FALSE
  /\ dobor' = NIC
  /\ pamiec' = p
  /\ IF Umie("odrzucaWszystko") THEN
       /\ ekran' = [k \in Pytajacy |-> IF \E i \in DOMAIN wToku : wToku[i].kto = k THEN Pokaz("nieudane", pytanie[k], pytanie[k], FALSE) ELSE ekran[k]]
       /\ wToku' = <<>>
       /\ watek' = poAwarii
       /\ UNCHANGED <<liczone, czeka>>
     ELSE IF Umie("bierzeNastepne") THEN Dalej(poAwarii, reszta, e, p)
     ELSE Stoi(poAwarii, Porzucone(reszta), e)

LiczenieSieWywraca ==
  /\ UNCHANGED porcje
  /\ awarii < NajwiecejAwarii
  /\ watek # "martwy"
  /\ wToku # <<>>
  /\ Head(wToku).co # "siatka"
  /\ awarii' = awarii + 1
  /\ IF Umie("nieSlyszyWyjatku") THEN
       /\ wToku' = Tail(wToku)
       /\ watek' = "dziala"
       /\ UNCHANGED <<liczone, czeka, ekran, pamiec, kawalek, dobor>>
     ELSE IF Umie("nowyWatekPoAwarii") THEN PoAwarii("brak", <<>>)
     ELSE PoAwarii("dziala", Tail(wToku))
  /\ UNCHANGED <<miejsce, pytanie, zmian, cudzyDobor>>

KodSieNiePobiera ==
  /\ UNCHANGED porcje
  /\ awarii < NajwiecejAwarii
  /\ watek = "nowy"
  /\ Umie("kodZSieci")
  /\ awarii' = awarii + 1
  /\ IF wToku = <<>> THEN
       /\ watek' = IF Umie("nowyWatekPoAwarii") THEN "brak" ELSE "martwy"
       /\ UNCHANGED <<wToku, liczone, czeka, ekran, pamiec, kawalek, dobor>>
     ELSE IF Umie("nieSlyszyWyjatku") THEN
       /\ watek' = "brak"
       /\ wToku' = <<>>
       /\ ekran' = [k \in Pytajacy |-> PUSTY]
       /\ UNCHANGED <<liczone, czeka, pamiec, kawalek, dobor>>
     ELSE PoAwarii(IF Umie("nowyWatekPoAwarii") THEN "brak" ELSE "martwy", <<>>)
  /\ UNCHANGED <<miejsce, pytanie, zmian, cudzyDobor>>

MijaCzas ==
  /\ UNCHANGED porcje
  /\ wToku # <<>>
  /\ \/ /\ Umie("przerywaKawalek")
        /\ kawalek
        /\ UNCHANGED dobor
        /\ LET e == NaEkranie(Head(wToku), "liczba", FALSE)
               p == Zapamietane("liczba")
           IN
           /\ pamiec' = p
           /\ Dalej("brak", <<>>, e, p)
        /\ kawalek' = FALSE
     \/ /\ Umie("przerywaWszystko")
        /\ PoAwarii("brak", <<>>)
  /\ UNCHANGED <<miejsce, pytanie, zmian, awarii, cudzyDobor>>

Next ==
  \/ \E k \in Pytajacy, q \in Pytania : Zmieniasz(k, q)
  \/ \E k \in Pytajacy : Odchodzisz(k)
  \/ \E k \in Pytajacy : KlikaszDobierz(k)
  \/ PrzychodziKawalek
  \/ PrzychodziWynik
  \/ PrzychodziDobor
  \/ PrzychodziPorzucony
  \/ PrzychodziSiatka
  \/ SiatkaSieWywraca
  \/ \E w \in Watki : PrzychodziPorcja(w)
  \/ \E w \in Watki : PorcjaSieWywraca(w)
  \/ LiczenieSieWywraca
  \/ KodSieNiePobiera
  \/ MijaCzas

Spec == Init /\ [][Next]_vars

Cisza == (wToku = <<>> \/ watek = "martwy") /\ \A w \in Watki : porcje.watki[w] = NIC

Odpowiada == \A k \in Pytajacy : Cisza /\ pytanie[k] # NIC =>
  /\ ekran[k].z = pytanie[k]
  /\ ekran[k].co \in {"liczba", "nieudane", "nieudaneZPamieci"}
  /\ ~ekran[k].reszta

LiczbaMaSwojPodpis == \A k \in Pytajacy : ekran[k].z = ekran[k].podpis

SuwakMaOdpowiedz == miejsce = "wspolna" => Odpowiada

AgentMaOdpowiedz == miejsce = "serwer" => Odpowiada

ObwiedniaMaOdpowiedz == miejsce = "obwiednia" => Odpowiada

ProbaMaOdpowiedz == miejsce = "proby" => Odpowiada

PrzegladZJednegoPytania == \A k \in Pytajacy : ekran[k].co # "zlepek"

PrzegladMaOdpowiedz == miejsce = "przeglad" => Odpowiada

ZnalezionaBelkaMaOdpowiedz == miejsce = "wybor" => Odpowiada

StropMaOdpowiedz == miejsce = "strop" => Odpowiada

ZadanieMaOdpowiedz == miejsce = "zadania" => Odpowiada

ScianaMaOdpowiedz == miejsce = "powierzchnia" => Odpowiada

ProbaPoAwariiLiczyOdNowa == miejsce = "proby" => \A k \in Pytajacy : ekran[k].co # "nieudaneZPamieci"

ScianaZTegoDokumentu == miejsce = "powierzchnia" => \A k \in Pytajacy : ekran[k].co = "liczba" => ~InnyDokument(ekran[k].z, pytanie[k])

DoborDoTegoStropu == ~cudzyDobor

SzczytPodSwojaSiatka == miejsce = "szczyt" => \A i \in DOMAIN porcje.zebrane : porcje.zebrane[i].co = "liczba" => porcje.zebrane[i].nr = i

SzczytMaOdpowiedz == miejsce = "szczyt" /\ Cisza /\ (\A k \in Pytajacy : pytanie[k] # NIC) =>
  Len(porcje.zebrane) = IlePorcji /\ \A i \in DOMAIN porcje.zebrane : porcje.zebrane[i].co # "liczy"
====
