import { coZmienia, poruszone, taSama } from './co-zmienia.ts';
import { Liczba, type Dokument, type ZrodloLiczby } from './liczba.ts';

export interface Wejscie<Stan> {
  readonly zrodlo: ZrodloLiczby;
  readonly razy: (ile: number) => Stan;
}

export interface Przeliczenie<Klucz extends string, Stan, Dok extends Dokument> {
  readonly opisy: Readonly<Record<Klucz, readonly [nazwa: string, jednostka: string]>>;
  readonly klucze: readonly Klucz[];
  readonly teraz: Stan;
  readonly policz: (stan: Stan) => Readonly<Record<Klucz, number>>;
  readonly dokument: Dok;
  readonly kandydaci: readonly Liczba[];
  readonly zDokumentu: (dokument: Dok) => Stan;
  readonly wejscia: readonly Wejscie<Stan>[];
  readonly zawsze?: Partial<Readonly<Record<Klucz, readonly ZrodloLiczby[]>>>;
  readonly gdyStala?: Partial<Readonly<Record<Klucz, Liczba>>>;
}

export class LiczbyZPrzeliczenia<Klucz extends string, Stan, Dok extends Dokument> {
  readonly #p: Przeliczenie<Klucz, Stan, Dok>;
  readonly #teraz: Readonly<Record<Klucz, number>>;
  #zrodla: ReadonlyMap<Klucz, readonly ZrodloLiczby[]> | null = null;

  constructor(przeliczenie: Przeliczenie<Klucz, Stan, Dok>) {
    this.#p = przeliczenie;
    this.#teraz = przeliczenie.policz(przeliczenie.teraz);
  }

  wartosc(klucz: Klucz): number { return this.#teraz[klucz]; }

  liczba(klucz: Klucz, wartosc = this.#teraz[klucz]): Liczba {
    const [nazwa, jednostka] = this.#p.opisy[klucz];

    return Liczba.zRachunku(nazwa, wartosc, jednostka, () => (this.#zrodla ??= this.#znajdz()).get(klucz) ?? []);
  }

  #znajdz(): ReadonlyMap<Klucz, readonly ZrodloLiczby[]> {
    const { klucze, dokument, kandydaci, zDokumentu, wejscia } = this.#p;
    const wDokumencie = coZmienia(dokument, kandydaci, (inny) => this.#wartosci(zDokumentu(inny)));
    const zWejsc = wejscia.map(({ zrodlo, razy }) => ({ zrodlo, inne: poruszone('', 1).map((ile) => this.#wartosci(razy(ile))) }));
    const zmienione = (klucz: Klucz, nr: number): readonly ZrodloLiczby[] => zWejsc.flatMap(({ zrodlo, inne }) => (inne.some((po) => !taSama(this.#teraz[klucz], po[nr] ?? Number.NaN)) ? [zrodlo] : []));

    return new Map(klucze.map((klucz, nr) => {
      const znalezione = [...zmienione(klucz, nr), ...(wDokumencie[nr] ?? []), ...(this.#p.zawsze?.[klucz] ?? [])];
      const stala = this.#p.gdyStala?.[klucz];

      return [klucz, znalezione.length === 0 && stala ? [stala] : znalezione];
    }));
  }

  #wartosci(stan: Stan): readonly number[] {
    const liczby = this.#p.policz(stan);

    return this.#p.klucze.map((klucz) => liczby[klucz]);
  }
}
