import type { Json } from '@strzemie/edycja/json';

type Zdarzenie = () => void;

type Klucz = readonly [szuflada: string, klucz: string];

interface Wpis {
  readonly klucz: Klucz;
  readonly rekord: Json;
}

interface Prosba {
  result: Json | undefined;
  onsuccess: Zdarzenie | null;
}

interface Otwieranie {
  readonly result: { readonly transaction: () => Transakcja };
  onsuccess: Zdarzenie | null;
}

interface Transakcja {
  oncomplete: Zdarzenie | null;
  onabort: Zdarzenie | null;
  error: Error | null;
}

const jakoTekst = ([szuflada, klucz]: Klucz): string => `${szuflada}\n${klucz}`;

export class PamiecPrzegladarki {
  pelna = false;
  nieczytelna = false;
  private readonly wpisy = new Map<string, Wpis>();
  private trzymajOdczyty = false;
  private wstrzymane: Zdarzenie[] = [];

  readonly indexedDB = {
    open: (): Otwieranie => {
      const otwieranie: Otwieranie = { result: { transaction: () => this.transakcja() }, onsuccess: null };
      queueMicrotask(() => otwieranie.onsuccess?.());

      return otwieranie;
    },
  };

  readonly IDBKeyRange = { bound: ([szuflada]: readonly [string]): string => szuflada };

  wSzufladzie(szuflada: string): Json[] {
    return this.wpisySzuflady(szuflada).map(({ rekord }) => structuredClone(rekord));
  }

  wyczysc(): void {
    this.wpisy.clear();
  }

  async zatrzymajOdczyt(odczytaj: Zdarzenie, chwila: () => Promise<void>): Promise<Zdarzenie> {
    this.trzymajOdczyty = true;
    odczytaj();
    await chwila();
    this.trzymajOdczyty = false;
    const zatrzymane = this.wstrzymane;
    this.wstrzymane = [];

    return () => { for (const oddaj of zatrzymane) oddaj(); };
  }

  private wpisySzuflady(szuflada: string): Wpis[] {
    return [...this.wpisy.values()].filter(({ klucz }) => klucz[0] === szuflada);
  }

  private transakcja(): Transakcja {
    const transakcja: Transakcja = { oncomplete: null, onabort: null, error: null };

    const oddaj = (prosba: Prosba): void => {
      prosba.onsuccess?.();
      queueMicrotask(() => transakcja.oncomplete?.());
    };

    const odczyt = (rekord: Json | undefined): Prosba => {
      const prosba: Prosba = { result: this.nieczytelna ? undefined : structuredClone(rekord), onsuccess: null };

      if (this.trzymajOdczyty) this.wstrzymane.push(() => oddaj(prosba));
      else queueMicrotask(() => oddaj(prosba));

      return prosba;
    };

    const zapis = (zmien: Zdarzenie): Prosba => {
      const prosba: Prosba = { result: undefined, onsuccess: null };

      if (this.pelna) {
        transakcja.error = Object.assign(new Error('Brak miejsca.'), { name: 'QuotaExceededError' });
        queueMicrotask(() => transakcja.onabort?.());
      } else {
        zmien();
        queueMicrotask(() => oddaj(prosba));
      }

      return prosba;
    };

    return Object.assign(transakcja, {
      objectStore: () => ({
        transaction: { commit: () => undefined },
        get: (klucz: Klucz) => odczyt(this.wpisy.get(jakoTekst(klucz))?.rekord),
        getAll: (szuflada: string) => odczyt(this.wSzufladzie(szuflada)),
        getAllKeys: (szuflada: string) => odczyt(this.wpisySzuflady(szuflada).map(({ klucz }) => [...klucz])),
        put: (rekord: Json, klucz: Klucz) => zapis(() => void this.wpisy.set(jakoTekst(klucz), { klucz, rekord: structuredClone(rekord) })),
        delete: (klucz: Klucz) => zapis(() => void this.wpisy.delete(jakoTekst(klucz))),
      }),
    });
  }
}
