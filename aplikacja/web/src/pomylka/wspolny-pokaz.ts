import type { Proba, Projekt } from '@strzemie/silnik';
import { przyMnozniku } from '../proba/zdarzenia.ts';
import { CALE_DOJSCIE, utworzPokaz, type Pokaz, type WspolneSterowanie, type Zniszczona } from '../stan/pokaz.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

export interface BadanyOdcinek extends Zniszczona {
  projekt: Projekt;
  doMnoznika: number;
  podWlasnymCiezarem: boolean;
}

export type BadanaBelka = readonly [BadanyOdcinek, ...BadanyOdcinek[]];

export interface OdcinekPokazu {
  projekt: Projekt;
  pokaz: Pokaz;
  doMnoznika: number;
}

export interface BelkaWPokazie {
  odcinki: readonly OdcinekPokazu[];
  peka: number;
}

export type Stan = 'poczatek' | 'gra' | 'stoi' | 'koniec';

export interface WspolnyPokaz {
  readonly belki: readonly [projektowana: BelkaWPokazie, zPomylka: BelkaWPokazie];
  readonly koniec: number;
  readonly mnoznik: number;
  readonly stan: Stan;
  readonly przystanki: readonly number[];
  nrOdcinka(belka: BelkaWPokazie): number;
  pekla(belka: BelkaWPokazie): boolean;
  ustaw(mnoznik: number): void;
  graj(): void;
  stoj(): void;
  krok(dtS: number): void;
  sluchaj(f: () => void): () => void;
}

const CZAS_OBCIAZENIA_S = 3;

const CZAS_UGIECIA_S = 6;

const PODZIALOW = 400;

const TUZ_PRZED = 0.9999;

const NAJWIECEJ_KROTNOSCI_DRUGIEJ_BELKI = 1.0001;

export interface TempoObciazenia {
  czas: number;
  mnoznikPo: (czas: number) => number;
  czasDla: (mnoznik: number) => number;
}

export interface UginanaBelka {
  peka: number;
  ugiecieMm: (mnoznik: number) => number;
}

function miedzy(z: readonly number[], na: readonly number[], v: number): number {
  const k = Math.min(Math.max(z.findIndex((q) => q >= v), 1), z.length - 1);
  const u = (v - wymagane(z[k - 1], 'niewiadoma')) / Math.max(wymagane(z[k], 'niewiadoma') - wymagane(z[k - 1], 'niewiadoma'), 1e-12);

  return wymagane(na[k - 1], 'wartość') + Math.min(Math.max(u, 0), 1) * (wymagane(na[k], 'wartość') - wymagane(na[k - 1], 'wartość'));
}

export function tempoObciazenia(belki: readonly UginanaBelka[]): TempoObciazenia {
  const koniec = Math.max(...belki.map((b) => b.peka));
  const mnozniki = [...new Set([...Array.from({ length: PODZIALOW + 1 }, (_, i) => (koniec * i) / PODZIALOW), ...belki.map((b) => b.peka)])].toSorted((a, b) => a - b);
  const najwieksze = Math.max(...belki.map((b) => b.ugiecieMm(b.peka) - b.ugiecieMm(0)), 1e-9);
  const czasy = [0];

  for (const [i, m] of mnozniki.slice(1).entries()) {
    const poprzedni = wymagane(mnozniki[i], 'mnożnik');
    const przyrost = belki.reduce((naj, b) => (m <= b.peka ? Math.max(naj, b.ugiecieMm(m) - b.ugiecieMm(poprzedni)) : naj), 0);

    czasy.push(element(czasy, i) + Math.max((CZAS_OBCIAZENIA_S * (m - poprzedni)) / koniec, (CZAS_UGIECIA_S * przyrost) / najwieksze));
  }

  return { czas: wymagane(czasy.at(-1), 'czas'), mnoznikPo: (czas) => (czas >= wymagane(czasy.at(-1), 'czas') ? koniec : miedzy(czasy, mnozniki, czas)), czasDla: (mnoznik) => (mnoznik >= koniec ? wymagane(czasy.at(-1), 'czas') : miedzy(mnozniki, czasy, mnoznik)) };
}

const ugiecie = (proba: Proba, mnoznik: number): number => przyMnozniku(proba, mnoznik, (k) => k.ugiecieMax);

const ktoryOdcinek = ({ odcinki }: BelkaWPokazie, mnoznik: number): number => {
  const nr = odcinki.findIndex((o) => mnoznik <= o.doMnoznika);

  return nr < 0 ? odcinki.length - 1 : nr;
};

const ostatni = (b: BelkaWPokazie): Pokaz => wymagane(b.odcinki.at(-1), 'odcinek').pokaz;

const uginana = (belka: BelkaWPokazie): UginanaBelka => ({ peka: belka.peka, ugiecieMm: (m) => ugiecie(wymagane(belka.odcinki[ktoryOdcinek(belka, m)], 'odcinek').pokaz.proba, m) });

function doPokazu(belka: BadanaBelka, sterowanie: WspolneSterowanie): BelkaWPokazie {
  const odcinki = belka.map((o): OdcinekPokazu => ({ projekt: o.projekt, doMnoznika: o.doMnoznika, pokaz: utworzPokaz(o, CALE_DOJSCIE, o.podWlasnymCiezarem, sterowanie) }));

  return { odcinki, peka: wymagane(odcinki.at(-1), 'odcinek').doMnoznika };
}

export function utworzWspolnyPokaz(projektowana: BadanaBelka, zPomylka: BadanaBelka): WspolnyPokaz {
  const sluchacze = new Set<() => void>();
  let gra = false;
  let mnoznik = 0;
  let minelo = 0;
  let zaczete = false;

  const powiadom = (): void => {
    for (const f of sluchacze) f();
  };

  const stoj = (): void => {
    if (!gra) return;

    gra = false;
    powiadom();
  };

  const graj = (): void => {
    if (stan() === 'koniec') {
      zaczete = false;
      ustawObciazenie(0);
    }

    gra = true;
    zaczete = true;
    powiadom();
  };

  const sterowanie: WspolneSterowanie = { gra: () => gra, graj, stoj };
  const belki = [doPokazu(projektowana, sterowanie), doPokazu(zPomylka, sterowanie)] as const;
  const koniec = Math.max(...belki.map((b) => b.peka));
  const tempo = tempoObciazenia(belki.map(uginana));
  const pekla = (b: BelkaWPokazie): boolean => zaczete && mnoznik >= b.peka && ostatni(b).t >= 0;
  const lezy = (b: BelkaWPokazie): boolean => pekla(b) && ostatni(b).t >= ostatni(b).przebieg.czas;
  const stan = (): Stan => (gra ? 'gra' : belki.every(lezy) ? 'koniec' : zaczete && (mnoznik > 0 || belki.some(pekla)) ? 'stoi' : 'poczatek');

  const obciaz = (b: BelkaWPokazie): void => {
    const { pokaz } = wymagane(b.odcinki[ktoryOdcinek(b, mnoznik)], 'odcinek');
    const { mnoznikGraniczny } = pokaz.proba;

    pokaz.ustaw(pokaz.chwilaObciazenia(Math.min(mnoznik / Math.max(mnoznikGraniczny, 1e-9), TUZ_PRZED)));
  };

  function ustawObciazenie(nowe: number): void {
    mnoznik = Math.min(Math.max(nowe, 0), koniec);
    minelo = tempo.czasDla(mnoznik);

    for (const b of belki) {
      if (mnoznik >= b.peka && (mnoznik > 0 || zaczete)) ostatni(b).ustaw(ostatni(b).przebieg.czas);
      else obciaz(b);
    }
  }

  const krok = (dtS: number): void => {
    if (!gra) return;

    const pekajaca = belki.find((b) => mnoznik >= b.peka && !lezy(b));

    if (pekajaca) {
      const film = ostatni(pekajaca);

      if (film.t < 0) film.ustaw(0);
      else film.posun(dtS);
    } else {
      const najblizsze = belki.reduce((naj, b) => (lezy(b) ? naj : Math.min(naj, b.peka)), Infinity);

      minelo += dtS;
      mnoznik = Math.min(tempo.mnoznikPo(minelo), najblizsze);

      if (mnoznik >= najblizsze) minelo = tempo.czasDla(najblizsze);

      for (const b of belki) if (mnoznik < b.peka) obciaz(b);
    }

    if (belki.every(lezy)) gra = false;

    powiadom();
  };

  const przystanki = [...new Set([0, ...(koniec > 1 ? [1] : []), ...belki.flatMap((b) => [TUZ_PRZED * b.peka, Math.min(NAJWIECEJ_KROTNOSCI_DRUGIEJ_BELKI * b.peka, koniec)])])].toSorted((a, b) => a - b);

  ustawObciazenie(0);

  return {
    belki, koniec, przystanki, pekla, graj, stoj, krok,
    get mnoznik() { return mnoznik; },
    get stan() { return stan(); },
    nrOdcinka: (b) => ktoryOdcinek(b, mnoznik),
    ustaw(nowe) {
      gra = false;
      zaczete = nowe > 0 || zaczete;
      ustawObciazenie(nowe);
      powiadom();
    },
    sluchaj(f) {
      sluchacze.add(f);

      return () => void sluchacze.delete(f);
    },
  };
}
