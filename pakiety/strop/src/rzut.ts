/**
 * Rzut odczytany z teczki. Nie jest zapisany, więc linie, które przeciąga się na ekranie, zawsze pochodzą z podpór i połączeń, a po zmianie
 * wracają do nich. Elementy dołożone do stropu ręcznie przechodzą przez tę zmianę bez szwanku.
 */
import { geometriaPrzekroju, type Plyta } from '@strzemie/silnik';
import { dlugoscPlyty } from './bilans.ts';
import { jedyneObciazenie, warstwyObciazenia, zWarstwami, type ObciazeniePodlogi } from './podloga.ts';
import type { Rzut, Zalozenia } from './rozstawienie.ts';
import { zalozeniaDomyslne } from './rozstawienie.ts';
import { ileSztuk, type Element, type Teczka } from './schemat.ts';
import { poleSlupa, type Sily } from './sily.ts';
import { teczkaZRzutu } from './zbuduj.ts';

const Z_RZUTU: ReadonlySet<string> = new Set(['plyta', 'zebro', 'podciag', 'slup', 'stopa']);
const jest = <R extends Element['rodzaj']>(t: Teczka, id: string, rodzaj: R): Extract<Element, { rodzaj: R }> | undefined =>
  t.elementy.find((e): e is Extract<Element, { rodzaj: R }> => e.id === id && e.rodzaj === rodzaj);

export interface RzutTeczki {
  rzut: Rzut;
  zalozenia: Zalozenia;
  /** Nikt jeszcze nie zmienił wymiarów ani prętów, więc po przesunięciu linii wymiary wstępne dobierają się od nowa. */
  wstepny: boolean;
}

const pamiec = new WeakMap<Teczka, RzutTeczki | null>();

/** null = strop złożono ręcznie albo ktoś przestawił w nim podporę, więc nie opisuje go prostokąt z dwiema siatkami linii. */
export function rzutTeczki(t: Teczka): RzutTeczki | null {
  let r = pamiec.get(t);
  if (r === undefined) pamiec.set(t, (r = odczytaj(t)));
  return r;
}

function odczytaj(t: Teczka): RzutTeczki | null {
  const [plyta, zebro, podciag] = [jest(t, 'plyta', 'plyta')?.plyta, jest(t, 'zebro', 'belka'), jest(t, 'podciag', 'belka')];
  if (!plyta || !zebro) return null;
  const osie = (p: { belka: { podpory: readonly { x: number }[] } }) => p.belka.podpory.map((q) => q.x);
  const wSrodku = (lista: number[]) => lista.slice(1, -1);
  const [Lx, Lz] = [plyta.belka.dlugosc, zebro.projekt.belka.dlugosc];
  const rzut: Rzut = {
    dlugosc: Math.max(Lx, Lz), szerokosc: Math.min(Lx, Lz), podciagi: Lx >= Lz ? 'dlugosc' : 'szerokosc', brzeg: ileSztuk(zebro) === plyta.belka.podpory.length ? 'slupy' : 'sciany',
    osieZeber: wSrodku(osie(plyta)), osiePodciagow: wSrodku(osie(zebro.projekt)), osieSlupow: podciag ? wSrodku(osie(podciag.projekt)) : [],
  };
  const zalozenia = zalozeniaTeczki(t);
  const nowa = teczkaZRzutu(rzut, zalozenia, t);
  const samRzut = ({ elementy, polaczenia }: Teczka) => JSON.stringify([
    elementy.filter((e) => Z_RZUTU.has(e.id)).map((e) => [e.id, ileSztuk(e), e.rodzaj === 'plyta' ? osie(e.plyta) : e.rodzaj === 'belka' ? osie(e.projekt) : null]),
    polaczenia.filter((p) => Z_RZUTU.has(p.z.element) && Z_RZUTU.has(p.do.element)).map(({ z, do: d }) => [z.element, z.nr ?? 0, z.podpora, d.element, d.nr ?? 0, d.x ?? null]),
  ]);
  if (samRzut(nowa) !== samRzut(t)) return null;
  return { rzut, zalozenia, wstepny: zapis(teczkaZRzutu(rzut, zalozenia).elementy) === zapis(t.elementy.filter((e) => Z_RZUTU.has(e.id))) };
}

/** Wczytany dokument ma inną kolejność pól niż złożony przed chwilą, a to nadal ten sam strop. */
const zapis = (v: unknown): string => JSON.stringify(v, (_, w: unknown) => (typeof w === 'object' && w !== null && !Array.isArray(w) ? Object.fromEntries(Object.entries(w).sort(([a], [b]) => (a < b ? -1 : 1))) : w));

/** Z czego policzono strop, odczytane z jego elementów. Opór gruntu jest znany dopiero wtedy, gdy ktoś wpisał go w stopie. */
export function zalozeniaTeczki(t: Teczka): Zalozenia {
  const domyslne = zalozeniaDomyslne();
  const [plyta, zebro, slup] = [jest(t, 'plyta', 'plyta')?.plyta, jest(t, 'zebro', 'belka')?.projekt, jest(t, 'slup', 'slup')?.slup];
  const grunt = jest(t, 'stopa', 'stopa')?.stopa.ustawienia?.grunt;
  if (!plyta) return domyslne;
  const rowne = plyta.obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' ? [o] : []));
  const zmienne = rowne.filter((o) => o.dzialanie !== 'G');
  return {
    warstwy: rowne.flatMap((o) => (o.dzialanie === 'G' ? warstwyObciazenia(o) : [])), q: zmienne.reduce((s, o) => s + Math.max(o.q1, o.q2), 0), dzialanie: zmienne[0]?.dzialanie ?? domyslne.dzialanie, beton: plyta.materialy.beton, stal: plyta.materialy.stalPodluzna,
    otulinaPlyty: plyta.zbrojenie.otulina, otulinaBelek: zebro?.zbrojenie.otulina ?? domyslne.otulinaBelek, wysokoscSlupa: slup?.wysokosc ?? domyslne.wysokoscSlupa, oporGruntu: grunt?.rodzaj === 'opor' ? grunt.q : domyslne.oporGruntu,
    parametry: plyta.parametry,
  };
}

/** Ten sam strop na przesuniętych liniach. Wymiary wstępne liczą się od nowa, a wymiary i pręty, które ktoś wybrał, zostają. */
export function zRzutem(t: Teczka, rzut: Rzut, zalozenia = zalozeniaTeczki(t)): Teczka {
  const wstepny = rzutTeczki(t)?.wstepny ?? false;
  const nowa = teczkaZRzutu(rzut, zalozenia, wstepny ? undefined : t);
  const reczne = new Set(t.elementy.filter((e) => !Z_RZUTU.has(e.id)).map((e) => e.id));
  const wynik: Teczka = {
    ...nowa, nazwa: t.nazwa, ustawienia: t.ustawienia, elementy: [...nowa.elementy, ...t.elementy.filter((e) => reczne.has(e.id))],
    polaczenia: [...nowa.polaczenia, ...t.polaczenia.filter((p) => reczne.has(p.z.element) || reczne.has(p.do.element))],
  };
  // Odczyt rzutu kosztuje tyle co jego złożenie, a przy ciąganiu linii pyta się o niego w tej samej klatce.
  pamiec.set(wynik, { rzut, zalozenia, wstepny });
  return wynik;
}

type ZmianaPodlogi = Partial<Pick<Zalozenia, 'warstwy' | 'q'>>;

function wPlycie(plyta: Plyta, { warstwy, q }: ZmianaPodlogi): Plyta | null {
  const zmienione = new Map<string, ObciazeniePodlogi>();
  const [stale, zmienne] = [jedyneObciazenie(plyta, 'stale'), jedyneObciazenie(plyta, 'zmienne')];

  if ((warstwy && !stale) || (q !== undefined && !zmienne)) return null;

  if (warstwy && stale) zmienione.set(stale.id, zWarstwami(stale, warstwy));

  if (q !== undefined && zmienne) zmienione.set(zmienne.id, { ...zmienne, q1: q, q2: q });

  return { ...plyta, obciazenia: plyta.obciazenia.map((o) => zmienione.get(o.id) ?? o) as Plyta['obciazenia'] };
}

export function zPodloga(t: Teczka, zmiana: ZmianaPodlogi): Teczka | null {
  const e = jest(t, 'plyta', 'plyta');
  const plyta = e ? wPlycie(e.plyta, zmiana) : null;

  if (!plyta) return null;
  const r = rzutTeczki(t);

  return r?.wstepny ? zRzutem(t, r.rzut, { ...r.zalozenia, ...zmiana }) : { ...t, elementy: t.elementy.map((q) => (q === e ? { ...e, plyta } : q)) };
}

export interface BetonStropu {
  /** Płyta, żebra i podciągi, czyli to, co porównuje się na zajęciach. m³. */
  strop: number;
  /** Razem ze słupami i stopami. */
  razem: number;
}

/** Beton z prawdziwych wymiarów, a nie ze wstępnych. Belki bez płyty nad nimi. null = teczki nie da się policzyć. */
export function betonStropu(t: Teczka, sily: Sily): BetonStropu | null {
  if (!sily.ok) return null;
  let [strop, reszta] = [0, 0];
  const belkiWPoprzek = (id: string): number => t.elementy.reduce((s, e) => {
    if (e.rodzaj !== 'belka' || !t.polaczenia.some((p) => p.z.element === id && p.do.element === e.id)) return s;
    return s + (ileSztuk(e) * ('bw' in e.projekt.przekroj ? e.projekt.przekroj.bw : 'b' in e.projekt.przekroj ? e.projekt.przekroj.b : 0)) / 1000;
  }, 0);
  for (const e of t.elementy) {
    const s = sily.sztuki.get(`${e.id}#0`);
    if (!s) return null;
    switch (e.rodzaj) {
      case 'plyta': strop += ileSztuk(e) * (e.plyta.grubosc / 1000) * e.plyta.belka.dlugosc * dlugoscPlyty(s, sily); break;
      case 'belka': {
        const p = e.projekt.przekroj;
        const pole = p.ksztalt === 'teowy' && p.polka === 'gora' ? p.bw * (p.h - p.hf) : geometriaPrzekroju(p).A;
        // Żebro kończy się na podciągu, więc beton w miejscu ich skrzyżowania liczy się raz.
        strop += ileSztuk(e) * pole * 1e-6 * (e.projekt.belka.dlugosc - belkiWPoprzek(e.id));
        break;
      }
      case 'slup': reszta += ileSztuk(e) * poleSlupa(e.slup) * 1e-6 * e.slup.wysokosc; break;
      case 'stopa': reszta += ileSztuk(e) * e.stopa.B * e.stopa.L * e.stopa.wysokosc; break;
      default: e satisfies never;
    }
  }
  return { strop, razem: strop + reszta };
}
