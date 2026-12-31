import { globSync, readFileSync } from 'node:fs';
import { dirname, normalize, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(import.meta.dirname, '../src');

const czytaj = (plik: string): string => readFileSync(resolve(SRC, plik), 'utf8');

type Wlasciwosci = ReadonlyMap<string, string>;

function regulyKlas(css: string): Map<string, Map<string, string>> {
  const klasy = new Map<string, Map<string, string>>();

  for (const [, selektory, cialo] of css.replaceAll(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const s of selektory!.split(',')) {
      const klasa = /^\.([\w-]+)$/.exec(s.trim())?.[1];

      if (klasa === undefined) continue;
      const swoje = klasy.get(klasa) ?? new Map<string, string>();

      for (const [, nazwa, wartosc] of cialo!.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)) swoje.set(nazwa!, wartosc!.trim());
      klasy.set(klasa, swoje);
    }
  }

  return klasy;
}

const sporne = (a: Wlasciwosci | undefined, b: Wlasciwosci | undefined): string[] => [...(a ?? [])].flatMap(([k, v]) => (b?.has(k) && b.get(k) !== v ? [k] : []));

export function zaleznoscOdKolejnosci(plik: string, kod: string, style: (sciezka: string) => string): string[] {
  const arkusze = new Map([...kod.matchAll(/import (\w+) from '([^']+\.module\.css)'/g)].map(([, nazwa, sciezka]) => [nazwa!, normalize(`${dirname(plik)}/${sciezka!}`)]));

  return [...kod.matchAll(/className=\{(`[^`]*`|[^}]*)\}/g)].flatMap(([, wyrazenie]) => {
    const klasy = [...wyrazenie!.matchAll(/\b(\w+)\.(\w+)/g)].flatMap(([, arkusz, klasa]) => { const sciezka = arkusze.get(arkusz!);

      return sciezka ? [{ sciezka, klasa: klasa! }] : []; });

    return klasy.flatMap((a, i) => klasy.slice(i + 1).flatMap((b) => {
      const co = a.sciezka === b.sciezka ? [] : sporne(regulyKlas(style(a.sciezka)).get(a.klasa), regulyKlas(style(b.sciezka)).get(b.klasa));

      return co.length > 0 ? [`${plik}: .${a.klasa} z ${a.sciezka} i .${b.klasa} z ${b.sciezka} ustawiają ${co.join(', ')}. Dopisz element do tej, która ma wygrać, na przykład svg.${b.klasa}`] : [];
    }));
  });
}

const dwaArkusze = (zwyciezca: string) => (sciezka: string): string => (sciezka === 'a.module.css' ? '.plotno,\n.nakladka { position: absolute; width: 100% }' : `${zwyciezca} { position: static; color: red }`);

describe('dwie klasy z różnych plików na jednym elemencie', () => {
  it('nie ustawiają tej samej właściwości z tą samą siłą, bo o wyniku decydowałaby kolejność plików w paczce', () => {
    expect(globSync('**/*.tsx', { cwd: SRC }).flatMap((plik) => zaleznoscOdKolejnosci(plik, czytaj(plik), czytaj))).toEqual([]);
  });

  it('łapie rysunek, który w zbudowanej wersji odkleił się od kartki', () => {
    const kod = "import a from './a.module.css';\nimport b from './b.module.css';\nconst x = <svg className={`${a.nakladka} ${b.rysunek}`} />;";

    expect(zaleznoscOdKolejnosci('X.tsx', kod, dwaArkusze('.rysunek'))).toEqual([expect.stringContaining('ustawiają position.')]);
    expect(zaleznoscOdKolejnosci('X.tsx', kod, dwaArkusze('svg.rysunek'))).toEqual([]);
  });
});
