import type { Sprawdzenie } from '@strzemie/silnik';
import { ciagiPretow, opisPretaStalowego, policzSlupUkladu, policzStopeUkladu, slupStopy, wezlyStop, type ElementUkladu, type Uklad } from '@strzemie/uklady';
import { stalowe, wynikPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import { daSieOtworzycSlup, zSlupem } from '@strzemie/edycja/slup';
import { jestSamaBelkaStalowa, jestSamaStopa, jestSamymSlupem } from '../../stan/uklad.ts';
import { ksztalt } from '../../stopa/model.ts';
import { metry } from '../../stopa/opis.ts';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { otwartyPret } from '../../uklad/otwarty-pret.ts';
import { jestKratownica, nazwaPoRoli, nazwaPreta, nazwaRygla, pret } from '@strzemie/edycja/uklad';
import { obwiednie } from '../../uklad/obwiednia.ts';
import { jestObliczona, widziany, wynikRamy, type Obliczona } from '../../uklad/wynik.ts';
import { zestawienia, type Zestawienia } from '../../uklad/zestawienia.ts';
import { sprawdzeniaRachunku, zdaniePozycji, type Rachunek } from '../tresc.ts';
import { wymiaryPrzekroju } from './przekroje.ts';

export const NR_RAMY = 1;

export interface PozycjaRamy {
  readonly nr: number;
  readonly nazwa: string;
  readonly element: ElementUkladu;
  readonly rachunek: Rachunek;
  readonly sprawdzenia: readonly Sprawdzenie[];
  readonly zdanie: string;
  readonly zle: boolean;
  readonly wymiary: string;
  readonly przyklad: boolean;
}

export interface BezPretow {
  readonly rygle: readonly string[];
  readonly slupy: readonly string[];
  readonly stopy: readonly string[];
}

export interface StalWRamie {
  readonly id: string;
  readonly nazwa: string;
  readonly profil: string;
  readonly gatunek: string;
  readonly dlugoscM: number;
  readonly wytezenie: number;
  readonly decyduje: string;
}

export interface OpisRamy {
  readonly stalowe: readonly StalWRamie[];
  readonly u: Uklad;
  readonly nazwa: string;
  readonly bezSchematow: Obliczona | null;
  readonly sily: Obliczona | null;
  readonly powod: string | null;
  readonly zestawienia: Zestawienia | null;
  readonly pozycje: readonly PozycjaRamy[];
  readonly bezPretow: BezPretow;
  readonly samodzielny: boolean;
}

const KOLEJNOSC = Object.keys({ belka: true, belkaStalowa: true, slup: true, stopa: true } as const satisfies Record<ElementUkladu['rodzaj'], true>);

export const nazwaStopy = (wezel: string): string => `Stopa pod słupem ${wezel}`;

const jestSamodzielny = (u: Uklad): boolean => jestSamymSlupem(u) || jestSamaStopa(u) || jestSamaBelkaStalowa(u);

function nazwaElementu(u: Uklad, e: ElementUkladu): string {
  const sam = jestSamodzielny(u);

  switch (e.rodzaj) {
    case 'belkaStalowa': return sam ? 'Belka stalowa' : nazwaPoRoli(u, pret(u, e.prety[0]!));
    case 'belka': return nazwaRygla(u, pret(u, e.prety[0]!));
    case 'slup': return sam ? 'Słup' : nazwaPreta(u, pret(u, e.prety[0]!));
    case 'stopa': return sam ? (ksztalt(e.stopa) === 'lawa' ? 'Ława' : 'Stopa') : nazwaStopy(e.wezel);
    default: return e satisfies never;
  }
}

function rachunekElementu(u: Uklad, e: ElementUkladu): Pick<PozycjaRamy, 'rachunek' | 'przyklad'> {
  switch (e.rodzaj) {
    case 'belka': {
      const otwarty = otwartyPret(u, e.prety[0]!);
      const projekt = otwarty.zUkladu(u);

      return { rachunek: { rodzaj: 'belka', projekt, wynik: otwarty.policzDoKonca(projekt) }, przyklad: otwarty.przyklad(projekt) };
    }

    case 'slup': return { rachunek: { rodzaj: 'slup', wynik: policzSlupUkladu(u, e.id) }, przyklad: zSlupem(u, e.prety[0]!).przyklad };
    case 'stopa': return { rachunek: { rodzaj: 'stopa', wynik: policzStopeUkladu(u, e.id) }, przyklad: false };
    case 'belkaStalowa': return { rachunek: { rodzaj: 'belkaStalowa', wynik: wynikPretaStalowego(u, e.id) }, przyklad: false };
    default: return e satisfies never;
  }
}

function wymiaryElementu(u: Uklad, e: ElementUkladu): string {
  if (e.rodzaj !== 'stopa') return wymiaryPrzekroju(u.przekroje.find((s) => s.id === pret(u, e.prety[0]!).przekroj)!);
  const { B, L } = e.stopa.stopnie[0]!;

  return `${metry(B)} × ${metry(L)} × ${metry(e.stopa.stopnie.reduce((h, s) => h + s.h, 0))}\u202fm`;
}

function pozycja(u: Uklad, element: ElementUkladu, nr: number): PozycjaRamy {
  const nazwa = nazwaElementu(u, element);
  const { rachunek, przyklad } = rachunekElementu(u, element);

  return { nr, nazwa, element, rachunek, przyklad, sprawdzenia: sprawdzeniaRachunku(rachunek), wymiary: wymiaryElementu(u, element), ...zdaniePozycji(nazwa, rachunek) };
}

const samaNazwa = (nazwa: string): string => nazwa.slice(nazwa.indexOf(' ') + 1);

function bezPretow(u: Uklad, z: Zestawienia | null): BezPretow {
  const elementy = u.elementy ?? [];
  const maPrety = new Set(elementy.flatMap((e) => (e.rodzaj === 'stopa' ? [] : e.prety)));
  const maStope = new Set(elementy.flatMap((e) => (e.rodzaj === 'stopa' ? [e.wezel] : [])));

  const wolne = [...new Set(ciagiPretow(u).values())].flatMap(([id]) => (maPrety.has(id!) ? [] : [pret(u, id!)]));

  return {
    rygle: wolne.flatMap((p) => (daSieOtworzyc(u, p) ? [samaNazwa(nazwaRygla(u, p))] : [])),
    slupy: wolne.flatMap((p) => (daSieOtworzycSlup(u, p) ? [samaNazwa(nazwaPreta(u, p))] : [])),
    stopy: z ? wezlyStop(z.r).filter((wezel) => !maStope.has(wezel) && slupStopy(u, { wezel })) : [],
  };
}

const POWODY = {
  pusto: 'Rama nie ma jeszcze żadnego pręta.', bezPodpor: 'Rama nie ma podpór, więc nie ma w niej sił.', nieStoi: 'Rama się nie trzyma, więc nie ma w niej sił.', bezObciazen: 'Rama nie jest obciążona, więc nie ma w niej sił.',
} as const;

function nazwaKonstrukcji(u: Uklad): string {
  if (jestKratownica(u)) return 'Kratownica';
  const naJednymPoziomie = u.wezly.every((w) => Math.abs(w.y - u.wezly[0]!.y) < 1e-6);

  if (!naJednymPoziomie) return 'Rama';

  return u.wezly.every((w) => Math.abs(w.z - u.wezly[0]!.z) < 1e-6) ? 'Belka' : 'Ruszt';
}

function staloweBezPozycji(u: Uklad): StalWRamie[] {
  const zPozycja = new Set((u.elementy ?? []).map((e) => e.id));

  return stalowe(u).filter((e) => !zPozycja.has(e.id)).flatMap((e) => {
    const w = wynikPretaStalowego(u, e.id);

    if (!w.ok) return [];
    const { przekroj, gatunek, dlugoscM } = opisPretaStalowego(w);
    const decyduje = w.sprawdzenia.reduce((a, b) => (b.grupa !== 'konstrukcja' && b.wytezenie > a.wytezenie ? b : a));

    return [{ id: e.id, nazwa: nazwaElementu(u, e), profil: przekroj.nazwa, gatunek, dlugoscM, wytezenie: decyduje.wytezenie, decyduje: decyduje.nazwa }];
  });
}

function zloz(u: Uklad): OpisRamy {
  const w = wynikRamy(u);
  const bezSchematow = jestObliczona(w) ? w : null;
  const policzona = w.stan === 'gotowe' ? w : null;
  const z = policzona && u.obwiednia ? zestawienia(u, 'sgn') : null;
  const widok = policzona && widziany(u, policzona, z ? 'obwiednia' : 'razem', z ? obwiednie(u, 'sgn') : null);
  const samodzielny = jestSamodzielny(u);
  const pierwszy = samodzielny ? NR_RAMY : NR_RAMY + 1;
  const elementy = policzona || samodzielny ? KOLEJNOSC.flatMap((rodzaj) => (u.elementy ?? []).filter((e) => e.rodzaj === rodzaj)) : [];

  return {
    u, nazwa: nazwaKonstrukcji(u), bezSchematow, zestawienia: z, bezPretow: bezPretow(u, z),
    sily: widok && jestObliczona(widok) ? widok : null,
    powod: w.stan === 'gotowe' ? null : w.stan === 'blad' ? w.tresc : POWODY[w.stan],
    pozycje: elementy.map((e, i) => pozycja(u, e, pierwszy + i)), samodzielny, stalowe: policzona ? staloweBezPozycji(u) : [],
  };
}

const pamiec = new WeakMap<Uklad, OpisRamy>();

export function opisRamy(u: Uklad): OpisRamy {
  const jest = pamiec.get(u);

  if (jest) return jest;
  const o = zloz(u);
  pamiec.set(u, o);

  return o;
}
