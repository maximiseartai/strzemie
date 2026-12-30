/** Tarcza wobec rozwiązań zamkniętych. Losowe ściany wobec innego programu: `weryfikacja/powierzchnie`. */
import { describe, expect, it } from 'vitest';
import { policz, przecietaTarcza, stanTarczy, wPunkcieTarczy, type NiePoliczona, type PoliczonaTarcza, type Tarcza } from '../src/index.ts';
import { zbudujSiatke, type Siatka } from '../src/siatka/index.ts';
import { calkujPoBokach, macierzeElementow, naprezenia, NA_ELEMENT, ruchyElementow, RUCHOW } from '../src/mes/tarcza.ts';
import { kolejnoscWezlow, rozloz, ruchyOd } from '../src/mes/rownania.ts';
import { belkaSciana, kirsch, okno, prostokat, rzad, tarcza } from './pomoc.ts';

const [E, ni] = [3e7, 0.2];
type Pole = (x: number, y: number) => readonly [number, number, number];

/** Obciąża brzeg dokładnie tak, jak obciążałoby go podane pole naprężeń, a `oparte` trzyma tylko przed ruchem całości. */
function zBrzegu(s: Siatka, pole: Pole, oparte: readonly [readonly [number, number], readonly [number, number]]): { sigma: Float64Array; energia: number } {
  const f = new Float64Array(RUCHOW * s.x.length);
  s.brzeg.forEach((boki, i) => {
    const { a, b, dlugosc, kolo } = s.krawedzie[i]!;
    if (kolo) return;
    const [nx, ny] = [(b.y - a.y) / dlugosc, -(b.x - a.x) / dlugosc];
    calkujPoBokach(boki, (w, waga, u) => {
      const [sx, sy, t] = pole(a.x + (u / dlugosc) * (b.x - a.x), a.y + (u / dlugosc) * (b.y - a.y));
      f[2 * w]! += waga * (sx * nx + t * ny);
      f[2 * w + 1]! += waga * (t * nx + sy * ny);
    });
  });
  const [p, q] = oparte.map(([x, y]) => s.x.findIndex((v, i) => Math.hypot(v - x, s.y[i]! - y) < 1e-9)) as [number, number];
  const zablokowane = new Uint8Array(f.length);
  zablokowane[2 * p] = zablokowane[2 * p + 1] = zablokowane[2 * q + 1] = 1;
  const elementy = ruchyElementow(s);
  const beton = { E, ni, t: 1 };
  const u = ruchyOd(rozloz(kolejnoscWezlow(s, true), RUCHOW, zablokowane, elementy, NA_ELEMENT, macierzeElementow(s, beton), [])!, f);
  return { sigma: naprezenia(s, beton, u), energia: f.reduce((suma, v, i) => suma + (v * u[i]!) / 2, 0) };
}

const blad = (s: Siatka, sigma: Float64Array, pole: Pole): number => {
  let [roznica, calosc] = [0, 0];
  for (let i = 0; i < s.x.length; i++) pole(s.x[i]!, s.y[i]!).forEach((v, k) => { roznica += (sigma[3 * i + k]! - v) ** 2; calosc += v * v; });
  return Math.sqrt(roznica / calosc);
};

const pusta = (v: Partial<Tarcza>) => tarcza({ obrys: prostokat(1, 1), podpory: [], obciazenia: [], ...v });
const policzona = (p: Tarcza, gestosc = 1): PoliczonaTarcza => { const w = policz(p, { gestosc }); if (!w.ok) throw new Error(w.uwagi[0]!.tresc); return w; };

describe('element', () => {
  it('łatka: stałe naprężenie na krzywym czworokącie wychodzi dokładnie', () => {
    const s = zbudujSiatke(pusta({ obrys: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 3, y: 0.4 }, { id: 'c', x: 2.4, y: 2 }, { id: 'd', x: 0.3, y: 1.7 }] }));
    const pole: Pole = () => [100, -40, 25];
    expect(blad(s, zBrzegu(s, pole, [[0, 0], [3, 0.4]]).sigma, pole)).toBeLessThan(1e-10);
  });

  it('nie blokuje się: czyste zginanie smukłej belki jest dokładne już przy dwóch trójkątach na wysokości', () => {
    const s = zbudujSiatke(pusta({ obrys: prostokat(10, 1) }), 0.25);
    expect(s.trojkaty.length / 3).toBeLessThan(120);
    const pole: Pole = (_, y) => [1000 * (y - 0.5), 0, 0];
    expect(blad(s, zBrzegu(s, pole, [[0, 0], [10, 0]]).sigma, pole)).toBeLessThan(1e-9);
  });

  it('wspornik Timoszenki: energia zbiega z rzędem 4, naprężenia z rzędem 2', () => {
    const [L, h, P, I] = [4, 1, 100, 1 / 12];
    const pole: Pole = (x, y) => [(P * (L - x) * (y - h / 2)) / I, 0, (-P / (2 * I)) * (h * h / 4 - (y - h / 2) ** 2)];
    const energia = (P * P * L ** 3) / (6 * E * I) + (1.2 * P * P * L * 2 * (1 + ni)) / (2 * E * h);
    const [rzadki, gesty] = [0.35, 0.7].map((g) => {
      const s = zbudujSiatke(pusta({ obrys: prostokat(L, h) }), g);
      const w = zBrzegu(s, pole, [[0, 0], [L, 0]]);
      return { energii: Math.abs(w.energia / energia - 1), naprezen: blad(s, w.sigma, pole) };
    }) as [Record<'energii' | 'naprezen', number>, Record<'energii' | 'naprezen', number>];
    expect(gesty.energii).toBeLessThan(2e-5);
    expect(rzad(rzadki.energii, gesty.energii)).toBeGreaterThan(3.5);
    expect(rzad(rzadki.naprezen, gesty.naprezen)).toBeGreaterThan(1.8);
  });

  it('otwór Kirscha: trzykrotny wzrost naprężenia na brzegu, rząd 2', () => {
    const pole: Pole = (x, y) => kirsch({ x, y }, 0.5, 100);
    const [rzadki, gesty] = [1, 2].map((g) => {
      const s = zbudujSiatke(pusta({ obrys: [{ id: 'dol', x: -2, y: -2 }, { id: 'prawa', x: 2, y: -2 }, { id: 'gora', x: 2, y: 2 }, { id: 'lewa', x: -2, y: 2 }], otwory: [{ id: 'O', ksztalt: 'kolo', x: 0, y: 0, r: 0.5 }] }), g);
      const { sigma } = zBrzegu(s, pole, [[-2, -2], [2, -2]]);
      return { K: Math.max(...Array.from(s.x, (_, i) => sigma[3 * i]!)) / 100, blad: blad(s, sigma, pole) };
    }) as [{ K: number; blad: number }, { K: number; blad: number }];
    expect(rzadki.K).toBeCloseTo(3, 1);
    expect(Math.abs(gesty.K / 3 - 1)).toBeLessThan(0.005);
    expect(rzad(rzadki.blad, gesty.blad)).toBeGreaterThan(1.7);
  });
});

describe('ściana', () => {
  it('reakcje i równowaga: połowa z 2 · 150 kN/m · 5,4 m na każdy słup, w jego osi', () => {
    const s = stanTarczy(policzona(belkaSciana()), [1]);
    for (const [i, x] of [0.2, 5.2].entries()) {
      expect(s.reakcje[i]!.y).toBeCloseTo(810, 6);
      expect(s.reakcje[i]!.x).toBeCloseTo(0, 6);
      expect(s.reakcje[i]!.miejsce.x).toBeCloseTo(x, 9);
      // Nacisk słupa jest równy na całej szerokości.
      for (const q of s.reakcje[i]!.rozkladY.q) expect(q).toBeCloseTo(810 / 0.4, 4);
    }
    expect(s.niedokladnosc).toBeLessThan(1e-9);
  });

  it('w przekroju ściany siły są takie jak w belce, choć naprężenia nie są liniowe', () => {
    const w = policzona(belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)] }), 2);
    const s = stanTarczy(w, [1]);
    // Od lewej: reakcja 810 kN w x = 0,2 m i 300 kN/m.
    for (const x of [1.2, 2.7]) {
      const c = przecietaTarcza(w, s, { x, y: 0 }, { x, y: 3 });
      expect(c.N).toBeCloseTo(0, -1);
      expect(c.M / (810 * (x - 0.2) - 150 * x * x)).toBeCloseTo(1, 2);
      expect(Math.abs(c.V) - Math.abs(810 - 300 * x)).toBeLessThan(5);
    }
  });

  it('smukła belka ugina się jak belka Timoszenki', () => {
    const [L, h, q] = [10, 1, 20];
    const p = tarcza({
      obrys: prostokat(L, h), materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25, poisson: 0 },
      podpory: [{ id: 'U', rodzaj: 'krawedz', krawedz: 'lewa', x: 'zablokowany', y: 'zablokowany' }],
      obciazenia: [{ id: 'q', rodzaj: 'krawedziowe', przypadek: 'P', krawedz: 'gora', q }],
    });
    const w = policzona(p);
    const s = stanTarczy(w, [1]);
    const [EI, GA] = [(w.sprezystosc.E * 0.25 * h ** 3) / 12, (w.sprezystosc.E * 0.25 * h * 5) / 12];
    const koniec = w.siatka.x.findIndex((x, i) => Math.abs(x - L) < 1e-9 && Math.abs(w.siatka.y[i]!) < 1e-9);
    expect(-s.ruch[2 * koniec + 1]! / ((q * L ** 4) / (8 * EI) + (q * L ** 2) / (2 * GA))).toBeCloseTo(1, 2);
  });

  it('podpora sprężysta ugina się o R/k', () => {
    const p = belkaSciana();
    const k = 4e5;
    const w = policzona({ ...p, podpory: p.podpory.map((v) => ({ ...v, y: { sztywnosc: k } })) });
    const s = stanTarczy(w, [1]);
    expect(s.reakcje[0]!.y).toBeCloseTo(810, 6);
    const boki = w.podpory[0]!;
    const srednie = [...boki.udzial].reduce((suma, [v, c]) => suma + c * s.ruch[2 * v + 1]!, 0);
    expect(-srednie).toBeCloseTo(810 / k, 10);
  });

  it('ciężar własny to pole razy grubość razy 25 kN/m³, bez otworu', () => {
    const p = belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)], obciazenia: [], przypadki: [{ id: 'G', nazwa: 'Ciężar', dzialanie: 'G', ciezarWlasny: true }] });
    const s = stanTarczy(policzona(p), [1]);
    expect(s.reakcje.reduce((a, r) => a + r.y, 0)).toBeCloseTo((5.4 * 3 - 1.5 * 1.2) * 0.25 * 25, 6);
  });

  it.each([
    ['bez podpór', [], 'nie ma żadnej podpory'],
    ['same przesuwne', [['wolny', 'zablokowany', 0.2], ['wolny', 'zablokowany', 5.2]], 'odjechać w bok'],
    ['jeden słup', [['zablokowany', 'zablokowany', 0.2]], 'przewrócić'],
  ] as const)('%s: mówi, jak ściana się ruszy', (_, podpory, zdanie) => {
    const w = policz(belkaSciana({ podpory: podpory.map(([x, y, s], i) => ({ id: `S${i}`, rodzaj: 'slup', krawedz: 'dol', s, szerokosc: 400, x, y })) })) as NiePoliczona;
    expect(w.ok).toBe(false);
    expect(w.uwagi[0]!.tresc).toContain(zdanie);
    expect(w.ruch).not.toBeNull();
  });

  it('pod kursorem są kierunki główne, a w otworze nic', () => {
    const w = policzona(belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)] }));
    const s = stanTarczy(w, [1]);
    const v = wPunkcieTarczy(w, s, { x: 1.1, y: 0.7 })!;
    expect(v.s1 + v.s2).toBeCloseTo(v.sigmaX + v.sigmaY, 9);
    expect(v.s1 * Math.cos(v.kat) ** 2 + v.s2 * Math.sin(v.kat) ** 2).toBeCloseTo(v.sigmaX, 9);
    expect(wPunkcieTarczy(w, s, { x: 2.5, y: 1.5 })).toBeNull();
  });
});
