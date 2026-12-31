/**
 * Metoda przemieszczeń w ujęciu klasycznym: blokady w węzłach, łańcuch kinematyczny, stany z = 1 i od obciążenia, reakcje w blokadach,
 * równania i siły na końcach prętów. Momenty wychodzą ze wzorów transformacyjnych, a silnik daje tylko siły pręta utwierdzonego pod tym,
 * co na nim leży, i wykresy do narysowania. Testy porównują oba rachunki.
 *
 * Znaki jak na zajęciach: przesuw w prawo i w dół, obrót, ψ i moment na końcu pręta zgodnie z zegarem.
 */
import { jestKratownica, ostrzezenia, policzUklad, rachunek, zbudujModel, type ObciazenieUkladu, type PodporaWezla, type Policzony, type PretModelu, type Rachunek, type Uklad, type ZUwagami } from '@strzemie/uklady';
import {
  dodajSily, iloczyn2, kierunekPodpory, miejsce, osiePretaKartki, razy2, RUCHY_KARTKI, silyUtwierdzonego, silyWezla, suma2, wypadkowePreta, ZNAK_RUCHU, type Plaski, type RuchKartki, type Sily,
} from './kartka.ts';
import { rownaniePodpory, rownaniePreta, ruchLancucha, ukladRownan, type PretLancucha, type Rownanie, type RuchLancucha } from './lancuch.ts';
import { doCyfr, rozwiaz, sztywnoscPorownawcza } from './metodaSil.ts';
import { ruchPodpory } from './praca.ts';
import { mnoznikiPrzyczyn, odPrzyczyn, PRZYCZYNY, wedlugPrzyczyn, type Przyczyna } from './zadanie.ts';

export type Niewiadoma =
  /** φ węzła, w którym stoi blokada obrotu. */
  | { co: 'obrot'; wezel: string }
  /** Przesuw, który zatrzymuje dodana podpora. `x` w prawo, `y` w dół, a przy podporze pod kątem wzdłuż jej osi. */
  | { co: 'przesuw'; wezel: string; ruch: 'x' | 'y' };

/** Od typu pręta zależy wzór transformacyjny. Wspornik jest statycznie wyznaczalny, więc oddaje tylko swoje siły węzłowi. */
export type TypPreta = 'utwierdzony' | 'przegubDo' | 'przegubOd' | 'przegubowy' | 'wspornik';

export interface PretMetody extends PretLancucha {
  nr: number;
  id: string;
  /** Nazwy węzłów na początku i na końcu. */
  konce: readonly [string, string];
  EI: number;
  typ: TypPreta;
  wLancuchu: boolean;
}

export interface MomentyKoncow { od: number; do: number }

export interface StanMetody {
  /** Obroty węzłów. */
  fi: number[];
  ruch: RuchLancucha;
  momenty: MomentyKoncow[];
}

export interface MetodaPrzemieszczen extends ZUwagami {
  /** Zadanie bez wydłużeń prętów i z trzema przyczynami. */
  uklad: Uklad;
  wprost: Policzony;
  prety: PretMetody[];
  niewiadome: Niewiadoma[];
  jednostkowe: StanMetody[];
  od: Record<Przyczyna, StanMetody>;
  /** rᵢₖ: reakcja w blokadzie i od z = 1 w blokadzie k. */
  r: number[][];
  /** Rᵢp, Rᵢt i RᵢΔ. */
  wolne: Record<Przyczyna, number[]>;
  /** Układ z blokadami: trzy przyczyny, a potem ruch każdej blokady o 1. */
  podstawowy: Policzony;
  EI: number;
  /** Siły w węzłach razem z tym, co oddały im wsporniki. */
  wezlowe: Sily[];
  /** Siły, którymi węzły trzymają pręty przy zablokowanych węzłach. */
  wyjsciowe: Record<Przyczyna, { od: Sily; do: Sily }[]>;
  sprezyny: SprezynaMetody[];
}

/** Sprężysta podpora. `oIle` to osiadanie jej podstawy. */
interface SprezynaMetody { wezel: number; kierunek: Plaski | null; k: number; oIle: number }

export type WynikMetody = { ok: true; metoda: MetodaPrzemieszczen } | { ok: false; powod: string };

/** Zadanie z trzema przyczynami, w którym pręt ma tylko sztywność. @param EA kN, undefined = pręt się nie wydłuża */
export function samaSztywnosc(zadany: Uklad, EA: (p: PretModelu) => number | undefined): Uklad {
  const uklad = wedlugPrzyczyn(zadany);
  const { prety } = zbudujModel(uklad);
  return {
    ...uklad, scinanie: false, materialy: [],
    przekroje: prety.map((p) => {
      const { cechy: c } = p;
      const swoje = EA(p);
      return { id: `pret-${p.nr}`, rodzaj: 'sztywnosc', EI: c.E * c.I, EIbok: c.E * c.Ibok, alfaT: c.alfaT, ...(swoje !== undefined && { EA: swoje }), ...(c.h !== null && { h: 1000 * c.h }), ...(c.b !== null && { b: 1000 * c.b }) };
    }),
    prety: uklad.prety.map(({ material: _m, ...p }, nr) => ({ ...p, przekroj: `pret-${nr}` })),
  };
}
/** Na zajęciach pręty ram się nie wydłużają, a siła poprzeczna ich nie wygina. */
export const bezWydluzen = (zadany: Uklad): Uklad => samaSztywnosc(zadany, () => undefined);

/** Ruch końca pręta, który w płaszczyźnie rysunku jest obrotem. */
const obrotKonca = (osie: Float64Array): 'obrot' | 'obrotWBok' => (Math.abs(osie[8]!) > 0.5 ? 'obrot' : 'obrotWBok');

export function metodaPrzemieszczen(zadany: Uklad): WynikMetody {
  const uklad = bezWydluzen(zadany);
  const wprost = policzUklad(uklad);
  if (!wprost.ok) return { ok: false, powod: wprost.uwagi[0]!.tresc };
  if (jestKratownica(wprost)) return { ok: false, powod: 'Pręty kratownicy się nie zginają, więc blokada obrotu nic w niej nie trzyma. Kratownicę liczy się metodą sił albo macierzowo.' };
  const { model } = wprost;
  if (model.laczniki.length > 0) return { ok: false, powod: 'Belki leżą tu na sobie, a wzory transformacyjne są dla prętów połączonych w węzłach.' };
  const inny = model.prety.find((p) => p.konce.some((k, i) => k !== Infinity && !(k === 0 && i % 6 > 2)));
  if (inny) return { ok: false, powod: `Pręt ${inny.dane.id} ma na końcu połączenie, którego nie obejmują wzory z zajęć. Zostaw w nim zwykły przegub.` };

  const n = model.wezly.length;
  const wolny = (nr: number, koniec: 'od' | 'do') => { const p = model.prety[nr]!; return p.konce[(koniec === 'od' ? 0 : 6) + (obrotKonca(p.osie) === 'obrot' ? 5 : 4)] === 0; };
  const wiezy = (w: number): PodporaWezla['wiezy'] | undefined => uklad.wezly[w]!.podpora?.wiezy;
  const utwierdzone = (prz: Przyczyna) => { const c = PRZYCZYNY.indexOf(prz); return model.prety.map((p, nr) => silyUtwierdzonego(p, wprost.obciazenia.granice[nr]!, wprost.obciazenia.przypadki[c]!.prety[nr]!)); };
  const wyjsciowe = { sily: utwierdzone('sily'), temperatura: utwierdzone('temperatura'), osiadanie: utwierdzone('osiadanie') };
  const wezlowe = model.wezly.map((_, w) => silyWezla(wprost, 0, w));

  // Wsporniki odcina się od końca: ich siły wynikają z równowagi, a węzeł dostaje je jak zwykłe obciążenie.
  const wsporniki = new Map<number, MomentyKoncow>();
  for (let odciety = true; odciety;) {
    odciety = false;
    for (let w = 0; w < n && !odciety; w++) {
      const przy = model.prety.filter((p) => !wsporniki.has(p.nr) && (p.od === w || p.do === w));
      const v = wiezy(w);
      if (przy.length !== 1 || (v && RUCHY_KARTKI.some((r) => v[r] !== 'wolny'))) continue;
      const p = przy[0]!;
      const [tu, tam, drugi] = p.od === w ? ['od', 'do', p.do] as const : ['do', 'od', p.od] as const;
      const f = wyjsciowe.sily[p.nr]!;
      const koniec: Sily = [wezlowe[w]![0] - f[tu][0], wezlowe[w]![1] - f[tu][1], wezlowe[w]![2] - f[tu][2]];
      const [a, b] = [miejsce(model, w), miejsce(model, drugi)];
      const [dx, dy] = [a[0] - b[0], a[1] - b[1]];
      const oddane: Sily = [koniec[0] - f[tam][0], koniec[1] - f[tam][1], koniec[2] + dx * koniec[1] - dy * koniec[0] - f[tam][2]];
      wsporniki.set(p.nr, tu === 'od' ? { od: wezlowe[w]![2], do: -oddane[2] } : { od: -oddane[2], do: wezlowe[w]![2] });
      wezlowe[drugi] = dodajSily(wezlowe[drugi]!, oddane);
      odciety = true;
    }
  }

  const sztywneKonce = (w: number) => model.prety.flatMap((p) => (wsporniki.has(p.nr) ? [] : (['od', 'do'] as const).filter((k) => p[k] === w && !wolny(p.nr, k)).map((k) => ({ nr: p.nr, k }))));
  const obroty = model.wezly.map((_, w) => {
    const v = wiezy(w)?.wokolZ ?? 'wolny';
    const ile = sztywneKonce(w).length + (typeof v === 'object' ? 1 : 0);
    // Jeden koniec w węźle, którego nic nie obraca, ma znany moment, więc jego obrotu nie trzeba szukać.
    return v === 'zablokowany' ? 'trzymany' as const : ile >= 2 ? 'niewiadomy' as const : 'znanyMoment' as const;
  });
  const przegubowy = (nr: number, k: 'od' | 'do') => wolny(nr, k) || obroty[model.prety[nr]![k]] === 'znanyMoment';
  const prety = model.prety.map((p): PretMetody => ({
    nr: p.nr, id: p.dane.id, od: p.od, do: p.do, konce: [p.dane.od, p.dane.do], L: p.L, ...osiePretaKartki(p), EI: 1 / (obrotKonca(p.osie) === 'obrot' ? p.podatnosc.c11 : p.podatnosc.c22), wLancuchu: !wsporniki.has(p.nr),
    typ: wsporniki.has(p.nr) ? 'wspornik' : przegubowy(p.nr, 'od') ? (przegubowy(p.nr, 'do') ? 'przegubowy' : 'przegubOd') : przegubowy(p.nr, 'do') ? 'przegubDo' : 'utwierdzony',
  }));

  // --- Łańcuch ---
  const osiadanie = (w: number, ruch: RuchKartki) => ZNAK_RUCHU[ruch] * ruchPodpory(odPrzyczyn(wprost, ['osiadanie']), uklad.wezly[w]!.id, ruch);
  const wydluzenie = (p: PretMetody) => p.L * (wprost.obciazenia.przypadki[PRZYCZYNY.indexOf('temperatura')]!.prety[p.nr]?.wydluzenie ?? 0);
  const N = 2 * n;
  const czynne = new Set(prety.flatMap((p) => (p.wLancuchu ? [p.od, p.do] : [])));
  const trzymane = model.wezly.flatMap((_, w) => (['x', 'y'] as const).filter((r) => wiezy(w)?.[r] === 'zablokowany').map((ruch) => ({ w, ruch })));
  const stale = (ogrzanie: boolean, ruchPodpor: boolean): Rownanie[] => [
    ...model.wezly.flatMap((_, w) => (czynne.has(w) ? [] : [rownaniePodpory(N, w, [1, 0]), rownaniePodpory(N, w, [0, 1])])),
    ...trzymane.filter(({ w }) => czynne.has(w)).map(({ w, ruch }) => rownaniePodpory(N, w, kierunekPodpory(uklad, w, ruch), ruchPodpor ? osiadanie(w, ruch) : 0)),
    ...prety.filter((p) => p.wLancuchu).map((p) => rownaniePreta(N, p, ogrzanie ? wydluzenie(p) : 0)),
  ];
  const badany = ukladRownan(N);
  for (const r of stale(false, false)) badany.dodaj(r);
  const przesuwy = doBlokowania(uklad, czynne, (w) => prety.some((p) => (p.od === w && wolny(p.nr, 'od')) || (p.do === w && wolny(p.nr, 'do')))).filter(({ w, ruch }) => badany.rzad() < N && badany.dodaj(rownaniePodpory(N, w, kierunekPodpory(uklad, w, ruch))));
  const niewiadome: Niewiadoma[] = [
    ...model.wezly.flatMap(({ id }, w) => (obroty[w] === 'niewiadomy' ? [{ co: 'obrot' as const, wezel: id }] : [])),
    ...przesuwy.map(({ w, ruch }) => ({ co: 'przesuw' as const, wezel: uklad.wezly[w]!.id, ruch })),
  ];
  const lancuch = (rownania: Rownanie[], z: (i: number) => number): { ruch: RuchLancucha; sprzecznosc: number } => {
    const u = ukladRownan(N);
    for (const r of rownania) u.dodaj(r);
    przesuwy.forEach(({ w, ruch }, i) => u.dodaj(rownaniePodpory(N, w, kierunekPodpory(uklad, w, ruch), z(i))));
    return { ruch: ruchLancucha(u.rozwiazanie(), prety), sprzecznosc: u.sprzecznosc() };
  };

  // --- Stany ---
  const bezMomentow = prety.map((): MomentyKoncow => ({ od: 0, do: 0 }));
  /** Momenty przy zablokowanych węzłach. Moment, który węzeł bez blokady oddaje pręta, przechodzi w połowie na drugi koniec. */
  const zablokowane = (prz: 'sily' | 'temperatura'): MomentyKoncow[] => prety.map(({ nr, typ, od, do: dokad }) => {
    const wspornik = wsporniki.get(nr);
    if (wspornik) return prz === 'sily' ? wspornik : { od: 0, do: 0 };
    const [a, b] = [wyjsciowe[prz][nr]!.od[2], wyjsciowe[prz][nr]!.do[2]];
    const zewnetrzny = (w: number, k: 'od' | 'do') => (prz === 'sily' && !wolny(nr, k) ? wezlowe[w]![2] : 0);
    const [A, B] = [zewnetrzny(od, 'od'), zewnetrzny(dokad, 'do')];
    switch (typ) {
      case 'przegubDo': return { od: a - b / 2 + B / 2, do: B };
      case 'przegubOd': return { od: A, do: b - a / 2 + A / 2 };
      case 'przegubowy': return { od: A, do: B };
      default: return { od: a, do: b };
    }
  });
  const stan = (fi: number[], ruch: RuchLancucha, M0: MomentyKoncow[]): StanMetody => ({ fi, ruch, momenty: prety.map((p) => transformacja(p, fi[p.od]!, fi[p.do]!, ruch.psi[p.nr]!, M0[p.nr]!)) });
  const zero = model.wezly.map(() => 0);
  const stoi = lancuch(stale(false, false), () => 0).ruch;
  const ogrzany = lancuch(stale(true, false), () => 0);
  if (ogrzany.sprzecznosc > 1e-9) return { ok: false, powod: 'Ogrzany pręt chce się wydłużyć, a podpory mu nie dają. Bez EA nie da się policzyć siły, która go ściska.' };
  const osiadly = lancuch(stale(false, true), () => 0);
  if (osiadly.sprzecznosc > 1e-9) return { ok: false, powod: 'Podpory rozsuwają się o tyle, że pręt musiałby się wydłużyć, a tutaj pręty są nierozciągliwe.' };
  const od: Record<Przyczyna, StanMetody> = {
    sily: stan(zero, stoi, zablokowane('sily')),
    temperatura: stan(zero, ogrzany.ruch, zablokowane('temperatura')),
    osiadanie: stan(model.wezly.map((_, w) => (obroty[w] === 'trzymany' ? osiadanie(w, 'wokolZ') : 0)), osiadly.ruch, bezMomentow),
  };
  const jednostkowe = niewiadome.map((z, i) => (z.co === 'obrot' ? stan(zero.map((_, w) => Number(uklad.wezly[w]!.id === z.wezel)), stoi, bezMomentow)
    : stan(zero, lancuch(stale(false, false), (k) => Number(k === i - (niewiadome.length - przesuwy.length))).ruch, bezMomentow)));

  // --- Reakcje w blokadach ---
  const sprezyny = model.wezly.flatMap((_, w) => RUCHY_KARTKI.flatMap((ruch): SprezynaMetody[] => {
    const v = wiezy(w)?.[ruch];
    return typeof v === 'object' ? [{ wezel: w, kierunek: ruch === 'wokolZ' ? null : kierunekPodpory(uklad, w, ruch), k: v.sztywnosc, oIle: osiadanie(w, ruch) }] : [];
  }));
  const reakcja = (i: number, s: StanMetody, prz: Przyczyna | null): number => {
    const z = niewiadome[i]!;
    const sprezysta = (wzdluz: (q: SprezynaMetody) => number) => sprezyny.reduce((suma, q) => {
      const u = q.kierunek ? iloczyn2(s.ruch.wezly[q.wezel]!, q.kierunek) : s.fi[q.wezel]!;
      return suma + q.k * (u - (prz === 'osiadanie' ? q.oIle : 0)) * wzdluz(q);
    }, 0);
    if (z.co === 'obrot') {
      const w = model.numerWezla.get(z.wezel)!;
      return sztywneKonce(w).reduce((suma, { nr, k }) => suma + s.momenty[nr]![k], 0) - (prz === 'sily' ? wezlowe[w]![2] : 0) + sprezysta((q) => Number(q.kierunek === null && q.wezel === w));
    }
    const { wezly, psi } = jednostkowe[i]!.ruch;
    const momenty = prety.reduce((suma, p) => (p.wLancuchu ? suma + (s.momenty[p.nr]!.od + s.momenty[p.nr]!.do) * psi[p.nr]! : suma), 0);
    // Siły na sztywnym pręcie są w równowadze z tymi, które go trzymają, więc ich praca ma przeciwny znak.
    const obciazen = prz !== 'sily' ? 0 : wezlowe.reduce((suma, F, w) => suma + iloczyn2([F[0], F[1]], wezly[w]!), 0) - prety.reduce((suma, p) => {
      if (!p.wLancuchu) return suma;
      const f = wyjsciowe.sily[p.nr]!;
      return suma + iloczyn2([f.od[0], f.od[1]], wezly[p.od]!) + iloczyn2([f.do[0], f.do[1]], wezly[p.do]!) + (f.od[2] + f.do[2]) * psi[p.nr]!;
    }, 0);
    return -momenty - obciazen + sprezysta((q) => (q.kierunek ? iloczyn2(wezly[q.wezel]!, q.kierunek) : 0));
  };

  const zBlokadami = policzUklad(postawBlokady(uklad, niewiadome.map((z) => ({ wezel: z.wezel, ruch: ruchNiewiadomej(z) }))));
  if (!zBlokadami.ok) return { ok: false, powod: zBlokadami.uwagi[0]!.tresc };
  return {
    ok: true,
    metoda: {
      uklad, wprost, uwagi: ostrzezenia(wprost, zBlokadami), prety, niewiadome, jednostkowe, od, wezlowe, wyjsciowe, sprezyny, podstawowy: zBlokadami, EI: sztywnoscPorownawcza(uklad),
      r: niewiadome.map((_, i) => jednostkowe.map((s) => reakcja(i, s, null))),
      wolne: { sily: niewiadome.map((_, i) => reakcja(i, od.sily, 'sily')), temperatura: niewiadome.map((_, i) => reakcja(i, od.temperatura, 'temperatura')), osiadanie: niewiadome.map((_, i) => reakcja(i, od.osiadanie, 'osiadanie')) },
    },
  };
}

/** W jakiej kolejności próbować dodanych podpór: najpierw tam, gdzie podpora już pozwala na przesuw, bo tak stawia się je na zajęciach. */
function doBlokowania(uklad: Uklad, czynne: ReadonlySet<number>, przegub: (w: number) => boolean): { w: number; ruch: 'x' | 'y' }[] {
  const wezly = uklad.wezly.map((q, w) => ({ q, w })).filter(({ w }) => czynne.has(w));
  const sprezyste = wezly.flatMap(({ q, w }) => (['x', 'y'] as const).filter((r) => typeof q.podpora?.wiezy[r] === 'object').map((ruch) => ({ w, ruch })));
  const kolejno = (ruch: 'x' | 'y', pierwsze: (w: number) => boolean) => [...wezly.filter(({ w }) => pierwsze(w)), ...wezly.filter(({ w }) => !pierwsze(w))].map(({ w }) => ({ w, ruch }));
  return [...sprezyste, ...kolejno('x', (w) => uklad.wezly[w]!.podpora !== undefined), ...kolejno('y', przegub)];
}

/** Wzory transformacyjne: momenty na końcach pręta z obrotów węzłów φ, obrotu pręta ψ i momentów przy zablokowanych węzłach. */
export function transformacja({ typ, EI, L }: Pick<PretMetody, 'typ' | 'EI' | 'L'>, fiOd: number, fiDo: number, psi: number, M0: MomentyKoncow): MomentyKoncow {
  switch (typ) {
    case 'utwierdzony': return { od: ((2 * EI) / L) * (2 * fiOd + fiDo - 3 * psi) + M0.od, do: ((2 * EI) / L) * (2 * fiDo + fiOd - 3 * psi) + M0.do };
    case 'przegubDo': return { od: ((3 * EI) / L) * (fiOd - psi) + M0.od, do: M0.do };
    case 'przegubOd': return { od: M0.od, do: ((3 * EI) / L) * (fiDo - psi) + M0.do };
    case 'przegubowy': case 'wspornik': return M0;
    default: return typ satisfies never;
  }
}

const stanZ = (i: number): string => `z${i + 1}`;
const WOLNE: PodporaWezla['wiezy'] = { x: 'wolny', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' };

const ruchNiewiadomej = (z: Niewiadoma): RuchKartki => (z.co === 'obrot' ? 'wokolZ' : z.ruch);

/** Ten sam dokument z blokadami w podanych kierunkach. Ruch każdej z nich o 1 jest osobnym przypadkiem, `z1`, `z2`… */
export function postawBlokady(uklad: Uklad, blokady: readonly { wezel: string; ruch: RuchKartki }[]): Uklad {
  const blokuje = (wezel: string, r: string) => blokady.some((z) => z.wezel === wezel && z.ruch === r);
  return {
    ...uklad,
    wezly: uklad.wezly.map((w) => {
      const swoje = blokady.filter((z) => z.wezel === w.id);
      return swoje.length === 0 ? w : { ...w, podpora: { ...w.podpora, wiezy: { ...(w.podpora?.wiezy ?? WOLNE), ...Object.fromEntries(swoje.map((z) => [z.ruch, 'zablokowany'])) } } };
    }),
    przypadki: [...uklad.przypadki, ...blokady.map((_, i) => ({ id: stanZ(i), nazwa: stanZ(i), dzialanie: 'G' as const }))],
    obciazenia: [
      // Podstawa podpory, którą zastąpiła blokada, nie porusza już węzła. Jej ruch jest wtedy w mnożniku blokady albo w reakcji R.
      ...uklad.obciazenia.map((o): ObciazenieUkladu => (o.rodzaj === 'osiadanie' ? { ...o, ruch: Object.fromEntries(Object.entries(o.ruch).filter(([r]) => !blokuje(o.wezel, r))) } : o)),
      ...blokady.map(({ wezel, ruch }, i): ObciazenieUkladu => ({ id: `${stanZ(i)}-1`, przypadek: stanZ(i), rodzaj: 'osiadanie', wezel, ruch: { [ruch]: 1000 * ZNAK_RUCHU[ruch] } })),
    ],
  };
}

/** Stan z układu z blokadami, pokazany na zadaniu bez nich: z jego podporami i obciążeniami. */
export function stanBlokady(uklad: Uklad, podstawowy: Policzony, r: Rachunek): Rachunek {
  const { model } = podstawowy;
  return { ...r, wynik: { ...podstawowy, model: { ...model, uklad: { ...uklad, przypadki: model.uklad.przypadki } } } };
}

// --- Równania ---

export interface RownaniaPrzemieszczen { r: number[][]; wolne: number[]; z: number[] }

export const wolneRazem = (m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[]): number[] => m.niewiadome.map((_, i) => przyczyny.reduce((s, p) => s + m.wolne[p][i]!, 0));

/** Układ równań kanonicznych. Z podaną liczbą cyfr znaczących liczy tak jak student, który każdy współczynnik zapisuje zaokrąglony. */
export function rownaniaPrzemieszczen(m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[], cyfry?: number): RownaniaPrzemieszczen {
  const o = (v: number) => (cyfry === undefined ? v : doCyfr(v, cyfry));
  const r = m.r.map((w) => w.map((v) => o(v / m.EI) * m.EI));
  const wolne = wolneRazem(m, przyczyny).map(o);
  return { r, wolne, z: rozwiaz(r, wolne.map((v) => -v)).map((v) => o(v * m.EI) / m.EI) };
}

/** Reakcje w blokadach przy tych przemieszczeniach. Zero = blokada nic nie trzyma i można ją zabrać. */
export const reakcjeBlokad = (m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[], z: readonly number[]): number[] =>
  wolneRazem(m, przyczyny).map((R, i) => z.reduce((s, v, k) => s + v * m.r[i]![k]!, R));

/** Stan z blokadami obróconymi i przesuniętymi o `z`, do wykresów i odkształcenia. */
export const stanPrzy = (m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[], z: readonly number[]): Rachunek =>
  stanBlokady(m.uklad, m.podstawowy, rachunek(m.podstawowy, mnoznikiPrzyczyn(m.podstawowy, przyczyny).map((v, i) => (i < PRZYCZYNY.length ? v : z[i - PRZYCZYNY.length]!))));

// --- Siły na końcach ---

export interface SilyPreta {
  M: MomentyKoncow;
  /** Dodatnia obraca pręt zgodnie z zegarem. */
  T: MomentyKoncow;
  /** Dodatnia rozciąga. */
  N: MomentyKoncow;
}
export interface SilyKoncowe {
  prety: SilyPreta[];
  /** Siły, którymi podpory działają na układ. null = węzeł bez podpory. */
  reakcje: (Sily | null)[];
}

/** M z nałożenia stanów, T z równowagi pręta, N z równowagi węzłów. */
export function silyKoncowe(m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[], z: readonly number[]): SilyKoncowe {
  const { uklad, prety, wprost: { model } } = m;
  const stany = [...przyczyny.map((p) => [m.od[p], 1] as const), ...z.map((v, i) => [m.jednostkowe[i]!, v] as const)];
  const momenty = prety.map(({ nr }): MomentyKoncow => ({ od: stany.reduce((s, [q, v]) => s + v * q.momenty[nr]!.od, 0), do: stany.reduce((s, [q, v]) => s + v * q.momenty[nr]!.do, 0) }));
  /** Czym węzły działają na końce pręta, na razie bez siły podłużnej, której szuka się na końcu. */
  const konce = prety.map(({ nr, L, poprzek }) => {
    const razem = (k: 'od' | 'do') => przyczyny.reduce((s, p) => dodajSily(s, m.wyjsciowe[p][nr]![k]), [0, 0, 0] as Sily);
    const [a, b] = [razem('od'), razem('do')];
    const S = (momenty[nr]!.od - a[2] + momenty[nr]!.do - b[2]) / L;
    return { od: suma2([a[0], a[1]], razy2(poprzek, S)), do: suma2([b[0], b[1]], razy2(poprzek, -S)) };
  });
  const sprezysta = (w: number): Plaski => m.sprezyny.reduce((s, q): Plaski => {
    if (q.wezel !== w || !q.kierunek) return s;
    const u = stany.reduce((t, [st, v]) => t + v * iloczyn2(st.ruch.wezly[w]!, q.kierunek!), 0);
    return suma2(s, razy2(q.kierunek, -q.k * (u - (przyczyny.includes('osiadanie') ? q.oIle : 0))));
  }, [0, 0]);
  const wolneKierunki = uklad.wezly.map((w, nr) => (['x', 'y'] as const).filter((r) => (w.podpora?.wiezy[r] ?? 'wolny') !== 'zablokowany').map((r) => kierunekPodpory(uklad, nr, r)));
  // Wsporników nie trzeba szukać w równaniach, ale są w nich jak każdy inny pręt, więc węzeł liczy się z siłami, które naprawdę na nim stoją.
  const naWezle = model.wezly.map((_, w) => (przyczyny.includes('sily') ? silyWezla(m.wprost, 0, w) : [0, 0, 0] as Sily));
  const N = silyPodluzne(m, konce, wolneKierunki, naWezle.map((F, w) => suma2([F[0], F[1]], sprezysta(w))));
  const gotowe = konce.map((k, nr) => ({ od: suma2(k.od, razy2(prety[nr]!.wzdluz, -N[nr]!)), do: suma2(k.do, razy2(prety[nr]!.wzdluz, N[nr]!)) }));
  const reakcje = uklad.wezly.map((w, nr): Sily | null => {
    if (!w.podpora || RUCHY_KARTKI.every((r) => w.podpora!.wiezy[r] === 'wolny')) return null;
    const naPrety = prety.reduce((s, p): Sily => {
      const t = p.od === nr ? dodajSily(s, [...gotowe[p.nr]!.od, momenty[p.nr]!.od]) : s;
      return p.do === nr ? dodajSily(t, [...gotowe[p.nr]!.do, momenty[p.nr]!.do]) : t;
    }, [0, 0, 0] as Sily);
    const obrotowa = m.niewiadome.some((q) => q.co === 'obrot' && q.wezel === w.id) ? m.sprezyny.find((q) => q.wezel === nr && !q.kierunek) : undefined;
    const fi = stany.reduce((t, [st, v]) => t + v * st.fi[nr]!, 0);
    return [naPrety[0] - naWezle[nr]![0], naPrety[1] - naWezle[nr]![1], obrotowa ? -obrotowa.k * (fi - (przyczyny.includes('osiadanie') ? obrotowa.oIle : 0)) : naPrety[2] - naWezle[nr]![2]];
  });
  return {
    reakcje,
    prety: prety.map(({ nr, wzdluz, poprzek }) => ({
      M: momenty[nr]!,
      T: { od: -iloczyn2(gotowe[nr]!.od, poprzek), do: iloczyn2(gotowe[nr]!.do, poprzek) },
      N: { od: -iloczyn2(gotowe[nr]!.od, wzdluz), do: iloczyn2(gotowe[nr]!.do, wzdluz) },
    })),
  };
}

/**
 * Siły podłużne z równowagi węzłów w kierunkach, w których nic ich nie trzyma. Gdy równań jest za mało, bo pręty stoją między nieprzesuwnymi
 * podporami, siła rozkłada się tak, jak w prętach o jednakowym EA.
 */
function silyPodluzne({ prety }: MetodaPrzemieszczen, konce: readonly { od: Plaski; do: Plaski }[], kierunki: readonly Plaski[][], naWezle: readonly Plaski[]): number[] {
  const rownania = kierunki.flatMap((lista, w) => lista.map((d) => ({
    // Węzeł jest w równowadze, gdy to, co oddaje prętom, równa się temu, co na niego działa.
    wiersz: prety.map((p) => (p.od === w ? -iloczyn2(p.wzdluz, d) : 0) + (p.do === w ? iloczyn2(p.wzdluz, d) : 0)),
    prawa: iloczyn2(naWezle[w]!, d) - prety.reduce((s, p) => s + (p.od === w ? iloczyn2(konce[p.nr]!.od, d) : 0) + (p.do === w ? iloczyn2(konce[p.nr]!.do, d) : 0), 0),
  })));
  const uklad = ukladRownan(rownania.length);
  for (const a of rownania) uklad.dodaj({ wiersz: Float64Array.from(rownania, (b) => prety.reduce((s, p) => s + (a.wiersz[p.nr]! * b.wiersz[p.nr]!) / p.L, 0)), prawa: a.prawa });
  const mnozniki = uklad.rozwiazanie();
  return prety.map((p) => rownania.reduce((s, r, i) => s + (mnozniki[i]! * r.wiersz[p.nr]!) / p.L, 0));
}

// --- Rozpisanie na kartkę ---

/** Praca jednego obciążenia na ruchu łańcucha: siła razy przesunięcie jej miejsca. */
export interface PracaObciazenia { gdzie: string; sila: Plaski; moment: number; przesuniecie: Plaski; psi: number; rozlozone: boolean; praca: number }

/** @param i numer niewiadomej, która jest przesuwem */
export function pracaObciazen(m: MetodaPrzemieszczen, i: number): PracaObciazenia[] {
  const { wezly, psi } = m.jednostkowe[i]!.ruch;
  const { obciazenia: { granice, przypadki } } = m.wprost;
  const wezlowe = m.wezlowe.flatMap((F, w): PracaObciazenia[] => (F[0] === 0 && F[1] === 0 ? [] : [{ gdzie: m.uklad.wezly[w]!.id, sila: [F[0], F[1]], moment: 0, przesuniecie: wezly[w]!, psi: 0, rozlozone: false, praca: iloczyn2([F[0], F[1]], wezly[w]!) }]));
  const naPretach = m.prety.flatMap((p) => (!p.wLancuchu ? [] : wypadkowePreta(m.wprost.model.prety[p.nr]!, granice[p.nr]!, przypadki[0]!.prety[p.nr]!).map((q): PracaObciazenia => {
    const t = q.x / p.L;
    const u = suma2(razy2(wezly[p.od]!, 1 - t), razy2(wezly[p.do]!, t));
    return { gdzie: p.id, sila: q.sila, moment: q.moment, przesuniecie: u, psi: psi[p.nr]!, rozlozone: q.rozlozone, praca: iloczyn2(q.sila, u) + q.moment * psi[p.nr]! };
  })));
  return [...wezlowe, ...naPretach];
}

/** Obciążenie czynne i reakcje zebrane w sumy względem podanego punktu. Zera znaczą, że cały układ jest w równowadze. */
export interface KontrolaStatyczna { X: number; Y: number; M: number; najwiekszaSila: number; najwiekszyMoment: number; wezly: { wezel: string; M: number; najwiekszy: number }[] }

export function kontrolaStatyczna(m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[], z: readonly number[], wzgledem = 0): KontrolaStatyczna {
  const { reakcje, prety } = silyKoncowe(m, przyczyny, z);
  const { model, obciazenia: { granice, przypadki } } = m.wprost;
  const O = miejsce(model, wzgledem);
  const sily = przyczyny.includes('sily');
  const wszystkie: { F: Sily; gdzie: Plaski }[] = [
    ...reakcje.flatMap((F, w) => (F ? [{ F, gdzie: miejsce(model, w) }] : [])),
    ...(sily ? model.wezly.map((_, w) => ({ F: silyWezla(m.wprost, 0, w), gdzie: miejsce(model, w) })) : []),
    ...(sily ? m.prety.flatMap((p) => wypadkowePreta(model.prety[p.nr]!, granice[p.nr]!, przypadki[0]!.prety[p.nr]!).map((q) => ({ F: [...q.sila, q.moment] as Sily, gdzie: suma2(miejsce(model, p.od), razy2(p.wzdluz, q.x)) }))) : []),
  ];
  const moment = ({ F, gdzie }: (typeof wszystkie)[number]) => F[2] + (gdzie[0] - O[0]) * F[1] - (gdzie[1] - O[1]) * F[0];
  const suma = (f: (s: (typeof wszystkie)[number]) => number) => wszystkie.reduce((s, v) => s + f(v), 0);
  const najwiekszy = (f: (s: (typeof wszystkie)[number]) => number) => wszystkie.reduce((s, v) => Math.max(s, Math.abs(f(v))), 0);
  return {
    X: suma((s) => s.F[0]), Y: suma((s) => s.F[1]), M: suma(moment), najwiekszaSila: Math.max(najwiekszy((s) => s.F[0]), najwiekszy((s) => s.F[1])), najwiekszyMoment: najwiekszy(moment),
    wezly: m.niewiadome.flatMap((q) => {
      if (q.co !== 'obrot') return [];
      const w = model.numerWezla.get(q.wezel)!;
      const przy = m.prety.flatMap((p) => [...(p.od === w ? [prety[p.nr]!.M.od] : []), ...(p.do === w ? [prety[p.nr]!.M.do] : [])]);
      const zewnetrzny = sily ? silyWezla(m.wprost, 0, w)[2] : 0;
      const reakcja = reakcje[w]?.[2] ?? 0;
      return [{ wezel: q.wezel, M: przy.reduce((s, v) => s + v, 0) - zewnetrzny - reakcja, najwiekszy: Math.max(...przy.map(Math.abs), Math.abs(zewnetrzny)) }];
    }),
  };
}
