/** Projektowanie strzemion: przykład ze źródła, a na losowych belkach to, że wstawione strzemiona spełniają warunki, które liczy inny kod. */
import { describe, expect, it } from 'vitest';
import { analizuj, bezProjektuStrzemion, zaprojektujStrzemiona, zProjekt, type Projekt, type WymiarowanieScinania } from '../src/index.ts';
import { losowyUklad } from './losowe-podpory.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila, swobodna } from './pomoc.ts';

const zaprojektuj = (p: Projekt) => zaprojektujStrzemiona(policz(p))!;
const krok = (w: WymiarowanieScinania, symbol: string) => w.kroki.find((k) => k.symbol === symbol)?.wynik;
const zeStrzemionami = (p: Projekt, strzemiona: Projekt['zbrojenie']['strzemiona']): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, strzemiona } });

/** Belka 350 × 500 z 4⌀14, q = 70 kN/m i V_Ed = 175 kN: https://www.statyka.info/scinanie-w-elementach-zelbetowych-przyklad/ */
const zeStatyki = (cotTheta: number | null = 1) => swobodna(5, [liniowe('q', 'G', 70, 0, 5)], (p) => {
  p.przekroj = { ksztalt: 'prostokat', b: 350, h: 500 };
  p.materialy.beton = 'C25/30';
  p.zbrojenie.otulina = 35;
  p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 14, odX: 0, doX: 5 }];
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 5, srednica: 10, ramiona: 2, rozstaw: 200 }];
  for (const s of p.belka.podpory) s.szerokosc = 200;
  Object.assign(p.parametry, { gammaGsup: 1, gammaGinf: 1, ksi: 1, cotTheta });
});

describe('przykład ze źródła', () => {
  it('siły, nośności, rozstaw, odcinek i największe skuteczne pole', () => {
    const { miejsca: [w], strefy, konstrukcyjny } = zaprojektuj(zeStatyki());
    expect(w!.VEd).toBeCloseTo(175, 6);
    expect(w!.VEdD).toBeCloseTo(136.64, 2);
    // Źródło zaokrągla stopień zbrojenia 0,00393 do 0,004, stąd 72,46.
    expect(Math.abs(w!.VRdc / 72.46 - 1)).toBeLessThan(0.01);
    expect(w!.VRdmax).toBeCloseTo(680.5, 0);
    expect(w!.sPotrzebny).toBeCloseTo(201.5, 0);
    expect(Math.abs(w!.lw / 1.46 - 1)).toBeLessThan(0.01);
    expect(krok(w!, 'A_{sw,max}')! * 100 / 200).toBeCloseTo(776.78 / 200, 1);
    expect([w!.rozstaw, konstrukcyjny]).toEqual([200, 300]);
    expect(strefy!.map(({ odX, doX, rozstaw }) => [odX, doX, rozstaw])).toEqual([[0, 1.5, 200], [1.5, 3.5, 300], [3.5, 5, 200]]);
  });

  it('cot θ dobrany przez program jest największym dozwolonym, a rozstaw rośnie razem z nim', () => {
    const [w] = zaprojektuj(zeStatyki(null)).miejsca;
    expect(w!.cotTheta).toBe(2);
    expect(w!.sPotrzebny).toBeCloseTo(2 * zaprojektuj(zeStatyki(1)).miejsca[0]!.sPotrzebny!, 6);
  });
});

describe('stany', () => {
  it('sam beton wystarcza: zostają zasady konstruowania', () => {
    const { miejsca, strefy, konstrukcyjny } = zaprojektuj(swobodna(5, [liniowe('q', 'G', 10, 0, 5)]));
    expect(miejsca.map((m) => [m.stan, m.sPotrzebny, m.lw])).toEqual([['konstrukcyjne', null, 0], ['konstrukcyjne', null, 0]]);
    expect(strefy!.map((s) => s.rozstaw)).toEqual([konstrukcyjny]);
  });

  it('przy wybranym cot θ beton się miażdży: program mówi, przy którym wytrzyma', () => {
    const belka = (cotTheta: number) => { const p = swobodna(4, [liniowe('q', 'G', 240, 0, 4)]); p.parametry.cotTheta = cotTheta; return zaprojektuj(p); };
    const { miejsca: [w], strefy } = belka(2);
    expect([w!.stan, w!.rozstaw, strefy]).toEqual(['zmiazdzenie', null, null]);
    const doIlu = Number(/do (\d,\d+)/.exec(w!.rada!)![1]!.replace(',', '.'));
    expect(belka(doIlu).miejsca[0]!.stan).not.toBe('zmiazdzenie');
    expect(belka(doIlu + 0.02).miejsca[0]!.stan).toBe('zmiazdzenie');
  });

  it('pręty ściskane trzyma strzemię co najwyżej co 15 średnic', () => {
    const p = swobodna(6, [liniowe('q', 'G', 95, 0, 6)], (q) => { q.zbrojenie.prety[1]!.srednica = 12; });
    expect(zaprojektuj(p).konstrukcyjny).toBe(175);
  });

  it('skręcanie i obciążenie pod belką mają zdanie zamiast rozstawu', () => {
    const q = liniowe('q', 'G', 20, 0, 5);
    for (const [obciazenie, slowo] of [[{ ...q, mimosrod: 100 }, 'skręca'], [{ ...q, poziom: 'dolna_polka' }, 'wisi']] as const) {
      const w = policz(swobodna(5, [obciazenie as typeof q]));
      expect(bezProjektuStrzemion(w)).toContain(slowo);
      expect(zaprojektujStrzemiona(w)).toBeNull();
    }
  });
});

it('każda litera ze wzorów ma nazwę i sens', () => {
  const belki = [zeStatyki(), zeStatyki(null), belkaNaPodporach([0, 6], 7.5, [liniowe('q', 'G', 60, 0, 7.5), sila('P', 'G', 1.2, 90)]), swobodna(6, [liniowe('q', 'G', 95, 0, 6)], (q) => { q.zbrojenie.prety[1]!.srednica = 12; })];
  const LATEX: Record<string, string> = { ϕ: '\\phi', α: '\\alpha', γ: '\\gamma' };
  const bezNawiasow = (t: string) => t.replace(/[{}]/g, '');
  // Te litery tłumaczy dymek tego samego kroku.
  const zWyjatku = new Set(['x', '\\DeltaV', '\\phi', 'g', 'q']);
  for (const { miejsca } of belki.map(zaprojektuj)) {
    for (const w of miejsca) {
      for (const k of w.kroki) expect(k.nazwa && k.opis, k.symbol).toBeTruthy();
      const znane = new Set([...w.kroki.map((k) => k.symbol), ...w.dane.map((d) => d.symbol.replace(/^./u, (z) => LATEX[z] ?? z))].map(bezNawiasow));
      for (const k of w.kroki) {
        const wzor = k.wzor.replaceAll('\\Delta V', ' ').replaceAll('\\cot\\theta', ' ');
        const litery = wzor.match(/(?:\\(?:nu|rho|gamma|alpha|phi)|(?<![\\A-Za-z])[A-Za-z])(?:_(?:\{[^}]*\}|[A-Za-z0-9]))?/g) ?? [];
        for (const l of litery) expect(znane.has(bezNawiasow(l)) || zWyjatku.has(bezNawiasow(l)), `${l} we wzorze ${k.wzor}`).toBe(true);
      }
    }
  }
});

/** Losowa belka z mocniejszym obciążeniem, prętami, które kończą się w przęśle, i kilkoma strefami strzemion. */
function losowaBelka(ziarno: number): Projekt {
  const p = losowyUklad(ziarno);
  const r = losowe(ziarno * 31 + 5);
  const ile = r.miedzy(0.5, 5);
  const L = p.belka.dlugosc;
  delete (p as { pozar?: unknown }).pozar;
  p.obciazenia = p.obciazenia.filter((o) => o.id !== 'w' && o.id !== 'N').map((o) =>
    (o.rodzaj === 'sila' ? { ...o, P: o.P * ile } : o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * ile, q2: o.q2 * ile } : o));
  if (r.los() < 0.6) {
    const [odX, doX] = [r.miedzy(0.05, 0.4) * L, r.miedzy(0.6, 0.95) * L].map((v) => Math.round(v * 100) / 100) as [number, number];
    p.zbrojenie.prety.push({ id: 'krotkie', polozenie: r.z(['dol', 'gora']), warstwa: 2, liczba: 2, srednica: 16, odX, doX });
  }
  if (r.los() < 0.4) p.zbrojenie.strzemiona = [{ id: 's1', odX: 0, doX: L / 3, srednica: 10, ramiona: 2, rozstaw: 120 }, { id: 's2', odX: L / 3, doX: L, srednica: 8, ramiona: 2, rozstaw: 220 }];
  else if (r.los() < 0.2) p.zbrojenie.strzemiona = [];
  p.parametry.cotTheta = r.z([null, null, 1, 1.5, 2]);
  return p;
}

it('wstawione strzemiona spełniają warunki, które liczy reszta silnika, i nie psują zginania', () => {
  let sprawdzone = 0;
  for (let ziarno = 1; ziarno <= 260; ziarno++) {
    const p = losowaBelka(ziarno);
    const przed = analizuj(p);
    const projekt = przed.ok ? zaprojektujStrzemiona(przed) : null;
    if (!przed.ok || !projekt?.strefy) continue;
    const { strefy } = projekt;
    expect([strefy[0]!.odX, strefy.at(-1)!.doX]).toEqual([0, p.belka.dlugosc]);
    for (const [i, s] of strefy.entries()) if (i > 0) expect(s.odX).toBe(strefy[i - 1]!.doX);
    const po = analizuj(zProjekt.parse(zeStrzemionami(p, strefy)));
    if (!po.ok) throw new Error('belka przestała stać');
    // Najgęstsze strzemiona, między którymi przejdzie beton. Gęściej się nie da, więc reszta należy do przekroju.
    if (strefy.some((s) => s.rozstaw <= 30)) continue;
    for (const id of ['scinanie', 'stopienStrzemion', 'rozstawStrzemion', 'zginanie']) {
      const [s, wczesniej] = [po, przed].map((w) => w.analiza.sprawdzenia.find((q) => q.id === id)!) as [typeof po.analiza.sprawdzenia[number], typeof po.analiza.sprawdzenia[number]];
      const bezPretow = !Number.isFinite(s.wytezenie);
      if (id === 'zginanie' ? wczesniej.status !== 'przekroczone' : !bezPretow) expect(s.status, `ziarno ${ziarno}, ${id}: ${s.opis}`).not.toBe('przekroczone');
    }
    sprawdzone++;
  }
  expect(sprawdzone).toBeGreaterThan(120);
});
