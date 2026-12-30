/** Zmiany dokumentu, które mają sens dla całego układu naraz. Każda oddaje nowy dokument i nie rusza starego. */
import type { Wiez } from '@strzemie/silnik';
import { RUCHY, type PodporaWezla, type Pret, type Ruch, type RuchPreta, type Uklad } from './schemat.ts';

/** Jedna zmiana, która coś układowi zabiera. */
export type ZmianaUkladu =
  | { co: 'podeprzyj'; wezel: string; ruch: Ruch }
  | { co: 'utwierdz'; wezel: string }
  | { co: 'polaczSztywno'; pret: string; koniec: 'od' | 'do' }
  | { co: 'dodajPret'; od: string; do: string };

const BEZ_PODPORY: PodporaWezla['wiezy'] = { x: 'wolny', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' };
const OBROTY = ['wokolX', 'wokolY', 'wokolZ'] as const satisfies readonly Ruch[];

export function zmienUklad(uklad: Uklad, zmiany: readonly ZmianaUkladu[]): Uklad {
  return zmiany.reduce((u, z): Uklad => {
    const podpora = (id: string, ruchy: readonly Ruch[]): Uklad => ({
      ...u, wezly: u.wezly.map((w) => (w.id !== id ? w : {
        ...w, podpora: { ...w.podpora, wiezy: { ...(w.podpora?.wiezy ?? BEZ_PODPORY), ...Object.fromEntries(ruchy.map((r) => [r, 'zablokowany'])) } },
      })),
    });
    switch (z.co) {
      case 'podeprzyj': return podpora(z.wezel, [z.ruch]);
      case 'utwierdz': return podpora(z.wezel, OBROTY.filter((r) => (u.ruchy ?? RUCHY).includes(r)));
      case 'polaczSztywno': return { ...u, prety: u.prety.map((p) => (p.id === z.pret ? polaczony(p, z.koniec) : p)) };
      case 'dodajPret': return { ...u, prety: [...u.prety, nowyPret(u, z.od, z.do)] };
      default: return z satisfies never;
    }
  }, uklad);
}

function polaczony({ koniecOd, koniecDo, praca, ...p }: Pret, koniec: 'od' | 'do'): Pret {
  // Pręt kratownicy po usztywnieniu jednego końca zostaje przegubowy na drugim.
  const przegub = praca ? { skret: 'wolny', obrot: 'wolny', obrotWBok: 'wolny' } as const : {};
  const [od, dokad] = [{ ...przegub, ...koniecOd }, { ...przegub, ...koniecDo }];
  return { ...p, ...(koniec === 'od' || Object.keys(od).length === 0 ? {} : { koniecOd: od }), ...(koniec === 'do' || Object.keys(dokad).length === 0 ? {} : { koniecDo: dokad }) };
}

/** Stężenie: pręt kratownicy z przekroju, który już w tym węźle jest. */
function nowyPret({ prety }: Uklad, od: string, dokad: string): Pret {
  const wspolne = prety.filter((p) => [p.od, p.do].some((w) => w === od || w === dokad));
  const wzor = wspolne.find((p) => p.praca) ?? wspolne[0] ?? prety[0]!;
  const zajete = new Set(prety.map((p) => p.id));
  let nr = 1;
  while (zajete.has(`nowy-${nr}`)) nr++;
  return { id: `nowy-${nr}`, od, do: dokad, przekroj: wzor.przekroj, material: wzor.material, praca: 'osiowa' };
}


/** Dzieli pręt węzłem w odległości `x` od jego początku. Obciążenia i elementy zostają tam, gdzie były, bo leżą na ciągu prętów. */
export function wstawWezel(uklad: Uklad, idPreta: string, x: number, idWezla: string): Uklad {
  const p = uklad.prety.find((q) => q.id === idPreta)!;
  const [a, b] = [uklad.wezly.find((w) => w.id === p.od)!, uklad.wezly.find((w) => w.id === p.do)!];
  const t = x / Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const zajete = new Set(uklad.prety.map((q) => q.id));
  let nr = 2;
  while (zajete.has(`${idPreta}-${nr}`)) nr++;
  const drugi = `${idPreta}-${nr}`;
  const { koniecOd, koniecDo, praca, ...reszta } = p;
  // Podzielony pręt kratownicy zgina się w nowym węźle jak jedna całość, a przeguby zostają mu na końcach.
  const przegub = praca ? { skret: 'wolny', obrot: 'wolny', obrotWBok: 'wolny' } as const : null;
  const [od, dokad] = [przegub ? { ...przegub, ...koniecOd } : koniecOd, przegub ? { ...przegub, ...koniecDo } : koniecDo];
  const podziel = <T extends { prety: string[] }>(o: T): T => (o.prety.includes(idPreta) ? { ...o, prety: o.prety.flatMap((q) => (q === idPreta ? [q, drugi] : [q])) } : o);
  return {
    ...uklad,
    wezly: [...uklad.wezly, { id: idWezla, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }],
    prety: uklad.prety.flatMap((q): Pret[] => (q !== p ? [q] : [
      { ...reszta, do: idWezla, ...(od && { koniecOd: od }) }, { ...reszta, id: drugi, od: idWezla, ...(dokad && { koniecDo: dokad }) },
    ])),
    obciazenia: uklad.obciazenia.map((o) => ('prety' in o ? podziel(o) : o)),
    ...(uklad.elementy && { elementy: uklad.elementy.map((e) => ('prety' in e ? podziel(e) : e)) }),
  };
}

/** Zmienia, ile metrów ma l i ile kNm² ma EI, razem ze wszystkim, co jest ich wielokrotnością. Wartości obciążeń zostają. */
export function zmienMiare(uklad: Uklad, nowa: { l?: number; EI?: number }): Uklad {
  const [l0, EI0] = [uklad.zapis?.l ?? 1, uklad.zapis?.EI ?? 1];
  const l = (nowa.l ?? l0) / l0;
  const EI = (nowa.EI ?? EI0) / EI0;
  const wiezy = <T extends Partial<Record<Ruch | RuchPreta, Wiez>>>(w: T): T => Object.fromEntries(Object.entries(w as Record<string, Wiez>).map(([ruch, v]) => [
    // Sprężyna k = 3EI/l³ przy przesunięciu i k = 3EI/l przy obrocie.
    ruch, typeof v === 'object' ? { sztywnosc: (v.sztywnosc * EI) / l ** (/^(wokol|obrot|skret)/.test(ruch) ? 1 : 3) } : v,
  ])) as T;
  return {
    ...uklad,
    zapis: { ...uklad.zapis, ...nowa },
    wezly: uklad.wezly.map((w) => ({ ...w, x: w.x * l, y: w.y * l, z: w.z * l, ...(w.podpora && { podpora: { ...w.podpora, wiezy: wiezy(w.podpora.wiezy) } }) })),
    przekroje: uklad.przekroje.map((p) => (p.rodzaj !== 'sztywnosc' ? p : {
      ...p, ...(p.EI && { EI: p.EI * EI }), ...(p.EIbok && { EIbok: p.EIbok * EI }), ...(p.GJ && { GJ: p.GJ * EI }), ...(p.EA && { EA: (p.EA * EI) / l ** 2 }),
    })),
    prety: uklad.prety.map((p) => ({ ...p, ...(p.koniecOd && { koniecOd: wiezy(p.koniecOd) }), ...(p.koniecDo && { koniecDo: wiezy(p.koniecDo) }) })),
    ...(uklad.laczniki && { laczniki: uklad.laczniki.map((q) => ({ ...q, wiezy: wiezy(q.wiezy) })) }),
    obciazenia: uklad.obciazenia.map((o) => ({ ...o, ...('x' in o && { x: o.x * l }), ...('x1' in o && { x1: o.x1 * l, x2: o.x2 * l }) })),
  };
}

/** Temperatury po dwóch stronach pręta i temperatura montażu zamienione na to, co trzyma dokument. */
export const temperaturaZPomiarow = (gora: number, dol: number, montaz: number): { roznica: number; rownomierna: number } =>
  ({ roznica: gora - dol, rownomierna: (gora + dol) / 2 - montaz });
