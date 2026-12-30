/** Cały przebieg eksperymentu na kopii planu, z podstawionymi `claude` i `uv`. Żaden model nie jest uruchamiany. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { csvNaRekordy, jsonNaZestaw, zOcena } from '../src/index.ts';

const SKRYPTY = resolve(import.meta.dirname, '../../../eksperyment');
let katalog: string;
const plik = (...c: string[]) => join(katalog, ...c);
const czytaj = (...c: string[]) => readFileSync(plik(...c), 'utf8');
const skrypt = (nazwa: string, ...argumenty: string[]) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(SKRYPTY, `${nazwa}.ts`), ...argumenty], {
    encoding: 'utf8', env: { ...process.env, STRZEMIE_EKSPERYMENT: katalog, PATH: `${plik('bin')}:${process.env.PATH}`, CLAUDECODE: '1', CLAUDE_EFFORT: 'low', T3CODE_THREAD_ID: 'x' },
  });
  return { status, tekst: stdout + stderr };
};

/** Pierwsza odpowiedź ma pętlę, a poprawka to stałe liczby. To atrapa, nie algorytm. */
const ATRAPA_CLAUDE = `#!/usr/bin/env node
const fs = require('node:fs');
const polecenie = fs.readFileSync(0, 'utf8');
fs.appendFileSync(${JSON.stringify('LOG')}, JSON.stringify({ argumenty: process.argv.slice(2), katalog: fs.readdirSync('.'), srodowisko: Object.keys(process.env), dlugosc: polecenie.length }) + '\\n');
const nazwy = polecenie.includes('x15') ? ['y1', 'y2', 'y3', 'y4', 'y5'] : ['m_rd_knm', 'v_rd_kn', 't_rd_knm', 'w_k_mm', 'f_mm'];
const pierwsza = polecenie.includes('x15') && !polecenie.includes('TWÓJ POPRZEDNI KOD');
const kod = 'export function oblicz(b) {\\n' + (pierwsza ? '  while (true) {}\\n' : '') + '  return { ' + nazwy.map((n, i) => n + ': ' + [100, 300, 40, 0.2, 20][i]).join(', ') + ' };\\n}';
console.log(JSON.stringify({ result: 'Oto kod:\\n\\n\`\`\`js\\n' + kod + '\\n\`\`\`\\n', modelUsage: { atrapa: {} } }));
`;
const ATRAPA_UV = `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const cele = process.argv.filter((a) => a.endsWith('.csv'));
console.log(JSON.stringify(Object.fromEntries(cele.map((c) => [path.basename(c), fs.readFileSync(c, 'utf8').trim().split('\\n').slice(1).map(() => [100, 300, 40, 0.2, 20])]))));
`;

beforeAll(() => {
  katalog = mkdtempSync(join(tmpdir(), 'strzemie-eksperyment-'));
  mkdirSync(plik('bin'));
  for (const [nazwa, tresc] of [['claude', ATRAPA_CLAUDE.replace('"LOG"', JSON.stringify(plik('claude.log')))], ['uv', ATRAPA_UV]] as const) {
    writeFileSync(plik('bin', nazwa), tresc);
    chmodSync(plik('bin', nazwa), 0o755);
  }
  const plan = readFileSync(join(SKRYPTY, 'PLAN.md'), 'utf8');
  writeFileSync(plik('PLAN.md'), plan
    .replace('"prob": 5', '"prob": 1').replace('"liczba": 2000', '"liczba": 60').replace('"liczba": 1000', '"liczba": 40').replace('"liczba": 300 ', '"liczba": 20 '));
});
afterAll(() => rmSync(katalog, { recursive: true }));

describe('eksperyment od planu do oceny', { timeout: 150_000 }, () => {
  it('repozytorium trzyma skrót obecnego planu, a polecenie A nie zdradza dziedziny', () => {
    expect(skrypt('przygotuj').status).toBe(0);
    const plan = readFileSync(join(SKRYPTY, 'PLAN.md'));
    expect(JSON.parse(readFileSync(join(SKRYPTY, 'skroty.json'), 'utf8')).plan).toBe(createHash('sha256').update(plan).digest('hex'));
    expect(czytaj('wejscie', 'C', 'polecenie.md')).toBe(readFileSync(join(SKRYPTY, 'wejscie', 'C', 'polecenie.md'), 'utf8'));
    const a = czytaj('wejscie', 'A', 'polecenie.md');
    expect(a).not.toMatch(/beton|żelb|stal|belk|norm|zgin|ścin|skręc|rys|ugię|eurokod|mpa|\bkn|\bmm\b|_/i);
    expect(a.split('\n').filter((w) => /^[\d.]+(,[\d.]+){19}$/.test(w))).toHaveLength(240);
    expect(czytaj('wejscie', 'C', 'polecenie.md')).not.toMatch(/^[\d.]+,/m);
    for (const w of ['A', 'B', 'C']) expect(czytaj('wejscie', w, 'polecenie.md')).not.toMatch(/stal_plynie|ctg_v|ogranicza_v|pokazowy|P-0000|\{\{/);
  });

  it('ślepa sesja dostaje tylko polecenie, bez narzędzi, plików i śladu sesji nadrzędnej', () => {
    expect(skrypt('uruchom-probe', 'A', '1').status).toBe(0);
    const wpis = JSON.parse(czytaj('claude.log').trim()) as { argumenty: string[]; katalog: string[]; srodowisko: string[]; dlugosc: number };
    expect(wpis.argumenty[wpis.argumenty.indexOf('--tools') + 1]).toBe('');
    expect(wpis.argumenty).toEqual(expect.arrayContaining(['--safe-mode', '--strict-mcp-config', '--no-session-persistence']));
    expect(wpis.katalog).toEqual([]);
    expect(wpis.srodowisko.filter((k) => /^(CLAUDE|T3|STRZEMIE)/.test(k) && k !== 'CLAUDE_CONFIG_DIR' && k !== 'CLAUDE_CODE_OAUTH_TOKEN')).toEqual([]);
    expect(wpis.dlugosc).toBe(czytaj('wejscie', 'A', 'polecenie.md').length);
    expect(skrypt('uruchom-probe', 'A', '1')).toMatchObject({ status: 1, tekst: expect.stringContaining('nie losujemy ponownie') });
  });

  it('błędny kod wraca do autora z opisem, a poprawiony ze zbiorczymi miarami i bez pojedynczych belek', () => {
    expect(skrypt('sprawdz-probe', 'A', '1', '0').tekst).toContain('Niedozwolona instrukcja (WhileStatement)');
    expect(skrypt('uruchom-probe', 'A', '1', '1').status).toBe(0);
    expect(skrypt('sprawdz-probe', 'A', '1', '1').tekst).toMatch(/^y1 \| [\d.]+ \|/m);
    const poprawka = czytaj('proby', 'A-1', 'runda-2', 'polecenie.md');
    expect(poprawka).toContain('TWÓJ POPRZEDNI KOD\n```js\nexport function oblicz(b) {');
    expect(poprawka).not.toMatch(/S-0000|\{\{/);
    expect(skrypt('uruchom-probe', 'C', '1', '1')).toMatchObject({ status: 1, tekst: expect.stringContaining('najwyżej 0 rund') });
  });

  it('nie zamraża niekompletnych prób, a potem ocenia dokładnie raz, z ziarnem ze skrótu', () => {
    expect(skrypt('zamroz')).toMatchObject({ status: 1, tekst: expect.stringContaining('B-1/0, C-1/0') });
    for (const w of ['B', 'C']) {
      expect(skrypt('uruchom-probe', w, '1').status).toBe(0);
      expect(skrypt('sprawdz-probe', w, '1').status).toBe(0);
    }
    expect(skrypt('test-koncowy').status).toBe(1);
    expect(skrypt('zamroz').status).toBe(0);
    expect(skrypt('zamroz').status).toBe(1);

    const koniec = skrypt('test-koncowy');
    expect(koniec.tekst).toContain('| testowy | m_rd_knm | llm-A |');
    const ocena = zOcena.parse(JSON.parse(czytaj('wyniki', 'ocena.json')));
    const skrot = czytaj('zamrozenie.sha256').trim();
    expect(ocena.zamrozenie).toBe(skrot);
    expect(ocena.zbiory.map((z) => [z.zbior, z.liczba, z.ziarno])).toEqual(
      [['testowy', 60], ['poza_zakresem', 40], ['trudny', 20]].map((z) => [...z, Number.parseInt(skrot.slice(0, 8), 16)]));
    expect(new Set(ocena.metody.map((m) => m.rodzaj))).toEqual(new Set(['wzorzec', 'wzor', 'potegowy', 'gbr', 'llm']));

    // Atrapa zwraca stałe 100 kNm, więc najgorsza belka to ta o najmniejszej nośności.
    const testowy = jsonNaZestaw(czytaj('zbiory', 'testowy.json')).rekordy;
    expect(csvNaRekordy(czytaj('zbiory', 'testowy.csv'))).toEqual(testowy);
    const naj = ocena.wiersze.find((w) => w.zbior === 'testowy' && w.metoda === 'llm-B' && w.wielkosc === 'm_rd_knm' && w.wersja === 'srodkowa')!.miary.najgorszy!;
    const najslabsza = testowy.reduce((a, b) => (b.m_rd_knm < a.m_rd_knm ? b : a));
    expect(naj.id).toBe(najslabsza.id);
    expect(naj.odchylka).toBeCloseTo((100 / najslabsza.m_rd_knm - 1) * 100, 6);

    expect(skrypt('test-koncowy')).toMatchObject({ status: 1, tekst: expect.stringContaining('już się odbył') });
    expect(skrypt('przygotuj').status).toBe(1);
  });

  it('zmiana planu po zapisaniu skrótów zatrzymuje wszystko', () => {
    rmSync(plik('wyniki'), { recursive: true });
    copyFileSync(plik('PLAN.md'), plik('PLAN.bak'));
    writeFileSync(plik('PLAN.md'), czytaj('PLAN.md').replace('"mape": 3', '"mape": 30'));
    expect(skrypt('test-koncowy')).toMatchObject({ status: 1, tekst: expect.stringContaining('PLAN.md zmienił się') });
    expect(existsSync(plik('wyniki', 'ocena.json'))).toBe(false);
  });
});
