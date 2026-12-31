/**
 * Ile prętów potrzeba na metr. Płyta: momenty wymiarujące Wooda i Armera, a z nich zbrojenie dołem i górą w dwóch kierunkach.
 * Tarcza: siły wymiarujące z PN-EN 1992-1-1, załącznik F. W obu chodzi o to samo: skręcanie i ścinanie nie mają własnego pręta,
 * więc dokładają się do prętów w obu kierunkach.
 *
 * Tu naprężenia w MPa, a zbrojenie w cm² na metr.
 */
import { betonKlasy, stalGatunku, TABELA_ODDZIALYWAN, uzytkoweDachuOsobno, wgNormy, type Beton, type IdOddzialywania, type Krok, type KrokRachunku, type Uwaga } from '@strzemie/silnik';
import { stanPlyty, type PoliczonaPlyta, type StanPlyty } from './plyta.ts';
import { wklesleNaroza, type Plyta, type Powierzchnia, type Punkt, type Tarcza } from './schemat.ts';
import type { Siatka } from './siatka/index.ts';
import { odrywaSie, stanyPrzypadkow } from './stany.ts';
import { ukladySzkodliwe } from './szkodliwe.ts';
import { stanTarczy, type PoliczonaTarcza, type StanTarczy } from './tarcza.ts';
import { pl, plKrotko, tex as texWspolny } from '@strzemie/silnik/zapis';

/** Moduł sprężystości stali, MPa, 3.2.7(4). */
const Es = 200_000;

export interface Wytrzymalosci { beton: Beton; fcd: number; fyd: number; fyk: number }

export function wytrzymalosci({ materialy, parametry }: Pick<Powierzchnia, 'materialy' | 'parametry'>): Wytrzymalosci {
  const beton = betonKlasy(materialy.beton);
  const { fyk } = stalGatunku(materialy.stal);
  return { beton, fcd: (parametry.alfaCC * beton.fck) / parametry.gammaC, fyd: fyk / parametry.gammaS, fyk };
}

// --- Kombinacje ---

export interface KombinacjaSgn {
  /** Mnożnik każdego przypadku, w kolejności `dokument.przypadki`. */
  mnozniki: number[];
  /** Wzór PN-EN 1990. */
  wzor: '6.10' | '6.10a' | '6.10b';
  /** Przypadek zmienny, który jest wiodący. `null` = żaden. */
  wiodacy: string | null;
}

/** Do tylu przypadków zmiennych wypisujemy każdy układ. Kolejny podwaja ich liczbę, więc dalej zostają tylko te, które gdzieś szkodzą. */
const NAJWIECEJ_WPROST = 6;

/**
 * Kombinacje podstawowe z załącznikiem krajowym. Obciążenie zmienne, które w jakimś miejscu pomaga, nie może tam działać (EN 1990, tablica
 * A1.2(B)), a w innym miejscu szkodzi, dlatego jest tu każdy zestaw obciążeń zmiennych, także pusty, z każdą grupą jako wiodącą.
 * Sytuacji wyjątkowej tu nie ma.
 */
export function kombinacjeSgn(p: Powierzchnia): KombinacjaSgn[] {
  const { przypadki, parametry: g } = p;
  const rodzaj = (d: IdOddzialywania) => TABELA_ODDZIALYWAN[d];
  const stale = przypadki.flatMap((v, i) => (rodzaj(v.dzialanie).grupa === 'stale' ? [i] : []));
  const zmienne = przypadki.flatMap((v, i) => { const o = rodzaj(v.dzialanie); return o.psi ? [{ i, id: v.id, dzialanie: v.dzialanie, grupa: o.grupa, psi0: o.psi.psi0 }] : []; });
  if (zmienne.length > NAJWIECEJ_WPROST) {
    const wzor = (gammaG: number) => (g.kombinacja === '6.10' || gammaG === g.gammaGinf ? '6.10' : gammaG === g.gammaGsup ? '6.10a' : '6.10b');
    return ukladySzkodliwe(p, stale, zmienne.map((z) => z.i)).map((mnozniki) => ({
      mnozniki, wzor: wzor(mnozniki[stale[0] ?? -1] ?? g.gammaGsup), wiodacy: zmienne.find((z) => mnozniki[z.i]! >= g.gammaQ)?.id ?? null,
    }));
  }
  const wynik: KombinacjaSgn[] = [];
  const widziane = new Set<string>();
  const dodaj = (wzor: KombinacjaSgn['wzor'], gammaG: number, dzialaja: typeof zmienne, wiodacy: (typeof zmienne)[number] | null) => {
    const mnozniki = przypadki.map((_, i) => (stale.includes(i) ? gammaG : 0));
    for (const z of dzialaja) mnozniki[z.i] = g.gammaQ * (z.grupa === wiodacy?.grupa ? 1 : z.psi0);
    const klucz = mnozniki.join();
    if (!widziane.has(klucz)) { widziane.add(klucz); wynik.push({ mnozniki, wzor, wiodacy: wiodacy?.id ?? null }); }
  };
  // Od wszystkich obciążeń zmiennych do żadnego.
  for (let maska = 2 ** zmienne.length - 1; maska >= 0; maska--) {
    const dzialaja = zmienne.filter((_, k) => (maska >> k) & 1);

    if (uzytkoweDachuOsobno(dzialaja)) continue;

    if (g.kombinacja === '6.10ab') dodaj('6.10a', g.gammaGsup, dzialaja, null);
    for (const w of dzialaja.length > 0 ? dzialaja : [null]) {
      if (g.kombinacja === '6.10') dodaj('6.10', g.gammaGsup, dzialaja, w); else dodaj('6.10b', g.ksi * g.gammaGsup, dzialaja, w);
      // Tam, gdzie stałe pomaga, bierze się je z mniejszym współczynnikiem.
      dodaj('6.10', g.gammaGinf, dzialaja, w);
    }
  }
  return wynik;
}

// --- Płyta ---

/** Momenty wymiarujące w dwóch kierunkach, kNm/m, zawsze nieujemne. */
export interface MomentyWymiarujace { dolX: number; dolY: number; goraX: number; goraY: number }

/** Wood 1968, pręty prostopadłe do siebie. Moment skręcający dokłada się do obu kierunków, a gdy w jednym pręty nie są potrzebne, drugi przejmuje resztę. */
export function woodArmer(Mx: number, My: number, Mxy: number): MomentyWymiarujace {
  const strona = (x: number, y: number): [number, number] => {
    const t = Math.abs(Mxy);
    const [a, b] = [x + t, y + t];
    if (a >= 0 && b >= 0) return [a, b];
    if (a < 0 && b < 0) return [0, 0];
    if (a < 0) return [0, Math.max(0, y + (t * t) / Math.abs(x))];
    return [Math.max(0, x + (t * t) / Math.abs(y)), 0];
  };
  const [dolX, dolY] = strona(Mx, My);
  const [goraX, goraY] = strona(-Mx, -My);
  return { dolX, dolY, goraX, goraY };
}

/** Zbrojenie przekroju 1 m na moment, cm²/m. `null` = przekrój za niski, beton zgniótłby się przed uplastycznieniem prętów. */
export function zbrojenieNaMoment(M: number, d: number, { beton, fcd, fyd }: Pick<Wytrzymalosci, 'beton' | 'fcd' | 'fyd'>): number | null {
  if (M <= 0) return 0;
  const { lambda, eta, epsCu3 } = beton;
  const mu = (M * 1e6) / (1000 * d * d * eta * fcd);
  const ksiEff = 1 - Math.sqrt(1 - 2 * mu);
  if (!(mu < 0.5) || ksiEff > (lambda * epsCu3) / (epsCu3 + fyd / Es)) return null;
  return (ksiEff * d * 1000 * eta * fcd) / fyd / 100;
}

/** Wysokości użyteczne, mm: pręty `blizej` powierzchni mają większą. */
export function wysokosciUzyteczne({ grubosc, zbrojenie: { otulina, srednica, blizej = 'x' } }: Pick<Powierzchnia, 'grubosc' | 'zbrojenie'>): { x: number; y: number } {
  const [blizsze, dalsze] = [grubosc - otulina - srednica / 2, grubosc - otulina - 1.5 * srednica];
  return blizej === 'x' ? { x: blizsze, y: dalsze } : { x: dalsze, y: blizsze };
}

export const najmniejszaGrubosc = ({ otulina, srednica }: Powierzchnia['zbrojenie']): number => 2 * (otulina + srednica);

/** Najmniejsze zbrojenie rozciągane płyty, 9.3.1.1(1) i 9.2.1.1(1), cm²/m. */
export const zbrojenieMinimalnePlyty = (d: number, { beton: { fctm }, fyk }: Wytrzymalosci): number => Math.max((0.26 * fctm) / fyk, 0.0013) * d * 10;

export const WARSTWY = ['dolX', 'dolY', 'goraX', 'goraY'] as const;
export type Warstwa = (typeof WARSTWY)[number];

export const kierunekWarstwy = (k: Warstwa): 'x' | 'y' => (k === 'dolX' || k === 'goraX' ? 'x' : 'y');

export interface NajwiekszeZbrojenie { As: number; miejsce: Punkt }

/** Momenty Mx, My i Mxy w kombinacji, która o tych prętach zdecydowała, kNm/m. */
export interface NajwiekszeZbrojeniePlyty extends NajwiekszeZbrojenie { momenty: readonly [number, number, number] }

export interface ZbrojeniePlyty {
  /** Zbrojenie w każdym wierzchołku siatki, cm²/m, największe ze wszystkich kombinacji. NaN = na taki moment płyta jest za cienka. */
  As: Record<Warstwa, Float32Array>;
  minimalne: Record<'x' | 'y', number>;
  d: Record<'x' | 'y', number>;
  najwieksze: Record<Warstwa, NajwiekszeZbrojeniePlyty>;
  /** Największy rozstaw prętów, mm: zwykle i tam, gdzie moment jest największy albo stoi siła, 9.3.1.1(3). */
  rozstaw: { zwykly: number; przySile: number };
  uwagi: Uwaga[];
}

/**
 * Wierzchołki, w których moment coś znaczy. Nad słupem liczy się moment w jego licu (5.3.2.2(3)), a we wklęsłym narożu, bliżej niż grubość płyty,
 * moment rośnie razem z siatką, więc żadne zbrojenie by mu nie sprostało. Siła bez śladu zostaje, bo o niej mówi osobna uwaga i da się to poprawić.
 */
export function wiarygodne({ dokument: p, siatka: { wierzcholki, x, y } }: PoliczonaPlyta): Uint8Array {
  const naroza = wklesleNaroza(p);
  const slupy = p.podpory.flatMap((v) => (v.rodzaj === 'slup' ? [v] : []));
  return Uint8Array.from({ length: wierzcholki }, (_, i) => {
    const wSlupie = slupy.some((s) => Math.abs(x[i]! - s.x) < s.a / 2000 - 1e-6 && Math.abs(y[i]! - s.y) < s.b / 2000 - 1e-6);
    return wSlupie || naroza.some((q) => Math.hypot(x[i]! - q.x, y[i]! - q.y) < p.grubosc / 1000) ? 0 : 1;
  });
}

/**
 * Momenty w kolejnych kombinacjach, po jednej. Bywa ich kilka tysięcy, a każda waży do kilkuset kB, więc wszystkie razem nie zmieściłyby się w pamięci.
 * Dopóki płyta wszędzie trzyma się podpór, momenty od przypadków dodają się i kombinacja nie wymaga nowych obliczeń. Tablica jest wspólna dla wszystkich.
 */
export function* momentyWKombinacjach(w: PoliczonaPlyta, kombinacje: Iterable<readonly number[]>): Generator<Pick<StanPlyty, 'momenty'>> {
  if (odrywaSie(w)) {
    for (const m of kombinacje) yield stanPlyty(w, m);
    return;
  }

  const osobno = stanyPrzypadkow(w).map(({ momenty }) => momenty);
  const momenty = new Float64Array(3 * w.siatka.wierzcholki);
  for (const m of kombinacje) {
    momenty.fill(0);
    osobno.forEach((o, i) => { const k = m[i]!; if (k !== 0) for (let j = 0; j < momenty.length; j++) momenty[j]! += k * o[j]!; });
    yield { momenty };
  }
}

export const zbrojeniePlyty = (w: PoliczonaPlyta): ZbrojeniePlyty => zbrojeniePlytyWStanach(w, momentyWKombinacjach(w, kombinacjeSgn(w.dokument).map((k) => k.mnozniki)));

export function zbrojeniePlytyWStanach(w: PoliczonaPlyta, stany: Iterable<Pick<StanPlyty, 'momenty'>>): ZbrojeniePlyty {
  const { dokument: p, siatka } = w;
  const m = wytrzymalosci(p);
  const d = wysokosciUzyteczne(p);
  const n = siatka.wierzcholki;
  const As = Object.fromEntries(WARSTWY.map((k) => [k, new Float32Array(n)])) as Record<Warstwa, Float32Array>;
  const pewne = wiarygodne(w);
  // Zbrojenie rośnie z momentem, więc wystarczy policzyć je raz, z największego momentu.
  const naj = Object.fromEntries(WARSTWY.map((k) => [k, new Float64Array(n)])) as Record<Warstwa, Float64Array>;
  const decyduje = Object.fromEntries(WARSTWY.map((k) => [k, { M: 0, i: Math.max(pewne.indexOf(1), 0), momenty: [0, 0, 0] as [number, number, number] }])) as Record<Warstwa, { M: number; i: number; momenty: [number, number, number] }>;
  for (const { momenty } of stany) for (let i = 0; i < n; i++) {
    const [Mx, My, Mxy] = [momenty[3 * i]!, momenty[3 * i + 1]!, momenty[3 * i + 2]!];
    const v = woodArmer(Mx, My, Mxy);
    for (const k of WARSTWY) {
      if (v[k] <= naj[k][i]!) continue;
      naj[k][i] = v[k];
      if (pewne[i] === 1 && v[k] > decyduje[k].M) decyduje[k] = { M: v[k], i, momenty: [Mx, My, Mxy] };
    }
  }
  for (const k of WARSTWY) for (let i = 0; i < n; i++) As[k][i] = zbrojenieNaMoment(naj[k][i]!, k.endsWith('X') ? d.x : d.y, m) ?? NaN;
  const zaCienka = WARSTWY.some((k) => As[k].some((v, i) => pewne[i] === 1 && Number.isNaN(v)));
  const h = p.grubosc;
  return {
    As, d, minimalne: { x: zbrojenieMinimalnePlyty(d.x, m), y: zbrojenieMinimalnePlyty(d.y, m) },
    najwieksze: Object.fromEntries(WARSTWY.map((k): [Warstwa, NajwiekszeZbrojeniePlyty] => { const { i, momenty } = decyduje[k]; return [k, { As: As[k][i]!, miejsce: { x: siatka.x[i]!, y: siatka.y[i]! }, momenty }]; })) as Record<Warstwa, NajwiekszeZbrojeniePlyty>,
    rozstaw: { zwykly: Math.min(3 * h, 400), przySile: Math.min(2 * h, 250) },
    uwagi: [
      ...(zaCienka ? [{ poziom: 'blad', pole: 'grubosc', tresc: 'Płyta jest za cienka: w najbardziej wytężonym miejscu beton zgniótłby się, zanim pręty zaczną płynąć. Zwiększ grubość.' } as const] : []),
      ...uwagiSzczytow(p),
    ],
  };
}

/** Pręty, które kładzie się na budowie: „⌀10 co 150”. */
export interface PretyNaMetr {
  /** mm. */
  srednica: number;
  rozstaw: number;
  /** cm²/m, które naprawdę są w płycie. */
  As: number;
}

/** Rozstaw zaokrągla się w dół do tylu mm. */
export const KROK_ROZSTAWU = 10;

/** Gęściej beton nie przejdzie między prętami, 8.2(2) z kruszywem 16 mm. */
export const NAJGESCIEJ = 50;

/** Najrzadsze pręty tej średnicy, które dają co najmniej `As`. `null` = musiałyby stać za gęsto albo płyta jest za cienka. */
export function pretyNaMetr(As: number, srednica: number, najwiekszyRozstaw: number): PretyNaMetr | null {
  const jeden = (Math.PI * srednica ** 2) / 400;
  if (!Number.isFinite(As)) return null;
  const rozstaw = Math.floor(Math.min(As > 0 ? (1000 * jeden) / As : Infinity, najwiekszyRozstaw) / KROK_ROZSTAWU + 1e-9) * KROK_ROZSTAWU;
  return rozstaw < NAJGESCIEJ ? null : { srednica, rozstaw, As: (1000 * jeden) / rozstaw };
}

/** Warstwa jest potrzebna, gdy gdzieś ją coś rozciąga. Poniżej tej części zbrojenia minimalnego to tylko niedokładność rachunku. */
const ZNIKOME = 0.02;
/** Pręty w każdej warstwie w miejscu, w którym potrzeba ich najwięcej, nie mniej niż minimum. `null` = nic jej nie rozciąga, `zaGesto` = tą średnicą się nie da. */
export function doborPretow(z: Pick<ZbrojeniePlyty, 'minimalne' | 'rozstaw'> & { najwieksze: Record<Warstwa, NajwiekszeZbrojenie> }, srednica: number): Record<Warstwa, PretyNaMetr | 'zaGesto' | null> {
  return Object.fromEntries(WARSTWY.map((k) => {
    const [potrzeba, minimum] = [z.najwieksze[k].As, z.minimalne[k.endsWith('X') ? 'x' : 'y']];
    if (potrzeba < ZNIKOME * minimum) return [k, null];
    return [k, pretyNaMetr(Math.max(potrzeba, minimum), srednica, z.rozstaw.przySile) ?? 'zaGesto'];
  })) as Record<Warstwa, PretyNaMetr | 'zaGesto' | null>;
}

const tex = (v: number, miejsca = 1): string => texWspolny(v, miejsca).replace('-', '{-}');

/** Od momentów w najgorszym miejscu do rozstawu prętów w jednej warstwie, tak jak oddaje się to na kartce. Puste, gdy warstwa nie jest potrzebna. */
export function krokiZbrojenia(p: Plyta, { najwieksze }: Pick<ZbrojeniePlyty, 'najwieksze'>, warstwa: Warstwa): Krok[] {
  const m = wytrzymalosci(p);
  const os = warstwa.endsWith('X') ? 'x' : 'y';
  const [d, minimum] = [wysokosciUzyteczne(p)[os], zbrojenieMinimalnePlyty(wysokosciUzyteczne(p)[os], m)];
  const { miejsce, momenty: [Mx, My, Mxy] } = najwieksze[warstwa];
  const M = woodArmer(Mx, My, Mxy)[warstwa];
  const As = zbrojenieNaMoment(M, d, m);
  if (M === 0 || As === null || As < ZNIKOME * minimum) return [];
  // Dla górnych prętów liczy się moment z przeciwnym znakiem.
  const znak = warstwa.startsWith('dol') ? 1 : -1;
  const [wlasny, drugi, literaDrugiego] = os === 'x' ? [znak * Mx, znak * My, 'y'] : [znak * My, znak * Mx, 'x'];
  const [minus, t] = [znak < 0 ? '-' : '', Math.abs(Mxy)];
  const zwykly = drugi + t >= 0;
  const { eta, lambda } = m.beton;
  const mu = (M * 1e6) / (1000 * d * d * eta * m.fcd);
  const ksi = 1 - Math.sqrt(1 - 2 * mu);
  const blizej = (p.zbrojenie.blizej ?? 'x') === os;
  const prety = pretyNaMetr(Math.max(As, minimum), p.zbrojenie.srednica, Math.min(2 * p.grubosc, 250));
  return wgNormy<KrokRachunku>('EC2-1-1:2008', [
    {
      symbol: `m_{${os}d}`, nazwa: 'Moment wymiarujący', punkt: 'Wood 1968', jednostka: 'kNm/m',
      opis: `Moment skręcający nie ma własnego pręta, więc dokłada się do prętów w obu kierunkach. Najgorsze miejsce to x = ${pl(miejsce.x, 2)} m, y = ${pl(miejsce.y, 2)} m.`,
      wzor: zwykly ? `${minus}m_${os} + |m_{xy}|` : `${minus}m_${os} + \\frac{m_{xy}^2}{|m_${literaDrugiego}|}`,
      podstawienie: zwykly ? `${tex(wlasny)} + ${tex(t)}` : `${tex(wlasny)} + \\frac{${tex(t)}^2}{${tex(Math.abs(drugi))}}`, wynik: M,
    },
    {
      symbol: 'd', nazwa: 'Wysokość użyteczna', punkt: 'rys. 5.3', jednostka: 'mm', opis: blizej ? 'Te pręty leżą bliżej powierzchni.' : 'Te pręty leżą głębiej, na prętach drugiego kierunku.',
      wzor: blizej ? String.raw`h - c - \frac{\phi}{2}` : String.raw`h - c - 1{,}5\phi`, podstawienie: blizej ? String.raw`${tex(p.grubosc, 0)} - ${tex(p.zbrojenie.otulina, 0)} - \frac{${tex(p.zbrojenie.srednica, 0)}}{2}` : String.raw`${tex(p.grubosc, 0)} - ${tex(p.zbrojenie.otulina, 0)} - 1{,}5 \cdot ${tex(p.zbrojenie.srednica, 0)}`, wynik: d,
    },
    {
      symbol: String.raw`\mu`, nazwa: 'Względny moment', punkt: '3.1.7(3)', jednostka: '', opis: 'Moment porównany z tym, co ściskany beton zniósłby na całej wysokości. Pasek płyty ma szerokość 1 m.',
      wzor: String.raw`\frac{m_{d}}{b \cdot d^2 \cdot \eta f_{cd}}`, podstawienie: String.raw`\frac{${tex(M)} \cdot 10^6}{1000 \cdot ${tex(d, 0)}^2 \cdot ${tex(eta * m.fcd)}}`, wynik: mu,
    },
    {
      symbol: String.raw`\xi_{eff}`, nazwa: 'Względna wysokość strefy ściskanej', punkt: '3.1.7(3)', jednostka: '', opis: `Taka część wysokości d jest ściskana, przy λ = ${plKrotko(lambda, 3)}.`,
      wzor: String.raw`1 - \sqrt{1 - 2\mu}`, podstawienie: String.raw`1 - \sqrt{1 - 2 \cdot ${tex(mu, 4)}}`, wynik: ksi,
    },
    {
      symbol: 'A_s', nazwa: 'Potrzebne zbrojenie', punkt: '6.1', jednostka: 'cm²/m', opis: 'Tyle stali na metr szerokości równoważy ściskany beton.',
      wzor: String.raw`\frac{\xi_{eff} \cdot b \cdot d \cdot \eta f_{cd}}{f_{yd}}`, podstawienie: String.raw`\frac{${tex(ksi, 4)} \cdot 100 \cdot ${tex(d / 10)} \cdot ${tex(eta * m.fcd)}}{${tex(m.fyd)}}`, wynik: As,
    },
    {
      symbol: 'A_{s,min}', nazwa: 'Najmniejsze zbrojenie', punkt: '9.3.1.1(1)', jednostka: 'cm²/m', opis: 'Mniej prętów pękłoby razem z pierwszą rysą.',
      wzor: String.raw`\max(0{,}26 \frac{f_{ctm}}{f_{yk}};\ 0{,}0013) \cdot b \cdot d`, podstawienie: String.raw`\max(0{,}26 \cdot \frac{${tex(m.beton.fctm)}}{${tex(m.fyk, 0)}};\ 0{,}0013) \cdot 100 \cdot ${tex(d / 10)}`, wynik: minimum,
    },
    ...(prety ? [{
      symbol: 's', nazwa: 'Rozstaw prętów', punkt: '9.3.1.1(3)', jednostka: 'mm', opis: `Najrzadziej, jak się da, w dół do 10 mm i nie rzadziej niż co ${Math.min(2 * p.grubosc, 250)} mm, bo tyle pozwala norma w miejscu największego momentu.`,
      wzor: String.raw`\frac{\pi \phi^2 / 4}{A_s} \cdot b`, podstawienie: String.raw`\frac{${tex((Math.PI * p.zbrojenie.srednica ** 2) / 400, 3)}}{${tex(Math.max(As, minimum), 2)}} \cdot 1000`, wynik: prety.rozstaw,
    }] : []),
  ]);
}

function najwieksze({ x, y }: Siatka, As: Float32Array): NajwiekszeZbrojenie {
  let naj = 0;
  for (let i = 1; i < As.length; i++) if (!(As[i]! <= As[naj]!)) naj = i;
  return { As: As[naj]!, miejsce: { x: x[naj]!, y: y[naj]! } };
}

// --- Tarcza ---

export interface SilyWymiarujace {
  /** Naprężenie, które mają przejąć pręty poziome i pionowe, MPa na grubość ściany. */
  ftdX: number;
  ftdY: number;
  /** Ściskanie betonu, MPa. */
  sigmaCd: number;
  /** Czy beton jest przecięty rysami i przez to słabszy. */
  zarysowany: boolean;
}

/** Załącznik F, wzory (F.2) do (F.7). @param sx rozciąganie dodatnie, tak jak w całym programie. W normie dodatnie jest ściskanie */
export function silyWymiarujace(sx: number, sy: number, txy: number): SilyWymiarujace {
  const t = Math.abs(txy);
  // W normie σ_Edx to większe ściskanie. Przy zamianie osi wzory są te same.
  if (-sx < -sy) { const v = silyWymiarujace(sy, sx, txy); return { ...v, ftdX: v.ftdY, ftdY: v.ftdX }; }
  const [ex, ey] = [-sx, -sy];
  // Ściskanie w obu kierunkach głównych: pręty niepotrzebne.
  if (ex > 0 && ey > 0 && ex * ey >= t * t) return { ftdX: 0, ftdY: 0, sigmaCd: (ex + ey) / 2 + Math.hypot((ex - ey) / 2, t), zarysowany: false };
  if (ex <= t) return { ftdX: t - ex, ftdY: t - ey, sigmaCd: 2 * t, zarysowany: true };
  return { ftdX: 0, ftdY: (t * t) / ex - ey, sigmaCd: ex * (1 + (t / ex) ** 2), zarysowany: true };
}

export interface ZbrojenieTarczy {
  /** Zbrojenie poziome i pionowe na obie powierzchnie razem, cm²/m, największe ze wszystkich kombinacji. */
  AsX: Float32Array;
  AsY: Float32Array;
  /** Ściskanie betonu do granicy: ν·f_cd między rysami, f_cd bez rys. Więcej niż 1 = beton się miażdży. */
  beton: Float32Array;
  /** Na obie powierzchnie razem w każdym kierunku, 9.7(1). */
  minimalne: number;
  /** Największy rozstaw siatki, mm, 9.7(2). */
  rozstaw: number;
  najwiekszeX: NajwiekszeZbrojenie;
  najwiekszeY: NajwiekszeZbrojenie;
  uwagi: Uwaga[];
}

export const zasadyZbrojeniaTarczy = (p: Tarcza): Pick<ZbrojenieTarczy, 'minimalne' | 'rozstaw' | 'uwagi'> => ({
  minimalne: 2 * Math.max(0.001 * p.grubosc * 10, 1.5),
  rozstaw: Math.min(2 * p.grubosc, 300),
  uwagi: uwagiSzczytow(p),
});

function* stanyWKombinacjach(w: PoliczonaTarcza): Generator<Pick<StanTarczy, 'naprezenia'>> {
  for (const { mnozniki } of kombinacjeSgn(w.dokument)) yield stanTarczy(w, mnozniki);
}

export const zbrojenieTarczy = (w: PoliczonaTarcza): ZbrojenieTarczy => zbrojenieTarczyWStanach(w, stanyWKombinacjach(w));

export function zbrojenieTarczyWStanach({ dokument: p, siatka }: PoliczonaTarcza, stany: Iterable<Pick<StanTarczy, 'naprezenia'>>): ZbrojenieTarczy {
  const m = wytrzymalosci(p);
  const n = siatka.wierzcholki;
  const oslabiony = 0.6 * (1 - m.beton.fck / 250) * m.fcd;
  const [AsX, AsY, beton] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  // f_td·t na metr: MPa · mm · 1000 mm / f_yd, w cm².
  const naCm2 = (p.grubosc * 1000) / m.fyd / 100;
  for (const { naprezenia: s } of stany) for (let i = 0; i < n; i++) {
    const v = silyWymiarujace(s[3 * i]! / 1000, s[3 * i + 1]! / 1000, s[3 * i + 2]! / 1000);
    AsX[i] = Math.max(AsX[i]!, v.ftdX * naCm2);
    AsY[i] = Math.max(AsY[i]!, v.ftdY * naCm2);
    beton[i] = Math.max(beton[i]!, v.sigmaCd / (v.zarysowany ? oslabiony : m.fcd));
  }
  return {
    AsX, AsY, beton, ...zasadyZbrojeniaTarczy(p),
    najwiekszeX: najwieksze(siatka, AsX), najwiekszeY: najwieksze(siatka, AsY),
  };
}

// --- Miejsca, w których wynik zależy od siatki ---

export interface Szczyt {
  miejsce: Punkt;
  pole: string;
  tresc: string;
  /** Na tej szerokości wolno uśrednić wynik, m. `null` = norma ani zwyczaj jej nie podają. */
  szerokosc: number | null;
}

/**
 * Miejsca, w których teoria daje nieskończoność, więc liczba na ekranie mówi o wielkości trójkątów, a nie o konstrukcji.
 * Znamy je z samego dokumentu, bez liczenia.
 */
export function szczytyZalezneOdSiatki(p: Powierzchnia): Szczyt[] {
  const wynik: Szczyt[] = [];
  const h = p.grubosc / 1000;
  if (p.praca === 'plyta') {
    p.obciazenia.forEach((o, i) => {
      if (o.rodzaj === 'sila' && !o.slad) wynik.push({
        miejsce: { x: o.x, y: o.y }, pole: `obciazenia.${i}`, szerokosc: h,
        tresc: `Pod siłą ${o.nazwa ?? o.id} moment rośnie bez końca, gdy zagęszcza się siatkę. Podaj, na jakim polu ta siła stoi, a szczyt dostanie prawdziwą wartość.`,
      });
    });
  }
  for (const miejsce of wklesleNaroza(p)) wynik.push({
    miejsce, pole: '', szerokosc: null,
    tresc: p.praca === 'tarcza' ? 'We wklęsłym narożu naprężenie zależy od siatki. Siłę, na którą trzeba dać pręty, podaje kratownica.' : 'We wklęsłym narożu moment zależy od siatki. Daj tam pręty ukośne i dogęść siatkę prętów.',
  });
  return wynik;
}

/** Każdy powód wystarczy powiedzieć raz, choć miejsc jest kilka. */
const uwagiSzczytow = (p: Powierzchnia): Uwaga[] => [...new Map(szczytyZalezneOdSiatki(p).map((v) => [v.tresc, v])).values()].map(({ tresc, pole }) => ({ poziom: 'ostrzezenie', pole, tresc }));
