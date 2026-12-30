/**
 * Czy układ w ogóle stoi. Liczy się tylko kształt: każdy pręt jest tu tak samo sztywny, więc ani materiał, ani wielkość przekroju
 * nie zmieniają odpowiedzi. Ruch, przy którym żaden pręt się nie odkształca i żadna podpora nie stawia oporu, jest mechanizmem.
 *
 * To samo robi dla belki `statyka/niezmiennosc.ts` silnika. Tu ruchy są w przestrzeni, a do poprawek dochodzi dodatkowy pręt.
 */
import { trzyma } from '@strzemie/silnik';
import { zbudujModel, type Model, type PretModelu } from '../model.ts';
import { wiersz } from '../osie.ts';
import { RUCHY, type Uklad } from '../schemat.ts';
import { zmienUklad, type ZmianaUkladu } from '../zmiany.ts';
import { ruchyBezOporu } from './macierz.ts';
import { macierzPreta, ruchKoncow } from './pret.ts';
import { doGlobalnych, przygotujUklad, type Przygotowany } from './rozwiaz.ts';
import { doPreta, zbudujSiatke, type Siatka } from './siatka.ts';

const R = 12;

/** Tak mała część zwykłej sztywności to brak oporu. Trzy przeguby odchylone od prostej o 0,03 mm na 5 m też są tutaj chwiejne. */
const PROG = 1e-10;
/** Od tylu zaczynamy podejrzewać. Zwykła rama ma ponad tysiąc razy więcej, więc dokładniejszy rachunek nic jej nie kosztuje. */
const PODEJRZANE = 1e-6;
/** Układ o tym samym kształcie z prętami jednakowo sztywnymi na każdy sposób. */
const kinematyka = (model: Model, siatka: Siatka): Przygotowany => przygotujUklad(
  model, siatka,
  (nr) => {
    const { L, dziala } = model.prety[nr]!;
    const c = 12 / L ** 3;
    return macierzPreta(L, L, L ** 3 / 12, { c11: c, c12: 0, c22: c, s: 0, sBok: 0 }, dziala);
  },
  (s) => (s === 0 ? 0 : Infinity),
  // Sprężysta podpora też trzyma. Przy obrocie porównujemy ją z prętem o długości 1 m.
  () => 1, PODEJRZANE,
);

/** Jeden ruch bez oporu: węzły w osiach globalnych po sześć liczb, końce prętów w osiach pręta po dwanaście. */
interface RuchUkladu {
  wezly: Float64Array;
  konce: Float64Array;
  /** Pręt, który rusza się sam, choć jego węzły stoją. */
  samPret: number | null;
}

interface Badanie {
  model: Model;
  przygotowany: Przygotowany;
  ruchy: RuchUkladu[];
}

const skrecenie = (r: number): boolean => r % 6 === 3;

function zbadaj(model: Model, siatka = zbudujSiatke(model)): Badanie {
  const przygotowany = kinematyka(model, siatka);
  const { siatka: { rownanie }, prety, rozklad, wzorce, macierz } = przygotowany;
  const wezlow = 6 * model.wezly.length;
  const zera = new Float64Array(R);
  const [dW, d] = [new Float64Array(R), new Float64Array(R)];
  const wUkladzie = (rozklad.zerowe.length === 0 ? [] : ruchyBezOporu(macierz(), rozklad, wzorce, PROG)).map((x): RuchUkladu => {
    const wezly = Float64Array.from({ length: wezlow }, (_, i) => (rownanie[i]! >= 0 ? x[rownanie[i]!]! : 0));
    const konce = new Float64Array(R * prety.length);
    prety.forEach(({ A, B, kondensacja }, nr) => {
      const p = model.prety[nr]!;
      dW.set(wezly.subarray(6 * p.od, 6 * p.od + 6), 0);
      dW.set(wezly.subarray(6 * p.do, 6 * p.do + 6), 6);
      doPreta(dW, A, B, d);
      ruchKoncow(kondensacja.usuniete, d, zera);
      konce.set(d, R * nr);
    });
    return { wezly: doGlobalnych(model.osieWezlow, wezly), konce, samPret: null };
  });
  // Pręt przegubowy z obu stron może się obrócić wokół własnej osi. Nikomu to nie szkodzi, dopóki nic go nie skręca.
  const samotne = prety.flatMap(({ kondensacja: { usuniete, luzne } }, nr) => luzne.filter((r) => !skrecenie(r)).map((r): RuchUkladu => {
    const konce = new Float64Array(R * prety.length);
    const k = konce.subarray(R * nr, R * (nr + 1));
    k[r] = 1;
    ruchKoncow(usuniete, k, zera);
    return { wezly: new Float64Array(wezlow), konce, samPret: nr };
  }));
  return { model, przygotowany, ruchy: [...wUkladzie, ...samotne].map((r) => znormalizuj(r, model)) };
}

/** Przesunięcie jest istotne, a obrót mierzymy tym, o ile przesunąłby koniec pręta. */
function znormalizuj(r: RuchUkladu, { prety }: Model): RuchUkladu {
  let [naj, obrot] = [0, 0];
  prety.forEach(({ L }, nr) => {
    for (let k = 0; k < R; k++) {
      const v = Math.abs(r.konce[R * nr + k]!);
      if (k % 6 < 3) naj = Math.max(naj, v);
      else obrot = Math.max(obrot, v * L);
    }
  });
  // Węzeł może się ruszać sam, gdy każdy pręt puszcza go w tę stronę.
  r.wezly.forEach((v, i) => { if (i % 6 < 3) naj = Math.max(naj, Math.abs(v)); });
  const skala = naj > 1e-7 * obrot ? naj : obrot;
  const czysc = (v: number) => (Math.abs(v / skala) < 1e-9 ? 0 : v / skala);
  return { ...r, wezly: r.wezly.map(czysc), konce: r.konce.map(czysc) };
}

/** Ile ruchów układu nic nie blokuje. Zero = stoi. */
export const wolneRuchy = (uklad: Uklad): number => zbadaj(zbudujModel(uklad)).ruchy.length;

// --- Stopień niewyznaczalności ---

export interface Wyznaczalnosc {
  /** Niezależne siły w prętach i łącznikach, reakcje podpór i równania równowagi węzłów. */
  sily: number;
  reakcje: number;
  rownania: number;
  wolneRuchy: number;
  /** Ile razy układ jest statycznie niewyznaczalny: siły + reakcje − równania + wolne ruchy. */
  stopien: number;
}

export function wyznaczalnosc({ model, siatka: { podparcie }, jalowe }: Przygotowany, wolne: number): Wyznaczalnosc {
  const zajete = new Set([...model.prety.flatMap((p) => [p.od, p.do]), ...model.laczniki.flatMap((l) => [l.a, l.b])]);
  let [sily, reakcje, rownania] = [0, 0, -jalowe.length];
  for (const { konce: k, dziala } of model.prety) {
    const pusci = (...r: number[]) => r.filter((i) => k[i] === 0).length;
    // Każdy przegub to jeden warunek, ale siła na początku i na końcu pręta to ta sama siła.
    if (dziala.wzdluz && pusci(0, 6) === 0) sily++;
    if (dziala.skret && pusci(3, 9) === 0) sily++;
    if (dziala.pion) sily += Math.max(0, 2 - Math.min(1, pusci(1, 7)) - pusci(5, 11));
    if (dziala.bok) sily += Math.max(0, 2 - Math.min(1, pusci(2, 8)) - pusci(4, 10));
  }
  for (const w of zajete) {
    for (let k = 0; k < 6; k++) {
      if (!model.ruchy[k]) continue;
      rownania++;
      if (podparcie[6 * w + k]! > 0) reakcje++;
    }
  }
  for (const { sztywnosci } of model.laczniki) sily += sztywnosci.filter((s, k) => s > 0 && model.ruchy[k]).length;
  return { sily, reakcje, rownania, wolneRuchy: wolne, stopien: sily + reakcje - rownania + wolne };
}

// --- Poprawki ---

/** Zmiana i to, co ona hamuje: po jednej liczbie na każdy ruch, dla każdej więzi, którą dokłada. */
interface Kandydat {
  zmiana: ZmianaUkladu;
  hamuje: (r: RuchUkladu) => number[];
  /** Jak chętnie ją doradzać przy tym samym skutku. */
  waga: number;
}

function kandydaci({ model, ruchy }: Badanie): Kandydat[][] {
  const { wezly, prety, uklad } = model;
  const zPretem = new Set(prety.flatMap((p) => [p.od, p.do]));
  const srednia = prety.reduce((s, p) => s + p.L, 0) / prety.length;
  const wOsiach = (r: RuchUkladu, w: number, k: number): number => {
    const [o, p] = [model.osieWezlow[w], 6 * w + (k < 3 ? 0 : 3)];
    if (!o) return r.wezly[6 * w + k]!;
    const e = wiersz(o, (k % 3) as 0 | 1 | 2);
    return e[0] * r.wezly[p]! + e[1] * r.wezly[p + 1]! + e[2] * r.wezly[p + 2]!;
  };
  const podpory: Kandydat[] = [];
  const utwierdzenia: Kandydat[] = [];
  wezly.forEach((w, i) => {
    if (!zPretem.has(i)) return;
    for (let k = 0; k < 3; k++) {
      if (model.ruchy[k] && !(w.podpora && trzyma(w.podpora.wiezy[RUCHY[k]!]))) {
        podpory.push({ zmiana: { co: 'podeprzyj', wezel: w.id, ruch: RUCHY[k]! }, waga: w.podpora ? 1.5 : 1, hamuje: (r) => [wOsiach(r, i, k)] });
      }
    }
    if (w.podpora && [0, 1, 2].some((k) => trzyma(w.podpora!.wiezy[RUCHY[k]!]))) {
      const wolne = [3, 4, 5].filter((k) => model.ruchy[k] && !trzyma(w.podpora!.wiezy[RUCHY[k]!]));
      if (wolne.length > 0) utwierdzenia.push({ zmiana: { co: 'utwierdz', wezel: w.id }, waga: 1, hamuje: (r) => wolne.map((k) => srednia * wOsiach(r, i, k)) });
    }
  });
  const polaczeniaPretow = prety.flatMap((p): Kandydat[] => (p.dane.praca ? [] : (['od', 'do'] as const).flatMap((koniec) => {
    const start = koniec === 'od' ? 0 : 6;
    const puszcza = [0, 1, 2, 3, 4, 5].filter((k) => p.konce[start + k] === 0);
    if (puszcza.length === 0) return [];
    const w = koniec === 'od' ? p.od : p.do;
    return [{
      zmiana: { co: 'polaczSztywno', pret: p.dane.id, koniec }, waga: 1,
      hamuje: (r) => puszcza.map((k) => (k < 3 ? 1 : p.L) * (r.konce[R * p.nr + start + k]! - ruchWOsi(r, w, p, k))),
    } satisfies Kandydat];
  })));

  const polaczone = new Set(prety.flatMap((p) => [`${p.od} ${p.do}`, `${p.do} ${p.od}`]));
  const stezenia: Kandydat[] = [];
  const rusza = wezly.map((_, i) => ruchy.some((r) => [0, 1, 2].some((k) => r.wezly[6 * i + k] !== 0)));
  for (let a = 0; a < wezly.length; a++) {
    for (let b = a + 1; b < wezly.length; b++) {
      if ((!rusza[a] && !rusza[b]) || !zPretem.has(a) || !zPretem.has(b) || polaczone.has(`${a} ${b}`)) continue;
      const [p, q] = [wezly[a]!, wezly[b]!];
      const e = [q.x - p.x, q.y - p.y, q.z - p.z] as const;
      const L = Math.hypot(...e);
      if (L > 3 * srednia || L < 1e-3) continue;
      stezenia.push({
        zmiana: { co: 'dodajPret', od: p.id, do: q.id }, waga: Math.min(1, srednia / L),
        hamuje: (r) => [e.reduce((s, v, k) => s + (v / L) * (r.wezly[6 * b + k]! - r.wezly[6 * a + k]!), 0)],
      });
    }
  }
  const puste = (u: Kandydat) => u.zmiana.co === 'dodajPret' && przezWezel(uklad, u.zmiana.od, u.zmiana.do);
  return [podpory, stezenia.filter((k) => ruchy.some((r) => Math.abs(k.hamuje(r)[0]!) > 1e-6) && !puste(k)), polaczeniaPretow, utwierdzenia];
}

/** Ruch węzła w osi pręta. */
function ruchWOsi(r: RuchUkladu, w: number, p: PretModelu, k: number): number {
  const e = wiersz(p.osie, (k % 3) as 0 | 1 | 2);
  const s = 6 * w + (k < 3 ? 0 : 3);
  return e[0] * r.wezly[s]! + e[1] * r.wezly[s + 1]! + e[2] * r.wezly[s + 2]!;
}

/** Czy między dwoma węzłami leży trzeci. Pręt narysowany przez węzeł nie jest z nim połączony, więc nikt by go tak nie narysował. */
function przezWezel({ wezly }: Uklad, od: string, dokad: string): boolean {
  const [a, b] = [wezly.find((w) => w.id === od)!, wezly.find((w) => w.id === dokad)!];
  const e = [b.x - a.x, b.y - a.y, b.z - a.z] as const;
  const L2 = e[0] ** 2 + e[1] ** 2 + e[2] ** 2;
  return wezly.some((c) => {
    if (c === a || c === b) return false;
    const v = [c.x - a.x, c.y - a.y, c.z - a.z] as const;
    const t = (v[0] * e[0] + v[1] * e[1] + v[2] * e[2]) / L2;
    return t > 0 && t < 1 && Math.hypot(v[0] - t * e[0], v[1] - t * e[1], v[2] - t * e[2]) < 1e-3 * Math.sqrt(L2);
  });
}

const ISTOTNE = 1e-3;

/** Zmiany jednego rodzaju, które po kolei zabierają wszystkie ruchy. Za każdym razem ta, która hamuje najmocniej. null = same nie wystarczą. */
function wystarczajace(lista: readonly Kandydat[], ruchy: readonly RuchUkladu[]): ZmianaUkladu[] | null {
  const wynik: ZmianaUkladu[] = [];
  let zostaly = lista.map((k) => ({ k, h: ruchy.map((r) => k.hamuje(r)) }));
  let ile = ruchy.length;
  while (ile > 0) {
    let naj: (typeof zostaly)[number] | null = null;
    let najwiecej = ISTOTNE;
    for (const q of zostaly) {
      const s = q.k.waga * q.h.reduce((m, t) => t.reduce((n, v) => Math.max(n, Math.abs(v)), m), 0);
      if (s > najwiecej * (1 + 1e-9)) [naj, najwiecej] = [q, s];
    }
    if (!naj) return null;
    wynik.push(naj.k.zmiana);
    // Każda więź zabiera jeden ruch, a z pozostałych robi takie, których już nie dotyczy.
    for (let w = 0; ile > 0 && w < naj.h[0]!.length; w++) {
      const v = naj.h.map((t) => t[w]!);
      const g = v.reduce((m, x, i) => (Math.abs(x) > Math.abs(v[m]!) ? i : m), 0);
      if (Math.abs(v[g]!) <= ISTOTNE) continue;
      zostaly = zostaly.map(({ k, h }) => ({ k, h: h.flatMap((t, i) => (i === g ? [] : [t.map((x, j) => x - (v[i]! / v[g]!) * h[g]![j]!)])) }));
      naj = zostaly.find((q) => q.k === naj!.k)!;
      ile--;
    }
    zostaly = zostaly.filter((q) => q !== naj);
  }
  return wynik;
}

// --- Wynik ---

type Trojka = readonly [number, number, number];

/** Układ, który nie stoi. */
export interface UkladZmienny {
  /** Więzi jest dość, ale źle stoją. */
  chwiejny: boolean;
  /** Ile więzi brakuje. */
  brakuje: number;
  opis: string;
  /** Węzły i pręty, które się ruszają. */
  wezly: string[];
  prety: string[];
  /**
   * Jeden z ruchów, którego nic nie blokuje, w osiach globalnych. Największe przesunięcie to 1. Końce pręta są osobno, bo w przegubie
   * przesuwnym odrywają się od węzła, a między nimi pręt zostaje prosty. Gdy nic się nie przesuwa, pręt obraca się wokół własnej osi.
   */
  ruch: { wezly: { id: string; przesuniecie: Trojka; obrot: Trojka }[]; prety: { id: string; od: Trojka; do: Trojka; skret: number }[] };
  /** Zestawy zmian. Każdy z nich sam wystarcza, żeby układ stanął. Pusta lista = potrzeba więcej, niż program umie doradzić. */
  poprawki: ZmianaUkladu[][];
}

const DOKAD = { x: 'w poziomie', y: 'w pionie', z: 'w bok' } as const;

const lista = (nazwy: readonly string[], spojnik: string): string => (nazwy.length > 1 ? `${nazwy.slice(0, -1).join(', ')} ${spojnik} ${nazwy.at(-1)}` : nazwy[0]!);

/** null = układ stoi. */
export function znajdzMechanizm(model: Model, siatka?: Siatka): UkladZmienny | null {
  const badanie = zbadaj(model, siatka);
  const { ruchy } = badanie;
  if (ruchy.length === 0) return null;
  const ile = (r: RuchUkladu) => model.wezly.filter((_, i) => [0, 1, 2].some((k) => r.wezly[6 * i + k] !== 0)).length;
  // Pokazujemy ruch, który dotyczy najmniejszej części, bo najłatwiej w nim zobaczyć przyczynę.
  const ruch = ruchy.reduce((a, b) => (ile(b) < ile(a) ? b : a));
  const poprawki = kandydaci(badanie).flatMap((k) => {
    const z = wystarczajace(k, ruchy);
    return z && wolneRuchy(zmienUklad(model.uklad, z)) === 0 ? [z] : [];
  }).sort((a, b) => a.length - b.length);

  const chwiejny = wyznaczalnosc(badanie.przygotowany, 0).stopien >= 0 && ruch.samPret === null;
  const { zdanie, wezly, prety } = opiszRuch(model, ruch);
  const przyczyna = chwiejny ? 'Więzi jest dość, ale źle stoją, więc układ jest chwiejny.'
    : `Układ jest geometrycznie zmienny: brakuje mu ${ruchy.length === 1 ? 'jednej więzi' : `${ruchy.length} więzi`}.`;
  const rady = poprawki.filter((z) => z.length <= 3).slice(0, 3).map((z) => lista(z.map((q) => rada(q, model.uklad)), 'i'));
  if (rady.length === 0) rady.push('dodaj podpory, stężenia albo połącz pręty sztywno');
  const co = lista(rady, 'albo');
  const naKoncach = (p: PretModelu, start: number): Trojka => {
    const v = ruch.konce.subarray(R * p.nr + start, R * p.nr + start + 3);
    return [0, 1, 2].map((j) => p.osie[j]! * v[0]! + p.osie[3 + j]! * v[1]! + p.osie[6 + j]! * v[2]! + 0) as unknown as Trojka;
  };
  return {
    chwiejny, brakuje: ruchy.length, wezly, prety, poprawki,
    opis: `${zdanie} ${przyczyna} ${co[0]!.toUpperCase()}${co.slice(1)}.`,
    ruch: {
      wezly: model.wezly.map((w, i) => ({ id: w.id, przesuniecie: trojka(ruch.wezly, 6 * i), obrot: trojka(ruch.wezly, 6 * i + 3) })),
      prety: model.prety.map((p) => ({ id: p.dane.id, od: naKoncach(p, 0), do: naKoncach(p, 6), skret: ruch.konce[R * p.nr + 3]! })),
    },
  };
}

const trojka = (t: Float64Array, i: number): Trojka => [t[i]!, t[i + 1]!, t[i + 2]!];

function opiszRuch({ wezly, prety }: Model, ruch: RuchUkladu): { zdanie: string; wezly: string[]; prety: string[] } {
  const ruszone = wezly.flatMap((w, i) => (Math.hypot(...trojka(ruch.wezly, 6 * i)) > 1e-6 ? [{ id: w.id, v: trojka(ruch.wezly, 6 * i) }] : []));
  const zmienione = prety.filter((p) => ruch.konce.subarray(R * p.nr, R * (p.nr + 1)).some((v) => Math.abs(v) > 1e-6));
  const wynik = { wezly: ruszone.map((w) => w.id), prety: zmienione.map((p) => p.dane.id) };
  if (ruch.samPret !== null) {
    const p = prety[ruch.samPret]!;
    return { ...wynik, zdanie: `Pręt ${p.dane.id} nie utrzyma się między węzłami, bo połączenia na obu jego końcach puszczają za dużo ruchów.` };
  }
  if (ruszone.length === 0) {
    const ids = zmienione.map((p) => p.dane.id);
    return { ...wynik, zdanie: ids.length === 1 ? `Pręt ${ids[0]} obróci się wokół własnej osi.` : `Pręty ${lista(ids.slice(0, 3), 'i')} obrócą się wokół własnej osi.` };
  }
  const najdalej = ruszone.reduce((a, b) => (Math.hypot(...b.v) > Math.hypot(...a.v) + 1e-9 ? b : a)).v;
  const glowna = (['x', 'y', 'z'] as const).find((_, k) => Math.abs(najdalej[k]!) > 0.99 * Math.hypot(...najdalej));
  const dokad = glowna ? DOKAD[glowna] : 'na ukos';
  const obraca = prety.some((p) => { const k = ruch.konce.subarray(R * p.nr, R * (p.nr + 1)); return [1, 2].some((i) => Math.abs(k[i]! - k[i + 6]!) > 1e-6); });
  const uczestniczy = new Set(prety.flatMap((p) => [p.od, p.do]));
  if (ruszone.length >= uczestniczy.size) return { ...wynik, zdanie: obraca ? 'Cała konstrukcja obróci się pod obciążeniem.' : `Cała konstrukcja przesunie się ${dokad}.` };
  const nazwy = ruszone.map((w) => w.id);
  if (nazwy.length === 1) return { ...wynik, zdanie: `Węzeł ${nazwy[0]} przesunie się ${dokad} pod obciążeniem.` };
  if (nazwy.length <= 3) return { ...wynik, zdanie: `Węzły ${lista(nazwy, 'i')} przesuną się ${dokad} pod obciążeniem.` };
  return { ...wynik, zdanie: `Część konstrukcji, między innymi węzły ${lista(nazwy.slice(0, 2), 'i')}, przesunie się ${dokad} pod obciążeniem.` };
}

function rada(z: ZmianaUkladu, { wezly }: Uklad): string {
  switch (z.co) {
    case 'podeprzyj': {
      const kierunek = DOKAD[z.ruch as 'x' | 'y' | 'z'];
      const { podpora } = wezly.find((w) => w.id === z.wezel)!;
      return podpora ? `zablokuj na podporze ${z.wezel} przesuw ${kierunek}` : `podeprzyj węzeł ${z.wezel} ${kierunek}`;
    }
    case 'utwierdz': return `zmień podporę ${z.wezel} na utwierdzenie`;
    case 'polaczSztywno': return `połącz sztywno pręt ${z.pret} na ${z.koniec === 'od' ? 'początku' : 'końcu'}`;
    case 'dodajPret': return `dodaj pręt między ${z.od} i ${z.do}`;
    default: return z satisfies never;
  }
}
