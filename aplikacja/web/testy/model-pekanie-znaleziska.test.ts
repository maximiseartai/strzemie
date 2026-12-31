import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { odczytajJson } from '@strzemie/silnik/granica';
import { expect, it } from 'vitest';
import { z } from 'zod';

import {
  ekran, filmDobiegaKonca, migawka, mija5Sekund, obliczeniaSieWykladaja, otworz, przychodzi, wskaz, wszystkoPrzychodzi, zacznijOdNowa, ZA_CIENKA, ZDANIE_O, zdanieOWytrzymalosci, zdaniePodFilmem, zgadnij, zmien,
} from './pekanie-program.ts';

const PO_NAPRAWIE = 'Znalezisko już się nie odtwarza. Dopisz naprawę do Naprawy w konfiguracjach modelu, usuń wpis z „znane” w opis.json, przelicz drogi i zamień ten test na obietnicę.';

const zOpis = z.object({ znane: z.record(z.string(), z.unknown()) });

interface Znalezisko {
  readonly obietnica: string;
  readonly droga: () => void;
  readonly dzisNaEkranie: () => void;
}

function lezyPeknieta(): void {
  zacznijOdNowa('slaba');
  wszystkoPrzychodzi();
}

const ZNALEZISKA: readonly Znalezisko[] = [
  {
    obietnica: 'NieZapewniaZaWczesnie',
    droga: () => {
      zacznijOdNowa('mocna');
      wszystkoPrzychodzi();
      zmien('slaba');
    },
    dzisNaEkranie: () => {
      expect(zdanieOWytrzymalosci(), PO_NAPRAWIE).toBe('Belka nie spełnia normy, choć by nie pękła');
      wszystkoPrzychodzi();
      expect(ekran()).toMatchObject({ belka: 'slaba', pytanie: true });
    },
  },
  {
    obietnica: 'NowaBelkaCala',
    droga: () => {
      lezyPeknieta();
      otworz('mocna');
    },
    dzisNaEkranie: () => expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'mocna', film: { belka: 'slaba', koniec: true }, zdanie: ZDANIE_O.slaba, liczy: { co: 'proba', belka: 'mocna' } }),
  },
  {
    obietnica: 'FilmTejBelki',
    droga: () => {
      lezyPeknieta();
      zmien('krucha');
      przychodzi('proba');
      mija5Sekund();
    },
    dzisNaEkranie: () => expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'krucha', film: { belka: 'slaba', koniec: true }, zdanie: ZA_CIENKA, liczy: null }),
  },
  {
    obietnica: 'WyborTejBelki',
    droga: () => {
      lezyPeknieta();
      zgadnij();
      wskaz();
      filmDobiegaKonca();
      otworz('krucha');
      wszystkoPrzychodzi();
    },
    dzisNaEkranie: () => {
      expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'krucha', film: { belka: 'krucha' }, wybor: 'slaba', liczy: null });
      expect(zdaniePodFilmem()).toMatch(/^Twój wybór: 2,00 m\. Pękła w /u);
    },
  },
  {
    obietnica: 'PytanieBezPodpowiedzi',
    droga: () => {
      lezyPeknieta();
      zmien('krucha');
      zgadnij();
      wszystkoPrzychodzi();
    },
    dzisNaEkranie: () => expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'krucha', pytanie: true, film: { belka: 'krucha', koniec: true }, liczy: null }),
  },
  {
    obietnica: 'PekajacaMaZdanie',
    droga: () => {
      zacznijOdNowa('mocna');
      wszystkoPrzychodzi();
      zmien('slaba');
      przychodzi('proba');
      obliczeniaSieWykladaja();
      wskaz();
    },
    dzisNaEkranie: () => expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'slaba', wynik: 'slaba', pytanie: false, film: null, zdanie: null, liczy: null }),
  },
  {
    obietnica: 'PytaTylkoOPekajaca',
    droga: () => {
      lezyPeknieta();
      zmien('mocna');
      zgadnij();
    },
    dzisNaEkranie: () => {
      expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'mocna', pytanie: true });
      wszystkoPrzychodzi();
      expect(ekran()).toMatchObject({ belka: 'mocna', pytanie: false, wynik: 'mocna', zdanie: null });
    },
  },
  {
    obietnica: 'PekaTylkoPekajaca',
    droga: () => {
      lezyPeknieta();
      const wrocDoPeknietej = migawka();
      otworz('mocna');
      przychodzi('proba');
      const wrocDoMocnej = migawka();
      wrocDoPeknietej();
      wrocDoMocnej();
      zgadnij();
      wskaz();
      wszystkoPrzychodzi();
    },
    dzisNaEkranie: () => expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'mocna', film: { belka: 'mocna' }, zdanie: ZDANIE_O.mocna, liczy: null }),
  },
  {
    obietnica: 'WynikTejBelki',
    droga: () => {
      lezyPeknieta();
      zmien('krucha');
      przychodzi('proba');
      zmien('slaba');
      zmien('krucha');
      zgadnij();
      wskaz();
      wszystkoPrzychodzi();
    },
    dzisNaEkranie: () => expect(ekran(), PO_NAPRAWIE).toMatchObject({ belka: 'krucha', wynik: 'slaba', liczy: null }),
  },
];

it.each(ZNALEZISKA)('znane naruszenie $obietnica odtwarza się w programie', ({ droga, dzisNaEkranie }) => {
  droga();
  dzisNaEkranie();
});

it('każde znane naruszenie z modelu ma tu swoją drogę', () => {
  const opis = odczytajJson(zOpis, readFileSync(join(import.meta.dirname, '../../../.agents/skills/verify-pekanie/model/opis.json'), 'utf8'));

  expect(opis.ok && Object.keys(opis.dane.znane).toSorted()).toEqual(ZNALEZISKA.map(({ obietnica }) => obietnica).toSorted());
});
