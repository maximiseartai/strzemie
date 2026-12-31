/** Kilka wartości wpisanych jednym ciągiem, tak jak na rysunku: „25x45”, „3fi16”, „6co200”. */
import { SREDNICE } from './opisy.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export type Odczyt<T> = { ok: true; wartosc: T } | { ok: false; blad: string };

const blad = (tresc: string): { ok: false; blad: string } => ({ ok: false, blad: tresc });
const LICZBA = String.raw`(\d+(?:[.,]\d+)?)`;
const naLiczbe = (t: string): number => Number(t.replace(',', '.'));

/** Znaki, których nie ma w zwykłej liczbie. Pierwszy z nich zaczyna zapis razem. */
export const ZNAKI = {
  wymiary: /^[x×*]$/i,
  prety: /^[f#⌀øφx×*]$/i,
  strzemiona: /^[f#⌀øφc@/x×*]$/i,
} as const;

const WYMIARY = new RegExp(`^${LICZBA}[x×*]${LICZBA}$`, 'i');
const PRETY = /^(\d+)(?:fi|[f#⌀øφx×*])(\d+)$/i;
const STRZEMIONA = new RegExp(`^(?:fi|[f#⌀øφ])?(\\d+)(?:co|[c@/x×*])${LICZBA}$`, 'i');

const bezOdstepow = (t: string): string => t.replace(/\s+/g, '');
const srednica = (d: number): string | null =>
  (SREDNICE.some((s) => s === d) ? null : `Nie ma prętów ⌀${d}. Są ${SREDNICE.slice(0, -1).join(', ')} i ${SREDNICE.at(-1)}.`);

/** Szerokość i wysokość w mm. Belka węższa niż 100 mm nie istnieje, więc mniejsza liczba znaczy centymetry. */
export function czytajWymiary(tekst: string, granice: Record<'b' | 'h', readonly [number, number]>): Odczyt<{ b: number; h: number }> {
  const m = WYMIARY.exec(bezOdstepow(tekst));
  if (!m) return blad('Wpisz szerokość i wysokość, na przykład 25x45.');
  const [b, h] = [naLiczbe(wymagane(m[1], 'wartość')), naLiczbe(wymagane(m[2], 'wartość'))];
  const skala = Math.min(b, h) < 100 ? 10 : 1;
  const wartosc = { b: Math.round(b * skala), h: Math.round(h * skala) };
  // Przycięcie do granicy, jak przy strzałkach, dałoby po literówce inną belkę bez słowa.
  for (const k of ['b', 'h'] as const) {
    const [min, max] = granice[k];
    if (wartosc[k] < min || wartosc[k] > max) return blad(`${k === 'b' ? 'Szerokość' : 'Wysokość'} ${wartosc[k]} mm jest poza zakresem od ${min} do ${max} mm.`);
  }
  return { ok: true, wartosc };
}

export function czytajPrety(tekst: string): Odczyt<{ liczba: number; srednica: number }> {
  const m = PRETY.exec(bezOdstepow(tekst));
  if (!m) return blad('Wpisz liczbę i średnicę, na przykład 3fi16.');
  const [liczba, d] = [Number(m[1]), Number(m[2])];
  if (liczba < 1 || liczba > 20) return blad('W jednym rzędzie może być od 1 do 20 prętów.');
  const zla = srednica(d);
  return zla ? blad(zla) : { ok: true, wartosc: { liczba, srednica: d } };
}

/** Rozstaw w mm. Rozstaw poniżej 50 mm nie zdarza się w belkach, więc mniejsza liczba znaczy centymetry. */
export function czytajStrzemiona(tekst: string): Odczyt<{ srednica: number; rozstaw: number }> {
  const m = STRZEMIONA.exec(bezOdstepow(tekst));
  if (!m) return blad('Wpisz średnicę i rozstaw, na przykład 6co200.');
  const [d, s] = [Number(m[1]), naLiczbe(wymagane(m[2], 'wartość'))];
  const zla = srednica(d);
  if (zla) return blad(zla);
  const rozstaw = Math.round(s < 50 ? s * 10 : s);
  return rozstaw < 30 || rozstaw > 1000 ? blad('Rozstaw może mieć od 30 do 1000 mm.') : { ok: true, wartosc: { srednica: d, rozstaw } };
}
