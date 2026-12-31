import { belkaStalowaNaStart, wynikBelkiStalowej } from '@strzemie/edycja/belka-stalowa';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { slupStartowy } from '@strzemie/edycja/slup';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { nowyProjekt } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import type { Tresc } from '@strzemie/dokumenty';
import { createElement, Fragment, type FC, type ReactNode } from 'react';
import { otworzNaEkranie } from '../src/agent/ekran.ts';
import DaneBelki from '../src/dane/index.tsx';
import Klocki from '../src/klocki/index.tsx';
import { Odpowiedz as OdpowiedzPowierzchni, Rysowanie as RysowaniePowierzchni } from '../src/powierzchnia/Kolumna.tsx';
import OdpowiedzBelki from '../src/powloka/Odpowiedz.tsx';
import { Dane as DaneMechaniki } from '../src/przemieszczenia/Dane.tsx';
import { usePodstawa } from '../src/przemieszczenia/obliczenia.ts';
import { Dane as DaneSlupa } from '../src/slup/Dane.tsx';
import { Odpowiedz as OdpowiedzSlupa } from '../src/slup/Odpowiedz.tsx';
import { useSlup } from '../src/slup/useSlup.ts';
import { Dane as DaneStali, Odpowiedz as OdpowiedzStali } from '../src/stal/Kolumna.tsx';
import { otworzTresc } from '../src/stan/dokument.ts';
import { usePowierzchnia } from '../src/stan/powierzchnia.ts';
import { useTeczka } from '../src/stan/teczka.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { useWidok, type Strona } from '../src/stan/widok.ts';
import { Dane as DaneStopy, Odpowiedz as OdpowiedzStopy } from '../src/stopa/Kolumna.tsx';
import { startowaStopa } from '../src/stopa/model.ts';
import { Elementy, Odpowiedz as OdpowiedzStropu } from '../src/teczka/Kolumna.tsx';
import { zaznaczSztuke } from '../src/teczka/stan.ts';
import { Rysowanie as RysowanieRamy } from '../src/uklad/Narzedzia.tsx';
import { Odpowiedz as OdpowiedzRamy } from '../src/uklad/Odpowiedz.tsx';
import { zaznacz as zaznaczNaRamie } from '../src/uklad/stan.ts';

export interface EkranZKolumna {
  readonly nazwa: string;
  readonly otworz: () => Promise<void>;
  readonly Kolumna: FC;
  readonly najmniejZmian: number;
}

const razem = (...czesci: readonly ReactNode[]): ReactNode => createElement(Fragment, null, ...czesci);

const Belka: FC = () => razem(createElement(OdpowiedzBelki), createElement(DaneBelki));

const Rama: FC = () => razem(createElement(OdpowiedzRamy), createElement(RysowanieRamy));

const Mechanika: FC = () => createElement(DaneMechaniki, { podstawa: usePodstawa() });

const Slup: FC = () => {
  const slup = useSlup();

  return slup && razem(createElement(OdpowiedzSlupa, { w: slup.wynik, idPreta: slup.idPreta }), createElement(DaneSlupa, { w: slup.wynik, idPreta: slup.idPreta, nr: slup.nr }));
};

const Stopa: FC = () => {
  const u = useUklad((s) => s.uklad);

  return u && razem(createElement(OdpowiedzStopy, { u }), createElement(DaneStopy, { u }));
};

const Stal: FC = () => {
  const u = useUklad((s) => s.uklad);

  return u && razem(createElement(OdpowiedzStali, { u, w: wynikBelkiStalowej(u) }), createElement(DaneStali, { u, w: wynikBelkiStalowej(u) }));
};

const Strop: FC = () => {
  const t = useTeczka((s) => s.teczka);

  return t && razem(createElement(OdpowiedzStropu, { t }), createElement(Elementy, { t }));
};

const Powierzchnia: FC = () => {
  const p = usePowierzchnia((s) => s.powierzchnia);

  return p && razem(createElement(OdpowiedzPowierzchni, { p }), createElement(RysowaniePowierzchni, { p }));
};

const zZaznaczeniem = (otworz: () => Promise<void>, zaznaczone: () => void) => async (): Promise<void> => {
  await otworz();
  zaznaczone();
};

const naStronie = (strona: Strona, nowa: () => Tresc, element?: string) => async (): Promise<void> => {
  otworzTresc(nowa(), null);
  useWidok.setState({ strona, widok: '3d', panel: null, otwarte: null, zaznaczenie: null });

  if (element !== undefined && !(await otworzNaEkranie(element))) throw new Error(`Nie otworzył się element ${element}.`);
};

export const EKRANY = {
  belki: [
    { nazwa: 'belka', otworz: naStronie('belka', nowyProjekt), Kolumna: Belka, najmniejZmian: 20 },
    { nazwa: 'belka stalowa', otworz: naStronie('belka', belkaStalowaNaStart), Kolumna: Stal, najmniejZmian: 10 },
    { nazwa: 'rygiel ramy', otworz: naStronie('belka', () => zbudujZaczatek('pietra'), 'DE'), Kolumna: Belka, najmniejZmian: 20 },
    { nazwa: 'żebro stropu', otworz: naStronie('belka', stropHali, 'zebro'), Kolumna: Belka, najmniejZmian: 15 },
  ],
  ramy: [
    { nazwa: 'gotowa rama', otworz: naStronie('belka', () => zbudujZaczatek('rama')), Kolumna: Rama, najmniejZmian: 30 },
    { nazwa: 'rama z zaznaczonym węzłem', otworz: zZaznaczeniem(naStronie('belka', () => zbudujZaczatek('rama')), () => zaznaczNaRamie({ co: 'wezly', ids: ['A'] })), Kolumna: Rama, najmniejZmian: 10 },
    { nazwa: 'słup', otworz: naStronie('belka', slupStartowy), Kolumna: Slup, najmniejZmian: 15 },
    { nazwa: 'stopa', otworz: naStronie('belka', startowaStopa), Kolumna: Stopa, najmniejZmian: 30 },
  ],
  obwiednia: [
    { nazwa: 'rama z obwiednią', otworz: naStronie('belka', () => zbudujZaczatek('projekt')), Kolumna: Rama, najmniejZmian: 60 },
  ],
  pozostale: [
    { nazwa: 'strop', otworz: naStronie('belka', stropHali), Kolumna: Strop, najmniejZmian: 2 },
    { nazwa: 'strop z zaznaczonym żebrem', otworz: zZaznaczeniem(naStronie('belka', stropHali), () => zaznaczSztuke({ element: 'zebro', nr: 0 })), Kolumna: Strop, najmniejZmian: 3 },
    { nazwa: 'ściana', otworz: naStronie('belka', scianaZOknem), Kolumna: Powierzchnia, najmniejZmian: 18 },
    { nazwa: 'płyta', otworz: naStronie('belka', plytaKwadratowa), Kolumna: Powierzchnia, najmniejZmian: 9 },
    { nazwa: 'dowolny przekrój', otworz: naStronie('klocki', nowyProjekt), Kolumna: Klocki, najmniejZmian: 40 },
    { nazwa: 'mechanika', otworz: naStronie('przemieszczenia', nowyProjekt), Kolumna: Mechanika, najmniejZmian: 6 },
  ],
} as const satisfies Readonly<Record<string, readonly EkranZKolumna[]>>;
