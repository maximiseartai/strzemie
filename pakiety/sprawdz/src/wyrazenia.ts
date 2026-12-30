// Zapis liniowy wiersza jako drzewo działania.
import { jednostka, potega, razy, type Jednostka } from './jednostki.ts';
import { PRZERWA_ZNAK } from './uklad.ts';

export type Wezel = (
  | { k: 'liczba'; v: number; d: number; s: string }
  | { k: 'symbol'; s: string }
  | { k: '+' | '-' | '*' | '/' | '^'; l: Wezel; r: Wezel }
  | { k: 'minus'; l: Wezel }
  | { k: 'pierwiastek'; l: Wezel; stopien: number }
  | { k: 'funkcja'; f: string; l: Wezel }
  | { k: 'jednostka'; l: Wezel; j: Jednostka }
  | { k: 'max' | 'min'; arg: Wezel[] }
) & { nawias?: true };

export interface Zeton { k: 'liczba' | 'symbol' | 'jednostka' | 'pierwiastek' | '^' | '(' | ')' | '⟨' | '⟩' | '+' | '-' | '*' | '/' | ';' | '|' | '?'; s: string; a: number; b: number; stopien?: number }

const LITERA = "A-Za-zÀ-žΑ-ωά-ώ∆Δ'′";
const WZOR = new RegExp([
  '(\\d{1,3}(?: \\d{3})+(?![\\d])(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)', // 1 liczba, także 434 783
  `([${LITERA}][${LITERA}]*(?:_⟨[^⟩]*⟩|\\^⟨[-+*'′]*⟩|[0-9]+(?![.,]\\d))*(?:,(?=[${LITERA}])[${LITERA}0-9]+)*)`, // 2 symbol albo jednostka
  '(√(?:\\[\\d\\])?)', '(\\^)', '([-+*/()⟨⟩;:{}[\\]])', '([%‰])', '(\\s+)', '(.)',
].join('|'), 'gu');

export function zetony(t: string): Zeton[] {
  const z: Zeton[] = [];
  for (const m of t.matchAll(WZOR)) {
    const a = m.index, b = a + m[0].length, s = m[0];
    if (m[7]) { if (s.includes(PRZERWA_ZNAK)) z.push({ k: '|', s, a, b }); continue; }
    if (m[1]) z.push({ k: 'liczba', s: s.replaceAll(' ', ''), a, b });
    else if (m[2]) {
      const n = s.replace(/\s/g, '');
      const j = n.match(/^([A-Za-z]+)([2-4])?$/);
      const razyLiczba = n.match(/^[xX](\d+)$/);
      if (/^[xX]$/.test(n)) z.push({ k: '*', s, a, b });
      else if (razyLiczba && /^(liczba|\)|⟩)$/.test(z.at(-1)?.k ?? '')) z.push({ k: '*', s: 'x', a, b: a + 1 }, { k: 'liczba', s: razyLiczba[1]!, a: a + 1, b });
      else z.push({ k: j && jednostka(j[1]!) ? 'jednostka' : 'symbol', s: n, a, b });
    } else if (m[3]) z.push({ k: 'pierwiastek', s, a, b, stopien: Number(s.match(/\d/)?.[0] ?? 2) });
    else if (m[4]) z.push({ k: '^', s, a, b });
    else if (m[5]) z.push({ k: ({ ':': '/', '{': '(', '[': '(', '}': ')', ']': ')' } as Record<string, Zeton['k']>)[s] ?? (s as Zeton['k']), s, a, b });
    else if (m[6]) z.push({ k: 'jednostka', s, a, b });
    else z.push({ k: '?', s, a, b });
  }
  return kropkiIPrzecinki(bezZbednychPrzerw(z), t);
}

/** Przerwa dzieli wiersz tylko między dwiema wartościami. Obok znaku działania i w nawiasie to zwykły odstęp. */
function bezZbednychPrzerw(z: Zeton[]): Zeton[] {
  let glebia = 0;
  return z.filter((q, i) => {
    if (q.k === '(' || q.k === '⟨') glebia++;
    if (q.k === ')' || q.k === '⟩') glebia--;
    if (q.k !== '|') return true;
    const p = z[i - 1], n = z[i + 1];
    return !!p && !!n && glebia <= 0 && !'+-*/^;(⟨'.includes(p.k) && !'+-*/^;)⟩'.includes(n.k);
  });
}

/** Kropka bywa znakiem mnożenia, przecinek bywa zbędny albo rozdziela argumenty. */
function kropkiIPrzecinki(z: Zeton[], t: string): Zeton[] {
  return z.flatMap((q, i): Zeton[] => {
    if (q.k !== '?' || (q.s !== '.' && q.s !== ',')) return [q];
    const p = z[i - 1], n = z[i + 1];
    if (!p || !n) return [q];
    const koniecWartosci = p.k === 'liczba' || p.k === ')' || p.k === '⟩' || p.k === 'symbol' || p.k === 'jednostka';
    const poczatekWartosci = n.k === 'liczba' || n.k === '(' || n.k === '⟨' || n.k === 'symbol' || n.k === 'pierwiastek';
    if (q.s === '.' && koniecWartosci && poczatekWartosci) return [{ ...q, k: '*' }];
    if (q.s === ',' && p.k === 'liczba' && '*/+-'.includes(n.k)) return [];
    if (q.s === ',' && koniecWartosci && (t[q.b] === ' ' || p.k !== 'liczba')) return [{ ...q, k: ';' }];
    return [q];
  });
}

export const liczba = (s: string): Wezel => ({ k: 'liczba', v: parseFloat(s.replace(',', '.')), d: (s.split(/[.,]/)[1] ?? '').length, s });
const PI: Wezel = { k: 'liczba', v: Math.PI, d: 3, s: 'π' };
const FUNKCJE = /^(sin|cos|tg|tan|ctg|cot|cotg|ln|log|exp|arctg|arctan|atan|arcsin|arccos)$/i;

/** Czyta najdłuższy poprawny początek od żetonu `od`. Zwraca drzewo i numer pierwszego nieprzeczytanego żetonu. */
export function czytajDzialanie(z: Zeton[], od = 0): { w: Wezel; do: number } | null {
  let i = od;
  const jest = (k: Zeton['k'], n = 0): boolean => z[i + n]?.k === k;

  function suma(): Wezel | null {
    let l = iloczyn();
    while (l && (jest('+') || jest('-'))) {
      const k = z[i]!.k as '+' | '-', s = i++;
      const r = iloczyn();
      if (!r) { i = s; break; }
      l = { k, l, r };
    }
    return l;
  }

  function iloczyn(): Wezel | null {
    let l = zPotega();
    while (l && z[i]) {
      const s = i;
      let k: '*' | '/' = '*';
      if (jest('*') || jest('/')) { k = z[i]!.k as '*' | '/'; i++; }
      else {
        // brak znaku to mnożenie: 2(a+b), ½·3 po kresce ułamkowej, a b, (a)3
        const poBudowie = z[i - 1]?.k === '⟩' || z[i - 1]?.k === ')';
        if (!(jest('(') || jest('⟨') || jest('symbol') || jest('pierwiastek') || (jest('liczba') && poBudowie))) break;
      }
      const r = zPotega();
      if (!r) { i = s; break; }
      l = { k, l, r };
    }
    return l;
  }

  function zPotega(): Wezel | null {
    let l = atom();
    while (l) {
      if (jest('^')) {
        const w = wykladnik();
        if (!w) break;
        l = { k: '^', l, r: w };
      } else if (jest('jednostka') && (l.k === 'liczba' || l.k === '^' || (l.nawias && z[i]!.s.length > 1))) {
        const j = zlozonaJednostka();
        l = { k: 'jednostka', l, j };
      } else break;
    }
    return l;
  }

  function wykladnik(): Wezel | null {
    const s = i++;
    const zamkniety = jest('⟨') || jest('(');
    if (zamkniety) i++;
    const w = zamkniety ? suma() : jest('-') ? (i++, minus(atom())) : atom();
    if (!w || (zamkniety && !(jest('⟩') || jest(')')))) { i = s; return null; }
    if (zamkniety) i++;
    return w;
  }

  function pojedynczaJednostka(): Jednostka {
    const [, nazwa, n] = z[i++]!.s.match(/^(\D+)(\d)?$/)!;
    let j = jednostka(nazwa!)!;
    if (n) j = potega(j, Number(n));
    else if (jest('^')) {
      const s = i, w = wykladnik();
      const v = w?.k === 'liczba' ? w.v : w?.k === 'minus' && w.l.k === 'liczba' ? -w.l.v : NaN;
      if (Number.isInteger(v)) j = potega(j, v); else i = s;
    }
    return j;
  }
  function zlozonaJednostka(): Jednostka {
    let j = pojedynczaJednostka();
    while ((jest('/') || jest('*')) && jest('jednostka', 1)) {
      const znak = jest('/') ? -1 : 1;
      i++;
      j = razy(j, pojedynczaJednostka(), znak);
    }
    return j;
  }

  const minus = (l: Wezel | null): Wezel | null => l && { k: 'minus', l };

  function argumenty(): Wezel[] | null {
    const s = i++;
    const arg: Wezel[] = [];
    do {
      const a = suma();
      if (!a) { i = s; return null; }
      arg.push(a);
    } while (jest(';') && ++i);
    if (!jest(')')) { i = s; return null; }
    i++;
    return arg;
  }

  function atom(): Wezel | null {
    const q = z[i];
    if (!q) return null;
    if (q.k === 'liczba') { i++; return liczba(q.s); }
    if (q.k === 'jednostka' && /^[A-Za-z]/.test(q.s)) { i++; return { k: 'symbol', s: q.s }; }
    if (q.k === 'symbol') {
      const s = i;
      if (/^(max|min)$/i.test(q.s)) {
        i++;
        const arg = jest('(') ? argumenty() : null;
        if (!arg) { i = s; return null; }
        return { k: q.s.toLowerCase() as 'max' | 'min', arg };
      }
      if (FUNKCJE.test(q.s)) {
        i++;
        const a = atom();
        if (!a) { i = s; return null; }
        if (jest('^') && /^[o°0]$/i.test(z[i + 2]?.s ?? '')) i += 4; else if (z[i]?.s === '°') i++;
        return { k: 'funkcja', f: q.s.toLowerCase(), l: a };
      }
      i++;
      return /^[πΠ]$/.test(q.s) ? PI : { k: 'symbol', s: q.s };
    }
    if (q.k === '-') { i++; return minus(zPotega()); }
    if (q.k === '+') { i++; return zPotega(); }
    if (q.k === 'pierwiastek') { i++; const a = atom(); return a && { k: 'pierwiastek', l: a, stopien: q.stopien! }; }
    if (q.k === '(' || q.k === '⟨') {
      const s = i++;
      const a = suma();
      if (!a || !jest(q.k === '(' ? ')' : '⟩')) { i = s; return null; }
      i++;
      return { ...a, nawias: true };
    }
    return null;
  }

  const w = suma();
  return w && { w, do: i };
}

export function dzieci(w: Wezel): Wezel[] {
  if ('arg' in w) return w.arg;
  if ('r' in w) return [w.l, w.r];
  return 'l' in w ? [w.l] : [];
}
export const wszystkie = (w: Wezel): Wezel[] => [w, ...dzieci(w).flatMap(wszystkie)];
export const liczbowe = (w: Wezel): boolean => wszystkie(w).every((q) => q.k !== 'symbol');
export const ileDzialan = (w: Wezel): number => wszystkie(w).filter((q) => !['liczba', 'symbol', 'jednostka', 'minus'].includes(q.k)).length;

/** Wynik bez jednostki, znaku i potęgi dziesięciu: 5,70·10⁻⁴ m² daje liczbę 5,70. */
export function samaLiczba(w: Wezel): Extract<Wezel, { k: 'liczba' }> | null {
  if (w.k === 'liczba') return w;
  if (w.k === 'jednostka' || w.k === 'minus') return samaLiczba(w.l);
  if (w.k === '*' && w.l.k === 'liczba') {
    const r = w.r.k === 'jednostka' ? w.r.l : w.r;
    if (r.k === '^' && r.l.k === 'liczba' && r.l.v === 10) return w.l;
  }
  return null;
}
