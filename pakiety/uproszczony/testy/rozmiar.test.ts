/** Eksperyment z krótszą tabelą, na kopii i z podstawionymi `claude` i `uv`. Żaden model nie jest uruchamiany. */
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { jsonNaZestaw, NAZWY_WARIANTU, policzMiary, wejscieRekordu, WIELKOSCI, zOcena } from '@strzemie/zestaw';
import { kluczPrzekroju, sprawdzKod, wykonaj } from '@strzemie/zestaw/node';
import { punktyPar, werdykt } from '../../../eksperyment/rozmiar.ts';

const SKRYPTY = resolve(import.meta.dirname, '../../../eksperyment');
let kopia: string;
const plik = (...c: string[]) => join(kopia, '60-120', ...c);
const czytaj = (...c: string[]) => readFileSync(plik(...c), 'utf8');
const oryginal = (...c: string[]) => readFileSync(join(SKRYPTY, ...c), 'utf8');
const skrypt = (nazwa: string, ...argumenty: string[]) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(SKRYPTY, `${nazwa}.ts`), ...argumenty], {
    encoding: 'utf8', env: { ...process.env, STRZEMIE_EKSPERYMENT: plik(), PATH: `${join(kopia, 'bin')}:${process.env.PATH}` },
  });
  return { status, tekst: stdout + stderr };
};
const zdarzenia = (): string[] => czytaj('zapytania.tsv').trim().split('\n').map((w) => w.split('\t').slice(1).join(' '));
const blokPlanu = (tekst: string) => JSON.parse(/^```json plan\n([\s\S]*?)^```$/m.exec(tekst)![1]!) as Record<string, unknown>;

/** Bez pliku `tryb` oddaje stałe liczby. Plik `tryb` udaje limit użycia albo przerwaną sesję. */
const ATRAPA_CLAUDE = `#!/usr/bin/env node
const fs = require('node:fs');
fs.readFileSync(0);
const tryb = fs.existsSync('TRYB') ? fs.readFileSync('TRYB', 'utf8') : '';
if (tryb === 'limit') { console.log(JSON.stringify({ is_error: true, api_error_status: 429, result: 'limit', modelUsage: {} })); process.exit(1); }
if (tryb === 'przerwana') { console.log(JSON.stringify({ is_error: true, api_error_status: null, result: 'przerwana', modelUsage: { atrapa: {} } })); process.exit(1); }
const kod = 'export function oblicz(b) {\\n  return { y1: b.x6 * b.x3 * 4e-4, y2: 300, y3: 40, y4: 0.2, y5: 20 };\\n}';
console.log(JSON.stringify({ result: '\`\`\`js\\n' + kod + '\\n\`\`\`\\n', modelUsage: { atrapa: {} } }));
`;
const ATRAPA_UV = `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const cele = process.argv.filter((a) => a.endsWith('.csv'));
console.log(JSON.stringify(Object.fromEntries(cele.map((c) => [path.basename(c), fs.readFileSync(c, 'utf8').trim().split('\\n').slice(1).map(() => [100, 300, 40, 0.2, 20])]))));
`;
const tryb = (t: string) => writeFileSync(join(kopia, 'tryb'), t);

beforeAll(() => {
  kopia = mkdtempSync(join(tmpdir(), 'strzemie-rozmiar-'));
  for (const p of ['PLAN.md', 'zamrozenie.json', 'zbiory', 'proby']) cpSync(join(SKRYPTY, p), join(kopia, p), { recursive: true });
  mkdirSync(join(kopia, 'bin'));
  for (const [nazwa, tresc] of [['claude', ATRAPA_CLAUDE.replaceAll("'TRYB'", JSON.stringify(join(kopia, 'tryb')))], ['uv', ATRAPA_UV]] as const) {
    writeFileSync(join(kopia, 'bin', nazwa), tresc);
    chmodSync(join(kopia, 'bin', nazwa), 0o755);
  }
  mkdirSync(plik());
  writeFileSync(plik('PLAN.md'), oryginal('60-120', 'PLAN.md')
    .replace('"prob": 5', '"prob": 1').replace(/"wyjatki": .*/, '"wyjatki": { "A120-1": 1 },').replace('"zapytan": 41', '"zapytan": 5')
    .replace('"liczba": 2000', '"liczba": 60').replace('"liczba": 1000', '"liczba": 40').replace('"liczba": 300 ', '"liczba": 20 '));
});
afterAll(() => rmSync(kopia, { recursive: true }));

describe('eksperyment z krótszą tabelą', { timeout: 150_000 }, () => {
  it('zmienia tylko liczbę belek i ziarna, a wszystko inne bierze z pierwszego eksperymentu', () => {
    const [pierwszy, drugi] = [blokPlanu(oryginal('PLAN.md')), blokPlanu(oryginal('60-120', 'PLAN.md'))];
    for (const pole of ['model', 'wysilek', 'prob', 'zbiory', 'progi']) expect(drugi[pole], pole).toEqual(pierwszy[pole]);

    expect(skrypt('przygotuj')).toMatchObject({ status: 0 });
    expect(czytaj('zbiory', 'pokazowy.json')).toBe(oryginal('zbiory', 'pokazowy.json'));
    const pelne = oryginal('wejscie', 'A', 'polecenie.md').trimEnd().split('\n');
    const naglowek = pelne.findIndex((w) => w.startsWith('x1,'));
    for (const belek of [60, 120]) {
      const oczekiwane = [pelne[0]!.replace('240', String(belek)), ...pelne.slice(1, naglowek + 1 + belek)];
      expect(czytaj('wejscie', `A${belek}`, 'polecenie.md').trimEnd().split('\n')).toEqual(oczekiwane);
      expect(czytaj('wejscie', `A${belek}`, 'polecenie.md')).toBe(oryginal('60-120', 'wejscie', `A${belek}`, 'polecenie.md'));
    }
  });

  it('limit użycia nie zużywa zapytania, przerwana sesja zużywa, a po wyczerpaniu skrypt odmawia', () => {
    tryb('limit');
    expect(skrypt('uruchom-probe', 'A60', '1').status).toBe(75);
    tryb('przerwana');
    expect(skrypt('uruchom-probe', 'A60', '1').status).toBe(1);
    tryb('');
    for (const [w, r] of [['A60', '0'], ['A120', '0'], ['A120', '1'], ['A60', '1']] as const) {
      expect(skrypt('uruchom-probe', w, '1', r).status).toBe(0);
      expect(skrypt('sprawdz-probe', w, '1', r).status).toBe(0);
    }
    expect(skrypt('uruchom-probe', 'A120', '1', '2')).toMatchObject({ status: 1, tekst: expect.stringContaining('najwyżej 1 rund') });
    expect(skrypt('uruchom-probe', 'A60', '1', '2')).toMatchObject({ status: 76, tekst: expect.stringContaining('5 zapytań') });
    expect(existsSync(plik('proby', 'A60-1', 'runda-2', 'odpowiedz.md'))).toBe(false);
    expect(zdarzenia()).toEqual([
      'A60-1/0 start', 'A60-1/0 odmowa', 'A60-1/0 start', 'A60-1/0 błąd', ...['A60-1/0', 'A120-1/0', 'A120-1/1', 'A60-1/1'].flatMap((c) => [`${c} start`, `${c} odpowiedź`]),
      'A60-1/2 start', 'A60-1/2 odmowa',
    ]);
  });

  it('ocenia nowe kody i stary kod A na tych samych, nowych belkach', () => {
    expect(skrypt('zamroz').status).toBe(0);
    expect(skrypt('test-koncowy')).toMatchObject({ status: 0 });
    const ocena = zOcena.parse(JSON.parse(czytaj('wyniki', 'ocena.json')));
    expect(ocena.metody.filter((m) => m.rodzaj === 'llm').map((m) => m.id)).toEqual(['llm-A60', 'llm-A120', 'llm-A240']);

    const klucze = (tekst: string) => jsonNaZestaw(tekst).rekordy.map(kluczPrzekroju);
    const dawne = new Set(['pokazowy', 'sprawdzajacy', 'kalibracyjny', 'testowy', 'poza_zakresem', 'trudny'].flatMap((z) => klucze(oryginal('zbiory', `${z}.json`))));
    for (const z of ['testowy', 'poza_zakresem', 'trudny']) expect(klucze(czytaj('zbiory', `${z}.json`)).filter((k) => dawne.has(k)), z).toEqual([]);

    const proby = JSON.parse(czytaj('wyniki', 'proby.json')) as Record<string, (number | null)[]>;
    expect(Object.keys(proby)).toEqual(['A60', 'A120', 'A240']);
    expect(proby.A60).toEqual(proby.A120);
    expect(proby.A240![0]).toBeLessThan(proby.A60![0]!);
  });
});

describe('zapisany wynik', () => {
  const zamrozenie = (...c: string[]) => JSON.parse(oryginal(...c, 'zamrozenie.json')) as { algorytmy: { wariant: string; kod: string; k: Record<string, number> }[] };
  const ocena = zOcena.parse(JSON.parse(oryginal('60-120', 'wyniki', 'ocena.json')));

  it.each(['A60', 'A120', 'A240'])('kod %s odtwarza swoje błędy z jedynej oceny', (id) => {
    const { kod: zrodlo } = (id === 'A240' ? zamrozenie() : zamrozenie('60-120')).algorytmy.find((a) => a.wariant === (id === 'A240' ? 'A' : id))!;
    const nazwy = NAZWY_WARIANTU.A;
    const kontrola = sprawdzKod(zrodlo, { nazwy });
    if (!kontrola.ok) throw new Error(kontrola.bledy.join(' '));
    const { k } = ocena.metody.find((m) => m.id === `llm-${id}`)!;
    for (const zbior of ['testowy', 'poza_zakresem', 'trudny'] as const) {
      const { rekordy } = jsonNaZestaw(oryginal('60-120', 'zbiory', `${zbior}.json`));
      const w = wykonaj({ kod: kontrola.kod, nazwy, wiersze: rekordy.map(wejscieRekordu) });
      if (!w.ok) throw new Error(w.bledy.join(' '));
      for (const { wielkosc, wersja, miary } of ocena.wiersze.filter((v) => v.metoda === `llm-${id}` && v.zbior === zbior)) {
        const mnoznik = wersja === 'bezpieczna' ? k[wielkosc]! : 1;
        expect(policzMiary(rekordy, wielkosc, w.wyniki.map((v) => v[WIELKOSCI.indexOf(wielkosc)]! * mnoznik)), `${zbior} ${wielkosc} ${wersja}`).toEqual(miary);
      }
    }
  });
});

describe('werdykt według reguł zapisanych w planie', () => {
  const pelna = [5, 6, 7, 8, null];
  it('liczy pary: niedziałająca próba przegrywa, a dwie niedziałające remisują', () => {
    expect(punktyPar([4, 4, 4, 4, 4], pelna)).toBe(25);
    expect(punktyPar([9, 9, 9, 9, null], pelna)).toBe(4.5);
    expect(punktyPar(pelna, pelna)).toBe(12.5);
  });

  it.each([
    [1.25, pelna, 'tak samo dobry', 'nie widać różnicy'],
    [0.8, pelna, 'tak samo dobry', 'nie widać różnicy'],
    [1.26, pelna, 'gorszy', 'mógł to być przypadek'],
    [0.79, pelna, 'lepszy', 'mógł to być przypadek'],
    [1.26, [9, 9, 9, null, null], 'gorszy', 'mógł to być przypadek'],
    [1.26, [9, 9, 9, 9, 9], 'gorszy', 'mógł to być przypadek'],
    [0.79, [4, 4, 4, 4, 4], 'lepszy', 'z powodu liczby belek'],
    [1.1, [4, 4, 4, 4, 4], 'tak samo dobry', 'zwykła próba wypada lepiej'],
    [1.26, [4, 4, 4, 4, 4], 'gorszy', 'przeczą'],
    [1.26, [9, 9, null, null, null], null, 'za mało'],
  ] as const)('%s raza kary, próby %j: %s', (stosunek, proby, kod, zdanie) => {
    expect(werdykt(stosunek, proby, pelna)).toEqual({ kod, zdanie: expect.stringContaining(zdanie) });
  });
});
