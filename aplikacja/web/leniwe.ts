import type { Plugin } from 'vite';

export const LENIWE = ['/pakiety/wymiana/', '/node_modules/katex/', '/node_modules/three/'] as const;

export interface GrafModulow {
  readonly start: readonly string[];
  readonly importy: (modul: string) => readonly string[];
}

export function drogaZeStartu({ start, importy }: GrafModulow, cel: string): string[] {
  const poprzedni = new Map<string, string | null>(start.map((m) => [m, null]));

  for (const modul of poprzedni.keys()) {
    if (modul.includes(cel)) {
      const droga = [modul];

      for (let q = poprzedni.get(modul); q; q = poprzedni.get(q)) droga.unshift(q);

      return droga;
    }

    for (const dalej of importy(modul)) if (!poprzedni.has(dalej)) poprzedni.set(dalej, modul);
  }

  return [];
}

const zRepo = (modul: string): string => modul.replace(/^.*?(?=\/(?:aplikacja|pakiety|node_modules)\/)/, '').slice(1);

export const leniweModuly: Plugin = {
  name: 'strzemie-leniwe-moduly',
  apply: 'build',
  generateBundle() {
    const start = [...this.getModuleIds()].filter((id) => this.getModuleInfo(id)?.isEntry);

    const drogi = LENIWE.flatMap((cel) => { const droga = drogaZeStartu({ start, importy: (id) => this.getModuleInfo(id)?.importedIds ?? [] }, cel);

 return droga.length > 0 ? [droga.map(zRepo).join('\n  → ')] : []; });

    if (drogi.length > 0) {
      this.error(`Ten moduł ma się wczytywać dopiero wtedy, gdy jest potrzebny, a trafił do startu programu. Zamień jeden z tych importów na import().\n  ${drogi.join('\n\n  ')}`);
    }
  },
};
