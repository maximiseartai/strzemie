import { describe, expect, it } from 'vitest';

import { analizujPlyte, nowaPlyta, sladObliczen, type GrupaPretow, type Projekt } from '../src/index.ts';

import { belkaNaPodporach, liniowe, losowe, policz, przegubowe, swobodna } from './pomoc.ts';

const L = 6;

const skrecajace = (mimosrod: number) => [{ ...liniowe('g', 'G', 10, 0, L), mimosrod }];

const pretyBoczne = (liczba: number): GrupaPretow => ({ id: 'b', polozenie: 'bok', warstwa: 1, liczba, srednica: 12, odX: 0, doX: L });

const pole = (liczba: number, srednica: number): number => (liczba * Math.PI * srednica ** 2) / 4;

const pretyNaObwodzie = (mimosrod: number, zmien: (p: Projekt) => void = () => {}) => policz(swobodna(L, skrecajace(mimosrod), zmien)).jedno('pretyNaObwodzie');

describe('pręty na obwodzie strzemienia przy skręcaniu, 9.2.3(4)', () => {
  const PRZERWA = 500 - 2 * (25 + 8 + 10);

  it('między osiami prętów dolnych i górnych jest 414 mm, a wolno 350 mm', () => {
    expect(pretyNaObwodzie(200)).toMatchObject({ wartosc: PRZERWA, granica: 350, status: 'przekroczone' });
  });

  it('po jednym pręcie w połowie każdego boku dzieli przerwę na dwie', () => {
    const { wartosc, status } = pretyNaObwodzie(200, (p) => { p.zbrojenie.prety.push(pretyBoczne(2)); });

    expect(wartosc).toBeCloseTo(PRZERWA / 2, 6);
    expect(status).toBe('spelnione');
  });

  it('bez pręta w narożu nie wystarczy żaden rozstaw', () => {
    const { status, wytezenie } = pretyNaObwodzie(200, (p) => {
      p.zbrojenie.prety.push(pretyBoczne(2));

      for (const grupa of p.zbrojenie.prety) if (grupa.polozenie === 'gora') grupa.liczba = 1;
    });

    expect(status).toBe('przekroczone');
    expect(wytezenie).toBe(Infinity);
  });

  it('bez skręcania nie dotyczy', () => {
    expect(pretyNaObwodzie(0).status).toBe('nieDotyczy');
  });
});

it('strzemiona półki stoją najdalej co u/8, co szerokość i co wysokość części, która pracuje przy skręcaniu, 9.2.3(3)', () => {
  const [bw, bf, hf] = [300, 900, 150];

  const w = policz(swobodna(L, skrecajace(200), (p) => {
    p.przekroj = { ksztalt: 'teowy', bw, h: 500, bf, hf, polka: 'gora' };
    p.zbrojenie.polki = { srednica: 8, rozstaw: 130, zamkniete: true };
  }));

  const dlaCzesci = (b: number): number => Math.min((2 * (b + hf)) / 8, b, hf);

  const { wartosc, granica } = w.jedno('rozstawPolek');

  expect(wartosc).toBe(130);
  expect([dlaCzesci((bf - bw) / 2), dlaCzesci(bf)]).toContain(granica);
  expect(sladObliczen({ ok: true, ...w }, 'rozstawPolek').at(-1)?.wynik).toBe(granica);
});

it.each([[2, 2, 'spelnione'], [2, 1, 'przekroczone'], [1, 2, 'przekroczone']] as const)('strzemię zagina się wokół pręta w każdym narożu, 8.5(1) i 9.2.2(2): %i na dole i %i na górze, %s', (dol, gora, status) => {
  const w = policz(swobodna(L, [liniowe('g', 'G', 1, 0, L)], (p) => {
    for (const grupa of p.zbrojenie.prety) grupa.liczba = grupa.polozenie === 'dol' ? dol : gora;
  }));

  expect(w.jedno('pretyWNarozach')).toMatchObject({ wartosc: Math.min(dol, gora), granica: 2, status });
});

describe('dolne pręty doprowadzone do podpory pośredniej, 9.2.1.5', () => {
  const [SRODKOWA, POLOWA_PODPORY, FI] = [5, 0.125, 20];

  const zKoncem = (zaLicem_mm: number, dochodzacych: number) => policz(belkaNaPodporach([0, SRODKOWA, 10], 10, [liniowe('g', 'G', 10, 0, 10)], (p) => {
    const doPodpory = SRODKOWA - POLOWA_PODPORY + zaLicem_mm / 1e3;

    const [zaPodpora, wLewym] = [{ polozenie: 'dol', warstwa: 1, srednica: FI, odX: SRODKOWA - 1, doX: 10 }, { polozenie: 'dol', warstwa: 1, srednica: FI, odX: 0 }] as const;

    p.zbrojenie.prety = [
      ...p.zbrojenie.prety.filter(({ polozenie }) => polozenie === 'gora'),
      { ...wLewym, id: 'd1', liczba: dochodzacych, doX: doPodpory }, { ...wLewym, id: 'd2', liczba: 4 - dochodzacych, doX: SRODKOWA - 1 }, { ...zaPodpora, id: 'd3', liczba: 4, odX: SRODKOWA + POLOWA_PODPORY - zaLicem_mm / 1e3 },
    ];
  })).jedno('doprowadzeniePretow');

  it('liczą się te, które wchodzą za lico na 10 średnic', () => {
    expect(zKoncem(10 * FI, 2).wartosc).toBeCloseTo(pole(2, FI) / 100, 6);
    expect(zKoncem(10 * FI - 1, 2).wartosc).toBe(0);
  });

  it('wystarcza jedna czwarta prętów z przęsła, 9.2.1.4(1)', () => {
    const { granica, wytezenie } = zKoncem(10 * FI, 1);

    expect(granica).toBeCloseTo(pole(4, FI) / 4 / 100, 6);
    expect(wytezenie).toBeCloseTo(1, 9);
  });
});

const doPodpory = (lewe: number, prawe: number) => {
  const wynik = analizujPlyte({
    ...nowaPlyta(), belka: { dlugosc: 8, podpory: przegubowe([0, 4, 8]) },
    zbrojenie: {
      ...nowaPlyta().zbrojenie, prety: [
        { id: 'l', polozenie: 'dol', srednica: 8, rozstaw: 200, odX: 0, doX: lewe }, { id: 'p', polozenie: 'dol', srednica: 8, rozstaw: 200, odX: prawe, doX: 8 },
        { id: 'g', polozenie: 'gora', srednica: 8, rozstaw: 200, odX: 0, doX: 8 },
      ],
    },
  });

  return wynik.ok ? wynik.analiza.sprawdzenia.find(({ id }) => id === 'plyta-doprowadzeniePretow') : undefined;
};

describe('dolne pręty płyty doprowadzone do podpory pośredniej, 9.2.1.5 i 9.3.1.2(1)', () => {
  it('oba przęsła wchodzą za swoje lico na 10 średnic', () => {
    expect(doPodpory(3.875 + 0.08, 4.125 - 0.08)?.wytezenie).toBeCloseTo(0.5, 9);
  });

  it.each([['lewe', 3, 4.125 - 0.08], ['prawe', 3.875 + 0.08, 5]])('pręty jednego przęsła nie zastąpią tych z drugiego: za krótkie %s', (_, lewe, prawe) => {
    expect(doPodpory(lewe, prawe)).toMatchObject({ status: 'przekroczone', x: 4, wartosc: 0 });
  });
});

type Dolne = Pick<GrupaPretow, 'odX' | 'doX' | 'liczba'>;

const doPosredniej = (osie: number[], dolne: readonly Dolne[]) => policz(belkaNaPodporach(osie, osie.at(-1) ?? 0, [liniowe('g', 'G', 10, 0, osie.at(-1) ?? 0)], (p) => {
  p.zbrojenie.prety = [...p.zbrojenie.prety.filter(({ polozenie }) => polozenie === 'gora'), ...dolne.map((d, i): GrupaPretow => ({ ...d, id: `d${i}`, polozenie: 'dol', warstwa: 1, srednica: 16 }))];
})).jedno('doprowadzeniePretow');

describe('pręt należy do przęsła, w które wchodzi na długość zakotwienia, 9.2.1.5', () => {
  it('w losowych belkach prętów, które kończą się w przęśle, nie zastępują pręty sąsiada, choćby wystawały za lico', () => {
    const { miedzy, z } = losowe(921);

    for (let i = 0; i < 60; i++) {
      const [lewe, prawe] = [miedzy(3, 7), miedzy(3, 7)];

      const [koniec, wystaje] = [lewe - miedzy(0.6, 1.5), miedzy(0, 0.15)];

      const [krotkie, sasiada] = [{ odX: 0, doX: koniec, liczba: z([2, 3, 4]) }, { odX: lewe - 0.125 - wystaje, doX: lewe + prawe, liczba: 4 }];

      expect(doPosredniej([0, lewe, lewe + prawe], [krotkie, sasiada]), `belka ${i}`).toMatchObject({ status: 'przekroczone', wartosc: 0, x: lewe });
    }
  });

  it('pręt przez obie strony podpory i pręt połączony na zakład należą do obu przęseł', () => {
    expect(doPosredniej([0, 5, 10], [{ odX: 0, doX: 10, liczba: 4 }]).wytezenie).toBeCloseTo(0.25, 9);
    expect(doPosredniej([0, 5, 10], [{ odX: 0, doX: 5.2, liczba: 4 }, { odX: 3.8, doX: 10, liczba: 4 }]).status).not.toBe('przekroczone');
  });
});
