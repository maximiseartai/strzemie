/** Wzory zamknięte. Każdy rodzaj obciążenia, podpory i połączenia ma tu wynik, który da się policzyć na kartce. */
import { describe, expect, it } from 'vitest';
import { RUCHY, wartosc, przedzialyPreta, type Ruch, type Uklad } from '../src/index.ts';
import { EI, HAK, p, policz, PRZEGUB, stoi, trzyma, uklad, UTWIERDZENIE, w, WALEK, type Obc } from './pomoc.ts';

const blisko = (a: number, b: number, dokladnosc = 1e-7) => expect(Math.abs(a - b), `${a} zamiast ${b}`).toBeLessThanOrEqual(dokladnosc * Math.max(1e-3, Math.abs(b)));
/** Wspornik w prawo od utwierdzenia, w pełnej przestrzeni, z różną sztywnością w obu kierunkach. */
const TYP = { EI, EIbok: 4000, EA: 200_000, GJ: 3000, h: 500, b: 300, alfaT: 1e-5 };
const wspornik = (L: number, obciazenia: Obc[], reszta: Partial<Uklad> = {}) => stoi(uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', L, 0)], prety: [p('1', 'A', 'B')], typy: [TYP], obciazenia, reszta: { ruchy: [...RUCHY], ...reszta },
}));

describe('wspornik w przestrzeni', () => {
  const L = 4;
  it('siła na końcu w trzech kierunkach', () => {
    const s = wspornik(L, [{ rodzaj: 'silaWezla', wezel: 'B', P: 10 }, { rodzaj: 'silaWezla', wezel: 'B', P: 6, kat: 90 }, { rodzaj: 'silaWezla', wezel: 'B', P: 20, pochylenie: 90 }]);
    blisko(s.ruch('B', 'y'), -(10 * L ** 3) / (3 * EI));
    blisko(s.ruch('B', 'z'), (6 * L ** 3) / (3 * 4000));
    blisko(s.ruch('B', 'x'), (20 * L) / 200_000);
    blisko(s.ruch('B', 'wokolZ'), -(10 * L ** 2) / (2 * EI));
    blisko(s.ruch('B', 'wokolY'), -(6 * L ** 2) / (2 * 4000));
    blisko(s.od('1', 'M'), -10 * L);
    blisko(s.od('1', 'V'), 10);
    blisko(s.od('1', 'Mbok'), -6 * L);
    blisko(s.od('1', 'Vbok'), 6);
    blisko(s.od('1', 'N'), 20);
    blisko(s.reakcja('A', 'y'), 10);
    blisko(s.reakcja('A', 'z'), -6);
    blisko(s.reakcja('A', 'x'), -20);
    blisko(s.reakcja('A', 'wokolZ'), 10 * L);
  });
  it('momenty na końcu wokół trzech osi', () => {
    const s = wspornik(L, [{ rodzaj: 'momentWezla', wezel: 'B', M: 5 }, { rodzaj: 'momentWezla', wezel: 'B', M: 3, kat: 90 }, { rodzaj: 'momentWezla', wezel: 'B', M: 2, pochylenie: 90 }]);
    // Zgodnie z zegarem na prawym końcu: ściskany dół, koniec idzie w dół.
    blisko(s.do('1', 'M'), -5);
    blisko(s.ruch('B', 'y'), -(5 * L ** 2) / (2 * EI));
    blisko(s.do('1', 'Mbok'), -3);
    blisko(s.ruch('B', 'z'), (3 * L ** 2) / (2 * 4000));
    blisko(s.do('1', 'T'), 2);
    blisko(s.ruch('B', 'wokolX'), (2 * L) / 3000);
  });
  it('obciążenie równomierne i trójkątne, ugięcie stopnia 4 i 5 w każdym miejscu', () => {
    const q = 7;
    const s = wspornik(L, [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: L, q1: 0, q2: q }, { rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: L, q1: q, q2: q, kat: 90 }]);
    const [pion] = przedzialyPreta(s.wynik, s.stan, 0, 'w');
    const [bok] = przedzialyPreta(s.wynik, s.stan, 0, 'wbok');
    for (const x of [0.5, 1.7, 3, L]) {
      blisko(wartosc(pion!.a, x), ((q * x ** 2) / (120 * L * EI)) * (20 * L ** 3 - 10 * L ** 2 * x + x ** 3));
      blisko(wartosc(bok!.a, x), ((q * x ** 2) / (24 * 4000)) * (6 * L ** 2 - 4 * L * x + x ** 2));
    }
    blisko(s.od('1', 'M'), -(q * L ** 2) / 3);
  });
  it('siły i momenty w środku pręta', () => {
    const a = 1.3;
    const s = wspornik(L, [{ rodzaj: 'sila', prety: ['1'], x: a, P: 10 }, { rodzaj: 'moment', prety: ['1'], x: a, M: 4 }, { rodzaj: 'skrecajacy', prety: ['1'], x: a, T: 3 }]);
    blisko(s.ruch('B', 'y'), -(10 * a ** 2 * (3 * L - a)) / (6 * EI) - (4 * a * (L - a / 2)) / EI);
    blisko(s.ruch('B', 'wokolX'), (3 * a) / 3000);
    blisko(s.od('1', 'M'), -10 * a - 4);
    blisko(s.do('1', 'M'), 0);
  });
  it('siła na mimośrodzie skręca, a podłużna zgina', () => {
    const s = wspornik(L, [{ rodzaj: 'sila', prety: ['1'], x: L, P: 10, mimosrod: 200 }, { rodzaj: 'sila', prety: ['1'], x: L, P: 50, pochylenie: 90, wysokosc: 500 }]);
    blisko(s.do('1', 'T'), 0);
    blisko(s.od('1', 'T'), 2);
    // 50 kN u góry przekroju 500 mm, 250 mm nad osią: ściska dół.
    blisko(s.od('1', 'M'), -10 * L - 12.5);
  });
  it('ogrzanie równomierne i nierówne', () => {
    const s = wspornik(L, [{ rodzaj: 'temperatura', prety: ['1'], roznica: 20, roznicaBok: -10, rownomierna: 30 }]);
    blisko(s.ruch('B', 'x'), 1e-5 * 30 * L);
    blisko(s.ruch('B', 'y'), -((1e-5 * 20) / 0.5) * (L ** 2 / 2));
    blisko(s.ruch('B', 'z'), ((1e-5 * 10) / 0.3) * (L ** 2 / 2));
    expect(Math.abs(s.od('1', 'M'))).toBeLessThan(1e-9);
  });
  it('siła dowolnie skierowana względem pręta pochyłego i względem pionu', () => {
    const [dx, dy] = [3, 4];
    const skos = (o: Obc) => stoi(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', dx, dy)], prety: [p('1', 'A', 'B')], typy: [TYP], obciazenia: [o] }));
    blisko(skos({ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 5, q1: 2, q2: 2 }).od('1', 'M'), -2 * 5 * (dx / 2));
    blisko(skos({ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 5, q1: 2, q2: 2, naRzut: true }).od('1', 'M'), -2 * 3 * (dx / 2));
    blisko(skos({ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 5, q1: 2, q2: 2, wzgledem: 'preta' }).od('1', 'M'), -2 * 5 * 2.5);
    blisko(skos({ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 5, q1: 2, q2: 2, wzgledem: 'preta' }).od('1', 'N'), 0);
    // Wiatr z lewej na metr wysokości.
    blisko(skos({ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 5, q1: 2, q2: 2, pochylenie: 90, naRzut: true }).od('1', 'M'), -2 * 4 * 2);
  });
  it('ugięcie od ścinania: PL/(GA_v) ponad zginanie', () => {
    const cechy = { rodzaj: 'wlasny', id: '1', A: 1500, I: 312_500, Av: 1250 } as const;
    const zbuduj = (scinanie: boolean) => stoi(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 1, 0)], prety: [p('1', 'A', 'B', { material: 'm' })], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 100 }],
      reszta: { scinanie, przekroje: [cechy], materialy: [{ id: 'm', rodzaj: 'wlasny', E: 30_000, G: 12_500 }] },
    }));
    const zginanie = 100 / (3 * 30e6 * 312_500e-8);
    blisko(-zbuduj(false).ruch('B', 'y'), zginanie);
    blisko(-zbuduj(true).ruch('B', 'y'), zginanie + 100 / (12.5e6 * 0.125));
  });
});

describe('belki i ramy niewyznaczalne', () => {
  it('belka obustronnie utwierdzona: osiadanie, obrót podpory i zmiana temperatury', () => {
    const L = 5;
    const belka = (o: Obc) => stoi(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', L, 0, UTWIERDZENIE)], prety: [p('1', 'A', 'B')], typy: [TYP], obciazenia: [o] }));
    const osiada = belka({ rodzaj: 'osiadanie', wezel: 'B', ruch: { y: -10 } });
    blisko(osiada.od('1', 'M'), -(6 * EI * 0.01) / L ** 2);
    blisko(osiada.do('1', 'M'), (6 * EI * 0.01) / L ** 2);
    const obrot = belka({ rodzaj: 'osiadanie', wezel: 'B', ruch: { wokolZ: 2 } });
    blisko(obrot.do('1', 'M'), (4 * EI * 0.002) / L);
    blisko(obrot.od('1', 'M'), -(2 * EI * 0.002) / L);
    blisko(belka({ rodzaj: 'temperatura', prety: ['1'], roznica: 0, rownomierna: 25 }).od('1', 'N'), -1e-5 * 25 * 200_000);
    blisko(belka({ rodzaj: 'temperatura', prety: ['1'], roznica: 15 }).od('1', 'M'), (EI * 1e-5 * 15) / 0.5);
  });
  it('podpora sprężysta i jej podstawa, która osiada', () => {
    const [L, k] = [4, 500];
    const belka = (o: Obc) => stoi(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', L, 0, trzyma({ y: k }))], prety: [p('1', 'A', 'B')], typy: [TYP], obciazenia: [o] }));
    const wspornika = L ** 3 / (3 * EI);
    const R = (10 * wspornika) / (wspornika + 1 / k);
    blisko(belka({ rodzaj: 'silaWezla', wezel: 'B', P: 10 }).reakcja('B', 'y'), R);
    blisko(belka({ rodzaj: 'osiadanie', wezel: 'B', ruch: { y: -8 } }).reakcja('B', 'y'), -0.008 / (wspornika + 1 / k));
  });
  it('połączenie podatne na zginanie', () => {
    const [L, c, q] = [6, 2500, 10];
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', L, 0, UTWIERDZENIE)], prety: [p('1', 'A', 'B', { koniecOd: { obrot: { sztywnosc: c } }, koniecDo: { obrot: { sztywnosc: c } } })],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: L, q1: q, q2: q }],
    }));
    blisko(s.od('1', 'M'), -((q * L ** 2) / 12) / (1 + (2 * EI) / (c * L)));
  });
  it('rama portalowa utwierdzona i przegubowa pod obciążeniem rygla i siłą poziomą', () => {
    const [l, h, q, P] = [6, 4, 10, 15];
    const rama = (podpora: typeof PRZEGUB, obciazenia: Obc[]) => stoi(uklad({
      wezly: [w('A', 0, 0, podpora), w('B', 0, h), w('C', l, h), w('D', l, 0, podpora)], prety: [p('s1', 'A', 'B'), p('r', 'B', 'C'), p('s2', 'D', 'C')], obciazenia,
    }));
    const k = h / l;
    const rownomierne: Obc[] = [{ rodzaj: 'liniowe', prety: ['r'], x1: 0, x2: l, q1: q, q2: q }];
    blisko(rama(UTWIERDZENIE, rownomierne).od('r', 'M'), -(q * l ** 2) / (6 * (k + 2)), 1e-6);
    blisko(rama(PRZEGUB, rownomierne).od('r', 'M'), -(q * l ** 2) / (4 * (2 * k + 3)), 1e-6);
    const wiatr: Obc[] = [{ rodzaj: 'silaWezla', wezel: 'B', P, pochylenie: 90 }];
    blisko(rama(PRZEGUB, wiatr).od('r', 'M'), (P * h) / 2, 1e-6);
    blisko(rama(UTWIERDZENIE, wiatr).od('r', 'M'), (P * h * 3 * k) / (2 * (6 * k + 1)), 1e-6);
  });
  it('rama trójprzegubowa: rozpór wynika z przegubu w kluczu', () => {
    const [l, h, q] = [8, 5, 12];
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, h), w('K', l / 2, h), w('C', l, h), w('D', l, 0, PRZEGUB)],
      prety: [p('1', 'A', 'B'), p('2', 'B', 'K', { koniecDo: HAK }), p('3', 'K', 'C'), p('4', 'D', 'C')],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['2', '3'], x1: 0, x2: l, q1: q, q2: q }],
    }));
    blisko(s.reakcja('A', 'x'), (q * l ** 2) / (8 * h));
    blisko(s.reakcja('D', 'y'), (q * l) / 2);
    expect(s.do('2', 'M')).toBe(0);
    expect(s.wynik.wyznaczalnosc.stopien).toBe(0);
  });
  it('wałek na pochyłej ścianie', () => {
    const L = 4;
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, trzyma({ y: true }, { z: 30 }))], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'sila', prety: ['1'], x: 1, P: 20 }],
    }));
    // Reakcja jest prostopadła do ściany pochylonej o 30°, jej część pionowa równoważy moment.
    blisko(s.reakcja('B', 'y'), 5);
    blisko(s.reakcja('B', 'x'), -5 * Math.tan(Math.PI / 6));
    blisko(s.od('1', 'N'), -5 * Math.tan(Math.PI / 6));
  });
});

describe('kratownica, ruszt i łączniki', () => {
  it('kratownica trójkątna: siły z równowagi, przemieszczenie z pracy wirtualnej', () => {
    const [a, h, P, EA] = [3, 4, 30, 50_000];
    const osiowy = { praca: 'osiowa' } as const;
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 2 * a, 0, WALEK), w('C', a, h)], prety: [p('d', 'A', 'B', osiowy), p('l', 'A', 'C', osiowy), p('p', 'B', 'C', osiowy)],
      typy: [{ EA }], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'C', P }],
    }));
    blisko(s.od('l', 'N'), -(P / 2) * (5 / 4));
    blisko(s.od('d', 'N'), (P / 2) * (3 / 4));
    blisko(-s.ruch('C', 'y'), (P * (2 * 5 * (5 / 8) ** 2 + 6 * (3 / 8) ** 2)) / EA);
    expect(s.wynik.wyznaczalnosc.stopien).toBe(0);
  });
  it('dwie belki leżące na sobie dzielą siłę w stosunku sztywności i obracają się niezależnie', () => {
    const [a, b, P] = [4, 6, 100];
    const pozioma = trzyma({ y: true, wokolX: true });
    const poprzeczna = trzyma({ y: true, wokolZ: true });
    const ruszt = (laczniki: Uklad['laczniki']) => stoi(uklad({
      wezly: [w('A', 0, 0, pozioma), w('S', a / 2, 0), w('B', a, 0, pozioma), w('C', a / 2, 0, poprzeczna, -b / 4), w('T', a / 2, 0), w('D', a / 2, 0, poprzeczna, (3 * b) / 4)],
      prety: [p('1', 'A', 'S'), p('2', 'S', 'B'), p('3', 'C', 'T'), p('4', 'T', 'D')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'S', P }], reszta: { ruchy: ['y', 'wokolX', 'wokolZ'], ...(laczniki && { laczniki }) },
    }));
    const s = ruszt([{ id: 'l', a: 'S', b: 'T', wiezy: { y: 'zablokowany' } }]);
    const [u, v] = [b / 4, (3 * b) / 4];
    const [k1, k2] = [(48 * EI) / a ** 3, (3 * EI * b) / (u ** 2 * v ** 2)];
    blisko(-s.ruch('S', 'y'), P / (k1 + k2));
    blisko(s.stan.laczniki[1]!, -(P * k2) / (k1 + k2));
    // Siła w środku belki A-B nie obraca jej przekroju, a druga belka jest podparta niesymetrycznie i się obraca.
    expect(Math.abs(s.ruch('S', 'wokolX'))).toBeLessThan(1e-12);
    expect(Math.abs(s.ruch('T', 'wokolX'))).toBeGreaterThan(1e-5);
    const podatny = ruszt([{ id: 'l', a: 'S', b: 'T', wiezy: { y: { sztywnosc: 1000 } } }]);
    blisko(podatny.stan.laczniki[1]!, -P * (1 / k1) / (1 / k1 + 1 / k2 + 1 / 1000));
  });
  it('rama przestrzenna łamana: zginanie jednego ramienia skręca drugie', () => {
    const [a, b, P] = [3, 2, 10];
    const s = stoi(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', a, 0), w('C', a, 0, undefined, b)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')], typy: [TYP],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'C', P }], reszta: { ruchy: [...RUCHY] },
    }));
    blisko(s.od('1', 'T'), P * b);
    blisko(-s.ruch('C', 'y'), (P * a ** 3) / (3 * EI) + (P * b ** 3) / (3 * EI) + (P * b * a * b) / 3000);
  });
});

it('każdy ruch podpory przenosi siłę do reakcji o tym samym kierunku', () => {
  for (const [i, r] of RUCHY.entries()) {
    const obrot = i > 2;
    const kierunek = [{ pochylenie: 90 }, { kat: 180 }, { kat: 90 }][i % 3]!;
    const obciazenie: Obc = obrot
      ? { rodzaj: 'momentWezla', wezel: 'B', M: 7, ...[{ pochylenie: 90 }, { kat: -90 }, { kat: 180 }][i % 3]! }
      : { rodzaj: 'silaWezla', wezel: 'B', P: 7, ...kierunek };
    const { stan } = stoi(uklad({ wezly: [w('A', 0, 0), w('B', 2, 1, UTWIERDZENIE)], prety: [p('1', 'A', 'B')], obciazenia: [obciazenie], reszta: { ruchy: [...RUCHY] } }));
    RUCHY.forEach((_: Ruch, k) => blisko(stan.reakcje[6 + k]!, k === i ? -7 : 0, 1e-9));
    expect(r).toBe(RUCHY[i]);
  }
  expect(() => policz(uklad({ wezly: [w('A', 0, 0), w('B', 2, 1)], prety: [p('1', 'A', 'B')] }))).toThrow();
});
