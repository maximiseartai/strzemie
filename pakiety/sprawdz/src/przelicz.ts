// Liczy zapisane działanie i pyta, czy daje zapisany wynik. Każda zapisana liczba to przedział: pół ostatniej cyfry w obie strony.
import type { Jednostka } from './jednostki.ts';
import { czytajDzialanie, ileDzialan, liczbowe, samaLiczba, wszystkie, zetony, type Wezel } from './wyrazenia.ts';

export interface Wartosc { od: number; do: number; v: number }
interface Tryb { /** jednostki przy liczbach zamieniać na SI, zamiast je pomijać */ si?: boolean; radiany?: boolean; /** α = tan(a/b) bywa zapisem kąta, czyli arctg */ odwrotnie?: boolean }

const zakres = (v: number, ...x: number[]): Wartosc => ({ od: Math.min(...x), do: Math.max(...x), v });

function funkcja(f: string, radiany = false): (x: number) => number {
  const st = radiany ? 1 : Math.PI / 180;
  const F: Record<string, (x: number) => number> = {
    sin: (x) => Math.sin(x * st), cos: (x) => Math.cos(x * st), tg: (x) => Math.tan(x * st), tan: (x) => Math.tan(x * st),
    ctg: (x) => 1 / Math.tan(x * st), cot: (x) => 1 / Math.tan(x * st), cotg: (x) => 1 / Math.tan(x * st),
    ln: Math.log, log: Math.log10, exp: Math.exp, arcsin: (x) => Math.asin(x) / st, arccos: (x) => Math.acos(x) / st,
    arctg: (x) => Math.atan(x) / st, arctan: (x) => Math.atan(x) / st, atan: (x) => Math.atan(x) / st,
  };
  return F[f]!;
}

export function policz(w: Wezel, tryb: Tryb = {}): Wartosc {
  switch (w.k) {
    case 'liczba': {
      // 650 i 1000 to wymiary, a nie wyniki zaokrąglone do jedności
      const h = w.d === 0 ? (w.v >= 100 && w.v % 10 !== 0 ? 0.5 : 0) : 0.5 * 10 ** -w.d;
      return { od: w.v - h, do: w.v + h, v: w.v };
    }
    case 'symbol': return { od: NaN, do: NaN, v: NaN };
    case 'jednostka': {
      const a = policz(w.l, tryb), m = tryb.si ? w.j.m : 1;
      return { od: a.od * m, do: a.do * m, v: a.v * m };
    }
    case 'minus': { const a = policz(w.l, tryb); return { od: -a.do, do: -a.od, v: -a.v }; }
    case 'pierwiastek': {
      const a = policz(w.l, tryb), f = (x: number): number => (x < 0 ? NaN : x ** (1 / w.stopien));
      return { od: f(Math.max(0, a.od)), do: f(a.do), v: f(a.v) };
    }
    case 'funkcja': {
      const nazwa = tryb.odwrotnie ? { tg: 'arctg', tan: 'arctg', sin: 'arcsin', cos: 'arccos' }[w.f] ?? w.f : w.f;
      const a = policz(w.l, tryb), f = funkcja(nazwa, tryb.radiany); return zakres(f(a.v), f(a.od), f(a.do)); }
    case 'max': case 'min': {
      // min{240; 400 mm}: jednostka przy jednym argumencie dotyczy wszystkich
      const zJ = w.arg.filter(maJednostki).length, a = w.arg.map((q) => policz(q, zJ && zJ < w.arg.length ? { ...tryb, si: false } : tryb)), f = Math[w.k];
      return { od: f(...a.map((q) => q.od)), do: f(...a.map((q) => q.do)), v: f(...a.map((q) => q.v)) };
    }
    case '+': { const a = policz(w.l, tryb), b = policz(w.r, tryb); return { od: a.od + b.od, do: a.do + b.do, v: a.v + b.v }; }
    case '-': { const a = policz(w.l, tryb), b = policz(w.r, tryb); return { od: a.od - b.do, do: a.do - b.od, v: a.v - b.v }; }
    default: {
      const a = policz(w.l, tryb), b = policz(w.r, tryb);
      const f = w.k === '*' ? (p: number, q: number) => p * q : w.k === '/' ? (p: number, q: number) => p / q : (p: number, q: number) => p ** q;
      return zakres(f(a.v, b.v), f(a.od, b.od), f(a.od, b.do), f(a.do, b.od), f(a.do, b.do));
    }
  }
}

const dodatnia = (a: Wartosc): Wartosc => (a.v < 0 ? { od: -a.do, do: -a.od, v: -a.v } : a);

/** Wykładnik k, dla którego przedziały się spotykają: a = b·10^k. Null, gdy żaden. */
export function wspolnaSkala(a0: Wartosc, b0: Wartosc, luz: number): number | null {
  const a = dodatnia(a0), b = dodatnia(b0);
  if (!Number.isFinite(a.v) || !Number.isFinite(b.v)) return null;
  const m = luz * a.v;
  if (b.v === 0 || a.v === 0) return a.do + m >= b.od && a.od - m <= b.do ? 0 : null;
  const k0 = Math.round(Math.log10(a.v / b.v));
  for (const k of [k0, k0 - 1, k0 + 1]) { const q = 10 ** k; if (a.do + m >= b.od * q && a.od - m <= b.do * q) return k; }
  return null;
}

/** Wynik zapisany na papierze. Ostatnia cyfra bywa ucięta, a nie zaokrąglona, stąd cała jednostka ostatniego miejsca. */
export function zapisanyWynik(w: Wezel): Wartosc {
  const l = samaLiczba(w);
  if (!l) return policz(w);
  return { od: l.v - 10 ** -l.d, do: l.v + 10 ** -l.d, v: l.v };
}

const LUZ = 0.0012;

/** Pierwiastek bez kreski sięga do końca nawiasu, w którym stoi: (1 - √1 - 2μ) to (1 - √(1 - 2μ)). */
function doKoncaNawiasu(t: string): string {
  const i = t.search(/√(?!\s*[(⟨[])/);
  if (i < 0) return t;
  let g = 0, j = i + 1;
  for (; j < t.length; j++) { if ('(⟨'.includes(t[j]!)) g++; else if (')⟩'.includes(t[j]!) && --g < 0) break; }
  return `${t.slice(0, i)}√(${t.slice(i + 1, j)})${t.slice(j)}`;
}

/** Inne odczytania tego samego zapisu, gdy autor pominął nawias: 1/2·a jako 1/(2·a), √a·b jako √(a·b). */
function inneNawiasy(t0: string): Wezel[] {
  const t = t0.replace(/\s\.\s|(?<=\d)\.\s(?=[\d(])/g, ' * ').replace(/\b10\s*-\s*(\d)(?![\d.,])/g, '10^(-$1)').replace(/(\d)\s*[xX]\s*(?=\d)/g, '$1*');
  const n = '\\s*(?:\\d+(?:[.,]\\d+)?(?:\\s*\\^⟨[^⟨⟩]*⟩)?|\\([^()]*\\))\\s*';
  const proby = new Set([
    t,
    // przy przecinku dziesiętnym kropka między cyframi bywa mnożeniem: 0,4.0,5.20
    ...((/\d,\d/.test(t) && !t.includes('*')) || /[)⟩]\s*\.|\.\s*[(⟨]/.test(t) ? [t.replace(/(\d)\.(?=\d)/g, '$1*')] : []),
    // 103 zamiast 10³, gdy wykładnik nie jest podniesiony
    t.replace(/([*·]\s*)10(\d)(?![\d.,])/g, '$110^($2)'),
    // 4,9302 zamiast 4,930², gdy wykładnik jest zwykłą cyfrą
    t.replace(/(\d+[.,]\d{2,})([234])(?!\d)/g, '$1^($2)'), t.replace(/(\d+[.,]\d+)([234])(?!\d)(?=[^\d]*$)/, '$1^($2)'),
    // 25-8/8 zamiast (25-8)/8
    t.replace(new RegExp(`(${n})-(${n})/(${n})`, 'g'), '($1-$2)/$3'),
    t.replace(new RegExp(`/(${n}(?:\\*${n})+)`, 'g'), '/($1)'),
    t.replace(new RegExp(`/(${n}(?:[-+*]${n})+)`, 'g'), '/($1)'),
    // a / b · c / 2 pisane w jednym wierszu: wszystko po pierwszej kresce bywa mianownikiem
    ...(/[+-]/.test(t.replace(/\^⟨[^⟨⟩]*⟩/g, '')) ? [] : [t.replace(/^([^/⟨]*)\/([^⟨]*\/[^⟨]*)$/, '$1/($2)')]),
    t.replace(/√(?!\s*[(⟨])(.*)$/, '√($1)'),
    doKoncaNawiasu(t),
    t.replace(/\^\s*(\d)\s*\/\s*(\d)/g, '^($1/$2)'),
    // cała suma razy potęga dziesięciu, bez nawiasu: 10 + 9·e·10⁻⁶
    t.replace(/^(.*[+-].*)\*\s*10\s*\^⟨\s*-?\d+\s*⟩\s*$/, '($1)'),
    t.replace(new RegExp(`√(${n}(?:[-+*/]${n})+)`, 'g'), '√($1)'),
    t.replace(new RegExp(`\\*(${n}-${n})$`), '*($1)'),
  ]);
  proby.delete(t0);
  return [...proby].flatMap((q) => { const z = zetony(q), r = czytajDzialanie(z); return r && r.do === z.length && liczbowe(r.w) ? [r.w] : []; });
}

const skladniki = (w: Wezel): Wezel[] => (w.k === '+' ? [...skladniki(w.l), ...skladniki(w.r)] : w.k === '-' ? [...skladniki(w.l), { k: 'minus', l: w.r }] : [w]);

const zeSkladnikow = (s: Wezel[]): Wezel => s.reduce((l, r) => ({ k: '+', l, r }));
/** To samo drzewo z jednym poddrzewem zamienionym na inne. */
function podmien(w: Wezel, co: Wezel, na: Wezel): Wezel {
  if (w === co) return na;
  if ('arg' in w) return { ...w, arg: w.arg.map((q) => podmien(q, co, na)) };
  if ('r' in w) return { ...w, l: podmien(w.l, co, na), r: podmien(w.r, co, na) };
  return 'l' in w ? { ...w, l: podmien(w.l, co, na) } : w;
}

/** Suma, w której jeden składnik jest w innej jednostce niż reszta: metry obok milimetrów, kNcm obok MPa·cm³. */
function mieszaneJednostki(w: Wezel, b: Wartosc, luzno = false): boolean {
  const sumy = wszystkie(w).filter((q) => q.k === '+' || q.k === '-').filter((q, _, tab) => !tab.some((o) => (o.k === '+' || o.k === '-') && (o.l === q)));
  return sumy.slice(0, 4).some((q) => {
    const s = skladniki(q);
    if (s.length > 6 || (!luzno && !s.some((o) => ileDzialan(o) > 0))) return false;
    // MPa obok kN/cm² to tylko jedno miejsce, więc wymaga, żeby każdy składnik był iloczynem
    // pod pierwiastkiem zamiana mm na m to 10^1,5: 1 + √(200/0,369)
    const pierwiastkuje = s.some((o) => wszystkie(o).some((p) => p.k === 'pierwiastek' || (p.k === '^' && p.r.k === '/')));
    const skale = luzno ? [6, -6, 4, -4, 3, -3, 2, -2, 1, -1, ...(pierwiastkuje ? [1.5, -1.5] : [])] : pierwiastkuje ? [1.5, -1.5] : s.every((o) => ileDzialan(o) > 0) ? [6, -6, 4, -4, 3, -3, 2, -2, 1, -1] : [6, -6, 4, -4, 3, -3, 2, -2];
    const v0 = s.map((o) => Math.abs(policz(o).v));
    return s.some((_, i) => skale.some((k) => {
      // zmiana jednostki ma sens, gdy przedtem składnik nie pasował wielkością do reszty, a potem pasuje
      const reszta = Math.max(...v0.filter((_x, j) => j !== i)), przed = v0[i]! / reszta, po = przed * 10 ** k;
      if (!luzno && Math.abs(k) > 1 && !pierwiastkuje && ((przed > 1 / 15 && przed < 15) || po < 1 / 60 || po > 60)) return false;
      const inna = zeSkladnikow(s.map((o, j): Wezel => (j === i ? { k: '*', l: o, r: { k: 'liczba', v: 10 ** k, d: 9, s: '' } } : o)));
      const v = policz(q === w ? inna : podmien(w, q, inna)).v;
      return wspolnaSkala({ od: v, do: v, v }, b, luzno && Math.abs(k) > 3 ? 0.03 : luzno && (pierwiastkuje || Math.abs(k) > 1) ? 0.006 : 0.0015) !== null;
    }));
  });
}

const maJednostki = (w: Wezel): boolean => wszystkie(w).some((q) => q.k === 'jednostka');

/** `prawie`: wynik pasuje dopiero po luźniejszym przeliczeniu jednostek, więc różnica może nie być błędem. */
export interface Porownanie { zgodne: boolean; prawie: boolean; wychodzi: number; /** względna różnica między zapisanym a policzonym */ roznica: number; /** ta sama różnica po odjęciu tego, co tłumaczą zaokrąglenia */ ponadZaokraglenia: number }

/** Czy działanie `a` daje zapisany wynik `b`. `wychodzi` jest w tej samej skali co zapisany wynik. */
export function porownaj(a: Wezel, b: Wezel, tekst: string, luz = LUZ): Porownanie {
  const wynik = zapisanyWynik(b), glowna = policz(a);
  const zgodne = wspolnaSkala(glowna, wynik, luz) !== null
    || (maJednostki(a) && wspolnaSkala(policz(a, { si: true }), wynik, luz) !== null)
    || (wszystkie(a).some((q) => q.k === 'funkcja') && [{ radiany: true }, { odwrotnie: true }].some((tryb) => wspolnaSkala(policz(a, tryb), wynik, luz) !== null))
    || inneNawiasy(tekst).some((q) => wspolnaSkala(policz(q), wynik, luz) !== null)
    || mieszaneJednostki(a, wynik);
  // √a·b bez kreski i nawiasu prawie zawsze znaczy √(a·b), więc taką wartość podajemy. √a/b czytamy dosłownie
  const zKreska = /√[^(⟨[]*\//.test(tekst) ? tekst : doKoncaNawiasu(tekst), zz = zetony(zKreska), r = zKreska === tekst ? null : czytajDzialanie(zz);
  const w = r && r.do === zz.length && liczbowe(r.w) ? r.w : a;
  // rząd wielkości zmieniamy tylko wtedy, gdy różnicę tłumaczy jednostka, a nie sam błąd
  const bezSi = Math.abs(policz(w).v), z = Math.abs(wynik.v), blisko = (x: number): boolean => x / z > 1 / 30 && x / z < 30;
  const v = blisko(bezSi) ? bezSi : Math.abs(policz(w, { si: maJednostki(w) }).v);
  const wychodzi = blisko(v) ? v : v / 10 ** Math.round(Math.log10(v / z));
  const pierwiastkuje = wszystkie(w).some((q) => q.k === 'pierwiastek' || (q.k === '^' && ileDzialan(q.r) > 0));
  const p = dodatnia(policz(w, { si: maJednostki(w) })), b0 = dodatnia(wynik), q = 10 ** Math.round(Math.log10(p.v / b0.v));
  const ponadZaokraglenia = Math.max(0, p.od - b0.do * q, b0.od * q - p.do) / p.v;
  const prawie = !zgodne && (mieszaneJednostki(w, wynik, true)
    // N zamiast kN pod pierwiastkiem przesuwa wynik o 10^1,5
    || (pierwiastkuje && wspolnaSkala({ od: p.od * 10 ** 0.5, do: p.do * 10 ** 0.5, v: p.v * 10 ** 0.5 }, wynik, luz) !== null) || (/\d,\d/.test(tekst) && /\d\.\d/.test(tekst) && inneNawiasy(tekst.replace(/(\d)\.(?=\d)/g, '$1*')).some((q) => wspolnaSkala(policz(q), wynik, luz) !== null)));
  return { zgodne, prawie, wychodzi, roznica: z / wychodzi - 1, ponadZaokraglenia };
}

export type { Jednostka };
