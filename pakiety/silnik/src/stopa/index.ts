/**
 * Stopa fundamentowa i ława według PN-EN 1997-1 i PN-EN 1992-1-1: od sił ze słupa przez naprężenia pod stopą i nośność gruntu do zbrojenia
 * i przebicia. `policzStope` liczy wszystko, co pokazuje ekran, `krokiStopy` opisuje to krok po kroku, a `dobierzStope` szuka najmniejszej.
 */
export {
  KIERUNKI_STOPY, OPCJE_STOPY, SILY_ZEROWE, silyZReakcji, WSPOLCZYNNIKI_GRUNTU_PL, wymiarySlupa, wysokosc as wysokoscStopy, zGrunt, zKsztaltStopy, zOpcjeStopy, zStopa, zWspolczynnikiGruntu, zZestawSilStopy,
  type CzescStopy, type DaneStopy, type Grunt, type KierunekStopy, type OpcjeStopy, type RozdzialStopy, type SilyStopy, type Stopa, type WspolczynnikiGruntu, type ZestawSilStopy,
} from './dane.ts';
export { dobierzPretyStopy, dobierzStope, OPCJE_DOBORU_STOPY, type DoborStopy, type OpcjeDoboruStopy } from './dobor.ts';
export type { NosnoscGruntu, PodanyOpor, Przesuw } from './grunt.ts';
export { krokiStopy } from './kroki.ts';
export { ciezarStopy } from './obciazenia.ts';
export type { CiezarStopy, KombinacjaStopy, StanPodstawy, WypadkowaPodstawy } from './obciazenia.ts';
export { policzStope, type Najgorszy, type WynikGruntu, type WynikStopy } from './ocena.ts';
export { dociskPodstawy, type Docisk, type ObrysyPodstawy } from './docisk.ts';

export {
  krokiNacisku, krokiNajwezszej, krokiSilZNaprezen, naciskFundamentu, najwezszaPodstawa, silyZNaprezen,
  type BrylaNadPodstawa, type FundamentZBryl, type NaciskFundamentu, type NajwezszaPodstawa, type NaprezeniaNaKrawedziach, type SilaNaFundamencie, type SilyZNaprezen, type SkladnikNacisku,
} from './fundament-z-bryl.ts';

export { odporGruntu, poleEfektywne, type Odpor, type PoleEfektywne } from './odpor.ts';
export { przytnij, wartosc as naciskW, type PunktRzutu, type RozkladNacisku } from './pole.ts';

export { liniaObwodu, najdalszyObwod, przebicieNaObwodzie, type ObwodPrzebicia, type PrzebicieStopy } from './przebicie.ts';

export type { Podparcie, PretyKierunku } from './przekroje.ts';
export type { ZakotwienieStopy } from './zakotwienie.ts';

export type { RysaStopy, RysyStopy } from './rysy.ts';

export { ileStrzemion, type WynikPolaczenia } from './polaczenie.ts';

export type { DociskSlupa, Rozszczepienie, SlupNaStopie, StrzemionaStartowe, StykSlupa, ZakladPretaSlupa, ZakotwieniePretaSlupa } from './slup-na-stopie.ts';

export type { ScinanieStopy, Wspornik, ZginanieStopy } from './zginanie.ts';

export { PRZEMARZANIE_W_MIEJSCOWOSCIACH, GLEBOKOSCI_PRZEMARZANIA, type GlebokoscPrzemarzania, type Przemarzanie } from './przemarzanie.ts';

export { GRUNTY, RODZAJE_GRUNTU, zProfilGruntu, type ProfilGruntu, type RodzajGruntu, type WarstwaGruntu } from './profil.ts';

export { cisnienieWody, naprezenieEfektywne, numerWarstwyPod, podlozeStopy, type Podloze, type WarstwaPodloza } from './podloze.ts';

export type { FundamentZastepczy, NosnoscWarstwy } from './slabsza.ts';

export { domyslnaGrupa, KONSOLIDACJA, maTablice, nazwaStanu, odczytajZTablic, parametryZTablic, WILGOTNOSC, zTablic, type ParametryZTablic } from './z-tablic.ts';

export type { GruntPrzyjety, PrzyjetaWarstwa } from './grunt-przyjety.ts';

export { rozkladPodSztywna, type OsiadanieStopy, type Warstewka } from './osiadanie.ts';

export { rodzajSprawdzenia, zakresStopy, type IdSprawdzeniaStopy, type RodzajSprawdzeniaStopy, type SprawdzenieStopy } from './zakres.ts';

export { sredniPromien, sumaSil } from './skrecanie.ts';
