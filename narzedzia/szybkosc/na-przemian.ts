import type { PracaDoZmierzenia } from '../../pakiety/silnik/testy/szybkosc.ts';
import { mediana } from './rozstrzygnij.ts';

const PORCJA_MS = 2;

const ROZGRZEWKA = { ile: 20, ms: 200, najwyzejMs: 500 };

const POMIAR = { ile: 8, ms: 300, najwyzejMs: 800 };

const NAJMNIEJ_POWTORZEN = 3;

function potrzebaWiecej(zrobione: number, zuzyteMs: number, najmniej: number, { ile, ms, najwyzejMs }: { readonly ile: number; readonly ms: number; readonly najwyzejMs: number }): boolean {
  return zrobione < najmniej || (zuzyteMs < najwyzejMs && (zrobione < ile || zuzyteMs < ms));
}

export interface Wersja {
  readonly praca: PracaDoZmierzenia;
  readonly sztucznieWolniejszaOCzesc: number;
}

interface CzasPorcji {
  readonly ms: number;
  readonly najkrotszyMs: number;
}

export interface WynikNaPrzemian {
  readonly spowolnienie: number;
  readonly najkrotszeKandydata: readonly (readonly [przypadek: number, ms: number])[];
}

function procesorMs(): number {
  const { user, system } = process.threadCpuUsage();

  return (user + system) / 1000;
}

function zajmijProcesor(ms: number): void {
  const koniec = procesorMs() + ms;

  while (procesorMs() < koniec) {
    Math.cbrt(koniec);
  }
}

function zmierzPorcje({ praca, sztucznieWolniejszaOCzesc }: Wersja, nr: number, ile: number): CzasPorcji {
  let ms = 0;

  let najkrotszyMs = Number.POSITIVE_INFINITY;

  for (let i = 0; i < ile; i++) {
    praca.przed?.(nr + i);

    const start = procesorMs();

    praca.praca(nr + i);

    if (sztucznieWolniejszaOCzesc > 0) {
      zajmijProcesor(sztucznieWolniejszaOCzesc * (procesorMs() - start));
    }

    const czas = procesorMs() - start;

    ms += czas;
    najkrotszyMs = Math.min(najkrotszyMs, czas);
  }

  return { ms, najkrotszyMs };
}

function rozgrzej(wersja: Wersja, przypadki: number): number {
  let zuzyte = 0;

  let najkrotszy = Number.POSITIVE_INFINITY;

  for (let nr = 0; potrzebaWiecej(nr, zuzyte, Math.max(NAJMNIEJ_POWTORZEN, 2 * przypadki), ROZGRZEWKA); nr++) {
    const { ms } = zmierzPorcje(wersja, nr, 1);

    zuzyte += ms;
    najkrotszy = Math.min(najkrotszy, ms);
  }

  return najkrotszy;
}

export function zmierzNaPrzemian(dawna: Wersja, kandydat: Wersja, przypadki: number, kandydatPierwszy: boolean): WynikNaPrzemian {
  const [pierwsza, druga] = kandydatPierwszy ? [kandydat, dawna] : [dawna, kandydat];

  const ile = Math.max(1, Math.round(PORCJA_MS / Math.min(rozgrzej(pierwsza, przypadki), rozgrzej(druga, przypadki))));

  const najmniejCzworek = Math.max(NAJMNIEJ_POWTORZEN, przypadki);

  const stosunki: number[] = [];

  const najkrotsze = new Map<number, number>();

  let zmierzoneMs = 0;

  for (let nr = 0; potrzebaWiecej(stosunki.length, zmierzoneMs, najmniejCzworek, POMIAR); nr += 2 * ile) {
    let dawnaMs = 0;

    let kandydatMs = 0;

    for (const [wersja, numer] of [
      [pierwsza, nr],
      [druga, nr],
      [druga, nr + ile],
      [pierwsza, nr + ile],
    ] as const) {
      const { ms, najkrotszyMs } = zmierzPorcje(wersja, numer, ile);

      if (wersja === kandydat) {
        const przypadek = numer % przypadki;

        kandydatMs += ms;
        najkrotsze.set(przypadek, Math.min(najkrotsze.get(przypadek) ?? Number.POSITIVE_INFINITY, najkrotszyMs));
      } else {
        dawnaMs += ms;
      }
    }

    zmierzoneMs += dawnaMs + kandydatMs;
    stosunki.push(kandydatMs / dawnaMs);
  }

  return { spowolnienie: mediana(stosunki) - 1, najkrotszeKandydata: [...najkrotsze] };
}
