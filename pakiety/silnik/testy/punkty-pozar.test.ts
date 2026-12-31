import { describe, expect, it } from 'vitest';

import { nowyProjekt, obwiedniaSgn, ogienPlyty, ogienSlupa, przypadkiPodstawowe, zbudujModel, type Krok, type Projekt } from '../src/index.ts';
import { analizaPozarowa, POZAR_PO_WLACZENIU, przebiegTemperatury, sladPozaru, type IdSprawdzeniaPozaru } from '../src/pozar/index.ts';
import { przewodnosc } from '../src/pozar/materialy.ts';
import { poleTemperatury } from '../src/pozar/pole.ts';
import { nosnosciWzdluz } from '../src/sgn/index.ts';

import { liniowe } from './pomoc.ts';

const [B, H, L, FCK, FYK] = [300, 500, 6, 30, 500];

const [STALE, ZMIENNE, PSI1] = [20, 12, 0.5];

const [FI, OTULINA, STRZEMIE, ROZSTAW] = [20, 30, 8, 150];

const Y_PRETA = OTULINA + STRZEMIE + FI / 2;

const belka = (zmien: (p: Projekt) => void = () => {}): Projekt => {
  const p = nowyProjekt();

  p.przekroj = { ksztalt: 'prostokat', b: B, h: H };
  p.materialy.beton = 'C30/37';
  p.ciezarWlasny = false;
  p.obciazenia = [liniowe('g', 'G', STALE, 0, L), liniowe('q', 'A', ZMIENNE, 0, L)];
  p.zbrojenie = {
    ...p.zbrojenie, otulina: OTULINA, strzemiona: [{ id: 's', odX: 0, doX: L, srednica: STRZEMIE, ramiona: 2, rozstaw: ROZSTAW }],
    prety: [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: FI, odX: 0, doX: L }],
  };
  zmien(p);

  return p;
};

const interpoluj = (wezly: readonly (readonly [T: number, wartosc: number])[]) => (T: number): number => {
  const i = Math.max(1, wezly.findIndex(([t]) => t >= T));

  const [[t0, a], [t1, b]] = [wezly[i - 1] ?? [0, 0], wezly[i] ?? [1, 0]];

  return a + ((b - a) * (Math.max(T, t0) - t0)) / (t1 - t0);
};

const kStali = interpoluj([[20, 1], [400, 1], [500, 0.78], [600, 0.47], [700, 0.23], [800, 0.11], [900, 0.06], [1000, 0.04], [1100, 0.02], [1200, 0]]);

const kBetonu = interpoluj([[20, 1], [100, 1], [200, 0.95], [300, 0.85], [400, 0.75], [500, 0.6], [600, 0.45], [700, 0.3], [800, 0.15], [900, 0.08], [1000, 0.04], [1100, 0.01], [1200, 0]]);

const kStrzemion = (T: number): number => {
  if (T <= 100) return 1;

  if (T <= 400) return 0.7 - (0.3 * (T - 400)) / 300;

  if (T <= 500) return 0.57 - (0.13 * (T - 500)) / 100;

  return T <= 700 ? 0.1 - (0.47 * (T - 700)) / 200 : (0.1 * (1200 - T)) / 500;
};

const kRozciagania = (T: number): number => (T <= 100 ? 1 : Math.max(0, 1 - (T - 100) / 500));

function policz(minuta: 30 | 60 | 90 | 120, zmien?: (p: Projekt) => void) {
  const model = zbudujModel(belka(zmien));

  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) throw new Error(przypadki.blad.opis);

  const sgn = obwiedniaSgn(model, przypadki.wartosc);

  const zimna = { przypadki: przypadki.wartosc, sgn, nosnosci: nosnosciWzdluz(model, sgn).nosnosci };

  const ustawienia = { ...POZAR_PO_WLACZENIU, wymagana: minuta };

  const pole = poleTemperatury(model.geometria, ustawienia);

  const T = (z: number, y: number): number => przebiegTemperatury(pole, z, y)[minuta / 5] ?? Number.NaN;

  const kroki = (id: IdSprawdzeniaPozaru) => sladPozaru(model, zimna, ustawienia, id);

  return { model, T, kroki, analiza: analizaPozarowa(model, zimna, ustawienia), krok: (id: IdSprawdzeniaPozaru, symbol: string): number => kroki(id).findLast((k) => k.symbol === symbol)?.wynik ?? Number.NaN };
}

const SLUP = { b: 350, otulina: 40, strzemie: 8, srednica: 16, pretow: 4, zbrojenie: 0.01, l0: 2.8, l: 4, stezony: true, mimosrod: 0, wymagana: 60 } as const;

const PRETY_Z = [-1, -1 / 3, 1 / 3, 1].map((t) => t * (B / 2 - Y_PRETA));

const AS = (Math.PI * FI ** 2) / 4;

describe.each([30, 60, 90, 120] as const)('zginanie po %i minutach pożaru', (minuta) => {
  const p = policz(minuta);

  const F = PRETY_Z.reduce((suma, z) => suma + AS * kStali(p.T(z, Y_PRETA)) * FYK, 0);

  it('temperatura gazu rośnie według krzywej standardowej, PN-EN 1991-1-2, 3.2.1', () => {
    expect(p.krok('pozar-zginanie', String.raw`\theta_g`)).toBeCloseTo(20 + 345 * Math.log10(8 * minuta + 1), 9);
  });

  it('moment bierze stałe w całości i zmienne razy ψ₁, bez współczynników bezpieczeństwa, PN-EN 1991-1-2, 4.3.1', () => {
    expect(p.krok('pozar-zginanie', 'M_{Ed,fi}')).toBeCloseTo(((STALE + PSI1 * ZMIENNE) * L ** 2) / 8, 6);
  });

  it('każdy pręt niesie tyle, ile zostało mu z f_yk w jego temperaturze, 4.2.4.3', () => {
    expect(p.krok('pozar-zginanie', 'F_{s,fi}') / (F / 1e3)).toBeCloseTo(1, 3);
  });

  it('tę siłę równoważy beton osłabiony przez temperaturę, 4.2.4.2, a moment to siła razy ramię, 4.2.4', () => {
    const [dz, dy] = [5, 2.5];

    let [sila, moment, x] = [0, 0, 0];

    while (sila < F && x < H) {
      const y = H - x - dy / 2;

      const warstwa = Array.from({ length: B / dz }, (_, i) => kBetonu(p.T(-B / 2 + (i + 0.5) * dz, y)) * FCK * dz * dy).reduce((a, b) => a + b, 0);

      const czesc = Math.min(1, (F - sila) / warstwa);

      sila += czesc * warstwa;
      moment += czesc * warstwa * (H - Y_PRETA - x - (czesc * dy) / 2);
      x += czesc * dy;
    }

    expect(Math.abs(p.krok('pozar-zginanie', 'x_{fi}') / x - 1)).toBeLessThan(0.02);
    expect(Math.abs(p.krok('pozar-zginanie', 'M_{Rd,fi}') / (moment / 1e6) - 1)).toBeLessThan(0.005);
  });

  it('wykorzystanie to skutek obciążenia przez nośność w tej chwili, 2.4.1(2)', () => {
    expect(p.krok('pozar-zginanie', String.raw`\frac{E_{d,fi}}{R_{d,fi}}`)).toBeCloseTo(p.krok('pozar-zginanie', 'M_{Ed,fi}') / p.krok('pozar-zginanie', 'M_{Rd,fi}'), 9);
  });
});

const glebokosc500 = (T: (odBrzegu: number) => number): number => {
  let [od, dokad] = [0, B / 2];

  if (T(0) <= 500) return 0;

  for (let i = 0; i < 40; i++) {
    const srodek = (od + dokad) / 2;

    if (T(srodek) > 500) od = srodek;
    else dokad = srodek;
  }

  return od;
};

describe.each([30, 60, 90] as const)('ścinanie po %i minutach pożaru, załącznik D', (minuta) => {
  const p = policz(minuta);

  const krok = (symbol: string): number => p.krok('pozar-scinanie', symbol);

  it('beton gorętszy niż 500°C odpada z boków i od spodu, D.2(2)', () => {
    const [zBoku, odSpodu] = [glebokosc500((a) => p.T(B / 2 - a, H / 2)), glebokosc500((a) => p.T(0, a))];

    expect(Math.abs(krok('b_{fi}') - (B - 2 * zBoku))).toBeLessThan(3);
    expect(Math.abs(krok('h_{fi}') - (H - odSpodu))).toBeLessThan(3);
  });

  it('strzemię słabnie według temperatury w punkcie P, D.2 i 4.2.4.3, a kratownica ma kąt sprzed pożaru, D.1', () => {
    const Asw = 2 * ((Math.PI * STRZEMIE ** 2) / 4) * kStrzemion(krok(String.raw`\theta_P`));

    expect(krok('A_{sw,fi}') / Asw).toBeCloseTo(1, 4);
    expect(krok('V_{Rd,s}')).toBeCloseTo((Asw / ROZSTAW) * krok('z') * FYK * krok(String.raw`\cot\theta`) / 1e3, 1);
    expect(krok('V_{Rd,s}')).toBeGreaterThan(0);
  });

  it('sam beton trzyma ścinanie przez wytrzymałość na rozciąganie, która znika w 600°C, D.2(3)', () => {
    const d = krok('h_{fi}') - Y_PRETA + (H - krok('h_{fi}'));

    const [k, ro] = [Math.min(2, 1 + Math.sqrt(200 / d)), Math.min(0.02, (4 * AS) / (krok('b_{fi}') * d))];

    const naZimno = Math.max(0.18 * k * (100 * ro * FCK) ** (1 / 3), 0.035 * k ** 1.5 * Math.sqrt(FCK)) * krok('b_{fi}') * d / 1e3;

    expect(krok('V_{Rd,c,fi}') / (kRozciagania(krok(String.raw`\theta_P`)) * naZimno)).toBeCloseTo(1, 9);
  });
});

describe('odległość osi prętów w tablicach', () => {
  it('średnia waży pręty polem, a każdy liczy się od najbliższej gorącej ściany, 5.2(15)', () => {
    const p = policz(60, ({ zbrojenie }) => { zbrojenie.prety = [{ id: 'd1', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L }, { id: 'd2', polozenie: 'dol', warstwa: 2, liczba: 2, srednica: 12, odX: 0, doX: L }]; });

    const prety = p.model.sekcje[0]?.prety ?? [];

    const suma = (f: (q: (typeof prety)[number]) => number): number => prety.reduce((s, q) => s + f(q), 0);

    expect(prety).toHaveLength(6);
    expect(p.krok('pozar-tablica', 'a_m')).toBeCloseTo(suma((q) => q.As * Math.min(q.y, B / 2 - Math.abs(q.z))) / suma((q) => q.As), 6);
  });

  it('w płycie i w słupie sięga od powierzchni betonu do osi pręta, 5.2(13)', () => {
    const [plyta, slup]: [Krok[], Krok[]] = [[], []];

    ogienPlyty({ grubosc: 150, otulina: 25, srednica: 12, wymagana: 60, jakSwobodna: null }, plyta);
    ogienSlupa({ ...SLUP, otulina: 35, strzemie: 8, srednica: 20 }, slup);

    expect(plyta.find((k) => k.symbol === 'a')?.wynik).toBe(25 + 12 / 2);
    expect(slup.find((k) => k.symbol === 'a')?.wynik).toBe(35 + 8 + 20 / 2);
  });

  it.each([[60, 3.5, 4, 0.7 * 4], [60, 2, 4, 2], [30, 2.9, 4, 2.9]] as const)('słup stężony w R %i, l₀ = %f m i l = %f m, ma w pożarze długość %f m, 5.3.2(2)', (wymagana, l0, l, wPozarze) => {
    const kroki: Krok[] = [];

    ogienSlupa({ ...SLUP, wymagana, l0, l }, kroki);

    expect(kroki.find((k) => k.symbol === 'l_{0,fi}')?.wynik).toBeCloseTo(wPozarze, 9);
  });
});

it.each([20, 100, 400, 800, 1200])('przewodność betonu w %i°C to dolna granica z normy, 3.3.3(1)', (T) => {
  expect(przewodnosc(T)).toBeCloseTo(1.36 - 0.136 * (T / 100) + 0.0057 * (T / 100) ** 2, 12);
});
