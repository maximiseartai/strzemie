import { osiePodpory, RUCHY, wiersz, type ObciazenieUkladu, type PodporaWezla, type Ruch, type Uklad, type Wektor } from '@strzemie/uklady';
import { plus, razy } from './osie.ts';

const NUMERY = [0, 1, 2] as const;

const NA_OSI = 1e-9;

type Osiadanie = Extract<ObciazenieUkladu, { rodzaj: 'osiadanie' }>;

interface PodporaProsto {
  podpora: PodporaWezla;
  wUkladzie: (ruch: Osiadanie['ruch']) => Osiadanie['ruch'];
}

const wiez = (p: PodporaWezla, r: Ruch): string => JSON.stringify(p.wiezy[r]);

const jednakowe = (p: PodporaWezla, ruchy: readonly Ruch[]): boolean => new Set(ruchy.map((r) => wiez(p, r))).size <= 1;

export function podporaProsto(podpora: PodporaWezla, ruchyUkladu: readonly Ruch[] = RUCHY): PodporaProsto | null {
  const osie = osiePodpory(podpora);

  if (!osie) return { podpora, wUkladzie: (ruch) => ruch };
  const wiersze = NUMERY.map((i) => wiersz(osie, i)) as [Wektor, Wektor, Wektor];
  const naOsi = wiersze.map((v) => NUMERY.find((k) => Math.abs(Math.abs(v[k]) - 1) < NA_OSI));
  const { obrot: _, ...bez } = podpora;

  const wUkladzie = (ruch: Osiadanie['ruch']): Osiadanie['ruch'] => {
    const trojka = (od: 0 | 3): Wektor => NUMERY.reduce<Wektor>((s, i) => plus(s, razy(wiersze[i]!, ruch[RUCHY[od + i]!] ?? 0)), [0, 0, 0]);

    return Object.fromEntries([...trojka(0), ...trojka(3)].flatMap((v, i) => (Math.abs(v) < NA_OSI ? [] : [[RUCHY[i]!, v]])));
  };

  if (naOsi.every((k) => k !== undefined)) {
    const wiezy = Object.fromEntries(([0, 3] as const).flatMap((od) => NUMERY.map((i) => [RUCHY[od + naOsi[i]!]!, podpora.wiezy[RUCHY[od + i]!]]))) as PodporaWezla['wiezy'];

    return { podpora: { ...bez, wiezy }, wUkladzie };
  }

  const czynne = (ruchy: readonly Ruch[]) => ruchy.filter((r) => ruchyUkladu.includes(r));

  return jednakowe(podpora, czynne(RUCHY.slice(0, 3))) && jednakowe(podpora, czynne(RUCHY.slice(3))) ? { podpora: bez, wUkladzie } : null;
}

export function zProstymiPodporami(uklad: Uklad): Uklad {
  const proste = new Map(uklad.wezly.flatMap((w) => {
    const p = w.podpora?.obrot ? podporaProsto(w.podpora, uklad.ruchy) : null;

    return p ? [[w.id, p] as const] : [];
  }));

  if (proste.size === 0) return uklad;

  return {
    ...uklad, wezly: uklad.wezly.map((w) => (proste.has(w.id) ? { ...w, podpora: proste.get(w.id)!.podpora } : w)),
    obciazenia: uklad.obciazenia.map((o) => (o.rodzaj === 'osiadanie' && proste.has(o.wezel) ? { ...o, ruch: proste.get(o.wezel)!.wUkladzie(o.ruch) } : o)),
  };
}
