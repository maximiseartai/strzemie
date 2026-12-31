import { parseArgs } from 'node:util';

import type { FullConfig } from '@playwright/test';

import { zajmijPrzegladarki } from './zamek.ts';

export const NAJWYZEJ_PROCESOW = 2;

export function zaDuzoPrzegladarek(system: NodeJS.Platform, projekty: readonly unknown[], procesow: number): string | undefined {
  if (system !== 'darwin' || (projekty.length === 1 && procesow <= NAJWYZEJ_PROCESOW)) {
    return undefined;
  }

  return `Na Macu testy w przeglądarce biegną po jednym projekcie i najwyżej w ${NAJWYZEJ_PROCESOW} procesach, bo większa liczba przeglądarek na karcie graficznej potrafi wylogować użytkownika. Dodaj na przykład --project=chromium --workers=${NAJWYZEJ_PROCESOW}.`;
}

export default function jedenProjektNaraz({ projects, workers }: Pick<FullConfig, 'projects' | 'workers'>): () => void {
  const { project = projects.map(({ name }) => name) } = parseArgs({ args: process.argv.slice(2), strict: false, options: { project: { type: 'string', multiple: true } } }).values;

  const odmowa = zaDuzoPrzegladarek(process.platform, [project].flat(), workers);

  if (odmowa !== undefined) {
    throw new Error(odmowa);
  }

  return zajmijPrzegladarki();
}
