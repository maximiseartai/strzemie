import { writeFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { ELEMENTY } from '../src/elementy.ts';
import { sprawdzarka, zlozDane, type Wariant, type Wyniki, type Zadanie } from '../src/index.ts';

import { temat, trzyCyfry, warianty, type Temat } from './pomoc.ts';

const BELEK = 60;

const BELEK_W_TESCIE = 20;

const NAJMNIEJ_NAZWANYCH = 0.95;

const KATALOG_LICZB_DO_DOKUMENTACJI = process.env['SKUTECZNOSC'];

interface Skutecznosc {
  readonly nazwa: string;
  widoczny: number;
  nazwany: number;
}

function kartkaZBledem(zadanie: Zadanie, wariant: Wariant, zmiana: Zadanie['typoweBledy'][number]['zmiana']): Wyniki | null {
  const dane = zlozDane(zadanie, wariant.parametry, zmiana);

  const zle = dane && ELEMENTY.belka.policzZBledem(dane)?.wyniki;

  return zle ? Object.fromEntries(zadanie.pytania.flatMap(({ wielkosc }) => (zle[wielkosc] === undefined ? [] : [[wielkosc, trzyCyfry(zle[wielkosc])]]))) : null;
}

function dopiszSkutecznosc(wynik: readonly Skutecznosc[], zadanie: Zadanie, wariant: Wariant): void {
  const ocen = sprawdzarka(zadanie, wariant);

  for (const [i, { nazwa, zmiana }] of zadanie.typoweBledy.entries()) {
    const kartka = kartkaZBledem(zadanie, wariant, zmiana);

    const pierwszaZla = kartka && Object.values(ocen(kartka)).find((ocena) => ocena.rodzaj !== 'dobrze');

    if (pierwszaZla) {
      wynik[i]!.widoczny++;
      wynik[i]!.nazwany += Number(pierwszaZla.rodzaj === 'blad' && pierwszaZla.nazwa === nazwa);
    }
  }
}

const suma = (wynik: readonly Skutecznosc[], ktore: 'widoczny' | 'nazwany'): number => wynik.reduce((razem, blad) => razem + blad[ktore], 0);

export function sprawdzTypoweBledy(nazwa: Temat): void {
  describe(`typowe błędy na ${BELEK} belkach, ${nazwa}`, () => {
    const zadanie = temat(nazwa);

    const wynik = zadanie.typoweBledy.map((blad): Skutecznosc => ({ nazwa: blad.nazwa, widoczny: 0, nazwany: 0 }));

    let policzone: readonly Wariant[] | undefined;

    const belki = (): readonly Wariant[] => (policzone ??= warianty(zadanie, BELEK));

    it.each([0, 20, 40])('kartki do 20 belek od numeru %i', (od) => {
      for (const wariant of belki().slice(od, od + BELEK_W_TESCIE)) {
        dopiszSkutecznosc(wynik, zadanie, wariant);
      }

      expect(wynik.some(({ widoczny }) => widoczny > 0)).toBe(true);
    });

    it('co najmniej 95% widocznych błędów dostaje swoją nazwę', () => {
      if (KATALOG_LICZB_DO_DOKUMENTACJI) {
        writeFileSync(`${KATALOG_LICZB_DO_DOKUMENTACJI}/${nazwa}.json`, JSON.stringify(wynik, null, 1));
      }

      expect(suma(wynik, 'nazwany') / suma(wynik, 'widoczny')).toBeGreaterThanOrEqual(NAJMNIEJ_NAZWANYCH);
    });
  });
}
