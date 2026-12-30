/** Naprężenia w narożach, przekrój przez rysę, rysy i ugięcia przy zginaniu ukośnym. Podręczniki Hibbelera, Hearna, AGH i tabela 4.5 z research/17. */
import { describe, expect, it } from 'vitest';
import { projektStartowy, type Projekt, type Przekroj } from '../src/index.ts';
import { odSil, podatnosc, szukajRownowagi } from '../src/przekroj/ukosnie.ts';
import { przekrojUkosny } from '../src/sgn/ukosnie.ts';
import { stalLiniowa } from '../src/sgu/rownowaga.ts';
import { katOsi } from '../src/sgu/stan-ukosny.ts';
import { liniowe, policz, sila, swobodna } from './pomoc.ts';
import { max, modelZ, przyklad, wKierunku, zgodne } from './przestrzen-pomoc.ts';

const RAD = Math.PI / 180;

/** Przekrój jednorodny pod N (kN) i momentami (kNm): naprężenie w dowolnym punkcie i kąt osi obojętnej. */
function jednorodny(przekroj: Przekroj, { N = 0, M, Mbok = 0 }: { N?: number; M: number; Mbok?: number }) {
  const g = modelZ(przekroj).geometria;
  const s = odSil(podatnosc(Float64Array.of(g.A, 0, 0, g.I, g.D, g.Ibok), false), N * 1e3, -M * 1e6, Mbok * 1e6);
  return { g, s, sigma: (y: number, z: number) => s.e0 + s.ky * (y - g.yc) + s.kz * (z - g.zc), kat: Math.abs(katOsi(s.ky, s.kz)) };
}
/** Kątownik z ramieniem poziomym na górze i pionowym od z = 0, tak jak w podręcznikach. */
const katownik = (h: number, b: number, t: number, M: number) => {
  const r = jednorodny({ ksztalt: 'katowy', bw: t, h, bf: b, hf: t, polka: 'gora', strona: 'prawa', usztywniony: false }, { M });
  return { ...r, sigma: (y: number, z: number) => r.sigma(y, z - t / 2) };
};
/** Zależnie od źródła kąt liczy się od jednej albo drugiej osi. */
const ostry = (kat: number) => Math.min(kat, 180 - kat);

describe('naprężenia w narożach przekroju bez rys', () => {
  it('prostokąty: Hibbeler 6.15, Politechnika Gdańska, Hearn 1.1 i P1.1', () => {
    const { w: hib } = przyklad('NU-HIB-6.15');
    const a = jednorodny({ ksztalt: 'prostokat', b: 200, h: 400 }, { M: 7.2, Mbok: 9.6 });
    expect([a.sigma(0, -100), a.sigma(400, -100), a.sigma(400, 100), a.sigma(0, 100)].map((v) => +v.toFixed(3)).sort((x, y) => x - y))
      .toEqual([hib['sigma_2'], hib['sigma_3'], hib['sigma_1'], hib['sigma_4']]);
    zgodne(ostry(a.kat), hib['kat_osi']!, 0.1);

    const { w: pg } = przyklad('NU-PG-30');
    const b = jednorodny({ ksztalt: 'prostokat', b: 180, h: 240 }, { M: 10 * Math.cos(30 * RAD), Mbok: 10 * Math.sin(30 * RAD) });
    zgodne(b.sigma(0, 90), pg['sigma_A']!, 1);
    zgodne(Math.tan(b.kat * RAD), pg['nachylenie_osi']!, 1);

    const { w: he } = przyklad('NU-HE-1.1');
    zgodne(jednorodny({ ksztalt: 'prostokat', b: 50, h: 80 }, { M: he['M_pion']!, Mbok: he['M_bok']! }).sigma(0, 25), he['sigma_max']!, 0.1);
    const M = (0.5 * 9) / 8;
    zgodne(jednorodny({ ksztalt: 'prostokat', b: 50, h: 75 }, { M: M * Math.cos(20 * RAD), Mbok: M * Math.sin(20 * RAD) }).sigma(0, 25), przyklad('NU-HE-P1.1').w['sigma_max']!, 0.5);
  });

  it('dwuteownik pochylony o 30° ma 4,4 raza większe naprężenie, Hearn P1.2', () => {
    const { w } = przyklad('NU-HE-P1.2');
    const I: Przekroj = { ksztalt: 'dwuteowy', h: 240, bw: 12, bg: 100, hg: 20, bd: 100, hd: 20, skosG: 0, skosD: 0 };
    zgodne(jednorodny(I, { M: 1.95 }).sigma(0, 50), w['sigma_0']!, 0.5);
    zgodne(jednorodny(I, { M: 1.95 * Math.cos(30 * RAD), Mbok: 1.95 * Math.sin(30 * RAD) }).sigma(0, 50), w['sigma_30']!, 0.5);
  });

  it('kątowniki: AGH, Hearn 1.2, P1.3 i P1.4 oraz trzy z Strength of Materials', () => {
    const agh = przyklad('UK-AGH-katownik');
    const a = katownik(120, 120, 10, agh.d('M'));
    for (const [punkt, [y, z]] of Object.entries(agh.d<Record<string, [number, number]>>('punkty'))) zgodne(a.sigma(y, z), agh.w[`sigma_${punkt}`]!, 0.1, punkt);

    const { w } = przyklad('NU-HE-1.2');
    const b = katownik(127, 76, 13, -12);
    // Źródło zaokrągla środek ciężkości do milimetra, stąd do 4%.
    ([['sigma_A', 114, 76], ['sigma_B', 127, 0], ['sigma_C', 0, 13]] as const).forEach(([n, y, z]) => zgodne(b.sigma(y, z), w[n]!, 4.1, n));
    zgodne(ostry(b.kat), w['kat_osi']!, 0.5);

    const p13 = przyklad('NU-HE-P1.3').w;
    const c = katownik(75, 75, 12, -3);
    zgodne(c.sigma(75, 0), p13['sigma_A']!, 0.5);
    zgodne(Math.abs(c.sigma(75, 75)), p13['sigma_B']!, 0.5);
    zgodne(c.sigma(0, 0), p13['sigma_C']!, 0.5);

    // Decydują naroża, których źródła często nie sprawdzają, dlatego program sprawdza wszystkie wierzchołki.
    const p14 = przyklad('NU-HE-P1.4').w;
    const e = katownik(150, 100, 12, -10);
    const wszystkie = e.g.obrys.map((q) => e.sigma(q.y, q.z + 6));
    zgodne(max(wszystkie), p14['sigma_max']!, 0.5);
    zgodne(-max(wszystkie.map((v) => -v)), p14['sigma_min']!, 0.5);

    for (const id of ['NU-SM-6x6', 'NU-SM-8x6', 'NU-SM-7x4']) {
      const { d, w: q } = przyklad(id);
      const [h, bf, t] = [d('h_cal'), d('b_cal'), d('t_cal')].map((v) => (v as number) * 25.4) as [number, number, number];
      const r = katownik(h, bf, t, (d('M_funt_cal') * 112.985) / 1e6);
      zgodne(r.sigma(0, 0), q['sigma_koniec']!, 1, id);
      zgodne(r.sigma(h, 0), q['sigma_naroze']!, 1, id);
    }
  });

  it('słup ściskany mimośrodowo w obu kierunkach, MI-CC-12.2', () => {
    const { d, w } = przyklad('MI-CC-12.2');
    const N = d('N');
    const r = jednorodny({ ksztalt: 'prostokat', b: d('b'), h: d('h') }, { N, M: (-N * d('e_h')) / 1e3, Mbok: (-N * d('e_b')) / 1e3 });
    zgodne(r.sigma(2000, -1500), w['sigma_min']!, 0.2);
    // 0,00833 to różnica dwóch dużych liczb, a źródło podaje 0,008.
    zgodne(r.sigma(0, 1500), w['sigma_max']!, 4.2);
  });
});

describe('przekrój przez rysę', () => {
  it('tabela 4.5 z research/17: naprężenie prętów i betonu w narożu, M = 100 kNm pod kątem od 0 do 30°', () => {
    const { model } = policz(projektStartowy());
    const p = przekrojUkosny(model, model.sekcje[0]!);
    const E = 11_000;
    const o = szukajRownowagi(p, { rodzaj: 'liniowe', E }, stalLiniowa(200_000), false);
    for (const [kat, stal, beton, ugiecie] of [[0, 201, 7.9, 0], [5, 229, 9.9, 19], [10, 258, 11.8, 35], [20, 330, 15.1, 59], [30, 421, 17.2, 74]] as const) {
      const sily = { N: 0, M: 100e6 * Math.cos(kat * RAD), Mbok: 100e6 * Math.sin(kat * RAD) };
      const s = o(sily, { e0: 0, ky: -sily.M / (E * p.I), kz: sily.Mbok / (E * p.Ibok) })!;
      const eps = (y: number, z: number) => s.e0 + s.ky * y + s.kz * z;
      zgodne(max(p.prety.map((q) => 200_000 * eps(q.y, q.z))), stal, 0.5, `${kat}° stal`);
      zgodne(-E * eps(250, -150), beton, 1, `${kat}° beton`);
      expect(Math.atan2(s.kz, -s.ky) / RAD, `${kat}° ugięcie`).toBeCloseTo(ugiecie, -0.5);
      // Równowaga policzona z naprężeń prętów i betonu na gęstej siatce, bez twierdzenia Greena.
      const n = 400;
      let [N, M] = [0, 0];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const [y, z] = [-250 + ((i + 0.5) * 500) / n, -150 + ((j + 0.5) * 300) / n];
        const f = (Math.min(0, E * eps(y, z)) * 150_000) / n / n;
        N += f;
        M -= f * y;
      }
      for (const q of p.prety) { const e = eps(q.y, q.z); const f = q.As * (200_000 * e - Math.min(0, E * e)); N += f; M -= f * q.y; }
      expect(Math.abs(N)).toBeLessThan(50);
      zgodne(M, sily.M, 0.05);
    }
  });
});

describe('wyniki całej belki', () => {
  const ukosna = (kat: number, zmien: (p: Projekt) => void = () => {}) =>
    policz(swobodna(6, [wKierunku(liniowe('g', 'G', 18, 0, 6), { kat })], (p) => { p.przekroj = { ksztalt: 'prostokat', b: 300, h: 500 }; zmien(p); }));

  it('ukośna belka ma rysy na boku, a ugięcie jest wypadkową obu składowych i porównujemy je z L/250', () => {
    const { analiza, jedno } = ukosna(30);
    const stan = analiza.stany.quasiStala;
    const i = Math.floor(analiza.x.length / 2);
    expect(stan.bok!.rysaPrzod[i]!).toBeGreaterThan(0);
    expect(stan.bok!.rysaTyl[i]!).toBe(0);
    const u = jedno('sgu-ugiecie-1');
    zgodne(u.wartosc, max(stan.ugiecie.map((v, k) => Math.hypot(v, stan.bok!.ugiecie[k]!))), 1);
    zgodne(u.granica, 6000 / 250, 1e-6);
    expect(stan.bok!.ugiecie[i]!).toBeGreaterThan(stan.ugiecie[i]!);
  });

  it('pręty z boku zwężają rysę w połowie wysokości, bo bez nich obowiązuje rozstaw (7.14)', () => {
    const bezBocznych = ukosna(45);
    const zBocznymi = ukosna(45, (p) => { p.zbrojenie.prety.push({ id: 'b', polozenie: 'bok', warstwa: 1, liczba: 3, srednica: 12, odX: 0, doX: 6 }); });
    const rysa = (r: typeof bezBocznych) => max(r.analiza.stany.quasiStala.bok!.rysaPrzod);
    expect(rysa(zBocznymi)).toBeLessThan(0.8 * rysa(bezBocznych));
  });

  it('obie składowe siły pomnożone przez tę samą liczbę dają w belce bez rys ugięcie i naprężenie pomnożone przez nią', () => {
    const s = (P: number) => policz(swobodna(4, [wKierunku(sila('P', 'G', 2, P), { kat: 35 })])).analiza.stany.quasiStala;
    const [a, b] = [s(2), s(4)];
    const i = Math.floor(a.ugiecie.length / 2);
    zgodne(b.bok!.ugiecie[i]! / a.bok!.ugiecie[i]!, 2, 0.01);
    zgodne(b.ugiecie[i]! / a.ugiecie[i]!, 2, 0.01);
  });
});
