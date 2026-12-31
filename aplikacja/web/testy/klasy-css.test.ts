import { globSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = resolve(import.meta.dirname, '../src');

const czytaj = (plik: string): string => readFileSync(resolve(SRC, plik), 'utf8');

const klasyStylu = (css: string): ReadonlySet<string> => new Set([...css.replaceAll(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(-?[_a-z][\w-]*)/gi)].map((m) => m[1]!));

function klasyKtorychNieMa(plik: string, tresc: string, styl: (sciezka: string) => string): string[] {
  return [...tresc.matchAll(/^import (\w+) from '(\.[^']+\.module\.css)';$/gm)].flatMap(([, nazwa, sciezka]) => {
    const klasy = klasyStylu(styl(join(dirname(plik), sciezka!)));

    return [...tresc.matchAll(new RegExp(String.raw`(?<![\w./'])${nazwa}\.(\w+)`, 'g'))]
      .flatMap((uzycie) => (klasy.has(uzycie[1]!) ? [] : [`${plik}:${tresc.slice(0, uzycie.index).split('\n').length} ${uzycie[0]}`]));
  });
}

describe('klasy ze stylów', () => {
  it('każda użyta klasa istnieje, więc usunięty styl nie znika z ekranu po cichu', () => {
    const pliki = globSync('**/*.tsx', { cwd: SRC }).toSorted();

    expect(pliki.length).toBeGreaterThan(80);
    expect(pliki.flatMap((plik) => klasyKtorychNieMa(plik, czytaj(plik), czytaj))).toEqual([]);
  });

  it('zgłasza klasę, której nie ma, z miejscem użycia', () => {
    const ekran = "import css from './a.module.css';\n\nexport const A = () => <p className={css.jest}><b className={css.znikla} /></p>;\n";

    expect(klasyKtorychNieMa('x/A.tsx', ekran, () => '/* .znikla */\n.jest { margin: 0; }')).toEqual(['x/A.tsx:3 css.znikla']);
  });
});
