import { describe, expect, it } from 'vitest';
import { policzMiary, rekordBelki, spelniaProg, wspolczynnikK, type Miary, type Rekord } from '../src/index.ts';

const wzor = rekordBelki({
  b_mm: 300, h_mm: 500, l_eff_mm: 5000, beton: 'C30/37', c_nom_mm: 30, n_dol_szt: 3, fi_dol_mm: 20, n_gora_szt: 2, fi_gora_mm: 12,
  fi_strz_mm: 8, n_ciec_strz: 2, s_strz_mm: 150, m_qp_knm: 80,
}, { id: 'x', zbior: 'wlasny' });
const belki = (zmiany: Partial<Rekord>[]): Rekord[] => zmiany.map((z, i) => ({ ...wzor, ...z, id: `B-${i + 1}` }));

describe('miary policzone ręcznie', () => {
  it('nośność: pięć belek o q = 1,03; 0,95; 1,10; 1,00; 0,98', () => {
    const m = policzMiary(belki([100, 200, 300, 400, 500].map((m_rd_knm) => ({ m_rd_knm }))), 'm_rd_knm', [103, 190, 330, 400, 490]);
    expect(m.liczba).toBe(5);
    expect(m.mape).toBeCloseTo((3 + 5 + 10 + 0 + 2) / 5, 9);
    expect(m.p50).toBeCloseTo(3, 9);
    expect(m.p95).toBeCloseTo(10, 9);
    expect(m.niebezpieczne).toBeCloseTo(40, 9);
    expect(m.niebezpieczneOPonad5).toBeCloseTo(20, 9);
    expect(m.najgorszy!.id).toBe('B-3');
    expect(m.najgorszy!.odchylka).toBeCloseTo(10, 9);
    expect(m.sredniaQ).toBeCloseTo(1.012, 9);
    // Odchylenia od średniej: 0,018; −0,062; 0,088; −0,012; −0,032, suma kwadratów 0,01308, przez 4.
    expect(m.zmiennoscQ).toBeCloseTo((100 * Math.sqrt(0.01308 / 4)) / 1.012, 9);
    expect(m.r2).toBeCloseTo(1 - (9 + 100 + 900 + 0 + 100) / 100_000, 9);
    expect(m.kara).toBeCloseTo((3 * 3 + 5 + 3 * 10 + 0 + 2) / 5, 9);
    expect(m.decyzja).toBeNull();
  });

  it('rysa: niezarysowana belka liczy się tylko do trafności zarysowania i decyzji', () => {
    const m = policzMiary(belki([{ w_k_mm: 0 }, { w_k_mm: 0.2 }, { w_k_mm: 0.4 }, { w_k_mm: 0 }]), 'w_k_mm', [0, 0.25, 0.28, 0.1]);
    expect(m.liczba).toBe(2);
    expect(m.mape).toBeCloseTo((25 + 30) / 2, 9);
    expect(m.niebezpieczneOPonad5).toBeCloseTo(50, 9);
    expect(m.najgorszy!.id).toBe('B-3');
    expect(m.najgorszy!.odchylka).toBeCloseTo(-30, 9);
    expect(m.kara).toBeCloseTo((25 + 3 * 30) / 2, 9);
    // Trzecia belka ma rysę 0,4 mm, a algorytm mówi 0,28, więc przepuszcza ją błędnie.
    expect(m.decyzja).toEqual({ zgodna: 75, blednieDobra: 25 });
    expect(m.zgodnoscZarysowania).toBe(75);
  });

  it('ugięcie: granica L/250 = 20 mm, zaniżenie jest niebezpieczne', () => {
    const m = policzMiary(belki([{ f_mm: 19 }, { f_mm: 22 }]), 'f_mm', [20.9, 19.8]);
    expect(m.mape).toBeCloseTo(10, 9);
    expect(m.niebezpieczne).toBe(50);
    expect(m.najgorszy!.id).toBe('B-2');
    expect(m.decyzja).toEqual({ zgodna: 0, blednieDobra: 50 });
  });

  it('gdy nic nie jest zawyżone, nie ma najgorszego przypadku', () => {
    expect(policzMiary(belki([{ v_rd_kn: 100 }]), 'v_rd_kn', [90]).najgorszy).toBeNull();
  });
});

describe('współczynnik bezpieczeństwa', () => {
  const dwiescie = (wielkosc: 'm_rd_knm' | 'w_k_mm') => belki(Array.from({ length: 200 }, () => ({ [wielkosc]: 100 })));

  it('dla nośności pomija jedną najgorszą z 200 i dzieli przez 199. stosunek', () => {
    const q = Array.from({ length: 200 }, (_, i) => 100 * (1 + i / 1000));
    expect(wspolczynnikK(dwiescie('m_rd_knm'), 'm_rd_knm', q)).toBeCloseTo(1 / 1.198, 12);
    expect(wspolczynnikK(dwiescie('m_rd_knm'), 'm_rd_knm', q.map((v) => v * 0.5))).toBe(1);
  });

  it('dla rysy działa lustrzanie i nigdy nie zmniejsza wyniku', () => {
    const q = Array.from({ length: 200 }, (_, i) => 100 * (1 - i / 1000));
    expect(wspolczynnikK(dwiescie('w_k_mm'), 'w_k_mm', q)).toBeCloseTo(1 / 0.802, 12);
    expect(wspolczynnikK(dwiescie('w_k_mm'), 'w_k_mm', q.map((v) => v * 2))).toBe(1);
  });
});

describe('progi', () => {
  const prog = { mape: 3, p95: 8, niebezpieczneOPonad5: 0.5, najgorszy: 10, mapeBezpieczna: 5 };
  const m = (zmiany: Partial<Miary>): Miary => ({ ...policzMiary(belki([{ m_rd_knm: 100 }]), 'm_rd_knm', [100]), ...zmiany });

  it.each([
    ['testowy', 'srodkowa', { mape: 3, p95: 8 }, true],
    ['testowy', 'srodkowa', { mape: 3, p95: 8.1 }, false],
    ['testowy', 'bezpieczna', { mape: 5, niebezpieczneOPonad5: 0.5, najgorszy: { id: 'a', odchylka: 10 } }, true],
    ['testowy', 'bezpieczna', { mape: 5, najgorszy: { id: 'a', odchylka: 10.1 } }, false],
    ['poza_zakresem', 'srodkowa', { mape: 6, p95: 50 }, true],
    ['poza_zakresem', 'bezpieczna', { mape: 10, niebezpieczneOPonad5: 1.1 }, false],
    ['trudny', 'srodkowa', { mape: 50 }, null],
    ['trudny', 'bezpieczna', { mape: 50, niebezpieczneOPonad5: 0.4 }, true],
    ['trudny', 'bezpieczna', { mape: 1, niebezpieczneOPonad5: 0.6 }, false],
  ] as const)('%s, wersja %s, %o: %s', (zbior, wersja, zmiany, oczekiwane) => {
    expect(spelniaProg(zbior, wersja, m(zmiany), prog)).toBe(oczekiwane);
  });
});
