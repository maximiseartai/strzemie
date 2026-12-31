import { describe, expect, it } from 'vitest';
import { losowe } from './pomoc.ts';
import { ostatni, wymagane } from '../src/wymagane.ts';
import { sprawdzDroge, wszystkieZDrogi } from './sprawdz-droge.ts';
import {
  krokiUplastycznienia, Liczba, momentPrzekroju, PROFILE, przekrojKlockow, rdzenieOdPlastycznego, rdzenSprezysty, sigmaUplastyczniona, uplastycznienie, wskaznikPlastyczny,
  type Klocek, type KsztaltKlocka, type PrzekrojKlockow, type Uplastycznienie,
} from '../src/index.ts';

const klocek = (ksztalt: KsztaltKlocka, x = 0, y = 0, reszta: Partial<Klocek> = {}): Klocek => ({ id: `${ksztalt.rodzaj} ${x} ${y}`, ksztalt, x, y, obrot: 0, odbity: false, odjety: false, ...reszta });

const prostokat = (b: number, h: number, x = 0, y = 0, reszta: Partial<Klocek> = {}): Klocek => klocek({ rodzaj: 'prostokat', b, h }, x, y, reszta);

interface Policzony {
  p: PrzekrojKlockow;
  u: Uplastycznienie;
}

const zKlockow = (klocki: readonly Klocek[]): PrzekrojKlockow => wymagane(przekrojKlockow(klocki), 'przekrój');

function policz(klocki: readonly Klocek[]): Policzony {
  const p = zKlockow(klocki);
  const w = uplastycznienie(p);

  if (!w.ok) throw new Error(w.powod);

  return { p, u: w.wynik };
}

const polowaPrzekatnej = Math.SQRT1_2 * 100;

describe('moment graniczny ze wzorów zamkniętych', () => {
  it.each([
    ['prostokąt: bh²/4', [prostokat(80, 200)], (80 * 200 ** 2) / 4, 1.5],
    ['koło: d³/6', [klocek({ rodzaj: 'kolo', d: 120 })], 120 ** 3 / 6, 16 / (3 * Math.PI)],
    ['romb z obróconego kwadratu', [prostokat(100, 100, 0, 0, { obrot: 45 })], (2 * polowaPrzekatnej ** 3) / 3, 2],
    ['trójkąt: (2 − √2)·bh²/6', [klocek({ rodzaj: 'trojkat', b: 90, h: 150, wierzcholek: 45 })], ((2 - Math.SQRT2) * 90 * 150 ** 2) / 6, 4 * (2 - Math.SQRT2)],
    ['rura prostokątna: różnica dwóch prostokątów', [prostokat(120, 200), prostokat(80, 140, 0, 0, { odjety: true })], (120 * 200 ** 2 - 80 * 140 ** 2) / 4, null],
    ['dwuteownik z blach', [prostokat(200, 20, 0, 140), prostokat(10, 260), prostokat(200, 20, 0, -140)], 200 * 20 * 280 + (10 * 260 ** 2) / 4, null],
  ] as const)('%s', (_, klocki, Wpl, k) => {
    const { u } = policz(klocki);

    expect(u.WplCm3 * 1e3).toBeCloseTo(Wpl, 2);

    if (k !== null) expect(u.wspolczynnikKsztaltu).toBeCloseTo(k, 6);
  });

  it('teownik: oś plastyczna dzieli pole na pół i leży w innym miejscu niż środek ciężkości', () => {
    const { u } = policz([prostokat(40, 200, 0, 100), prostokat(160, 30, 0, -15)]);
    const wSrodniku = (40 * 200 - 160 * 30) / 2 / 40;

    expect(u.osPlastycznaMm).toBeCloseTo(wSrodniku, 6);
    expect(u.osSprezystaMm).toBeCloseTo((40 * 200 * 100 - 160 * 30 * 15) / (40 * 200 + 160 * 30), 6);
    expect(u.WplCm3 * 1e3).toBeCloseTo((40 * (200 - wSrodniku) ** 2) / 2 + (40 * wSrodniku ** 2) / 2 + 160 * 30 * (wSrodniku + 15), 2);
  });
});

describe('wskaźnik plastyczny z tablic kształtowników', () => {
  it.each([['IPE 300', 628.4], ['HEB 200', 642.5], ['HEA 300', 1383], ['I 300', 762], ['C 200', 228], ['RK 100x100x5', 66.4], ['RO 114.3x5', 59.8]] as const)('%s ma w tablicach %d cm³', (nazwa, Wpl) => {
    const policzony = wskaznikPlastyczny(wymagane(PROFILE.get(nazwa), nazwa));

    expect(wymagane(policzony, `wskaźnik ${nazwa}`) / Wpl).toBeCloseTo(1, 2);
  });

  it('kątownik zgina się na ukos, więc jednej liczby nie ma', () => {
    expect(wskaznikPlastyczny(wymagane([...PROFILE.values()].find((q) => q.seria === 'LR'), 'kątownik'))).toBeNull();
  });
});

const PASKOW = 20_000;

function zPaskow(szerokosc: (y: number) => number, od: number, dokad: number, sigma: (y: number) => number): { N: number; MKNm: number; najwiekszaSila: number } {
  const dy = (dokad - od) / PASKOW;

  return Array.from({ length: PASKOW }, (_, i) => od + (i + 0.5) * dy).reduce((s, y) => {
    const dN = szerokosc(y) * dy * sigma(y);

    return { N: s.N + dN, MKNm: s.MKNm - (dN * y) / 1e6, najwiekszaSila: s.najwiekszaSila + Math.abs(dN) };
  }, { N: 0, MKNm: 0, najwiekszaSila: 0 });
}

describe('strefa sprężysta', () => {
  it.each([1, 1.1, 1.25, 1.4, 1.49])('prostokąt przy M = %d·M_el ma strefę h·√(3 − 2M/M_el)', (razy) => {
    const { p, u } = policz([prostokat(100, 240)]);
    const r = wymagane(rdzenSprezysty(p, u, 235, razy * momentPrzekroju(u.WelCm3, 235)), 'strefa sprężysta');

    expect(r.doMm - r.odMm).toBeCloseTo(240 * Math.sqrt(3 - 2 * razy), 4);
  });

  it('do M_el cały przekrój jest sprężysty, przy M₀ nie zostaje nic, a więcej się nie da', () => {
    const { p, u } = policz([prostokat(100, 240)]);
    const [Mel, M0] = [momentPrzekroju(u.WelCm3, 235), momentPrzekroju(u.WplCm3, 235)];

    expect(rdzenSprezysty(p, u, 235, Mel / 2)).toMatchObject({ odMm: -120, doMm: 120, polowaMm: 240 });
    expect(rdzenSprezysty(p, u, 235, M0)).toMatchObject({ odMm: u.osPlastycznaMm, doMm: u.osPlastycznaMm });
    expect(rdzenSprezysty(p, u, 235, 1.001 * M0)).toBeNull();
  });

  it('cały przebieg od M₀ do M_el zgadza się z wzorem na strefę prostokąta', () => {
    const { p, u } = policz([prostokat(100, 240)]);
    const rdzenie = rdzenieOdPlastycznego(p, u, 12);

    expect(rdzenie.at(0)).toMatchObject({ udzialM0: 1, odMm: u.osPlastycznaMm, doMm: u.osPlastycznaMm });
    expect(ostatni(rdzenie, 'rdzeń').udzialM0).toBeCloseTo(2 / 3, 9);

    for (const { udzialM0, odMm, doMm } of rdzenie) expect(doMm - odMm).toBeCloseTo(240 * Math.sqrt(3 * (1 - udzialM0)), 4);
  });

  it('losowe teowniki, trapezy i koła: naprężenia z tą strefą, zebrane z cienkich pasków, dają N = 0 i zadany moment', () => {
    const r = losowe(11);

    const ksztalty = Array.from({ length: 30 }, (_, i) => {
      const [b1, b2, h1, h2] = [r.miedzy(20, 200), r.miedzy(20, 200), r.miedzy(20, 200), r.miedzy(20, 200)];

      if (i % 3 === 0) return { klocki: [prostokat(b1, h1, 0, h1 / 2), prostokat(b2, h2, 0, -h2 / 2)], szerokosc: (y: number) => (y > 0 ? b1 : b2), od: -h2, dokad: h1 };

      if (i % 3 === 1) return { klocki: [klocek({ rodzaj: 'wielokat', punkty: [{ x: -b1 / 2, y: 0 }, { x: b1 / 2, y: 0 }, { x: b2 / 2, y: h1 }, { x: -b2 / 2, y: h1 }] }, 0, h1 / 2)], szerokosc: (y: number) => b1 + ((b2 - b1) * y) / h1, od: 0, dokad: h1 };

      return { klocki: [klocek({ rodzaj: 'kolo', d: b1 })], szerokosc: (y: number) => Math.sqrt(Math.max(b1 ** 2 - 4 * y ** 2, 0)), od: -b1 / 2, dokad: b1 / 2 };
    });

    for (const { klocki, szerokosc, od, dokad } of ksztalty) {
      const { p, u } = policz(klocki);
      const [f, znak] = [r.miedzy(100, 500), r.z([1, -1])];
      const MKNm = znak * momentPrzekroju(u.WelCm3 + (u.WplCm3 - u.WelCm3) * r.miedzy(0.02, 0.98), f);
      const zebrane = zPaskow(szerokosc, od, dokad, sigmaUplastyczniona(wymagane(rdzenSprezysty(p, u, f, MKNm), 'strefa sprężysta'), f, MKNm));

      expect(Math.abs(zebrane.N) / zebrane.najwiekszaSila).toBeLessThan(1e-3);
      expect(zebrane.MKNm / MKNm).toBeCloseTo(1, 3);
    }
  });
});

it('przekrój niesymetryczny i klocki, które na siebie zachodzą, dostają powód zamiast liczby', () => {
  expect(uplastycznienie(zKlockow([prostokat(20, 200, 0, 100), prostokat(100, 20, 60, 10)]))).toEqual({ ok: false, powod: 'ukosnie' });
  expect(uplastycznienie(zKlockow([prostokat(20, 200), prostokat(100, 20)]))).toEqual({ ok: false, powod: 'zachodza' });
});

it('ceownik ma tylko poziomą oś symetrii i to wystarcza', () => {
  const { u } = policz([prostokat(80, 20, 40, 110), prostokat(10, 200, 5, 0), prostokat(80, 20, 40, -110)]);

  expect(u.WplCm3 * 1e3).toBeCloseTo(80 * 20 * 220 + (10 * 200 ** 2) / 4, 2);
});

const STAL = { rodzaj: 'stal', E: 210, nu: 0.3, f: 235 } as const;

it('kroki prowadzą od pierwszego włókna do całego przekroju', () => {
  expect(krokiUplastycznienia({ klocki: [prostokat(100, 200)], material: STAL }).map((k) => [k.symbol, Number(k.wynik.toFixed(3))])).toEqual([
    ['W_{el}', 666.667], ['M_{el}', 156.667], ['z_{pl}', 10], ['W_{pl}', 1000], ['M_0', 235], ['k', 1.5],
  ]);
});

it('każda liczba w krokach zna swoje źródła: świecą dokładnie te wymiary, które ją zmieniają', () => {
  const r = losowe(31);

  for (let i = 0; i < 12; i++) {
    const [h1, h2] = [r.miedzy(40, 200), r.miedzy(20, 80)];
    const przekroj = { klocki: [prostokat(r.miedzy(20, 60), h1, 0, h1 / 2), prostokat(r.miedzy(80, 200), h2, 0, -h2 / 2)], material: { ...STAL, f: r.miedzy(100, 400) } };

    const { par, zapomniane, naDarmo } = sprawdzDroge(przekroj, (d) => {
      const kroki = krokiUplastycznienia(d);

      return { liczby: wszystkieZDrogi(kroki.map((k) => Liczba.zKroku(k))), miejsce: '' };
    });

    expect({ zapomniane, naDarmo }).toEqual({ zapomniane: [], naDarmo: [] });
    expect(par).toBeGreaterThan(20);
  }
});
