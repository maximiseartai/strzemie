/** Co powinno stać na ekranie. Liczby daje silnik wywołany tutaj, z pominięciem kodu interfejsu, a zapis po polsku jest napisany osobno. */
import { analizuj, projektStartowy, type Analiza, type Obciazenie, type Projekt, type Tablica, type WynikAnalizy } from '@strzemie/silnik';

export type Policzona = Extract<WynikAnalizy, { ok: true }>;

export function policz(p: Projekt): Policzona {
  const wynik = analizuj(p);
  if (!wynik.ok) throw new Error(`Tej belki nie da się policzyć: ${wynik.uwagi.map((u) => u.tresc).join(' ')}`);
  return wynik;
}

/** Liczba po polsku. Odstęp w tysiącach jest zwykły, bo Playwright sprowadza do niego wszystkie odstępy na ekranie. */
export function pl(v: number, miejsca: number): string {
  // Zaokrągla liczbę dziesiętną, którą widać, a nie jej przybliżenie dwójkowe: 2,925 to 2,93, choć w pamięci jest odrobinę mniejsze.
  const bezwzgledna = Math.round(Number(`${Math.abs(v).toFixed(10)}e${miejsca}`)) / 10 ** miejsca;
  const [calosc, ulamek] = bezwzgledna.toFixed(miejsca).split('.');
  return `${v < 0 && bezwzgledna > 0 ? '\u2212' : ''}${calosc!.replace(/\B(?=(\d{3})+$)/g, ' ')}${ulamek ? `,${ulamek}` : ''}`;
}

export const sprawdzenie = ({ analiza }: Policzona, id: string) => analiza.sprawdzenia.find((s) => s.id === id)!;

/** Zdanie o belce, która spełnia wszystkie warunki. Rzuca, gdy któryś jest przekroczony, bo wtedy test miałby złe założenie. */
export function wytrzyma(p: Projekt): string {
  const { sprawdzenia } = policz(p).analiza;
  const zle = sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.id);
  if (zle.length > 0) throw new Error(`Belka z testu ma spełniać wszystko, a przekracza: ${zle.join(', ')}.`);
  // Przy wzroście wszystkich obciążeń rosną tylko te warunki, reszta zależy od samego kształtu.
  const nosnosci = sprawdzenia.filter((s) => s.grupa === 'nosnosc' && s.status !== 'nieDotyczy' && !['granicaBelki', 'smukloscBoczna', 'odrywanie'].includes(s.id));
  return `Belka wytrzyma, zapas ${pl(100 / Math.max(...nosnosci.map((s) => s.wytezenie)) - 100, 0)}%`;
}

/** Największa wartość na wykresie i jej miejsce, na przykład „130,2 kNm w 2,55 m”. */
export function szczyt({ x }: Analiza, y: Tablica, jednostka: string): string {
  const i = y.reduce((n, v, k) => (v > y[n]! * (1 + 1e-9) ? k : n), 0);
  return `${pl(y[i]!, 1)} ${jednostka} w ${pl(x[i]!, 2)} m`;
}

export const STARTOWA = projektStartowy();

/** Belka startowa ze zmienioną siłą „Słup na belce”. */
export const zSila = (zmiana: { P?: number; x?: number }): Projekt => zObciazeniem('P-1', zmiana);
export const zUzytkowym = (q: number): Projekt => zObciazeniem('q-q', { q1: q, q2: q });
const zObciazeniem = (id: string, zmiana: object): Projekt => ({
  ...STARTOWA, obciazenia: STARTOWA.obciazenia.map((o) => (o.id === id ? { ...o, ...zmiana } as Obciazenie : o)),
});

/** Stopień wykorzystania tak, jak go widać: tuż przy granicy z dziesiątą częścią. */
export const procent = (stosunek: number): string => `${pl(100 * stosunek, stosunek > 0.995 && stosunek < 1.005 ? 1 : 0)}%`;
