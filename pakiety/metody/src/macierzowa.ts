/**
 * Metoda przemieszczeń w ujęciu macierzowym: numeracja, tablica powiązań, macierze elementów, agregacja, skreślenie podpór i siły.
 * Macierze składają się z wzorów z wykładu, a nie z macierzy silnika, więc test porównuje dwa niezależne rachunki.
 *
 * Znaki jak na zajęciach: u w prawo, v w dół, φ i moment zgodnie z zegarem. Belka ma w węźle v i φ, rama także u, a kratownica u i v.
 */
import { jestKratownica, obrotWPlaszczyznie, ostrzezenia, policzBezOstrzezen, policzUklad, przegubNaKoncu, rachunek, zbudujModel, type Policzony, type PretModelu, type Rachunek, type Uklad, type ZUwagami } from '@strzemie/uklady';
import { iloczyn2, kierunekPodpory, osiePretaKartki, RUCHY_KARTKI, silyUtwierdzonego, silyWezla, wypadkowePreta, ZNAK_RUCHU, type Plaski, type RuchKartki } from './kartka.ts';
import { ukladRownan } from './lancuch.ts';
import { postawBlokady, samaSztywnosc, stanBlokady, type SilyKoncowe, type SilyPreta } from './metodaPrzemieszczen.ts';
import { doCyfr, sztywnoscPorownawcza } from './metodaSil.ts';
import { ruchPodpory } from './praca.ts';
import { mnoznikiPrzyczyn, odPrzyczyn, PRZYCZYNY, type Przyczyna } from './zadanie.ts';

export type CoPrzemieszczenie = 'u' | 'v' | 'fi';

export interface KoniecElementu {
  pret: string;
  koniec: 'od' | 'do';
}

export interface OpcjeMacierzy {
  redukcja?: boolean;
}

export interface Przemieszczenie {
  wezel: string;
  nr: number;
  co: CoPrzemieszczenie;
  /** Kierunek przesunięcia na kartce. null = obrót. */
  kierunek: Plaski | null;
  /** Podpora trzyma je sztywno, na sprężynie o tej sztywności albo wcale. */
  podpora: 'zablokowane' | number | null;
  /** O ile podpora sama się ruszyła. */
  oIle: number;
  wPrzegubie: KoniecElementu | null;
}

/** Element ma tyle rodzajów, ile miejsc na przegub. Obrót w przegubie znika z macierzy, czyli robi się redukcję statyczną. */
export type TypElementu = 'sztywny' | 'przegubOd' | 'przegubDo' | 'przegubowy';

/** Wyraz macierzy ze wzoru: `k`·EI/l^`potega` albo ±EA/l. */
export interface Wyraz { k: number; potega: number; czego: 'EI' | 'EA' }

export interface Element {
  nr: number;
  id: string;
  konce: readonly [string, string];
  L: number;
  EI: number;
  EA: number;
  typ: TypElementu;
  /** Przemieszczenia elementu po kolei: co i na którym końcu. */
  swoje: { co: CoPrzemieszczenie; koniec: 'od' | 'do' }[];
  /** Tablica powiązań: numer w układzie każdego z nich, od zera. */
  numery: number[];
  /** Wzory w osiach elementu. null = zero. */
  wzory: (Wyraz | null)[][];
  lokalna: number[][];
  /** Kąt od poziomu zgodnie z zegarem, stopnie. */
  kat: number;
  /** Zamiana przemieszczeń z osi węzłów na osie elementu. */
  T: number[][];
  /** Macierz w osiach węzłów. */
  K: number[][];
  /** Siły węzłowe od tego, co leży na elemencie, w osiach węzłów. */
  R0: Record<Przyczyna, number[]>;
}

export interface MetodaMacierzowa extends ZUwagami {
  uklad: Uklad;
  wprost: Policzony;
  rodzaj: 'belka' | 'rama' | 'kratownica';
  przemieszczenia: Przemieszczenie[];
  elementy: Element[];
  K: number[][];
  R0: Record<Przyczyna, number[]>;
  /** Siły i momenty przyłożone w węzłach. */
  P: number[];
  /** Numery równań, które zostają po skreśleniu podpór. */
  wolne: number[];
  /** Układ ze wszystkimi węzłami zablokowanymi: trzy przyczyny, a potem każde przemieszczenie równe 1. */
  podstawowy: Policzony;
  /** EI albo EA, przez które dzieli się macierz. */
  porownawcza: number;
  /** EA przyjęte tu, bo zadanie go nie podało. W wielokrotnościach EI, 1/m². */
  przyjeteEA: number | null;
}

export type WynikMacierzowej = { ok: true; metoda: MetodaMacierzowa } | { ok: false; powod: string };

/** Tyle razy EA jest większe od EI w dwuteowniku 240, 1/m². Rama bez podanego EA nie dałaby się inaczej wpisać w macierz. */
export const EA_DO_EI = 100;

const mnoz = (A: readonly (readonly number[])[], B: readonly (readonly number[])[]): number[][] => A.map((w) => B[0]!.map((_, j) => w.reduce((s, v, k) => s + v * B[k]![j]!, 0)));
const transponuj = (A: readonly (readonly number[])[]): number[][] => A[0]!.map((_, j) => A.map((w) => w[j]!));
export const razyWektor = (A: readonly (readonly number[])[], x: readonly number[]): number[] => A.map((w) => w.reduce((s, v, k) => s + v * x[k]!, 0));

const ZGINANIE: Record<TypElementu, { swoje: Element['swoje']; wzory: (readonly [number, number])[][] }> = {
  sztywny: {
    swoje: [{ co: 'v', koniec: 'od' }, { co: 'fi', koniec: 'od' }, { co: 'v', koniec: 'do' }, { co: 'fi', koniec: 'do' }],
    wzory: [[[12, 3], [6, 2], [-12, 3], [6, 2]], [[6, 2], [4, 1], [-6, 2], [2, 1]], [[-12, 3], [-6, 2], [12, 3], [-6, 2]], [[6, 2], [2, 1], [-6, 2], [4, 1]]],
  },
  przegubOd: { swoje: [{ co: 'v', koniec: 'od' }, { co: 'v', koniec: 'do' }, { co: 'fi', koniec: 'do' }], wzory: [[[3, 3], [-3, 3], [3, 2]], [[-3, 3], [3, 3], [-3, 2]], [[3, 2], [-3, 2], [3, 1]]] },
  przegubDo: { swoje: [{ co: 'v', koniec: 'od' }, { co: 'fi', koniec: 'od' }, { co: 'v', koniec: 'do' }], wzory: [[[3, 3], [3, 2], [-3, 3]], [[3, 2], [3, 1], [-3, 2]], [[-3, 3], [-3, 2], [3, 3]]] },
  przegubowy: { swoje: [{ co: 'v', koniec: 'od' }, { co: 'v', koniec: 'do' }], wzory: [[[0, 3], [0, 3]], [[0, 3], [0, 3]]] },
};

/** Macierz elementu w jego osiach, na literach. @param zEA czy element ma też przesunięcia wzdłuż osi */
export function wzoryElementu(typ: TypElementu, zEA: boolean): Pick<Element, 'swoje' | 'wzory'> {
  const { swoje, wzory } = ZGINANIE[typ];
  const zginanie = (co: Element['swoje'][number]) => swoje.findIndex((s) => s.co === co.co && s.koniec === co.koniec);
  const wszystkie = (['od', 'do'] as const).flatMap((koniec) => [...(zEA ? [{ co: 'u' as const, koniec }] : []), ...swoje.filter((s) => s.koniec === koniec)]);
  return {
    swoje: wszystkie,
    wzory: wszystkie.map((a) => wszystkie.map((b): Wyraz | null => {
      if (a.co === 'u' || b.co === 'u') return a.co === b.co ? { k: a.koniec === b.koniec ? 1 : -1, potega: 1, czego: 'EA' } : null;
      const [k, potega] = wzory[zginanie(a)]![zginanie(b)]!;
      return k === 0 ? null : { k, potega, czego: 'EI' };
    })),
  };
}

export function metodaMacierzowa(zadany: Uklad, { redukcja = true }: OpcjeMacierzy = {}): WynikMacierzowej {
  const kratownica = (() => { const w = policzBezOstrzezen(zadany); return w.ok && jestKratownica(w); })();
  const { prety: zadane } = zbudujModel(zadany);
  const bezEA = zadany.prety.some((p) => { const s = zadany.przekroje.find((q) => q.id === p.przekroj)!; return s.rodzaj === 'sztywnosc' && s.EA === undefined; });
  const uklad = samaSztywnosc(zadany, (p) => (bezEA ? EA_DO_EI * p.cechy.E * p.cechy.I : p.cechy.EA));
  const wprost = policzUklad(uklad);
  if (!wprost.ok) return { ok: false, powod: wprost.uwagi[0]!.tresc };
  const { model } = wprost;
  if (model.laczniki.length > 0) return { ok: false, powod: 'Belki leżą tu na sobie, a macierze z zajęć są dla prętów połączonych w węzłach.' };
  const inny = model.prety.find((p) => p.konce.some((k, i) => k !== Infinity && !(k === 0 && i % 6 > 2)));
  if (inny) return { ok: false, powod: `Pręt ${inny.dane.id} ma na końcu połączenie, dla którego nie ma tu macierzy. Zostaw w nim zwykły przegub.` };

  const prosta = zadane.every((p) => Math.abs(p.osie[1]!) < 1e-9 && p.osie[0]! > 0) && uklad.wezly.every((w) => !w.podpora?.obrot?.z);
  const wzdluz = uklad.obciazenia.some((o) => o.rodzaj === 'temperatura' ? (o.rownomierna ?? 0) !== 0 : o.rodzaj === 'osiadanie' ? (o.ruch.x ?? 0) !== 0 : false)
    || model.prety.some((p) => wypadkowePreta(p, wprost.obciazenia.granice[p.nr]!, wprost.obciazenia.przypadki[0]!.prety[p.nr]!).some((q) => Math.abs(q.sila[0]) > 1e-9)) || model.wezly.some((_, w) => Math.abs(silyWezla(wprost, 0, w)[0]) > 1e-9);
  const rodzaj = kratownica ? 'kratownica' : prosta && !wzdluz ? 'belka' : 'rama';

  const przegub = (nr: number, k: 'od' | 'do') => przegubNaKoncu(model.prety[nr]!, k);
  /** W węźle z samych przegubów nie ma obrotu, chyba że trzyma go podpora i to ona odbiera moment. */
  const obracaSie = (w: number) => (uklad.wezly[w]!.podpora?.wiezy.wokolZ ?? 'wolny') !== 'wolny' || model.prety.some((p) => (p.od === w && !przegub(p.nr, 'od')) || (p.do === w && !przegub(p.nr, 'do')));
  const osiadanie = odPrzyczyn(wprost, ['osiadanie']);
  // Belkę numeruje się od lewej do prawej, a ramę w kolejności węzłów z zadania.
  const kolejno = model.wezly.map((_, w) => w).sort((a, b) => (rodzaj === 'belka' ? model.wezly[a]!.x - model.wezly[b]!.x : a - b));
  const przemieszczenia = kolejno.flatMap((nr): Przemieszczenie[] => {
    const { id, podpora } = uklad.wezly[nr]!;
    const jedno = (co: CoPrzemieszczenie): Przemieszczenie => {
      const ruch: RuchKartki = co === 'u' ? 'x' : co === 'v' ? 'y' : 'wokolZ';
      const v = podpora?.wiezy[ruch] ?? 'wolny';
      return { wezel: id, nr, co, kierunek: ruch === 'wokolZ' ? null : kierunekPodpory(uklad, nr, ruch), podpora: v === 'wolny' ? null : v === 'zablokowany' ? 'zablokowane' : v.sztywnosc, oIle: ZNAK_RUCHU[ruch] * ruchPodpory(osiadanie, id, ruch), wPrzegubie: null };
    };
    const wPrzegubach = redukcja || rodzaj === 'kratownica' ? [] : model.prety.flatMap((p) => (['od', 'do'] as const).flatMap((koniec): Przemieszczenie[] =>
      (p[koniec] === nr && przegub(p.nr, koniec) ? [{ wezel: id, nr, co: 'fi', kierunek: null, podpora: null, oIle: 0, wPrzegubie: { pret: p.dane.id, koniec } }] : [])));
    return [...(rodzaj === 'belka' ? [] : [jedno('u')]), jedno('v'), ...(rodzaj !== 'kratownica' && obracaSie(nr) ? [jedno('fi')] : []), ...wPrzegubach];
  });
  const numer = (p: PretModelu, { co, koniec }: Element['swoje'][number]) => {
    const wlasny = co === 'fi' && przegub(p.nr, koniec);

    return przemieszczenia.findIndex((q) => (wlasny ? q.wPrzegubie?.pret === p.dane.id && q.wPrzegubie.koniec === koniec : q.wPrzegubie === null && q.nr === p[koniec] && q.co === co));
  };
  const elementy = model.prety.map((p): Element => {
    const typ: TypElementu = !redukcja && rodzaj !== 'kratownica' ? 'sztywny' : przegub(p.nr, 'od') ? (przegub(p.nr, 'do') ? 'przegubowy' : 'przegubOd') : przegub(p.nr, 'do') ? 'przegubDo' : 'sztywny';
    const { swoje, wzory } = wzoryElementu(typ, rodzaj !== 'belka');
    const [EI, EA] = [obrotWPlaszczyznie(p.osie) === 'obrot' ? p.cechy.E * p.cechy.I : p.cechy.E * p.cechy.Ibok, p.cechy.EA];
    const lokalna = wzory.map((w) => w.map((q) => (q ? (q.k * (q.czego === 'EA' ? EA : EI)) / p.L ** q.potega : 0)));
    const osie = osiePretaKartki(p);
    const os = (co: 'u' | 'v') => (co === 'u' ? osie.wzdluz : osie.poprzek);
    // Element obrócony tylko zgina się w poprzek swojej osi, ale jego węzły ruszają się w prawo i w dół.
    const T = swoje.map((a) => swoje.map((b) => {
      if (a.koniec !== b.koniec) return 0;
      if (a.co === 'fi' || b.co === 'fi') return Number(a.co === b.co);
      return iloczyn2(os(a.co), kierunekPodpory(uklad, p[a.koniec], b.co === 'u' ? 'x' : 'y'));
    }));
    const K = mnoz(transponuj(T), mnoz(lokalna, T));
    const R0 = (prz: Przyczyna): number[] => {
      const f = silyUtwierdzonego(p, wprost.obciazenia.granice[p.nr]!, wprost.obciazenia.przypadki[PRZYCZYNY.indexOf(prz)]!.prety[p.nr]!);
      const [a, b] = [f.od[2], f.do[2]];
      // Przegub nie przenosi momentu: znika on z końca, a na drugi przechodzi połowa.
      const M = { sztywny: [a, b], przegubDo: [a - b / 2, 0], przegubOd: [0, b - a / 2], przegubowy: [0, 0] }[typ] as [number, number];
      const S = (M[0] - a + M[1] - b) / p.L;
      return swoje.map((q) => {
        if (q.co === 'fi') return M[q.koniec === 'od' ? 0 : 1];
        const sila = f[q.koniec];
        const z = q.koniec === 'od' ? S : -S;
        return iloczyn2([sila[0] + z * osie.poprzek[0], sila[1] + z * osie.poprzek[1]], kierunekPodpory(uklad, p[q.koniec], q.co === 'u' ? 'x' : 'y'));
      });
    };
    return {
      nr: p.nr, id: p.dane.id, konce: [p.dane.od, p.dane.do], L: p.L, EI, EA, typ, swoje, wzory, lokalna, T, K, numery: swoje.map((q) => numer(p, q)),
      kat: (Math.atan2(osie.wzdluz[1], osie.wzdluz[0]) * 180) / Math.PI, R0: { sily: R0('sily'), temperatura: R0('temperatura'), osiadanie: R0('osiadanie') },
    };
  });

  const n = przemieszczenia.length;
  const K = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
  for (const e of elementy) e.numery.forEach((i, a) => e.numery.forEach((j, b) => { K[i]![j]! += e.K[a]![b]!; }));
  przemieszczenia.forEach((q, i) => { if (typeof q.podpora === 'number') K[i]![i]! += q.podpora; });
  const zloz = (prz: Przyczyna) => { const t = przemieszczenia.map(() => 0); for (const e of elementy) e.numery.forEach((i, a) => { t[i]! += e.R0[prz][a]!; }); return t; };

  const podstawowy = policzUklad(postawBlokady(uklad, przemieszczenia.filter((q) => q.wPrzegubie === null).map(({ wezel, co }) => ({ wezel, ruch: co === 'u' ? 'x' : co === 'v' ? 'y' : 'wokolZ' }))));
  if (!podstawowy.ok) return { ok: false, powod: podstawowy.uwagi[0]!.tresc };
  return {
    ok: true,
    metoda: {
      uklad, wprost, uwagi: ostrzezenia(wprost, podstawowy), rodzaj, przemieszczenia, elementy, K, R0: { sily: zloz('sily'), temperatura: zloz('temperatura'), osiadanie: zloz('osiadanie') },
      P: przemieszczenia.map((q) => { if (q.wPrzegubie) return 0; const F = silyWezla(wprost, 0, q.nr); return q.kierunek ? iloczyn2([F[0], F[1]], q.kierunek) : F[2]; }),
      wolne: przemieszczenia.flatMap((q, i) => (q.podpora === 'zablokowane' ? [] : [i])), podstawowy,
      porownawcza: kratownica ? Math.min(...elementy.map((e) => e.EA)) : sztywnoscPorownawcza(zadany), przyjeteEA: bezEA && rodzaj === 'rama' ? EA_DO_EI : null,
    },
  };
}

export interface UkladZredukowany { K: number[][]; R0: number[]; P: number[]; q: number[] }

const doWezlow = (m: MetodaMacierzowa, przyczyny: readonly Przyczyna[]) => ({ R0: m.P.map((_, i) => przyczyny.reduce((s, p) => s + m.R0[p][i]!, 0)), P: przyczyny.includes('sily') ? m.P : m.P.map(() => 0), osiada: przyczyny.includes('osiadanie') });

/** Równania po skreśleniu podpór. Osiadanie zablokowanej podpory przechodzi do R₀, a sprężyny do P. */
export function zredukowany(m: MetodaMacierzowa, przyczyny: readonly Przyczyna[], cyfry?: number): UkladZredukowany {
  const o = (v: number) => (cyfry === undefined ? v : doCyfr(v, cyfry));
  const { R0, P, osiada } = doWezlow(m, przyczyny);
  const K = m.wolne.map((i) => m.wolne.map((j) => o(m.K[i]![j]! / m.porownawcza) * m.porownawcza));
  const wolneR0 = m.wolne.map((i) => o(R0[i]! + (osiada ? m.przemieszczenia.reduce((s, q, j) => (q.podpora === 'zablokowane' ? s + m.K[i]![j]! * q.oIle : s), 0) : 0)));
  const wolneP = m.wolne.map((i) => { const q = m.przemieszczenia[i]!; return o(P[i]! + (osiada && typeof q.podpora === 'number' ? q.podpora * q.oIle : 0)); });
  const u = ukladRownan(m.wolne.length);
  K.forEach((w, i) => u.dodaj({ wiersz: Float64Array.from(w), prawa: wolneP[i]! - wolneR0[i]! }));
  return { K, R0: wolneR0, P: wolneP, q: Array.from(u.rozwiazanie(), (v) => o(v * m.porownawcza) / m.porownawcza) };
}

/** Wszystkie przemieszczenia po kolei, razem z zerami i osiadaniami podpór. */
export function wszystkiePrzemieszczenia(m: MetodaMacierzowa, przyczyny: readonly Przyczyna[], q: readonly number[]): number[] {
  return m.przemieszczenia.map((p, i) => (p.podpora === 'zablokowane' ? (przyczyny.includes('osiadanie') ? p.oIle : 0) : q[m.wolne.indexOf(i)]!));
}

/** R_e = K_e·q_e + R₀ₑ, w osiach węzłów. */
export const silyElementu = (e: Element, przyczyny: readonly Przyczyna[], q: readonly number[]): number[] =>
  razyWektor(e.K, e.numery.map((i) => q[i]!)).map((v, a) => v + przyczyny.reduce((s, p) => s + e.R0[p][a]!, 0));

/** Siły na końcach z tych samych wektorów, w znakach z wykresów, i reakcje podpór. @param q wszystkie przemieszczenia */
export function silyMacierzowe(m: MetodaMacierzowa, przyczyny: readonly Przyczyna[], q: readonly number[]): SilyKoncowe & { R: number[] } {
  const prety = m.elementy.map((e): SilyPreta => {
    const R = silyElementu(e, przyczyny, q);
    const osie = osiePretaKartki(m.wprost.model.prety[e.nr]!);
    const koniec = (k: 'od' | 'do') => {
      let [F, M]: [Plaski, number] = [[0, 0], 0];
      e.swoje.forEach((s, a) => {
        if (s.koniec !== k) return;
        if (s.co === 'fi') M = R[a]!;
        else { const d = m.przemieszczenia[e.numery[a]!]!.kierunek!; F = [F[0] + R[a]! * d[0], F[1] + R[a]! * d[1]]; }
      });
      const s = k === 'od' ? -1 : 1;
      return { M, T: s * iloczyn2(F, osie.poprzek), N: m.rodzaj === 'belka' ? 0 : s * iloczyn2(F, osie.wzdluz) };
    };
    const [a, b] = [koniec('od'), koniec('do')];
    return { M: { od: a.M, do: b.M }, T: { od: a.T, do: b.T }, N: { od: a.N, do: b.N } };
  });
  const { R0, P, osiada } = doWezlow(m, przyczyny);
  // Reakcja w wierszu, który skreślono, to K·q + R₀ − P. Sprężyna jest w K, więc tam zostaje sama siła k·q.
  const R = razyWektor(m.K, q).map((v, i) => { const p = m.przemieszczenia[i]!; return p.podpora === 'zablokowane' ? v + R0[i]! - P[i]! : typeof p.podpora === 'number' ? -p.podpora * (q[i]! - (osiada ? p.oIle : 0)) : 0; });
  const reakcje = m.uklad.wezly.map((w, nr) => {
    if (!w.podpora || RUCHY_KARTKI.every((r) => w.podpora!.wiezy[r] === 'wolny')) return null;
    return m.przemieszczenia.reduce((s, p, i) => (p.nr !== nr ? s : p.kierunek ? [s[0] + R[i]! * p.kierunek[0], s[1] + R[i]! * p.kierunek[1], s[2]] as const : [s[0], s[1], s[2] + R[i]!] as const), [0, 0, 0] as readonly [number, number, number]);
  });
  return { prety, reakcje, R };
}

/** Stan układu przy tych przemieszczeniach, do wykresów i odkształcenia. Z samych zer i jednej jedynki robi się kolumnę macierzy K. */
export function stanPrzyQ(m: MetodaMacierzowa, przyczyny: readonly Przyczyna[], q: readonly number[]): Rachunek {
  const wezlowe = q.filter((_, i) => m.przemieszczenia[i]!.wPrzegubie === null);

  return stanBlokady(m.uklad, m.podstawowy, rachunek(m.podstawowy, mnoznikiPrzyczyn(m.podstawowy, przyczyny).map((v, i) => (i < PRZYCZYNY.length ? v : wezlowe[i - PRZYCZYNY.length]!))));
}
