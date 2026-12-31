import { describe, expect, it } from 'vitest';
import { ramaWKombinacjach, skrajneUgiecie, stanKombinacjiRamy, stanTeraz, ugieciePrzesla, zakresRuchuWezla, type Uklad } from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';
import { EI, p, policz, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from './pomoc.ts';

const [L, Q, P] = [6, 12, 20];

const rowno = (prety: string[], dlugosc: number) => ({ rodzaj: 'liniowe', prety, x1: 0, x2: dlugosc, q1: Q, q2: Q }) as const;

function ugiecie(u: Uklad, pret: string) {
  const wynik = policz(u);

  return ugieciePrzesla(wynik, stanTeraz(wynik), pret);
}

describe('ugięcie przęsła od prostej między jego końcami', () => {
  it('belka swobodnie podparta: 5qL⁴/384EI w środku, w dół', () => {
    const { mm, xM, kierunek, wzgledem } = ugiecie(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [rowno(['AB'], L)] }), 'AB');

    expect(mm).toBeCloseTo((1000 * 5 * Q * L ** 4) / (384 * EI), 6);
    expect(xM).toBeCloseTo(L / 2, 6);
    expect(kierunek.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, -1, 0]);
    expect(wzgledem).toBe('cieciwa');
  });

  it('węzeł w środku przęsła niczego nie zmienia: przęsło to cały ciąg, a nie jeden pręt', () => {
    const podzielona = uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('S', 2, 0), w('B', L, 0, WALEK)], prety: [p('AS', 'A', 'S'), p('SB', 'S', 'B')], obciazenia: [rowno(['AS', 'SB'], L)],
    });

    for (const pret of ['AS', 'SB']) expect(ugiecie(podzielona, pret)).toMatchObject({ pret: 'SB', xM: expect.closeTo(1, 6), mm: expect.closeTo((1000 * 5 * Q * L ** 4) / (384 * EI), 6) });
  });

  it('siła poza środkiem: P·b·(L² − b²)^1,5 / (9√3·L·EI) w odległości √((L² − b²)/3)', () => {
    const b = 2;
    const { mm, xM } = ugiecie(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'sila', prety: ['AB'], x: L - b, P }] }), 'AB');

    expect(mm).toBeCloseTo((1000 * P * b * (L ** 2 - b ** 2) ** 1.5) / (9 * Math.sqrt(3) * L * EI), 6);
    expect(xM).toBeCloseTo(Math.sqrt((L ** 2 - b ** 2) / 3), 5);
  });

  it('wspornik: PL³/3EI na wolnym końcu, licząc od utwierdzenia', () => {
    const { mm, xM, wzgledem } = ugiecie(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 0)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P }] }), 'AB');

    expect(mm).toBeCloseTo((1000 * P * 3 ** 3) / (3 * EI), 6);
    expect([xM, wzgledem]).toEqual([3, 'utwierdzonyKoniec']);
  });

  it('słup ramy przesuniętej poziomo o Δ odchyla się od prostej o √3·Δ/18, a sam przesuw należy do węzła', () => {
    const wynik = policz(uklad({
      typy: [{}, { EI: 1e9 }],
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 5, 4), w('D', 5, 0, UTWIERDZENIE)],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2' }), p('DC', 'D', 'C')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P, pochylenie: 90 }],
    }));

    const przesuw = (1000 * P * 4 ** 3) / (24 * EI);

    expect(1000 * stanTeraz(wynik).ruch[6]!).toBeCloseTo(przesuw, 3);
    expect(ugieciePrzesla(wynik, stanTeraz(wynik), 'AB').mm).toBeCloseTo((Math.sqrt(3) * przesuw) / 18, 3);
  });

  it('osiadanie podpory nie jest ugięciem przęsła', () => {
    const osiada = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'osiadanie', wezel: 'B', ruch: { y: -20 } }] });

    expect(ugiecie(osiada, 'AB').mm).toBeLessThan(1e-6);
  });
});

const PSI_UZYTKOWE = 0.7;

const PSI_WIATRU = 0.6;

describe('ugięcie i przesuw z kombinacji użytkowania', () => {
  const rama = uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', L, 4), w('D', L, 0, UTWIERDZENIE)],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('DC', 'D', 'C')],
    obciazenia: [{ ...rowno(['BC'], L), przypadek: 'G' }, { ...rowno(['BC'], L), przypadek: 'Q' }, { rodzaj: 'silaWezla', wezel: 'B', P, pochylenie: 90, przypadek: 'W' }],
    reszta: { przypadki: [{ id: 'P', nazwa: 'P', dzialanie: 'G' }, { id: 'G', nazwa: 'G', dzialanie: 'G' }, { id: 'Q', nazwa: 'Q', dzialanie: 'A' }, { id: 'W', nazwa: 'W', dzialanie: 'wiatr', dowolnie: true }] },
  });

  const r = ramaWKombinacjach(rama);

  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);

  const wynik = policz(rama);
  const kombinacje = [[1, 0, 0], [1, 1, 0], [1, 0, 1], [1, 1, PSI_WIATRU], [1, PSI_UZYTKOWE, 1]];
  const ruchB = wynik.stany.map((s) => 1000 * s.ruch[6]!);
  const przesuwy = kombinacje.map((c) => c.reduce((s, m, i) => s + m * ruchB[i + 1]!, 0));

  it('przesuw węzła: ten sam zakres co z pięciu kombinacji wypisanych ręką', () => {
    const { min, max } = zakresRuchuWezla(r, 'charakterystyczna', 'B', 'x');

    expect(max).toBeCloseTo(Math.max(...przesuwy), 9);
    expect(min).toBeCloseTo(Math.min(...przesuwy), 9);
    expect(max).toBeGreaterThan(1);
  });

  it('losowe ramy: skrajne ugięcie jest ugięciem w swojej kombinacji i żadna próba go nie przebija', () => {
    for (let ziarno = 1; ziarno <= 12; ziarno++) {
      const losowa = ramaWKombinacjach(losowaRama(ziarno));

      if (!losowa.ok) throw new Error(`ziarno ${ziarno}`);

      const pret = losowa.rama.model.prety[ziarno % losowa.rama.model.prety.length]!.dane.id;
      const naj = skrajneUgiecie(losowa, 'charakterystyczna', pret);
      const wSwojej = ugieciePrzesla(losowa.rama, stanKombinacjiRamy(losowa, naj.kombinacja), pret);

      expect(wSwojej.mm, `ziarno ${ziarno}`).toBeCloseTo(naj.mm, 6);

      for (const inny of losowa.rama.model.prety) {
        const { kombinacja } = skrajneUgiecie(losowa, 'charakterystyczna', inny.dane.id);

        expect(ugieciePrzesla(losowa.rama, stanKombinacjiRamy(losowa, kombinacja), pret).mm).toBeLessThanOrEqual(naj.mm + 1e-6);
      }
    }
  });
});
