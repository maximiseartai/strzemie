import { describe, expect, it } from 'vitest';
import { nowyProjekt, probaModelu, PRZYKLADY, zbudujModel, type Model, type Proba, type Projekt } from '../src/index.ts';
import {
  brzegPekniecia, ksztaltyCzesci, obrocPrzekroj, polowaZmiazdzenia, polozenieOdlamka, powiekszenieSkrecenia, punktCzesci, ruchZniszczenia, type OpcjeRuchu, type PrzebiegZniszczenia,
} from '../src/zniszczenie/index.ts';
import { losowe } from '../src/zniszczenie/pekniecie.ts';
import { limitCzasu, mierz } from './szybkosc.ts';
import { utwierdzona } from './pomoc.ts';

const G = 9.81;
const sila = (x: number, P: number) => ({ id: `P${x}`, nazwa: 'P', dzialanie: 'A' as const, rodzaj: 'sila' as const, x, P, mimosrod: 0 });
const belka = (zmien: (p: Projekt) => void): Projekt => {
  const p = nowyProjekt();
  zmien(p);
  return p;
};
const przyklad = (id: string) => structuredClone(PRZYKLADY.find((p) => p.id === id)!.projekt);
const strzemiona = (srednica: number, rozstaw: number, doX = 6) => [{ id: 's', odX: 0, doX, srednica, ramiona: 2, rozstaw }];

interface Zniszczona { model: Model; proba: Proba; p: PrzebiegZniszczenia }

function zniszcz(projekt: Projekt, opcje: OpcjeRuchu = {}): Zniszczona {
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return { model, proba: w.proba, p: ruchZniszczenia(model, w.proba, opcje) };
}

/** Po jednej belce na każdy rodzaj zniszczenia z listy a do i. */
const BELKI: Record<string, () => Projekt> = {
  'a. płynąca stal': () => belka((p) => { p.obciazenia = [sila(3, 100)]; p.zbrojenie.strzemiona = strzemiona(10, 100); }),
  'b. za mało prętów': () => belka((p) => {
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 8, odX: 0, doX: 6 }];
    p.obciazenia = [sila(2.7, 40)];
  }),
  'c. za dużo prętów': () => belka((p) => {
    p.przekroj = { ksztalt: 'prostokat', b: 350, h: 500 };
    p.materialy.beton = 'C20/25';
    p.zbrojenie.prety = [1, 2].map((warstwa) => ({ id: `d${warstwa}`, polozenie: 'dol', warstwa, liczba: 5, srednica: 28, odX: 0, doX: 6 }));
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 12, ramiona: 4, rozstaw: 80 }];
    p.obciazenia = [sila(2, 100), sila(4, 100)];
  }),
  'd. ścinanie bez strzemion': () => belka((p) => {
    p.zbrojenie.strzemiona = [];
    p.zbrojenie.prety[0]!.srednica = 25;
    p.obciazenia = [sila(1.6, 100)];
  }),
  'e. ścinanie ze strzemionami': () => belka((p) => {
    p.zbrojenie.prety[0]!.liczba = 5;
    p.zbrojenie.prety[0]!.srednica = 28;
    p.zbrojenie.strzemiona = strzemiona(6, 180);
    p.obciazenia = [sila(1.7, 100)];
  }),
  'f. skręcanie': () => przyklad('B3'),
  'g. wspornik': () => przyklad('B4'),
  'h. belka ciągła': () => belka((p) => {
    p.belka.dlugosc = 10;
    p.belka.podpory = [0, 5, 10].map((x, i) => ({ ...p.belka.podpory[0]!, id: 'ABC'[i]!, x }));
    p.zbrojenie.prety = [
      { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 3, srednica: 16, odX: 0, doX: 10 },
      { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 16, odX: 0, doX: 10 },
    ];
    p.zbrojenie.strzemiona = strzemiona(10, 100, 10);
    p.obciazenia = [sila(2.2, 60)];
  }),
  'i. bez prętów': () => belka((p) => {
    p.belka.dlugosc = 4;
    p.belka.podpory[1]!.x = 4;
    p.zbrojenie.prety = [];
    p.zbrojenie.strzemiona = [];
    p.obciazenia = [sila(1.8, 10)];
  }),
};
const WSZYSTKIE = Object.entries(BELKI);
const przebieg = (litera: string) => zniszcz(WSZYSTKIE.find(([n]) => n.startsWith(litera))![1]());

const klatka = (p: PrzebiegZniszczenia, t: number) => Math.min(Math.round(t / p.dt), p.klatki - 1);
const obrot = (p: PrzebiegZniszczenia, i: number, t: number) => p.czesci[i]!.ruch[4 * klatka(p, t) + 2]!;
const skret = (p: PrzebiegZniszczenia, i: number, t: number) => p.czesci[i]!.ruch[4 * klatka(p, t) + 3]!;

/** Rozwarcie pęknięcia między sąsiednimi częściami na wysokości `y`, m, ponad to, które było na początku. */
function rozwarcie({ p, model }: Zniszczona, j: number, y: number, t: number): number {
  const [l, r] = [p.czesci.find((c) => c.prawe === j)!, p.czesci.find((c) => c.lewe === j)!];
  const x = brzegPekniecia(p.pekniecia[j]!, model.geometria.h / 1000, model.geometria.bw / 1000, 'lewa', y, 0);
  const odleglosc = (s: number) => {
    const [a, b] = [punktCzesci(l, p.dt, s, x, y), punktCzesci(r, p.dt, s, x, y)];
    return Math.hypot(b.x - a.x, b.y - a.y);
  };
  return odleglosc(t) - odleglosc(0);
}

describe.each(WSZYSTKIE)('%s', (_, projekt) => {
  const z = zniszcz(projekt());
  const { p, model } = z;
  const h = model.geometria.h / 1000;

  it('energia nie bierze się znikąd: suma ruchu, położenia i sprężystej tylko maleje', () => {
    const { ruchu, polozenia, sprezysta } = p.energia;
    const E = Array.from(ruchu, (e, k) => e + polozenia[k]! + sprezysta[k]!);
    const rozproszona = E[0]! - E.at(-1)!;
    expect(rozproszona).toBeGreaterThan(0);
    let najmniej = Infinity;
    for (const e of E) {
      najmniej = Math.min(najmniej, e);
      expect(e - najmniej).toBeLessThan(2e-3 * rozproszona);
    }
  });

  it('części nie wchodzą w podłogę ani w siebie nawzajem', () => {
    const b = model.geometria.bw / 1000;
    for (let k = 0; k < p.klatki; k += 6) {
      const t = k * p.dt;
      for (const c of p.czesci) {
        for (const [x, y] of [[c.odX, 0], [c.doX, 0], [c.odX, h], [c.doX, h]] as const) {
          expect(punktCzesci(c, p.dt, t, x, y).y).toBeGreaterThan(-p.podloga - 0.02 * h);
        }
      }
      p.pekniecia.forEach((q, j) => {
        const [l, r] = [p.czesci.find((c) => c.prawe === j), p.czesci.find((c) => c.lewe === j)];
        if (!l || !r || q.ksztalt === 'spiralne') return;
        for (let i = 1; i < 20; i++) {
          // Punkt z brzegu lewej części, widziany w układzie prawej, nie może leżeć głęboko w jej betonie.
          const y = (h * i) / 20;
          if (q.odspojenieDo !== null && y < q.yPretow) continue;
          const s = punktCzesci(l, p.dt, t, brzegPekniecia(q, h, b, 'lewa', y, 0), y);
          const [cx, cy] = [r.srodek.x + r.ruch[4 * k]!, r.srodek.y + r.ruch[4 * k + 1]!];
          const kat = r.ruch[4 * k + 2]!;
          const [dx, dy] = [s.x - cx, s.y - cy];
          const X = r.srodek.x + Math.cos(kat) * dx + Math.sin(kat) * dy;
          const Y = r.srodek.y - Math.sin(kat) * dx + Math.cos(kat) * dy;
          if (Y < 0.02 * h || Y > 0.98 * h || (q.odspojenieDo !== null && Y < q.yPretow)) continue;
          expect(X - brzegPekniecia(q, h, b, 'prawa', Y, 0)).toBeLessThan(0.08 * h);
        }
      });
    }
  });

  it('dwa razy krótszy krok zmienia końcowe położenia o mniej niż 2% drogi', () => {
    const dokladniej = zniszcz(projekt(), { krok: p.krok / 2 }).p;
    const droga = Math.max(p.podloga, h);
    p.czesci.forEach((c, i) => {
      const [a, b] = [c.ruch.slice(-4), dokladniej.czesci[i]!.ruch.slice(-4)];
      expect(Math.abs(a[1]! - b[1]!) / droga).toBeLessThan(0.02);
      expect(Math.abs(a[2]! - b[2]!)).toBeLessThan(0.02);
    });
  });

  it('ten sam projekt daje przebieg identyczny co do bitu', () => {
    expect(zniszcz(projekt()).p).toEqual(p);
  });

  it('pierwsza klatka to belka ugięta tak jak w ostatnim kroku próby', () => {
    const pola = z.proba.kroki.at(-1)!.pola;
    ksztaltyCzesci(model, p, pola).forEach(({ start, wygiecie }, i) => {
      const c = p.czesci[i]!;
      expect(c.ruch[1]).toBeCloseTo(start.dy, 9);
      expect(c.ruch[2]).toBeCloseTo(start.obrot, 9);
      // Położenie sztywnej części razem z jej wygięciem to ugięcie z próby, poza odcinkiem, który zastąpiło załamanie w pęknięciu.
      const srodek = (c.odX + c.doX) / 2;
      const s = model.x.findIndex((x) => x >= srodek);
      if (c.nieruchoma || c.doX - c.odX < 3 * h) return;
      const w = -1000 * (punktCzesci(c, p.dt, 0, model.x[s]!, h / 2).y - h / 2) + wygiecie[s]!;
      expect(Math.abs(w - pola.ugiecie[s]!)).toBeLessThan(0.02 * h * 1000);
    });
  });

  it('odłamki spadają swobodnie i kończą na podłodze', () => {
    for (const o of p.odlamki) {
      const [lot] = o.lot;
      const s = Math.min(0.05, 0.9 * (o.lot[1]!.t - lot!.t));
      const [a, b] = [polozenieOdlamka(o, o.t)!, polozenieOdlamka(o, o.t + s)!];
      expect(b.p[1] - a.p[1]).toBeCloseTo(lot!.v[1] * s - (G * s * s) / 2, 9);
      expect(polozenieOdlamka(o, o.t - 1e-6)).toBeNull();
      const koniec = polozenieOdlamka(o, p.czas)!;
      const ys = o.obrys.map((q) => q[1]);
      const xs = o.obrys.map((q) => q[0]);
      const polowy = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), o.doZ - o.odZ].map((v) => v / 2);
      expect(polowy.some((v) => Math.abs(koniec.p[1] + p.podloga - v) < 1e-9)).toBe(true);
    }
  });
});

describe('rodzaje zniszczenia', () => {
  it('a: pręty już płynęły, więc przegub otwiera się powoli, a potem beton kruszy się na co najmniej 0,2 h', () => {
    const { p, proba } = przebieg('a');
    expect(p.mechanizm).toBe('zginanie');
    expect(proba.zdarzenia.some((q) => q.rodzaj === 'uplastycznienie')).toBe(true);
    const kat = (t: number) => obrot(p, 1, t) - obrot(p, 0, t);
    // W pierwszych 0,1 s belka obraca się o mniej niż dziesiątą część całej drogi.
    expect((kat(0.1) - kat(0)) / (kat(9) - kat(0))).toBeLessThan(0.1);
    expect(p.pekniecia[0]!.zmiazdzenie.glebokosc / 0.5).toBeGreaterThan(0.2);
  });

  it('b: jedna rysa, wszystkie pręty zerwane, obie połowy obrócone w przeciwne strony', () => {
    const { p } = przebieg('b');
    expect(p.mechanizm).toBe('zerwaniePretow');
    expect(p.pekniecia).toHaveLength(1);
    expect(p.pekniecia[0]!.prety.every((q) => q.tZerwania !== null)).toBe(true);
    expect(obrot(p, 0, 9)).toBeLessThan(-0.1);
    expect(obrot(p, 1, 9)).toBeGreaterThan(0.1);
  });

  it('c: beton kruszy się wcześniej i szybciej niż w belce ze płynącą stalą', () => {
    const { p, proba } = przebieg('c');
    const ciagliwa = przebieg('a').p;
    expect(p.mechanizm).toBe('wykruszenie');
    expect(proba.zdarzenia.every((q) => q.rodzaj !== 'uplastycznienie')).toBe(true);
    const odpada = (q: PrzebiegZniszczenia) => Math.min(...q.odlamki.filter((o) => !o.okruch).map((o) => o.t));
    expect(odpada(p)).toBeLessThan(0.1);
    expect(odpada(p)).toBeLessThan(odpada(ciagliwa) / 2);
  });

  it('d: w 100 ms część z siłą opada o ponad połowę drogi swobodnego spadku, a otulina pod prętami odpada', () => {
    const z = przebieg('d');
    expect(z.p.mechanizm).toBe('scinanieBezStrzemion');
    const pod = (t: number) => punktCzesci(z.p.czesci[1]!, z.p.dt, t, 1.6, 0).y;
    expect(pod(0) - pod(0.1)).toBeGreaterThan(0.5 * (G * 0.1 ** 2) / 2);
    expect(rozwarcie(z, 0, 0.25, 0.1)).toBeGreaterThan(0.01);
    expect(z.p.odlamki.some((o) => o.obrys.every(([x, y]) => y < 0.06 && x < 1))).toBe(true);
  });

  it('e: strzemiona zrywają się po kolei, a pręty dopiero po nich', () => {
    const { p } = przebieg('e');
    expect(p.mechanizm).toBe('scinanieZeStrzemionami');
    const t = p.pekniecia[0]!.strzemiona.map((s) => s.tZerwania!);
    expect(t.length).toBeGreaterThan(1);
    expect(t).not.toContain(null);
    expect(new Set(t).size).toBe(t.length);
    expect(Math.min(...p.pekniecia[0]!.prety.flatMap((q) => q.tZerwania ?? []))).toBeGreaterThan(Math.max(...t));
  });

  it('f: obraca się tylko część między dwiema spiralami, w stronę momentu, a naroże odpada', () => {
    const { p } = przebieg('f');
    expect(p.mechanizm).toBe('skrecanie');
    expect(p.czesci.map((c) => c.nieruchoma)).toEqual([true, false, true]);
    expect(Math.abs(skret(p, 1, 0))).toBeLessThan(0.001);
    expect(Math.abs(skret(p, 1, 9))).toBeGreaterThan(0.15);
    expect(p.odlamki.length).toBeGreaterThan(0);
    // Zawisła między ścianami, więc zdanie na końcu nie może mówić, że leży.
    expect(p.chwile.at(-1)!.opis).toBe('Belka zatrzymała się nad podłogą.');
  });

  it('g: wspornik pęka u nasady, a wolna część opada na podłogę', () => {
    const { p, model } = przebieg('g');
    expect(p.uklad).toBe('wspornik');
    expect(p.pekniecia[0]).toMatchObject({ x: 0, strona: 'gora' });
    const L = model.projekt.belka.dlugosc;
    expect(punktCzesci(p.czesci[0]!, p.dt, 9, L, 0).y).toBeCloseTo(-p.podloga, 2);
    expect(p.chwile.at(-1)!.opis).toBe('Belka leży nieruchomo.');
  });

  it('h: puszcza przęsło, potem podpora, a drugie przęsło zostaje na miejscu', () => {
    const { p, model } = przebieg('h');
    expect(p.uklad).toBe('ciagla');
    const [przeslo, podpora] = p.pekniecia;
    expect(przeslo).toMatchObject({ strona: 'dol', t: 0 });
    expect(podpora!.strona).toBe('gora');
    expect(podpora!.t).toBeGreaterThan(0.05);
    expect(p.czesci[0]!.ruch.at(-3)).toBeLessThan(-0.3);
    const wDrugim = p.czesci.filter((c) => c.odX > 4.5);
    for (const c of wDrugim) expect(Math.abs(c.ruch.at(-3)!)).toBeLessThan(0.02 * (model.geometria.h / 1000));
  });

  it('i: bez prętów belka traci opór od razu i spada niemal swobodnie', () => {
    const { p } = przebieg('i');
    expect(p.mechanizm).toBe('pekniecieBezPretow');
    // Połowa oparta na jednym końcu, z ciężarem M na drugim: a = g(m/2 + M)/(m/3 + M). Góra jednej połowy ociera się o drugą,
    // więc naprawdę jest trochę mniej.
    const { masa: m, masaObciazenia: M } = p.czesci[0]!;
    const wahadlo = (G * (m / 2 + M)) / (m / 3 + M);
    const y = (t: number) => punktCzesci(p.czesci[0]!, p.dt, t, 1.8, 0).y;
    const a = -(y(0.3) - 2 * y(0.25) + y(0.2)) / 0.05 ** 2;
    expect(a / wahadlo).toBeGreaterThan(0.8);
    expect(a / wahadlo).toBeLessThan(1);
  });
});

it('oderwana część spada swobodnie: jej środek masy ma przyspieszenie g', () => {
  // Wspornik bez prętów: po pęknięciu u nasady nic go nie trzyma.
  const { p } = zniszcz(belka((q) => {
    q.belka = { dlugosc: 2, podpory: [utwierdzona(q.belka.podpory[0]!)] };
    q.zbrojenie.prety = [];
    q.zbrojenie.strzemiona = [];
    q.obciazenia = [sila(2, 5)];
  }), { podloga: 3 });
  const y = (k: number) => p.czesci[0]!.ruch[4 * k + 1]!;
  const [a, b] = [klatka(p, 0.3), klatka(p, 0.5)];
  const v = (y(a + 1) - y(a - 1)) / (2 * p.dt);
  const t = (b - a) * p.dt;
  expect(y(b) - y(a)).toBeCloseTo(v * t - (G * t * t) / 2, 3);
});

it('siłownik z laboratorium przestaje pchać, więc belka bez strzemion nie spada na podłogę', () => {
  // Wymiary i zbrojenie belki SHEAR z Cambridge (film CAM-SC): 63 na 130 mm, dołem 2 pręty 12 mm.
  const cambridge = belka((p) => {
    p.belka = { dlugosc: 2, podpory: [0, 2].map((x, i) => ({ ...p.belka.podpory[i]!, x, szerokosc: 60 })) };
    p.przekroj = { ksztalt: 'prostokat', b: 63, h: 130 };
    p.zbrojenie = { otulina: 10, polki: null, strzemiona: [], prety: [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 12, odX: 0, doX: 2 }] };
    p.obciazenia = [sila(0.65, 10), sila(1.35, 10)];
  });
  const opcje = { podloga: 0.5 };
  const [prasa, ciezar] = [zniszcz(cambridge, { ...opcje, obciazenie: 'silownik' }).p, zniszcz(cambridge, opcje).p];
  const reszta = (p: PrzebiegZniszczenia) => p.czesci.reduce((a, b) => (b.masa > a.masa ? b : a)).ruch.at(-3)!;
  expect(reszta(prasa)).toBeGreaterThan(-0.05);
  expect(reszta(ciezar)).toBeLessThan(-0.15);
});

describe('200 losowych belek: pęka tam, gdzie wskazał silnik, a przebieg jest skończony', () => {
  const los = losowe(20261230);
  const miedzy = (a: number, b: number) => a + (b - a) * los();
  const zListy = <T>(lista: readonly T[]): T => lista[Math.floor(los() * lista.length)]!;
  const rodzaje = new Set<string>();
  let zbadane = 0;
  let nr = 0;

  it.each([50, 100, 150, 200])('do belki %i', (doIlu) => {
    for (; zbadane < doIlu && nr < 400; nr++) {
      const projekt = belka((p) => {
        const L = miedzy(1.5, 9);
        const h = Math.round(miedzy(L / 16, L / 6) * 100) * 10;
        const b = Math.round(Math.max(150, h * miedzy(0.35, 0.9)) / 10) * 10;
        const uklad = zListy(['swobodna', 'swobodna', 'wspornik', 'ciagla', 'utwierdzona', 'zWspornikiem'] as const);
        p.belka.dlugosc = L;
        const [A, B] = p.belka.podpory as [Projekt['belka']['podpory'][0], Projekt['belka']['podpory'][0]];
        p.belka.podpory = uklad === 'wspornik' ? [utwierdzona(A)]
          : uklad === 'ciagla' ? [A, { ...B, x: L * miedzy(0.4, 0.6) }, { ...B, id: 'C', x: L }]
            : uklad === 'utwierdzona' ? [utwierdzona(A), utwierdzona({ ...B, x: L })]
              : uklad === 'zWspornikiem' ? [A, { ...B, x: L * miedzy(0.65, 0.85) }] : [A, { ...B, x: L }];
        const ksztalt = h < 400 ? 'prostokat' : zListy(['prostokat', 'teowy', 'dwuteowy', 'skrzynkowy'] as const);
        p.przekroj = ksztalt === 'prostokat' ? { ksztalt, b, h }
          : ksztalt === 'teowy' ? { ksztalt, h, bw: b, bf: 2 * b, hf: 120, polka: 'gora' }
            : ksztalt === 'dwuteowy' ? { ksztalt, h, bw: b, bg: 2 * b, hg: 120, bd: 1.5 * b, hd: 140, skosG: 0, skosD: 40 }
              : { ksztalt, h, b: b + 200, tw: Math.min(150, b / 2), tg: 120, td: 120, wspornik: 100 };
        const prety = (id: string, polozenie: 'dol' | 'gora') => ({ id, polozenie, warstwa: 1, liczba: 2 + Math.floor(los() * 4), srednica: zListy([8, 12, 16, 20, 25]), odX: 0, doX: L });
        p.zbrojenie.prety = los() < 0.06 ? [] : [prety('d', 'dol'), prety('g', 'gora')];
        p.zbrojenie.strzemiona = los() < 0.25 ? [] : strzemiona(zListy([6, 8, 10]), zListy([80, 120, 200, 300]), L);
        p.obciazenia = los() < 0.5 ? [sila(L * miedzy(0.15, 0.95), 50)]
          : [{ id: 'q', nazwa: 'q', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: L, q1: 20, q2: 20, mimosrod: 0 }];
        if (los() < 0.15) p.obciazenia.push({ id: 'T', nazwa: 'T', dzialanie: 'A', rodzaj: 'skrecajacy', x: L * miedzy(0.3, 0.9), T: 40 });
      });
      const model = zbudujModel(projekt);
      const w = probaModelu(model, { materialy: 'srednie' });
      if (!w.ok) continue;
      zbadane++;
      const { proba } = w;
      const p = ruchZniszczenia(model, proba);
      const h = model.geometria.h / 1000;
      rodzaje.add(p.mechanizm);
      const z = proba.zniszczenie;
      expect(p.x).toBe(z.rodzaj === 'rysaUkosna' ? z.xSrodka : z.x);
      const glowne = p.pekniecia.find((q) => q.t === 0)!;
      // Przy podporze pośredniej beton kruszy się przy jej licu, a spirala ma środek tam, gdzie środek ma jej odcinek.
      const luz = z.rodzaj === 'rysaSpiralna' ? (z.doX - z.odX) / 2 : 0.13;
      expect(Math.abs(glowne.x - p.x)).toBeLessThanOrEqual(luz + 1e-9);
      expect(Math.min(glowne.odX, glowne.doX) - luz).toBeLessThanOrEqual(p.x);
      expect(Math.max(glowne.odX, glowne.doX) + luz).toBeGreaterThanOrEqual(p.x);
      for (const c of p.czesci) {
        expect(c.ruch.every(Number.isFinite)).toBe(true);
        expect(c.ruch.at(-3)!).toBeGreaterThan(-p.podloga - 0.1 * h - c.srodek.y);
      }
      const E = Array.from(p.energia.ruchu, (e, k) => e + p.energia.polozenia[k]! + p.energia.sprezysta[k]!);
      // Belka, która tylko popękała, prawie się nie rusza, więc luzem jest wtedy energia podniesienia jej o pół milimetra.
      const luzEnergii = 0.03 * Math.max(...p.energia.ruchu) + p.czesci.reduce((s, c) => s + c.masa + c.masaObciazenia, 0) * G * 5e-4;
      E.reduce((min, e) => {
        expect(e - min).toBeLessThan(luzEnergii);
        return Math.min(min, e);
      });
    }
    expect(zbadane).toBe(doIlu);
  });

  it('trafia się co najmniej sześć mechanizmów', () => { expect(rodzaje.size).toBeGreaterThanOrEqual(6); });
});

describe('przekroje inne niż prostokąt', () => {
  const wielokat = (y: number, z: number, punkty: readonly { y: number; z: number }[]) => punkty.reduce((w, a, k) => {
    const b = punkty[(k + 1) % punkty.length]!;
    return a.y > y !== b.y > y && z < a.z + ((b.z - a.z) * (y - a.y)) / (b.y - a.y) ? !w : w;
  }, false);
  const pole = (o: readonly [number, number][]) => Math.abs(o.reduce((s, [x, y], k) => s + x * o[(k + 1) % o.length]![1] - o[(k + 1) % o.length]![0] * y, 0)) / 2;

  for (const przekroj of [
    { ksztalt: 'dwuteowy', h: 600, bw: 160, bg: 400, hg: 120, bd: 400, hd: 140, skosG: 0, skosD: 0 },
    { ksztalt: 'skrzynkowy', h: 600, b: 500, tw: 120, tg: 110, td: 110, wspornik: 100 },
  ] as const) {
    it(`${przekroj.ksztalt}: odpada tyle betonu, ile go ubyło, i tylko stamtąd, gdzie był`, () => {
      const { p, model } = zniszcz(belka((q) => {
        q.przekroj = przekroj;
        q.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 6, srednica: 20, odX: 0, doX: 6 }];
        q.zbrojenie.strzemiona = strzemiona(8, 120, 6);
        q.obciazenia = [sila(3, 100)];
      }));
      expect(p.zawalona).toBe(true);
      const { obrys, otwor, h } = model.geometria;
      const duze = p.odlamki.filter((o) => !o.okruch);
      for (const o of duze) {
        const y = o.obrys.reduce((s, q) => s + q[1], 0) / o.obrys.length * 1000;
        for (const z of [o.odZ + 1e-3, (o.odZ + o.doZ) / 2, o.doZ - 1e-3]) {
          expect(wielokat(y, z * 1000, obrys)).toBe(true);
          if (otwor) expect(wielokat(y, z * 1000, otwor)).toBe(false);
        }
      }
      // Żaden kawałek nie stoi na sztorc: leży nie wyżej, niż wynosi połowa jego najmniejszego wymiaru z zapasem na sześcienne.
      for (const o of duze) {
        const [dx, dy] = [0, 1].map((k) => Math.max(...o.obrys.map((q) => q[k]!)) - Math.min(...o.obrys.map((q) => q[k]!))) as [number, number];
        expect(polozenieOdlamka(o, 99)!.p[1] + p.podloga).toBeLessThan(0.76 * Math.max(dy, Math.min(dx, o.doZ - o.odZ)));
      }
      const N = 4000;
      const ubylo = p.pekniecia.filter((q) => q.t !== null).reduce((s, q) => s + Array.from({ length: N }, (_, k) => {
        const y = ((k + 0.5) / N) * h;
        return 2 * polowaZmiazdzenia(q, h / 1000, y / 1000) * (model.geometria.szerokosc(y) / 1000) * (h / 1000 / N);
      }).reduce((a, b) => a + b, 0), 0);
      const odpadlo = duze.reduce((s, o) => s + pole(o.obrys) * (o.doZ - o.odZ), 0);
      expect(ubylo).toBeGreaterThan(0.005);
      expect(odpadlo / ubylo).toBeGreaterThan(0.9);
      expect(odpadlo / ubylo).toBeLessThan(1.05);
    });
  }
});

describe('gruz i koniec belki na podporze', () => {
  const PRZEKROJE = {
    dwuteownik: { ksztalt: 'dwuteowy', h: 600, bw: 160, bg: 400, hg: 120, bd: 400, hd: 140, skosG: 0, skosD: 60 },
    skrzynka: { ksztalt: 'skrzynkowy', h: 600, b: 500, tw: 120, tg: 110, td: 110, wspornik: 100 },
    prostokąt: { ksztalt: 'prostokat', b: 300, h: 500 },
  } as const;
  const pod = (przekroj: Projekt['przekroj']) => zniszcz(belka((p) => {
    p.przekroj = przekroj;
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 6, srednica: 20, odX: 0, doX: 6 }];
    p.zbrojenie.strzemiona = strzemiona(8, 120);
    p.obciazenia = [sila(2.6, 100)];
  }));
  type P3 = [number, number, number];
  /** Naroża leżącego kawałka: obrót wokół osi wzorem Rodriguesa, liczony tu osobno. */
  const naroza = (o: PrzebiegZniszczenia['odlamki'][number]): P3[] => {
    const q = polozenieOdlamka(o, 99)!;
    const n = o.obrys.length;
    const [sx, sy, sz] = [o.obrys.reduce((w, v) => w + v[0], 0) / n, o.obrys.reduce((w, v) => w + v[1], 0) / n, (o.odZ + o.doZ) / 2];
    const [c, s, [kx, ky, kz]] = [Math.cos(q.kat), Math.sin(q.kat), q.os];
    return o.obrys.flatMap(([x, y]) => [o.odZ, o.doZ].map((z): P3 => {
      const [a, b, d] = [x - sx, y - sy, z - sz];
      const iloczyn = (kx * a + ky * b + kz * d) * (1 - c);
      return [q.p[0] + a * c + (ky * d - kz * b) * s + kx * iloczyn, q.p[1] + b * c + (kz * a - kx * d) * s + ky * iloczyn, q.p[2] + d * c + (kx * b - ky * a) * s + kz * iloczyn];
    }));
  };
  /** Czy rzuty dwóch brył na podłogę mają wspólny kawałek: szukamy prostej, która je rozdziela. */
  const razem = (a: P3[], b: P3[]): boolean => !Array.from({ length: 180 }, (_, k) => (k * Math.PI) / 180).some((kat) => {
    const rzut = (p: P3[]) => p.map(([x, , z]) => x * Math.cos(kat) + z * Math.sin(kat));
    const [ra, rb] = [rzut(a), rzut(b)];
    return Math.max(...ra) <= Math.min(...rb) + 1e-6 || Math.max(...rb) <= Math.min(...ra) + 1e-6;
  });

  it.each(Object.entries(PRZEKROJE))('%s: leżące kawałki nie wchodzą w siebie ani w belkę', (_, przekroj) => {
    const { p, model } = pod(przekroj);
    const duze = p.odlamki.filter((o) => !o.okruch).map(naroza);
    expect(duze.length).toBeGreaterThan(8);
    duze.forEach((a, i) => duze.slice(i + 1).forEach((b, k) => { expect(razem(a, b), `kawałki ${i} i ${i + 1 + k}`).toBe(false); }));
    const polowa = Math.max(...model.geometria.obrys.map((q) => Math.abs(q.z))) / 1000;
    for (const c of p.czesci) {
      const [a, b] = [punktCzesci(c, p.dt, 99, c.odX, 0), punktCzesci(c, p.dt, 99, c.doX, 0)];
      const spod: P3[] = [[a.x, 0, -polowa], [a.x, 0, polowa], [b.x, 0, -polowa], [b.x, 0, polowa]];
      for (const k of duze) {
        if (!razem(k, spod)) continue;
        // Kawałek leży pod uniesioną częścią belki, więc musi się pod nią zmieścić.
        const najnizej = Math.min(...k.map(([x]) => a.y + ((b.y - a.y) * (Math.min(Math.max(x, a.x), b.x) - a.x)) / (b.x - a.x)));
        expect(Math.max(...k.map((v) => v[1]))).toBeLessThan(najnizej + 1e-6);
      }
    }
  });

  it('szeroka płyta skrzynki pęka na bryły, a nie na równe deski', () => {
    const { p } = pod(PRZEKROJE.skrzynka);
    const boki = p.odlamki.filter((o) => !o.okruch).map((o) => {
      const [dx, dy] = [0, 1].map((k) => Math.max(...o.obrys.map((q) => q[k]!)) - Math.min(...o.obrys.map((q) => q[k]!))) as [number, number];
      return [dx, dy, o.doZ - o.odZ].sort((a, b) => b - a) as [number, number, number];
    });
    const wydluzone = boki.filter(([a, b]) => a > 2.5 * b).length;
    expect(wydluzone / boki.length).toBeLessThan(0.25);
    // Każdy kawałek leży obrócony po swojemu, więc długie krawędzie nie są równoległe.
    const kierunki = p.odlamki.filter((o) => !o.okruch).map((o) => { const [a, , b] = naroza(o); return Math.round(Math.atan2(b![2] - a![2], b![0] - a![0]) * 57.3 / 5); });
    expect(new Set(kierunki).size).toBeGreaterThan(kierunki.length / 3);
  });

  it.each(Object.entries(PRZEKROJE))('%s: po uderzeniu o podłogę koniec belki nie podskakuje nad podporą', (_, przekroj) => {
    const { p, model } = pod(przekroj);
    const uderzenie = p.chwile.find((c) => c.rodzaj === 'uderzenie')!.t;
    const h = model.geometria.h / 1000;
    for (const [c, x] of [[p.czesci[0]!, 0], [p.czesci.at(-1)!, 6]] as const) {
      const przed = punktCzesci(c, p.dt, uderzenie, x, 0).y;
      for (let t = uderzenie; t <= p.czas; t += p.dt) expect(punktCzesci(c, p.dt, t, x, 0).y - przed).toBeLessThan(0.02 * h);
    }
  });
});

describe('skręcenie przed zniszczeniem', () => {
  it('powiększenie jest okrągłe i daje na ekranie od 3 do 8 stopni', () => {
    for (const kat of [0.02, 0.3, 0.9, 4, 17, 60]) {
      const k = powiekszenieSkrecenia(Float64Array.of(0, -kat / 2, kat))!;
      expect([1, 2, 5]).toContain(Number(k.toExponential()[0]));
      const naEkranie = (k * kat) / 1000;
      expect(naEkranie).toBeLessThanOrEqual(0.14 + 1e-12);
      expect(naEkranie).toBeGreaterThan(0.05);
    }
    expect(powiekszenieSkrecenia(new Float64Array(5))).toBeNull();
    expect(powiekszenieSkrecenia(Float64Array.of(0, 400))).toBe(1);
  });

  it('obrót przekroju zachowuje odległości i przechyla górę ku patrzącemu', () => {
    const kwadrat = [{ y: 0, z: -100 }, { y: 0, z: 100 }, { y: 200, z: 100 }, { y: 200, z: -100 }];
    const [, , gora] = obrocPrzekroj(kwadrat, 100, 0.1);
    expect(gora!.z).toBeGreaterThan(100);
    expect(Math.hypot(gora!.y - 100, gora!.z)).toBeCloseTo(Math.hypot(100, 100), 9);
  });
});

mierz('liczy przebieg w mniej niż 50 ms', { retry: 2 }, () => {
  const czasy = WSZYSTKIE.map(([nazwa, projekt]) => {
    const { model, proba } = zniszcz(projekt());
    const proby = Array.from({ length: 5 }, () => {
      const start = performance.now();
      ruchZniszczenia(model, proba);
      return performance.now() - start;
    });
    return [nazwa, Math.min(...proby)] as const;
  });
  const limit = limitCzasu(50);
  for (const [nazwa, ms] of czasy) expect(ms, nazwa).toBeLessThan(limit);
});
