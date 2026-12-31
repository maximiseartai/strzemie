import type { Json, PolaJson } from '@strzemie/edycja/json';
import { describe, expect, it } from 'vitest';
import { NARZEDZIA } from '../src/index.ts';
import { nowyDokument } from '../src/nowy.ts';
import { PO_ANGIELSKU, rozmowa } from './pomoc.ts';
import type { Nazwa } from './wyniki.ts';

const ZLE_WARTOSCI: readonly Json[] = [null, 0, -1, 1.5, '', 'x', true, [], {}, [1], [{}], { co: 'x' }, { o: 'x' }, { co: 'dodaj' }, { a: { b: 1 } }, 'x'.repeat(300)];

const pola = (nazwa: string): string[] => Object.keys(NARZEDZIA.find((n) => n.nazwa === nazwa)!.wejscie.shape);

const dobre = {
  zmien: { wersja: 'okno.1', dzialania: [{ co: 'cofnij' }] }, policz: { pytanie: { o: 'sily' } }, dobierz: { czego: 'zbrojenie' }, oddaj: { format: 'json' }, opis: { czego: 'belka' }, dokument: { wersja: 'okno.1', zrob: { co: 'nowy', rodzaj: 'belka' } }, ekran: { wersja: 'okno.1' }, zadanie: { wersja: 'okno.1' }, stan: {},
} satisfies Record<Nazwa, PolaJson>;

const powiedzialo = async (nazwa: Nazwa, argumenty: PolaJson): Promise<string | null> => {
  const n = NARZEDZIA.find((q) => q.nazwa === nazwa)!;
  const w = n.wejscie.safeParse(argumenty);

  return w.success ? null : rozmowa(nowyDokument('belka', {}, undefined)).blad(nazwa, argumenty);
};

describe.each(NARZEDZIA.map((n) => n.nazwa as Nazwa))('%s', (nazwa) => {
  it('na każdą złą wartość w każdym polu odpowiada po polsku i mówi, które to pole', async () => {
    for (const pole of pola(nazwa)) {
      for (const wartosc of ZLE_WARTOSCI) {
        const zdanie = await powiedzialo(nazwa, { ...dobre[nazwa], [pole]: wartosc });

        if (zdanie === null) continue;
        expect(zdanie, `${pole} = ${JSON.stringify(wartosc).slice(0, 60)}`).not.toMatch(PO_ANGIELSKU);
        expect(zdanie, `${pole} = ${JSON.stringify(wartosc).slice(0, 60)}`).toContain(pole);
      }
    }
  });
});

const zmien = async (rodzaj: 'rama' | 'belka', dzialanie: PolaJson): Promise<string> => {
  const k = rozmowa(nowyDokument(rodzaj, {}, undefined));

  return k.blad('zmien', { wersja: await k.wersja(), dzialania: [dzialanie] });
};

describe('błąd mówi, co poprawić', () => {
  it('nieznane działanie: podaje znane', async () => {
    expect(await zmien('belka', { co: 'skasuj' })).toBe('„dzialania.0.co: ma tu być jedno z: ustaw, dodaj, usun, popraw, przyjmij, cofnij, ponow”');
  });
  it('obciążenie bez wartości: wymienia wartości, z których jedna jest potrzebna', async () => {
    expect(await zmien('rama', { co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'CD' } })).toMatch(/q: brakuje tego pola, ma tu być liczba albo P: brakuje tego pola, ma tu być liczba albo M: brakuje/);
  });
  it('literówka w nazwie pola: nazywa je', async () => {
    expect(await zmien('rama', { co: 'dodaj', rodzaj: 'podpora', dane: { wezel: 'A', rodzja: 'utwierdzenie' } })).toContain('nie ma tu pól: rodzja');
  });
});
