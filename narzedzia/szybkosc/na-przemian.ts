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

export interface Zegar {
  readonly teraz: () => number;
  readonly zajmij: (ms: number) => void;
}

export interface WynikNaPrzemian {
  readonly spowolnienie: number;
  readonly najkrotszeDawnej: readonly (readonly [przypadek: number, ms: number])[];
  readonly najkrotszeKandydata: readonly (readonly [przypadek: number, ms: number])[];
}

function odswiezLicznikWatkuKtoryLinuksPrzesuwaCoKilkaMilisekund(): void {
  process.cpuUsage();
}

function procesorMs(): number {
  odswiezLicznikWatkuKtoryLinuksPrzesuwaCoKilkaMilisekund();

  const { user, system } = process.threadCpuUsage();

  return (user + system) / 1000;
}

export const ZEGAR_PROCESORA: Zegar = {
  teraz: procesorMs,
  zajmij: (ms) => {
    const koniec = procesorMs() + ms;

    while (procesorMs() < koniec) {
      Math.cbrt(koniec);
    }
  },
};

function zmierz({ praca, sztucznieWolniejszaOCzesc }: Wersja, nr: number, { teraz, zajmij }: Zegar): number {
  praca.przed?.(nr);

  const start = teraz();

  praca.praca(nr);

  if (sztucznieWolniejszaOCzesc > 0) {
    zajmij(sztucznieWolniejszaOCzesc * (teraz() - start));
  }

  return teraz() - start;
}

function rozgrzej(wersja: Wersja, przypadki: number, zegar: Zegar): number {
  let zuzyte = 0;

  let najkrotszy = Number.POSITIVE_INFINITY;

  for (let nr = 0; potrzebaWiecej(nr, zuzyte, Math.max(NAJMNIEJ_POWTORZEN, 2 * przypadki), ROZGRZEWKA); nr++) {
    const ms = zmierz(wersja, nr, zegar);

    zuzyte += ms;
    najkrotszy = Math.min(najkrotszy, ms);
  }

  return najkrotszy;
}

export function zmierzNaPrzemian(dawna: Wersja, kandydat: Wersja, przypadki: number, kandydatPierwszy: boolean, zegar = ZEGAR_PROCESORA): WynikNaPrzemian {
  const [pierwsza, druga] = kandydatPierwszy ? [kandydat, dawna] : [dawna, kandydat];

  const najkrotszyMs = Math.min(rozgrzej(pierwsza, przypadki, zegar), rozgrzej(druga, przypadki, zegar));

  if (najkrotszyMs <= 0) {
    throw new Error('Zegar procesora nie widzi tak krótkiej pracy, więc nie wiadomo, ile razy ją powtórzyć.');
  }

  const ile = Math.max(1, Math.round(PORCJA_MS / najkrotszyMs));

  const najmniejCzworek = Math.max(NAJMNIEJ_POWTORZEN, przypadki);

  const stosunki: number[] = [];

  const najkrotsze = { dawna: new Map<number, number>(), kandydat: new Map<number, number>() };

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
      for (let i = numer; i < numer + ile; i++) {
        const ms = zmierz(wersja, i, zegar);

        const najkrotszeWersji = wersja === kandydat ? najkrotsze.kandydat : najkrotsze.dawna;

        najkrotszeWersji.set(i % przypadki, Math.min(najkrotszeWersji.get(i % przypadki) ?? Number.POSITIVE_INFINITY, ms));

        if (wersja === kandydat) {
          kandydatMs += ms;
        } else {
          dawnaMs += ms;
        }
      }
    }

    zmierzoneMs += dawnaMs + kandydatMs;
    stosunki.push(kandydatMs / dawnaMs);
  }

  return { spowolnienie: mediana(stosunki) - 1, najkrotszeDawnej: [...najkrotsze.dawna], najkrotszeKandydata: [...najkrotsze.kandydat] };
}
