/** Web Worker ze sprawdzeniami elementów stropu. Jeden element trwa od kilku do kilkudziesięciu milisekund, a dobór całego stropu sekundy. */
import { dobierzStrop, policzSily, sprawdzElement, type Sily, type SkrotWyniku, type Teczka, type WynikElementu } from '@strzemie/strop';
import { czyPozar, type Sprawdzenie } from '@strzemie/silnik';
import { config } from 'zod';
import { odpowiadaj } from '../stan/pracownik.ts';
import type { Ocena, UmowaStropu } from './sprawdzanie.ts';

config({ jitless: true });

interface PoliczonaTeczka {
  readonly nr: number;
  readonly teczka: Teczka;
  readonly sily: Sily;
}

let ostatnia: PoliczonaTeczka | null = null;

function zSilami(nr: number, teczka: Teczka): PoliczonaTeczka {
  if (ostatnia?.nr !== nr) ostatnia = { nr, teczka, sily: policzSily(teczka) };

  return ostatnia;
}

function sprawdzenia(w: WynikElementu): readonly Sprawdzenie[] {
  if (w.rodzaj === 'plyta' || w.rodzaj === 'belka') {
    const { wynik } = w.wersje[w.miarodajny]!;
    return wynik.ok ? wynik.analiza.sprawdzenia : [];
  }
  const { wynik } = w.wersje[w.miarodajny]!;
  return wynik?.ok ? wynik.wynik.sprawdzenia : [];
}

function ocen({ teczka, sily }: PoliczonaTeczka, id: string): Ocena | null {
  const w = sprawdzElement(teczka, sily, id);
  if (!w) return null;
  const wersje = w.wersje.map(({ nry, wytezenie, decyduje, blad }) => ({ nry, wytezenie, decyduje, ...(blad && { blad }) }));
  const skrot: SkrotWyniku = { rodzaj: w.rodzaj, wejscie: w.wejscie, miarodajny: w.miarodajny, wersje };
  const wszystkie = sprawdzenia(w);
  return { skrot, sprawdzenia: wszystkie.filter((s) => s.status === 'przekroczone'), pytania: wszystkie.filter((s) => czyPozar(s.id) && s.przyjete !== undefined) };
}

odpowiadaj<UmowaStropu>((pytanie) => (pytanie.rodzaj === 'dobor'
  ? { rodzaj: 'dobor', teczka: dobierzStrop(pytanie.teczka, pytanie.co) }
  : { rodzaj: 'element', ocena: ocen(zSilami(pytanie.nrTeczki, pytanie.teczka), pytanie.id) }));
