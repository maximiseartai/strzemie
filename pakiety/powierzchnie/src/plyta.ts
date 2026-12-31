/**
 * Płyta od dokumentu do momentów, ugięć i reakcji. Macierz rozkłada się raz, także wtedy, gdy płyta może się unieść z podpór
 * i trzeba dopiero znaleźć miejsca, w których dalej się opiera.
 */
import { miejscaDlaCyfr, plKrotko } from '@strzemie/silnik/zapis';
import { liczbaZTablicy as element, type Uwaga } from '@strzemie/silnik';
import {
  macierzeElementow, momentyElementow, NA_ELEMENT, ruchyElementow, RUCHOW, wOsiachPlyty, type SztywnoscPlyty,
} from './mes/plyta.ts';
import { kolejnoscWezlow, naBrzeg, niezrownowazone, podporaSredniej, rozloz, rozwiazPelny, zBrzegu, type Rozklad, type Wklad } from './mes/rownania.ts';
import { bezZabkow, rozkladWzdluz, ruchyBezOporu, sztywnoscWiezi, SZTYWNA, type Blokada, type RozkladReakcji } from './mes/wspolne.ts';
import { momentWSrodkuKola, podporyNaLukach, trzymaSrednio } from './luk.ts';
import { momentyWWezlach, type StanKrawedzi } from './mes/wygladzanie.ts';
import { bladKsztaltu, NAJKROTSZA_KRAWEDZ, podwojnePole, wklesleNaroza, type Plyta, type PodporaPlyty, type Punkt } from './schemat.ts';
import { krawedzieKsztaltu, naKrawedzi, wBetonie, zakresNaKrawedzi, zbudujSiatke, type Bok, type Krawedz, type Siatka } from './siatka/index.ts';
import { szukacz, wspolnaCzesc, type Szukacz } from './siatka/miejsce.ts';
import { modulBetonu, type NiePoliczona, type OpcjeObliczen } from './tarcza.ts';

export interface PodporaNaSiatce {
  podpora: PodporaPlyty;
  /** Podparte boki. Słup ich nie ma. */
  boki: Bok[];
  /** Udział węzłów w średnim ugięciu nad słupem. */
  udzial: Map<number, number>;
  sztywnoscSredniej: number | null;
  sztywnosc: number;
}

export interface PoliczonaPlyta {
  ok: true;
  praca: 'plyta';
  dokument: Plyta;
  siatka: Siatka;
  sztywnosc: SztywnoscPlyty;
  uwagi: Uwaga[];
  obciazenia: Float64Array[];
  podpory: PodporaNaSiatce[];
  /** Kąt osi obrotów w węzłach podpartych krawędzi, radiany. */
  os: Float64Array;
  elementy: Int32Array;
  macierze: Float64Array;
  /** Ruchami brzegowymi są ugięcia w węzłach, z których płyta może się unieść. */
  rozklad: Rozklad;
  /** Co dzieje się na każdej krawędzi, potrzebne do momentów przy brzegu. */
  krawedzie: StanKrawedzi[];
  znajdz: Szukacz;
}

export interface SilaWNarozu {
  miejsce: Punkt;
  /** kN, dodatnia w górę. Ujemna = naroże chce się unieść i trzeba je przytrzymać taką siłą. */
  R: number;
  /** Podpory, do których należy. */
  podpory: string[];
}

export interface ReakcjaPlyty {
  idPodpory: string;
  /** kN w górę, bez sił w narożach. */
  R: number;
  miejsce: Punkt;
  /** Nacisk na metr podpory, kN/m. Słup go nie ma. */
  rozklad: RozkladReakcji | null;
}

export interface StanPlyty {
  /** Ugięcie w dół i obroty wokół osi płyty, m i rad. */
  ruch: Float64Array;
  /** M_x, M_y, M_xy w wierzchołkach, kNm/m. Dodatni moment rozciąga dół. */
  momenty: Float64Array;
  reakcje: ReakcjaPlyty[];
  /** Siły skupione w narożach i na końcach podpór. Bierze się z momentu skręcającego, który tam nie ma dokąd pójść. */
  naroza: SilaWNarozu[];
  /** Węzły, w których płyta uniosła się z podpory. */
  uniesione: number[];
  /** Czy udało się ustalić, gdzie płyta się unosi. Zawsze prawda, gdy podpory trzymają w obie strony. */
  ustalone: boolean;
  niedokladnosc: number;
  readonly ruchWOsiachWezlow: Float64Array;
}

const blad = (tresc: string, pole = ''): NiePoliczona => ({ ok: false, uwagi: [{ poziom: 'blad', pole, tresc }], ruch: null });

export function policzPlyte(p: Plyta, { gestosc = 1 }: OpcjeObliczen = {}): PoliczonaPlyta | NiePoliczona {
  const zlyKsztalt = bladKsztaltu(p);

  if (zlyKsztalt) return blad(zlyKsztalt, 'obrys');
  const stoi = czyStoi(p, krawedzieKsztaltu(p));

  if (stoi) return stoi;
  const siatka = zbudujSiatke(p, gestosc);
  const h = p.grubosc / 1000;
  const [E, ni] = [1000 * modulBetonu(p), p.materialy.poisson ?? 0.2];
  const sztywnosc: SztywnoscPlyty = { D: (E * h ** 3) / (12 * (1 - ni * ni)), ni, S: p.scinanie ? ((5 / 6) * E * h) / (2 * (1 + ni)) : null };
  const n = siatka.wierzcholki;
  const znajdz = szukacz(siatka);
  const zablokowane = new Uint8Array(RUCHOW * n);
  const os = new Float64Array(n);
  const maOs = new Uint8Array(n);

  /** We wklęsłym narożu obrót maleje do zera tak wolno, że blokada w samym węźle usztywniałaby całą płytę o kilka procent. */
  const wklesle = new Set(wklesleNaroza(p).flatMap((q) => {
    const v = siatka.x.subarray(0, n).findIndex((x, i) => Math.hypot(x - q.x, siatka.y[i]! - q.y) < 1e-6);

    return v < 0 ? [] : [v];
  }));

  const odrywalne = new Set<number>();
  const trzymane = new Set<number>();
  const dodatkowe: Wklad[] = [];

  /** Oś obrotów węzła wzdłuż krawędzi. Na styku dwóch krawędzi płyta nie obraca się wcale, bo oba kierunki są zajęte. */
  const wzdluz = (w: number, kat: number, blokuj: boolean) => {
    if (!maOs[w]) { maOs[w] = 1; os[w] = kat; }

    if (!blokuj || wklesle.has(w)) return;

    if (Math.abs(Math.sin(kat - os[w]!)) < TA_SAMA_OS) zablokowane[3 * w + 1] = 1;
    else zablokowane[3 * w + 1] = zablokowane[3 * w + 2] = 1;
  };

  // Oś węzła należy do krawędzi, która blokuje w nim obrót. Sprężysta tylko korzysta z tego, co zostało. Podpora, na której płyta tylko leży,
  // obrotu nie blokuje: gdy płyta dotyka jej w jednym węźle, byłoby to utwierdzenie.
  for (const v of p.podpory) if (v.rodzaj !== 'slup' && v.ugiecie === 'zablokowany' && !trzymaSrednio(v)) {
    for (const b of v.rodzaj === 'linia' ? siatka.linie.get(v.id)! : bokiKrawedzi(siatka, v)) for (const w of [b.a, b.b]) wzdluz(w, katPodpory(siatka, v, b), !v.tylkoDociska);
  }

  const trzymajSrednie = (udzial: ReadonlyMap<number, number>, k: number) => {
    dodatkowe.push(podporaSredniej(Int32Array.from(udzial.keys(), (w) => 3 * w), Float64Array.from(udzial.values()), k));
  };

  const podpory = p.podpory.map((v): PodporaNaSiatce => {
    const s = sztywnoscWiezi(v.ugiecie);

    if (v.rodzaj === 'slup') {
      const pol = { x: v.a / 2000, y: v.b / 2000 };
      const udzial = naWielokacie(siatka, prostokatWokol(v, pol));
      const sztywnoscSredniej = s === Infinity ? (SZTYWNA * sztywnosc.D) / Math.max(pol.x, pol.y, h) ** 2 : s;

      if (s > 0 && udzial.size > 0) trzymajSrednie(udzial, sztywnoscSredniej);

      return { podpora: v, boki: [], udzial, sztywnoscSredniej, sztywnosc: s };
    }

    const boki = v.rodzaj === 'linia' ? siatka.linie.get(v.id)! : bokiKrawedzi(siatka, v);
    const obrot = v.rodzaj === 'linia' ? 0 : sztywnoscWiezi(v.obrot);
    const srednio = trzymaSrednio(v);

    for (const b of boki) {
      for (const w of [b.a, b.b]) {
        if (s < Infinity || srednio) wzdluz(w, katBoku(siatka, b), false);

        if (s === Infinity && !srednio) { if (v.tylkoDociska) odrywalne.add(w); else { zablokowane[3 * w] = 1; trzymane.add(w); } }

        if (obrot === Infinity) zablokowane[3 * w + 1] = zablokowane[3 * w + 2] = 1;
      }

      const l = b.do - b.od;

      if (s > 0 && s < Infinity) dodatkowe.push({ ruchy: Int32Array.of(3 * b.a, 3 * b.b), k: Float64Array.of((s * l) / 3, (s * l) / 6, (s * l) / 6, (s * l) / 3) });

      if (obrot > 0 && obrot < Infinity) dodatkowe.push({ ruchy: Int32Array.of(3 * b.a + 2, 3 * b.b + 2), k: Float64Array.of((obrot * l) / 3, (obrot * l) / 6, (obrot * l) / 6, (obrot * l) / 3) });
    }

    if (!srednio) return { podpora: v, boki, udzial: new Map(), sztywnoscSredniej: null, sztywnosc: s };

    const udzial = udzialNaBokach(boki);
    const sztywnoscSredniej = (SZTYWNA * sztywnosc.D) / Math.max(dlugoscBokow(boki) / 2, h) ** 2;

    trzymajSrednie(udzial, sztywnoscSredniej);

    return { podpora: v, boki, udzial, sztywnoscSredniej, sztywnosc: s };
  });

  for (const w of trzymane) odrywalne.delete(w);
  const elementy = ruchyElementow(siatka);
  const macierze = macierzeElementow(siatka, sztywnosc, os);
  const rozklad = rozloz(kolejnoscWezlow(siatka, false), RUCHOW, zablokowane, elementy, NA_ELEMENT, macierze, dodatkowe, Int32Array.from(odrywalne, (w) => 3 * w));

  if (!rozklad) return blad('Płyta się nie trzyma. Dodaj podporę.', 'podpory');
  const uwagi = [...podpory.flatMap((v, i) => uwagaPodpory(v, i)), ...uwagiOLukach(p, ni)];

  return {
    ok: true, praca: 'plyta', dokument: p, siatka, sztywnosc, uwagi, obciazenia: silyPrzypadkow(p, siatka, znajdz, uwagi), podpory, os,
    elementy, macierze, rozklad, znajdz,
    krawedzie: siatka.krawedzie.map((k): StanKrawedzi => {
      const utwierdzone = p.podpory.filter((v) => v.rodzaj === 'krawedz' && v.krawedz === k.id && v.obrot !== 'wolny');

      return { utwierdzona: (s) => utwierdzone.some((v) => 'krawedz' in v && s >= (v.od ?? 0) - 1e-9 && s <= (v.do ?? k.dlugosc) + 1e-9) };
    }),
  };
}

const CALA_PODPORA = 0.995;

function uwagaPodpory({ podpora, boki, udzial }: PodporaNaSiatce, i: number): Uwaga[] {
  const podpartaDlugosc = boki.reduce((s, b) => s + b.do - b.od, 0);
  const czesc = podpora.rodzaj === 'linia' ? podpartaDlugosc / Math.max(NAJKROTSZA_KRAWEDZ, Math.hypot(podpora.b.x - podpora.a.x, podpora.b.y - podpora.a.y)) : podpora.rodzaj === 'slup' ? Number(udzial.size > 0) : Number(boki.length > 0);

  if (czesc > CALA_PODPORA) return [];
  const nazwa = podpora.nazwa ?? podpora.id;

  return [{
    poziom: 'ostrzezenie', pole: `podpory.${i}`,
    tresc: czesc === 0 ? `Podpora ${nazwa} leży poza płytą, więc niczego nie podpiera.` : `Podpora ${nazwa} wystaje poza płytę. Podpiera ją tylko na ${Math.round(100 * czesc)}% swojej długości.`,
  }];
}

const dlugoscBokow = (boki: readonly Bok[]): number => boki.reduce((l, b) => l + b.do - b.od, 0);

function udzialNaBokach(boki: readonly Bok[]): Map<number, number> {
  const dlugosc = dlugoscBokow(boki);
  const udzial = new Map<number, number>();

  for (const b of boki) for (const w of [b.a, b.b]) udzial.set(w, (udzial.get(w) ?? 0) + (b.do - b.od) / (2 * dlugosc));

  return udzial;
}

const TRZY_CYFRY = 3;

const trzyCyfry = (v: number): string => plKrotko(v, miejscaDlaCyfr(v, TRZY_CYFRY, TRZY_CYFRY));

function uwagiOLukach(p: Plyta, poisson: number): Uwaga[] {
  return podporyNaLukach(p).flatMap(({ luk, podpory }): Uwaga[] => {
    const pytana = podpory.find((v) => v.luk === undefined);

    if (!pytana) return [];

    const promien = `${trzyCyfry(luk.promien)}\u202fm`;
    const pole = `podpory.${p.podpory.indexOf(pytana)}`;

    if (!luk.caly || p.otwory.length > 0) return [{ poziom: 'ostrzezenie', pole, tresc: `Krawędzie układają się w łuk o promieniu ${promien}, a liczą się jako proste. Zaznacz, czy brzeg to łuk. Moment w środku płyty będzie wtedy większy.` }];

    const M = `${trzyCyfry(momentWSrodkuKola(luk.promien, poisson))}\u202fkNm/m`;

    return [{ poziom: 'ostrzezenie', pole, tresc: `Krawędzie układają się w koło o promieniu ${promien}, a liczą się jako proste, więc moment w środku wychodzi za mały. W kole od 1\u202fkN/m² jest tam ${M}. Zaznacz, czy brzeg to łuk.` }];
  });
}

const TA_SAMA_OS = 0.01;

const katOdcinka = (a: Punkt, b: Punkt): number => Math.atan2(b.y - a.y, b.x - a.x);

function katPodpory(siatka: Siatka, v: Exclude<PodporaPlyty, { rodzaj: 'slup' }>, bok: Bok): number {
  if (v.rodzaj === 'linia') return katOdcinka(v.a, v.b);
  const k = siatka.krawedzie.find((q) => q.id === v.krawedz);

  return k && !k.kolo ? katOdcinka(k.a, k.b) : katBoku(siatka, bok);
}

const katBoku = ({ x, y }: Siatka, { a, b }: Bok): number => Math.atan2(y[b]! - y[a]!, x[b]! - x[a]!);

const bokiKrawedzi = (siatka: Siatka, v: { krawedz: string; od?: number | undefined; do?: number | undefined }): Bok[] => {
  const i = siatka.krawedzie.findIndex((k) => k.id === v.krawedz);
  const [od, dokad] = zakresNaKrawedzi(v, siatka.krawedzie[i]!.dlugosc);

  return siatka.brzeg[i]!.filter((b) => (b.od + b.do) / 2 > od && (b.od + b.do) / 2 < dokad);
};

const prostokatWokol = ({ x, y }: Punkt, pol: Punkt): Punkt[] => [{ x: x - pol.x, y: y - pol.y }, { x: x + pol.x, y: y - pol.y }, { x: x + pol.x, y: y + pol.y }, { x: x - pol.x, y: y + pol.y }];

/** Jak siła 1 kN rozłożona równo na wielokącie wypukłym dzieli się na węzły. To, co wystaje poza płytę, przejmuje reszta. */
function naWielokacie(siatka: Siatka, wielokat: readonly Punkt[]): Map<number, number> {
  const w = podwojnePole(wielokat) < 0 ? wielokat.toReversed() : wielokat;
  const wynik = new Map<number, number>();
  let pole = 0;
  const [x0, x1, y0, y1] = [Math.min(...w.map((q) => q.x)), Math.max(...w.map((q) => q.x)), Math.min(...w.map((q) => q.y)), Math.max(...w.map((q) => q.y))];
  const { x, y, trojkaty } = siatka;

  for (let t = 0; t < trojkaty.length / 3; t++) {
    const [a, b, c] = [trojkaty[3 * t]!, trojkaty[3 * t + 1]!, trojkaty[3 * t + 2]!];

    if (Math.max(x[a]!, x[b]!, x[c]!) < x0 || Math.min(x[a]!, x[b]!, x[c]!) > x1 || Math.max(y[a]!, y[b]!, y[c]!) < y0 || Math.min(y[a]!, y[b]!, y[c]!) > y1) continue;
    const czesc = wspolnaCzesc(siatka, t, w);
    const d = (x[b]! - x[a]!) * (y[c]! - y[a]!) - (x[c]! - x[a]!) * (y[b]! - y[a]!);

    for (let i = 1; i + 1 < czesc.length; i++) {
      const [p, q, r] = [czesc[0]!, czesc[i]!, czesc[i + 1]!];
      const A = ((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)) / 2;
      const [sx, sy] = [(p.x + q.x + r.x) / 3 - x[a]!, (p.y + q.y + r.y) / 3 - y[a]!];
      const l2 = (sx * (y[c]! - y[a]!) - sy * (x[c]! - x[a]!)) / d;
      const l3 = ((x[b]! - x[a]!) * sy - (y[b]! - y[a]!) * sx) / d;

      for (const [v, l] of [[a, 1 - l2 - l3], [b, l2], [c, l3]] as const) wynik.set(v, (wynik.get(v) ?? 0) + A * l);
      pole += A;
    }
  }

  if (pole > 0) for (const [v, s] of wynik) wynik.set(v, s / pole);

  return wynik;
}

const PROBEK_NA_LINII = 240;

function silyPrzypadkow(p: Plyta, siatka: Siatka, znajdz: Szukacz, uwagi: Uwaga[]): Float64Array[] {
  const { x, y, trojkaty } = siatka;
  const suma = (f: Float64Array) => f.reduce((s, v) => s + v, 0);

  const wPunkcie = (f: Float64Array, q: Punkt, P: number) => {
    const m = znajdz(q.x, q.y);

    if (m) m.l.forEach((l, i) => { f[3 * trojkaty[3 * m.t + i]!]! += P * l; });
  };

  const naCalej = (f: Float64Array, q: number) => {
    for (let t = 0; t < trojkaty.length; t += 3) {
      const [a, b, c] = [trojkaty[t]!, trojkaty[t + 1]!, trojkaty[t + 2]!];
      const A = ((x[b]! - x[a]!) * (y[c]! - y[a]!) - (x[c]! - x[a]!) * (y[b]! - y[a]!)) / 2;

      for (const v of [a, b, c]) f[3 * v]! += (q * A) / 3;
    }
  };

  return p.przypadki.map((przypadek) => {
    const f = new Float64Array(RUCHOW * siatka.wierzcholki);

    if (przypadek.ciezarWlasny) naCalej(f, (p.materialy.ciezar * p.grubosc) / 1000);

    for (const o of p.obciazenia) {
      if (o.przypadek !== przypadek.id) continue;
      const przed = suma(f);

      if (o.rodzaj === 'sila') {
        if (o.slad) for (const [v, u] of naWielokacie(siatka, prostokatWokol(o, { x: o.slad.a / 2000, y: o.slad.b / 2000 }))) f[3 * v]! += o.P * u;
        else wPunkcie(f, o, o.P);
      } else if (o.rodzaj === 'liniowe') {
        const l = Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y);

        for (let i = 0; i < PROBEK_NA_LINII; i++) { const t = (i + 0.5) / PROBEK_NA_LINII; wPunkcie(f, { x: o.a.x + t * (o.b.x - o.a.x), y: o.a.y + t * (o.b.y - o.a.y) }, (o.q * l) / PROBEK_NA_LINII); }
      } else if (!o.obszar) naCalej(f, o.q);
      else {
        const w = podwojnePole(o.obszar) < 0 ? o.obszar.toReversed() : o.obszar;

        for (let t = 0; t < trojkaty.length / 3; t++) {
          const czesc = wspolnaCzesc(siatka, t, w);

          for (let i = 1; i + 1 < czesc.length; i++) {
            const [a, b, c] = [czesc[0]!, czesc[i]!, czesc[i + 1]!];
            const A = ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
            wPunkcie(f, { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 }, o.q * A);
          }
        }
      }

      const cale = o.rodzaj === 'sila' ? o.P : o.rodzaj === 'liniowe' ? o.q * Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y) : o.obszar ? (o.q * Math.abs(podwojnePole(o.obszar))) / 2 : 0;
      const zostalo = cale === 0 ? 1 : (suma(f) - przed) / cale;

      if (zostalo < 0.995) uwagi.push({
        poziom: 'ostrzezenie', pole: `obciazenia.${p.obciazenia.indexOf(o)}`,
        tresc: zostalo < 0.005 ? `Obciążenie ${o.nazwa ?? o.id} leży poza płytą, więc nie działa.` : `Obciążenie ${o.nazwa ?? o.id} wystaje poza płytę. Liczy się tylko to, co na niej stoi, czyli ${Math.round(100 * zostalo)}%.`,
      });
    }

    return f;
  });
}

const dodajWezlowi = (dokad: Map<number, number>, wezel: number, ile: number): void => { dokad.set(wezel, (dokad.get(wezel) ?? 0) + ile); };

export type StronaLinii = 'lewa' | 'prawa';

export interface ScinanieStrony {
  readonly strona: StronaLinii;
  readonly rozklad: RozkladReakcji;
}

export function scinaniePrzyLinii(w: PoliczonaPlyta, { boki, podpora }: PodporaNaSiatce, { ruchWOsiachWezlow: ruch }: Pick<StanPlyty, 'ruchWOsiachWezlow'>, mnozniki: readonly number[]): readonly ScinanieStrony[] {
  if (podpora.rodzaj !== 'linia' || boki.length === 0) return [];
  const { siatka: { x, y, trojkaty }, macierze } = w;
  const { a, b } = podpora;
  const naLinii = new Set(boki.flatMap((q) => [q.a, q.b]));
  const strony = { lewa: new Map<number, number>(), prawa: new Map<number, number>() };
  const pola = { lewa: new Map<number, number>(), prawa: new Map<number, number>() };

  for (let e = 0; e < trojkaty.length / 3; e++) {
    const wezly = Array.from(trojkaty.subarray(3 * e, 3 * e + 3));

    if (!wezly.some((v) => naLinii.has(v))) continue;
    const [px, py] = [wezly.map((v) => element(x, v)), wezly.map((v) => element(y, v))];
    const srodek = { x: px.reduce((s, v) => s + v, 0) / 3, y: py.reduce((s, v) => s + v, 0) / 3 };
    const strona = (b.x - a.x) * (srodek.y - a.y) - (b.y - a.y) * (srodek.x - a.x) > 0 ? 'lewa' : 'prawa';
    const pole = Math.abs(podwojnePole(wezly.map((_, i) => ({ x: element(px, i), y: element(py, i) }))));

    wezly.forEach((wezel, i) => {
      if (!naLinii.has(wezel)) return;
      let sila = 0;

      for (let j = 0; j < NA_ELEMENT; j++) sila += element(macierze, NA_ELEMENT * NA_ELEMENT * e + 3 * i * NA_ELEMENT + j) * element(ruch, 3 * element(wezly, Math.floor(j / 3)) + (j % 3));
      dodajWezlowi(strony[strona], wezel, -sila);
      dodajWezlowi(pola[strona], wezel, pole);
    });
  }

  const obciazenie = (wezel: number): number => w.obciazenia.reduce((s, o, i) => s + (mnozniki[i] ?? 0) * element(o, 3 * wezel), 0);

  return (['lewa', 'prawa'] as const).map((strona) => ({
    strona,
    rozklad: bezZabkow(rozkladWzdluz(boki, (wezel) => {
      const swoje = pola[strona].get(wezel) ?? 0;

      return (strony[strona].get(wezel) ?? 0) + (obciazenie(wezel) * swoje) / (swoje + (pola[strona === 'lewa' ? 'prawa' : 'lewa'].get(wezel) ?? 0) || 1);
    }, false)),
  }));
}

export const odSamegoCiezaru = (w: PoliczonaPlyta): PoliczonaPlyta => ({ ...w, obciazenia: silyPrzypadkow({ ...w.dokument, obciazenia: [] }, w.siatka, w.znajdz, []) });

const PODZIAL_SLUPA = 9;

const probkiBoku = (srodek: number, bokMm: number): number[] => Array.from({ length: PODZIAL_SLUPA }, (_, i) => srodek + ((i + 0.5) / PODZIAL_SLUPA - 0.5) * (bokMm / 1000));

function srodekOparcia(p: Plyta, { x, y, a, b }: Extract<PodporaPlyty, { rodzaj: 'slup' }>): Punkt[] {
  if (wBetonie(p, { x, y })) return [{ x, y }];
  const oparte = probkiBoku(x, a).flatMap((px) => probkiBoku(y, b).map((py) => ({ x: px, y: py }))).filter((q) => wBetonie(p, q));

  return oparte.length === 0 ? [] : [{ x: oparte.reduce((s, q) => s + q.x, 0) / oparte.length, y: oparte.reduce((s, q) => s + q.y, 0) / oparte.length }];
}

function czyStoi(p: Plyta, krawedzie: Krawedz[]): NiePoliczona | null {
  const [cx, cy] = [p.obrys.reduce((s, n) => s + n.x, 0) / p.obrys.length, p.obrys.reduce((s, n) => s + n.y, 0) / p.obrys.length];
  const R = Math.max(...p.obrys.map((n) => Math.hypot(n.x - cx, n.y - cy)));

  const blokady = p.podpory.flatMap((v): Blokada[] => {
    const w = (q: Punkt): Blokada => [1, (q.x - cx) / R, (q.y - cy) / R];

    const punkty = v.rodzaj === 'slup' ? srodekOparcia(p, v) : v.rodzaj === 'linia' ? [v.a, v.b] : (() => {
      const k = krawedzie.find((q) => q.id === v.krawedz)!;
      const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);

      return [od, dokad].map((s) => naKrawedzi(k, s));
    })();

    const [a, b] = punkty;
    const utwierdzenie: Blokada[] = v.rodzaj === 'krawedz' && v.obrot !== 'wolny' && a && b ? [[0, (b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y), -(b.x - a.x) / Math.hypot(b.x - a.x, b.y - a.y)]] : [];

    return [...(v.ugiecie === 'wolny' ? [] : punkty.map(w)), ...utwierdzenie];
  });

  if (ruchyBezOporu(blokady).length === 0) return null;

  return blad(p.podpory.length === 0 ? 'Płyta nie ma żadnej podpory.' : 'Płyta może się przechylić. Podeprzyj ją jeszcze w miejscu, które nie leży w jednej linii z pozostałymi.', 'podpory');
}

const NAJWIECEJ_PRZEJSC = 60;

/**
 * Płyta, która tylko leży: węzeł, który musiałby ją ciągnąć w dół, puszcza, a ten, w który by weszła, znowu trzyma. Cała płyta jest już sprowadzona
 * do ugięć na podporach, więc każde przejście to mały układ równań, a nie nowy rozkład.
 */
function kontakt({ rozklad }: PoliczonaPlyta, f: Float64Array): { ruch: Float64Array; uniesione: number[]; ustalone: boolean } {
  const { S, brzegowe } = rozklad;
  const m = brzegowe.length;
  const x = naBrzeg(rozklad, f);
  const sily = x.subarray(x.length - m);
  const ugiecia = new Float64Array(m);
  const uniesione = new Uint8Array(m);
  const prog = 1e-9 * f.reduce((s, v, i) => (i % 3 === 0 ? s + Math.abs(v) : s), 0);
  let ustalone = m === 0;

  for (let raz = 0; raz < NAJWIECEJ_PRZEJSC && !ustalone; raz++) {
    const wolne = [...uniesione.keys()].filter((i) => uniesione[i]);
    const K = new Float64Array(wolne.length ** 2);
    wolne.forEach((i, a) => wolne.forEach((j, b) => { K[a * wolne.length + b] = S[i * m + j]!; }));
    const u = rozwiazPelny(K, wolne.length, Float64Array.from(wolne, (i) => sily[i]!));

    if (!u) break;
    ugiecia.fill(0);
    wolne.forEach((i, a) => { ugiecia[i] = u[a]!; });
    ustalone = true;

    for (let i = 0; i < m; i++) {
      if (uniesione[i]) {
        if (ugiecia[i]! > 0) { uniesione[i] = 0; ustalone = false; }

        continue;
      }

      let ciagnie = -sily[i]!;

      for (const j of wolne) ciagnie += S[i * m + j]! * ugiecia[j]!;

      if (ciagnie > prog) { uniesione[i] = 1; ustalone = false; }
    }
  }

  sily.set(ugiecia);

  return { ruch: zBrzegu(rozklad, x), uniesione: Array.from(brzegowe).filter((_, i) => uniesione[i]).map((r) => r / 3), ustalone };
}

/** @param mnozniki przy każdym przypadku, w kolejności `dokument.przypadki` */
export function stanPlyty(w: PoliczonaPlyta, mnozniki: readonly number[]): StanPlyty {
  const { siatka } = w;
  const f = new Float64Array(RUCHOW * siatka.wierzcholki);
  w.obciazenia.forEach((o, i) => {
    const m = mnozniki[i]!;

    if (m !== 0) for (let j = 0; j < f.length; j++) f[j]! += m * o[j]!;
  });
  const skala = f.reduce((s, v, i) => (i % 3 === 0 ? s + Math.abs(v) : s), 0);
  const { ruch, uniesione, ustalone } = kontakt(w, f);
  const r = niezrownowazone(w.elementy, NA_ELEMENT, w.macierze, ruch, f);
  const { reakcje, naroza } = zbierzReakcje(w, ruch, r);
  const suma = f.reduce((s, v, i) => (i % 3 === 0 ? s + v : s), 0) - reakcje.reduce((s, v) => s + v.R, 0) - naroza.reduce((s, v) => s + v.R, 0);
  const wOsiach = wOsiachPlyty(ruch, w.os);

  return {
    ruch: wOsiach, momenty: momentyWWezlach(siatka, momentyElementow(siatka, w.sztywnosc, wOsiach), w.krawedzie), reakcje, naroza,
    uniesione, ustalone, niedokladnosc: skala > 0 ? Math.abs(suma) / skala : 0, ruchWOsiachWezlow: ruch,
  };
}

function zbierzReakcje(w: PoliczonaPlyta, ruch: Float64Array, r: Float64Array): Pick<StanPlyty, 'reakcje' | 'naroza'> {
  const { siatka: { x, y } } = w;
  // Moment skręcający wzdłuż podpartej krawędzi to to samo co para sił w sąsiednich węzłach (Thomson i Tait), więc przechodzi do reakcji.
  const wGore = new Map<number, number>();
  const dodaj = (v: number, R: number) => wGore.set(v, (wGore.get(v) ?? 0) + R);
  const sztywne = w.podpory.filter((v) => v.sztywnosc === Infinity && v.sztywnoscSredniej === null && v.boki.length > 0);

  for (const { boki } of sztywne) for (const v of new Set(boki.flatMap((b) => [b.a, b.b]))) if (!wGore.has(v)) dodaj(v, -r[3 * v]!);

  if (w.sztywnosc.S !== null) for (const { boki } of sztywne) {
    const dlugosc = new Map<number, number>();

    for (const b of boki) for (const v of [b.a, b.b]) dlugosc.set(v, (dlugosc.get(v) ?? 0) + (b.do - b.od) / 2);

    for (const b of boki) {
      const kat = katBoku(w.siatka, b);
      // Oddziaływanie skręcające na metr w obu końcach boku, w osi tego boku.
      const m = [b.a, b.b].map((v) => (r[3 * v + 1]! * Math.cos(w.os[v]! - kat) - r[3 * v + 2]! * Math.sin(w.os[v]! - kat)) / dlugosc.get(v)!);
      const para = (m[0]! + m[1]!) / 2;
      dodaj(b.a, -para);
      dodaj(b.b, para);
    }
  }

  const przyWezle = new Map<number, string[]>();

  for (const { boki, podpora } of sztywne) for (const v of new Set(boki.flatMap((b) => [b.a, b.b]))) przyWezle.set(v, [...(przyWezle.get(v) ?? []), podpora.id]);
  const zostaje = new Map(wGore);
  const oddane = new Set<number>();

  const reakcje = w.podpory.map(({ podpora, boki, udzial, sztywnoscSredniej, sztywnosc }): ReakcjaPlyty => {
    let zeSredniej = 0;

    for (const [v, c] of udzial) zeSredniej += c * ruch[3 * v]! * (sztywnoscSredniej ?? 0);

    if (podpora.rodzaj === 'slup') return { idPodpory: podpora.id, R: zeSredniej, miejsce: { x: podpora.x, y: podpora.y }, rozklad: null };
    const sily = new Map<number, number>();

    if (sztywnoscSredniej !== null) for (const [v, c] of udzial) sily.set(v, c * zeSredniej);
    else if (sztywnosc < Infinity) for (const b of boki) {
      const [l, ua, ub] = [b.do - b.od, ruch[3 * b.a]!, ruch[3 * b.b]!];
      sily.set(b.a, (sily.get(b.a) ?? 0) + (sztywnosc * l * (2 * ua + ub)) / 6);
      sily.set(b.b, (sily.get(b.b) ?? 0) + (sztywnosc * l * (ua + 2 * ub)) / 6);
    } else {
      // Na końcu podpory reakcja węzła to nacisk przedłużony z sąsiednich węzłów i siła skupiona, która zostaje w narożu.
      const zWezla = boki.flatMap((b, i) => (i === 0 ? [b.a, b.b] : [b.b]));
      const q = zWezla.map((v, i) => (oddane.has(v) ? 0 : wGore.get(v)!) / (((boki[i - 1]?.do ?? 0) - (boki[i - 1]?.od ?? 0) + (boki[i]?.do ?? 0) - (boki[i]?.od ?? 0)) / 2));
      zWezla.forEach((v, i) => {
        const koniec = i === 0 || i === zWezla.length - 1;
        let R = oddane.has(v) ? 0 : zostaje.get(v)!;

        if (koniec && boki.length > 3) {
          const [bok, k1, k2] = i === 0 ? [boki[0]!, 1, 2] : [boki.at(-1)!, i - 1, i - 2];
          const dalej = i === 0 ? boki[1]! : boki.at(-2)!;
          const [l1, l2] = [bok.do - bok.od, dalej.do - dalej.od];
          R = ((q[k1]! + ((q[k1]! - q[k2]!) * l1) / l2) * l1) / 2;
        } else if (koniec) R = 0;
        else oddane.add(v);
        sily.set(v, R);
        zostaje.set(v, zostaje.get(v)! - R);
      });
    }

    let [R, sx, sy] = [0, 0, 0];

    for (const [v, F] of sily) { R += F; sx += F * x[v]!; sy += F * y[v]!; }

    const srodek = boki.length > 0 ? { x: (x[boki[0]!.a]! + x[boki.at(-1)!.b]!) / 2, y: (y[boki[0]!.a]! + y[boki.at(-1)!.b]!) / 2 } : { x: 0, y: 0 };

    return { idPodpory: podpora.id, R, miejsce: Math.abs(R) > 1e-9 ? { x: sx / R, y: sy / R } : srodek, rozklad: boki.length > 0 ? bezZabkow(rozkladWzdluz(boki, (v) => sily.get(v) ?? 0, false)) : null };
  });

  const calosc = [...wGore.values()].reduce((s, v) => s + Math.abs(v), 0);
  const naroza = [...zostaje].filter(([, R]) => Math.abs(R) > 1e-9 * calosc).map(([v, R]) => ({ miejsce: { x: x[v]!, y: y[v]! }, R, podpory: przyWezle.get(v)! }));

  return { reakcje, naroza };
}
