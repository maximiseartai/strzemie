import { Liczba, Wybor, type Dokument, type SkadDana, type ZrodloLiczby } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

export type Zrodla = readonly ZrodloLiczby[];

export type Sciezka = readonly string[];

export function wartoscW(dokument: Dokument | null, sciezka: Sciezka): number {
  const liczba = dokument && Liczba.zMiejsca({ dokument, sciezka });

  return liczba instanceof Liczba ? liczba.wartosc : Number.NaN;
}

export const zMiejsca = (u: Uklad, ...sciezka: Sciezka): Zrodla => [Liczba.zMiejsca({ dokument: u, sciezka }) ?? []].flat();

export interface ZrodlaElementu {
  readonly wElemencie: (pole: string) => Zrodla;
  readonly alboPrzyjete: (pole: string, przyjete: string) => Zrodla;
}

export function zrodlaElementu(u: Uklad, nr: number): ZrodlaElementu {
  const wElemencie = (pole: string): Zrodla => zMiejsca(u, 'elementy', String(nr), ...pole.split('.'));

  return { wElemencie, alboPrzyjete: (pole, przyjete) => (wElemencie(pole).length > 0 ? wElemencie(pole) : [Wybor.zMiejsca({ dokument: u, sciezka: ['elementy', String(nr), pole] }, przyjete)]) };
}

export function skadZDokumentow(dokumenty: readonly (readonly [Dokument | null, (sciezka: Sciezka) => Zrodla])[]): SkadDana {
  const znane = new Map<Dokument, Map<string, Zrodla>>();

  return ({ dokument, sciezka }) => {
    const wyzej = dokumenty.find(([ten]) => ten === dokument)?.[1];

    if (!wyzej) return null;
    const wDokumencie = znane.get(dokument) ?? new Map<string, Zrodla>();
    znane.set(dokument, wDokumencie);
    const jest = wDokumencie.get(sciezka.join('.')) ?? wyzej(sciezka);
    wDokumencie.set(sciezka.join('.'), jest);

    return jest;
  };
}
