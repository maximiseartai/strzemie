/**
 * Drgania z masami skupionymi: stopnie swobody, podatności δᵢₖ jak w metodzie sił, częstości i postacie z problemu własnego, amplitudy przy
 * wymuszeniu harmonicznym, siły bezwładności i momenty dynamiczne. Masy w t, siły w kN, więc wszystko jest w jednym układzie jednostek.
 */
import { bezResztek, jestKratownica, najwiekszyModul, ostrzezenia, policzUklad, rachunek, type ObciazenieUkladu, type Policzony, type Rachunek, type Uklad, type ZUwagami } from '@strzemie/uklady';
import { ukladRownan } from './lancuch.ts';
import { bezWydluzen } from './metodaPrzemieszczen.ts';
import { sztywnoscPorownawcza } from './metodaSil.ts';
import { rozpiszPrace, type Praca } from './praca.ts';
import { jestPlaski, odPrzypadku, postawPunkt, type Punkt } from './zadanie.ts';

export interface Masa {
  punkt: Punkt;
  /** kg. */
  m: number;
}
export type GdzieSila = number | 'obok';

export interface Wymuszenie {
  masa: GdzieSila;
  kierunek: 'x' | 'y';
  P: number;
  p: number;
}

/** Jedna współrzędna: przesunięcie masy w prawo albo w dół. */
export interface StopienSwobody {
  masa: number;
  wezel: string;
  nr: number;
  kierunek: 'x' | 'y';
}

export interface Postac {
  /** rad/s. */
  omega: number;
  /** mω²/EI z zeszytu, gdzie m jest masą porównawczą. */
  lambda: number;
  /** Amplitudy współrzędnych, największa równa 1. */
  A: number[];
}

export interface Drgania extends ZUwagami {
  uklad: Uklad;
  /** Układ z siłą 1 w każdej współrzędnej, z ciężarem mas i z siłą 1 w każdym kierunku każdej masy. */
  podstawowy: Policzony;
  masy: { wezel: string; nr: number; m: number }[];
  stopnie: StopienSwobody[];
  delta: Praca[][];
  podSila: Record<'x' | 'y', Praca[]> | null;
  wezelSily: number | null;
  zPreta: string[];
  /** Macierz mas przy współrzędnych, t. Poza przekątną jest coś tylko wtedy, gdy jedna masa rusza się razem z kilkoma współrzędnymi. */
  M: number[][];
  postacie: Postac[];
  /** Masa porównawcza, t, i sztywność. */
  m0: number;
  EI: number;
}
export type WynikDrgan = { ok: true; drgania: Drgania } | { ok: false; powod: string };

/** m/s², tyle przyjmuje się na zajęciach. */
export const G = 10;
const KIERUNKI = ['x', 'y'] as const;
const stan = (i: GdzieSila, kierunek: 'x' | 'y'): string => `d${i}${kierunek}`;
export const STAN_CIEZARU = 'ciezar';

export function drgania(zadany: Uklad, zadane: readonly Masa[], punktSily: Punkt | null = null): WynikDrgan {
  if (!jestPlaski(zadany)) return { ok: false, powod: 'Drgania liczą się tu dla układów płaskich.' };
  if (zadane.length === 0) return { ok: false, powod: 'Bez masy nie ma co drgać. Postaw masę na konstrukcji.' };
  // Masy stają w węzłach, więc każda dzieli pręt, na którym leży. Dalsze liczą miejsce już na podzielonym pręcie.
  let uklad = bezWydluzen({ ...zadany, obciazenia: [] });
  const masy: Drgania['masy'] = [];
  for (const { punkt, m } of zadane) {
    const p = postawNaCalym(zadany, uklad, punkt);
    uklad = p.uklad;
    const ta = masy.find((q) => q.wezel === p.wezel);
    if (ta) ta.m += m / 1000;
    else masy.push({ wezel: p.wezel, nr: 0, m: m / 1000 });
  }

  const sila = punktSily && postawNaCalym(zadany, uklad, punktSily);

  if (sila) uklad = sila.uklad;

  for (const q of masy) q.nr = uklad.wezly.findIndex((w) => w.id === q.wezel);
  const jedynki = masy.flatMap((q, i) => KIERUNKI.map((kierunek) => ({ id: stan(i, kierunek), q, i, kierunek })));
  const jedynkiSily = sila ? KIERUNKI.map((kierunek) => ({ id: stan('obok', kierunek), q: { wezel: sila.wezel }, kierunek })) : [];
  const podstawowy = policzUklad({
    ...uklad, przypadki: [...[...jedynki, ...jedynkiSily].map((j) => ({ id: j.id, nazwa: j.id, dzialanie: 'G' as const })), { id: STAN_CIEZARU, nazwa: 'Ciężar mas', dzialanie: 'G' as const }],
    obciazenia: [
      ...[...jedynki, ...jedynkiSily].map((j): ObciazenieUkladu => ({ id: `${j.id}-1`, przypadek: j.id, rodzaj: 'silaWezla', wezel: j.q.wezel, P: 1, ...(j.kierunek === 'x' && { pochylenie: 90 }) })),
      ...masy.map((q, i): ObciazenieUkladu => ({ id: `ciezar-${i}`, przypadek: STAN_CIEZARU, rodzaj: 'silaWezla', wezel: q.wezel, P: q.m * G })),
    ],
  });
  if (!podstawowy.ok) return { ok: false, powod: podstawowy.uwagi[0]!.tresc };
  if (jestKratownica(podstawowy)) return { ok: false, powod: 'Kratownicę z masami w węzłach liczy się tak samo, ale z podatnością prętów na rozciąganie. Tego tu jeszcze nie ma.' };

  // Pełna podatność: przesunięcie w każdym kierunku od siły 1 w każdym innym. Z pracy momentów, a nie z ruchu węzłów, bo tam zostaje ślad po prętach
  // policzonych jako bardzo sztywne, a on jest większy niż ruch masy stojącej tuż przy podporze.
  const wszystkie = jedynki.map((j) => odPrzypadku(podstawowy, j.id));
  const prace = wszystkie.map((i) => wszystkie.map((k) => rozpiszPrace(i, k)));
  const F = prace.map((w, a) => w.map((v, k) => (v.razem + prace[k]![a]!.razem) / 2));
  const naj = Math.max(...F.map((w, i) => w[i]!));
  if (!(naj > 0)) return { ok: false, powod: 'Masa stoi na podporze i nie ma jak się ruszyć. Przesuń ją.' };
  // Współrzędne niezależne: te, których przesunięcie nie wynika z poprzednich. Dwie masy na jednym nierozciągliwym ryglu idą w bok razem.
  const wybrane: number[] = [];
  const zalezne: number[][] = [];
  const kolejno = jedynki.map((_, k) => k).sort((a, b) => Number(F[b]![b]! > 1e-6 * naj) - Number(F[a]![a]! > 1e-6 * naj) || a - b);
  const niezalezny = (k: number) => {
    const S = wybrane.map((a) => wybrane.map((b) => F[a]![b]!));
    const w = rozwiazSymetryczny(S, wybrane.map((a) => F[a]![k]!));
    return { reszta: F[k]![k]! - w.reduce((s, v, i) => s + v * F[wybrane[i]!]![k]!, 0), w };
  };
  for (const k of kolejno) if (F[k]![k]! > 1e-6 * naj && niezalezny(k).reszta > 1e-5 * F[k]![k]!) wybrane.push(k);
  wybrane.sort((a, b) => a - b);
  for (let k = 0; k < jedynki.length; k++) zalezne.push(wybrane.includes(k) ? wybrane.map((a) => Number(a === k)) : F[k]![k]! > 1e-6 * naj ? wspolnyRuch(niezalezny(k).w) : wybrane.map(() => 0));
  const M = wybrane.map((_, a) => wybrane.map((_q, b) => jedynki.reduce((s, j, k) => s + j.q.m * zalezne[k]![a]! * zalezne[k]![b]!, 0)));
  const stopnie = wybrane.map((k): StopienSwobody => { const j = jedynki[k]!; return { masa: j.i, wezel: j.q.wezel, nr: j.q.nr, kierunek: j.kierunek }; });
  const delta = wybrane.map((a) => wybrane.map((k) => prace[a]![k]!));
  const odSily = (kierunek: 'x' | 'y'): Praca[] => {
    const rzeczywisty = odPrzypadku(podstawowy, stan('obok', kierunek));

    return wybrane.map((a) => pracaBezResztek(rozpiszPrace(wszystkie[a]!, rzeczywisty), naj));
  };

  const podSila = sila && { x: odSily('x'), y: odSily('y') };
  const wezelSily = sila && uklad.wezly.findIndex((w) => w.id === sila.wezel);
  const EI = sztywnoscPorownawcza(zadany);
  const m0 = zadane[0]!.m / 1000;
  return { ok: true, drgania: { uklad, uwagi: ostrzezenia(podstawowy), podstawowy, masy, stopnie, delta, podSila, wezelSily, zPreta: pretyMacierzyste(zadany, podstawowy), M, m0, EI, postacie: problemWlasny(wybrane.map((a) => wybrane.map((k) => F[a]![k]!)), M).map(({ omega2, A }) => ({ omega: Math.sqrt(omega2), lambda: (m0 * omega2) / EI, A })) } };
}

const wspolnyRuch = (udzialy: readonly number[]): number[] => udzialy.map((v) => bezResztek(v, najwiekszyModul(udzialy)));

const pracaBezResztek = (praca: Praca, najwiekszaPodatnosc: number): Praca => ({ ...praca, razem: bezResztek(praca.razem, najwiekszaPodatnosc) });

export const silaRuszaMasy = (d: Drgania, w: Pick<Wymuszenie, 'masa' | 'kierunek'>): boolean => (podatnoscSily(d, w) ?? []).some((praca) => praca.razem !== 0);

function pretyMacierzyste({ prety, wezly }: Uklad, { model }: Policzony): string[] {
  const miejsce = new Map(wezly.map((w) => [w.id, w]));

  return model.prety.map((czesc) => {
    const [od, dokad] = [model.wezly[czesc.od]!, model.wezly[czesc.do]!];

    const calosc = prety.find((p) => {
      const [a, b] = [miejsce.get(p.od)!, miejsce.get(p.do)!];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      const odProstej = (q: { x: number; y: number }) => Math.abs((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) / L;
      const wzdluz = (q: { x: number; y: number }) => ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / L;

      return [od, dokad].every((q) => odProstej(q) < 1e-6 && wzdluz(q) > -1e-6 && wzdluz(q) < L + 1e-6);
    });

    return (calosc ?? prety[0]!).id;
  });
}

/** Punkt z zadania na układzie, w którym poprzednie masy podzieliły już pręty. */
function postawNaCalym(zadany: Uklad, teraz: Uklad, punkt: Punkt): { uklad: Uklad; wezel: string } {
  if ('wezel' in punkt) return { uklad: teraz, wezel: punkt.wezel };
  const p = zadany.prety.find((q) => q.id === punkt.pret)!;
  const wezel = (u: Uklad, id: string) => u.wezly.find((w) => w.id === id)!;
  const [a, b] = [wezel(zadany, p.od), wezel(zadany, p.do)];
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const t = Math.min(Math.max(punkt.x / L, 0), 1);
  const [x, y] = [a.x + t * (b.x - a.x), a.y + t * (b.y - a.y)];
  for (const q of teraz.prety) {
    const [c, d] = [wezel(teraz, q.od), wezel(teraz, q.do)];
    const l = Math.hypot(d.x - c.x, d.y - c.y);
    const s = ((x - c.x) * (d.x - c.x) + (y - c.y) * (d.y - c.y)) / l;
    if (s < -1e-6 || s > l + 1e-6 || Math.abs((x - c.x) * (d.y - c.y) - (y - c.y) * (d.x - c.x)) / l > 1e-6) continue;
    return postawPunkt(teraz, { pret: q.id, x: s });
  }
  return { uklad: teraz, wezel: p.od };
}

const rozwiazSymetryczny = (S: readonly (readonly number[])[], b: readonly number[]): number[] => {
  const u = ukladRownan(b.length);
  S.forEach((w, i) => u.dodaj({ wiersz: Float64Array.from(w), prawa: b[i]! }));
  return Array.from(u.rozwiazanie());
};

/** ([1] − ω²·δ·M)·A = 0. Rozkład δ = L·Lᵀ zamienia to na symetryczne zadanie Lᵀ·M·L, które rozwiązują obroty Jacobiego. */
export function problemWlasny(delta: readonly (readonly number[])[], M: readonly (readonly number[])[]): { omega2: number; A: number[] }[] {
  const n = delta.length;
  const L = delta.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = delta[i]![j]!;
    for (let k = 0; k < j; k++) s -= L[i]![k]! * L[j]![k]!;
    L[i]![j] = i === j ? Math.sqrt(Math.max(s, 0)) : s / L[j]![j]!;
  }
  const S = L.map((_, a) => Float64Array.from(L, (_q, b) => { let s = 0; for (let i = a; i < n; i++) for (let k = b; k < n; k++) s += L[i]![a]! * M[i]![k]! * L[k]![b]!; return s; }));
  const V = L.map((_, i) => Float64Array.from(L, (_q, j) => Number(i === j)));
  for (let obieg = 0; obieg < 60; obieg++) {
    let poza = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const g = S[p]![q]!;
      poza = Math.max(poza, Math.abs(g) / Math.sqrt(Math.abs(S[p]![p]! * S[q]![q]!) || 1));
      if (g === 0) continue;
      const teta = (S[q]![q]! - S[p]![p]!) / (2 * g);
      const t = (Math.sign(teta) || 1) / (Math.abs(teta) + Math.hypot(teta, 1));
      const c = 1 / Math.hypot(t, 1);
      const s = t * c;
      for (let k = 0; k < n; k++) { const [a, b] = [S[k]![p]!, S[k]![q]!]; S[k]![p] = c * a - s * b; S[k]![q] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const [a, b] = [S[p]![k]!, S[q]![k]!]; S[p]![k] = c * a - s * b; S[q]![k] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const [a, b] = [V[k]![p]!, V[k]![q]!]; V[k]![p] = c * a - s * b; V[k]![q] = s * a + c * b; }
    }
    if (poza < 1e-13) break;
  }
  return V.map((_, k) => {
    // Wektor wraca z podstawienia A = L·y, a największa amplituda dostaje wartość 1.
    const A = L.map((w) => w.reduce((s, v, i) => s + v * V[i]![k]!, 0));
    const naj = A.reduce((m, v) => (Math.abs(v) > Math.abs(m) + 1e-12 ? v : m), 0);
    return { omega2: 1 / S[k]![k]!, A: A.map((v) => v / naj) };
  }).sort((a, b) => a.omega2 - b.omega2);
}

// --- Wymuszenie ---

export interface Odpowiedz {
  /** Amplitudy współrzędnych, m. Ujemna = masa idzie przeciwnie do siły. */
  A: number[];
  /** Amplitudy sił bezwładności, kN. */
  B: number[];
  /** Przesunięcia od samej siły, bez drgań. */
  statyczne: number[];
  /** Ile razy największe przesunięcie jest większe niż od tej samej siły bez drgań. */
  wzmocnienie: number;
}

/** Numer współrzędnej, w której działa siła. null = ta masa się w tę stronę nie rusza. */
export const stopienSily = (d: Drgania, w: Pick<Wymuszenie, 'masa' | 'kierunek'>): number | null => { const i = d.stopnie.findIndex((s) => s.masa === w.masa && s.kierunek === w.kierunek); return i < 0 ? null : i; };

export function podatnoscSily(d: Drgania, w: Pick<Wymuszenie, 'masa' | 'kierunek'>): Praca[] | null {
  if (w.masa === 'obok') return d.podSila?.[w.kierunek] ?? null;

  const s = stopienSily(d, w);

  return s === null ? null : d.delta.map((wiersz) => wiersz[s]!);
}

const podatnosc = (d: Drgania): number[][] => d.delta.map((w) => w.map((p) => p.razem));

/** (1 − p²·δ·M)·A = δ·P₀. null = p trafia dokładnie w częstość własną, a bez tłumienia amplituda rośnie wtedy bez końca. */
export function odpowiedz(d: Drgania, w: Wymuszenie): Odpowiedz | null {
  const odSily = podatnoscSily(d, w);

  if (odSily === null) return null;

  const delta = podatnosc(d);
  const n = delta.length;
  const statyczne = odSily.map((v) => v.razem * w.P);
  const u = ukladRownan(n);
  for (let i = 0; i < n; i++) if (!u.dodaj({ wiersz: Float64Array.from({ length: n }, (_, k) => Number(i === k) - w.p ** 2 * delta[i]!.reduce((z, v, j) => z + v * d.M[j]![k]!, 0)), prawa: statyczne[i]! })) return null;
  const A = Array.from(u.rozwiazanie());
  const B = d.M.map((q) => w.p ** 2 * q.reduce((z, v, k) => z + v * A[k]!, 0));
  const naj = (t: readonly number[]) => Math.max(...t.map(Math.abs));
  return { A, B, statyczne, wzmocnienie: naj(statyczne) > 0 ? naj(A) / naj(statyczne) : 0 };
}

/** Stan od sił w kierunkach współrzędnych: bezwładności, wymuszenia albo jednej postaci. @param ciezar ile ciężaru mas dołożyć */
export const stanSil = (d: Drgania, sily: readonly number[], ciezar = 0): Rachunek =>
  rachunek(d.podstawowy, d.podstawowy.model.uklad.przypadki.map(({ id }) => (id === STAN_CIEZARU ? ciezar : sily[stanyJednostkowe(d).indexOf(id)] ?? 0)));

export const stanyJednostkowe = ({ stopnie, podSila }: Pick<Drgania, 'stopnie' | 'podSila'>): string[] =>
  [...stopnie.map((s) => stan(s.masa, s.kierunek)), ...(podSila ? KIERUNKI.map((k) => stan('obok', k)) : [])];

/** Siły, które utrzymałyby konstrukcję wychyloną w tej postaci: P = ω²·M·A. Z nich bierze się jej kształt między masami. */
export const silyPostaci = (d: Drgania, { omega, A }: Postac): number[] => d.M.map((w) => omega ** 2 * w.reduce((s, v, k) => s + v * A[k]!, 0));

/** Bezwładność i wymuszenie razem, w chwili największego wychylenia. */
export const silyDynamiczne = (d: Drgania, w: Wymuszenie, o: Odpowiedz): number[] => samaSila(d, w).map((P, i) => P + (o.B[i] ?? 0));

export const samaSila = (d: Drgania, { masa, kierunek, P }: Pick<Wymuszenie, 'masa' | 'kierunek' | 'P'>): number[] =>
  stanyJednostkowe(d).map((id) => (id === stan(masa, kierunek) ? P : 0));

/** Udział każdej postaci w dowolnym wychyleniu: qₖ = Aₖᵀ·M·u / Aₖᵀ·M·Aₖ. */
export const udzialy = (d: Drgania, u: readonly number[]): number[] => d.postacie.map(({ A }) => {
  const MA = d.M.map((w) => w.reduce((s, v, k) => s + v * A[k]!, 0));
  return MA.reduce((s, v, i) => s + v * u[i]!, 0) / MA.reduce((s, v, i) => s + v * A[i]!, 0);
});
