import { describe, expect, it } from 'vitest';
import { policzUklad, type Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { HAK, p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK, type Obc } from '../../uklady/testy/pomoc.ts';
import { belkaNaLiterach, MIARY, naLiterach, naLiterachTex, odPrzyczyn, przedzialyNaLiterach, ulamek, ulamekZLiczby, warunekNaLiterachTex, wedlugPrzyczyn, wielomianNaLiterachTex, wLiczbach, wPunkcie, wzorNaLiterach, type BelkaNaLiterach, type NaLiterach } from '../src/index.ts';

const EI = 10_000;

const LYZWA = trzyma({ x: true, wokolZ: true });

function litery(u: Uklad, metrowWL: number): BelkaNaLiterach {
  const wynik = policzUklad(wedlugPrzyczyn(u));

  if (!wynik.ok) throw new Error('układ jest zmienny');

  const b = belkaNaLiterach(odPrzyczyn(wynik, ['sily', 'osiadanie', 'temperatura']), odPrzyczyn(wynik, ['sily', 'osiadanie']), metrowWL);

  if (!b.ok) throw new Error(b.powod);

  return b.belka;
}

const zapis = (v: NaLiterach): Record<string, string> => Object.fromEntries(Object.entries(v).map(([l, u]) => [l, `${u.licznik}/${u.mianownik}`]));

const belka = (L: number, obciazenia: Obc[]): Uklad => uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], prety: [p('1', 'A', 'B')], obciazenia });

const u = (a: number, b = 1) => ulamek(BigInt(a), BigInt(b));

const ogrzanie = (prety: string[]): Obc => ({ rodzaj: 'temperatura', prety, roznica: -30, rownomierna: 0 });

describe('belka na literach', () => {
  it('tablicowe belki swobodne dają dokładne ułamki, a nie przybliżenia', () => {
    const L = 3.7;
    const rownomierne = litery(belka(L, [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: L, q1: 2.3, q2: 2.3 }]), L);
    const trojkat = litery(belka(L, [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: L, q1: 0, q2: 7 }]), L);
    const sila = litery(belka(L, [{ rodzaj: 'sila', prety: ['1'], x: L / 2, P: 11 }]), L);
    const moment = litery(belka(L, [{ rodzaj: 'momentWezla', wezel: 'B', M: 5 }]), L);

    expect(zapis(naLiterach(rownomierne, u(1, 2), 2))).toEqual({ q: '5/384' });
    expect(zapis(naLiterach(rownomierne, u(0), 1))).toEqual({ q: '1/24' });
    expect(zapis(naLiterach(rownomierne, u(1, 2), 0))).toEqual({ q: '1/8' });
    expect(zapis(naLiterach(trojkat, u(0), 1))).toEqual({ q: '7/360' });
    expect(zapis(naLiterach(trojkat, u(1, 2), 2))).toEqual({ q: '5/768' });
    expect(zapis(naLiterach(sila, u(1, 2), 2))).toEqual({ P: '1/48' });
    expect(zapis(naLiterach(moment, u(1), 1))).toEqual({ M: '1/3' });
    expect(zapis(naLiterach(moment, u(0), 1))).toEqual({ M: '-1/6' });
  });

  it('każda litera ma swój ułamek, więc kilka obciążeń to suma', () => {
    const b = litery(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 6, 0)], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 6, q1: 4, q2: 4 }, { rodzaj: 'silaWezla', wezel: 'B', P: 9 }, { rodzaj: 'sila', prety: ['1'], x: 3, P: 18 }, { rodzaj: 'momentWezla', wezel: 'B', M: 7 }] }), 6);

    expect(zapis(naLiterach(b, u(1), 2))).toEqual({ q: '1/8', P: '13/24', M: '1/2' });
  });

  it('obrót podpory: belka z dwiema łyżwami i podporą w L unosi swobodną łyżwę o ułamek ΦL', () => {
    const b = litery(uklad({ wezly: [w('A', 0, 0, LYZWA), w('B', 2, 0, WALEK), w('C', 6, 0, LYZWA)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')], obciazenia: [{ rodzaj: 'osiadanie', wezel: 'C', ruch: { wokolZ: -5 } }] }), 2);

    expect(zapis(naLiterach(b, u(0), 0))).toEqual({ obrot: '-1/3' });
    expect(zapis(naLiterach(b, u(0), 2))).toEqual({ obrot: '-1/6' });
    expect(zapis(naLiterach(b, u(3), 1))).toEqual({ obrot: '1/1' });
  });

  it('ogrzanie z jednej strony: wspornik ugina się o αΔt·L²/2h, a przegub między utwierdzeniami o różnicę dwóch wsporników', () => {
    const wspornik = litery(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0)], typy: [{ h: 240 }], prety: [p('1', 'A', 'B')], obciazenia: [ogrzanie(['1'])] }), 4);
    const zPrzegubem = litery(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('C', 2, 0), w('B', 6, 0, UTWIERDZENIE)], typy: [{ h: 240 }], prety: [p('1', 'A', 'C', { koniecDo: HAK }), p('2', 'C', 'B')], obciazenia: [ogrzanie(['1', '2'])] }), 2);

    expect(zapis(naLiterach(wspornik, u(1), 2))).toEqual({ krzywizna: '-1/2' });

    const [ugieciePierwszego, ugiecieDrugiego] = [1 / 2, 4 / 2];
    const silaWPrzegubie = (ugiecieDrugiego - ugieciePierwszego) / (1 / 3 + 8 / 3);
    expect(Number(zapis(naLiterach(zPrzegubem, u(1), 2)).krzywizna!.split('/')[0]) / 3).toBeCloseTo(-(ugieciePierwszego + silaWPrzegubie / 3), 12);
  });

  it('losowe belki: ułamek pomnożony przez litery daje liczbę z rachunku macierzowego', () => {
    const { miedzy, z } = losowe(19);
    const calkowita = (a: number, b: number) => Math.floor(miedzy(a, b + 1));

    for (let i = 0; i < 60; i++) {
      const [a, b] = [calkowita(1, 5), calkowita(1, 5)];
      const wezly = [w('A', 0, 0, UTWIERDZENIE), w('B', a, 0, z([WALEK, undefined])), w('C', a + b, 0, z([WALEK, UTWIERDZENIE, LYZWA]))];

      const obciazenia: Obc[] = [
        { rodzaj: 'liniowe', prety: ['1', '2'], x1: 0, x2: a + b, q1: calkowita(0, 6), q2: calkowita(1, 6) },
        { rodzaj: 'sila', prety: ['2'], x: b / 2, P: calkowita(-9, 9) },
        { rodzaj: 'temperatura', prety: ['2'], roznica: calkowita(-40, 40), rownomierna: 0 },
        { rodzaj: 'osiadanie', wezel: 'A', ruch: { y: -calkowita(0, 9), wokolZ: calkowita(-4, 4) } },
      ];

      const zadany = uklad({ wezly, typy: [{ h: 200 }], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')], obciazenia });
      const wynik = policzUklad(wedlugPrzyczyn(zadany));
      const r = odPrzyczyn(wynik as Extract<typeof wynik, { ok: true }>, ['sily', 'osiadanie', 'temperatura']);
      const metrowWL = z([1, 2, a]);
      const naLit = litery(zadany, metrowWL);
      const skala = Math.max(...[0, 0.3, 0.7, 1].map((t) => Math.abs(EI * wPunkcie(r, 1, 'w', t * b))), 1);

      for (const t of [0.25, 0.75]) {
        const x = ulamekZLiczby((a + t * b) / metrowWL);

        expect(Math.abs(wLiczbach(naLit, naLiterach(naLit, x, 2), MIARY.ugiecieRazyEI, EI) - EI * wPunkcie(r, 1, 'w', t * b))).toBeLessThan(1e-4 * skala);
      }
    }
  });

  it('zapis wygląda jak na kartce: ułamek, litera obciążenia, potęga L i EI pod kreską', () => {
    const b = litery(belka(4, [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 4, q1: 6, q2: 6 }]), 4);

    expect(naLiterachTex(naLiterach(b, u(1, 2), 2), MIARY.ugiecie, 'EI')).toBe(String.raw`\frac{5\,qL^{4}}{384\,EI}`);
    expect(naLiterachTex(naLiterach(b, u(1, 2), 0), MIARY.moment, 'EI')).toBe(String.raw`\frac{qL^{2}}{8}`);
    expect(wzorNaLiterach(b, 0, 'symbole', 'EI')).toBe(String.raw`R_{A}\,x - \frac{q}{2}\,x^{2}`);
    expect(wzorNaLiterach(b, 2, 'wartosci', 'EI')).toBe(String.raw`\frac{qL^{3}}{24}\,x - \frac{qL}{12}\,x^{3} + \frac{q}{24}\,x^{4}`);
    expect(warunekNaLiterachTex(b.warunki[3]!, b.niewiadome, 'EI')).toBe(String.raw`- \tfrac{1}{6}\,L^{3}\,R_{A} + L\,C + D = - \frac{qL^{4}}{24}`);
  });

  it('siły w przedziałach: moment na wysięgniku i w przęśle jako funkcje x', () => {
    const b = litery(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, WALEK), w('C', 6, 0)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')], obciazenia: [{ rodzaj: 'momentWezla', wezel: 'C', M: 10 }] }), 4);
    const [przeslo, wysiegnik] = przedzialyNaLiterach(b);

    expect(wielomianNaLiterachTex(przeslo!.moment, 0, 'EI')).toBe(String.raw`- \frac{M}{L}\,x`);
    expect(wielomianNaLiterachTex(przeslo!.moment, 1, 'EI')).toBe(String.raw`- \frac{M}{L}`);
    expect(wielomianNaLiterachTex(wysiegnik!.moment, 0, 'EI')).toBe('- M');
    expect(wielomianNaLiterachTex(wysiegnik!.moment, 1, 'EI')).toBe('0');
  });
});
