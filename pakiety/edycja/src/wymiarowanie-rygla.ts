import { zginaWBok, type MiejsceWymiarowania, type SilyWMiejscu, type WynikAnalizy } from '@strzemie/silnik';
import { ramaWKombinacjach, zestawienieRygli, type KomorkaRygla, type Uklad } from '@strzemie/uklady';
import { dlugoscCiagu, pret } from './uklad.ts';

export const DZIAL_WYMIAROWANIA = 'wymiarowanie';

export const OPIS_SILY_PODLUZNEJ = 'Siła podłużna jest z tej samej kombinacji co moment. Dodatnia rozciąga i dokłada prętów, ujemna ściska i ich ujmuje.';

const NIEWIDOCZNA_SILA_KN = 0.05;

export const jestSilaPodluzna = (wiersze: readonly (Partial<Pick<SilyWMiejscu, 'NEd'>> | null | undefined)[]): boolean => wiersze.some((w) => Math.abs(w?.NEd ?? 0) > NIEWIDOCZNA_SILA_KN);

export interface MiejsceZSilami extends MiejsceWymiarowania {
  readonly sily: SilyWMiejscu;
}

type Parametry = NonNullable<Parameters<typeof ramaWKombinacjach>[1]>;

const nadPodpora = (wezel: string, k: KomorkaRygla, od: number, dokad: number): MiejsceZSilami => ({ nazwa: `Podpora ${wezel}`, rodzaj: 'podpora', strona: 'gora', od, do: dokad, sily: { MEd: -k.wartosc, NEd: k.razem.N } });

export function miejscaZbrojeniaRygla(u: Uklad, idPreta: string, parametry?: Parametry): readonly MiejsceZSilami[] | null {
  const r = ramaWKombinacjach(u, parametry);
  const w = r.ok ? zestawienieRygli(r).find((q) => q.prety.includes(idPreta)) : undefined;

  if (!w) return null;
  const L = dlugoscCiagu(u, w.prety);
  const [lewy, prawy] = [pret(u, w.prety[0]!).od, pret(u, w.prety.at(-1)!).do];

  return [
    nadPodpora(lewy, w.MLlico ?? w.ML, 0, L / 2),
    { nazwa: 'Przęsło', rodzaj: 'przeslo', strona: 'dol', od: 0, do: L, sily: { MEd: w.Mmax.wartosc, NEd: w.Mmax.razem.N } },
    nadPodpora(prawy, w.MPlico ?? w.MP, L / 2, L),
  ];
}

type Policzona = Extract<WynikAnalizy, { ok: true }>;

export const pominieteZSilami = ({ analiza: { sgn } }: Pick<Policzona, 'analiza'>) => ({ N: true, bok: !zginaWBok(sgn) } as const);
