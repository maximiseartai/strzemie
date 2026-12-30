/**
 * Temperatura w przekroju: porównanie z załącznikiem A normy, z programem ANSYS i z niezależnym rozwiązaniem w Pythonie
 * (.tmp/10-pozar/skrypty/cieplo.py), a do tego własności, które musi mieć każde poprawne pole.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { geometriaPrzekroju, type Przekroj } from '../src/index.ts';
import { klatkaPola, przebiegTemperatury, type PoleTemperatury } from '../src/pozar/index.ts';
import { obrysPrzekroju, poleTemperatury, policzPole, type Prostokat, type WarunkiPozaru } from '../src/pozar/pole.ts';
import { limitCzasu, mierz } from './szybkosc.ts';

const TRZY: WarunkiPozaru = { strony: 'trzy', wilgotnosc: 1.5, oslona: 0 };
const pole = (p: Przekroj, w: Partial<WarunkiPozaru> = {}) => poleTemperatury(geometriaPrzekroju(p), { ...TRZY, ...w });
const prostokat = (b: number, h: number): Przekroj => ({ ksztalt: 'prostokat', b, h });
/** Temperatura po `t` minutach. */
const T = (p: PoleTemperatury, t: number, z: number, y: number) => przebiegTemperatury(p, z, y)[t / 5]!;

interface Odczyt { rysunek: string; belka?: string; t: number; x?: number; T_norma?: number; linia?: 'bok' | 'spod'; izoterma?: number; x_norma?: number }
const { zalacznik_A: { odczyty } } = JSON.parse(
  readFileSync(new URL('../../../research/dane/pozar.json', import.meta.url), 'utf8'),
) as { zalacznik_A: { odczyty: Odczyt[] } };

describe('załącznik A normy', () => {
  /** Miejsca, w których na rysunku odczytano izotermy: bok w tej wysokości, spód w tej odległości od boku. */
  const LINIA: Record<string, number> = { 'A.5bok': 144, 'A.5spod': 77, 'A.6bok': 144, 'A.6spod': 77, 'A.7abok': 280, 'A.7aspod': 145, 'A.7bbok': 280, 'A.7bspod': 145, 'A.8bok': 285, 'A.8spod': 131 };
  // Rysunek A.2 to płyta 200 mm grzana od spodu. Bardzo szeroka belka daje w osi to samo.
  const plyta = policzPole([{ y0: 0, y1: 200, z0: -500, z1: 500 }], TRZY);
  const policzona = (o: Odczyt): number => {
    if (o.rysunek === 'A.2') return T(plyta, o.t, 0, o.x!);
    const [b, h] = o.belka!.split('x').map(Number) as [number, number];
    const gdzie = LINIA[`${o.rysunek}${o.linia}`]!;
    return o.linia === 'bok' ? T(pole(prostokat(b, h)), o.t, b / 2 - o.x_norma!, gdzie) : T(pole(prostokat(b, h)), o.t, b / 2 - gdzie, o.x_norma!);
  };

  it('116 odczytów: średnio do 10°C, pojedynczo do 30°C', () => {
    expect(odczyty).toHaveLength(116);
    const roznice = odczyty.map((o) => policzona(o) - (o.T_norma ?? o.izoterma!));
    odczyty.forEach((o, i) => expect.soft(Math.abs(roznice[i]!), JSON.stringify(o)).toBeLessThan(30));
    expect(Math.abs(roznice.reduce((s, v) => s + v, 0) / roznice.length)).toBeLessThan(10);
  });
});

describe('niezależne programy', () => {
  it('ANSYS: belka teowa 250/2611×400 po 120 minutach', () => {
    const p = pole({ ksztalt: 'teowy', bw: 250, h: 400, bf: 2611, hf: 180, polka: 'gora' });
    expect(Math.abs(T(p, 120, 81, 44) - 679)).toBeLessThan(5);
    expect(Math.abs(T(p, 120, 0, 44) - 500)).toBeLessThan(5);
  });

  it('dwuteownik i skrzynka: Python z siatką 10 mm', () => {
    const dwuteownik: Prostokat[] = [{ y0: 0, y1: 180, z0: -200, z1: 200 }, { y0: 180, y1: 740, z0: -70, z1: 70 }, { y0: 740, y1: 900, z0: -200, z1: 200 }];
    const p = policzPole(dwuteownik, TRZY);
    const punkty = [[155, 45, 436.6, 691.9], [0, 45, 267.1, 460.9], [0, 450, 242.3, 515.0], [25, 200, 260.9, 483.4]] as const;
    for (const [z, y, po60, po120] of punkty) {
      expect.soft(Math.abs(T(p, 60, z, y) - po60), `${z},${y}`).toBeLessThan(1.5);
      expect.soft(Math.abs(T(p, 120, z, y) - po120), `${z},${y}`).toBeLessThan(1.5);
    }
    // Opis kawałkami, taki jak przekrój z otworem: ścianki leżą obok siebie na tej samej wysokości.
    const pas = (od: number, dokad: number) => ({ od, do: dokad });
    const kawalki = [[0, 150, -300, 300], [150, 750, -300, -150], [150, 750, 150, 300], [750, 900, -300, 300]]
      .map(([y0, y1, a, b]) => ({ y0: y0!, y1: y1!, dol: pas(a!, b!), gora: pas(a!, b!) }));
    const s = policzPole(obrysPrzekroju({ kawalki }), TRZY);
    for (const [z, y, po60, po120] of [[255, 45, 431.9, 668.9], [0, 45, 263.2, 429.3], [225, 450, 115.6, 243.8]] as const) {
      expect.soft(Math.abs(T(s, 60, z, y) - po60), `skrzynka ${z},${y}`).toBeLessThan(1.5);
      expect.soft(Math.abs(T(s, 120, z, y) - po120), `skrzynka ${z},${y}`).toBeLessThan(1.5);
    }
    expect(przebiegTemperatury(s, 0, 450).every(Number.isNaN)).toBe(true);
  });
});

describe('zbieżność', () => {
  const obrys: Prostokat[] = [{ y0: 0, y1: 600, z0: -150, z1: 150 }];
  const punkty = [[110, 40], [0, 40], [120, 300], [90, 60]] as const;
  const najwiekszaRoznica = (a: PoleTemperatury, b: PoleTemperatury) =>
    Math.max(...punkty.flatMap(([z, y]) => [30, 60, 90, 120, 240].map((t) => Math.abs(T(a, t, z, y) - T(b, t, z, y)))));

  it('zagęszczanie siatki zbliża do rozwiązania, a siatka robocza myli się w prętach o mniej niż 2°C', () => {
    const [gruba, robocza, gesta, wzorcowa] = [20, 10, 5, 2.5].map((krokSiatki) => policzPole(obrys, TRZY, { krokSiatki, krokCzasu: 3 }));
    const bledy = [gruba, robocza, gesta].map((p) => najwiekszaRoznica(p!, wzorcowa!));
    expect(bledy[1]).toBeLessThan(2);
    expect(bledy[0]).toBeGreaterThan(bledy[1]!);
    expect(bledy[1]).toBeGreaterThan(bledy[2]!);
  }, 30_000);

  it('roboczy krok czasu zmienia temperaturę prętów o mniej niż 1°C wobec kroku 1 s', () => {
    expect(najwiekszaRoznica(policzPole(obrys, TRZY), policzPole(obrys, TRZY, { krokCzasu: 1 }))).toBeLessThan(1);
  }, 30_000);
});

describe('bilans energii', () => {
  /** Ciepło potrzebne do ogrzania 1 m³ betonu od 20°C, J, całkowane wprost ze wzorów 3.3.2 przy wilgotności 1,5%. */
  const cieploM3 = (T1: number): number => {
    let H = 0;
    for (let t = 20; t < T1; t += 0.5) {
      const s = t + 0.25;
      const cp = s < 100 ? 900 : s <= 115 ? 1470 : s < 200 ? 1470 - (470 * (s - 115)) / 85 : s <= 400 ? 1000 + (s - 200) / 2 : 1100;
      const ro = 2300 * (s <= 115 ? 1 : s <= 200 ? 1 - (0.02 * (s - 115)) / 85 : s <= 400 ? 0.98 - (0.03 * (s - 200)) / 200 : 0.95 - (0.07 * (s - 400)) / 800);
      H += cp * ro * Math.min(0.5, T1 - t);
    }
    return H;
  };

  it.each(['trzy', 'cztery'] as const)('beton zmagazynował tyle ciepła, ile weszło przez powierzchnię: %s strony', (strony) => {
    const p = pole(prostokat(300, 500), { strony });
    for (const klatka of [6, 24, 48]) {
      const t = klatkaPola(p, klatka);
      let zmagazynowane = 0;
      for (let j = 0; j < p.y.length - 1; j++) {
        for (let i = 0; i < p.z.length - 1; i++) {
          const pole4 = ((p.z[i + 1]! - p.z[i]!) * (p.y[j + 1]! - p.y[j]!)) / 4e6;
          for (const w of [j * p.z.length + i, (j + 1) * p.z.length + i]) zmagazynowane += 2 * pole4 * (cieploM3(t[w]!) + cieploM3(t[w + 1]!));
        }
      }
      expect(zmagazynowane / 1e6 / p.cieplo[klatka]!).toBeCloseTo(1, 2);
    }
  });
});

describe('własności pola', () => {
  const p = pole(prostokat(300, 500));

  it('zaczyna od 20°C, rośnie w czasie i nigdy nie przekracza temperatury gazu', () => {
    expect(klatkaPola(p, 0).every((t) => Math.abs(t - 20) < 0.01)).toBe(true);
    for (let k = 1; k < p.czasy.length; k++) {
      const [teraz, przedtem] = [klatkaPola(p, k), klatkaPola(p, k - 1)];
      const gaz = 20 + 345 * Math.log10(8 * p.czasy[k]! + 1);
      expect(teraz.every((t, i) => t >= przedtem[i]! - 1e-3 && t <= gaz)).toBe(true);
    }
  });

  it('ogień z czterech stron, sucha mieszanka i brak osłony nigdy nie dają chłodniejszego pręta', () => {
    const chlodniejsze = [p, pole(prostokat(300, 500), { wilgotnosc: 3 }), pole(prostokat(300, 500), { oslona: 20 })];
    const gorace = [pole(prostokat(300, 500), { strony: 'cztery' }), p, p];
    chlodniejsze.forEach((a, i) => {
      for (const [z, y] of [[105, 45], [0, 45], [105, 455]] as const) {
        const [ta, tb] = [przebiegTemperatury(a, z, y), przebiegTemperatury(gorace[i]!, z, y)];
        expect(ta.every((t, k) => t <= tb[k]! + 0.05)).toBe(true);
      }
    });
  });

  it('osłona działa jak grubszy beton: pręt za osłoną 20 mm ma temperaturę pręta leżącego 20 mm głębiej w większej belce', () => {
    const oslonieta = pole(prostokat(300, 500), { oslona: 20 });
    const wieksza = pole(prostokat(340, 520));
    expect(T(oslonieta, 120, 105, 45)).toBeCloseTo(T(wieksza, 120, 105, 65), 1);
  });

  it('ten sam przekrój opisany poza osią symetrii daje te same temperatury', () => {
    const przesunieta = policzPole([{ y0: 0, y1: 500, z0: -100, z1: 200 }], TRZY);
    expect(przesunieta.symetryczne).toBe(false);
    for (const z of [-105, 0, 60, 105]) expect(T(przesunieta, 90, z + 50, 45)).toBeCloseTo(T(p, 90, z, 45), 1);
  });

  it('koniec szerokiej dolnej półki też się grzeje', () => {
    const odwrocony = pole({ ksztalt: 'teowy', bw: 200, h: 600, bf: 900, hf: 200, polka: 'dol' });
    expect(T(odwrocony, 60, 405, 45)).toBeGreaterThan(T(odwrocony, 60, 250, 45) + 100);
  });
});

describe('wydajność', () => {
  const zmierz = (ile: number, f: () => unknown) => Math.min(...Array.from({ length: ile }, () => {
    const t0 = performance.now();
    f();
    return performance.now() - t0;
  }));

  mierz('pole liczy się w 60 ms', { retry: 2 }, () => {
    const obrys = obrysPrzekroju(geometriaPrzekroju({ ksztalt: 'teowy', bw: 400, h: 900, bf: 1200, hf: 200, polka: 'gora' }));
    expect(zmierz(5, () => policzPole(obrys, TRZY))).toBeLessThan(limitCzasu(60));
  });

  it('dla tego samego przekroju i warunków pole wraca z pamięci', () => {
    expect(pole(prostokat(300, 500))).toBe(pole(prostokat(300, 500)));
    expect(pole(prostokat(300, 510))).not.toBe(pole(prostokat(300, 500)));
  });
});
