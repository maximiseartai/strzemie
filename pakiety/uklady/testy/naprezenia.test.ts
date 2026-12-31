import { describe, expect, it } from 'vitest';
import {
  najwiekszeNaprezenie, najwiekszeNaprezenieTu, najwiekszeNaprezenieWKombinacjach, najwiekszeNaprezenieWKombinacjachTu, miejscePreta, ramaWKombinacjach, silyWMiejscu, stanKombinacjiRamy, stanTeraz, type WplywSil,
} from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';
import { p, policz, PRZEGUB, uklad, w, WALEK } from './pomoc.ts';

const [B, H] = [0.2, 0.4];

const NA_MPA = 1e-3;

const [A, W, WBOK] = [B * H, (B * H ** 2) / 6, (H * B ** 2) / 6];

const wplyw = (dol: 1 | -1, lewo: 1 | -1): WplywSil => ({ N: NA_MPA / A, M: (dol * NA_MPA) / W, Mbok: (lewo * NA_MPA) / WBOK });

const NAROZA = [wplyw(1, 1), wplyw(1, -1), wplyw(-1, 1), wplyw(-1, -1)];

describe('największe naprężenie w pręcie', () => {
  const [L, Q, P] = [5, 18, 90];

  const belka = policz(uklad({
    wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('AB', 'A', 'B')],
    obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: L, q1: Q, q2: Q }, { rodzaj: 'silaWezla', wezel: 'B', P, pochylenie: 90 }],
  }));

  it('belka rozciągana i zginana: P/A + qL²/8W na dole w środku', () => {
    const { mpa, x } = najwiekszeNaprezenie(belka, stanTeraz(belka), 0, NAROZA);

    expect(mpa).toBeCloseTo(NA_MPA * (P / A + (Q * L ** 2) / (8 * W)), 9);
    expect(x).toBeCloseTo(L / 2, 6);
  });

  it('w jednej czwartej: siły z równowagi odciętej części i naprężenie z nich', () => {
    const r = ramaWKombinacjach(belka.model.uklad);

    if (!r.ok) throw new Error(r.uwagi[0]!.tresc);

    const miejsce = miejscePreta(r, 0, L / 4);
    const sily = silyWMiejscu(belka, stanTeraz(belka), miejsce);

    expect(sily.N).toBeCloseTo(P, 9);
    expect(sily.V).toBeCloseTo((Q * L) / 4, 9);
    expect(sily.M).toBeCloseTo((3 * Q * L ** 2) / 32, 9);
    expect(najwiekszeNaprezenieTu(belka, stanTeraz(belka), miejsce, NAROZA).mpa).toBeCloseTo(NA_MPA * (P / A + (3 * Q * L ** 2) / (32 * W)), 9);
  });

  it('losowe ramy: żaden z 60 przekrojów każdego pręta nie ma większego', () => {
    for (let ziarno = 1; ziarno <= 15; ziarno++) {
      const r = ramaWKombinacjach(losowaRama(ziarno));

      if (!r.ok) throw new Error(`ziarno ${ziarno}`);

      const stan = stanTeraz(r.rama);

      r.rama.model.prety.forEach(({ L: dlugosc }, nr) => {
        const naj = Math.abs(najwiekszeNaprezenie(r.rama, stan, nr, NAROZA).mpa);

        for (let i = 0; i <= 60; i++) expect(Math.abs(najwiekszeNaprezenieTu(r.rama, stan, miejscePreta(r, nr, (dlugosc * i) / 60), NAROZA).mpa), `ziarno ${ziarno}, pręt ${nr}`).toBeLessThanOrEqual(naj + 1e-9);
      });
    }
  });

  it('losowe ramy, wszystkie kombinacje: naprężenie zgadza się ze swoją kombinacją i nie przebija go żaden z 40 przekrojów', () => {
    for (let ziarno = 1; ziarno <= 6; ziarno++) {
      const r = ramaWKombinacjach(losowaRama(ziarno, { przechyl: 'norma' }));

      if (!r.ok) throw new Error(`ziarno ${ziarno}`);

      const nr = ziarno % r.rama.model.prety.length;
      const { L: dlugosc } = r.rama.model.prety[nr]!;
      const naj = najwiekszeNaprezenieWKombinacjach(r, 'sgn', nr, NAROZA);

      expect(najwiekszeNaprezenieTu(r.rama, stanKombinacjiRamy(r, naj.kombinacja), naj, NAROZA).mpa, `ziarno ${ziarno}`).toBeCloseTo(naj.mpa, 9);

      for (let i = 0; i <= 40; i++) {
        const tu = najwiekszeNaprezenieWKombinacjachTu(r, 'sgn', miejscePreta(r, nr, (dlugosc * i) / 40), NAROZA);

        expect(Math.abs(tu.mpa), `ziarno ${ziarno}, x ${i}`).toBeLessThanOrEqual(Math.abs(naj.mpa) * (1 + 1e-6));
      }
    }
  });
});
