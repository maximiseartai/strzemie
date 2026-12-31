/**
 * Naprężenia w przekroju z klocków z jednego materiału, który cały pracuje. N, mm, MPa, a na wejściu kN i kNm.
 *
 * σ to płaszczyzna, więc liczy się ją w dowolnych osiach, także ukośnych do głównych. τ jest z równowagi części odciętej: siła, o którą
 * zmienia się w niej σ na jednostce długości, dzieli się równo na odcinki cięcia. W osiach głównych to wzór V·S/(I·b).
 */
import { kolejnePary, ostatni, paryWKolo, wymagane } from '../krotki.ts';
import type { PrzekrojSprezysty } from './rdzen.ts';
import type { XY } from './kontur.ts';
import { zlozKlocki, type Klocek, type Zlozony } from './klocki.ts';
import { skrecanieKlockow } from './scinanie-klockow.ts';
import { wolnyBrzeg, type DozwoloneScinanie } from './wolny-brzeg.ts';
import { czescDoOsi, doSprezystego, nadLinia, obszarKlockow, odcietaCzesc, symetrycznyWzgledem, zMaterialem, type Obszar, type ObszarZMaterialem, type Odcieta, type PasmoKlockow } from './pasma-klockow.ts';

/** Znaki jak w całym silniku: N rozciąga, M rozciąga dół, M w bok lewą stronę rysunku. V to przyrost M wzdłuż pręta. Ms kręci na rysunku przeciwnie do zegara. */
export interface SilyKlockow {
  Ms?: number | undefined;
  N: number;
  M: number;
  Mbok: number;
  V: number;
  Vbok: number;
}

export interface PrzekrojKlockow extends Zlozony {
  klocki: readonly Klocek[];
  readonly obszar: ObszarZMaterialem;
  /** Ten sam przekrój z zamienionymi osiami: do cięć pionowych. */
  readonly pionowy: ObszarZMaterialem;
  readonly sprezysty: PrzekrojSprezysty;
  readonly dozwoloneScinanie: (q: XY) => DozwoloneScinanie;
}

const policzObszar = (klocki: readonly Klocek[], pionowe = false): ObszarZMaterialem => wymagane(zMaterialem(obszarKlockow(klocki, pionowe)), 'materiał w przekroju z klocków');

const wycieteDoKonca = (klocki: readonly Klocek[]): boolean => klocki.some((k) => k.odjety) && klocki.filter((k) => !k.odjety).length > 1 && obszarKlockow(klocki).pasma.length === 0;

/** Dzielenie na pasma i otoczka liczą się dopiero, gdy ktoś o nie zapyta. null = nie ma czego liczyć. */
export function przekrojKlockow(klocki: readonly Klocek[]): PrzekrojKlockow | null {
  const zlozony = zlozKlocki(klocki);

  if (!zlozony || wycieteDoKonca(klocki)) return null;
  let [obszar, pionowy, sprezysty]: [ObszarZMaterialem | null, ObszarZMaterialem | null, PrzekrojSprezysty | null] = [null, null, null];
  let dozwoloneScinanie: PrzekrojKlockow['dozwoloneScinanie'] | null = null;
  return {
    ...zlozony, klocki,
    get obszar() { return (obszar ??= policzObszar(klocki)); },
    get pionowy() { return (pionowy ??= policzObszar(klocki, true)); },
    get sprezysty() { return (sprezysty ??= doSprezystego(zlozony, this.obszar)); },
    get dozwoloneScinanie() { return (dozwoloneScinanie ??= wolnyBrzeg(this.obszar)); },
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
  /** Z czego składa się `tau`: część od sił poprzecznych i od skręcania. */
  odSily: { x: number | null; y: number | null };
  odSkrecania: XY;
}

/** Wypadkowe naprężenie styczne. Nieznana składowa liczy się jako zero. */
export const wypadkoweTau = ({ tau }: Pick<StanKlocka, 'tau'>): number => Math.hypot(tau.x ?? 0, tau.y ?? 0);

const dlugosc = ({ ciecie }: Odcieta): number => ciecie.reduce((s, c) => s + c.do - c.od, 0);

/** Zmiana siły podłużnej w części odciętej na 1 mm pręta, N/mm. */
const przeplyw = (p: Zlozony, { kx, ky }: Pick<Plaszczyzna, 'kx' | 'ky'>, { calki: { A, Sx, Sy } }: Odcieta): number => (kx * (Sx - A * p.x) + ky * (Sy - A * p.y)) / 1e3;

const NA_WOLNYM_BRZEGU = 0;

/**
 * Naprężenie styczne prostopadłe do poziomego cięcia. Gdy część nad nim albo pod nim trzyma się reszty jednym odcinkiem, wystarcza jej równowaga.
 * Gdy obie trzymają się kilkoma, siła prostopadła do cięcia dzieli się na nie równo, a ta wzdłuż cięcia wymaga osi symetrii, na której przepływ jest zerem.
 */
function wCieciu(obszar: Obszar, q: XY, os: number | null, prostopadla: (o: Odcieta) => number, wzdluz: ((o: Odcieta) => number) | null): number | null {
  const nad = odcietaCzesc(obszar, q.x, q.y);
  const b = nad ? dlugosc(nad) : 0;
  if (!nad || b < 1e-3) return NA_WOLNYM_BRZEGU;
  if (nad.ciecie.length > 1) {
    const pod = odcietaCzesc(obszar, q.x, q.y, false);
    // Siła działa na nią z przeciwnym zwrotem.
    if (pod?.ciecie.length === 1) return dlugosc(pod) < 1e-3 ? 0 : -(prostopadla(pod) + (wzdluz?.(pod) ?? 0)) / dlugosc(pod);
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
  const Ms = (sily.Ms ?? 0) * 1e6;
  const skrecanie = Ms === 0 ? null : skrecanieKlockow(p);
  const odSilyPoprzecznej = (q: XY): StanKlocka['odSily'] => {
    if (sily.V === 0 && sily.Vbok === 0) return { x: 0, y: 0 };
    osie ??= { x: symetrycznyWzgledem(p.obszar, p.x) ? p.x : null, y: symetrycznyWzgledem(p.pionowy, p.y) ? p.y : null };
    return {
      y: wCieciu(p.obszar, q, osie.y, (o) => przeplyw(p, odV, o), sily.Vbok === 0 ? null : (o) => przeplyw(p, odVbok, o)),
      x: wCieciu(p.pionowy, { x: q.y, y: q.x }, osie.x, (o) => przeplyw(p, odVbok, obrocona(o)), sily.V === 0 ? null : (o) => przeplyw(p, odV, obrocona(o))),
    };
  };
  return (q) => {
    if (!odcietaCzesc(p.obszar, q.x, q.y)) return null;
    const wolno = p.dozwoloneScinanie(q);
    const srednie = odSilyPoprzecznej(q);
    const odSily = { x: wolno.x ? srednie.x : 0, y: wolno.y ? srednie.y : 0 };
    const t = skrecanie?.tau(q);
    const odSkrecania = t ? { x: wolno.x ? t.x * Ms : 0, y: wolno.y ? t.y * Ms : 0 } : { x: 0, y: 0 };
    const razem = (a: number | null, b: number) => (a === null && b === 0 ? null : (a ?? 0) + b);
    return { sigma: sigma(q), tau: { x: razem(odSily.x, odSkrecania.x), y: razem(odSily.y, odSkrecania.y) }, odSily, odSkrecania };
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

  return p.obszar.pasma.flatMap((pasmo) => {
    const { y0, y1 } = pasmo;
    // Środek ciężkości dochodzi do podziału, bo tam τ jest zwykle największe.
    const wysokosci = [...Array.from({ length: PODZIAL }, (_, i) => y0 + ((y1 - y0) * i) / PODZIAL), ...(p.y > y0 && p.y < y1 ? [p.y] : []), y1].sort((a, b) => a - b);
    return wysokosci.map((y): PunktWykresu => {
      const o = nadLinia(p.obszar, y, y < y1);
      const ciecie = y < y1 ? o : { ...o, ciecie: naKoncuPasma(pasmo) };
      const b = dlugosc(ciecie);
      return { y, b, S: o.calki.Sy - o.calki.A * p.y, tau: b > 1e-3 ? przeplyw(p, zmiana, o) / b : 0 };
    });
  });
}

const naKoncuPasma = ({ y1, komorki }: PasmoKlockow) => komorki.map((k) => ({ od: k.lewy.x(y1), do: k.prawy.x(y1) }));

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
  const najblizej = Math.min(...pasma.map((q) => odlegloscOd(q, y)));
  // Na granicy półki i środnika leżą dwa pasma. Punkt na spodzie półki należy do niej, a nie do środnika obok.
  const miejsca = pasma.filter((q) => odlegloscOd(q, y) <= najblizej + 1e-9).flatMap((q) => {
    const yy = Math.min(Math.max(y, q.y0), q.y1);
    return q.komorki.map((k) => ({ x: Math.min(Math.max(x, k.lewy.x(yy)), k.prawy.x(yy)), y: yy }));
  });
  return miejsca.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
}
const odlegloscOd = ({ y0, y1 }: { y0: number; y1: number }, y: number): number => Math.max(y0 - y, y - y1, 0);

/** Najbliższy punkt materiału, do przeciągania punktu po przekroju. */
export function wMaterial({ obszar }: Pick<PrzekrojKlockow, 'obszar'>, q: XY): XY {
  const wysokosci = [q.y, ...obszar.pasma.flatMap((p) => [p.y0, p.y1])];
  const kandydaci = wysokosci.map((y) => naWysokosci(obszar, q.x, y));
  return kandydaci.reduce((a, b) => (Math.hypot(b.x - q.x, b.y - q.y) < Math.hypot(a.x - q.x, a.y - q.y) ? b : a));
}

/** Prostokąt albo inny czworokąt bez wycięć i wcięć: ma cztery naroża i cały leży w otoczce. */
function czworokat(p: PrzekrojKlockow): XY[] | null {
  const naroza = p.sprezysty.otoczka.map((q): XY => ({ x: -q.z, y: q.y }));
  if (naroza.length !== 4) return null;
  const pole = Math.abs(paryWKolo(naroza).reduce((s, [a, b]) => s + a.x * b.y - b.x * a.y, 0)) / 2;

  if (Math.abs(pole - p.A) > 1e-4 * p.A) return null;
  // Od lewego górnego naroża zgodnie z zegarem.
  const kat = (q: XY) => (3 * Math.PI - Math.atan2(q.y - p.y, q.x - p.x)) % (2 * Math.PI);
  return naroza.toSorted((a, b) => kat(a) - kat(b));
}

/**
 * Punkty, które bada się przy skręcaniu. W prostokącie osiem: naroża, gdzie σ jest największe, i środki boków, gdzie największe jest τ. W innym
 * kształcie do pięciu zwykłych dochodzi najgorsze miejsce na brzegu i to, w którym samo skręcanie daje najwięcej.
 */
function punktyPrzySkrecaniu(p: PrzekrojKlockow, sily: SilyKlockow, zwykle: readonly XY[]): XY[] {
  const naroza = czworokat(p);

  if (naroza) return paryWKolo(naroza).flatMap(([a, b]) => [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]);
  const skrecanie = skrecanieKlockow(p);
  if (!skrecanie) return [...zwykle];
  const pole = poleKlockow(p, sily);
  const najwiecej = (f: (s: StanKlocka) => number): XY[] => {
    const naj = skrecanie.brzeg.reduce<{ q: XY; v: number } | null>((a, q) => { const s = pole(wMaterial(p, q)); const v = s ? f(s) : 0; return !a || v > a.v * (1 + 1e-9) ? { q, v } : a; }, null);
    return naj ? [wMaterial(p, naj.q)] : [];
  };
  const dodane = [...najwiecej((s) => s.sigma ** 2 + 3 * wypadkoweTau(s) ** 2), ...najwiecej((s) => Math.hypot(s.odSkrecania.x, s.odSkrecania.y))];
  return dodane.reduce((lista, q) => (lista.some((r) => Math.hypot(r.x - q.x, r.y - q.y) < 0.02 * Math.sqrt(p.A)) ? lista : [...lista, q]), [...zwykle]);
}

const szerokoscPasma = ({ komorki }: PasmoKlockow, y: number): number => komorki.reduce((s, k) => s + k.prawy.x(y) - k.lewy.x(y), 0);

/**
 * Pięć punktów, które bada się w zadaniach: oba skrajne włókna, środek ciężkości i miejsca nad nim i pod nim, w których szerokość skacze
 * najmocniej. Gdy nie skacze, zostaje połowa drogi do krawędzi.
 */
export function punktyDoSprawdzenia(p: PrzekrojKlockow, sily: SilyKlockow): XY[] {
  const { pasma } = p.obszar;
  const [dol, gora] = [pasma[0].y0, ostatni(pasma).y1];

  const skoki = kolejnePary(pasma).map(([nizsze, wyzsze]) => {
    const { y0 } = wyzsze;
    const [ponizej, powyzej] = [szerokoscPasma(nizsze, y0), szerokoscPasma(wyzsze, y0)];

    return { y: y0, wezszy: ponizej < powyzej ? nizsze : wyzsze, ile: Math.max(ponizej, powyzej) / Math.max(Math.min(ponizej, powyzej), 1e-3) };
  }).filter((s) => s.ile > 1.2);
  const wSkoku = (nad: boolean): XY => {
    const s = skoki.filter((q) => (nad ? q.y > p.y : q.y < p.y)).reduce<(typeof skoki)[number] | null>((a, b) => (a && a.ile >= b.ile ? a : b), null);
    if (!s) return naWysokosci(p.obszar, p.x, (p.y + (nad ? gora : dol)) / 2);
    const { x } = naWysokosci({ ...p.obszar, pasma: [s.wezszy] }, p.x, s.y);

    return { x, y: s.y };
  };
  const skrajne = skrajneSigma(p, sily);
  const ukosnie = Math.abs(sily.Mbok) > 0 || p.Ixy !== 0;
  const [wGorze, wDole] = skrajne.max.y > skrajne.min.y ? [skrajne.max, skrajne.min] : [skrajne.min, skrajne.max];
  const zgiete = skrajne.max.sigma - skrajne.min.sigma > 1e-9;
  const zwykle = [
    ukosnie && zgiete ? { x: wGorze.x, y: wGorze.y } : naWysokosci(p.obszar, p.x, gora), wSkoku(true), naWysokosci(p.obszar, p.x, p.y), wSkoku(false),
    ukosnie && zgiete ? { x: wDole.x, y: wDole.y } : naWysokosci(p.obszar, p.x, dol),
  ];
  return sily.Ms ? punktyPrzySkrecaniu(p, sily, zwykle) : zwykle;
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

