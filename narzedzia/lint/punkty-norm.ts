import { zrodloPunktu } from '../../pakiety/silnik/src/normy.ts';
import type { Uwaga } from './reszta.ts';

export const PUNKT_BEZ_TESTU = 'repo/punkt-bez-testu';

const RACHUNEK = /^pakiety\/[^/]+\/src\/.*\.ts$/u;

const TEST = /^(?:pakiety\/[^/]+|aplikacja\/web)\/testy\/.*\.tsx?$/u;

const POLE_PUNKT = /\bpunkt:\s*(['"`])((?:(?!\1).)+)\1/gu;

const NUMER = /(?<![\w.])(?:[A-J]\.)?\d+(?:\.\d+)*(?:\(\d+\))*/gu;

const CZESC = /,\s*|\s+i\s+/u;

const numery = (tekst: string): string[] => [...tekst.matchAll(NUMER)].flatMap(([numer]) => (/[.(]/u.test(numer) ? [numer] : []));

function numeryPunktu(punkt: string): string[] {
  if (zrodloPunktu(punkt, 'EC2-1-1:2008').norma === null) return [];

  return punkt.split(CZESC).flatMap((czesc) => numery(czesc.replace(/^.*\b(?:EN|PN|EC)\b[\w\s/.-]*$/u, '')).slice(0, 1));
}

export function punktyBezTestu(pliki: readonly string[], wczytaj: (plik: string) => string): Uwaga[] {
  const wTestach = new Set(pliki.filter((plik) => TEST.test(plik)).flatMap((plik) => numery(wczytaj(plik))));

  return pliki.filter((plik) => RACHUNEK.test(plik)).flatMap((plik) => {
    const tresc = wczytaj(plik);

    return [...tresc.matchAll(POLE_PUNKT)].flatMap(({ index, 2: punkt = '' }) => {
      const brak = numeryPunktu(punkt).filter((numer) => !wTestach.has(numer));

      if (brak.length === 0) return [];

      return [{ plik, linia: tresc.slice(0, index).split('\n').length, regula: PUNKT_BEZ_TESTU, powod: `Żaden test nie nazywa punktu ${brak.join(' ani ')}. Dopisz test, który porównuje ten rachunek z normą albo książką i podaje numer punktu.`, wartosc: 1 }];
    });
  });
}
