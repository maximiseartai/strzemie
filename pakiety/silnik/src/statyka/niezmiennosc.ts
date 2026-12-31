/**
 * Czy belka w ogóle stoi. Przeguby dzielą ją na sztywne tarcze, a podpory i połączenia odbierają im ruchy. Jeżeli mimo to jakiś ruch
 * zostaje, układ jest geometrycznie zmienny. Gdy więzi jest przy tym dość, tylko źle stoją, nazywa się go chwiejnym.
 *
 * W belce prostej ruchy w poprzek i wzdłuż są niezależne, więc liczymy je osobno. Dzięki temu trzy przeguby na jednej prostej,
 * czyli klasyczny układ chwiejny, wychodzą same.
 */
import { zaokraglijX } from '../model.ts';
import { RODZAJE_PODPOR, sztywnosc, type Podpora, type PrzegubBelki } from '../podpory.ts';
import type { Projekt } from '../schemat.ts';
import { podporaWBok, type Plaszczyzna } from '../przekroj/kierunek.ts';
import { plKrotko } from '../zapis.ts';

type Belka = Pick<Projekt['belka'], 'dlugosc' | 'podpory' | 'przeguby'>;

/** Podpora i przegub w jednej płaszczyźnie zginania. */
interface WPlaszczyznie {
  L: number;
  podpory: { p: Podpora; x: number; przesuw: boolean; obrot: boolean }[];
  przeguby: { g: PrzegubBelki; x: number; pion: boolean; obrot: boolean }[];
}

const rzut = ({ dlugosc, podpory, przeguby = [] }: Belka, plaszczyzna: Plaszczyzna): WPlaszczyznie => ({
  L: zaokraglijX(dlugosc),
  podpory: podpory.map((p) => {
    const w = plaszczyzna === 'pion' ? { przesuw: p.wiezy.pion, obrot: p.wiezy.obrot } : podporaWBok(p);
    return { p, x: zaokraglijX(p.x), przesuw: sztywnosc(w.przesuw) > 0, obrot: sztywnosc(w.obrot) > 0 };
  }),
  przeguby: przeguby.filter((g) => g.zwalnia.pion || g.zwalnia.obrot).map((g) => ({ g, x: zaokraglijX(g.x), ...g.zwalnia })).sort((a, b) => a.x - b.x),
});

/** Ruch bez oporu: przesunięcie lewego końca i obrót każdej tarczy. */
type Ruch = Float64Array;

const kranceTarcz = ({ L, przeguby }: WPlaszczyznie): [number, number][] => {
  const granice = [0, ...przeguby.map((g) => g.x), L];
  return granice.slice(1).map((b, i) => [granice[i]!, b]);
};

/** Baza ruchów, których nic nie blokuje. Pusta = belka stoi. */
function wolneRuchy(b: WPlaszczyznie): Ruch[] {
  const tarcze = kranceTarcz(b);
  const n = 2 * tarcze.length;
  const wiersze: Float64Array[] = [];
  /** Ugięcie tarczy `k` w miejscu `x`, wszystko względem długości belki. */
  const przesuniecie = (wiersz: Float64Array, k: number, x: number, znak: number) => {
    wiersz[2 * k]! += znak;
    wiersz[2 * k + 1]! += (znak * (x - tarcze[k]![0])) / b.L;
  };
  for (const p of b.podpory) {
    // Podpora pod przegubem trzyma obie części, a że ugięcie mają tam wspólne, wystarczy jedna.
    const k = Math.max(0, tarcze.findIndex(([od, dokad]) => p.x >= od && p.x <= dokad));
    if (p.przesuw) { const w = new Float64Array(n); przesuniecie(w, k, p.x, 1); wiersze.push(w); }
    if (p.obrot) { const w = new Float64Array(n); w[2 * k + 1] = 1; wiersze.push(w); }
  }
  b.przeguby.forEach((g, k) => {
    if (!g.pion) { const w = new Float64Array(n); przesuniecie(w, k, g.x, 1); przesuniecie(w, k + 1, g.x, -1); wiersze.push(w); }
    if (!g.obrot) { const w = new Float64Array(n); w[2 * k + 1] = 1; w[2 * k + 3] = -1; wiersze.push(w); }
  });
  return jadro(wiersze, n);
}

/** Mniejsza liczba to zaokrąglenie. Położenia mają dokładność 1 µm, a belka najwyżej 60 m. */
const ZERO = 1e-10;

/** Rozwiązania układu jednorodnego: po jednym na każdą kolumnę, której nie da się wyznaczyć z pozostałych. */
export function jadro(wiersze: readonly Float64Array[], n: number): Float64Array[] {
  const m = wiersze.map((w) => w.slice());
  const glowne: number[] = [];
  let r = 0;
  for (let k = 0; k < n && r < m.length; k++) {
    let naj = r;
    for (let i = r + 1; i < m.length; i++) if (Math.abs(m[i]![k]!) > Math.abs(m[naj]![k]!)) naj = i;
    if (Math.abs(m[naj]![k]!) < ZERO) continue;
    [m[r], m[naj]] = [m[naj]!, m[r]!];
    const w = m[r]!;
    const c = w[k]!;
    for (let j = k; j < n; j++) w[j]! /= c;
    for (let i = 0; i < m.length; i++) {
      const q = m[i]![k]!;
      if (i === r || q === 0) continue;
      for (let j = k; j < n; j++) m[i]![j]! -= q * w[j]!;
    }
    glowne.push(k);
    r++;
  }
  return Array.from({ length: n }, (_, k) => k).filter((k) => !glowne.includes(k)).map((k) => {
    const v = new Float64Array(n);
    v[k] = 1;
    glowne.forEach((g, i) => { v[g] = -m[i]![k]!; });
    return v;
  });
}

/** Części belki połączone tak, że siła wzdłuż przechodzi z jednej na drugą, i to, czy którąś coś tam trzyma. */
export function czesciWzdluz({ dlugosc, podpory, przeguby = [] }: Belka): { od: number; do: number; trzymana: boolean }[] {
  const granice = [0, ...przeguby.filter((g) => g.zwalnia.wzdluz).map((g) => zaokraglijX(g.x)).sort((a, b) => a - b), zaokraglijX(dlugosc)];
  return granice.slice(1).map((dokad, i) => {
    const od = granice[i]!;
    return { od, do: dokad, trzymana: podpory.some((p) => sztywnosc(p.wiezy.wzdluz) > 0 && zaokraglijX(p.x) >= od && zaokraglijX(p.x) <= dokad) };
  });
}

export interface UkladStatyczny {
  /** Sztywne części, na które przeguby dzielą belkę. */
  tarcze: number;
  /** Więzi z podporami i między tarczami, licząc w płaszczyźnie pionowej. Sprężyna też jest więzią. */
  wiezi: number;
  /** Ruchy, których nic nie blokuje. Powyżej zera belka nie stoi. */
  wolneRuchy: number;
  /** Ile razy belka jest statycznie niewyznaczalna. Zero = reakcje wynikają z samej równowagi. */
  stopien: number;
}

/** Statyczna wyznaczalność i geometryczna niezmienność w płaszczyźnie pionowej, razem z przesuwem wzdłuż. */
export function ukladStatyczny({ belka }: Pick<Projekt, 'belka'>): UkladStatyczny {
  const przeguby = belka.przeguby ?? [];
  const ile = (...ruchy: boolean[]) => ruchy.filter(Boolean).length;
  const tarcze = przeguby.length + 1;
  const wiezi = belka.podpory.reduce((s, { wiezy: w }) => s + ile(...[w.pion, w.wzdluz, w.obrot].map((r) => sztywnosc(r) > 0)), 0)
    + przeguby.reduce((s, { zwalnia: z }) => s + 3 - ile(z.pion, z.wzdluz, z.obrot), 0);
  const wolne = wolneRuchy(rzut(belka, 'pion')).length + czesciWzdluz(belka).filter((c) => !c.trzymana).length;
  return { tarcze, wiezi, wolneRuchy: wolne, stopien: wiezi - 3 * tarcze + wolne };
}

/** Jedna zmiana podpór albo przegubów, która coś belce zabiera. */
export type ZmianaUkladu =
  | { co: 'dodajPodpore'; x: number }
  | { co: 'zablokuj'; idPodpory: string; ruch: 'pion' | 'wzdluz' | 'bok' }
  | { co: 'utwierdz'; idPodpory: string }
  | { co: 'usunPrzegub'; idPrzegubu: string }
  /** Strop albo inny element trzyma belkę z boku na całej długości. */
  | { co: 'stezZBoku' };

/** Nowa podpora trzyma tylko w pionie, więc niczego poza tym w belce nie zmienia. */
export const nowaPodpora = (id: string, x: number): Podpora =>
  ({ id, x, wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 });

export function zmienUklad<T extends Projekt['belka'] | Belka>(belka: T, zmiany: readonly ZmianaUkladu[]): T {
  return zmiany.reduce((b, z): T => {
    const podpory = (id: string, f: (p: Podpora) => Podpora) => ({ ...b, podpory: b.podpory.map((p) => (p.id === id ? f(p) : p)) });
    switch (z.co) {
      case 'dodajPodpore': {
        const zajete = new Set(b.podpory.map((p) => p.id));
        let nr = 1;
        while (zajete.has(`nowa-${nr}`)) nr++;
        return { ...b, podpory: [...b.podpory, nowaPodpora(`nowa-${nr}`, z.x)] };
      }
      case 'zablokuj': return podpory(z.idPodpory, (p) => (z.ruch === 'bok'
        ? { ...p, wBok: { ...podporaWBok(p), przesuw: 'zablokowany' } } : { ...p, wiezy: { ...p.wiezy, [z.ruch]: 'zablokowany' } }));
      case 'utwierdz': return podpory(z.idPodpory, (p) => ({ ...p, wiezy: { ...p.wiezy, obrot: 'zablokowany' }, ...(p.wBok && { wBok: { ...p.wBok, obrot: 'zablokowany' } }) }));
      case 'usunPrzegub': return { ...b, przeguby: (b.przeguby ?? []).filter((g) => g.id !== z.idPrzegubu) };
      case 'stezZBoku': return { ...b, stezonaZBoku: true };
      default: return z satisfies never;
    }
  }, belka);
}

/** Belka, która nie stoi. */
export interface UkladZmienny {
  /** Więzi jest dość, ale źle stoją. */
  chwiejny: boolean;
  /** Część belki, która się rusza, m. */
  od: number;
  do: number;
  opis: string;
  kierunek: Plaszczyzna | 'wzdluz';
  /**
   * Jak ruszają się sztywne części: przesunięcie lewego końca i przyrost na metr. Największe przesunięcie w całej belce to 1,
   * dodatnie w dół, w bok ku patrzącemu albo wzdłuż w prawo.
   */
  ruch: { od: number; do: number; przesuniecie: number; przyrost: number }[];
  /** Zestawy zmian. Każdy z nich sam wystarcza, żeby belka stanęła. Pusta lista = potrzeba więcej zmian, niż program umie doradzić. */
  poprawki: ZmianaUkladu[][];
}

const m = (v: number): string => plKrotko(v, 3);
const GDZIE: Record<Plaszczyzna, string> = { pion: 'w pionie', bok: 'w bok' };
/** Tyle podpór przyjmuje projekt. */
const NAJWIECEJ_PODPOR = 8;
const naCentymetr = (x: number): number => Math.round(x * 100) / 100;

/** Pierwszy z wolnych ruchów, z największym przesunięciem równym 1. */
function ksztaltRuchu(b: WPlaszczyznie, ruch: Ruch): UkladZmienny['ruch'] {
  const tarcze = kranceTarcz(b).map(([od, dokad], k) => ({ od, do: dokad, przesuniecie: ruch[2 * k]!, przyrost: ruch[2 * k + 1]! / b.L }));
  const naj = tarcze.flatMap((t) => [t.przesuniecie, t.przesuniecie + t.przyrost * (t.do - t.od)]).reduce((a, v) => (Math.abs(v) > Math.abs(a) + ZERO ? v : a), 0);
  // Dodane zero zamienia -0 na 0.
  return tarcze.map((t) => ({ ...t, przesuniecie: t.przesuniecie / naj + 0, przyrost: t.przyrost / naj + 0 }));
}

/** Miejsca na nową podporę, od tego, w którym belka rusza się najmocniej. Tam podpora na pewno coś zatrzyma. */
function miejscaPodpory(belka: Belka, b: WPlaszczyznie): number[] {
  const [ruch] = wolneRuchy(b);
  if (!ruch || belka.podpory.length >= NAJWIECEJ_PODPOR) return [];
  const zajete = [...belka.podpory.map((p) => p.x), ...b.przeguby.filter((g) => g.pion).map((g) => g.x)];
  return ksztaltRuchu(b, ruch).flatMap(({ od, do: dokad, przesuniecie, przyrost }) => [0, 0.5, 1].map((u) => {
    const x = naCentymetr(od + (dokad - od) * u);
    return { x, w: Math.abs(przesuniecie + przyrost * (x - od)) };
  })).filter(({ x, w }) => w > ZERO && zajete.every((z) => Math.abs(z - x) > 0.05)).sort((p, q) => q.w - p.w).map(({ x }) => x);
}

/** Zestawy zmian, po których w tej płaszczyźnie nic się już nie rusza. */
function poprawkiZginania(belka: Belka, b: WPlaszczyznie, plaszczyzna: Plaszczyzna): ZmianaUkladu[][] {
  const pomaga = (...zmiany: ZmianaUkladu[]) => wolneRuchy(rzut(zmienUklad(belka, zmiany), plaszczyzna)).length === 0;
  const wynik: ZmianaUkladu[][] = [];
  const x = miejscaPodpory(belka, b).find((v) => pomaga({ co: 'dodajPodpore', x: v }));
  if (x !== undefined) wynik.push([{ co: 'dodajPodpore', x }]);
  for (const { p, x: xPodpory, przesuw, obrot } of b.podpory) {
    // Podpora pod przegubem nie może trzymać obrotu, bo nie wiadomo, której części.
    const podPrzegubem = b.przeguby.some((g) => g.x === xPodpory);
    const blokada: ZmianaUkladu = { co: 'zablokuj', idPodpory: p.id, ruch: plaszczyzna };
    if (!przesuw && pomaga(blokada)) { wynik.push([blokada]); break; }
    if (przesuw && !obrot && !podPrzegubem && pomaga({ co: 'utwierdz', idPodpory: p.id })) { wynik.push([{ co: 'utwierdz', idPodpory: p.id }]); break; }
  }
  const zbedny = b.przeguby.find(({ g }) => pomaga({ co: 'usunPrzegub', idPrzegubu: g.id }));
  if (zbedny) wynik.push([{ co: 'usunPrzegub', idPrzegubu: zbedny.g.id }]);
  if (wynik.length > 0) return wynik;
  // Jedna zmiana nie wystarcza, więc podpory dochodzą po kolei tam, gdzie po poprzedniej rusza się najmocniej.
  const razem: ZmianaUkladu[] = [];
  for (let teraz = belka; ;) {
    const [nastepne] = miejscaPodpory(teraz, rzut(teraz, plaszczyzna));
    if (nastepne === undefined) return [];
    razem.push({ co: 'dodajPodpore', x: nastepne });
    teraz = zmienUklad(belka, razem);
    if (wolneRuchy(rzut(teraz, plaszczyzna)).length === 0) return [razem];
  }
}

function rada(z: ZmianaUkladu, belka: Belka, cala: boolean, plaszczyzna: Plaszczyzna): string {
  switch (z.co) {
    case 'dodajPodpore': return cala ? 'dodaj jeszcze jedną podporę' : 'dodaj podporę w tej części';
    case 'zablokuj': return `zablokuj przesuw ${GDZIE[plaszczyzna]} na podporze ${z.idPodpory}`;
    case 'utwierdz': return `zmień podporę ${z.idPodpory} na utwierdzenie`;
    case 'usunPrzegub': return `usuń przegub w x = ${m(belka.przeguby!.find((g) => g.id === z.idPrzegubu)!.x)} m`;
    case 'stezZBoku': return 'zaznacz, że belkę trzyma z boku strop';
    default: return z satisfies never;
  }
}

/** null = belka stoi. W przeciwnym razie co się ruszy i jak temu zaradzić. */
export function znajdzMechanizm(belka: Belka, plaszczyzna: Plaszczyzna): UkladZmienny | null {
  const b = rzut(belka, plaszczyzna);
  const ruchy = wolneRuchy(b);
  const [wolny] = ruchy;
  if (!wolny) return null;
  const ruch = ksztaltRuchu(b, wolny);
  const rusza = ruch.map((t) => Math.abs(t.przesuniecie) > ZERO || Math.abs(t.przyrost) > ZERO);
  const pierwsza = rusza.indexOf(true);
  let ostatnia = pierwsza;
  while (rusza[ostatnia + 1]) ostatnia++;
  const [od, dokad] = [ruch[pierwsza]!.od, ruch[ostatnia]!.do];
  const cala = od === 0 && dokad === b.L;
  const obraca = ruch.some((t) => Math.abs(t.przyrost) > ZERO);

  const poprawki = poprawkiZginania(belka, b, plaszczyzna);
  const { tarcze: ileTarcz, wiezi } = ukladStatyczny({ belka });
  const chwiejny = plaszczyzna === 'pion' && b.przeguby.length > 0 && wiezi >= 3 * ileTarcz;
  const co = cala ? 'Belka' : `Część belki od ${m(od)} do ${m(dokad)} m`;
  const przyczyna = chwiejny ? 'Więzi jest dość, ale źle stoją, więc układ jest chwiejny.'
    : ruchy.length > 1 ? `Układ jest geometrycznie zmienny: brakuje mu ${ruchy.length} więzi.` : 'Układ jest geometrycznie zmienny: brakuje mu jednej więzi.';
  const rady = poprawki.flatMap((z) => (z.length === 1 ? [rada(z[0]!, belka, cala, plaszczyzna)] : []));
  if (rady.length === 0) rady.push('dodaj podpory albo usuń część przegubów');
  const zdanie = rady.length > 1 ? `${rady.slice(0, -1).join(', ')} albo ${rady.at(-1)}` : rady[0]!;
  return {
    chwiejny, od, do: dokad, kierunek: plaszczyzna, ruch,
    poprawki: plaszczyzna === 'bok' ? [...poprawki, [{ co: 'stezZBoku' }]] : poprawki,
    opis: `${co} ${obraca ? 'obróci się' : 'przesunie się'}${plaszczyzna === 'bok' || !obraca ? ` ${GDZIE[plaszczyzna]}` : ''} pod obciążeniem. ${przyczyna} ${zdanie[0]!.toUpperCase()}${zdanie.slice(1)}.`,
  };
}

/** Część belki, której nic nie trzyma wzdłuż, gdy coś ją popycha. null = wszystkie są trzymane. */
export function znajdzLuznaCzesc(belka: Belka): UkladZmienny | null {
  const czesci = czesciWzdluz(belka);
  const luzne = czesci.filter((c) => !c.trzymana);
  const [luzna] = luzne;
  if (!luzna) return null;
  const { od, do: dokad } = luzna;
  const rozciecia = (belka.przeguby ?? []).filter((g) => g.zwalnia.wzdluz);
  const podLuzna = luzne.map((c) => belka.podpory.find((p) => p.x >= c.od && p.x <= c.do && rozciecia.every((g) => zaokraglijX(g.x) !== zaokraglijX(p.x))));
  const kandydaci: ZmianaUkladu[][] = [
    podLuzna.flatMap((p): ZmianaUkladu[] => (p ? [{ co: 'zablokuj', idPodpory: p.id, ruch: 'wzdluz' }] : [])),
    ...rozciecia.map((g): ZmianaUkladu[] => [{ co: 'usunPrzegub', idPrzegubu: g.id }]),
  ];
  return {
    chwiejny: false, od, do: dokad, kierunek: 'wzdluz',
    ruch: czesci.map((c) => ({ od: c.od, do: c.do, przesuniecie: c === luzna ? 1 : 0, przyrost: 0 })),
    poprawki: kandydaci.filter((z) => czesciWzdluz(zmienUklad(belka, z)).every((c) => c.trzymana)).slice(0, 2),
    opis: belka.podpory.every((p) => sztywnosc(p.wiezy.wzdluz) === 0)
      ? 'Belka przesunie się wzdłuż, bo żadna podpora jej tam nie trzyma. Zaznacz przy jednej z podpór, że trzyma belkę wzdłuż.'
      : `Część belki od ${m(od)} do ${m(dokad)} m przesunie się wzdłuż, bo przegub jej nie trzyma, a żadna podpora pod nią też nie. Zmień tam jedną podporę na nieprzesuwną albo wybierz przegub, który nie puszcza wzdłuż.`,
  };
}
