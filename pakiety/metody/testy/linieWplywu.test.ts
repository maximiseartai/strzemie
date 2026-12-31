import { describe, expect, it } from 'vitest';
import { policzUklad, type ObciazenieUkladu, type Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { HAK, p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import {
  drogaMetodaSil,
  drogaRownowagi,
  liniaWplywuUkladu,
  odPrzyczyn,
  przesuniecie,
  torPoWierzchu,
  stanOdJedynki,
  wartoscLinii,
  wartoscZObciazen,
  wedlugPrzyczyn,
  wPunkcie,
  type LiniaUkladu,
  type WielkoscLinii,
} from '../src/index.ts';

function linia(u: Uklad, wielkosc: WielkoscLinii, tor: readonly string[] = torPoWierzchu(u)): LiniaUkladu {
  const wynik = liniaWplywuUkladu(u, tor, wielkosc);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.linia;
}

const rzedna = (l: LiniaUkladu, pret: string, x: number): number => {
  const v = wartoscLinii(l, pret, x);

  if (v === null) throw new Error(`Siła nie jedzie po pręcie ${pret}.`);

  return v;
};

const przegub = { obrot: 'wolny' } as const;

describe('belka swobodnie podparta, l = 8 m, przekrój 3 m od A', () => {
  const belka = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 8, 0, WALEK)], prety: [p('AB', 'A', 'B')] });

  it('reakcja maleje od 1 do 0, moment ma szczyt a·b/l, a siła poprzeczna skacze o 1', () => {
    const [R, M, T] = [linia(belka, { co: 'reakcja', wezel: 'A', ruch: 'y' }), linia(belka, { co: 'sila', pret: 'AB', x: 3, sila: 'M' }), linia(belka, { co: 'sila', pret: 'AB', x: 3, sila: 'T' })];

    expect([0, 2, 8].map((x) => rzedna(R, 'AB', x))).toEqual([1, 0.75, 0].map((v) => expect.closeTo(v, 8)));
    expect(M.najwieksza).toMatchObject({ x: 3, wartosc: expect.closeTo((3 * 5) / 8, 7) });
    expect(M.odcinki.map((o) => o.a.slice(2))).toEqual([[0, 0], [0, 0]]);
    expect([T.najmniejsza.wartosc, T.najwieksza.wartosc]).toEqual([expect.closeTo(-3 / 8, 7), expect.closeTo(5 / 8, 7)]);
  });

  it('droga z równowagi: gdy siła stoi za przekrojem, M = V_A·3, a gdy przed nim, M = V_B·5', () => {
    const droga = drogaRownowagi(linia(belka, { co: 'sila', pret: 'AB', x: 3, sila: 'M' }));

    expect(droga!.przedzialy!.map((q) => [q.podpory, q.wyrazy])).toEqual([
      [['B'], [{ symbol: 'V_{B}', ramie: expect.closeTo(5, 9) }]],
      [['A'], [{ symbol: 'V_{A}', ramie: expect.closeTo(3, 9) }]],
    ]);
  });
});

it('wspornik podparty na końcu: R_B = x²(3l − x)/2l³, a M_A z równowagi', () => {
  const l = 6;
  const belka = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', l, 0, WALEK)], prety: [p('AB', 'A', 'B')] });
  const [R, M] = [linia(belka, { co: 'reakcja', wezel: 'B', ruch: 'y' }), linia(belka, { co: 'sila', pret: 'AB', x: 0, sila: 'M' })];

  for (const x of [0, 1, 2.5, 4, 6]) {
    const oczekiwana = (x ** 2 * (3 * l - x)) / (2 * l ** 3);

    expect(rzedna(R, 'AB', x)).toBeCloseTo(oczekiwana, 6);
    expect(rzedna(M, 'AB', x)).toBeCloseTo(oczekiwana * l - x, 5);
  }

  const droga = drogaMetodaSil(R)!;

  expect(droga.zdjete).toEqual([{ co: 'podpora', wezel: 'B', ruch: 'y' }]);
  expect(droga.podstawowa.flatMap((o) => o.a)).toEqual([0, 0, 0, 0]);
  expect(droga.X[0]![0]!.a.map((v, k) => v - R.odcinki[0]!.a[k]!)).toEqual([0, 0, 0, 0].map((v) => expect.closeTo(v, 6)));
});

it('belka utwierdzona z przęsłami 5 i 5 m i wspornikiem 4 m: siła na końcu wspornika daje R_B = −1,371 i R_C = 2,029', () => {
  const belka = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, WALEK), w('C', 10, 0, WALEK), w('D', 14, 0)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')] });
  const naKoncu = (wezel: string) => rzedna(linia(belka, { co: 'reakcja', wezel, ruch: 'y' }), 'CD', 4);

  expect([naKoncu('B'), naKoncu('C'), naKoncu('A')]).toEqual([expect.closeTo(-1.371_428_6, 5), expect.closeTo(2.028_571_4, 5), expect.closeTo(1 + 1.371_428_6 - 2.028_571_4, 5)]);
});

it('dwie belki jedna na drugiej w ciągu przegubowym: linia momentu łamie się w przegubie', () => {
  const gerber = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('G', 4, 0), w('B', 10, 0, WALEK)], prety: [p('AG', 'A', 'G'), p('GB', 'G', 'B', { koniecOd: przegub })] });
  const M = linia(gerber, { co: 'sila', pret: 'AG', x: 0, sila: 'M' });

  expect(M.stopien).toBe(0);
  expect([rzedna(M, 'AG', 4), rzedna(M, 'GB', 0), rzedna(M, 'GB', 3), rzedna(M, 'GB', 6)]).toEqual([-4, -4, -2, 0].map((v) => expect.closeTo(v, 6)));
  expect(drogaRownowagi(M)!.przedzialy!.map((q) => q.wyrazy.length > 0)).toEqual([true, true]);
});

describe('kratownica z pasami równoległymi, 4 pola po 4 m, wysokość 3 m', () => {
  const osiowa = { praca: 'osiowa' } as const;
  const gora = [0, 4, 8, 12, 16].map((x, i) => w(`g${i}`, x, 0, i === 0 ? PRZEGUB : i === 4 ? WALEK : undefined));
  const dol = [2, 6, 10, 14].map((x, i) => w(`d${i}`, x, -3));

  const krata = uklad({
    typy: [{ EI: undefined, EA: 100_000 } as never],
    wezly: [...gora, ...dol],
    prety: [
      ...[0, 1, 2, 3].map((i) => p(`G${i}`, `g${i}`, `g${i + 1}`, osiowa)),
      ...[0, 1, 2].map((i) => p(`D${i}`, `d${i}`, `d${i + 1}`, osiowa)),
      ...[0, 1, 2, 3].flatMap((i) => [p(`L${i}`, `g${i}`, `d${i}`, osiowa), p(`P${i}`, `d${i}`, `g${i + 1}`, osiowa)]),
    ],
  });

  it('siła jedzie po pasie górnym albo dolnym', () => {
    expect(torPoWierzchu(krata)).toEqual(['G0', 'G1', 'G2', 'G3']);
    expect(torPoWierzchu(krata, 'dol')).toEqual(['D0', 'D1', 'D2']);
  });

  it('pas dolny D1 z momentu w g2: N = M/3, krzyżulec z sumy pionowej, a między węzłami linia jest prosta', () => {
    const tor = ['G0', 'G1', 'G2', 'G3'];
    const [D1, L1] = [linia(krata, { co: 'sila', pret: 'D1', x: 0, sila: 'N' }, tor), linia(krata, { co: 'sila', pret: 'L1', x: 0, sila: 'N' }, tor)];
    const wWezlach = (l: LiniaUkladu) => [...tor.map((id) => rzedna(l, id, 0)), rzedna(l, 'G3', 4)];
    const nachylenie = Math.hypot(2, 3) / 3;

    expect(wWezlach(D1)).toEqual([0, 2 / 3, 4 / 3, 2 / 3, 0].map((v) => expect.closeTo(v, 7)));
    expect(rzedna(D1, 'G0', 3)).toBeCloseTo(0.5, 7);
    expect(wWezlach(L1)).toEqual([0, -0.25, 0.5, 0.25, 0].map((v) => expect.closeTo(v * nachylenie, 7)));
  });
});

function losowaRama(r: ReturnType<typeof losowe>): Uklad {
  const [h, l] = [r.miedzy(3, 6), r.miedzy(3, 8)];

  return uklad({
    typy: [{ EI: 10_000 }, { EI: r.miedzy(5000, 40_000) }],
    wezly: [w('A', 0, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('B', r.miedzy(0, 1), h), w('C', l, h), w('D', l, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('E', l + 3, h)],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2', ...(r.los() < 0.3 && { koniecDo: przegub }) }), p('DC', 'D', 'C'), p('CE', 'C', 'E')],
  });
}

describe('losowe ramy', () => {
  it('rzędna to wielkość policzona osobno dla siły 1 w tym miejscu, a droga z metody sił daje tę samą linię', () => {
    const r = losowe(48);
    let niewyznaczalne = 0;

    for (let proba = 0; proba < 60; proba++) {
      const rama = losowaRama(r);
      const przekroj = { pret: r.z(['AB', 'BC', 'DC']), x: r.miedzy(0.3, 2.7) };
      const sila = r.z(['M', 'N'] as const);
      const l = linia(rama, { co: 'sila', ...przekroj, sila });
      const [pret, x] = [r.z(['BC', 'CE']), r.miedzy(0.1, 2.9)];
      const osobno = policzUklad(wedlugPrzyczyn({ ...l.uklad, przypadki: [{ id: 'P', nazwa: '', dzialanie: 'G' }], obciazenia: [{ id: 'o', przypadek: 'P', rodzaj: 'sila', prety: [pret], x, P: 1 }] }));

      if (!osobno.ok) throw new Error(osobno.uwagi[0]!.tresc);

      const skala = Math.max(l.najwieksza.wartosc, -l.najmniejsza.wartosc);
      const wartosc = wPunkcie(odPrzyczyn(osobno, ['sily']), osobno.model.numerPreta.get(przekroj.pret)!, sila, przekroj.x);

      expect(l.tor).toEqual(['BC', 'CE']);
      expect(Math.abs(rzedna(l, pret, x) - wartosc), `próba ${proba}`).toBeLessThan(1e-4 * skala);

      const droga = drogaMetodaSil(l);

      if (!droga) continue;

      niewyznaczalne++;

      for (const [nr, o] of droga.razem.entries()) for (const [k, a] of o.a.entries()) expect(Math.abs(a - l.odcinki[nr]!.a[k]!) * (o.do - o.od) ** k).toBeLessThan(2e-4 * skala);
    }

    expect(niewyznaczalne).toBeGreaterThan(25);
  });

  it('pionowe reakcje sumują się do 1, gdziekolwiek stoi siła', () => {
    const r = losowe(3);

    for (let proba = 0; proba < 20; proba++) {
      const rama = losowaRama(r);
      const [A, D] = (['A', 'D'] as const).map((wezel) => linia(rama, { co: 'reakcja', wezel, ruch: 'y' }));

      for (const x of [0, 1.1, 1.9]) expect(rzedna(A!, 'BC', x) + rzedna(D!, 'BC', x)).toBeCloseTo(1, 6);
    }
  });

  it('linia wpływu przemieszczenia jest linią ugięcia od siły 1 w tym punkcie', () => {
    const r = losowe(12);

    for (let proba = 0; proba < 20; proba++) {
      const rama = losowaRama(r);
      const [a, b] = [r.miedzy(0.5, 2.5), r.miedzy(0.5, 2.5)];
      const przemieszczenie = (pret: string, x: number) => linia(rama, { co: 'przemieszczenie', pret, x, kierunek: 'pionowo' });
      const [wBC, wCE] = [przemieszczenie('BC', a), przemieszczenie('CE', b)];

      expect(rzedna(wBC, 'CE', b) / rzedna(wCE, 'BC', a)).toBeCloseTo(1, 4);
    }
  });
});

it('obciążenie linii wpływu daje ten sam moment co zwykły rachunek', () => {
  const obciazenia: ObciazenieUkladu[] = [
    { id: 'q', przypadek: 'P', rodzaj: 'liniowe', prety: ['BC'], x1: 1, x2: 5, q1: 6, q2: 10 },
    { id: 'P1', przypadek: 'P', rodzaj: 'sila', prety: ['CE'], x: 2, P: 15 },
    { id: 'P2', przypadek: 'P', rodzaj: 'silaWezla', wezel: 'B', P: 20 },
  ];

  const rama = { ...uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, PRZEGUB), w('E', 8, 4)],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('DC', 'D', 'C'), p('CE', 'C', 'E')],
  }), obciazenia };

  const l = linia(rama, { co: 'sila', pret: 'BC', x: 2.5, sila: 'M' });
  const wprost = policzUklad(wedlugPrzyczyn({ ...l.uklad, przypadki: rama.przypadki, obciazenia }));

  if (!wprost.ok) throw new Error(wprost.uwagi[0]!.tresc);

  const wynik = wartoscZObciazen(l, obciazenia)!;

  expect(wynik.skladniki.map((s) => s.P)).toEqual([expect.closeTo(32, 9), 15, 20]);
  expect(wynik.suma).toBeCloseTo(wPunkcie(odPrzyczyn(wprost, ['sily']), 1, 'M', 2.5), 3);
  expect(wartoscZObciazen(l, [{ ...obciazenia[2]!, pochylenie: 90 } as ObciazenieUkladu])).toBeNull();
});

it('linia wpływu przemieszczenia to ugięcie drogi od siły 1 stojącej w szukanym miejscu', () => {
  const dwieBelki = uklad({
    wezly: [w('A', 0, 2, PRZEGUB), w('S', 4, 2), w('B', 5, 2), w('L', 2, 0, trzyma({ x: true, wokolZ: true })), w('s', 4, 0), w('R', 8, 0, WALEK)],
    prety: [p('AS', 'A', 'S'), p('SB', 'S', 'B'), p('Ss', 'S', 's', { koniecOd: HAK, koniecDo: HAK }), p('Ls', 'L', 's'), p('sR', 's', 'R')],
  });

  const wynik = liniaWplywuUkladu(dwieBelki, ['AS', 'SB'], { co: 'przemieszczenie', pret: 'Ls', x: 0.7, kierunek: 'pionowo' });

  if (!wynik.ok) throw new Error(wynik.powod);

  const policzona = wynik.linia;
  const odJedynki = stanOdJedynki(policzona, 'Ls', 0.7)!;
  const { numerPreta } = policzona.wynik.model;
  const najwieksza = Math.abs(policzona.najwieksza.wartosc);

  for (const [pret, x] of [['AS', 1.3], ['AS', 3.6], ['SB', 0.8]] as const) expect(wartoscLinii(policzona, pret, x)! / najwieksza).toBeCloseTo(przesuniecie(odJedynki, numerPreta.get(pret)!, x, 'pionowo') / najwieksza, 6);
});
