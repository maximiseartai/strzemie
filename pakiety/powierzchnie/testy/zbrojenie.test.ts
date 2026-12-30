import { betonKlasy } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { kombinacjeSgn, policz, silyWymiarujace, stanPlyty, stanTarczy, szczytyZalezneOdSiatki, woodArmer, zbrojenieNaMoment, zbrojeniePlyty, zbrojenieTarczy } from '../src/index.ts';
import { belkaSciana, okno, plyta, prostokat } from './pomoc.ts';

/** Losowe pola z ziarnem, żeby test zawsze sprawdzał to samo. */
function losowe(ile: number): [number, number, number][] {
  let z = 20261230;
  const liczba = () => { z = (z * 1103515245 + 12345) % 2147483648; return 100 * (z / 1073741824 - 1); };
  return Array.from({ length: ile }, () => [liczba(), liczba(), liczba()]);
}

describe('Wood i Armer', () => {
  it('nośność wystarcza w każdym kierunku, a w którymś jest wykorzystana cała', () => {
    for (const [Mx, My, Mxy] of losowe(400)) {
      const v = woodArmer(Mx, My, Mxy);
      let [dol, gora] = [Infinity, Infinity];
      for (let i = 0; i < 720; i++) {
        const t = (i * Math.PI) / 720;
        const [c, s] = [Math.cos(t), Math.sin(t)];
        const M = Mx * c * c + My * s * s + 2 * Mxy * s * c;
        dol = Math.min(dol, v.dolX * c * c + v.dolY * s * s - M);
        gora = Math.min(gora, v.goraX * c * c + v.goraY * s * s + M);
      }
      for (const [zapas, x, y] of [[dol, v.dolX, v.dolY], [gora, v.goraX, v.goraY]] as const) {
        expect(zapas).toBeGreaterThan(-1e-9);
        if (x + y > 0) expect(zapas).toBeLessThan(0.02);
      }
    }
  });

  it('zbrojenie płyty z projektu wykładowcy: 5,92 kNm/m daje 2,02 cm², a 7,07 kNm/m 2,43 cm² (research/22c, zadanie 4)', () => {
    const beton = betonKlasy('C25/30');
    const m = { beton, fcd: 25 / 1.4, fyd: 420, fyk: 483 };
    expect(zbrojenieNaMoment(5.92, 72, m)).toBeCloseTo(2.02, 2);
    expect(zbrojenieNaMoment(7.07, 72, m)).toBeCloseTo(2.43, 2);
    expect(zbrojenieNaMoment(60, 72, m)).toBeNull();
  });

  it('w kwadratowej płycie dołem najwięcej prętów jest w środku, a górą w narożach', () => {
    const p = plyta({ obrys: prostokat(6, 6), obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 12 }], podpory: (['dol', 'prawa', 'gora', 'lewa'] as const).map((krawedz) => ({ id: krawedz, rodzaj: 'krawedz', krawedz, ugiecie: 'zablokowany', obrot: 'wolny' })) });
    const w = policz(p);
    if (!w.ok) throw new Error();
    const z = zbrojeniePlyty(w, [stanPlyty(w, [1])]);
    const { dolX, goraX } = z.najwieksze;
    // W narożu cały moment skręcający idzie w pręty górne i dolne, i jest tam większy niż moment w środku przęsła.
    expect(Math.min(goraX.miejsce.x, 6 - goraX.miejsce.x)).toBeLessThan(0.3);
    expect(dolX.As).toBeGreaterThan(z.minimalne.x);
    expect(z.d.x - z.d.y).toBe(12);
    expect(z.uwagi).toEqual([]);
  });
});

describe('załącznik F', () => {
  it('pręty i ściskany beton razem dają zadane naprężenia', () => {
    for (const [sx, sy, t] of losowe(400)) {
      const v = silyWymiarujace(sx, sy, t);
      expect(Math.min(v.ftdX, v.ftdY)).toBeGreaterThanOrEqual(0);
      // To, co zostaje betonowi po odjęciu prętów: bez rozciągania i ze ściskaniem równym σ_cd.
      const [bx, by] = [sx - v.ftdX, sy - v.ftdY];
      const [srodek, promien] = [(bx + by) / 2, Math.hypot((bx - by) / 2, t)];
      expect(srodek + promien).toBeLessThan(1e-9);
      expect(srodek - promien).toBeCloseTo(-v.sigmaCd, 9);
    }
  });

  it('ściana dostaje nie mniej niż 0,1% z każdej strony i ostrzeżenie o narożach okna', () => {
    const p = belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)] });
    const w = policz(p);
    if (!w.ok) throw new Error();
    const z = zbrojenieTarczy(w, [stanTarczy(w, [1])]);
    expect(z.minimalne).toBeCloseTo(5, 9);
    expect(z.rozstaw).toBe(300);
    expect(z.uwagi.map((u) => u.tresc).join()).toContain('zależy od siatki');
    expect(szczytyZalezneOdSiatki(p)).toHaveLength(4);
    expect(szczytyZalezneOdSiatki(belkaSciana())).toHaveLength(0);
  });
});

describe('kombinacje', () => {
  it('(6.10a) i (6.10b) z załącznikiem krajowym, każde zmienne raz wiodące', () => {
    const przypadki = [{ id: 'G', nazwa: '', dzialanie: 'G' }, { id: 'Q', nazwa: '', dzialanie: 'A' }, { id: 'S', nazwa: '', dzialanie: 'snieg' }] as const;
    const lista = kombinacjeSgn({ ...plyta({ obrys: prostokat(1, 1), podpory: [], obciazenia: [] }), przypadki: [...przypadki] }).map((k) => k.mnozniki.map((m) => Number(m.toFixed(4))));
    expect(lista).toContainEqual([1.35, 1.05, 0.75]);
    expect(lista).toContainEqual([1.1475, 1.5, 0.75]);
    expect(lista).toContainEqual([1.1475, 1.05, 1.5]);
    expect(lista).toContainEqual([1, 0, 0]);
  });
});
