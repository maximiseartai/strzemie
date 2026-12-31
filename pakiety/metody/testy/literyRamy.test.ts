import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { HAK, p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK, type Obc } from '../../uklady/testy/pomoc.ts';
import { liczbaZUlamka, metodaMacierzowa, metodaPrzemieszczen, prawaStronaNaLiterach, prostyUlamek, ramaNaLiterach, rownaniaPrzemieszczen, silyKoncowe, wartoscSumy, wedlugPrzyczyn, type MetodaPrzemieszczen, type RamaNaLiterach, type SumaLiter } from '../src/index.ts';

const EI = 10_000;

interface Policzona {
  m: MetodaPrzemieszczen;
  rama: RamaNaLiterach;
}

type Proba = { ok: true; policzona: Policzona } | { ok: false; powod: string };

function sprobujNaLiterach(u: Uklad): Proba {
  const zadany = wedlugPrzyczyn(u);
  const m = metodaPrzemieszczen(zadany);

  if (!m.ok) throw new Error(m.powod);

  const wynik = ramaNaLiterach(m.metoda, zadany);

  return wynik.ok ? { ok: true, policzona: { m: m.metoda, rama: wynik.rama } } : wynik;
}

function naLiterach(u: Uklad): Policzona {
  const wynik = sprobujNaLiterach(u);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.policzona;
}

const opis = (s: SumaLiter, { dlugosci, obciazenia }: RamaNaLiterach): string => s.map((q) => `${liczbaZUlamka(q.wspolczynnik)}${q.sztywnosc ? '·EI' : ''}${q.obciazenie === null ? '' : `·${obciazenia[q.obciazenie]!.symbol}`}${q.dlugosc ? `·${dlugosci[q.dlugosc.litera]!.symbol}^${q.dlugosc.potega}` : ''}`).join(' + ');

describe('rama na literach', () => {
  it('jeden węzeł, trzy pręty a, b, c: r₁₁ = 4EI/a + 3EI/c + 3EI/b, a R₁P z tablic', () => {
    const { rama } = naLiterach(uklad({
      wezly: [w('1', 0, 0, UTWIERDZENIE), w('2', 4, 0), w('3', 4, -5, PRZEGUB), w('4', 7, 0), w('5', 7, -5, UTWIERDZENIE)], prety: [p('12', '1', '2'), p('32', '3', '2'), p('24', '2', '4', { koniecDo: HAK }), p('54', '5', '4', { koniecDo: HAK })],
      obciazenia: [{ rodzaj: 'sila', prety: ['12'], x: 2, P: 30 }, { rodzaj: 'momentWezla', wezel: '2', M: 12 }],
    }));

    expect(rama.niewiadome).toEqual([{ co: 'obrot', wezel: '2' }]);
    expect(rama.dlugosci.map((q) => q.wartosc)).toEqual([4, 5, 3]);
    expect(opis(rama.r[0]![0]!, rama)).toBe('4·EI·a^-1 + 3·EI·b^-1 + 3·EI·c^-1');
    expect(opis(rama.wolne[0]!, rama)).toBe('0.125·P·a^1 + -1·M');
  });

  it('ukośny pręt i sprężyna dostają powód zamiast wzoru', () => {
    const ukosna = wedlugPrzyczyn(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 4), w('C', 7, 4, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 5 }] }));
    const m = metodaPrzemieszczen(ukosna);

    expect(m.ok && ramaNaLiterach(m.metoda, ukosna)).toMatchObject({ ok: false, powod: expect.stringContaining('ukośnego') });
  });
});

it('prosty ułamek rozpoznaje 1/3, 5/16 i 11/192, a liczby niewymiernej nie zgaduje', () => {
  expect([1 / 3, -5 / 16, 11 / 192, 7].map((v) => prostyUlamek(v)).map((u) => `${u!.licznik}/${u!.mianownik}`)).toEqual(['1/3', '-5/16', '11/192', '7/1']);
  expect(prostyUlamek(Math.SQRT2)).toBeNull();
  expect(prostyUlamek(0)).toMatchObject({ licznik: 0n });
});

interface Wymiary { a: number; b: number; c: number; d: number }

function portal(rodzaj: number, { a, b, c, d }: Wymiary, wartosci: readonly number[]): Uklad {
  const [P, q, H, M] = wartosci as [number, number, number, number];
  const obciazenia: Obc[] = [{ rodzaj: 'sila', prety: ['BC'], x: b / (rodzaj % 2 === 0 ? 2 : 4), P }, { rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: a, q1: q, q2: q, pochylenie: 90 }, { rodzaj: 'silaWezla', wezel: 'B', P: H, pochylenie: 90 }, { rodzaj: 'momentWezla', wezel: 'C', M }];

  return uklad({
    typy: [{ EI }, { EI: 2 * EI }], wezly: [w('A', 0, 0, rodzaj % 3 === 0 ? PRZEGUB : UTWIERDZENIE), w('B', 0, a), w('C', b, a), w('D', b, a - c, UTWIERDZENIE), w('E', b + d, a, rodzaj % 4 === 0 ? WALEK : undefined)],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2', ...(rodzaj % 5 === 0 && { koniecDo: HAK }) }), p('DC', 'D', 'C'), p('CE', 'C', 'E')], obciazenia,
  });
}

it('wzory z jednych wymiarów są prawdziwe przy innych: r, R, momenty i siły poprzeczne wobec rachunku na liczbach', () => {
  const r = losowe(41);
  const rozne = (): Wymiary => ({ a: r.miedzy(2, 4), b: r.miedzy(4.1, 6), c: r.miedzy(6.1, 8), d: r.miedzy(1, 1.9) });
  const obciazenia = (): number[] => [r.miedzy(5, 40), r.miedzy(2, 12), r.miedzy(5, 20), r.miedzy(5, 30)];

  let odmowy = 0;

  for (let i = 0; i < 40; i++) {
    const wynik = sprobujNaLiterach(portal(i, { a: 3, b: 5, c: 7, d: 1.5 }, [10, 4, 6, 8]));

    if (!wynik.ok) {
      expect(wynik.powod).toContain('przechodzi tu przez węzeł');
      odmowy++;
      continue;
    }

    const { rama: wzory } = wynik.policzona;
    const [wymiary, wartosci] = [rozne(), obciazenia()];
    const { m, rama: inna } = naLiterach(portal(i, wymiary, wartosci));
    const podstaw = { dlugosci: inna.dlugosci, obciazenia: inna.obciazenia };
    const { z } = rownaniaPrzemieszczen(m, ['sily']);
    const { prety } = silyKoncowe(m, ['sily'], z);

    expect(wzory.dlugosci.map((q) => q.symbol), `rama ${i}`).toEqual(inna.dlugosci.map((q) => q.symbol));
    m.r.forEach((wiersz, k) => wiersz.forEach((v, l) => expect(wartoscSumy(wzory.r[k]![l]!, podstaw, EI) / EI, `rama ${i}, r ${k}${l}`).toBeCloseTo(v / EI, 7)));
    m.wolne.sily.forEach((v, k) => expect(wartoscSumy(wzory.wolne[k]!, podstaw, EI), `rama ${i}, R ${k}`).toBeCloseTo(v, 6));

    wzory.prety.forEach((pret, nr) => {
      const L = m.prety[nr]!.L;
      const moment = (k: 'od' | 'do'): number => pret.momenty[k].odRuchu.reduce((s, q, j) => s + wartoscSumy(q, podstaw, EI) * z[j]!, wartoscSumy(pret.momenty[k].odObciazen, podstaw, EI));
      const [od, dokad] = [moment('od'), moment('do')];

      expect(od, `rama ${i}, M ${pret.id}`).toBeCloseTo(prety[nr]!.M.od, 6);
      expect(dokad, `rama ${i}, M ${pret.id}`).toBeCloseTo(prety[nr]!.M.do, 6);

      for (const k of ['od', 'do'] as const) expect(wartoscSumy(pret.poprzecznaOdObciazen[k], podstaw, EI) - (od + dokad) / L, `rama ${i}, T ${pret.id}`).toBeCloseTo(prety[nr]!.T[k], 6);
    });
  }

  expect(odmowy).toBeLessThan(10);
});

const zMacierzy = (u: Uklad, redukcja: boolean) => {
  const zadany = wedlugPrzyczyn(u);
  const m = metodaMacierzowa(zadany, { redukcja });

  if (!m.ok) throw new Error(m.powod);

  const wynik = prawaStronaNaLiterach(m.metoda, zadany, { redukcja });

  if (!wynik.ok) throw new Error(wynik.powod);

  return { m: m.metoda, strona: wynik.strona };
};

const belkaPrzegubowa = (a: number, b: number, [q, P1, P2]: readonly [number, number, number]): Uklad => uklad({
  wezly: [w('1', 0, 0, UTWIERDZENIE), w('2', a, 0), w('3', a + b, 0, WALEK)], prety: [p('12', '1', '2', { koniecDo: HAK }), p('23', '2', '3')],
  obciazenia: [{ rodzaj: 'liniowe', prety: ['12'], x1: 0, x2: a, q1: q, q2: q }, { rodzaj: 'silaWezla', wezel: '2', P: -P1 }, { rodzaj: 'sila', prety: ['23'], x: b / 2, P: P2 }],
});

it('prawa strona układu macierzowego: wzory z belki 4 + 6 m dają wektor P − R₀ belki o innych wymiarach', () => {
  const r = losowe(43);

  for (const redukcja of [true, false]) {
    const { strona: wzory } = zMacierzy(belkaPrzegubowa(4, 6, [5, 7, 9]), redukcja);

    for (let i = 0; i < 10; i++) {
      const [a, b] = [r.miedzy(1, 4), r.miedzy(4.5, 9)];
      const obciazenia = [r.miedzy(1, 20), r.miedzy(1, 40), r.miedzy(1, 40)] as const;
      const { m, strona } = zMacierzy(belkaPrzegubowa(a, b, obciazenia), redukcja);

      wzory.razem.forEach((s, k) => expect(wartoscSumy(s, { dlugosci: strona.dlugosci, obciazenia: strona.obciazenia }, EI), `wiersz ${k}`).toBeCloseTo(m.P[k]! - m.R0.sily[k]!, 6));
    }
  }
});
