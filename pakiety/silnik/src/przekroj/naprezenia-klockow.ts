/**
 * Naprężenia w przekroju z klocków z jednego materiału, który cały pracuje. N, mm, MPa, a na wejściu kN i kNm.
 *
 * σ to płaszczyzna, więc liczy się ją w dowolnych osiach, także ukośnych do głównych. τ jest z równowagi części odciętej: siła, o którą
 * zmienia się w niej σ na jednostce długości, dzieli się równo na odcinki cięcia. W osiach głównych to wzór V·S/(I·b).
 */
import type { PrzekrojSprezysty } from './rdzen.ts';
import type { XY } from './kontur.ts';
import { zlozKlocki, type Klocek, type Zlozony } from './klocki.ts';
import { czescDoOsi, doSprezystego, nadLinia, obszarKlockow, odcietaCzesc, symetrycznyWzgledem, type Obszar, type Odcieta } from './pasma-klockow.ts';

/** Znaki jak w całym silniku: N rozciąga, M rozciąga dół, M w bok lewą stronę rysunku. V to przyrost M wzdłuż pręta. */
export interface SilyKlockow {
  N: number;
  M: number;
  Mbok: number;
  V: number;
  Vbok: number;
}

export interface PrzekrojKlockow extends Zlozony {
  klocki: readonly Klocek[];
  readonly obszar: Obszar;
  /** Ten sam przekrój z zamienionymi osiami: do cięć pionowych. */
  readonly pionowy: Obszar;
  readonly sprezysty: PrzekrojSprezysty;
}

/** Dzielenie na pasma i otoczka liczą się dopiero, gdy ktoś o nie zapyta. null = nie ma czego liczyć. */
export function przekrojKlockow(klocki: readonly Klocek[]): PrzekrojKlockow | null {
  const zlozony = zlozKlocki(klocki);
  if (!zlozony) return null;
  let [obszar, pionowy, sprezysty]: [Obszar | null, Obszar | null, PrzekrojSprezysty | null] = [null, null, null];
  return {
    ...zlozony, klocki,
    get obszar() { return (obszar ??= obszarKlockow(klocki)); },
    get pionowy() { return (pionowy ??= obszarKlockow(klocki, true)); },
    get sprezysty() { return (sprezysty ??= doSprezystego(zlozony, this.obszar)); },
  };
}

/** σ = c + kx·(x - x_c) + ky·(y - y_c). */
interface Plaszczyzna {
  c: number;
  kx: number;
  ky: number;
}

function nachylenie({ Ix, Iy, Ixy }: Zlozony, M: number, Mbok: number): Pick<Plaszczyzna, 'kx' | 'ky'> {
  const w = Ix * Iy - Ixy * Ixy;
  return { ky: (-(Iy * M - Ixy * Mbok) * 1e6) / w || 0, kx: (-(Ix * Mbok - Ixy * M) * 1e6) / w || 0 };
}

/** Naprężenie normalne w dowolnym punkcie, MPa. */
export function sigmaKlockow(p: Zlozony, sily: SilyKlockow): (q: XY) => number {
  const { kx, ky } = nachylenie(p, sily.M, sily.Mbok);
  const c = (sily.N * 1e3) / p.A;
  return ({ x, y }) => c + kx * (x - p.x) + ky * (y - p.y);
}

export interface StanKlocka {
  sigma: number;
  /**
   * Składowe naprężenia stycznego w prawo i w górę, na ściance zwróconej ku rosnącemu x belki. Średnie z szerokości cięcia, jak we wzorze.
   * null = przekrój zamknięty bez osi symetrii, w którym ta składowa nie wynika z samej równowagi.
   */
  tau: { x: number | null; y: number | null };
}

/** Wypadkowe naprężenie styczne. Nieznana składowa liczy się jako zero. */
export const wypadkoweTau = ({ tau }: StanKlocka): number => Math.hypot(tau.x ?? 0, tau.y ?? 0);

const dlugosc = ({ ciecie }: Odcieta): number => ciecie.reduce((s, c) => s + c.do - c.od, 0);

/** Zmiana siły podłużnej w części odciętej na 1 mm pręta, N/mm. */
const przeplyw = (p: Zlozony, { kx, ky }: Pick<Plaszczyzna, 'kx' | 'ky'>, { calki: { A, Sx, Sy } }: Odcieta): number => (kx * (Sx - A * p.x) + ky * (Sy - A * p.y)) / 1e3;

/**
 * Naprężenie styczne prostopadłe do poziomego cięcia. Gdy część nad nim albo pod nim trzyma się reszty jednym odcinkiem, wystarcza jej równowaga.
 * Gdy obie trzymają się kilkoma, siła prostopadła do cięcia dzieli się na nie równo, a ta wzdłuż cięcia wymaga osi symetrii, na której przepływ jest zerem.
 */
function wCieciu(obszar: Obszar, q: XY, os: number | null, prostopadla: (o: Odcieta) => number, wzdluz: ((o: Odcieta) => number) | null): number | null {
  const nad = odcietaCzesc(obszar, q.x, q.y)!;
  const b = dlugosc(nad);
  if (b < 1e-3) return 0;
  if (nad.ciecie.length > 1) {
    const pod = odcietaCzesc(obszar, q.x, q.y, false)!;
    // Siła działa na nią z przeciwnym zwrotem.
    if (pod.ciecie.length === 1) return dlugosc(pod) < 1e-3 ? 0 : -(prostopadla(pod) + (wzdluz?.(pod) ?? 0)) / dlugosc(pod);
  }
  const odProstopadlej = prostopadla(nad) / b;
  if (!wzdluz) return odProstopadlej;
  if (nad.ciecie.length === 1) return odProstopadlej + wzdluz(nad) / b;
  if (os === null) return null;
  const doOsi = czescDoOsi(obszar, q.x, q.y, os);
  return odProstopadlej + (doOsi ? (Math.sign(os - q.y) * wzdluz(doOsi)) / dlugosc(doOsi) : 0);
}

/** Pole naprężeń. null w punkcie bez materiału. */
export function poleKlockow(p: PrzekrojKlockow, sily: SilyKlockow): (q: XY) => StanKlocka | null {
  const sigma = sigmaKlockow(p, sily);
  // V w kN to przyrost M w kNm na metr, czyli tysiąc razy mniejszy na milimetr. Stąd dzielnik w `przeplyw`.
  const [odV, odVbok] = [nachylenie(p, sily.V, 0), nachylenie(p, 0, sily.Vbok)];
  // W zamienionym przekroju x i y są przestawione.
  const obrocona = (o: Odcieta): Odcieta => ({ ...o, calki: { ...o.calki, Sx: o.calki.Sy, Sy: o.calki.Sx } });
  let osie: { x: number | null; y: number | null } | null = null;
  return (q) => {
    if (!odcietaCzesc(p.obszar, q.x, q.y)) return null;
    if (sily.V === 0 && sily.Vbok === 0) return { sigma: sigma(q), tau: { x: 0, y: 0 } };
    osie ??= { x: symetrycznyWzgledem(p.obszar, p.x) ? p.x : null, y: symetrycznyWzgledem(p.pionowy, p.y) ? p.y : null };
    return {
      sigma: sigma(q),
      tau: {
        y: wCieciu(p.obszar, q, osie.y, (o) => przeplyw(p, odV, o), sily.Vbok === 0 ? null : (o) => przeplyw(p, odVbok, o)),
        x: wCieciu(p.pionowy, { x: q.y, y: q.x }, osie.x, (o) => przeplyw(p, odVbok, obrocona(o)), sily.V === 0 ? null : (o) => przeplyw(p, odV, obrocona(o))),
      },
    };
  };
}

export interface PunktWykresu {
  y: number;
  /** Szerokość materiału na tej wysokości i moment statyczny części nad nią względem środka ciężkości, mm i mm³. */
  b: number;
  S: number;
  /** Naprężenie styczne ze znakiem siły, MPa. */
  tau: number;
}

/** Na tyle części dzielimy każde pasmo wykresu. */
const PODZIAL = 8;

/** τ po wysokości, z całą szerokością materiału na danym poziomie. Na skoku szerokości są dwa punkty. */
export function tauPoWysokosci(p: PrzekrojKlockow, sily: Pick<SilyKlockow, 'V' | 'Vbok'>): PunktWykresu[] {
  const zmiana = nachylenie(p, sily.V, sily.Vbok);
  return p.obszar.pasma.flatMap(({ y0, y1 }) => {
    // Środek ciężkości dochodzi do podziału, bo tam τ jest zwykle największe.
    const wysokosci = [...Array.from({ length: PODZIAL }, (_, i) => y0 + ((y1 - y0) * i) / PODZIAL), ...(p.y > y0 && p.y < y1 ? [p.y] : []), y1].sort((a, b) => a - b);
    return wysokosci.map((y): PunktWykresu => {
      const o = nadLinia(p.obszar, y, y < y1);
      const ciecie = y < y1 ? o : { ...o, ciecie: naKoncuPasma(p.obszar, y1) };
      const b = dlugosc(ciecie);
      return { y, b, S: o.calki.Sy - o.calki.A * p.y, tau: b > 1e-3 ? przeplyw(p, zmiana, o) / b : 0 };
    });
  });
}

const naKoncuPasma = ({ pasma }: Obszar, y: number) => pasma.find((q) => q.y1 === y)!.komorki.map((k) => ({ od: k.lewy.x(y), do: k.prawy.x(y) }));

/** Punkty, w których σ jest największe i najmniejsze. Leżą na otoczce. */
export function skrajneSigma(p: PrzekrojKlockow, sily: SilyKlockow): { max: XY & { sigma: number }; min: XY & { sigma: number } } {
  const sigma = sigmaKlockow(p, sily);
  const punkty = p.sprezysty.otoczka.map((q) => ({ x: -q.z, y: q.y, sigma: sigma({ x: -q.z, y: q.y }) }));
  return { max: punkty.reduce((a, b) => (b.sigma > a.sigma + 1e-9 ? b : a)), min: punkty.reduce((a, b) => (b.sigma < a.sigma - 1e-9 ? b : a)) };
}

export const najwiekszaSigma = (p: PrzekrojKlockow, sily: SilyKlockow): number => {
  const { max, min } = skrajneSigma(p, sily);
  return Math.max(Math.abs(max.sigma), Math.abs(min.sigma));
};

/** Najbliższy punkt materiału na wysokości `y`. */
function naWysokosci({ pasma }: Obszar, x: number, y: number): XY {
  const pasmo = pasma.reduce((a, b) => (odlegloscOd(b, y) < odlegloscOd(a, y) ? b : a));
  const yy = Math.min(Math.max(y, pasmo.y0), pasmo.y1);
  const miejsca = pasmo.komorki.map((k) => ({ x: Math.min(Math.max(x, k.lewy.x(yy)), k.prawy.x(yy)), y: yy }));
  return miejsca.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
}
const odlegloscOd = ({ y0, y1 }: { y0: number; y1: number }, y: number): number => Math.max(y0 - y, y - y1, 0);

/** Najbliższy punkt materiału, do przeciągania punktu po przekroju. */
export function wMaterial({ obszar }: Pick<PrzekrojKlockow, 'obszar'>, q: XY): XY {
  const wysokosci = [q.y, ...obszar.pasma.flatMap((p) => [p.y0, p.y1])];
  const kandydaci = wysokosci.map((y) => naWysokosci(obszar, q.x, y));
  return kandydaci.reduce((a, b) => (Math.hypot(b.x - q.x, b.y - q.y) < Math.hypot(a.x - q.x, a.y - q.y) ? b : a));
}

/**
 * Pięć punktów, które bada się w zadaniach: oba skrajne włókna, środek ciężkości i miejsca nad nim i pod nim, w których szerokość skacze
 * najmocniej. Gdy nie skacze, zostaje połowa drogi do krawędzi.
 */
export function punktyDoSprawdzenia(p: PrzekrojKlockow, sily: SilyKlockow): XY[] {
  const { pasma } = p.obszar;
  const [dol, gora] = [pasma[0]!.y0, pasma.at(-1)!.y1];
  const szerokosc = (i: number, y: number) => pasma[i]!.komorki.reduce((s, k) => s + k.prawy.x(y) - k.lewy.x(y), 0);
  const skoki = pasma.slice(1).map((q, i) => {
    const [ponizej, powyzej] = [szerokosc(i, q.y0), szerokosc(i + 1, q.y0)];
    return { y: q.y0, wezszy: ponizej < powyzej ? i : i + 1, ile: Math.max(ponizej, powyzej) / Math.max(Math.min(ponizej, powyzej), 1e-3) };
  }).filter((s) => s.ile > 1.2);
  const wSkoku = (nad: boolean): XY => {
    const s = skoki.filter((q) => (nad ? q.y > p.y : q.y < p.y)).reduce<(typeof skoki)[number] | null>((a, b) => (a && a.ile >= b.ile ? a : b), null);
    if (!s) return naWysokosci(p.obszar, p.x, (p.y + (nad ? gora : dol)) / 2);
    const { x } = naWysokosci({ ...p.obszar, pasma: [pasma[s.wezszy]!] }, p.x, s.y);
    return { x, y: s.y };
  };
  const skrajne = skrajneSigma(p, sily);
  const ukosnie = Math.abs(sily.Mbok) > 0 || p.Ixy !== 0;
  const [wGorze, wDole] = skrajne.max.y > skrajne.min.y ? [skrajne.max, skrajne.min] : [skrajne.min, skrajne.max];
  const zgiete = skrajne.max.sigma - skrajne.min.sigma > 1e-9;
  return [
    ukosnie && zgiete ? { x: wGorze.x, y: wGorze.y } : naWysokosci(p.obszar, p.x, gora), wSkoku(true), naWysokosci(p.obszar, p.x, p.y), wSkoku(false),
    ukosnie && zgiete ? { x: wDole.x, y: wDole.y } : naWysokosci(p.obszar, p.x, dol),
  ];
}

/**
 * Najmniejsza liczba, przy której największe σ nie przekracza f. Naprężenie musi maleć, gdy ta liczba rośnie.
 * @param klocki przekrój z tą liczbą, null = tak się nie da
 * @returns null = nie ma takiej liczby między jedną setną a stukrotnością obecnej
 */
export function znajdzWymiar(klocki: (v: number) => readonly Klocek[] | null, sily: SilyKlockow, f: number, teraz: number): number | null {
  const wytrzyma = (v: number): boolean => {
    const uklad = klocki(v);
    const p = uklad && przekrojKlockow(uklad);
    return p !== null && najwiekszaSigma(p, sily) <= f;
  };
  let [zly, dobry] = [teraz, teraz];
  if (wytrzyma(teraz)) {
    while (zly > teraz / 100 && wytrzyma(zly)) [dobry, zly] = [zly, zly / 1.3];
    if (zly <= teraz / 100) return null;
  } else {
    while (dobry < teraz * 100 && !wytrzyma(dobry)) [zly, dobry] = [dobry, dobry * 1.3];
    if (dobry >= teraz * 100) return null;
  }
  for (let i = 0; i < 40 && dobry - zly > 1e-7 * dobry; i++) {
    const srodek = (zly + dobry) / 2;
    if (wytrzyma(srodek)) dobry = srodek;
    else zly = srodek;
  }
  return dobry;
}

