/** Nośność graniczna: zadania z wykładów, wzory zamknięte i 200 losowych układów, w których kinematyka ma dać to samo co statyka. */
import { describe, expect, it } from 'vitest';
import { ukladZBelki, type Uklad } from '@strzemie/uklady';
import { belkaNaPodporach, liniowe, losowe } from '../../silnik/testy/pomoc.ts';
import { HAK, p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK, type Obc } from '../../uklady/testy/pomoc.ts';
import { kandydaci, mechanizm, mechanizmy, nosnoscStatyczna, przygotujNosnosc, rozkladMechanizmu, nosnosciZelbetu, probaBezCiezaru, schematyZniszczenia, stalaNosnosc, wPunkcie, type NosnoscPreta, type ZadanieGraniczne } from '../src/index.ts';

function zadanie(u: Uklad, nosnosci: NosnoscPreta[] = u.prety.map(() => stalaNosnosc(1))): ZadanieGraniczne {
  const z = przygotujNosnosc(u, nosnosci);
  if (!z.ok) throw new Error(z.powod);
  return z.zadanie;
}
const KRAKOW = 'http://limba.wil.pk.edu.pl/zwm/19ngra.pdf';

describe(`zadanie 16: utwierdzona, 2P w l, podpora w 4l, P w górę w 6l, podpora w 7l, ${KRAKOW}`, () => {
  const z = zadanie(uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('C', 4, 0, WALEK), w('E', 7, 0, WALEK)], prety: [p('AC', 'A', 'C'), p('CE', 'C', 'E')],
    obciazenia: [{ rodzaj: 'sila', prety: ['AC'], x: 1, P: 2 }, { rodzaj: 'sila', prety: ['CE'], x: 2, P: -1 }],
  }));
  const [A, B, C, D] = [{ pret: 0, x: 0 }, { pret: 0, x: 1 }, { pret: 0, x: 4 }, { pret: 1, x: 2 }];
  it('trzy schematy z równania pracy: 4/3, 2 i 5/4', () => {
    expect(mechanizm(z, [A, B, C]).mnoznik).toBeCloseTo(4 / 3, 9);
    expect(mechanizm(z, [C, D]).mnoznik).toBeCloseTo(2, 9);
    const trzeci = mechanizm(z, [A, B, D]);
    expect(trzeci.mnoznik).toBeCloseTo(5 / 4, 9);
    // Praca wewnętrzna 2Mθ + 2Mθ/3 + 2Mθ/3, zewnętrzna 2Pθl + 2Pθl/3.
    const teta = trzeci.zalamania.map((v) => Math.abs(v) / Math.abs(trzeci.zalamania[0]!));
    expect(teta).toEqual([1, expect.closeTo(4 / 3, 9), expect.closeTo(1, 9)]);
  });
  it('statyka daje to samo i moment nad C równy połowie M_pl', () => {
    const s = nosnoscStatyczna(z)!;
    expect(s.mnoznik).toBeCloseTo(5 / 4, 9);
    expect(s.przeguby).toHaveLength(3);
    const naC = wPunkcie(s.rozklad.rachunek, 1, 'M', 0);
    expect(Math.abs(naC)).toBeCloseTo(0.5, 9);
  });
  it('dwa oszacowania: zły mechanizm daje przedział, a dobry go zamyka', () => {
    const zly = rozkladMechanizmu(z, mechanizm(z, [A, B, C]))!;
    expect(zly.wykorzystanie).toBeGreaterThan(1);
    expect(zly.mnoznik / zly.wykorzystanie).toBeLessThan(5 / 4);
    expect(zly.najgorzej).toEqual({ pret: 1, x: 2 });
    expect(rozkladMechanizmu(z, mechanizm(z, [A, B, D]))!.wykorzystanie).toBeCloseTo(1, 9);
  });
  it('przegląd wypisuje je od najmniejszego', () => {
    expect(mechanizmy(z).slice(0, 3).map((m) => m.mnoznik)).toEqual([expect.closeTo(1.25, 9), expect.closeTo(4 / 3, 9), expect.closeTo(2, 9)]);
  });
});

describe(`zadanie 17: podpory w 0 i 8 m, przegub w 10, utwierdzenie w 18, 2P w 4 i P w górę w 14, ${KRAKOW}`, () => {
  const z = zadanie(uklad({
    wezly: [w('A', 0, 0, PRZEGUB), w('B', 8, 0, WALEK), w('G', 10, 0), w('C', 18, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BG', 'B', 'G', { koniecDo: HAK }), p('GC', 'G', 'C')],
    obciazenia: [{ rodzaj: 'sila', prety: ['AB'], x: 4, P: 2 }, { rodzaj: 'sila', prety: ['GC'], x: 4, P: -1 }],
  }));
  const [M1, B, M2, C] = [{ pret: 0, x: 4 }, { pret: 0, x: 8 }, { pret: 2, x: 4 }, { pret: 2, x: 8 }];
  it('cztery schematy: 0,25, 0,375, 1,25 i 0,75 M', () => {
    expect(mechanizm(z, [M1, C]).mnoznik).toBeCloseTo(0.25, 9);
    expect(mechanizm(z, [M1, B]).mnoznik).toBeCloseTo(0.375, 9);
    expect(mechanizm(z, [B, C]).mnoznik).toBeCloseTo(1.25, 9);
    expect(mechanizm(z, [M2, C]).mnoznik).toBeCloseTo(0.75, 9);
  });
  it('najmniejszy zostaje, a statyka go potwierdza', () => {
    expect(mechanizmy(z)[0]!.mnoznik).toBeCloseTo(0.25, 9);
    expect(nosnoscStatyczna(z)!.mnoznik).toBeCloseTo(0.25, 9);
  });
});

describe('wzory zamknięte', () => {
  const przeslo = (podpora: typeof WALEK, obciazenia: Obc[]) => zadanie(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, podpora)], prety: [p('AB', 'A', 'B')], obciazenia }));
  const q: Obc = { rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 5, q1: 1, q2: 1 };
  it('utwierdzona i podparta pod q: 11,657 M/l² i przegub w 0,586 l od utwierdzenia', () => {
    const z = przeslo(WALEK, [q]);
    const m = mechanizmy(z)[0]!;
    expect(m.mnoznik).toBeCloseTo(((6 + 4 * Math.SQRT2)) / 25, 9);
    expect(m.przeguby[1]!.x / 5).toBeCloseTo(2 - Math.SQRT2, 4);
    const s = nosnoscStatyczna(z)!;
    expect(s.mnoznik).toBeCloseTo(m.mnoznik!, 8);
    expect(s.przeguby.some((k) => Math.abs(k.x / 5 - (2 - Math.SQRT2)) < 1e-3)).toBe(true);
  });
  it('utwierdzona z obu stron: 16 M/l² i 8 M/l', () => {
    expect(nosnoscStatyczna(przeslo(UTWIERDZENIE, [q]))!.mnoznik).toBeCloseTo(16 / 25, 9);
    expect(mechanizmy(przeslo(UTWIERDZENIE, [{ rodzaj: 'sila', prety: ['AB'], x: 2.5, P: 1 }]))[0]!.mnoznik).toBeCloseTo(8 / 5, 9);
  });
  it('rama portalowa: belkowy, przechyłowy i złożony', () => {
    // Słupy 4 m, rygiel 6 m, H na górze, V w środku rygla: 8M/(V·6), 4M/(H·4) i 6M/(4H + 3V).
    const rama = (H: number, V: number) => zadanie(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: H, pochylenie: 90 }, { rodzaj: 'sila', prety: ['BC'], x: 3, P: V }],
    }));
    for (const [H, V] of [[1, 0.2], [0.1, 1], [1, 1]] as const) {
      const wzor = Math.min(4 / (3 * V), 1 / H, 6 / (4 * H + 3 * V));
      expect(mechanizmy(rama(H, V))[0]!.mnoznik, `H = ${H}, V = ${V}`).toBeCloseTo(wzor, 8);
      expect(nosnoscStatyczna(rama(H, V))!.mnoznik).toBeCloseTo(wzor, 8);
    }
  });
});

describe('belka żelbetowa 2 × 5 m, 300 × 500, C30/37, dołem 4⌀16: mechanizm wobec Próby, research/22d, rozdział 4.1', () => {
  for (const [gora, zMechanizmu, zProby] of [[4, 70.2, 70.1], [3, 65.2, 65.1], [2, 60, 59.9]] as const) {
    it(`górą ${gora}⌀16: ${zMechanizmu} i ${zProby} kN/m`, () => {
      const projekt = belkaNaPodporach([0, 5, 10], 10, [liniowe('q', 'A', 1, 0, 10)], (b) => {
        b.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 16, odX: 0, doX: 10 }, { id: 'g', polozenie: 'gora', warstwa: 1, liczba: gora, srednica: 16, odX: 0, doX: 10 }];
        // Gęste strzemiona, żeby decydowało zginanie, tak jak w badaniu.
        b.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 10, srednica: 10, ramiona: 2, rozstaw: 100 }];
      });
      const u = ukladZBelki(projekt);
      const z = zadanie({ ...u, elementy: undefined } as Uklad, nosnosciZelbetu(projekt, u));
      expect(nosnoscStatyczna(z)!.mnoznik).toBeCloseTo(zMechanizmu, 0);
      expect(mechanizmy(z)[0]!.mnoznik! / nosnoscStatyczna(z)!.mnoznik).toBeCloseTo(1, 5);
      const proba = probaBezCiezaru(projekt);
      if (!proba.ok) throw new Error(proba.powod);
      expect(proba.zgina).toBe(true);
      expect(proba.mnoznik).toBeCloseTo(zProby, 0);
      expect(proba.mnoznik / nosnoscStatyczna(z)!.mnoznik).toBeCloseTo(1, 2);
    });
  }
});

it('łuk z ośmiu prętów i rama 18 razy niewyznaczalna: najmniejszy schemat jest zamknięty statyką', () => {
  // Łuk paraboliczny, w którym każdy pręt ma własne obciążenie ciągłe.
  const n = 8;
  const punkty = Array.from({ length: n + 1 }, (_, i) => w(`w${i}`, (12 * i) / n, 12 * (i / n) * (1 - i / n), i === 0 || i === n ? PRZEGUB : undefined));
  const luk = uklad({ wezly: punkty, prety: Array.from({ length: n }, (_, i) => p(`p${i}`, `w${i}`, `w${i + 1}`)), obciazenia: Array.from({ length: n }, (_, i): Obc => ({ rodzaj: 'liniowe', prety: [`p${i}`], x1: 0, x2: Math.hypot(12 / n, punkty[i + 1]!.y - punkty[i]!.y), q1: i < 4 ? 12 : 4, q2: i < 4 ? 12 : 4 })) });
  const pietra = uklad({
    wezly: [0, 1, 2, 3].flatMap((y) => [0, 1, 2].map((x) => w(`w${x}${y}`, 6 * x, 3 * y, y === 0 ? UTWIERDZENIE : undefined))),
    prety: [1, 2, 3].flatMap((y) => [...[0, 1, 2].map((x) => p(`s${x}${y}`, `w${x}${y - 1}`, `w${x}${y}`)), ...[0, 1].map((x) => p(`r${x}${y}`, `w${x}${y}`, `w${x + 1}${y}`))]),
    obciazenia: [1, 2, 3].flatMap((y): Obc[] => [{ rodzaj: 'silaWezla', wezel: `w0${y}`, P: 12, pochylenie: 90 }, ...[0, 1].map((x): Obc => ({ rodzaj: 'liniowe', prety: [`r${x}${y}`], x1: 0, x2: 6, q1: 10, q2: 10 }))]),
  });
  for (const u of [luk, pietra]) {
    const z = zadanie(u, u.prety.map(() => stalaNosnosc(60)));
    const s = nosnoscStatyczna(z)!;
    const [naj] = schematyZniszczenia(z, s);
    expect(naj!.mnoznik! / s.mnoznik).toBeCloseTo(1, 4);
    expect(rozkladMechanizmu(z, naj!)!.wykorzystanie).toBeLessThan(1 + 1e-3);
  }
  expect(zadanie(pietra).stopien).toBe(18);
});

/** Belka ciągła albo rama z jednym lub dwoma przęsłami, z siłami i obciążeniem ciągłym, każdy pręt z inną nośnością dołem i górą. */
function losowyUkladGraniczny(ziarno: number): { u: Uklad; nosnosci: NosnoscPreta[] } {
  const r = losowe(ziarno * 911);
  const m = (a: number, b: number) => Math.round(r.miedzy(a, b) * 10) / 10;
  const belka = r.los() < 0.5;
  const obciazenia: Obc[] = [];
  const naPrecie = (id: string, L: number, bok = false) => {
    const pochylenie = bok ? r.z([90, -90]) : 0;
    if (r.los() < 0.5) obciazenia.push({ rodzaj: 'sila', prety: [id], x: m(0.2, 0.8) * L, P: m(5, 40) * r.z([1, 1, -1]), pochylenie });
    else obciazenia.push({ rodzaj: 'liniowe', prety: [id], x1: 0, x2: r.los() < 0.7 ? L : 0.6 * L, q1: m(2, 12), q2: m(2, 12), pochylenie });
  };
  if (belka) {
    const L = Array.from({ length: r.z([1, 2, 3]) }, () => m(3, 7));
    const x = L.reduce<number[]>((t, l) => [...t, t.at(-1)! + l], [0]);
    const wezly = x.map((v, i) => w(`w${i}`, v, 0, i === 0 ? r.z([UTWIERDZENIE, PRZEGUB]) : i === L.length ? r.z([UTWIERDZENIE, WALEK]) : WALEK));
    L.forEach((l, i) => { if (i === 0 || r.los() < 0.7) naPrecie(`p${i}`, l); });
    return { u: uklad({ wezly, prety: L.map((_, i) => p(`p${i}`, `w${i}`, `w${i + 1}`)), obciazenia }), nosnosci: L.map(() => stalaNosnosc(m(20, 80), m(20, 80))) };
  }
  const [h, l] = [m(3, 5), m(4, 8)];
  const wezly = [w('A', 0, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('B', r.z([0, 0, 1]), h), w('C', l, h), w('D', l, 0, r.z([UTWIERDZENIE, PRZEGUB, WALEK]))];
  const dl = Math.hypot(wezly[1]!.x, h);
  naPrecie('BC', l - wezly[1]!.x);
  if (r.los() < 0.6) obciazenia.push({ rodzaj: 'silaWezla', wezel: 'B', P: m(5, 30), pochylenie: 90 });
  if (r.los() < 0.4) naPrecie('AB', dl, true);
  return { u: uklad({ wezly, prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', r.los() < 0.2 ? { koniecDo: HAK } : {}), p('CD', r.z(['C', 'D']), 'X')].map((q) => (q.do === 'X' ? { ...q, do: q.od === 'C' ? 'D' : 'C' } : q)), obciazenia }), nosnosci: [0, 1, 2].map(() => stalaNosnosc(m(20, 80), m(20, 80))) };
}

it('200 losowych belek i ram: najmniejszy mechanizm z równania pracy to największe obciążenie z rozkładu momentów', () => {
  let [sprawdzone, ruchome, stopni] = [0, 0, 0];
  for (let ziarno = 1; sprawdzone < 200; ziarno++) {
    const { u, nosnosci } = losowyUkladGraniczny(ziarno);
    const g = przygotujNosnosc(u, nosnosci);
    if (!g.ok) continue;
    const z = g.zadanie;
    const s = nosnoscStatyczna(z);
    // Obciążenie, które niczego nie zgina, można zwiększać bez końca.
    if (!s) continue;
    const [m] = mechanizmy(z, 40);
    expect(m!.mnoznik! / s.mnoznik, `ziarno ${ziarno}, SSN = ${z.stopien}: ${m!.mnoznik} i ${s.mnoznik}`).toBeCloseTo(1, 5);
    // Żaden mechanizm nie schodzi poniżej statyki, a jego własny rozkład nigdy nie wychodzi ponad nią.
    const k = kandydaci(z);
    const inny = mechanizm(z, k.slice(0, z.stopien + 1));
    if (inny.mnoznik !== null) {
      expect(inny.mnoznik).toBeGreaterThan(s.mnoznik * (1 - 1e-6));
      const dol = rozkladMechanizmu(z, inny)!;
      expect(dol.mnoznik / dol.wykorzystanie).toBeLessThan(s.mnoznik * (1 + 1e-6));
    }
    const koniec = rozkladMechanizmu(z, m!)!;
    expect(koniec.wykorzystanie, `ziarno ${ziarno}: rozkład przy najmniejszym mechanizmie`).toBeLessThan(1 + 1e-4);
    sprawdzone++;
    if (m!.przeguby.some((q) => k.some((c) => c.ruchome && c.pret === q.pret && q.x > c.ruchome.od && q.x < c.ruchome.do && q.x !== c.x))) ruchome++;
    stopni = Math.max(stopni, z.stopien);
  }
  expect(ruchome).toBeGreaterThan(50);
  expect(stopni).toBeGreaterThan(2);
}, 60_000);
