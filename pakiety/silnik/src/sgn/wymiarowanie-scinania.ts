/**
 * Projektowanie strzemion: od siły poprzecznej do rozstawu, w kolejności z zajęć. Warunek „Ścinanie” idzie w drugą stronę, od gotowych strzemion.
 *
 * Nośności liczy `nosnoscScinania`. Tutaj dochodzi tylko to, czego do sprawdzenia nie trzeba: siła w odległości d od lica, rozstaw, długość
 * odcinka, na którym strzemiona wynikają z obliczeń, i warunki konstrukcyjne.
 */
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import { zaokraglijX, zbudujModel, type Model, type Sekcja, type StrzemionaSekcji } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { niosace } from '../podpory.ts';
import { silyBelki, type Przypadek } from '../statyka/belka.ts';
import { minOdstepPretow, poleKola } from '../przekroj/prety.ts';
import type { StrefaStrzemion } from '../schemat.ts';
import { ROZSTAWY_STRZEMION, rozstawZNormy } from '../strzemiona.ts';
import type { Analiza, Krok, Tablica } from '../wyniki.ts';
import { nosnosciWzdluz } from './index.ts';
import { czySkreca, minimumStrzemion } from './konstrukcja.ts';
import { silaPrzyPodporach } from './przypodporze.ts';
import { najwiekszyCot, nosnoscScinania } from './scinanie.ts';
import { wSytuacji } from './sytuacje.ts';
import { element } from '../krotki.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import { miejscaWymiarowania, wymiarujZginanie, type DanaWymiarowania } from './wymiarowanie.ts';
import { najmniejszeD, pl, tex, texKrotko as t, wysokoscUzyteczna, type Strona } from './wspolne.ts';
import { poleZaPrzekrojem, zakotwieniaGrup } from './zakotwienie.ts';

/** Koniec przęsła przy podporze. Strzemiona dobiera się w każdym osobno. */
export interface MiejsceScinania {
  nazwa: string;
  /** Oś podpory, m, i strona, w którą biegnie od niej belka. */
  x: number;
  znak: 1 | -1;
  /** Do następnej podpory albo do końca belki, m. */
  zasieg: number;
  wspornik: boolean;
  /** Od osi podpory do jej lica, m. */
  polowa: number;
}

/**
 * - `konstrukcyjne`: wystarcza sam beton, więc strzemiona wynikają tylko z minimum
 * - `obliczeniowe`: rozstaw wynika z siły
 * - `zmiazdzenie`: beton nie wytrzyma przy wybranym cot θ, więc żaden rozstaw nie pomoże
 * - `zaGesto`: między potrzebnymi strzemionami nie przejdzie beton
 */
export type StanStrzemion = 'konstrukcyjne' | 'obliczeniowe' | 'zmiazdzenie' | 'zaGesto';

export interface WymiarowanieScinania {
  miejsce: MiejsceScinania;
  stan: StanStrzemion;
  /** Siła w osi podpory i siła do doboru strzemion, kN. */
  VEd: number;
  VEdD: number;
  VEdLico: number;
  /** Jak daleko od osi podpory bierze się siłę do doboru, m. */
  xD: number;
  VRdc: number;
  VRdmax: number;
  cotTheta: number;
  /** Największy rozstaw, przy którym strzemiona przeniosą siłę, mm. null = nie wynika z siły. */
  sPotrzebny: number | null;
  /** Odcinek od osi podpory, na którym siła jest większa od nośności samego betonu, m. */
  lw: number;
  /** Rozstaw przyjęty przy podporze, mm. null = nie ma dobrego. */
  rozstaw: number | null;
  /** Co zrobić, gdy nie ma dobrego rozstawu. */
  rada: string | null;
  /** Strzemiona, które belka ma teraz w odległości d od lica. null = nie ma żadnych. */
  wBelce: Pick<StrzemionaSekcji, 'srednica' | 'ramiona' | 'rozstaw'> | null;
  /** Czy to mniej, niż potrzeba na siłę albo z zasad konstruowania. */
  zaMalo: boolean;
  dane: DanaWymiarowania[];
  kroki: KrokZeZrodlem[];
}

export interface ProjektStrzemion {
  miejsca: WymiarowanieScinania[];
  srednica: number;
  ramiona: number;
  /** Rozstaw tam, gdzie wystarcza sam beton, mm. */
  konstrukcyjny: number;
  /** Strefy do wstawienia do belki. null = w którymś miejscu nie ma dobrego rozstawu. */
  strefy: StrefaStrzemion[] | null;
  /** Strefy gęstsze, niż wyszło z rachunku przy podporach. Program sprawdza każde miejsce belki, także to, w którym prętów jest mniej. */
  zageszczone: StrefaStrzemion[];
}

type Wynik = { model: Model; analiza: Pick<Analiza, 'sgn' | 'sgnPrzesunieta' | 'sprawdzenia' | 'wytezenia'>; zUkladu?: readonly Przypadek[] | undefined };

/** Dlaczego strzemion tej belki nie da się tak zaprojektować. null = da się. */
export function bezProjektuStrzemion({ model: { projekt, przestrzen }, analiza: { sgn } }: Wynik): string | null {
  if (przestrzen && (przestrzen.bok || przestrzen.N || projekt.belka.obrot)) return 'Te wzory są na siłę poprzeczną tylko w pionie, a tę belkę obciąża też siła z boku albo wzdłuż.';

  if (czySkreca(sgn)) return 'Tę belkę coś skręca, a skręcanie też potrzebuje strzemion. Te wzory są na samo ścinanie. Oba razem sprawdza warunek „Ścinanie ze skręcaniem”.';

  if (projekt.obciazenia.some((o) => 'poziom' in o && o.poziom === 'dolna_polka')) return 'Część obciążenia wisi pod belką i strzemiona muszą je jeszcze podnieść. Te wzory są na samo ścinanie. Oba razem sprawdza warunek „Podwieszenie obciążenia od dołu”.';

  return null;
}

/** Siła mniejsza niż ta część największej to zaokrąglenie, a nie ścinanie. */
const PROG = 1e-3;

/** Strefy kończą się co 5 cm, bo z taką dokładnością ustawia się je na budowie, m. */
const KROK_STREFY = 0.05;

/** Strefa, którą dostaje do rachunku belka bez strzemion. */
const BEZ_STRZEMION = 'bez-strzemion';

/** Tyle stref przyjmuje belka. */
const NAJWIECEJ_STREF = 12;

/** Największy rozstaw z listy, który mieści się w granicy. Poniżej listy co 10 mm. */
const doListy = (s: number): number => ROZSTAWY_STRZEMION.find((r) => r <= s + 1e-9) ?? Math.floor(s / 10 + 1e-9) * 10;

function miejscaScinania(model: Model): MiejsceScinania[] {
  const { belka } = model.projekt;
  const podpory = [...niosace(belka.podpory)].sort((a, b) => a.x - b.x);

  return podpory.flatMap((p, i) => {
    const { odOsiDoLica_m, belkaBiegnieTylkoW } = oparcieWModelu(model, p);

    const strony = ([-1, 1] as const).flatMap((znak): MiejsceScinania[] => {
      const nastepna = podpory[i + znak];
      const zasieg = Math.abs((nastepna?.x ?? (znak > 0 ? belka.dlugosc : 0)) - p.x);

      // Kawałek belki, który leży na podporze, nie jest przęsłem.
      return zasieg > odOsiDoLica_m + 1e-9 && (nastepna || belkaBiegnieTylkoW !== -znak) ? [{ nazwa: `Podpora ${p.id}`, x: zaokraglijX(p.x), znak, zasieg, wspornik: !nastepna, polowa: Math.min(odOsiDoLica_m, zasieg / 2) }] : [];
    });

    return strony.length < 2 ? strony : strony.map((m) => ({ ...m, nazwa: `${m.nazwa}, ${m.znak < 0 ? 'z\u00a0lewej' : 'z\u00a0prawej'}` }));
  });
}

/** Siła przy podporze i dalej w głąb przęsła, od osi. */
interface Wykres {
  /** m. */
  odOsi: number[];
  V: number[];
}

/** Siła, która schodzi do tej podpory. Z pary podwojonych stacji nad osią bierze tę, która patrzy na przęsło. */
function wykresOdPodpory(x: Tablica, { Vmin, Vmax }: Analiza['sgn'], m: MiejsceScinania): Wykres & { pierwsza: number } {
  const pierwsza = m.znak > 0 ? x.lastIndexOf(m.x) : x.indexOf(m.x);
  const wynik: Wykres = { odOsi: [], V: [] };

  for (let i = pierwsza; i >= 0 && i < x.length; i += m.znak) {
    const odOsi = zaokraglijX((x[i]! - m.x) * m.znak);
    wynik.odOsi.push(odOsi);
    wynik.V.push(m.znak > 0 ? Vmax[i]! : -Vmin[i]!);

    // Druga stacja nad następną podporą należy już do następnego przęsła.
    if (odOsi >= m.zasieg - 1e-9) break;
  }

  return { ...wynik, pierwsza };
}

/** Ostatnie miejsce, w którym siła jest większa od podanej, m od osi podpory. */
function dokadWieksza({ odOsi, V }: Wykres, granica: number): number {
  for (let i = V.length - 1; i > 0; i--) {
    if (V[i]! > granica) return odOsi[i]!;
    const spadek = V[i - 1]! - V[i]!;

    if (V[i - 1]! > granica) return odOsi[i - 1]! + (spadek > 0 ? ((V[i - 1]! - granica) / spadek) * (odOsi[i]! - odOsi[i - 1]!) : 0);
  }

  return 0;
}

/** Obciążenie g + q, kN/m, gdy od osi do podanego miejsca siła maleje po prostej. null = po drodze jest siła skupiona albo zmienia się obciążenie. */
function obciazeniePo({ odOsi, V }: Wykres, dokad: number): number | null {
  if (odOsi.length < 2) return null;
  const q = (V[0]! - V[1]!) / (odOsi[1]! - odOsi[0]!);
  const proste = odOsi.every((a, i) => a > dokad + 1e-9 || Math.abs(V[0]! - q * a - V[i]!) < 1e-6 * Math.abs(V[0]!));
  const nastepna = odOsi.findIndex((a) => a >= dokad - 1e-9);

  return q > 0 && proste && nastepna > 0 && Math.abs(V[0]! - q * odOsi[nastepna]! - V[nastepna]!) < 1e-6 * Math.abs(V[0]!) ? q : null;
}

const stacjaPrzy = ({ x: stacje }: Model, x: number): number => stacje.reduce((naj, v, i) => (Math.abs(v - x) < Math.abs(element(stacje, naj) - x) ? i : naj), 0);

const sekcjaPrzy = (model: Model, x: number): Sekcja => model.sekcje.find((s) => x >= s.odX - 1e-9 && x <= s.doX + 1e-9)!;

const NAZWY: Record<string, string> = {
  k: 'Wpływ wysokości belki', [String.raw`\rho_l`]: 'Stopień zbrojenia podłużnego', 'v_{min}': 'Najmniejsze naprężenie, które przeniesie beton', 'V_{Rd,c}': 'Nośność samego betonu',
  [String.raw`\nu`]: 'Osłabienie zarysowanego betonu', 'f_{cd}': 'Wytrzymałość obliczeniowa betonu', z: 'Ramię sił', 'f_{ywd}': 'Granica plastyczności strzemion',
  'V_{Rd,max}': 'Nośność ukośnych krzyżulców', 'V_{Rd,s}': 'Nośność przyjętych strzemion',
};

/** Warunki, które każą zagęścić strzemiona niezależnie od siły. */
interface Konstrukcyjne {
  /** 0,75·d w najniższym miejscu, mm. */
  sMax: number;
  /** Rozstaw ze stopnia minimalnego, mm. */
  sRo: number;
  /** 15 średnic pręta ściskanego, mm. null = belka nie potrzebuje takich prętów. */
  sSciskane: number | null;
  fiSciskanego: number;
  rhoMin: number;
}

/**
 * Strzemiona całej belki: przy każdej podporze z siły, a dalej z warunków konstrukcyjnych. Średnica i liczba ramion są takie jak najgrubsze w belce,
 * więc wysokość użyteczna się nie zmienia. null = belki nic nie ścina albo nie ma ona prętów podłużnych.
 */
export function zaprojektujStrzemiona(wynik: Wynik): ProjektStrzemion | null {
  if (bezProjektuStrzemion(wynik)) return null;
  const { analiza } = wynik;
  const { projekt } = wynik.model;
  const L = projekt.belka.dlugosc;
  const typ = [...projekt.zbrojenie.strzemiona].sort((a, b) => b.srednica - a.srednica || b.ramiona - a.ramiona)[0] ?? { srednica: 8, ramiona: 2 };
  const { srednica, ramiona } = typ;

  // Strzemię odsuwa pręty od krawędzi, więc belka bez strzemion ma większe d niż ta, którą projektujemy. Strefa na całej długości nie dodaje stacji.
  const belka = projekt.zbrojenie.strzemiona.length > 0 ? wynik.model
    : zbudujModel({ ...projekt, zbrojenie: { ...projekt.zbrojenie, strzemiona: [{ id: BEZ_STRZEMION, odX: 0, doX: L, srednica, ramiona, rozstaw: ROZSTAWY_STRZEMION[0] }] } });

  const model = wSytuacji(belka, analiza.sprawdzenia.find((s) => s.id === 'scinanie')?.sytuacja ?? 'trwala');
  const Asw = model.geometria.srodniki.length * ramiona * poleKola(srednica);
  const strzemiona = (rozstaw: number): StrzemionaSekcji => ({ indeksStrefy: 0, srednica, ramiona, rozstaw, Asw, Asw1: Asw });

  const przyRo = minimumStrzemion(model, { strzemiona: strzemiona(1) } as Sekcja);
  const sciskane = miejscaWymiarowania(model).map((m) => wymiarujZginanie(model, analiza, m.strona, m)?.pretySciskane?.srednica).filter((fi) => fi !== undefined);
  const fiSciskanego = Math.min(...sciskane);

  const zasady: Konstrukcyjne = {
    sMax: Math.min(...model.sekcje.map((s) => rozstawZNormy(model, s))), sRo: przyRo.rho / przyRo.min, rhoMin: przyRo.min,
    sSciskane: sciskane.length > 0 ? 15 * fiSciskanego : null, fiSciskanego,
  };

  if (!Number.isFinite(zasady.sMax)) return null;
  const konstrukcyjny = doListy(Math.min(zasady.sMax, zasady.sRo, zasady.sSciskane ?? Infinity));

  const lbd = zakotwieniaGrup(model);
  const najwieksza = Math.max(...analiza.sgn.Vmax, ...analiza.sgn.Vmin.map((v) => -v));

  const miejsca = miejscaScinania(model).flatMap((m) => {
    const wykres = wykresOdPodpory(model.x, analiza.sgn, m);

    if (wykres.pierwsza < 0 || !(wykres.V[0]! > PROG * najwieksza)) return [];
    const w = zaprojektujMiejsce({ model, analiza, lbd, strzemiona, zasady, konstrukcyjny }, m, wykres);

    return w ? [w] : [];
  });

  if (miejsca.length === 0) return null;
  const zPodpor = strefy(miejsca, { srednica, ramiona, konstrukcyjny }, L);
  const wstawione = zPodpor && dogesc({ model, analiza, zUkladu: wynik.zUkladu, strzemiona, najmniej: minOdstepPretow(srednica, projekt.materialy.kruszywo) + srednica }, zPodpor);

  return {
    miejsca, srednica, ramiona, konstrukcyjny, strefy: wstawione && polacz(wstawione).map((s, i) => ({ ...s, id: `strefa-${i + 1}` })),
    zageszczone: wstawione?.filter((s, i) => s.rozstaw < zPodpor![i]!.rozstaw) ?? [],
  };
}

interface Kontekst {
  model: Model;
  analiza: Wynik['analiza'];
  lbd: readonly number[];
  strzemiona: (rozstaw: number) => StrzemionaSekcji;
  zasady: Konstrukcyjne;
  konstrukcyjny: number;
}

function zaprojektujMiejsce({ model, analiza, lbd, strzemiona, zasady, konstrukcyjny }: Kontekst, m: MiejsceScinania, wykres: Wykres & { pierwsza: number }): WymiarowanieScinania | null {
  const { projekt: { zbrojenie, materialy, parametry }, geometria: { bw }, beton, stalStrzemion } = model;
  const { Mmin, Mmax } = analiza.sgnPrzesunieta;
  const wMiejscu = (odOsi: number) => m.x + m.znak * odOsi;

  /** Rozciągana strona i jej d w podanej odległości od osi. */
  const pretyW = (odOsi: number): { strona: Strona; d: number } => {
    const x = wMiejscu(odOsi);
    const i = model.x.reduce((naj, v, k) => (Math.abs(v - x) < Math.abs(model.x[naj]! - x) ? k : naj), wykres.pierwsza);
    const strona: Strona = Mmax[i]! >= -Mmin[i]! ? 'dol' : 'gora';

    return { strona, d: wysokoscUzyteczna(model, sekcjaPrzy(model, x), strona) };
  };

  const doMiejsca = (d: number) => Math.min(m.polowa + d / 1000, m.wspornik ? m.zasieg : m.zasieg / 2);
  const { strona, d } = pretyW(doMiejsca(pretyW(m.polowa).d));

  if (d === 0) return null;
  // Warunek „Ścinanie” liczy odległość z mniejszego d, więc tutaj też, żeby dobrane strzemiona go spełniały.
  const dMin = najmniejszeD(model, sekcjaPrzy(model, wMiejscu(doMiejsca(d))));
  const xD = doMiejsca(dMin);

  const VEd = wykres.V[0]!;
  const sila = silaPrzyPodporach(model, analiza.sgn, model.sekcje.map(() => dMin));
  const [przyPodporze, VEdLico] = [sila.wOdleglosciD[wykres.pierwsza]!, sila.pelna[wykres.pierwsza]!];
  // Obciążenie do góry potrafi zwiększyć siłę dalej w przęśle.
  const dalej = wykres.V.reduce((naj, v, i) => (wykres.odOsi[i]! >= xD ? Math.max(naj, v) : naj), 0);
  const VEdD = Math.max(przyPodporze, dalej);

  const sekcja = sekcjaPrzy(model, wMiejscu(xD));
  const Asl = poleZaPrzekrojem(model, sekcja, strona, lbd, d, wMiejscu(xD));

  const zTarczy = PracaTarcz.belki(model)?.krokRamienia(stacjaPrzy(model, wMiejscu(xD)), strona);

  const nosnosc = (rozstaw: number, cotTheta: number, slad?: Krok[]) =>
    nosnoscScinania(model, { ...sekcja, strzemiona: strzemiona(rozstaw) }, { VEd: VEdD, MEd: strona === 'dol' ? 1 : -1, TEd: 0, Asl, cotTheta, zTarczy }, slad);

  const { Asw, srednica, ramiona } = strzemiona(1);
  const pod45 = nosnosc(ROZSTAWY_STRZEMION[0], 1);
  const { VRdc } = pod45;

  const kroki: Krok[] = [];

  const dodaj = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt: string) =>
    kroki.push({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

  /** Kroki, które zapisała sama nośność. */
  const zNosnosci = (slad: readonly Krok[], ...symbole: string[]) => {
    for (const symbol of symbole) kroki.push(...slad.filter((k) => k.symbol === symbol).map((k) => ({ ...k, nazwa: NAZWY[symbol]! })));
  };

  const qDoD = xD < m.polowa + dMin / 1000 - 1e-9 ? null : obciazeniePo(wykres, xD);

  if (dalej > przyPodporze * (1 + 1e-9)) {
    dodaj('V_{Ed,d}', 'Siła do doboru strzemion', 'Obciążenie działa tu też do góry, więc największa siła nie leży przy podporze. Bierzemy największą w całym przęśle.', VEdD, 'kN',
      String.raw`V_{Ed,d} = \max V_{Ed}(x)`, tex(VEdD), '6.2.1(8)');
  } else {
    dodaj('V_{Ed,d}', 'Siła w odległości d od lica podpory', `Obciążenie bliżej podpory schodzi do niej wprost przez beton, więc strzemiona dobiera się na siłę z odległości d od lica. a_n to odległość osi podpory od jej lica.${qDoD === null
      ? ' ΔV to obciążenie rozłożone między osią podpory a tym miejscem. Siły skupionej się tu nie odejmuje.' : ''}${dMin < d ? ' Pręty po drugiej stronie belki mają tu mniejsze d, więc odległość liczymy z niego.' : ''}`, VEdD, 'kN',
    qDoD === null ? String.raw`V_{Ed,d} = V_{Ed} - \Delta V` : 'V_{Ed,d} = V_{Ed} - (g + q) \\cdot (a_n + d)',
    qDoD === null ? `${tex(VEd, 2)} - ${tex(VEd - VEdD, 2)}` : String.raw`${tex(VEd, 2)} - ${t(qDoD)} \cdot (${t(m.polowa, 3)} + ${t(dMin / 1000, 4)})`, '6.2.1(8)');
  }

  const cot = VEdD <= VRdc ? 1 : parametry.cotTheta ?? najwiekszyCot(model, VEdLico, pod45.VRdmax) ?? parametry.cotThetaMin;
  const { VRdmax, VRds: VRdsProby } = nosnosc(ROZSTAWY_STRZEMION[0], cot);
  const slad: Krok[] = [];
  nosnosc(ROZSTAWY_STRZEMION[0], cot, slad);
  const zeSladu = (symbol: string): number => slad.find((k) => k.symbol === symbol)!.wynik;
  zNosnosci(slad, 'k', String.raw`\rho_l`, 'v_{min}', 'V_{Rd,c}');
  const potrzebne = VEdD > VRdc;
  dodaj('V_{Ed,d} / V_{Rd,c}', potrzebne ? 'Strzemiona z obliczeń' : 'Wystarczą strzemiona konstrukcyjne', potrzebne
    ? 'Beton sam nie przeniesie tej siły. Całą muszą przenieść strzemiona, bo nośności betonu i strzemion się nie dodaje.'
    : 'Beton sam przeniesie tę siłę. Strzemiona i tak muszą być, ale tylko tyle, ile każą zasady konstruowania.',
  (100 * VEdD) / VRdc, '%', String.raw`V_{Ed,d} \le V_{Rd,c}`, String.raw`${tex(VEdD)} ${potrzebne ? '>' : String.raw`\le`} ${tex(VRdc)}`, '6.2.1(3), 6.2.1(5)');

  let stan: StanStrzemion = potrzebne ? 'obliczeniowe' : 'konstrukcyjne';
  let [sPotrzebny, rada]: [number | null, string | null] = [null, null];
  let lw = 0;
  const { cotThetaMin, cotThetaMax } = parametry;

  if (potrzebne) {
    zNosnosci(slad, String.raw`\nu`, 'f_{cd}', 'z');
    const qDoLica = obciazeniePo(wykres, m.polowa);
    dodaj('V_{Ed,l}', 'Pełna siła w licu podpory', 'Beton przy podporze ściska cała siła, która do niej dochodzi. Obciążenie nad samą podporą już go nie ściska. Na zajęciach bierze się często siłę z osi, trochę większą.', VEdLico, 'kN',
      qDoLica === null ? String.raw`V_{Ed,l} = V_{Ed}(a_n)` : 'V_{Ed,l} = V_{Ed} - (g + q) \\cdot a_n',
      qDoLica === null ? tex(VEdLico, 2) : String.raw`${tex(VEd, 2)} - ${t(qDoLica)} \cdot ${t(m.polowa, 3)}`, '6.2.1(8)');

    if (parametry.cotTheta === null) {
      dodaj(String.raw`\cot\theta`, 'Pochylenie krzyżulców', 'Największe, przy którym beton jeszcze wytrzymuje, bo wtedy strzemion trzeba najmniej. Możesz też wybrać je samodzielnie.', cot, '',
        String.raw`\cot\theta = \min(\cot(\frac{1}{2} \arcsin\frac{2 \cdot V_{Ed,l}}{b_w \cdot z \cdot \nu \cdot f_{cd}}); ${t(cotThetaMax)})`,
        String.raw`\min(\cot(\frac{1}{2} \arcsin ${tex(Math.min(1, VEdLico / pod45.VRdmax), 3)}); ${t(cotThetaMax)})`, '6.2.3(2), NA.2.5');
    } else {
      dodaj(String.raw`\cot\theta`, 'Pochylenie krzyżulców', `Wybrane z góry, w granicach z załącznika krajowego. Większe oszczędza strzemiona, a mocniej ściska beton.`, cot, '',
        String.raw`${t(cotThetaMin)} \le \cot\theta \le ${t(cotThetaMax)}`, t(cot), '6.2.3(2), NA.2.5');
    }

    zNosnosci(slad, 'V_{Rd,max}');
    const zmiazdzy = VEdLico > VRdmax * (1 + 1e-9);
    dodaj('V_{Ed,l} / V_{Rd,max}', zmiazdzy ? 'Beton się zmiażdży' : 'Beton się nie zmiażdży', 'Tu liczy się pełna siła przy podporze. Gdy jest większa od nośności krzyżulców, gęstsze strzemiona nie pomogą.', (100 * VEdLico) / VRdmax, '%',
      String.raw`V_{Ed,l} \le V_{Rd,max}`, String.raw`${tex(VEdLico)} ${zmiazdzy ? '>' : String.raw`\le`} ${tex(VRdmax)}`, '6.2.1(8), 6.2.3(3)');

    lw = Math.min(dokadWieksza(wykres, VRdc), m.zasieg);

    if (zmiazdzy) {
      stan = 'zmiazdzenie';
      const wolny = { ...model, projekt: { ...model.projekt, parametry: { ...parametry, cotTheta: null } } };
      const inny = najwiekszyCot(wolny, VEdLico, pod45.VRdmax);
      rada = inny === null || parametry.cotTheta === null ? 'Beton zmiażdży się przy każdym pochyleniu krzyżulców. Zwiększ przekrój albo klasę betonu.'
        : `Przy tym cot θ beton się zmiażdży. Wytrzyma przy cot θ do ${pl(Math.floor(inny * 100) / 100, 2)}.`;
    } else {
      // Nośność strzemion rośnie wprost z ich gęstością, więc wystarcza jedna próba.
      sPotrzebny = (ROZSTAWY_STRZEMION[0] * VRdsProby) / VEdD;
      zNosnosci(slad, 'f_{ywd}');
      dodaj('s', 'Potrzebny rozstaw strzemion', 'Przy takim rozstawie strzemiona przecięte jedną ukośną rysą przenoszą dokładnie tę siłę. Rzadziej stać nie mogą.', sPotrzebny, 'mm',
        String.raw`s = \frac{A_{sw}}{V_{Ed,d}} \cdot z \cdot f_{ywd} \cdot \cot\theta`,
        String.raw`\frac{${tex(Asw)}}{${tex(VEdD, 2)} \cdot 10^3} \cdot ${tex(zeSladu('z'))} \cdot ${tex(zeSladu('f_{ywd}'))} \cdot ${t(cot, 3)}`, '6.2.3(3) (6.8)');
      const qDoLw = obciazeniePo(wykres, lw);
      dodaj('l_w', 'Odcinek ze strzemionami z obliczeń', 'Od osi podpory do miejsca, w którym siła spada do nośności samego betonu. Dalej wystarczają strzemiona konstrukcyjne.', lw, 'm',
        qDoLw === null ? 'V_{Ed}(l_w) = V_{Rd,c}' : String.raw`l_w = \frac{V_{Ed} - V_{Rd,c}}{g + q}`,
        qDoLw === null ? `V_{Ed}(${tex(lw, 2)}) = ${tex(VRdc)}` : String.raw`\frac{${tex(VEd, 2)} - ${tex(VRdc, 2)}}{${t(qDoLw)}}`, '6.2.1(5)');
    }
  }

  let rozstaw: number | null = null;

  if (stan !== 'zmiazdzenie') {
    const zasadyIle = Math.min(zasady.sMax, zasady.sRo, zasady.sSciskane ?? Infinity);
    rozstaw = doListy(Math.min(sPotrzebny ?? Infinity, zasadyIle));
    const wSwietle = minOdstepPretow(srednica, materialy.kruszywo);
    dodaj('s_{l,max}', 'Największy rozstaw wzdłuż belki', 'Każda ukośna rysa musi trafić na strzemię.', zasady.sMax, 'mm', String.raw`s_{l,max} = 0{,}75 \cdot d`, String.raw`0{,}75 \cdot ${tex(zasady.sMax / 0.75)}`, '9.2.2(6) (9.6N)');
    dodaj(String.raw`\rho_{w,min}`, 'Najmniejszy stopień zbrojenia strzemionami', 'Tyle strzemion trzeba, żeby pierwsza ukośna rysa nie zniszczyła belki od razu.', zasady.rhoMin * 100, '%',
      String.raw`\rho_{w,min} = \frac{0{,}08 \cdot \sqrt{f_{ck}}}{f_{ywk}}`, String.raw`\frac{0{,}08 \cdot \sqrt{${t(model.beton28.fck)}}}{${t(stalStrzemion.fyk)}} \cdot 100`, '9.2.2(5) (9.5N)');

    if (zasady.sSciskane !== null) {
      dodaj('s_{cl}', 'Rozstaw, który trzyma pręty ściskane', 'Rzadsze strzemiona nie powstrzymają ściskanego pręta przed wyboczeniem i nie wolno go wtedy liczyć.', zasady.sSciskane, 'mm',
        String.raw`s_{cl} = 15 \cdot \phi`, String.raw`15 \cdot ${t(zasady.fiSciskanego)}`, '9.2.1.2(3)');
    }

    if (rozstaw < wSwietle + srednica) {
      stan = 'zaGesto';
      rozstaw = null;
      rada = `Strzemiona ⌀${pl(srednica)} musiałyby stać co ${pl(Math.floor(sPotrzebny ?? zasadyIle))} mm, a wtedy nie przejdzie między nimi beton. Weź grubsze albo z większą liczbą ramion.`;
    } else {
      const s = rozstaw;

      const granice = [
        ...(sPotrzebny === null ? [] : [['s', sPotrzebny] as const]), ['s_{l,max}', zasady.sMax] as const, ...(zasady.sSciskane === null ? [] : [['s_{cl}', zasady.sSciskane] as const]),
        ...(zasady.sRo < Math.min(sPotrzebny ?? Infinity, zasady.sMax) ? [[String.raw`\frac{A_{sw}}{\rho_{w,min} \cdot b_w}`, zasady.sRo] as const] : []),
      ];

      dodaj('s_{prov}', 'Przyjęty rozstaw', 'Najbliższy mniejszy z tych, które zwykle stosuje się na budowie.', s, 'mm',
        granice.length > 1 ? String.raw`s_{prov} \le \min(${granice.map(([nazwa]) => nazwa).join('; ')})` : String.raw`s_{prov} \le s_{l,max}`,
        granice.length > 1 ? String.raw`${t(s)} \le \min(${granice.map(([, v]) => t(v)).join('; ')})` : String.raw`${t(s)} \le ${t(zasady.sMax, 1)}`, '9.2.2');
      const przyjete: Krok[] = [];
      const { VRds } = nosnosc(s, cot, przyjete);

      if (potrzebne) {
        zNosnosci(przyjete, 'V_{Rd,s}');
        dodaj('V_{Ed,d} / V_{Rd,s}', 'Strzemiona wystarczą', 'Przyjęty rozstaw jest mniejszy od potrzebnego, więc zostaje zapas.', (100 * VEdD) / VRds, '%', String.raw`V_{Ed,d} \le V_{Rd,s}`, String.raw`${tex(VEdD)} \le ${tex(VRds)}`, '6.2.3(3)');
      }

      const rho = Asw / (s * bw);
      dodaj(String.raw`\rho_w`, 'Stopień zbrojenia strzemionami', `Nie mniejszy od najmniejszego, ${pl(zasady.rhoMin * 100, 3)}%.`, rho * 100, '%',
        String.raw`\rho_w = \frac{A_{sw}}{s_{prov} \cdot b_w} \ge \rho_{w,min}`, String.raw`\frac{${tex(Asw)}}{${t(s)} \cdot ${t(bw)}} \cdot 100`, '9.2.2(5) (9.4)');

      if (potrzebne) {
        const { VRds: VRds45, VRdmax: VRdmax45 } = nosnosc(s, 1);
        const AswMax = (Asw * VRdmax45) / VRds45;
        dodaj('A_{sw,max}', 'Największe skuteczne pole strzemion', Asw <= AswMax
          ? 'Większe pole przy tym rozstawie już nic nie da, bo przy cot θ = 1 beton zmiażdży się, zanim stal popłynie. Przyjęte strzemię jest mniejsze.'
          : 'Przyjęte strzemiona są mocniejsze, niż beton potrafi wykorzystać. Możesz wziąć cieńsze.', AswMax / 100, 'cm²',
        String.raw`A_{sw,max} = \frac{\nu \cdot f_{cd} \cdot b_w \cdot s_{prov}}{2 \cdot f_{ywd}}`,
        String.raw`\frac{${tex(zeSladu(String.raw`\nu`), 3)} \cdot ${tex(zeSladu('f_{cd}'), 2)} \cdot ${t(bw)} \cdot ${t(s)}}{2 \cdot ${tex(zeSladu('f_{ywd}'))}} \cdot 10^{-2}`, '6.2.3(3) (6.12)');

        if (konstrukcyjny > s) {
          dodaj('s_2', 'Rozstaw poza tym odcinkiem', 'Tam wystarcza sam beton, więc rozstaw wynika tylko z zasad konstruowania.', konstrukcyjny, 'mm',
            String.raw`s_2 \le \min(s_{l,max}; \frac{A_{sw}}{\rho_{w,min} \cdot b_w}${zasady.sSciskane === null ? '' : '; s_{cl}'})`,
            String.raw`${t(konstrukcyjny)} \le \min(${t(zasady.sMax, 1)}; ${t(zasady.sRo, 1)}${zasady.sSciskane === null ? '' : `; ${t(zasady.sSciskane)}`})`, '9.2.2');
        }
      }
    }
  }

  // Belka bez strzemion ma je tutaj tylko po to, żeby policzyć d.
  const wBelce = zbrojenie.strzemiona.some((s) => s.id === BEZ_STRZEMION) ? null : sekcja.strzemiona;
  const najrzadziej = Math.min(sPotrzebny ?? Infinity, zasady.sMax, zasady.sRo, zasady.sSciskane ?? Infinity);
  const zaMalo = !wBelce || wBelce.rozstaw > Math.min(zasady.sMax, zasady.sSciskane ?? Infinity) + 1e-9 || wBelce.Asw / wBelce.rozstaw < (Asw / najrzadziej) * (1 - 1e-9);

  const dana = (symbol: string, nazwa: string, wartosc: number, jednostka = '', miejsca = 0): DanaWymiarowania => ({ symbol, nazwa, wartosc, jednostka, miejsca });

  return {
    miejsce: m, stan, VEd, VEdD, VEdLico, xD, VRdc, VRdmax, cotTheta: cot, sPotrzebny, lw, rozstaw, rada, wBelce, zaMalo, kroki: wgNormy('EC2-1-1:2008', kroki),
    dane: [
      dana('V_Ed', 'Siła poprzeczna w osi podpory, największa ze wszystkich układów obciążeń', VEd, 'kN', 1),
      ...(qDoD === null ? [] : [dana('g + q', 'Obciążenie rozłożone ze współczynnikami', qDoD, 'kN/m', 1)]),
      dana('b_w', 'Szerokość środnika', bw, 'mm'), dana('d', `Wysokość użyteczna, z prętów ${strona === 'dol' ? 'dolnych' : 'górnych'} belki`, d, 'mm', Number.isInteger(d) ? 0 : 1), dana('a_n', 'Od osi podpory do jej lica', m.polowa * 1000, 'mm'),
      dana('A_sl', 'Pręty rozciągane, które sięgają dość daleko poza to miejsce', Asl / 100, 'cm²', 2),
      dana('ϕ_s', 'Średnica strzemion', srednica, 'mm'), dana('n', 'Liczba ramion strzemienia', ramiona), dana('A_sw', 'Pole wszystkich ramion jednego strzemienia', Asw / 100, 'cm²', 2),
      dana('c_nom', 'Otulina strzemion', zbrojenie.otulina, 'mm'),
      dana('f_ck', 'Wytrzymałość charakterystyczna betonu na ściskanie', beton.fck, 'MPa', Number.isInteger(beton.fck) ? 0 : 1), dana('α_cc', 'Wpływ długotrwałego obciążenia', parametry.alfaCC, '', 2), dana('γ_C', 'Współczynnik bezpieczeństwa betonu', parametry.gammaC, '', 2),
      dana('f_ywk', 'Charakterystyczna granica plastyczności strzemion', stalStrzemion.fyk, 'MPa'), dana('γ_S', 'Współczynnik bezpieczeństwa stali', parametry.gammaS, '', 2),
    ],
  };
}

/** Kolejne odcinki belki, każdy z najgęstszymi strzemionami, jakich potrzebuje. */
function strefy(miejsca: readonly WymiarowanieScinania[], { srednica, ramiona, konstrukcyjny }: Pick<ProjektStrzemion, 'srednica' | 'ramiona' | 'konstrukcyjny'>, L: number): StrefaStrzemion[] | null {
  const geste = miejsca.flatMap(({ miejsce: { x, znak }, lw, rozstaw }) => {
    if (rozstaw === null) return null;

    if (rozstaw >= konstrukcyjny || lw === 0) return [];
    const koniec = Math.ceil((lw - 1e-9) / KROK_STREFY) * KROK_STREFY;

    return [{ od: znak > 0 ? x : zaokraglijX(Math.max(x - koniec, 0)), do: znak > 0 ? zaokraglijX(Math.min(x + koniec, L)) : x, rozstaw }];
  });

  if (geste.some((g) => g === null)) return null;
  const odcinki = geste as { od: number; do: number; rozstaw: number }[];
  const granice = [...new Set([0, L, ...odcinki.flatMap((o) => [o.od, o.do])])].sort((a, b) => a - b);

  let czesci = polacz(granice.slice(1).map((doX, i) => {
    const odX = granice[i]!;

    return { odX, doX, rozstaw: Math.min(konstrukcyjny, ...odcinki.filter((o) => o.od <= odX && o.do >= doX).map((o) => o.rozstaw)) };
  }));

  // Krótki kawałek z rzadszymi strzemionami niczego nie oszczędza, a jest kolejnym rozstawem do pomylenia.
  for (;;) {
    const krotka = czesci.map((c, i) => ({ c, dlugosc: c.doX - c.odX, sasiedzi: [czesci[i - 1]?.rozstaw, czesci[i + 1]?.rozstaw].filter((r) => r !== undefined) }))
      .filter(({ c, sasiedzi }) => sasiedzi.length > 0 && sasiedzi.every((r) => r < c.rozstaw)).sort((a, b) => a.dlugosc - b.dlugosc)[0];

    if (!krotka || (krotka.dlugosc * 1000 >= 2 * krotka.c.rozstaw && czesci.length <= NAJWIECEJ_STREF)) break;
    czesci = polacz(czesci.map((c) => (c === krotka.c ? { ...c, rozstaw: Math.max(...krotka.sasiedzi) } : c)));
  }

  return czesci.map((c, i) => ({ id: `strefa-${i + 1}`, ...c, srednica, ramiona }));
}

/** Sąsiednie strefy z tym samym rozstawem to jedna strefa. */
const polacz = <T extends { odX: number; doX: number; rozstaw: number }>(strefy: readonly T[]): T[] => strefy.reduce<T[]>((lista, s) => {
  const poprzednia = lista.at(-1);

  return poprzednia?.rozstaw === s.rozstaw ? [...lista.slice(0, -1), { ...poprzednia, doX: s.doX }] : [...lista, s];
}, []);

/**
 * Ta sama belka na tych samych stacjach, z innymi strefami strzemion, i numer strefy każdej stacji. Na granicy stref pierwsza z podwojonych
 * stacji należy do lewej, druga do prawej, a w pojedynczej liczą się rzadsze strzemiona.
 */
function zeStrefami(model: Model, podane: readonly StrefaStrzemion[], strzemiona: Kontekst['strzemiona']): { model: Model; strefaStacji: number[] } {
  const { x: stacje, sekcje, sekcjaStacji } = model;
  const strefy = podane.map((f) => ({ ...f, odX: zaokraglijX(f.odX), doX: zaokraglijX(f.doX) }));

  const czesci = sekcje.flatMap((s) => strefy.flatMap((f, strefa) => (f.odX < s.doX && f.doX > s.odX
    ? [{ stara: s.indeks, strefa, sekcja: { ...s, odX: Math.max(s.odX, f.odX), doX: Math.min(s.doX, f.doX), strzemiona: strzemiona(f.rozstaw) } }] : [])));

  const numery = Array.from(stacje, (x, i) => {
    const mozliwe = czesci.flatMap(({ stara, sekcja }, k) => (stara === sekcjaStacji[i] && x >= sekcja.odX - 1e-9 && x <= sekcja.doX + 1e-9 ? [k] : []));

    if (stacje[i + 1] === x) return mozliwe[0]!;

    if (stacje[i - 1] === x) return mozliwe.at(-1)!;

    return mozliwe.reduce((a, k) => (czesci[k]!.sekcja.strzemiona.rozstaw > czesci[a]!.sekcja.strzemiona.rozstaw ? k : a));
  });

  return { model: { ...model, sekcje: czesci.map(({ sekcja }, indeks) => ({ ...sekcja, indeks })), sekcjaStacji: Uint16Array.from(numery) }, strefaStacji: numery.map((k) => czesci[k]!.strefa) };
}

/**
 * Sprawdza dobrane strefy tym samym rachunkiem co warunki „Ścinanie” i „Zginanie” i zagęszcza te, w których nośności brakuje. Na ścinanie zdarza
 * się to tam, gdzie pręty kończą się w przęśle albo rozciągana jest druga strona, i wtedy, gdy o belce decyduje zmiażdżenie betonu. Na zginanie
 * wtedy, gdy rzadsze strzemiona przestałyby trzymać pręty ściskane, na które belka liczy.
 */
function dogesc({ model, analiza: { sgn, wytezenia }, zUkladu, strzemiona, najmniej }: Pick<Kontekst, 'model' | 'analiza' | 'strzemiona'> & Pick<Wynik, 'zUkladu'> & {
  /** Najmniejszy rozstaw, przy którym między strzemionami przejdzie beton, mm. */
  najmniej: number;
}, poczatkowe: readonly StrefaStrzemion[]): StrefaStrzemion[] {
  const statyka = silyBelki(model, zUkladu);
  let wynik = [...poczatkowe];

  for (;;) {
    const { model: ze, strefaStacji } = zeStrefami(model, wynik, strzemiona);
    const po = nosnosciWzdluz(ze, sgn, statyka.ok ? statyka.wartosc : undefined).wytezenia;
    const brakuje = (i: number) => (po.scinanie[i]! > 1 && Number.isFinite(po.scinanie[i]!)) || (po.zginanie[i]! > 1 && wytezenia.zginanie[i]! <= 1);
    const zaRzadkie = wynik.filter((s, nr) => doListy(s.rozstaw - 1) >= najmniej && strefaStacji.some((q, i) => q === nr && brakuje(i)));

    if (zaRzadkie.length === 0) return wynik;
    const najrzadszy = Math.max(...zaRzadkie.map((s) => s.rozstaw));
    wynik = wynik.map((s) => (s.rozstaw === najrzadszy && zaRzadkie.includes(s) ? { ...s, rozstaw: doListy(s.rozstaw - 1) } : s));
  }
}
