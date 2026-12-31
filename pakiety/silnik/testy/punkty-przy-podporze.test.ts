import { describe, expect, it } from 'vitest';

import { nosnoscScinania } from '../src/sgn/scinanie.ts';
import { sladObliczen, type Krok, type Projekt } from '../src/index.ts';

import { liniowe, policz, sila, swobodna } from './pomoc.ts';

const [L, POLOWA_PODPORY] = [6, 0.125];

const [GAMMA, F_YWD] = [1.35, 500 / 1.15];

const kolo = (srednica: number): number => (Math.PI * srednica ** 2) / 4;

const jednaKombinacja = (p: Projekt): void => { p.parametry.gammaGinf = GAMMA; };

const bezStrzemion = (p: Projekt): void => { p.zbrojenie.strzemiona = []; };

const zeStrzemionamiCo = (rozstaw: number) => (p: Projekt): void => {
  p.parametry.cotTheta = 1;
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw }];
};

const krokiWarunku = (w: ReturnType<typeof policz>, id: string): Krok[] => sladObliczen({ ok: true, ...w }, id);

const krok = (w: ReturnType<typeof policz>, id: string, symbol: string): number => krokiWarunku(w, id).find((k) => k.symbol === symbol)?.wynik ?? Number.NaN;

const D = 465;

const zSila = (av: number, P: number, zmien: (p: Projekt) => void = bezStrzemion) => policz(swobodna(L, [sila('P', 'G', POLOWA_PODPORY + av, P)], (p) => {
  jednaKombinacja(p);
  zmien(p);
}));

const przyPodporze = (av: number, P: number): number => GAMMA * P * (1 - (POLOWA_PODPORY + av) / L);

describe('siła skupiona blisko podpory, 6.2.2(6) i 6.2.3(8)', () => {
  it.each([0.3, 0.6, 0.9])('stoi %f m od lica: liczy się tylko jej część a_v/2d', (av) => {
    expect(krok(zSila(av, 60), 'scinanie', 'V_{Ed,red}')).toBeCloseTo((przyPodporze(av, 60) * av * 1e3) / (2 * D), 6);
  });

  it('bliżej niż 0,5d liczy się tak, jakby stała w 0,5d', () => {
    expect(krok(zSila(0.1, 60), 'scinanie', 'V_{Ed,red}')).toBeCloseTo(przyPodporze(0.1, 60) * 0.25, 6);
  });

  it('dalej niż 2d od lica liczy się cała', () => {
    const w = zSila((2 * D) / 1e3 + 0.01, 60);

    expect(krok(w, 'scinanie', 'V_{Ed,red}')).toBeNaN();
    expect(w.jedno('scinanie').wartosc).toBeCloseTo(przyPodporze((2 * D) / 1e3 + 0.01, 60), 6);
  });

  it('przy dwóch kombinacjach zmniejszona siła nie jest mniejsza niż przy jednej, 6.2.2(6)', () => {
    const dwie = policz(swobodna(L, [sila('P', 'G', POLOWA_PODPORY + 0.6, 60)], bezStrzemion));

    const [jedna, obie] = [krok(zSila(0.6, 60), 'scinanie', 'V_{Ed,red}'), krok(dwie, 'scinanie', 'V_{Ed,red}')];

    expect(obie).toBeGreaterThanOrEqual(jedna);
    expect(obie / jedna).toBeLessThan(1.03);
  });

  it('nie wolno jej zmniejszyć, gdy dolne pręty nie są w pełni zakotwione nad podporą, 6.2.3(8)', () => {
    expect(krok(zSila(0.6, 200, zeStrzemionamiCo(50)), 'scinanie', 'V_{Ed,red}')).toBeNaN();
  });

  it.each([[0.4, 50], [0.6, 50], [0.6, 100], [0.8, 75]])('siła %f m od lica, strzemiona co %i mm: zmniejszoną siłę przenoszą te na środkowych trzech czwartych odcinka, 6.2.3(8), wzór (6.19)', (av, rozstaw) => {
    const w = zSila(av, 200, (p) => {
      zeStrzemionamiCo(rozstaw)(p);

      for (const podpora of p.belka.podpory) podpora.zakotwienie = 900;
    });

    const naOdcinku = krok(w, 'scinanie', 'V_{Rd,s,av}');

    const [rozlozone, jedno] = [((2 * kolo(8)) / rozstaw) * 0.75 * av * F_YWD, (2 * kolo(8) * F_YWD) / 1e3];

    const calych = naOdcinku / jedno;

    expect(naOdcinku).toBeLessThanOrEqual(rozlozone + 1e-9);
    expect(naOdcinku).toBeGreaterThan(rozlozone - jedno);
    expect(Math.min(Math.abs(calych - Math.round(calych)), Math.abs(naOdcinku - rozlozone))).toBeLessThan(1e-9);
  });
});

describe('przesunięcie wykresu momentów', () => {
  const { model } = policz(swobodna(L, [liniowe('g', 'G', 20, 0, L)]));

  const sekcja = model.sekcje[0];

  it('bez strzemion równa się wysokości użytecznej, 6.2.2(5)', () => {
    if (!sekcja) throw new Error('Belka nie ma sekcji.');
    const { strzemiona: _, ...bez } = sekcja;

    expect(nosnoscScinania(model, { ...bez, strzemiona: null }, { VEd: 0, MEd: 50, TEd: 0 }).al).toBe(500 - 25 - 8 - 10);
  });
});
