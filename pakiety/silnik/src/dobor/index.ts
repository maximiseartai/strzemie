/**
 * Propozycje zmian dla belki, która czegoś nie spełnia. Program niczego nie zmienia sam: oddaje gotowe projekty do porównania.
 *
 * Każdy niespełniony warunek po kolei dostaje najmniejszą zmianę, która go naprawia i nie psuje niczego, czego nie da się naprawić.
 * Trzy drogi różnią się tym, co znaczy „najmniejsza”: najmniej stali, wyższa belka albo najmniej prętów do ułożenia.
 * Na końcu cofamy po kolei każdą zmianę. Jeśli bez niej belka dalej przechodzi, była zbędna, a jeśli nie, wiadomo, co naprawia.
 */
import { analizuj } from '../analizuj.ts';
import { zbudujModel } from '../model.ts';
import { poleKola, zasiegGrupy } from '../przekroj/prety.ts';
import { KLASY_BETONU, type GrupaPretow, type Projekt, type StrefaStrzemion } from '../schemat.ts';
import { pl, type Strona } from '../sgn/wspolne.ts';
import { dlugoscZakotwienia } from '../sgn/zakotwienie.ts';
import { geometriaRys, lukaWPolce } from '../sgu/rysy.ts';
import { przypadkiPodstawowe } from '../statyka/belka.ts';
import { ROZSTAWY_STRZEMION } from '../strzemiona.ts';
import type { SprawdzenieZeZrodlem as Sprawdzenie } from '../normy.ts';
import { wykazStali } from '../wykaz/pozycje.ts';
import { nachodzacePodpory, oparcieWProjekcie } from '../oparcie.ts';
import { wymaganieSiatki } from '../tarcza/siatka.ts';
import { elementSprawdzenia, opisGrupy, opisStrefy, stacjaSprawdzenia } from './elementy.ts';
import { ocenBelke, przekroczone, type Ocena } from './ocena.ts';

export interface Zmiana {
  rodzaj: 'prety' | 'strzemiona' | 'wysokosc' | 'otulina' | 'beton';
  /** Grupa prętów albo strefa strzemion. null = cała belka. */
  id: string | null;
  opis: string;
  /** Sprawdzenia, które bez tej zmiany byłyby przekroczone. */
  naprawia: string[];
}

export interface Propozycja {
  /** Projekt po zmianach, gotowy do przyjęcia. */
  projekt: Projekt;
  zmiany: Zmiana[];
  /** Co dalej jest przekroczone, bo żadna z tych zmian tego nie naprawia. Puste = belka spełnia wszystko. */
  pozostale: Sprawdzenie[];
  /** Każde sprawdzenie, którego wytężenie się zmieniło, także na gorsze. */
  skutki: { id: string; nazwa: string; przed: number; po: number }[];
  /** kg, z wykazu stali. */
  stal: { przed: number; po: number };
  /** m³. */
  beton: { przed: number; po: number };
  /** Dlaczego warto ją rozważyć. */
  powod: string;
  zdanie: string;
}

export interface Dobor {
  /** Co belka dziś przekracza. Puste = nie ma czego poprawiać. */
  przekroczone: Sprawdzenie[];
  /** Najwyżej trzy, od najlepszej. Dla tarczy zawsze puste. */
  propozycje: Propozycja[];
}

/** Średnice, które trzyma hurtownia, mm. Źródło: research/dane/stal.json. */
const SREDNICE = [12, 14, 16, 20, 25, 28, 32] as const;
const SREDNICE_STRZEMION = [6, 8, 10, 12] as const;
const NAJWIECEJ_PRETOW = 12;
const KROK_WYSOKOSCI = 50;
const KROKOW_WYSOKOSCI = 12;
const NAJWIECEJ_KROKOW = 12;
/** Tylu kandydatów sprawdzamy, zanim uznamy, że ta dźwignia nie pomoże. */
const NAJWIECEJ_KANDYDATOW = 24;
/**
 * Tyle belek oceniamy na jednej drodze. Zwykła belka potrzebuje kilkudziesięciu, a z pożarem i siedmioma błędami naraz około stu.
 * Belka, w której zawodzi prawie wszystko, bez limitu liczyłaby się minutami. Limit jest w sztukach, a nie w czasie, żeby wynik był zawsze ten sam.
 * Ocena z pożarem albo ze zginaniem w bok trwa kilka razy dłużej, więc ma mniejszy.
 */
const NAJWIECEJ_OCEN = { zwykla: 250, dluga: 100 } as const;

type Droga = 'stal' | 'wysokosc' | 'sztuki';

const NIC = (): void => undefined;

export function dobierzZbrojenie(projekt: Projekt, poKroku: () => void = NIC): Dobor {
  const dzis = analizuj(projekt);
  if (!dzis.ok) return { przekroczone: [], propozycje: [] };
  const zle = dzis.analiza.sprawdzenia.filter(przekroczone);
  const nachodza = nachodzacePodpory(projekt.belka.podpory, (s) => oparcieWProjekcie(projekt, s)) !== null;
  const start = zle.length > 0 && !nachodza ? stan(projekt) : null;
  if (!start) return { przekroczone: zle, propozycje: [] };

  const przed = { sprawdzenia: dzis.analiza.sprawdzenia, stal: wykazStali(projekt, dzis).masa, beton: objetosc(dzis.model.geometria.A, projekt) };
  const projekty = new Map<string, Projekt>();
  for (const droga of ['stal', 'wysokosc', 'sztuki'] as const) {
    const p = bezZbednych(projekt, napraw(start, droga, poKroku), poKroku);
    // Wyższa belka jest wyborem tylko wtedy, gdy naprawdę jest wyższa.
    if (p !== projekt && (droga !== 'wysokosc' || wysokosc(p) !== wysokosc(projekt))) projekty.set(JSON.stringify(p), p);
  }
  const wszystkie = [...projekty.values()].flatMap((p) => opisz(projekt, p, przed, poKroku) ?? []);
  // Propozycja, która naprawia mniej niż inna, nie jest wyborem.
  const najmniejZostaje = Math.min(...wszystkie.map((p) => p.pozostale.length));
  const propozycje = wszystkie.filter((p) => p.pozostale.length === najmniejZostaje)
    .sort((a, b) => Number(zmieniaPrzekroj(a)) - Number(zmieniaPrzekroj(b)) || a.stal.po - b.stal.po);
  return { przekroczone: zle, propozycje: propozycje.map((p) => ({ ...p, powod: powod(p, propozycje) })) };
}

const zmieniaPrzekroj = (p: Pick<Propozycja, 'zmiany'>): boolean => p.zmiany.some((z) => z.rodzaj === 'wysokosc');

// --- Naprawianie ---

type Stan = Ocena;

/** null = tej belki nie da się policzyć. */
function stan(projekt: Projekt): Stan | null {
  const model = zbudujModel(projekt);
  const statyka = przypadkiPodstawowe(model);
  return statyka.ok ? ocenBelke(model, statyka.wartosc, true) : null;
}

/** Otulina i beton zmieniają wszystko inne, więc idą pierwsze. Potem to, od czego belka się zawali. */
const kolejnosc = (s: Sprawdzenie): number =>
  (s.id === 'otulina' || s.id === 'klasaBetonu' ? 0 : s.grupa === 'nosnosc' ? 1 : s.grupa === 'uzytkowalnosc' ? 2 : 3);

function napraw(start: Stan, droga: Droga, poKroku: () => void): Projekt {
  let s = start;
  const { przestrzen, projekt } = start.model;
  const budzet = { zostalo: NAJWIECEJ_OCEN[przestrzen || projekt.pozar ? 'dluga' : 'zwykla'] };
  /** Warunki, których nie dało się naprawić, i belka, w której próbowaliśmy. Późniejsza zmiana, np. wyższy przekrój, może to odmienić. */
  const nieudane = new Map<string, Stan>();
  for (let i = 0; i < NAJWIECEJ_KROKOW; i++) {
    const zle = s.sprawdzenia.filter(przekroczone).sort((a, b) => kolejnosc(a) - kolejnosc(b) || b.wytezenie - a.wytezenie);
    const cel = zle.find((q) => !nieudane.has(q.id)) ?? zle.find((q) => nieudane.get(q.id) !== s);
    if (!cel || budzet.zostalo <= 0) break;
    const lepszy = najmniejszaZmiana(s, cel, droga, budzet, poKroku);
    if (lepszy) s = lepszy;
    else nieudane.set(cel.id, s);
  }
  return s.model.projekt;
}

type Dzwignia = 'prety' | 'pretyBoczne' | 'naroza' | 'przedluzenie' | 'strzemiona' | 'wysokosc' | 'otulina' | 'beton';

/** Co może naprawić dany warunek, od najtańszego. Puste = tylko zmiana podpór, przekroju w planie albo stali, której program nie zgadnie. */
function dzwignie(s: Stan, cel: Sprawdzenie, droga: Droga): Dzwignia[] {
  switch (cel.id) {
    case 'smukloscBoczna':
    // Pomaga szersza belka albo strop, a tego dobór nie zmienia. Wyższa belka przechyla się nawet łatwiej.
    case 'statecznoscBoczna':
    case 'klasaStali':
    case 'odrywanie':
    case 'gruboscScianek':
    case 'rozstawPolek':
      return [];
    case 'otulina':
      return ['otulina'];
    case 'klasaBetonu':
    case 'docisk':
    case 'krzyzulecTarczy':
      return ['beton'];
    case 'siatkaPionowa':
      return ['strzemiona'];
    case 'siatkaPozioma':
      return ['pretyBoczne'];
    case 'zbrojenieMaksymalne':
      return ['wysokosc'];
    case 'doprowadzeniePretow':
      return ['przedluzenie'];
    case 'pretyWNarozach':
      return ['naroza'];
    case 'pretyNaObwodzie':
      return ['pretyBoczne', 'naroza'];
    case 'sgu-boki':
      return ['pretyBoczne'];
    case 'zbrojenieMinimalneUkosnie':
      return ['pretyBoczne', 'prety'];
    case 'pozar-zginanie':
    case 'pozar-odpryskiwanie':
    case 'pozar-tablica':
      return ['otulina', 'prety', 'wysokosc'];
    default:
  }
  const { rodzaj } = elementSprawdzenia(s, cel);
  switch (rodzaj) {
    case 'prety':
      // Na moment w bok pracują pręty na wysokości belki, a wyższy przekrój pomaga na niego mało.
      if (cel.id === 'zginanie' && s.model.przestrzen && !s.model.przestrzen.trzymana) return ['prety', 'pretyBoczne', 'wysokosc'];
      return cel.id === 'zginanie' && droga === 'wysokosc' ? ['wysokosc', 'prety'] : ['prety', 'wysokosc'];
    case 'sztywnosc':
      return droga === 'wysokosc' ? ['wysokosc', 'prety'] : ['prety', 'wysokosc'];
    case 'strzemiona':
      return ['strzemiona', 'wysokosc'];
    case 'beton':
      return ['wysokosc'];
    case 'polki':
    case 'podpora':
      return [];
    default:
      return rodzaj satisfies never;
  }
}

function ilePretowBocznych({ model: { geometria: { h, bw } } }: Stan, cel: Sprawdzenie): number[] {
  const potrzeba = cel.id === 'siatkaPozioma' ? 2 * Math.ceil(h / wymaganieSiatki(bw).odstep) : 0;
  const pierwsza = Math.max(2, potrzeba - 2);

  return Array.from({ length: 6 }, (_, i) => pierwsza + 2 * i);
}

const ZMIENIA_CALA_BELKE: ReadonlySet<Dzwignia> = new Set(['wysokosc', 'otulina', 'beton']);

interface Kandydat {
  projekt: Projekt;
  /** Kandydaci idą od najmniejszego. */
  koszt: number;
  /** Gdy pręty tego rodzaju się nie mieszczą, większej ich liczby nie ma co próbować. */
  ciasno?: { klucz: string; liczba: number };
}

function najmniejszaZmiana(s: Stan, cel: Sprawdzenie, droga: Droga, budzet: { zostalo: number }, poKroku: () => void): Stan | null {
  for (const d of dzwignie(s, cel, droga)) {
    const zaDuzo = new Map<string, number>();
    let sprawdzonych = 0;
    for (const { projekt, ciasno } of kandydaci(s, cel, d, droga).sort((a, b) => a.koszt - b.koszt)) {
      if (ciasno && ciasno.liczba >= (zaDuzo.get(ciasno.klucz) ?? Infinity)) continue;
      if (++sprawdzonych > NAJWIECEJ_KANDYDATOW || budzet.zostalo-- <= 0) break;
      poKroku();
      const po = stan(projekt);
      if (!po) continue;
      const noweZle = po.sprawdzenia.filter((q) => przekroczone(q) && !przekroczone(s.sprawdzenia.find((p) => p.id === q.id) ?? q));
      if (ciasno && noweZle.some((q) => q.id === 'odstepPretow')) zaDuzo.set(ciasno.klucz, ciasno.liczba);
      // Wyższa belka potrzebuje więcej prętów minimalnych, a grubsza otulina zmniejsza wysokość użyteczną. To naprawi następny krok.
      const psuje = noweZle.some((q) => !ZMIENIA_CALA_BELKE.has(d) || dzwignie(po, q, droga).length === 0);
      if (!psuje && naprawiony(s, po, cel)) return po;
      // Gdy miażdży się już beton, więcej prętów nic nie da.
      const nadal = d === 'prety' && po.sprawdzenia.find((q) => q.id === cel.id && przekroczone(q));
      if (nadal && elementSprawdzenia(po, nadal).rodzaj === 'beton') break;
    }
  }
  return null;
}

/** Warunek jest spełniony albo decyduje już inny element, np. druga strefa strzemion. Wtedy zajmie się nim następny krok. */
function naprawiony(przed: Stan, po: Stan, cel: Sprawdzenie): boolean {
  const q = po.sprawdzenia.find((s) => s.id === cel.id);
  if (!q || !przekroczone(q)) return true;
  const [a, b] = [elementSprawdzenia(przed, cel), elementSprawdzenia(po, q)];
  return q.wytezenie < cel.wytezenie && a.rodzaj === b.rodzaj && a.id.length > 0 && b.id.length > 0 && !a.id.some((id) => (b.id as string[]).includes(id));
}

// --- Kandydaci ---

function kandydaci(s: Stan, cel: Sprawdzenie, d: Dzwignia, droga: Droga): Kandydat[] {
  const { projekt, geometria } = s.model;
  switch (d) {
    case 'prety':
      return stronyPretow(s, cel).flatMap((strona) => kandydaciPretow(s, cel, strona, droga));
    case 'pretyBoczne': {
      // Grupa boczna rozkłada się równo na całej wysokości, więc drugiej się nie dokłada, tylko zmienia tę, która jest.
      const dawna = projekt.zbrojenie.prety.find((g) => g.polozenie === 'bok');
      return SREDNICE.slice(0, 3).flatMap((srednica) => ilePretowBocznych(s, cel).map((liczba): Kandydat => {
        const nowa = { polozenie: 'bok' as const, liczba, srednica, odX: 0, doX: projekt.belka.dlugosc };
        return { koszt: pole(nowa), projekt: dawna ? zGrupa(projekt, { ...dawna, ...nowa }) : zPretami(projekt, [...projekt.zbrojenie.prety, nowaGrupa(projekt, nowa)]) };
      }));
    }
    case 'naroza':
      return [{ koszt: 0, projekt: zNarozami(projekt, 2 * geometria.srodniki.length) }];
    case 'przedluzenie':
      return projekt.zbrojenie.prety.filter((g) => g.polozenie === 'dol').flatMap((g) => {
        const { dlugosc } = projekt.belka;
        return ([[0, g.doX], [g.odX, dlugosc], [0, dlugosc]] as const).filter(([a, b]) => a !== g.odX || b !== g.doX)
          .map(([odX, doX]) => ({ koszt: g.liczba * poleKola(g.srednica) * (doX - odX - (g.doX - g.odX)), projekt: zGrupa(projekt, { ...g, odX, doX }) }));
      });
    case 'strzemiona':
      return kandydaciStrzemion(s, cel, droga);
    case 'wysokosc':
      return Array.from({ length: KROKOW_WYSOKOSCI }, (_, i) => zWysokoscia(projekt, (Math.floor(geometria.h / KROK_WYSOKOSCI) + i + 1) * KROK_WYSOKOSCI))
        .map((p, koszt) => ({ projekt: p, koszt }));
    case 'otulina': {
      const { otulina } = projekt.zbrojenie;
      const pierwsza = Math.ceil((cel.id === 'otulina' ? cel.granica : otulina + 1) / 5 - 1e-9) * 5;
      return Array.from({ length: cel.id === 'otulina' ? 1 : 6 }, (_, koszt) => ({ koszt, projekt: zOtulina(projekt, pierwsza + 5 * koszt) }));
    }
    case 'beton':
      // Betonu, który już stoi, nie da się wymienić.
      if (projekt.materialy.betonZBadan) return [];
      return KLASY_BETONU.slice(KLASY_BETONU.indexOf(projekt.materialy.beton) + 1).map((beton, koszt) => ({ koszt, projekt: { ...projekt, materialy: { ...projekt.materialy, beton } } }));
    default:
      return d satisfies never;
  }
}

/** Te warunki opisują najgorszą stronę, ale nie mówią którą. */
const STRONA_NIEZNANA: ReadonlySet<string> = new Set(['zbrojenieMinimalne', 'odstepPretow']);

function stronyPretow(s: Stan, cel: Sprawdzenie): readonly Strona[] {
  const e = elementSprawdzenia(s, cel);
  return !STRONA_NIEZNANA.has(cel.id) && 'strona' in e ? [e.strona] : ['dol', 'gora'];
}

const pole = (g: Pick<GrupaPretow, 'liczba' | 'srednica'>): number => g.liczba * poleKola(g.srednica);

function kandydaciPretow(s: Stan, cel: Sprawdzenie, strona: Strona, droga: Droga): Kandydat[] {
  const { projekt } = s.model;
  const { dlugosc } = projekt.belka;
  const x = s.model.x[stacjaSprawdzenia(s, cel)]!;
  const wMiejscu = projekt.zbrojenie.prety.filter((g) => g.polozenie === strona && g.odX <= x + 1e-6 && x - 1e-6 <= g.doX);
  const jest = wMiejscu.reduce((a, g) => a + pole(g), 0);
  // Nośność na zginanie rośnie wolniej niż pole prętów, a warunki na najmniejsze zbrojenie wprost, więc mniejsze pole na pewno nie wystarczy.
  const odPola = cel.id === 'zginanie' || cel.id === 'zbrojenieMinimalne' || cel.id.startsWith('sgu-as-min');
  const potrzeba = odPola && Number.isFinite(cel.wytezenie) ? 0.95 * cel.wytezenie * jest : jest;
  const koszt = (przyrost: number, sztuk: number, odcinek: number) => (droga === 'sztuki' ? sztuk * 1e9 : 0) + przyrost * odcinek;

  const glowna = wMiejscu.reduce<GrupaPretow | null>((a, g) => (a && pole(a) >= pole(g) ? a : g), null);
  const wynik: Kandydat[] = [];
  const sekcja = s.model.sekcje[s.model.sekcjaStacji[stacjaSprawdzenia(s, cel)]!]!;
  const luka = cel.id === 'sgu-rysa' && glowna ? lukaWPolce(geometriaRys(s.model, sekcja, strona)) : null;
  if (luka && glowna) {
    // Pręty w środniku nie sięgną rysy w półce, ile by ich nie było. Trzeba je dołożyć obok, tak gęsto, żeby jeden zaczynał tam, gdzie kończy
    // się zasięg drugiego, 9.2.1.2(2) i 7.3.4(3).
    const zakres = zakresRozciagany(s, strona, x) ?? glowna;
    const szerokosc = s.model.geometria.polki.find((p) => p.strona === strona)?.b ?? luka.szerokosc;
    const zJednejStrony = Math.max(1, Math.ceil((szerokosc - luka.zasieg) / 2 / luka.coIle));
    return SREDNICE.slice(0, 3).flatMap((srednica) => Array.from({ length: NAJWIECEJ_PRETOW / 2 }, (_, i): Kandydat => {
      const nowa = nowaGrupa(projekt, { polozenie: strona, liczba: 2 * (zJednejStrony + i), srednica, odX: zakres.odX, doX: zakres.doX, zasieg: 'polka' });
      return { koszt: koszt(pole(nowa), nowa.liczba, zakres.doX - zakres.odX), projekt: zPretami(projekt, [...projekt.zbrojenie.prety, nowa]) };
    }));
  }
  const zestawy = SREDNICE.flatMap((srednica) => Array.from({ length: NAJWIECEJ_PRETOW - 1 }, (_, i) => ({ srednica, liczba: i + 2 })));
  if (glowna) {
    const reszta = jest - pole(glowna);
    const odcinek = glowna.doX - glowna.odX;
    for (const z of zestawy) {
      const inny = z.liczba !== glowna.liczba || z.srednica !== glowna.srednica;
      if (inny && reszta + pole(z) >= potrzeba - 1e-6 && pole(z) <= 4 * pole(glowna)) {
        wynik.push({ koszt: koszt(pole(z) - pole(glowna), z.liczba, odcinek), projekt: zGrupa(projekt, { ...glowna, ...z }), ciasno: { klucz: `${strona}/${z.srednica}`, liczba: z.liczba } });
      }
    }
    // Druga warstwa, gdy w pierwszej nie ma już miejsca.
    const warstwa = Math.max(...wMiejscu.map((g) => g.warstwa)) + 1;
    if (warstwa <= 3) {
      for (let liczba = 2; liczba <= glowna.liczba; liczba++) {
        const nowa = nowaGrupa(projekt, { polozenie: strona, warstwa, liczba, srednica: glowna.srednica, odX: glowna.odX, doX: glowna.doX });
        if (jest + pole(nowa) >= potrzeba - 1e-6) wynik.push({ koszt: koszt(pole(nowa), glowna.liczba + liczba, odcinek), projekt: zPretami(projekt, [...projekt.zbrojenie.prety, nowa]) });
      }
    }
  }
  // Pręty tylko tam, gdzie ich brakuje, np. nad podporą.
  for (const z of zestawy) {
    const zakres = zakresDokladki(s, cel, strona, x, z.srednica) ?? (glowna ? null : { odX: 0, doX: dlugosc });
    if (!zakres || jest + pole(z) < potrzeba - 1e-6 || (jest > 0 && pole(z) > 3 * jest)) continue;
    const nowa = nowaGrupa(projekt, { polozenie: strona, ...z, ...zakres });
    wynik.push({ koszt: koszt(pole(z), wMiejscu.reduce((n, g) => n + g.liczba, z.liczba), zakres.doX - zakres.odX), projekt: zPretami(projekt, [...projekt.zbrojenie.prety, nowa]), ciasno: { klucz: `${strona}/nowe/${z.srednica}`, liczba: z.liczba } });
  }
  return wynik;
}

const doPieciuCm = (x: number, zaokraglij: (v: number) => number): number => Math.round(zaokraglij(x * 20 - 1e-6) * 5) / 100;

/** Odcinek, na którym brakuje prętów, przedłużony w obie strony o zakotwienie. null = brakuje ich na całej belce albo nie wiadomo gdzie. */
function zakresDokladki({ model, analiza: { sgnPrzesunieta: { Mmin, Mmax }, nosnosci } }: Stan, cel: Sprawdzenie, strona: Strona, x: number, srednica: number): { odX: number; doX: number } | null {
  const { belka } = model.projekt;
  let a = x;
  let b = x;
  if (cel.id === 'zginanie') {
    const i0 = model.x.findIndex((v) => v >= x);
    const brakuje = (i: number) => (strona === 'dol' ? Mmax[i]! > nosnosci.MRdDol[i]! : -Mmin[i]! > nosnosci.MRdGora[i]!);
    for (let i = i0; i >= 0 && (brakuje(i) || model.x[i] === x); i--) a = model.x[i]!;
    for (let i = i0; i < model.x.length && (brakuje(i) || model.x[i] === x); i++) b = model.x[i]!;
    const lbd = dlugoscZakotwienia(model, srednica, { przyczepnosc: strona === 'gora' ? 'zla' : 'dobra' }).lbd / 1000;
    [a, b] = [a - lbd, b + lbd];
  } else if (cel.id === 'pretyNadPodpora') {
    // Ćwierć przęsła, tyle zwykle sięga częściowe utwierdzenie.
    const inne = belka.podpory.map((p) => Math.abs(p.x - x)).filter((v) => v > 1e-6);
    const zasieg = Math.min(...inne) / 4;
    [a, b] = [x - zasieg, x + zasieg];
  } else return null;
  const odX = Math.max(0, doPieciuCm(a, Math.floor));
  const doX = Math.min(belka.dlugosc, doPieciuCm(b, Math.ceil));
  return { odX: odX < 0.5 ? 0 : odX, doX: belka.dlugosc - doX < 0.5 ? belka.dlugosc : doX };
}

/** Odcinek wokół `x`, na którym ta strona jest rozciągana, razem z zakotwieniem, które daje już przesunięcie wykresu i zaokrąglenie w górę. */
function zakresRozciagany({ model, analiza: { sgnPrzesunieta: { Mmin, Mmax } } }: Stan, strona: Strona, x: number): { odX: number; doX: number } | null {
  const { dlugosc } = model.projekt.belka;
  const rozciagana = (i: number) => (strona === 'dol' ? Mmax[i]! : -Mmin[i]!) > 0;
  const i0 = model.x.findIndex((v) => v >= x);
  if (i0 < 0 || !rozciagana(i0)) return null;
  let [a, b] = [i0, i0];
  while (a > 0 && rozciagana(a - 1)) a--;
  while (b < model.x.length - 1 && rozciagana(b + 1)) b++;
  return { odX: Math.max(0, doPieciuCm(model.x[a]!, Math.floor)), doX: Math.min(dlugosc, doPieciuCm(model.x[b]!, Math.ceil)) };
}

function kandydaciStrzemion(s: Stan, cel: Sprawdzenie, droga: Droga): Kandydat[] {
  const { projekt } = s.model;
  const e = elementSprawdzenia(s, cel);
  const strefa = projekt.zbrojenie.strzemiona.find((z) => e.id.some((id) => id === z.id));
  const gestosc = (z: Pick<StrefaStrzemion, 'srednica' | 'ramiona' | 'rozstaw'>) => (z.ramiona * poleKola(z.srednica)) / z.rozstaw;
  const koszt = (z: StrefaStrzemion) => (droga === 'sztuki' ? (1e3 * z.ramiona) / z.rozstaw : 0) + gestosc(z);
  // Przy zginaniu strzemiona nie niosą siły, tylko trzymają pręty ściskane, więc liczy się sam rozstaw.
  const zNosnosci = cel.grupa === 'nosnosc' && cel.id !== 'zginanie' && Number.isFinite(cel.wytezenie) && !cel.id.startsWith('pozar-');
  const zestawy = SREDNICE_STRZEMION.flatMap((srednica) => [2, 4, 6].flatMap((ramiona) => ROZSTAWY_STRZEMION.map((rozstaw) => ({ srednica, ramiona, rozstaw }))));
  if (!strefa) {
    const sekcja = s.model.sekcje[s.model.sekcjaStacji[stacjaSprawdzenia(s, cel)]!]!;
    const puste = s.model.sekcje.filter((q) => q.strzemiona === null);
    // Sąsiednie odcinki bez strzemion to jedna luka, którą podzieliła tylko zmiana prętów.
    let [odX, doX] = [sekcja.odX, sekcja.doX];
    for (const q of puste) if (q.odX === doX) doX = q.doX;
    for (const q of puste.toReversed()) if (q.doX === odX) odX = q.odX;
    return zestawy.filter((z) => z.srednica >= 8 && z.ramiona < 6).map((z) => {
      const nowa = { ...z, id: wolneId(projekt.zbrojenie.strzemiona), odX, doX };
      return { koszt: koszt(nowa), projekt: zeStrzemionami(projekt, [...projekt.zbrojenie.strzemiona, nowa]) };
    });
  }
  if (cel.warunek === 'min' && cel.id === 'rozstawStrzemion') {
    // Stoją za gęsto, żeby przeszedł między nimi beton, więc rozsuwamy je tak mało, jak się da, a grubsze i z większą liczbą ramion oddają nośność.
    return zestawy.filter((z) => z.srednica >= strefa.srednica && z.ramiona >= strefa.ramiona && z.rozstaw > strefa.rozstaw).map((z) => {
      const nowa = { ...strefa, ...z };
      return { koszt: 1e3 * (z.ramiona - strefa.ramiona) + 1e2 * (z.srednica - strefa.srednica) + z.rozstaw, projekt: zeStrzemionami(projekt, projekt.zbrojenie.strzemiona.map((q) => (q === strefa ? nowa : q))) };
    });
  }
  const potrzeba = zNosnosci ? 0.95 * cel.wytezenie * gestosc(strefa) : 0;
  return zestawy.filter((z) => z.srednica >= strefa.srednica && z.ramiona >= strefa.ramiona && z.rozstaw <= strefa.rozstaw && gestosc(z) > Math.max(potrzeba, gestosc(strefa) * (1 + 1e-9)))
    .map((z) => {
      const nowa = { ...strefa, ...z };
      return { koszt: koszt(nowa), projekt: zeStrzemionami(projekt, projekt.zbrojenie.strzemiona.map((q) => (q === strefa ? nowa : q))) };
    });
}

// --- Zmiany projektu ---

const zPretami = (p: Projekt, prety: GrupaPretow[]): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, prety } });
const zGrupa = (p: Projekt, g: GrupaPretow): Projekt => zPretami(p, p.zbrojenie.prety.map((q) => (q.id === g.id ? g : q)));
const zeStrzemionami = (p: Projekt, strzemiona: StrefaStrzemion[]): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, strzemiona } });
const zOtulina = (p: Projekt, otulina: number): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, otulina } });
const zWysokoscia = (p: Projekt, h: number): Projekt => ({ ...p, przekroj: { ...p.przekroj, h } });

function wolneId(zajete: readonly { id: string }[]): string {
  let n = 1;
  while (zajete.some((q) => q.id === `dobor-${n}`)) n++;
  return `dobor-${n}`;
}

const nowaGrupa = (p: Projekt, g: Omit<GrupaPretow, 'id' | 'warstwa'> & { warstwa?: number }): GrupaPretow =>
  ({ warstwa: 1, ...g, id: wolneId(p.zbrojenie.prety) });

/** Po obu stronach tyle prętów na całej długości, ile naroży mają strzemiona. Środek belki zostawia grubszym prętom, które już tam są. */
function zNarozami(p: Projekt, naroza: number): Projekt {
  return (['dol', 'gora'] as const).reduce((q, polozenie) => {
    const dlugie = q.zbrojenie.prety.filter((g) => g.polozenie === polozenie && g.warstwa === 1 && g.odX <= 0 && g.doX >= q.belka.dlugosc);
    const jest = dlugie.reduce((n, g) => n + g.liczba, 0);
    if (jest >= naroza) return q;
    const [pierwsza] = dlugie;
    return pierwsza ? zGrupa(q, { ...pierwsza, liczba: pierwsza.liczba + naroza - jest })
      : zPretami(q, [...q.zbrojenie.prety, nowaGrupa(q, { polozenie, liczba: naroza, srednica: SREDNICE[0], odX: 0, doX: q.belka.dlugosc })]);
  }, p);
}

const objetosc = (A: number, p: Projekt): number => A * 1e-6 * p.belka.dlugosc;

// --- Różnica między projektami ---

/** Jedna różnica i projekt bez niej. */
interface Roznica extends Omit<Zmiana, 'naprawia'> {
  cofnij: (p: Projekt) => Projekt;
}

const NAZWA: Record<GrupaPretow['polozenie'], string> = { dol: 'dolne', gora: 'górne', bok: 'boczne' };
const odcinek = (g: { odX: number; doX: number }): string => `od ${pl(g.odX, 2)} do ${pl(g.doX, 2)} m`;

function roznice(a: Projekt, b: Projekt): Roznica[] {
  const [h0, h1] = [wysokosc(a), wysokosc(b)];
  const wynik: Roznica[] = [];
  if (h0 !== h1) wynik.push({ rodzaj: 'wysokosc', id: null, opis: `Wysokość ${pl(h0)} → ${pl(h1)} mm`, cofnij: (p) => zWysokoscia(p, h0) });
  if (a.materialy.beton !== b.materialy.beton) {
    wynik.push({ rodzaj: 'beton', id: null, opis: `Beton ${a.materialy.beton} → ${b.materialy.beton}`, cofnij: (p) => ({ ...p, materialy: { ...p.materialy, beton: a.materialy.beton } }) });
  }
  const [c0, c1] = [a.zbrojenie.otulina, b.zbrojenie.otulina];
  if (c0 !== c1) wynik.push({ rodzaj: 'otulina', id: null, opis: `Otulina ${pl(c0)} → ${pl(c1)} mm`, cofnij: (p) => zOtulina(p, c0) });
  for (const g of b.zbrojenie.prety) {
    const dawna = a.zbrojenie.prety.find((q) => q.id === g.id);
    if (!dawna) {
      wynik.push({
        rodzaj: 'prety', id: g.id, opis: `Dodaj pręty ${NAZWA[g.polozenie]} ${opisGrupy(g)}${zasiegGrupy(g) === 'polka' ? ' w półce' : ''} ${odcinek(g)}${g.warstwa > 1 ? `, warstwa ${g.warstwa}` : ''}`,
        cofnij: (p) => zPretami(p, p.zbrojenie.prety.filter((q) => q.id !== g.id)),
      });
    } else if (dawna !== g) {
      const [przed, po] = dawna.odX === g.odX && dawna.doX === g.doX ? [opisGrupy(dawna), opisGrupy(g)] : [odcinek(dawna), odcinek(g)];
      wynik.push({ rodzaj: 'prety', id: g.id, opis: `Pręty ${NAZWA[g.polozenie]} ${przed} → ${po}`, cofnij: (p) => zGrupa(p, dawna) });
    }
  }
  for (const z of b.zbrojenie.strzemiona) {
    const dawna = a.zbrojenie.strzemiona.find((q) => q.id === z.id);
    if (!dawna) wynik.push({ rodzaj: 'strzemiona', id: z.id, opis: `Dodaj strzemiona ${opisStrefy(z)} ${odcinek(z)}`, cofnij: (p) => zeStrzemionami(p, p.zbrojenie.strzemiona.filter((q) => q.id !== z.id)) });
    else if (dawna !== z) {
      wynik.push({
        rodzaj: 'strzemiona', id: z.id, opis: `Strzemiona ${odcinek(z)}: ${opisStrefy(dawna)} → ${opisStrefy(z)}`,
        cofnij: (p) => zeStrzemionami(p, p.zbrojenie.strzemiona.map((q) => (q.id === z.id ? dawna : q))),
      });
    }
  }
  return wynik;
}

/** Wysokość ma każdy kształt. */
const wysokosc = (p: Projekt): number => p.przekroj.h;

const idPrzekroczonych = (s: Stan | null): string[] => s?.sprawdzenia.filter(przekroczone).map((q) => q.id) ?? [];

/** Cofa zmiany, bez których belka jest tak samo dobra. */
function bezZbednych(start: Projekt, projekt: Projekt, poKroku: () => void): Projekt {
  let p = projekt;
  const zostaje = new Set(idPrzekroczonych(stan(p)));
  for (const r of roznice(start, projekt)) {
    poKroku();
    const bez = r.cofnij(p);
    if (idPrzekroczonych(stan(bez)).every((id) => zostaje.has(id))) p = bez;
  }
  return roznice(start, p).length === 0 ? start : p;
}

// --- Opis propozycji ---

function opisz(start: Projekt, projekt: Projekt, przed: { sprawdzenia: Sprawdzenie[]; stal: number; beton: number }, poKroku: () => void): Propozycja | null {
  poKroku();
  const wynik = analizuj(projekt);
  if (!wynik.ok) return null;
  const { sprawdzenia } = wynik.analiza;
  const pozostale = sprawdzenia.filter(przekroczone);
  const zostaje = new Set(pozostale.map((s) => s.id));
  const zmiany = roznice(start, projekt).map(({ cofnij, ...z }): Zmiana => {
    poKroku();

    return { ...z, naprawia: idPrzekroczonych(stan(cofnij(projekt))).filter((id) => !zostaje.has(id)) };
  });
  const stal = { przed: przed.stal, po: wykazStali(projekt, wynik).masa };
  const beton = { przed: przed.beton, po: objetosc(wynik.model.geometria.A, projekt) };
  return {
    projekt, zmiany, pozostale, stal, beton, powod: '',
    skutki: sprawdzenia.flatMap((s) => {
      const dawne = przed.sprawdzenia.find((q) => q.id === s.id);
      return dawne && dawne.wytezenie !== s.wytezenie ? [{ id: s.id, nazwa: s.nazwa, przed: dawne.wytezenie, po: s.wytezenie }] : [];
    }),
    zdanie: `${zmiany.map((z) => z.opis).join('. ')}. ${przyrost('Stal', stal, 'kg', 0)}${beton.po === beton.przed ? '' : `, ${przyrost('beton', beton, 'm³', 2)}`}.${
      pozostale.length > 0 ? ` Zostaje do poprawienia: ${pozostale.map((s) => s.nazwa.toLowerCase()).join(', ')}.` : ''}`,
  };
}

const przyrost = (co: string, { przed, po }: { przed: number; po: number }, jednostka: string, miejsca: number): string =>
  `${co} ${pl(przed, miejsca)} → ${pl(po, miejsca)} ${jednostka}`;

function powod(p: Propozycja, wszystkie: readonly Propozycja[]): string {
  const najmniej = (q: readonly Propozycja[]) => q.every((r) => r.stal.po >= p.stal.po);
  if (zmieniaPrzekroj(p)) {
    return wszystkie.every(zmieniaPrzekroj) ? 'Samo zbrojenie nie wystarczy, belka musi być wyższa.'
      : `Wyższa belka jest sztywniejsza${najmniej(wszystkie) ? ' i potrzebuje najmniej stali' : ''}, ale zabiera wysokość pod stropem.`;
  }
  return najmniej(wszystkie.filter((q) => !zmieniaPrzekroj(q))) ? 'Najmniej stali bez zmiany wysokości belki.' : 'Mniej sztuk do ułożenia, więc łatwiej je związać i zabetonować.';
}
