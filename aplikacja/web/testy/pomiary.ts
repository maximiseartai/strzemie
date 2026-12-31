import { analizuj, projektStartowy } from '@strzemie/silnik';
import { zbudujGotowy, type Uklad } from '@strzemie/uklady';

import type { Pomiar, PracaDoZmierzenia } from '../../../pakiety/silnik/testy/szybkosc.ts';
import { RuchKamery } from '../src/kamera/prawo.ts';
import { kameraKadru } from '../src/kamera/rownolegla.ts';
import { utworzPola } from '../src/scena/pola.ts';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { ogladanyUklad, rozmiesc } from '../src/uklad/rozmieszczenie.ts';
import { obwiedniaPretow, wykresPretow } from '../src/uklad/wykres.ts';
import { jestObliczona, naRysunku, widziany, wynikRamy } from '../src/uklad/wynik.ts';

const RZEDNA_PX = 68;

const KLATKA_S = 1 / 60;

const KATOW = 40;

const KROK_OBROTU_RAD = 0.02;

function ruchKamery(uklad: Uklad, pretow: number, pokaz: 'razem' | 'obwiednia'): PracaDoZmierzenia {
  if (uklad.prety.length !== pretow) {
    throw new Error(`Układ ma ${uklad.prety.length} prętów, a miał mieć ${pretow}.`);
  }

  const obwiednia = pokaz === 'obwiednia' ? obwiednie(uklad, 'sgn') : null;

  const wynik = widziany(uklad, wynikRamy(uklad), pokaz, obwiednia);

  if (!jestObliczona(wynik)) {
    throw new Error('Rama ma się policzyć.');
  }

  const rysunek = naRysunku(uklad, pokaz);

  const kamera = new RuchKamery(ogladanyUklad(rysunek, { waski: false, nalozone: RZEDNA_PX + 24, zWymiarami: false }), { szer: 1440, wys: 852, lewo: 320, prawo: 0, dol: 0 });

  return {
    praca: (nr) => {
      kamera.pokaz({ obrot: 0.2 + KROK_OBROTU_RAD * (nr % KATOW), wzniesienie: 0.38 }, true);
      kamera.krok(KLATKA_S);

      const k = kameraKadru(kamera.katy, kamera.kadr());

      const { podpisy } = rozmiesc(rysunek, k, false);

      const wykresy = obwiednia ? obwiedniaPretow(rysunek, wynik, obwiednia, k, 'M', RZEDNA_PX) : wykresPretow(rysunek, wynik, k, 'M', RZEDNA_PX, 'wszystkie');

      if (wykresy.length !== pretow || !wykresy.some((w) => w.podpisy.length > 0)) {
        throw new Error('Każdy pręt ma mieć wykres, a rysunek liczby.');
      }

      return [podpisy, wykresy];
    },
  };
}

const SUWAK_NA_RAZ = 20;

function polaPoZmianieObciazenia(): PracaDoZmierzenia {
  const wynik = analizuj(projektStartowy());

  if (!wynik.ok) {
    throw new Error('Belka startowa ma się policzyć.');
  }

  const { model, analiza: { stany } } = wynik;

  return { praca: () => Array.from({ length: SUWAK_NA_RAZ }, () => utworzPola(model, stany.teraz, null)) };
}

export const POMIARY: readonly Pomiar[] = [
  {
    nazwa: 'ruch kamery nad ramą 204 pręty z wykresem momentów',
    granicaMs: 8,
    przygotuj: () => ruchKamery(zbudujGotowy('ramaWielopietrowa', { przesla: 8, pietra: 12 }), 204, 'razem'),
  },
  {
    nazwa: 'ruch kamery nad ramą 204 pręty z obwiednią momentów',
    granicaMs: 8,
    przygotuj: () => ruchKamery(zbudujGotowy('ramaWielopietrowa', { przesla: 8, pietra: 12 }), 204, 'obwiednia'),
  },
  {
    nazwa: 'ruch kamery nad szkieletem 408 prętów z obwiednią momentów',
    granicaMs: 16,
    przygotuj: () => ruchKamery(zbudujGotowy('ramaWielopietrowa', { przesla: 4, pietra: 8, ramy: 4 }), 408, 'obwiednia'),
  },
  {
    nazwa: 'pola belki startowej na bryle, 20 położeń suwaka',
    granicaMs: 8,
    przygotuj: polaPoZmianieObciazenia,
  },
];
