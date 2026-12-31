import { describe, expect, it } from 'vitest';

import { probaModelu, zbudujModel, type Podpora, type Proba, type Projekt } from '../src/index.ts';
import { ruchZniszczenia, type PrzebiegZniszczenia } from '../src/zniszczenie/index.ts';
import { losowe } from '../src/zniszczenie/pekniecie.ts';

import { belkaZmieniona, silaSkupiona, strzemionaCo } from './belki-pekajace.ts';
import { utwierdzona } from './pomoc.ts';

const G = 9.81;

const BELEK = 200;

const BELEK_W_TESCIE = 50;

const los = losowe(20261230);

const miedzy = (a: number, b: number): number => a + (b - a) * los();

const zListy = <T>(lista: readonly T[]): T => lista[Math.floor(los() * lista.length)]!;

function losowePodpory([A, B]: readonly Podpora[], L: number): Podpora[] {
  const uklad = zListy(['swobodna', 'swobodna', 'wspornik', 'ciagla', 'utwierdzona', 'zWspornikiem'] as const);

  switch (uklad) {
    case 'wspornik':
      return [utwierdzona(A!)];
    case 'ciagla':
      return [A!, { ...B!, x: L * miedzy(0.4, 0.6) }, { ...B!, id: 'C', x: L }];
    case 'utwierdzona':
      return [utwierdzona(A!), utwierdzona({ ...B!, x: L })];
    case 'zWspornikiem':
      return [A!, { ...B!, x: L * miedzy(0.65, 0.85) }];
    case 'swobodna':
      return [A!, { ...B!, x: L }];
    default:
      return uklad satisfies never;
  }
}

function losowyPrzekroj(b: number, h: number): Projekt['przekroj'] {
  const ksztalt = h < 400 ? 'prostokat' : zListy(['prostokat', 'teowy', 'dwuteowy', 'skrzynkowy'] as const);

  switch (ksztalt) {
    case 'prostokat':
      return { ksztalt, b, h };
    case 'teowy':
      return { ksztalt, h, bw: b, bf: 2 * b, hf: 120, polka: 'gora' };
    case 'dwuteowy':
      return { ksztalt, h, bw: b, bg: 2 * b, hg: 120, bd: 1.5 * b, hd: 140, skosG: 0, skosD: 40 };
    case 'skrzynkowy':
      return { ksztalt, h, b: b + 200, tw: Math.min(150, b / 2), tg: 120, td: 120, wspornik: 100 };
    default:
      return ksztalt satisfies never;
  }
}

const losowaBelka = (): Projekt => belkaZmieniona((p) => {
  const L = miedzy(1.5, 9);

  const h = Math.round(miedzy(L / 16, L / 6) * 100) * 10;

  const b = Math.round(Math.max(150, h * miedzy(0.35, 0.9)) / 10) * 10;

  p.belka.dlugosc = L;
  p.belka.podpory = losowePodpory(p.belka.podpory, L);
  p.przekroj = losowyPrzekroj(b, h);

  const prety = (id: string, polozenie: 'dol' | 'gora') => ({ id, polozenie, warstwa: 1, liczba: 2 + Math.floor(los() * 4), srednica: zListy([8, 12, 16, 20, 25]), odX: 0, doX: L });

  p.zbrojenie.prety = los() < 0.06 ? [] : [prety('d', 'dol'), prety('g', 'gora')];
  p.zbrojenie.strzemiona = los() < 0.25 ? [] : strzemionaCo(zListy([6, 8, 10]), zListy([80, 120, 200, 300]), L);
  p.obciazenia = los() < 0.5 ? [silaSkupiona(L * miedzy(0.15, 0.95), 50)] : [{ id: 'q', nazwa: 'q', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: L, q1: 20, q2: 20, mimosrod: 0 }];

  if (los() < 0.15) {
    p.obciazenia.push({ id: 'T', nazwa: 'T', dzialanie: 'A', rodzaj: 'skrecajacy', x: L * miedzy(0.3, 0.9), T: 40 });
  }
});

const LUZ_PEKNIECIA_M = 0.13;

function pekaWWskazanymMiejscu({ zniszczenie: z }: Proba, p: PrzebiegZniszczenia): void {
  expect(p.x).toBe(z.rodzaj === 'rysaUkosna' ? z.xSrodka : z.x);

  const glowne = p.pekniecia.find((q) => q.t === 0)!;

  const luz = z.rodzaj === 'rysaSpiralna' ? (z.doX - z.odX) / 2 : LUZ_PEKNIECIA_M;

  expect(Math.abs(glowne.x - p.x)).toBeLessThanOrEqual(luz + 1e-9);
  expect(Math.min(glowne.odX, glowne.doX) - luz).toBeLessThanOrEqual(p.x);
  expect(Math.max(glowne.odX, glowne.doX) + luz).toBeGreaterThanOrEqual(p.x);
}

function czesciNiePrzechodzaPrzezPodloge(p: PrzebiegZniszczenia, h: number): void {
  for (const c of p.czesci) {
    expect(c.ruch.every(Number.isFinite)).toBe(true);
    expect(c.ruch.at(-3)!).toBeGreaterThan(-p.podloga - 0.1 * h - c.srodek.y);
  }
}

function energiaNieRosnie(p: PrzebiegZniszczenia): void {
  const energia = Array.from(p.energia.ruchu, (e, k) => e + p.energia.polozenia[k]! + p.energia.sprezysta[k]!);

  const podniesienieOPolMilimetra = p.czesci.reduce((s, c) => s + c.masa + c.masaObciazenia, 0) * G * 5e-4;

  const luz = 0.03 * Math.max(...p.energia.ruchu) + podniesienieOPolMilimetra;

  let najmniejsza = energia[0]!;

  for (const e of energia.slice(1)) {
    expect(e - najmniejsza).toBeLessThan(luz);
    najmniejsza = Math.min(najmniejsza, e);
  }
}

const NAJWYZEJ_LOSOW = 400;

const SETKI = {
  pierwsza: { zbadanychWczesniej: 0, odLosu: 0, conajmniejDoLosu: 109 },
  druga: { zbadanychWczesniej: 100, odLosu: 109, conajmniejDoLosu: 200 },
} as const;

export function losowePekniecia(ktora: keyof typeof SETKI): void {
  const { zbadanychWczesniej, odLosu, conajmniejDoLosu } = SETKI[ktora];

  describe(`${BELEK} losowych belek: pęka tam, gdzie wskazał silnik, a przebieg jest skończony`, () => {
    const losy = Array.from({ length: NAJWYZEJ_LOSOW }, losowaBelka);

    const mechanizmy = new Set<string>();

    let nr: number = odLosu;

    let zbadane: number = zbadanychWczesniej;

    it.each([1, 2].map((porcja) => zbadanychWczesniej + porcja * BELEK_W_TESCIE))('do belki %i', (doIlu) => {
      for (; zbadane < doIlu && nr < NAJWYZEJ_LOSOW; nr++) {
        const model = zbudujModel(losy[nr]!);

        const w = probaModelu(model, { materialy: 'srednie' });

        if (!w.ok) {
          continue;
        }

        const p = ruchZniszczenia(model, w.proba);

        zbadane++;
        mechanizmy.add(p.mechanizm);
        pekaWWskazanymMiejscu(w.proba, p);
        czesciNiePrzechodzaPrzezPodloge(p, model.geometria.h / 1000);
        energiaNieRosnie(p);
      }

      expect(zbadane).toBe(doIlu);
    });

    it('trafia się co najmniej sześć mechanizmów', () => {
      expect(mechanizmy.size).toBeGreaterThanOrEqual(6);
      expect(nr, 'druga setka zaczyna się tam, gdzie kończy się pierwsza').toBeGreaterThanOrEqual(conajmniejDoLosu);
    });
  });
}
