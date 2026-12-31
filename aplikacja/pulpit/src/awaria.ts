/** Co powiedzieć, gdy serwer nie wstał. Jedno zdanie, miejsce pliku i to, co da się zrobić. */
import type { PowodAwarii } from './umowa-serwera.ts';

export type Wyjscie = 'ponow' | 'odNowa' | 'pokaz' | 'zamknij';
export interface OpisAwarii { zdanie: string; szczegoly: string; wyjscia: readonly Wyjscie[] }

export const NAPIS: Record<Wyjscie, string> = { ponow: 'Spróbuj ponownie', odNowa: 'Zacznij od pustej listy', pokaz: 'Pokaż plik', zamknij: 'Zamknij' };

export const trescBledu = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

export function opiszAwarie(powod: PowodAwarii, tresc: string, plikBazy: string): OpisAwarii {
  if (powod === 'port') {
    return {
      zdanie: 'Strzemię nie wystartowało, bo ten komputer nie pozwala mu otworzyć portu do zapisu projektów.',
      szczegoly: `Zwykle robi to zapora albo program antywirusowy.\n\n${tresc}`,
      wyjscia: ['ponow', 'zamknij'],
    };
  }
  if (/nowszej wersji/.test(tresc)) return { zdanie: 'Twoje projekty zapisała nowsza wersja Strzemienia. Zainstaluj ją, żeby je otworzyć.', szczegoly: plikBazy, wyjscia: ['zamknij', 'pokaz'] };
  if (/not a database|malformed|corrupt/i.test(tresc)) {
    return {
      zdanie: 'Plik z Twoimi projektami jest uszkodzony i nie da się go odczytać.',
      szczegoly: `${plikBazy}\n\nMożesz zacząć od pustej listy. Uszkodzony plik zostanie obok pod inną nazwą.`,
      wyjscia: ['odNowa', 'pokaz', 'zamknij'],
    };
  }
  return { zdanie: 'Nie da się otworzyć pliku z Twoimi projektami.', szczegoly: `${plikBazy}\n\n${tresc}`, wyjscia: ['ponow', 'pokaz', 'zamknij'] };
}
