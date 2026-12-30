/** Słowa o tym, co jest pod kursorem, i podsumowanie sceny dla czytnika ekranu. */
import type { AnalizaPozarowa, GrupaPretow, Model, Obciazenie, PolaStanu, StanPrzekroju, Tablica } from '@strzemie/silnik';
import { wykorzystanie, zJednostka, type Wielkosc } from '../format.ts';
import type { IdMapy } from '../stan/widok.ts';
import type { ReakcjaPodpory } from '../wykresy/reakcje.ts';
import { skalaPrzekroju, type Wytrzymalosci } from './mapy.ts';
import { nazwaKsztaltu, wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { opiszWPozarze } from './opis-pozaru.ts';
import { probka, wPunkcie } from './pola.ts';
import type { Wskazanie } from './wskazanie.ts';

/** Dymek: co to jest, jedna liczba i jedno zdanie. Reszta liczb jest w przekroju, który otwiera kliknięcie. */
export interface Opis {
  tytul: string;
  zdanie: string;
  /** Wartość do zaznaczenia na legendzie bieżącej mapy. */
  znacznik: number | null;
}

export interface Kontekst {
  model: Model;
  pola: PolaStanu;
  dane: Float32Array;
  mapa: IdMapy;
  wytezenie: Tablica | null;
  przekroj: StanPrzekroju | null;
  reakcje: readonly ReakcjaPodpory[];
  wytrzymalosci: Wytrzymalosci;
  /** Pożar, którego temperaturę pokazują kolory. */
  ogien: AnalizaPozarowa | null;
}

export const POLOZENIE: Record<GrupaPretow['polozenie'], string> = { dol: 'Pręt dolny', gora: 'Pręt górny', bok: 'Pręt boczny' };

/** Co dzieje się z prętem przy naprężeniu `sigma` i granicy plastyczności `fy`. */
export function stanPreta(sigma: number, fy: number): string {
  if (!Number.isFinite(sigma)) return 'W tym miejscu nie ma wyniku.';
  const u = Math.abs(sigma) / fy;
  if (u < 0.03) return 'Prawie nie pracuje.';
  if (u >= 0.999) return sigma > 0 ? 'Płynie: wydłuża się, ale nie przejmuje już więcej siły.' : 'Płynie przy ściskaniu, nie przejmie więcej siły.';
  if (sigma < 0) return 'Ściskany, pomaga betonowi.';
  if (u > 0.9) return 'Rozciągany, tuż przed granicą plastyczności.';
  return u > 0.5 ? 'Rozciągany, mocno wykorzystany.' : 'Rozciągany, z dużym zapasem.';
}

export function stanStrzemienia(sigma: number, fyw: number): string {
  if (!Number.isFinite(sigma)) return 'W tym miejscu nie ma wyniku.';
  const u = sigma / fyw;
  if (u < 0.03) return 'Prawie nie pracuje, ścinanie przenosi sam beton.';
  if (u >= 0.999) return 'Płynie: rysy ukośne będą się otwierać.';
  return u > 0.9 ? 'Spina rysy ukośne, tuż przed granicą plastyczności.' : 'Rozciągane, spina beton przy ścinaniu.';
}

interface OpisElementu {
  tytul: string;
  wiersze: { nazwa: string; wartosc: string }[];
}

const wiersz = (nazwa: string, wartosc: number, w: Wielkosc) => ({ nazwa, wartosc: zJednostka(wartosc, w) });

/** Wartość mapy wspólnej dla całego przekroju, w jednostce jej skali. */
export function wartoscMapy({ mapa, model, pola, wytezenie }: Kontekst, x: number): number {
  const w = (t: Tablica) => wPunkcie(model.x, t, x);
  if (mapa === 'wytezenie') return wytezenie ? w(wytezenie) * 100 : Number.NaN;
  if (mapa === 'ugiecie') return Math.abs(w(pola.ugiecie));
  return mapa === 'rysy' ? w(pola.rysa) : Number.NaN;
}

/** Obciążenia i podpory mają etykiety na bryle, więc dymka nie potrzebują. */
export function opisz(w: Exclude<Wskazanie, { rodzaj: 'element' }>, k: Kontekst): Opis {
  const { model, pola, dane, wytrzymalosci: f } = k;
  if (k.ogien) return opiszWPozarze(w, model, k.ogien);
  const wMiejscu = (t: ArrayLike<number>) => wPunkcie(model.x, t, w.x);
  const skala = skalaPrzekroju(k.mapa, model);
  const znacznikPrzekroju = skala ? wartoscMapy(k, w.x) : null;

  switch (w.rodzaj) {
    case 'pret': {
      const g = model.projekt.zbrojenie.prety[w.grupa]!;
      const sigma = wMiejscu(pola.sigmaPretow[w.grupa]!);
      return {
        tytul: `${POLOZENIE[g.polozenie]} ⌀${g.srednica}, ${zJednostka(sigma, 'sigmaStali')}`, zdanie: stanPreta(sigma, f.fy),
        znacznik: k.mapa === 'stalNaprezenia' ? sigma : znacznikPrzekroju,
      };
    }
    case 'strzemie': {
      const s = model.projekt.zbrojenie.strzemiona[w.strefa]!;
      const sigma = wMiejscu(pola.sigmaStrzemion);
      return {
        tytul: `Strzemię ⌀${s.srednica}, ${zJednostka(sigma, 'sigmaStali')}`, zdanie: stanStrzemienia(sigma, f.fyw),
        znacznik: k.mapa === 'stalNaprezenia' ? sigma : znacznikPrzekroju,
      };
    }
    case 'beton': {
      const sigma = w.naCieciu && k.przekroj
        ? zRozkladu(k.przekroj, w.y) : naprezenieBetonu(dane, model.projekt.belka.dlugosc, model.geometria.h, w.x, w.y);
      const zarysowany = wMiejscu(pola.zarysowany) >= 0.5;
      const zdanie = sigma < -0.02 * f.fc
        ? `Beton ściskany, wykorzystane ${wykorzystanie(-sigma / f.fc)} wytrzymałości.`
        : sigma > 0 && !zarysowany
          ? 'Beton rozciągany, ale jeszcze bez rys.'
          : zarysowany ? 'Beton zarysowany, rozciąganie przejmują pręty. Położenie rys jest schematyczne.' : 'Beton prawie bez naprężeń.';
      const naBetonie = w.naCieciu || !skala;
      const v = wartoscMapy(k, w.x);
      return {
        tytul: naBetonie ? `Naprężenie ${zJednostka(sigma, 'sigmaBetonu')}`
          : `${skala.tytul} ${skala.wielkosc === 'procent' ? wykorzystanie(v / 100) : zJednostka(v, skala.wielkosc)}`,
        zdanie, znacznik: k.mapa === 'betonNaprezenia' ? sigma : znacznikPrzekroju,
      };
    }
    default:
      return w satisfies never;
  }
}

function zRozkladu({ beton }: StanPrzekroju, y: number): number {
  const i = Math.min(Math.max(beton.findIndex((p) => p.y >= y), 1), beton.length - 1);
  const [a, b] = [beton[i - 1], beton[i]];
  if (!a || !b) return Number.NaN;
  return a.sigma + ((b.sigma - a.sigma) * (y - a.y)) / Math.max(b.y - a.y, 1e-9);
}

/** To samo co `naprezenieBetonu` w shaderze: dymek ma podawać wartość koloru, na który wskazuje. */
function naprezenieBetonu(dane: Float32Array, L: number, h: number, x: number, y: number): number {
  const [gora, dol, zero] = [0, 1, 2].map((kanal) => probka(dane, L, 1, kanal, x)) as [number, number, number];
  if (zero < 0) return dol + ((gora - dol) * y) / h;
  const y0 = zero * 1000;
  return gora < dol ? gora * Math.max((y - y0) / Math.max(h - y0, 0.1), 0) : dol * Math.max((y0 - y) / Math.max(y0, 0.1), 0);
}

/** Ile podpora musi unieść w najgorszym układzie obciążeń albo ile musi trzymać. Te same słowa co na schemacie. */
const silaPodpory = ({ zakres: { Rmax }, przytrzymaj, odrywaSie }: ReakcjaPodpory): string =>
  // Kotwa za słaba o zaokrąglenie to nadal za słaba kotwa, więc tę siłę zaokrąglamy w górę.
  (odrywaSie ? `odrywa się, przytrzymaj ${zJednostka(Math.ceil(przytrzymaj * 10 - 1e-9) / 10, 'sila')}` : `do ${zJednostka(Rmax, 'sila')}`);

/** Etykieta wskazanej podpory. */
export function napisPodpory(id: string, reakcje: readonly ReakcjaPodpory[]): string {
  const r = reakcje.find((q) => q.podpora.id === id);
  return r && Number.isFinite(r.zakres.Rmax) ? `Podpora ${id}, ${silaPodpory(r)}` : `Podpora ${id}`;
}

const zakres = (o: { x1: number; x2: number }) => `${zJednostka(o.x1, 'polozenie')} do ${zJednostka(o.x2, 'polozenie')}`;
const odDo = (a: number, b: number, w: Wielkosc, koncowka = '') =>
  a === b ? zJednostka(a, w) + koncowka : `${zJednostka(a, w)}${koncowka} do ${zJednostka(b, w)}${koncowka}`;

function opisObciazenia(o: Obciazenie): OpisElementu {
  const opis = (rodzaj: string, wiersze: OpisElementu['wiersze']): OpisElementu => ({ tytul: o.nazwa || rodzaj, wiersze });
  switch (o.rodzaj) {
    case 'sila':
      return opis('Siła', [wiersz('Siła', o.P, 'sila'), wiersz('Miejsce', o.x, 'polozenie')]);
    case 'liniowe':
      return opis('Obciążenie rozłożone', [{ nazwa: 'Obciążenie', wartosc: odDo(o.q1, o.q2, 'liniowe') }, { nazwa: 'Odcinek', wartosc: zakres(o) }]);
    case 'moment':
      return opis('Moment', [wiersz('Moment', o.M, 'moment'), wiersz('Miejsce', o.x, 'polozenie')]);
    case 'skrecajacy':
      return opis('Moment skręcający', [wiersz('Moment', o.T, 'moment'), wiersz('Miejsce', o.x, 'polozenie')]);
    case 'skrecajace_liniowe':
      return opis('Skręcanie rozłożone', [{ nazwa: 'Moment', wartosc: odDo(o.t1, o.t2, 'moment', '/m') }, { nazwa: 'Odcinek', wartosc: zakres(o) }]);
    case 'pojazd':
      return opis('Pojazd', [wiersz('Razem', o.osie.reduce((s, q) => s + q.P, 0), 'sila'), wiersz('Pierwsza oś', o.x, 'polozenie')]);
    case 'temperatura':
      return opis('Temperatura', [{ nazwa: 'Różnica góra minus dół', wartosc: `${o.roznica} °C` }]);
    default:
      return o satisfies never;
  }
}

/** Gdzie obciążenie stoi. Dopisujemy to do etykiety w trakcie przesuwania. */
export const miejsceObciazenia = (o: Obciazenie): string => ('x1' in o ? zakres(o) : o.rodzaj === 'temperatura' ? '' : `x ${zJednostka(o.x, 'polozenie')}`);

const skrajna = (t: Tablica, x: Tablica) => {
  let i = 0;
  t.forEach((v, k) => { if (Math.abs(v) > Math.abs(t[i]!) || Number.isNaN(t[i]!)) i = k; });
  return { wartosc: t[i]!, x: x[i]! };
};

/** Cała scena w kilku zdaniach. */
export function podsumowanie({ model, pola, wytezenie, reakcje }: Kontekst): string {
  const { projekt, x } = model;
  const { przekroj, zbrojenie, belka } = projekt;
  const w = skrajna(pola.ugiecie, x);
  const zdania = [
    `Belka ${zJednostka(belka.dlugosc, 'polozenie')}, przekrój ${przekroj.ksztalt === 'prostokat'
      ? `prostokątny ${przekroj.b} na ${przekroj.h} mm`
      : przekroj.ksztalt === 'teowy'
        ? `teowy o wysokości ${przekroj.h} mm, półka ${przekroj.bf} na ${przekroj.hf} mm ${przekroj.polka === 'gora' ? 'u góry' : 'u dołu'}, środnik ${przekroj.bw} mm`
        : `${nazwaKsztaltu(przekroj)} ${wymiaryZewnetrzne(przekroj)}`}.`,
    `Pręty: ${zbrojenie.prety.map((g) => `${g.liczba} średnicy ${g.srednica} ${{ dol: 'dołem', gora: 'górą', bok: 'po bokach' }[g.polozenie]}`).join(', ') || 'brak'}.`,
    `Strzemiona: ${zbrojenie.strzemiona.map((s) => `średnicy ${s.srednica} co ${s.rozstaw} mm od ${zakres({ x1: s.odX, x2: s.doX })}`).join(', ') || 'brak'}.`,
    `Podpory: ${belka.podpory.map((p) => {
      const r = reakcje.find((q) => q.podpora.id === p.id);
      return `${p.id} w ${zJednostka(p.x, 'polozenie')}${r ? `, ${r.odrywaSie ? '' : 'reakcja '}${silaPodpory(r)}` : ''}`;
    }).join('; ')}.`,
    `Obciążenia: ${projekt.obciazenia.map((o) => {
      const { tytul, wiersze } = opisObciazenia(o);
      return `${tytul}, ${wiersze.map((q) => `${q.nazwa.toLowerCase()} ${q.wartosc}`).join(', ')}`;
    }).join('; ') || 'brak'}.`,
    `Największe ugięcie ${zJednostka(w.wartosc, 'ugiecie')} w ${zJednostka(w.x, 'polozenie')}.`,
  ];
  if (wytezenie) {
    const u = skrajna(wytezenie, x);
    zdania.push(`Największe wytężenie ${wykorzystanie(u.wartosc)} w ${zJednostka(u.x, 'polozenie')}.`);
  }
  if (pola.zarysowany.includes(1)) zdania.push(`Beton jest zarysowany, najszersza rysa ma ${zJednostka(skrajna(pola.rysa, x).wartosc, 'rysa')}.`);
  return zdania.join(' ');
}
