import { describe, expect, it } from 'vitest';

import { blizniaczeNazwy } from '../lint/blizniacze-nazwy.ts';

const uwagi = (pliki: readonly string[], files: readonly string[] = []): string[] => blizniaczeNazwy(['a/tsconfig.json', ...pliki], () => JSON.stringify({ files })).map(({ plik }) => plik);

describe('pliki różniące się tylko wielkością liter', () => {
  it('ekran obok rachunku o tej samej nazwie dostaje uwagę', () => {
    expect(uwagi(['a/src/Wplyw.tsx', 'a/src/wplyw.ts'])).toEqual(['a/src/Wplyw.tsx']);
  });

  it('ekran wpisany wprost do projektu ma typy', () => {
    expect(uwagi(['a/src/Wplyw.tsx', 'a/src/wplyw.ts'], ['src/Wplyw.tsx'])).toEqual([]);
  });

  it('ta sama nazwa w innym folderze nie przeszkadza', () => {
    expect(uwagi(['a/src/Wplyw.tsx', 'a/inne/wplyw.ts', 'a/src/skala.ts'])).toEqual([]);
  });
});
