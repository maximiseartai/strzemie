/**
 * Przebicie, 6.4. Słup wypycha ze stopy stożek betonu. Norma każe sprawdzić każdy obwód do 2d od lica: blisko słupa siła jest większa, ale
 * strome pęknięcie trudniej rozerwać, a dalej grunt pod stożkiem przejmuje coraz więcej siły. Najgorszy obwód leży gdzieś pośrodku.
 *
 * Obwód to prostokąt słupa odsunięty o `a`, z łukami w narożach. Część, która wychodzi poza stopę, nie pracuje. Długość i wskaźnik
 * wytrzymałości obwodu liczą się dokładnie z łuków i odcinków, a odpór wewnątrz niego z wielokąta o tym samym polu.
 */
import { tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { drugi, KIERUNKI_STOPY, type DaneStopy, type KierunekStopy, type WKierunkach } from './dane.ts';
import type { CiezarStopy, KombinacjaStopy } from './obciazenia.ts';
import { materialyStopy, odporNetto, podparcia, pretyStopy, type OdporNetto, type Podparcie } from './przekroje.ts';
import { momentyPola, przytnij, wartosc, type PunktRzutu } from './pole.ts';

/** Kawałek obwodu wewnątrz stopy: odcinek albo łuk o środku `s` i promieniu `r` między dwoma kątami od osi L. */
type Kawalek = { od: PunktRzutu; do: PunktRzutu } | { s: PunktRzutu; r: number; kat: readonly [number, number] };

interface Obwod {
  kawalki: Kawalek[];
  /** Długość części wewnątrz stopy, m, i jej środek ciężkości. */
  u: number;
  srodek: PunktRzutu;
  /** Czy cały obwód mieści się w stopie. */
  caly: boolean;
}

const EPS = 1e-9;

/** Obwód w odległości `a` od podparcia o środku `p`. */
function obwod({ stopa: { stopnie: [podstawa], przesuniecie: p } }: DaneStopy, { bok, promien }: Podparcie, a: number): Obwod {
  const [X, Y] = [podstawa!.L / 2, podstawa!.B / 2];
  const [cx, cy] = promien === null ? [bok.L / 2, bok.B / 2] : [0, 0];
  const r = a + (promien ?? 0);
  const kawalki: Kawalek[] = [];
  let caly = true;
  const odcinek = (od: PunktRzutu, kon: PunktRzutu, wSrodku: boolean, os: KierunekStopy, granica: number) => {
    if (Math.abs(od[os] - kon[os]) <= EPS) return;
    if (!wSrodku) { caly = false; return; }
    const utnij = (v: number) => Math.min(granica, Math.max(-granica, v));
    const [x, y] = [{ ...od, [os]: utnij(od[os]) }, { ...kon, [os]: utnij(kon[os]) }];
    if (x[os] !== od[os] || y[os] !== kon[os]) caly = false;
    if (Math.abs(x[os] - y[os]) > EPS) kawalki.push({ od: x, do: y });
  };
  for (const s of [1, -1] as const) {
    const y = p.B + s * (cy + r);
    odcinek({ L: p.L + s * cx, B: y }, { L: p.L - s * cx, B: y }, Math.abs(y) < Y - EPS, 'L', X);
    const x = p.L + s * (cx + r);
    odcinek({ L: x, B: p.B - s * cy }, { L: x, B: p.B + s * cy }, Math.abs(x) < X - EPS, 'B', Y);
  }
  if (r > 0) {
    for (const [sx, sy, poczatek] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, 1.5 * Math.PI]] as const) {
      const s = { L: p.L + sx * cx, B: p.B + sy * cy };
      // Kąt od osi L w stronę osi B, w ćwiartce skierowanej na zewnątrz.
      const [wx, wy] = [X - sx * s.L, Y - sy * s.B];
      const od = wx >= r - EPS ? 0 : Math.acos(Math.max(-1, wx / r));
      const kon = wy >= r - EPS ? Math.PI / 2 : Math.asin(Math.max(-1, wy / r));
      if (od > 0 || kon < Math.PI / 2) caly = false;
      if (kon - od <= EPS) continue;
      kawalki.push({ s, r, kat: sx * sy > 0 ? [poczatek + od, poczatek + kon] : [poczatek + Math.PI / 2 - kon, poczatek + Math.PI / 2 - od] });
    }
  }
  let [u, SL, SB] = [0, 0, 0];
  for (const k of kawalki) {
    if ('s' in k) {
      const [f, g] = k.kat;
      u += k.r * (g - f);
      SL += k.r * (k.s.L * (g - f) + k.r * (Math.sin(g) - Math.sin(f)));
      SB += k.r * (k.s.B * (g - f) - k.r * (Math.cos(g) - Math.cos(f)));
    } else {
      const l = Math.hypot(k.do.L - k.od.L, k.do.B - k.od.B);
      u += l;
      SL += (l * (k.od.L + k.do.L)) / 2;
      SB += (l * (k.od.B + k.do.B)) / 2;
    }
  }
  return { kawalki, u, srodek: u > 0 ? { L: SL / u, B: SB / u } : { ...p }, caly };
}

/** W = ∫|e|dl względem prostej przez `x0`, (6.40), m². */
function wskaznik(kawalki: readonly Kawalek[], os: KierunekStopy, x0: number): number {
  let W = 0;
  for (const k of kawalki) {
    if ('s' in k) {
      const [f, g] = k.kat;
      // Współrzędna na łuku to c + r·cos(kąt − faza). Znak zmienia się tam, gdzie przecina prostą.
      const faza = os === 'L' ? 0 : Math.PI / 2;
      const c = k.s[os] - x0;
      const F = (x: number) => k.r * (c * x + k.r * Math.sin(x - faza));
      const zera = Math.abs(c) < k.r ? [Math.acos(-c / k.r), -Math.acos(-c / k.r)].flatMap((z) => [z + faza, z + faza + 2 * Math.PI]).filter((z) => z > f && z < g) : [];
      const punkty = [f, ...zera.sort((a, b) => a - b), g];
      for (let i = 1; i < punkty.length; i++) W += Math.abs(F(punkty[i]!) - F(punkty[i - 1]!));
    } else {
      const [x, y] = [k.od[os] - x0, k.do[os] - x0];
      const l = Math.hypot(k.do.L - k.od.L, k.do.B - k.od.B);
      W += x * y >= 0 ? (l * Math.abs(x + y)) / 2 : (l * (x * x + y * y)) / (2 * Math.abs(x - y));
    }
  }
  return W;
}

/** Tyle boków zastępuje łuk w narożu: przy szukaniu najgorszego obwodu i w gotowym wyniku. */
const BOKI_SZUKANIA = 12;
const BOKI_LUKU = 40;

/** Pole wewnątrz obwodu, przycięte do stopy. */
function wnetrze({ stopa: { stopnie: [podstawa], przesuniecie: p } }: DaneStopy, { bok, promien }: Podparcie, a: number, boki: number): PunktRzutu[] {
  const [cx, cy] = promien === null ? [bok.L / 2, bok.B / 2] : [0, 0];
  const kat = Math.PI / 2 / boki;
  // Trochę większy promień, żeby wielokąt miał takie pole jak koło.
  const r = (a + (promien ?? 0)) * Math.sqrt(kat / Math.sin(kat));
  const punkty = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([sx, sy], c) =>
    Array.from({ length: r > 0 ? boki + 1 : 1 }, (_, i): PunktRzutu => {
      const f = (c * Math.PI) / 2 + i * kat;
      return { L: p.L + sx * cx + r * Math.cos(f), B: p.B + sy * cy + r * Math.sin(f) };
    }));
  const [X, Y] = [podstawa!.L / 2, podstawa!.B / 2];
  return [{ p0: X, L: 1, B: 0 }, { p0: X, L: -1, B: 0 }, { p0: Y, L: 0, B: 1 }, { p0: Y, L: 0, B: -1 }].reduce<PunktRzutu[]>(przytnij, punkty);
}

/** Tablica 6.1: jaka część momentu idzie w ścinanie. c1 to bok słupa w kierunku mimośrodu. */
const TABLICA_K = [[0.5, 0.45], [1, 0.6], [2, 0.7], [3, 0.8]] as const;
export function czescMomentu(c1: number, c2: number): number {
  const s = c1 / c2;
  for (let i = 1; i < TABLICA_K.length; i++) {
    const [[s0, k0], [s1, k1]] = [TABLICA_K[i - 1]!, TABLICA_K[i]!];
    if (s <= s1) return k0 + ((k1 - k0) * Math.max(0, s - s0)) / (s1 - s0);
  }
  return 0.8;
}

export interface ObwodPrzebicia {
  /** Odległość od lica, m. 0 = przy samym słupie. */
  a: number;
  /** Długość obwodu i pole wewnątrz, m i m². */
  u: number;
  A: number;
  caly: boolean;
  /** Odpór wewnątrz obwodu i to, co zostaje do przeniesienia przez beton, kN. */
  dV: number;
  VEdRed: number;
  /** Wskaźniki wytrzymałości obwodu, m², i momenty względem jego środka, kNm. */
  W: WKierunkach<number>;
  M: WKierunkach<number>;
  beta: number;
  vEd: number;
  vRd: number;
  wytezenie: number;
}

export interface PrzebicieStopy {
  podparcie: Podparcie;
  d: number;
  ro: number;
  k: number;
  vMin: number;
  /** Nośność na obwodzie w odległości 2d, MPa. */
  vRdc: number;
  vRdMax: number;
  lico: ObwodPrzebicia;
  /** Najgorszy obwód. null = nawet najbliższy wychodzi poza stopę. */
  krytyczny: ObwodPrzebicia | null;
  wytezenie: number;
}

interface Przygotowane {
  dane: DaneStopy;
  p: Podparcie;
  netto: OdporNetto;
  V: number;
  M: WKierunkach<number>;
  d: number;
  vRdc: number;
  vRdMax: number;
}

/** Naprężenie na jednym obwodzie, (6.48) do (6.51). */
function naObwodzie({ dane, p, netto, V, M, d, vRdc, vRdMax }: Przygotowane, a: number, boki = BOKI_LUKU): ObwodPrzebicia {
  const o = obwod(dane, p, a);
  const slup = dane.stopa.przesuniecie;
  const W = { L: wskaznik(o.kawalki, 'L', o.srodek.L), B: wskaznik(o.kawalki, 'B', o.srodek.B) };
  let [A, dV, MObwodu] = [0, 0, M];
  if (o.caly && netto.plaszczyzna) {
    // Całe pole jest symetryczne względem słupa, więc średni nacisk to nacisk pod jego środkiem.
    const { bok: { L, B }, promien: r } = p;
    A = r === null ? L * B + 2 * a * (L + B) + Math.PI * a * a : Math.PI * (r + a) ** 2;
    dV = A * wartosc(netto.plaszczyzna, slup);
  } else {
    const pole = wnetrze(dane, p, a, boki);
    const { R, M: grunt } = netto.na(pole);
    [A, dV] = [momentyPola(pole).A, R];
    // Wzór (6.51) bierze cały moment i jest dla całego obwodu. Z uciętego zostaje kawałek, a reszta momentu idzie w grunt wewnątrz, więc
    // tu liczymy z równowagi: to, co działa na wycięty stożek, względem środka tego, co zostało z obwodu.
    if (!o.caly) MObwodu = momentUcietego(M, V, slup, o.srodek, R, grunt);
  }
  // Przy licu 6.4.5(3) bierze całą siłę ze słupa.
  if (a === 0) dV = 0;
  const VEdRed = Math.max(0, V - dV);
  const odMomentu = KIERUNKI_STOPY.reduce((s, k) => s + (W[k] > 0 ? (udzial(p, k) * Math.abs(MObwodu[k])) / W[k] : 0), 0);
  const naMetr = o.u > 0 ? VEdRed / o.u + odMomentu : 0;
  const vEd = naMetr / d;
  const vRd = a === 0 ? vRdMax : (vRdc * 2 * d) / (a * 1e3);
  return { a, u: o.u, A, caly: o.caly, dV, VEdRed, W, M: MObwodu, beta: VEdRed > 0 ? (naMetr * o.u) / VEdRed : 1, vEd, vRd, wytezenie: vEd / vRd };
}

function momentUcietego(M: WKierunkach<number>, V: number, slup: PunktRzutu, srodek: PunktRzutu, R: number, grunt: WKierunkach<number>): WKierunkach<number> {
  const w = (k: KierunekStopy) => M[k] + V * (slup[k] - srodek[k]) - (grunt[k] - srodek[k] * R);
  return { L: w('L'), B: w('B') };
}

const udzial = ({ bok, promien }: Podparcie, k: KierunekStopy): number => (promien === null ? czescMomentu(bok[k], bok[drugi(k)]) : 0.6);

function przygotuj(dane: DaneStopy, ciezar: CiezarStopy, k: KombinacjaStopy, p: Podparcie) {
  const netto = odporNetto(dane, ciezar, k);
  if (!netto) return null;
  const prety = pretyStopy(dane);
  const { fcd, gammaC } = materialyStopy(dane, k.sytuacja);
  const { fck } = dane.beton;
  const dW = (q: KierunekStopy) => p.h - prety[q].a;
  const d = (dW('L') + dW('B')) / 2;
  const roW = (q: KierunekStopy) => prety[q].As / (dane.stopa.stopnie[0]![drugi(q)] * 1e3 * dW(q));
  const ro = Math.min(0.02, Math.sqrt(roW('L') * roW('B')));
  const kd = Math.min(2, 1 + Math.sqrt(200 / d));
  const vMin = 0.035 * kd ** 1.5 * Math.sqrt(fck);
  const vRdc = Math.max((0.18 / gammaC) * kd * Math.cbrt(100 * ro * fck), vMin);
  const { slup: { V }, MSlupa: M } = k.obliczeniowe;
  return { dane, p, netto, V, M, d, vRdc, vRdMax: 0.4 * 0.6 * (1 - fck / 250) * fcd, ro, k: kd, vMin, gammaC };
}

/** Jak daleko od lica sięga beton o grubości tego podparcia: 2d, a w stopie schodkowej do krawędzi stopnia, na którym stoi. */
export function najdalszyObwod({ stopa: { stopnie } }: DaneStopy, p: Podparcie, d: number): number {
  const stopien = stopnie[p.stopien]!;
  const doKrawedzi = p.stopien === 0 ? Infinity : Math.min((stopien.L - p.bok.L) / 2, (stopien.B - p.bok.B) / 2);
  return Math.min((2 * d) / 1e3, doKrawedzi);
}

const PODZIAL = 16;

/**
 * Obwody do przejrzenia, m od lica. Gdy obwód dochodzi do krawędzi stopy, traci naraz cały bok i naprężenie skacze, więc te miejsca też tu są.
 */
function miejscaPrzegladu({ stopa: { stopnie: [podstawa], przesuniecie } }: DaneStopy, { bok, promien }: Podparcie, amax: number): number[] {
  const doKrawedzi = KIERUNKI_STOPY.flatMap((k) => [1, -1].map((s) => podstawa![k] / 2 - s * przesuniecie[k] - (promien ?? bok[k] / 2) + 1e-6));
  return [...Array.from({ length: PODZIAL }, (_, i) => (amax * (i + 1)) / PODZIAL), ...doKrawedzi.filter((a) => a > 1e-3 && a < amax)].sort((a, b) => a - b);
}

/**
 * Przebicie przy jednym podparciu w jednej kombinacji. null = stopa się przewraca.
 * @param pomin wytężenie z innej kombinacji. Gdy ta jest wyraźnie lepsza, nie szukamy w niej dokładnego położenia obwodu.
 */
export function przebicieStopy(dane: DaneStopy, ciezar: CiezarStopy, k: KombinacjaStopy, p: Podparcie, slad?: Krok[], pomin = 0): PrzebicieStopy | null {
  const q = przygotuj(dane, ciezar, k, p);
  if (!q) return null;
  const lico = naObwodzie(q, 0);
  const amax = najdalszyObwod(dane, p, q.d);
  const lepszy = (a: ObwodPrzebicia, b: ObwodPrzebicia) => (b.u > 0 && b.wytezenie > a.wytezenie ? b : a);
  const przeglad = miejscaPrzegladu(dane, p, amax).map((a) => naObwodzie(q, a, BOKI_SZUKANIA)).filter((o) => o.u > 0);
  let naj = przeglad.length > 0 ? przeglad.reduce(lepszy) : null;
  if (naj && naj.wytezenie > 0.9 * pomin) {
    // Szczytów może być kilka, więc złoty podział robimy przy każdym, który ma szansę wygrać.
    const szczyt = (i: number) => [i - 1, i + 1].every((j) => przeglad[i]!.wytezenie >= (przeglad[j]?.wytezenie ?? 0));
    naj = przeglad.flatMap((o, i) => (szczyt(i) && o.wytezenie > 0.97 * naj!.wytezenie ? [i] : [])).map((i) => {
      const ZP = (Math.sqrt(5) - 1) / 2;
      let [x, y, z] = [przeglad[i - 1]?.a ?? 0, przeglad[i + 1]?.a ?? amax, przeglad[i]!];
      for (let i = 0; i < 9; i++) {
        const [s, w] = [naObwodzie(q, y - ZP * (y - x), BOKI_SZUKANIA), naObwodzie(q, x + ZP * (y - x), BOKI_SZUKANIA)];
        if (s.wytezenie >= w.wytezenie) y = w.a; else x = s.a;
        z = lepszy(lepszy(z, s), w);
      }
      return naObwodzie(q, z.a);
    }).reduce(lepszy);
  }
  const { d, ro, k: kd, vMin, vRdc, vRdMax } = q;
  const wynik = { podparcie: p, d, ro, k: kd, vMin, vRdc, vRdMax, lico, krytyczny: naj, wytezenie: Math.max(lico.wytezenie, naj?.wytezenie ?? 0) };
  if (slad) opisz(dane, wynik, q.gammaC, k.obliczeniowe.slup.V, slad);
  return wynik;
}

/** Ten sam rachunek na obwodzie, który wskazał użytkownik. `a` w m od lica. */
export function przebicieNaObwodzie(dane: DaneStopy, ciezar: CiezarStopy, k: KombinacjaStopy, a: number, p = podparcia(dane.stopa)[0]!): ObwodPrzebicia | null {
  const q = przygotuj(dane, ciezar, k, p);
  return q && naObwodzie(q, a);
}

/** Linia obwodu do narysowania, w kawałkach leżących w stopie. Łuk oddaje się punktami. */
export function liniaObwodu(dane: DaneStopy, a: number, p = podparcia(dane.stopa)[0]!): PunktRzutu[][] {
  return obwod(dane, p, a).kawalki.map((k) => {
    if (!('s' in k)) return [k.od, k.do];
    const [f, g] = k.kat;
    return Array.from({ length: BOKI_LUKU + 1 }, (_, i) => {
      const x = f + ((g - f) * i) / BOKI_LUKU;
      return { L: k.s.L + k.r * Math.cos(x), B: k.s.B + k.r * Math.sin(x) };
    });
  });
}

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt = ''): Krok =>
  ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

function opisz(dane: DaneStopy, r: PrzebicieStopy, gammaC: number, V: number, slad: Krok[]): void {
  const { fck } = dane.beton;
  const { podparcie: p, d, lico, krytyczny: o } = r;
  const kolo = p.promien !== null;
  const c = p.bok;
  slad.push(
    krok('d', 'Średnia wysokość użyteczna', 'Średnia z obu kierunków prętów.', d, 'mm', String.raw`d = \frac{d_L + d_B}{2}`, tex(d, 1), '6.4.2(1) (6.32)'),
    krok('u_0', 'Obwód przy licu', `${p.nazwa}, najkrótszy możliwy obwód.`, lico.u, 'm', kolo ? String.raw`u_0 = 2 \cdot \pi \cdot r` : 'u_0 = 2 \\cdot (c_L + c_B)', kolo ? String.raw`2 \cdot \pi \cdot ${t(p.promien!, 3)}` : String.raw`2 \cdot (${t(c.L, 3)} + ${t(c.B, 3)})`, '6.4.5(3)'),
    ...krokiMomentu(p, lico, 0, V),
    krok('v_{Ed,0}', 'Naprężenie przy licu', 'Cała siła ze słupa, bez odporu gruntu.', lico.vEd, 'MPa', String.raw`v_{Ed,0} = \frac{\beta \cdot V_{Ed}}{u_0 \cdot d}`, String.raw`\frac{${tex(lico.beta, 3)} \cdot ${tex(V, 1)}}{${tex(lico.u, 3)} \cdot ${tex(d, 1)}}`, '6.4.5(3) (6.53)'),
    krok('v_{Rd,max}', 'Nośność przy licu', 'Beton przy słupie miażdży się na ukos. Zależy tylko od klasy betonu.', r.vRdMax, 'MPa', String.raw`v_{Rd,max} = 0{,}4 \cdot 0{,}6 \cdot \left(1 - \frac{f_{ck}}{250}\right) \cdot f_{cd}`,
      String.raw`0{,}24 \cdot (1 - \frac{${t(fck)}}{250}) \cdot ${tex(r.vRdMax / (0.24 * (1 - fck / 250)), 2)}`, '6.4.5(3)'),
    krok('k', 'Wpływ grubości', 'Im grubsza stopa, tym mniejsze naprężenie przenosi beton.', r.k, '', String.raw`k = \min\left(1 + \sqrt{\frac{200}{d}}; 2\right)`, String.raw`\min(1 + \sqrt{\frac{200}{${tex(d, 1)}}}; 2)`, '6.4.4(1)'),
    krok(String.raw`\rho_l`, 'Stopień zbrojenia', 'Średnia geometryczna z obu kierunków.', 100 * r.ro, '%', String.raw`\rho_l = \sqrt{\rho_L \cdot \rho_B}`, tex(100 * r.ro, 3), '6.4.4(1)'),
    krok('v_{Rd,c}', 'Nośność betonu na przebicie', 'Bez zbrojenia na przebicie, na obwodzie w odległości 2d.', r.vRdc, 'MPa', String.raw`v_{Rd,c} = \max\big(\frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3}; 0{,}035 \cdot k^{1{,}5} \cdot \sqrt{f_{ck}}\big)`,
      String.raw`\max(\frac{0{,}18}{${t(gammaC)}} \cdot ${tex(r.k, 3)} \cdot (${tex(100 * r.ro, 3)} \cdot ${t(fck)})^{1/3}; ${tex(r.vMin, 3)})`, '6.4.4(1) (6.47)'),
  );
  if (!o) return;
  slad.push(
    krok('a', 'Najgorszy obwód', `Program sprawdza obwody od lica do 2d i bierze ten, w którym beton jest wykorzystany najbardziej. To ${tex((o.a * 1e3) / d, 2).replace('{,}', ',')}·d od lica.`, o.a, 'm', String.raw`\frac{v_{Ed}(a)}{v_{Rd}(a)} = \max,\quad 0 < a \le 2 \cdot d`, String.raw`${tex((o.a * 1e3) / d, 3)} \cdot ${tex(d / 1e3, 4)}`, '6.4.4(2)'),
    krok('u', 'Długość obwodu', o.caly ? 'Boki słupa i cztery ćwiartki koła, czyli razem pełne koło o promieniu a.' : 'Część obwodu wychodzi poza stopę, więc liczy się tylko to, co zostało w środku.', o.u, 'm', o.caly ? (kolo ? String.raw`u = 2 \cdot \pi \cdot (r + a)` : String.raw`u = 2 \cdot (c_L + c_B) + 2 \cdot \pi \cdot a`) : 'u',
      o.caly ? (kolo ? String.raw`2 \cdot \pi \cdot (${t(p.promien!, 3)} + ${tex(o.a, 3)})` : String.raw`2 \cdot (${t(c.L, 3)} + ${t(c.B, 3)}) + 2 \cdot \pi \cdot ${tex(o.a, 3)}`) : tex(o.u, 3), '6.4.2, rys. 6.13'),
    krok('A', 'Pole wewnątrz obwodu', 'Grunt pod tym polem podpiera stożek od spodu.', o.A, 'm²', o.caly && !kolo ? String.raw`A = c_L \cdot c_B + 2 \cdot a \cdot (c_L + c_B) + \pi \cdot a^2` : 'A',
      o.caly && !kolo ? String.raw`${t(c.L, 3)} \cdot ${t(c.B, 3)} + 2 \cdot ${tex(o.a, 3)} \cdot (${t(c.L, 3)} + ${t(c.B, 3)}) + \pi \cdot ${tex(o.a, 3)}^2` : tex(o.A, 3), '6.4.2'),
    krok(String.raw`\Delta V_{Ed}`, 'Odpór wewnątrz obwodu', 'Ta część siły idzie wprost w grunt i niczego nie przebija. Bez ciężaru stopy.', o.dV, 'kN', String.raw`\Delta V_{Ed} = \int_A (q - q_G)\,dA`, String.raw`${tex(o.A, 3)} \cdot ${tex(o.dV / o.A, 1)}`, '6.4.4(2)'),
    krok('V_{Ed,red}', 'Siła przebijająca', 'To, co zostaje betonowi na obwodzie.', o.VEdRed, 'kN', String.raw`V_{Ed,red} = V_{Ed} - \Delta V_{Ed}`, `${tex(V, 1)} - ${tex(o.dV, 1)}`, '6.4.4(2) (6.48)'),
    ...krokiMomentu(p, o, o.a, o.VEdRed),
    krok('v_{Ed}', 'Naprężenie na obwodzie', 'Siła podzielona przez obwód i wysokość, powiększona o wpływ momentu.', o.vEd, 'MPa', String.raw`v_{Ed} = \frac{\beta \cdot V_{Ed,red}}{u \cdot d}`, String.raw`\frac{${tex(o.beta, 3)} \cdot ${tex(o.VEdRed, 1)}}{${tex(o.u, 3)} \cdot ${tex(d, 1)}}`, '6.4.4(2) (6.51)'),
    krok('v_{Rd}', 'Nośność na tym obwodzie', 'Im bliżej słupa, tym bardziej stromo musiałby pęknąć beton, więc tym więcej przenosi.', o.vRd, 'MPa', String.raw`v_{Rd} = v_{Rd,c} \cdot \frac{2 \cdot d}{a}`, String.raw`${tex(r.vRdc, 3)} \cdot \frac{2 \cdot ${tex(d / 1e3, 4)}}{${tex(o.a, 3)}}`, '6.4.4(2) (6.50)'),
    krok(String.raw`\frac{v_{Ed}}{v_{Rd}}`, 'Wykorzystanie', o.wytezenie <= 1 ? 'Słup nie przebije stopy i zbrojenie na przebicie nie jest potrzebne.' : 'Słup przebije stopę. Podwyższ ją, bo to działa najmocniej.', 100 * o.wytezenie, '%', String.raw`v_{Ed} \le v_{Rd}`, String.raw`\frac{${tex(o.vEd, 3)}}{${tex(o.vRd, 3)}}`, '6.4.4(2)'),
  );
}

function krokiMomentu(p: Podparcie, o: ObwodPrzebicia, a: number, V: number): Krok[] {
  const czynne = KIERUNKI_STOPY.filter((k) => Math.abs(o.M[k]) > 1e-9);
  if (czynne.length === 0 || V <= 0) return [];
  const indeks = a === 0 ? '0' : '';
  return [
    ...czynne.map((k) => {
      const prosty = o.caly && p.promien === null;
      const [c1, c2, x] = [t(p.bok[k], 3), t(p.bok[drugi(k)], 3), tex(o.a, 3)];
      return krok(`W_{${indeks}${k}}`, `Wskaźnik obwodu, kierunek ${k}`, `Suma odległości kawałków obwodu od jego osi. Im dalej od osi leży obwód, tym mniej szkodzi mu moment.${prosty ? ` c₁ to bok słupa wzdłuż ${k}.` : ''}`, o.W[k], 'm²',
        // Przy samym licu a = 0, więc zostają dwa pierwsze wyrazy.
        prosty && o.a === 0 ? String.raw`W = \frac{c_1^2}{2} + c_1 \cdot c_2` : prosty ? String.raw`W = \frac{c_1^2}{2} + c_1 \cdot c_2 + 2 \cdot c_2 \cdot a + 4 \cdot a^2 + \pi \cdot a \cdot c_1` : String.raw`W = \int_0^{u} |e|\,dl`,
        prosty && o.a === 0 ? String.raw`\frac{${c1}^2}{2} + ${c1} \cdot ${c2}` : prosty ? String.raw`\frac{${c1}^2}{2} + ${c1} \cdot ${c2} + 2 \cdot ${c2} \cdot ${x} + 4 \cdot ${x}^2 + \pi \cdot ${x} \cdot ${c1}` : tex(o.W[k], 3), '6.4.3(3) (6.40)');
    }),
    krok(String.raw`\beta`, 'Wpływ momentu', `Moment dociska jedną stronę obwodu mocniej niż drugą. k mówi, jaka jego część idzie w ścinanie.${czynne.length > 1 ? ' Wpływy obu kierunków się dodają.' : ''}${o.caly ? '' : ' Obwód jest ucięty, więc moment jest policzony z równowagi: bez tego, co przejmuje grunt wewnątrz.'}`, o.beta, '', String.raw`\beta = 1 + \sum k \cdot \frac{M_{Ed}}{V_{Ed${a === 0 ? '' : ',red'}}} \cdot \frac{u}{W}`,
      `1 + ${czynne.map((k) => String.raw`${tex(udzial(p, k), 3)} \cdot \frac{${tex(Math.abs(o.M[k]), 1)}}{${tex(V, 1)}} \cdot \frac{${tex(o.u, 3)}}{${tex(o.W[k], 3)}}`).join(' + ')}`, a === 0 ? '6.4.3(3) (6.39)' : '6.4.4(2) (6.51)'),
  ];
}
