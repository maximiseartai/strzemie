/** Podpory konstrukcji: te same rodzaje i znaki co w belce, tylko z kątem. Więzi z boku dobiera program, bo na płaskim rysunku nikt o nie nie pyta. */
import { rodzajPodpory, RODZAJE_PODPOR, sztywnosc, type IdRodzajuPodpory, type Wiez, type Wiezy } from '@strzemie/silnik';
import type { PodporaWezla, Uklad } from '@strzemie/uklady';
import { konce, linie, OSIE, uporzadkuj, wezel, wWezle } from './uklad.ts';

/** Znaki, które stoją na końcu pręta i są do niego prostopadłe. Pozostałe stoją pod węzłem. */
export const jestSciana = ({ obrot }: Pick<Wiezy, 'obrot'>): boolean => obrot === 'zablokowany';

/** Przegub blokuje obrót pręta wokół jego własnej osi, a na znaku widać tylko zginanie. */
export const wiezyZnaku = ({ wiezy: { x, y, wokolX, wokolZ } }: PodporaWezla): Wiezy => ({ pion: y, wzdluz: x, obrot: wokolX === 'wolny' ? 'wolny' : wokolZ });

export const rodzajWezla = (p: PodporaWezla | undefined): IdRodzajuPodpory | null => (p ? rodzajPodpory({ wiezy: wiezyZnaku(p) }) : null);

export const katPodpory = (p: PodporaWezla): number => p.obrot?.z ?? 0;

/** @param kat stopnie, przeciwnie do zegara */
export function podporaRodzaju(rodzaj: IdRodzajuPodpory, kat: number, wBok = false): PodporaWezla {
  const { pion, wzdluz, obrot }: Wiezy = RODZAJE_PODPOR[rodzaj].wiezy;
  const katNorm = ((kat % 360) + 540) % 360 - 180;

  return {
    wiezy: { x: wBok ? 'zablokowany' : wzdluz, y: pion, z: 'zablokowany', wokolX: obrot, wokolY: 'zablokowany', wokolZ: obrot },
    ...(katNorm !== 0 && { obrot: { z: katNorm } }),
  };
}

/** Kierunek od węzła w głąb pręta, stopnie. Gdy prętów jest kilka, podpora stoi pod węzłem. */
export function katOdPreta(u: Uklad, id: string): number {
  const [jedyny, drugi] = wWezle(u, id);

  if (!jedyny || drugi) return 90;
  const [a, b] = konce(u, jedyny);
  const [w, q] = a.id === id ? [a, b] : [b, a];

  return Math.hypot(q.x - w.x, q.y - w.y) < 1e-3 ? 90 : (Math.atan2(q.y - w.y, q.x - w.x) * 180) / Math.PI;
}

/** O ile obrócić znak na ekranie. Pełne utwierdzenie nie pamięta kąta, bo w każdym trzyma tak samo. */
export const katZnaku = (u: Uklad, id: string, p: PodporaWezla): number =>
  (jestSciana(wiezyZnaku(p)) && p.obrot === undefined ? katOdPreta(u, id) : katPodpory(p));

export interface NowaPodpora {
  rodzaj: IdRodzajuPodpory;
  kat: number;
  wBok: boolean;
}

export function ustawPodpore(u: Uklad, ids: ReadonlySet<string>, nowa: NowaPodpora | null): Uklad {
  return uporzadkuj({
    ...u, wezly: u.wezly.map((w) => {
      if (!ids.has(w.id)) return w;
      const { podpora: stara, ...bez } = w;

      if (!nowa) return bez;
      const sciana = jestSciana(RODZAJE_PODPOR[nowa.rodzaj].wiezy);
      // Pełne utwierdzenie trzyma w każdym kierunku tak samo, a teleskop i łyżwa muszą wiedzieć, gdzie jest „wzdłuż pręta”.
      const kat = !sciana ? nowa.kat : nowa.rodzaj === 'utwierdzenie' ? 0 : katOdPreta(u, w.id);
      const { szerokosc, zakotwienie, kotwa } = stara ?? {};

      return { ...bez, podpora: { ...podporaRodzaju(nowa.rodzaj, kat, nowa.wBok), ...(szerokosc !== undefined && { szerokosc }), ...(zakotwienie !== undefined && { zakotwienie }), ...(kotwa !== undefined && { kotwa }) } };
    }),
  });
}

/** Sprężyna, której sztywność się wpisuje. */
export function sprezyna(p: PodporaWezla): { wartosc: number; jednostka: string } | null {
  const { y, wokolZ } = p.wiezy;
  const w: Wiez | null = typeof y === 'object' ? y : typeof wokolZ === 'object' ? wokolZ : null;

  return w && { wartosc: sztywnosc(w), jednostka: w === y ? 'kN/m' : 'kNm/rad' };
}

export const zeSprezyna = (p: PodporaWezla, k: number): PodporaWezla => ({
  ...p, wiezy: Object.fromEntries(Object.entries(p.wiezy).map(([r, w]) => [r, typeof w === 'object' ? { sztywnosc: k } : w])) as PodporaWezla['wiezy'],
});

export const maPodpory = (u: Uklad): boolean => u.wezly.some((w) => w.podpora);

/** Największy wymiar konstrukcji, m. Od niego liczy się skala ugięcia i wychylenia. */
export const wymiar = (u: Uklad): number => Math.max(1, ...OSIE.map((os) => {
  const l = linie(u, os);

  return l.length > 0 ? l.at(-1)! - l[0]! : 0;
}));

export const wezelPodpory = (u: Uklad, id: string): PodporaWezla | undefined => wezel(u, id).podpora;
