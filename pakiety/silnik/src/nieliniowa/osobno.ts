import { element } from '../krotki.ts';
import type { Model } from '../model.ts';
import { stacjaPrzy } from '../przekroj/w-miejscu.ts';
import type { Strona } from '../sgn/wspolne.ts';
import type { RodzajZdarzenia, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { doprowadzDoZniszczenia, zniszczenieOdScinania, zniszczenieOdZginania, type Doprowadzona, type Obciazona } from './proba.ts';

export interface NosnoscSposobu {
  mnoznik: number;
  x: number;
  strona: Strona;
  ciezarWlasnyDoObciazen: number;
}

export interface NosnoscZginania extends NosnoscSposobu {
  postac: RodzajZdarzenia;
  zbrojonyPoRozciaganej: boolean;
  plynelyPrety: boolean;
  mnoznikPlyniecia: number;
}

export interface NosnosciOsobno {
  zginanie: NosnoscZginania;
  scinanie: NosnoscSposobu;
  wytezenieScinaniemPrzedPlynieciem: number;
  skrecana: boolean;
}

export type WynikOsobno = { ok: true; osobno: NosnosciOsobno } | { ok: false; powod: string };

const NAJWIEKSZY_MNOZNIK = 1e4;

const POLOWIEN = 48;

const POLOWIEN_PLYNIECIA = 20;

const KROK_WSTECZ = 1e-2;

const TUZ_PRZED = 0.98;

const NIE_SKRECA_KNM = 1e-6;

function udzialCiezaru({ x }: Model, ciezar: Tablica, obciazenia: Tablica, miejsce: number): number {
  const stacja = stacjaPrzy(x, miejsce);

  return Math.abs(obciazenia[stacja]!) < 1e-9 ? 0 : ciezar[stacja]! / obciazenia[stacja]!;
}

function silyPoZgieciu({ graniczny: { przed }, stanPrzy }: Obciazona): (mnoznik: number) => SilyWewnetrzne {
  const { sily: koniec } = stanPrzy(przed);
  const { sily: tuzPrzed } = stanPrzy(przed * (1 - KROK_WSTECZ));

  return (mnoznik) => {
    const dalej = (mnoznik - przed) / (przed * KROK_WSTECZ);
    const przedluzone = (pole: 'M' | 'V' | 'T'): Tablica => koniec[pole].map((v, i) => v + dalej * (v - tuzPrzed[pole][i]!));

    return { ...koniec, M: przedluzone('M'), V: przedluzone('V'), T: przedluzone('T') };
  };
}

interface Zniszczona {
  readonly x: number;
  readonly sily: SilyWewnetrzne;
}

function nosnoscScinania(model: Model, belka: Obciazona): NosnoscSposobu {
  const { graniczny, stanPrzy, stanSil, ciezarWlasny, obciazenia } = belka;
  const poZgieciu = silyPoZgieciu(belka);
  const stan = (mnoznik: number) => (mnoznik <= graniczny.przed ? stanPrzy(mnoznik) : stanSil(poZgieciu(mnoznik)));

  const zniszczona = (mnoznik: number): Zniszczona | null => {
    const przy = stan(mnoznik);
    const miejsce = zniszczenieOdScinania(model, przy);

    return miejsce && { x: miejsce.x, sily: przy.sily };
  };

  let [nosi, niszczy] = [0, 1];
  let znaleziona = zniszczona(niszczy);

  while (!znaleziona) {
    nosi = niszczy;
    niszczy *= 2;

    if (niszczy > NAJWIEKSZY_MNOZNIK) return { mnoznik: Infinity, x: graniczny.wynik.x, strona: 'dol', ciezarWlasnyDoObciazen: 0 };
    znaleziona = zniszczona(niszczy);
  }

  for (let i = 0; i < POLOWIEN; i++) {
    const srodek = (nosi + niszczy) / 2;
    const wSrodku = zniszczona(srodek);

    if (wSrodku) [niszczy, znaleziona] = [srodek, wSrodku];
    else nosi = srodek;
  }

  const { x, sily } = znaleziona;
  const strona = element(sily.M, stacjaPrzy(model.x, x)) < 0 ? 'gora' : 'dol';

  return { mnoznik: nosi, x, strona, ciezarWlasnyDoObciazen: udzialCiezaru(model, ciezarWlasny.V, obciazenia.V, x) };
}

function poczatekPlyniecia({ graniczny: { przed }, przekroje, stanPrzy }: Obciazona): number {
  const plynie = (mnoznik: number): boolean => stanPrzy(mnoznik).sily.M.some((v, i) => Math.abs(v) >= przekroje.w(i, v).My);

  if (!plynie(przed)) return przed;

  let [jeszczeNie, juz] = [0, przed];

  for (let i = 0; i < POLOWIEN_PLYNIECIA; i++) {
    const srodek = (jeszczeNie + juz) / 2;

    if (plynie(srodek)) juz = srodek;
    else jeszczeNie = srodek;
  }

  return juz;
}

function podWlasnymCiezarem({ podWlasnymCiezarem: miejsce, powod }: Extract<Doprowadzona, { ok: false }>, model: Model): WynikOsobno {
  if (!miejsce) return { ok: false, powod };

  const { x, ksztalt, rodzaj } = miejsce;
  const strona = 'strona' in ksztalt ? ksztalt.strona : 'dol';
  const zbrojonyPoRozciaganej = model.sekcje.some((s) => x >= s.odX && x <= s.doX && s.prety.some((p) => (strona === 'dol' ? p.y <= model.geometria.h / 2 : p.y >= model.geometria.h / 2)));

  return { ok: true, osobno: { zginanie: { mnoznik: 0, ciezarWlasnyDoObciazen: 0, x, strona, postac: rodzaj, zbrojonyPoRozciaganej, plynelyPrety: false, mnoznikPlyniecia: 0 }, scinanie: { mnoznik: Infinity, x, strona, ciezarWlasnyDoObciazen: 0 }, wytezenieScinaniemPrzedPlynieciem: 0, skrecana: false } };
}

export function nosnosciOsobno(model: Model): WynikOsobno {
  const doprowadzona = doprowadzDoZniszczenia(model, 'srednie', zniszczenieOdZginania);

  if (!doprowadzona.ok) return podWlasnymCiezarem(doprowadzona, model);

  const { belka } = doprowadzona;
  const { graniczny: { przed, po, wynik }, przekroje, stanPrzy, ciezarWlasny, obciazenia } = belka;
  const { x, rodzaj } = wynik;
  const { M } = stanPrzy(po).sily;
  const stacja = M.reduce((naj, v, i) => (model.x[i] === x && Math.abs(v) >= Math.abs(naj < 0 ? 0 : M[naj]!) ? i : naj), -1);
  const { plyniecie, zbrojonyPoRozciaganej } = przekroje.w(stacja, M[stacja]!);
  const mnoznikPlyniecia = poczatekPlyniecia(belka);

  return {
    ok: true,
    osobno: {
      zginanie: {
        mnoznik: przed, ciezarWlasnyDoObciazen: udzialCiezaru(model, ciezarWlasny.M, obciazenia.M, x), x, strona: M[stacja]! < 0 ? 'gora' : 'dol',
        postac: rodzaj, zbrojonyPoRozciaganej, plynelyPrety: plyniecie !== null, mnoznikPlyniecia,
      },
      scinanie: nosnoscScinania(model, belka),
      skrecana: [...ciezarWlasny.T, ...obciazenia.T].some((v) => Math.abs(v) > NIE_SKRECA_KNM),
      wytezenieScinaniemPrzedPlynieciem: stanPrzy(TUZ_PRZED * mnoznikPlyniecia).scinanie().kratownica.reduce((naj, v) => (v > naj ? v : naj), 0),
    },
  };
}
