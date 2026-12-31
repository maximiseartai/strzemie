import { expect, it } from 'vitest';

import { PARAMETRY_LICZONE, type KlasaBetonu, type LiczoneW, type ParametrLiczony } from '@strzemie/silnik';

import { porownajPomiary, zDwochKlas, type Pomiar } from '../../silnik/testy/parametry-krajowe-pomoc.ts';
import { policz, policzKratownice, wytrzymalosci, zasadyZbrojeniaTarczy, zbrojeniePlyty, type Kratownica, type RodzajWezla, type Tarcza } from '../src/index.ts';
import { zbrojenieMinimalnePlyty, zbrojenieTarczyWStanach } from '../src/zbrojenie.ts';

import { belkaSciana, plyta, prostokat } from './pomoc.ts';

const zBetonem = (beton: KlasaBetonu): Tarcza => belkaSciana({ materialy: { beton, stal: 'B500SP', ciezar: 25 } });

const PRZESLO: Kratownica = {
  wezly: [{ id: 'nad', x: 2.7, y: 2.8, na: ['nad', 'pod'] }, { id: 'lewa', x: 0.2, y: 0.18, na: ['L'] }, { id: 'prawa', x: 5.2, y: 0.18, na: ['R'] }],
  prety: [{ id: 'C1', od: 'nad', do: 'lewa' }, { id: 'C2', od: 'nad', do: 'prawa' }, { id: 'T', od: 'lewa', do: 'prawa' }],
};

const WSPORNIK: Kratownica = {
  wezly: [
    { id: 'nad', x: 0.6, y: 2.8, na: ['nad'] }, { id: 'pod', x: 0.6, y: 0.18, na: ['pod'] }, { id: 'lewa', x: 2, y: 0.18, na: ['L'] }, { id: 'nadLewa', x: 2, y: 2.8 }, { id: 'prawa', x: 5.2, y: 0.18, na: ['R'] },
  ],
  prety: [
    { id: 'wieszak', od: 'nad', do: 'pod' }, { id: 'C1', od: 'nad', do: 'lewa' }, { id: 'T1', od: 'nad', do: 'nadLewa' }, { id: 'C2', od: 'nadLewa', do: 'lewa' }, { id: 'T2', od: 'nadLewa', do: 'prawa' },
    { id: 'C3', od: 'lewa', do: 'prawa' }, { id: 'zerowy', od: 'pod', do: 'lewa' },
  ],
};

const naWsporniku = (p: Tarcza): Tarcza => ({ ...p, podpory: p.podpory.map((podpora) => (podpora.id === 'L' ? { ...podpora, s: 2 } : podpora)) });

function granicaWezla(p: Tarcza, kratownica: Kratownica, id: string, rodzaj: RodzajWezla): number {
  const wezel = policzKratownice(p, [1], kratownica).wezly.find((w) => w.id === id);

  expect(wezel?.rodzaj).toBe(rodzaj);

  return (wezel?.docisk?.granica ?? Number.NaN) / wytrzymalosci(p).fcd;
}

const wezelSciskany = zDwochKlas((beton) => granicaWezla(zBetonem(beton), PRZESLO, 'nad', 'CCC'));

const wezelZeSciagiem = zDwochKlas((beton) => granicaWezla(zBetonem(beton), PRZESLO, 'lewa', 'CCT'));

const wezelZeSciagami = zDwochKlas((beton) => granicaWezla(naWsporniku(zBetonem(beton)), WSPORNIK, 'nad', 'CTT'));

const krzyzulecTarczy = zDwochKlas((beton) => {
  const [p, scinanie_MPa] = [zBetonem(beton), 2];

  const w = policz(p, { gestosc: 0.3 });

  if (!w.ok) {
    throw new Error('Tarcza ma się policzyć.');
  }

  const naprezenia = Float64Array.from({ length: 3 * w.siatka.wierzcholki }, (_, i) => (i % 3 === 2 ? scinanie_MPa * 1000 : 0));

  return (2 * scinanie_MPa) / ((zbrojenieTarczyWStanach(w, [{ naprezenia }]).beton[0] ?? Number.NaN) * wytrzymalosci(p).fcd);
});

function rozstaw(grubosc: number) {
  const w = policz(plyta({
    grubosc, obrys: prostokat(4, 4),
    podpory: [{ id: 'A', rodzaj: 'krawedz', krawedz: 'dol', ugiecie: 'zablokowany', obrot: 'wolny' }, { id: 'B', rodzaj: 'krawedz', krawedz: 'gora', ugiecie: 'zablokowany', obrot: 'wolny' }],
    obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 5 }],
  }), { gestosc: 0.3 });

  if (!w.ok) {
    throw new Error('Płyta ma się policzyć.');
  }

  return zbrojeniePlyty(w).rozstaw;
}

const minimumPlyty = (beton: KlasaBetonu): number => zbrojenieMinimalnePlyty(150, wytrzymalosci(zBetonem(beton))) / (150 * 10);

const siatkaTarczy = (grubosc: number): number => (zasadyZbrojeniaTarczy({ ...belkaSciana(), grubosc }).minimalne * 100) / 2;

const POMIARY: Readonly<Record<LiczoneW<'powierzchnie'>, Pomiar>> = {
  ni: () => ({ tarcza: krzyzulecTarczy.przed }),
  niOdKlasy: () => ({ tarcza: krzyzulecTarczy.dzielnik }),
  niPrim: () => ({ CCC: wezelSciskany.dzielnik, CCT: wezelZeSciagiem.dzielnik, CTT: wezelZeSciagami.dzielnik }),
  wezelSciskany: () => ({ CCC: wezelSciskany.przed }),
  wezelZeSciagiem: () => ({ CCT: wezelZeSciagiem.przed }),
  wezelZeSciagami: () => ({ CTT: wezelZeSciagami.przed }),
  minimumOdRysy: () => ({ plyta: (minimumPlyty('C50/60') * 500) / wytrzymalosci(zBetonem('C50/60')).beton.fctm }),
  minimumStale: () => ({ plyta: minimumPlyty('C12/15') }),
  plytaGlowne: () => ({ plyta: rozstaw(120).zwykly / 120 }),
  plytaGlowneNajdalej: () => ({ plyta: rozstaw(200).zwykly }),
  plytaGlowneWazne: () => ({ plyta: rozstaw(120).przySile / 120 }),
  plytaGlowneWazneNajdalej: () => ({ plyta: rozstaw(200).przySile }),
  tarczaCzesc: () => ({ tarcza: siatkaTarczy(300) / (300 * 1000) }),
  tarczaNajmniej: () => ({ tarcza: siatkaTarczy(100) }),
};

const tabela = new Map<string, ParametrLiczony>(Object.entries(PARAMETRY_LICZONE));

it.each(Object.entries(POMIARY))('tarcze i płyty liczą z polską wartością: %s', (id, pomiar) => {
  porownajPomiary(pomiar, tabela.get(id)?.polska ?? Number.NaN);
});
