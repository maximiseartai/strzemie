import { describe, expect, it } from 'vitest';
import { policzUklad, type Uklad } from '@strzemie/uklady';
import { HAK, p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK, type Obc } from '../../uklady/testy/pomoc.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { najwiekszeUgiecie, odPrzyczyn, rownanieClebscha, wedlugPrzyczyn, wPunkcie, wzorClebscha, zRownania, type RownanieClebscha } from '../src/index.ts';

const EI = 10_000;

function rownanie(u: Uklad): RownanieClebscha {
  const wynik = policzUklad(wedlugPrzyczyn(u));

  if (!wynik.ok) throw new Error('układ jest zmienny');

  const r = rownanieClebscha(odPrzyczyn(wynik, ['sily', 'osiadanie']));

  if (!r.ok) throw new Error(r.powod);

  return r.rownanie;
}

const niewiadoma = (r: RownanieClebscha, symbol: string): number => r.niewiadome.find((n) => n.symbol === symbol)!.wartosc;

const belka = (L: number, obciazenia: Obc[]): Uklad => uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('1', 'A', 'B')], obciazenia });

const odmowa = (u: Uklad): string => {
  const wynik = policzUklad(wedlugPrzyczyn(u));
  const r = rownanieClebscha(odPrzyczyn(wynik as Extract<typeof wynik, { ok: true }>, ['sily', 'temperatura']));

  return r.ok ? '' : r.powod;
};

describe('linia ugięcia metodą Clebscha', () => {
  it('belka swobodna: obroty qL³/24EI, ML/6EI i 7qL³/360EI, ugięcia 5qL⁴/384EI i PL³/48EI', () => {
    const L = 6;
    const rownomierne = rownanie(belka(L, [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: L, q1: 10, q2: 10 }]));
    const trojkat = rownanie(belka(L, [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: L, q1: 0, q2: 10 }]));
    const moment = rownanie(belka(L, [{ rodzaj: 'momentWezla', wezel: 'B', M: 12 }]));
    const sila = rownanie(belka(L, [{ rodzaj: 'sila', prety: ['1'], x: L / 2, P: 24 }]));

    expect(niewiadoma(rownomierne, 'C')).toBeCloseTo((10 * L ** 3) / 24, 8);
    expect(zRownania(rownomierne, L / 2, 2)).toBeCloseTo((5 * 10 * L ** 4) / 384, 7);
    expect(niewiadoma(trojkat, 'C')).toBeCloseTo((7 * 10 * L ** 3) / 360, 8);
    expect(Math.abs(niewiadoma(moment, 'C'))).toBeCloseTo((12 * L) / 6, 8);
    expect(Math.abs(zRownania(moment, L, 1))).toBeCloseTo((12 * L) / 3, 8);
    expect(zRownania(sila, L / 2, 2)).toBeCloseTo((24 * L ** 3) / 48, 8);
    expect(najwiekszeUgiecie(sila).x).toBeCloseTo(L / 2, 9);
  });

  it('belka utwierdzona i podparta: reakcja 3qL/8 wychodzi z trzech warunków, bez osobnej metody', () => {
    const r = rownanie(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, WALEK)], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 4, q1: 16, q2: 16 }] }));

    expect(r.warunki.map((q) => q.co)).toEqual(['silaZaKoncem', 'momentZaKoncem', 'ugiecie', 'obrot', 'ugiecie']);
    expect(niewiadoma(r, 'R_{B}')).toBeCloseTo((3 * 16 * 4) / 8, 8);
    expect(niewiadoma(r, 'M_{A}')).toBeCloseTo((-16 * 4 ** 2) / 8, 8);
  });

  it('przegub dokłada niewiadome załamanie i jeden warunek', () => {
    const [P, a, b] = [18, 2, 3];
    const r = rownanie(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('G', a, 0), w('B', a + b, 0, WALEK)], prety: [p('1', 'A', 'G', { koniecDo: HAK }), p('2', 'G', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'G', P }] }));

    expect(zRownania(r, a, 2)).toBeCloseTo((P * a ** 3) / 3, 7);
    expect(zRownania(r, a, 0)).toBeCloseTo(0, 9);
    expect(Math.abs(najwiekszeUgiecie(r).ugiecie * EI)).toBeCloseTo((P * a ** 3) / 3, 6);
  });

  it('sprężysta podpora i osiadanie zmieniają tylko prawą stronę albo jeden współczynnik', () => {
    const sprezyna = rownanie(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 0, trzyma({ y: 500 }))], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 40 }] }));
    const sztywnoscBelki = (3 * EI) / 27;
    const osiadanie = rownanie(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 0, WALEK)], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'osiadanie', wezel: 'B', ruch: { y: -12 } }] }));

    expect(zRownania(sprezyna, 3, 2) / EI).toBeCloseTo(40 / (sztywnoscBelki + 500), 10);
    expect(zRownania(osiadanie, 3, 2) / EI).toBeCloseTo(0.012, 12);
    expect(niewiadoma(osiadanie, 'R_{B}')).toBeCloseTo(-sztywnoscBelki * 0.012, 7);
  });

  it('losowe belki: M, obrót i ugięcie w każdym miejscu zgadzają się z rachunkiem macierzowym', () => {
    const { miedzy, z } = losowe(77);

    for (let i = 0; i < 80; i++) {
      const dlugosci = Array.from({ length: 2 + Math.floor(miedzy(0, 3)) }, () => Math.round(miedzy(1, 5) * 10) / 10);
      const xs = [0, ...dlugosci].map((_, nr) => dlugosci.slice(0, nr).reduce((suma, d) => suma + d, 0));
      const wezly = xs.map((x, nr) => w(`w${nr}`, x, 0, nr === 0 ? UTWIERDZENIE : miedzy(0, 1) < 0.6 ? WALEK : undefined));
      const zPrzegubem = miedzy(0, 1) < 0.5 && wezly.slice(1).some((q) => q.podpora) && !wezly[1]!.podpora && wezly[2]?.podpora;
      const prety = dlugosci.map((_, nr) => p(`p${nr}`, `w${nr}`, `w${nr + 1}`, zPrzegubem && nr === 0 ? { koniecDo: HAK } : {}));

      const obciazenia = prety.flatMap((q, nr): Obc[] => {
        const d = dlugosci[nr]!;

        return z<Obc[]>([[{ rodzaj: 'sila', prety: [q.id], x: miedzy(0.1, 0.9) * d, P: miedzy(-20, 20) }], [{ rodzaj: 'liniowe', prety: [q.id], x1: 0.2 * d, x2: miedzy(0.5, 1) * d, q1: miedzy(0, 9), q2: miedzy(0, 9) }], [{ rodzaj: 'moment', prety: [q.id], x: 0.5 * d, M: miedzy(-9, 9) }], []]);
      });

      const u = uklad({ wezly, prety, obciazenia: [...obciazenia, { rodzaj: 'silaWezla', wezel: wezly.at(-1)!.id, P: 5 }] });
      const wynik = policzUklad(wedlugPrzyczyn(u));
      const rachunek = odPrzyczyn(wynik as Extract<typeof wynik, { ok: true }>, ['sily']);
      const r = rownanie(u);
      const skala = (calkowania: 0 | 2) => Math.max(...[0, 0.1, 0.3, 0.6, 0.8, 1].map((t) => Math.abs(zRownania(r, t * r.L, calkowania))), 1);

      xs.slice(0, -1).forEach((x0, nr) => {
        for (const t of [0.13, 0.5, 0.94]) {
          const x = t * dlugosci[nr]!;

          expect(Math.abs(zRownania(r, x0 + x, 0) - wPunkcie(rachunek, nr, 'M', x))).toBeLessThan(2e-6 * skala(0));
          expect(Math.abs(zRownania(r, x0 + x, 2) - EI * wPunkcie(rachunek, nr, 'w', x))).toBeLessThan(2e-5 * skala(2));
        }
      });
    }
  });

  it('wzór w symbolach ma niewiadome, a w liczbach już tylko x', () => {
    const r = rownanie(belka(6, [{ rodzaj: 'sila', prety: ['1'], x: 2, P: 12 }]));

    expect(wzorClebscha(r, 0, 'symbole')).toBe(String.raw`R_{A}\,x - 12\,\langle x - 2\rangle`);
    expect(wzorClebscha(r, 2, 'symbole')).toBe(String.raw`D + C\,x - \frac{R_{A}}{6}\,x^{3} + \frac{12}{6}\,\langle x - 2\rangle^{3}`);
    expect(wzorClebscha(r, 0, 'liczby')).toBe(String.raw`8\,x - 12\,\langle x - 2\rangle`);
  });

  it('rama, zmienna sztywność i temperatura mówią, dlaczego jedno równanie nie wystarczy', () => {
    expect(odmowa(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 3), w('C', 3, 3)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')] }))).toContain('prostą belkę');
    expect(odmowa(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 0), w('C', 5, 0)], typy: [{}, { EI: 5000 }], prety: [p('1', 'A', 'B'), p('2', 'B', 'C', { przekroj: '2' })] }))).toContain('sztywność');
    expect(odmowa(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 0, WALEK)], typy: [{ h: 200 }], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'temperatura', prety: ['1'], roznica: 20, rownomierna: 0 }] }))).toContain('temperatury');
  });
});
