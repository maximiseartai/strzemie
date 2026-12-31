/** Przekrój z klocków na zadaniach z uczelni i na wzorach zamkniętych. Numery zadań w `research/22a`, rozdziały 6 i 7. */
import { describe, expect, it } from 'vitest';
import {
  krokiRdzenia, naprezenieHubera, naprezenieTreski, obrysObszaru, odksztalcenia, osieGlowne, poleKlockow, PROFILE, przekrojKlockow, punktyDoSprawdzenia, ramkaCalosci, sigmaKlockow, skrajneSigma,
  skrecanieKlockow, sladKlockow, tauPoWysokosci, wMaterial, wymiaryKlocka, wypadkoweTau, zKlocek, znajdzWymiar, type Klocek, type KsztaltKlocka, type PrzekrojKlockow, type SilyKlockow, type XY,
} from '../src/index.ts';
import { losowe } from './pomoc.ts';

let nr = 0;
const klocek = (ksztalt: KsztaltKlocka, x: number, y: number, reszta: Partial<Klocek> = {}): Klocek => ({ id: `k${nr++}`, ksztalt, x, y, obrot: 0, odbity: false, odjety: false, ...reszta });
const profil = (nazwa: string, polowa = false): KsztaltKlocka => ({ rodzaj: 'profil', nazwa, polowa });
/** Prostokąt od lewego dolnego naroża. */
const plyta = (x: number, y: number, b: number, h: number, reszta: Partial<Klocek> = {}) => klocek({ rodzaj: 'prostokat', b, h }, x + b / 2, y + h / 2, reszta);
const zloz = (...klocki: Klocek[]): PrzekrojKlockow => przekrojKlockow(klocki)!;
const sily = (s: Partial<SilyKlockow>): SilyKlockow => ({ N: 0, M: 0, Mbok: 0, V: 0, Vbok: 0, ...s });
const cm4 = (p: PrzekrojKlockow) => [p.Ix, p.Iy, p.Ixy].map((v) => v / 1e4);

/** Teownik z Wrocławia: półka 60 × 20 mm na środniku 20 × 60 mm. */
const teownik = () => zloz(plyta(20, 0, 20, 60), plyta(0, 60, 60, 20));
/** Dwuteownik z trzech blach z Krakowa: półki 120 × 6, środnik 300 × 6 mm. */
const zBlach = () => zloz(plyta(0, 0, 120, 6), plyta(57, 6, 6, 300), plyta(0, 306, 120, 6));

describe('charakterystyki z rozwiązań prowadzących', () => {
  it('Poznań, Z6/4: C 220, L 90×60×8 i I 200', () => {
    const p = zloz(klocek(profil('C 220'), 110, 40, { obrot: 90 }), klocek(profil('L 90x60x8'), 45, -30, { obrot: 270 }), klocek(profil('I 200'), 175, -100));
    const [Iy, Iz, Iyz] = cm4(p);
    expect(Math.abs(Iy! / 5018 - 1)).toBeLessThan(0.001);
    expect(Math.abs(Iz! / 4858 - 1)).toBeLessThan(0.001);
    expect(Math.abs(Iyz! / -1594 - 1)).toBeLessThan(0.003);
    const { I1, I2, kat } = osieGlowne(p);
    expect(Math.abs(I1 / 6534e4 - 1)).toBeLessThan(0.001);
    expect(Math.abs(I2 / 3342e4 - 1)).toBeLessThan(0.001);
    expect(kat).toBeCloseTo(43.56, 1);
    expect(p.obszar).toMatchObject({ czesci: 1, zachodza: [], wPustym: [] });
  });

  it('Wrocław, przykład 1: C 260 i L 100×100×6, zginanie ukośne i dopuszczalne q', () => {
    const p = zloz(klocek(profil('C 260'), 45, 130), klocek(profil('L 100x100x6'), -50, 50, { odbity: true }));
    expect(p.x / 10).toBeCloseTo(1.378, 1);
    expect(p.y / 10).toBeCloseTo(10.966, 1);
    const { I1, I2, kat } = osieGlowne(p);
    expect(Math.abs(I1 / 6006.75e4 - 1)).toBeLessThan(0.002);
    expect(Math.abs(I2 / 607.17e4 - 1)).toBeLessThan(0.004);
    // W źródle oś z idzie w dół, więc ten sam obrót ma tam przeciwny znak.
    expect(kat).toBeCloseTo(-5.94, 1);
    // Moment q·a² przy a = 2 m i q = 1 kN/m.
    const { max, min } = skrajneSigma(p, sily({ M: 4 }));
    expect(Math.abs(max.sigma / 12.649 - 1)).toBeLessThan(0.005);
    expect(Math.abs(min.sigma / -11.807 - 1)).toBeLessThan(0.005);
    expect([max.x, max.y]).toEqual([90, 0]);
    expect(215 / max.sigma).toBeCloseTo(17.0, 1);
  });

  it('Poznań, Z9/2: dwa C 200 w skrzynce obróconej o 12°, M = 64 kNm', () => {
    const para = (obrot: number) => {
      const a = (obrot * Math.PI) / 180;
      return zloz(...[-1, 1].map((s) => klocek(profil('C 200'), s * 37.5 * Math.cos(a), s * 37.5 * Math.sin(a), { obrot, odbity: s > 0 })));
    };
    const p = para(12);
    const { max, min } = skrajneSigma(p, sily({ M: 64 }));
    expect(Math.abs(max.sigma / 208.5 - 1)).toBeLessThan(0.005);
    expect(Math.abs(min.sigma / -208.5 - 1)).toBeLessThan(0.005);
    // Oś obojętna jest prostopadła do gradientu σ, a źródło mierzy jej kąt od osi głównej, która sama jest obrócona o 12°.
    const s = sigmaKlockow(p, sily({ M: 64 }));
    const [kx, ky] = [s({ x: 1, y: 0 }) - s({ x: 0, y: 0 }), s({ x: 0, y: 1 }) - s({ x: 0, y: 0 })];
    expect(Math.abs((Math.atan(-kx / ky) * 180) / Math.PI - 12)).toBeCloseTo(19.95, 0);
    expect(osieGlowne(p).I1).toBeCloseTo(osieGlowne(para(0)).I1, 0);
  });

  it('Poznań, Z10/3: prostokąt z trójkątnym otworem, siła 250 kN w narożu i rdzeń', () => {
    const p = zloz(plyta(0, 0, 160, 120), klocek({ rodzaj: 'trojkat', b: 90, h: 60, wierzcholek: 90 }, 95, 50, { odjety: true }));
    const [ex, ey] = [160 - p.x, 120 - p.y];
    const { max, min } = skrajneSigma(p, sily({ N: 250, M: (-250 * ey) / 1e3, Mbok: (-250 * ex) / 1e3 }));
    expect(max.sigma).toBeCloseTo(97.6, 0);
    expect(min.sigma).toBeCloseTo(-66.0, 0);
    const rdzen = krokiRdzenia(p, 'boki').map((k) => k.wierzcholek!);
    expect(rdzen).toHaveLength(4);
    for (const [y, z] of [[0.14, 2.04], [2.98, 0.12], [-0.16, -2.27], [-2.64, -0.11]] as const) {
      expect(Math.min(...rdzen.map((q) => Math.hypot(q.x / 10 - y, q.y / 10 - z)))).toBeLessThan(0.01);
    }
  });

  it('podręcznikowe wzory na trójkąt, półkole i ćwierćkole', () => {
    const trojkat = zloz(klocek({ rodzaj: 'trojkat', b: 60, h: 90, wierzcholek: 0 }, 0, 0));
    expect([trojkat.A, trojkat.Ix, trojkat.Iy, trojkat.Ixy]).toEqual([2700, (60 * 90 ** 3) / 36, (90 * 60 ** 3) / 36, -(60 ** 2 * 90 ** 2) / 72].map((v) => expect.closeTo(v, 4)));
    const r = 40;
    const polkole = zloz(klocek({ rodzaj: 'polkole', r }, 0, r / 2));
    expect(polkole.y).toBeCloseTo((4 * r) / (3 * Math.PI), 9);
    expect(polkole.Ix / ((Math.PI / 8 - 8 / (9 * Math.PI)) * r ** 4)).toBeCloseTo(1, 8);
    expect(polkole.Iy / ((Math.PI / 8) * r ** 4)).toBeCloseTo(1, 8);
    const cwierc = zloz(klocek({ rodzaj: 'cwiercKole', r }, r / 2, r / 2));
    expect(cwierc.Ixy / ((1 / 8 - 4 / (9 * Math.PI)) * r ** 4)).toBeCloseTo(1, 7);
  });

  it('połówka dwuteownika to połowa pola, a dwie połówki dają całość', () => {
    const h = 200;
    const [cala, pol] = [zloz(klocek(profil('IPE 200'), 0, 0)), zloz(klocek(profil('IPE 200', true), 0, h / 4), klocek(profil('IPE 200', true), 0, -h / 4, { obrot: 180 }))];
    expect(pol.A).toBeCloseTo(cala.A, 6);
    expect(pol.Ix / cala.Ix).toBeCloseTo(1, 9);
  });
});

describe('naprężenia', () => {
  it('Kraków 19: dwuteownik z blach, σ, τ w środku i pod półką', () => {
    const p = zBlach();
    const s = sily({ M: 151.5881, V: 87.0598 });
    expect(skrajneSigma(p, s).max.sigma).toBeCloseTo(500.9, 1);
    const pole = poleKlockow(p, s);
    expect(Math.abs(pole({ x: 60, y: 156 })!.tau.y!)).toBeCloseTo(54.6, 1);
    // Na styku liczy się węższa strona, czyli środnik.
    expect(Math.abs(pole({ x: 60, y: 306 })!.tau.y!)).toBeCloseTo(33.86, 1);
  });

  it('Wrocław, przykład 3: teownik, σ, τ i obie hipotezy w punkcie A', () => {
    const p = teownik();
    expect(p.Ix / 1e4).toBeCloseTo(136, 9);
    const s = sily({ M: 1.375, V: -2.5 });
    const { sigma, tau } = poleKlockow(p, s)({ x: 30, y: 40 })!;
    expect([sigma, Math.abs(tau.y!)]).toEqual([expect.closeTo(10.11, 2), expect.closeTo(2.21, 2)]);
    expect(naprezenieHubera(sigma, tau.y!)).toBeCloseTo(10.8, 1);
    expect(naprezenieTreski(sigma, tau.y!)).toBeCloseTo(11.0, 1);
    const wykres = tauPoWysokosci(p, s).filter((q) => Math.abs(q.y - 60) < 1e-6).map((q) => Math.abs(q.tau));
    expect(wykres).toEqual([expect.closeTo(2.21, 2), expect.closeTo(0.74, 2)]);
    expect(Math.max(...tauPoWysokosci(p, s).map((q) => Math.abs(q.tau)))).toBeCloseTo(2.298, 3);
  });

  it('Poznań, Z7/3: skrzynka, τ na styku, w środku i poziome w półce', () => {
    const p = zloz(plyta(0, 0, 150, 12), plyta(0, 182, 150, 12), plyta(0, 12, 9, 170), plyta(141, 12, 9, 170));
    expect(p.Ix / 1e4).toBeCloseTo(3722, 0);
    const s = sily({ M: 66, V: 66 });
    expect(skrajneSigma(p, s).max.sigma).toBeCloseTo(172, 0);
    const naStyku = tauPoWysokosci(p, s).filter((q) => Math.abs(q.y - 182) < 1e-6).map((q) => Math.abs(q.tau));
    expect(naStyku).toEqual([expect.closeTo(16.1, 1), expect.closeTo(1.94, 2)]);
    const pole = poleKlockow(p, s);
    expect(Math.abs(pole({ x: 4, y: 97 })!.tau.y!)).toBeCloseTo(22.5, 1);
    expect(Math.abs(pole({ x: 9.001, y: 190 })!.tau.x!)).toBeCloseTo(10.65, 1);
    expect(pole({ x: 75, y: 190 })!.tau.x).toBeCloseTo(0, 6);
  });

  it.each([5e-5, 2e-4, 5e-4, 9e-4])('punkt %f mm za krawędzią: naprężenie prostopadłe do niej jest zerem albo nie ma tu materiału', (za) => {
    for (const p of [zBlach(), teownik(), zloz(plyta(0, 0, 100, 200)), zloz(klocek(profil('HEB 200'), 0, 0, { obrot: 90 }))]) {
      const pole = poleKlockow(p, sily({ M: 5, V: 10, Vbok: 10 }));
      const { x0, x1, y0, y1 } = ramkaCalosci(p.klocki);

      for (const udzial of [0.02, 0.31, 0.5, 0.83]) {
        const [x, y] = [x0 + (x1 - x0) * udzial, y0 + (y1 - y0) * udzial];

        for (const bok of [x0 - za, x1 + za]) expect(pole({ x: bok, y })?.tau.x ?? 0).toBeCloseTo(0, 6);

        for (const bok of [y0 - za, y1 + za]) expect(pole({ x, y: bok })?.tau.y ?? 0).toBeCloseTo(0, 6);
      }
    }
  });

  it('Kraków, złożony stan naprężenia: σ w punktach K1 i K2 oraz τ od siły', () => {
    const p = zloz(plyta(0, 0, 60, 20), plyta(25, 20, 10, 80));
    const pole = poleKlockow(p, sily({ N: 9, M: 8.5, Mbok: 5, V: 3 }));
    const [K1, K2] = [pole({ x: 35, y: 60 })!, pole({ x: 25, y: 60 })!];
    expect(Math.max(K1.sigma, K2.sigma)).toBeCloseTo(-80.3, 0);
    expect(Math.min(K1.sigma, K2.sigma)).toBeCloseTo(-216.6, 0);
    expect(Math.abs(K1.tau.y!)).toBeCloseTo(3.6, 1);
    // Skręcanie jest w źródle z tablic, a tu sprawdzamy samą hipotezę.
    expect(naprezenieHubera(-80.3, -195.3)).toBeCloseTo(347.7, 0);
    expect(naprezenieHubera(-216.6, 202.5)).toBeCloseTo(412.2, -1);
  });

  it('Poznań, Z8/11: hipotezy i odkształcenia w punkcie', () => {
    expect(naprezenieHubera(13.37, -3.375)).toBeCloseTo(14.59, 1);
    expect(naprezenieTreski(13.37, -3.375)).toBeCloseTo(14.98, 1);
    const { epsX, epsY } = odksztalcenia(13.37, -3.375, 205_000, 0.3);
    expect([epsX * 1e6, epsY * 1e6]).toEqual([expect.closeTo(65.2, 1), expect.closeTo(-19.6, 1)]);
  });

  it('τ składa się z powrotem w siłę poprzeczną, także ukośną do osi głównych', () => {
    const p = zloz(klocek(profil('L 100x100x10'), 50, 50));
    const wypadkowa = (s: SilyKlockow) => tauPoWysokosci(p, s).reduce((suma, q, i, t) => (i === 0 ? 0 : suma + ((q.y - t[i - 1]!.y) * (q.tau * q.b + t[i - 1]!.tau * t[i - 1]!.b)) / 2), 0) / 1e3;
    expect(wypadkowa(sily({ V: 10 }))).toBeCloseTo(-10, 0);
    expect(wypadkowa(sily({ Vbok: 10 }))).toBeCloseTo(0, 0);
  });

  it('nogi różnej wysokości pod wspólną płytą: na wolnym końcu każdej τ jest zerem', () => {
    const p = zloz(plyta(0, 100, 120, 10), plyta(0, 0, 8, 100), plyta(100, 40, 20, 60));
    const pole = poleKlockow(p, sily({ V: 20, Vbok: 3 }));
    for (const q of [{ x: 4, y: 0.001 }, { x: 110, y: 40.001 }]) expect(Math.abs(pole(q)!.tau.y!)).toBeLessThan(0.01);
    // W wolnym końcu półki poziomy przepływ też znika, choć prawa część wisi na płycie i na środniku.
    const cli = zloz(klocek(profil('C 220'), 110, 40, { obrot: 90 }), klocek(profil('L 90x60x8'), 45, -30, { obrot: 270 }), klocek(profil('I 200'), 175, -100));
    expect(poleKlockow(cli, sily({ V: 20 }))({ x: 130.01, y: -198 })!.tau.x).toBeCloseTo(0, 1);
  });

  it('skrzynka bez osi symetrii: poziome τ w półce nie wynika z równowagi, więc go nie podaje', () => {
    const p = zloz(plyta(0, 0, 150, 12), plyta(0, 182, 150, 12), plyta(0, 12, 9, 170), plyta(121, 12, 29, 170));
    const { tau } = poleKlockow(p, sily({ V: 66 }))({ x: 60, y: 190 })!;
    expect(tau.x).toBeNull();
    expect(tau.y).not.toBeNull();
  });

  it('punkty do sprawdzenia: skrajne włókna, oś i oba skoki szerokości', () => {
    expect(punktyDoSprawdzenia(zBlach(), sily({ M: 1, V: 1 })).map((q) => Math.round(q.y * 1e6) / 1e6)).toEqual([312, 306, 156, 6, 0]);
    expect(poleKlockow(teownik(), sily({ M: 1 }))({ x: 5, y: 30 })).toBeNull();
    expect(wMaterial(teownik(), { x: 5, y: 30 })).toEqual({ x: 20, y: 30 });
  });
});

describe('rdzeń na dwa sposoby', () => {
  const uklady: [string, () => PrzekrojKlockow][] = [
    ['teownik', teownik], ['kątownik', () => zloz(klocek(profil('L 90x60x8'), 0, 0))],
    ['prostokąt z półkolem', () => zloz(plyta(-50, 0, 100, 80), klocek({ rodzaj: 'polkole', r: 50 }, 0, 105))],
  ];
  it.each(uklady)('%s: osie obojętne z naroży przechodzą przez wierzchołki z boków', (_, uloz) => {
    const p = uloz();
    const osie = krokiRdzenia(p, 'naroza').filter((k) => !k.luk);
    const wierzcholki = krokiRdzenia(p, 'boki').filter((k) => !k.luk).map((k) => k.wierzcholek!);
    const skala = Math.sqrt(p.Ix / p.A);
    for (const { odcinki: { y, z } } of osie) {
      const odleglosc = (q: XY) => Math.abs(q.x / y + q.y / z - 1) / Math.hypot(1 / y, 1 / z);
      expect(wierzcholki.filter((q) => odleglosc(q) < 1e-6 * skala).length).toBeGreaterThan(0);
    }
  });

  it('koło daje jeden krok na cały łuk i rdzeń o promieniu d/8', () => {
    const p = zloz(klocek({ rodzaj: 'kolo', d: 400 }, 7, 3));
    const [krok, ...reszta] = krokiRdzenia(p, 'boki');
    expect(reszta).toHaveLength(0);
    expect(krok!.luk).toBe(true);
    expect(Math.hypot(krok!.wierzcholek!.x, krok!.wierzcholek!.y)).toBeCloseTo(50, 1);
  });

  it('naroże profilu przyłożonego do rury nie wypada z otoczki', () => {
    // Układ K156 z weryfikacja/klocki.py. Ta sama krawędź półki różniła się tu na ostatniej cyfrze i rdzeń wychodził o 1% za duży.
    const p = zloz(klocek(profil('RK 150x150x8'), 0, 0), klocek(profil('HEA 450'), 45.61166529, 295));
    expect(p.sprezysty.otoczka.some((q) => Math.abs(q.z + 195.61166529) < 1e-6 && Math.abs(q.y - 75) < 1e-6)).toBe(true);
  });

  it('prostokąt z półkolem: naroża na dole i łuk na górze', () => {
    const p = uklady[2]![1]();
    expect(krokiRdzenia(p, 'naroza').map((k) => k.luk)).toEqual([false, false, true]);
    expect(krokiRdzenia(p, 'boki').filter((k) => !k.luk)).toHaveLength(3);
  });
});

describe('środek ścinania i skręcanie', () => {
  it('prostokąt: środek i współczynnik β z tablic', () => {
    for (const [h, beta] of [[100, 0.141], [150, 0.196], [200, 0.229], [300, 0.263]] as const) {
      const s = skrecanieKlockow(zloz(plyta(0, 0, 100, h)))!;
      expect([s.srodek.x, s.srodek.y]).toEqual([expect.closeTo(50, 3), expect.closeTo(h / 2, 3)]);
      expect(s.J / (h * 100 ** 3)).toBeCloseTo(beta, 3);
    }
  });

  it('rura: J to biegunowy moment bezwładności, a rozcięta skręca się setki razy łatwiej', () => {
    const rura = [klocek({ rodzaj: 'kolo', d: 200 }, 0, 0), klocek({ rodzaj: 'kolo', d: 180 }, 0, 0, { odjety: true })];
    const cala = zloz(...rura);
    expect(skrecanieKlockow(cala)!.J / (cala.Ix + cala.Iy)).toBeCloseTo(1, 2);
    const rozcieta = zloz(...rura, plyta(85, -1, 20, 2, { odjety: true }));
    // Wycięcie wychodzi poza materiał, więc skręcania nie podajemy, dopóki ktoś go nie skróci.
    expect(skrecanieKlockow(rozcieta)).toBeNull();
  });

  it('części, które się nie stykają, nie mają wspólnego środka ścinania', () => {
    const p = zloz(plyta(0, 0, 10, 100), plyta(50, 0, 10, 100));
    expect(p.obszar.czesci).toBe(2);
    expect(skrecanieKlockow(p)).toBeNull();
  });
});

describe('dobór wymiaru z warunku σ ≤ f', () => {
  it('prostokąt b × 2b: b³ = 1,5·M/f', () => {
    const b = znajdzWymiar((v) => [plyta(0, 0, v, 2 * v)], sily({ M: 10 }), 100, 50)!;
    expect(b).toBeCloseTo(Math.cbrt((1.5 * 10e6) / 100), 3);
  });
  it('bez obciążenia i bez rozwiązania nie zgaduje', () => {
    expect(znajdzWymiar((v) => [plyta(0, 0, v, 2 * v)], sily({}), 100, 50)).toBeNull();
    expect(znajdzWymiar(() => null, sily({ M: 1 }), 100, 50)).toBeNull();
  });
});

describe('układ klocków', () => {
  it('zachodzące klocki i wycięcie w powietrzu są zgłoszone z polem', () => {
    const { obszar } = zloz(plyta(0, 0, 100, 20), plyta(40, 10, 20, 50), plyta(90, 10, 20, 5, { odjety: true }));
    expect(obszar.zachodza).toEqual([{ a: 0, b: 1, A: expect.closeTo(200, 6) }]);
    expect(obszar.wPustym).toEqual([{ klocek: 2, A: expect.closeTo(50, 6) }]);
  });

  it('obrys to zamknięte pętle: skrzynka ma dwie, a wycięcie w brzegu nie dodaje nowej', () => {
    const petle = (p: PrzekrojKlockow) => obrysObszaru(p.obszar).map((q) => q.length);
    expect(petle(zloz(plyta(0, 0, 100, 100), plyta(10, 10, 80, 80, { odjety: true })))).toHaveLength(2);
    const zLukiem = obrysObszaru(zloz(plyta(0, 0, 100, 60), klocek({ rodzaj: 'polkole', r: 30 }, 50, 15, { odjety: true })).obszar);
    expect(zLukiem).toHaveLength(1);
    for (const [i, k] of zLukiem[0]!.entries()) expect(k.b.x).toBeCloseTo(zLukiem[0]![(i + 1) % zLukiem[0]!.length]!.a.x, 6);
  });

  it('wycięcie większe od przekroju nie daje wyniku', () => {
    expect(przekrojKlockow([plyta(0, 0, 10, 10), plyta(-5, -5, 30, 30, { odjety: true })])).toBeNull();
    expect(przekrojKlockow([])).toBeNull();
  });

  it('obrót i odbicie nie zmieniają momentów głównych', () => {
    const uloz = (obrot: number, odbity: boolean) => osieGlowne(zloz(klocek(profil('L 90x60x8'), 30, 40, { obrot, odbity })));
    const wzor = uloz(0, false);
    for (const [obrot, odbity] of [[90, false], [37, true], [-123, false]] as const) {
      expect(uloz(obrot, odbity).I1 / wzor.I1).toBeCloseTo(1, 9);
      expect(uloz(obrot, odbity).I2 / wzor.I2).toBeCloseTo(1, 9);
    }
  });

  it('kroki kończą się na tych samych liczbach co wynik i zgadzają się niezmienniki', () => {
    const p = zloz(klocek(profil('C 220'), 110, 40, { obrot: 90 }), klocek(profil('L 90x60x8'), 45, -30, { obrot: 270 }));
    const kroki = new Map(sladKlockow(p).map((k) => [k.symbol, k.wynik]));
    expect(kroki.get('I_1 + I_2')).toBeCloseTo((p.Ix + p.Iy) / 1e4, 6);
    expect(kroki.get(String.raw`I_1 \cdot I_2`)! / ((p.Ix * p.Iy - p.Ixy ** 2) / 1e8)).toBeCloseTo(1, 9);
    expect(kroki.get('z_c')).toBeCloseTo(p.y / 10, 9);
  });

  it('każdy profil z tablic tworzy przekrój, a nieznana nazwa nie przechodzi', () => {
    expect(PROFILE.size).toBeGreaterThan(500);
    for (const nazwa of PROFILE.keys()) expect(przekrojKlockow([klocek(profil(nazwa), 0, 0)]), nazwa).not.toBeNull();
    expect(zKlocek.safeParse(klocek(profil('IPE 201'), 0, 0)).success).toBe(false);
  });

  it('wypadkowe τ pomija składową, której nie znamy', () => {
    expect(wypadkoweTau({ tau: { x: null, y: -3 } })).toBe(3);
  });
});

interface Kwadrat extends XY {
  readonly bok: number;
  readonly odjety: boolean;
}

const kwadrat = ({ bok, x, y, odjety }: Kwadrat): Klocek => klocek({ rodzaj: 'prostokat', b: bok, h: bok }, x, y, { odjety });

const naKopii = (wyciecie: number): Klocek[] => [[100, false], [100, false], [wyciecie, true]].map(([bok, odjety]) => kwadrat({ bok: Number(bok), x: 0, y: 0, odjety: odjety === true }));

describe('wycięcie, które zabiera cały materiał', () => {
  it('klocek na swojej kopii i wycięcie większe od nich: nie ma przekroju, choć suma pól jest dodatnia', () => {
    expect(przekrojKlockow(naKopii(102))).toBeNull();
  });

  it('wycięcie mniejsze od klocków zostawia przekrój', () => {
    expect(przekrojKlockow(naKopii(60))?.obszar.pasma.length).toBeGreaterThan(0);
  });

  it('losowe klocki na siatce: każdy przekrój, który powstał, ma materiał i skrajne naprężenia', () => {
    const r = losowe(417);
    let [powstalo, zniknelo] = [0, 0];

    for (let i = 0; i < 400; i++) {
      const klocki = Array.from({ length: 2 + Math.floor(r.los() * 3) }, (_, k) => kwadrat({ bok: r.z([40, 80, 100, 102, 160]), x: r.z([0, 0, 0, 20]), y: r.z([0, 0, 0, 20]), odjety: k > 0 && r.los() < 0.4 }));
      const p = przekrojKlockow(klocki);

      if (!p) {
        zniknelo++;
        continue;
      }

      const opis = `układ ${i}: ${klocki.map((q) => `${q.odjety ? '-' : '+'}${wymiaryKlocka(q.ksztalt).b} w ${q.x}, ${q.y}`).join('; ')}`;
      powstalo++;
      expect(p.obszar.pasma.length, opis).toBeGreaterThan(0);
      expect(p.pionowy.pasma.length, opis).toBeGreaterThan(0);
      expect(() => skrajneSigma(p, sily({ N: 10, M: 5 })), opis).not.toThrow();
    }

    expect(powstalo).toBeGreaterThan(200);
    expect(zniknelo).toBeGreaterThan(20);
  });
});
