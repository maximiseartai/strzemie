/**
 * Dwie drogi tej samej siły: pasmo, czyli po połowie przęsła z każdej strony, i reakcja belki ciągłej. Na podporze obok skrajnej reakcja bywa
 * wyraźnie większa, więc kto liczy z pasma, powinien wiedzieć, ile mu brakuje.
 */
import { nazwaElementu, type Droga, type Teczka } from './schemat.ts';
import { policzSily, skrajneStyku } from './sily.ts';
import { pl } from '@strzemie/silnik/zapis';

export interface RoznicaDrog {
  dawca: string;
  odbiorca: string;
  /** −0,22 = z pasma o 22% mniej niż z reakcji. */
  udzial: number;
}

/** Największa siła między każdą parą elementów, stałe i zmienne razem. Połączenia, które mają własną drogę, liczą się wtedy tak jak reszta. */
function najwiekszeSily(t: Teczka, droga: Droga): Map<string, number> | null {
  const sily = policzSily({ ...t, ustawienia: { ...t.ustawienia, droga }, polaczenia: t.polaczenia.map((p) => { const { droga: _, ...bezDrogi } = p; return bezDrogi; }) });
  if (!sily.ok || sily.nieliczone.size > 0) return null;
  const naj = new Map<string, number>();
  for (const s of sily.sztuki.values()) {
    if (s.przekroje) continue;
    for (const { polaczenie, sila } of s.oddaje) {
      if (!polaczenie) continue;
      const { stale, zmienne } = skrajneStyku(sila[t.ustawienia.skladanie]);
      const para = `${polaczenie.z.element}>${polaczenie.do.element}`;
      naj.set(para, Math.max(naj.get(para) ?? 0, stale + zmienne.reduce((a, q) => a + q.max, 0)));
    }
  }
  return naj;
}

/** Każda para elementów, od tej, przy której drogi różnią się najbardziej. Różnice się składają, więc niżej w stropie bywają większe. */
export function rozniceDrog(t: Teczka): RoznicaDrog[] {
  const [reakcja, pasmo] = [najwiekszeSily(t, 'reakcja'), najwiekszeSily(t, 'pasmo')];
  if (!reakcja || !pasmo) return [];
  return [...reakcja].filter(([, R]) => R > 1e-9).map(([para, R]): RoznicaDrog => {
    const [dawca, odbiorca] = para.split('>') as [string, string];
    return { dawca, odbiorca, udzial: pasmo.get(para)! / R - 1 };
  }).sort((a, b) => Math.abs(b.udzial) - Math.abs(a.udzial));
}

const WARTO_POWIEDZIEC = 0.1;
/** Jedno zdanie o największej różnicy albo null, gdy obie drogi dają prawie to samo. */
export function zdanieDrog(t: Teczka): string | null {
  const [r] = rozniceDrog(t);
  if (!r || Math.abs(r.udzial) <= WARTO_POWIEDZIEC) return null;
  return `${nazwaElementu(t.elementy.find((e) => e.id === r.odbiorca)!)} dostaje z pasma o ${pl(Math.abs(r.udzial) * 100)}% ${r.udzial < 0 ? 'mniej' : 'więcej'} niż z reakcji belki ciągłej.`;
}
