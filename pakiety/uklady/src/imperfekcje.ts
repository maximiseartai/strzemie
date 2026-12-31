/**
 * Przechył całej ramy, 5.2(5), (6) i (8). Zamiast krzywić konstrukcję, w każdym węźle stawia się siłę poziomą θ·N: słup odchylony od pionu
 * o kąt θ oddaje na swojej głowicy tyle siły w poziomie, a u podstawy tyle samo w drugą stronę.
 */
import { Z_MECHANIKI, type Krok } from '@strzemie/silnik';
import { jestSlupem } from './dlugosc.ts';
import { maBeton } from './material-preta.ts';
import type { UstawieniaObwiedni } from './schemat.ts';
import { tex } from './kroki/zapis.ts';
import type { Model } from './model.ts';
import { sredniaN, silyPodluzne } from './statyka/podzial.ts';
import type { RozlozoneObciazenia } from './statyka/obciazenia.ts';
import { przygotuj, rozwiazUklad, type Stan } from './statyka/rozwiaz.ts';
import { zlozStany, type Policzony } from './wyniki.ts';

export interface Przechyl {
  /** `zajecia` = 1/200 bez zmniejszania za wysokość i liczbę słupów. */
  sposob: NonNullable<UstawieniaObwiedni['przechyl']>;
  /** Kąt, rad, i jego składniki. */
  theta: number;
  alfaH: number;
  alfaM: number;
  /** Wysokość ramy, m, i ile słupów stoi obok siebie. */
  H: number;
  m: number;
}

const THETA_0 = 1 / 200;

/** null = w układzie nie ma słupów. */
export function przechylRamy({ prety, wezly }: Model, sposob: Przechyl['sposob'] = 'norma'): Przechyl | null {
  const slupy = prety.filter(jestSlupem).map((p) => [wezly[p.od]!.y, wezly[p.do]!.y].sort((a, b) => a - b) as [number, number]);
  if (slupy.length === 0) return null;
  const H = Math.max(...slupy.map((s) => s[1])) - Math.min(...slupy.map((s) => s[0]));
  const m = Math.max(...slupy.map(([a, b]) => slupy.filter(([c, d]) => c < (a + b) / 2 && (a + b) / 2 < d).length));
  const alfaH = Math.min(1, Math.max(2 / 3, 2 / Math.sqrt(H)));
  const alfaM = Math.sqrt(0.5 * (1 + 1 / m));
  return { sposob, theta: sposob === 'norma' ? THETA_0 * alfaH * alfaM : THETA_0, alfaH, alfaM, H, m };
}

/** Siły poziome w węzłach, kN, w stronę dodatniej osi. Po jednej na węzeł. @param N średnia siła w każdym pręcie, dodatnia = rozciąganie */
export function silyPrzechylu({ prety, wezly }: Model, { theta }: Przechyl, N: ArrayLike<number>): Float64Array {
  const H = new Float64Array(wezly.length);
  for (const p of prety) {
    if (!jestSlupem(p)) continue;
    const [gora, dol] = wezly[p.od]!.y > wezly[p.do]!.y ? [p.od, p.do] : [p.do, p.od];
    H[gora]! -= theta * N[p.nr]!;
    H[dol]! += theta * N[p.nr]!;
  }
  return H;
}

/** Odpowiedź układu na przechył w stronę dodatniej osi, osobno od sił każdego przypadku, więc wolno ją mnożyć razem z nim. */
export function stanyPrzechylu(wynik: Policzony, przechyl: Przechyl, os: 'x' | 'z'): Stan[] {
  const { model, obciazenia: { granice }, stany, przedzialy } = wynik;
  const kierunek = os === 'x' ? 0 : 2;
  const obciazenia: RozlozoneObciazenia = {
    granice, pominiete: [],
    przypadki: stany.map(({ W }) => {
      const N = silyPodluzne(granice, przedzialy, W).map((s, nr) => sredniaN(granice[nr]!, s));
      const wezly = new Float64Array(6 * model.wezly.length);
      silyPrzechylu(model, przechyl, N).forEach((H, w) => {
        const osie = model.osieWezlow[w];
        for (let k = 0; k < 3; k++) wezly[6 * w + k] = H * (osie ? osie[3 * k + kierunek]! : Number(k === kierunek));
      });
      return { prety: model.prety.map(() => null), wezly, ruchPodpor: null };
    }),
  };
  return rozwiazUklad(przygotuj(model), obciazenia).stany;
}

/** Kroki dla ekranu: kąt i siła w każdym węźle, w którym nie stoi podpora. */
export function krokiPrzechylu(wynik: Policzony, p: Przechyl, mnozniki: readonly number[]): { kroki: Krok[]; sily: { wezel: string; H: number }[] } {
  const { model, obciazenia: { granice }, przedzialy } = wynik;
  const zelbet = maBeton(model.uklad);
  const wgZelbetu = (punkt: string) => (zelbet ? { punkt, norma: 'EC2-1-1:2008' } as const : Z_MECHANIKI);
  const N = silyPodluzne(granice, przedzialy, zlozStany(wynik.stany, mnozniki).W).map((s, nr) => sredniaN(granice[nr]!, s));
  const H = silyPrzechylu(model, p, N);
  const skala = Math.max(...H.map(Math.abs), 1e-9);
  const sily = model.wezly.flatMap((w, i) => (w.podpora || Math.abs(H[i]!) < 1e-6 * skala ? [] : [{ wezel: w.id, H: H[i]! }]));
  return {
    sily,
    kroki: [{
      symbol: String.raw`\theta_i`, nazwa: 'Przechył ramy', ...wgZelbetu('5.2(5) (5.1)'), jednostka: '‰', wynik: p.theta * 1e3,
      ...(p.sposob === 'norma' ? {
        opis: `Wysokość ramy: ${tex(p.H).replace('{,}', ',')} m, słupów obok siebie: ${p.m}. Im rama jest wyższa i im więcej ma słupów, tym mniej prawdopodobne, że wszystkie wyjdą krzywo w tę samą stronę.`,
        wzor: String.raw`\theta_i = \frac{1}{200} \cdot \frac{2}{\sqrt{l}} \cdot \sqrt{0{,}5 \cdot \left(1 + \frac{1}{m}\right)}`, podstawienie: String.raw`\frac{1}{200} \cdot ${tex(p.alfaH, 3)} \cdot ${tex(p.alfaM, 3)}`,
      } : {
        opis: `Pełna odchyłka bez zmniejszania, jak na zajęciach. ${zelbet ? 'Norma pozwala przyjąć tu' : 'Zmniejszona byłaby'} 1/${Math.round(1 / (THETA_0 * p.alfaH * p.alfaM))}, bo rama ma ${tex(p.H).replace('{,}', ',')} m wysokości i ${p.m} słupy obok siebie.`,
        wzor: String.raw`\theta_i = \theta_0`, podstawienie: String.raw`\frac{1}{200}`,
      }),
    }, ...sily.map(({ wezel, H: h }): Krok => ({
      symbol: 'H_i', nazwa: `Siła pozioma w węźle ${wezel}`, ...wgZelbetu('5.2(8) (5.4)'), jednostka: 'kN', wynik: h, opis: 'Różnica sił w słupie pod węzłem i nad nim razy przechył. Działa razem z wiatrem, w tę samą stronę.',
      wzor: String.raw`H_i = \theta_i \cdot (N_b - N_a)`, podstawienie: String.raw`${tex(p.theta, 5)} \cdot ${tex(h / p.theta)}`,
    }))],
  };
}
