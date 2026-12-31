import { describe, expect, it } from 'vitest';
import { RODZAJE_NOWEGO, type RodzajNowego } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const WYBOR = /(?:^|, )(?<klucz>\w+) \([^:()]+: (?<wartosci>[\w|]+)\)/gu;

interface Wybor {
  readonly rodzaj: RodzajNowego;
  readonly klucz: string;
  readonly wartosc: string;
}

async function wyboryZOpisu(): Promise<Wybor[]> {
  const { pola } = await rozmowa().wolaj('opis', { czego: 'nowy' });

  return pola.flatMap((wiersz) => {
    const [poczatek = '', wymiary = ''] = wiersz.split(/: (.*)/su);
    const rodzaj = RODZAJE_NOWEGO.find((r) => r === poczatek);

    return rodzaj === undefined ? [] : [...wymiary.matchAll(WYBOR)].flatMap(({ groups }) => (groups?.['wartosci'] ?? '').split('|').map((wartosc) => ({ rodzaj, klucz: groups?.['klucz'] ?? '', wartosc })));
  });
}

const nowy = ({ rodzaj, klucz, wartosc }: Wybor) => ({ zrob: { co: 'nowy', rodzaj, wymiary: { [klucz]: wartosc } } });

describe('nowy dokument z wartością, którą podaje opis', () => {
  it('każda nazwa z opisu działa i daje inny dokument', async () => {
    const wybory = await wyboryZOpisu();

    expect(wybory.map((w) => `${w.rodzaj} ${w.klucz} ${w.wartosc}`)).toEqual(expect.arrayContaining(['rama podstawa przegubowa', 'kratownica rodzaj pratt', 'ruszt skrzyzowania oparte']));

    const powstaly = await Promise.all(wybory.map(async (w) => {
      const k = rozmowa();
      await k.wolaj('dokument', { wersja: await k.wersja(), ...nowy(w) });

      return JSON.stringify(k.okno.tresc());
    }));

    expect(new Set(powstaly).size).toBe(wybory.length);
  });

  it('rama z wymiarami od agenta ma je w dokumencie, więc ekran pokaże ich pola', async () => {
    const k = rozmowa();
    await k.wolaj('dokument', { wersja: await k.wersja(), zrob: { co: 'nowy', rodzaj: 'rama', wymiary: { rozpietosc: 10 } } });

    expect(k.okno.tresc()).toMatchObject({ zaczatek: { id: 'rama', wartosci: { rozpietosc: 10, wysokosc: 4 } } });
  });

  it('zła nazwa kończy się listą dobrych, a nie cichym wyborem', async () => {
    const k = rozmowa();
    expect(await k.blad('dokument', { wersja: await k.wersja(), ...nowy({ rodzaj: 'kratownica', klucz: 'rodzaj', wartosc: '1' }) })).toMatch(/„rodzaj” musi być jednym z: .*pratt/);
  });
});
