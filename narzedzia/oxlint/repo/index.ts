import { readdirSync } from 'node:fs';

import { eslintCompatPlugin, type Rule } from '@oxlint/plugins';

import type { Przyklad } from './przyklad.ts';

interface PlikReguly {
  readonly regula: Rule;
  readonly zle: readonly Przyklad[];
  readonly dobre?: readonly Przyklad[];
}

const KATALOG = new URL('reguly/', import.meta.url);

const pliki = readdirSync(KATALOG).filter((plik) => plik.endsWith('.ts'));

export const REGULY: Readonly<Record<string, PlikReguly>> = Object.fromEntries(
  await Promise.all(pliki.map(async (plik): Promise<readonly [string, PlikReguly]> => [plik.slice(0, -'.ts'.length), await import(new URL(plik, KATALOG).href)])),
);

export default eslintCompatPlugin({
  meta: { name: 'repo' },
  rules: Object.fromEntries(Object.entries(REGULY).map(([nazwa, { regula }]) => [nazwa, regula])),
});
