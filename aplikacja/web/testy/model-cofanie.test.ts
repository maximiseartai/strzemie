import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { odczytajJson } from '@strzemie/silnik/granica';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { bezSerweraIOkna, Ekran, idElementu, widac } from './ruchy-cofania.ts';

const MODEL = join(import.meta.dirname, '../../../.agents/skills/verify-cofanie/model');

const zDrogi = z.strictObject({
  model: z.string(),
  drogi: z.array(z.strictObject({ rodzaj: z.enum(['belka', 'plyta', 'rama', 'gotowa', 'strop']), kroki: z.array(z.string()) })),
});

const zapisane = odczytajJson(zDrogi, readFileSync(join(MODEL, 'drogi.json'), 'utf8'));

if (!zapisane.ok) throw new Error(zapisane.powod);

const { model, drogi } = zapisane.dane;

const naCzesci = (tekst: string): string[] => tekst.split(' ').filter((slowo) => slowo !== '');

interface Zmiany {
  readonly rysunek: number;
  readonly pierwszy: number;
  readonly drugi: number;
  readonly nazwa: number;
  readonly wymiary: number;
}

type Ruch = (e: Ekran, po: Zmiany) => void | Promise<void>;

function naLiczby(dok: string): Zmiany {
  const [rysunek = 0, pierwszy = 0, drugi = 0, nazwa = 0, wymiary = 0] = dok.split('').map(Number);

  return { rysunek, pierwszy, drugi, nazwa, wymiary };
}

const RUCHY = new Map<string, Ruch>(Object.entries({
  Zmieniasz: (e, po) => { e.zmien(wartosc(po)); },
  ZmieniaszPole: (e, { wymiary }) => { e.zmienPole(wymiary); },
  Ciagniesz: (e, po) => { e.ciagnij(wartosc(po)); },
  WracaszNaMiejsce: (e, po) => { e.ciagnij(wartosc(po)); },
  Puszczasz: (e) => { e.pusc(); },
  Przerywasz: (e) => { e.przerwij(); },
  PiszeszNazwe: (e, { nazwa }) => { e.piszNazwe(nazwa); },
  ZatwierdzaszNazwe: (e) => { e.zatwierdzNazwe(); },
  PorzucaszNazwe: (e) => { e.porzucNazwe(); },
  OtwieraszElement: (e) => e.otworz(),
  OtwieraszDrugi: (e) => e.otworz('drugi'),
  WracaszZElementu: (e) => { e.wroc(); },
  AgentZmienia: (e, { rysunek }) => e.agentZmienia(rysunek),
  AgentOtwieraInny: (e) => e.otworz(widac().element === idElementu(e.rodzaj, 'pierwszy') ? 'drugi' : 'pierwszy'),
  AgentCofa: (e) => e.agent('cofnij'),
  AgentPonawia: (e) => e.agent('ponow'),
  Cofasz: (e) => { e.cofnij(); },
  Ponawiasz: (e) => { e.ponow(); },
  CofaszWDymku: (e) => { e.kliknijDymek(); },
  WychodziszIWracasz: (e) => e.otworzPrzykladIWroc(),
} satisfies { readonly [akcja: string]: Ruch }));

const wartosc = ({ rysunek, pierwszy, drugi, wymiary }: Zmiany): number => {
  const { element } = widac();

  if (element === '') return rysunek === wymiary ? 0 : rysunek;

  return element === 'slup' || element === 'EF' ? drugi : pierwszy;
};

class Slownik {
  private readonly znane = new Map<string, string>();
  private readonly odwrotnie = new Map<string, string>();

  nazwij(prawdziwy: string, zModelu: string | undefined): string {
    const stary = this.znane.get(prawdziwy);

    if (stary !== undefined) return stary;

    if (zModelu === undefined || this.odwrotnie.has(zModelu)) return 'dokument, którego model nie zna';
    this.znane.set(prawdziwy, zModelu);
    this.odwrotnie.set(zModelu, prawdziwy);

    return zModelu;
  }
}

beforeEach(bezSerweraIOkna);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('drogi pochodzą z dzisiejszego modelu, a nie z poprzedniego: node .agents/skills/verify-cofanie/model/drogi.mjs', () => {
  expect(createHash('sha256').update(readFileSync(join(MODEL, 'Cofanie.tla'), 'utf8')).digest('hex').slice(0, 16)).toBe(model);
});

const DROG_W_TESCIE = 50;

const porcje = (['belka', 'plyta', 'rama', 'gotowa', 'strop'] as const).flatMap((rodzaj) => {
  const tegoRodzaju = drogi.filter((d) => d.rodzaj === rodzaj);

  return Array.from({ length: Math.ceil(tegoRodzaju.length / DROG_W_TESCIE) }, (_, i) => ({ rodzaj, od: i * DROG_W_TESCIE + 1, tutaj: tegoRodzaju.slice(i * DROG_W_TESCIE, (i + 1) * DROG_W_TESCIE) }));
});

describe('program robi krok w krok to, co model', () => {
  it.each(porcje)('$rodzaj, drogi od $od', async ({ rodzaj, tutaj }) => {
    for (const { kroki } of tutaj) {
      const ekran = new Ekran(rodzaj);
      const slownik = new Slownik();
      slownik.nazwij(widac().dok, '00000');
      const slad: string[] = [];

      for (const krok of kroki) {
        const [akcja = '', oczekiwane = ''] = krok.split(': ');
        const [dok = '', przed = '', po = '', element = '', przyciski = '', pola = ''] = oczekiwane.split('|');
        const ruch = RUCHY.get(akcja);

        if (!ruch) throw new Error(`Test nie zna kroku ${akcja}.`);
        await ruch(ekran, naLiczby(dok));
        slad.push(akcja);
        const w = widac();
        const [wPrzed, wPo] = [naCzesci(przed), naCzesci(po)];

        expect({
          dok: slownik.nazwij(w.dok, dok),
          przed: w.przed.map((d, i) => slownik.nazwij(d, wPrzed[i])),
          po: w.po.map((d, i) => slownik.nazwij(d, wPo[i])),
          element: w.element,
          ekranElementu: w.ekranElementu,
          przyciski: [w.cofnij && 'cofnij', w.ponow && 'ponow', ekran.dymek && 'dymek'].filter(Boolean).join(' '),
          pola: rodzaj === 'gotowa' && w.pola !== null ? `pola ${w.pola}` : '',
        }, slad.join(' > ')).toEqual({ dok, przed: wPrzed, po: wPo, element: idElementu(rodzaj, element), ekranElementu: 'jak w dokumencie', przyciski, pola });
      }
    }
  });
});
