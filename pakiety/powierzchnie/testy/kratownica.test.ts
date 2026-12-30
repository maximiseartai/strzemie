/** Dwa przykłady z literatury, a dalej to, czego kratownica ma pilnować sama. */
import { describe, expect, it } from 'vitest';
import { podpowiedzKratownice, poleNaprezen, policz, policzKratownice, stanTarczy, type Kratownica, type PoliczonaKratownica, type Tarcza } from '../src/index.ts';
import { belkaSciana, okno, prostokat, tarcza } from './pomoc.ts';

type Wezly = Record<string, [number, number, string[]?]>;
const kratownica = (wezly: Wezly, prety: string): Kratownica => ({
  wezly: Object.entries(wezly).map(([id, [x, y, na]]) => ({ id, x, y, ...(na ? { na } : {}) })),
  prety: prety.split(' ').map((v) => { const [id, od, d] = v.split(/[:-]/) as [string, string, string]; return { id, od, do: d }; }),
});
const sila = (k: PoliczonaKratownica, id: string) => k.prety.find((r) => r.id === id)!;
const wezel = (k: PoliczonaKratownica, id: string) => k.wezly.find((v) => v.id === id)!;

describe('ECP, Eurocode 2 Worked Examples 2017, przykład 6.8: belka-ściana 5,4 × 3 m', () => {
  // Źródło ma f_yd = 391,3 MPa i γ_C = 1,5.
  const p = belkaSciana({ materialy: { beton: 'C25/30', stal: 'B500SP', ciezar: 25 }, parametry: { ...belkaSciana().parametry, gammaC: 1.5, gammaS: 500 / 391.3 } });
  const k = policzKratownice(p, [1], kratownica(
    { 1: [1.5, 2.9, ['nad']], 2: [1.5, 2.18], 3: [0.2, 0.18, ['L']], 4: [1.5, 0.18, ['pod']], 5: [3.9, 2.9, ['nad']], 6: [3.9, 2.18], 7: [5.2, 0.18, ['R']], 8: [3.9, 0.18, ['pod']] },
    'C1:1-2 C2:2-6 C3:2-3 T1:3-4 T2:4-2 T:4-8 C1p:5-6 C3p:6-7 T1p:7-8 T2p:8-6',
  ));

  it.each([['C1', -405], ['C3', -966], ['T1', 526], ['T2', 405], ['C2', -526]])('%s = %d kN', (id, N) => {
    expect(sila(k, id).N / N).toBeCloseTo(1, 2);
  });

  it('ściągi 1344 i 1035 mm²', () => {
    expect(100 * sila(k, 'T1').sciag!.As).toBeCloseTo(1345, -1);
    expect(100 * sila(k, 'T2').sciag!.As).toBeCloseTo(1035, -1);
  });

  it('węzeł przy słupie: docisk 8,1 MPa, krzyżulec 531,6 mm i 7,27 MPa, granica 12,75 MPa', () => {
    const v = wezel(k, '3');
    expect(v.rodzaj).toBe('CCT');
    expect(v.reakcja.y).toBeCloseTo(810, 3);
    expect(v.docisk!.sigma).toBeCloseTo(8.1, 3);
    expect(v.docisk!.granica).toBeCloseTo(12.75, 9);
    expect(sila(k, 'C3').krzyzulec!.szerokosc).toBeCloseTo(531.6, 1);
    expect(sila(k, 'C3').krzyzulec!.sigma).toBeCloseTo(7.27, 2);
  });

  it('kroki podają te same liczby', () => {
    expect(k.kroki.map((s) => Number(s.wynik.toPrecision(3)))).toEqual([1350, 12.8, 7.27]);
    expect(k.wRownowadze).toBe(true);
    expect(k.uwagi).toEqual([]);
  });
});

/** Ściana z otworem 4 × 2 m i uskokiem, siła 2560 kN: Ghoraba i in., JSEAM 2020 3(4), rozdział 4, rys. 4 do 6. */
const zUskokiem = (): Tarcza => tarcza({
  grubosc: 305, otwory: [okno(2.35, 2, 4, 2)],
  obrys: [{ id: 'dol', x: 0, y: 0 }, { id: 'prawa', x: 12.7, y: 0 }, { id: 'polka', x: 12.7, y: 3.5 }, { id: 'uskok', x: 8.6, y: 3.5 }, { id: 'gora', x: 8.6, y: 6 }, { id: 'lewa', x: 0, y: 6 }],
  podpory: [{ id: 'L', rodzaj: 'slup', krawedz: 'dol', s: 0.35, szerokosc: 400, x: 'zablokowany', y: 'zablokowany' }, { id: 'R', rodzaj: 'slup', krawedz: 'dol', s: 12.35, szerokosc: 400, x: 'wolny', y: 'zablokowany' }],
  obciazenia: [{ id: 'F', rodzaj: 'sila', przypadek: 'P', krawedz: 'gora', s: 4.25, P: 2560, szerokosc: 600 }],
});

describe('ściana z otworem i uskokiem, Ghoraba i in. 2020', () => {
  // Rysunek podaje odstępy węzłów, a nie odległość od krawędzi. Dolne stoją 50 mm nad spodem.
  const d = 0.05;
  const k = policzKratownice(zUskokiem(), [1], kratownica({
    1: [4.35, 5.9 + d, ['F']], 3: [1.75, 4 + d], 4: [6.95, 4 + d], 5: [0.35, 1.8 + d], 6: [3.017, 1.8 + d], 7: [5.683, 1.8 + d], 8: [8.35, 1.8 + d], 9: [10.35, 1.8 + d],
    10: [12.35, d, ['R']], 11: [10.35, d], 12: [5.683, d], 13: [3.017, d], 14: [0.35, d, ['L']],
  }, 'C1:1-3 C2:1-4 T1:3-4 C3:3-5 C4:4-8 T2:5-6 T3:6-7 C5:7-8 C6:8-9 C7:5-14 C8:14-6 T4:6-13 C9:13-7 T5:7-12 C10:12-8 C11:8-11 T6:9-11 C12:9-10 T7:14-13 T8:13-12 T9:12-11 T10:11-10'));

  it('kratownica jest chwiejna, a i tak stoi pod swoim obciążeniem', () => {
    // 13 węzłów to 26 równań, a niewiadomych jest 22 + 3.
    expect(k.prety.length + 3).toBeLessThan(2 * k.wezly.length);
    expect(k.wRownowadze).toBe(true);
    expect(k.uwagi.map((u) => u.tresc).filter((t) => !t.includes('miażdży'))).toEqual([]);
  });

  // Źródło zaokrągla kąty do stopnia, stąd tolerancja 2,5%.
  it.each([
    ['C1', -2166.7], ['T1', 951], ['C3', -1512.2], ['T2', 813], ['C7', -1278.3], ['C8', -761.8], ['T4', 425.6], ['T7', 631.5], ['T8', 1275.7], ['T9', 1893], ['T10', 949.7], ['C11', -1273.2], ['C12', -1273.2], ['T6', 852.6],
  ])('%s = %d kN', (id, N) => expect(Math.abs(sila(k, id).N / N - 1)).toBeLessThan(0.025));

  it('C6 to 950 kN, a nie 238,1 jak w źródle, bo inaczej węzeł 9 nie jest w równowadze', () => {
    // W węźle 9 schodzą się tylko C6, pionowy T6 i C12, więc C6 musi być równe poziomej składowej C12.
    expect(-sila(k, 'C6').N).toBeCloseTo(1273.2 * Math.cos(Math.atan(1.8 / 2)), -1);
  });
});

describe('poprawianie kratownicy', () => {
  const zJednaSila = belkaSciana({ obciazenia: [{ id: 'F', rodzaj: 'sila', przypadek: 'P', krawedz: 'gora', s: 2.7, P: 1000, szerokosc: 400 }] });
  const trojkat = (x: number, y = 2.8) => kratownica({ A: [0.2, 0.18, ['L']], B: [5.2, 0.18, ['R']], C: [x, y, ['F']] }, 'l:A-C p:B-C d:A-B');

  it('siła w trójkącie to P·a/z, a wyższa kratownica potrzebuje mniej stali', () => {
    const [nizsza, wyzsza] = [policzKratownice(zJednaSila, [1], trojkat(2.7, 1.8)), policzKratownice(zJednaSila, [1], trojkat(2.7))];
    expect(sila(wyzsza, 'd').N).toBeCloseTo((500 * 2.5) / 2.62, 3);
    expect(wyzsza.masaSciagow).toBeLessThan(nizsza.masaSciagow);
  });

  it('bez ściągu mówi, w którym węźle i ile brakuje', () => {
    const k = policzKratownice(zJednaSila, [1], { ...trojkat(2.7), prety: trojkat(2.7).prety.filter((r) => r.id !== 'd') });
    expect(k.wRownowadze).toBe(false);
    expect(k.uwagi.map((u) => u.tresc).join(' ')).toMatch(/Węzeł B nie jest w równowadze, brakuje \d+ kN w lewo/);
  });

  it('obciążenie rozłożone dzieli się na węzły tak, że wypadkowa zostaje na miejscu, gdziekolwiek je przesunąć', () => {
    const p = belkaSciana({ obciazenia: [{ id: 'q', rodzaj: 'krawedziowe', przypadek: 'P', krawedz: 'gora', q: 60, q2: 180 }] });
    for (const [a, b] of [[1.35, 4.05], [1, 4.5], [2.2, 3.1]] as const) {
      const k = policzKratownice(p, [1], kratownica({ A: [0.2, 0.18, ['L']], B: [5.2, 0.18, ['R']], C: [a, 2.6, ['q']], D: [b, 2.6, ['q']] }, '1:A-C 2:C-D 3:D-B 4:A-B 5:A-D 6:B-C'));
      const [C, D] = [wezel(k, 'C').sila, wezel(k, 'D').sila];
      expect(C.y + D.y).toBeCloseTo(-120 * 5.4, 6);
      // Krawędź górna zaczyna się z prawej, więc większe q2 jest z lewej: wypadkowa 2,25 m od lewego końca.
      expect((C.y * a + D.y * b) / (C.y + D.y)).toBeCloseTo((5.4 * (60 + 2 * 60)) / (3 * 240) + 0.9, 2);
      expect(k.wRownowadze).toBe(true);
    }
  });

  it('pręt przez otwór i zmiażdżony węzeł są błędami', () => {
    const p = { ...zJednaSila, grubosc: 100, otwory: [okno(1, 0.8, 1, 1)] };
    const tresc = policzKratownice(p, [1], trojkat(2.7)).uwagi.map((u) => u.tresc).join(' ');
    expect(tresc).toContain('wychodzi z betonu');
    expect(tresc).toContain('beton się miażdży');
  });
});

describe('podpowiedź', () => {
  const podpowiedz = (p: Tarcza) => {
    const w = policz(p);
    if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
    const s = stanTarczy(w, [1]);
    const k = podpowiedzKratownice(w, s, [1])!;
    return { k, s, wynik: policzKratownice(p, [1], k, poleNaprezen(w, s)) };
  };

  it('ECP 6.8 dostaje układ z podręcznika: wieszaki, ściąg dołem i dwa krzyżulce', () => {
    const { k, wynik } = podpowiedz(belkaSciana());
    expect(wynik.wRownowadze).toBe(true);
    const x = new Map(k.wezly.map((v) => [v.id, v.x]));
    const wieszaki = wynik.prety.filter((r) => r.N > 0 && Math.abs(x.get(r.od)! - x.get(r.do)!) < 0.01);
    expect(wieszaki.map((r) => Math.round(r.N))).toEqual([405, 405]);
    expect(Math.max(...wynik.prety.map((r) => -r.N))).toBeGreaterThan(850);
    expect(wynik.prety).toHaveLength(8);
  });

  it('nad środkową podporą ściany ciągłej ściąg jest górą', () => {
    const { k, wynik } = podpowiedz(belkaSciana({
      obrys: prostokat(9, 3), obciazenia: [belkaSciana().obciazenia[0]!],
      podpory: [0.2, 4.5, 8.8].map((s, i) => ({ id: `S${i}`, rodzaj: 'slup', krawedz: 'dol', s, szerokosc: 400, x: i === 0 ? 'zablokowany' : 'wolny', y: 'zablokowany' })),
    }));
    const gorne = new Set(k.wezly.filter((v) => v.y > 2).map((v) => v.id));
    const [a, b] = [Math.min(...k.wezly.filter((v) => gorne.has(v.id) && v.x < 4.5).map((v) => 4.5 - v.x)), Math.min(...k.wezly.filter((v) => gorne.has(v.id) && v.x > 4.5).map((v) => v.x - 4.5))];
    expect(Math.abs(a - b)).toBeLessThan(0.1);
    expect(wynik.prety.some((r) => r.N > 50 && gorne.has(r.od) && gorne.has(r.do))).toBe(true);
    expect(wynik.wRownowadze).toBe(true);
  });

  it('omija otwór, jest w równowadze w każdym jego położeniu i nie ma prętów, które kończą się donikąd', () => {
    for (let i = 0; i < 12; i++) {
      const { k, wynik } = podpowiedz(belkaSciana({ otwory: [okno(0.6 + 0.24 * i, 0.9, 1.4, 1.1)] }));
      expect(wynik.wRownowadze).toBe(true);
      for (const v of k.wezly) if (!v.na) expect(k.prety.filter((r) => r.od === v.id || r.do === v.id).length).toBeGreaterThan(1);
      expect(wynik.uwagi.filter((u) => u.poziom === 'blad' && u.tresc.includes('betonu'))).toEqual([]);
    }
  });
});
