import { geometriaPrzekroju, type RygielPrzySlupie, type SlupyPodpor } from '@strzemie/silnik';
import type { Teczka } from '@strzemie/strop';

const NA_KONCU_M = 0.5;

export function rygielNadSlupem(t: Teczka, id: string, nr: number): RygielPrzySlupie | null {
  const nad = t.polaczenia.filter((p) => p.do.element === id && (p.do.nr ?? 0) === nr);

  return nad.reduce<RygielPrzySlupie | null>((r, { z }) => {
    const e = t.elementy.find((q) => q.id === z.element);
    const podpora = e?.rodzaj === 'belka' ? e.projekt.belka.podpory.find((p) => p.id === z.podpora) : undefined;

    if (e?.rodzaj !== 'belka' || !podpora) return r;
    const { h } = geometriaPrzekroju(e.projekt.przekroj);

    return { h: Math.max(h, r?.h ?? 0), lewy: r?.lewy === true || podpora.x > NA_KONCU_M, prawy: r?.prawy === true || podpora.x < e.projekt.belka.dlugosc - NA_KONCU_M };
  }, null);
}

export function slupyPodBelka(t: Teczka, id: string, nr: number): SlupyPodpor {
  const slupy = new Set(t.elementy.flatMap((e) => (e.rodzaj === 'slup' ? [e.id] : [])));

  return new Map(t.polaczenia.flatMap((p) => (p.z.element === id && (p.z.nr ?? 0) === nr && slupy.has(p.do.element) ? [[p.z.podpora, { dol: true, gora: false }] as const] : [])));
}
