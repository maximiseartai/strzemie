import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, policz, trzyma, uklad, UTWIERDZENIE, w } from '../../uklady/testy/pomoc.ts';
import { katLuku, odksztalconyLuk, odPrzyczyn, przemieszczenieKonca, punktLuku, rozwiazLuk, wedlugPrzyczyn, type KierunekNaLuku, type Luk } from '../src/index.ts';

const KIERUNKI = ['poziomo', 'pionowo', 'obrot'] as const satisfies readonly KierunekNaLuku[];

const cwierc = (zmiany: Partial<Luk>): Luk => ({ promienM: 4, katStopnie: 90, EI: 20_000, wolnyKoniec: 'zBoku', sily: { poziomoKN: 0, pionowoKN: 20, momentKNm: 0 }, podpartyNaKoncu: null, ...zmiany });

const koncowe = (luk: Luk): Record<KierunekNaLuku, number> => {
  const r = rozwiazLuk(luk);

  return { poziomo: przemieszczenieKonca(luk, r, 'poziomo').razyEI / luk.EI, pionowo: przemieszczenieKonca(luk, r, 'pionowo').razyEI / luk.EI, obrot: przemieszczenieKonca(luk, r, 'obrot').razyEI / luk.EI };
};

describe('ćwierć koła, R = 4 m, P = 20 kN, EI = 20 000 kNm²', () => {
  it('utwierdzona u góry, siła w dół: koniec idzie w lewo o PR³/2EI = 32 mm, a w dół o (3π/4 − 2)PR³/EI', () => {
    const { poziomo, pionowo } = koncowe(cwierc({}));

    expect(poziomo).toBeCloseTo(-0.032, 9);
    expect(pionowo).toBeCloseTo(((3 * Math.PI) / 4 - 2) * 0.064, 9);
  });

  it('utwierdzona z boku, siła w prawo na górze: koniec unosi się o PR³/2EI = 32 mm', () => {
    expect(koncowe(cwierc({ wolnyKoniec: 'naGorze', sily: { poziomoKN: 20, pionowoKN: 0, momentKNm: 0 } })).pionowo).toBeCloseTo(-0.032, 9);
  });

  it('podpora na końcu nie puszcza go w swoim kierunku', () => {
    const luk = cwierc({ wolnyKoniec: 'naGorze', sily: { poziomoKN: 20, pionowoKN: 0, momentKNm: 0 }, podpartyNaKoncu: 'pionowo' });

    expect(rozwiazLuk(luk).nadliczbowa!.X).toBeCloseTo((20 * 0.5) / (Math.PI / 4), 9);
    expect(koncowe(luk).pionowo).toBeCloseTo(0, 12);
  });
});

function zLamanej(luk: Luk, ile: number): Record<KierunekNaLuku, number> {
  const wezly = Array.from({ length: ile + 1 }, (_, i) => punktLuku(luk, (katLuku(luk) * i) / ile));
  const podpora = luk.podpartyNaKoncu === null ? undefined : trzyma({ [luk.podpartyNaKoncu === 'poziomo' ? 'x' : 'y']: true });

  const wynik = policz(wedlugPrzyczyn(uklad({
    typy: [{ EI: luk.EI, EA: 1e9 }], wezly: wezly.map((q, i) => w(`n${i}`, q.x, q.y, i === ile ? UTWIERDZENIE : i === 0 ? podpora : undefined)), prety: wezly.slice(1).map((_, i) => p(`p${i}`, `n${i}`, `n${i + 1}`)),
    obciazenia: [{ rodzaj: 'silaWezla', wezel: 'n0', P: luk.sily.pionowoKN }, { rodzaj: 'silaWezla', wezel: 'n0', P: luk.sily.poziomoKN, pochylenie: 90 }, { rodzaj: 'momentWezla', wezel: 'n0', M: luk.sily.momentKNm }],
  })));

  const { ruch } = odPrzyczyn(wynik, ['sily']).stan;

  return { poziomo: ruch[0]!, pionowo: -ruch[1]!, obrot: -ruch[5]! };
}

it('losowe łuki: całka z kątem, całkowanie krzywizny i łamana z 40 prętów dają to samo', () => {
  const r = losowe(29);

  for (let i = 0; i < 24; i++) {
    const luk: Luk = {
      promienM: r.miedzy(2, 8), katStopnie: r.miedzy(30, 180), EI: r.miedzy(5_000, 50_000), wolnyKoniec: r.z(['zBoku', 'naGorze']), podpartyNaKoncu: r.z([null, 'poziomo', 'pionowo']),
      sily: { poziomoKN: r.miedzy(-30, 30), pionowoKN: r.miedzy(-30, 30), momentKNm: r.miedzy(-40, 40) },
    };

    const [calka, lamana, krzywizna] = [koncowe(luk), zLamanej(luk, 40), odksztalconyLuk(luk, rozwiazLuk(luk), 4000)[0]!];
    const skala = Math.max(...KIERUNKI.map((k) => Math.abs(calka[k])));

    for (const k of KIERUNKI) expect(Math.abs(calka[k] - lamana[k]) / skala, `łuk ${i}, ${k}`).toBeLessThan(5e-3);

    expect(Math.abs(krzywizna.u - calka.poziomo) / skala, `łuk ${i}`).toBeLessThan(1e-5);
    expect(Math.abs(krzywizna.v - calka.pionowo) / skala, `łuk ${i}`).toBeLessThan(1e-5);
    expect(Math.abs(krzywizna.obrot - calka.obrot) / skala, `łuk ${i}`).toBeLessThan(1e-5);
  }
});
