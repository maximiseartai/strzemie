import { policzObwiednie } from '@strzemie/edycja/obwiednia';
import { licz, podpowiedz } from '@strzemie/edycja/powierzchnia-wynik';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { dobierzStrop, dwaWarianty, policzSily, sprawdzElement, teczkaZRzutu, zalozeniaDomyslne } from '@strzemie/strop';
import { zbudujGotowy } from '@strzemie/uklady';
import { expect, it } from 'vitest';

import { limitCzasu } from '../../../pakiety/silnik/testy/szybkosc.ts';
import { NAJDLUZSZA_CISZA_MS } from '../src/stan/wykonawcy.ts';

const RAZY_WOLNIEJSZY_LAPTOP = 8;

const WYSTARCZY_PATRZEC_MS = 2500;

class Wystarczy extends Error {}

function procesorMs(): number {
  const { user, system } = process.threadCpuUsage();

  return (user + system) / 1000;
}

function najdluzszaCiszaMs(rachunek: (poKroku: () => void) => void): number {
  const razyWolniej = limitCzasu(1);
  const start = procesorMs();
  let [ostatni, najdluzsza] = [start, 0];

  const poKroku = (): void => {
    const teraz = procesorMs();
    najdluzsza = Math.max(najdluzsza, teraz - ostatni);
    ostatni = teraz;

    if (teraz - start > WYSTARCZY_PATRZEC_MS * razyWolniej) throw new Wystarczy();
  };

  try {
    rachunek(poKroku);
    poKroku();
  } catch (blad) {
    if (!(blad instanceof Wystarczy)) throw blad;
  }

  return najdluzsza / razyWolniej;
}

const najwiekszaRama = zbudujGotowy('ramaWielopietrowa', { przesla: 99, pietra: 99, ramy: 99 });

const [strop] = dwaWarianty({ dlugosc: 60, szerokosc: 60, brzeg: 'slupy' }).map((rzut) => teczkaZRzutu(rzut, zalozeniaDomyslne()));

const plyta = plytaKwadratowa();

const przypadki = Array.from({ length: 20 }, (_, i) => `z${i + 1}`);

const duzaPlyta = {
  ...plyta, obrys: plyta.obrys.map((n) => ({ ...n, x: n.x * 5, y: n.y * 5 })),
  przypadki: przypadki.flatMap((id) => plyta.przypadki.map((p) => ({ ...p, id }))),
  obciazenia: przypadki.flatMap((przypadek) => plyta.obciazenia.map((o) => ({ ...o, id: `q-${przypadek}`, przypadek }))),
};

it.each<[string, (poKroku: () => void) => void]>([
  ['obwiednia największej ramy z suwaków', (poKroku) => void policzObwiednie(najwiekszaRama, 'sgn', poKroku)],
  ['dobór stropu 60 × 60 m', (poKroku) => void dobierzStrop(strop ?? expect.fail('nie ma stropu'), 'wymiaryIPrety', poKroku)],
  ['sprawdzenie każdego elementu stropu 60 × 60 m', (poKroku) => {
    const teczka = strop ?? expect.fail('nie ma stropu');
    const sily = policzSily(teczka);

    for (const { id } of teczka.elementy) {
      sprawdzElement(teczka, sily, id);
      poKroku();
    }
  }],
  ['kratownica w ścianie z oknem', () => void podpowiedz(scianaZOknem())],
  ['płyta 30 × 30 m z dwudziestoma przypadkami', () => void licz({ powierzchnia: duzaPlyta, wReku: false, gestosc: 1, kratownica: false, kombinacje: null })],
])('%s mieści się w granicy ciszy także na laptopie 8 razy wolniejszym', (_, rachunek) => {
  expect(RAZY_WOLNIEJSZY_LAPTOP * najdluzszaCiszaMs(rachunek)).toBeLessThan(NAJDLUZSZA_CISZA_MS);
});
