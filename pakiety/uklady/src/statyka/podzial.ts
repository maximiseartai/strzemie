/** Siły podłużne w prętach i pręty pocięte na kawałki: przygotowanie do stateczności i drugiego rzędu. */
import type { Model, PretModelu } from '../model.ts';
import type { Osie } from '../osie.ts';
import type { Wezel } from '../schemat.ts';
import type { ObciazeniePrzypadku, RozlozoneObciazenia } from './obciazenia.ts';
import { NA_PRZEDZIAL, SKLADOWE, type ObciazeniePreta } from './pret.ts';
import type { Stan } from './rozwiaz.ts';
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
  pierwsze: Int32Array;
  granice: Float64Array[];
  sily: SilaPodluzna[];
}

/** Każdy pręt jako kilka równych kawałków. Kawałki leżą po kolei, a węzły układu zachowują swoje numery. */
export function podzielPrety(model: Model, granice: readonly Float64Array[], sily: readonly SilaPodluzna[], kawalki: (p: PretModelu) => number): Podzielony {
  const ileKawalkow = model.prety.map(kawalki);
  const pierwsze = new Int32Array(ileKawalkow.length + 1);
  ileKawalkow.forEach((n, nr) => { pierwsze[nr + 1] = pierwsze[nr]! + n; });

  if (ileKawalkow.every((n) => n === 1)) return { model, pierwsze, granice: [...granice], sily: [...sily] };
  const wezly: Wezel[] = [...model.wezly];
  const osieWezlow: (Osie | null)[] = [...model.osieWezlow];
  const wynik: Pick<Podzielony, 'granice' | 'sily'> = { granice: [], sily: [] };
  const prety = model.prety.flatMap((p): PretModelu[] => {
    const [a, b] = [model.wezly[p.od]!, model.wezly[p.do]!];
    const ile = ileKawalkow[p.nr]!;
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

      return { ...p, nr: pierwsze[p.nr]! + i, od: i === 0 ? p.od : pierwszy + i - 1, do: i === ile - 1 ? p.do : pierwszy + i, L: h, konce };
    });
  });

  return { model: { ...model, wezly, osieWezlow, prety }, pierwsze, ...wynik };
}

export interface PodzieloneObciazenia extends Pick<Podzielony, 'model' | 'pierwsze'> {
  obciazenia: RozlozoneObciazenia;
  zPreta(sily: readonly SilaPodluzna[]): SilaPodluzna[];
}

function najblizszeGranice(g: Float64Array, ile: number): number[] {
  const L = g[g.length - 1]!;
  const wynik = [0];

  for (let i = 1, j = 0; i < ile; i++) {
    while (j < g.length - 1 && g[j]! < (i * L) / ile) j++;

    if (j > wynik.at(-1)! && j < g.length - 1) wynik.push(j);
  }

  return [...wynik, g.length - 1];
}

export function podzielWPrzedzialach(model: Model, { przypadki, granice, pominiete }: RozlozoneObciazenia, kawalki: (p: PretModelu) => number): PodzieloneObciazenia {
  const ciecia = model.prety.map((p) => najblizszeGranice(granice[p.nr]!, kawalki(p)));
  const pierwsze = new Int32Array(ciecia.length + 1);
  ciecia.forEach((c, nr) => { pierwsze[nr + 1] = pierwsze[nr]! + c.length - 1; });

  if (ciecia.every((c) => c.length === 2)) return { model, pierwsze, obciazenia: { przypadki, granice, pominiete }, zPreta: (sily) => [...sily] };
  const wezly: Wezel[] = [...model.wezly];
  const osieWezlow: (Osie | null)[] = [...model.osieWezlow];

  const prety = model.prety.flatMap((p): PretModelu[] => {
    const [a, b] = [model.wezly[p.od]!, model.wezly[p.do]!];
    const [g, c] = [granice[p.nr]!, ciecia[p.nr]!];

    const nowe = c.slice(1, -1).map((j) => {
      const t = g[j]! / p.L;
      osieWezlow.push(null);

      return wezly.push({ id: `${p.dane.id}/${j}`, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }) - 1;
    });

    const numery = [p.od, ...nowe, p.do];

    return c.slice(1).map((j, i): PretModelu => {
      const konce = new Float64Array(12).fill(Infinity);

      if (i === 0) konce.set(p.konce.subarray(0, 6), 0);

      if (j === g.length - 1) konce.set(p.konce.subarray(6, 12), 6);

      return { ...p, nr: pierwsze[p.nr]! + i, od: numery[i]!, do: numery[i + 1]!, L: g[j]! - g[c[i]!]!, konce };
    });
  });

  const naKawalki = <T>(f: (nr: number, od: number, dokad: number, ostatni: boolean) => T): T[] =>
    ciecia.flatMap((c, nr) => c.slice(1).map((j, i) => f(nr, c[i]!, j, j === granice[nr]!.length - 1)));

  return {
    model: { ...model, wezly, osieWezlow, prety }, pierwsze,
    zPreta: (sily) => naKawalki((nr, od, dokad) => sily[nr]!.subarray(3 * od, 3 * dokad)),
    obciazenia: {
      pominiete, granice: naKawalki((nr, od, dokad) => granice[nr]!.slice(od, dokad + 1).map((x) => x - granice[nr]![od]!)),
      przypadki: przypadki.map((c) => ({
        ...c, wezly: Float64Array.from({ length: 6 * wezly.length }, (_, i) => c.wezly[i] ?? 0),
        ruchPodpor: c.ruchPodpor && Float64Array.from({ length: 6 * wezly.length }, (_, i) => c.ruchPodpor![i] ?? 0),
        prety: naKawalki((nr, od, dokad, ostatni) => {
          const o = c.prety[nr];

          if (!o) return null;
          const skoki = o.skoki && o.skoki.slice(SKLADOWE * od, SKLADOWE * (dokad + 1));

          if (!ostatni) skoki?.fill(0, SKLADOWE * (dokad - od));

          return { ...o, skoki, ciagle: o.ciagle && o.ciagle.subarray(2 * SKLADOWE * od, 2 * SKLADOWE * dokad) };
        }),
      })),
    },
  };
}

export function sklejStan({ prety, wezly }: Model, pierwsze: Int32Array, s: Stan): Stan {
  const konce = new Float64Array(12 * prety.length);
  prety.forEach((_, nr) => {
    konce.set(s.konce.subarray(12 * pierwsze[nr]!, 12 * pierwsze[nr]! + 6), 12 * nr);
    konce.set(s.konce.subarray(12 * pierwsze[nr + 1]! - 6, 12 * pierwsze[nr + 1]!), 12 * nr + 6);
  });

  return { ruch: s.ruch.slice(0, 6 * wezly.length), reakcje: s.reakcje.slice(0, 6 * wezly.length), konce, laczniki: s.laczniki, W: s.W };
}

/** N na odcinku pręta, z granicami od zera. */
export function wytnij(granice: Float64Array, sila: SilaPodluzna, od: number, dokad: number): { granice: Float64Array; sila: SilaPodluzna } {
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
