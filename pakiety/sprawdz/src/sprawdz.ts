// Trzy pytania do każdego wiersza: czy działanie daje zapisany wynik, czy pod literą stoi ta sama liczba co wcześniej
// i czy liczba nie jest przekręconym wynikiem sprzed chwili.
import { materialyPracy, sprawdzNorme } from './norma.ts';
import type { Strona } from './pdf.ts';
import { policz, porownaj, wspolnaSkala, type Porownanie, type Wartosc } from './przelicz.ts';
import { LUKA_ZNAK, pismo, wiersze, type Ramka, type Wiersz } from './uklad.ts';
import { czytajDzialanie, dzieci, ileDzialan, liczbowe, samaLiczba, wszystkie, zetony, type Wezel, type Zeton } from './wyrazenia.ts';

export type RodzajUwagi = 'rachunek' | 'przepisana' | 'znikad' | 'norma';
export interface Uwaga { rodzaj: RodzajUwagi; str: number; ramka: Ramka; opis: string; roz: number; pewna: boolean; /** dlaczego uwaga jest mniej pewna; puste przy pewnej */ watpliwosci: string[]; /** strony, na których stoi dokładnie to samo */ strony: number[] }
export interface WynikSprawdzenia { uwagi: Uwaga[]; policzonych: number; podstawien: number }

interface Odczyt { w: Wezel; tekst: string }
/** Człon wiersza między znakami równości. `pocz` czyta go od lewej, jako wynik poprzedniego członu, a `kon` do prawej, jako działanie, którego wynik stoi dalej. */
interface Czlon { t: string; po: string | null; pocz: Odczyt | null; kon: Odczyt | null }
interface Zapamietana { v: number; h: number; s: string; w: Wiersz; nr: number }

const RELACJE = /=|≈|≅|≐|≤|≥|<|>|⇒|→|⟶|⟹|➔|∈/g;

const rozdziela = (q: Zeton, dalej?: Zeton): boolean => q.k === ';' || q.k === '|' || (q.k === '?' && /[,;.!]/.test(q.s) && dalej?.a !== q.b);
const slowo = (q: Zeton): boolean => q.k === 'symbol' && !/_/.test(q.s) && q.s.length > 1;

/** Liczba z jednostką na początku członu. Dalej może stać komentarz: „16,25 mm (44,0%)”, „10 mm [23]”. */
function wynikNaPoczatku(z: Zeton[], t: string): Odczyt | null {
  for (let n = Math.min(z.length, 14); n > 0; n--) {
    const q = czytajDzialanie(z.slice(0, n));
    if (q?.do === n && samaLiczba(q.w)) {
      const dalej = z[n];
      const przylega = !!dalej && dalej.a === z[n - 1]!.b && (dalej.k === 'symbol' || dalej.k === '(' || dalej.k === '⟨');
      return !dalej || (!'+-*/^'.includes(dalej.k) && !przylega) ? { w: q.w, tekst: t.slice(z[0]!.a, z[n - 1]!.b) } : null;
    }
  }
  return null;
}

function czlon(t0: string, po: string | null, pierwszy: boolean): Czlon {
  // „1.0,222” da się przeczytać tylko wtedy, gdy kropka jest mnożeniem
  let t = /\d\.\d+,\d|\d\.\d+\.\d|⟩\s*\.\s*\d+\.\d|\d\.10\s*\^/.test(t0) ? t0.replace(/(\d)\.(?=\d)/g, '$1*') : t0;
  t = t.replace(/([*·])\s*10\s*-\s*(\d)(?![\d.,])/g, '$1 10^⟨-$2⟩'); // 6,70·10-4 zapisane bez podniesienia
  const z = zetony(t), pusty: Czlon = { t, po, pocz: null, kon: null };
  if (!z.length) return pusty;
  const od = (i: number, d: number, w: Wezel): Odczyt => ({ w, tekst: t.slice(z[i]!.a, z[d - 1]!.b) });
  const caly = czytajDzialanie(z);
  if (caly?.do === z.length) { const o = od(0, z.length, caly.w); return { ...pusty, pocz: samaLiczba(caly.w) ? o : wynikNaPoczatku(z, t) ?? o, kon: o }; }
  const pocz = wynikNaPoczatku(z, t) ?? (caly && (rozdziela(z[caly.do]!, z[caly.do + 1]) || slowo(z[caly.do]!)) ? od(0, caly.do, caly.w) : null);
  for (let s = 1; s < z.length; s++) {
    // w środku łańcucha działanie bez początku to połowa działania, chyba że oddziela je średnik albo szeroka przerwa
    if (!rozdziela(z[s - 1]!, z[s]) && !(pierwszy && (slowo(z[s - 1]!) || z[s - 1]!.k === '?'))) continue;
    const q = czytajDzialanie(z, s);
    if (q?.do === z.length) return { ...pusty, pocz, kon: od(s, z.length, q.w) };
  }
  return { ...pusty, pocz };
}

function czlony(w: Wiersz): Czlon[] {
  const L: Czlon[] = [];
  let a = 0;
  for (const m of w.t.matchAll(RELACJE)) { L.push(czlon(w.t.slice(a, m.index), m[0], !L.length)); a = m.index + m[0].length; }
  return L.length ? [...L, czlon(w.t.slice(a), null, false)] : [];
}

/** Ta sama budowa po obu stronach znaku równości: para (symbol, liczba) dla każdej litery. */
function dopasuj(s: Wezel, n: Wezel, pary: [string, Extract<Wezel, { k: 'liczba' }>][]): boolean {
  if (n.k === 'jednostka') return dopasuj(s, n.l, pary);
  if (s.k === 'symbol') {
    if (n.k === 'liczba') { pary.push([s.s, n]); return true; }
    return liczbowe(n) && (!!n.nawias || n.k === '*');
  }
  if (s.nawias && n.k === 'liczba' && !n.nawias) return true;
  if (s.k === 'liczba') return n.k === 'liczba';
  if (s.k !== n.k) return false;
  if ('arg' in s && 'arg' in n) return s.arg.length === n.arg.length && s.arg.every((q, i) => dopasuj(q, n.arg[i]!, pary));
  if ('r' in s && 'r' in n) return dopasuj(s.l, n.l, pary) && dopasuj(s.r, n.r, pary);
  return 'l' in s && 'l' in n && dopasuj(s.l, n.l, pary);
}

// „As = 12/150 + 14/300” to pręty φ12 co 150, nie dzielenie
const zapisPretow = (t: string): boolean => /^[\s(]*(φ?\s*(6|8|10|12|14|16|18|20|22|25|28|32)\s*\/\s*[1-4]?[0-9]0[\s)]*\+?\s*)+$/.test(t);
const przedzial = (v: number, h: number): Wartosc => ({ od: v - h, do: v + h, v });
const rowne = (o: { v: number; h: number }, v: number, h: number): boolean => wspolnaSkala(przedzial(o.v, o.h), przedzial(v, h), 0.0006) !== null;
/** O ile liczba różni się od wcześniejszej, z pominięciem potęgi dziesięciu. */
const odchylka = (jest: number, bylo: number): number => { const q = Math.abs(jest / bylo); return q / 10 ** Math.round(Math.log10(q)) - 1; };

const cyfry = (s: string): string => s.replace(/[.,]/, '').replace(/^0+/, '');
/** Pomyłka przy przepisywaniu: co najmniej cztery cyfry i jedna inna albo dwie sąsiednie przestawione. */
function podobneCyfry(a0: string, b0: string): boolean {
  const a = cyfry(a0), b = cyfry(b0);
  if (a.length !== b.length || a.length < 4) return false;
  const inne = [...a].flatMap((z, i) => (z === b[i] ? [] : [i]));
  return inne.length === 1 || (inne.length === 2 && inne[1] === inne[0]! + 1 && a[inne[0]!] === b[inne[1]!] && a[inne[1]!] === b[inne[0]!]);
}

/** Budowa działania bez liczb: a·b/c i d·e/f to ta sama. */
const budowa = (w: Wezel): string => {
  if (w.k === 'liczba') return 'N';
  if (w.k === 'jednostka') return budowa(w.l);
  return `${w.k}(${dzieci(w).map(budowa).join()})`;
};

const MALA_ROZNICA = 0.005;
function rozneWielkosci(arg: Wezel[], ile = 100): boolean {
  const v = arg.map((q) => Math.abs(policz(q).v)).filter((x) => x > 0);
  return v.length > 1 && Math.max(...v) / Math.min(...v) > ile;
}
const zJednostka = (w: Wezel): boolean => wszystkie(w).some((q) => q.k === 'jednostka');

/** Powody, dla których różnica może nie być błędem autora, tylko złym odczytaniem albo skrótem myślowym. */
function watpliwosciRachunku(A: Odczyt, B: Odczyt, L: Czlon[], i: number, p: Porownanie): string[] {
  const t = L[i]!.t, bezUlamkow = A.tekst.replace(/⟨[^⟨⟩]*⟩/g, '');
  const sumy = wszystkie(A.w).filter((q) => q.k === '+' || q.k === '-');
  const powody: [boolean, string][] = [
    [p.ponadZaokraglenia < MALA_ROZNICA, 'różnica ponad zaokrąglenia jest mniejsza niż 0,5%'],
    [/[*/]\s*[-+]\s+\d/.test(A.tekst), 'dwa znaki działania obok siebie'],
    [wszystkie(A.w).some((q) => 'arg' in q && rozneWielkosci(q.arg)), 'argumenty min albo max mogą być w różnych jednostkach'],
    [p.prawie, 'pasuje po zmianie jednostki jednego składnika'],
    [i === 0, 'działanie bez nazwy po lewej'],
    [A.tekst.includes(LUKA_ZNAK), 'puste miejsce po znaku działania, w pliku może brakować znaku'],
    [/^\(\d+\s*-\s*\d+\)$/.test(A.tekst.trim()), 'to może być zakres, a nie odejmowanie'],
    [A.tekst.trim().length < t.trim().length - 1, 'początek działania jest nieczytelny'],
    [/\d,\s|\s,\d/.test(t), 'liczba rozdzielona odstępem'],
    [/[\d)]\s*\/[^*+-]*\//.test(bezUlamkow), 'kilka kresek dzielenia bez nawiasów'],
    [sumy.some((q) => 'r' in q && zJednostka(q.l) !== zJednostka(q.r)), 'tylko część składników ma jednostkę'],
    [!samaLiczba(B.w), 'po prawej nie stoi jedna liczba'],
    [/\d\s*x\s*\d/.test(A.tekst) && !/[.,]/.test(A.tekst), 'to może być opis wymiarów'],
    [/\^⟨\s*0\s*⟩/.test(A.tekst), 'wykładnik zero'],
    [sumy.some((q) => 'r' in q && ileDzialan(q) > 1 && rozneWielkosci([q.l, q.r], 2e4)), 'składniki sumy są w różnych jednostkach'],
    [/\d\.\d/.test(A.tekst) && /\d,\d/.test(A.tekst) && /[)⟩]\s*\.|\.\s/.test(A.tekst), 'kropka może być mnożeniem'],
  ];
  return powody.flatMap(([tak, powod]) => (tak ? [powod] : []));
}

/** Znaczniki budowy zamienione na zwykły zapis. */
export const czytelnie = (t: string): string => t
  .replace(/⟨([^⟨⟩]*)⟩\/⟨([^⟨⟩]*)⟩/g, (_, a: string, b: string) => `${/[-+*/ ]/.test(a.trim()) ? `(${a})` : a}/${/[-+*/ ]/.test(b.trim()) ? `(${b})` : b}`)
  .replace(/_⟨([^⟨⟩]*)⟩/g, '_$1').replaceAll('⟨', '(').replaceAll('⟩', ')').replace(/\s+/g, ' ').trim();

const niedomkniety = (t: string): boolean => (t.match(/[(⟨]/g)?.length ?? 0) > (t.match(/[)⟩]/g)?.length ?? 0);
const NAJWIECEJ_WIERSZY = 4;

/** Wzór złamany na kilka wierszy: poprzedni kończy się znakiem działania albo otwartym nawiasem, albo następny zaczyna się znakiem. */
function polaczCiagi(W: Wiersz[]): Wiersz[] {
  const wynik: Wiersz[] = [];
  let ile = 1;
  for (const w of W) {
    if (/^\s*\d{1,3}\s*$/.test(w.t) && w.y < 70) continue; // numer strony
    const p = wynik.at(-1);
    const blisko = !!p && p.y - w.y < 3.2 * w.pismo && w.ramka[0] < p.ramka[2] && w.ramka[2] > p.ramka[0] && ile < NAJWIECEJ_WIERSZY;
    const znakNaKoncu = p?.t.match(/[-=+*/]\s*$/)?.[0].trim(), znakNaPoczatku = w.t.match(/^\s*[-=+*/]/)?.[0].trim();
    if (blisko && /[=≈]/.test(p.t) && /\d/.test(w.t) && !p.podkreslony && ((znakNaKoncu && znakNaKoncu !== '-') || (znakNaPoczatku && znakNaPoczatku !== '-') || niedomkniety(p.t))) {
      const dalej = znakNaKoncu && znakNaKoncu === znakNaPoczatku ? w.t.replace(/^\s*[-=+*/]/, '') : w.t;
      const [a, b] = [p.ramka, w.ramka];
      wynik[wynik.length - 1] = { ...w, t: `${p.t} ${dalej}`, ramka: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] };
      ile++;
    } else { wynik.push(w); ile = 1; }
  }
  return wynik;
}

interface Robocza extends Uwaga { nr: number; jest?: string; budowa?: string; /** zwykły tekst w jednym wierszu, bez ułamków i pierwiastków złożonych z położenia */ wprost?: boolean }

/** Ten sam zapis z tym samym wynikiem, przepisany na kilka stron, to jedna uwaga z listą stron. */
function bezPowtorzen(uwagi: Uwaga[]): Uwaga[] {
  const wg = new Map<string, Uwaga>();
  for (const u of uwagi) {
    const klucz = u.rodzaj === 'norma' ? u.opis.split(' | ').slice(0, 2).join() : `${u.rodzaj}|${u.opis}`, o = wg.get(klucz);
    if (o) o.strony.push(u.str); else wg.set(klucz, u);
  }
  return [...wg.values()];
}

export function sprawdz(strony: Strona[]): WynikSprawdzenia {
  const Rm = pismo(strony), W = strony.flatMap((s) => polaczCiagi(wiersze(s, Rm)));
  const uwagi: Robocza[] = [];
  const stan = new Map<string, Zapamietana[]>(), wyniki: Zapamietana[] = [], widziane = new Set<string>();
  const zobacz = (t: string): void => { for (const m of t.matchAll(/\d+(?:[.,]\d+)?/g)) widziane.add(String(parseFloat(m[0].replace(',', '.')))); };
  const materialy = materialyPracy(W.map((w) => w.t));
  let policzonych = 0, podstawien = 0;
  const budowy = new Map<string, { zgodne: number; niezgodne: number }>();

  W.forEach((w, nr) => {
    const L = czlony(w);
    if (!L.length) { zobacz(w.t); return; }
    const zglos = (u: Omit<Robocza, 'str' | 'ramka' | 'pewna' | 'strony' | 'nr'>): void => { uwagi.push({ ...u, str: w.str, strony: [w.str], ramka: w.ramka, pewna: !u.watpliwosci.length, nr }); };
    // wiersz, który jest dalszym ciągiem poprzedniego, nie ma własnej lewej strony
    const pop = W[nr - 1];
    const ciag = !!pop && pop.str === w.str && pop.y - w.y < 3.2 * Rm && pop.t.includes('=') && !/\d\s*(\)|%|‰|[A-Za-z]{1,4}(\^⟨-?\d⟩)?(\/[a-z]+)?(\^⟨\d⟩)?)?[\s.,;]*$/.test(pop.t.split('=').at(-1)!);
    const nazwa = L[0]!.kon?.w.k === 'symbol' ? L[0]!.kon.w.s : null;

    L.forEach(({ kon: A, po }, i) => {
      const B = L[i + 1]?.pocz, przed = L[i - 1];
      if (przed && !(przed.kon && ileDzialan(przed.kon.w) && !samaLiczba(przed.kon.w))) zobacz(przed.t);
      if (!A) return;
      const rowna = po === '=' || po === '≈';

      if (B && rowna && !liczbowe(A.w) && liczbowe(B.w) && ileDzialan(A.w)) {
        const pary: [string, Extract<Wezel, { k: 'liczba' }>][] = [];
        if (dopasuj(A.w, B.w, pary)) {
          podstawien++;
          for (const [s, l] of pary) {
            const h = stan.get(s)?.filter((q) => w.str - q.w.str <= 2), o = h?.at(-1);
            if (!h || !o || l.s === 'π') continue;
            const roz = odchylka(l.v, o.v), pol = 0.5 * 10 ** -l.d;
            if (Math.abs(roz) < 0.06 && !h.slice(-4).some((q) => rowne(q, l.v, pol))) {
              zglos({ rodzaj: 'przepisana', opis: `${czytelnie(s)} ${l.s} | było ${o.s} (s.${o.w.str}) | ${czytelnie(w.t).slice(0, 80)}`, roz, jest: l.s, watpliwosci: podobneCyfry(l.s, o.s) ? [] : ['ta sama litera może znaczyć co innego'] });
            }
          }
        }
      }

      if (B && rowna && liczbowe(A.w) && liczbowe(B.w) && !samaLiczba(A.w) && ileDzialan(A.w) && !zapisPretow(A.tekst)
        && !(i === 0 && (ciag || /^\s*[-+*/]/.test(w.t))) && !(po === '≈' && !samaLiczba(B.w)) && przed?.po !== '≈' && !w.podkreslony) {
        const p = porownaj(A.w, B.w, A.tekst, po === '≈' ? 0.02 : undefined);
        if (Number.isFinite(p.wychodzi) && Number.isFinite(p.roznica)) {
          policzonych++;
          const b = budowa(A.w), ile = budowy.get(b) ?? { zgodne: 0, niezgodne: 0 };
          budowy.set(b, ile);
          if (p.zgodne) ile.zgodne++; else ile.niezgodne++;
          if (!p.zgodne) zglos({ rodzaj: 'rachunek', budowa: b, wprost: !/[⟨√^]/.test(A.tekst.replace(/10\s*\^⟨\s*-?\d+\s*⟩/g, '')), watpliwosci: watpliwosciRachunku(A, B, L, i, p), opis: `${czytelnie(A.tekst)} = ${czytelnie(B.tekst)} | wychodzi ${Number(p.wychodzi.toPrecision(5))}`, roz: p.roznica });
        }
      }

      if (liczbowe(A.w) && ileDzialan(A.w)) {
        for (const u of sprawdzNorme(A.w, materialy)) zglos({ rodzaj: 'norma', opis: `${u.wzor}: ${u.jest} | powinno być ${u.powinno} | ${czytelnie(A.tekst).slice(0, 90)}`, roz: 0, watpliwosci: [] });
      }

      if (liczbowe(A.w) && !samaLiczba(A.w) && ileDzialan(A.w)) {
        for (const q of wszystkie(A.w)) {
          if (q.k !== 'liczba' || q.d === 0 || q.s.replace(/[.,]/, '').replace(/^0+/, '').length < 3 || widziane.has(String(q.v))) continue;
          const blisko = wyniki.filter((o) => nr - o.nr <= 14 && o.v !== q.v && Math.abs(q.v / o.v - 1) < 0.03 && o.s.length === q.s.length && !rowne(o, q.v, 0.5 * 10 ** -q.d)).at(-1);
          if (blisko && !uwagi.some((u) => u.nr === nr && u.jest === q.s)) {
            zglos({ rodzaj: 'znikad', opis: ` ${q.s} | było ${blisko.s} (s.${blisko.w.str}) | ${czytelnie(w.t).slice(0, 80)}`, roz: odchylka(q.v, blisko.v), jest: q.s, watpliwosci: podobneCyfry(q.s, blisko.s) ? [] : ['to może być inna wielkość'] });
          }
        }
      }
    });

    const ostatni = L.findLast((c, i) => i > 0 && /[=≈]/.test(L[i - 1]!.po ?? '') && c.pocz && samaLiczba(c.pocz.w));
    const l = ostatni ? samaLiczba(ostatni.pocz!.w) : null;
    if (l) {
      const o = { v: l.v, h: 0.5 * 10 ** -l.d, s: l.s, w, nr };
      wyniki.push(o);
      if (nazwa) stan.set(nazwa, [...(stan.get(nazwa) ?? []), o]);
    }
    zobacz(w.t);
  });
  for (const u of uwagi) {
    // wzór, który nigdzie w tej pracy się nie zgadza, świadczy raczej o złym odczytaniu niż o błędzie autora
    if (u.budowa && !budowy.get(u.budowa)!.zgodne && !u.wprost) { u.pewna = false; u.watpliwosci.push('żadne działanie o tej budowie w tej pracy się nie zgadza'); }
  }
  return { uwagi: bezPowtorzen(uwagi.map(({ nr: _nr, jest: _jest, budowa: _b, wprost: _w, ...u }) => u)), policzonych, podstawien };
}

