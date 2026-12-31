import { describe, expect, it } from 'vitest';
import { drogaZeStartu } from '../leniwe.ts';

const IMPORTY = new Map([['main.tsx', ['powloka.tsx']], ['powloka.tsx', ['przekroj.tsx', 'wykresy.tsx']], ['przekroj.tsx', ['zapis.ts', 'powloka.tsx']], ['zapis.ts', ['/pakiety/wymiana/src/index.ts']]]);

const graf = { start: ['main.tsx'], importy: (m: string): readonly string[] => IMPORTY.get(m) ?? [] };

describe('moduł, który ma się wczytywać leniwie', () => {
  it('gdy trafi do startu, budowa pokazuje całą drogę', () => { expect(drogaZeStartu(graf, '/pakiety/wymiana/')).toEqual(['main.tsx', 'powloka.tsx', 'przekroj.tsx', 'zapis.ts', '/pakiety/wymiana/src/index.ts']); });

  it('gdy nikt go nie importuje wprost, nie ma o czym mówić, także w kółku importów', () => { expect(drogaZeStartu(graf, '/node_modules/three/')).toEqual([]); });
});
