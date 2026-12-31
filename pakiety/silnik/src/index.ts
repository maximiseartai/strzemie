export * from './schemat.ts';

export {
  oparta, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, niosace, przegubNadPodpora, rodzajPodpory, rodzajPrzegubu, sztywnosc, trzyma, zamocowana, zPodpora, zPrzegub,
  type IdRodzajuPodpory, type IdRodzajuPrzegubu, type RodzajPodpory, type RodzajPrzegubu,
} from './podpory.ts';

export type * from './wyniki.ts';

export type { Krok as KrokRachunku, Sprawdzenie as SprawdzenieRachunku } from './wyniki.ts';

export {
  NORMY, wgNormy, Z_MECHANIKI, zeZrodlem, type IdNormy, type KrokZeZrodlem as Krok, type SprawdzenieZeZrodlem as Sprawdzenie, type ZeZrodlem, type Zrodlo,
} from './normy.ts';

export {
  bezZrodel, ciag, czlon, droga, krokiDrogi, Liczba, nieDecyduje, podstaw, takze, Wybor, wpisz, wpiszKrotko, zrodlaKroku, zrodlaLiczby, zrodlaWprost,
  type BrakZrodel, type Czlon, type Dane, type Dokument, type Droga, type MiejsceWDokumencie, type PochodzenieLiczby, type Podstawione, type SkadDana, type ZrodlaLiczby, type ZrodloLiczby,
} from './liczba.ts';

export { coZmienia, jestCalkowite, liczbyW, poruszone, taSama, zmienPole } from './co-zmienia.ts';

export { zapamietajRame, type WartoscWRamie, type ZrodlaRamy } from './statyka/zrodla-ramy.ts';

export * from './materialy.ts';

export * from './model.ts';

export * from './przekroj/geometria.ts';

export * from './przekroj/prety.ts';

export { kawalkiPreta, type KawalekPreta, type Zakonczenie } from './przekroj/kawalki.ts';

export * from './przekroj/rury.ts';

export { silyWMiejscu, stacjaPrzy, type Miejsce } from './przekroj/w-miejscu.ts';

export * from './przekroj/rdzen.ts';

export { stanBezRozciagania, type StanBezRozciagania } from './przekroj/bez-rozciagania.ts';

export { charakterystyki, sladPrzekroju, type Charakterystyki } from './przekroj/charakterystyki.ts';

export {
  konturyKlocka, ramkaCalosci, ramkaKlocka, srodekWielokata, wymiaryKlocka, zKlocek, zKsztaltKlocka, zlozKlocki, zPrzekrojZKlockow,
  type Klocek, type KsztaltKlocka, type PrzekrojZKlockow, type RodzajKlocka, type Wklad, type Zlozony,
} from './przekroj/klocki.ts';

export { ulozPunkt, type Kontur, type Krawedz, type Ramka, type XY } from './przekroj/kontur.ts';

export { obrysObszaru, obszarKlockow, type Obszar } from './przekroj/pasma-klockow.ts';

export { jestDwuteownikiem, profil, PROFILE, profileSerii, SERIE, type IdSerii, type Profil } from './przekroj/profile.ts';

export { wskaznikPlastyczny } from './przekroj/wskaznik-plastyczny.ts';

export { ostatni, pierwszy, wymagane } from './wymagane.ts';

export {
  krokiUplastycznienia, momentPrzekroju, rdzenieOdPlastycznego, rdzenSprezysty, sigmaUplastyczniona, uplastycznienie,
  type BrakUplastycznienia, type RdzenPrzyMomencie, type RdzenSprezysty, type Uplastycznienie, type WynikUplastycznienia,
} from './przekroj/uplastycznienie.ts';


export {
  najwiekszaSigma, poleKlockow, przekrojKlockow, punktyDoSprawdzenia, sigmaKlockow, skrajneSigma, tauPoWysokosci, wMaterial, wypadkoweTau, znajdzWymiar,
  type PrzekrojKlockow, type PunktWykresu, type SilyKlockow, type StanKlocka,
} from './przekroj/naprezenia-klockow.ts';

export { krokiRdzenia, osieGlowne, sladKlockow, type KrokRdzenia, type OsieGlowne } from './przekroj/klocki-kroki.ts';

export { krokiPunktuKlockow } from './przekroj/punkt-klockow-kroki.ts';

export { najwiekszeCienkoscienneMPa, wSciancePodMomentemMPa, wzorCienkoscienny, type ScianaOtwarta, type ScianaZamknieta, type WzorCienkoscienny } from './przekroj/cienkoscienne.ts';

export { skrecanieKlockow, type SkrecanieKlockow } from './przekroj/scinanie-klockow.ts';

export { katSkrecenia, type KatSkrecenia } from './przekroj/kat-skrecenia.ts';

export { stanKoncowy, stanPoCzasie, type CoStoi, type MaterialLepkosprezysty, type StanWCzasie } from './przekroj/pelzanie-i-relaksacja.ts';

export { wyprowadzenieEulera, wyprowadzenieMomentuStatycznego } from './przekroj/wyprowadzenia.ts';

export {
  katRownychNaprezen, krokiRownychMomentow, momentPoZmianieOsi, rowneMomenty, skrecanieOdSily, type KatRownychNaprezen, type MomentPoZmianieOsi, type RowneMomenty, type SkrecanieOdSily, type ZmianaOsi,
} from './przekroj/pytania-o-przekroj.ts';

export { krokiWyboczenia, naprezenieKrytyczne, smukloscGraniczna, wyboczenieKlockow, type PretSciskany, type Wyboczenie } from './przekroj/wyboczenie-klockow.ts';

export {
  krokiPytania, mierzonaWielkosc, odwrocWyboczenie, plaszczyznaPytania,
  type PlaszczyznaPytania, type PretPytania, type WarunekWyboczenia, type ZnalezioneWyboczenie,
} from './przekroj/pytanie-wyboczenia.ts';

export { naprezenieHubera, naprezenieTreski, odksztalcenia, type Odksztalcenia } from './przekroj/wytezenie.ts';

export { strefaSciskana, strefaWStacji, type StrefaSciskana } from './przekroj/strefa-sciskana.ts';

export { obrotBelki, podporaWBok, podporyWzdluz, przestrzenBelki, skladowe, trzymanaZBoku, trzymaWBok, type Przestrzen, type Skladowe } from './przekroj/kierunek.ts';

export { NAZWY_POMYLEK, POMYLKI, zPomylka, type BelkaZPomylka, type IdPomylki } from './pomylka/pomylki.ts';

export { skutekPomylki, skutkiPomylek, type SkutekPomylki, type StanBelkiZPomylka, type Werdykt, type WynikPomylki } from './pomylka/skutek.ts';

export { zdanieLiczby, zdanieSkutku } from './pomylka/slowa.ts';

export type { OdcinekDrogi } from './nieliniowa/po-peknieciu.ts';

export { poleScinaneWBok, poleScinaneWPionie } from './przekroj/pole-scinane.ts';

export { uginaSieOdScinania } from './tarcza/czesci.ts';

export * from './domyslne.ts';

export * from './statyka/belka.ts';

export * from './statyka/kombinacje.ts';

export { JEDNAKOWA, type GrupaTrwania, type WagaKombinacji } from './statyka/trwanie.ts';

export { GRANICE, wGranicach, zdanieGranicy, zGranic, type RodzajGranicy, type Zakres as ZakresPola } from './dane/granice.ts';

export * from './dane/oddzialywania.ts';

export { PARAMETRY_LICZONE, type LiczoneW, type ParametrLiczony, type WartoscKrajowa } from './dane/parametry-krajowe.ts';

export {
  CZESC_W_POPRZEK, niPrim, rozrywanie, szerokoscKrzyzulca, WEZLY, wytrzymaloscKrzyzulca, wytrzymaloscWezla, type BetonKratownicy, type BokiWezla, type Nachylenie, type PoleKrzyzulca, type RodzajWezla,
} from './kratownica/index.ts';

export { GATUNKI_KONSTRUKCYJNE, NORMA_MATERIALU, type Drewno, type MaterialElementu, type RodzajMaterialu, type StalKonstrukcyjna, type Zelbet } from './dane/material.ts';

export * from './dane/przyklady.ts';

export * from './analizuj.ts';

export * from './porownanie.ts';

export { nowaPodpora, ukladStatyczny, zmienUklad, type UkladStatyczny, type UkladZmienny, type ZmianaUkladu } from './statyka/niezmiennosc.ts';

export { sztywnoscPodciagu, sztywnoscSlupa, type DwieSztywnosci, type Podciag, type Slup } from './statyka/sztywnosc-podpory.ts';

export { przesloWMiejscu, type BladStatyki } from './statyka/uklad.ts';

export {
  liniaWplywu, najgorszeUstawienie, podSilaJednostkowa, rzedna, wynikZLinii,
  type LiniaWplywu, type OdcinekLinii, type PodSila, type Ustawienie, type WielkoscWplywu,
} from './statyka/linie-wplywu.ts';

export { silyWPrzedzialach, wspolczynniki, wzorPrzedzialu, type Przedzial } from './statyka/sily-w-przedzialach.ts';

export { ukladPrzesel, type PrzesloWUkladzie } from './statyka/uklad-przesel.ts';

export { type StrefaPodpory } from './statyka/moment-podporowy.ts';

export { zasiegPodwieszenia_m } from './sgn/podwieszenie.ts';

export { nachodzacePodpory, oparcieWModelu, oparcieWPlycie, oparcieWProjekcie, type Oparcie } from './oparcie.ts';

export { rozpietosciPrzesel, type RozpietoscPrzesla } from './statyka/rozpietosc.ts';

export { szerokosciWspolpracujace, type PolowyPlyty, type SzerokoscWMiejscu } from './przekroj/szerokosc-polki.ts';

export { silyZTablic, wspolczynnikiTablic, type SilyZTablic, type WierszTablic } from './statyka/tablice.ts';


export { ukladKrokami, type UkladKrokami } from './statyka/reakcje-krokami.ts';

export { najwiecejPretow, type Sklad } from './sgn/wspolne.ts';

export { bezWymiarowania, miejscaWymiarowania, wymiarujZginanie, zginaWBok, type DanaWymiarowania, type MiejsceWymiarowania, type Podejscie, type SilyWMiejscu, type Wymiarowanie } from './sgn/wymiarowanie.ts';

export {
  bezProjektuStrzemion, zaprojektujStrzemiona, type MiejsceScinania, type ProjektStrzemion, type StanStrzemion, type WymiarowanieScinania,
} from './sgn/wymiarowanie-scinania.ts';

export {
  bezWymiarowWstepnych, momentDoWymiarow, propozycjeWymiarow, PROPORCJA, RO_EKONOMICZNE, wymiaryWstepne, type WymiaryWstepne,
} from './sgn/wymiary-wstepne.ts';

export { plytaWstepna, slupWstepny, stopaWstepna, type PlytaWstepna, type WymiarWstepny } from './sgn/elementy-wstepne.ts';

export { momentWstepny, zastepczeRownomierne, type MomentWstepny, type ObciazenieWstepne } from './sgn/moment-wstepny.ts';

export { rozrysujPrety, type KoniecGrupy, type PoziomNosnosci, type Rozrysowanie } from './sgn/rozrysowanie.ts';

export { zapasBelki } from './zapas.ts';

export { LUZ_OSI_M, osiePozaPretem, type OsPozaPretem } from './osie-pojazdu.ts';

export { wspolczynnikiMaterialow } from './sgn/sytuacje.ts';

export { decydujacy, najbardziejWytezone, naGranicyBezZapasu } from './decydujacy.ts';

export { dwieDrogi, sredniceZTablicy, type DrogaUproszczona, type DwieDrogi } from './sgu/dwie-drogi.ts';

export { sciankiNaBelce, type Scianki } from './sgu/scianki.ts';

export { mnoznikiOdniesienia, przygotujPrzekrojePoRysach, type PoprawkaPrzypadku, type PrzekrojePoRysach, type PrzygotowanePrzekroje, type StanPoRysach } from './sgu/po-rysach.ts';

export { ugieciaPoLatach, type PrzyrostPoSciankach, type UgieciePoLatach } from './sgu/ugiecia-po-latach.ts';

export { CZASY, ugiecieWCzasie, type CzescWCzasie, type OpcjeCzasu, type UgiecieWCzasie } from './sgu/w-czasie.ts';

export * from './pozar/index.ts';

export { KLASY_TABLIC, type KlasaTablicy } from './pozar/tablice.ts';

export { odlegloscOsiPlyty, odlegloscOsiSlupa, ogienPlyty, ogienSlupa, TABLICA_5_2A, TABLICA_5_8 } from './pozar/plyty-i-slupy.ts';

export { otulinaBelki, otulinaPlyty, otulinaSlupa, type SkladnikiOtuliny } from './otulina.ts';

export * from './strop/index.ts';

export { naprezeniaStyczne, type SilyPrzekroju } from './sgu/naprezenia-styczne.ts';

export { naprezeniaGlowne, poleNiezarysowane, poleWMiejscu, type NaprezeniaGlowne, type SilyPunktu, type StanPunktu } from './sgu/naprezenia-glowne.ts';

export { fazyPrzekroju, type Faza, type Fazy } from './sgu/fazy.ts';

export { prawoStanu } from './sgu/pola.ts';

export type { PrawoMaterialu } from './sgu/odpowiedz.ts';

export { skrecanieSprezyste, type SkrecanieSprezyste } from './przekroj/skrecanie-sprezyste.ts';

export { nosnoscProby, proba, probaModelu, type WynikNosnosci, type WynikProby } from './nieliniowa/proba.ts';

export { krzywaMK } from './nieliniowa/krzywa-mk.ts';

export * from './zniszczenie/index.ts';

export {
  ileUniesie, ileUniesieIstniejaca, type Niewiadoma, type OdpowiedzIstniejacej, type OdpowiedzObciazenia,
  type Pochodzenie, type Pytanie, type Uniesie,
} from './dopuszczalne.ts';

export { dobierzZbrojenie, type Dobor, type Propozycja, type Zmiana } from './dobor/index.ts';

export type { Element } from './dobor/elementy.ts';

export { miejscaStrzemion, rozstawione, type MiejscaStrzemion } from './strzemiona.ts';

export { wykazStali, type Wykaz } from './wykaz/pozycje.ts';

export { dlugoscCiecia, masaMetra, masaPreta, numerSztuki, zestawienieStali, zlozSpis, type Pozycja, type SpisStali, type Sztuka, type Zestawienie } from './wykaz/spis.ts';

export { zestawienieZbiorcze, type ElementZeStala, type ZestawienieZbiorcze } from './wykaz/zbiorcze.ts';

export { poziomyKrawedzi, rysunekPozycji, type NazwaWarstwy } from './wykaz/kreski.ts';

export { arkuszDxf, type CzescRysunku, type PodzialCzesci, type RodzajCzesci, type RozmiarKartki, type RysunekZbrojenia } from './wykaz/arkusz.ts';

export { rysunekSlupa, wykazSlupa, type OtoczenieSlupa, type RygielPrzySlupie, type WykazSlupa } from './wykaz/slup.ts';

export { rysunekStopy, wykazStopy, zakotwieniePretowSlupa, type SlupNaStopie, type WykazStopy } from './wykaz/stopa.ts';

export type { ZakotwienieStartowe } from './wykaz/startowe.ts';

export { rysunekPlyty, UWAGA_O_PODZIALE, type OpisPlyty, type OtworPlyty, type PasmoPretow, type WarstwaPretow } from './wykaz/rzut.ts';

export { zasieg as zasiegRysunku, type ElementRysunku, type Punkt2 } from './wykaz/dxf.ts';

export { prosty, punktyKsztaltu, wDol10, type Ksztalt } from './wykaz/ksztalt.ts';

export { DLUGOSC_HANDLOWA_MM, zakotwieniePelne } from './wykaz/zaklad.ts';

export { licaPodpor, odLewejNaPrzekroju, rysunekDxf, type SlupPrzyPodporze, type SlupyPodpor } from './wykaz/rysunek.ts';

export * from './roznica/index.ts';

export * from './import/index.ts';

export * from './slup/index.ts';

export * from './plyta/index.ts';

export * from './stopa/index.ts';

export { element as liczbaZTablicy } from './krotki.ts';

export { momentRysujacyPasma, pasmoPoLatach, przekrojPasma, rysaPasma, type MomentyPasma, type OtoczeniePasma, type PasmoZginane, type PoLatach, type PretyRozciagane, type RysaPasma, type WarstwaPasma } from './sgu/pasmo.ts';

export { W_MAX_PL } from './sgu/rysy.ts';

export { scinaniePasma, type PasmoScinane, type PretyNaScinanie, type WynikScinaniaPasma, type ZbrojenieNaScinanie } from './sgn/scinanie-pasma.ts';

export {
  dlugoscKawalka, gruboscBezZbrojenia, K_MAX as K_MAX_PRZEBICIA, najcienszaWystarczajaca, naprezeniaPrzebicia, obwodKrytyczny, potrzebneAswMm2, przebicie, udzialMomentu as udzialMomentuPrzebicia, type BetonPrzebicia, type DanePrzebicia, type Obwod as ObwodKontrolny, type OtworWPlycie, type PoleObciazenia, type PolozeniePola, type PotrzebneZbrojenie, type RzutPlyty,
  type WynikPrzebicia, type ZbrojenieNaPrzebicie,
} from './przebicie/index.ts';

export * from './tensor/index.ts';

export { czegoNieSprawdza, DOCISK_SLUPA, POLACZENIE_ZE_SLUPEM, ZAKOTWIENIE_W_STOPIE, ZAKRES_ELEMENTU, zakresSlupa, type CzegoNieObejmuje, type KazdyMaZakres, type NieObejmuje, type SprawdzanyElement } from './zakres.ts';
