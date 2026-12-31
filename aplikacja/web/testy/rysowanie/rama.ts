import { dodajPret, pustyUklad, wartoscObciazenia, type Punkt } from '@strzemie/edycja/uklad';
import type { Uklad } from '@strzemie/uklady';
import { createElement } from 'react';
import { rzut } from '../../src/kamera/rzut.ts';
import { useKamera } from '../../src/kamera/ekran.ts';
import { useUklad } from '../../src/stan/uklad.ts';
import { KLAWISZ, useKlawisze, wybierzNarzedzie } from '../../src/uklad/klawisze.ts';
import { Plotno } from '../../src/uklad/Plotno.tsx';
import { odNowa, rysowanie, type Narzedzie } from '../../src/uklad/stan.ts';
import { pokazCalosc, ustawMiejsce } from '../../src/uklad/widok.ts';
import { trzymaCos } from '../../src/gest/w-reku.ts';
import { znajdz } from './atrapa-dom.ts';
import { nieMa, poKolei, type Ekran, type Px } from './ekran.ts';
import { klawisz, mysz, wpiszWPole } from './mysz.ts';

const NARZEDZIA = new Map<string, Narzedzie>([['pret', 'pret'], ['podpora', 'podpora'], ['sila', 'sila'], ['rozlozone', 'rozlozone']]);

const SLUPY = [0, 3, 6, 9, 12, 15, 18, 21];

const H = 4;

const p = (x: number, y: number): Punkt => ({ x, y, z: 0 });

const rama = (nazwa: string): Uklad => ({
  ...SLUPY.reduce((u, x, i) => {
    const zeSlupem = dodajPret(u, p(x, 0), p(x, H)).u;

    return i === 0 ? zeSlupem : dodajPret(zeSlupem, p(x - 3, H), p(x, H)).u;
  }, pustyUklad()),
  nazwa,
});

const PRETOW = rama('').prety.length;

const PRETY_PRZY_TRZYMANYM = 2;

const NAJWYZEJ_DORYSOWANYCH = 8;

const uklad = (): Uklad => useUklad.getState().uklad ?? nieMa();

const naEkranie = (q: Punkt): Px => rzut(useKamera.getState())(q);

const TRZYMANY = p(21, H);

const ID_TRZYMANEGO = rama('').wezly.find((w) => w.x === TRZYMANY.x && w.y === TRZYMANY.y)?.id;

const swiezyWezel = poKolei(SLUPY.slice(0, 7).flatMap((x) => [p(x, 0), p(x, H)]));

const swiezyRygiel = poKolei(SLUPY.slice(0, 6).map((x) => p(x + 1.5, H)));

const wolneMiejsce = poKolei([1, 2, 3].flatMap((y) => SLUPY.slice(0, 7).flatMap((x) => [p(x + 1, y), p(x + 2, y)])));

const dokad = poKolei([1, 2, 3, 4, 5, 6].map((i) => p(TRZYMANY.x + 1, H - 0.5 * i)));

const liczba = poKolei(['21', '22', '23', '24', '25', '26', '27', '28', '29']);

const PLOTNO = '[data-rysunek]';

const PUSTY_ROG = [1150, 780] as const;

let usunieta = false;

const plotno = () => znajdz(PLOTNO);

const WYBRANE = new Map([['wezly', 'wezel'], ['obciazenie', 'obciazenie']]);

export const ekranRamy: Ekran = {
  Rysunek: () => createElement(Plotno, { zaslonieteLewo: 0, zaslonietePrawo: 0, zaslonietyDol: 0, krawedzWReku: false, waski: false }),
  slucha: PLOTNO,
  szerokoscPx: 0,
  useKlawisze,
  wZakladce: '3d',
  innaZakladka: 'Digit2',
  tensamRysunek: 'Digit1',
  nowy: (nazwa) => {
    usunieta = false;

    return rama(nazwa);
  },
  poOtwarciu: (pierwszy) => {
    odNowa({ narzedzie: pierwszy ? 'pret' : null });
    ustawMiejsce({ szer: 1200, wys: 800, lewo: 0, prawo: 0, dol: 0 }, false, { pierwszyRaz: true, krawedzWReku: false });
    pokazCalosc(true);
  },
  widac: () => {
    const { narzedzie, od, ostatni, zaznaczone, wpis, kopia } = rysowanie();
    usunieta ||= !uklad().wezly.some((w) => w.id === ID_TRZYMANEGO);

    return {
      narzedzie: narzedzie ?? 'brak', pioro: od !== null && kopia === null, kopia: kopia !== null, powielone: uklad().prety.length > PRETOW + NAJWYZEJ_DORYSOWANYCH, domkniety: ostatni?.samZamkniety === true, wybrane: zaznaczone === null ? 'nic' : (WYBRANE.get(zaznaczone.co) ?? zaznaczone.co),
      krok: useUklad.getState().gest !== null, pole: wpis?.rodzaj ?? 'brak', usunieta,
      prety: uklad().prety.length > PRETOW - (usunieta ? PRETY_PRZY_TRZYMANYM : 0) || uklad().nazwa.startsWith('Drugi'),
    };
  },
  ile: () => {
    const u = uklad();

    return {
      podpory: u.wezly.filter((w) => w.podpora).length, przeguby: u.prety.flatMap((q) => [q.koniecOd, q.koniecDo]).filter((k) => k !== undefined).length,
      obciazenia: u.obciazenia.map((o) => ({ id: o.id, rodzaj: o.rodzaj === 'liniowe' ? 'rozlozone' : 'sila', wartosc: wartoscObciazenia(o) })),
    };
  },
  wybierz: (nazwa) => {
    const narzedzie = NARZEDZIA.get(nazwa);

    if (narzedzie === undefined) wybierzNarzedzie(null);
    else klawisz(KLAWISZ[narzedzie] ?? nieMa());
  },
  coChwyci: (cel) => {
    const { narzedzie, kopia } = rysowanie();

    if (cel === 'obraz') return 'obraz';

    if (kopia) return 'kopia';

    if (narzedzie === null) return cel === 'tlo' ? 'tlo' : 'rzecz';

    if (narzedzie === 'pret') return 'pret';

    return narzedzie === 'podpora' ? 'maluje' : 'stawia';
  },
  wcisnij: (trzyma, cel) => {
    const { od } = rysowanie();
    const px = trzyma === 'tlo' ? PUSTY_ROG : naEkranie(cel === 'stojace' ? swiezyWezel() : cel === 'toSamo' && od ? od : trzyma === 'rzecz' ? TRZYMANY : trzyma === 'maluje' ? swiezyWezel() : trzyma === 'stawia' ? swiezyRygiel() : wolneMiejsce());

    mysz.najedz(plotno(), px);
    mysz.wcisnij(plotno(), px, trzyma === 'obraz' ? 4 : 1);
  },
  rusz: (trzyma) => {
    const [x, y] = mysz.gdzie();
    mysz.najedz(plotno(), trzyma === 'rzecz' ? naEkranie(dokad()) : trzyma === 'maluje' ? naEkranie(swiezyWezel()) : trzyma === 'stawia' || trzyma === 'obraz' ? [x, y + 20] : naEkranie(wolneMiejsce()));
  },
  pusc: () => mysz.pusc(plotno()),
  otworzPole: nieMa,
  wpisz: () => {
    if (!trzymaCos()) mysz.najedz(plotno(), naEkranie(wolneMiejsce()));
    klawisz('2');
    wpiszWPole(rysowanie().wpis?.rodzaj === 'wartosc' ? liczba() : '0,4');
  },
  enter: () => klawisz('Enter'),
  escWPolu: () => klawisz('Escape'),
};
