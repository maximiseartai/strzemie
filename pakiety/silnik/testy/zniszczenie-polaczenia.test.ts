/**
 * Ruch po pęknięciu belki z przegubem, łyżwą, teleskopem albo sprężyną: połączenia trzymają to, co mają trzymać, energia nie bierze się znikąd,
 * części nie wchodzą w siebie, w podłogę ani w podpory, a na końcu wszystko leży. Przyspieszenia i siły porównujemy ze wzorami.
 */
import { describe, expect, it } from 'vitest';
import {
  ksztaltyCzesci, nowyProjekt, probaModelu, punktCzesci, RODZAJE_PRZEGUBOW, ruchZniszczenia, zbudujModel,
  type IdRodzajuPrzegubu, type Model, type OpcjeRuchu, type Podpora, type Proba, type Projekt, type PrzebiegZniszczenia,
} from '../src/index.ts';
import { losowyUklad } from './losowe-podpory.ts';
import { liniowe, podpora, sila } from './pomoc.ts';
import { limitCzasu, mierz } from './szybkosc.ts';

const G = 9.81;
type Zniszczona = { model: Model; proba: Proba; p: PrzebiegZniszczenia };

function zniszcz(projekt: Projekt, opcje: OpcjeRuchu = {}): Zniszczona {
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return { model, proba: w.proba, p: ruchZniszczenia(model, w.proba, opcje) };
}

const przegub = (x: number, rodzaj: IdRodzajuPrzegubu = 'przegub') => ({ id: `${rodzaj}-${x}`, x, zwalnia: { ...RODZAJE_PRZEGUBOW[rodzaj].zwalnia } });

function belka(L: number, podpory: Podpora[], przeguby: ReturnType<typeof przegub>[], zmien: (p: Projekt) => void = () => {}): Projekt {
  const p = nowyProjekt();
  p.belka = { dlugosc: L, podpory, ...(przeguby.length > 0 && { przeguby }) };
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 16, odX: 0, doX: L }));
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }];
  p.obciazenia = [liniowe('g', 'G', 10, 0, L), liniowe('q', 'A', 12, 0, L)];
  zmien(p);
  return p;
}
const nieprzesuwna = (x: number, z?: Partial<Podpora>) => podpora('A', x, 'przegubowaNieprzesuwna', z);
const przesuwna = (id: string, x: number, z?: Partial<Podpora>) => podpora(id, x, 'przegubowaPrzesuwna', z);
const gerbera = (rodzaj: IdRodzajuPrzegubu = 'przegub', zmien?: (p: Projekt) => void) =>
  belka(18, [nieprzesuwna(0), przesuwna('B', 6), przesuwna('C', 12), przesuwna('D', 18)], [przegub(7.2, rodzaj), przegub(10.8)], zmien);

const BELKI: Record<string, () => Projekt> = {
  'Gerbera, pęka skrajne przęsło': () => gerbera(),
  'Gerbera, pęka część zawieszona na przegubach': () => gerbera('przegub', (p) => { p.obciazenia = [sila('P', 'G', 9, 100)]; }),
  'Gerbera z przegubem przesuwnym': () => gerbera('przegubPrzesuwny', (p) => { p.obciazenia = [sila('P', 'G', 9, 100)]; }),
  'Gerbera, ścina się przy przegubie': () => gerbera('przegub', (p) => { p.zbrojenie.strzemiona = []; p.obciazenia = [sila('P', 'G', 7.9, 100)]; p.zbrojenie.prety.forEach((g) => { g.srednica = 25; }); }),
  'wspornik z doczepioną belką': () => belka(7, [podpora('A', 0, 'utwierdzenie', { zakotwienie: 800 }), przesuwna('B', 7)], [przegub(2)]),
  'przegub nad podporą': () => belka(10, [nieprzesuwna(0), przesuwna('B', 5), przesuwna('C', 10)], [przegub(5)]),
  'łyżwa na końcu, połowa belki': () => belka(3, [przesuwna('A', 0), podpora('B', 3, 'utwierdzeniePrzesuwneWPoprzek')], []),
  'łyżwa w belce': () => belka(8, [podpora('A', 0, 'utwierdzenie', { zakotwienie: 800 }), podpora('B', 8, 'utwierdzeniePrzesuwneWzdluz', { zakotwienie: 800 })], [przegub(3, 'lyzwa')]),
  'teleskop w belce': () => belka(6, [nieprzesuwna(0), przesuwna('B', 6)], [przegub(2, 'teleskop')]),
  'sprężyna pod jednym końcem': () => belka(6, [nieprzesuwna(0), podpora('B', 6, 'sprezysta')], []),
  'belka na trzech sprężynach': () => belka(10, [nieprzesuwna(0, podpora('A', 0, 'sprezysta')), podpora('B', 5, 'sprezysta'), podpora('C', 10, 'sprezysta')], []),
};
const WSZYSTKIE = Object.entries(BELKI);

const energia = ({ energia: { ruchu, polozenia, sprezysta } }: PrzebiegZniszczenia) => Array.from(ruchu, (e, k) => e + polozenia[k]! + sprezysta[k]!);
const przyrost = (E: number[]) => E.reduce(([min, naj], e) => [Math.min(min, e), Math.max(naj, e - Math.min(min, e))] as [number, number], [Infinity, 0] as [number, number])[1];

/** Gdzie na obrazie jest punkt części: sztywny ruch i to, co z wygięcia jeszcze zostało. Przeliczone tu tak samo jak w shaderze sceny. */
function naObrazie({ model, proba, p }: Zniszczona) {
  const ksztalty = ksztaltyCzesci(model, p, proba.kroki.at(-1)!.pola);
  const { x: X } = model;
  return (i: number, k: number, x: number, y: number) => {
    const c = p.czesci[i]!;
    const { wygiecie } = ksztalty[i]!;
    const a = x === c.odX ? X.lastIndexOf(x) : X.indexOf(x);
    if (a < 0) throw new Error(`nie ma stacji ${x}`);
    return punktCzesci(c, p.dt, k * p.dt, x, y - (wygiecie[a]! / 1000) * c.wygiecie[k]!);
  };
}

/** Rozejście się części w połączeniu w kierunkach, w których je trzyma, m, względem początku ruchu. */
function rozejscie(z: Zniszczona): number {
  const punkt = naObrazie(z);
  const h = z.model.geometria.h / 1000;
  let naj = 0;
  for (const g of z.p.polaczenia) {
    const { wzdluz, pion, obrot } = z.model.projekt.belka.przeguby!.find((q) => q.id === g.id)!.zwalnia;
    const miara = (k: number) => {
      const [a, b] = [punkt(g.lewa, k, g.x, h / 2), punkt(g.prawa, k, g.x, h / 2)];
      const [c, s, dx, dy] = [Math.cos(a.obrot), Math.sin(a.obrot), b.x - a.x, b.y - a.y];
      return [wzdluz ? 0 : dx * c + dy * s, pion ? 0 : -dx * s + dy * c, obrot ? 0 : (b.obrot - a.obrot) * h];
    };
    const start = miara(0);
    for (let k = 0; k < z.p.klatki; k++) for (const [n, v] of miara(k).entries()) naj = Math.max(naj, Math.abs(v - start[n]!));
  }
  return naj;
}

describe.each(WSZYSTKIE)('%s', (_, projekt) => {
  const z = zniszcz(projekt());
  const { p, model } = z;
  const h = model.geometria.h / 1000;

  it('energia nie bierze się znikąd: suma ruchu, położenia i sprężystej tylko maleje', () => {
    const E = energia(p);
    expect(E[0]! - E.at(-1)!).toBeGreaterThan(0);
    expect(przyrost(E)).toBeLessThan(2e-3 * (E[0]! - E.at(-1)!));
  });

  it('połączenie trzyma części razem', () => expect(rozejscie(z)).toBeLessThan(1.5e-3));

  it('części nie wchodzą w podłogę, a krawędzie w szczelinie nie zachodzą na siebie', () => {
    const E = 0.02 * h;
    for (let k = 0; k < p.klatki; k += 3) {
      for (const c of p.czesci) for (const [x, y] of [[c.odBetonu, 0], [c.doBetonu, 0], [c.odBetonu, h], [c.doBetonu, h]] as const) expect(punktCzesci(c, p.dt, k * p.dt, x, y).y).toBeGreaterThan(-p.podloga - E);
      for (const g of p.polaczenia) {
        for (const y of [0, h]) {
          const [a, b] = [punktCzesci(p.czesci[g.lewa]!, p.dt, k * p.dt, g.od, y), punktCzesci(p.czesci[g.prawa]!, p.dt, k * p.dt, g.do, y)];
          // Czoło części jest jeszcze trochę pochylone przez jej wygięcie, stąd kilka milimetrów luzu.
          expect((b.x - a.x) * Math.cos(a.obrot) + (b.y - a.y) * Math.sin(a.obrot)).toBeGreaterThan(-0.01 * h);
        }
      }
    }
  });

  it('część, która leży na podporze, nie zapada się w nią', () => {
    for (const q of model.projekt.belka.podpory.filter((v) => v.wiezy.pion !== 'wolny' && v.wiezy.obrot === 'wolny')) {
      const opadla = p.podpory.find((v) => v.id === q.id)?.opadla;
      p.czesci.forEach((c) => {
        if (q.x <= c.odX + 0.2 || q.x >= c.doX - 0.2) return;
        for (let k = 0; k < p.klatki; k += 3) {
          // Miejsce spodu nad osią podpory, w układzie części.
          const kat = c.ruch[4 * k + 2]!;
          const [X, Y] = [c.srodek.x + c.ruch[4 * k]!, c.srodek.y + c.ruch[4 * k + 1]!];
          const spod = Y - c.srodek.y / Math.cos(kat) + Math.tan(kat) * (q.x - X);
          expect(spod + (opadla?.[k] ?? 0)).toBeGreaterThan(-0.03 * h);
        }
      });
    }
  });

  it('na końcu wszystko leży nieruchomo', () => {
    expect(p.zawalona).toBe(true);
    expect((p.klatki - 1) * p.dt).toBeLessThan(3.9);
    const [a, b] = [p.klatki - 1 - Math.round(0.1 / p.dt), p.klatki - 1];
    for (const c of p.czesci) for (const n of [0, 1, 2]) expect(Math.abs(c.ruch[4 * b + n]! - c.ruch[4 * a + n]!)).toBeLessThan(2e-3 * h);
    expect(p.energia.ruchu.at(-1)!).toBeLessThan(5e-3 * Math.max(...p.energia.ruchu));
  });

  it('dwa razy krótszy krok zmienia końcowe położenia o mniej niż 3% drogi', () => {
    const dokladniej = zniszcz(projekt(), { krok: p.krok / 2, mnoznik: p.mnoznik }).p;
    p.czesci.forEach((c, i) => {
      const d = dokladniej.czesci[i]!;
      expect(Math.abs(c.ruch.at(-3)! - d.ruch.at(-3)!) / Math.max(p.podloga, h)).toBeLessThan(0.03);
      expect(Math.abs(c.ruch.at(-2)! - d.ruch.at(-2)!)).toBeLessThan(0.02);
    });
  });

  it('ten sam projekt daje przebieg identyczny co do bitu, a pierwsza klatka to belka ugięta tak jak w próbie', () => {
    expect(zniszcz(projekt()).p).toEqual(p);
    const punkt = naObrazie(z);
    const w = z.proba.kroki.at(-1)!.pola.ugiecie;
    for (const g of p.polaczenia) {
      const [a, b] = [punkt(g.lewa, 0, g.x, h / 2), punkt(g.prawa, 0, g.x, h / 2)];
      expect(Math.abs(h / 2 - a.y - w[model.x.indexOf(g.x)]! / 1000)).toBeLessThan(5e-3 * h);
      expect(Math.abs(h / 2 - b.y - w[model.x.lastIndexOf(g.x)]! / 1000)).toBeLessThan(5e-3 * h);
      // Na obrazie obie części schodzą się w połączeniu w jednym punkcie, a w łyżwie na jednej pionowej.
      expect(Math.abs(a.x - b.x)).toBeLessThan(1e-3);
      if (!model.projekt.belka.przeguby!.find((q) => q.id === g.id)!.zwalnia.pion) expect(Math.abs(a.y - b.y)).toBeLessThan(3e-3 * h);
    }
  });
});

describe('ruch zgodny ze wzorami', () => {
  it('część zawieszona na przegubie spada jak wahadło: α = m·g·s/J względem przegubu', () => {
    // Belka na wsporniku bez prętów: po pęknięciu w środku jej lewa połowa trzyma się już tylko przegubu.
    const { p } = zniszcz(belka(6, [podpora('A', 0, 'utwierdzenie', { zakotwienie: 800 }), przesuwna('B', 6)], [przegub(1)], (q) => {
      q.zbrojenie.prety = q.zbrojenie.prety.map((g) => ({ ...g, doX: 1 }));
      q.zbrojenie.strzemiona = [{ ...q.zbrojenie.strzemiona[0]!, doX: 1 }];
      q.obciazenia = [liniowe('g', 'G', 5, 1, 6)];
    }), { podloga: 3 });
    expect(p.mechanizm).toBe('pekniecieBezPretow');
    const i = p.czesci.findIndex((c) => c.odX === 1);
    const { masa: m, masaObciazenia: M, doX } = p.czesci[i]!;
    // Beton i obciążenie rozłożone równo na długości l od przegubu.
    const l = doX - 1;
    const alfa = ((m + M) * G * (l / 2)) / (((m + M) * l * l) / 3 + ((m * 0.5 ** 2) / 12 + M * 0.25 ** 2));
    const kat = (t: number) => p.czesci[i]!.ruch[4 * Math.round(t / p.dt) + 2]!;
    // Zanim krawędzie w przegubie się zetkną.
    const zRuchu = -(kat(0.15) - 2 * kat(0.1) + kat(0.05)) / 0.05 ** 2;
    // Druga połowa ociera się o nią w pęknięciu, więc naprawdę jest trochę mniej.
    expect(zRuchu / alfa).toBeGreaterThan(0.8);
    expect(zRuchu / alfa).toBeLessThan(1.01);
  });

  it('łyżwa puszcza pion: oderwana część opada swobodnie i ani trochę się nie obraca', () => {
    // Prawa część trzyma się tylko łyżwy i własnego utwierdzenia. Bez prętów pęka przy nim i nic jej już nie niesie.
    const { p } = zniszcz(belka(5, [podpora('A', 0, 'utwierdzenie', { zakotwienie: 800 }), podpora('B', 5, 'utwierdzenie', { zakotwienie: 800 })], [przegub(3, 'lyzwa')], (q) => {
      q.zbrojenie.prety = q.zbrojenie.prety.map((g) => ({ ...g, doX: 3, liczba: 8, srednica: 25 }));
      q.obciazenia = [liniowe('g', 'G', 5, 3, 5)];
    }), { podloga: 3 });
    const c = p.czesci.findLast((q) => q.odX === 3)!;
    const [a, b] = [0.3, 0.5].map((t) => Math.round(t / p.dt)) as [number, number];
    const y = (k: number) => c.ruch[4 * k + 1]!;
    const v = (y(a + 1) - y(a - 1)) / (2 * p.dt);
    const t = (b - a) * p.dt;
    expect(y(b) - y(a)).toBeCloseTo(v * t - (G * t * t) / 2, 2);
    for (let k = 0; k < p.klatki; k++) expect(Math.abs(c.ruch[4 * k + 2]! - c.ruch[2]!)).toBeLessThan(1e-3);
  });

  it('połowa belki z łyżwą opada tak samo jak połowa całej belki', () => {
    const prety = (p: Projekt) => { p.zbrojenie.prety = p.zbrojenie.prety.map((g) => ({ ...g, srednica: 20 })); };
    const pol = zniszcz(belka(3, [przesuwna('A', 0), podpora('B', 3, 'utwierdzeniePrzesuwneWPoprzek')], [], prety), { podloga: 0.6 }).p;
    const cala = zniszcz(belka(6, [nieprzesuwna(0), przesuwna('B', 6)], [], prety), { podloga: 0.6 }).p;
    expect(pol.x).toBe(3);
    expect(cala.x).toBe(3);
    const spod = (p: PrzebiegZniszczenia, t: number) => punktCzesci(p.czesci[0]!, p.dt, t, 3, 0).y;
    for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) expect(Math.abs(spod(pol, t) - spod(cala, t))).toBeLessThan(0.05 * 0.6);
    const uderzenie = (p: PrzebiegZniszczenia) => p.chwile.find((c) => c.rodzaj === 'uderzenie')!.t;
    expect(Math.abs(uderzenie(pol) / uderzenie(cala) - 1)).toBeLessThan(0.1);
    // Wózek łyżwy jedzie razem z końcem belki.
    const { opadla } = pol.podpory.find((q) => q.id === 'B')!;
    expect(opadla.at(-1)!).toBeGreaterThan(0.4);
  });

  it('sprężyna przed pęknięciem ma ugięcie R/k, potem oddaje, a na końcu niesie tyle, ile wynika z równowagi leżącej części', () => {
    const { p, proba, model } = zniszcz(BELKI['sprężyna pod jednym końcem']!());
    const k = 20_000_000;
    const { opadla } = p.podpory[0]!;
    const R = -proba.kroki.at(-1)!.pola.sily.V.at(-1)! * 1000;
    expect(opadla[0]!).toBeCloseTo(R / k, 6);
    expect(opadla[0]! * 1000).toBeCloseTo(proba.kroki.at(-1)!.pola.ugiecie.at(-1)!, 3);
    // Połowa belki spada, więc na podporę naciska wtedy wyraźnie mniej.
    expect(Math.min(...opadla)).toBeLessThan(0.75 * opadla[0]!);
    const c = p.czesci.at(-1)!;
    const naKoncu = (x: number, y: number) => punktCzesci(c, p.dt, 99, x, y).x;
    const [podloga, srodek] = [naKoncu(c.odX, 0), naKoncu(c.srodek.x, c.srodek.y)];
    const reakcja = ((c.masa + c.masaObciazenia) * G * (srodek - podloga)) / (6 - podloga);
    // Obie połowy opierają się jeszcze o siebie w pęknięciu, więc zgodność jest tylko przybliżona.
    expect(opadla.at(-1)! * k / reakcja).toBeGreaterThan(0.75);
    expect(opadla.at(-1)! * k / reakcja).toBeLessThan(1.25);
    expect(model.projekt.belka.podpory[1]!.wiezy.pion).toEqual({ sztywnosc: k / 1000 });
  });
});

it('losowe układy: liczby są skończone, połączenia trzymają, a energia nie rośnie', () => {
  let zbadane = 0;
  for (let ziarno = 1; ziarno <= 90; ziarno++) {
    const model = zbudujModel(losowyUklad(ziarno));
    const w = probaModelu(model, { materialy: 'srednie' });
    if (!w.ok) continue;
    zbadane++;
    const z = { model, proba: w.proba, p: ruchZniszczenia(model, w.proba) };
    for (const c of z.p.czesci) expect(c.ruch.every(Number.isFinite), `ziarno ${ziarno}`).toBe(true);
    const ciezar = z.p.czesci.reduce((s, c) => s + c.masa + c.masaObciazenia, 0) * G;
    const E = energia(z.p);
    // Belka, która tylko popękała, prawie się nie rusza, więc luzem jest wtedy energia podniesienia jej o pół milimetra.
    expect(przyrost(E), `ziarno ${ziarno}`).toBeLessThan(0.04 * (E[0]! - Math.min(...E)) + 5e-4 * ciezar);
    expect(rozejscie(z), `ziarno ${ziarno}`).toBeLessThan(5e-3);
  }
  expect(zbadane).toBeGreaterThan(20);
}, 150_000);

mierz('liczy ruch belki z połączeniami w mniej niż 50 ms', { retry: 2 }, () => {
  const limit = limitCzasu(50);
  for (const [nazwa, projekt] of WSZYSTKIE) {
    const { model, proba } = zniszcz(projekt());
    const proby = Array.from({ length: 5 }, () => {
      const start = performance.now();
      ruchZniszczenia(model, proba);
      return performance.now() - start;
    });
    expect(Math.min(...proby), nazwa).toBeLessThan(limit);
  }
});
