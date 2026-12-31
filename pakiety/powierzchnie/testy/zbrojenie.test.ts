import { betonKlasy } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { doborPretow, kombinacjeSgn, krokiZbrojenia, momentyWKombinacjach, policz, pretyNaMetr, silyWymiarujace, stanPlyty, stanTarczy, szczytyZalezneOdSiatki, woodArmer, zbrojenieNaMoment } from '../src/index.ts';
import { zbrojeniePlytyWStanach, zbrojenieTarczyWStanach } from '../src/zbrojenie.ts';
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
    const z = zbrojeniePlytyWStanach(w, [stanPlyty(w, [1])]);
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
    const z = zbrojenieTarczyWStanach(w, [stanTarczy(w, [1])]);
    expect(z.minimalne).toBeCloseTo(5, 9);
    expect(z.rozstaw).toBe(300);
    expect(z.uwagi.map((u) => u.tresc).join()).toContain('zależy od siatki');
    expect(szczytyZalezneOdSiatki(p)).toHaveLength(4);
    expect(szczytyZalezneOdSiatki(belkaSciana())).toHaveLength(0);
  });
});

describe('pręty na metr', () => {
  it('rozstaw schodzi w dół do 10 mm, nie przekracza największego, a za gęsty nie powstaje', () => {
    // ⌀10 ma 0,785 cm², więc 5,2 cm²/m to pręt co 151 mm.
    expect(pretyNaMetr(5.2, 10, 250)).toMatchObject({ srednica: 10, rozstaw: 150 });
    expect(pretyNaMetr(5.24, 10, 250)!.rozstaw).toBe(140);
    expect(pretyNaMetr(0.5, 10, 250)!.rozstaw).toBe(250);
    expect(pretyNaMetr(40, 10, 250)).toBeNull();
    expect(pretyNaMetr(NaN, 10, 250)).toBeNull();
  });

  const swobodna = (srednica = 10, obrot: 'wolny' | 'zablokowany' = 'wolny') => {
    const p = plyta({ obrys: prostokat(6, 6), zbrojenie: { otulina: 25, srednica }, obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 15 }], podpory: ['dol', 'prawa', 'gora', 'lewa'].map((krawedz) => ({ id: krawedz, rodzaj: 'krawedz', krawedz, ugiecie: 'zablokowany', obrot })) });
    const w = policz(p);
    if (!w.ok) throw new Error();
    return { w, z: zbrojeniePlytyWStanach(w, [stanPlyty(w, [1])]) };
  };

  it('kroki prowadzą do tych samych prętów co dobór, a ich liczby zgadzają się ze sobą', () => {
    const { w, z } = swobodna();
    const prety = doborPretow(z, 10);
    for (const warstwa of ['dolX', 'dolY'] as const) {
      const kroki = krokiZbrojenia(w.dokument, z, warstwa);
      const wynik = (symbol: string) => kroki.find((k) => k.symbol === symbol)!.wynik;
      expect(wynik('A_s')).toBeCloseTo(z.najwieksze[warstwa].As, 4);
      expect(prety[warstwa]).toMatchObject({ rozstaw: wynik('s') });
      // W środku płyty swobodnej ν = 0,2: moment jest dodatni, a skręcający zerowy.
      expect(wynik(warstwa === 'dolX' ? 'm_{xd}' : 'm_{yd}')).toBeGreaterThan(0.0442 * 15 * 36 * 0.98);
    }
  });

  it.each([['trzyma się podpór', false], ['tylko na nich leży', true]])('płyta, która %s: momenty w kombinacjach po jednej są takie jak policzone wprost', (_, tylkoDociska) => {
    const p = plyta({
      obrys: prostokat(6, 6), przypadki: [{ id: 'P', nazwa: '', dzialanie: 'G' }, { id: 'Q', nazwa: '', dzialanie: 'A' }],
      obciazenia: [{ id: 'g', rodzaj: 'powierzchniowe', przypadek: 'P', q: 5 }, { id: 'q', rodzaj: 'sila', przypadek: 'Q', x: 1.5, y: 2, P: 80, slad: { a: 200, b: 200 } }],
      podpory: ['dol', 'prawa', 'gora', 'lewa'].map((krawedz) => ({ id: krawedz, rodzaj: 'krawedz', krawedz, ugiecie: 'zablokowany', obrot: 'wolny', tylkoDociska })),
    });
    const w = policz(p);
    if (!w.ok) throw new Error();
    const kombinacje = [[1.35, 1.05], [1.1475, 1.5], [1, 0]];
    let nr = 0;
    for (const { momenty } of momentyWKombinacjach(w, kombinacje)) {
      const wprost = stanPlyty(w, kombinacje[nr++]!).momenty;
      expect(Math.max(...momenty.map((v, i) => Math.abs(v - wprost[i]!)))).toBeLessThan(1e-6);
    }
    expect(nr).toBe(3);
  });

  it('wklęsłe naroże i środek słupa nie decydują o prętach, więc płyta w L nie jest „za cienka” od samej siatki', () => {
    const naroza = [[0, 0], [9, 0], [9, 4], [5, 4], [5, 8], [0, 8]].map(([x, y], i) => ({ id: 'ABCDEF'[i]!, x: x!, y: y! }));
    const p = plyta({
      obrys: naroza, grubosc: 200, zbrojenie: { otulina: 25, srednica: 12 }, obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 10 }],
      podpory: [...['A', 'B', 'E', 'F'].map((krawedz) => ({ id: krawedz + '1', rodzaj: 'krawedz' as const, krawedz, ugiecie: 'zablokowany' as const, obrot: 'wolny' as const })), { id: 'S', rodzaj: 'slup', x: 5, y: 4, a: 400, b: 400, ugiecie: 'zablokowany' }],
    });
    const w = policz(p);
    if (!w.ok) throw new Error();
    const z = zbrojeniePlytyWStanach(w, [stanPlyty(w, [1])]);
    expect(z.uwagi.filter((u) => u.poziom === 'blad')).toEqual([]);
    expect(z.uwagi.map((u) => u.tresc).join()).toContain('We wklęsłym narożu');
    for (const k of ['goraX', 'goraY', 'dolX', 'dolY'] as const) {
      expect(z.najwieksze[k].As).toBeLessThan(25);
      expect(krokiZbrojenia(w.dokument, z, k).find((q) => q.symbol === 'A_s')!.wynik).toBeCloseTo(z.najwieksze[k].As, 3);
    }
  });

  it('płyta utwierdzona potrzebuje prętów górą, a średnica, która musiałaby stać za gęsto, to mówi', () => {
    const { w, z } = swobodna(10, 'zablokowany');
    expect(krokiZbrojenia(w.dokument, z, 'goraX').length).toBe(7);
    expect(doborPretow(z, 10).goraX).toMatchObject({ srednica: 10 });
    expect(doborPretow({ ...z, najwieksze: { ...z.najwieksze, goraX: { As: 40, miejsce: { x: 0, y: 3 } } } }, 8).goraX).toBe('zaGesto');
    expect(doborPretow({ ...z, najwieksze: { ...z.najwieksze, goraX: { As: 0, miejsce: { x: 0, y: 3 } } } }, 8).goraX).toBeNull();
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
