import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { wczytajBadania, type Badanie } from './belki.ts';
import { zaokr } from './statystyka.ts';

const GRUPY = { zginanie: 'zginanie', scinanieZeStrzemionami: 'scinanieZeStrzemionami', scinanieBezStrzemion: 'scinanieBezStrzemion' } as const;

const KWANTYLI = 100;

const zWyniki = z.object({ belki: z.array(z.object({ id: z.string(), grupa: z.string(), zmierzone: z.number(), model: z.number() })) });

function kwantyle(stosunki: readonly number[]): number[] {
  const rosnaco = stosunki.toSorted((a, b) => a - b);

  return Array.from({ length: KWANTYLI }, (_, i) => {
    const miejsce = ((i + 0.5) / KWANTYLI) * (rosnaco.length - 1);
    const nizej = Math.floor(miejsce);

    return zaokr(rosnaco[nizej]! + (miejsce - nizej) * (rosnaco[Math.min(nizej + 1, rosnaco.length - 1)]! - rosnaco[nizej]!), 4);
  });
}

function zakres(belki: readonly Badanie[], cecha: (b: Badanie) => number | null): [number, number] | null {
  const wartosci = belki.flatMap((b) => cecha(b) ?? []);

  return wartosci.length === 0 ? null : [zaokr(Math.min(...wartosci), 2), zaokr(Math.max(...wartosci), 2)];
}

const zeStrzemion = (b: Badanie, cecha: (Asw: number, s: number, d: number) => number): number | null => (b.Asw && b.s && b.d ? cecha(b.Asw, b.s, b.d) : null);

export function policzRozrzut() {
  const { belki } = zWyniki.parse(JSON.parse(readFileSync(new URL('./wyniki.json', import.meta.url), 'utf8')));
  const badania = new Map(wczytajBadania().belki.map((b) => [b.id, b]));

  const grupa = (nazwa: string) => {
    const wyniki = belki.filter((b) => b.grupa === nazwa);
    const zbadane = wyniki.map((b) => badania.get(b.id)!);

    return {
      belek: wyniki.length,
      kwantyle: kwantyle(wyniki.map((b) => b.zmierzone / b.model)),
      zbadano: {
        betonMPa: zakres(zbadane, (b) => b.fc_walec)!,
        wysokoscUzytecznaMm: zakres(zbadane, (b) => b.d)!,
        stopienZbrojeniaProcent: zakres(zbadane, (b) => (b.d ? (100 * b.As) / (b.b * b.d) : null))!,
        rozstawDoWysokosci: nazwa === GRUPY.scinanieZeStrzemionami ? zakres(zbadane, (b) => zeStrzemion(b, (_, s, d) => s / d)) : null,
        stopienStrzemionProcent: nazwa === GRUPY.scinanieZeStrzemionami ? zakres(zbadane, (b) => zeStrzemion(b, (Asw, s) => (100 * Asw) / (b.b * s))) : null,
      },
    };
  };

  return { zginanie: grupa(GRUPY.zginanie), scinanieZeStrzemionami: grupa(GRUPY.scinanieZeStrzemionami), scinanieBezStrzemion: grupa(GRUPY.scinanieBezStrzemion) };
}

export function trescPliku(): string {
  const grupy = Object.entries(policzRozrzut()).map(([nazwa, { belek, kwantyle: k, zbadano }]) => {
    const granice = Object.entries(zbadano).map(([cecha, v]) => `${cecha}: ${v ? `[${v.join(', ')}]` : 'null'}`);

    return `  ${nazwa}: {\n    belek: ${belek},\n    zbadano: { ${granice.join(', ')} },\n    kwantyle: [\n      ${k.join(', ')},\n    ],\n  },`;
  });

  return `export const ROZRZUT_LABORATORIOW = {\n${grupy.join('\n')}\n} as const;\n`;
}

if (process.argv.includes('--zapisz')) writeFileSync(new URL('../../pakiety/silnik/src/dane/rozrzut-laboratoriow.ts', import.meta.url), trescPliku());
