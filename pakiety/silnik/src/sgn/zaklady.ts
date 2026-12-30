import type { Model } from '../model.ts';
import type { GrupaPretow } from '../schemat.ts';
import type { Analiza } from '../wyniki.ts';

/** Pręty z hurtowni mają najwyżej tyle, m. */
export const DLUGOSC_HANDLOWA = 12;

/** Czy pręt da się złożyć na zakład. Grube albo gładkie pręty w słabym betonie mają zakład dłuższy niż pół pręta. */
export const daSieNaZaklad = (l0: number): boolean => l0 <= DLUGOSC_HANDLOWA / 2;

/**
 * Środki zakładów w pręcie dłuższym niż handlowy, m. Od lewej: następny jak najdalej, ale w drugiej połowie zasięgu kawałka
 * wybieramy miejsce, w którym pręt jest najmniej potrzebny.
 * @param pret początek i koniec pręta po rozwinięciu, z częścią w podporze i zagięciem, m
 * @param l0 długość zakładu, m
 */
export function miejscaZakladow({ x }: Model, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], polozenie: GrupaPretow['polozenie'], pret: { od: number; do: number }, l0: number): number[] {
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
