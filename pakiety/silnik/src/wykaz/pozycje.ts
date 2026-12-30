/**
 * Wykaz stali: każdy pręt i strzemię belki z kształtem, długością i masą.
 *
 * Położenia prętów pochodzą z modelu, a miejsca strzemion ze `strzemiona.ts`, czyli te same, które sprawdzają warunki. Model kończy belkę w osi podpory
 * albo w licu ściany, a prawdziwy pręt idzie dalej, więc dodajemy to, co wchodzi w podporę, zagięcia i zakłady.
 */
import { analizuj } from '../analizuj.ts';
import { zaokraglijX, type Model } from '../model.ts';
import { trzyma, zamocowana } from '../podpory.ts';
import type { KawalekPreta } from '../przekroj/kawalki.ts';
import { strzemionaPolek, strzemionaSrodnikow, type Punkt, type Strona } from '../przekroj/geometria.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { GatunekStali, GrupaPretow, Podpora, Projekt } from '../schemat.ts';
import { pl } from '../sgn/wspolne.ts';
import { DLUGOSC_HANDLOWA, daSieNaZaklad, miejscaZakladow } from '../sgn/zaklady.ts';
import { dlugoscZakotwienia, warunkiGrup } from '../sgn/zakotwienie.ts';
import { dlugoscZaLicem, koniecBelki } from '../sgn/zakotwienie-podpory.ts';
import { koncePrzyPrzegubach, ramiePrzyPrzegubie } from '../sgn/zakotwienie-przegubu.ts';
import { miejscaStrzemion, rozstawione } from '../strzemiona.ts';
import type { Analiza, Sprawdzenie, WynikAnalizy } from '../wyniki.ts';
import { dlugoscPreta, hakStrzemienia, potracenie90, prosty, strzemieZamkniete, type Ksztalt } from './ksztalt.ts';

export interface Pozycja {
  /** Numer na rysunku, od 1. */
  nr: number;
  rodzaj: 'pret' | 'strzemie' | 'spinka' | 'pretPolki';
  srednica: number;
  gatunek: GatunekStali;
  ksztalt: Ksztalt;
  /** Jednej sztuki, w osi pręta, mm. */
  dlugosc: number;
  liczba: number;
  /** Wszystkich sztuk razem, m. */
  dlugoscRazem: number;
  /** kg. */
  masa: number;
}

/** Jeden kawałek pręta podłużnego w belce. Suma po numerze pozycji to jej liczba. */
export interface UlozonyPret {
  nr: number;
  /** Indeks w `projekt.zbrojenie.prety`. */
  indeksGrupy: number;
  /** Skrajne punkty pręta, m. Ujemne = za początkiem belki w modelu, czyli w głębi podpory. */
  odX: number;
  doX: number;
  y: number;
  z: number;
  /** Długość ramienia zagiętego na końcu, po zewnętrznej krawędzi, mm. Dodatnie = w górę. 0 = koniec prosty. */
  ramieOd: number;
  ramieDo: number;
}

/** Strzemiona jednego kształtu w jednym miejscu przekroju, powtórzone wzdłuż belki. */
export interface UlozoneStrzemiona {
  nr: number;
  /** Indeks w `projekt.zbrojenie.strzemiona`. null = pręty półek. */
  indeksStrefy: number | null;
  /** Miejsca wzdłuż belki, m, rosnąco. */
  x: number[];
  /** Prawdziwa odległość między osiami sąsiednich sztuk, mm. Gdy długość strefy nie dzieli się równo, jest mniejsza od wpisanej. */
  rozstaw?: number;
  /** Osie w przekroju: naroża zamkniętego strzemienia albo dwa końce spinki lub pręta prostego. */
  naroza: Punkt[];
}

export interface Wykaz {
  /** Najpierw podłużne od najdłuższych, potem strzemiona. */
  pozycje: Pozycja[];
  /** Według gatunku i średnicy. */
  sumy: { gatunek: GatunekStali; srednica: number; dlugosc: number; masa: number }[];
  /** Razem, kg. */
  masa: number;
  prety: UlozonyPret[];
  strzemiona: UlozoneStrzemiona[];
  uwagi: string[];
}

/** kg/m³. */
const GESTOSC = 7850;

export const masaPreta = (srednica: number, dlugosc: number): number => poleKola(srednica) * dlugosc * GESTOSC * 1e-9;

const wDol10 = (mm: number): number => Math.floor(mm / 10 + 1e-6) * 10;
const wGore10 = (mm: number): number => Math.ceil(mm / 10 - 1e-6) * 10;

/** @param wynik gotowa analiza tego samego projektu, żeby nie liczyć jej drugi raz */
export function wykazStali(projekt: Projekt, wynik: WynikAnalizy = analizuj(projekt)): Wykaz {
  if (!wynik.ok) return { pozycje: [], sumy: [], masa: 0, prety: [], strzemiona: [], uwagi: wynik.uwagi.map((u) => u.tresc) };
  const { model, analiza } = wynik;
  const uwagi: string[] = [];
  const podluzne = projekt.zbrojenie.prety.flatMap((g, i) => kawalkiGrupy(model, analiza, g, i, uwagi));
  const poprzeczne = [...strzemionaStref(model), ...pretyPolek(model)];

  const pozycje = numeruj([
    ...podluzne.map((k) => ({ rodzaj: 'pret' as const, srednica: k.srednica, gatunek: projekt.materialy.stalPodluzna, ksztalt: k.ksztalt, ile: 1 })),
    ...poprzeczne.map((s) => ({ rodzaj: s.rodzaj, srednica: s.srednica, gatunek: projekt.materialy.stalStrzemion, ksztalt: s.ksztalt, ile: s.x.length })),
  ]);
  const nr = (rodzaj: Pozycja['rodzaj'], srednica: number, ksztalt: Ksztalt) =>
    pozycje.find((p) => klucz(p) === klucz({ rodzaj, srednica, ksztalt }))!.nr;

  const sumy = new Map<string, Wykaz['sumy'][number]>();
  for (const p of pozycje) {
    const k = `${p.gatunek}/${p.srednica}`;
    const s = sumy.get(k) ?? { gatunek: p.gatunek, srednica: p.srednica, dlugosc: 0, masa: 0 };
    sumy.set(k, { ...s, dlugosc: s.dlugosc + p.dlugoscRazem, masa: s.masa + p.masa });
  }
  return {
    pozycje,
    sumy: [...sumy.values()].sort((a, b) => a.gatunek.localeCompare(b.gatunek) || a.srednica - b.srednica),
    masa: pozycje.reduce((s, p) => s + p.masa, 0),
    prety: podluzne.map(({ srednica, ksztalt, ...p }) => ({ nr: nr('pret', srednica, ksztalt), ...p })),
    strzemiona: poprzeczne.map(({ rodzaj, srednica, ksztalt, ...s }) => ({ nr: nr(rodzaj, srednica, ksztalt), ...s })),
    uwagi: [...new Set(uwagi)],
  };
}

// --- Pozycje ---

const klucz = ({ rodzaj, srednica, ksztalt: k }: Pick<Pozycja, 'rodzaj' | 'srednica' | 'ksztalt'>): string =>
  [rodzaj, srednica, k.odcinki.join(','), k.katy.join(','), k.haki.poczatek?.prosty, k.haki.koniec?.prosty].join('/');

/** Łączy jednakowe sztuki w pozycje i nadaje im numery. */
function numeruj(sztuki: (Pick<Pozycja, 'rodzaj' | 'srednica' | 'gatunek' | 'ksztalt'> & { ile: number })[]): Pozycja[] {
  const grupy = new Map<string, Omit<Pozycja, 'nr' | 'dlugoscRazem' | 'masa'>>();
  for (const { ile, ...s } of sztuki) {
    const g = grupy.get(klucz(s));
    // Zbrojarnia tnie z dokładnością do centymetra, więc sumujemy długości już zaokrąglone.
    if (g) g.liczba += ile;
    else grupy.set(klucz(s), { ...s, dlugosc: Math.round(dlugoscPreta(s.ksztalt, s.srednica) / 10) * 10, liczba: ile });
  }
  const kolejnosc: readonly Pozycja['rodzaj'][] = ['pret', 'strzemie', 'spinka', 'pretPolki'];
  return [...grupy.values()]
    .sort((a, b) => kolejnosc.indexOf(a.rodzaj) - kolejnosc.indexOf(b.rodzaj) || b.dlugosc - a.dlugosc || b.srednica - a.srednica)
    .map((p, i) => ({ ...p, nr: i + 1, dlugoscRazem: (p.liczba * p.dlugosc) / 1000, masa: p.liczba * masaPreta(p.srednica, p.dlugosc) }));
}

// --- Pręty podłużne ---

interface Kawalek extends Omit<UlozonyPret, 'nr'> {
  srednica: number;
  ksztalt: Ksztalt;
}

function kawalkiGrupy(model: Model, analiza: Analiza, g: GrupaPretow, indeksGrupy: number, uwagi: string[]): Kawalek[] {
  const kierunek = g.polozenie === 'gora' ? -1 : 1;
  return model.kawalki[indeksGrupy]!.flatMap((kawalek) => {
    const poczatek = koniecKawalka(model, analiza, g, indeksGrupy, kawalek, 1, uwagi);
    const koniec = koniecKawalka(model, analiza, g, indeksGrupy, kawalek, -1, uwagi);
    const odcinki = podzielNaHandlowe(model, analiza, g, indeksGrupy, poczatek, koniec, uwagi);
    return odcinki.flatMap(([odX, doX], k) => {
      // Pręta krótszego niż centymetr nikt nie utnie. Zostaje taki po błędzie w położeniu końców.
      if (wDol10((doX - odX) * 1000) <= 0) return [];
      const [ramieOd, ramieDo] = [k === 0 ? poczatek.ramie : 0, k === odcinki.length - 1 ? koniec.ramie : 0];
      const ksztalt = pretZRamionami(wDol10((doX - odX) * 1000), [ramieOd, ramieDo], g.srednica);
      return model.prety[indeksGrupy]!.map(({ y, z }) =>
        ({ indeksGrupy, odX, doX, y, z, ramieOd: kierunek * ramieOd || 0, ramieDo: kierunek * ramieDo || 0, srednica: g.srednica, ksztalt }));
    });
  });
}

/** Pręt obrócony o 180° to ten sam pręt, więc dłuższe ramię zapisujemy zawsze pierwsze: ramię, odcinek prosty, ramię. */
function pretZRamionami(dlugosc: number, ramiona: [number, number], srednica: number): Ksztalt {
  const [a, b] = ramiona[0] >= ramiona[1] ? ramiona : [ramiona[1], ramiona[0]];
  const odcinki = [a, dlugosc, b].filter((o) => o > 0);
  return { ...prosty(dlugosc, srednica), odcinki, katy: odcinki.slice(1).map(() => 90) };
}

interface KoniecKawalka {
  x: number;
  /** Wymiar zewnętrzny, mm. */
  ramie: number;
}

/** Gdzie pręt się kończy. @param znak 1 = lewy koniec, -1 = prawy */
function koniecKawalka(model: Model, analiza: Analiza, g: GrupaPretow, nr: number, kawalek: KawalekPreta, znak: 1 | -1, uwagi: string[]): KoniecKawalka {
  const { belka, zbrojenie: { otulina } } = model.projekt;
  const x = znak > 0 ? kawalek.od : kawalek.do;
  const zakonczenie = znak > 0 ? kawalek.lewy : kawalek.prawy;
  if (zakonczenie === 'wBelce') return { x, ramie: 0 };
  if (zakonczenie === 'przegub' || zakonczenie === 'polaczenie') {
    // Ramię bierze z tego samego rachunku co warunek, a gdy nic tych prętów nie ciągnie, kończą się na prosto.
    const k = zakonczenie === 'przegub' ? koncePrzyPrzegubach(model, analiza.sgn).find((q) => q.nr === nr && q.znak === znak && q.przegub.x === x) : undefined;
    return { x: x + (znak * otulina) / 1000, ramie: k ? wGore10(ramiePrzyPrzegubie(model, k) + potracenie90(g.srednica)) : 0 };
  }
  const kraniec = znak > 0 ? 0 : belka.dlugosc;
  const podpora = belka.podpory.find((p) => koniecBelki(model, p) === znak);
  if (!podpora) return { x: kraniec + (znak * otulina) / 1000, ramie: 0 };
  if (!trzyma(podpora.wiezy.pion)) {
    uwagi.push(`Podpora ${podpora.id} to łyżwa, czyli środek dłuższej belki. Wykaz obejmuje tylko tę połowę, a pręty kończą się w osi symetrii.`);
    return { x: kraniec, ramie: 0 };
  }
  if (podpora.szerokosc === 0 && podpora.zakotwienie === undefined) {
    uwagi.push(`Podpora ${podpora.id} nie ma szerokości, więc pręty kończą się w jej osi. Wpisz szerokość podparcia, a wykaz doliczy ich dalszy ciąg.`);
    return { x: kraniec, ramie: 0 };
  }
  const zaLicem = Math.max(0, dlugoscZaLicem(podpora, otulina));
  // Gdy podano długość większą od podpory, reszta pręta musi być zagięta.
  const naProsto = podpora.szerokosc > 0 ? Math.min(zaLicem, Math.max(0, podpora.szerokosc - otulina)) : zaLicem;
  const lico = zamocowana(podpora) ? podpora.x : podpora.x + (znak * podpora.szerokosc) / 2000;
  const ramieWOsi = g.polozenie === 'bok' ? 0 : zaLicem > naProsto ? zaLicem - naProsto : brakujaceRamie(model, analiza, g, podpora, zaLicem);
  return { x: lico - (znak * naProsto) / 1000, ramie: ramieWOsi > 0 ? wGore10(ramieWOsi + potracenie90(g.srednica)) : 0 };
}

/**
 * Ramię, którego sprawdzenie zakotwienia żąda od pręta niemieszczącego się na prosto, mm w osi. Sprawdzenie opisuje najgorszą podporę
 * i najgorszą grupę, więc pozostałe dostają co najmniej tyle, ile potrzebują.
 */
function brakujaceRamie(model: Model, analiza: Analiza, g: GrupaPretow, podpora: Podpora, zaLicem: number): number {
  const wSciane = zamocowana(podpora);
  const strona: Strona = !wSciane ? 'dol' : -Math.min(...przyPodporze(model, podpora, analiza.sgnPrzesunieta.Mmin))
    > Math.max(...przyPodporze(model, podpora, analiza.sgnPrzesunieta.Mmax)) ? 'gora' : 'dol';
  if (g.polozenie !== strona) return 0;
  const s = analiza.sprawdzenia.find((q) => q.id === (wSciane ? 'zakotwienieWUtwierdzeniu' : 'zakotwienieNaPodporze'));
  const najgorsza = s && model.projekt.belka.podpory.find((p) => p.x === s.x);
  if (!s || !najgorsza || najgorsza.zakotwienie !== undefined) return 0;
  const zmiesciSie = zagieciePoLicu(s, dlugoscZaLicem(najgorsza, model.projekt.zbrojenie.otulina));
  return zmiesciSie === null || s.wartosc <= zaLicem ? 0 : Math.min(zmiesciSie, Math.max(s.wartosc - zaLicem, 10 * g.srednica));
}

/** Najdłuższe ramię, które mieści się w wysokości belki. null = sprawdzenie liczy pręt prosty. */
const zagieciePoLicu = (s: Sprawdzenie, zaLicem: number): number | null => (s.granica > zaLicem + 1e-6 ? s.granica - zaLicem : null);

const przyPodporze = ({ x }: Model, podpora: Podpora, t: Float64Array): number[] =>
  [...t].filter((_, i) => x[i] === zaokraglijX(podpora.x));

/** Pręt dłuższy niż z hurtowni dzielimy na kawałki z zakładem, w miejscach, które podaje też uwaga o zakładach. */
function podzielNaHandlowe(
  model: Model, { sgnPrzesunieta }: Analiza, g: GrupaPretow, indeksGrupy: number, poczatek: KoniecKawalka, koniec: KoniecKawalka, uwagi: string[],
): [number, number][] {
  const pret = { od: poczatek.x - poczatek.ramie / 1000, do: koniec.x + koniec.ramie / 1000 };
  if (pret.do - pret.od <= DLUGOSC_HANDLOWA) return [[poczatek.x, koniec.x]];
  const l0 = wGore10(dlugoscZakotwienia(model, g.srednica, warunkiGrup(model)[indeksGrupy]!).l0) / 1000;
  const naZaklad = daSieNaZaklad(l0);
  if (!naZaklad) uwagi.push(`Pręty fi ${pl(g.srednica)} są dłuższe niż ${DLUGOSC_HANDLOWA} m, a zakład musiałby mieć ${pl(l0, 1)} m. Połącz je łącznikami albo spawaniem.`);
  const zaklad = naZaklad ? l0 : 0;
  const srodki = miejscaZakladow(model, sgnPrzesunieta, g.polozenie, pret, zaklad);
  return [...srodki, null].map((srodek, i) => [i === 0 ? poczatek.x : srodki[i - 1]! - zaklad / 2, srodek === null ? koniec.x : srodek + zaklad / 2]);
}

// --- Strzemiona ---

interface Poprzeczne extends Omit<UlozoneStrzemiona, 'nr'> {
  rodzaj: 'strzemie' | 'spinka' | 'pretPolki';
  srednica: number;
  ksztalt: Ksztalt;
}

/** Każdy środnik ma własne strzemiona. Cztery ramiona to dwie pętle jedna w drugiej, a nieparzyste ramię to spinka w środku. */
function strzemionaStref(model: Model): Poprzeczne[] {
  const { geometria, projekt: { zbrojenie: { otulina } } } = model;
  return miejscaStrzemion(model).flatMap(({ indeksStrefy, srednica, ramiona, x, rozstaw }) =>
    strzemionaSrodnikow(geometria, otulina + srednica / 2).flatMap(([prawyDolny, prawyGorny, lewyGorny, lewyDolny], nr): Poprzeczne[] => {
      const os = geometria.srodniki[nr]!.z;
      // Haki w lewym górnym narożu, tak jak na bryle.
      const obwod = [lewyGorny!, lewyDolny!, prawyDolny!, prawyGorny!];
      const petle = Array.from({ length: Math.floor(ramiona / 2) }, (_, k): Poprzeczne => {
        const udzial = 1 - (2 * k) / (ramiona - 1);
        const naroza = obwod.map(({ y, z }) => ({ y, z: os + (z - os) * udzial }));
        return { rodzaj: 'strzemie', indeksStrefy, srednica, x, rozstaw, naroza, ksztalt: strzemieZamkniete(naroza, srednica) };
      });
      if (ramiona % 2 === 0) return petle;
      const hak = hakStrzemienia(srednica);
      const [gora, dol] = [{ y: lewyGorny!.y, z: os }, { y: lewyDolny!.y, z: os }];
      const ksztalt = { ...prosty(Math.floor(gora.y - dol.y + srednica), srednica), haki: { poczatek: hak, koniec: hak } };
      return [...petle, { rodzaj: 'spinka', indeksStrefy, srednica, x, rozstaw, naroza: [gora, dol], ksztalt }];
    }));
}

/** Pręty w poprzek półek, wspólne dla wszystkich półek, na całej długości belki. */
function pretyPolek({ geometria, projekt: { belka, zbrojenie: { otulina, polki } } }: Model): Poprzeczne[] {
  if (!polki) return [];
  const { srednica, zamkniete } = polki;
  const x = rozstawione(0, belka.dlugosc, polki.rozstaw);
  return strzemionaPolek(geometria, otulina + srednica / 2).map(([prawyDolny, prawyGorny, lewyGorny, lewyDolny]): Poprzeczne => {
    const wspolne = { rodzaj: 'pretPolki', indeksStrefy: null, srednica, x, rozstaw: (belka.dlugosc * 1000) / x.length } as const;
    if (zamkniete) {
      const naroza = [lewyGorny!, lewyDolny!, prawyDolny!, prawyGorny!];
      return { ...wspolne, naroza, ksztalt: strzemieZamkniete(naroza, srednica) };
    }
    // Końce prostego pręta mają taką samą otulinę jak reszta zbrojenia.
    const wystaje = srednica / 2;
    const naroza = [{ y: lewyGorny!.y, z: lewyGorny!.z - wystaje }, { y: prawyGorny!.y, z: prawyGorny!.z + wystaje }];
    return { ...wspolne, naroza, ksztalt: prosty(wDol10(naroza[1]!.z - naroza[0]!.z), srednica) };
  });
}
