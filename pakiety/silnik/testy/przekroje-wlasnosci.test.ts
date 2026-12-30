/**
 * Kształty przekrojów sprawdzane bez zaufania do silnika: test sam opisuje szerokość każdego kształtu i całkuje ją po siatce.
 * Tabela porównawcza pochodzi z niezależnego skryptu w Pythonie, research/dane/przekroje.json.
 */
import { describe, expect, it } from 'vitest';
import dane from '../../../research/dane/przekroje.json' with { type: 'json' };
import {
  analizuj, geometriaPrzekroju, naprezeniaStyczne, nowyProjekt, PRZEKROJE_DOMYSLNE, rozmiescPrety, zbudujModel,
  type IdKsztaltu, type Model, type Projekt, type Przekroj, type Punkt,
} from '../src/index.ts';
import { minimumPodluzne } from '../src/sgn/konstrukcja.ts';
import { nosnoscScinania, nosnoscSkrecania, nosnoscZginania } from '../src/sgn/index.ts';
import { krzywiznaSrednia } from '../src/sgu/krzywizna.ts';
import { odpowiedz } from '../src/sgu/odpowiedz.ts';
import { stanPrzekroju } from '../src/sgu/stan-przekroju.ts';
import { losowe, przekrojTestowy } from './przekroj-testowy.ts';

type Ksztalt = Przekroj['ksztalt'];
type Wymiary<K extends Ksztalt> = Extract<Przekroj, { ksztalt: K }>;

const LOSUJ: { [K in Ksztalt]: (r: ReturnType<typeof losowe>) => Wymiary<K> } = {
  prostokat: (r) => ({ ksztalt: 'prostokat', b: r.calkowita(200, 600), h: r.calkowita(300, 1000) }),
  trapezowy: (r) => ({ ksztalt: 'trapezowy', bg: r.calkowita(200, 600), bd: r.calkowita(200, 600), h: r.calkowita(300, 1000) }),
  teowy: (r) => ({ ksztalt: 'teowy', bw: r.calkowita(200, 400), h: r.calkowita(450, 1000), bf: r.calkowita(450, 1500), hf: r.calkowita(80, 200), polka: r.wybierz(['gora', 'dol']) }),
  katowy: (r) => ({
    ksztalt: 'katowy', bw: r.calkowita(200, 400), h: r.calkowita(450, 1000), bf: r.calkowita(450, 900), hf: r.calkowita(80, 250),
    polka: r.wybierz(['gora', 'dol']), strona: r.wybierz(['lewa', 'prawa']), usztywniony: true,
  }),
  dwuteowy: (r) => ({
    ksztalt: 'dwuteowy', h: r.calkowita(700, 1500), bw: r.calkowita(140, 250), bg: r.calkowita(300, 800), hg: r.calkowita(100, 200),
    bd: r.calkowita(300, 800), hd: r.calkowita(100, 200), skosG: r.wybierz([0, r.calkowita(20, 120)]), skosD: r.wybierz([0, r.calkowita(20, 120)]),
  }),
  skrzynkowy: (r) => ({
    ksztalt: 'skrzynkowy', b: r.calkowita(500, 1500), h: r.calkowita(600, 1500), tw: r.calkowita(120, 220), tg: r.calkowita(100, 200),
    td: r.calkowita(100, 200), wspornik: r.wybierz([0, r.calkowita(50, 500)]),
  }),
};
const KSZTALTY = Object.keys(LOSUJ) as Ksztalt[];

/** Zakresy betonu w poprzek na wysokości `y`, zapisane od nowa z definicji wymiarów. */
function beton(p: Przekroj, y: number): [number, number][] {
  const wokol = (b: number): [number, number][] => [[-b / 2, b / 2]];
  const skos = (odKrawedzi: number, b: number, bw: number, t: number, s: number) =>
    (odKrawedzi < t ? b : odKrawedzi < t + s ? b - ((b - bw) * (odKrawedzi - t)) / s : bw);
  switch (p.ksztalt) {
    case 'prostokat': return wokol(p.b);
    case 'trapezowy': return wokol(p.bd + ((p.bg - p.bd) * y) / p.h);
    case 'teowy': return wokol((p.polka === 'gora' ? p.h - y : y) < p.hf ? p.bf : p.bw);
    case 'katowy': {
      if ((p.polka === 'gora' ? p.h - y : y) >= p.hf) return wokol(p.bw);
      return p.strona === 'prawa' ? [[-p.bw / 2, p.bf - p.bw / 2]] : [[p.bw / 2 - p.bf, p.bw / 2]];
    }
    case 'dwuteowy': return wokol(Math.max(skos(y, p.bd, p.bw, p.hd, p.skosD), skos(p.h - y, p.bg, p.bw, p.hg, p.skosG)));
    case 'skrzynkowy':
      if (y < p.td) return wokol(p.b);
      if (p.h - y < p.tg) return wokol(p.b + 2 * p.wspornik);
      return [[-p.b / 2, p.tw - p.b / 2], [p.b / 2 - p.tw, p.b / 2]];
    default: return p satisfies never;
  }
}
const szerokosc = (p: Przekroj, y: number): number => beton(p, y).reduce((s, [od, dokad]) => s + dokad - od, 0);

/** Siatka co około 1 mm, z granicami oczek na wszystkich poziomach, w których zmienia się kształt. */
function siatka(p: Przekroj): { y: number; dA: number }[] {
  const poziomy = [0, p.h];
  if (p.ksztalt === 'dwuteowy') poziomy.push(p.hd, p.hd + p.skosD, p.h - p.hg, p.h - p.hg - p.skosG);
  if (p.ksztalt === 'skrzynkowy') poziomy.push(p.td, p.h - p.tg);
  if ('hf' in p) poziomy.push(p.polka === 'dol' ? p.hf : p.h - p.hf);
  poziomy.sort((a, b) => a - b);
  return poziomy.slice(1).flatMap((y1, i) => {
    const y0 = poziomy[i]!;
    const ile = Math.ceil(y1 - y0);
    return Array.from({ length: ile }, (_, k) => {
      const y = y0 + ((k + 0.5) * (y1 - y0)) / ile;
      return { y, dA: (szerokosc(p, y) * (y1 - y0)) / ile };
    });
  });
}

function projektZ(przekroj: Przekroj, zasieg: 'srodnik' | 'polka' = 'polka'): Projekt {
  const p = nowyProjekt();
  p.przekroj = przekroj;
  p.zbrojenie.prety = [
    { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: 6, zasieg },
    { id: 'd2', polozenie: 'dol', warstwa: 2, liczba: 2, srednica: 16, odX: 0, doX: 6, zasieg: 'srodnik' },
    { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 3, srednica: 16, odX: 0, doX: 6, zasieg },
    { id: 'b', polozenie: 'bok', warstwa: 1, liczba: 4, srednica: 12, odX: 0, doX: 6 },
  ];
  return p;
}

/** M_Rd z sił we włóknach siatki: parabola z prostokątem (3.17), stal z poziomą gałęzią, ε_cu2 na krawędzi ściskanej. */
function momentWlokien(p: Przekroj, model: Model, strona: 'dol' | 'gora'): number {
  const [fcd, fyd] = [30 / 1.4, 500 / 1.15];
  const odSciskanej = (y: number) => (strona === 'dol' ? p.h - y : y);
  const wlokna = siatka(p).map(({ y, dA }) => ({ t: odSciskanej(y), dA }));
  const prety = model.sekcje[0]!.prety.map((q) => ({ t: odSciskanej(q.y), As: q.As, trzymany: model.sekcje[0]!.strzemiona!.rozstaw <= 15 * q.srednica }));
  const betonu = (eps: number) => (eps <= 0 ? 0 : eps >= 0.002 ? fcd : fcd * (1 - (1 - eps / 0.002) ** 2));
  const wypadkowe = (x: number) => {
    let [N, M] = [0, 0];
    for (const { t, dA } of wlokna) {
      const F = betonu((0.0035 * (x - t)) / x) * dA;
      N += F;
      M += F * t;
    }
    for (const { t, As, trzymany } of prety) {
      const eps = (0.0035 * (x - t)) / x;
      if (eps > 0 && !trzymany) continue;
      const F = (Math.max(-fyd, Math.min(fyd, 200_000 * eps)) - betonu(eps)) * As;
      N += F;
      M += F * t;
    }
    return { N, M };
  };
  let [a, b] = [1, p.h];
  for (let i = 0; i < 45; i++) {
    const x = (a + b) / 2;
    if (wypadkowe(x).N < 0) a = x;
    else b = x;
  }
  return -wypadkowe(a).M / 1e6;
}

const pole = (punkty: readonly Punkt[]): number =>
  punkty.reduce((s, a, i) => {
    const b = punkty[(i + 1) % punkty.length]!;
    return s + (a.z * b.y - b.z * a.y) / 2;
  }, 0);

function wewnatrz(punkty: readonly Punkt[], y: number, z: number): boolean {
  let w = false;
  punkty.forEach((a, i) => {
    const b = punkty[(i + 1) % punkty.length]!;
    if (a.y > y !== b.y > y && z < a.z + ((b.z - a.z) * (y - a.y)) / (b.y - a.y)) w = !w;
  });
  return w;
}

describe.each(KSZTALTY)('200 losowych przekrojów: %s', (ksztalt) => {
  const r = losowe(20261230);
  const przekroje = Array.from({ length: 200 }, () => LOSUJ[ksztalt](r));

  it('pole, środek ciężkości, bezwładność i S zgadzają się z siatką', () => {
    for (const p of przekroje) {
      const g = geometriaPrzekroju(p);
      const oczka = siatka(p);
      const A = oczka.reduce((s, q) => s + q.dA, 0);
      const yc = oczka.reduce((s, q) => s + q.dA * q.y, 0) / A;
      const I = oczka.reduce((s, q) => s + q.dA * (q.y - yc) ** 2, 0);
      const y = r.miedzy(0.05, 0.95) * p.h;
      const S = oczka.reduce((s, q) => (q.y > y ? s + q.dA * (q.y - yc) : s), 0);
      const opis = JSON.stringify(p);
      expect(Math.abs(g.A / A - 1), opis).toBeLessThan(1e-9);
      expect(Math.abs(g.yc / yc - 1), opis).toBeLessThan(1e-5);
      expect(Math.abs(g.I / I - 1), opis).toBeLessThan(1e-4);
      expect(Math.abs(g.S(y) - S) / (A * p.h), `${opis}, S(${y})`).toBeLessThan(1e-3);
      expect(g.szerokosc(y)).toBeCloseTo(szerokosc(p, y), 6);
      expect(g.pasma.reduce((s, q) => s + q.b * (q.y1 - q.y0), 0) / A).toBeCloseTo(1, 9);
    }
  });

  it('obrys i otwór ograniczają dokładnie ten beton, który liczy silnik', () => {
    for (const p of przekroje) {
      const { A, obrys, otwor, szerokoscCalkowita: { od, do: dokad } } = geometriaPrzekroju(p);
      expect(pole(obrys) - (otwor ? pole(otwor) : 0)).toBeCloseTo(A, 4);
      for (let i = 0; i < 20; i++) {
        const [y, z] = [r.miedzy(0, p.h), r.miedzy(od, dokad)];
        const wBetonie = beton(p, y).some(([a, b]) => z > a && z < b);
        expect(wewnatrz(obrys, y, z) && !(otwor && wewnatrz(otwor, y, z)), `${JSON.stringify(p)} y=${y} z=${z}`).toBe(wBetonie);
      }
    }
  });

  it('τ przed zarysowaniem sumuje się do siły poprzecznej, a największe nie jest mniejsze od żadnego z siatki', () => {
    for (const p of przekroje) {
      const { model, sekcja } = przekrojTestowy(p);
      const g = model.geometria;
      const { rozklad, najwieksze } = naprezeniaStyczne(model, sekcja, { M: 0, V: 100, T: 0 }, false);
      const oczka = siatka(p);
      const tau = ({ y, dA }: { y: number; dA: number }) => (1e5 * g.S(y)) / (g.I * (dA > 0 ? szerokosc(p, y) : 1));
      expect(oczka.reduce((s, q) => s + tau(q) * q.dA, 0) / 1e5).toBeCloseTo(1, 4);
      const zSiatki = Math.max(...oczka.map(tau));
      expect(najwieksze.tau).toBeGreaterThanOrEqual(zSiatki * (1 - 1e-9));
      expect(najwieksze.tau).toBeLessThan(zSiatki * 1.02);
      expect(rozklad[0]!.tau).toBeCloseTo(0, 9);
      expect(rozklad.at(-1)!.tau).toBeCloseTo(0, 9);
    }
  });

  it('nośność na zginanie dołu i góry zgadza się z siłami we włóknach', () => {
    for (const p of przekroje.slice(0, 60)) {
      const model = zbudujModel(projektZ(p));
      for (const strona of ['dol', 'gora'] as const) {
        const { MRd } = nosnoscZginania(model, model.sekcje[0]!, strona);
        expect(Math.abs(MRd / momentWlokien(p, model, strona) - 1), `${JSON.stringify(p)} ${strona}`).toBeLessThan(2e-3);
      }
    }
  });

  it('każdy pręt leży w betonie, z otuliną i strzemieniem od każdego boku', () => {
    for (const p of przekroje) {
      for (const zasieg of ['srodnik', 'polka'] as const) {
        const projekt = projektZ(p, zasieg);
        const wymagana = projekt.zbrojenie.otulina + 8;
        // Otulinę mierzy się prostopadle do boku, a bok trapezu jest pochylony.
        const cos = p.ksztalt === 'trapezowy' ? p.h / Math.hypot(p.h, (p.bg - p.bd) / 2) : 1;
        for (const q of rozmiescPrety(projekt).flat()) {
          const wolne = Math.max(...beton(p, q.y).map(([od, dokad]) => Math.min(q.z - od, dokad - q.z))) * cos - q.srednica / 2;
          expect(wolne, `${JSON.stringify(p)} ${zasieg} y=${q.y} z=${q.z}`).toBeGreaterThan(wymagana - 1e-6);
        }
      }
    }
  });
});

describe('granice zgodności: kształt, który zwyrodniał do prostokąta, liczy się jak prostokąt', () => {
  const prostokat: Przekroj = { ksztalt: 'prostokat', b: 300, h: 600 };
  const ZWYRODNIALE: Record<string, Przekroj> = {
    'dwuteownik z półkami szerokości środnika': { ksztalt: 'dwuteowy', h: 600, bw: 300, bg: 300, hg: 100, bd: 300, hd: 120, skosG: 40, skosD: 0 },
    'skrzynka bez otworu': { ksztalt: 'skrzynkowy', b: 300, h: 600, tw: 150, tg: 100, td: 100, wspornik: 0 },
    'trapez o równych podstawach': { ksztalt: 'trapezowy', bg: 300, bd: 300, h: 600 },
    'teownik z półką szerokości środnika': { ksztalt: 'teowy', bw: 300, h: 600, bf: 300, hf: 100, polka: 'gora' },
  };
  it.each(Object.entries(ZWYRODNIALE))('%s', (_, przekroj) => {
    const policz = (p: Przekroj) => {
      const projekt = projektZ(p);
      projekt.obciazenia[1] = { ...projekt.obciazenia[1]!, mimosrod: 80 } as Projekt['obciazenia'][number];
      const w = analizuj(projekt);
      if (!w.ok) throw new Error('nie policzono');
      const { nosnosci, wytezenia, stany } = w.analiza;
      return { ...nosnosci, ...wytezenia, ugiecie: stany.quasiStala.ugiecie, rysa: stany.quasiStala.rysa, sigma: stany.teraz.sigmaBetonuGora, kat: stany.teraz.katSkrecenia };
    };
    const [a, b] = [policz(prostokat), policz(przekroj)];
    for (const k of Object.keys(a) as (keyof typeof a)[]) {
      a[k].forEach((v, i) => expect(Math.abs(b[k][i]! - v), `${k}[${i}]`).toBeLessThanOrEqual(1e-9 * Math.abs(v) + 1e-12));
    }
  });

  it('dwuteownik odwrócony do góry nogami pod momentem ujemnym pracuje tak samo', () => {
    const p: Przekroj = { ksztalt: 'dwuteowy', h: 900, bw: 160, bg: 600, hg: 120, bd: 400, hd: 200, skosG: 60, skosD: 0 };
    const q: Przekroj = { ...p, bg: p.bd, hg: p.hd, bd: p.bg, hd: p.hg, skosG: p.skosD, skosD: p.skosG };
    const As = [{ As: 2000, y: 60 }];
    const a = przekrojTestowy(p, { dol: As });
    const b = przekrojTestowy(q, { gora: [{ As: 2000, y: 840 }] });
    expect(nosnoscZginania(b.model, b.sekcja, 'gora').MRd).toBeCloseTo(nosnoscZginania(a.model, a.sekcja, 'dol').MRd, 6);
    const [t, u] = [a, b].map((s, i) => naprezeniaStyczne(s.model, s.sekcja, { M: i === 0 ? 200 : -200, V: 100, T: 0 }, true).najwieksze);
    expect(u!.tau).toBeCloseTo(t!.tau, 6);
  });
});

describe('τ po zarysowaniu', () => {
  it.each(['teowy', 'teowyOdwrocony', 'dwuteowy', 'skrzynkowy'] as const)('%s: w środniku V/(b_w·z), a całość z prawdziwym ramieniem daje V', (k) => {
    const p = PRZEKROJE_DOMYSLNE[k];
    const { model, sekcja } = przekrojTestowy(p, { dol: [{ As: 2500, y: 60 }] });
    const stan = stanPrzekroju(model, sekcja, 200, { rodzaj: 'liniowe', alfaE: 200_000 / model.beton.Ecm }, true);
    const { rozklad, najwieksze } = naprezeniaStyczne(model, sekcja, { M: 200, V: 150, T: 0 }, true);
    const z = 0.9 * (p.h - 60);
    expect(najwieksze.tau).toBeCloseTo(150e3 / (model.geometria.bw * z), 9);
    // Pod prętami nie ma przepływu, a na krawędzi ściskanej wykres dochodzi do zera.
    expect(rozklad.filter((q) => q.y < 60).every((q) => q.tau === 0)).toBe(true);
    expect(rozklad.at(-1)!.tau).toBeCloseTo(0, 9);
    let suma = 0;
    rozklad.slice(1).forEach((b, i) => {
      const a = rozklad[i]!;
      suma += ((b.y - a.y) * (a.tau + b.tau) * szerokosc(p, (a.y + b.y) / 2)) / 2;
    });
    // Wzór normy bierze z = 0,9d. Pole przepływu odpowiada prawdziwemu ramieniu sił.
    expect((suma * z) / stan.ramie / 150e3).toBeCloseTo(1, 2);
  });

  it('skręcanie krąży po ściankach z przepływem T/(2·A_k), w skrzynce po prawdziwych', () => {
    const { model, sekcja } = przekrojTestowy({ ksztalt: 'skrzynkowy', b: 600, h: 800, tw: 150, tg: 100, td: 120, wspornik: 0 }, { dol: [{ As: 2000, y: 80 }] });
    const { skrecanie } = naprezeniaStyczne(model, sekcja, { M: 0, V: 0, T: 100 }, true);
    // A_k = (600 - 150)·(800 - 110) = 310 500 mm², q = 100·10⁶/(2·310 500) = 161,03 N/mm.
    expect(skrecanie.map((s) => s.t)).toEqual([120, 150, 100, 150]);
    for (const s of skrecanie) {
      expect(s.q).toBeCloseTo(161.031, 3);
      expect(s.tau).toBeCloseTo(161.031 / s.t, 3);
    }
    const odwrotnie = naprezeniaStyczne(model, sekcja, { M: 0, V: 0, T: -100 }, true).skrecanie[0]!;
    expect([odwrotnie.od, odwrotnie.do]).toEqual([skrecanie[0]!.do, skrecanie[0]!.od]);
  });
});

describe('wymiary domyślne z research/dane/przekroje.json', () => {
  const KLUCZ: Record<IdKsztaltu, string> = {
    prostokat: 'prostokatny', teowy: 'teowy', teowyOdwrocony: 'teowy_odwrocony', dwuteowy: 'dwuteowy', skrzynkowy: 'skrzynkowy', katowy: 'katowy', trapezowy: 'trapezowy',
  };
  it.each(Object.entries(KLUCZ) as [IdKsztaltu, string][])('%s', (id, klucz) => {
    const wzor = dane.przekroje.find((p) => p.id === klucz)!.domyslny_przekroj!;
    expect(PRZEKROJE_DOMYSLNE[id]).toMatchObject(wzor.wymiary);
    const g = geometriaPrzekroju(PRZEKROJE_DOMYSLNE[id]);
    expect(g.A).toBeCloseTo(wzor.A, 0);
    expect(g.yc).toBeCloseTo(wzor.yc, 2);
    expect(Math.abs(g.I / wzor.I - 1)).toBeLessThan(1e-5);
  });
});

describe('tabela z rozdziału 4: ten sam beton i ta sama stal', () => {
  type Wiersz = Record<string, number> & { klucz: string; wymiary: string };
  const serie = dane.porownanie.serie as unknown as Record<'6m' | '12m', Wiersz[]>;
  const zalozenia = dane.porownanie.zalozenia.serie;

  function przekrojWiersza({ klucz, wymiary }: Wiersz): Przekroj {
    const w = (wymiary.match(/[\d.]+/g) ?? []).map(Number) as [number, number, number, number];
    const h = klucz === 'prostokatny' ? w[1] : klucz === 'trapezowy' ? w[2] : klucz === 'skrzynkowy' ? w[1] : w[3];
    const [bf, hf, bw] = w;
    switch (klucz) {
      case 'prostokatny': return { ksztalt: 'prostokat', b: w[0], h };
      case 'trapezowy': return { ksztalt: 'trapezowy', bg: w[0], bd: w[1], h };
      case 'teowy': return { ksztalt: 'teowy', bf, hf, bw, h, polka: 'gora' };
      case 'teowy_odwrocony': return { ksztalt: 'teowy', bf, hf, bw, h, polka: 'dol' };
      case 'katowy': return { ksztalt: 'katowy', bf, hf, bw, h, polka: 'dol', strona: 'prawa', usztywniony: true };
      case 'dwuteowy': case 'dwuteowy_wyzszy': return { ksztalt: 'dwuteowy', h, bw, bg: bf, hg: hf, bd: bf, hd: hf, skosG: 0, skosD: 0 };
      case 'skrzynkowy': return { ksztalt: 'skrzynkowy', b: w[0], h, tw: w[2], tg: w[3], td: w[3], wspornik: 0 };
      default: throw new Error(klucz);
    }
  }

  /** Ugięcie dla G + 0,3Q z pełzaniem φ = 2: krzywizna silnika, całka z testu. */
  function ugiecie(model: Model, L: number, q: number): number {
    const o = odpowiedz(model, model.sekcje[0]!, 'dol', { rodzaj: 'liniowe', alfaE: (3 * 200_000) / model.beton.Ecm });
    const N = 200;
    let f = 0;
    for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) * L) / N;
      const M = ((q * x * (L - x)) / 2) * 1e6;
      f += ((krzywiznaSrednia(o, o.wRysie(M), { beta: 0.5, Mrys: M, epsCs: 0 }) * Math.min(x, L - x)) / 2) * (L / N) * 1e6;
    }
    return f;
  }

  const wiersze = (['6m', '12m'] as const).flatMap((s) => serie[s].filter((w) => w.klucz !== 'pierscieniowy').map((w) => [`${s} ${w.klucz}`, s, w] as const));
  it.each(wiersze)('%s', (_, s, w) => {
    const { L, G, Q, n, fi, y } = zalozenia[s];
    const As = (n * Math.PI * fi ** 2) / 4;
    const strzemiona = { Asw: 2 * 16 * Math.PI, Asw1: 16 * Math.PI, rozstaw: 150 };
    const P = przekrojWiersza(w);
    const { model, sekcja } = przekrojTestowy(P, { dol: [{ As, y }], strzemiona });
    const g = model.geometria;
    const qk = 25e-6 * w.A! + G + Q;
    const [M, V] = [(qk * L * L) / 8, (qk * L) / 2];
    const alfaE = 200_000 / model.beton.Ecm;
    const przed = stanPrzekroju(model, sekcja, M, { rodzaj: 'liniowe', alfaE }, false);
    const po = stanPrzekroju(model, sekcja, M, { rodzaj: 'liniowe', alfaE }, true);
    const zginanie = nosnoscZginania(model, sekcja, 'dol');
    const v = nosnoscScinania(model, sekcja, { VEd: 1, MEd: 1, TEd: 0 });
    const tau = naprezeniaStyczne(model, sekcja, { M, V, T: 0 }, false).najwieksze;
    // Przy skręcaniu tabela bierze oś pręta 30 + 8 + φ/2 od krawędzi, a półki mają takie same strzemiona jak środnik.
    const c = 38 + fi / 2;
    const t = przekrojTestowy(P, { dol: [{ As: 1e5, y: c }], gora: [{ As: 1e5, y: P.h - c }], strzemiona, polki: { srednica: 8, rozstaw: 150, zamkniete: true } });
    const policzone: Record<string, number> = {
      A: g.A, yc: g.yc, I: g.I, Mcr: odpowiedz(model, sekcja, 'dol', { rodzaj: 'obliczeniowe' }).Mcr / 1e6,
      sigma_dol_I: przed.beton[0]!.sigma, sigma_gora_I: przed.beton.at(-1)!.sigma, x_I: P.h - przed.yOsi!,
      x_II: P.h - po.yOsi!, sigma_c_II: -po.beton.at(-1)!.sigma, sigma_s_II: po.prety[0]!.sigma,
      tau_max_I: tau.tau, y_tau_max: tau.y, tau_II: naprezeniaStyczne(model, sekcja, { M, V, T: 0 }, true).najwieksze.tau,
      d: zginanie.d, MRd: zginanie.MRd, x_ULS: zginanie.x, z: zginanie.z, bw: g.bw, VRdc: v.VRdc, VRds: v.VRds,
      VRdmax: (v.VRdmax * (v.cotTheta + 1 / v.cotTheta)) / 2,
      TRdmax: nosnoscSkrecania(t.model, t.sekcja, 1).TRdmax, TRd: nosnoscSkrecania(t.model, t.sekcja, 2).TRd,
      ugiecie: ugiecie(model, L, 25e-6 * w.A! + G + 0.3 * Q),
      As_min: minimumPodluzne(model, sekcja, 'dol').min,
    };
    // Tabela bierze dla trapezu b_t = szerokość spodu. Norma każe wziąć średnią szerokość strefy rozciąganej, która jest większa.
    if (P.ksztalt === 'trapezowy') {
      expect(policzone.As_min! / w.As_min!).toBeCloseTo((P.bd + ((P.bg - P.bd) * g.yc) / P.h / 2) / P.bd, 4);
      delete policzone.As_min;
    }
    for (const [k, wartosc] of Object.entries(policzone)) {
      expect(Math.abs(wartosc / w[k]! - 1) * 100, `${k}: ${wartosc} zamiast ${w[k]}`).toBeLessThan(0.2);
    }
  });
});

it('rozmieszczenie prętów w skrzynce dzieli je na obie ścianki, a w płycie na całą szerokość', () => {
  const p = projektZ(PRZEKROJE_DOMYSLNE.skrzynkowy, 'srodnik');
  p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
  const z = (zasieg: 'srodnik' | 'polka') => rozmiescPrety({ ...p, zbrojenie: { ...p.zbrojenie, prety: [{ ...p.zbrojenie.prety[0]!, zasieg }] } })[0]!.map((q) => q.z);
  // Skrzynka 600 mm, ścianki 150: od lica 25 + 8 + 10 = 43 mm.
  expect(z('srodnik')).toEqual([-257, -193, 193, 257]);
  expect(z('polka').map(Math.round)).toEqual([-257, -86, 86, 257]);
});

it('strzemiona skrzynki liczą się w obu ściankach, a do skręcania wszystkie ramiona jednej', () => {
  const strzemiona = (przekroj: Przekroj) => zbudujModel({ ...nowyProjekt(), przekroj }).sekcje[0]!.strzemiona!;
  const ramie = 16 * Math.PI;
  expect(strzemiona(PRZEKROJE_DOMYSLNE.dwuteowy)).toMatchObject({ Asw: 2 * ramie, Asw1: ramie });
  expect(strzemiona(PRZEKROJE_DOMYSLNE.skrzynkowy)).toMatchObject({ Asw: 4 * ramie, Asw1: 2 * ramie });
});
