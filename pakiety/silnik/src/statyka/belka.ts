/**
 * Statyka belki: siły wewnętrzne, ugięcia i reakcje od każdego obciążenia osobno, w fazie I.
 *
 * Siły w stacjach podwojonych: pierwszy element to wartość z lewej, drugi z prawej. Na końcach belki wartości są
 * wewnętrzne, więc V przy podporze skrajnej to reakcja, a nie zero.
 */
import { zaokraglijX, type Model } from '../model.ts';
import type { IdOddzialywania, Obciazenie } from '../schemat.ts';
import type { Reakcja, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { dodajLiniowe, dodajMoment, dodajSile, domknij, nowePole } from './pole.ts';
import {
  blad, ostatniaStacja, pierwszaStacja, podzialSkrecania, podzialZginania, podziel, skokWMiejscu,
  type Podzial, type WynikStatyki,
} from './uklad.ts';
import { przygotujZgodnosc, uzgodnij, type Zgodnosc } from './zgodnosc.ts';

export type { BladStatyki, WynikStatyki } from './uklad.ts';

export const ID_CIEZARU_WLASNEGO = 'ciezar-wlasny';
export const ID_OSIADANIA = 'osiadanie';

/** Współczynnik rozszerzalności cieplnej betonu wg 3.1.3(5), 1/°C. */
const ALFA_T = 10e-6;

export interface StanSprezysty {
  sily: SilyWewnetrzne;
  /** mm. */
  ugiecie: Tablica;
  /**
   * Po jednej na podporę, w kolejności z projektu. R dodatnia w górę, T przeciwna do dodatniego obciążenia skręcającego.
   * M ma znak jak obciążenie momentem: to skok wykresu M przy przejściu przez podporę w prawo.
   */
  reakcje: Reakcja[];
}

export interface Przypadek extends StanSprezysty {
  /** Id obciążenia z projektu albo `ID_CIEZARU_WLASNEGO` lub `ID_OSIADANIA`. */
  idObciazenia: string;
  dzialanie: IdOddzialywania;
  /** Numer części belki między podporami, od lewej, licząc wsporniki. null = działa na całą belkę naraz. */
  przeslo: number | null;
  /**
   * Położenie pierwszej osi w przejeździe, m. null = obciążenie tam, gdzie je położono.
   * Przypadki jednego pojazdu wykluczają się: w kombinacji działa najwyżej jeden z nich.
   */
  polozenie: number | null;
}

/**
 * Każde obciążenie osobno, przy stałym EI przekroju betonowego. Zmienne są podzielone na przęsła, stałe działają w całości.
 * Pierwszy jest zawsze ciężar własny (zerowy, gdy wyłączony), więc lista nigdy nie jest pusta.
 */
export function przypadkiPodstawowe(model: Model): WynikStatyki<Przypadek[]> {
  const uklad = zbudujUklad(model);
  if (!uklad.ok) return uklad;
  // MPa·mm⁴ na kNm².
  const EI = model.beton.Ecm * model.geometria.I * 1e-9;
  const rozwiaz = solver(model, uklad.wartosc, new Float64Array(model.x.length).fill(1 / EI));
  return {
    ok: true,
    wartosc: uklad.wartosc.definicje.map((d) => {
      const { sily, ugiecie, reakcje } = rozwiaz([d], [1]);
      const { idObciazenia, dzialanie, przeslo, polozenie } = d;
      return { idObciazenia, dzialanie, przeslo, polozenie, sily, ugiecie, reakcje };
    }),
  };
}

/**
 * Przypadki do sprawdzenia równowagi (EQU): także obciążenia stałe podzielone na przęsła, bo norma każe tu traktować część,
 * która unosi, i część, która dociska, jak dwa osobne obciążenia (EN 1990, 6.4.3.1(4)). Linia wpływu reakcji zmienia znak
 * tylko w podporach, więc podział na przęsła jest dokładny.
 * @param przypadki z `przypadkiPodstawowe`. Zmienne są już podzielone, więc przechodzą bez liczenia.
 */
export function przypadkiRownowagi(model: Model, przypadki: readonly Przypadek[]): Przypadek[] {
  const uklad = zbudujUklad(model);
  if (!uklad.ok || uklad.wartosc.zginanie.odcinki.length === 1) return [...przypadki];
  const { zginanie, definicje } = uklad.wartosc;
  const EI = model.beton.Ecm * model.geometria.I * 1e-9;
  const rozwiaz = solver(model, uklad.wartosc, new Float64Array(model.x.length).fill(1 / EI));
  return definicje.flatMap((d, k): Przypadek[] => {
    if (d.dzialanie !== 'G' || d.idObciazenia === ID_OSIADANIA) return [przypadki[k]!];
    return zginanie.odcinki.flatMap((_, przeslo): Przypadek[] => {
      const skladniki = d.skladniki.flatMap((s) => czescWPrzesle(zginanie, przeslo, s));
      if (skladniki.length === 0) return [];
      // Każda część ma własny identyfikator, więc kombinacja decyduje o niej osobno.
      return [{ ...przypadki[k]!, idObciazenia: `${d.idObciazenia}/${przeslo}`, przeslo, ...rozwiaz([{ ...d, skladniki }], [1]) }];
    });
  });
}

/**
 * Jeden układ obciążeń przy dowolnym rozkładzie sztywności.
 * @param wspolczynniki mnożnik każdego przypadku, kolejność z `przypadkiPodstawowe`
 * @param EI sztywność w stacjach, kNm², dodatnia
 */
export function rozwiazZeSztywnoscia(model: Model, wspolczynniki: ArrayLike<number>, EI: Tablica): WynikStatyki<StanSprezysty> {
  const uklad = zbudujUklad(model);
  if (!uklad.ok) return uklad;
  return { ok: true, wartosc: solver(model, uklad.wartosc, EI.map((v) => 1 / v))(uklad.wartosc.definicje, wspolczynniki) };
}

/**
 * Ugięcie (mm) z krzywizny (1/m) przy podporach z projektu. Krzywizna między stacjami jest liniowa.
 *
 * W belce statycznie niewyznaczalnej krzywizna policzona niezależnie w każdym przekroju zwykle nie pasuje do podpór.
 * Wtedy dochodzi najmniejsza w sensie kwadratów krzywizna od momentów podporowych, która tę zgodność przywraca.
 * Ruch sztywny, którego podpory nie blokują, jest zerowy.
 * @param mnoznikOsiadan udział osiadań podpór z projektu
 */
export function calkujKrzywizne(model: Model, krzywizna: Tablica, mnoznikOsiadan = 1): Tablica {
  const podzial = podzialDoCalkowania(model);
  const n = model.x.length;
  const zera = new Float64Array(n);
  const w = new Float64Array(n);
  uzgodnij(przygotujZgodnosc(podzial, model.x, new Float64Array(n).fill(1)), {
    M: krzywizna.slice(), V: new Float64Array(n), qa: zera, qb: zera, wymuszona: 0,
    momentyKoncow: new Float64Array(2 * podzial.odcinki.length),
    osiadania: osiadaniaWezlow(model, podzial, mnoznikOsiadan),
  }, w);
  return naMilimetry(w);
}

// --- Obciążenia ---

/** Najprostsze działania na belkę, na które rozkłada się każde obciążenie projektu. */
type Skladnik =
  | { typ: 'sila' | 'skret'; skok: number; a: number; wartosc: number }
  | { typ: 'moment'; skok: number; wartosc: number }
  | { typ: 'liniowe' | 'skretLiniowy'; od: number; do: number; x0: number; q0: number; nachylenie: number }
  | { typ: 'krzywizna'; wartosc: number }
  | { typ: 'osiadanie' };

interface Definicja {
  idObciazenia: string;
  dzialanie: IdOddzialywania;
  przeslo: number | null;
  polozenie: number | null;
  skladniki: Skladnik[];
}

interface Uklad {
  zginanie: Podzial;
  /** null tylko wtedy, gdy żadne obciążenie nie skręca. */
  skrecanie: Podzial | null;
  definicje: Definicja[];
}

function zbudujUklad(model: Model): WynikStatyki<Uklad> {
  const zginanie = podzialZginania(model);
  if (!zginanie.ok) return zginanie;
  const definicje = zdefiniujPrzypadki(model, zginanie.wartosc);
  const skrecanie = podzialSkrecania(model);
  const skrecajace = definicje.filter((d) => d.skladniki.some(skreca));
  if (!skrecanie && skrecajace.length > 0) {
    const nazwy = model.projekt.obciazenia.filter((o) => skrecajace.some((d) => d.idObciazenia === o.id)).map((o) => `„${o.nazwa}”`);
    return blad({
      rodzaj: 'brakPodporySkretnej',
      idObciazen: [...new Set(skrecajace.map((d) => d.idObciazenia))],
      opis: `Belka skręca się od obciążeń: ${nazwy.join(', ')}, a żadna podpora nie blokuje obrotu wokół jej osi. Zaznacz blokadę skręcania przy podporze albo usuń mimośród.`,
    });
  }
  return { ok: true, wartosc: { zginanie: zginanie.wartosc, skrecanie, definicje } };
}

const skreca = (s: Skladnik): boolean =>
  (s.typ === 'skret' && s.wartosc !== 0) || (s.typ === 'skretLiniowy' && (s.q0 !== 0 || s.nachylenie !== 0));

function zdefiniujPrzypadki(model: Model, podzial: Podzial): Definicja[] {
  const { x: stacje, projekt, geometria } = model;
  const ciezar = projekt.ciezarWlasny ? geometria.A * 1e-6 * projekt.materialy.ciezar : 0;
  const definicje: Definicja[] = [{
    idObciazenia: ID_CIEZARU_WLASNEGO, dzialanie: 'G', przeslo: null, polozenie: null,
    skladniki: [{ typ: 'liniowe', od: 0, do: stacje.length - 1, x0: 0, q0: ciezar, nachylenie: 0 }],
  }];
  if (projekt.belka.podpory.some((p) => p.osiadanie !== 0)) {
    definicje.push({ idObciazenia: ID_OSIADANIA, dzialanie: 'G', przeslo: null, polozenie: null, skladniki: [{ typ: 'osiadanie' }] });
  }
  for (const o of projekt.obciazenia) {
    const wspolne = { idObciazenia: o.id, dzialanie: o.dzialanie, polozenie: null };
    const skladniki = skladnikiObciazenia(model, o);
    if (o.dzialanie === 'G' || o.rodzaj === 'pojazd' || o.rodzaj === 'temperatura') {
      definicje.push({ ...wspolne, przeslo: null, skladniki });
    } else {
      const wPrzeslach = podzial.odcinki.map((_, przeslo) => ({
        ...wspolne, przeslo, skladniki: skladniki.flatMap((s) => czescWPrzesle(podzial, przeslo, s)),
      }));
      const niepuste = wPrzeslach.filter((d) => d.skladniki.length > 0);
      // Obciążenie w całości poza belką nie działa, ale zostaje na liście jako przypadek zerowy.
      definicje.push(...(niepuste.length > 0 ? niepuste : wPrzeslach.slice(0, 1)));
    }
    if (o.rodzaj === 'pojazd' && o.przejazd) {
      for (const { polozenie, skladniki: osie } of przejazd(stacje, o.osie)) {
        definicje.push({ ...wspolne, przeslo: null, polozenie, skladniki: osie });
      }
    }
  }
  return definicje;
}

/** Obciążenie działa tylko tam, gdzie jest belka: część wystająca poza jej koniec odpada. */
function skladnikiObciazenia(model: Model, o: Obciazenie): Skladnik[] {
  const { x: stacje, geometria } = model;
  const L = stacje[stacje.length - 1]!;
  const wMiejscu = (x: number) => {
    const a = zaokraglijX(x);
    return a < 0 || a > L ? null : { skok: skokWMiejscu(stacje, a), a };
  };
  const naOdcinku = (x1: number, x2: number, q1: number, q2: number) => {
    const [x0, xk, q0, qk] = x1 <= x2 ? [zaokraglijX(x1), zaokraglijX(x2), q1, q2] : [zaokraglijX(x2), zaokraglijX(x1), q2, q1];
    if (x0 >= L || x0 === xk) return null;
    return { od: ostatniaStacja(stacje, x0), do: pierwszaStacja(stacje, Math.min(xk, L)), x0, q0, nachylenie: (qk - q0) / (xk - x0) };
  };
  switch (o.rodzaj) {
    case 'sila': {
      const m = wMiejscu(o.x);
      return m ? [{ typ: 'sila', ...m, wartosc: o.P }, { typ: 'skret', ...m, wartosc: (o.P * o.mimosrod) / 1000 }] : [];
    }
    case 'moment': {
      const m = wMiejscu(o.x);
      return m ? [{ typ: 'moment', skok: m.skok, wartosc: o.M }] : [];
    }
    case 'skrecajacy': {
      const m = wMiejscu(o.x);
      return m ? [{ typ: 'skret', ...m, wartosc: o.T }] : [];
    }
    case 'liniowe': {
      const q = naOdcinku(o.x1, o.x2, o.q1, o.q2);
      const e = o.mimosrod / 1000;
      return q ? [{ typ: 'liniowe', ...q }, { typ: 'skretLiniowy', ...q, q0: q.q0 * e, nachylenie: q.nachylenie * e }] : [];
    }
    case 'skrecajace_liniowe': {
      const t = naOdcinku(o.x1, o.x2, o.t1, o.t2);
      return t ? [{ typ: 'skretLiniowy', ...t }] : [];
    }
    case 'pojazd':
      return o.osie.flatMap(({ dx, P }): Skladnik[] => {
        const m = wMiejscu(o.x + dx);
        return m ? [{ typ: 'sila', ...m, wartosc: P }] : [];
      });
    case 'temperatura':
      // Cieplejsza góra wydłuża się i wygina belkę w górę, czyli przeciwnie do dodatniego momentu.
      return [{ typ: 'krzywizna', wartosc: (-ALFA_T * o.roznica) / (geometria.h / 1000) }];
    default:
      return o satisfies never;
  }
}

/** Część składnika działająca w jednym przęśle. Siła dokładnie nad podporą należy do przęsła po jej prawej, na końcu belki po lewej. */
function czescWPrzesle(podzial: Podzial, przeslo: number, s: Skladnik): Skladnik[] {
  switch (s.typ) {
    case 'sila':
    case 'skret':
    case 'moment': {
      const m = podzial.miejsceSkoku[s.skok]!;
      const nalezyDo = m >= 0 ? m : Math.min(~m, podzial.odcinki.length - 1);
      return nalezyDo === przeslo ? [s] : [];
    }
    case 'liniowe':
    case 'skretLiniowy': {
      const o = podzial.odcinki[przeslo]!;
      const od = Math.max(s.od, o.od);
      const do_ = Math.min(s.do, o.do);
      return od < do_ ? [{ ...s, od, do: do_ }] : [];
    }
    case 'krzywizna':
    case 'osiadanie':
      return [s];
    default:
      return s satisfies never;
  }
}

/** Najwięcej tylu osi prowadzących: najcięższe z nich decydują o obwiedni. */
const MAKS_OSI_PROWADZACYCH = 3;

/**
 * Położenia pojazdu, z których powstaje obwiednia. Moment w przekroju jest największy, gdy stoi nad nim oś,
 * a siła poprzeczna tuż przed osią i tuż za nią, więc każda oś prowadząca staje w każdej stacji po obu jej stronach.
 */
function* przejazd(stacje: Tablica, osie: readonly { dx: number; P: number }[]): Generator<{ polozenie: number; skladniki: Skladnik[] }> {
  const prowadzace = [...osie].sort((a, b) => b.P - a.P).slice(0, MAKS_OSI_PROWADZACYCH);
  for (const { dx } of prowadzace) {
    for (let i = 0; i < stacje.length; i++) {
      if (stacje[i] === stacje[i - 1]) continue;
      const polozenie = stacje[i]! - dx;
      for (const zaOsia of [false, true]) {
        const skladniki = osie.flatMap((os): Skladnik[] => {
          const a = zaokraglijX(polozenie + os.dx);
          if (a < 0 || a > stacje[stacje.length - 1]!) return [];
          return [{ typ: 'sila', skok: zaOsia ? ostatniaStacja(stacje, a) + 1 : pierwszaStacja(stacje, a), a, wartosc: os.P }];
        });
        yield { polozenie, skladniki };
      }
    }
  }
}

// --- Rozwiązanie ---

/** Przygotowuje rozkład macierzy i zwraca funkcję, która rozwiązuje kolejne prawe strony. */
function solver(model: Model, { zginanie, skrecanie }: Uklad, podatnosc: Tablica) {
  const { x, projekt } = model;
  const zgodnosc: Zgodnosc = przygotujZgodnosc(zginanie, x, podatnosc);
  const bezOsiadan = new Float64Array(zginanie.wezly.length);

  return (definicje: readonly Definicja[], mnozniki: ArrayLike<number>): StanSprezysty => {
    const pole = nowePole(zginanie, x);
    const poleSkretne = skrecanie && definicje.some((d) => d.skladniki.some(skreca)) ? nowePole(skrecanie, x) : null;
    let wymuszona = 0;
    let osiadania: Float64Array = bezOsiadan;
    definicje.forEach((d, i) => {
      const c = mnozniki[i]!;
      if (c === 0) return;
      for (const s of d.skladniki) {
        switch (s.typ) {
          case 'sila': dodajSile(pole, s.skok, s.a, c * s.wartosc); break;
          case 'moment': dodajMoment(pole, s.skok, c * s.wartosc); break;
          case 'liniowe': dodajLiniowe(pole, s.od, s.do, s.x0, c * s.q0, c * s.nachylenie); break;
          case 'skret': if (poleSkretne) dodajSile(poleSkretne, s.skok, s.a, c * s.wartosc); break;
          case 'skretLiniowy': if (poleSkretne) dodajLiniowe(poleSkretne, s.od, s.do, s.x0, c * s.q0, c * s.nachylenie); break;
          case 'krzywizna': wymuszona += c * s.wartosc; break;
          case 'osiadanie': osiadania = osiadaniaWezlow(model, zginanie, c); break;
          default: s satisfies never;
        }
      }
    });
    domknij(pole);
    if (poleSkretne) domknij(poleSkretne);

    const w = new Float64Array(x.length);
    const { M, V, qa, qb } = pole;
    uzgodnij(zgodnosc, { M, V, qa, qb, wymuszona, momentyKoncow: momentyZRownowagi(pole.podzial, M, pole.momentWezla), osiadania }, w);

    const T = poleSkretne?.V ?? new Float64Array(x.length);
    const reakcje: Reakcja[] = projekt.belka.podpory.map((p) => ({ idPodpory: p.id, x: p.x, R: 0, M: 0, T: 0 }));
    zginanie.wezly.forEach((wezel, k) => {
      if (wezel.podpora === null) return;
      const r = reakcje[wezel.podpora]!;
      r.R = skok(V, wezel) + pole.silaWezla[k]!;
      if (wezel.rodzaj === 'utwierdzenie') r.M = skok(M, wezel) - pole.momentWezla[k]!;
    });
    poleSkretne?.podzial.wezly.forEach((wezel, k) => {
      if (wezel.podpora !== null) reakcje[wezel.podpora]!.T = skok(T, wezel) + poleSkretne.silaWezla[k]!;
    });
    return { sily: { M, V, T }, ugiecie: naMilimetry(w), reakcje };
  };
}

/** Momenty na końcach przęseł, które wynikają z równowagi: od wsporników i momentów przyłożonych nad podporami. */
function momentyZRownowagi({ odcinki, wezly }: Podzial, M: Tablica, momentWezla: Float64Array): Float64Array {
  const wynik = new Float64Array(2 * odcinki.length);
  odcinki.forEach((o, k) => {
    if (o.rodzaj !== 'przeslo') return;
    const poprzedni = odcinki[k - 1];
    const nastepny = odcinki[k + 1];
    if (wezly[k]!.rodzaj === 'przegub') {
      wynik[2 * k] = momentWezla[k]! + (poprzedni?.rodzaj === 'wspornikLewy' ? M[poprzedni.do]! : 0);
    }
    if (wezly[k + 1]!.rodzaj === 'przegub' && nastepny?.rodzaj !== 'przeslo') {
      wynik[2 * k + 1] = (nastepny ? M[nastepny.od]! : 0) - momentWezla[k + 1]!;
    }
  });
  return wynik;
}

/** Skok wykresu w węźle: wartość z prawej minus z lewej, poza belką zero. */
const skok = (t: Tablica, w: { lewa: number; prawa: number }): number => (t[w.prawa] ?? 0) - (t[w.lewa] ?? 0);

const osiadaniaWezlow = (model: Model, podzial: Podzial, mnoznik: number): Float64Array =>
  Float64Array.from(podzial.wezly, (w) => (w.podpora === null ? 0 : (mnoznik * model.projekt.belka.podpory[w.podpora]!.osiadanie) / 1000));

/** Bierze podpory leżące na belce, każde miejsce raz. Jedyna podpora nie wyznacza obrotu, więc traktuje ją jak utwierdzenie. */
function podzialDoCalkowania(model: Model): Podzial {
  const L = model.x[model.x.length - 1]!;
  const zajete = new Set<number>();
  const podpory = model.projekt.belka.podpory.flatMap((p, indeks) => {
    const x = zaokraglijX(p.x);
    if (x > L || zajete.has(x)) return [];
    zajete.add(x);
    return [{ indeks, rodzaj: p.rodzaj === 'utwierdzenie' ? ('utwierdzenie' as const) : ('przegub' as const) }];
  });
  return podziel(model, podpory.length === 1 ? [{ ...podpory[0]!, rodzaj: 'utwierdzenie' }] : podpory);
}

function naMilimetry(w: Tablica): Tablica {
  for (let i = 0; i < w.length; i++) w[i]! *= 1000;
  return w;
}
