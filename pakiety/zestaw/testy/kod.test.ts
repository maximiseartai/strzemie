import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { LINIE_BAZOWE, NAZWY_JAWNE, NAZWY_WARIANTU } from '../src/index.ts';
import { sprawdzKod, wykonaj } from '../src/node.ts';
import { argumentyProcesu } from '../src/wykonaj.ts';

const nazwy = { wejscia: ['a', 'c'], wyjscia: ['r'] };
const funkcja = (tresc: string) => `export function oblicz(b) {\n${tresc}\n}\n`;
const bledy = (zrodlo: string) => {
  const w = sprawdzKod(zrodlo, { nazwy });
  return w.ok ? [] : w.bledy;
};

describe('kontrola kodu przed uruchomieniem', () => {
  it('przepuszcza dozwolone konstrukcje i liczy działania, stałe i linie', () => {
    const w = sprawdzKod(funkcja(`  // komentarz się nie liczy
  const { a, c: szer } = b;
  let x = 0.9 * a / 1e6;

  if (x > 2 && szer < 3) { x *= 1.07; } else x = Math.max(0, x - 1);
  return { r: x > 5 ? 5 : -x ** 2 };`.replace('-x ** 2', 'x ** 2')), { nazwy });
    // Działania: * / > < *= max - > **. Stałe: 0,9; 3; 1,07; 5; 5. Zero, 1, 2 i 1e6 się nie liczą.
    expect(w).toMatchObject({ ok: true, zlozonosc: { dzialania: 9, stale: 5, linie: 6 } });
  });

  it('przyjmuje też kod z typami i wszystkie linie bazowe', () => {
    expect(sprawdzKod('export function oblicz(b: { a: number }): { r: number } { return { r: b.a }; }', { nazwy }).ok).toBe(true);
    for (const l of LINIE_BAZOWE) {
      expect(sprawdzKod(`export ${l.oblicz.toString()}`, { nazwy: { ...NAZWY_JAWNE, wyjscia: [l.wielkosc] }, limity: null })).toMatchObject({ ok: true });
    }
  });

  it.each([
    ['import', `import fs from 'node:fs';\n${funkcja('return { r: 1 };')}`],
    ['druga funkcja', `function pomoc() { return 1; }\n${funkcja('return { r: 1 };')}`],
    ['stała poza funkcją', `const K = 3;\n${funkcja('return { r: 1 };')}`],
    ['inna nazwa', 'export function szacuj(b) { return { r: 1 }; }'],
    ['funkcja asynchroniczna', 'export async function oblicz(b) { return { r: 1 }; }'],
    ['domyślny parametr', 'export function oblicz(b = fetch("http://x")) { return { r: 1 }; }'],
    ['pętla while', funkcja('while (true) {} return { r: 1 };')],
    ['pętla for', funkcja('for (let i = 0; i < 3; i++) {} return { r: 1 };')],
    ['rekurencja', funkcja('return { r: oblicz(b).r };')],
    ['tablica', funkcja('const t = [1, 2, 3]; return { r: 1 };')],
    ['tekst', funkcja('const t = "abc"; return { r: 1 };')],
    ['szablon', funkcja('const t = `abc`; return { r: 1 };')],
    ['wyrażenie regularne', funkcja('const t = /a/; return { r: 1 };')],
    ['funkcja strzałkowa', funkcja('const f = () => 1; return { r: f() };')],
    ['process', funkcja('process.exit(0); return { r: 1 };')],
    ['require', funkcja('const fs = require("fs"); return { r: 1 };')],
    ['import dynamiczny', funkcja('import("node:fs"); return { r: 1 };')],
    ['fetch', funkcja('fetch(b.a); return { r: 1 };')],
    ['eval', funkcja('eval(b.a); return { r: 1 };')],
    ['globalThis', funkcja('return { r: globalThis };')],
    ['this', funkcja('return { r: this };')],
    ['ucieczka przez konstruktor', funkcja('return { r: b.constructor.constructor };')],
    ['pole w nawiasie', funkcja('return { r: b["a"] };')],
    ['__proto__', funkcja('return { r: 1, __proto__: b };')],
    ['zmiana wejścia', funkcja('b.a = 1; return { r: 1 };')],
    ['podmiana Math', funkcja('const Math = b; return { r: 1 };')],
    ['losowość', funkcja('return { r: Math.random() };')],
    ['data', funkcja('return { r: Date.now() };')],
    ['throw', funkcja('throw b;')],
    ['nieistniejące wejście', funkcja('return { r: b.m_rd_knm };')],
    ['brak pola wyniku', funkcja('return { };')],
    ['dodatkowe pole wyniku', funkcja('return { r: 1, x: 2 };')],
    ['brak return na końcu', funkcja('if (b.a > 1) return { r: 1 };')],
    ['błąd składni', funkcja('return { r: 1 ')],
  ])('odrzuca: %s', (_, zrodlo) => {
    expect(bledy(zrodlo).length).toBeGreaterThan(0);
  });

  it('pilnuje limitów z polecenia', () => {
    const wierszy = (n: number) => funkcja(`${Array.from({ length: n }, (_, i) => `const v${i} = b.a;`).join('\n')}\nreturn { r: 1 };`);
    expect(bledy(wierszy(57))).toEqual([]);
    expect(bledy(wierszy(58))).toEqual(['Kod ma 61 wierszy, a limit to 60.']);
    expect(bledy(funkcja(`return { r: ${Array.from({ length: 26 }, (_, i) => i + 11.5).join(' + ')} };`))).toEqual(['Kod ma 26 stałych liczbowych, a limit to 25.']);
    expect(bledy(funkcja(`return { r: b.a${' + b.a'.repeat(121)} };`))).toEqual(['Kod ma 121 działań, a limit to 120.']);
  });

  it('wariant A zna tylko x1 do x15 i y1 do y5', () => {
    const wynik = 'return { y1: 1, y2: 1, y3: 1, y4: 0, y5: b.x15 };';
    expect(sprawdzKod(funkcja(wynik), { nazwy: NAZWY_WARIANTU.A }).ok).toBe(true);
    expect(sprawdzKod(funkcja(wynik.replace('x15', 'b_mm')), { nazwy: NAZWY_WARIANTU.A }).ok).toBe(false);
  });
});

// Tu kod omija pierwszą kontrolę, żeby sprawdzić, czy drugi mur stoi sam.
describe('osobny proces', () => {
  const uruchom = (tresc: string, wiersze = [[1, 2], [3, 4]]) => wykonaj({ kod: `function oblicz(b) { ${tresc} }`, nazwy, wiersze, limitMs: 400 });

  it('oddaje wyniki w kolejności belek', () => {
    expect(uruchom('return { r: b.a * 10 + b.c };')).toEqual({ ok: true, wyniki: [[12], [34]], czas: null });
  });

  it.each([
    ['nieskończona pętla', 'while (true) {}', /limit czasu/],
    ['nieskończona pętla w obietnicy', 'Promise.resolve().then(() => { while (true) {} }); return { r: 1 };', /limit czasu/],
    ['zapełnianie pamięci', 'const t = []; for (;;) t.push(new Array(1e6).fill(b));', /limit (pamięci|czasu)/],
    ['kod z tekstu', 'return { r: b.constructor.constructor("return process")() };', /Code generation from strings disallowed/],
    ['import dynamiczny', 'import("node:fs"); return { r: import("node:fs") };', /./],
    ['NaN', 'return { r: b.a > 2 ? NaN : 1 };', /r: 1 z 2 wyników.*NaN/],
    ['nieskończoność', 'return { r: 1 / 0 };', /r: 2 z 2 wyników.*Infinity/],
    ['wartość ujemna', 'return { r: -b.a };', /wartość ujemna/],
    ['tekst zamiast liczby', 'return { r: "12" };', /nie są skończone/],
    ['brak wyniku', 'return {};', /undefined/],
    ['wyjątek', 'throw new TypeError("zly");', /TypeError: zly/],
  ])('zatrzymuje: %s', (_, tresc, powod) => {
    const w = uruchom(tresc);
    expect(w.ok).toBe(false);
    if (!w.ok) expect(w.bledy.join(' ')).toMatch(powod);
  });

  it('kod nie widzi niczego, czym mógłby sięgnąć do plików, sieci albo procesu', () => {
    const nazwyGlobalne = ['process', 'require', 'module', 'fetch', 'WebSocket', 'XMLHttpRequest', 'setTimeout', 'setImmediate', 'queueMicrotask',
      'performance', 'Buffer', 'Worker', 'WebAssembly', 'SharedArrayBuffer', 'navigator', 'structuredClone'];
    expect(uruchom(`return { r: ${nazwyGlobalne.map((n) => `(typeof ${n} === 'undefined' ? 0 : 1)`).join(' + ')} };`, [[1, 1]])).toMatchObject({ ok: true, wyniki: [[0]] });
  });

  const katalog = realpathSync(mkdtempSync(join(tmpdir(), 'strzemie-ochrona-')));
  afterAll(() => rmSync(katalog, { recursive: true }));

  it('a gdyby kod jednak dostał się do procesu, ten nie może czytać, pisać ani uruchamiać niczego', () => {
    const skrypt = join(katalog, 'zly.mjs');
    writeFileSync(join(katalog, 'sekret.txt'), 'x');
    writeFileSync(skrypt, `
      import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { Worker } from 'node:worker_threads';
      const proby = {
        odczyt: () => fs.readFileSync(${JSON.stringify(join(katalog, 'sekret.txt'))}), zapis: () => fs.writeFileSync(${JSON.stringify(join(katalog, 'nowy.txt'))}, 'x'),
        proces: () => { const w = spawnSync('ls'); if (w.error) throw w.error; }, watek: () => new Worker('1', { eval: true }),
      };
      const wynik = {};
      for (const [n, f] of Object.entries(proby)) { try { f(); wynik[n] = 'udalo sie'; } catch (e) { wynik[n] = e.code; } }
      console.log(JSON.stringify({ ...wynik, srodowisko: Object.keys(process.env).length }));`);
    const { stdout } = spawnSync(process.execPath, argumentyProcesu(skrypt), { encoding: 'utf8', env: {} });
    expect(JSON.parse(stdout)).toMatchObject({ odczyt: 'ERR_ACCESS_DENIED', zapis: 'ERR_ACCESS_DENIED', proces: 'ERR_ACCESS_DENIED', watek: 'ERR_ACCESS_DENIED' });
  });

  it('mierzy czas większy od pustej pętli, a dłuższy kod trwa dłużej', () => {
    const wiersze = Array.from({ length: 100 }, (_, i) => [i + 1, i + 2]);
    const mediana = (tresc: string) => {
      const w = wykonaj({ kod: `function oblicz(b) { ${tresc} }`, nazwy, wiersze, powtorzenia: 7 });
      if (!w.ok) throw new Error(w.bledy.join());
      const srodek = (t: number[]) => [...t].sort((a, b) => a - b)[3]!;
      return { oblicz: srodek(w.czas!.oblicz), narzut: srodek(w.czas!.narzut) };
    };
    const potegi = mediana(`return { r: ${Array.from({ length: 20 }, (_, i) => `(b.a + ${i}) ** 0.37`).join(' + ')} };`);
    expect(potegi.oblicz).toBeGreaterThan(20 * potegi.narzut);
    expect(potegi.oblicz).toBeGreaterThan(5 * mediana('return { r: b.a * b.c };').oblicz);
  });
});
