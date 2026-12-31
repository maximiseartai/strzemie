---- MODULE Ekran ----
EXTENDS Naturals, Sequences

CONSTANTS Ruchy, Karty

VARIABLES dok, strona, widok, pret, slup, stopa, skadPret, skadSlup, skadStopa, wejscia, przedStrona, podjezdza, kartki, zlecenie, rusza, wybieraPdf, word, niezapisane, naLiscie, odlozone, idzie, probaPisze, ruszono, mojaWDrodze, pytanieO, zPowrotem, wyszedl, skutek

ekran == <<dok, strona, widok>>
elementy == <<pret, slup, stopa, skadPret, skadSlup, skadStopa, wejscia, przedStrona, podjezdza>>
druk == <<kartki, zlecenie, rusza, wybieraPdf, word>>
praca == <<niezapisane, naLiscie, odlozone, idzie, probaPisze, ruszono, mojaWDrodze, pytanieO, zPowrotem, wyszedl>>
vars == <<ekran, elementy, druk, praca, skutek>>

Nigdzie == [strona |-> "nigdzie", widok |-> "3d", co |-> "nic"]
Rysunek3D == [strona |-> "dokument", widok |-> "3d", co |-> "rysunek"]
Zestawienie == [strona |-> "dokument", widok |-> "obliczenia", co |-> "rysunek"]

Widoczne(d, p, k, f) ==
  IF d # "rama" THEN "dokument"
  ELSE IF p THEN "rygiel"
  ELSE IF k THEN "slup"
  ELSE IF f THEN "stopa"
  ELSE "rysunek"

Widoczny == Widoczne(dok, pret, slup, stopa)

Tu == [strona |-> strona, widok |-> widok, co |-> Widoczny]

Zakladki(co) == Karty \cap (IF co \in {"rysunek", "stopa"} THEN {"3d", "wykresy", "obliczenia"} ELSE {"3d", "wykresy", "proba", "obliczenia"})

ToSamoMiejsce(a, b) == a.strona = b.strona /\ a.widok = b.widok /\ (a.strona = "dokument" => a.co = b.co)

BezOstatniego(s) == SubSeq(s, 1, Len(s) - 1)
Dopisz(s, zamiast, miejsce) == Append(IF zamiast /\ Len(s) > 0 THEN BezOstatniego(s) ELSE s, miejsce)

Niecierpliwie == "niecierpliwie" \in Ruchy

NaDokumencie == strona = "dokument" /\ kartki = "brak" /\ ~podjezdza

Wydruk == IF dok = "pusta" THEN "nic" ELSE dok
NaKartkach == IF Wydruk = "nic" THEN "belka spod spodu" ELSE Wydruk

KartkiPoZmianie(innyRodzaj) ==
  /\ kartki' = IF kartki = "brak" THEN "brak" ELSE "ukladaja"
  /\ zlecenie' = IF innyRodzaj THEN "brak" ELSE zlecenie
  /\ rusza' = rusza
  /\ wybieraPdf' = IF wybieraPdf = "nie" THEN "nie" ELSE "po zmianie"
  /\ word' = IF word = "nie" THEN "nie" ELSE "po zmianie"

Init ==
  /\ dok = "startowa"
  /\ strona = "nowa"
  /\ widok = "3d"
  /\ pret = FALSE
  /\ slup = FALSE
  /\ stopa = FALSE
  /\ skadPret = Nigdzie
  /\ skadSlup = Rysunek3D
  /\ skadStopa = Rysunek3D
  /\ wejscia = <<>>
  /\ przedStrona = Nigdzie
  /\ podjezdza = FALSE
  /\ kartki = "brak"
  /\ zlecenie = "brak"
  /\ rusza = {}
  /\ wybieraPdf = "nie"
  /\ word = "nie"
  /\ niezapisane = {}
  /\ naLiscie = {}
  /\ odlozone = {}
  /\ idzie = "nigdzie"
  /\ probaPisze = FALSE
  /\ ruszono = FALSE
  /\ mojaWDrodze = FALSE
  /\ pytanieO = "nic"
  /\ zPowrotem = [d \in {"belka", "slup"} |-> "3d"]
  /\ wyszedl = [d \in {"belka", "slup"} |-> "3d"]
  /\ skutek = "nic"

ZaczynaszPustaKartke ==
  /\ strona = "nowa"
  /\ kartki = "brak"
  /\ dok' = "pusta"
  /\ strona' = "dokument"
  /\ widok' = "3d"
  /\ skutek' = "nic"
  /\ UNCHANGED <<elementy, druk, praca>>

WybieraszBelke ==
  /\ "belka" \in Ruchy
  /\ strona = "nowa"
  /\ kartki = "brak"
  /\ dok' = "belka"
  /\ strona' = "dokument"
  /\ skutek' = "nic"
  /\ UNCHANGED <<widok, elementy, druk, praca>>

RysujeszPret ==
  /\ dok = "pusta"
  /\ NaDokumencie
  /\ dok' = "rama"
  /\ skutek' = "nic"
  /\ UNCHANGED <<strona, widok, elementy, druk, praca>>

Cofasz ==
  /\ "cofanie" \in Ruchy
  /\ dok = "rama"
  /\ Widoczny = "rysunek"
  /\ strona = "dokument"
  /\ kartki = "brak"
  /\ dok' = "pusta"
  /\ skutek' = "nic"
  /\ UNCHANGED <<strona, widok, elementy, druk, praca>>

CofaszPodKartkami ==
  /\ "menu" \in Ruchy
  /\ dok = "rama"
  /\ Widoczny = "rysunek"
  /\ kartki # "brak"
  /\ wybieraPdf = "nie"
  /\ dok' = "pusta"
  /\ KartkiPoZmianie(TRUE)
  /\ skutek' = "nic"
  /\ UNCHANGED <<strona, widok, elementy, praca>>

OtwieraszPlik ==
  /\ "plik" \in Ruchy
  /\ dok \in {"pusta", "rama"}
  /\ kartki = "brak"
  /\ dok' = "z pliku"
  /\ strona' = "dokument"
  /\ pret' = FALSE
  /\ slup' = FALSE
  /\ stopa' = FALSE
  /\ skadPret' = Nigdzie
  /\ skadStopa' = Rysunek3D
  /\ przedStrona' = Nigdzie
  /\ wejscia' = <<>>
  /\ skutek' = "nic"
  /\ UNCHANGED <<widok, skadSlup, podjezdza, druk, praca>>

ZmieniaszZakladke ==
  /\ "zakladki" \in Ruchy
  /\ strona \in {"dokument", "obrona"}
  /\ kartki = "brak"
  /\ ~podjezdza
  /\ idzie = "nigdzie"
  /\ ~mojaWDrodze
  /\ pytanieO = "nic"
  /\ \E w \in Zakladki(Widoczny) : (w # widok \/ strona # "dokument") /\ widok' = w
  /\ strona' = "dokument"
  /\ wejscia' = IF Widoczny = "rysunek" THEN <<>> ELSE wejscia
  /\ przedStrona' = Nigdzie
  /\ skutek' = "nic"
  /\ UNCHANGED <<dok, pret, slup, stopa, skadPret, skadSlup, skadStopa, podjezdza, druk, praca>>

OtwieraszRygielZRysunku ==
  /\ "rygiel" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "rysunek"
  /\ widok = "3d"
  /\ podjezdza' = TRUE
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, pret, slup, stopa, skadPret, skadSlup, skadStopa, wejscia, przedStrona, druk, praca>>

KameraDojezdza ==
  /\ podjezdza
  /\ podjezdza' = FALSE
  /\ pret' = TRUE
  /\ skadPret' = Nigdzie
  /\ wejscia' = <<Rysunek3D>>
  /\ widok' = "3d"
  /\ dok' = "rama"
  /\ skutek' = IF dok = "rama" THEN "nic" ELSE "dokument podmieniony"
  /\ UNCHANGED <<strona, slup, stopa, skadSlup, skadStopa, przedStrona, druk, praca>>

OtwieraszRygielZTabeli ==
  /\ "tabela" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "rysunek"
  /\ widok = "obliczenia"
  /\ pret' = TRUE
  /\ skadPret' = Tu
  /\ wejscia' = <<Tu>>
  /\ widok' = "3d"
  /\ skutek' = "nic"
  /\ UNCHANGED <<dok, strona, slup, stopa, skadSlup, skadStopa, przedStrona, podjezdza, druk, praca>>

OtwieraszSlupZRamy ==
  /\ "slup" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "rysunek"
  /\ widok \in {"3d", "obliczenia"}
  /\ slup' = TRUE
  /\ stopa' = FALSE
  /\ skadSlup' = Tu
  /\ wejscia' = <<Tu>>
  /\ widok' = "3d"
  /\ skutek' = "nic"
  /\ UNCHANGED <<dok, strona, pret, skadPret, skadStopa, przedStrona, podjezdza, druk, praca>>

RygielOddaje == IF skadPret = Nigdzie THEN [Tu EXCEPT !.co = "rysunek"] ELSE skadPret

OtwieraszSlupZRygla ==
  /\ "slup" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "rygiel"
  /\ pret' = FALSE
  /\ slup' = TRUE
  /\ stopa' = FALSE
  /\ skadSlup' = RygielOddaje
  /\ skadPret' = Nigdzie
  /\ skadStopa' = Rysunek3D
  /\ wejscia' = IF slup \/ stopa THEN BezOstatniego(wejscia) ELSE wejscia
  /\ widok' = "3d"
  /\ skutek' = IF Widoczne(dok, pret', TRUE, FALSE) = "slup" THEN "nic" ELSE "otwarty niewidoczny"
  /\ UNCHANGED <<dok, strona, przedStrona, podjezdza, druk, praca>>

OtwieraszStopeZTabeli ==
  /\ "stopa" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "rysunek"
  /\ widok = "obliczenia"
  /\ stopa' = TRUE
  /\ slup' = FALSE
  /\ skadStopa' = Tu
  /\ wejscia' = <<Tu>>
  /\ widok' = "3d"
  /\ skutek' = "nic"
  /\ UNCHANGED <<dok, strona, pret, skadPret, skadSlup, przedStrona, podjezdza, druk, praca>>

OtwieraszStopeZeSlupa ==
  /\ "stopa" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "slup"
  /\ stopa' = TRUE
  /\ slup' = FALSE
  /\ skadStopa' = Zestawienie
  /\ wejscia' = Dopisz(wejscia, TRUE, Zestawienie)
  /\ widok' = "3d"
  /\ skutek' = "nic"
  /\ UNCHANGED <<dok, strona, pret, skadPret, skadSlup, przedStrona, podjezdza, druk, praca>>

WchodziszDoObrony ==
  /\ "obrona" \in Ruchy
  /\ NaDokumencie
  /\ dok = "rama"
  /\ strona' = "obrona"
  /\ przedStrona' = Tu
  /\ skutek' = "nic"
  /\ UNCHANGED <<dok, widok, pret, slup, stopa, skadPret, skadSlup, skadStopa, wejscia, podjezdza, druk, praca>>

WychodziszZObrony ==
  /\ strona = "obrona"
  /\ kartki = "brak"
  /\ strona' = "dokument"
  /\ widok' = widok
  /\ przedStrona' = Nigdzie
  /\ wejscia' = IF Widoczny = "rysunek" THEN <<>> ELSE wejscia
  /\ skutek' = IF przedStrona = Nigdzie \/ ToSamoMiejsce(przedStrona, [strona |-> "dokument", widok |-> widok', co |-> Widoczny]) THEN "nic" ELSE "strona oddala inne miejsce"
  /\ UNCHANGED <<dok, pret, slup, stopa, skadPret, skadSlup, skadStopa, podjezdza, druk, praca>>

ZObrony ==
  /\ strona = "obrona"
  /\ kartki = "brak"
  /\ strona' = "dokument"
  /\ widok' = "obliczenia"
  /\ przedStrona' = Nigdzie
  /\ UNCHANGED <<dok, podjezdza, druk, praca>>

ZObronyDoRygla ==
  /\ ZObrony
  /\ pret' = TRUE
  /\ skadPret' = Tu
  /\ wejscia' = Dopisz(wejscia, pret, Tu)
  /\ skutek' = IF Widoczne(dok, TRUE, slup, stopa) = "rygiel" THEN "nic" ELSE "otwarty niewidoczny"
  /\ UNCHANGED <<slup, stopa, skadSlup, skadStopa>>

ZObronyDoSlupa ==
  /\ ZObrony
  /\ slup' = TRUE
  /\ stopa' = FALSE
  /\ skadSlup' = Tu
  /\ skadStopa' = Rysunek3D
  /\ wejscia' = Dopisz(wejscia, slup \/ stopa, Tu)
  /\ skutek' = IF Widoczne(dok, pret, TRUE, FALSE) = "slup" THEN "nic" ELSE "otwarty niewidoczny"
  /\ UNCHANGED <<pret, skadPret>>

ZObronyDoStopy ==
  /\ ZObrony
  /\ stopa' = TRUE
  /\ slup' = FALSE
  /\ skadStopa' = IF slup THEN Zestawienie ELSE Tu
  /\ wejscia' = Dopisz(wejscia, slup \/ stopa, Tu)
  /\ skutek' = IF Widoczne(dok, pret, FALSE, TRUE) = "stopa" THEN "nic" ELSE "otwarty niewidoczny"
  /\ UNCHANGED <<pret, skadPret, skadSlup>>

AgentOtwieraRygiel ==
  /\ "agent" \in Ruchy
  /\ NaDokumencie
  /\ dok = "rama"
  /\ ~pret
  /\ pret' = TRUE
  /\ skadPret' = Nigdzie
  /\ wejscia' = Append(wejscia, Tu)
  /\ skutek' = IF Widoczne(dok, TRUE, slup, stopa) = "rygiel" THEN "nic" ELSE "otwarty niewidoczny"
  /\ UNCHANGED <<ekran, slup, stopa, skadSlup, skadStopa, przedStrona, podjezdza, druk, praca>>

AgentOtwieraSlup ==
  /\ "agent" \in Ruchy
  /\ NaDokumencie
  /\ dok = "rama"
  /\ ~slup
  /\ slup' = TRUE
  /\ stopa' = FALSE
  /\ skadSlup' = skadSlup
  /\ skadStopa' = Rysunek3D
  /\ wejscia' = IF Widoczny = "rysunek" THEN <<Tu>> ELSE wejscia
  /\ skutek' = IF Widoczne(dok, pret, TRUE, FALSE) = "slup" THEN "nic" ELSE "otwarty niewidoczny"
  /\ UNCHANGED <<ekran, pret, skadPret, przedStrona, podjezdza, druk, praca>>

AgentOtwieraStope ==
  /\ "agent" \in Ruchy
  /\ NaDokumencie
  /\ dok = "rama"
  /\ ~stopa
  /\ stopa' = TRUE
  /\ slup' = FALSE
  /\ skadStopa' = IF slup THEN Zestawienie ELSE Tu
  /\ wejscia' = IF Widoczny = "rysunek" THEN <<Tu>> ELSE IF Widoczny = "slup" THEN Dopisz(wejscia, TRUE, Zestawienie) ELSE wejscia
  /\ widok' = "3d"
  /\ skutek' = IF Widoczne(dok, pret, FALSE, TRUE) = "stopa" THEN "nic" ELSE "otwarty niewidoczny"
  /\ UNCHANGED <<dok, strona, pret, skadPret, skadSlup, przedStrona, podjezdza, druk, praca>>

Wracasz(co, dokad, podSpodem, zle) ==
  /\ NaDokumencie
  /\ Widoczny = co
  /\ strona' = dokad.strona
  /\ widok' = dokad.widok
  /\ skutek' = IF Len(wejscia) = 0 \/ ToSamoMiejsce(wejscia[Len(wejscia)], [dokad EXCEPT !.co = podSpodem]) THEN "nic" ELSE zle
  /\ wejscia' = IF Len(wejscia) = 0 \/ (dokad.strona = "dokument" /\ podSpodem = "rysunek") THEN <<>> ELSE BezOstatniego(wejscia)
  /\ UNCHANGED <<dok, skadSlup, przedStrona, podjezdza, druk, praca>>

WracaszZRygla ==
  /\ Wracasz("rygiel", RygielOddaje, Widoczne(dok, FALSE, slup, stopa), "rygiel oddal inny widok")
  /\ pret' = FALSE
  /\ skadPret' = Nigdzie
  /\ UNCHANGED <<slup, stopa, skadStopa>>

WracaszZeSlupa ==
  /\ Wracasz("slup", skadSlup, "rysunek", "slup oddal inne miejsce")
  /\ slup' = FALSE
  /\ UNCHANGED <<pret, stopa, skadPret, skadStopa>>

WracaszZeStopy ==
  /\ Wracasz("stopa", skadStopa, "rysunek", "stopa oddala inne miejsce")
  /\ stopa' = FALSE
  /\ skadStopa' = Rysunek3D
  /\ UNCHANGED <<pret, slup, skadPret>>

OtwieraszKartki ==
  /\ "druk" \in Ruchy
  /\ strona \in {"dokument", "obrona"}
  /\ kartki = "brak"
  /\ ~podjezdza
  /\ Wydruk # "nic"
  /\ kartki' = "ukladaja"
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, zlecenie, rusza, wybieraPdf, word, praca>>

MenuOtwieraKartki ==
  /\ "menu" \in Ruchy
  /\ kartki = "brak"
  /\ ~podjezdza
  /\ Wydruk # "nic"
  /\ kartki' = "ukladaja"
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, zlecenie, rusza, wybieraPdf, word, praca>>

Wykonaj(co) ==
  /\ wybieraPdf' = IF co = "pdf" /\ wybieraPdf = "nie" THEN "tak" ELSE wybieraPdf
  /\ skutek' = IF co = "pdf" THEN "nic" ELSE IF kartki = "brak" THEN "druk bez kartek" ELSE IF kartki = "ukladaja" THEN "druk nieulozony" ELSE "druk"

Zlec(co) ==
  IF kartki # "ukladaja"
  THEN Wykonaj(co) /\ UNCHANGED zlecenie
  ELSE /\ zlecenie' = co
       /\ skutek' = IF zlecenie \in {"brak", co} THEN "nic" ELSE "zgubione zlecenie"
       /\ UNCHANGED wybieraPdf

KlikaszDrukuj ==
  /\ "druk" \in Ruchy
  /\ kartki # "brak"
  /\ wybieraPdf = "nie"
  /\ "druk" \notin rusza \cup {zlecenie}
  /\ Zlec("druk")
  /\ UNCHANGED <<ekran, elementy, kartki, rusza, word, praca>>

MenuZapisujePdf ==
  /\ "pdf" \in Ruchy
  /\ kartki # "brak"
  /\ wybieraPdf = "nie"
  /\ "pdf" \notin rusza \cup {zlecenie}
  /\ Zlec("pdf")
  /\ UNCHANGED <<ekran, elementy, kartki, rusza, word, praca>>

KartkiUlozone ==
  /\ kartki = "ukladaja"
  /\ kartki' = "gotowe"
  /\ rusza' = IF zlecenie = "brak" THEN rusza ELSE rusza \cup {zlecenie}
  /\ zlecenie' = "brak"
  /\ skutek' = IF zlecenie = "brak" \/ zlecenie \in rusza' THEN "nic" ELSE "zgubione zlecenie"
  /\ UNCHANGED <<ekran, elementy, wybieraPdf, word, praca>>

RuszaZlecenie ==
  /\ \E co \in rusza : rusza' = rusza \ {co} /\ Zlec(co)
  /\ UNCHANGED <<ekran, elementy, kartki, word, praca>>

ZmieniaszZakres ==
  /\ "zakres" \in Ruchy
  /\ kartki = "gotowe"
  /\ wybieraPdf = "nie"
  /\ word = "nie" \/ Niecierpliwie
  /\ KartkiPoZmianie(FALSE)
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, praca>>

AgentZmieniaDokument ==
  /\ "zmiana agenta" \in Ruchy
  /\ dok \in {"rama", "belka", "z pliku"}
  /\ kartki # "brak"
  /\ KartkiPoZmianie(FALSE)
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, praca>>

ZamykaszKartki ==
  /\ kartki # "brak"
  /\ wybieraPdf = "nie"
  /\ (word = "nie" /\ rusza = {}) \/ Niecierpliwie
  /\ kartki' = "brak"
  /\ zlecenie' = "brak"
  /\ word' = IF word = "nie" THEN "nie" ELSE "po zmianie"
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, rusza, wybieraPdf, praca>>

WybieraszMiejsceNaPdf ==
  /\ wybieraPdf # "nie"
  /\ wybieraPdf' = "nie"
  /\ skutek' = IF wybieraPdf = "tak" /\ kartki = "gotowe" THEN "pdf" ELSE "pdf inny niz podglad"
  /\ UNCHANGED <<ekran, elementy, kartki, zlecenie, rusza, word, praca>>

RezygnujeszZPdf ==
  /\ wybieraPdf # "nie"
  /\ wybieraPdf' = "nie"
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, zlecenie, rusza, word, praca>>

KlikaszWord ==
  /\ "word" \in Ruchy
  /\ kartki = "gotowe"
  /\ word = "nie"
  /\ word' = IF kartki = "gotowe" THEN "zapisuje" ELSE "po zmianie"
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, zlecenie, rusza, wybieraPdf, praca>>

WordZapisany ==
  /\ word # "nie"
  /\ word' = "nie"
  /\ skutek' = IF word = "zapisuje" THEN "word" ELSE "word zlepiony"
  /\ UNCHANGED <<ekran, elementy, kartki, zlecenie, rusza, wybieraPdf, praca>>

Osobne == {"belka", "slup", "stopa"}
Nastepny(d) == IF d = "belka" THEN "slup" ELSE "stopa"
Poprzedni(d) == IF d = "slup" THEN "belka" ELSE "slup"
WracaDoPoprzedniego == dok \in {"slup", "stopa"} /\ idzie = Poprzedni(dok)

NaOsobnym ==
  /\ "osobne" \in Ruchy
  /\ dok \in Osobne
  /\ strona = "dokument"
  /\ kartki = "brak"
  /\ pytanieO = "nic"

ZmieniaszOsobny ==
  /\ NaOsobnym
  /\ \/ idzie = "nigdzie" /\ ~mojaWDrodze /\ dok \notin niezapisane
     \/ Niecierpliwie /\ ~ruszono /\ (mojaWDrodze \/ (idzie # "nigdzie" /\ (probaPisze \/ ~WracaDoPoprzedniego)))
  /\ niezapisane' = niezapisane \cup {dok}
  /\ odlozone' = odlozone \ {dok}
  /\ ruszono' = (idzie # "nigdzie" \/ mojaWDrodze)
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, naLiscie, idzie, probaPisze, mojaWDrodze, pytanieO, zPowrotem, wyszedl>>

OsobnyZapisujeSieWTle ==
  /\ NaOsobnym
  /\ idzie = "nigdzie"
  /\ ~mojaWDrodze
  /\ dok \in niezapisane
  /\ \/ niezapisane' = niezapisane \ {dok} /\ naLiscie' = naLiscie \cup {dok} /\ pytanieO' = "nic"
     \/ "drugie okno" \in Ruchy /\ dok \in naLiscie /\ UNCHANGED <<niezapisane, naLiscie>> /\ pytanieO' = dok
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, odlozone, idzie, probaPisze, ruszono, mojaWDrodze, zPowrotem, wyszedl>>

Ruszasz(dokad) ==
  /\ NaOsobnym
  /\ idzie = "nigdzie"
  /\ ~mojaWDrodze
  /\ idzie' = dokad
  /\ probaPisze' = (dok \in niezapisane)
  /\ ruszono' = FALSE
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, niezapisane, naLiscie, odlozone, mojaWDrodze, pytanieO, zPowrotem, wyszedl>>

OtwieraszObok == dok \in {"belka", "slup"} /\ Ruszasz(Nastepny(dok))
WracaszZOsobnego == dok \in {"slup", "stopa"} /\ Ruszasz(Poprzedni(dok))

WchodziNaEkran ==
  /\ dok' = idzie
  /\ idzie' = "nigdzie"
  /\ widok' = IF WracaDoPoprzedniego THEN zPowrotem[idzie] ELSE "3d"
  /\ zPowrotem' = IF WracaDoPoprzedniego THEN zPowrotem ELSE [zPowrotem EXCEPT ![dok] = widok]
  /\ wyszedl' = IF WracaDoPoprzedniego THEN wyszedl ELSE [wyszedl EXCEPT ![dok] = widok]
  /\ skutek' = IF WracaDoPoprzedniego /\ widok' # wyszedl[idzie] THEN "osobny oddal inny widok" ELSE "nic"
  /\ probaPisze' = FALSE
  /\ ruszono' = FALSE

ZapisujeJeszczeRaz ==
  /\ probaPisze' = (dok \in niezapisane)
  /\ ruszono' = FALSE
  /\ skutek' = "nic"
  /\ UNCHANGED <<dok, widok, idzie, niezapisane, odlozone, zPowrotem, wyszedl>>

NowyBezPracy(d) == IF WracaDoPoprzedniego THEN {} ELSE {d}

ZapisanyPrzedPrzejsciem ==
  /\ idzie # "nigdzie"
  /\ pytanieO = "nic"
  /\ ~mojaWDrodze
  /\ IF ruszono
     THEN ZapisujeJeszczeRaz /\ naLiscie' = IF probaPisze THEN naLiscie \cup {dok} ELSE naLiscie
     ELSE /\ WchodziNaEkran
          /\ niezapisane' = niezapisane \ ((IF ruszono THEN {} ELSE {dok}) \cup NowyBezPracy(idzie))
          /\ odlozone' = odlozone \ NowyBezPracy(idzie)
          /\ naLiscie' = ((naLiscie \cup (niezapisane \cap {dok})) \ NowyBezPracy(idzie)) \cup ({idzie} \cap {"stopa"})
  /\ UNCHANGED <<strona, elementy, druk, mojaWDrodze, pytanieO>>

NieMaDokadZapisac ==
  /\ "bez serwera" \in Ruchy
  /\ idzie # "nigdzie"
  /\ pytanieO = "nic"
  /\ ~mojaWDrodze
  /\ probaPisze
  /\ IF ruszono
     THEN ZapisujeJeszczeRaz
     ELSE /\ WchodziNaEkran
          /\ niezapisane' = niezapisane \ NowyBezPracy(idzie)
          /\ odlozone' = (odlozone \cup {dok}) \ NowyBezPracy(idzie)
  /\ naLiscie' = IF ruszono THEN naLiscie ELSE naLiscie \ NowyBezPracy(idzie)
  /\ UNCHANGED <<strona, elementy, druk, mojaWDrodze, pytanieO>>

MaNowszaWersje ==
  /\ "drugie okno" \in Ruchy
  /\ idzie # "nigdzie"
  /\ pytanieO = "nic"
  /\ ~mojaWDrodze
  /\ probaPisze
  /\ dok \in naLiscie
  /\ pytanieO' = dok
  /\ idzie' = IF WracaDoPoprzedniego THEN idzie ELSE "nigdzie"
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, niezapisane, naLiscie, odlozone, probaPisze, ruszono, mojaWDrodze, zPowrotem, wyszedl>>

ZostawiaszSwoja ==
  /\ pytanieO # "nic"
  /\ pytanieO' = "nic"
  /\ mojaWDrodze' = TRUE
  /\ ruszono' = FALSE
  /\ skutek' = IF dok = pytanieO THEN "nic" ELSE "zapisany w cudzym miejscu"
  /\ UNCHANGED <<ekran, elementy, druk, niezapisane, naLiscie, odlozone, idzie, probaPisze, zPowrotem, wyszedl>>

PoZapisieMojej ==
  /\ mojaWDrodze' = FALSE
  /\ probaPisze' = (idzie # "nigdzie" /\ dok \in niezapisane')
  /\ ruszono' = (ruszono /\ idzie # "nigdzie")
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, naLiscie, odlozone, idzie, zPowrotem, wyszedl>>

MojaZapisana ==
  /\ mojaWDrodze
  /\ pytanieO' = pytanieO
  /\ niezapisane' = IF ruszono THEN niezapisane ELSE niezapisane \ {dok}
  /\ IF idzie = "nigdzie" \/ ruszono
     THEN PoZapisieMojej
     ELSE /\ WchodziNaEkran
          /\ mojaWDrodze' = FALSE
          /\ UNCHANGED <<strona, elementy, druk, naLiscie, odlozone>>

MojaZnowuPrzegrywa ==
  /\ "drugie okno" \in Ruchy
  /\ mojaWDrodze
  /\ niezapisane' = niezapisane
  /\ pytanieO' = dok
  /\ PoZapisieMojej

BierzeszNowsza ==
  /\ pytanieO # "nic"
  /\ pytanieO' = "nic"
  /\ niezapisane' = niezapisane \ {pytanieO}
  /\ dok' = pytanieO
  /\ widok' = IF pytanieO = "belka" THEN widok ELSE "3d"
  /\ probaPisze' = FALSE
  /\ ruszono' = FALSE
  /\ skutek' = "nic"
  /\ UNCHANGED <<strona, elementy, druk, naLiscie, odlozone, idzie, mojaWDrodze, zPowrotem, wyszedl>>

Next ==
  \/ ZaczynaszPustaKartke
  \/ WybieraszBelke
  \/ RysujeszPret
  \/ Cofasz
  \/ CofaszPodKartkami
  \/ OtwieraszPlik
  \/ ZmieniaszZakladke
  \/ OtwieraszRygielZRysunku
  \/ KameraDojezdza
  \/ OtwieraszRygielZTabeli
  \/ OtwieraszSlupZRamy
  \/ OtwieraszSlupZRygla
  \/ OtwieraszStopeZTabeli
  \/ OtwieraszStopeZeSlupa
  \/ WchodziszDoObrony
  \/ WychodziszZObrony
  \/ ZObronyDoRygla
  \/ ZObronyDoSlupa
  \/ ZObronyDoStopy
  \/ AgentOtwieraRygiel
  \/ AgentOtwieraSlup
  \/ AgentOtwieraStope
  \/ WracaszZRygla
  \/ WracaszZeSlupa
  \/ WracaszZeStopy
  \/ OtwieraszKartki
  \/ MenuOtwieraKartki
  \/ KlikaszDrukuj
  \/ MenuZapisujePdf
  \/ KartkiUlozone
  \/ RuszaZlecenie
  \/ ZmieniaszZakres
  \/ AgentZmieniaDokument
  \/ ZamykaszKartki
  \/ WybieraszMiejsceNaPdf
  \/ RezygnujeszZPdf
  \/ KlikaszWord
  \/ WordZapisany
  \/ ZmieniaszOsobny
  \/ OsobnyZapisujeSieWTle
  \/ OtwieraszObok
  \/ WracaszZOsobnego
  \/ ZapisanyPrzedPrzejsciem
  \/ NieMaDokadZapisac
  \/ MaNowszaWersje
  \/ ZostawiaszSwoja
  \/ MojaZapisana
  \/ MojaZnowuPrzegrywa
  \/ BierzeszNowsza

Spec == Init /\ [][Next]_vars

RygielOddajeWidok == skutek # "rygiel oddal inny widok"
SlupOddajeMiejsce == skutek # "slup oddal inne miejsce"
StopaOddajeMiejsce == skutek # "stopa oddala inne miejsce"
StronaOddajeMiejsce == skutek # "strona oddala inne miejsce"
WidacToCoOtwarto == skutek # "otwarty niewidoczny"
OtwartyDokumentZostaje == skutek # "dokument podmieniony" /\ (dok # "rama" => ~pret)
Zostala(d) == d \in niezapisane => dok = d \/ d \in odlozone
BelkaNadSlupemNieGinie == Zostala("belka")
SlupPodBelkaNieGinie == Zostala("slup")
StopaPodSlupemNieGinie == Zostala("stopa")
KazdyDokumentNaSwoimMiejscu == skutek # "zapisany w cudzym miejscu"
OsobnyOddajeWidok == skutek # "osobny oddal inny widok"
NaKartkachOtwartyDokument == kartki # "brak" => NaKartkach = dok
DrukujeszToCoWybrano == kartki # "brak" => dok # "startowa"
DrukCzekaNaKartki == skutek # "druk nieulozony"
ZamkniecieKasujeDruk == kartki = "brak" => zlecenie = "brak"
PoZamknieciuNicSieNieDrukuje == skutek # "druk bez kartek"
PdfJestTymCoWPodgladzie == skutek # "pdf inny niz podglad"
WordJestZJednejWersji == skutek # "word zlepiony"
ZlecenieNieGinie == skutek # "zgubione zlecenie"

====
