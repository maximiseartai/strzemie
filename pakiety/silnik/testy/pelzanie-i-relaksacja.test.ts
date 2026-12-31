import { describe, expect, it } from 'vitest';
import { losowe } from './pomoc.ts';
import { stanKoncowy, stanPoCzasie } from '../src/index.ts';

const KROKOW = 4000;

function relaksacjaKrokPoKroku(pelzanieKoncowe: number, czas: number): number {
  const dt = czas / KROKOW;
  const pelzaniePo = (t: number): number => pelzanieKoncowe * (1 - Math.exp(-t));
  let [sigma, pamiec] = [1, 0];

  for (let i = 1; i <= KROKOW; i++) {
    const zanik = Math.exp(-dt);
    const odDawnychNaprezen = pamiec * zanik + sigma * pelzaniePo(dt);
    const nowa = 1 - odDawnychNaprezen;
    pamiec = odDawnychNaprezen;
    sigma = nowa;
  }

  return sigma;
}

describe('pełzanie i relaksacja tego samego materiału', () => {
  it('przy stałym naprężeniu odkształcenie rośnie 1 + φ razy, przy stałym odkształceniu naprężenie spada tyle samo razy', () => {
    const beton = { EMPa: 30_000, pelzanieKoncowe: 2 };

    expect(stanKoncowy(beton, 9, 'naprezenie')).toEqual({ sigmaMPa: 9, eps: expect.closeTo(9e-4, 12) });
    expect(stanKoncowy(beton, 9, 'odksztalcenie')).toEqual({ sigmaMPa: expect.closeTo(3, 12), eps: expect.closeTo(3e-4, 12) });
  });

  it('na początku oba stany są takie same, a materiał bez pełzania się nie zmienia', () => {
    for (const coStoi of ['naprezenie', 'odksztalcenie'] as const) {
      expect(stanPoCzasie({ EMPa: 11_000, pelzanieKoncowe: 0.6 }, 5, coStoi, 0)).toEqual({ sigmaMPa: expect.closeTo(5, 12), eps: expect.closeTo(5 / 11_000, 12) });
      expect(stanKoncowy({ EMPa: 210_000, pelzanieKoncowe: 0 }, 100, coStoi)).toEqual({ sigmaMPa: 100, eps: expect.closeTo(100 / 210_000, 12) });
    }
  });

  it('krzywa relaksacji wynika z krzywej pełzania: to samo daje dodawanie małych kroków', () => {
    const r = losowe(3);

    for (let i = 0; i < 20; i++) {
      const [pelzanieKoncowe, czas] = [r.miedzy(0.2, 3), r.miedzy(0.2, 3)];

      expect(relaksacjaKrokPoKroku(pelzanieKoncowe, czas)).toBeCloseTo(stanPoCzasie({ EMPa: 1, pelzanieKoncowe }, 1, 'odksztalcenie', czas).sigmaMPa, 2);
    }
  });
});
