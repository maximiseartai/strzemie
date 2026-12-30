import type { Model } from '../model.ts';
import type { GrupaPretow } from '../schemat.ts';
import type { Analiza } from '../wyniki.ts';
import { fyd } from './wspolne.ts';
import { dlugoscZakotwienia, warunkiGrup } from './zakotwienie.ts';

/** Pręty z hurtowni mają najwyżej tyle, m. */
export const DLUGOSC_HANDLOWA = 12;

/** Czy pręt da się złożyć na zakład. Grube albo gładkie pręty w słabym betonie mają zakład dłuższy niż pół pręta. */
const daSieNaZaklad = (l0: number): boolean => l0 <= DLUGOSC_HANDLOWA / 2;

/**
 * Środki zakładów w pręcie dłuższym niż handlowy, m. Od lewej: następny jak najdalej, ale w drugiej połowie zasięgu kawałka
 * wybieramy miejsce, w którym pręt jest najmniej potrzebny.
 * @param pret początek i koniec pręta po rozwinięciu, z częścią w podporze i zagięciem, m
 * @param l0 długość zakładu, m
 */
function miejscaZakladow({ x }: Model, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], polozenie: GrupaPretow['polozenie'], pret: { od: number; do: number }, l0: number): number[] {
  const rozciaganie = (i: number) => Math.max(0, polozenie === 'gora' ? -Mmin[i]! : polozenie === 'dol' ? Mmax[i]! : Math.max(Mmax[i]!, -Mmin[i]!));
  const srodki: number[] = [];
  for (let start = pret.od; start + DLUGOSC_HANDLOWA < pret.do - 1e-9;) {
    const [a, b] = [start + DLUGOSC_HANDLOWA / 2, start + DLUGOSC_HANDLOWA - l0 / 2];
    let naj = -1;
    x.forEach((xi, i) => { if (xi >= a && xi <= b && (naj < 0 || rozciaganie(i) <= rozciaganie(naj))) naj = i; });
    const srodek = naj < 0 ? b : x[naj]!;
    srodki.push(srodek);
    start = srodek - l0 / 2;
  }
  return srodki;
}

export interface Zaklad {
  /** Środek zakładu, m. */
  srodek: number;
  /** Długość, m. */
  l0: number;
}

const wGore10 = (mm: number): number => Math.ceil(mm / 10 - 1e-6) * 10;

/**
 * Zakłady pręta dłuższego niż handlowy, od lewej. Każdy ma długość z naprężenia, które pręt ma w tym miejscu, 8.7.3(1) i (8.3): tam, gdzie moment
 * jest mały, zostaje najmniejsza, 15 średnic i 200 mm. Miejsca wybieramy przy długości na pełne naprężenie, więc kawałki na pewno się mieszczą.
 * `zaDlugi` = zakład musiałby mieć tyle metrów, że trzeba pręty połączyć inaczej.
 */
export function zakladyPreta(
  model: Model, { sgnPrzesunieta, nosnosci }: Pick<Analiza, 'sgnPrzesunieta' | 'nosnosci'>, nrGrupy: number, pret: { od: number; do: number },
): { zaklady: Zaklad[] } | { zaDlugi: number; srodki: number[] } {
  const g = model.projekt.zbrojenie.prety[nrGrupy]!;
  const warunki = warunkiGrup(model)[nrGrupy]!;
  const pelny = wGore10(dlugoscZakotwienia(model, g.srednica, warunki).l0) / 1000;
  if (!daSieNaZaklad(pelny)) return { zaDlugi: pelny, srodki: miejscaZakladow(model, sgnPrzesunieta, g.polozenie, pret, 0) };
  return {
    zaklady: miejscaZakladow(model, sgnPrzesunieta, g.polozenie, pret, pelny).map((srodek) => {
      const sigmaSd = fyd(model) * wykorzystanie(model, { sgnPrzesunieta, nosnosci }, g.polozenie, srodek - pelny / 2, srodek + pelny / 2);
      return { srodek, l0: wGore10(dlugoscZakotwienia(model, g.srednica, { ...warunki, sigmaSd }).l0) / 1000 };
    }),
  };
}

/** Jaka część nośności prętów jest zajęta na odcinku. Pręty boczne i belka zginana w bok nie mają jednego momentu, więc liczymy je na pełne naprężenie. */
function wykorzystanie(
  { x, przestrzen }: Model, { sgnPrzesunieta: { Mmin, Mmax }, nosnosci: { MRdDol, MRdGora } }: Pick<Analiza, 'sgnPrzesunieta' | 'nosnosci'>,
  polozenie: GrupaPretow['polozenie'], od: number, doo: number,
): number {
  if (polozenie === 'bok' || przestrzen) return 1;
  let naj = 0;
  x.forEach((v, i) => {
    if (v < od || v > doo) return;
    const [M, R] = polozenie === 'dol' ? [Mmax[i]!, MRdDol[i]!] : [-Mmin[i]!, MRdGora[i]!];
    if (M > 0) naj = Math.max(naj, R > 0 ? M / R : 1);
  });
  return Math.min(1, naj);
}
