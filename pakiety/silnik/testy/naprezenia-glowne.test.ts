import { describe, expect, it } from 'vitest';
import {
  analizuj, geometriaPrzekroju, naprezeniaGlowne, nowyProjekt, poleNiezarysowane, poleWMiejscu, przekrojW, skrecanieSprezyste,
  type Geometria, type PrawoMaterialu, type Przekroj, type Punkt, type SilyPunktu,
} from '../src/index.ts';
import { losowe, przekrojTestowy } from './przekroj-testowy.ts';

const LINIOWE: PrawoMaterialu = { rodzaj: 'liniowe', alfaE: 1 };
/** Jednorodny pręt bez zbrojenia, jak w zadaniach z wytrzymałości materiałów. */
function pole(przekroj: Przekroj, sily: Partial<SilyPunktu>) {
  const { model, sekcja } = przekrojTestowy(przekroj);
  const zN = sily.N === undefined ? model : { ...model, przestrzen: { bok: false, N: true, trzymana: true } };
  return poleNiezarysowane(zN, sekcja, { M: 0, V: 0, T: 0, ...sily }, LINIOWE);
}
/** Naprężenia główne w punkcie. Kąt ma znak pionowej składowej τ, jak w źródłach. */
function wPunkcie(p: ReturnType<typeof pole>, punkt: Punkt) {
  const { sigma, tau } = p(punkt);
  return { sigma, tau: tau.y, ...naprezeniaGlowne(sigma, tau.y) };
}
const stopnie = (st: number, min: number) => Math.sign(st) * (Math.abs(st) + min / 60);

describe('zadania ze źródeł', () => {
  // A. Bodnar, Wytrzymałość materiałów, Politechnika Krakowska, rozdz. 11, przykład 11.6.3. Teownik odwrócony, a = 1,8 cm, przekrój nad podporą.
  it('teownik nad podporą, punkt na styku środnika i półki', () => {
    const a = 18;
    const p = pole({ ksztalt: 'teowy', bw: 2 * a, h: 12 * a, bf: 5 * a, hf: a, polka: 'dol' }, { M: -40, V: 60 });
    expect(p({ y: 12 * a, z: 0 }).sigma).toBeCloseTo(122.91, 0);
    expect(p({ y: 0, z: 0 }).sigma).toBeCloseTo(-100.187, 0);
    const K = wPunkcie(p, { y: a, z: 0 });
    // Autor zaokrągla środek ciężkości do milimetra, stąd 0,1 MPa.
    expect(Math.abs(K.sigma + 81.596)).toBeLessThan(0.1);
    expect(Math.abs(K.tau + 6.135)).toBeLessThan(0.01);
    expect(Math.abs(K.s1 - 0.459)).toBeLessThan(0.005);
    expect(Math.abs(K.s2 + 82.055)).toBeLessThan(0.1);
    expect(Math.abs(K.kat - stopnie(-85, 43))).toBeLessThan(0.05);
  });

  // Ten sam rozdział, przykład 11.6.6. Prostokąt 6 × 12 cm, pięć punktów co ćwierć wysokości, od góry.
  it('prostokąt w pięciu punktach, zginanie ze ścinaniem', () => {
    const p = pole({ ksztalt: 'prostokat', b: 60, h: 120 }, { M: 30, V: 20 });
    const zrodlo = [
      { y: 120, sigma: -208.33, tau: 0, s1: 0, s2: -208.33 }, { y: 90, sigma: -104.17, tau: -3.12, s1: 0.09, s2: -104.26 },
      { y: 60, sigma: 0, tau: -4.16, s1: 4.16, s2: -4.16 }, { y: 30, sigma: 104.17, tau: -3.12, s1: 104.26, s2: -0.09 },
      { y: 0, sigma: 208.33, tau: 0, s1: 208.33, s2: 0 },
    ];
    for (const { y, ...oczekiwane } of zrodlo) {
      const w = wPunkcie(p, { y, z: 0 });
      for (const [k, v] of Object.entries(oczekiwane)) expect(Math.abs(w[k as keyof typeof w] - v), `y = ${y}, ${k}`).toBeLessThan(0.0101);
    }
    // Kąty w punktach 2 i 4 źródło podaje z błędem rachunkowym: 3,12/104,26 to 0,030, a nie 0,0053. Porównujemy pozostałe.
    expect(Math.abs(wPunkcie(p, { y: 120, z: 0 }).kat)).toBeCloseTo(90, 6);
    expect(wPunkcie(p, { y: 60, z: 0 }).kat).toBeCloseTo(-45, 6);
    expect(wPunkcie(p, { y: 0, z: 0 }).kat).toBeCloseTo(0, 6);
  });

  it('ten sam prostokąt nad podporą: samo ścinanie, wszędzie 45°', () => {
    const p = pole({ ksztalt: 'prostokat', b: 60, h: 120 }, { V: 40 });
    for (const [y, tau] of [[90, 6.25], [60, 8.33], [30, 6.25]] as const) {
      const w = wPunkcie(p, { y, z: 0 });
      expect([w.s1, w.s2, w.kat]).toEqual([expect.closeTo(tau, 2), expect.closeTo(-tau, 2), expect.closeTo(-45, 9)]);
    }
  });

  // I. Assakkaf, ENES 220, University of Maryland, wykład 25, przykład 4. Prostokąt 3 × 8 cali, punkt 2 cale od osi.
  it('prostokąt zginany, ścinany i rozciągany', () => {
    const [cal, kip] = [25.4, 4.4482216];
    const ksi = (kip * 1e3) / cal ** 2;
    const p = pole({ ksztalt: 'prostokat', b: 3 * cal, h: 8 * cal }, { N: 48 * kip, V: 64 * kip, M: (1920 * kip * cal) / 1e3 });
    const A = wPunkcie(p, { y: 2 * cal, z: 0 });
    expect([A.sigma, -A.tau, A.s1, A.s2].map((v) => v / ksi)).toEqual([32, 3, 32.279, -0.279].map((v) => expect.closeTo(v, 2)));
    expect(Math.abs(A.kat)).toBeCloseTo(5.31, 2);
  });

  // Bodnar, rozdz. 15.6: max τ = M/(α·h·b²) w połowie dłuższego boku, J = β·h·b³.
  it.each([
    [1, 0.208, 0.141], [1.5, 0.231, 0.196], [1.75, 0.239, 0.214], [2, 0.246, 0.229], [2.5, 0.258, 0.249],
    [3, 0.267, 0.263], [4, 0.282, 0.281], [6, 0.299, 0.299], [8, 0.307, 0.307], [10, 0.313, 0.313],
  ])('skręcany prostokąt h/b = %s', (stosunek, alfa, beta) => {
    const [b, h] = [200, 200 * stosunek];
    const s = skrecanieSprezyste(geometriaPrzekroju({ ksztalt: 'prostokat', b, h }));
    expect(Math.abs(1 / (Math.abs(s.tau({ y: h / 2, z: b / 2 }).y) * h * b * b) - alfa)).toBeLessThan(0.001);
    expect(Math.abs(s.J / (h * b ** 3) - beta)).toBeLessThan(0.001);
  });

  // Tamże, wzór Bredta (15.24): τ = M/(2·A₀·δ).
  it('cienkościenna skrzynka zgadza się ze wzorem Bredta', () => {
    const [b, h, t] = [1200, 1000, 25];
    const s = skrecanieSprezyste(geometriaPrzekroju({ ksztalt: 'skrzynkowy', b, h, tw: t, tg: t, td: t, wspornik: 0 }));
    const bredt = 1 / (2 * (b - t) * (h - t) * t);
    expect(Math.abs(s.tau({ y: h / 2, z: b / 2 - t / 2 }).y) / bredt).toBeCloseTo(1, 2);
    expect(Math.abs(s.tau({ y: h - t / 2, z: 0 }).z) / bredt).toBeCloseTo(1, 2);
  });
});

const r = losowe(20261231);
const PRZEKROJE: Przekroj[] = Array.from({ length: 70 }, (_, i): Przekroj => {
  const [bw, h] = [r.calkowita(120, 500), r.calkowita(300, 1200)];
  const hf = r.calkowita(60, h * 0.35);
  const bf = bw + r.calkowita(50, 1200);
  switch (i % 7) {
    case 0: return { ksztalt: 'prostokat', b: bw, h };
    case 1: return { ksztalt: 'teowy', bw, h, bf, hf, polka: 'gora' };
    case 2: return { ksztalt: 'teowy', bw, h, bf, hf, polka: 'dol' };
    case 3: return { ksztalt: 'dwuteowy', h, bw, bg: bf, hg: hf * 0.6, bd: bw + r.calkowita(10, 400), hd: hf * 0.7, skosG: r.wybierz([0, 0.1 * h]), skosD: r.wybierz([0, 0.1 * h]) };
    case 4: return { ksztalt: 'skrzynkowy', b: bf + 200, h, tw: r.calkowita(60, 120), tg: h * 0.15, td: h * 0.12, wspornik: r.wybierz([0, 300]) };
    case 5: return { ksztalt: 'katowy', bw, h, bf, hf, polka: r.wybierz(['gora', 'dol'] as const), strona: r.wybierz(['lewa', 'prawa'] as const), usztywniony: true };
    default: return { ksztalt: 'trapezowy', bg: bw, bd: r.calkowita(120, 500), h };
  }
});
function wBetonie(g: Geometria): Punkt {
  const k = r.wybierz(g.kawalki);
  const t = r.miedzy(0.02, 0.98);
  const [od, dokad] = [k.dol.od + (k.gora.od - k.dol.od) * t, k.dol.do + (k.gora.do - k.dol.do) * t];
  return { y: k.y0 + (k.y1 - k.y0) * t, z: r.miedzy(od + 1, dokad - 1) };
}
const losoweSily = (): SilyPunktu => ({ M: r.miedzy(-400, 400), V: r.miedzy(-300, 300), T: r.miedzy(-60, 60) });

describe('własności', () => {
  it('niezmienniki tensora i kierunek: obrót o kąt główny zostawia same σ₁ i σ₂', () => {
    for (let i = 0; i < 2000; i++) {
      const [sigma, tau] = [r.miedzy(-30, 30), r.miedzy(-8, 8) * r.wybierz([1, 1e-3, 1e-6])];
      const { s1, s2, kat } = naprezeniaGlowne(sigma, tau);
      expect(s1).toBeGreaterThanOrEqual(0);
      expect(s2).toBeLessThanOrEqual(0);
      expect(s1 + s2).toBeCloseTo(sigma, 9);
      expect(s1 * s2 / -(tau * tau)).toBeCloseTo(1, 9);
      const [c, s] = [Math.cos((kat * Math.PI) / 180), Math.sin((kat * Math.PI) / 180)];
      expect(sigma * c * c + 2 * tau * c * s).toBeCloseTo(s1, 8);
      expect(-sigma * c * s + tau * (c * c - s * s)).toBeCloseTo(0, 8);
    }
    expect(naprezeniaGlowne(0, 0)).toEqual({ s1: 0, s2: 0, kat: 0 });
    expect(naprezeniaGlowne(-5, -0).kat).toBe(90);
  });

  it('na osi obojętnej jest czyste ścinanie: 45° i σ₁ = -σ₂ = τ', () => {
    for (const przekroj of PRZEKROJE) {
      const g = geometriaPrzekroju(przekroj);
      const p = pole(przekroj, { ...losoweSily(), T: 0 });
      const [dol, gora] = [p({ y: 0, z: 0 }).sigma, p({ y: g.h, z: 0 }).sigma];
      const { sigma, tau } = p({ y: (g.h * dol) / (dol - gora), z: g.srodniki[0]!.z });
      const w = naprezeniaGlowne(sigma, tau.y);
      expect(Math.abs(w.kat)).toBeCloseTo(45, 6);
      expect(w.s1).toBeCloseTo(Math.abs(tau.y), 6);
    }
  });

  it('na brzegu, na który nic nie działa, τ nie ma składowej prostopadłej do niego', () => {
    for (const przekroj of PRZEKROJE) {
      const g = geometriaPrzekroju(przekroj);
      const p = pole(przekroj, losoweSily());
      const najwieksze = Math.max(...Array.from({ length: 40 }, () => p(wBetonie(g)).tau).map((t) => Math.hypot(t.y, t.z)));
      for (const obrys of [g.obrys, ...(g.otwor ? [g.otwor] : [])]) obrys.forEach((a, i) => {
        const b = obrys[(i + 1) % obrys.length]!;
        const dl = Math.hypot(b.y - a.y, b.z - a.z);
        for (const t of [0.13, 0.37, 0.5, 0.81]) {
          // Krawędź pod półką jest też końcem środnika, więc punkt odsuwamy odrobinę w beton.
          const [ny, nz] = [(b.z - a.z) / dl, -(b.y - a.y) / dl];
          const naKrawedzi = { y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
          const { tau } = p(naKrawedzi);
          expect(Math.abs(tau.y * ny + tau.z * nz) / najwieksze, `${JSON.stringify(przekroj)} bok ${i} t ${t}`).toBeLessThan(1e-6);
        }
      });
    }
  });

  it('naprężenia składają się z powrotem w siły', () => {
    for (const przekroj of PRZEKROJE.slice(0, 14)) {
      const sily = losoweSily();
      const g = geometriaPrzekroju(przekroj);
      const p = pole(przekroj, sily);
      let [N, M, V, T] = [0, 0, 0, 0];
      const n = 40;
      for (const k of g.kawalki) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const t = (i + 0.5) / n;
        const [od, dokad] = [k.dol.od + (k.gora.od - k.dol.od) * t, k.dol.do + (k.gora.do - k.dol.do) * t];
        const punkt = { y: k.y0 + (k.y1 - k.y0) * t, z: od + ((dokad - od) * (j + 0.5)) / n };
        const dA = ((k.y1 - k.y0) * (dokad - od)) / (n * n);
        const { sigma, tau } = p(punkt);
        N += sigma * dA;
        M -= sigma * dA * (punkt.y - g.yc);
        V -= tau.y * dA;
        // Dodatni moment opuszcza stronę dodatnich z. Siła poprzeczna w osi środnika sama nie skręca, ale w kątowniku jej τ tworzy parę.
        T += (punkt.y * tau.z - punkt.z * tau.y) * dA;
      }
      expect(Math.abs(N) / g.A).toBeLessThan(0.02);
      expect(M / 1e6 / sily.M).toBeCloseTo(1, 2);
      if (g.polki.length === 0) expect(V / 1e3 / sily.V).toBeCloseTo(1, 2);
      if (przekroj.ksztalt !== 'katowy') expect(Math.abs(T / 1e6 / sily.T - 1)).toBeLessThan(0.015);
    }
  });
});

describe('w belce', () => {
  it('przed zarysowaniem to te same σ i τ, które pokazuje przekrój', () => {
    const projekt = nowyProjekt();
    projekt.obciazenia = projekt.obciazenia.slice(0, 1);
    const wynik = analizuj(projekt);
    if (!wynik.ok) throw new Error('belka się nie policzyła');
    for (const x of [0.3, 0.6]) {
      const przekroj = przekrojW(wynik, 'teraz', x);
      expect(przekroj.zarysowany).toBe(false);
      const p = poleWMiejscu(wynik.model, wynik.analiza, 'teraz', x);
      for (const b of przekroj.beton) expect(p({ y: b.y, z: 0 }).sigma).toBeCloseTo(b.sigma, 9);
      for (const t of przekroj.tau.rozklad) expect(Math.abs(p({ y: t.y, z: 0 }).tau.y)).toBeCloseTo(t.tau, 9);
    }
  });

  it('rysa pochyla się ku środkowi przęsła: przy lewej podporze σ₁ opada w prawo, przy prawej w lewo', () => {
    const wynik = analizuj(nowyProjekt());
    if (!wynik.ok) throw new Error('belka się nie policzyła');
    const L = wynik.model.projekt.belka.dlugosc;
    const kat = (x: number) => {
      const { sigma, tau } = poleWMiejscu(wynik.model, wynik.analiza, 'teraz', x)({ y: 200, z: 0 });
      return naprezeniaGlowne(sigma, tau.y).kat;
    };
    expect(kat(0.05 * L)).toBeLessThan(-10);
    expect(kat(0.95 * L)).toBeGreaterThan(10);
  });
});
