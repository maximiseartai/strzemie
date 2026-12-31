/** Układ przeliczony raz na to, czego potrzebują obliczenia: numery zamiast nazw, osie, długości i sztywności prętów. */
import { sztywnosc } from '@strzemie/silnik';
import { cechyPreta, type CechyPreta } from './cechy.ts';
import { osiePodpory, osiePreta, type Osie } from './osie.ts';
import { RUCHY, RUCHY_PRETA, type Pret, type Ruch, type Uklad, type Wezel } from './schemat.ts';
import { podatnosc, type Dziala, type Podatnosc } from './statyka/pret.ts';

export interface PretModelu {
  nr: number;
  dane: Pret;
  /** Numery węzłów. */
  od: number;
  do: number;
  L: number;
  osie: Osie;
  cechy: CechyPreta;
  podatnosc: Podatnosc;
  dziala: Dziala;
  /** Sztywność połączenia z węzłem, po jednej na ruch końca, najpierw początek. Nieskończoność = sztywno, 0 = przegub. */
  konce: Float64Array;
}

/** Dwa węzły w jednym miejscu. Sztywności po jednej na ruch: nieskończoność = wspólny, 0 = niezależny. */
export interface LacznikModelu {
  a: number;
  b: number;
  sztywnosci: Float64Array;
}

export interface Model {
  uklad: Uklad;
  /** Które z sześciu ruchów mają węzły. */
  ruchy: readonly boolean[];
  wezly: readonly Wezel[];
  /** Osie obróconych węzłów, null = globalne. */
  osieWezlow: readonly (Osie | null)[];
  prety: readonly PretModelu[];
  laczniki: readonly LacznikModelu[];
  numerWezla: ReadonlyMap<string, number>;
  numerPreta: ReadonlyMap<string, number>;
}

/** Zapis sześciu ruchów obu końców pręta z jego połączeń. Pręt kratownicy to przeguby na obu końcach. */
export function polaczenia(p: Pick<Pret, 'praca' | 'koniecOd' | 'koniecDo'>): Float64Array {
  const konce = [p.koniecOd ?? {}, p.koniecDo ?? {}];
  return Float64Array.from({ length: 12 }, (_, i) => {
    const w = konce[i < 6 ? 0 : 1]![RUCHY_PRETA[i % 6]!];
    return p.praca === 'osiowa' && i % 6 > 2 ? 0 : w === undefined ? Infinity : sztywnosc(w);
  });
}

const ZERO = 1e-6;

/** Czy któryś z ruchów węzła przesuwa albo obraca go w kierunku `k` osi pręta. @param przesuniecie 0 = przesunięcia, 3 = obroty */
function rusza(ruchy: readonly boolean[], pret: Osie, wezel: Osie | null, k: number, przesuniecie: 0 | 3): boolean {
  for (let i = 0; i < 3; i++) {
    if (!ruchy[przesuniecie + i]) continue;
    const rzut = wezel ? pret[3 * k]! * wezel[3 * i]! + pret[3 * k + 1]! * wezel[3 * i + 1]! + pret[3 * k + 2]! * wezel[3 * i + 2]! : pret[3 * k + i]!;
    if (Math.abs(rzut) > ZERO) return true;
  }
  return false;
}

/**
 * Tyle razy pręt nierozciągliwy jest sztywniejszy na rozciąganie niż najsztywniejszy pręt na przechył. Wynik różni się od idealnego
 * w siódmej cyfrze, a zaokrągleniom zostaje jeszcze dość miejsca.
 */
const NIEROZCIAGLIWY = 1e7;

type Surowy = Pick<PretModelu, 'dane' | 'od' | 'do' | 'L' | 'osie' | 'cechy'>;

/**
 * Długość całej belki, z której wycięto pręt. Węzeł wstawiony w środek belki, także tuż przy jej końcu, nie robi z niej krótszego i sztywniejszego
 * pręta. Bez tego centymetrowy kawałek podnosił sztywność na rozciąganie całej ramy tak bardzo, że na zginanie nie zostawało w liczbach miejsca.
 */
function dlugosciBelek(prety: readonly Surowy[]): number[] {
  const wWezle = new Map<number, number[]>();
  prety.forEach((p, nr) => { for (const w of [p.od, p.do]) wWezle.set(w, [...(wWezle.get(w) ?? []), nr]); });
  const belka = prety.map((_, nr) => nr);
  const znajdz = (nr: number): number => (belka[nr] === nr ? nr : (belka[nr] = znajdz(belka[nr]!)));
  const sztywno = (p: Surowy, w: number) => polaczenia(p.dane).subarray(p.od === w ? 0 : 6, p.od === w ? 6 : 12).every((s) => s === Infinity);
  for (const [w, numery] of wWezle) {
    if (numery.length !== 2) continue;
    const [a, b] = [prety[numery[0]!]!, prety[numery[1]!]!];
    const iloczyn = a.osie[0]! * b.osie[0]! + a.osie[1]! * b.osie[1]! + a.osie[2]! * b.osie[2]!;
    // Za węzłem belka biegnie dalej, a nie wraca.
    const dalej = (a.do === w) === (b.od === w);
    if (a.cechy === b.cechy && (dalej ? iloczyn : -iloczyn) > 1 - ZERO && sztywno(a, w) && sztywno(b, w)) belka[znajdz(numery[0]!)] = znajdz(numery[1]!);
  }
  const razem = new Float64Array(prety.length);
  prety.forEach(({ L }, nr) => { razem[znajdz(nr)]! += L; });
  return prety.map((_, nr) => razem[znajdz(nr)]!);
}

/** Uzupełnia sztywności, których dokument nie podał, bo w zadaniu nie mają znaczenia. */
function uzupelnij(prety: Surowy[]): void {
  const pelne = prety.every(({ cechy: c }) => c.EA !== Infinity && !Number.isNaN(c.I));
  if (pelne) return;
  const belki = dlugosciBelek(prety);
  const EA = NIEROZCIAGLIWY * prety.reduce((m, { cechy: c }, nr) => Math.max(m, Number.isNaN(c.I) ? 0 : (12 * c.E * c.I) / belki[nr]! ** 2), 0)
    || Math.max(1, ...prety.map(({ cechy: c }) => (c.EA === Infinity ? 0 : c.EA)));
  for (const p of prety) {
    const c = p.cechy;
    const swoje = c.EA === Infinity ? EA : c.EA;
    const I = Number.isNaN(c.I) ? (swoje * p.L ** 2) / 12 : c.I;
    const jak = (v: number) => (Number.isNaN(v) ? I : v);
    p.cechy = { ...c, EA: swoje, A: swoje / c.E, I, Ibok: jak(c.Ibok), J: jak(c.J), GJ: jak(c.GJ) };
  }
}

export function zbudujModel(uklad: Uklad): Model {
  const numerWezla = new Map(uklad.wezly.map((w, i) => [w.id, i]));
  const materialy = new Map(uklad.materialy.map((m) => [m.id, m]));
  const przekroje = new Map(uklad.przekroje.map((p) => [p.id, p]));
  const dozwolone = new Set<Ruch>(uklad.ruchy ?? RUCHY);
  const ruchy = RUCHY.map((r) => dozwolone.has(r));
  const osieWezlow = uklad.wezly.map((w) => (w.podpora ? osiePodpory(w.podpora) : null));
  const cechy = new Map<string, CechyPreta>();
  const surowe = uklad.prety.map((dane) => {
    const [od, dokad] = [numerWezla.get(dane.od)!, numerWezla.get(dane.do)!];
    const { L, osie } = osiePreta(uklad.wezly[od]!, uklad.wezly[dokad]!, dane.obrot);
    const klucz = `${dane.przekroj}\n${dane.material}`;
    let c = cechy.get(klucz);
    if (!c) cechy.set(klucz, (c = cechyPreta(przekroje.get(dane.przekroj)!, dane.material === undefined ? undefined : materialy.get(dane.material), uklad.scinanie ?? false)));
    return { dane, od, do: dokad, L, osie, cechy: c };
  });
  uzupelnij(surowe);
  const prety = surowe.map((p, nr): PretModelu => {
    const { od, do: dokad, osie } = p;
    const jest = (k: number, przesuniecie: 0 | 3) => rusza(ruchy, osie, osieWezlow[od]!, k, przesuniecie) || rusza(ruchy, osie, osieWezlow[dokad]!, k, przesuniecie);
    const dziala: Dziala = { wzdluz: jest(0, 0), pion: jest(1, 0) || jest(2, 3), bok: jest(2, 0) || jest(1, 3), skret: jest(0, 3) };
    return { ...p, nr, podatnosc: podatnosc(p.cechy, dziala), dziala, konce: polaczenia(p.dane) };
  });
  const laczniki = (uklad.laczniki ?? []).map(({ a, b, wiezy }): LacznikModelu => ({
    a: numerWezla.get(a)!, b: numerWezla.get(b)!, sztywnosci: Float64Array.from(RUCHY, (r) => sztywnosc(wiezy[r] ?? 'wolny')),
  }));
  return { uklad, ruchy, wezly: uklad.wezly, osieWezlow, prety, laczniki, numerWezla, numerPreta: new Map(uklad.prety.map((p, i) => [p.id, i])) };
}

export const obrotWPlaszczyznie = (osie: Float64Array): 'obrot' | 'obrotWBok' => (Math.abs(osie[8]!) > 0.5 ? 'obrot' : 'obrotWBok');

export const przegubNaKoncu = ({ konce, osie }: PretModelu, koniec: 'od' | 'do'): boolean => konce[(koniec === 'od' ? 0 : 6) + (obrotWPlaszczyznie(osie) === 'obrot' ? 5 : 4)] === 0;
