/** Próba do zniszczenia i ruch pękającej belki poza głównym wątkiem: razem do 0,2 s, a obraz ma się w tym czasie ruszać. */
import { bezRuchu, nosnoscProby, probaModelu, ruchZniszczenia, zbudujModel, type Model, type Proba, type Projekt, type PrzebiegZniszczenia } from '@strzemie/silnik';
import { siatkiRozpadu, type SiatkiRozpadu } from '../scena/rozpad-siatki.ts';
import { probaPodCiezarem } from './wlasny-ciezar.ts';

export type Materialy = Proba['materialy'];

export type Zlecenie =
  /** Samo „ile razy więcej”. Tak szybkie, że nadąża za przeciąganiem. */
  | { co: 'nosnosc'; projekt: Projekt }
  /** Ruch liczymy zawsze albo tylko wtedy, gdy belka pęka już pod obecnym obciążeniem. */
  | { co: 'proba'; projekt: Projekt; materialy: Materialy; ruch: 'zawsze' | 'gdyPeka' };

/** Jedno zlecenie może przysłać kilka odpowiedzi: najpierw próbę, potem ruch. `koniec` ma ostatnia. */
export type Wiadomosc =
  | { co: 'nosnosc'; mnoznik: number | null; koniec: true }
  | { co: 'proba'; proba: Proba | null; powod: string | null; koniec: boolean }
  | { co: 'ruch'; ruch: RuchBelki | BezRuchu; koniec: true };

export interface RuchBelki {
  przebieg: PrzebiegZniszczenia;
  siatki: SiatkiRozpadu;
}

/** Belka pęka, ale silnik nie umie pokazać jak, i mówi dlaczego. */
export interface BezRuchu {
  bezRuchu: string;
}

/** Tablice przechodzą między wątkami bez kopiowania. Ta sama tablica bywa w wyniku kilka razy. */
function bufory(v: unknown, zebrane = new Set<ArrayBuffer>()): Set<ArrayBuffer> {
  if (ArrayBuffer.isView(v)) zebrane.add(v.buffer as ArrayBuffer);
  else if (v !== null && typeof v === 'object') for (const q of Object.values(v)) bufory(q, zebrane);
  return zebrane;
}

function policzRuch(model: Model, proba: Proba): RuchBelki | BezRuchu {
  const powod = bezRuchu(model);
  if (powod) return { bezRuchu: powod };
  const przebieg = ruchZniszczenia(model, proba);
  return { przebieg, siatki: siatkiRozpadu(model, przebieg) };
}

const wyslij = (w: Wiadomosc) => self.postMessage(w, { transfer: [...bufory(w)] });

self.onmessage = ({ data: z }: MessageEvent<Zlecenie>) => {
  const model = zbudujModel(z.projekt);
  if (z.co === 'nosnosc') {
    const w = nosnoscProby(model, { materialy: 'srednie' });
    wyslij({ co: 'nosnosc', mnoznik: w.ok ? w.mnoznik : null, koniec: true });
    return;
  }
  const w = probaModelu(model, { materialy: z.materialy });
  if (!w.ok) {
    const c = probaPodCiezarem(model, z.materialy);
    self.postMessage({ co: 'proba', proba: c?.proba ?? null, powod: w.powod, koniec: c === null } satisfies Wiadomosc);
    if (c) wyslij({ co: 'ruch', ruch: policzRuch(c.model, c.proba), koniec: true });
    return;
  }
  const zRuchem = z.ruch === 'zawsze' || w.proba.mnoznikGraniczny <= 1;
  // Ruch powstaje z próby, więc liczymy go, zanim oddamy jej tablice. Próba idzie pierwsza jako kopia, bo na nią czeka pytanie.
  self.postMessage({ co: 'proba', proba: w.proba, powod: null, koniec: !zRuchem } satisfies Wiadomosc);
  if (zRuchem) wyslij({ co: 'ruch', ruch: policzRuch(model, w.proba), koniec: true });
};
