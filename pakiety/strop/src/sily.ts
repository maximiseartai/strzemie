/**
 * Siły na każdym styku stropu, od płyty do gruntu. Wszystkie są charakterystyczne i rozłożone na składniki: stałe i każde pole obciążenia
 * zmiennego osobno. Kombinacje robi dopiero element, który je dostaje.
 *
 * Pole to kawałek podłogi, który jest obciążony cały albo wcale. Płyta dzieli obciążenie na swoje przęsła, a żebro dzieli każde z nich
 * jeszcze raz na swoje. To samo pole obciąża kilka żeber naraz i dzięki temu wiadomo, co może wystąpić razem.
 */
import type { IdOddzialywania, Plyta, Projekt, Uwaga } from '@strzemie/silnik';
import { ciezarStopy, slupNad } from './na-uklad.ts';
import { kluczSztuki, polozenia, podporyElementu, zbudujGraf, type Polozenie, type Sztuka } from './graf.ts';
import { CALOSC, odpowiedz, podPlyta, portW, type Odpowiedz, type Reakcje } from './odpowiedz.ts';
import { nazwaElementu, PODSTAWA, type Droga, type Element, type Polaczenie, type Skladanie, type Slup, type Stopa, type Teczka } from './schemat.ts';
import { zKropka } from '@strzemie/silnik/zapis';

/** W dół na odbiorcę, kN, a z płyty kN na metr belki. Moment kNm i siła pozioma kN mają tylko słup i stopa. */
export interface Sila {
  R: number;
  M: number;
  H: number;
}

export interface Pole extends Sila {
  dzialanie: IdOddzialywania;
}

export interface Skladniki {
  stale: Sila;
  /** Klucz jest ten sam wszędzie, gdzie działa ten sam kawałek obciążenia. */
  pola: ReadonlyMap<string, Pole>;
}

/** Ta sama siła złożona na oba sposoby. Program zawsze zna obie, a wybór w teczce mówi, którą bierze element niżej. */
export type SilaStyku = Record<Skladanie, Skladniki>;

export interface Oddana {
  /** Dokąd idzie. null = ta podpora nie ma odbiorcy, więc trzyma ją ściana albo coś spoza teczki. */
  polaczenie: Polaczenie | null;
  podpora: string;
  /** Miejsce podpory na elemencie, m. */
  x: number;
  sila: SilaStyku;
}

export interface SilySztuki {
  sztuka: Sztuka;
  /** Dokument, z którego policzono siły. Belka pod płytą ma w nim ciężar bez płyty. */
  dokument: Projekt | Plyta | Slup | Stopa;
  dostaje: { polaczenie: Polaczenie; sila: SilaStyku }[];
  /** Po jednej na połączenie, a podpory bez połączeń po jednej. Stopa oddaje siły gruntowi, w środku spodu. */
  oddaje: Oddana[];
  /** Słup: siły u góry i u dołu, z jego ciężarem. Stopa: na wierzchu i w spodzie. Belka i płyta ich nie mają. */
  przekroje: { gora: SilaStyku; dol: SilaStyku } | null;
}

export type Sily =
  | {
    ok: true;
    /** Od góry stropu w dół. */
    sztuki: ReadonlyMap<string, SilySztuki>;
    polozenia: ReadonlyMap<string, Polozenie>;
    /** Elementy bez wyniku i dlaczego. `zrodlo` = to w nim jest błąd, a reszta tylko na niego czeka. */
    nieliczone: ReadonlyMap<string, { zrodlo: boolean; powod: string }>;
    uwagi: Uwaga[];
  }
  | { ok: false; petla: string[]; uwagi: Uwaga[] };

const SKLADANIA = ['zajecia', 'uklad'] as const satisfies readonly Skladanie[];
const zero = (): Sila => ({ R: 0, M: 0, H: 0 });

/** Składniki w trakcie zbierania. */
interface Suma extends Skladniki {
  pola: Map<string, Pole>;
}
const nowaSuma = (): Suma => ({ stale: zero(), pola: new Map() });

function dodajStale(suma: Suma, { R, M, H }: Sila, ile = 1): Suma {
  const { stale } = suma;
  [stale.R, stale.M, stale.H] = [stale.R + ile * R, stale.M + ile * M, stale.H + ile * H];
  return suma;
}

/** Pole, które przyszło kilkoma drogami, zostaje jednym polem. */
function dodajPole(suma: Suma, id: string, dzialanie: IdOddzialywania, { R, M, H }: Sila, ile = 1): Suma {
  const p = suma.pola.get(id);
  if (p) [p.R, p.M, p.H] = [p.R + ile * R, p.M + ile * M, p.H + ile * H];
  else suma.pola.set(id, { dzialanie, R: ile * R, M: ile * M, H: ile * H });
  return suma;
}

function dodajSkladniki(suma: Suma, s: Skladniki, przelicz: (q: Sila) => Sila = (q) => q): Suma {
  dodajStale(suma, przelicz(s.stale));
  for (const [id, p] of s.pola) dodajPole(suma, id, p.dzialanie, przelicz(p));
  return suma;
}

/** Jak na zajęciach: z każdej kategorii zostaje jedna liczba, największa reakcja. Skąd się wzięła, następny element już nie wie. */
function zwin(s: Skladniki, styk: string): Skladniki {
  const suma = dodajStale(nowaSuma(), s.stale);
  for (const { dzialanie, R } of s.pola.values()) if (R > 0) dodajPole(suma, `${styk}/${dzialanie}`, dzialanie, { ...zero(), R });
  return suma;
}

/** Tyle widać na styku: stałe i skrajne wartości zmiennych, każda kategoria osobno. */
export interface SkrajneStyku {
  stale: number;
  zmienne: { dzialanie: IdOddzialywania; max: number; min: number }[];
}

export function skrajneStyku({ stale, pola }: Skladniki): SkrajneStyku {
  const wg = new Map<IdOddzialywania, { max: number; min: number }>();
  for (const { dzialanie, R } of pola.values()) {
    const k = wg.get(dzialanie) ?? { max: 0, min: 0 };
    if (R > 0) k.max += R;
    else k.min += R;
    wg.set(dzialanie, k);
  }
  return { stale: stale.R, zmienne: [...wg].map(([dzialanie, k]) => ({ dzialanie, ...k })) };
}

/** Szerokość, z której podpora zbiera obciążenie płyty równomiernej, m. */
const szerokoscPasma = ({ porty }: Extract<Odpowiedz, { ok: true }>, podpora: number): number => porty.get(CALOSC)!.reduce((s, c) => s + c.R[podpora]!, 0);

export function policzSily(teczka: Teczka): Sily {
  const graf = zbudujGraf(teczka);
  if (!graf.ok) return graf;
  const { ustawienia } = teczka;
  const miejsca = polozenia(graf.sztuki);
  const porty = portyElementow(graf.sztuki);
  const nieliczone = new Map<string, { zrodlo: boolean; powod: string }>();
  const wynik = new Map<string, SilySztuki>();
  const pod = podPlytami(graf.sztuki);

  for (const sztuka of graf.sztuki) {
    const { element, klucz } = sztuka;
    const zly = sztuka.przychodzi.map((p) => p.z.element).find((id) => nieliczone.has(id));
    if (zly) {
      if (!nieliczone.has(element.id)) nieliczone.set(element.id, { zrodlo: false, powod: `Czeka na „${nazwaElementu(teczka.elementy.find((e) => e.id === zly)!)}”, bo tego elementu nie da się policzyć.` });
      continue;
    }
    const dostaje = sztuka.przychodzi.map((polaczenie) => ({
      polaczenie,
      sila: wynik.get(kluczSztuki(polaczenie.z.element, polaczenie.z.nr))!.oddaje.find((o) => o.polaczenie === polaczenie)!.sila,
    }));
    if (element.rodzaj === 'slup' || element.rodzaj === 'stopa') {
      wynik.set(klucz, element.rodzaj === 'slup' ? przezSlup(sztuka, element.slup, dostaje) : przezStope(teczka, sztuka, element.stopa, dostaje));
      continue;
    }
    const dokument = element.rodzaj === 'plyta' ? element.plyta : pod.has(element.id) ? podPlyta(element.projekt) : element.projekt;
    const reakcje = new Map<Droga, ReakcjeSztuki>();
    const oddaj = (droga: Droga): ReakcjeSztuki | null => {
      const gotowe = reakcje.get(droga);
      if (gotowe) return gotowe;
      const o = odpowiedz(dokument, droga, porty.get(element.id)!);
      if (!o.ok) {
        nieliczone.set(element.id, { zrodlo: true, powod: o.opis });
        return null;
      }
      const r = { o, sily: skladajReakcje(o, klucz, dostaje, miejsca.get(klucz)!) };
      reakcje.set(droga, r);
      return r;
    };
    const oddaje: Oddana[] = [];
    podporyElementu(element).forEach((p, i) => {
      const polaczenia = sztuka.odchodzi.filter((q) => q.z.podpora === p.id);
      for (const polaczenie of polaczenia.length > 0 ? polaczenia : [null]) {
        const droga = polaczenie?.droga ?? ustawienia.droga;
        const r = oddaj(droga);
        if (!r) return;
        const { zajecia, uklad } = r.sily[i]!;
        const ile = polaczenie?.szerokosc && droga === 'pasmo' && element.rodzaj === 'plyta' ? polaczenie.szerokosc / szerokoscPasma(r.o, i) : 1;
        const skala = (s: Skladniki): Skladniki => (ile === 1 ? s : dodajSkladniki(nowaSuma(), s, ({ R, M, H }) => ({ R: R * ile, M: M * ile, H: H * ile })));
        // Jedno żebro w kilku miejscach podciągu zastępuje kilka różnych, a każde stoi pod innym kawałkiem podłogi. Pola są więc osobne.
        const osobno = (s: Skladniki): Skladniki => (element.rodzaj === 'belka' && polaczenie && polaczenia.length > 1 ? { stale: s.stale, pola: new Map([...s.pola].map(([id, q]) => [`${id}@${polaczenie.id}`, q])) } : s);
        const naBelke = polaczenie && teczka.elementy.find((e) => e.id === polaczenie.do.element)!.rodzaj === 'belka';
        oddaje.push({ polaczenie, podpora: p.id, x: p.x, sila: { uklad: osobno(skala(uklad)), zajecia: naBelke ? zwin(skala(zajecia), polaczenie.id) : skala(zajecia) } });
      }
    });
    if (!nieliczone.has(element.id)) wynik.set(klucz, { sztuka, dokument, dostaje, oddaje, przekroje: null });
  }
  return { ok: true, sztuki: wynik, polozenia: miejsca, nieliczone, uwagi: graf.uwagi };
}

interface ReakcjeSztuki {
  o: Extract<Odpowiedz, { ok: true }>;
  sily: SilaStyku[];
}

/** Miejsca, w których obciążana jest którakolwiek sztuka elementu. Płyta zawsze dostaje port na całej długości, bo z niego jest szerokość pasma. */
function portyElementow(sztuki: readonly Sztuka[]): Map<string, string[]> {
  const porty = new Map<string, Set<string>>();
  for (const { element, przychodzi } of sztuki) {
    const zbior = porty.get(element.id) ?? new Set(element.rodzaj === 'plyta' ? [CALOSC] : []);
    for (const p of przychodzi) zbior.add(portW(p.do.x));
    porty.set(element.id, zbior);
  }
  return new Map([...porty].map(([id, zbior]) => [id, [...zbior]]));
}

/** Elementy, nad którymi jest płyta z tej samej teczki, bezpośrednio albo przez inne belki. */
function podPlytami(sztuki: readonly Sztuka[]): Set<string> {
  const pod = new Set<string>();
  for (const { element, przychodzi } of sztuki) {
    if (przychodzi.some((p) => pod.has(p.z.element) || sztuki.some((s) => s.element.id === p.z.element && s.element.rodzaj === 'plyta'))) pod.add(element.id);
  }
  return pod;
}

function skladajReakcje(o: Extract<Odpowiedz, { ok: true }>, klucz: string, dostaje: SilySztuki['dostaje'], { x, z, os }: Polozenie): SilaStyku[] {
  const poczatek = os === 'x' ? x : z;
  const wPodporze = ({ R, M }: Reakcje, i: number): Sila => ({ R: R[i]!, M: M[i]!, H: 0 });
  return o.stale.R.map((_, i) => {
    const wlasne = () => {
      const s = dodajStale(nowaSuma(), wPodporze(o.stale, i));
      for (const c of o.zmienne) dodajPole(s, `${klucz}/${c.id}`, c.dzialanie, wPodporze(c, i));
      return s;
    };
    const zloz = (skladanie: Skladanie): Skladniki => {
      const suma = wlasne();
      for (const { polaczenie, sila: { [skladanie]: s } } of dostaje) {
        const czesci = o.porty.get(portW(polaczenie.do.x))!;
        for (const c of czesci) {
          const u = wPodporze(c, i);
          dodajStale(suma, u, s.stale.R);
          // Przęsło jest opisane miejscem w rzucie, bo to samo pole podłogi obciąża też sąsiednie żebra.
          const przeslo = polaczenie.do.x === undefined ? `|${zKropka(poczatek + c.od, 3)}:${zKropka(poczatek + c.do, 3)}` : '';
          for (const [id, p] of s.pola) dodajPole(suma, id + przeslo, p.dzialanie, u, p.R);
        }
      }
      return suma;
    };
    return { zajecia: zloz('zajecia'), uklad: zloz('uklad') };
  });
}

const zsumuj = (dostaje: SilySztuki['dostaje']): Record<Skladanie, Suma> => {
  const suma = { zajecia: nowaSuma(), uklad: nowaSuma() };
  for (const { sila } of dostaje) for (const s of SKLADANIA) dodajSkladniki(suma[s], sila[s]);
  return suma;
};

export const poleSlupa = ({ przekroj: p }: Slup): number => (p.ksztalt === 'kolo' ? (Math.PI * p.srednica ** 2) / 4 : p.b * p.h);
/** kN. */
export const ciezarSlupa = (s: Slup): number => poleSlupa(s) * 1e-6 * s.wysokosc * s.ciezar;

/**
 * Słup trzymany u góry przez strop. Moment z belki w głowicy maleje do zera w przegubie na dole, a w utwierdzeniu przechodzi do niego w połowie.
 * Moment w podstawie i siła pozioma działają na stopę w tę samą stronę.
 */
function przezSlup(sztuka: Sztuka, slup: Slup, dostaje: SilySztuki['dostaje']): SilySztuki {
  const glowica = zsumuj(dostaje);
  for (const s of SKLADANIA) {
    for (const o of slup.obciazenia) {
      const sila = { R: o.N, M: o.M, H: 0 };
      if (o.dzialanie === 'G') dodajStale(glowica[s], sila);
      else dodajPole(glowica[s], `${sztuka.klucz}/${o.id}`, o.dzialanie, sila);
    }
  }
  const przeniesiony = slup.podstawa === 'utwierdzenie' ? 0.5 : 0;
  const naDole = (s: Skladniki): Skladniki =>
    dodajStale(dodajSkladniki(nowaSuma(), s, ({ R, M, H }) => ({ R, M: przeniesiony * M, H: H + ((1 + przeniesiony) * M) / slup.wysokosc })), { ...zero(), R: ciezarSlupa(slup) });
  const sila = { zajecia: naDole(glowica.zajecia), uklad: naDole(glowica.uklad) };
  const zPodstawy = (polaczenie: Polaczenie | null, s = sila): Oddana => ({ polaczenie, podpora: PODSTAWA, x: 0, sila: s });
  const oddaje = sztuka.odchodzi.length === 0 ? [zPodstawy(null)]
    // Belka pod słupem przyjmuje samą siłę, więc na zajęciach dostaje jedną liczbę tak jak od żebra.
    : sztuka.odchodzi.map((p) => zPodstawy(p, p.do.x === undefined ? sila : { ...sila, zajecia: zwin(sila.zajecia, p.id) }));
  return { sztuka, dokument: slup, dostaje, oddaje, przekroje: { gora: glowica, dol: sila } };
}

/** W spodzie stopy jest też jej beton, zasypka i posadzka, a siła pozioma działa na ramieniu całej wysokości. */
function przezStope(teczka: Teczka, sztuka: Sztuka, stopa: Stopa, dostaje: SilySztuki['dostaje']): SilySztuki {
  const gora = zsumuj(dostaje);
  const ciezar = ciezarStopy(stopa, slupNad(teczka, { sztuka }));
  const mimosrod = stopa.ustawienia?.przesuniecie?.B ?? 0;
  const naDole = (s: Skladniki): Skladniki =>
    dodajStale(dodajSkladniki(nowaSuma(), s, ({ R, M, H }) => ({ R, M: M + H * stopa.wysokosc + R * mimosrod, H })), { R: ciezar.razem, M: ciezar.M.B, H: 0 });
  const dol = { zajecia: naDole(gora.zajecia), uklad: naDole(gora.uklad) };
  return { sztuka, dokument: stopa, dostaje, oddaje: [{ polaczenie: null, podpora: PODSTAWA, x: 0, sila: dol }], przekroje: { gora, dol } };
}

/** Siły jednej sztuki elementu. null = elementu nie da się policzyć. */
export const silySztuki = (sily: Sily, element: Element['id'], nr = 0): SilySztuki | null => (sily.ok ? sily.sztuki.get(kluczSztuki(element, nr)) ?? null : null);
