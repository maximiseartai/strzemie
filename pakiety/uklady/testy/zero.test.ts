import { describe, expect, it } from 'vitest';
import { bezResztek, policzUklad, przedzialyPreta, skalaSil, zlozStany, type Policzony, type Uklad } from '../src/index.ts';
import { losowyUklad } from './losowy-uklad.ts';
import { EI, losowe, p, policz, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK } from './pomoc.ts';

const SILY = ['N', 'V', 'M', 'T', 'Vbok', 'Mbok'] as const;

const sameZera = (wynik: Policzony, przypadek: number, opis: string) => {
  const stan = wynik.stany[przypadek]!;
  expect([...stan.konce, ...stan.reakcje].filter((v) => v !== 0), opis).toEqual([]);

  wynik.model.prety.forEach((_, nr) => SILY.forEach((q) => expect(przedzialyPreta(wynik, stan, nr, q).flatMap(({ a }) => [...a]).filter((v) => v !== 0), `${opis}, ${q}`).toEqual([])));
};

const nierozciagliwy = (u: Uklad): Uklad => ({ ...u, scinanie: false, materialy: [], przekroje: u.przekroje.map(({ id }, i) => ({ id, rodzaj: 'sztywnosc', EI: 4000 * 7 ** i, h: 300 })), prety: u.prety.map(({ material: _m, ...reszta }) => reszta) });

const bezSil = (u: Uklad, ziarno: number): Uklad => {
  const r = losowe(ziarno * 101);
  const podparte = u.wezly.filter((v) => v.podpora);

  return {
    ...u,
    przypadki: [{ id: 'T', nazwa: 'T', dzialanie: 'G' }, { id: 'O', nazwa: 'O', dzialanie: 'G' }],
    obciazenia: [
      ...u.prety.map(({ id }) => ({ id: `t${id}`, przypadek: 'T', rodzaj: 'temperatura' as const, prety: [id], roznica: r.miedzy(-30, 30), rownomierna: r.miedzy(-30, 30) })),
      ...podparte.map(({ id }) => ({ id: `o${id}`, przypadek: 'O', rodzaj: 'osiadanie' as const, wezel: id, ruch: { x: r.miedzy(-40, 40), y: r.miedzy(-40, 40), wokolZ: r.miedzy(-10, 10) } })),
    ],
  };
};

const ramaZSila = (P: number) => policz(uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 2, 4), w('C', 8, 4), w('D', 8, 0, PRZEGUB)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P, pochylenie: 90 }, { rodzaj: 'osiadanie', wezel: 'D', ruch: { y: -1000 * P }, przypadek: 'O' }],
}));

describe('co jest zerem', () => {
  it('w układzie statycznie wyznaczalnym temperatura i osiadanie nie dają żadnej siły, na 150 losowych układach', () => {
    let sprawdzone = 0;

    for (let ziarno = 1; ziarno < 4000 && sprawdzone < 150; ziarno++) {
      const zadany = bezSil(losowyUklad(ziarno, { przestrzen: false, kratownica: ziarno % 4 === 0 }), ziarno);

      for (const u of ziarno % 4 === 0 ? [zadany] : [zadany, nierozciagliwy(zadany)]) {
        const wynik = policzUklad(u);

        if (!wynik.ok || wynik.wyznaczalnosc.stopien > 0) continue;
        sameZera(wynik, 0, `ziarno ${ziarno}, temperatura`);
        sameZera(wynik, 1, `ziarno ${ziarno}, osiadanie`);
        sprawdzone++;
      }
    }

    expect(sprawdzone).toBeGreaterThanOrEqual(150);
  });

  it('rama z ukośnym słupem i przegubem: osiadanie nie zostawia siły po prętach policzonych jako bardzo sztywne', () => {
    const wynik = policz(uklad({
      wezly: [w('A', 0, 0, WALEK), w('C', 7, 0), w('B', 4, -4), w('D', 10, 0), w('E', 12, 0), w('F', 12, -4, UTWIERDZENIE)],
      prety: [p('AC', 'A', 'C'), p('BC', 'B', 'C'), p('CD', 'C', 'D', { koniecDo: { obrot: 'wolny' } }), p('DE', 'D', 'E'), p('FE', 'F', 'E')],
      obciazenia: [{ rodzaj: 'osiadanie', wezel: 'F', ruch: { x: -30, y: -20 } }],
    }));

    sameZera(wynik, 0, 'rama');
  });

  it('zero liczy się względem zadania: milion razy mniejsza siła daje milion razy mniejszy wynik, a nie zero', () => {
    const [duza, mala] = [ramaZSila(1), ramaZSila(1e-6)].map((wynik) => {
      const stan = zlozStany(wynik.stany, [1, 1]);

      return stan.konce.map((v) => bezResztek(v, skalaSil(wynik, stan)));
    });

    duza!.forEach((v, i) => expect(Math.abs(1e6 * mala![i]! - v)).toBeLessThan(1e-4));
    expect([...mala!].map((v) => v === 0)).toEqual([...duza!].map((v) => v === 0));
    expect(duza!.filter((v) => v !== 0).length).toBeGreaterThan(12);
  });

  it('w układzie niewyznaczalnym ogrzana belka, która może się wydłużyć, też ma same zera, choć nie mówi o tym stopień', () => {
    const wynik = policz(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 5, 0, WALEK), w('C', 9, 0, WALEK), w('D', 15, 0, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
      obciazenia: [{ rodzaj: 'temperatura', prety: ['AB', 'BC', 'CD'], roznica: 0, rownomierna: 30 }],
    }));

    expect(wynik.wyznaczalnosc.stopien).toBe(2);
    const skala = skalaSil(wynik, wynik.stany[0]!);
    expect([...wynik.stany[0]!.konce].filter((v) => bezResztek(v, skala) !== 0)).toEqual([]);
  });

  it('siła od osiadania słabej sprężyny zostaje siłą', () => {
    const wynik = policz(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 6, 0, trzyma({ y: 1 }))], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'osiadanie', wezel: 'B', ruch: { y: -30 } }],
    }));

    expect(Math.abs(bezResztek(wynik.stany[0]!.konce[5]!, skalaSil(wynik, wynik.stany[0]!)))).toBeCloseTo((6 * 0.03) / (1 + 6 ** 3 / (3 * EI)), 6);
  });
});
