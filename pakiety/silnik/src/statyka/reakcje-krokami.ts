/**
 * Reakcje krok po kroku, tak jak liczy się je na kartce: stopień statycznej niewyznaczalności, a potem po jednym równaniu równowagi
 * na każdą niewiadomą. Działa dla obciążeń jak położone.
 *
 * Belka z przegubami to kilka sztywnych części. Zaczynamy od tej, która ma dwie niewiadome, bo tyle równań daje w pionie jedna część.
 * Siła, którą przegub przekazuje dalej, staje się wtedy znanym obciążeniem sąsiedniej. W układzie statycznie wyznaczalnym taka część zawsze
 * się znajdzie: niewiadomych jest razem dwa razy tyle co części, a wspólnych dla dwóch części najwyżej o jedną mniej niż części.
 */
import { zaokraglijX, type Model } from '../model.ts';
import { trzyma } from '../podpory.ts';
import { pl, texKrotko as t } from '../sgn/wspolne.ts';
import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import type { Reakcja } from '../wyniki.ts';
import { obciazeniaPolozone, type ObciazenieProste } from './belka.ts';
import { podzialZginania } from './uklad.ts';

export interface UkladKrokami {
  /** n = r - 3 - p, gdzie r to reakcje podpór, a p to ruchy, które puszczają przeguby. */
  wyznaczalnosc: Krok;
  /** Ile razy belka jest statycznie niewyznaczalna: razem, w pionie i wzdłuż. Ujemne wzdłuż = nic jej tam nie trzyma. */
  stopien: number;
  wPionie: number;
  wzdluz: number;
  /** Jednym zdaniem, skąd program bierze to, czego nie daje sama równowaga. null = daje wszystko. */
  metoda: string | null;
  /** Równania, z których po kolei wychodzą reakcje. Puste, gdy sama równowaga nie wystarcza. */
  kroki: Krok[];
  /** Równania, które z gotowych reakcji muszą dać zero. */
  sprawdzenie: Krok[];
}

/** Siła w górę albo moment zgodny z zegarem, działający na jedną część belki. */
interface Skutek {
  typ: 'sila' | 'moment';
  x: number;
  /** Wartość ze znakiem: siła dodatnia w górę, moment dodatni zgodnie z zegarem. */
  wartosc: number;
}

interface Niewiadoma {
  symbol: string;
  nazwa: string;
  opis: string;
  typ: Skutek['typ'];
  x: number;
}

interface Czesc {
  od: number;
  do: number;
  obciazenia: Skutek[];
  /** `znak` = -1, gdy na tę część działa przeciwnie, niż wynosi jej znak. Tak jest z siłą w przegubie po lewej jego stronie. */
  niewiadome: { n: Niewiadoma; znak: 1 | -1 }[];
}

const indeks = (id: string): string => id.replace(/[^\p{L}\p{N}]/gu, '');
const metry = (x: number): string => `${pl(x, 2)} m`;

export function ukladKrokami(model: Model, reakcje: readonly Reakcja[]): UkladKrokami {
  const { podpory, przeguby = [] } = model.projekt.belka;
  const ile = (...ruchy: boolean[]) => ruchy.filter(Boolean).length;
  const suma = <T>(lista: readonly T[], f: (v: T) => number) => lista.reduce((s, v) => s + f(v), 0);
  const wPionie = suma(podpory, ({ wiezy: w }) => ile(trzyma(w.pion), trzyma(w.obrot))) - suma(przeguby, ({ zwalnia: z }) => ile(z.pion, z.obrot)) - 2;
  const wzdluz = suma(podpory, ({ wiezy: w }) => ile(trzyma(w.wzdluz))) - suma(przeguby, ({ zwalnia: z }) => ile(z.wzdluz)) - 1;
  const obciazenia = obciazeniaPolozone(model);
  const { czesci, punkty } = podzielNaCzesci(model, obciazenia);
  const kroki = wPionie === 0 ? [...zRownowagi(czesci, punkty), ...(wzdluz === 0 ? wzdluzBelki(model, obciazenia) : [])] : [];
  const r = suma(podpory, ({ wiezy: w }) => ile(trzyma(w.pion), trzyma(w.wzdluz), trzyma(w.obrot)));
  const p = suma(przeguby, ({ zwalnia: z }) => ile(z.pion, z.wzdluz, z.obrot));
  const stopien = wPionie + wzdluz;
  return {
    wyznaczalnosc: {
      symbol: 'n', ...Z_MECHANIKI, jednostka: '', wynik: stopien,
      nazwa: wzdluz < 0 ? 'Belka może się przesunąć wzdłuż' : stopien === 0 ? 'Statycznie wyznaczalna' : `Statycznie niewyznaczalna, ${stopien} ${stopien === 1 ? 'raz' : 'razy'}`,
      opis: `Stopień statycznej niewyznaczalności n: liczba reakcji r minus trzy równania równowagi, minus liczba ruchów p, które puszczają przeguby. ${
        wzdluz < 0 ? 'Żadna podpora nie trzyma belki wzdłuż, ale obciążenia pionowe jej tam nie pchają.' : stopien === 0 ? 'Zero znaczy, że reakcje wynikają z samej równowagi.' : 'Tyle reakcji nie wynika z samej równowagi.'}`,
      wzor: 'n = r - 3 - p', podstawienie: `${r} - 3 - ${p}`,
    },
    stopien, wPionie, wzdluz, kroki, metoda: metoda(model, wPionie, wzdluz),
    sprawdzenie: sprawdz(czesci, punkty, reakcje, model),
  };
}

function metoda(model: Model, wPionie: number, wzdluz: number): string | null {
  if (wPionie > 0) {
    const podzial = podzialZginania(model);
    return podzial.ok && podzial.wartosc.ogolny
      ? 'Sama równowaga nie wystarcza. Program rozwiązuje jeden układ równań na momenty i ugięcia końców wszystkich odcinków, ze stałym EI, jak w betonie bez rys.'
      : 'Sama równowaga nie wystarcza. Program liczy metodą sił, równaniem trzech momentów: niewiadome to momenty nad podporami, a EI jest stałe, jak w betonie bez rys.';
  }
  return wzdluz > 0 ? 'W pionie wystarcza sama równowaga. Wzdłuż belkę trzyma więcej podpór, niż trzeba, więc siła pozioma zależy też od temperatury i sztywności.' : null;
}

/** Nazwane miejsca, względem których pisze się równania momentów. */
type Punkty = ReadonlyMap<number, string>;

function podzielNaCzesci(model: Model, obciazenia: readonly ObciazenieProste[]): { czesci: Czesc[]; punkty: Punkty } {
  const { podpory, przeguby = [] } = model.projekt.belka;
  const L = model.x[model.x.length - 1]!;
  const ciecia = przeguby.filter((g) => g.zwalnia.pion || g.zwalnia.obrot).map((g) => ({ ...g, x: zaokraglijX(g.x) })).sort((a, b) => a.x - b.x);
  const granice = [0, ...ciecia.map((g) => g.x), L];
  const czesci = granice.slice(1).map((dokad, i): Czesc => ({ od: granice[i]!, do: dokad, obciazenia: [], niewiadome: [] }));
  const punkty = new Map<number, string>();

  // Podpora pod przegubem trzyma obie części, więc wystarczy zapisać ją przy jednej.
  for (const p of [...podpory].sort((a, b) => a.x - b.x)) {
    const x = zaokraglijX(p.x);
    const czesc = czesci.find((c) => x >= c.od && x <= c.do)!;
    const nr = indeks(p.id);
    punkty.set(x, nr);
    if (trzyma(p.wiezy.pion)) {
      czesc.niewiadome.push({ znak: 1, n: { symbol: `R_{${nr}}`, nazwa: `Reakcja ${p.id}`, opis: `Siła, którą podpora ${p.id} podpiera belkę. Dodatnia w górę.`, typ: 'sila', x } });
    }
    if (trzyma(p.wiezy.obrot)) {
      czesc.niewiadome.push({ znak: 1, n: { symbol: `M_{${nr}}`, nazwa: `Moment podpory ${p.id}`, opis: `Moment, którym podpora ${p.id} nie daje się belce obrócić. Dodatni zgodnie z ruchem wskazówek zegara.`, typ: 'moment', x } });
    }
  }
  ciecia.forEach((g, i) => {
    const nr = `p${i + 1}`;
    if (!punkty.has(g.x)) punkty.set(g.x, nr);
    const wspolna = (n: Niewiadoma) => {
      czesci[i]!.niewiadome.push({ n, znak: -1 });
      czesci[i + 1]!.niewiadome.push({ n, znak: 1 });
    };
    if (!g.zwalnia.pion) wspolna({ symbol: `V_{${nr}}`, nazwa: 'Siła w przegubie', opis: `Siła, którą lewa część belki podpiera prawą w x = ${metry(g.x)}. Na lewą działa w dół.`, typ: 'sila', x: g.x });
    if (!g.zwalnia.obrot) wspolna({ symbol: `M_{${nr}}`, nazwa: 'Moment w łyżwie', opis: `Moment, który przechodzi przez łyżwę w x = ${metry(g.x)}. Dodatni rozciąga dół.`, typ: 'moment', x: g.x });
  });

  for (const o of obciazenia) {
    if (o.kierunek !== 'pion') continue;
    if ('x' in o) {
      // Obciążenie w samym przegubie działa na część po jego prawej, tak jak w silniku.
      const czesc = czesci.findLast((c) => o.x >= c.od)!;
      czesc.obciazenia.push(o.typ === 'sila' ? { typ: 'sila', x: o.x, wartosc: -o.wartosc } : { typ: 'moment', x: o.x, wartosc: o.wartosc });
      continue;
    }
    const k = (o.q2 - o.q1) / (o.x2 - o.x1);
    for (const c of czesci) {
      const [od, dokad] = [Math.max(o.x1, c.od), Math.min(o.x2, c.do)];
      if (od >= dokad) continue;
      const [a, b, dl] = [o.q1 + k * (od - o.x1), o.q1 + k * (dokad - o.x1), dokad - od];
      const Q = ((a + b) * dl) / 2;
      if (o.typ === 'momentRozlozony') c.obciazenia.push({ typ: 'moment', x: od, wartosc: Q });
      else if (Math.abs(a + b) > 1e-9 * Math.max(Math.abs(a), Math.abs(b))) c.obciazenia.push({ typ: 'sila', x: od + (dl * (a + 2 * b)) / (3 * (a + b)), wartosc: -Q });
      // Dwa przeciwne trójkąty znoszą się w sumie i zostawiają samą parę sił.
      else c.obciazenia.push({ typ: 'moment', x: od, wartosc: ((b - a) * dl * dl) / 12 });
    }
  }
  return { czesci: czesci.map((c) => ({ ...c, obciazenia: polacz(c.obciazenia) })), punkty };
}

/** Obciążenia o wspólnej wypadkowej w jednym miejscu, na przykład ciężar własny i użytkowe na całej belce, to jeden wyraz. */
function polacz(lista: readonly Skutek[]): Skutek[] {
  const wynik: Skutek[] = [];
  for (const s of lista) {
    const taki = wynik.find((w) => w.typ === s.typ && (s.typ === 'moment' || Math.abs(w.x - s.x) < 1e-9));
    if (taki) taki.wartosc += s.wartosc;
    else wynik.push({ ...s });
  }
  return wynik;
}

/** Udział działania w równaniu: w sumie sił jego wartość, w sumie momentów względem `c` wartość razy ramię. */
const wspolczynnik = (s: Pick<Skutek, 'typ' | 'x'>, c: number | null): number => (c === null ? (s.typ === 'sila' ? 1 : 0) : s.typ === 'moment' ? 1 : c - s.x);

type Wyraz = { symbol: string | null; wartosc: number; ramie: number | null; razem: number };

function wyraz(s: Skutek, symbol: string | null, c: number | null): Wyraz {
  return { symbol, wartosc: s.wartosc, ramie: c === null || s.typ === 'moment' ? null : c - s.x, razem: s.wartosc * wspolczynnik(s, c) };
}

/** Lewa strona równania w LaTeX-u. `znak` odwraca całość, żeby zaczynała się od plusa. */
function zapisz(wyrazy: readonly Wyraz[], znak: number): string {
  return wyrazy.map(({ symbol, wartosc, ramie }, i) => {
    const z = Math.sign((symbol === null ? wartosc : 1) * (ramie ?? 1)) * znak * (symbol === null ? 1 : Math.sign(wartosc));
    const co = symbol ?? t(Math.abs(wartosc));
    return `${z < 0 ? (i === 0 ? '-' : ' - ') : i === 0 ? '' : ' + '}${co}${ramie === null ? '' : String.raw` \cdot ${t(Math.abs(ramie), 3)}`}`;
  }).join('');
}

const znaczacy = (w: Wyraz): boolean => Math.abs(w.razem) > 1e-9;

function zRownowagi(czesci: readonly Czesc[], punkty: Punkty): Krok[] {
  const znane = new Map<string, number>();
  const kroki: Krok[] = [];
  const zostaly = [...czesci];
  while (zostaly.length > 0) {
    const nr = zostaly.findIndex((c) => c.niewiadome.filter(({ n }) => !znane.has(n.symbol)).length <= 2);
    if (nr < 0) return [];
    const [czesc] = zostaly.splice(nr, 1);
    const szukane = czesc!.niewiadome.filter(({ n }) => !znane.has(n.symbol));
    // Siła obok momentu wychodzi z sumy sił. Dwie siły wychodzą z sum momentów, każda względem miejsca, w którym działa druga.
    const zMomentem = szukane.some(({ n }) => n.typ === 'moment');
    for (const { n, znak } of szukane.toSorted((a, b) => Number(a.n.typ === 'moment') - Number(b.n.typ === 'moment'))) {
      const druga = szukane.find((q) => q.n !== n);
      const c = n.typ === 'moment' ? n.x : zMomentem || !druga ? null : druga.n.x;
      const przy = znak * wspolczynnik(n, c);
      const reszta = [
        ...czesc!.niewiadome.flatMap(({ n: q, znak: z }) => (znane.has(q.symbol) ? [wyraz({ ...q, wartosc: z * znane.get(q.symbol)! }, null, c)] : [])),
        ...czesc!.obciazenia.map((o) => wyraz(o, null, c)),
      ].filter(znaczacy);
      const wynik = -reszta.reduce((s, w) => s + w.razem, 0) / przy;
      znane.set(n.symbol, wynik);
      const szukany: Wyraz = { ...wyraz({ ...n, wartosc: znak }, n.symbol, c), razem: przy };
      kroki.push({
        symbol: n.symbol, nazwa: n.nazwa, opis: n.opis, ...Z_MECHANIKI, jednostka: n.typ === 'sila' ? 'kN' : 'kNm', wynik: czysty(wynik, reszta),
        wzor: `${rownanie(c, punkty)}${czesci.length > 1 ? String.raw`,\quad ${t(czesc!.od, 3)} \le x \le ${t(czesc!.do, 3)}` : ''}`,
        podstawienie: `${zapisz([szukany, ...reszta], Math.sign(przy))} = 0`,
      });
    }
  }
  return kroki;
}

const rownanie = (c: number | null, punkty: Punkty): string => (c === null ? String.raw`\sum Y = 0` : String.raw`\sum M_{${punkty.get(c) ?? t(c)}} = 0`);

/** Reszta z odejmowania równych liczb to zero. */
const czysty = (v: number, wyrazy: readonly Wyraz[]): number => (Math.abs(v) <= 1e-9 * wyrazy.reduce((s, w) => Math.max(s, Math.abs(w.razem)), 1) ? 0 : v);

function wzdluzBelki(model: Model, obciazenia: readonly ObciazenieProste[]): Krok[] {
  const { podpory, przeguby = [] } = model.projekt.belka;
  const granice = [0, ...przeguby.filter((g) => g.zwalnia.wzdluz).map((g) => zaokraglijX(g.x)).sort((a, b) => a - b), model.x[model.x.length - 1]!];
  return granice.slice(1).flatMap((dokad, i): Krok[] => {
    const od = granice[i]!;
    const p = podpory.find((q) => trzyma(q.wiezy.wzdluz) && zaokraglijX(q.x) >= od && zaokraglijX(q.x) <= dokad);
    if (!p) return [];
    const sily = obciazenia.flatMap((o): Wyraz[] => {
      if (o.kierunek !== 'wzdluz') return [];
      const ostatnia = i === granice.length - 2;
      if ('x' in o) return o.x >= od && (o.x < dokad || ostatnia) ? [wyraz({ typ: 'sila', x: o.x, wartosc: -o.wartosc }, null, null)] : [];
      const [a, b] = [Math.max(o.x1, od), Math.min(o.x2, dokad)];
      const q = (x: number) => o.q1 + ((o.q2 - o.q1) * (x - o.x1)) / (o.x2 - o.x1);
      return a < b ? [wyraz({ typ: 'sila', x: a, wartosc: (-(q(a) + q(b)) * (b - a)) / 2 }, null, null)] : [];
    }).filter(znaczacy);
    const symbol = `H_{${indeks(p.id)}}`;
    return [{
      symbol, nazwa: `Reakcja pozioma ${p.id}`, opis: `Siła, którą podpora ${p.id} trzyma belkę wzdłuż. Dodatnia w lewo, czyli przeciw sile pchającej w prawo.`,
      ...Z_MECHANIKI, jednostka: 'kN', wynik: czysty(-sily.reduce((s, w) => s + w.razem, 0), sily),
      wzor: String.raw`\sum X = 0`, podstawienie: `${zapisz([{ symbol, wartosc: 1, ramie: null, razem: 1 }, ...sily], 1)} = 0`,
    }];
  });
}

/** Cała belka, a przy przegubach także część na lewo od każdego z nich, bo tam moment albo siła poprzeczna jest zerem. */
function sprawdz(czesci: readonly Czesc[], punkty: Punkty, reakcje: readonly Reakcja[], model: Model): Krok[] {
  const podpory = model.projekt.belka.podpory.flatMap((p, i): Skutek[] => {
    const [x, r] = [zaokraglijX(p.x), reakcje[i]!];
    return [...(trzyma(p.wiezy.pion) ? [{ typ: 'sila' as const, x, wartosc: r.R }] : []), ...(trzyma(p.wiezy.obrot) ? [{ typ: 'moment' as const, x, wartosc: r.M }] : [])];
  });
  const krok = (nazwa: string, opis: string, dokad: number, c: number | null, ile: readonly Czesc[]): Krok => {
    const wyrazy = [...podpory.filter((s) => s.x <= dokad), ...ile.flatMap((q) => q.obciazenia)].map((s) => wyraz(s, null, c)).filter(znaczacy);
    const wzor = rownanie(c, punkty);
    return {
      symbol: wzor.replace(/ = 0$/, ''), nazwa, opis, ...Z_MECHANIKI, jednostka: c === null ? 'kN' : 'kNm',
      wzor: ile.length < czesci.length ? String.raw`${wzor},\quad x \le ${t(dokad, 3)}` : wzor,
      podstawienie: wyrazy.length === 0 ? '0' : zapisz(wyrazy, 1), wynik: czysty(wyrazy.reduce((s, w) => s + w.razem, 0), wyrazy),
    };
  };
  const L = czesci.at(-1)!.do;
  const srodek = podpory.find((s) => s.typ === 'sila')?.x ?? 0;
  return [
    krok('Suma sił w pionie', 'Reakcje w górę i obciążenia w dół muszą się znosić, inaczej belka by odjechała.', L, null, czesci),
    krok('Suma momentów', 'Momenty wszystkich sił względem jednego punktu muszą się znosić, inaczej belka by się obróciła.', L, srodek, czesci),
    ...(model.projekt.belka.przeguby ?? []).map((g) => ({ ...g, x: zaokraglijX(g.x) })).sort((a, b) => a.x - b.x).flatMap((g): Krok[] => {
      const lewe = czesci.filter((q) => q.do <= g.x);
      if (lewe.length === 0) return [];
      return [
        ...(g.zwalnia.obrot ? [krok('Moment w przegubie', 'Przegub nie przenosi momentu, więc momenty sił z jednej jego strony muszą się znosić.', g.x, g.x, lewe)] : []),
        ...(g.zwalnia.pion ? [krok('Siła w łyżwie', 'Łyżwa nie przenosi siły poprzecznej, więc siły z jednej jej strony muszą się znosić.', g.x, null, lewe)] : []),
      ];
    }),
  ];
}
