/** Próba do zniszczenia i ruch pękającej belki poza głównym wątkiem: razem do 0,2 s, a obraz ma się w tym czasie ruszać. */
import { nosnoscProby, probaModelu, ruchZniszczenia, zbudujModel, type Model, type Proba, type Projekt, type PrzebiegZniszczenia } from '@strzemie/silnik';
import { siatkiRozpadu, type SiatkiRozpadu } from '../scena/rozpad-siatki.ts';
import type { UmowaProb } from './liczydlo.ts';
import { odpowiadajKawalkami } from './pracownik.ts';
import { probaPodCiezarem } from './wlasny-ciezar.ts';

export type Materialy = Proba['materialy'];

export type Zlecenie =
  /** Samo „ile razy więcej”. Tak szybkie, że nadąża za przeciąganiem. */
  | { co: 'nosnosc'; projekt: Projekt }
  /** Ruch liczymy zawsze albo tylko wtedy, gdy belka pęka już pod obecnym obciążeniem. */
  | { co: 'proba'; projekt: Projekt; materialy: Materialy; ruch: 'zawsze' | 'gdyPeka'; nosnoscScinaniaRazy: number };

/** Na jedno zlecenie odpowiada próba, a po niej ruch, jeżeli jest potrzebny. */
export type KawalekProby =
  | { readonly co: 'nosnosc'; readonly mnoznik: number | null }
  | { readonly co: 'proba'; readonly proba: Proba | null; readonly powod: string | null }
  | { readonly co: 'ruch'; readonly ruch: RuchBelki };

export interface RuchBelki {
  przebieg: PrzebiegZniszczenia;
  siatki: SiatkiRozpadu;
}

/** Tablice przechodzą między wątkami bez kopiowania. Ta sama tablica bywa w wyniku kilka razy. */
function bufory(v: unknown, zebrane = new Set<ArrayBuffer>()): Set<ArrayBuffer> {
  if (ArrayBuffer.isView(v)) {
    if (v.buffer instanceof ArrayBuffer) zebrane.add(v.buffer);
  } else if (v !== null && typeof v === 'object') for (const q of Object.values(v)) bufory(q, zebrane);
  return zebrane;
}

function policzRuch(model: Model, proba: Proba): RuchBelki {
  const przebieg = ruchZniszczenia(model, proba);
  return { przebieg, siatki: siatkiRozpadu(model, przebieg) };
}

function* zbadaj(z: Zlecenie): Generator<KawalekProby, KawalekProby> {
  const model = zbudujModel(z.projekt);

  if (z.co === 'nosnosc') {
    const w = nosnoscProby(model, { materialy: 'srednie' });

    return { co: 'nosnosc', mnoznik: w.ok ? w.mnoznik : null };
  }

  const w = probaModelu(model, { materialy: z.materialy, nosnoscScinaniaRazy: z.nosnoscScinaniaRazy });

  if (!w.ok) {
    const c = probaPodCiezarem(model, z.materialy);

    if (!c) return { co: 'proba', proba: null, powod: w.powod };
    yield { co: 'proba', proba: c.proba, powod: w.powod };

    return { co: 'ruch', ruch: policzRuch(c.model, c.proba) };
  }

  if (z.ruch === 'gdyPeka' && w.proba.mnoznikGraniczny > 1) return { co: 'proba', proba: w.proba, powod: null };
  yield { co: 'proba', proba: w.proba, powod: null };

  return { co: 'ruch', ruch: policzRuch(model, w.proba) };
}

odpowiadajKawalkami<UmowaProb>(zbadaj, (kawalek) => (kawalek.co === 'ruch' ? [...bufory(kawalek)] : []));
