/**
 * Jak szybko wynik zbliża się do rozwiązania zamkniętego, gdy boki trójkątów skracają się dwa razy. `npx tsx weryfikacja/powierzchnie/zbieznosc.ts`
 * Tabele do docs/POWIERZCHNIE.md. Progi, których pilnują testy, są w pakiety/powierzchnie/testy.
 */
import { policz, stanPlyty, wPunkciePlyty, zaleznoscOdSiatki, type Plyta, type Tarcza } from '../../pakiety/powierzchnie/src/index.ts';
import { kolejnoscWezlow, rozloz, ruchyOd } from '../../pakiety/powierzchnie/src/mes/rownania.ts';
import { calkujPoBokach, macierzeElementow, naprezenia, NA_ELEMENT, ruchyElementow, RUCHOW } from '../../pakiety/powierzchnie/src/mes/tarcza.ts';
import { zbudujSiatke, type Siatka } from '../../pakiety/powierzchnie/src/siatka/index.ts';
import { kirsch, plyta, prostokat, tarcza } from '../../pakiety/powierzchnie/testy/pomoc.ts';

const [E, ni] = [3e7, 0.2];
type Pole = (x: number, y: number) => readonly [number, number, number];

/** Ściana obciążona na brzegu dokładnie tak, jak podaje pole naprężeń. */
function zBrzegu(s: Siatka, pole: Pole, oparte: readonly (readonly [number, number])[]): { sigma: Float64Array; energia: number } {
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
  const u = ruchyOd(rozloz(kolejnoscWezlow(s, true), RUCHOW, zablokowane, elementy, NA_ELEMENT, macierzeElementow(s, { E, ni, t: 1 }), [])!, f);
  return { sigma: naprezenia(s, { E, ni, t: 1 }, u), energia: f.reduce((suma, v, i) => suma + (v * u[i]!) / 2, 0) };
}

function sredni(s: Siatka, sigma: Float64Array, pole: Pole): number {
  let [roznica, calosc] = [0, 0];
  for (let i = 0; i < s.x.length; i++) pole(s.x[i]!, s.y[i]!).forEach((v, k) => { roznica += (sigma[3 * i + k]! - v) ** 2; calosc += v * v; });
  return Math.sqrt(roznica / calosc);
}

/** Wypisuje błędy na kolejnych siatkach i rząd między nimi. */
function tabela(nazwa: string, kolumny: readonly string[], licz: (gestosc: number) => { trojkatow: number; bledy: number[] }, gestosci: readonly number[]): void {
  console.log(`\n${nazwa}\n| trójkątów | ${kolumny.map((k) => `${k} | rząd`).join(' | ')} |`);
  let poprzednie: number[] | null = null;
  for (const g of gestosci) {
    const { trojkatow, bledy } = licz(g);
    console.log(`| ${trojkatow} | ${bledy.map((b, i) => `${(100 * b).toPrecision(2)}% | ${poprzednie ? Math.log2(poprzednie[i]! / b).toFixed(1) : ''}`).join(' | ')} |`);
    poprzednie = bledy;
  }
}

const sciana = (v: Partial<Tarcza>, g: number) => zbudujSiatke(tarcza({ obrys: prostokat(1, 1), podpory: [], obciazenia: [], ...v }), g);

{
  const [L, h, P, I] = [4, 1, 100, 1 / 12];
  const pole: Pole = (x, y) => [(P * (L - x) * (y - h / 2)) / I, 0, (-P / (2 * I)) * (h * h / 4 - (y - h / 2) ** 2)];
  const energia = (P * P * L ** 3) / (6 * E * I) + (1.2 * P * P * L * 2 * (1 + ni)) / (2 * E * h);
  tabela('Wspornik Timoszenki 4 × 1 m', ['energia, czyli ugięcie pod siłą', 'naprężenia'], (g) => {
    const s = sciana({ obrys: prostokat(L, h) }, g);
    const w = zBrzegu(s, pole, [[0, 0], [L, 0]]);
    return { trojkatow: s.trojkaty.length / 3, bledy: [Math.abs(w.energia / energia - 1), sredni(s, w.sigma, pole)] };
  }, [0.25, 0.5, 1, 2]);
}
{
  const [r, B] = [0.5, 2];
  const pole: Pole = (x, y) => kirsch({ x, y }, r, 100);
  tabela('Otwór Kirscha, promień 0,5 m w kwadracie 4 × 4 m', ['naprężenia', 'szczyt 3σ na brzegu otworu'], (g) => {
    const s = sciana({ obrys: [{ id: 'dol', x: -B, y: -B }, { id: 'prawa', x: B, y: -B }, { id: 'gora', x: B, y: B }, { id: 'lewa', x: -B, y: B }], otwory: [{ id: 'O', ksztalt: 'kolo', x: 0, y: 0, r }] }, g);
    const { sigma } = zBrzegu(s, pole, [[-B, -B], [B, -B]]);
    return { trojkatow: s.trojkaty.length / 3, bledy: [sredni(s, sigma, pole), Math.abs(Math.max(...Array.from(s.x, (_, i) => sigma[3 * i]!)) / 300 - 1)] };
  }, [0.5, 1, 2, 4]);
}

const krawedzie = (obrot: 'wolny' | 'zablokowany'): Plyta['podpory'] => (['dol', 'prawa', 'gora', 'lewa'] as const).map((krawedz) => ({ id: krawedz, rodzaj: 'krawedz', krawedz, ugiecie: 'zablokowany', obrot }));
const kwadrat = (poisson: number, obrot: 'wolny' | 'zablokowany', v: Partial<Plyta> = {}) => plyta({ obrys: prostokat(6, 6), podpory: krawedzie(obrot), materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25, poisson }, obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 10 }], ...v });

/** Moment i ugięcie w środku płyty Naviera i siła w narożu, gdy bok, q i D są równe 1. */
function navier(poisson: number): { w: number; M: number; R: number } {
  let [w, M, R] = [0, 0, 0];
  for (let m = 1; m < 400; m += 2) for (let n = 1; n < 400; n += 2) {
    const c = 16 / (Math.PI ** 6 * m * n * (m * m + n * n) ** 2);
    const znak = (m + n) % 4 === 2 ? 1 : -1;
    w += znak * c;
    M += znak * c * Math.PI ** 2 * (m * m + poisson * n * n);
    R += 2 * c * (1 - poisson) * Math.PI ** 2 * m * n;
  }
  return { w, M, R };
}
for (const poisson of [0, 0.3]) {
  const d = navier(poisson);
  tabela(`Płyta Naviera, ν = ${poisson}: w = ${d.w.toFixed(5)}, M = ${d.M.toFixed(4)}, naroże ${d.R.toFixed(4)}`, ['ugięcie', 'moment w środku', 'siła w narożu'], (gestosc) => {
    const w = policz(kwadrat(poisson, 'wolny'), { gestosc });
    if (!w.ok) throw new Error();
    const s = stanPlyty(w, [1]);
    const v = wPunkciePlyty(w, s, { x: 3, y: 3 })!;
    const naroze = s.naroza.reduce((a, n) => a + n.R / s.naroza.length, 0);
    return { trojkatow: w.siatka.trojkaty.length / 3, bledy: [Math.abs((v.ugiecie * w.sztywnosc.D) / (1000 * 10 * 6 ** 4) / d.w - 1), Math.abs(v.Mx / 360 / d.M - 1), Math.abs(-naroze / 360 / d.R - 1)] };
  }, [0.25, 0.5, 1, 2]);
}
tabela('Płyta utwierdzona, ν = 0,3: w = 0,00126532, M w środku 0,0229051, na krawędzi −0,0513338', ['ugięcie', 'moment w środku', 'moment na krawędzi'], (gestosc) => {
  // Wartości dokładne z szeregów: arXiv:1001.3016, tablice 5a i 5b. https://arxiv.org/abs/1001.3016
  const w = policz(kwadrat(0.3, 'zablokowany'), { gestosc });
  if (!w.ok) throw new Error();
  const s = stanPlyty(w, [1]);
  const v = wPunkciePlyty(w, s, { x: 3, y: 3 })!;
  return { trojkatow: w.siatka.trojkaty.length / 3, bledy: [Math.abs((v.ugiecie * w.sztywnosc.D) / (1000 * 10 * 6 ** 4) / 0.00126532 - 1), Math.abs(v.Mx / 360 / 0.0229051 - 1), Math.abs(wPunkciePlyty(w, s, { x: 3, y: 0 })!.My / 360 / -0.0513338 - 1)] };
}, [0.25, 0.5, 1, 2]);

console.log('\nMoment pod siłą 100 kN w środku płyty 6 × 6 m, kNm/m');
for (const [nazwa, slad] of [['w punkcie', undefined], ['na śladzie 300 × 300 mm', { a: 300, b: 300 }]] as const) {
  const p = kwadrat(0.2, 'wolny', { obciazenia: [{ id: 'F', rodzaj: 'sila', przypadek: 'P', x: 3, y: 3, P: 100, ...(slad ? { slad } : {}) }] });
  console.log(`| ${nazwa} | ${zaleznoscOdSiatki(p, [1], { x: 3, y: 3 })!.map((v) => `${v.wartosc.toFixed(1)} (${v.trojkatow})`).join(' | ')} |`);
}
