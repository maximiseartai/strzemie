import { dodajObrys } from '@strzemie/edycja/powierzchnia';
import { pusta } from '@strzemie/edycja/powierzchnia-wzory';
import type { Powierzchnia, Punkt } from '@strzemie/powierzchnie';
import { createElement } from 'react';
import { useKamera } from '../../src/kamera/ekran.ts';
import { KLAWISZ, useKlawisze, wybierzNarzedzie } from '../../src/powierzchnia/klawisze.ts';
import { Plotno } from '../../src/powierzchnia/Plotno.tsx';
import { naEkran } from '../../src/powierzchnia/przestrzen.ts';
import { rozmiesc } from '../../src/powierzchnia/rozmieszczenie.ts';
import { ekran, odNowa, type Narzedzie } from '../../src/powierzchnia/stan.ts';
import { pokazCalosc, ustawMiejsce } from '../../src/powierzchnia/widok.ts';
import { wartoscObciazenia } from '../../src/powierzchnia/wpisy.ts';
import { usePowierzchnia } from '../../src/stan/powierzchnia.ts';
import { znajdz } from './atrapa-dom.ts';
import { nieMa, poKolei, type Ekran, type Px } from './ekran.ts';
import { klawisz, mysz, wpiszWPole } from './mysz.ts';

const NARZEDZIA = new Map<string, Narzedzie>([['pret', 'obrys'], ['podpora', 'podpora'], ['sila', 'sila'], ['rozlozone', 'rozlozone']]);

const NAZWY = new Map([...NARZEDZIA].map(([nazwa, narzedzie]) => [narzedzie, nazwa]));

const [SZEROKOSC, WYSOKOSC] = [10, 6];

const PLOTNO = '[data-rysunek]';

const plotno = () => znajdz(PLOTNO);

const sciana = (): Powierzchnia => usePowierzchnia.getState().powierzchnia ?? nieMa();

const naEkranie = (q: Punkt): Px => naEkran(sciana(), useKamera.getState())(q);

const nowa = (nazwa: string): Powierzchnia => {
  const kartka = { ...pusta('tarcza'), nazwa };

  return nazwa.startsWith('Drugi') ? (dodajObrys(kartka, [{ x: 0, y: 0 }, { x: SZEROKOSC, y: WYSOKOSC }])?.p ?? nieMa()) : kartka;
};

const wolneMiejsce = poKolei([1, 2, 3].flatMap((y) => [1, 2, 3, 4, 5, 6, 7].map((x) => ({ x: x * 1.2, y: y * 1.4 }))));

const krawedz = poKolei([0, 1, 2, 3]);

const naKrawedzi = (): Px => {
  const { obrys } = sciana();
  const i = krawedz();
  const [a, b] = [obrys[i] ?? nieMa(), obrys[(i + 1) % obrys.length] ?? nieMa()];

  return naEkranie({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
};

const dokad = poKolei([1, 2, 3, 4, 5, 6].map((i) => ({ x: SZEROKOSC + 0.5, y: WYSOKOSC - 0.5 * i })));

const liczba = poKolei(['21', '22', '23', '24', '25', '26', '27', '28', '29']);

let poczatek: Punkt = { x: 0, y: 0 };

const nastepnyRog = (): Punkt => {
  const od = ekran().pioro.at(-1) ?? poczatek;

  return sciana().obrys.length === 0 ? { x: od.x + SZEROKOSC, y: od.y + WYSOKOSC } : { x: od.x + 0.6, y: od.y + 0.8 };
};

const coWybrane = (): string => {
  const { zaznaczone } = ekran();

  if (zaznaczone === null) return 'nic';

  return zaznaczone.co === 'obciazenie' ? 'obciazenie' : 'wezel';
};

export const ekranSciany: Ekran = {
  Rysunek: () => createElement(Plotno, { zaslonieteLewo: 0, zaslonietePrawo: 0, zaslonietyDol: 0, krawedzWReku: false, waski: false }),
  slucha: PLOTNO,
  szerokoscPx: 0,
  useKlawisze,
  wZakladce: '3d',
  innaZakladka: 'Digit2',
  tensamRysunek: 'Digit1',
  nowy: nowa,
  poOtwarciu: (pierwszy) => {
    odNowa({ narzedzie: pierwszy ? 'obrys' : null });
    ustawMiejsce({ szer: 1200, wys: 800, lewo: 0, prawo: 0, dol: 0 }, false, { pierwszyRaz: true, krawedzWReku: false });
    pokazCalosc(true);
  },
  widac: () => {
    const { narzedzie, pioro, wpis } = ekran();

    return {
      narzedzie: narzedzie === null ? 'brak' : (NAZWY.get(narzedzie) ?? narzedzie), pioro: pioro.length > 0, domkniety: false, wybrane: coWybrane(),
      krok: usePowierzchnia.getState().gest !== null, pole: wpis === null ? 'brak' : wpis.nazwa === 'Wymiary' ? 'dlugosc' : 'wartosc', prety: sciana().obrys.length > 0, usunieta: false, kopia: false, powielone: false,
    };
  },
  ile: () => ({ podpory: sciana().podpory.length, przeguby: 0, obciazenia: sciana().obciazenia.map((o) => ({ id: o.id, rodzaj: o.rodzaj === 'sila' ? 'sila' : 'rozlozone', wartosc: wartoscObciazenia(o).v })) }),
  wybierz: (nazwa) => {
    const narzedzie = NARZEDZIA.get(nazwa);

    if (narzedzie === undefined) wybierzNarzedzie(null);
    else klawisz(KLAWISZ[narzedzie]);
  },
  coChwyci: (cel) => {
    const { narzedzie } = ekran();

    if (narzedzie === null) return cel === 'tlo' ? 'tlo' : 'rzecz';

    return narzedzie === 'obrys' ? 'pret' : 'stawia';
  },
  wcisnij: (trzyma, cel) => {
    const od = ekran().pioro.at(-1);

    if (trzyma === 'pret' && ekran().pioro.length === 0) poczatek = sciana().obrys.length === 0 ? { x: 0, y: 0 } : wolneMiejsce();
    const px = cel === 'toSamo' && od ? naEkranie(od) : trzyma === 'rzecz' ? naEkranie(sciana().obrys[2] ?? nieMa()) : trzyma === 'stawia' ? naKrawedzi() : trzyma === 'tlo' ? ([1150, 780] as const) : naEkranie(ekran().pioro.length === 0 ? poczatek : nastepnyRog());

    mysz.najedz(plotno(), px);
    mysz.wcisnij(plotno(), px);
  },
  rusz: (trzyma) => {
    const [x, y] = mysz.gdzie();
    mysz.najedz(plotno(), trzyma === 'rzecz' ? naEkranie(dokad()) : trzyma === 'pret' ? naEkranie(nastepnyRog()) : [x, y + 20]);
  },
  pusc: () => mysz.pusc(plotno()),
  otworzPole: nieMa,
  wpisz: () => {
    klawisz('2');
    wpiszWPole(ekran().wpis?.nazwa === 'Wartość' ? liczba() : sciana().obrys.length === 0 ? `${SZEROKOSC} ${WYSOKOSC}` : '0,6 0,8');
  },
  enter: () => klawisz('Enter'),
  escWPolu: () => klawisz('Escape'),
};

export function chwycPodpore(): void {
  const [podpora] = rozmiesc(sciana(), useKamera.getState(), false, null).podpory;
  const { pole } = podpora ?? nieMa();
  mysz.wcisnij(plotno(), [(pole.x0 + pole.x1) / 2, (pole.y0 + pole.y1) / 2]);
  mysz.najedz(plotno(), [(pole.x0 + pole.x1) / 2 + 60, (pole.y0 + pole.y1) / 2 + 60]);
}
