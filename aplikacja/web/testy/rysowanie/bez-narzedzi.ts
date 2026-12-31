import { belkaStalowaNaStart } from '@strzemie/edycja/belka-stalowa';
import { nowyProjekt, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { rzutTeczki, stropHali } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { createElement } from 'react';
import { Liczba } from '../../src/dane/pola.tsx';
import { edytuj, zmienDlugosc } from '../../src/dane/edycja.ts';
import { useKlawiszeGrup } from '../../src/dane/klawiatura.ts';
import { useKamera } from '../../src/kamera/ekran.ts';
import { rzut } from '../../src/kamera/rzut.ts';
import { OsXKontekst, utworzOsX } from '../../src/os-x.ts';
import Schemat from '../../src/schemat/index.tsx';
import { policzUklad } from '../../src/schemat/uklad.ts';
import { odwolajGestBelki, useProjekt } from '../../src/stan/projekt.ts';
import { useTeczka } from '../../src/stan/teczka.ts';
import { useUklad, zmienUklad } from '../../src/stan/uklad.ts';
import { useWidok } from '../../src/stan/widok.ts';
import { useKlawisze as useKlawiszeStali } from '../../src/stal/klawisze.ts';
import { useKlawisze as useKlawiszeStropu } from '../../src/teczka/klawisze.ts';
import { Plotno } from '../../src/teczka/Plotno.tsx';
import { odNowa } from '../../src/teczka/stan.ts';
import { Uchwyt } from '../../src/uklad/Uchwyt.tsx';
import { aktywny, Pole, znajdz, znajdzWszystkie } from './atrapa-dom.ts';
import { BEZ_NARZEDZI, NIC_NIE_STANELO, nieMa, poKolei, type Ekran } from './ekran.ts';
import { klawisz, mysz, wpiszWPole } from './mysz.ts';

const liczba = poKolei(['41', '42', '43', '44', '45', '46', '47', '48', '49']);

const BEZ_POLA = { szerokoscPx: 0, otworzPole: nieMa, wpisz: nieMa, enter: nieMa, escWPolu: nieMa, wybierz: nieMa, ile: () => NIC_NIE_STANELO, coChwyci: () => 'rzecz' } satisfies Partial<Ekran>;

const ZEBRO = JSON.stringify({ co: 'zebra', nr: 1 });

const oIleM = poKolei([0.3, -0.3, 0.6, -0.6, 0.45, -0.45]);

const naStropie = (dx: number) => {
  const teczka = useTeczka.getState().teczka ?? nieMa();
  const x = rzutTeczki(teczka)?.rzut.osieZeber[1] ?? nieMa();

  return rzut(useKamera.getState())({ x: x + dx, y: 0, z: 1 });
};

export const ekranStropu: Ekran = {
  ...BEZ_POLA,
  Rysunek: () => createElement(Plotno, { zaslonieteLewo: 0, zaslonietePrawo: 0, zaslonietyDol: 0, krawedzWReku: false, waski: false, naRzucie: true }),
  slucha: '[data-rysunek]',
  szerokoscPx: 1200,
  useKlawisze: useKlawiszeStropu,
  wZakladce: 'rzut',
  innaZakladka: 'Digit3',
  tensamRysunek: 'Digit1',
  nowy: (nazwa) => ({ ...stropHali(), nazwa }),
  poOtwarciu: () => {
    odNowa();
    useWidok.setState({ widok: 'rzut' });
  },
  widac: () => ({ ...BEZ_NARZEDZI, krok: useTeczka.getState().gest !== null, pole: 'brak' }),
  wcisnij: () => mysz.wcisnij(znajdzWszystkie('[data-chwyt]').find((e) => e.getAttribute('data-linia') === ZEBRO) ?? nieMa(), naStropie(0)),
  rusz: () => mysz.najedz(znajdz('[data-rysunek]'), naStropie(oIleM())),
  pusc: () => mysz.pusc(znajdz('[data-rysunek]')),
};

const OS = utworzOsX(6, 800);

const SILA: Obciazenie = { id: 'P', nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x: 3, P: 10, mimosrod: 0 };

const zSila = (nazwa: string): Projekt => ({ ...nowyProjekt(), nazwa, obciazenia: [SILA] });

const krokBelki = (): boolean => useProjekt.getState().gest !== null;

const oIlePx = poKolei([60, -60, 120, -120, 180, -180, 240, -240]);

let chwycone = 0;

const wPolu = (): string => (aktywny() instanceof Pole ? 'wartosc' : 'brak');

export const ekranBelki: Ekran = {
  ...BEZ_POLA,
  Rysunek: () => createElement(OsXKontekst, { value: OS }, createElement(Schemat, { nieruchome: policzUklad(zSila(''), OS, { wysokie: true, rzut: 'boku', zaznaczone: null }).nieruchome })),
  slucha: 'svg',
  useKlawisze: () => undefined,
  wZakladce: 'wykresy',
  innaZakladka: 'Digit1',
  tensamRysunek: 'Digit2',
  nowy: zSila,
  poOtwarciu: () => undefined,
  widac: () => ({ ...BEZ_NARZEDZI, krok: krokBelki(), pole: wPolu() }),
  wcisnij: () => {
    chwycone = 400;
    mysz.wcisnij(znajdz('[data-klucz="P:calosc"]'), [chwycone, 50]);
  },
  rusz: () => mysz.najedz(znajdz('svg'), [chwycone + oIlePx(), 50]),
  pusc: () => mysz.pusc(znajdz('svg')),
  otworzPole: () => {
    znajdz('[data-klucz="P:cala:wartosc"]').focus();
    klawisz('Enter');
  },
  wpisz: () => wpiszWPole(liczba()),
  enter: () => klawisz('Enter'),
  escWPolu: () => klawisz('Escape'),
};

const przesuniety = (przed: Uklad, dx: number): Uklad => ({ ...przed, wezly: przed.wezly.map((w) => ({ ...w, y: w.y + dx / 1000 })) });

const oIleUchwyt = poKolei([10, 20, 30, 40, 50, 60, 70]);

const [PIERWSZY_UCHWYT, DRUGI_UCHWYT] = ['[data-uchwyt="pierwszy"]', '[data-uchwyt="drugi"]'] as const;

const uchwyt = () => znajdz(PIERWSZY_UCHWYT);

export function ciagnijDrugiUchwyt(): void {
  const drugi = znajdz(DRUGI_UCHWYT);
  mysz.wcisnij(drugi, [0, 0]);
  mysz.najedz(drugi, [oIleUchwyt(), 0]);
  mysz.pusc(drugi);
}

const usunietyUchwytem = (u: Uklad): Uklad => ({ ...u, wezly: u.wezly.map((w) => ({ ...w, x: w.x + 1 })) });

const uchwytDo = (klucz: string) => createElement(Uchwyt<Uklad>, { klucz, nazwa: klucz, onUsun: () => zmienUklad(usunietyUchwytem), przed: () => useUklad.getState().uklad ?? nieMa(), ruch: przesuniety, klawisz: () => null, children: null });

export const ekranUchwytu: Ekran = {
  ...BEZ_POLA,
  Rysunek: () => createElement('svg', {}, uchwytDo('pierwszy'), uchwytDo('drugi')),
  slucha: PIERWSZY_UCHWYT,
  useKlawisze: useKlawiszeStali,
  wZakladce: '3d',
  innaZakladka: 'Digit2',
  tensamRysunek: 'Digit1',
  nowy: (nazwa) => ({ ...belkaStalowaNaStart(), nazwa }),
  poOtwarciu: () => undefined,
  widac: () => ({ ...BEZ_NARZEDZI, krok: useUklad.getState().gest !== null, pole: 'brak' }),
  wcisnij: () => mysz.wcisnij(uchwyt(), [chwycone, 0]),
  rusz: () => mysz.najedz(uchwyt(), [chwycone + oIleUchwyt(), 0]),
  pusc: () => mysz.pusc(uchwyt()),
};

const PoleDlugosci = () => createElement(Liczba, { nazwa: 'Długość', jednostka: 'm', wartosc: useProjekt((s) => s.projekt.belka.dlugosc), miejsca: 2, krok: 0.1, onZmiana: (v: number) => edytuj('dlugosc', (p) => zmienDlugosc(p, v)) });

export const ekranPanelu: Ekran = {
  ...BEZ_POLA,
  Rysunek: PoleDlugosci,
  slucha: 'input',
  useKlawisze: useKlawiszeGrup,
  wZakladce: '3d',
  innaZakladka: '',
  tensamRysunek: '',
  nowy: zSila,
  poOtwarciu: () => undefined,
  widac: () => ({ ...BEZ_NARZEDZI, krok: krokBelki(), pole: wPolu() }),
  wcisnij: nieMa,
  rusz: nieMa,
  pusc: nieMa,
  otworzPole: () => znajdz('input').focus(),
  wpisz: () => wpiszWPole(liczba()),
  enter: () => aktywny().blur(),
  escWPolu: () => {
    odwolajGestBelki();
    aktywny().blur();
  },
};
