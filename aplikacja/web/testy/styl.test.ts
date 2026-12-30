/**
 * Pilnuje jednej skali: kolory, odstępy, pismo, grubości i promienie pochodzą z `styl/tokeny.css`.
 * Gdy ten test zgłosi błąd, użyj najbliższego tokenu. Nową wartość dodaje się tylko w tokenach i tylko wtedy, gdy zmieści się w limicie.
 */
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PISMO, PLYTKA } from '../src/ui/etykiety.ts';

const SRC = resolve(import.meta.dirname, '../src');
const TOKENY = 'styl/tokeny.css';
const czytaj = (plik: string) => readFileSync(resolve(SRC, plik), 'utf8');

const INTERFEJS = ['tlo', 'tekst', 'tekst-2', 'chwyt', 'zle'];
const DANE = ['dane-1', 'dane-2', 'dane-3', 'sciskanie', 'rozciaganie'];
const KOLOR = `var\\(--(?:${[...INTERFEJS, ...DANE].join('|')})\\)`;
/** Trzy kroki, z których powstaje każdy odcień. */
const ODCIEN = new RegExp(`color-mix\\(in oklab, ${KOLOR} (?:5|15|50)%, (?:${KOLOR}|transparent)\\)`, 'g');
const SUROWY_KOLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch|color)\(|\b(?:white|black|red|blue|green|gr[ae]y|orange|yellow|pink|purple)\b/i;
/** Jedyne miejsce poza bryłą, w którym gradient coś znaczy. */
const LEGENDA = 'scena/Legenda.tsx';

const bezKomentarzy = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, (k) => k.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/.*$/gm, '$1');

/** Zostaje to, czego skala nie zna. Zero, `auto`, obliczenia na tokenach i wymiary kartki w milimetrach są dozwolone. */
function obcyOdstep(wartosc: string): string | undefined {
  const reszta = wartosc
    .replaceAll(/var\(--(?:o-\d|brzeg|cel|pole|znak)\)|env\([\w-]+\)|\b(?:calc|max|min)\b|!important/g, ' ')
    .replaceAll(/\b\d+(?:\.\d+)?mm\b/g, ' ');
  return /(?<![\w.])\d*\.?\d+(?:px|rem|em|ch|%|vw|vh)|var\(--[\w-]+\)/.exec(reszta)?.[0];
}

export function bledyStylu(plik: string, tresc: string): string[] {
  const bledy: string[] = [];
  const zglos = (indeks: number, co: string) => bledy.push(`${plik}:${tresc.slice(0, indeks).split('\n').length} ${co}`);
  const kod = bezKomentarzy(tresc);
  const bezOdcieni = kod.replace(ODCIEN, (m) => ' '.repeat(m.length));

  for (const m of bezOdcieni.matchAll(/color-mix\([^;'"`]*/g)) zglos(m.index, `odcień spoza trzech kroków 5, 15 i 50%: ${m[0]}`);
  for (const m of kod.matchAll(/(?:(?:linear|radial|conic)-gradient|<(?:linear|radial)Gradient)/g)) if (plik !== LEGENDA) zglos(m.index, `gradient: ${m[0]}`);

  if (!plik.endsWith('.css')) {
    // W kodzie kolor jest zawsze w cudzysłowie, a słowa w rodzaju `red` są zwykłym tekstem.
    for (const m of kod.matchAll(/(['"`])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\1|(['"`])(?:rgba?|hsla?|oklch)\(/gi)) zglos(m.index, `kolor spoza tokenów: ${m[0]}`);
    for (const m of kod.matchAll(/fontSize\s*[=:]\s*\{?\s*['"]?\d|font-size['"]?\s*[:=]\s*\{?['"]?\d/g)) zglos(m.index, `rozmiar pisma w kodzie: ${m[0]}`);
    return bledy;
  }

  for (const m of bezOdcieni.matchAll(/(?<=[;{]\s*)(--?[\w-]+|[a-z-]+)\s*:\s*([^;{}]+)/g)) {
    const [, wlasciwosc = '', surowa = ''] = m;
    const wartosc = surowa.trim();
    const blad = (co: string) => zglos(m.index, `${co}: ${wlasciwosc}: ${wartosc}`);
    if (SUROWY_KOLOR.test(wartosc)) blad('kolor spoza tokenów');
    if (wlasciwosc === 'font-size' && !/^(?:var\(--t-[123]\)|inherit)$/.test(wartosc) && !(plik === 'styl/baza.css' && wartosc === '0.8em')) blad('pismo spoza skali');
    if (wlasciwosc === 'font' && wartosc !== 'inherit') blad('pismo spoza skali');
    if (wlasciwosc === 'font-weight' && !/^(?:400|600|inherit)$/.test(wartosc)) blad('grubość spoza skali');
    if (/^(?:margin|padding|gap|row-gap|column-gap)/.test(wlasciwosc) && obcyOdstep(wartosc)) blad('odstęp spoza skali');
    if (/^border(?:-[\w-]+)?-radius$/.test(wlasciwosc) && !/^var\(--r(?:-chwyt)?\)$/.test(wartosc)) blad('promień spoza skali');
  }
  return bledy;
}

describe('skala wizualna', () => {
  const pliki = globSync('**/*.{css,ts,tsx}', { cwd: SRC }).filter((p) => p !== TOKENY).sort();
  const tokeny = bezKomentarzy(czytaj(TOKENY));
  const nazwy = (wzor: RegExp) => [...new Set([...tokeny.matchAll(wzor)].map((m) => m[1]!))].sort();

  it('każdy plik bierze wartości z tokenów', () => {
    expect(pliki.length).toBeGreaterThan(80);
    expect(pliki.flatMap((p) => bledyStylu(p, czytaj(p)))).toEqual([]);
  });

  it('tokeny mieszczą się w limitach: 5 kolorów interfejsu, 5 danych, 7 odstępów, 5 rozmiarów, 2 promienie', () => {
    expect(nazwy(/--([\w-]+):\s*#/g)).toEqual([...INTERFEJS, ...DANE].sort());
    expect(nazwy(/--(o-\d+):/g).length).toBeLessThanOrEqual(7);
    expect(nazwy(/--(t-\d+):/g).length).toBeLessThanOrEqual(5);
    expect(nazwy(/--(r(?:-\w+)?):/g)).toEqual(['r', 'r-chwyt']);
  });

  it('każda użyta zmienna istnieje', () => {
    // Te nazwy ustawia Base UI w trakcie działania.
    const biblioteki = /^--(?:available-height|anchor-width|transform-origin|(?:collapsible|accordion)-panel-height|toast-[\w-]+)$/;
    const tresci = pliki.map((p) => [p, bezKomentarzy(czytaj(p))] as const);
    const znane = new Set([tokeny, ...tresci.map(([, t]) => t)].flatMap((t) => [...t.matchAll(/(--[\w-]+)['"]?\s*:/g)].map((m) => m[1]!)));
    const obce = tresci.flatMap(([p, t]) => [...t.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!).filter((n) => !znane.has(n) && !biblioteki.test(n)).map((n) => `${p} ${n}`));
    expect(obce).toEqual([]);
  });

  it('kod rysunków zna te same wymiary co style', () => {
    expect(tokeny).toContain(`--t-1: ${PISMO}px`);
    expect(tokeny).toContain(`--r: ${PLYTKA.promien}px`);
  });

  it.each([
    ['kolor', 'a.module.css', '.a { color: #ff0000; }'],
    ['kolor z nazwy', 'a.module.css', '.a {\n  background: white;\n}'],
    ['kolor w cieniu', 'a.module.css', '.a { box-shadow: 0 1px 2px rgb(0 0 0 / 0.1); }'],
    ['odcień spoza kroków', 'a.module.css', '.a { color: color-mix(in oklab, var(--tekst) 20%, var(--tlo)); }'],
    ['odcień z obcego koloru', 'a.module.css', '.a { color: color-mix(in oklab, var(--marka) 15%, var(--tlo)); }'],
    ['odstęp', 'a.module.css', '.a { padding: var(--o-1) 20px; }'],
    ['odstęp w calc', 'a.module.css', '.a { margin-left: calc(var(--o-2) + 3px); }'],
    ['pismo', 'a.module.css', '.a { font-size: 14px; }'],
    ['grubość', 'a.module.css', '.a { font-weight: 550; }'],
    ['promień', 'a.module.css', '.a { border-radius: 10px; }'],
    ['gradient', 'a.module.css', '.a { background: linear-gradient(var(--tlo), var(--tekst)); }'],
    ['kolor w kodzie', 'a.tsx', "const x = <path stroke=\"#c91190\" />;"],
    ['pismo w kodzie', 'a.tsx', 'const x = <text fontSize={9} />;'],
    ['gradient w kodzie', 'a.tsx', 'const x = <linearGradient id="a" />;'],
  ])('zgłasza: %s', (_, plik, tresc) => {
    expect(bledyStylu(plik, tresc)).toHaveLength(1);
  });

  it('nie zgłasza tokenów, zera, obliczeń na tokenach i komentarzy', () => {
    const dobre = `.a {\n  /* zamiast #fff i 14px */\n  margin: 0 auto calc(-1 * var(--o-2));\n  padding: 11mm var(--brzeg);\n  color: var(--tekst);
  background: color-mix(in oklab, var(--tekst) 5%, var(--tlo));\n  font-size: var(--t-1);\n  border-radius: var(--r);\n}`;
    expect(bledyStylu('a.module.css', dobre)).toEqual([]);
  });
});
