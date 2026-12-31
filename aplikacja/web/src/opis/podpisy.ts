import { rozstawPodpisy, type PodpisWMiejscu } from '../ui/etykiety.ts';

export type PodpisZCelem = PodpisWMiejscu & { readonly klucz: string; readonly cel: { readonly co: string } };

const WIERSZ_WYZEJ_PX = 15;

const NAJWIECEJ_WIERSZY = 6;

export function wartosciObciazen<P extends PodpisZCelem>({ podpisy }: { readonly podpisy: readonly P[] }, nadGrotemPx = 0): readonly P[] {
  let wWierszach = podpisy.flatMap((podpis) => (podpis.cel.co === 'wartosc' ? [{ podpis: { ...podpis, y: podpis.y - nadGrotemPx }, waga: 1 }] : []));

  for (let wiersz = 1; wiersz < NAJWIECEJ_WIERSZY; wiersz++) {
    const miejsca = rozstawPodpisy(wWierszach);

    if (miejsca.size === wWierszach.length) break;
    wWierszach = wWierszach.map((q) => (miejsca.has(q.podpis) ? q : { ...q, podpis: { ...q.podpis, y: q.podpis.y - WIERSZ_WYZEJ_PX } }));
  }

  return [...rozstawPodpisy(wWierszach).values()];
}
