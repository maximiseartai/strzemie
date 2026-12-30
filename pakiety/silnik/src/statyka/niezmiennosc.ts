/**
 * Czy belka w ogóle stoi. Przeguby dzielą ją na sztywne tarcze, a podpory i połączenia odbierają im ruchy. Jeżeli mimo to jakiś ruch
 * zostaje, układ jest geometrycznie zmienny. Gdy więzi jest przy tym dość, tylko źle stoją, nazywa się go chwiejnym.
 *
 * W belce prostej ruchy w poprzek i wzdłuż są niezależne, więc liczymy je osobno. Dzięki temu trzy przeguby na jednej prostej,
 * czyli klasyczny układ chwiejny, wychodzą same.
 */
import { zaokraglijX } from '../model.ts';
import { sztywnosc, type Podpora, type PrzegubBelki } from '../podpory.ts';
import type { Projekt } from '../schemat.ts';
import { podporaWBok, type Plaszczyzna } from '../przekroj/kierunek.ts';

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

export interface Mechanizm {
  /** Więzi jest dość, ale źle stoją. */
  chwiejny: boolean;
  /** Część belki, która się rusza, m. */
  od: number;
  do: number;
  opis: string;
}

const m = (v: number): string => String(Math.round(v * 1000) / 1000).replace('.', ',');
const GDZIE: Record<Plaszczyzna, string> = { pion: 'w pionie', bok: 'w bok' };

/** null = belka stoi. W przeciwnym razie co się ruszy i jak temu zaradzić. */
export function znajdzMechanizm(belka: Belka, plaszczyzna: Plaszczyzna): Mechanizm | null {
  const b = rzut(belka, plaszczyzna);
  const ruchy = wolneRuchy(b);
  const [ruch] = ruchy;
  if (!ruch) return null;
  const tarcze = kranceTarcz(b);
  const rusza = tarcze.map((_, k) => Math.abs(ruch[2 * k]!) > ZERO || Math.abs(ruch[2 * k + 1]!) > ZERO);
  const pierwsza = rusza.indexOf(true);
  let ostatnia = pierwsza;
  while (rusza[ostatnia + 1]) ostatnia++;
  const [od, dokad] = [tarcze[pierwsza]![0], tarcze[ostatnia]![1]];
  const cala = od === 0 && dokad === b.L;
  const obraca = tarcze.some((_, k) => Math.abs(ruch[2 * k + 1]!) > ZERO);

  /** Zmiany, z których każda sama wystarcza, żeby belka stanęła. */
  const rady: string[] = [];
  const pomaga = (zmieniona: WPlaszczyznie) => wolneRuchy(zmieniona).length === 0;
  const nowa = (x: number): WPlaszczyznie['podpory'][number] => ({ p: belka.podpory[0]!, x, przesuw: true, obrot: false });
  const wTejCzesci = [od, (od + dokad) / 2, dokad].some((x) => pomaga({ ...b, podpory: [...b.podpory, nowa(x)] }));
  if (wTejCzesci) rady.push(cala ? 'dodaj jeszcze jedną podporę' : 'dodaj podporę w tej części');
  for (const [i, p] of b.podpory.entries()) {
    const zmien = (z: Partial<typeof p>) => ({ ...b, podpory: b.podpory.map((q, k) => (k === i ? { ...q, ...z } : q)) });
    if (!p.przesuw && pomaga(zmien({ przesuw: true }))) { rady.push(`zablokuj przesuw ${GDZIE[plaszczyzna]} na podporze ${p.p.id}`); break; }
    if (p.przesuw && !p.obrot && pomaga(zmien({ obrot: true }))) { rady.push(`zmień podporę ${p.p.id} na utwierdzenie`); break; }
  }
  const zbedny = b.przeguby.find((g) => pomaga({ ...b, przeguby: b.przeguby.filter((q) => q !== g) }));
  if (zbedny) rady.push(`usuń przegub w x = ${m(zbedny.x)} m`);

  const { tarcze: ileTarcz, wiezi } = ukladStatyczny({ belka });
  const chwiejny = plaszczyzna === 'pion' && b.przeguby.length > 0 && wiezi >= 3 * ileTarcz;
  const co = cala ? 'Belka' : `Część belki od ${m(od)} do ${m(dokad)} m`;
  const przyczyna = chwiejny ? 'Więzi jest dość, ale źle stoją, więc układ jest chwiejny.'
    : ruchy.length > 1 ? `Układ jest geometrycznie zmienny: brakuje mu ${ruchy.length} więzi.` : 'Układ jest geometrycznie zmienny: brakuje mu jednej więzi.';
  const rada = rady.length > 0 ? rady : ['dodaj podpory albo usuń część przegubów'];
  const zdanie = rada.length > 1 ? `${rada.slice(0, -1).join(', ')} albo ${rada.at(-1)}` : rada[0]!;
  return {
    chwiejny, od, do: dokad,
    opis: `${co} ${obraca ? 'obróci się' : 'przesunie się'}${plaszczyzna === 'bok' || !obraca ? ` ${GDZIE[plaszczyzna]}` : ''} pod obciążeniem. ${przyczyna} ${zdanie[0]!.toUpperCase()}${zdanie.slice(1)}.`,
  };
}
