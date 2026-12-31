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

const KASOWAC_WOLNO_ZAWSZE = true;

export class PamiecPrzegladarki {
  pelna = false;
  nieczytelna = false;
  nieczytelnaSzuflada: string | null = null;
  static zapisyZnikajacegoOknaNieDochodza = false;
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

  readonly IDBKeyRange = { bound: (od: Klucz): Klucz => od };

  wSzufladzie(szuflada: string): Json[] {
    return this.wpisyOd([szuflada, '']).map(({ rekord }) => structuredClone(rekord));
  }

  wpisyZSzuflady(szuflada: string): Map<string, Json> {
    return new Map(this.wpisyOd([szuflada, '']).map(({ klucz, rekord }) => [klucz[1], structuredClone(rekord)]));
  }

  wloz(klucz: Klucz, rekord: Json): void {
    this.wpisy.set(jakoTekst(klucz), { klucz, rekord: structuredClone(rekord) });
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

  private wpisyOd([szuflada, poczatek]: Klucz): Wpis[] {
    return [...this.wpisy.values()].filter(({ klucz }) => klucz[0] === szuflada && klucz[1].startsWith(poczatek));
  }

  private transakcja(): Transakcja {
    const transakcja: Transakcja = { oncomplete: null, onabort: null, error: null };

    const oddaj = (prosba: Prosba): void => {
      prosba.onsuccess?.();
      queueMicrotask(() => transakcja.oncomplete?.());
    };

    const przerwij = (name: string): void => {
      transakcja.error = Object.assign(new Error('Przeglądarka przerwała transakcję.'), { name });
      transakcja.onabort?.();
    };

    const odczyt = ([szuflada]: Klucz, rekord: Json | undefined): Prosba => {
      const prosba: Prosba = { result: structuredClone(rekord), onsuccess: null };
      const zakoncz = this.nieczytelna || this.nieczytelnaSzuflada === szuflada ? () => przerwij('UnknownError') : () => oddaj(prosba);

      if (this.trzymajOdczyty) this.wstrzymane.push(zakoncz);
      else queueMicrotask(zakoncz);

      return prosba;
    };

    const zapis = (zmien: Zdarzenie, maMiejsce = !this.pelna): Prosba => {
      const prosba: Prosba = { result: undefined, onsuccess: null };

      if (PamiecPrzegladarki.zapisyZnikajacegoOknaNieDochodza) return prosba;

      if (!maMiejsce) {
        queueMicrotask(() => przerwij('QuotaExceededError'));
      } else {
        zmien();
        queueMicrotask(() => oddaj(prosba));
      }

      return prosba;
    };

    return Object.assign(transakcja, {
      objectStore: () => ({
        transaction: { commit: () => undefined },
        get: (klucz: Klucz) => odczyt(klucz, this.wpisy.get(jakoTekst(klucz))?.rekord),
        getAll: (od: Klucz) => odczyt(od, this.wpisyOd(od).map(({ rekord }) => rekord)),
        getAllKeys: (od: Klucz) => odczyt(od, this.wpisyOd(od).map(({ klucz }) => [...klucz])),
        put: (rekord: Json, klucz: Klucz) => zapis(() => void this.wpisy.set(jakoTekst(klucz), { klucz, rekord: structuredClone(rekord) })),
        delete: (klucz: Klucz) => zapis(() => void this.wpisy.delete(jakoTekst(klucz)), KASOWAC_WOLNO_ZAWSZE),
      }),
    });
  }
}
