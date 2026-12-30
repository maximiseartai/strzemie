/** Wartości, które panel przekroju czyta z analizy w jednym miejscu belki. */
import {
  rozmiescPrety, stalGatunku, betonKlasy,
  type Analiza, type Geometria, type GrupaPretow, type IdStanu, type NaprezeniaStyczne, type Projekt, type StanPreta, type StanPrzekroju, type StrefaStrzemion, type Tablica,
} from '@strzemie/silnik';

/**
 * Czyta tablice stacyjne w miejscu x, liniowo między stacjami.
 * Na skoku siły są dwie stacje. Bierzemy tę, po której stronie wytężenie jest większe.
 */
export function czytnik(xs: Tablica, x: number, wytezenie: Tablica): (t: Tablica) => number {
  let i = 0;
  let koniec = xs.length - 1;
  while (i < koniec) {
    const srodek = (i + koniec) >> 1;
    if (xs[srodek]! < x) i = srodek + 1;
    else koniec = srodek;
  }
  const a = xs[i]!;
  if (a <= x || i === 0) {
    const druga = xs[i + 1] === a && wytezenie[i + 1]! > wytezenie[i]! ? i + 1 : i;
    return (t) => t[druga]!;
  }
  const b = xs[i - 1]!;
  const u = (x - b) / (a - b);
  return (t) => t[i - 1]! + (t[i]! - t[i - 1]!) * u;
}

/** Poniżej zaokrąglenia do 0,1 kNm moment na ekranie jest zerem, więc przekrój opisujemy jako niezginany. */
export const maMoment = (p: StanPrzekroju): boolean => Math.abs(p.M) >= 0.05;

export interface SilaZNosnoscia {
  /** Wartość w oglądanym stanie. */
  teraz: number;
  Ed: number;
  Rd: number;
  wytezenie: number;
}

/** Siły w miejscu x obok nośności. Z obwiedni wybieramy tę stronę, która jest bliżej wyczerpania. */
export function silyWMiejscu(a: Analiza, stan: IdStanu, x: number): Record<'M' | 'V' | 'T', SilaZNosnoscia> {
  const { sgn, nosnosci: R, wytezenia: w } = a;
  const { sily } = a.stany[stan];
  const m = czytnik(a.x, x, w.zginanie);
  const v = czytnik(a.x, x, w.scinanie);
  const t = czytnik(a.x, x, w.skrecanie);
  const wieksza = (p: number, q: number) => (Math.abs(p) >= Math.abs(q) ? p : q);
  const dol = m(sgn.Mmax) / m(R.MRdDol);
  const gora = -m(sgn.Mmin) / m(R.MRdGora);
  const naGorze = gora > dol;
  return {
    M: {
      teraz: m(sily.M), Ed: m(naGorze ? sgn.Mmin : sgn.Mmax), Rd: m(naGorze ? R.MRdGora : R.MRdDol), wytezenie: m(w.zginanie),
    },
    V: { teraz: v(sily.V), Ed: wieksza(v(sgn.Vmax), v(sgn.Vmin)), Rd: v(R.VRd), wytezenie: v(w.scinanie) },
    T: { teraz: t(sily.T), Ed: wieksza(t(sgn.Tmax), t(sgn.Tmin)), Rd: t(R.TRd), wytezenie: t(w.skrecanie) },
  };
}

/** Pręty jednej grupy na jednej wysokości. Mają to samo naprężenie, więc są jednym wierszem tabeli. */
export interface Wiersz {
  klucz: string;
  idGrupy: string;
  nazwa: string;
  srednica: number;
  prety: { y: number; z: number }[];
  y: number;
  sigma: number;
  /** Suma sił w prętach wiersza, kN. */
  sila: number;
  stan: StanPreta['stan'] | null;
}

const NAZWY: Record<GrupaPretow['polozenie'], string> = { dol: 'Dół', gora: 'Góra', bok: 'Bok' };

type Pret = Omit<StanPreta, 'stan' | 'epsilon'> & { stan: StanPreta['stan'] | null };

/** Bez wyniku obliczeń zwraca same położenia prętów, z naprężeniem NaN. */
export function wierszePretow(projekt: Projekt, przekroj: StanPrzekroju | null, x: number): Wiersz[] {
  const { prety: grupy } = projekt.zbrojenie;
  const prety: Pret[] = przekroj?.prety ?? rozmiescPrety(projekt).flat().map((p) => ({
    ...p, idGrupy: grupy[p.indeksGrupy]!.id, sigma: Number.NaN, sila: Number.NaN, stan: null,
  }));
  return grupy
    .filter((g) => g.odX <= x && x <= g.doX)
    .flatMap((g) => {
      const wgWysokosci = Map.groupBy(prety.filter((p) => p.idGrupy === g.id), (p) => Math.round(p.y));
      return [...wgWysokosci].sort(([a], [b]) => a - b).map(([y, rzad], i): Wiersz => ({
        klucz: `${g.id}:${y}`,
        idGrupy: g.id,
        nazwa: g.polozenie === 'bok' ? `Bok ${i + 1}` : g.warstwa > 1 ? `${NAZWY[g.polozenie]} ${g.warstwa}` : NAZWY[g.polozenie],
        srednica: g.srednica,
        prety: rzad.map((p) => ({ y: p.y, z: p.z })),
        y: rzad[0]!.y,
        sigma: rzad[0]!.sigma,
        sila: rzad.reduce((s, p) => s + p.sila, 0),
        stan: rzad[0]!.stan,
      }));
    });
}

/** Odległość środka ciężkości prętów rozciąganych od krawędzi ściskanej, mm. null = brak prętów po tej stronie. */
export function wysokoscUzyteczna(projekt: Projekt, wiersze: readonly Wiersz[], rozciaganaGora: boolean): number | null {
  const strona = rozciaganaGora ? 'gora' : 'dol';
  const idy = new Set(projekt.zbrojenie.prety.filter((g) => g.polozenie === strona).map((g) => g.id));
  let pole = 0;
  let moment = 0;
  for (const w of wiersze) {
    if (!idy.has(w.idGrupy)) continue;
    const a = w.prety.length * w.srednica ** 2;
    pole += a;
    moment += a * w.y;
  }
  if (pole === 0) return null;
  return rozciaganaGora ? moment / pole : projekt.przekroj.h - moment / pole;
}

/** Wypadkowa prętów rozciąganych i jej położenie. */
export function silaRozciagania(wiersze: readonly Wiersz[]): { sila: number; y: number } | null {
  const rozciagane = wiersze.filter((w) => w.sila > 0);
  const sila = rozciagane.reduce((s, w) => s + w.sila, 0);
  return sila > 0 ? { sila, y: rozciagane.reduce((s, w) => s + w.sila * w.y, 0) / sila } : null;
}

export const strefaStrzemion = (projekt: Projekt, x: number): StrefaStrzemion | null =>
  projekt.zbrojenie.strzemiona.find((s) => s.odX <= x && x <= s.doX) ?? null;

export interface Wytrzymalosci {
  beton: number;
  stal: number;
  strzemiona: number;
}

/** W stanie granicznym nośności odnosimy się do wartości obliczeniowych, w pozostałych do charakterystycznych. */
export function wytrzymalosci(projekt: Projekt, stan: IdStanu): Wytrzymalosci {
  const { materialy: m, parametry: p } = projekt;
  const obliczeniowe = stan === 'sgn';
  const gammaS = obliczeniowe ? p.gammaS : 1;
  return {
    beton: betonKlasy(m.beton).fck * (obliczeniowe ? p.alfaCC / p.gammaC : 1),
    stal: stalGatunku(m.stalPodluzna).fyk / gammaS,
    strzemiona: stalGatunku(m.stalStrzemion).fyk / gammaS,
  };
}

/** Od takiej części nośności ścinanie samo jest ważną wiadomością. */
const DUZO = 0.5;
/** A od takiej, gdy wyprzedza zginanie. Mniejsze wartości przy podporze nic nie znaczą, choć zginania tam nie ma. */
const NIEMALO = 0.15;

/**
 * Czy naprężenia styczne i skręcanie mówią w tym miejscu coś ważnego. Jeżeli nie, czekają pod „Szczegóły”.
 * Skręcanie jest rzadkie i zaskakuje, więc wystarczy, że jest niemałe.
 */
export function coIstotne(a: Analiza, x: number): { scinanie: boolean; skrecanie: boolean } {
  const { wytezenia: w } = a;
  const u = czytnik(a.x, x, w.miarodajne);
  const scinanie = Math.max(u(w.scinanie), u(w.scinanieISkrecanie));
  return { scinanie: scinanie >= DUZO || (scinanie >= NIEMALO && scinanie >= u(w.zginanie)), skrecanie: u(w.skrecanie) >= NIEMALO };
}

type Rozklad = NaprezeniaStyczne['rozklad'];

/**
 * Silnik podaje τ w kilku miejscach na wysokości, a między nimi to parabola. Dokładamy punkty na paraboli przez trzy sąsiednie,
 * żeby łuk na rysunku nie był łamaną. Dwa punkty na jednej wysokości to załamanie albo skok, więc każdy kawałek liczymy osobno.
 */
export function gladkiRozklad(rozklad: Rozklad): Rozklad {
  const kawalki: Rozklad[] = [];
  for (const p of rozklad) {
    const ostatni = kawalki.at(-1);
    if (ostatni && p.y - ostatni.at(-1)!.y > 1e-6) ostatni.push(p);
    else kawalki.push([p]);
  }
  return kawalki.flatMap((k) => (k.length < 3 ? k : k.flatMap((p, i) => {
    const nastepny = k[i + 1];
    if (!nastepny) return [p];
    const [a, b, c] = k.slice(Math.min(i, k.length - 3), Math.min(i, k.length - 3) + 3) as [typeof p, typeof p, typeof p];
    const naParaboli = (y: number) =>
      (a.tau * (y - b.y) * (y - c.y)) / ((a.y - b.y) * (a.y - c.y)) + (b.tau * (y - a.y) * (y - c.y)) / ((b.y - a.y) * (b.y - c.y)) + (c.tau * (y - a.y) * (y - b.y)) / ((c.y - a.y) * (c.y - b.y));
    return [p, ...[0.25, 0.5, 0.75].map((t) => {
      const y = p.y + (nastepny.y - p.y) * t;
      return { y, tau: Math.max(naParaboli(y), 0) };
    })];
  })));
}

export interface SkokTau {
  /** Styk półki i środnika, mm od spodu. */
  y: number;
  strona: 'dol' | 'gora';
  wPolce: number;
  wSrodniku: number;
}

/** Największy skok τ na styku półki i środnika. Siła jest po obu stronach ta sama, więc naprężenie skacze tyle razy, ile razy zwęża się beton. */
export function skokTau({ rozklad }: NaprezeniaStyczne, polki: Geometria['polki']): SkokTau | null {
  let najwiekszy: SkokTau | null = null;
  for (const { strona, y0, y1 } of polki) {
    const y = strona === 'gora' ? y0 : y1;
    const naStyku = rozklad.filter((p) => Math.abs(p.y - y) < 1e-6).map((p) => p.tau);
    if (naStyku.length < 2) continue;
    const [ponizej, powyzej] = [naStyku[0]!, naStyku.at(-1)!];
    const [wPolce, wSrodniku] = strona === 'gora' ? [powyzej, ponizej] : [ponizej, powyzej];
    if (wSrodniku > 1.05 * wPolce && wSrodniku >= 0.05 && wSrodniku - wPolce > (najwiekszy ? najwiekszy.wSrodniku - najwiekszy.wPolce : 0)) {
      najwiekszy = { y, strona, wPolce, wSrodniku };
    }
  }
  return najwiekszy;
}

/** Jaka część największej siły poprzecznej działa w tym miejscu. Dzięki niej wykres τ rośnie i maleje przy ruchu wzdłuż belki. */
export function udzialV(a: Analiza, stan: IdStanu, x: number): number {
  const { V } = a.stany[stan].sily;
  const najwieksza = V.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return najwieksza > 0 ? Math.min(Math.abs(czytnik(a.x, x, a.wytezenia.scinanie)(V)) / najwieksza, 1) : 0;
}
