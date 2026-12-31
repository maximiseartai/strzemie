import { Liczba, type Dokument } from './liczba.ts';
import { NAJWIEKSZA_WARSTWA } from './dane/warstwy-pretow.ts';

type Pole = Extract<Liczba['pochodzenie'], { rodzaj: 'dane' }>;

const PORUSZENIE = 1e-3;

const ZMIENILO_SIE = 1e-9;

export const jestCalkowite = (pole: string): boolean => /^(?:liczba|warstwa|ramiona)$/.test(pole);

function zPolem<T extends Dokument>(dokument: T, [pole, ...dalej]: readonly string[], wartosc: number | string): T {
  const klucz = pole as keyof T;
  const kopia = (Array.isArray(dokument) ? [...dokument] : { ...dokument }) as T;
  kopia[klucz] = (dalej.length === 0 ? wartosc : zPolem(dokument[klucz] as T[keyof T] & Dokument, dalej, wartosc)) as T[keyof T];

  return kopia;
}

export function poruszone(pole: string, wartosc: number): readonly number[] {
  if (pole === 'warstwa' && wartosc >= NAJWIEKSZA_WARSTWA) return [wartosc - 1, wartosc - 2];

  if (jestCalkowite(pole)) return wartosc > 1 ? [wartosc + 1, wartosc - 1] : [wartosc + 1, wartosc + 2];
  const o = PORUSZENIE * Math.abs(wartosc);

  return [wartosc + o, wartosc - o];
}

export const zmiana = (przed: number, po: number): number => (Number.isNaN(po) ? Number.POSITIVE_INFINITY : Math.abs(po - przed) / Math.max(1e-6, Math.abs(przed), Math.abs(po)));

export const taSama = (przed: number, po: number): boolean => zmiana(przed, po) <= ZMIENILO_SIE;

export const zmienPole = <T extends Dokument>(dokument: T, sciezka: readonly string[], wartosc: number | string): T => zPolem(dokument, sciezka, wartosc);

export const liczbyW = (widok: Dokument): readonly Liczba[] => Object.values(widok).flatMap((v) => (v instanceof Liczba ? [v] : Object(v) === v ? liczbyW(v) : []));

const jestPolem = (liczba: Liczba): liczba is Liczba & { readonly pochodzenie: Pole } => liczba.pochodzenie.rodzaj === 'dane';

export function coZmienia<T extends Dokument>(dokument: T, kandydaci: readonly Liczba[], policz: (dokument: T) => readonly number[]): readonly (readonly Liczba[])[] {
  const wyniki = policz(dokument);
  const zrodla = wyniki.map((): Liczba[] => []);

  for (const kandydat of kandydaci) {
    if (!jestPolem(kandydat) || kandydat.wartosc === 0) continue;
    const { sciezka } = kandydat.pochodzenie;

    const inne = poruszone(sciezka.at(-1)!, kandydat.wartosc).map((wartosc) => policz(zPolem(dokument, sciezka, wartosc)));

    wyniki.forEach((wynik, i) => {
      if (inne.some((po) => !taSama(wynik, po[i] ?? Number.NaN))) zrodla[i]!.push(kandydat);
    });
  }

  return zrodla;
}
