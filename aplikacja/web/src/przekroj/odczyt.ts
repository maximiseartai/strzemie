/** Wartości, które panel przekroju czyta z analizy w jednym miejscu belki. */
import {
  rozmiescPrety, strefaWStacji,
  type Analiza, type Geometria, type GrupaPretow, type IdStanu, type NaprezeniaStyczne, type Model, type Projekt, type StanPreta, type StanPrzekroju, type StrefaSciskana, type StrefaStrzemion, type Tablica,
} from '@strzemie/silnik';
import { maBok, maSilePodluzna } from '@strzemie/edycja/kierunki';
import { element, wTrojke, wymagane } from '@strzemie/silnik/krotki';

/**
 * Czyta tablice stacyjne w miejscu x, liniowo między stacjami.
 * Na skoku siły są dwie stacje. Bierzemy tę, po której stronie wytężenie jest większe.
 */
export function czytnik(xs: Tablica, x: number, wytezenie: Tablica): (t: Tablica) => number {
  let i = 0;
  let koniec = xs.length - 1;
  while (i < koniec) {
    const srodek = (i + koniec) >> 1;
    if (element(xs, srodek) < x) i = srodek + 1;
    else koniec = srodek;
  }
  const a = element(xs, i);
  if (a <= x || i === 0) {
    const druga = xs[i + 1] === a && element(wytezenie, i + 1) > element(wytezenie, i) ? i + 1 : i;
    return (t) => wymagane(t[druga], 'wartość');
  }
  const b = element(xs, i - 1);
  const u = (x - b) / (a - b);
  return (t) => wymagane(t[i - 1], 'wartość') + (wymagane(t[i], 'wartość') - wymagane(t[i - 1], 'wartość')) * u;
}

/** Poniżej zaokrąglenia do 0,1 kNm moment na ekranie jest zerem, więc przekrój opisujemy jako niezginany. */
export const maMoment = (p: StanPrzekroju): boolean => Math.max(Math.abs(p.M), Math.abs(p.Mbok ?? 0), Math.abs(p.N ?? 0)) >= 0.05;

/** Czy naprężenia zmieniają się też w poprzek belki. Od 0,5° widać to na rysunku i w liczbach. */
export const zginanyUkosnie = (p: StanPrzekroju | null): boolean => p !== null && maMoment(p)
  && (p.os ? Math.abs(p.os.kat) >= 0.5 : Math.abs(p.Mbok ?? 0) >= 0.05);

/** Stacja najbliższa miejscu. Na skoku siły ta, po której stronie wytężenie jest większe. */
export function najblizszaStacja(xs: Tablica, x: number, wytezenie: Tablica): number {
  let naj = 0;
  for (let i = 1; i < xs.length; i++) {
    const [d, dNaj] = [Math.abs(element(xs, i) - x), Math.abs(element(xs, naj) - x)];
    if (d < dNaj || (xs[i] === xs[naj] && element(wytezenie, i) > element(wytezenie, naj))) naj = i;
  }
  return naj;
}

export type KluczSily = 'M' | 'V' | 'T' | 'Mbok' | 'Vbok' | 'N';

export interface SilaZNosnoscia {
  /** Wartość w oglądanym stanie. */
  teraz: number;
  Ed: number;
  Rd: number;
  wytezenie: number;
}

/**
 * Siły w miejscu x obok nośności. Z obwiedni wybieramy tę stronę, która jest bliżej wyczerpania. Kierunek w bok i siła podłużna są tylko
 * wtedy, gdy belka je ma. O wytężeniu mówią razem z pionem, więc własnego nie podają.
 */
export function silyWMiejscu(a: Analiza, stan: IdStanu, x: number): Record<'M' | 'V' | 'T', SilaZNosnoscia> & Partial<Record<KluczSily, SilaZNosnoscia>> {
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
    ...(maBok(a) && sgn.bok && sily.bok ? {
      Mbok: { teraz: m(sily.bok.M), Ed: wieksza(m(sgn.bok.Mmax), m(sgn.bok.Mmin)), Rd: a.nosnosciBok ? m(a.nosnosciBok.MRd) : Number.NaN, wytezenie: Number.NaN },
      Vbok: { teraz: v(sily.bok.V), Ed: wieksza(v(sgn.bok.Vmax), v(sgn.bok.Vmin)), Rd: Number.NaN, wytezenie: Number.NaN },
    } : {}),
    ...(maSilePodluzna(a) && sgn.N && sily.N ? { N: { teraz: m(sily.N), Ed: wieksza(m(sgn.N.max), m(sgn.N.min)), Rd: Number.NaN, wytezenie: Number.NaN } } : {}),
  };
}

/** Pręty jednej grupy na jednej wysokości. Zwykle mają to samo naprężenie, więc są jednym wierszem tabeli. */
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

/** Naprężenia, które różnią się mniej, są na ekranie tą samą liczbą, MPa. */
const TA_SAMA_SIGMA = 0.5;

/** Gdy belka zgina się też w bok, każdy pręt rzędu pracuje inaczej i ma własny wiersz, od lewej na rysunku. */
function rozdziel(rzad: Pret[]): Pret[][] {
  const sigmy = rzad.map((p) => p.sigma);
  if (!(Math.max(...sigmy) - Math.min(...sigmy) > TA_SAMA_SIGMA)) return [rzad];
  return [...rzad].sort((a, b) => b.z - a.z).map((p) => [p]);
}

/** Bez wyniku obliczeń zwraca same położenia prętów, z naprężeniem NaN. */
export function wierszePretow(projekt: Projekt, przekroj: StanPrzekroju | null, x: number): Wiersz[] {
  const { prety: grupy } = projekt.zbrojenie;
  const prety: Pret[] = przekroj?.prety ?? rozmiescPrety(projekt).flat().map((p) => ({
    ...p, idGrupy: wymagane(grupy[p.indeksGrupy], 'grupa').id, sigma: Number.NaN, sila: Number.NaN, stan: null,
  }));
  return grupy
    .filter((g) => g.odX <= x && x <= g.doX)
    .flatMap((g) => {
      const wgWysokosci = Map.groupBy(prety.filter((p) => p.idGrupy === g.id), (p) => Math.round(p.y));
      return [...wgWysokosci].sort(([a], [b]) => a - b).flatMap(([y, caly], i) => rozdziel(caly).map((rzad, j, czesci): Wiersz => ({
        klucz: czesci.length > 1 ? `${g.id}:${y}:${j}` : `${g.id}:${y}`,
        idGrupy: g.id,
        nazwa: `${g.polozenie === 'bok' ? `Bok ${i + 1}` : g.warstwa > 1 ? `${NAZWY[g.polozenie]} ${g.warstwa}` : NAZWY[g.polozenie]}${czesci.length > 1 ? `, ${j + 1}. od lewej` : ''}`,
        srednica: g.srednica,
        prety: rzad.map((p) => ({ y: p.y, z: p.z })),
        y: wymagane(rzad[0], 'rząd').y,
        sigma: wymagane(rzad[0], 'rząd').sigma,
        sila: rzad.reduce((s, p) => s + p.sila, 0),
        stan: wymagane(rzad[0], 'rząd').stan,
      })));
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
    if (ostatni && p.y - wymagane(ostatni.at(-1), 'ostatnia pozycja').y > 1e-6) ostatni.push(p);
    else kawalki.push([p]);
  }
  return kawalki.flatMap((k) => (k.length < 3 ? k : k.flatMap((p, i) => {
    const nastepny = k[i + 1];
    if (!nastepny) return [p];
    const od = Math.min(i, k.length - 3);
    const [a, b, c] = wTrojke([0, 1, 2], (o) => wymagane(k[od + o], 'punkt rozkładu'));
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
    const [ponizej, powyzej] = [wymagane(naStyku[0], 'siła na styku'), wymagane(naStyku.at(-1), 'siła na styku')];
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

/**
 * Względna wysokość strefy ściskanej i ramię sił w tym miejscu, przy wyczerpaniu nośności. Wzory są na zginanie w pionie, więc belka,
 * która zgina się też w bok albo ma siłę podłużną, ich nie ma.
 */
export function strefaWMiejscu(model: Model, a: Analiza, przekroj: StanPrzekroju | null, x: number): StrefaSciskana | null {
  if (model.przestrzen || !przekroj || !maMoment(przekroj)) return null;
  return strefaWStacji(model, najblizszaStacja(a.x, x, a.wytezenia.zginanie), przekroj.M < 0 ? 'gora' : 'dol');
}
