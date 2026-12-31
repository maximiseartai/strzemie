import type { PolaJson } from '@strzemie/edycja/json';
import { projektStartowy } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { KOMUNIKATY, niepewna, odmowa, oknoWPamieci, type Odpowiedz, type Okno, type Polecenie } from '../src/index.ts';
import { rozmowa } from './pomoc.ts';

const INNE_OKNO = oknoWPamieci(projektStartowy(), 'inne', false);

const PSUJE_ODCZYT = {
  'okno zniknęło, a inne jest otwarte': async () => odmowa(KOMUNIKATY.nieMaTegoOkna),
  'program się zamknął': async () => odmowa(KOMUNIKATY.programZamkniety),
  'nikt nie odpowiada': async () => niepewna(KOMUNIKATY.nieOdpowiada),
  'nie ma żadnego okna': async () => ({ stan: 'brakOkna', adres: 'http://localhost:4310' }),
  'odpowiada inne okno': async () => INNE_OKNO.wykonaj({ co: 'migawka' }, { kto: 'Test', przerwij: new AbortController().signal }),
  'połączenie się urywa': async () => { throw new TypeError('fetch failed'); },
} satisfies { readonly [co: string]: () => Promise<Odpowiedz> };

const ZMIENIAJA = {
  dokument: (wersja: string): PolaJson => ({ wersja, zrob: { co: 'nowy', rodzaj: 'belka', nazwa: 'Od agenta' } }),
  zmien: (wersja: string): PolaJson => ({ wersja, dzialania: [{ co: 'cofnij' }] }),
} as const;

const zmienia = ({ co }: Polecenie): boolean => co !== 'migawka' && co !== 'zapisane';

describe.each(Object.entries(PSUJE_ODCZYT))('po udanej zmianie %s', (_, psuje) => {
  it.each(['dokument', 'zmien'] as const)('%s mówi, że polecenie jest wykonane', async (nazwa) => {
    const prawdziwe = oknoWPamieci(undefined, 'okno', false);
    let poZmianie = false;

    const okno: Okno = { wykonaj: async (p, z) => {
      if (poZmianie) return psuje();
      const o = await prawdziwe.wykonaj(p, z);
      poZmianie = zmienia(p) && o.stan === 'zrobiono';

      return o;
    } };

    const k = rozmowa(undefined, { ...prawdziwe, wykonaj: okno.wykonaj });
    prawdziwe.zmienJakCzlowiek({ ...projektStartowy(), nazwa: 'Zmieniona' });
    const wersja = await k.wersja();
    expect(await k.blad(nazwa, ZMIENIAJA[nazwa](wersja))).toMatch(/^To polecenie jest wykonane.*nie powtarzaj.*Wywołaj stan i sprawdź/);
    expect(prawdziwe.tresc().nazwa).not.toBe('Zmieniona');
  });
});

it('gdy okno rzuci błąd w trakcie zmiany, narzędzie mówi, że nie wiadomo', async () => {
  const prawdziwe = oknoWPamieci(undefined, 'okno', false);
  const k = rozmowa(undefined, { ...prawdziwe, wykonaj: async (p, z) => (zmienia(p) ? Promise.reject(new TypeError('fetch failed')) : prawdziwe.wykonaj(p, z)) });
  expect(await k.blad('dokument', ZMIENIAJA.dokument(await k.wersja()))).toMatch(/Nie wiadomo, czy zmiana doszła.*Wywołaj stan i sprawdź/);
});

it('praca bez okna pamięta, z czego powstała, także po cofnięciu', async () => {
  const okno = oknoWPamieci();
  const zlecajacy = { kto: 'Test', przerwij: new AbortController().signal };

  const wersja = async (): Promise<string> => {
    const m = await okno.wykonaj({ co: 'migawka' }, zlecajacy);

    return m.stan === 'migawka' ? m.wersja : '';
  };

  const ostatnia = () => okno.prace().at(-1)?.praca;
  await okno.wykonaj({ co: 'otworz', wersja: await wersja(), tresc: projektStartowy(), opis: 'nowa' }, zlecajacy);
  const pierwsza = ostatnia();
  await okno.wykonaj({ co: 'zapisz', wersja: await wersja(), tresc: { ...projektStartowy(), nazwa: 'Poprawiona' }, opis: 'poprawka' }, zlecajacy);
  const druga = ostatnia();
  await okno.wykonaj({ co: 'cofnij', wersja: await wersja() }, zlecajacy);
  const trzecia = ostatnia();
  expect([druga?.id, trzecia?.id]).toEqual([pierwsza?.id, pierwsza?.id]);
  expect(new Set([pierwsza?.odmiana, druga?.odmiana, trzecia?.odmiana]).size).toBe(3);
  expect(trzecia?.przodkowie.slice(-2)).toEqual([pierwsza?.odmiana, druga?.odmiana]);
});
