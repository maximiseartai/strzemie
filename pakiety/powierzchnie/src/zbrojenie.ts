/**
 * Ile prętów potrzeba na metr. Płyta: momenty wymiarujące Wooda i Armera, a z nich zbrojenie dołem i górą w dwóch kierunkach.
 * Tarcza: siły wymiarujące z PN-EN 1992-1-1, załącznik F. W obu chodzi o to samo: skręcanie i ścinanie nie mają własnego pręta,
 * więc dokładają się do prętów w obu kierunkach.
 *
 * Tu naprężenia w MPa, a zbrojenie w cm² na metr.
 */
import { betonKlasy, stalGatunku, TABELA_ODDZIALYWAN, type Beton, type IdOddzialywania, type Uwaga } from '@strzemie/silnik';
import type { PoliczonaPlyta, StanPlyty } from './plyta.ts';
import { wklesleNaroza, type Powierzchnia, type Punkt } from './schemat.ts';
import type { Siatka } from './siatka/index.ts';
import { ukladySzkodliwe } from './szkodliwe.ts';
import type { PoliczonaTarcza, StanTarczy } from './tarcza.ts';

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
  const zmienne = przypadki.flatMap((v, i) => { const o = rodzaj(v.dzialanie); return o.psi ? [{ i, id: v.id, grupa: o.grupa, psi0: o.psi.psi0 }] : []; });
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

/** Najmniejsze zbrojenie rozciągane płyty, 9.3.1.1(1) i 9.2.1.1(1), cm²/m. */
export const zbrojenieMinimalnePlyty = (d: number, { beton: { fctm }, fyk }: Wytrzymalosci): number => Math.max((0.26 * fctm) / fyk, 0.0013) * d * 10;

export const WARSTWY = ['dolX', 'dolY', 'goraX', 'goraY'] as const;
export type Warstwa = (typeof WARSTWY)[number];

export interface NajwiekszeZbrojenie { As: number; miejsce: Punkt }

export interface ZbrojeniePlyty {
  /** Zbrojenie w każdym wierzchołku siatki, cm²/m, największe ze wszystkich kombinacji. NaN = płyta jest tu za cienka. */
  As: Record<Warstwa, Float32Array>;
  minimalne: Record<'x' | 'y', number>;
  d: Record<'x' | 'y', number>;
  najwieksze: Record<Warstwa, NajwiekszeZbrojenie>;
  /** Największy rozstaw prętów, mm: zwykle i tam, gdzie moment jest największy albo stoi siła, 9.3.1.1(3). */
  rozstaw: { zwykly: number; przySile: number };
  uwagi: Uwaga[];
}

/** @param stany stany w kombinacjach obliczeniowych */
export function zbrojeniePlyty(w: PoliczonaPlyta, stany: readonly StanPlyty[]): ZbrojeniePlyty {
  const { dokument: p, siatka } = w;
  const m = wytrzymalosci(p);
  const d = wysokosciUzyteczne(p);
  const n = siatka.wierzcholki;
  const As = Object.fromEntries(WARSTWY.map((k) => [k, new Float32Array(n)])) as Record<Warstwa, Float32Array>;
  // Zbrojenie rośnie z momentem, więc wystarczy policzyć je raz, z największego momentu.
  for (let i = 0; i < n; i++) {
    const naj = { dolX: 0, dolY: 0, goraX: 0, goraY: 0 };
    for (const { momenty } of stany) {
      const v = woodArmer(momenty[3 * i]!, momenty[3 * i + 1]!, momenty[3 * i + 2]!);
      for (const k of WARSTWY) naj[k] = Math.max(naj[k], v[k]);
    }
    for (const k of WARSTWY) As[k][i] = zbrojenieNaMoment(naj[k], k.endsWith('X') ? d.x : d.y, m) ?? NaN;
  }
  const zaCienka = WARSTWY.some((k) => As[k].some(Number.isNaN));
  const h = p.grubosc;
  return {
    As, d, minimalne: { x: zbrojenieMinimalnePlyty(d.x, m), y: zbrojenieMinimalnePlyty(d.y, m) },
    najwieksze: Object.fromEntries(WARSTWY.map((k) => [k, najwieksze(siatka, As[k])])) as Record<Warstwa, NajwiekszeZbrojenie>,
    rozstaw: { zwykly: Math.min(3 * h, 400), przySile: Math.min(2 * h, 250) },
    uwagi: [
      ...(zaCienka ? [{ poziom: 'blad', pole: 'grubosc', tresc: 'Płyta jest za cienka: w najbardziej wytężonym miejscu beton zgniótłby się, zanim pręty zaczną płynąć. Zwiększ grubość.' } as const] : []),
      ...uwagiSzczytow(p),
    ],
  };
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

export function zbrojenieTarczy({ dokument: p, siatka }: PoliczonaTarcza, stany: readonly StanTarczy[]): ZbrojenieTarczy {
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
    AsX, AsY, beton, minimalne: 2 * Math.max(0.001 * p.grubosc * 10, 1.5), rozstaw: Math.min(2 * p.grubosc, 300),
    najwiekszeX: najwieksze(siatka, AsX), najwiekszeY: najwieksze(siatka, AsY),
    uwagi: uwagiSzczytow(p),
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
