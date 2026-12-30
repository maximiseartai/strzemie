/** Siły podłużne w prętach i pręty pocięte na kawałki: przygotowanie do stateczności i drugiego rzędu. */
import type { Model, PretModelu } from '../model.ts';
import type { Osie } from '../osie.ts';
import type { Wezel } from '../schemat.ts';
import type { ObciazeniePrzypadku, RozlozoneObciazenia } from './obciazenia.ts';
import { NA_PRZEDZIAL, SKLADOWE, type ObciazeniePreta } from './pret.ts';
import { dlugoscFali, KROK_WYKRESU, type SilaPodluzna } from './pret-sciskany.ts';

/** N w każdym przedziale każdego pręta ze stanu, który je już ma. */
export const silyPodluzne = (granice: readonly Float64Array[], przedzialy: Int32Array, W: Float64Array): SilaPodluzna[] =>
  granice.map((g, nr) => Float64Array.from({ length: 3 * (g.length - 1) }, (_, i) => W[(przedzialy[nr]! + Math.floor(i / 3)) * NA_PRZEDZIAL + (i % 3)]!));

/** Skrajne wartości N na pręcie, kN. Parabola ma najwyżej jedno ekstremum w przedziale. */
export function skrajneN(granice: Float64Array, sila: SilaPodluzna): { min: number; max: number } {
  let [min, max] = [Infinity, -Infinity];
  for (let j = 0; j < granice.length - 1; j++) {
    const h = granice[j + 1]! - granice[j]!;
    const [a, b, c] = [sila[3 * j]!, sila[3 * j + 1]!, sila[3 * j + 2]!];
    const t = c === 0 ? 0 : -b / (2 * c);
    for (const v of [0, h, ...(t > 0 && t < h ? [t] : [])]) {
      const N = a + v * (b + v * c);
      min = Math.min(min, N);
      max = Math.max(max, N);
    }
  }
  return { min, max };
}

/** Średnia siła na pręcie, kN. */
export function sredniaN(granice: Float64Array, sila: SilaPodluzna): number {
  let suma = 0;
  for (let j = 0; j < granice.length - 1; j++) {
    const h = granice[j + 1]! - granice[j]!;
    suma += h * (sila[3 * j]! + h * (sila[3 * j + 1]! / 2 + (h * sila[3 * j + 2]!) / 3));
  }
  return suma / granice[granice.length - 1]!;
}

export interface Podzielony {
  model: Model;
  granice: Float64Array[];
  sily: SilaPodluzna[];
}

/** Każdy pręt jako `ile` równych kawałków. Kawałki leżą po kolei, a węzły układu zachowują swoje numery. */
export function podzielPrety(model: Model, granice: readonly Float64Array[], sily: readonly SilaPodluzna[], ile: number): Podzielony {
  if (ile === 1) return { model, granice: [...granice], sily: [...sily] };
  const wezly: Wezel[] = [...model.wezly];
  const osieWezlow: (Osie | null)[] = [...model.osieWezlow];
  const wynik: Pick<Podzielony, 'granice' | 'sily'> = { granice: [], sily: [] };
  const prety = model.prety.flatMap((p): PretModelu[] => {
    const [a, b] = [model.wezly[p.od]!, model.wezly[p.do]!];
    const h = p.L / ile;
    const pierwszy = wezly.length;
    for (let i = 1; i < ile; i++) {
      const t = i / ile;
      wezly.push({ id: `${p.dane.id}/${i}`, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
      osieWezlow.push(null);
    }
    return Array.from({ length: ile }, (_, i): PretModelu => {
      const kawalek = wytnij(granice[p.nr]!, sily[p.nr]!, i * h, (i + 1) * h);
      wynik.granice.push(kawalek.granice);
      wynik.sily.push(kawalek.sila);
      const konce = new Float64Array(12).fill(Infinity);
      if (i === 0) konce.set(p.konce.subarray(0, 6), 0);
      if (i === ile - 1) konce.set(p.konce.subarray(6, 12), 6);
      return { ...p, nr: p.nr * ile + i, od: i === 0 ? p.od : pierwszy + i - 1, do: i === ile - 1 ? p.do : pierwszy + i, L: h, konce };
    });
  });
  return { model: { ...model, wezly, osieWezlow, prety }, ...wynik };
}

/** N na odcinku pręta, z granicami od zera. */
function wytnij(granice: Float64Array, sila: SilaPodluzna, od: number, dokad: number): { granice: Float64Array; sila: SilaPodluzna } {
  const g = [0];
  const s: number[] = [];
  const prog = 1e-9 * granice[granice.length - 1]!;
  for (let j = 0; j < granice.length - 1; j++) {
    const [a, b] = [Math.max(od, granice[j]!), Math.min(dokad, granice[j + 1]!)];
    if (b - a <= prog) continue;
    const t = a - granice[j]!;
    const [s0, s1, s2] = [sila[3 * j]!, sila[3 * j + 1]!, sila[3 * j + 2]!];
    s.push(s0 + t * (s1 + t * s2), s1 + 2 * t * s2, s2);
    g.push(b - od);
  }
  g[g.length - 1] = dokad - od;
  return { granice: Float64Array.from(g), sila: Float64Array.from(s) };
}

/** Obciążenia wszystkich przypadków z mnożnikami jako jeden przypadek. */
export function zlozObciazenia({ przypadki, granice, pominiete }: RozlozoneObciazenia, mnozniki: ArrayLike<number>): RozlozoneObciazenia {
  const dodaj = (a: Float64Array | null, b: Float64Array | null, c: number): Float64Array | null => (b === null || c === 0 ? a : a === null ? b.map((v) => c * v) : a.map((v, i) => v + c * b[i]!));
  const suma: ObciazeniePrzypadku = { prety: granice.map(() => null), wezly: new Float64Array(przypadki[0]!.wezly.length), ruchPodpor: null };
  przypadki.forEach((p, k) => {
    const c = mnozniki[k]!;
    if (c === 0) return;
    suma.wezly = dodaj(suma.wezly, p.wezly, c)!;
    suma.ruchPodpor = dodaj(suma.ruchPodpor, p.ruchPodpor, c);
    p.prety.forEach((o, nr) => {
      if (!o) return;
      const s: ObciazeniePreta = suma.prety[nr] ?? { skoki: null, ciagle: null, wydluzenie: 0, krzywizna: 0, krzywiznaBok: 0 };
      suma.prety[nr] = {
        skoki: dodaj(s.skoki, o.skoki, c), ciagle: dodaj(s.ciagle, o.ciagle, c),
        wydluzenie: s.wydluzenie + c * o.wydluzenie, krzywizna: s.krzywizna + c * o.krzywizna, krzywiznaBok: s.krzywiznaBok + c * o.krzywiznaBok,
      };
    });
  });
  return { przypadki: [suma], granice, pominiete };
}

/** Krótsze przedziały tam, gdzie siła podłużna wygina wykres, żeby wielomian w każdym był dokładny. @param N największa siła w każdym pręcie, kN */
export function zagesc({ przypadki, granice, pominiete }: RozlozoneObciazenia, prety: readonly PretModelu[], N: readonly number[]): RozlozoneObciazenia {
  const podzialy = granice.map((g, nr) => {
    const krok = dlugoscFali(prety[nr]!, N[nr]!, KROK_WYKRESU);
    return Array.from({ length: g.length - 1 }, (_, j) => Math.max(1, Math.ceil((g[j + 1]! - g[j]!) / krok)));
  });
  const noweGranice = granice.map((g, nr) => Float64Array.from([0, ...podzialy[nr]!.flatMap((ile, j) => Array.from({ length: ile }, (_, i) => (i === ile - 1 ? g[j + 1]! : g[j]! + ((g[j + 1]! - g[j]!) * (i + 1)) / ile)))]));
  return {
    pominiete, granice: noweGranice,
    przypadki: przypadki.map((p) => ({
      ...p, prety: p.prety.map((o, nr): ObciazeniePreta | null => {
        if (!o) return null;
        const [g, ile] = [noweGranice[nr]!, podzialy[nr]!];
        const [skoki, ciagle] = [o.skoki && new Float64Array(g.length * SKLADOWE), o.ciagle && new Float64Array((g.length - 1) * 2 * SKLADOWE)];
        let i = 0;
        ile.forEach((n, j) => {
          skoki?.set(o.skoki!.subarray(j * SKLADOWE, (j + 1) * SKLADOWE), i * SKLADOWE);
          for (let k = 0; k < n; k++, i++) {
            const t = g[i]! - granice[nr]![j]!;
            for (let r = 0; ciagle && r < SKLADOWE; r++) {
              const nachylenie = o.ciagle![(2 * j + 1) * SKLADOWE + r]!;
              ciagle[2 * i * SKLADOWE + r] = o.ciagle![2 * j * SKLADOWE + r]! + t * nachylenie;
              ciagle[(2 * i + 1) * SKLADOWE + r] = nachylenie;
            }
          }
        });
        skoki?.set(o.skoki!.subarray(ile.length * SKLADOWE), i * SKLADOWE);
        return { ...o, skoki, ciagle };
      }),
    })),
  };
}
