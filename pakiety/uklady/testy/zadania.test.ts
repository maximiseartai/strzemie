/**
 * Zadania z wykładów, przeliczone wcześniej niezależnym programem: research/22b, rozdział 7. Druga liczba w nawiasie to wynik z materiału,
 * zwykle zaokrąglany po drodze do czterech cyfr. Schematy opisane własnymi słowami, odnośniki przy każdym zadaniu.
 */
import { describe, expect, it } from 'vitest';
import { pracaWirtualna, RUCHY, temperaturaZPomiarow, zmienMiare, type Uklad } from '../src/index.ts';
import { EI, HAK, p, policz, PRZEGUB, stoi, trzyma, uklad, UTWIERDZENIE, w, WALEK, type Obc, type Skladniki } from './pomoc.ts';

const POZNAN = 'https://przemyslaw.litewka.pracownik.put.poznan.pl';
const blisko = (a: number, b: number, dokladnosc = 2e-4) => expect(Math.abs(a - b), `${a} zamiast ${b}`).toBeLessThanOrEqual(dokladnosc * Math.max(1, Math.abs(b)));

describe('belki', () => {
  it(`utwierdzona i podparta w 4 i 8 m, 10 kN w 6 m: ${POZNAN}/Metoda-sil-1-PL.pdf`, () => {
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, WALEK), w('C', 8, 0, WALEK)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')], obciazenia: [{ rodzaj: 'sila', prety: ['1', '2'], x: 6, P: 10 }],
    }));
    blisko(s.reakcja('B', 'y'), 7.679);
    blisko(s.reakcja('C', 'y'), 3.929);
    blisko(s.od('1', 'M'), 2.143);
    blisko(s.do('1', 'M'), -4.286);
    blisko(s.skrajne('2', 'M').max.wartosc, 7.857);
    blisko(s.skrajne('2', 'M').max.x, 2);
  });
  it('utwierdzona, na końcu sprężyna k = 3EI: https://dydaktyka.gitbook.io/materialy-dydaktyczne-dr-inz.-katarzyna-misiurek/statyka-budowli-laboratorium/przykladowe-projekty', () => {
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, trzyma({ y: 3 * EI }))], prety: [p('1', 'A', 'B')],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 3, q1: 5, q2: 5 }, { rodzaj: 'momentWezla', wezel: 'B', M: 10 }],
    }));
    blisko(s.reakcja('B', 'y'), 5.253);
    blisko(s.od('1', 'M'), -6.235);
  });
  it('trzy przęsła i wspornik o czterech różnych sztywnościach: https://weber.zut.edu.pl/fileadmin/Mechanika_budowli/Metoda_Sil_-_belka.pdf', () => {
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, WALEK), w('C', 8, 0, WALEK), w('D', 12, 0, WALEK), w('E', 14, 0)],
      typy: [{ EI: 0.5 * EI }, { EI: 2 * EI }, {}], prety: [p('1', 'A', 'B'), p('2', 'B', 'C', { przekroj: '2' }), p('3', 'C', 'D', { przekroj: '3' }), p('4', 'D', 'E', { przekroj: '3' })],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['1', '2'], x1: 0, x2: 8, q1: 6, q2: 6 }, { rodzaj: 'sila', prety: ['1', '2'], x: 7, P: 12 }, { rodzaj: 'silaWezla', wezel: 'E', P: 9 }],
    }));
    blisko(s.do('1', 'M'), -13.284);
    blisko(s.do('2', 'M'), 1.589, 3e-4);
    [8.679, 34.039, 12.385, 13.897].forEach((R, i) => blisko(s.reakcja('ABCD'[i]!, 'y'), R));
  });
  it(`przęsła 5 i 4 m, przegub i 6 m, sztywności 2EI, EI, EI: ${POZNAN}/macierzowa-met-prz.pdf`, () => {
    const s = stoi(uklad({
      wezly: [w('1', 0, 0, UTWIERDZENIE), w('2', 5, 0, WALEK), w('3', 9, 0), w('4', 15, 0, UTWIERDZENIE)], typy: [{ EI: 2 * EI }, {}],
      prety: [p('a', '1', '2'), p('b', '2', '3', { przekroj: '2', koniecDo: HAK }), p('c', '3', '4', { przekroj: '2' })],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['a'], x1: 0, x2: 5, q1: 6, q2: 6 }, { rodzaj: 'sila', prety: ['b'], x: 2, P: 16 }, { rodzaj: 'silaWezla', wezel: '3', P: 20 }],
    }));
    blisko(-s.ruch('2', 'wokolZ') * EI, 43.27);
    blisko(-s.ruch('3', 'y') * EI, 544.9);
    blisko(s.reakcja('2', 'y'), 64.2);
    blisko(s.do('a', 'M'), -81.73);
    blisko(s.do('c', 'M'), -45.41);
  });
});

describe('ramy', () => {
  const rama = (obciazenia: Obc[], sztywnosc = EI): Skladniki => ({
    wezly: [w('A', 0, 0, trzyma({ x: true, y: sztywnosc / 20 })), w('B', 3, 4), w('C', 6, 4), w('D', 9, 4), w('E', 9, 0, UTWIERDZENIE)],
    typy: [{ EI: sztywnosc, h: 240 }, { EI: 1.351 * sztywnosc, h: 260 }],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2' }), p('CD', 'C', 'D', { przekroj: '2' }), p('DE', 'D', 'E')], obciazenia,
  });
  it(`słup ukośny, rygiel o 1,351 EI i sprężyna EI/20: ${POZNAN}/Metoda-sil-2-PL.pdf`, () => {
    const s = stoi(uklad(rama([
      { rodzaj: 'silaWezla', wezel: 'B', P: 20 }, { rodzaj: 'momentWezla', wezel: 'C', M: -50 }, { rodzaj: 'liniowe', prety: ['DE'], x1: 0, x2: 4, q1: 10, q2: 10, pochylenie: -90 },
    ])));
    // W materiale 14,93, 23,95 i 34,45.
    blisko(s.reakcja('A', 'x'), 14.946);
    blisko(s.reakcja('A', 'y'), 23.949);
    blisko(Math.abs(s.do('DE', 'M')), 34.455);
    expect(s.wynik.wyznaczalnosc.stopien).toBe(2);
  });
  it(`ta sama rama, 25 °C na zewnątrz, −5 °C w środku, montaż w 5 °C: ${POZNAN}/Metoda-sil-3-PL.pdf`, () => {
    const lewa = temperaturaZPomiarow(25, -5, 5);
    expect(lewa).toEqual({ roznica: 30, rownomierna: 5 });
    // Góra przekroju pręta pionowego patrzy w lewo, a w słupie DE to strona wewnętrzna.
    const s = stoi(uklad(rama([{ rodzaj: 'temperatura', prety: ['AB', 'BC', 'CD'], ...lewa }, { rodzaj: 'temperatura', prety: ['DE'], ...temperaturaZPomiarow(-5, 25, 5) }], 8500)));
    blisko(s.reakcja('A', 'x'), -3.166);
    blisko(s.reakcja('A', 'y'), 0.657, 5e-4);
  });
  it(`rama przesuwna metodą przemieszczeń: ${POZNAN}/metoda-przemieszczen-przyklad3.pdf`, () => {
    const s = stoi(uklad({
      wezly: [w('0', 0, 0, UTWIERDZENIE), w('1', 0, 3), w('2', 5, 3, WALEK)], prety: [p('01', '0', '1'), p('12', '1', '2')],
      obciazenia: [
        { rodzaj: 'silaWezla', wezel: '1', P: 10, pochylenie: 90 }, { rodzaj: 'silaWezla', wezel: '1', P: 12 }, { rodzaj: 'momentWezla', wezel: '1', M: -4 },
        { rodzaj: 'sila', prety: ['01'], x: 1.5, P: 16, pochylenie: 90 }, { rodzaj: 'liniowe', prety: ['12'], x1: 0, x2: 5, q1: 8, q2: 8 },
      ],
    }));
    blisko(-s.ruch('1', 'wokolZ') * EI, 45, 1e-5);
    blisko(s.ruch('2', 'x') * EI, 108, 1e-5);
    blisko(Math.abs(s.od('01', 'M')), 48, 1e-5);
  });
  it(`rama przestrzenna z prętów okrągłych, GJ = 0,75 EI: ${POZNAN}/projekty/projekt30.pdf`, () => {
    // W materiale y idzie w głąb, a z w górę. Tutaj w głąb to ujemne z.
    const s = stoi(uklad({
      wezly: [w('0', 0, 0, UTWIERDZENIE), w('1', 0, 4), w('2', 3, 4), w('A', 3, 0, trzyma({ z: true })), w('3', 3, 4, undefined, -5), w('B', 0, 4, trzyma({ y: true }), -5)],
      typy: [{ GJ: 0.75 * EI }], prety: [p('a', '0', '1'), p('b', '1', '2'), p('c', '2', 'A'), p('d', '2', '3'), p('e', '3', 'B')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: '3', P: 10 }, { rodzaj: 'liniowe', prety: ['c'], x1: 0, x2: 4, q1: 5, q2: 5, kat: -90 }], reszta: { ruchy: [...RUCHY] },
    }));
    blisko(s.reakcja('A', 'z'), 12.111);
    blisko(s.reakcja('B', 'y'), 9.463);
    expect(s.wynik.wyznaczalnosc.stopien).toBe(2);
  });
});

it(`kratownica na trzech podporach z krzyżem w drugim polu: ${POZNAN}/projekty/proj90.pdf`, () => {
  const osiowy = { praca: 'osiowa' } as const;
  const para = (id: string, a: string, b: string) => p(id, a, b, osiowy);
  const s = stoi(uklad({
    wezly: [...[0, 1, 2, 3, 4].map((i) => w(`g${i}`, 4 * i, 5)), ...[0, 1, 2, 3, 4].map((i) => w(`d${i}`, 4 * i, 0, i === 0 ? PRZEGUB : i % 2 ? undefined : WALEK))],
    typy: [{ EA: 1e5 }],
    prety: [
      ...[1, 2, 3, 4].map((i) => para(String(i), `g${i - 1}`, `g${i}`)), para('5', 'd0', 'g0'), para('6', 'd0', 'g1'), para('7', 'd1', 'g1'), para('8', 'g1', 'd2'), para('9', 'd1', 'g2'), para('10', 'd2', 'g2'),
      para('11', 'g2', 'd3'), para('12', 'd3', 'g3'), para('13', 'g3', 'd4'), para('14', 'd4', 'g4'), ...[15, 16, 17, 18].map((i) => para(String(i), `d${i - 15}`, `d${i - 14}`)),
    ],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: 'g1', P: 30 }, { rodzaj: 'silaWezla', wezel: 'g4', P: 20, pochylenie: -90 }],
  }));
  blisko(s.od('6', 'N'), -27.933);
  blisko(s.od('2', 'N'), -11.22);
  blisko(s.od('3', 'N'), -15.449);
  expect(s.wynik.wyznaczalnosc.stopien).toBe(2);
});

it('ruszt z trzech belek przekazujących sobie tylko siłę pionową (S. Żukowski, odnośnik w research/22b)', () => {
  const koniec = trzyma({ y: true, wokolX: true });
  const poprzek = trzyma({ y: true, wokolZ: true });
  const s = stoi(uklad({
    wezly: [
      w('A', 0, 0, koniec), w('1', 2, 0), w('2', 4, 0), w('B', 6, 0, trzyma({ y: true, wokolX: true, wokolZ: true })),
      w('C', 2, 0, poprzek, 3), w('1g', 2, 0), w('D', 2, 0, poprzek, -3), w('E', 4, 0, poprzek, 3), w('2g', 4, 0), w('G', 4, 0, poprzek, -3),
    ],
    typy: [{}, { EI: 2 * EI }],
    prety: [
      p('AB1', 'A', '1', { przekroj: '2' }), p('AB2', '1', '2', { przekroj: '2' }), p('AB3', '2', 'B', { przekroj: '2' }), p('CD1', 'C', '1g'), p('CD2', '1g', 'D'), p('EG1', 'E', '2g'), p('EG2', '2g', 'G'),
    ],
    obciazenia: [{ rodzaj: 'sila', prety: ['CD2'], x: 1.5, P: 1 }, { rodzaj: 'liniowe', prety: ['EG1'], x1: 0, x2: 3, q1: 0.5, q2: 0.5 }],
    reszta: { ruchy: ['y', 'wokolX', 'wokolZ'], laczniki: [{ id: 'l1', a: '1', b: '1g', wiezy: { y: 'zablokowany' } }, { id: 'l2', a: '2', b: '2g', wiezy: { y: 'zablokowany' } }] },
  }));
  // Belka CD leży na AB, więc AB podpiera ją w górę. W materiale δ₂₂ jest źle zsumowane, stąd tam 0,4839, 0,0332 i 1,2880.
  blisko(s.stan.laczniki[1]!, 0.4828);
  // Obie nadliczbowe momentowe są w materiale dodatnie, gdy rozciągają górę.
  blisko(-s.do('EG1', 'M'), 0.0482, 1e-4);
  blisko(-s.do('AB3', 'M'), 1.2982);
  // Skręcania w takim ruszcie nie ma: 9 więzi, 3 belki i po 2 równania na belkę.
  expect(Math.max(...['AB1', 'CD1', 'EG2'].map((q) => Math.abs(s.od(q, 'T'))))).toBeLessThan(1e-9);
});

describe('zadania na literach', () => {
  it('zmiana l i EI przelicza cały układ: momenty rosną z l, a ugięcia z l³/EI', () => {
    const na = (u: Uklad) => { const s = stoi(u); return { M: s.od('1', 'M'), ugiecie: s.ruch('B', 'y') }; };
    const u = uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 1.5, 0), w('C', 3, 0, trzyma({ y: 2 * EI }))], prety: [p('1', 'A', 'B'), p('2', 'B', 'C', { koniecOd: { obrot: { sztywnosc: 3 * EI } } })],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 10 }, { rodzaj: 'sila', prety: ['2'], x: 0.5, P: 4 }], reszta: { zapis: { l: 1, EI } },
    });
    const [przed, po] = [na(u), na(zmienMiare(u, { l: 4, EI: 5 * EI }))];
    blisko(po.M, 4 * przed.M, 1e-6);
    blisko(po.ugiecie, (64 / 5) * przed.ugiecie, 1e-6);
  });
  it('δ z metody sił: 119,1/EI, −198,6/EI i 532,2/EI z materiału o ramie', () => {
    const wynik = policz(uklad({
      wezly: [w('A', 0, 0), w('B', 3, 4), w('D', 9, 4), w('E', 9, 0, UTWIERDZENIE)], typy: [{ EI: 1 }, { EI: 1.351 }], prety: [p('AB', 'A', 'B'), p('BD', 'B', 'D', { przekroj: '2' }), p('DE', 'D', 'E')],
      obciazenia: [{ przypadek: 'X1', rodzaj: 'silaWezla', wezel: 'A', P: 1, pochylenie: 90 }, { przypadek: 'X2', rodzaj: 'silaWezla', wezel: 'A', P: 1, kat: 180 }],
    }));
    const [i, j] = ['X1', 'X2'].map((id) => wynik.model.uklad.przypadki.findIndex((c) => c.id === id)) as [number, number];
    blisko(pracaWirtualna(wynik, i, i).razem, 119.1, 5e-4);
    blisko(pracaWirtualna(wynik, i, j).razem, -198.6, 5e-4);
    // Sprężyna dokłada 1/k = 20/EI. W materiale pierwszy składnik ma w druku 573,0 zamiast 512,2, a suma jest dobra.
    blisko(pracaWirtualna(wynik, j, j).razem + 20, 532.2, 5e-4);
  });
});
