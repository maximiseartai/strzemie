/**
 * Pręty, które płyta ma nad żebrem na własne zginanie. Te same pręty trzymają półkę żebra przy środniku, więc 6.2.4(5) każe je zsumować.
 * Liczba wynika z płyty, tak jak siły, więc nie ma jej w zapisanym żebrze: dostaje ją dopiero belka, która idzie na ekran i do sprawdzeń.
 */
import { analizujPlyte, wymiarujPlyte, type Plyta, type Projekt } from '@strzemie/silnik';
import type { Teczka } from './schemat.ts';
import type { SilySztuki } from './sily.ts';

type Zbrojenie = Projekt['zbrojenie'];

const pamiec = new WeakMap<Plyta, (podpora: string) => number | null>();
/** cm²/m w jednej warstwie, po id podpory. Zero = płyta się tam nie zgina. null = płyta jest za cienka albo nie da się jej policzyć. */
function gornePrety(plyta: Plyta): (podpora: string) => number | null {
  let f = pamiec.get(plyta);
  if (f) return f;
  const w = analizujPlyte(plyta);
  const { podpory } = plyta.belka;
  const wgPodpory = new Map(podpory.map((p) => [p.id, 0]));
  if (w.ok) {
    for (const r of wymiarujPlyte(w)) {
      if (r.rodzaj !== 'podpora' || r.strona !== 'gora') continue;
      const { id } = podpory.reduce((a, b) => (Math.abs(b.x - r.x) < Math.abs(a.x - r.x) ? b : a));
      wgPodpory.set(id, Math.max(wgPodpory.get(id)!, Math.ceil(r.As1) / 100));
    }
  }
  f = (podpora) => { const As = w.ok ? wgPodpory.get(podpora) : undefined; return As === undefined || !Number.isFinite(As) ? null : As; };
  pamiec.set(plyta, f);
  return f;
}

const plytyNad = ({ elementy }: Pick<Teczka, 'elementy'>, { sztuka }: Pick<SilySztuki, 'sztuka'>) =>
  sztuka.przychodzi.flatMap((p) => { const e = elementy.find((q) => q.id === p.z.element); return e?.rodzaj === 'plyta' ? [{ plyta: e.plyta, podpora: p.z.podpora }] : []; });

/** Zbrojenie belki z prętami płyty, która na niej leży. Belka bez płyty nad sobą albo bez prętów w półce zostaje, jaka była. */
export function zPretamiPlyty(t: Teczka, s: SilySztuki, z: Zbrojenie): Zbrojenie {
  if (!z.polki) return z;
  const prety = plytyNad(t, s).map(({ plyta, podpora }) => gornePrety(plyta)(podpora));
  if (prety.length === 0 || prety.includes(null)) return z;
  return { ...z, polki: { ...z.polki, zginaniePlyty: Math.max(...(prety as number[])) } };
}

/**
 * Zbrojenie do zapisania w elemencie. Pręty płyty należą do niej, więc wraca to, co element miał przedtem.
 * @param przed zbrojenie z prętami płyty, od którego zaczęły się zmiany
 */
export function bezPretowPlyty(po: Zbrojenie, przed: Zbrojenie, elementu: Zbrojenie): Zbrojenie {
  const swoje = elementu.polki?.zginaniePlyty;
  if (!po.polki || przed.polki?.zginaniePlyty === swoje) return po;
  const { zginaniePlyty: _, ...polki } = po.polki;
  return { ...po, polki: { ...polki, ...(swoje !== undefined && { zginaniePlyty: swoje }) } };
}

const zapisy = new WeakMap<Plyta, string>();
/** Po tym poznajemy, że płyta nad belką się zmieniła, choć siła z niej mogła zostać ta sama. */
export function zapisPlyty(t: Teczka, s: SilySztuki): string {
  return plytyNad(t, s).map(({ plyta }) => {
    let z = zapisy.get(plyta);
    if (z === undefined) zapisy.set(plyta, (z = JSON.stringify(plyta)));
    return z;
  }).join();
}
