/** Jeden przekrój o zadanych wymiarach, prętach i wytrzymałościach, bez całej belki. Wspólne dla testów kształtów. */
import { nowyProjekt, zbudujModel, type Model, type Parametry, type Przekroj, type Sekcja, type ZbrojeniePolek } from '../src/index.ts';

export interface Opis {
  dol?: { As: number; y: number; z?: number }[];
  gora?: { As: number; y: number; z?: number }[];
  /** `Asw` to wszystkie ramiona we wszystkich środnikach, a `Asw1` stal jednej ścianki rury, mm². */
  strzemiona?: { Asw: number; Asw1: number; rozstaw: number };
  polki?: ZbrojeniePolek;
  parametry?: Partial<Parametry>;
  /** ν·f_cd, MPa. Źródła biorą różne ν, α_cc i γ_C, a w (6.9), (6.22) i (6.30) liczy się tylko ich iloczyn. */
  nuFcd?: number;
  /** MPa, wspólne dla prętów i strzemion. */
  fyd?: number;
}

const FCK = 30;

export function przekrojTestowy(przekroj: Przekroj, o: Opis = {}): { model: Model; sekcja: Sekcja } {
  const p = nowyProjekt();
  p.przekroj = przekroj;
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 1, srednica: 20, odX: 0, doX: 6 }));
  p.zbrojenie.strzemiona = [];
  p.zbrojenie.polki = o.polki ?? null;
  p.parametry = {
    ...p.parametry,
    ...(o.nuFcd ? { gammaC: (0.6 * (1 - FCK / 250) * FCK) / o.nuFcd } : {}), ...(o.fyd ? { gammaS: 500 / o.fyd } : {}), ...o.parametry,
  };
  const pret = (indeksGrupy: number) => ({ As, y, z = 0 }: { As: number; y: number; z?: number }, nr: number) => ({ indeksGrupy, nr, y, z, srednica: 20, As });
  const s = o.strzemiona;
  const sekcja: Sekcja = {
    indeks: 0, odX: 0, doX: 6, prety: [...(o.dol ?? []).map(pret(0)), ...(o.gora ?? []).map(pret(1))],
    strzemiona: s ? { indeksStrefy: 0, srednica: 8, ramiona: 2, ...s } : null,
  };
  return { model: { ...zbudujModel(p), sekcje: [sekcja] }, sekcja };
}

/** Mulberry32, żeby przekroje były losowe, ale zawsze te same. */
export function losowe(ziarno: number) {
  let a = ziarno;
  const u = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const miedzy = (od: number, dokad: number) => od + (dokad - od) * u();
  return { miedzy, calkowita: (od: number, dokad: number) => Math.round(miedzy(od, dokad)), wybierz: <T>(l: readonly T[]) => l[Math.floor(u() * l.length)]! };
}
