---- MODULE Ekran ----
EXTENDS Naturals, Sequences

CONSTANTS Ruchy, Karty, Wersji

VARIABLES dok, strona, widok, pret, slup, stopa, powrot, wejscie, przedStrona, podjezdza, kartki, wersja, czekaja, budzik, pdf, doZapisania, word, wyszlo, niezapisane, naLiscie, odlozone, idzie, probaPisze, ruszono, mojaWDrodze, pytanieO, zPowrotem, wyszedl, menu, skutek

ekran == <<dok, strona, widok>>
otwarte == <<pret, slup, stopa, powrot, wejscie, przedStrona>>
elementy == <<otwarte, podjezdza>>
druk == <<kartki, wersja, czekaja, budzik, pdf, doZapisania, word>>
praca == <<niezapisane, naLiscie, odlozone, idzie, probaPisze, ruszono, mojaWDrodze, pytanieO, zPowrotem, wyszedl>>
vars == <<ekran, elementy, druk, wyszlo, praca, menu, skutek>>

Miejsce(s, w) == [strona |-> s, widok |-> w]
Zestawienie == Miejsce("dokument", "obliczenia")
Nigdzie == Miejsce("nigdzie", "3d")

Widoczne(d, p, k, f) ==
  IF d # "rama" THEN "dokument"
  ELSE IF p THEN "rygiel"
  ELSE IF k THEN "slup"
  ELSE IF f THEN "stopa"
  ELSE "rysunek"

Widoczny == Widoczne(dok, pret, slup, stopa)

Widac(s, w, co) == [strona |-> s, widok |-> w, co |-> co]
Tu == Widac(strona, widok, Widoczny)
NieWchodzil == Widac("nigdzie", "3d", "nic")

Zakladki(co) == Karty \cap (IF dok = "pusta" \/ co \in {"rysunek", "stopa"} THEN {"3d", "wykresy", "obliczenia"} ELSE {"3d", "wykresy", "proba", "obliczenia"})

ToSamoMiejsce(a, b) == a.strona = b.strona /\ (a.strona = "dokument" => a.widok = b.widok /\ a.co = b.co)

Niecierpliwie == "niecierpliwie" \in Ruchy

NaDokumencie == strona = "dokument" /\ kartki = "brak"

PatrzyNaElement == strona = "dokument" /\ powrot # Nigdzie
WidokBezUkrytego == IF powrot = Nigdzie THEN widok ELSE powrot.widok
PowrotTutaj == IF PatrzyNaElement THEN powrot ELSE Miejsce(strona, WidokBezUkrytego)
PowrotZeStopy == IF PatrzyNaElement /\ slup THEN Zestawienie ELSE PowrotTutaj

WszedlStad(co) ==
  IF strona = "dokument" /\ co = "stopa" /\ Widoczny = "slup" THEN Widac("dokument", "obliczenia", "rysunek")
  ELSE IF strona = "dokument" /\ Widoczny # "rysunek" THEN wejscie
  ELSE Tu

OdwolujePodjazd == podjezdza' = "nic"

Otwiera(co, adres) ==
  /\ pret' = (co = "rygiel")
  /\ slup' = (co = "slup")
  /\ stopa' = (co = "stopa")
  /\ powrot' = adres
  /\ wejscie' = WszedlStad(co)
  /\ przedStrona' = NieWchodzil
  /\ OdwolujePodjazd
  /\ strona' = "dokument"
  /\ wyszlo' = {}
  /\ UNCHANGED <<dok, druk, praca, menu>>

SkutekOtwarcia(co) == IF Widoczne(dok, pret', slup', stopa') = co THEN "nic" ELSE "otwarty niewidoczny"

Wydruk == IF dok = "pusta" THEN "nic" ELSE dok
NaKartkach == Wydruk

Nic == [wersja |-> 0, kliknieta |-> 0, ulozona |-> FALSE, trwa |-> FALSE]

Zamowione(q) == {q[i].co : i \in 1..Len(q)}

RECURSIVE Wykonaj(_, _)
Wykonaj(q, p) ==
  IF q = <<>> \/ kartki' # "gotowe" \/ p.trwa
  THEN [czekaja |-> q, pdf |-> p, wyszlo |-> {}]
  ELSE IF Head(q).co = "druk"
  THEN LET r == Wykonaj(Tail(q), p)
       IN [r EXCEPT !.wyszlo = @ \cup {IF Head(q).wersja = wersja' THEN "druk" ELSE "druk innej wersji"}]
  ELSE [czekaja |-> Tail(q), pdf |-> [wersja |-> wersja', kliknieta |-> Head(q).wersja, ulozona |-> TRUE, trwa |-> TRUE], wyszlo |-> {}]

WykonajNastepne(q, p, dodatkowo) ==
  LET r == Wykonaj(q, p)
  IN /\ czekaja' = r.czekaja
     /\ pdf' = r.pdf
     /\ wyszlo' = r.wyszlo \cup dodatkowo

Odwolane == IF czekaja = <<>> THEN {} ELSE {"zdanie"}

NowaWersja ==
  /\ wersja < Wersji
  /\ wersja' = wersja + 1
  /\ kartki' = "ukladaja"
  /\ czekaja' = <<>>
  /\ budzik' = FALSE
  /\ wyszlo' = Odwolane
  /\ UNCHANGED <<pdf, doZapisania, word>>

PodgladZnika(dodatkowo) ==
  /\ kartki' = "brak"
  /\ czekaja' = <<>>
  /\ budzik' = FALSE
  /\ wyszlo' = Odwolane \cup dodatkowo
  /\ UNCHANGED <<wersja, pdf, doZapisania, word>>

BezMenu == [otwarte |-> FALSE, rosnie |-> FALSE, dopisane |-> FALSE, nacisk |-> <<>>]

RosnacPrzesuwaPozycje == FALSE
ListaZmieniaSieWReku == FALSE

GdzieLezaPozycje == <<RosnacPrzesuwaPozycje /\ menu.rosnie, ListaZmieniaSieWReku /\ menu.dopisane>>

Init ==
  /\ dok = "startowa"
  /\ strona = "nowa"
  /\ widok = "3d"
  /\ pret = FALSE
  /\ slup = FALSE
  /\ stopa = FALSE
  /\ powrot = Nigdzie
  /\ wejscie = NieWchodzil
  /\ przedStrona = NieWchodzil
  /\ podjezdza = "nic"
  /\ kartki = "brak"
  /\ wersja = 0
  /\ czekaja = <<>>
  /\ budzik = FALSE
  /\ pdf = Nic
  /\ doZapisania = <<>>
  /\ word = Nic
  /\ wyszlo = {}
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
  /\ menu = BezMenu
  /\ skutek = "nic"

ZaczynaszPustaKartke ==
  /\ strona = "nowa"
  /\ kartki = "brak"
  /\ dok' = "pusta"
  /\ strona' = "dokument"
  /\ widok' = "3d"
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<elementy, druk, praca, menu>>

WybieraszBelke ==
  /\ "belka" \in Ruchy
  /\ strona = "nowa"
  /\ kartki = "brak"
  /\ dok' = "belka"
  /\ strona' = "dokument"
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<widok, elementy, druk, praca, menu>>

RysujeszPret ==
  /\ dok = "pusta"
  /\ NaDokumencie
  /\ dok' = "rama"
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<strona, widok, elementy, druk, praca, menu>>

NaAdres ==
  /\ strona' = IF strona = "dokument" THEN powrot.strona ELSE strona
  /\ widok' = powrot.widok
  /\ pret' = FALSE
  /\ slup' = FALSE
  /\ stopa' = FALSE
  /\ powrot' = Nigdzie
  /\ wejscie' = NieWchodzil

ElementZnika ==
  /\ przedStrona' = NieWchodzil
  /\ IF powrot = Nigdzie THEN UNCHANGED <<strona, widok, pret, slup, stopa, powrot, wejscie>> ELSE NaAdres

Cofasz ==
  /\ "cofanie" \in Ruchy
  /\ dok = "rama"
  /\ strona \in {"dokument", "obrona"}
  /\ kartki = "brak"
  /\ dok' = "pusta"
  /\ ElementZnika
  /\ OdwolujePodjazd
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<druk, praca, menu>>

CofaszPodKartkami ==
  /\ "menu" \in Ruchy
  /\ dok = "rama"
  /\ kartki # "brak"
  /\ doZapisania = <<>>
  /\ dok' = "pusta"
  /\ PodgladZnika({"zdanie"})
  /\ ElementZnika
  /\ skutek' = "nic"
  /\ UNCHANGED <<podjezdza, praca, menu>>

OtwieraszPlik ==
  /\ "plik" \in Ruchy
  /\ dok \in {"pusta", "rama"}
  /\ IF kartki = "brak" THEN UNCHANGED druk /\ wyszlo' = {} ELSE NowaWersja
  /\ dok' = "z pliku"
  /\ strona' = "dokument"
  /\ pret' = FALSE
  /\ slup' = FALSE
  /\ stopa' = FALSE
  /\ powrot' = Nigdzie
  /\ wejscie' = NieWchodzil
  /\ przedStrona' = NieWchodzil
  /\ OdwolujePodjazd
  /\ skutek' = "nic"
  /\ UNCHANGED <<widok, praca, menu>>

ZmieniaszZakladke ==
  /\ "zakladki" \in Ruchy
  /\ strona \in {"dokument", "obrona"}
  /\ kartki = "brak"
  /\ idzie = "nigdzie"
  /\ ~mojaWDrodze
  /\ pytanieO = "nic"
  /\ \E w \in Zakladki(Widoczny) : (w # widok \/ strona # "dokument") /\ widok' = w
  /\ strona' = "dokument"
  /\ przedStrona' = NieWchodzil
  /\ OdwolujePodjazd
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<dok, pret, slup, stopa, powrot, wejscie, druk, praca, menu>>

Podjezdza(co) ==
  /\ NaDokumencie
  /\ Widoczny = "rysunek"
  /\ widok = "3d"
  /\ podjezdza = "nic"
  /\ podjezdza' = co
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, otwarte, druk, praca, menu>>

OtwieraszRygielZRysunku == "rygiel" \in Ruchy /\ Podjezdza("rygiel")
OtwieraszSlupZRysunku == "slup" \in Ruchy /\ Podjezdza("slup")

DalejPatrzyNaRysunek == dok = "rama" /\ NaDokumencie /\ Widoczny = "rysunek" /\ widok = "3d"

KameraDojezdza ==
  /\ podjezdza # "nic"
  /\ Otwiera(podjezdza, PowrotTutaj)
  /\ widok' = "3d"
  /\ skutek' = IF DalejPatrzyNaRysunek THEN SkutekOtwarcia(podjezdza) ELSE "podjazd zabral ekran"

ZTabeli == NaDokumencie /\ Widoczny = "rysunek" /\ widok = "obliczenia"

OtwieraszRygielZTabeli ==
  /\ "tabela" \in Ruchy
  /\ ZTabeli
  /\ Otwiera("rygiel", Miejsce(strona, widok))
  /\ widok' = "3d"
  /\ skutek' = SkutekOtwarcia("rygiel")

OtwieraszSlupZTabeli ==
  /\ "slup" \in Ruchy
  /\ ZTabeli
  /\ Otwiera("slup", PowrotTutaj)
  /\ widok' = "3d"
  /\ skutek' = SkutekOtwarcia("slup")

OtwieraszSlupZRygla ==
  /\ "slup" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "rygiel"
  /\ Otwiera("slup", PowrotTutaj)
  /\ widok' = "3d"
  /\ skutek' = SkutekOtwarcia("slup")

OtwieraszStopeZTabeli ==
  /\ "stopa" \in Ruchy
  /\ ZTabeli
  /\ Otwiera("stopa", PowrotZeStopy)
  /\ widok' = "3d"
  /\ skutek' = SkutekOtwarcia("stopa")

OtwieraszStopeZeSlupa ==
  /\ "stopa" \in Ruchy
  /\ NaDokumencie
  /\ Widoczny = "slup"
  /\ Otwiera("stopa", PowrotZeStopy)
  /\ widok' = "3d"
  /\ skutek' = SkutekOtwarcia("stopa")

WchodziszDoObrony ==
  /\ "obrona" \in Ruchy
  /\ NaDokumencie
  /\ dok = "rama"
  /\ strona' = "obrona"
  /\ przedStrona' = Tu
  /\ OdwolujePodjazd
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<dok, widok, pret, slup, stopa, powrot, wejscie, druk, praca, menu>>

WychodziszZObrony ==
  /\ strona = "obrona"
  /\ kartki = "brak"
  /\ strona' = "dokument"
  /\ widok' = widok
  /\ przedStrona' = NieWchodzil
  /\ skutek' = IF przedStrona = NieWchodzil \/ ToSamoMiejsce(przedStrona, Widac(strona', widok', Widoczny)) THEN "nic" ELSE "strona oddala inne miejsce"
  /\ wyszlo' = {}
  /\ UNCHANGED <<dok, pret, slup, stopa, powrot, wejscie, podjezdza, druk, praca, menu>>

ZObrony(co, adres) ==
  /\ dok = "rama"
  /\ strona = "obrona"
  /\ kartki = "brak"
  /\ Otwiera(co, adres)
  /\ widok' = "obliczenia"
  /\ skutek' = SkutekOtwarcia(co)

ZObronyDoRygla == "obrona" \in Ruchy /\ ZObrony("rygiel", PowrotTutaj)
ZObronyDoSlupa == "obrona" \in Ruchy /\ ZObrony("slup", PowrotTutaj)
ZObronyDoStopy == "obrona" \in Ruchy /\ ZObrony("stopa", PowrotZeStopy)

Agent(co, adres) ==
  /\ "agent" \in Ruchy
  /\ dok = "rama"
  /\ kartki = "brak"
  /\ Otwiera(co, adres)
  /\ widok' = "3d"
  /\ skutek' = SkutekOtwarcia(co)

AgentOtwieraRygiel == dok = "rama" /\ Agent("rygiel", PowrotTutaj)
AgentOtwieraSlup == dok = "rama" /\ Agent("slup", PowrotTutaj)
AgentOtwieraStope == ~stopa /\ Agent("stopa", PowrotZeStopy)

AgentPokazujeOtwartaStope ==
  /\ "agent" \in Ruchy
  /\ Widoczny = "stopa"
  /\ kartki = "brak"
  /\ strona' = "dokument"
  /\ przedStrona' = NieWchodzil
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<dok, widok, pret, slup, stopa, powrot, wejscie, podjezdza, druk, praca, menu>>

Wraca(zle) ==
  /\ NaAdres
  /\ skutek' = IF ToSamoMiejsce(wejscie, Widac(strona', widok', Widoczne(dok, pret', slup', stopa'))) THEN "nic" ELSE zle
  /\ wyszlo' = {}
  /\ UNCHANGED <<dok, przedStrona, podjezdza, druk, praca, menu>>

WracaszZRygla == NaDokumencie /\ Widoczny = "rygiel" /\ Wraca("rygiel oddal inny widok")
WracaszZeSlupa == NaDokumencie /\ Widoczny = "slup" /\ Wraca("slup oddal inne miejsce")
WracaszZeStopy == NaDokumencie /\ Widoczny = "stopa" /\ Wraca("stopa oddala inne miejsce")

OtwieraszKartki ==
  /\ kartki = "brak"
  /\ OdwolujePodjazd
  /\ skutek' = "nic"
  /\ IF strona = "nowa" \/ Wydruk = "nic"
     THEN /\ kartki' = "brak"
          /\ wyszlo' = {"zdanie"}
     ELSE /\ kartki' = "ukladaja"
          /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, otwarte, wersja, czekaja, budzik, pdf, doZapisania, word, praca, menu>>

KlikaszDrukujWNaglowku == "druk" \in Ruchy /\ strona # "nowa" /\ Wydruk # "nic" /\ OtwieraszKartki
MenuDrukuje == "menu" \in Ruchy /\ OtwieraszKartki

Zlecasz(co) ==
  /\ kartki # "brak"
  /\ co \notin Zamowione(czekaja)
  /\ doZapisania = <<>>
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, wersja, budzik, doZapisania, word, praca, menu>>
  /\ WykonajNastepne(Append(czekaja, [co |-> co, wersja |-> wersja]), pdf, {})

KlikaszDrukuj == "druk" \in Ruchy /\ Zlecasz("druk")
ZapisujeszPdf == "pdf" \in Ruchy /\ Zlecasz("pdf")

KartkiUlozone ==
  /\ kartki = "ukladaja"
  /\ kartki' = "gotowe"
  /\ budzik' = TRUE
  /\ wyszlo' = {}
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, wersja, czekaja, pdf, doZapisania, word, praca, menu>>

RuszajaZlecenia ==
  /\ budzik
  /\ budzik' = FALSE
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, wersja, doZapisania, word, praca, menu>>
  /\ WykonajNastepne(czekaja, pdf, {})

PdfWPamieci ==
  /\ pdf.trwa
  /\ doZapisania' = Append(doZapisania, [pdf EXCEPT !.trwa = FALSE])
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, wersja, budzik, word, praca, menu>>
  /\ WykonajNastepne(czekaja, Nic, {})

WybieraszMiejsceNaPdf ==
  /\ doZapisania # <<>>
  /\ doZapisania' = Tail(doZapisania)
  /\ wyszlo' = {IF Head(doZapisania).wersja = Head(doZapisania).kliknieta /\ Head(doZapisania).ulozona THEN "pdf" ELSE "pdf inny niz podglad"}
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, wersja, czekaja, budzik, pdf, word, praca, menu>>

RezygnujeszZPdf ==
  /\ doZapisania # <<>>
  /\ doZapisania' = Tail(doZapisania)
  /\ wyszlo' = {}
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, wersja, czekaja, budzik, pdf, word, praca, menu>>

ZmieniaszZakres ==
  /\ "zakres" \in Ruchy
  /\ kartki # "brak"
  /\ doZapisania = <<>>
  /\ NowaWersja
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, praca, menu>>

AgentZmieniaDokument ==
  /\ "zmiana agenta" \in Ruchy
  /\ dok \in {"rama", "belka", "z pliku"}
  /\ kartki # "brak"
  /\ NowaWersja
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, praca, menu>>

ZamykaszKartki ==
  /\ kartki # "brak"
  /\ doZapisania = <<>>
  /\ PodgladZnika({})
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, praca, menu>>

KlikaszWord ==
  /\ "word" \in Ruchy
  /\ kartki = "gotowe"
  /\ ~word.trwa
  /\ word' = [wersja |-> wersja, kliknieta |-> wersja, ulozona |-> kartki = "gotowe", trwa |-> TRUE]
  /\ wyszlo' = {}
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, wersja, czekaja, budzik, pdf, doZapisania, praca, menu>>

WordZapisany ==
  /\ word.trwa
  /\ word' = Nic
  /\ wyszlo' = {IF word.wersja = word.kliknieta /\ word.ulozona THEN "word" ELSE "word zlepiony"}
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, kartki, wersja, czekaja, budzik, pdf, doZapisania, praca, menu>>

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
  /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, elementy, druk, menu, naLiscie, idzie, probaPisze, mojaWDrodze, pytanieO, zPowrotem, wyszedl>>

OsobnyZapisujeSieWTle ==
  /\ NaOsobnym
  /\ idzie = "nigdzie"
  /\ ~mojaWDrodze
  /\ dok \in niezapisane
  /\ \/ niezapisane' = niezapisane \ {dok} /\ naLiscie' = naLiscie \cup {dok} /\ pytanieO' = "nic"
     \/ "drugie okno" \in Ruchy /\ dok \in naLiscie /\ UNCHANGED <<niezapisane, naLiscie>> /\ pytanieO' = dok
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, elementy, druk, menu, odlozone, idzie, probaPisze, ruszono, mojaWDrodze, zPowrotem, wyszedl>>

Ruszasz(dokad) ==
  /\ NaOsobnym
  /\ idzie = "nigdzie"
  /\ ~mojaWDrodze
  /\ idzie' = dokad
  /\ probaPisze' = (dok \in niezapisane)
  /\ ruszono' = FALSE
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, elementy, druk, menu, niezapisane, naLiscie, odlozone, mojaWDrodze, pytanieO, zPowrotem, wyszedl>>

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
  /\ wyszlo' = {}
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
  /\ wyszlo' = {}
  /\ UNCHANGED <<strona, elementy, druk, menu, mojaWDrodze, pytanieO>>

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
  /\ wyszlo' = {}
  /\ UNCHANGED <<strona, elementy, druk, menu, mojaWDrodze, pytanieO>>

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
  /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, elementy, druk, menu, niezapisane, naLiscie, odlozone, probaPisze, ruszono, mojaWDrodze, zPowrotem, wyszedl>>

ZostawiaszSwoja ==
  /\ pytanieO # "nic"
  /\ pytanieO' = "nic"
  /\ mojaWDrodze' = TRUE
  /\ ruszono' = FALSE
  /\ skutek' = IF dok = pytanieO THEN "nic" ELSE "zapisany w cudzym miejscu"
  /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, elementy, druk, menu, niezapisane, naLiscie, odlozone, idzie, probaPisze, zPowrotem, wyszedl>>

PoZapisieMojej ==
  /\ mojaWDrodze' = FALSE
  /\ probaPisze' = (idzie # "nigdzie" /\ dok \in niezapisane')
  /\ ruszono' = (ruszono /\ idzie # "nigdzie")
  /\ skutek' = "nic"
  /\ wyszlo' = {}
  /\ UNCHANGED <<ekran, elementy, druk, menu, naLiscie, odlozone, idzie, zPowrotem, wyszedl>>

MojaZapisana ==
  /\ mojaWDrodze
  /\ pytanieO' = pytanieO
  /\ niezapisane' = IF ruszono THEN niezapisane ELSE niezapisane \ {dok}
  /\ IF idzie = "nigdzie" \/ ruszono
     THEN PoZapisieMojej
     ELSE /\ WchodziNaEkran
          /\ mojaWDrodze' = FALSE
          /\ wyszlo' = {}
  /\ UNCHANGED <<strona, elementy, druk, menu, naLiscie, odlozone>>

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
  /\ wyszlo' = {}
  /\ UNCHANGED <<strona, elementy, druk, menu, naLiscie, odlozone, idzie, mojaWDrodze, zPowrotem, wyszedl>>

RuchWMenu ==
  /\ "menu belki" \in Ruchy
  /\ NaDokumencie
  /\ dok = "rama"
  /\ wyszlo' = {}

OtwieraszMenu ==
  /\ RuchWMenu
  /\ ~menu.otwarte
  /\ menu.nacisk = <<>>
  /\ menu' = [BezMenu EXCEPT !.otwarte = TRUE, !.rosnie = TRUE]
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, praca>>

MenuUroslo ==
  /\ RuchWMenu
  /\ "szybko" \in Ruchy \/ menu.nacisk = <<>>
  /\ menu.rosnie
  /\ menu' = [menu EXCEPT !.rosnie = FALSE]
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, praca>>

AgentDopisujePozycje ==
  /\ "agent w menu" \in Ruchy
  /\ RuchWMenu
  /\ menu.otwarte
  /\ ~menu.dopisane
  /\ menu' = [menu EXCEPT !.dopisane = TRUE]
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, praca>>

NaciskaszPozycje ==
  /\ RuchWMenu
  /\ menu.otwarte
  /\ menu.nacisk = <<>>
  /\ menu' = [menu EXCEPT !.nacisk = GdzieLezaPozycje]
  /\ skutek' = "nic"
  /\ UNCHANGED <<ekran, elementy, druk, praca>>

PuszczaszPozycje ==
  /\ RuchWMenu
  /\ menu.nacisk # <<>>
  /\ IF menu.otwarte /\ menu.nacisk = GdzieLezaPozycje
     THEN /\ strona' = "obrona"
          /\ przedStrona' = Tu
          /\ menu' = BezMenu
          /\ skutek' = "nic"
          /\ UNCHANGED <<dok, widok, pret, slup, stopa, powrot, wejscie, podjezdza, druk, praca>>
     ELSE /\ menu' = [menu EXCEPT !.nacisk = <<>>]
          /\ skutek' = "klikniecie przepadlo"
          /\ UNCHANGED <<ekran, elementy, druk, praca>>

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
  \/ OtwieraszSlupZRysunku
  \/ OtwieraszSlupZTabeli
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
  \/ AgentPokazujeOtwartaStope
  \/ WracaszZRygla
  \/ WracaszZeSlupa
  \/ WracaszZeStopy
  \/ KlikaszDrukujWNaglowku
  \/ MenuDrukuje
  \/ KlikaszDrukuj
  \/ ZapisujeszPdf
  \/ KartkiUlozone
  \/ RuszajaZlecenia
  \/ PdfWPamieci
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
  \/ OtwieraszMenu
  \/ MenuUroslo
  \/ AgentDopisujePozycje
  \/ NaciskaszPozycje
  \/ PuszczaszPozycje

Spec == Init /\ [][Next]_vars

RygielOddajeWidok == skutek # "rygiel oddal inny widok"
SlupOddajeMiejsce == skutek # "slup oddal inne miejsce"
StopaOddajeMiejsce == skutek # "stopa oddala inne miejsce"
StronaOddajeMiejsce == skutek # "strona oddala inne miejsce"
WidacToCoOtwarto == skutek # "otwarty niewidoczny"
PodjazdNieZabieraEkranu == skutek # "podjazd zabral ekran"
ZakladkaIstnieje == strona = "dokument" => widok \in Zakladki(Widoczny)
OtwartyDokumentZostaje == dok # "rama" => ~pret /\ ~slup /\ ~stopa
KlikniecieWMenuCosRobi == skutek # "klikniecie przepadlo"
Zostala(d) == d \in niezapisane => dok = d \/ d \in odlozone
BelkaNadSlupemNieGinie == Zostala("belka")
SlupPodBelkaNieGinie == Zostala("slup")
StopaPodSlupemNieGinie == Zostala("stopa")
KazdyDokumentNaSwoimMiejscu == skutek # "zapisany w cudzym miejscu"
OsobnyOddajeWidok == skutek # "osobny oddal inny widok"
NaKartkachOtwartyDokument == kartki # "brak" => NaKartkach = dok
DrukujeszToCoWybrano == kartki # "brak" => dok # "startowa"
Wydrukowano == wyszlo \cap {"druk", "druk innej wersji"} # {}
DrukCzekaNaKartki == Wydrukowano => kartki # "ukladaja"
PoZamknieciuNicSieNieDrukuje == Wydrukowano => kartki # "brak"
DrukujeszToCoKliknieto == "druk innej wersji" \notin wyszlo
ZamkniecieKasujeDruk == kartki = "brak" => czekaja = <<>>
PdfJestTymCoWPodgladzie == "pdf inny niz podglad" \notin wyszlo
WordJestZJednejWersji == "word zlepiony" \notin wyszlo
ZlecenieNieGinie == [][\A co \in Zamowione(czekaja) : co \in Zamowione(czekaja') \/ (co = "pdf" /\ pdf'.trwa) \/ {co, "zdanie"} \cap wyszlo' # {}]_vars

====
