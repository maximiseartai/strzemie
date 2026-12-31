import { createElement, type ReactElement } from 'react';
import { stropHali } from '@strzemie/strop';
import { wiersz } from '@strzemie/uklady';
import type { Katy, Okno } from '../src/kamera/prawo.ts';
import type { OgladaneRownolegle } from '../src/kamera/rownolegla.ts';
import { KIERUNKI_KAMERY, katyKamery, rzut, type Kamera } from '../src/kamera/rzut.ts';
import { ogladanaPowierzchnia } from '../src/powierzchnia/kadr.ts';
import { jestPoliczone, licz } from '@strzemie/edycja/powierzchnia-wynik';
import { Nakladka as NakladkaPowierzchni } from '../src/powierzchnia/Nakladka.tsx';
import { naEkran } from '../src/powierzchnia/przestrzen.ts';
import { rozmiesc as rozmiescPowierzchnie } from '../src/powierzchnia/rozmieszczenie.ts';
import { useEkran } from '../src/powierzchnia/stan.ts';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { NAD_LEGENDA_PX, ogladanySlup, opis, punkt } from '../src/slup/kadr.ts';
import { slupStartowy, zmienSily } from '@strzemie/edycja/slup';
import { Sily } from '../src/slup/Slup3D.tsx';
import { wynikSlupa } from '../src/slup/wynik.ts';
import { belkaStalowaNaStart, ustawKtoTrzyma } from '@strzemie/edycja/belka-stalowa';
import type { Uklad } from '@strzemie/uklady';
import { ogladanaBelka } from '../src/stal/kadr.ts';
import { Nakladka as NakladkaStali } from '../src/stal/Nakladka.tsx';
import { obrazBelki } from '../src/stal/obraz.ts';
import { wynikBelki } from '../src/stal/wynik.ts';
import { ogladanaStopa } from '../src/stopa/kadr.ts';
import { startowaStopa } from '../src/stopa/model.ts';
import { Nakladka as NakladkaStopy } from '../src/stopa/Nakladka.tsx';
import { obwodNaRysunku } from '../src/stopa/obwod.ts';
import { nowaSkala, obraz, przechyl } from '../src/stopa/przestrzen.ts';
import { bryly } from '../src/teczka/geometria.ts';
import { NakladkaStropu } from '../src/teczka/NakladkaStropu.tsx';
import { silyStropu } from '../src/teczka/stan.ts';
import { kierunek, ogladanyStrop, WIDOKI_STROPU } from '../src/teczka/widok.ts';
import { Nakladka as NakladkaUkladu, rzedna } from '../src/uklad/Nakladka.tsx';
import { ogladanyUklad, POD_RYSUNKIEM_NA_TELEFONIE, rozmiesc } from '../src/uklad/rozmieszczenie.ts';
import { useRysowanie } from '../src/uklad/stan.ts';
import { wynikRamy, type Wielkosc } from '../src/uklad/wynik.ts';
import { zbudujZaczatek, ZACZATKI, type IdZaczatku } from '@strzemie/edycja/zaczatki';

export interface Ekran extends Okno {
  telefon: boolean;
}

export interface GotowyRysunek {
  nazwa: string;
  strony: Readonly<Record<string, Katy>>;
  okno: (e: Ekran) => Ekran;
  znacznikNadDolem: (telefon: boolean) => number;
  rzecz: (e: Ekran) => OgladaneRownolegle;
  samePodpisy: (e: Ekran) => OgladaneRownolegle['podpisy'];
  nakladka: (k: Kamera, e: Ekran) => ReactElement;
}

const STRONY = Object.fromEntries(Object.entries(KIERUNKI_KAMERY).map(([id, strona]) => [id, katyKamery(strona)]));

const zLegenda = (px: number) => (e: Ekran): Ekran => ({ ...e, dol: e.dol + px });

const ZWYKLY = { strony: STRONY, okno: (e: Ekran) => e, znacznikNadDolem: () => 0, samePodpisy: () => undefined };

const pierwszyStan = <T extends object>(magazyn: { getInitialState: () => T }, zmiana: Partial<T>): void => void Object.assign(magazyn.getInitialState(), zmiana);

function rama(id: IdZaczatku, wykres: Wielkosc | null): GotowyRysunek {
  const u = zbudujZaczatek(id);
  const wynik = wynikRamy(u);

  const rzecz = ({ telefon }: Ekran, zeZnacznikiem: boolean) => ogladanyUklad(u, { telefon, nalozone: wykres ? rzedna(u, telefon) + 24 : 0, zWymiarami: wykres === null, zeZnacznikiem });

  return {
    ...ZWYKLY, nazwa: `${ZACZATKI[id].nazwa}${wykres ? `, wykres ${wykres}` : ''}`,
    okno: (e) => zLegenda(e.telefon ? POD_RYSUNKIEM_NA_TELEFONIE : 0)(e), znacznikNadDolem: (telefon) => (telefon ? -POD_RYSUNKIEM_NA_TELEFONIE : 0),
    rzecz: (e) => rzecz(e, true), samePodpisy: (e) => rzecz(e, false).podpisy,
    nakladka(k, { telefon, szer, wys }) {
      pierwszyStan(useRysowanie, { wykres });

      return createElement(NakladkaUkladu, { u, k, r: rozmiesc(u, k, telefon), wynik, zObciazeniem: true, miejsce: null, telefon, szer, wys });
    },
  };
}

function powierzchnia(p: ReturnType<typeof scianaZOknem> | ReturnType<typeof plytaKwadratowa>, pokaz: ReturnType<typeof useEkran.getState>['pokaz'], legenda: number): GotowyRysunek {
  const w = licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: false, kombinacje: null });

  if (!jestPoliczone(w)) throw new Error(`${p.nazwa} ma się policzyć.`);

  return {
    ...ZWYKLY, nazwa: `${p.nazwa}, ${pokaz}`, okno: zLegenda(legenda), rzecz: ({ telefon }) => ogladanaPowierzchnia(p, telefon),
    nakladka(k, { telefon, szer, wys }) {
      pierwszyStan(useEkran, { pokaz });

      return createElement(NakladkaPowierzchni, { p, k, E: naEkran(p, k), wysokosc: () => 0, r: rozmiescPowierzchnie(p, k, telefon, null), w, kratownica: null, stoi: true, telefon, szer, wys });
    },
  };
}

function stopa(): GotowyRysunek {
  const u = startowaStopa();
  const o = obraz(u, null);
  const skala = nowaSkala(o);

  return {
    ...ZWYKLY, nazwa: 'Stopa', okno: zLegenda(52), rzecz: ({ telefon }) => ogladanaStopa(o, skala, telefon),
    nakladka: (k, { telefon, szer, wys, dol }) => createElement(NakladkaStopy, { u, o, P: przechyl(o, skala, false), k, przebicie: obwodNaRysunku(o, null), szer, wys, dol: wys - dol, telefon }),
  };
}

function belkaStalowa(nazwa: string, u: Uklad): GotowyRysunek {
  const w = wynikBelki(u);

  if (!w.ok) throw new Error(`${nazwa} ma się policzyć.`);
  const o = obrazBelki(u, w, true);

  return { ...ZWYKLY, nazwa, okno: zLegenda(52), rzecz: () => ogladanaBelka(o), nakladka: (k, { szer, wys }) => createElement(NakladkaStali, { u, o, k, szer, wys }) };
}

function strop(rozsuniecie: number): GotowyRysunek {
  const t = stropHali();
  const sily = silyStropu(t);

  if (!sily.ok) throw new Error('Strop ma się policzyć.');
  const b = bryly(t, sily, rozsuniecie);
  const { obrot } = ogladanyStrop(t, false, false, rozsuniecie)!;

  return {
    ...ZWYKLY, nazwa: rozsuniecie === 0 ? 'Strop złożony' : 'Strop rozsunięty', strony: Object.fromEntries(WIDOKI_STROPU.map((id) => [id, kierunek(id, obrot)])),
    rzecz: (e) => ogladanyStrop(t, false, e.szer - e.lewo - e.prawo < 600, rozsuniecie, e.telefon)!.rzecz,
    nakladka: (k, { telefon, szer, wys, lewo, prawo, dol }) => createElement('svg', null, createElement(NakladkaStropu, { t, sily, b, k, strumien: null, telefon, pole: { lewo, prawo: szer - prawo, dol: wys - dol } })),
  };
}

const CZESC_SLUPA = 0.4;

export function slup(momentWPodstawie: number): GotowyRysunek {
  const w = wynikSlupa(zmienSily(slupStartowy(), 0, { dol: momentWPodstawie }), 'slup');

  if (!w.ok) throw new Error('Słup ma się policzyć.');
  const z = w.s.wynik.zestawy[0]!;
  const o = opis(w, z, 0, 1, true, true);
  const ex = wiersz(o.osie, 0);
  const glowica = { x: o.dol[0] + ex[0] * o.L, y: o.dol[1] + ex[1] * o.L, z: o.dol[2] + ex[2] * o.L };

  return {
    ...ZWYKLY, nazwa: `Słup, w podstawie ${momentWPodstawie} kNm`, znacznikNadDolem: (telefon) => (telefon ? 0 : NAD_LEGENDA_PX),
    okno: (e) => ({ ...e, szer: CZESC_SLUPA * (e.szer - e.lewo - e.prawo), wys: e.wys - e.dol, lewo: 0, prawo: 0, dol: 0 }),
    rzecz: ({ telefon }) => ogladanySlup(o, telefon),
    nakladka: (k, { telefon, szer }) => createElement(Sily, {
      k, mimosrody: o.mimosrody!, wychylenie: punkt(o.przesuniecie.slice(-3)), srodek: { gora: rzut(k)(glowica), dol: rzut(k)(punkt(o.dol)) }, z,
      wolno: { gora: true, dol: true }, szer, waski: telefon, wGore: 0, onKlawisz: () => () => undefined,
    }),
  };
}

export const ZE_STALYMI_NAPISAMI: readonly GotowyRysunek[] = [
  ...(Object.keys(ZACZATKI) as IdZaczatku[]).map((id) => rama(id, null)),
  powierzchnia(scianaZOknem(), 'nitki', 0), powierzchnia(plytaKwadratowa(), 'ugiecie', 44), powierzchnia(plytaKwadratowa(), 'momenty', 44), powierzchnia(plytaKwadratowa(), 'prety', 0),
  stopa(), strop(0), strop(1), belkaStalowa('Belka stalowa, która ucieka', belkaStalowaNaStart()), belkaStalowa('Belka stalowa z belką w środku', ustawKtoTrzyma(belkaStalowaNaStart(), 'belki')),
];

export const Z_WYKRESEM: readonly GotowyRysunek[] = (Object.keys(ZACZATKI) as IdZaczatku[]).filter((id) => id !== 'rama3d').flatMap((id) => (['M', 'V', 'N'] as const).map((co) => rama(id, co)));
