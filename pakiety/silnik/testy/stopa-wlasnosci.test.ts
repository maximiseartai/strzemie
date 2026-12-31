/** Własności stopy, które muszą zachodzić zawsze: równowaga, symetria, ciągłość i to, że większa stopa nie jest gorsza dla gruntu. */
import { describe, expect, it } from 'vitest';
import { geometriaPrzekroju, przekrojSprezysty, rdzenPrzekroju, stanOdSily } from '../src/index.ts';
import { dobierzStope, krokiStopy, odporGruntu, OPCJE_DOBORU_STOPY, policzStope, przebicieNaObwodzie, silyZReakcji, zStopa, type DaneStopy, type SilyStopy, type WynikStopy } from '../src/stopa/index.ts';
import { odporNa } from '../src/stopa/odpor.ts';
import { prostokat } from '../src/stopa/pole.ts';
import { odporNetto } from '../src/stopa/przekroje.ts';
import { obliczeniowe, sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

/** Losowość z ziarnem, żeby test zawsze sprawdzał to samo. */
function losy(ziarno: number) {
  let s = ziarno;
  const los = () => { s = (s * 1_664_525 + 1_013_904_223) % 4_294_967_296; return s / 4_294_967_296; };
  return { od: (a: number, b: number) => a + (b - a) * los(), czy: (p: number) => los() < p };
}
const GRUNT = { rodzaj: 'parametry', ciezar: 19, fi: 24, c: 12, cu: 90 } as const;

function losowa(r: ReturnType<typeof losy>): Zadanie {
  const [L, B, h] = [r.od(1.5, 4), r.od(1.5, 4), r.od(0.5, 1)];
  const V = r.od(300, 1500);
  return {
    L, B, h, slup: r.czy(0.2) ? { ksztalt: 'kolo', srednica: r.od(300, 600) } : { ksztalt: 'prostokat', L: r.od(250, 700), B: r.od(250, 700) }, glebokosc: h + r.od(0, 1), zasypka: 18,
    przesuniecie: { L: r.czy(0.5) ? r.od(-0.3, 0.3) : 0, B: r.czy(0.5) ? r.od(-0.3, 0.3) : 0 }, grunt: { ...GRUNT, ...(r.czy(0.3) && { woda: r.od(0, 2) }) },
    zestawy: [zestaw(sily(V, { HL: r.od(-60, 60), HB: r.od(-60, 60), ML: r.od(-120, 120), MB: r.od(-120, 120) }), sily(V * r.od(0, 0.6), { HL: r.od(-60, 60), ML: r.od(-150, 150), MB: r.od(-150, 150) }))],
    zbrojenie: { L: { liczba: 14, srednica: 16 }, B: { liczba: 14, srednica: 16 } },
  };
}

describe('odpór gruntu', () => {
  const rzut = { L: 3, B: 2 };

  it('w rdzeniu jest tym samym, co naprężenie w przekroju ściskanym na mimośrodzie', () => {
    const p = przekrojSprezysty(geometriaPrzekroju({ ksztalt: 'prostokat', b: 2000, h: 3000 }));
    const r = losy(3);
    for (const w of rdzenPrzekroju(p)) {
      const t = r.od(0, 1);
      const e = { L: (t * (w.y - p.yc)) / 1e3, B: (t * w.z) / 1e3 };
      const o = odporGruntu(rzut, 900, e)!;
      const s = stanOdSily(p, -900e3, { y: p.yc + e.L * 1e3, z: e.B * 1e3 });
      expect(o.max).toBeCloseTo(-s.min * 1e3, 6);
      expect(o.min).toBeCloseTo(-s.max * 1e3, 6);
      expect(o.udzial).toBe(1);
    }
  });

  it('poza rdzeniem w jednym kierunku zgadza się z trójkątem, a w narożu z ostrosłupem', () => {
    for (const e of [0.55, 0.75, 1, 1.3]) {
      const o = odporGruntu(rzut, 1000, { L: e, B: 0 })!;
      expect(o.max).toBeCloseTo((2 * 1000) / (3 * (1.5 - e) * 2), 6);
      expect(o.udzial).toBeCloseTo((3 * (1.5 - e)) / 3, 9);
    }
    // Przy dociskanym trójkącie w narożu V = q·a·b/6, a siła stoi w jednej czwartej a i b.
    const o = odporGruntu(rzut, 1000, { L: -1.2, B: 0.8 })!;
    expect(o.max).toBeCloseTo((6 * 1000) / (4 * 0.3 * 4 * 0.2), 6);
    expect(o.docisk).toHaveLength(3);
  });

  it('równoważy siłę i oba momenty przy 2000 losowych mimośrodach', () => {
    const r = losy(7);
    for (let i = 0; i < 2000; i++) {
      const [L, B] = [r.od(1, 5), r.od(1, 5)];
      const e = { L: r.od(-0.49, 0.49) * L, B: r.od(-0.49, 0.49) * B };
      const o = odporGruntu({ L, B }, 1000, e)!;
      const { R, M } = odporNa(o, prostokat([-L / 2, L / 2], [-B / 2, B / 2]));
      expect(Math.abs(R - 1000)).toBeLessThan(1e-6);
      expect(Math.abs(M.L / 1000 - e.L)).toBeLessThan(1e-9 * L);
      expect(Math.abs(M.B / 1000 - e.B)).toBeLessThan(1e-9 * B);
      expect(o.min).toBeGreaterThanOrEqual(0);
    }
  });

  it('nie skacze, gdy siła wychodzi z rdzenia, a dalej od środka naciska coraz mocniej', () => {
    for (const kierunek of [{ L: 1, B: 0 }, { L: 0, B: 1 }, { L: 0.5, B: 0.5 }, { L: 0.8, B: 0.2 }]) {
      const o = (t: number) => odporGruntu(rzut, 1000, { L: kierunek.L * t * 3, B: kierunek.B * t * 2 })!;
      const [przed, po] = [o(1 / 6 - 1e-9), o(1 / 6 + 1e-9)];
      expect(Math.abs(po.max - przed.max)).toBeLessThan(1e-5);
      expect(Math.abs(po.min - przed.min)).toBeLessThan(1e-5);
      expect(Math.abs(po.udzial - przed.udzial)).toBeLessThan(1e-4);
      for (let t = 0.02; t < 0.48; t += 0.02) expect(o(t).max).toBeGreaterThan(o(t - 0.02).max);
    }
  });

  it('siła poza podstawą nie ma równowagi', () => {
    expect(odporGruntu(rzut, 1000, { L: 1.5, B: 0 })).toBeNull();
    expect(odporGruntu(rzut, -10, { L: 0, B: 0 })).toBeNull();
    const w = policzStope(stopa({ L: 2, B: 2, h: 0.5, slup: { ksztalt: 'prostokat', L: 400, B: 400 }, zestawy: [zestaw(sily(100, { ML: 400 }))] }));
    expect(w.sprawdzenia.find((s) => s.id === 'naprezeniePodStopa')!.status).toBe('przekroczone');
    expect(w.sprawdzenia.find((s) => s.id === 'obrotStopy')!.status).toBe('przekroczone');
    expect(w.uwagi.some((u) => u.poziom === 'blad')).toBe(true);
  });
});

/** Wytężenia wszystkich warunków, po nazwie. */
const wytezenia = (w: WynikStopy, zamiana = (id: string) => id) => new Map(w.sprawdzenia.map((s) => [zamiana(s.id), s.wytezenie]));
function takieSame(a: Map<string, number>, b: Map<string, number>, opis: string) {
  expect([...b.keys()].sort()).toEqual([...a.keys()].sort());
  for (const [id, v] of a) if (Number.isFinite(v)) expect(Math.abs(b.get(id)! - v), `${opis}: ${id} ${v} i ${b.get(id)}`).toBeLessThan(2e-6 * Math.max(1, v)); else expect(b.get(id)).toBe(v);
}

describe('symetria', () => {
  const zSilami = (z: Zadanie, f: (s: SilyStopy) => SilyStopy): Zadanie['zestawy'] => z.zestawy.map((q) => (q.sily.rodzaj === 'charakterystyczne' ? { ...q, sily: { ...q.sily, stale: f(q.sily.stale), zmienne: f(q.sily.zmienne) } } : q));

  it('odbicie sił i słupa niczego nie zmienia', () => {
    const r = losy(11);
    for (let i = 0; i < 40; i++) {
      const z = losowa(r);
      const odbita: Zadanie = { ...z, przesuniecie: { L: -z.przesuniecie!.L, B: z.przesuniecie!.B }, zestawy: zSilami(z, (s) => ({ V: s.V, H: { L: -s.H.L, B: s.H.B }, M: { L: -s.M.L, B: s.M.B } })) };
      takieSame(wytezenia(policzStope(stopa(z))), wytezenia(policzStope(stopa(odbita))), `stopa ${i}`);
    }
  });

  it('zamiana kierunków L i B zamienia tylko nazwy', () => {
    const r = losy(13);
    const zamien = <T,>({ L, B }: { L: T; B: T }) => ({ L: B, B: L });
    for (let i = 0; i < 40; i++) {
      const z = losowa(r);
      const obrocona: Zadanie = {
        ...z, L: z.B, B: z.L, slup: z.slup.ksztalt === 'kolo' ? z.slup : { ...z.slup, ...zamien(z.slup) }, przesuniecie: zamien(z.przesuniecie!), zbrojenie: { ...z.zbrojenie, dolem: 'B' },
        zestawy: zSilami(z, (s) => ({ V: s.V, H: zamien(s.H), M: zamien(s.M) })),
      };
      const nazwa = (id: string) => id.replace(/-([LB])$/, (_, k: string) => (k === 'L' ? '-B' : '-L'));
      takieSame(wytezenia(policzStope(stopa(z))), wytezenia(policzStope(stopa(obrocona)), nazwa), `stopa ${i}`);
    }
  });
});

describe('równowaga stopy jako bryły', () => {
  it('odpór netto równoważy to, co przychodzi ze słupa', () => {
    const r = losy(17);
    for (let i = 0; i < 100; i++) {
      const d = stopa(losowa(r));
      const w = policzStope(d);
      const { L, B } = d.stopa.stopnie[0]!;
      for (const k of w.kombinacje) {
        const n = odporNetto(d, w.ciezar, k)?.na(prostokat([-L / 2, L / 2], [-B / 2, B / 2]));
        if (!n) continue;
        const { slup, MSlupa } = k.obliczeniowe;
        expect(Math.abs(n.R - slup.V)).toBeLessThan(1e-6 * slup.V);
        expect(Math.abs(n.M.L - MSlupa.L - slup.V * d.stopa.przesuniecie.L)).toBeLessThan(1e-5 * slup.V);
      }
    }
  });

  it('obwód, który obejmuje całą stopę, niczego nie przebija', () => {
    const d = stopa({ L: 2, B: 1.2, h: 0.8, slup: { ksztalt: 'prostokat', L: 400, B: 400 }, przesuniecie: { L: 0.3, B: 0.1 }, zestawy: [obliczeniowe(sily(900, { ML: 80, MB: 30 }))] });
    const w = policzStope(d);
    const o = (a: number) => przebicieNaObwodzie(d, w.ciezar, w.kombinacje[0]!, a)!;
    expect(o(0.29).caly).toBe(true);
    expect(o(0.9).caly).toBe(false);
    expect(o(1.3).VEdRed).toBeLessThan(1);
    expect(Math.abs(o(1.3).M.L)).toBeLessThan(1);
    for (let a = 0.05; a < 1.4; a += 0.05) expect(Number.isFinite(o(a).vEd)).toBe(true);
  });
});

describe('reakcja słupa z układu', () => {
  it('siła 10 kN na głowicy słupa o wysokości 4 m dociska krawędź, w którą pcha', () => {
    // Reakcje utwierdzenia takiego słupa policzył pakiet `uklady`: siła wzdłuż +x, wzdłuż +z i w dół.
    expect(silyZReakcji({ sila: [-10, 0, 0], moment: [0, 0, 40] })).toEqual({ V: 0, H: { L: 10, B: -0 }, M: { L: 40, B: -0 } });
    expect(silyZReakcji({ sila: [0, 0, -10], moment: [-40, 0, 0] })).toEqual({ V: 0, H: { L: -0, B: 10 }, M: { L: 0, B: 40 } });
    expect(silyZReakcji({ sila: [0, 10, 0], moment: [0, 0, 0] }).V).toBe(10);
  });
});

describe('większa stopa nie jest gorsza dla gruntu', () => {
  it('wykorzystanie gruntu nie rośnie z żadnym wymiarem', () => {
    const r = losy(19);
    const gorsze: string[] = [];
    for (let i = 0; i < 150; i++) {
      const z = losowa(r);
      const grunt = (q: Zadanie) => { const g = policzStope(stopa(q)).grunt; return { zOdplywem: g.zOdplywem!.wytezenie, bezOdplywu: g.bezOdplywu!.wytezenie, przesuw: g.przesuw?.wytezenie ?? 0, odrywanie: g.odrywanie.wartosc }; };
      const przed = grunt(z);
      for (const k of ['L', 'B'] as const) {
        const po = grunt({ ...z, [k]: z[k] + 0.2 });
        for (const w of Object.keys(przed) as (keyof typeof przed)[]) if (po[w] > przed[w] * (1 + 1e-9)) gorsze.push(`${i} ${k} ${w} ${przed[w]} ${po[w]}`);
      }
    }
    expect(gorsze).toEqual([]);
  });
});

describe('dobór', () => {
  const zadanie: Zadanie = {
    L: 1, B: 1, h: 0.4, slup: { ksztalt: 'prostokat', L: 500, B: 400 }, glebokosc: 1.2, zasypka: 18, grunt: GRUNT,
    zestawy: [zestaw(sily(900, { ML: 60, HL: 20 }), sily(400, { ML: 90, HL: 30 })), zestaw(sily(600, { ML: 40 }), sily(50, { ML: 120, HL: 35 }), 'z2')],
  };

  it('spełnia wszystko, a o moduł mniejsza stopa już nie', () => {
    for (const proporcja of [1, 2]) {
      const o = dobierzStope(stopa(zadanie), { ...OPCJE_DOBORU_STOPY, proporcja });
      if (!o.ok) throw new Error(o.powod);
      expect(o.wynik.sprawdzenia.filter((s) => s.status === 'przekroczone')).toEqual([]);
      const [{ L, B, h }] = o.stopa.stopnie as [Zadanie];
      expect(zStopa.safeParse(o.stopa).success).toBe(true);
      expect(Math.max(L / B, B / L)).toBeLessThanOrEqual(proporcja + 1e-9);
      const zly = (q: Partial<Zadanie>) => {
        const w = policzStope(stopa({ ...zadanie, L, B, h, zbrojenie: o.stopa.zbrojenie, ...q }));
        return w.sprawdzenia.some((s) => s.status === 'przekroczone');
      };
      expect(zly({})).toBe(false);
      expect(proporcja === 1 ? zly({ L: L - 0.1, B: B - 0.1 }) : zly({ L: L - 0.1 }) && zly({ B: B - 0.1 })).toBe(true);
    }
  });

  it('większe siły nie dają mniejszej stopy', () => {
    const pole = (x: number) => {
      const s = (q: SilyStopy): SilyStopy => ({ V: x * q.V, H: { L: x * q.H.L, B: 0 }, M: { L: x * q.M.L, B: 0 } });
      const o = dobierzStope(stopa({ ...zadanie, zestawy: zadanie.zestawy.map((z) => (z.sily.rodzaj === 'charakterystyczne' ? { ...z, sily: { ...z.sily, stale: s(z.sily.stale), zmienne: s(z.sily.zmienne) } } : z)) }));
      if (!o.ok) throw new Error(o.powod);
      return o.stopa.stopnie[0]!.L * o.stopa.stopnie[0]!.B;
    };
    const pola = [0.5, 1, 1.5, 2].map(pole);
    expect(pola).toEqual([...pola].sort((a, b) => a - b));
  });

  it('mówi, czego brakuje, gdy się nie da', () => {
    const slaby = dobierzStope(stopa({ ...zadanie, grunt: { rodzaj: 'opor', q: 5, wartosc: 'obliczeniowy' } }));
    expect(slaby.ok ? '' : slaby.powod).toMatch(/Grunt/);
    const plytka = dobierzStope(stopa({ ...zadanie, glebokosc: 0.4, h: 0.3, zestawy: [zestaw(sily(6000))], grunt: { rodzaj: 'opor', q: 600, wartosc: 'obliczeniowy' } }));
    expect(plytka.ok ? '' : plytka.powod).toMatch(/Beton/);
  });
});

describe('ława jako pasek 1 m', () => {
  const lawa = (zmiany: Partial<Zadanie> = {}): DaneStopy => stopa({
    rodzaj: 'lawa', L: 1, B: 1.2, h: 0.4, slup: { ksztalt: 'prostokat', L: 1000, B: 250 }, glebokosc: 1, zasypka: 18, grunt: GRUNT, zestawy: [zestaw(sily(150, { MB: 5 }), sily(50, { MB: 5 }))],
    zbrojenie: { dolem: 'B', B: { liczba: 6, srednica: 12 }, L: { liczba: 5, srednica: 10 } }, ...zmiany,
  });

  it('nie ma przebicia ani kierunku wzdłuż ściany, a kształt podstawy nie pomaga', () => {
    const w = policzStope(lawa());
    expect(w.przebicie).toBeNull();
    expect(w.zginanie.L).toBeNull();
    expect(w.sprawdzenia.some((s) => s.id.startsWith('przebicie'))).toBe(false);
    const kroki = krokiStopy(lawa(), w).find((r) => r.id === 'grunt')!.czesci.flatMap((c) => c.kroki);
    expect(kroki.filter((k) => k.symbol.startsWith('s_')).map((k) => k.wynik)).toEqual([1, 1, 1, 1]);
    expect(w.sprawdzenia.filter((s) => s.status === 'przekroczone')).toEqual([]);
  });

  it('ma nośność granicy bardzo długiej stopy', () => {
    const naMetr = (L: number) => {
      const w = policzStope(stopa({ L, B: 1.2, h: 0.4, slup: { ksztalt: 'prostokat', L: L * 1000, B: 250 }, glebokosc: 1, zasypka: 18, grunt: GRUNT, zestawy: [zestaw(sily(150 * L, { MB: 5 * L }), sily(50 * L, { MB: 5 * L }))] }));
      return w.grunt.zOdplywem!.Rd / L;
    };
    expect(naMetr(500) / policzStope(lawa()).grunt.zOdplywem!.Rd).toBeCloseTo(1, 2);
  });

  it('dobór zmienia tylko szerokość', () => {
    const o = dobierzStope(lawa({ zestawy: [zestaw(sily(300), sily(120))] }));
    if (!o.ok) throw new Error(o.powod);
    expect(o.stopa.stopnie[0]!.L).toBe(1);
    expect(o.wynik.sprawdzenia.filter((s) => s.status === 'przekroczone')).toEqual([]);
  });
});

describe('stopa schodkowa', () => {
  const plaska: Zadanie = { L: 3, B: 2.4, h: 0.8, slup: { ksztalt: 'prostokat', L: 500, B: 400 }, zestawy: [obliczeniowe(sily(1600, { ML: 120 }))], zbrojenie: { L: { liczba: 14, srednica: 16 }, B: { liczba: 16, srednica: 16 } } };

  it('stopień tak duży jak podstawa daje stopę płaską', () => {
    const w = policzStope(stopa({ ...plaska, h: 0.4, glebokosc: 0.8, wyzej: [{ L: 3, B: 2.4, h: 0.4 }] }));
    const p = policzStope(stopa(plaska));
    for (const k of ['L', 'B'] as const) expect(w.zginanie[k]!.As).toBeCloseTo(p.zginanie[k]!.As, 6);
    expect(w.przebicie!.krytyczny!.wytezenie).toBeCloseTo(p.przebicie!.krytyczny!.wytezenie, 6);
  });

  it('sprawdza też niższy beton przy krawędzi stopnia i nigdy nie jest mocniejsza od płaskiej tej samej wysokości', () => {
    const w = policzStope(stopa({ ...plaska, h: 0.3, glebokosc: 0.8, wyzej: [{ L: 1.2, B: 1, h: 0.5 }] }));
    const p = policzStope(stopa(plaska));
    expect(w.ciezar.beton).toBeCloseTo((3 * 2.4 * 0.3 + 1.2 * 1 * 0.5) * 25, 9);
    expect(w.przebicie!.podparcie.nazwa).toBe('Krawędź stopnia 2');
    expect(w.przebicie!.wytezenie).toBeGreaterThan(p.przebicie!.wytezenie);
    expect(w.scinanie!.wytezenie).toBeGreaterThanOrEqual(p.scinanie!.wytezenie);
    expect(w.zginanie.L!.As).toBeGreaterThanOrEqual(p.zginanie.L!.As - 1e-6);
  });
});

describe('kombinacje', () => {
  const dwie = (psi0: number | undefined, sytuacja: 'trwala' | 'wyjatkowa' = 'trwala') => policzStope(stopa({
    L: 2.5, B: 2.5, h: 0.6, slup: { ksztalt: 'prostokat', L: 400, B: 400 },
    zestawy: [{ id: 'z', nazwa: 'z', sytuacja, sily: { rodzaj: 'charakterystyczne', stale: sily(600), zmienne: sily(400), ...(psi0 !== undefined && { psi0 }) } }],
  }));

  it('bez ψ₀ jest zwykłe 6.10, a z ψ₀ gorsze z 6.10a i 6.10b', () => {
    expect(dwie(undefined).kombinacje.map((k) => k.nazwa)).toEqual(['1,35·G + 1,5·Q', 'G + 1,5·Q', '1,35·G', 'G']);
    const z = dwie(0.7);
    expect(z.kombinacje.map((k) => k.nazwa)).toEqual(['1,35·G + 1,05·Q', '1,1475·G + 1,5·Q', 'G + 1,5·Q', '1,35·G', 'G']);
    expect(Math.max(...z.kombinacje.map((k) => k.obliczeniowe.slup.V))).toBeCloseTo(Math.max(1.35 * 600 + 1.05 * 400, 1.1475 * 600 + 1.5 * 400), 9);
  });

  it('w sytuacji wyjątkowej obciążenia i materiały mają mniejsze współczynniki', () => {
    const w = dwie(0.7, 'wyjatkowa');
    expect(w.kombinacje.map((k) => k.nazwa)).toEqual(['G + Q', 'G']);
    expect(w.przebicie!.vRdMax).toBeCloseTo(0.4 * 0.6 * 0.9 * (25 / 1.2), 9);
    expect(w.sprawdzenia.find((s) => s.id === 'przebicieStopy')!.sytuacja).toBe('wyjatkowa');
  });
});

describe('ślad obliczeń', () => {
  it('kończy się tymi samymi liczbami, które są na liście sprawdzeń, i nie ma w nim pustych pól', () => {
    const r = losy(23);
    for (let i = 0; i < 60; i++) {
      const d = stopa(losowa(r));
      const w = policzStope(d);
      const rozdzialy = krokiStopy(d, w);
      expect(rozdzialy.map((q) => q.id)).toEqual(['dane', 'obciazenia', 'naprezenia', 'grunt', 'osiadanie', 'przesuw', 'zginanie', 'zakotwienie', 'przebicie', 'scinanie', 'rysy', 'polaczenie']);
      const kroki = rozdzialy.flatMap((q) => q.czesci.flatMap((c) => c.kroki));
      for (const k of kroki) {
        expect(`${k.symbol}${k.wzor}${k.podstawienie}${k.opis}${k.nazwa}`).not.toMatch(/NaN|undefined|null|\[object/);
        expect(k.nazwa).toBeTruthy();
        for (const pole of [k.symbol, k.wzor, k.podstawienie]) expect(Array.from(pole).reduce((n, z) => n + (z === '{' ? 1 : z === '}' ? -1 : 0), 0), pole).toBe(0);
      }
      const wynik = (id: string, symbol: string) => rozdzialy.find((q) => q.id === id)!.czesci.flatMap((c) => c.kroki).findLast((k) => k.symbol === symbol)?.wynik;
      const s = (id: string) => w.sprawdzenia.find((q) => q.id === id)!;
      if (w.przebicie?.krytyczny) expect(wynik('przebicie', 'v_{Ed}')).toBeCloseTo(s('przebicieStopy').wartosc, 9);
      if (w.zginanie.B) expect(wynik('zginanie', 'A_{s,B}')).toBeCloseTo(s('zginanieStopy-B').wartosc, 9);
      if (w.scinanie) expect(wynik('scinanie', 'V_{Rd,c}')).toBeCloseTo(s('scinanieStopy').granica, 9);
    }
  });
});
