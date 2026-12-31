/** Słowa o tym, co jest pod kursorem, i podsumowanie sceny dla czytnika ekranu. */
import { rodzajPodpory, rodzajPrzegubu, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, trzyma } from '@strzemie/silnik';
import type { Analiza, AnalizaPozarowa, GrupaPretow, Model, Obciazenie, PolaStanu, StanPrzekroju, Tablica } from '@strzemie/silnik';
import { wykorzystanie, zJednostka, type Wielkosc } from '../format.ts';
import type { IdMapy } from '../stan/widok.ts';
import type { ReakcjaPodpory } from '../wykresy/reakcje.ts';
import { skalaPrzekroju } from './mapy.ts';
import type { Wytrzymalosci } from '../stan/wytrzymalosci.ts';
import { nazwaKsztaltu, wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { opiszWPozarze } from './opis-pozaru.ts';
import { opisKierunku, ugiecieWypadkowe } from '@strzemie/edycja/kierunki';
import { probka, W_PLASZCZYZNA, W_SKRAJNE, wMiejscu, type WStacjach } from './pola.ts';
import type { Wskazanie } from './wskazanie.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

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
  wytezenie: Pick<Analiza, 'x' | 'wytezenia'> | null;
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
export function wartoscMapy({ mapa, pola, wytezenie }: Kontekst, x: number): number {
  if (mapa === 'wytezenie') return wytezenie ? wMiejscu(wytezenie, (q) => q.wytezenia.miarodajne, x) * 100 : Number.NaN;
  if (mapa === 'ugiecie') return Math.abs(wMiejscu(pola, ugiecieWypadkowe, x));
  return mapa === 'rysy' ? wMiejscu(pola, (q) => q.rysa, x) : Number.NaN;
}

/**
 * Naprężenie w jednym pręcie, MPa. Przy zginaniu w dwóch płaszczyznach pręty jednej grupy pracują różnie, więc liczy się miejsce pręta,
 * a silnik w polach podaje tylko najbardziej wytężony. Po uplastycznieniu pręt nie bierze już więcej.
 */
export function naprezeniePreta(model: Model, pola: PolaStanu, { grupa, nr, x, fy }: { grupa: number; nr: number; x: number; fy: number }): number {
  const p = pola.plaszczyzna;
  const pret = model.prety[grupa]?.find((q) => q.nr === nr);
  if (!p || !pret) return wMiejscu(pola, (q) => wymagane(q.sigmaPretow[grupa], 'naprężenie prętów'), x);
  const w = (ktore: 'eps0' | 'ky' | 'kz') => wMiejscu(pola, () => p[ktore], x);
  const sigma = (model.stal.Es * (w('eps0') + w('ky') * pret.y + w('kz') * pret.z)) / 1000;
  return Math.min(Math.max(sigma, -fy), fy);
}

/** Obciążenia i podpory mają etykiety na bryle, więc dymka nie potrzebują. */
export function opisz(w: Exclude<Wskazanie, { rodzaj: 'element' }>, k: Kontekst): Opis {
  const { model, pola, dane, wytrzymalosci: f } = k;
  if (k.ogien) return opiszWPozarze(w, model, k.ogien);
  const skala = skalaPrzekroju(k.mapa, model);
  const znacznikPrzekroju = skala ? wartoscMapy(k, w.x) : null;

  switch (w.rodzaj) {
    case 'pret': {
      const g = wymagane(model.projekt.zbrojenie.prety[w.grupa], 'pręt');
      const sigma = naprezeniePreta(model, pola, { grupa: w.grupa, nr: w.nr, x: w.x, fy: f.fy });
      return {
        tytul: `${POLOZENIE[g.polozenie]} ⌀${g.srednica}, ${zJednostka(sigma, 'sigmaStali')}`, zdanie: stanPreta(sigma, f.fy),
        znacznik: k.mapa === 'stalNaprezenia' ? sigma : znacznikPrzekroju,
      };
    }
    case 'strzemie': {
      const s = wymagane(model.projekt.zbrojenie.strzemiona[w.strefa], 'strefa strzemion');
      const sigma = wMiejscu(pola, (q) => q.sigmaStrzemion, w.x);
      return {
        tytul: `Strzemię ⌀${s.srednica}, ${zJednostka(sigma, 'sigmaStali')}`, zdanie: stanStrzemienia(sigma, f.fyw),
        znacznik: k.mapa === 'stalNaprezenia' ? sigma : znacznikPrzekroju,
      };
    }
    case 'beton': {
      const sigma = w.naCieciu && k.przekroj
        ? zRozkladu(k.przekroj, w.y, w.z) : naprezenieBetonu(dane, { L: model.projekt.belka.dlugosc, h: model.geometria.h, x: w.x, y: w.y, z: w.z });
      const zarysowany = wMiejscu(pola, (q) => q.zarysowany, w.x) >= 0.5;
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

function zRozkladu({ beton, naroza }: StanPrzekroju, y: number, z: number): number {
  if (naroza && naroza.length > 2) return zNarozy(naroza, y, z);
  const i = Math.min(Math.max(beton.findIndex((p) => p.y >= y), 1), beton.length - 1);
  const [a, b] = [beton[i - 1], beton[i]];
  if (!a || !b) return Number.NaN;
  return a.sigma + ((b.sigma - a.sigma) * (y - a.y)) / Math.max(b.y - a.y, 1e-9);
}

/** Oś obojętna jest pochylona: odkształcenie zmienia się liniowo we wszystkich kierunkach, a naprężenie razem z nim, osobno po każdej stronie osi. */
function zNarozy(naroza: NonNullable<StanPrzekroju['naroza']>, y: number, z: number): number {
  const a = wymagane(naroza[0], 'naroże');
  const b = wymagane(naroza.find((p) => Math.abs(p.y - a.y) > 1), 'naroże');
  const c = naroza.find((p) => Math.abs((b.y - a.y) * (p.z - a.z) - (b.z - a.z) * (p.y - a.y)) > 1);

  if (!c) return Number.NaN;
  const det = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
  const s = ((y - a.y) * (c.z - a.z) - (z - a.z) * (c.y - a.y)) / det;
  const t = ((z - a.z) * (b.y - a.y) - (y - a.y) * (b.z - a.z)) / det;
  const e = a.epsilon + s * (b.epsilon - a.epsilon) + t * (c.epsilon - a.epsilon);
  const skrajne = naroza.reduce((m, p) => ((e > 0 ? p.epsilon > m.epsilon : p.epsilon < m.epsilon) ? p : m));
  return skrajne.epsilon === 0 ? 0 : (skrajne.sigma * e) / skrajne.epsilon;
}

/** To samo co `naprezenieBetonu` w shaderze: dymek ma podawać wartość koloru, na który wskazuje. */
export function naprezenieBetonu(dane: Float32Array, { L, h, x, y, z }: { L: number; h: number; x: number; y: number; z: number }): number {
  const kanaly = (nr: number): [number, number, number, number] => [probka(dane, L, nr, 0, x), probka(dane, L, nr, 1, x), probka(dane, L, nr, 2, x), probka(dane, L, nr, 3, x)];
  const p = kanaly(W_PLASZCZYZNA);

  if (p[3] > 0.5) {
    const e = p[0] + (p[1] * y) / 1000 + (p[2] * z) / 1000;
    const [max, min, przyMax, przyMin] = kanaly(W_SKRAJNE);

    return e > 0 ? (przyMax * e) / Math.max(max, 1e-6) : (przyMin * e) / Math.min(min, -1e-6);
  }
  const [gora, dol, zero] = kanaly(1);

  if (zero < 0) return dol + ((gora - dol) * y) / h;
  const y0 = zero * 1000;
  return gora < dol ? gora * Math.max((y - y0) / Math.max(h - y0, 0.1), 0) : dol * Math.max((y0 - y) / Math.max(y0, 0.1), 0);
}

/** Ile podpora musi unieść w najgorszym układzie obciążeń albo ile musi trzymać. Te same słowa co na schemacie. */
const silaPodpory = ({ podpora, zakres: { Rmax, Mmin, Mmax }, przytrzymaj, odrywaSie }: ReakcjaPodpory): string =>
  // Łyżwa w pionie puszcza, więc ma sam moment. Kotwa za słaba o zaokrąglenie to nadal za słaba kotwa, więc tę siłę zaokrąglamy w górę.
  (!trzyma(podpora.wiezy.pion) ? `moment do ${zJednostka(Math.max(Math.abs(Mmin), Math.abs(Mmax)), 'moment')}` : odrywaSie ? `odrywa się, przytrzymaj ${zJednostka(Math.ceil(przytrzymaj * 10 - 1e-9) / 10, 'sila')}` : `do ${zJednostka(Rmax, 'sila')}`);

const nazwaPolaczenia = (g: NonNullable<Model['projekt']['belka']['przeguby']>[number]): string => {
  const rodzaj = rodzajPrzegubu(g);
  return rodzaj ? RODZAJE_PRZEGUBOW[rodzaj].nazwa.toLowerCase() : 'przecięcie';
};

/** Etykieta wskazanego przegubu. */
export const napisPrzegubu = (g: NonNullable<Model['projekt']['belka']['przeguby']>[number]): string => {
  const nazwa = nazwaPolaczenia(g);
  return nazwa.startsWith('przegub') ? `${wymagane(nazwa[0], 'nazwa').toUpperCase()}${nazwa.slice(1)} ${g.id}` : `Przegub ${g.id}, ${nazwa}`;
};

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
  const slowo = opisKierunku(o);
  const kierunek = slowo ? [{ nazwa: 'Kierunek', wartosc: slowo }] : [];
  switch (o.rodzaj) {
    case 'sila':
      return opis('Siła', [wiersz('Siła', o.P, 'sila'), ...kierunek, wiersz('Miejsce', o.x, 'polozenie')]);
    case 'liniowe':
      return opis('Obciążenie rozłożone', [{ nazwa: 'Obciążenie', wartosc: odDo(o.q1, o.q2, 'liniowe') }, ...kierunek, { nazwa: 'Odcinek', wartosc: zakres(o) }]);
    case 'moment':
      return opis('Moment', [wiersz('Moment', o.M, 'moment'), ...kierunek, wiersz('Miejsce', o.x, 'polozenie')]);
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

const skrajna = <P extends WStacjach>(zapis: P, ktore: (zapis: P) => Tablica) => {
  const t = ktore(zapis);
  let i = 0;
  t.forEach((v, k) => { if (Math.abs(v) > Math.abs(element(t, i)) || Number.isNaN(element(t, i))) i = k; });
  return { wartosc: element(t, i), x: element(zapis.x, i) };
};

/** Cała scena w kilku zdaniach. */
export function podsumowanie({ model, pola, wytezenie, reakcje }: Kontekst): string {
  const { projekt } = model;
  const { przekroj, zbrojenie, belka } = projekt;
  const w = skrajna(pola, (q) => q.ugiecie);
  const { bok } = pola;
  const wBok = bok ? skrajna(pola, () => bok.ugiecie) : null;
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
      const rodzaj = rodzajPodpory(p);
      return `${p.id}${rodzaj ? `, ${RODZAJE_PODPOR[rodzaj].nazwa.toLowerCase()},` : ''} w ${zJednostka(p.x, 'polozenie')}${r ? `, ${r.odrywaSie ? '' : 'reakcja '}${silaPodpory(r)}` : ''}`;
    }).join('; ')}.`,
    ...(belka.przeguby?.length ? [`Przeguby: ${belka.przeguby.map((g) => `${nazwaPolaczenia(g)} w ${zJednostka(g.x, 'polozenie')}`).join('; ')}.`] : []),
    `Obciążenia: ${projekt.obciazenia.map((o) => {
      const { tytul, wiersze } = opisObciazenia(o);
      return `${tytul}, ${wiersze.map((q) => `${q.nazwa.toLowerCase()} ${q.wartosc}`).join(', ')}`;
    }).join('; ') || 'brak'}.`,
    `Największe ugięcie ${zJednostka(w.wartosc, 'ugiecie')} w ${zJednostka(w.x, 'polozenie')}.`,
    ...(wBok && Math.abs(wBok.wartosc) >= 0.05 ? [`Największe ugięcie w bok ${zJednostka(wBok.wartosc, 'ugiecie')} w ${zJednostka(wBok.x, 'polozenie')}.`] : []),
  ];
  if (wytezenie) {
    const u = skrajna(wytezenie, (q) => q.wytezenia.miarodajne);
    zdania.push(`Największe wytężenie ${wykorzystanie(u.wartosc)} w ${zJednostka(u.x, 'polozenie')}.`);
  }
  if (pola.zarysowany.includes(1)) zdania.push(`Beton jest zarysowany, najszersza rysa ma ${zJednostka(skrajna(pola, (q) => q.rysa).wartosc, 'rysa')}.`);
  return zdania.join(' ');
}
