/** Moment skręcający w przekroju z klocków: rozwiązania zamknięte, składanie z siłą poprzeczną i kroki dla punktu. */
import { describe, expect, it } from 'vitest';
import { krokiPunktuKlockow, poleKlockow, przekrojKlockow, punktyDoSprawdzenia, skrecanieKlockow, wMaterial, wypadkoweTau, type Klocek, type KsztaltKlocka, type SilyKlockow } from '../src/index.ts';

const klocek = (ksztalt: KsztaltKlocka, x = 0, y = 0, reszta: Partial<Klocek> = {}): Klocek => ({ id: `${ksztalt.rodzaj}${x}/${y}`, ksztalt, x, y, obrot: 0, odbity: false, odjety: false, ...reszta });
const BEZ: SilyKlockow = { N: 0, M: 0, Mbok: 0, V: 0, Vbok: 0 };
const wynik = (k: Klocek[]) => { const p = przekrojKlockow(k)!; return { p, s: skrecanieKlockow(p)! }; };

describe('rozwiązania zamknięte', () => {
  it('koło: τ = M·r/I, wzdłuż obwodu, przeciwnie do zegara', () => {
    const { p, s } = wynik([klocek({ rodzaj: 'kolo', d: 80 })]);
    const tau = poleKlockow(p, { ...BEZ, Ms: 2 });
    const doklad = (2e6 * 40) / ((Math.PI * 80 ** 4) / 32);
    expect(s.J / ((Math.PI * 80 ** 4) / 32)).toBeCloseTo(1, 2);
    expect(tau({ x: 20, y: 0 })!.tau.y! / (doklad / 2)).toBeCloseTo(1, 2);
    expect(tau({ x: 0, y: 20 })!.tau.x! / (-doklad / 2)).toBeCloseTo(1, 2);
    expect(Math.abs(tau({ x: 0, y: 0 })!.tau.x!)).toBeLessThan(1e-6);
  });
  it('kwadrat: α = 0,2082, a prostokąt dwa razy wyższy: α = 0,2459 i γ = 0,795', () => {
    for (const [h, alfa, gamma] of [[100, 0.2082, 1], [200, 0.2459, 0.795]] as const) {
      const { s } = wynik([klocek({ rodzaj: 'prostokat', b: 100, h })]);
      const [dluzszy, krotszy] = [s.tau({ x: 50, y: 0 }).y, -s.tau({ x: 0, y: h / 2 }).x];
      expect(1 / (dluzszy * h * 100 ** 2)).toBeCloseTo(alfa, 3);
      expect(krotszy / dluzszy).toBeCloseTo(gamma, 2);
      expect(s.tau({ x: 50, y: h / 2 })).toEqual({ x: 0, y: 0 });
    }
  });
  it('cienka rura: Bredt, a po jej rozcięciu naprężenie rośnie wielokrotnie', () => {
    const { s } = wynik([klocek({ rodzaj: 'prostokat', b: 100, h: 200 }), klocek({ rodzaj: 'prostokat', b: 92, h: 192 }, 0, 0, { odjety: true })]);
    // τ = M/(2·A_m·t), średnio w grubości ścianki.
    const bredt = 1 / (2 * 96 * 196 * 4);
    expect((s.tau({ x: 50, y: 0 }).y + s.tau({ x: 46, y: 0 }).y) / 2 / bredt).toBeCloseTo(1, 1);
    const { s: otwarty } = wynik([klocek({ rodzaj: 'prostokat', b: 100, h: 4 }, 0, 98), klocek({ rodzaj: 'prostokat', b: 4, h: 192 }, -48, 0), klocek({ rodzaj: 'prostokat', b: 100, h: 4 }, 0, -98)]);
    expect(Math.abs(otwarty.tau({ x: -50, y: 0 }).y)).toBeGreaterThan(20 * bredt);
  });
});

it('skręcanie dodaje się do siły poprzecznej z jednej strony, a odejmuje z drugiej', () => {
  const { p } = wynik([klocek({ rodzaj: 'prostokat', b: 60, h: 120 })]);
  const [samaV, sameMs, razem] = [{ ...BEZ, V: 20 }, { ...BEZ, Ms: 1 }, { ...BEZ, V: 20, Ms: 1 }].map((f) => poleKlockow(p, f));
  const [lewa, prawa] = [{ x: -30, y: 0 }, { x: 30, y: 0 }];
  for (const q of [lewa, prawa]) expect(razem!(q)!.tau.y).toBeCloseTo(samaV!(q)!.tau.y! + sameMs!(q)!.tau.y!, 9);
  expect(wypadkoweTau(razem!(lewa)!)).not.toBeCloseTo(wypadkoweTau(razem!(prawa)!), 1);
});

describe('punkty i kroki', () => {
  it('prostokąt ma osiem punktów: naroża i środki boków, zgodnie z zegarem od lewego górnego', () => {
    const { p } = wynik([klocek({ rodzaj: 'prostokat', b: 60, h: 120 })]);
    const punkty = punktyDoSprawdzenia(p, { ...BEZ, M: 3, Ms: 1 });
    expect(punkty.map((q) => [Math.round(q.x), Math.round(q.y)])).toEqual([[-30, 60], [0, 60], [30, 60], [30, 0], [30, -60], [0, -60], [-30, -60], [-30, 0]]);
    expect(punktyDoSprawdzenia(p, { ...BEZ, M: 3 })).toHaveLength(5);
  });
  it('dwuteownik: do pięciu punktów dochodzi najgorsze miejsce na brzegu', () => {
    const { p } = wynik([klocek({ rodzaj: 'profil', nazwa: 'IPE 200', polowa: false })]);
    const sily = { ...BEZ, M: 10, Ms: 0.2 };
    const punkty = punktyDoSprawdzenia(p, sily);
    expect(punkty.length).toBeGreaterThan(5);
    expect(punkty.length).toBeLessThanOrEqual(8);
    const pole = poleKlockow(p, sily);
    const huber = (q: { x: number; y: number }) => { const s = pole(q)!; return Math.hypot(s.sigma, Math.sqrt(3) * wypadkoweTau(s)); };
    expect(Math.max(...punkty.map(huber))).toBeGreaterThan(Math.max(...punkty.slice(0, 5).map(huber)));
  });
  it('ostre naroże wklęsłe nie udaje najgorszego miejsca, a punkt na spodzie półki na niej zostaje', () => {
    // Teownik: środnik 20 na 60, na nim półka 60 na 20.
    const { p, s } = wynik([klocek({ rodzaj: 'prostokat', b: 20, h: 60 }, 0, 30), klocek({ rodzaj: 'prostokat', b: 60, h: 20 }, 0, 70)]);
    expect(wMaterial(p, { x: -22, y: 60 })).toEqual({ x: -22, y: 60 });
    const naroza = [{ x: -10, y: 60 }, { x: 10, y: 60 }];
    const odleglosc = (q: { x: number; y: number }) => Math.min(...naroza.map((n) => Math.hypot(n.x - q.x, n.y - q.y)));
    expect(Math.min(...s.brzeg.map(odleglosc))).toBeGreaterThan(5);
    for (const q of punktyDoSprawdzenia(p, { ...BEZ, M: 3, V: 12, Ms: 0.8 }).slice(5)) expect(odleglosc(q)).toBeGreaterThan(5);
  });
  it('kroki dają te same liczby co pole naprężeń, a wzory wybierają się po położeniu punktu', () => {
    const { p } = wynik([klocek({ rodzaj: 'prostokat', b: 60, h: 120 })]);
    const sily = { N: -40, M: 3, Mbok: 1, V: 12, Vbok: 0, Ms: 0.8 };
    const w = (q: { x: number; y: number }) => krokiPunktuKlockow(p, sily, q)!;
    const [naroze, bok, gora] = [w({ x: -30, y: 60 }), w({ x: 30, y: 0 }), w({ x: 0, y: 60 })];
    // −40/72 − 300/864·6 + 100/216·3 kN/cm².
    expect(naroze[0]!.wynik).toBeCloseTo(10 * (-40 / 72 - (300 / 864) * 6 + (100 / 216) * 3), 8);
    expect(naroze.find((k) => k.symbol === String.raw`\tau_s`)!.wynik).toBe(0);
    expect(bok.map((k) => k.symbol)).toEqual([String.raw`\sigma`, String.raw`\tau_V`, 'W_s', String.raw`\tau_s`, String.raw`\tau`, String.raw`\sigma_H`, String.raw`\sigma_T`]);
    expect(bok[1]!.wynik).toBeCloseTo((1.5 * 12_000) / 7200, 6);
    expect(bok[2]!.wynik).toBeCloseTo(0.2459 * 12 * 36, 0);
    expect(gora.find((k) => k.symbol === String.raw`\tau_s`)!.wzor).toContain(String.raw`\gamma`);
    for (const kroki of [naroze, bok, gora]) { const v = (symbol: string) => kroki.find((k) => k.symbol === symbol)!.wynik; expect(v(String.raw`\sigma_H`)).toBeCloseTo(Math.hypot(v(String.raw`\sigma`), Math.sqrt(3) * v(String.raw`\tau`)), 8); }
  });
  it('w kątowniku σ z osi głównych jest takie samo jak z pola', () => {
    const { p } = wynik([klocek({ rodzaj: 'profil', nazwa: 'L 100x65x8', polowa: false })]);
    const sily = { ...BEZ, N: 10, M: 1.5, Mbok: 0.4 };
    const q = p.sprezysty.otoczka.map((v) => ({ x: -v.z, y: v.y }))[0]!;
    const krok = krokiPunktuKlockow(p, sily, q)![0]!;
    const liczba = new Function(`return ${krok.podstawienie.replaceAll('{,}', '.').replaceAll(String.raw`\cdot`, '*').replaceAll(String.raw`\left(`, '(').replaceAll(String.raw`\right)`, ')').replace(/\\frac\{(-?[\d.]+)\}\{(-?[\d.]+)\}/g, '($1/$2)')}`)() as number;
    expect(Math.abs(liczba / krok.wynik - 1)).toBeLessThan(5e-3);
  });
});
