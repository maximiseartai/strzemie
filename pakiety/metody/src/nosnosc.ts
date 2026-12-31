/**
 * Nośność graniczna belki i ramy. Obciążenia rosną razem, a przeguby plastyczne zamieniają konstrukcję w mechanizm. Z równania pracy każdy
 * mechanizm daje oszacowanie od góry, a rozkład momentów, który nigdzie nie przekracza M_pl, od dołu. Gdy są równe, zadanie jest zamknięte.
 * Oba rachunki są osobne: kinematyka nie zna momentów, a statyka nie zna ruchu.
 */
import { jestKratownica, miejscaZerowe, ostrzezenia, policzUklad, przedzialyPreta, rachunek, wartosc, zlozStany, type Policzony, type PretModelu, type Rachunek, type Uklad, type ZUwagami } from '@strzemie/uklady';
import { iloczyn2, kierunekPodpory, osiePretaKartki, razy2, silyWezla, suma2, type OsieKartki, type Plaski } from './kartka.ts';
import { ukladRownan, type Rownanie } from './lancuch.ts';
import { bezWydluzen } from './metodaPrzemieszczen.ts';
import { metodaSil } from './metodaSil.ts';
import { maksymalizuj } from './simpleks.ts';
import { ukladyPodstawowe } from './wiezi.ts';
import { odPrzyczyn } from './zadanie.ts';
import { czteryCyfry } from './zapis.ts';

/** Moment, który przekrój przenosi, gdy cały się uplastyczni, kNm: gdy rozciąga dół i gdy rozciąga górę przekroju. */
export interface MomentPlastyczny { dol: number; gora: number }
/** Nośność wzdłuż pręta. W stali jest stała, a w żelbecie zmienia się tam, gdzie kończą się pręty. */
export interface NosnoscPreta {
  w: (x: number) => MomentPlastyczny;
  /** Miejsca, w których się zmienia, m od początku pręta. */
  zmiany: readonly number[];
}
export const stalaNosnosc = (M: number, gora = M): NosnoscPreta => ({ w: () => ({ dol: M, gora }), zmiany: [] });

/** Miejsce na pręcie, m od jego początku. Na końcu pręta przegub jest po jego stronie węzła. */
export interface Miejsce { pret: number; x: number }

export interface ZadanieGraniczne extends ZUwagami {
  uklad: Uklad;
  wynik: Policzony;
  nosnosci: readonly NosnoscPreta[];
  /** Ile razy statycznie niewyznaczalny. Do pełnego mechanizmu trzeba o jeden przegub więcej. */
  stopien: number;
  /** Momenty od obciążeń i od nadliczbowych równych 1. */
  stany: Rachunek[];
}
export type WynikGraniczny = { ok: true; zadanie: ZadanieGraniczne } | { ok: false; powod: string };

const BLISKO = 1e-6;
/** O tyle M może wyjść ponad M_pl przez zaokrąglenia: momenty po dwóch stronach węzła różnią się w ósmej cyfrze. */
const ZAOKRAGLENIE = 1e-7;

export function przygotujNosnosc(zadany: Uklad, nosnosci: readonly NosnoscPreta[]): WynikGraniczny {
  // Sprężyna i osiadanie zmieniają tylko drogę do zniszczenia, a nie obciążenie graniczne.
  const uklad = bezWydluzen({ ...zadany, obciazenia: zadany.obciazenia.filter((o) => o.rodzaj !== 'temperatura' && o.rodzaj !== 'osiadanie') });
  const wynik = policzUklad(uklad);
  if (!wynik.ok) return { ok: false, powod: wynik.uwagi[0]!.tresc };
  if (jestKratownica(wynik)) return { ok: false, powod: 'Pręty kratownicy się nie zginają, więc nie ma w nich przegubów plastycznych.' };
  if (wynik.model.laczniki.length > 0) return { ok: false, powod: 'Belki leżą tu na sobie, a mechanizm liczy się tu dla prętów połączonych w węzłach.' };
  if (wynik.model.prety.some((p) => p.konce.some((k, i) => k !== Infinity && !(k === 0 && i % 6 > 2)))) return { ok: false, powod: 'Jeden z prętów ma na końcu połączenie inne niż przegub. Zostaw w nim zwykły przegub.' };
  if (!uklad.obciazenia.some((o) => ('P' in o ? o.P : 'M' in o ? o.M : 'q1' in o ? Math.abs(o.q1) + Math.abs(o.q2) : 0) !== 0)) return { ok: false, powod: 'Nie ma siły, która mogłaby rosnąć aż do zniszczenia. Dodaj obciążenie.' };
  const stopien = wynik.wyznaczalnosc.stopien;
  if (stopien === 0) return { ok: true, zadanie: { uklad, wynik, uwagi: ostrzezenia(wynik), nosnosci, stopien, stany: [odPrzyczyn(wynik, ['sily'])] } };
  const zdjete = ukladyPodstawowe(wynik, 1)[0];
  const m = zdjete && metodaSil(uklad, zdjete);
  if (!m) return { ok: false, powod: 'Tego układu nie udało się rozłożyć na układ statycznie wyznaczalny.' };
  const przypadki = m.podstawowy.model.uklad.przypadki;
  const stan = (id: string) => rachunek(m.podstawowy, przypadki.map((p) => Number(p.id === id)));
  return { ok: true, zadanie: { uklad, wynik, uwagi: ostrzezenia(wynik, m), nosnosci, stopien, stany: [stan('sily'), ...zdjete.map((_, i) => stan(`X${i + 1}`))] } };
}

// --- Kinematyka ---

/** Sztywny kawałek pręta w ruchu: przesunięcia obu końców i obrót zgodny z zegarem. */
export interface Kawalek { pret: number; od: number; do: number; uOd: Plaski; uDo: Plaski; obrot: number }

export interface Mechanizm {
  przeguby: Miejsce[];
  /** Ile niezależnych ruchów ma układ z tymi przegubami. Mechanizmem do rachunku jest dopiero jeden. */
  ruchy: number;
  kawalki: Kawalek[];
  /** Załamanie w każdym przegubie, rad. Dodatnie otwiera dół przekroju. */
  zalamania: number[];
  prace: PracaNaRuchu[];
  /** Praca momentów M_pl w przegubach i praca obciążeń przy mnożniku 1. */
  Lw: number;
  Lz: number;
  /** Lw : Lz. null = nie ma jednego ruchu albo obciążenie go nie napędza. */
  mnoznik: number | null;
}

const koniecPreta = (p: PretModelu, x: number): 'od' | 'do' | null => (x < BLISKO ? 'od' : x > p.L - BLISKO ? 'do' : null);
const obrotWPlaszczyznie = (p: PretModelu): number => (Math.abs(p.osie[8]!) > 0.5 ? 5 : 4);
/** Czy pręt jest w tym miejscu połączony z węzłem przegubem z zadania. */
const zwyklyPrzegub = (p: PretModelu, k: 'od' | 'do'): boolean => p.konce[(k === 'od' ? 0 : 6) + obrotWPlaszczyznie(p)] === 0;
/** +1, gdy dół przekroju jest po stronie `poprzek`. */
export const stronaDolu = (p: PretModelu, { poprzek }: OsieKartki): number => Math.sign(-p.osie[3]! * poprzek[0] + p.osie[4]! * poprzek[1]) || 1;

export function mechanizm({ uklad, wynik: { model }, wynik, nosnosci }: ZadanieGraniczne, przeguby: readonly Miejsce[]): Mechanizm {
  const w = model.wezly.length;
  /** Kawałki prętów między przegubami w przęśle i węzły, które w tych miejscach powstają. */
  const kawalki: { pret: PretModelu; osie: OsieKartki; od: number; do: number; a: number; b: number; sztywnoA: boolean; sztywnoB: boolean }[] = [];
  let punkty = w;
  for (const p of model.prety) {
    const swoje = przeguby.filter((q) => q.pret === p.nr);
    const ciecia = [...new Set(swoje.map((q) => q.x).filter((x) => koniecPreta(p, x) === null))].sort((a, b) => a - b);
    const plastyczny = (k: 'od' | 'do') => swoje.some((q) => koniecPreta(p, q.x) === k);
    const osie = osiePretaKartki(p);
    let [od, a] = [0, p.od];
    ciecia.forEach((x, i) => { kawalki.push({ pret: p, osie, od, do: x, a, b: punkty, sztywnoA: i === 0 && !zwyklyPrzegub(p, 'od') && !plastyczny('od'), sztywnoB: false }); [od, a] = [x, punkty++]; });
    kawalki.push({ pret: p, osie, od, do: p.L, a, b: p.do, sztywnoA: ciecia.length === 0 && !zwyklyPrzegub(p, 'od') && !plastyczny('od'), sztywnoB: !zwyklyPrzegub(p, 'do') && !plastyczny('do') });
  }
  // Niewiadome: przesunięcia punktów, obroty kawałków i obroty węzłów.
  const [K, W] = [2 * punkty, 2 * punkty + kawalki.length];
  const n = W + w;
  const rownanie = (wyrazy: readonly (readonly [number, number])[], prawa = 0): Rownanie => { const wiersz = new Float64Array(n); for (const [k, v] of wyrazy) wiersz[k]! += v; return { wiersz, prawa }; };
  const wzdluz = (d: Plaski, a: number, b: number) => [[2 * a, -d[0]], [2 * a + 1, -d[1]], [2 * b, d[0]], [2 * b + 1, d[1]]] as (readonly [number, number])[];
  const r = ukladRownan(n);
  const sztywne = new Set<number>();
  kawalki.forEach((k, i) => {
    r.dodaj(rownanie(wzdluz(k.osie.wzdluz, k.a, k.b)));
    r.dodaj(rownanie([...wzdluz(k.osie.poprzek, k.a, k.b), [K + i, -(k.do - k.od)]]));
    for (const [tak, wezel] of [[k.sztywnoA, k.a], [k.sztywnoB, k.b]] as const) if (tak) { sztywne.add(wezel); r.dodaj(rownanie([[K + i, 1], [W + wezel, -1]])); }
  });
  uklad.wezly.forEach((q, nr) => {
    for (const ruch of ['x', 'y'] as const) if ((q.podpora?.wiezy[ruch] ?? 'wolny') !== 'wolny') { const d = kierunekPodpory(uklad, nr, ruch); r.dodaj(rownanie([[2 * nr, d[0]], [2 * nr + 1, d[1]]])); }
    // Węzeł, którego nic sztywno nie łapie, nie ma obrotu.
    if ((q.podpora?.wiezy.wokolZ ?? 'wolny') !== 'wolny' || !sztywne.has(nr)) r.dodaj(rownanie([[W + nr, 1]]));
  });
  const ruchy = n - r.rzad();
  const pusty: Mechanizm = { przeguby: [...przeguby], ruchy, kawalki: [], zalamania: przeguby.map(() => 0), prace: [], Lw: 0, Lz: 0, mnoznik: null };
  if (ruchy !== 1) return pusty;
  for (let k = 0; k < n && r.rzad() < n; k++) r.dodaj(rownanie([[k, 1]], 1));
  const x = r.rozwiazanie();
  const skala = x.reduce((m, v, k) => (k < K ? Math.max(m, Math.abs(v)) : m), 0) || x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const z = (v: number) => (Math.abs(v) < 1e-10 * skala ? 0 : v / skala);
  const u = (p: number): Plaski => [z(x[2 * p]!), z(x[2 * p + 1]!)];
  const ruch = kawalki.map((k, i): Kawalek => ({ pret: k.pret.nr, od: k.od, do: k.do, uOd: u(k.a), uDo: u(k.b), obrot: z(x[K + i]!) }));
  const prace = praceObciazen(wynik, ruch, (nr) => z(x[W + nr]!));
  const Lz1 = prace.reduce((s, q) => s + q.praca, 0);
  // Ciężar i siły pchają w swoją stronę, więc ruch, w którym by się cofały, jest tym samym mechanizmem w przeciwnym kierunku.
  const znak = Lz1 < 0 ? -1 : 1;
  const zalamania = przeguby.map((q) => {
    const p = model.prety[q.pret]!;
    const swoje = ruch.filter((k) => k.pret === q.pret);
    const k = koniecPreta(p, q.x);
    const lewy = k === 'od' ? z(x[W + p.od]!) : k === 'do' ? swoje.at(-1)!.obrot : swoje.find((c) => Math.abs(c.do - q.x) < BLISKO)!.obrot;
    const prawy = k === 'od' ? swoje[0]!.obrot : k === 'do' ? z(x[W + p.do]!) : swoje.find((c) => Math.abs(c.od - q.x) < BLISKO)!.obrot;
    return z(znak * skala * stronaDolu(p, osiePretaKartki(p)) * (lewy - prawy));
  });
  const Lw = przeguby.reduce((s, q, i) => { const M = nosnosci[q.pret]!.w(q.x); return s + (zalamania[i]! > 0 ? M.dol : M.gora) * Math.abs(zalamania[i]!); }, 0);
  const Lz = Math.abs(Lz1);
  return {
    ...pusty, zalamania, Lw, Lz, prace: prace.map((q) => ({ ...q, przesuniecie: znak * q.przesuniecie, praca: znak * q.praca })), mnoznik: Lz > 1e-9 * Math.max(Lw, 1e-9) ? Lw / Lz : null,
    kawalki: ruch.map((k) => ({ ...k, uOd: razy2(k.uOd, znak), uDo: razy2(k.uDo, znak), obrot: znak * k.obrot })),
  };
}

/** Praca jednego obciążenia. Przesunięcie jest w stronę siły, a pod obciążeniem ciągłym średnie. */
export interface PracaNaRuchu { gdzie: string; rodzaj: 'sila' | 'moment' | 'ciagle'; sila: number; przesuniecie: number; praca: number }

/** Praca sił na ruchu sztywnych kawałków: skupione razy przesunięcie, a ciągłe całkuje się dokładnie, bo kawałek przesuwa się liniowo. */
function praceObciazen(wynik: Policzony, ruch: readonly Kawalek[], obrotWezla: (nr: number) => number): PracaNaRuchu[] {
  const { model, obciazenia: { granice, przypadki } } = wynik;
  const prace: PracaNaRuchu[] = [];
  const dodaj = (gdzie: string, F: Plaski, M: number, u: Plaski, obrot: number) => {
    const P = Math.hypot(...F);
    if (P > 0) prace.push({ gdzie, rodzaj: 'sila', sila: P, przesuniecie: iloczyn2(F, u) / P, praca: iloczyn2(F, u) });
    if (M !== 0) prace.push({ gdzie, rodzaj: 'moment', sila: M, przesuniecie: obrot, praca: M * obrot });
  };
  model.wezly.forEach(({ id }, nr) => {
    const F = silyWezla(wynik, 0, nr);
    if (F[0] === 0 && F[1] === 0 && F[2] === 0) return;
    const k = ruch.find((q) => (model.prety[q.pret]!.od === nr && q.od === 0) || (model.prety[q.pret]!.do === nr && q.do > model.prety[q.pret]!.L - BLISKO));
    if (k) dodaj(id, [F[0], F[1]], F[2], model.prety[k.pret]!.od === nr && k.od === 0 ? k.uOd : k.uDo, obrotWezla(nr));
  });
  for (const k of ruch) {
    const o = przypadki[0]!.prety[k.pret];
    if (!o) continue;
    const p = model.prety[k.pret]!;
    const g = granice[k.pret]!;
    const kartka = (s: ArrayLike<number>, i: number): readonly [Plaski, number] => {
      const os = (q: number, a: number, b: number, c: number) => p.osie[q]! * a + p.osie[3 + q]! * b + p.osie[6 + q]! * c;
      return [[os(0, s[i]!, -s[i + 1]!, s[i + 2]!), -os(1, s[i]!, -s[i + 1]!, s[i + 2]!)], -os(2, s[i + 3]!, -s[i + 4]!, -s[i + 5]!)];
    };
    const uW = (x: number): Plaski => { const t = (x - k.od) / (k.do - k.od); return suma2(razy2(k.uOd, 1 - t), razy2(k.uDo, t)); };
    // Siła dokładnie w przegubie należy do jednego kawałka, tego po prawej, a na końcu pręta do ostatniego.
    if (o.skoki) g.forEach((x, j) => { if (x > k.od - BLISKO && (x < k.do - BLISKO || k.do > p.L - BLISKO)) { const [F, M] = kartka(o.skoki!, 6 * j); dodaj(p.dane.id, F, M, uW(x), k.obrot); } });
    if (!o.ciagle) continue;
    let [F, L]: [Plaski, number] = [[0, 0], 0];
    for (let j = 0; j < g.length - 1; j++) {
      const [a, b] = [Math.max(g[j]!, k.od), Math.min(g[j + 1]!, k.do)];
      const h = b - a;
      if (h <= 1e-12) continue;
      const [[q0, m0], [q1, m1]] = [kartka(o.ciagle, 12 * j), kartka(o.ciagle, 12 * j + 6)];
      const q = suma2(q0, razy2(q1, a - g[j]!));
      const [ua, ub] = [uW(a), uW(b)];
      const du = razy2(suma2(ub, razy2(ua, -1)), 1 / h);
      F = suma2(F, suma2(razy2(q, h), razy2(q1, (h * h) / 2)));
      L += h * iloczyn2(q, ua) + ((h * h) / 2) * (iloczyn2(q, du) + iloczyn2(q1, ua)) + ((h * h * h) / 3) * iloczyn2(q1, du) + k.obrot * (h * (m0 + m1 * (a - g[j]!)) + (m1 * h * h) / 2);
    }
    const Q = Math.hypot(...F);
    if (Q > 0 || L !== 0) prace.push({ gdzie: p.dane.id, rodzaj: 'ciagle', sila: Q, przesuniecie: Q > 0 ? L / Q : 0, praca: L });
  }
  return prace;
}

// --- Statyka ---

/** Moment w miejscu od obciążeń i od każdej nadliczbowej, jako wielomiany na wspólnych przedziałach. */
const przedzialy = ({ stany }: ZadanieGraniczne, nr: number) => { const t = stany.map((r) => przedzialyPreta(r.wynik, r.stan, nr, 'M')); return t[0]!.map((q, j) => ({ od: q.od, do: q.do, a: t.map((s) => s[j]!.a) })); };
function wMiejscu(z: ZadanieGraniczne, q: Miejsce): number[] {
  const t = przedzialy(z, q.pret);
  // W miejscu skoku liczy się strona, która jest bliżej środka pręta.
  const p = t.findLast((k) => k.od <= q.x + 1e-9 && k.do > k.od && (q.x < 1e-9 || k.od < q.x - 1e-9 || k.do > q.x + 1e-9))!;
  return p.a.map((a) => wartosc(a, Math.min(Math.max(q.x - p.od, 0), p.do - p.od)));
}

export interface Rozklad {
  /** Nadliczbowe, przy których ten rozkład powstaje. */
  X: number[];
  mnoznik: number;
  /** Momenty do narysowania. */
  rachunek: Rachunek;
  /** Największe |M| : M_pl i miejsce, w którym jest. 1 = nigdzie nie przekracza. */
  wykorzystanie: number;
  najgorzej: Miejsce;
  /** To samo na każdym pręcie, na którym wychodzi więcej niż M_pl. */
  przekroczenia: Miejsce[];
}

function rozkladOd(z: ZadanieGraniczne, mnoznik: number, X: readonly number[]): Rozklad {
  const wspolczynniki = [mnoznik, ...X];
  // Wszystkie stany są z jednego układu podstawowego, więc wolno je dodać i narysować jak zwykły wynik.
  const rach: Rachunek = { wynik: z.stany[0]!.wynik, mnozniki: wspolczynniki, stan: zlozStany(z.stany.map((s) => s.stan), wspolczynniki) };
  let [wykorzystanie, najgorzej]: [number, Miejsce] = [0, { pret: 0, x: 0 }];
  const przekroczenia: Miejsce[] = [];
  z.nosnosci.forEach((N, pret) => {
    let [naPrecie, gdzie] = [1 + ZAOKRAGLENIE / 10, -1];
    for (const q of przedzialyPreta(rach.wynik, rach.stan, pret, 'M')) {
      const h = q.do - q.od;
      const pochodna = Float64Array.from({ length: q.a.length - 1 }, (_, k) => (k + 1) * q.a[k + 1]!);
      const zmiany = N.zmiany.filter((x) => x > q.od && x < q.do).flatMap((x) => [x - q.od - 1e-9, x - q.od + 1e-9]);
      for (const t of [0, ...miejscaZerowe(pochodna, h), ...zmiany, h]) {
        const [v, n] = [wartosc(q.a, t), N.w(q.od + t)];
        const ile = v > 0 ? v / n.dol : -v / n.gora;
        if (ile > wykorzystanie + 1e-12) [wykorzystanie, najgorzej] = [ile, { pret, x: q.od + t }];
        if (ile > naPrecie) [naPrecie, gdzie] = [ile, q.od + t];
      }
    }
    if (gdzie >= 0) przekroczenia.push({ pret, x: gdzie });
  });
  return { X: [...X], mnoznik, rachunek: rach, wykorzystanie, najgorzej, przekroczenia };
}

/** Warunki |M| ≤ M_pl w wybranych miejscach, po dwa na każde. */
const warunki = (z: ZadanieGraniczne, miejsca: readonly Miejsce[]) => miejsca.flatMap((q) => { const [m, n] = [wMiejscu(z, q), z.nosnosci[q.pret]!.w(q.x)]; return [{ a: m, b: n.dol, q, znak: 1 }, { a: m.map((v) => -v), b: n.gora, q, znak: -1 }]; });

/** Miejsca, od których zaczynamy: końce prętów, siły, zmiany przekroju i środki obciążonych odcinków. */
const naPoczatek = (z: ZadanieGraniczne): Miejsce[] => z.wynik.model.prety.flatMap((p) => przedzialy(z, p.nr).flatMap((q) => [q.od, (q.od + q.do) / 2, q.do]).concat(...z.nosnosci[p.nr]!.zmiany.map((x) => [x - 1e-9, x + 1e-9]))
  .filter((x, i, t) => i === 0 || Math.abs(x - t[i - 1]!) > 1e-12).map((x) => ({ pret: p.nr, x })));

export interface Graniczna {
  mnoznik: number;
  przeguby: Miejsce[];
  rozklad: Rozklad;
}

/**
 * Największy mnożnik, przy którym da się jeszcze ułożyć momenty tak, żeby nigdzie nie przekroczyły M_pl. To programowanie liniowe, a pod
 * obciążeniem ciągłym miejsce największego momentu dochodzi po kolei, aż przestanie wychodzić poza nośność.
 */
export function nosnoscStatyczna(z: ZadanieGraniczne): Graniczna | null {
  const miejsca = naPoczatek(z);
  for (let krok = 0; krok < 60; krok++) {
    const w = warunki(z, miejsca);
    const lp = maksymalizuj([1, ...Array.from({ length: z.stopien }, () => 0)], w.map((q) => q.a), w.map((q) => q.b));
    if (!lp) return null;
    const rozklad = rozkladOd(z, lp.x[0]!, lp.x.slice(1));
    if (rozklad.wykorzystanie < 1 + ZAOKRAGLENIE) {
      const naj = Math.max(...lp.mnozniki);
      const przeguby = scalone(w.flatMap((q, i) => (lp.mnozniki[i]! > 1e-7 * naj ? [doSzczytu(rozklad, q.q)] : [])));
      return { mnoznik: lp.x[0]!, przeguby, rozklad };
    }
    miejsca.push(...rozklad.przekroczenia);
  }
  return null;
}
/** Szczyt wykresu tuż obok. Punkt z programowania liniowego leży od niego o tyle, na ile pozwoliła dokładność warunków. */
function doSzczytu({ rachunek: r }: Rozklad, q: Miejsce): Miejsce {
  const szczyty = przedzialyPreta(r.wynik, r.stan, q.pret, 'M').flatMap(({ od, do: dokad, a }) => miejscaZerowe(Float64Array.from({ length: a.length - 1 }, (_, k) => (k + 1) * a[k + 1]!), dokad - od).map((t) => od + t));
  const x = szczyty.find((s) => Math.abs(s - q.x) < 0.02);
  return x === undefined ? q : { pret: q.pret, x };
}
/** Punkty dokładane po kolei zbiegają do jednego miejsca, więc te, które leżą obok siebie, są jednym przegubem. */
const scalone = (t: readonly Miejsce[]): Miejsce[] => t.reduce<Miejsce[]>((s, q) => (s.some((p) => p.pret === q.pret && Math.abs(p.x - q.x) < 1e-3) ? s : [...s, q]), []);

/**
 * Oszacowanie od dołu dla mechanizmu, który ktoś postawił: w jego przegubach stoi M_pl, a resztę układa się najlepiej, jak się da. Jeżeli gdzieś
 * i tak wychodzi więcej niż M_pl, cały rozkład zmniejsza się tyle razy. null = nie ma takiego rozkładu, bo to nie jest mechanizm.
 */
export function rozkladMechanizmu(z: ZadanieGraniczne, m: Mechanizm): Rozklad | null {
  if (m.mnoznik === null) return null;
  // Momenty od nadliczbowych mają siedem pewnych cyfr, więc mniejsza różnica między równaniami dwóch przegubów nie jest prawdziwa.
  const r = ukladRownan(z.stopien, 10 * ZAOKRAGLENIE);
  for (const [i, q] of m.przeguby.entries()) {
    if (m.zalamania[i] === 0) continue;
    const [M, n] = [wMiejscu(z, q), z.nosnosci[q.pret]!.w(q.x)];
    r.dodaj({ wiersz: Float64Array.from(M.slice(1)), prawa: (m.zalamania[i]! > 0 ? n.dol : -n.gora) - m.mnoznik * M[0]! });
  }
  const X0 = Array.from(r.rozwiazanie());
  // Kierunki, w których nadliczbowe mogą się jeszcze zmieniać, gdy mechanizm obejmuje tylko część konstrukcji: jedna z wolnych równa się 1, a pozostałe wolne zeru.
  const jedynka = (k: number) => Float64Array.from({ length: z.stopien }, (_, i) => Number(i === k));
  const wolne = Array.from({ length: z.stopien }, (_, k) => k).filter((k) => r.dodaj({ wiersz: jedynka(k), prawa: 0 }));
  const swobodne = wolne.map((k) => {
    const jednorodne = ukladRownan(z.stopien, 10 * ZAOKRAGLENIE);
    for (const [i, q] of m.przeguby.entries()) if (m.zalamania[i] !== 0) jednorodne.dodaj({ wiersz: Float64Array.from(wMiejscu(z, q).slice(1)), prawa: 0 });
    for (const inna of wolne) jednorodne.dodaj({ wiersz: jedynka(inna), prawa: Number(inna === k) });
    return Array.from(jednorodne.rozwiazanie());
  });
  const poczatek = rozkladOd(z, m.mnoznik, X0);
  if (swobodne.length === 0) return poczatek;
  // Szukamy najmniejszego t = T0 − s, przy którym |M| ≤ t·M_pl wszędzie. Przy s = 0 warunki spełnia rozkład, od którego zaczynamy.
  const T0 = poczatek.wykorzystanie;
  const miejsca = naPoczatek(z);
  let rozklad = poczatek;
  for (let krok = 0; krok < 60; krok++) {
    const w = warunki(z, miejsca).map((q) => ({ a: [q.b, ...swobodne.map((v) => v.reduce((s, x, i) => s + x * q.a[i + 1]!, 0))], b: Math.max(T0 * q.b - (m.mnoznik! * q.a[0]! + X0.reduce((s, x, i) => s + x * q.a[i + 1]!, 0)), 0) }));
    const lp = maksymalizuj([1, ...swobodne.map(() => 0)], w.map((q) => q.a), w.map((q) => q.b));
    if (!lp) return rozklad;
    rozklad = rozkladOd(z, m.mnoznik, X0.map((x, i) => x + swobodne.reduce((s, v, k) => s + lp.x[k + 1]! * v[i]!, 0)));
    if (rozklad.wykorzystanie <= (T0 - lp.x[0]!) * (1 + ZAOKRAGLENIE)) return rozklad;
    miejsca.push(rozklad.najgorzej);
  }
  return rozklad;
}

// --- Miejsca i przegląd mechanizmów ---

/** Miejsce, w którym warto stawiać przegub. `ruchome` = pod obciążeniem ciągłym, gdzie największego momentu trzeba dopiero poszukać. */
export interface Kandydat extends Miejsce { ruchome: { od: number; do: number } | null }

export function kandydaci({ uklad, wynik: { model, obciazenia }, wynik, nosnosci }: ZadanieGraniczne): Kandydat[] {
  const lista: Kandydat[] = [];
  model.wezly.forEach((_, w) => {
    const konce = model.prety.flatMap((p) => (['od', 'do'] as const).filter((k) => p[k] === w && !zwyklyPrzegub(p, k)).map((k) => ({ p, k })));
    const trzyma = (uklad.wezly[w]!.podpora?.wiezy.wokolZ ?? 'wolny') !== 'wolny';
    const M = silyWezla(wynik, 0, w)[2];
    if (konce.length + Number(trzyma) < 2) return;
    // Dwa pręty w węźle bez momentu mają ten sam moment, więc przegub powstaje w słabszym. Gdy jeden jest słabszy górą, a drugi dołem, w grze są oba.
    const n = konce.map(({ p, k }) => nosnosci[p.nr]!.w(k === 'od' ? 0 : p.L));
    const slabszy = konce.length === 2 && !trzyma && M === 0 ? [0, 1].find((i) => Math.max(n[i]!.dol, n[i]!.gora) <= Math.min(n[1 - i]!.dol, n[1 - i]!.gora) + 1e-9) : undefined;
    const stoja = slabszy === undefined ? konce : [konce[slabszy]!];
    lista.push(...stoja.map(({ p, k }) => ({ pret: p.nr, x: k === 'od' ? 0 : p.L, ruchome: null })));
  });
  for (const p of model.prety) {
    const o = obciazenia.przypadki[0]!.prety[p.nr];
    const g = obciazenia.granice[p.nr]!;
    if (o?.skoki) g.forEach((x, j) => { if (x > BLISKO && x < p.L - BLISKO && [0, 1, 2, 3, 4, 5].some((k) => o.skoki![6 * j + k] !== 0)) lista.push({ pret: p.nr, x, ruchome: null }); });
    if (o?.ciagle) {
      const obciazone = Array.from({ length: g.length - 1 }, (_, j) => j).filter((j) => [1, 2, 7, 8].some((k) => o.ciagle![12 * j + k] !== 0));
      if (obciazone.length > 0) { const [od, dokad] = [g[obciazone[0]!]!, g[obciazone.at(-1)! + 1]!]; lista.push({ pret: p.nr, x: (od + dokad) / 2, ruchome: { od, do: dokad } }); }
    }
  }
  return lista;
}

const PRZEGLAD = 12;

/** Przesuwa przeguby pod obciążeniem ciągłym tam, gdzie ten mechanizm daje najmniej. */
export function ustawPrzeguby(z: ZadanieGraniczne, przeguby: readonly Kandydat[]): Mechanizm {
  let teraz = [...przeguby];
  const licz = (t: readonly Miejsce[]) => mechanizm(z, t.map(({ pret, x }) => ({ pret, x }))).mnoznik ?? Infinity;
  const ruchome = teraz.flatMap((q, i) => (q.ruchome ? [i] : []));
  const ZLOTY = (Math.sqrt(5) - 1) / 2;
  for (let obieg = 0; obieg < (ruchome.length > 1 ? 12 : 1); obieg++) {
    const przed = teraz.map((q) => q.x);
    for (const i of ruchome) {
      const przy = (x: number) => licz(teraz.map((q, k) => (k === i ? { ...q, x } : q)));
      // Siła na tym samym odcinku robi w tej zależności drugi dołek, więc najpierw przegląd, a dopiero potem dokładne szukanie w najlepszym miejscu.
      const [poczatek, koniec] = [teraz[i]!.ruchome!.od + 1e-4, teraz[i]!.ruchome!.do - 1e-4];
      const probki = Array.from({ length: PRZEGLAD + 1 }, (_, k) => poczatek + ((koniec - poczatek) * k) / PRZEGLAD);
      const wartosci = probki.map(przy);
      const naj = wartosci.reduce((n, v, k) => (v < wartosci[n]! ? k : n), 0);
      let [a, b] = [probki[Math.max(naj - 1, 0)]!, probki[Math.min(naj + 1, PRZEGLAD)]!];
      let [c, d] = [b - ZLOTY * (b - a), a + ZLOTY * (b - a)];
      let [fc, fd] = [przy(c), przy(d)];
      while (b - a > 1e-6) {
        if (fc <= fd) {
          [b, d, fd] = [d, c, fc];
          c = b - ZLOTY * (b - a);
          fc = przy(c);
        } else {
          [a, c, fc] = [c, d, fd];
          d = a + ZLOTY * (b - a);
          fd = przy(d);
        }
      }
      teraz = teraz.map((q, k) => (k === i ? { ...q, x: (a + b) / 2 } : q));
    }
    if (teraz.every((q, i) => Math.abs(q.x - przed[i]!) < 1e-5)) break;
  }
  return mechanizm(z, teraz.map(({ pret, x }) => ({ pret, x })));
}

const [NAJWIECEJ_PROB, DUZA_RAMA] = [6000, 6];

/**
 * Wszystkie mechanizmy o jednym ruchu, w których każdy przegub pracuje, od najmniejszego obciążenia. Tak robi się to na zajęciach: wypisuje
 * schematy i wybiera najmniejszy. @param ile tyle najlepszych dostaje dokładne położenia przegubów pod obciążeniem ciągłym
 */
export function mechanizmy(z: ZadanieGraniczne, ile = 8): Mechanizm[] {
  const miejsca = kandydaci(z);
  const znalezione: { m: Mechanizm; q: Kandydat[] }[] = [];
  // Najpierw mechanizmy z jednym przegubem, potem z dwoma i tak dalej, więc w dużej ramie zdążą się pokazać wszystkie proste.
  let proby = z.uklad.prety.length > DUZA_RAMA ? NAJWIECEJ_PROB / 10 : NAJWIECEJ_PROB;
  const szukaj = (od: number, wybrane: Kandydat[], ile: number) => {
    if (wybrane.length === ile) {
      if (--proby < 0) return;
      const m = mechanizm(z, wybrane);
      if (m.mnoznik !== null && m.zalamania.every((v) => v !== 0)) znalezione.push({ m, q: wybrane });
      return;
    }
    for (let i = od; i <= miejsca.length - (ile - wybrane.length) && proby > 0; i++) szukaj(i + 1, [...wybrane, miejsca[i]!], ile);
  };
  for (let n = 1; n <= z.stopien + 1 && proby > 0; n++) szukaj(0, [], n);
  // Położenie w połowie przęsła zawyża wynik o kilka procent, więc przed wyborem najlepszych zostawiamy zapas.
  return znalezione.sort((a, b) => a.m.mnoznik! - b.m.mnoznik!).slice(0, ile).map(({ m, q }) => (q.some((k) => k.ruchome) ? ustawPrzeguby(z, q) : m)).sort((a, b) => a.mnoznik! - b.mnoznik!);
}


/**
 * Lista do pokazania. W dużej ramie zestawów przegubów jest za dużo, żeby przejrzeć wszystkie, a najmniejszy mechanizm wskazują wtedy
 * miejsca, w których rozkład statyczny dochodzi do M_pl.
 */
export function schematyZniszczenia(z: ZadanieGraniczne, graniczna: Graniczna | null, ile = 8): Mechanizm[] {
  const lista = mechanizmy(z, ile);
  if (!graniczna || (lista[0] && lista[0].mnoznik! < graniczna.mnoznik * (1 + 1e-4))) return lista;
  let przeguby = graniczna.przeguby;
  let m = mechanizm(z, przeguby);
  // Gdy konstrukcja łamie się w dwóch miejscach naraz, wystarczy jeden z tych mechanizmów.
  for (let i = przeguby.length - 1; i >= 0 && m.ruchy > 1; i--) {
    const mniej = przeguby.filter((_, k) => k !== i);
    const bez = mechanizm(z, mniej);
    if (bez.ruchy >= 1) [przeguby, m] = [mniej, bez];
  }
  const pracuja = m.przeguby.filter((_, i) => m.zalamania[i] !== 0);
  const naj = m.mnoznik === null ? null : mechanizm(z, pracuja);
  return naj && naj.mnoznik !== null ? [naj, ...lista].slice(0, ile) : lista;
}

/** Obciążenie graniczne. `krotko` to q albo P, gdy siła jest jedna, a inaczej krotność. `wartosci` to wszystkie siły przy tym mnożniku. */
export function zapisObciazenia(uklad: Uklad, mnoznik: number): { krotko: string; wartosci: string[] } {
  const czesci = uklad.obciazenia.flatMap((o) => {
    switch (o.rodzaj) {
      case 'sila': case 'silaWezla': return o.P === 0 ? [] : [`P = ${czteryCyfry(Math.abs(o.P) * mnoznik)}\u202fkN`];
      case 'moment': case 'momentWezla': return o.M === 0 ? [] : [`M = ${czteryCyfry(Math.abs(o.M) * mnoznik)}\u202fkNm`];
      case 'liniowe': return o.q1 === 0 && o.q2 === 0 ? [] : [`q = ${czteryCyfry(Math.max(Math.abs(o.q1), Math.abs(o.q2)) * mnoznik)}\u202fkN/m`];
      default: return [];
    }
  });
  const wartosci = [...new Set(czesci)];
  return { krotko: wartosci.length === 1 ? wartosci[0]! : `${czteryCyfry(mnoznik)} razy obciążenie`, wartosci };
}
