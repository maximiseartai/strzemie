import { rozstawPodpisy, type PodpisWMiejscu } from '../ui/etykiety.ts';

export type PodpisZCelem = PodpisWMiejscu & { readonly klucz: string; readonly cel: { readonly co: string }; readonly wzdluz?: readonly [number, number] };

const WIERSZ_WYZEJ_PX = 15;

const NAJWIECEJ_WIERSZY = 6;

const DO_GORY = [0, -1] as const;

export function wartosciObciazen<P extends PodpisZCelem>({ podpisy }: { readonly podpisy: readonly P[] }, nadGrotemPx = 0): readonly P[] {
  let wWierszach = podpisy.flatMap((podpis) => (podpis.cel.co === 'wartosc' ? [{ podpis: { ...podpis, y: podpis.y - (podpis.wzdluz ? 0 : nadGrotemPx) }, waga: 1 }] : []));

  for (let wiersz = 1; wiersz < NAJWIECEJ_WIERSZY; wiersz++) {
    const miejsca = rozstawPodpisy(wWierszach);

    if (miejsca.size === wWierszach.length) break;
    wWierszach = wWierszach.map((q) => {
      if (miejsca.has(q.podpis)) return q;
      const [x, y] = q.podpis.wzdluz ?? DO_GORY;

      return { ...q, podpis: { ...q.podpis, x: q.podpis.x + x * WIERSZ_WYZEJ_PX, y: q.podpis.y + y * WIERSZ_WYZEJ_PX } };
    });
  }

  return [...rozstawPodpisy(wWierszach).values()];
}
