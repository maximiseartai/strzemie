/**
 * Mnożenie wykresów, jak na kartce: wykres od obciążenia dzieli się na trójkąty, prostokąty i parabole, a pole każdej figury mnoży się
 * przez rzędną wykresu jednostkowego pod jej środkiem ciężkości. Tak samo mnożą się momenty, siły podłużne i momenty skręcające,
 * różni je tylko sztywność w mianowniku.
 */
import { bezResztek, najwiekszyModul, przedzialyPreta, wartosc, type Rachunek, type Wielkosc } from '@strzemie/uklady';

export type WielkoscMnozona = Extract<Wielkosc, 'M' | 'Mbok' | 'T' | 'N' | 'V' | 'Vbok'>;
type Trojka = readonly [number, number, number];

/** Kawałek prostej, na którym oba wykresy są jednym wzorem. Może biec przez kilka prętów o tej samej sztywności. */
export interface Odcinek {
  /** Numer pręta, na którym odcinek się zaczyna, i miejsce na nim, m. */
  pret: number;
  od: number;
  /** Pręty, przez które biegnie. */
  prety: number[];
  h: number;
  /** Początek w osiach globalnych, m, i kierunek. */
  poczatek: Trojka;
  kierunek: Trojka;
  /** EI, EA albo GJ. */
  sztywnosc: number;
  /** Współczynniki przy t⁰, t¹, … gdzie t liczy się od początku odcinka. */
  rzeczywisty: Float64Array;
  jednostkowy: Float64Array;
}

export interface Figura {
  rodzaj: 'prostokat' | 'trojkat' | 'parabola' | 'szescienna';
  /** Numer odcinka na liście. */
  odcinek: number;
  /** Koniec, przy którym figura jest najwyższa. null = pośrodku albo wszędzie taka sama. */
  wierzcholek: 'od' | 'do' | null;
  /** Pole = współczynnik · wysokość · podstawa. */
  wspolczynnik: number;
  wysokosc: number;
  podstawa: number;
  pole: number;
  /** Środek ciężkości, m od początku odcinka. */
  srodek: number;
  /** Rzędna wykresu jednostkowego w tym miejscu. */
  rzedna: number;
  /** pole · rzędna / sztywność. */
  wklad: number;
}

export interface Mnozenie {
  wielkosc: WielkoscMnozona;
  odcinki: Odcinek[];
  figury: Figura[];
  suma: number;
}

/** Miejsce, w którym ktoś chce podzielić wykres jeszcze raz. */
export interface Ciecie {
  pret: number;
  x: number;
}

/** Różnice mniejsze od tej części rzędnych na odcinku to ślad zaokrągleń i prętów nierozciągliwych, a nie załamanie wykresu. */
const PYLEK = 1e-6;

/** Ten sam wielomian liczony od miejsca dalszego o `d`. */
function przesun(a: Float64Array, d: number): Float64Array {
  const b = a.slice();
  if (d !== 0) for (let i = 0; i < b.length - 1; i++) for (let k = b.length - 2; k >= i; k--) b[k]! += d * b[k + 1]!;
  return b;
}

const najwiekszy = (a: Float64Array, h: number): number => a.reduce((s, v, k) => Math.max(s, Math.abs(v) * h ** k), 0);

function sztywnosc({ wynik: { model } }: Rachunek, nr: number, wielkosc: WielkoscMnozona): number {
  const { cechy, podatnosc: c, dane } = model.prety[nr]!;
  switch (wielkosc) {
    case 'M': return 1 / c.c11;
    case 'Mbok': return 1 / c.c22;
    case 'T': return cechy.GJ;
    // Pręt, któremu nikt nie podał EA, się nie wydłuża.
    case 'N': return nierozciagliwy(model.uklad.przekroje.find((p) => p.id === dane.przekroj)!) ? Infinity : cechy.EA;
    case 'V': return c.s > 0 ? 1 / c.s : Infinity;
    case 'Vbok': return c.sBok > 0 ? 1 / c.sBok : Infinity;
    default: return wielkosc satisfies never;
  }
}

const nierozciagliwy = (p: Rachunek['wynik']['model']['uklad']['przekroje'][number]): boolean => p.rodzaj === 'sztywnosc' && p.EA === undefined;

/** Pręty ułożone tak, że każdy następny jest przedłużeniem poprzedniego, o ile taki jest. */
function ciagiProste({ wynik: { model: { prety } } }: Rachunek, k: (nr: number) => number, laczy: boolean): number[][] {
  const poprzedni = new Map<number, number>();
  const nastepny = new Map<number, number>();
  for (const p of prety) {
    // Siły podłużne i poprzeczne wypisuje się pręt po pręcie, tak jak w tabeli kratownicy.
    const q = !laczy ? undefined : prety.find((r) => r.do === p.od && !nastepny.has(r.nr) && r.nr !== p.nr && [0, 1, 2, 3, 4, 5].every((i) => Math.abs(r.osie[i]! - p.osie[i]!) < 1e-9) && Math.abs(k(r.nr) / k(p.nr) - 1) < 1e-12);
    if (q) { poprzedni.set(p.nr, q.nr); nastepny.set(q.nr, p.nr); }
  }
  return prety.filter((p) => !poprzedni.has(p.nr)).map((p) => {
    const ciag = [p.nr];
    for (let n = nastepny.get(p.nr); n !== undefined; n = nastepny.get(n)) ciag.push(n);
    return ciag;
  });
}

/**
 * Mnoży wykres rzeczywisty przez jednostkowy. Oba stany mogą pochodzić z różnych układów, byle z tych samych prętów, bo tak każe
 * twierdzenie redukcyjne.
 */
export function pomnoz(jednostkowy: Rachunek, rzeczywisty: Rachunek, wielkosc: WielkoscMnozona, ciecia: readonly Ciecie[] = []): Mnozenie {
  const { model } = rzeczywisty.wynik;
  const k = (nr: number) => sztywnosc(rzeczywisty, nr, wielkosc);
  const przedzialy = (r: Rachunek) => model.prety.map((_, nr) => przedzialyPreta(r.wynik, r.stan, nr, wielkosc));
  const [A, B] = [przedzialy(rzeczywisty), przedzialy(jednostkowy)];
  const odcinki: Odcinek[] = [];
  for (const ciag of ciagiProste(rzeczywisty, k, wielkosc === 'M' || wielkosc === 'Mbok' || wielkosc === 'T')) {
    if (k(ciag[0]!) === Infinity) continue;
    let ostatni: Odcinek | null = null;
    for (const nr of ciag) {
      const { L, osie, od: w } = model.prety[nr]!;
      const reczne = ciecia.filter((c) => c.pret === nr && c.x > 1e-6 && c.x < L - 1e-6).map((c) => c.x);
      const granice = [...new Set([...A[nr]!, ...B[nr]!].flatMap((p) => [p.od, p.do]).concat(reczne))].sort((a, b) => a - b).filter((v, i, t) => i === 0 || v - t[i - 1]! > 1e-9);
      for (let i = 0; i < granice.length - 1; i++) {
        const [od, dokad] = [granice[i]!, granice[i + 1]!];
        const srodek = (od + dokad) / 2;
        const wzor = (t: typeof A) => {
          const p = t[nr]!.find((q) => srodek >= q.od && srodek <= q.do)!;
          return przesun(p.a, od - p.od);
        };
        const [a, b] = [wzor(A), wzor(B)];
        const h = dokad - od;
        if (ostatni && !reczne.includes(od) && dalej(ostatni.rzeczywisty, ostatni.h, a, h) && dalej(ostatni.jednostkowy, ostatni.h, b, h)) {
          ostatni.h += h;
          if (ostatni.prety.at(-1) !== nr) ostatni.prety.push(nr);
          continue;
        }
        const { x, y, z } = model.wezly[w]!;
        const kierunek = [osie[0]!, osie[1]!, osie[2]!] as const;
        ostatni = { pret: nr, od, prety: [nr], h, poczatek: [x + od * kierunek[0], y + od * kierunek[1], z + od * kierunek[2]], kierunek, sztywnosc: k(nr), rzeczywisty: a, jednostkowy: b };
        odcinki.push(ostatni);
      }
    }
  }
  const skale = { rzeczywisty: skalaWykresu(odcinki, 'rzeczywisty'), jednostkowy: skalaWykresu(odcinki, 'jednostkowy') };
  const figury = odcinki.flatMap((o, nr) => figuryOdcinka(o, nr, skale));
  return { wielkosc, odcinki, figury, suma: figury.reduce((s, f) => s + f.wklad, 0) };
}

interface SkaleWykresow {
  rzeczywisty: number;
  jednostkowy: number;
}

const skalaWykresu = (odcinki: readonly Odcinek[], ktory: keyof SkaleWykresow): number => najwiekszyModul(odcinki.map((o) => najwiekszy(o[ktory], o.h)));

export interface FiguraNaPrecie {
  pret: number;
  odPoczatkuPreta: number;
  sztywnosc: number;
  figura: Figura;
}

export function figuryMomentow(r: Rachunek): FiguraNaPrecie[] {
  const przedzialy = r.wynik.model.prety.map(({ nr }) => ({ nr, odcinki: przedzialyPreta(r.wynik, r.stan, nr, 'M') }));
  const skala = najwiekszyModul(przedzialy.flatMap(({ odcinki }) => odcinki.map(({ od, do: dokad, a }) => najwiekszy(a, dokad - od))));

  return przedzialy.flatMap(({ nr, odcinki }) => odcinki.flatMap(({ od, do: dokad, a }, odcinek) => {
    const k = sztywnosc(r, nr, 'M');

    return figuryOdcinka({ rzeczywisty: a, jednostkowy: a, h: dokad - od, sztywnosc: k }, odcinek, { rzeczywisty: skala, jednostkowy: skala }).map((figura) => ({ pret: nr, odPoczatkuPreta: od + figura.srodek, sztywnosc: k, figura }));
  }));
}

/** Czy wzór `b` jest dalszym ciągiem wzoru `a`, który kończy się po `h`. */
function dalej(a: Float64Array, h: number, b: Float64Array, hb: number): boolean {
  const c = przesun(a, h);
  const skala = Math.max(najwiekszy(a, h), najwiekszy(b, hb));
  return c.every((v, k) => Math.abs(v - b[k]!) * hb ** k <= PYLEK * skala);
}

/**
 * Prosta część wykresu to trójkąt, prostokąt albo dwa trójkąty, a to, co ponad nią wystaje pod obciążeniem ciągłym, to parabola
 * o strzałce ql²/8. Obciążenie, które rośnie, dokłada figurę trzeciego stopnia.
 */
function figuryOdcinka({ rzeczywisty: a, jednostkowy, h, sztywnosc: k }: Pick<Odcinek, 'rzeczywisty' | 'jednostkowy' | 'h' | 'sztywnosc'>, odcinek: number, skale: SkaleWykresow): Figura[] {
  const [lewa, prawa] = [a[0]!, wartosc(a, h)];
  const figura = (rodzaj: Figura['rodzaj'], wierzcholek: Figura['wierzcholek'], wspolczynnik: number, wysokosc: number, srodek: number): Figura[] => {
    if (bezResztek(wysokosc, skale.rzeczywisty) === 0) return [];
    const [pole, rzedna] = [wspolczynnik * wysokosc * h, bezResztek(wartosc(jednostkowy, srodek), skale.jednostkowy)];
    return [{ rodzaj, odcinek, wierzcholek, wspolczynnik, wysokosc, podstawa: h, pole, srodek, rzedna, wklad: (pole * rzedna) / k }];
  };
  const prosta = Math.abs(lewa - prawa) <= PYLEK * Math.max(Math.abs(lewa), Math.abs(prawa)) ? figura('prostokat', null, 1, (lewa + prawa) / 2, h / 2)
    : [...figura('trojkat', 'od', 1 / 2, lewa, h / 3), ...figura('trojkat', 'do', 1 / 2, prawa, (2 * h) / 3)];
  // M'' = −q, więc q na początku to −2·a₂, a jego przyrost na całej długości −6·a₃·h.
  const [q1, dq] = [-2 * a[2]!, -6 * a[3]! * h];
  const rosnie = Math.abs(q1 + dq) >= Math.abs(q1);
  const [stale, reszta] = rosnie ? [q1, dq] : [q1 + dq, -dq];
  return [
    ...prosta,
    ...figura('parabola', null, 2 / 3, (stale * h * h) / 8, h / 2),
    ...figura('szescienna', rosnie ? 'do' : 'od', 1 / 4, (reszta * h * h) / 6, ((rosnie ? 8 : 7) * h) / 15),
  ];
}
