import { nowyProjekt } from '@strzemie/silnik';
import { startowaStopa } from '@strzemie/edycja/stopa';
import { slupStartowy } from '@strzemie/edycja/slup';
import { createElement, createRef } from 'react';
import { create } from 'zustand';
import { trzymaCos } from '../../src/gest/w-reku.ts';
import { useKlocki } from '../../src/klocki/stan.ts';
import { Plansza } from '../../src/klocki/Plansza.tsx';
import { Przesuwka, type MiejsceNaPrecie } from '../../src/przemieszczenia/Przesuwka.tsx';
import { dopasuj } from '../../src/przemieszczenia/rysunek/index.ts';
import { useKlawisze as useKlawiszeSlupa } from '../../src/slup/klawisze.ts';
import { Slup3D } from '../../src/slup/Slup3D.tsx';
import { useSlup } from '../../src/slup/useSlup.ts';
import { useUklad } from '../../src/stan/uklad.ts';
import { useKlawisze as useKlawiszeStopy } from '../../src/stopa/klawisze.ts';
import { Rysunek as RysunekStopy } from '../../src/stopa/Rysunek.tsx';
import { policzony, portalNaUtwierdzeniach } from '../uklad-pomoc.ts';
import { znajdz } from './atrapa-dom.ts';
import { BEZ_NARZEDZI, BEZ_POLA, nieMa, poKolei, type Ekran, type Px } from './ekran.ts';
import { mysz } from './mysz.ts';

const SKAD: Px = [400, 300];

interface Rzecz {
  readonly uchwyt: string;
  readonly plotno?: string;
  readonly oIle: () => Px;
}

function ruchy({ uchwyt, plotno = uchwyt, oIle }: Rzecz): Pick<Ekran, 'slucha' | 'wcisnij' | 'rusz' | 'pusc'> {
  return {
    slucha: plotno,
    wcisnij: () => mysz.wcisnij(znajdz(uchwyt), SKAD),
    rusz: () => {
      const [dx, dy] = oIle();
      mysz.najedz(znajdz(plotno), [SKAD[0] + dx, SKAD[1] + dy]);
    },
    pusc: () => mysz.pusc(znajdz(plotno)),
  };
}

const W_TRZECH_WYMIARACH = { ...BEZ_POLA, szerokoscPx: 1200, wZakladce: '3d', innaZakladka: 'Digit2', tensamRysunek: 'Digit1', poOtwarciu: () => undefined, widac: () => ({ ...BEZ_NARZEDZI, krok: useUklad.getState().gest !== null, pole: 'brak' }) } satisfies Partial<Ekran>;

const poziomo = poKolei<Px>([[40, 0], [80, 0], [-60, 0], [120, 0], [-30, 0], [20, 0], [100, 0]]);

function SlupNaEkranie() {
  const widok = useSlup()?.widok;

  return widok ? createElement(Slup3D, widok) : null;
}

export const ekranSlupa: Ekran = {
  ...W_TRZECH_WYMIARACH,
  ...ruchy({ uchwyt: '[data-uchwyt="gora"]', plotno: '[data-slup]', oIle: poziomo }),
  Rysunek: SlupNaEkranie,
  useKlawisze: useKlawiszeSlupa,
  nowy: (nazwa) => ({ ...slupStartowy(), nazwa }),
};

export const ekranStopy: Ekran = {
  ...W_TRZECH_WYMIARACH,
  ...ruchy({ uchwyt: '[data-uchwyt="bokL"]', oIle: poziomo }),
  Rysunek: () => createElement(RysunekStopy, { zaslonieteLewo: 0, zaslonietePrawo: 0, zaslonietyDol: 0, krawedzWReku: false, waski: false }),
  useKlawisze: useKlawiszeStopy,
  nowy: (nazwa) => ({ ...startowaStopa(), nazwa }),
};

const NIC = (): void => undefined;

const NA_BELCE = { ...W_TRZECH_WYMIARACH, useKlawisze: NIC, nowy: (nazwa: string) => ({ ...nowyProjekt(), nazwa }) } satisfies Partial<Ekran>;

const PLANSZA = createRef<SVGSVGElement>();

export const ekranKlockow: Ekran = {
  ...NA_BELCE,
  ...ruchy({ uchwyt: '[data-klocek="1"]', oIle: poKolei<Px>([[40, 30], [90, -50], [-60, 20], [-110, 70], [30, -90]]) }),
  Rysunek: () => createElement(Plansza, { ref: PLANSZA, zlozony: null, szerokosc: 800, wysokosc: 600 }),
  coSieRusza: () => useKlocki.getState().przekroj,
  widac: () => ({ ...BEZ_NARZEDZI, krok: useKlocki.getState().gest !== null, pole: 'brak' }),
};

const POLICZONY = policzony(portalNaUtwierdzeniach());

const RZUT = dopasuj(POLICZONY.model.uklad.wezly, { szer: 800, wys: 600, margines: { lewo: 60, prawo: 60, gora: 60, dol: 60 } });

const RYGIEL = POLICZONY.model.uklad.prety[1] ?? nieMa();

const useMiejsce = create<MiejsceNaPrecie>(() => ({ pret: RYGIEL.id, x: 2 }));

function PunktNaRamie() {
  return createElement('svg', {}, createElement(Przesuwka, { nazwa: 'Punkt', miejsce: useMiejsce(), onZmiana: (m) => useMiejsce.setState(m), wynik: POLICZONY, rzut: RZUT }));
}

let przedChwytem = useMiejsce.getState();

const ruchyPunktu = ruchy({ uchwyt: '[role="slider"]', oIle: poKolei<Px>([[50, 0], [-90, 0], [110, 0], [-40, 0], [70, 0]]) });

export const ekranPrzemieszczen: Ekran = {
  ...NA_BELCE,
  ...ruchyPunktu,
  wcisnij: (trzyma, cel) => {
    przedChwytem = useMiejsce.getState();
    ruchyPunktu.wcisnij(trzyma, cel);
  },
  Rysunek: PunktNaRamie,
  coSieRusza: () => useMiejsce.getState(),
  widac: () => ({ ...BEZ_NARZEDZI, krok: trzymaCos() && useMiejsce.getState() !== przedChwytem, pole: 'brak' }),
};
