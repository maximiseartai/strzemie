import { noweZadanie, zacznijZmieniac, zmienne, zmienParametr } from '@strzemie/edycja/zadanie';
import { projektStartowy } from '@strzemie/silnik';
import type { Zadanie } from '@strzemie/zadania';
import { vi } from 'vitest';
import { z } from 'zod';
import { chwila, NA_CISZE_MS, noweOkno, pustaStrona, TYTUL, type Okno } from './okno-zadania.ts';
import { PamiecPrzegladarki } from './pamiec-przegladarki.ts';

const zNrOkna = z.literal([1, 2]);

export const zKrokUkladow = z.discriminatedUnion('krok', [
  z.object({ krok: z.literal(['RozdajeUklad', 'ZapisujeUklad', 'ZamykaUklad', 'OtwieraUklad', 'ZostawiaMoja', 'BierzeDruga', 'ZostawiaObie']), okno: zNrOkna }),
  z.object({ krok: z.literal('ZmieniaUklad'), okno: zNrOkna, dopisana: z.number() }),
]);

type KrokUkladow = z.infer<typeof zKrokUkladow>;

const zZmiany = z.array(z.number());

const zWersja = z.object({ tresc: zZmiany, rozdane: z.array(zZmiany) });

export const zWidacUklady = z.object({ uklady: z.array(zWersja.extend({ pyta: zZmiany.nullable() }).nullable()), wersje: z.array(zWersja), kopie: zZmiany });

type WidacUklady = z.infer<typeof zWidacUklady>;

const BEZ_ZMIAN_DO = 7;

const ILE_ZMIAN = 3;

function bezZmian(): Zadanie {
  const puste = noweZadanie({ ...projektStartowy(), nazwa: TYTUL }, 7);
  const dlugosc = zmienne(puste).pola.find((p) => p.nazwa === 'Rozpiętość AB');

  if (!dlugosc) throw new Error('Belka startowa nie ma już przęsła AB.');

  return zmienParametr('L', { do: BEZ_ZMIAN_DO })(zacznijZmieniac(puste, dlugosc));
}

const waga = (zmiana: number): number => 2 ** (zmiana - 1);

const BAZA = bezZmian();

const zeZmianami = (zmiany: readonly number[]): Zadanie => zmienParametr('L', { do: BEZ_ZMIAN_DO + zmiany.reduce((suma, zmiana) => suma + waga(zmiana), 0) })(BAZA);

const zZadanieZeZmianami = z.object({ parametry: z.object({ L: z.object({ do: z.number() }) }) }).transform(({ parametry }): number[] => {
  const maska = parametry.L.do - BEZ_ZMIAN_DO;

  return Array.from({ length: ILE_ZMIAN }, (_, nr) => nr + 1).filter((zmiana) => Math.floor(maska / waga(zmiana)) % 2 === 1);
});

const poKolei = <T>(wartosci: readonly T[]): T[] => wartosci.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

const zWersjaZadania = z.object({ zadanie: zZadanieZeZmianami, rozdane: z.array(zZadanieZeZmianami) }).transform(({ zadanie, rozdane }) => ({ tresc: zadanie, rozdane: poKolei(rozdane) }));

const zWpis = z.object({ klucz: z.string(), pochodzenie: z.object({ odmiana: z.string(), przodkowie: z.array(z.string()) }) });

const pamiec = new PamiecPrzegladarki();

const zPoprzednichDrog: Okno[] = [];

export class DwaUklady {
  private readonly okna: (Okno | null)[] = [];
  private readonly wszystkie: Okno[] = [];
  private klucz = '';

  static async zacznij(): Promise<DwaUklady> {
    const uklady = new DwaUklady();
    vi.stubGlobal('indexedDB', pamiec.indexedDB);
    vi.stubGlobal('IDBKeyRange', pamiec.IDBKeyRange);
    pamiec.wyczysc();
    pustaStrona();
    const pierwsze = await uklady.oknoBezZadania();
    await pierwsze.otworzWczytane(zeZmianami([]));
    vi.advanceTimersByTime(NA_CISZE_MS);
    await chwila();
    uklady.klucz = pierwsze.useZadania.getState().ukladane?.klucz ?? '';
    uklady.okna.push(pierwsze, await uklady.otworz());

    return uklady;
  }

  async zakoncz(): Promise<void> {
    this.wszystkie.forEach((okno) => { okno.pokazStart(); });
    await chwila();
    zPoprzednichDrog.push(...this.wszystkie);
  }

  private async oknoBezZadania(): Promise<Okno> {
    const okno = zPoprzednichDrog.pop() ?? (await noweOkno());
    this.wszystkie.push(okno);

    return okno;
  }

  private async otworz(): Promise<Okno> {
    const okno = await this.oknoBezZadania();
    await okno.wejdz();
    await okno.otworzZapisane({ klucz: this.klucz });

    return okno;
  }

  private okno(nr: number): Okno {
    const okno = this.okna[nr - 1];

    if (!okno) throw new Error(`Okno ${nr} jest zamknięte.`);

    return okno;
  }

  private naEkranie(okno: Okno) {
    const { ukladane, zInnegoOkna } = okno.useZadania.getState();

    return ukladane?.klucz === this.klucz ? { ukladane, zInnegoOkna } : null;
  }

  async zrob(k: KrokUkladow): Promise<void> {
    vi.advanceTimersByTime(1);

    switch (k.krok) {
      case 'ZmieniaUklad': return this.okno(k.okno).zmienZadanie((dotad) => zeZmianami([...zZadanieZeZmianami.parse(dotad), k.dopisana]));
      case 'RozdajeUklad': return this.okno(k.okno).rozdano();
      case 'ZapisujeUklad': return this.okno(k.okno).zniknij();
      case 'ZamykaUklad':
        await this.okno(k.okno).zniknij();
        this.okna[k.okno - 1] = null;

        return;
      case 'OtwieraUklad':
        this.okna[k.okno - 1] = await this.otworz();

        return chwila();
      case 'ZostawiaMoja': return this.wybierz(k.okno, 'moja');
      case 'BierzeDruga': return this.wybierz(k.okno, 'z innego okna');
      case 'ZostawiaObie': return this.wybierz(k.okno, 'obie');
      default: return k satisfies never;
    }
  }

  private async wybierz(nr: number, wybor: Parameters<Okno['wybierzWersje']>[0]): Promise<void> {
    await this.okno(nr).wybierzWersje(wybor);
    await chwila();
  }

  widac(): WidacUklady {
    const wpisy = pamiec.wSzufladzie('zadania').map((surowy) => ({ ...zWpis.parse(surowy), ...zWersjaZadania.parse(surowy) }));
    const zastapione = new Set(wpisy.flatMap((w) => w.pochodzenie.przodkowie));
    const niezastapione = wpisy.filter((w) => !zastapione.has(w.pochodzenie.odmiana));

    return {
      uklady: this.okna.map((okno) => {
        const ekran = okno && this.naEkranie(okno);

        return ekran ? { ...zWersjaZadania.parse(ekran.ukladane), pyta: ekran.zInnegoOkna && zZadanieZeZmianami.parse(ekran.zInnegoOkna.zadanie) } : null;
      }),
      wersje: poKolei(niezastapione.flatMap(({ klucz, tresc, rozdane }) => (klucz === this.klucz ? [{ tresc, rozdane }] : []))),
      kopie: [...new Set(niezastapione.flatMap(({ klucz, tresc }) => (klucz === this.klucz ? [] : tresc)))].toSorted((a, b) => a - b),
    };
  }
}
