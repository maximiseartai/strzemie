import { execFile } from 'node:child_process';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

const zProfil = z.object({
  razy: z.number(),
  profil: z.object({
    nodes: z.array(z.object({ id: z.number(), callFrame: z.object({ functionName: z.string(), url: z.string(), lineNumber: z.number() }) })),
    samples: z.array(z.number()),
    timeDeltas: z.array(z.number()),
  }),
});

export interface CzasFunkcji {
  readonly funkcja: string;
  readonly ms: number;
}

export interface Przyrost {
  readonly funkcja: string;
  readonly dawniejMs: number;
  readonly terazMs: number;
}

export interface WersjaDoProfilu {
  readonly katalog: string;
  readonly plik: string;
}

const NAJWIECEJ_FUNKCJI = 8;

const NAJMNIEJSZY_PRZYROST_CZESC = 0.005;

export function czasyFunkcji(zapis: string, katalog: string): CzasFunkcji[] {
  const odczytane = odczytajJson(zProfil, zapis);

  if (!odczytane.ok) throw new Error(odczytane.powod);

  const { razy, profil: { nodes, samples, timeDeltas } } = odczytane.dane;

  const nazwy = new Map(nodes.map(({ id, callFrame: { functionName, url } }) => [id, `${functionName || '(bez nazwy)'}${url.startsWith('file:') ? ` ${relative(katalog, fileURLToPath(url))}` : functionName.startsWith('(') ? '' : ' Node'}`]));

  const suma = new Map<string, number>();

  samples.forEach((id, nr) => {
    const nazwa = nazwy.get(id) ?? '(nieznana)';

    suma.set(nazwa, (suma.get(nazwa) ?? 0) + (timeDeltas[nr] ?? 0) / 1000 / razy);
  });

  return [...suma].map(([funkcja, ms]) => ({ funkcja, ms }));
}

export function krotszeZDwoch(jeden: readonly CzasFunkcji[], drugi: readonly CzasFunkcji[]): CzasFunkcji[] {
  const drugie = new Map(drugi.map(({ funkcja, ms }) => [funkcja, ms]));

  return jeden.map(({ funkcja, ms }) => ({ funkcja, ms: Math.min(ms, drugie.get(funkcja) ?? 0) }));
}

export function najwiekszePrzyrosty(dawniej: readonly CzasFunkcji[], teraz: readonly CzasFunkcji[]): Przyrost[] {
  const dawne = new Map(dawniej.map(({ funkcja, ms }) => [funkcja, ms]));

  const calosc = teraz.reduce((suma, { ms }) => suma + ms, 0);

  return teraz
    .flatMap(({ funkcja, ms }) => {
      const dawniejMs = dawne.get(funkcja) ?? 0;

      return ms - dawniejMs > NAJMNIEJSZY_PRZYROST_CZESC * calosc ? [{ funkcja, dawniejMs, terazMs: ms }] : [];
    })
    .toSorted((a, b) => b.terazMs - b.dawniejMs - (a.terazMs - a.dawniejMs))
    .slice(0, NAJWIECEJ_FUNKCJI);
}

async function sprofiluj({ katalog, plik }: WersjaDoProfilu, nazwa: string): Promise<CzasFunkcji[]> {
  const { stdout } = await promisify(execFile)(process.execPath, [join(import.meta.dirname, 'do-profilu.ts'), join(katalog, plik), nazwa], { maxBuffer: 2 ** 28 });

  return czasyFunkcji(stdout, katalog);
}

const ms = (liczba: number): string => liczba.toFixed(3).replace('.', ',');

export async function coUroslo(dawna: WersjaDoProfilu, obecna: WersjaDoProfilu, nazwa: string): Promise<string[]> {
  const pierwsze = [await sprofiluj(dawna, nazwa), await sprofiluj(obecna, nazwa)] as const;

  const powtorzone = [await sprofiluj(dawna, nazwa), await sprofiluj(obecna, nazwa)] as const;

  const przyrosty = najwiekszePrzyrosty(krotszeZDwoch(pierwsze[0], powtorzone[0]), krotszeZDwoch(pierwsze[1], powtorzone[1]));

  return przyrosty.length === 0
    ? ['żadna funkcja nie urosła wyraźnie, więc to raczej szum maszyny']
    : przyrosty.map(({ funkcja, dawniejMs, terazMs }) => `+${ms(terazMs - dawniejMs)} ms na raz (${ms(dawniejMs)} → ${ms(terazMs)}): ${funkcja}`);
}
