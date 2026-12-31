/**
 * Co element oddaje podporom od każdego obciążenia osobno: własnego i jednostkowego w miejscach, w których coś go obciąża.
 *
 * Belka jest liniowa, więc te liczby wystarczają na zawsze, dopóki nie zmieni się jej dokument. Siły z góry tylko się przez nie mnoży,
 * a wszystkie sztuki elementu korzystają z jednego rachunku.
 */
import {
  niosace, projektPlyty, przypadkiPodstawowe, trzyma, zbudujModel, type IdOddzialywania, type Model, type Plyta, type Projekt,
} from '@strzemie/silnik';
import type { Droga } from './schemat.ts';

/** Reakcje wszystkich podpór: siła, kN, i moment utwierdzenia, kNm. Kolejność jak w dokumencie. */
export interface Reakcje {
  R: number[];
  M: number[];
}

/** Obciążenie zmienne, o którym układ decyduje osobno. */
export interface CzescWlasna extends Reakcje {
  id: string;
  dzialanie: IdOddzialywania;
}

/** Jednostkowe obciążenie jednego przęsła, m od początku belki. Siła skupiona ma jedną część. */
export interface CzescPortu extends Reakcje {
  od: number;
  do: number;
}

export type Odpowiedz =
  | { ok: true; model: Model; stale: Reakcje; zmienne: CzescWlasna[]; porty: ReadonlyMap<string, CzescPortu[]> }
  | { ok: false; opis: string };

/** Obciążenie na całej długości. Każdy inny port to miejsce na belce, m. */
export const CALOSC = 'calosc';
export const portW = (x: number | undefined): string => (x === undefined ? CALOSC : String(x));

export const CIEZAR_BEZ_PLYTY = 'ciezar-bez-plyty';
/**
 * Płyta ma już w ciężarze beton nad żebrem, więc belka teowa, która pod nią stoi, waży tyle co jej środnik pod płytą.
 * Pamiętamy wynik, bo po tożsamości dokumentu poznajemy, że nic się nie zmieniło.
 */
export function podPlyta(projekt: Projekt): Projekt {
  const { przekroj: p, belka: { dlugosc }, materialy: { ciezar } } = projekt;
  if (!projekt.ciezarWlasny || p.ksztalt !== 'teowy' || p.polka !== 'gora') return projekt;
  const gotowy = bezPlyty.get(projekt);
  if (gotowy) return gotowy;
  const q = p.bw * (p.h - p.hf) * 1e-6 * ciezar;
  const wynik: Projekt = {
    ...projekt, ciezarWlasny: false,
    obciazenia: [...projekt.obciazenia, { id: CIEZAR_BEZ_PLYTY, nazwa: 'Ciężar własny bez płyty', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: dlugosc, q1: q, q2: q, mimosrod: 0 }],
  };
  bezPlyty.set(projekt, wynik);
  return wynik;
}
const bezPlyty = new WeakMap<Projekt, Projekt>();

/**
 * Belka ciągła rozcięta nad podporami pośrednimi: każde przęsło leży swobodnie na swoich dwóch, więc od obciążenia równomiernego na podporę
 * idzie po połowie z każdej strony. Wspornik zostaje połączony z sąsiednim przęsłem, bo sam by nie stał.
 * Belka na jednej podporze i belka z własnymi przegubami zostają bez zmian: dalsze cięcie zrobiłoby z nich mechanizm.
 */
export function osobnePrzesla(projekt: Projekt): Projekt {
  const { belka } = projekt;
  const osie = niosace(belka.podpory).map((p) => p.x).sort((a, b) => a - b);
  if (osie.length < 2 || (belka.przeguby?.length ?? 0) > 0) return projekt;
  return {
    ...projekt,
    belka: {
      ...belka, podpory: belka.podpory.map((p) => ({ ...p, wiezy: { ...p.wiezy, obrot: 'wolny' } })),
      przeguby: osie.slice(1, -1).map((x, i) => ({ id: `ciecie-${i}`, x, zwalnia: { pion: false, wzdluz: false, obrot: true } })),
    },
  };
}

const pamiec = new WeakMap<Projekt | Plyta, Map<string, Odpowiedz>>();

/** @param porty miejsca, w których coś obciąża element, z `portW` */
export function odpowiedz(dokument: Projekt | Plyta, droga: Droga, porty: readonly string[]): Odpowiedz {
  const klucz = `${droga}/${[...porty].sort().join('/')}`;
  let wgKlucza = pamiec.get(dokument);
  if (!wgKlucza) pamiec.set(dokument, (wgKlucza = new Map<string, Odpowiedz>()));
  let wynik = wgKlucza.get(klucz);
  if (!wynik) wgKlucza.set(klucz, (wynik = policz('rodzaj' in dokument ? projektPlyty(dokument) : dokument, droga, porty)));
  return wynik;
}

const PORT = 'port:';

function policz(wlasny: Projekt, droga: Droga, porty: readonly string[]): Odpowiedz {
  const L = wlasny.belka.dlugosc;
  const zPortami: Projekt = {
    ...(droga === 'pasmo' ? osobnePrzesla(wlasny) : wlasny),
    obciazenia: [
      ...wlasny.obciazenia,
      ...porty.map((p): Projekt['obciazenia'][number] => {
        const wspolne = { id: `${PORT}${p}`, nazwa: '', dzialanie: 'A', mimosrod: 0 } as const;
        return p === CALOSC ? { ...wspolne, rodzaj: 'liniowe', x1: 0, x2: L, q1: 1, q2: 1 } : { ...wspolne, rodzaj: 'sila', x: Number(p), P: 1 };
      }),
    ],
  };
  const model = zbudujModel(zPortami);
  const statyka = przypadkiPodstawowe(model);
  if (!statyka.ok) return { ok: false, opis: statyka.blad.opis };

  const n = wlasny.belka.podpory.length;
  const zero = (): Reakcje => ({ R: Array.from({ length: n }, () => 0), M: Array.from({ length: n }, () => 0) });
  const granice = [...new Set([0, ...wlasny.belka.podpory.filter((p) => trzyma(p.wiezy.pion)).map((p) => p.x), L])].sort((a, b) => a - b);
  const stale = zero();
  const zmienne: CzescWlasna[] = [];
  const czesci = new Map<string, CzescPortu[]>(porty.map((p) => [p, []]));
  /** Ustawienia, z których działa najwyżej jedno: przejazd i obciążenie w obie strony. */
  const wykluczajace = new Map<string, { dzialanie: IdOddzialywania; warianty: Reakcje[] }>();
  for (const { idObciazenia: id, dzialanie, przeslo, polozenie, zwrot, reakcje } of statyka.wartosc) {
    const r: Reakcje = { R: reakcje.map((q) => q.R), M: reakcje.map((q) => q.M) };
    if (id.startsWith(PORT)) {
      const nr = przeslo ?? 0;
      czesci.get(id.slice(PORT.length))!.push({ ...r, od: granice[nr] ?? 0, do: granice[nr + 1] ?? L });
    } else if (dzialanie === 'G') r.R.forEach((v, i) => { stale.R[i]! += v; stale.M[i]! += r.M[i]!; });
    else if (polozenie !== null || zwrot !== undefined) {
      const w = wykluczajace.get(id) ?? { dzialanie, warianty: [] };
      w.warianty.push(r);
      wykluczajace.set(id, w);
    } else zmienne.push({ ...r, id: `${id}|${przeslo ?? ''}`, dzialanie });
  }
  // Każda podpora ma swoje najgorsze ustawienie, a jedno pole nie umie powiedzieć „albo tu, albo tam”. Podpory są więc osobnymi polami, po bezpiecznej stronie.
  for (const [id, { dzialanie, warianty }] of wykluczajace) {
    for (let i = 0; i < n; i++) {
      const R = Math.max(0, ...warianty.map((w) => w.R[i]!));
      if (R > 0) zmienne.push({ ...zero(), R: zero().R.map((_, k) => (k === i ? R : 0)), id: `${id}|podpora ${i}`, dzialanie });
    }
  }
  return { ok: true, model, stale, zmienne, porty: czesci };
}
