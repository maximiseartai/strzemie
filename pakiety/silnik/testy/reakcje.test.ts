/** Obwiednie reakcji i odrywanie od podpory. Wartości ręczne z tablic belek ciągłych i z równań trzech momentów, poza tym pełny przegląd kombinacji. */
import { describe, expect, it } from 'vitest';
import { analizuj, przypadkiPodstawowe, sladObliczen, zbudujModel, type Obciazenie } from '../src/index.ts';
import { TABELA_ODDZIALYWAN } from '../src/dane/oddzialywania.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila } from './pomoc.ts';

describe('obwiednia reakcji', () => {
  it('belka 3 × 6 m: skrajna podpora dostaje 105 kN, a nie 18 z jednego układu', () => {
    // Ciężar 0,3·0,5·25 = 3,75, więc g = 8,75. Tablice: R_A = 0,4·gL, od zmiennego 0,45·qL (przęsła 1 i 3) i −0,05·qL (przęsło 2).
    const p = belkaNaPodporach([0, 6, 12, 18], 18, [liniowe('g', 'G', 5, 0, 18), liniowe('q', 'A', 20, 0, 18)], (q) => { q.ciezarWlasny = true; });
    const { analiza } = policz(p);
    const [A, B] = analiza.obwiednieReakcji.sgn;
    expect(A!.Rmax).toBeCloseTo(0.85 * 1.35 * 0.4 * 8.75 * 6 + 1.5 * 0.45 * 20 * 6, 6);
    expect(A!.Rmin).toBeCloseTo(0.4 * 8.75 * 6 - 1.5 * 0.05 * 20 * 6, 6);
    // R_B: 1,1·gL oraz 1,2·qL z przęseł 1 i 2.
    expect(B!.Rmax).toBeCloseTo(0.85 * 1.35 * 1.1 * 8.75 * 6 + 1.5 * 1.2 * 20 * 6, 6);
    // Użytkowalność z tych samych układów: 1,0 i ψ2 = 0,3.
    expect(analiza.obwiednieReakcji.charakterystyczna[0]!.Rmax).toBeCloseTo(0.4 * 8.75 * 6 + 0.45 * 20 * 6, 6);
    expect(analiza.obwiednieReakcji.quasiStala[0]!.Rmax).toBeCloseTo(0.4 * 8.75 * 6 + 0.3 * 0.45 * 20 * 6, 6);
  });

  it('200 losowych belek: żadna z kombinacji 2^n nie wychodzi poza obwiednię, a któraś do niej dochodzi', () => {
    const r = losowe(20261230);
    for (let k = 0; k < 200; k++) {
      const osie = [r.z([0, 1.2])];
      for (let i = r.z([1, 2, 3]); i > 0; i--) osie.push(osie.at(-1)! + r.miedzy(3, 8));
      const L = osie.at(-1)! + r.z([0, 1.5]);
      const obciazenia: Obciazenie[] = [
        liniowe('g', 'G', r.miedzy(2, 15), 0, L, r.miedzy(2, 15)), liniowe('q', r.z(['A', 'E']), r.miedzy(5, 25), 0, L), sila('P', r.z(['G', 'A']), r.miedzy(0.2, L - 0.2), r.miedzy(10, 80)),
      ];
      const p = belkaNaPodporach(osie, L, obciazenia, (q) => { q.ciezarWlasny = true; });
      const wynik = przypadkiPodstawowe(zbudujModel(p));
      if (!wynik.ok) throw new Error(wynik.blad.opis);
      const { sgn } = policz(p).analiza.obwiednieReakcji;
      const przypadki = wynik.wartosc;
      osie.forEach((_, nr) => {
        let [min, max] = [Infinity, -Infinity];
        // Bit przypadku: stałe niekorzystne albo korzystne, zmienne działa albo nie. 6.10a: ψ0·γ_Q przy każdym zmiennym, 6.10b: γ_Q i ξ·γ_G.
        for (const b of [false, true]) {
          for (let maska = 0; maska < 2 ** przypadki.length; maska++) {
            let R = 0;
            przypadki.forEach((c, j) => {
              const tak = (maska >> j) & 1;
              const o = TABELA_ODDZIALYWAN[c.dzialanie];
              const mnoznik = o.psi === null ? (tak ? (b ? 0.85 : 1) * 1.35 : 1) : tak ? 1.5 * (b ? 1 : o.psi.psi0) : 0;
              R += mnoznik * c.reakcje[nr]!.R;
            });
            min = Math.min(min, R);
            max = Math.max(max, R);
          }
        }
        // Obciążenia A i E mają różne ψ0, ale są w jednej grupie, więc w 6.10b wszystkie są wiodące.
        expect(sgn[nr]!.Rmax, `belka ${k}, podpora ${nr}`).toBeCloseTo(max, 6);
        expect(sgn[nr]!.Rmin, `belka ${k}, podpora ${nr}`).toBeCloseTo(min, 6);
      });
    }
  });
});

describe('odrywanie od podpory', () => {
  const dwaPrzesla = (zmien?: Parameters<typeof belkaNaPodporach>[3]) =>
    belkaNaPodporach([0, 3, 9], 9, [liniowe('g', 'G', 5, 0, 9), liniowe('q', 'A', 20, 0, 9)], (p) => { p.ciezarWlasny = true; zmien?.(p); });

  it('belka 3 + 6 m: podpora A wymaga kotwy, choć w pokazanym układzie jest dociskana', () => {
    // M_B od obciążenia przęsła i: q·L³/(8·9). Przęsło 1: R_A = 1,5q − 27q/72/3 = 1,375q. Przęsło 2: R_A = −216q/72/3 = −q.
    // g = 8,75: nośność 8,75·(1,375 − 1) − 1,5·20 = −26,72 kN. EQU: 0,9·12,03 − 1,1·8,75 − 30 = −28,80 kN.
    const { analiza, jedno } = policz(dwaPrzesla());
    expect(analiza.obwiednieReakcji.sgn[0]!.Rmin).toBeCloseTo(8.75 * 0.375 - 30, 6);
    expect(analiza.obwiednieReakcji.rownowaga[0]!.Rmin).toBeCloseTo(0.9 * 1.375 * 8.75 - 1.1 * 8.75 - 30, 6);
    const s = jedno('odrywanie');
    expect(s).toMatchObject({ grupa: 'nosnosc', status: 'przekroczone', x: 0 });
    expect(s.wartosc).toBeCloseTo(1.1 * 8.75 + 30, 6);
    expect(s.granica).toBeCloseTo(0.9 * 1.375 * 8.75, 6);
    expect(s.opis).toContain('28,8 kN');
    expect(analiza.uwagi.find((u) => u.pole === 'belka.podpory.0')!.tresc).toContain('28,8 kN');
  });

  it('kotwa o wystarczającej nośności zamyka sprawdzenie, a za słaba nie', () => {
    const zKotwa = (kN: number) => policz(dwaPrzesla((p) => { p.belka.podpory[0]!.kotwa = kN; }));
    expect(zKotwa(40).jedno('odrywanie').status).toBe('spelnione');
    expect(zKotwa(40).analiza.uwagi.some((u) => u.pole === 'belka.podpory.0')).toBe(false);
    expect(zKotwa(28).jedno('odrywanie').status).toBe('przekroczone');
  });

  it('wysięg: EQU wykrywa odrywanie, którego kombinacje nośności nie widzą', () => {
    // R_min = 0,9·g·l/2 − (1,1·g + 1,5·q)·c²/(2l), l = 6, g = 10, q = 15 (raport 13, rozdz. 7).
    const zWysiegiem = (c: number) => policz(belkaNaPodporach([0, 6], 6 + c, [liniowe('g', 'G', 10, 0, 6 + c), liniowe('q', 'A', 15, 0, 6 + c)]));
    const rMin = (c: number) => 27 - (33.5 * c * c) / 12;
    const dluzszy = zWysiegiem(3.2);
    expect(dluzszy.analiza.obwiednieReakcji.rownowaga[0]!.Rmin).toBeCloseTo(rMin(3.2), 6);
    expect(dluzszy.analiza.obwiednieReakcji.sgn[0]!.Rmin).toBeGreaterThan(0);
    expect(dluzszy.jedno('odrywanie').status).toBe('przekroczone');
    const krotszy = zWysiegiem(3);
    expect(krotszy.analiza.obwiednieReakcji.rownowaga[0]!.Rmin).toBeCloseTo(rMin(3), 6);
    expect(krotszy.jedno('odrywanie').status).toBe('blisko');
  });

  it('w belce swobodnie podpartej z obciążeniem w dół nic się nie unosi', () => {
    expect(policz(belkaNaPodporach([0, 6], 6, [liniowe('q', 'A', 10, 0, 6)])).jedno('odrywanie').status).toBe('nieDotyczy');
  });

  it('ślad podaje układ, który zdecydował, i te same liczby co sprawdzenie', () => {
    const w = analizuj(dwaPrzesla());
    if (!w.ok) throw new Error('statyka');
    const [unosi, dociska] = sladObliczen(w, 'odrywanie');
    expect(unosi!.opis).toContain('tylko tu: przęsło 2');
    const s = w.analiza.sprawdzenia.find((q) => q.id === 'odrywanie')!;
    expect([unosi!.wynik, dociska!.wynik]).toEqual([s.wartosc, s.granica]);
  });
});
