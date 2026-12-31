import { describe, expect, it } from 'vitest';
import { wymagane } from '@strzemie/silnik/wspolne';
import { policzTex } from '../../silnik/testy/policz-tex.ts';
import { czestotliwoscHz } from '../src/drgania.ts';
import { krokiPreta } from '../src/pret-kroki.ts';
import { sprawdzeniaPreta, sprawdzenieDrgan } from '../src/pret-sprawdzenia.ts';
import { policzPret, type PretStalowy } from '../src/pret.ts';
import { przekrojStalowy } from '../src/przekroj-stalowy.ts';
import { przekrojDwuteowy } from '../src/przekroj.ts';
import { nosnoscPodSila } from '../src/sila-skupiona.ts';

const UKB_533_210_92 = { hw: 501.9, tw: 10.1, bf: 209.3, tf: 15.6, fy: 275 } as const;

const nosnosc = (szerokosc: number, miejsce: 'przeslo' | { odKonca: number }): number => nosnoscPodSila({ ...UKB_533_210_92, docisk: szerokosc, miejsce }).FRdN;

describe('środnik pod siłą skupioną, PN-EN 1993-1-5, rozdział 6', () => {
  it('SCI P364, przykład 2: oparcie 50 mm na końcu bez żebra, 6.4(1), 6.5(3)', () => {
    const w = nosnoscPodSila({ ...UKB_533_210_92, docisk: 50, miejsce: { odKonca: 0 } });

    expect(w.kF).toBeCloseTo(2.6, 2);
    expect(w.Fcr / 1e3 / 1009).toBeCloseTo(1, 2);
    expect(w.m1).toBeCloseTo(20.72, 2);
    expect(w.m2).toBeCloseTo(20.7, 1);
    expect(w.ly).toBeCloseTo(150.29, 1);
    expect(w.lambda).toBeCloseTo(0.64, 2);
    expect(w.chi).toBeCloseTo(0.78, 2);
    expect(w.FRdN / 1e3 / 324).toBeCloseTo(1, 2);
    expect(269.5e3 / w.FRdN).toBeCloseTo(0.83, 2);
  });

  it('6.1(4): ta sama siła w przęśle ma większą nośność niż przy samym końcu, a szersze oparcie nigdy nie szkodzi', () => {
    const szerokosci = [0, 25, 50, 100, 200, 300, 500];

    for (const docisk of szerokosci) expect(nosnosc(docisk, 'przeslo')).toBeGreaterThan(nosnosc(docisk, { odKonca: 0 }));

    for (const miejsce of ['przeslo', { odKonca: 0 }, { odKonca: 150 }] as const) {
      const kolejne = szerokosci.map((d) => nosnosc(d, miejsce));
      expect(kolejne).toEqual(kolejne.toSorted((a, b) => a - b));
    }
  });
});

const KNM = 1e6;

function belka(przekroj: string, { q, L, ...reszta }: { q: number; L: number } & Partial<PretStalowy>): PretStalowy {
  return {
    przekroj: wymagane(przekrojStalowy(przekroj) ?? undefined, przekroj), gatunek: 'S235', dlugoscM: L, ktoTrzyma: { rodzaj: 'plyta' }, obciazenieNa: 'os', metoda: 'walcowane', wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: ['widelki', 'widelki'],
    zestawy: [{
      nazwa: 'Z', podpory: [{ xM: 0, reakcjaKN: (q * L) / 2, naKoncu: true }, { xM: L, reakcjaKN: (q * L) / 2, naKoncu: true }],
      przedzialy: [{ odM: 0, dlugoscM: L, sily: { N: [], Vz: [(q * L) / 2, -q], Vy: [], My: [0, (q * L) / 2, -q / 2], Mz: [], T: [] } }],
    }], ...reszta,
  };
}

const UGIECIE = { mm: 5, graniczneMm: 24, xM: 3, mianownik: 250 } as const;

const docisk = (p: PretStalowy) => sprawdzeniaPreta(p, policzPret(p), UGIECIE).find((s) => s.id === 'stal-docisk');

describe('nacisk podpory i siły skupionej w całym pręcie', () => {
  it('6.6(1): nad podporą liczy się reakcja, żebro zdejmuje warunek, a wąskie oparcie go zaostrza', () => {
    const p = belka('IPE 300', { q: 40, L: 6 });
    const waskie = docisk({ ...p, oparcie: { szerokoscMm: 20 } });

    expect(docisk(p)?.wartosc).toBeCloseTo(120, 6);
    expect(waskie?.wytezenie).toBeGreaterThan(docisk(p)?.wytezenie ?? Infinity);
    expect(docisk({ ...p, oparcie: 'zebra' })).toBeUndefined();
  });

  it('7.2(1): siła w środku przęsła dodaje się do momentu, η₂ + 0,8 η₁ ≤ 1,4', () => {
    const [P, L] = [200, 6];
    const polowa = { dlugoscM: L / 2 } as const;
    const p = belka('IPE 300', { q: 0, L, zestawy: [{ nazwa: 'P', przedzialy: [{ odM: 0, ...polowa, sily: { N: [], Vz: [P / 2], Vy: [], My: [0, P / 2], Mz: [], T: [] } }, { odM: L / 2, ...polowa, sily: { N: [], Vz: [-P / 2], Vy: [], My: [(P * L) / 4, -P / 2], Mz: [], T: [] } }] }] });
    const { WelY, h, b, tw, tf } = { ...przekrojDwuteowy('IPE 300') };
    const FRd = nosnoscPodSila({ hw: (h ?? 0) - 2 * (tf ?? 0), tw: tw ?? 0, bf: b ?? 0, tf: tf ?? 0, fy: 235, docisk: 100, miejsce: 'przeslo' }).FRdN;

    expect(docisk(p)?.wytezenie).toBeCloseTo(((P * 1e3) / FRd + (0.8 * ((P * L) / 4) * KNM) / ((WelY ?? 0) * 235)) / 1.4, 6);
  });

  it('każdy krok obu warunków liczy się z podstawionych liczb: 6.2(1), 6.4(2), 6.5(1), 6.5(2)', () => {
    for (const nazwa of ['IPE 300', 'HEA 1000', 'UPE 200', 'RP 200x100x5']) {
      for (const naKoncu of [true, false]) {
        const p = belka(nazwa, { q: 30, L: 14 });
        const [z] = p.zestawy;
        const zmieniony = { ...p, zestawy: [{ ...wymagane(z, 'zestaw'), podpory: [{ xM: 0, reakcjaKN: 210, naKoncu }] }] };
        const ugiecie = { ...UGIECIE, drgania: { prawieStaleMm: 20, publiczny: true } };
        const wynik = policzPret(zmieniony);
        const grupy = krokiPreta(zmieniony, wynik, ugiecie, [{ id: 'stal-docisk' }, { id: 'stal-drgania' }]).filter((g) => g.id !== 'przekroj');

        expect(grupy.map((g) => g.id)).toEqual(['stal-docisk', 'stal-drgania']);

        for (const k of grupy.flatMap((g) => g.kroki)) expect(Math.abs(policzTex(k.podstawienie) - k.wynik), `${nazwa}: ${k.symbol} = ${k.podstawienie}, zapisano ${k.wynik}`).toBeLessThanOrEqual(Math.max(0.01 * Math.abs(k.wynik), 0.006));
      }
    }
  });
});

const drgania = (prawieStaleMm: number, dlugoscM: number, publiczny = true) => sprawdzenieDrgan({ prawieStaleMm, publiczny }, dlugoscM)[0];

describe('drgania stropu, NA.24', () => {
  it('częstotliwość z ugięcia jest taka jak ze wzoru na belkę swobodną, π/2 · √(EI/(m·L⁴))', () => {
    const [EI, q, L] = [210e6 * 8.356e-5, 12, 9];
    const w = (5 * q * L ** 4) / (384 * EI);

    expect(czestotliwoscHz(1000 * w)).toBeCloseTo((Math.PI / 2) * Math.sqrt((EI * 9.81) / (q * L ** 4)), 6);
  });

  it('5 Hz obowiązuje dopiero w pomieszczeniu publicznym ponad 12 m, gdy ugięcie przekracza 10 mm', () => {
    expect(drgania(20, 14)).toMatchObject({ status: 'przekroczone', granica: 5 });
    expect(drgania(11, 14)).toMatchObject({ granica: 5 });
    expect(drgania(11, 14)?.status).not.toBe('przekroczone');
    expect([drgania(9, 14), drgania(20, 11), drgania(20, 14, false)].map((s) => s?.status)).toEqual(['nieDotyczy', 'nieDotyczy', 'nieDotyczy']);
  });
});
