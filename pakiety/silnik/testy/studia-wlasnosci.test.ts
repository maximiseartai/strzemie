/** Linie wpływu, wzory w przedziałach i reakcje krok po kroku na losowych belkach: muszą zgadzać się z wykresami, które silnik liczy inną drogą. */
import { describe, expect, it } from 'vitest';
import {
  liniaWplywu, najgorszeUstawienie, podSilaJednostkowa, przypadkiPodstawowe, rzedna, silyWPrzedzialach, trzyma, ukladKrokami, wspolczynniki, bezWymiarowania, wymiarujZginanie, wynikZLinii, zbudujModel, zlozStan,
  type Model, type Projekt, type Reakcja, type Tablica, type WielkoscWplywu,
} from '../src/index.ts';
import { obciazeniaPolozone } from '../src/statyka/belka.ts';
import { DOKLADNOSC_ZAPISU, MIANOWNIKI, wielomian } from '../src/statyka/sily-w-przedzialach.ts';
import { losowyUklad } from './losowe-podpory.ts';
import { liniowe, losowe, policz, sila, swobodna } from './pomoc.ts';

/** Belka zginana tylko w pionie, bez temperatury i osiadań, bo linia wpływu mówi wyłącznie o obciążeniach. */
function wPionie(ziarno: number): Projekt {
  const p = losowyUklad(ziarno);
  p.obciazenia = p.obciazenia.filter((o) => o.rodzaj !== 'temperatura' && o.id !== 'w' && o.id !== 'N');
  for (const s of p.belka.podpory) s.osiadanie = 0;
  delete (p as { pozar?: unknown }).pozar;
  return p;
}

interface Policzona { ziarno: number; projekt: Projekt; model: Model; sily: { M: Tablica; V: Tablica }; reakcje: Reakcja[] }

function teraz(projekt: Projekt): Omit<Policzona, 'ziarno'> | null {
  const model = zbudujModel(projekt);
  const w = przypadkiPodstawowe(model);
  if (!w.ok) return null;
  const { sily, reakcje } = zlozStan(w.wartosc, new Float64Array(w.wartosc.length).fill(1));
  return { projekt, model, sily, reakcje };
}

const BELKI: Policzona[] = [];
for (let ziarno = 1; BELKI.length < 120; ziarno++) {
  const b = teraz(wPionie(ziarno));
  if (b) BELKI.push({ ziarno, ...b });
}

const najwieksza = (t: ArrayLike<number>) => Array.from(t).reduce((m, v) => Math.max(m, Math.abs(v)), 1e-3);
/** Wartość w `x` po wybranej stronie skoku. */
const w = (m: Model, t: Tablica, x: number, strona: 'lewa' | 'prawa') => t[strona === 'lewa' ? m.x.indexOf(x) : m.x.lastIndexOf(x)]!;

function wielkosci({ projekt }: Policzona, x0: number): { w: WielkoscWplywu; odczyt: (b: Omit<Policzona, 'ziarno'>) => number }[] {
  return [
    ...projekt.belka.podpory.flatMap((p, i) => [
      ...(trzyma(p.wiezy.pion) ? [{ w: { rodzaj: 'R', idPodpory: p.id } as const, odczyt: (b: Omit<Policzona, 'ziarno'>) => b.reakcje[i]!.R }] : []),
      ...(trzyma(p.wiezy.obrot) ? [{ w: { rodzaj: 'Mu', idPodpory: p.id } as const, odczyt: (b: Omit<Policzona, 'ziarno'>) => b.reakcje[i]!.M }] : []),
    ]),
    { w: { rodzaj: 'M', x: x0 }, odczyt: ({ model, sily }) => w(model, sily.M, x0, 'prawa') },
    { w: { rodzaj: 'V', x: x0 }, odczyt: ({ model, sily }) => w(model, sily.V, x0, 'prawa') },
  ];
}

describe('linia wpływu', () => {
  it('w każdym miejscu jest tym, co daje tam siła 1 kN', () => {
    let porownan = 0;
    for (const b of BELKI) {
      const r = losowe(b.ziarno);
      const L = b.projekt.belka.dlugosc;
      const cm = () => Math.round(r.miedzy(0.01, 0.99) * L * 100) / 100;
      const x0 = cm();
      const linie = wielkosci(b, x0).map((q) => ({ ...q, linia: liniaWplywu(b.model, q.w)! }));
      for (const x of [0, L, cm(), cm(), cm()]) {
        if (x === x0) continue;
        const pod = teraz({ ...b.projekt, ciezarWlasny: false, obciazenia: [sila('P', 'G', x, 1), sila('z', 'G', x0, 0)] })!;
        for (const { w: q, odczyt, linia } of linie) {
          const [jest, ma] = [rzedna(linia, x).prawa, odczyt(pod)];
          expect(Math.abs(jest - ma), `ziarno ${b.ziarno}, ${JSON.stringify(q)}, siła w ${x}: ${jest} zamiast ${ma}`).toBeLessThan(2e-6 * Math.max(1, L));
          porownan++;
        }
        const jednostkowa = podSilaJednostkowa(b.model, x)!;
        const wPunkcie = (t: [number, number][]) => { const i = t.findIndex(([a], k) => k % 2 === 0 && x0 >= a && x0 < t[k + 1]![0]); const [[a, u], [c, v]] = [t[i]!, t[i + 1]!]; return u + ((v - u) * (x0 - a)) / (c - a); };
        expect(Math.abs(wPunkcie(jednostkowa.M) - w(pod.model, pod.sily.M, x0, 'prawa'))).toBeLessThan(2e-6 * L);
        expect(Math.abs(wPunkcie(jednostkowa.V) - w(pod.model, pod.sily.V, x0, 'prawa'))).toBeLessThan(2e-6 * L);
      }
    }
    expect(porownan).toBeGreaterThan(1500);
  });

  it('pomnożona przez obciążenia belki i zsumowana daje siłę z silnika', () => {
    for (const b of BELKI) {
      const obciazenia = obciazeniaPolozone(b.model);
      // Siła dokładnie w przekroju nie stoi ani z lewej, ani z prawej, więc przekrój bierzemy obok.
      const wolne = b.model.x.filter((x) => !obciazenia.some((o) => 'x' in o && o.x === x));
      const x0 = wolne[Math.floor(wolne.length * losowe(b.ziarno + 7).miedzy(0.05, 0.95))]!;
      const skala = Math.max(najwieksza(b.sily.M), najwieksza(b.sily.V), najwieksza(b.reakcje.map((q) => q.R)));
      for (const { w: q, odczyt } of wielkosci(b, x0)) {
        const [jest, ma] = [wynikZLinii(liniaWplywu(b.model, q)!, obciazenia), odczyt(b)];
        expect(Math.abs(jest - ma) / skala, `ziarno ${b.ziarno}, ${JSON.stringify(q)}: ${jest} zamiast ${ma}`).toBeLessThan(1e-6);
      }
    }
  });

  it('żadne inne miejsce siły i żaden inny układ odcinków nie daje więcej niż ustawienie najgorsze', () => {
    for (const b of BELKI.slice(0, 60)) {
      const L = b.projekt.belka.dlugosc;
      for (const { w: q } of wielkosci(b, L / 3)) {
        const linia = liniaWplywu(b.model, q)!;
        const probki = Array.from({ length: 2001 }, (_, i) => { const x = (i * L) / 2000; const { lewa, prawa } = rzedna(linia, x); return [lewa, prawa] as const; });
        // W łyżwie linia skacze o kilka metrów, a trapezy tego skoku nie widzą, dlatego dokładność próbkowania zależy od największej rzędnej.
        const skala = Math.max(1, najwieksza(probki.flat()));
        for (const znak of [1, -1] as const) {
          const u = najgorszeUstawienie(linia, znak);
          const naj = Math.max(...probki.flat().map((v) => v * znak));
          const pole = probki.slice(1).reduce((s, [v], i) => s + (Math.max(0, v * znak) + Math.max(0, probki[i]![1] * znak)) / 2, 0) * (L / 2000);
          expect(naj).toBeLessThanOrEqual((u?.sila.rzedna ?? 0) * znak + 1e-9);
          expect(Math.abs((u?.pole ?? 0) * znak - pole)).toBeLessThan((skala * L) / 1000);
        }
      }
    }
  });
});

/** Wszystkie rodzaje obciążeń, także te, które działają pod kątem, i podpory, które osiadły. */
const WSZYSTKIE = Array.from({ length: 200 }, (_, i) => losowyUklad(i + 1)).flatMap((projekt) => {
  const b = teraz(projekt);
  return b ? [b] : [];
});

describe('wzory w przedziałach', () => {
  it('przechodzą przez wszystkie punkty wykresów M i V', () => {
    expect(WSZYSTKIE.length).toBeGreaterThan(80);
    for (const { projekt, model, sily, reakcje } of WSZYSTKIE) {
      const przedzialy = silyWPrzedzialach(model, reakcje);
      const skala = { M: najwieksza(sily.M), V: najwieksza(sily.V) };
      for (let i = 0; i < model.x.length; i++) {
        const x = model.x[i]!;
        // Pierwsza z dwóch stacji w tym samym miejscu patrzy na nie z lewej.
        const zLewej = model.x[i + 1] === x || i === model.x.length - 1;
        const p = zLewej ? przedzialy.find((q) => x > q.od && x <= q.do) : przedzialy.find((q) => x >= q.od && x < q.do);
        if (!p) continue;
        for (const s of ['M', 'V'] as const) {
          expect(Math.abs(wielomian(p[s], x - p.od) - sily[s][i]!) / skala[s], `${projekt.nazwa}, ${s} w ${x}`).toBeLessThan(1e-7);
        }
      }
    }
  });

  it('zapisane z zaokrągleniem różnią się od wykresu mniej, niż widać na ekranie, a zera i ekstrema leżą tam, gdzie na wykresie', () => {
    for (const { model, reakcje, sily } of WSZYSTKIE) {
      for (const p of silyWPrzedzialach(model, reakcje)) {
        for (const s of ['M', 'V'] as const) {
          const zapisane = wspolczynniki(p, s).map((c, n) => c / MIANOWNIKI[s][n]!);
          for (const u of [0, 0.3, 0.7, 1]) {
            const t = u * (p.do - p.od);
            expect(Math.abs(wielomian(zapisane, t) - wielomian(p[s], t))).toBeLessThan(DOKLADNOSC_ZAPISU);
          }
        }
        for (const x of p.zeraV) expect(Math.abs(wielomian(p.V, x - p.od))).toBeLessThan(1e-6 * najwieksza(sily.V));
        for (const { x, M } of p.ekstrema) {
          const obok = [-1, 1].map((k) => wielomian(p.M, x + k * 1e-3 - p.od) - M);
          expect(Math.sign(obok[0]!) * Math.sign(obok[1]!)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});

describe('reakcje krok po kroku', () => {
  it('w belce statycznie wyznaczalnej wychodzą z samych równań takie jak w silniku', () => {
    let wyznaczalnych = 0;
    for (const { projekt, model, reakcje } of WSZYSTKIE) {
      const u = ukladKrokami(model, reakcje);
      if (u.wPionie !== 0) { expect(u.kroki).toEqual([]); continue; }
      wyznaczalnych++;
      const skala = najwieksza(reakcje.flatMap((r) => [r.R, r.M]));
      reakcje.forEach((r, i) => {
        const { wiezy } = projekt.belka.podpory[i]!;
        for (const [symbol, ma, jest] of [['R', r.R, trzyma(wiezy.pion)], ['M', r.M, trzyma(wiezy.obrot)], ['H', r.wzdluz ?? 0, u.wzdluz === 0 && trzyma(wiezy.wzdluz)]] as const) {
          const krok = u.kroki.find((k) => k.symbol === `${symbol}_{${r.idPodpory}}`);
          expect(krok !== undefined, `${projekt.nazwa}, ${symbol}_${r.idPodpory}`).toBe(jest);
          if (krok) expect(Math.abs(krok.wynik - ma) / skala, `${projekt.nazwa}, ${krok.symbol}: ${krok.wynik} zamiast ${ma}`).toBeLessThan(1e-6);
        }
      });
      for (const k of u.kroki) expect(k.podstawienie + k.wzor).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(wyznaczalnych).toBeGreaterThan(20);
  });

  it('równania sprawdzające dają zero w każdej belce', () => {
    for (const { projekt, model, reakcje } of WSZYSTKIE) {
      const skala = najwieksza(reakcje.flatMap((r) => [r.R, r.M]));
      for (const k of ukladKrokami(model, reakcje).sprawdzenie) expect(Math.abs(k.wynik) / skala, `${projekt.nazwa}, ${k.wzor}`).toBeLessThan(1e-6);
    }
  });
});

describe('wymiarowanie krok po kroku', () => {
  const zwymiaruj = (q: number, przekroj: Projekt['przekroj']) => {
    const { model, analiza } = policz(swobodna(6, [liniowe('q', 'G', q, 0, 6)], (p) => { p.przekroj = przekroj; }));
    return { model, w: wymiarujZginanie(model, analiza, 'dol'), gora: wymiarujZginanie(model, analiza, 'gora') };
  };
  const teowy = { ksztalt: 'teowy', bw: 250, h: 500, bf: 600, hf: 100, polka: 'gora' } as const;

  it.each([
    ['prostokąt', 30, { ksztalt: 'prostokat', b: 300, h: 500 }, []],
    ['prostokąt podwójnie zbrojony', 130, { ksztalt: 'prostokat', b: 300, h: 500 }, ['A_{s2}', 'M_{lim}']],
    ['teownik pozornie teowy', 60, teowy, ['M_f']],
    ['teownik rzeczywiście teowy', 130, teowy, ['M_f', 'M_1', 'A_{s1,1}']],
  ] as const)('%s: każda litera ze wzorów ma nazwę i sens', (_, q, przekroj, kroki) => {
    const { w } = zwymiaruj(q, przekroj);
    const symbole = w!.kroki.map((k) => k.symbol);
    for (const k of kroki) expect(symbole).toContain(k);
    for (const k of w!.kroki) expect(k.nazwa && k.opis, k.symbol).toBeTruthy();
    const LATEX: Record<string, string> = { ϕ: '\\phi', α: '\\alpha', γ: '\\gamma', λ: '\\lambda', η: '\\eta', ε: '\\varepsilon' };
    const bezNawiasow = (t: string) => t.replace(/[{}]/g, '');
    const znane = new Set([...symbole, ...w!.dane.map((d) => d.symbol.replace(/^./u, (z) => LATEX[z] ?? z))].map(bezNawiasow));
    // Te litery tłumaczy dymek tego samego kroku.
    const zWyjatku = new Set(['x', 'n', '\\pi', 'n_i', 'a_i']);
    for (const k of w!.kroki) {
      // Różnica momentów to jedna litera z dwóch znaków.
      if (k.wzor.includes(String.raw`\Delta M`)) expect(symbole).toContain(String.raw`\Delta M`);
      const litery = k.wzor.replaceAll(String.raw`\Delta M`, ' ').replace(/\\(?:frac|cdot|sqrt|min|max|sum|quad|le|text\{[^}]*\})(?![a-z])/g, ' ').match(/\\?[A-Za-z]+(?:_(?:\{[^}]*\}|[A-Za-z0-9]))?/g) ?? [];
      for (const l of litery) expect(znane.has(bezNawiasow(l)) || zWyjatku.has(bezNawiasow(l)), `${l} we wzorze ${k.wzor}`).toBe(true);
    }
  });

  it('oddaje każde podejście: pręty z jednego rzędu się nie mieszczą, więc d maleje i rachunek idzie od nowa', () => {
    const { w } = zwymiaruj(85, { ksztalt: 'prostokat', b: 300, h: 500 });
    // Na kartce: C30/37 przy γ_C = 1,4, ⌀20, otulina 25, strzemię 8, odstęp 21 mm. M = 1,35·85·36/8.
    const [M, fc, fy] = [w!.MEd * 1e6, 30 / 1.4, 500 / 1.15];
    const xi = (0.8 * 3.5) / (3.5 + (fy / 200e3) * 1e3);
    const As = (d: number) => {
      const mu = M / (fc * 300 * d * d);
      const potrzebne = 1 - Math.sqrt(1 - 2 * mu);
      if (potrzebne <= xi) return (potrzebne * 300 * d * fc) / fy;
      return (xi * 300 * d * fc) / fy + (M - xi * (1 - xi / 2) * fc * 300 * d * d) / (fy * (d - 43));
    };
    const [pierwsze, drugie] = w!.podejscia;
    expect(pierwsze).toMatchObject({ zalozone: { liczba: null, rzedy: 1 }, a1: 43, d: 457 });
    expect(pierwsze!.As1).toBeCloseTo(As(457), 3);
    const n = Math.ceil(As(457) / (Math.PI * 100));
    expect(pierwsze!.liczba).toBe(n);
    expect(pierwsze!.szerokosc).toBe(66 + 20 * n + 21 * (n - 1));
    expect(pierwsze!.szerokosc).toBeGreaterThan(300);
    // W rzędzie mieści się 6 prętów, a drugi rząd leży o 41 mm wyżej.
    expect(drugie!.a1).toBeCloseTo((6 * 43 + (n - 6) * 84) / n, 9);
    expect(drugie!.As1).toBeCloseTo(As(drugie!.d), 3);
    const ostatnie = w!.podejscia.at(-1)!;
    expect([ostatnie.d, ostatnie.As1, ostatnie.liczba]).toEqual([w!.kroki.find((k) => k.symbol === 'd')!.wynik, w!.As1, w!.prety!.liczba]);
    expect(ostatnie.szerokosc).toBeLessThanOrEqual(300);
  });

  it('jedno podejście, gdy pręty mieszczą się w rzędzie', () => {
    expect(zwymiaruj(30, { ksztalt: 'prostokat', b: 300, h: 500 }).w!.podejscia).toHaveLength(1);
  });

  it('po stronie, której nic nie rozciąga, nie ma czego wymiarować, a inny kształt dostaje powód', () => {
    expect(zwymiaruj(30, { ksztalt: 'prostokat', b: 300, h: 500 }).gora).toBeNull();
    const { model, w } = zwymiaruj(30, { ksztalt: 'trapezowy', bg: 400, bd: 250, h: 500 });
    expect(w).toBeNull();
    expect(bezWymiarowania(model)).toMatch(/dla prostokąta i teownika/);
  });
});
