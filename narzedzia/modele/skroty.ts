import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Opis } from './opis.ts';

const POCZATEK_DEKLARACJI = String.raw`(?:export )?(?:default )?(?:async )?(?:function|const|let|class|interface|type)`;

const NAZWA = /^[\w$]+$/u;

export function trescDeklaracji(kod: string, nazwa: string): string | null {
  if (!NAZWA.test(nazwa)) throw new Error(`„${nazwa}” nie jest nazwą deklaracji.`);
  const poczatek = new RegExp(String.raw`^${POCZATEK_DEKLARACJI} ${nazwa}\b`, 'mu').exec(kod)?.index;

  if (poczatek === undefined) return null;
  const nastepna = new RegExp(String.raw`^(?:${POCZATEK_DEKLARACJI} |/\*\*|// )`, 'gmu');
  nastepna.lastIndex = poczatek + 1;
  const koniec = nastepna.exec(kod)?.index ?? kod.length;

  return kod.slice(poczatek, koniec).trim();
}

const skrot = (tekst: string): string => createHash('sha256').update(tekst.replaceAll(/\s+/gu, ' ')).digest('hex').slice(0, 16);

export function policzSkroty(katalog: string, kod: Opis['kod']): Record<string, string> {
  return Object.fromEntries(
    Object.entries(kod).flatMap(([plik, nazwy]) => {
      const tresc = readFileSync(join(katalog, plik), 'utf8');

      return nazwy.map((nazwa) => {
        const deklaracja = trescDeklaracji(tresc, nazwa);

        if (deklaracja === null) throw new Error(`W ${plik} nie ma już „${nazwa}”. Popraw tabelę kodu w opis.json i model.`);

        return [`${plik}#${nazwa}`, skrot(deklaracja)] as const;
      });
    }),
  );
}

export function zmienione(zapisane: Opis['skroty'], dzisiejsze: Opis['skroty']): string[] {
  return Object.entries(dzisiejsze).flatMap(([miejsce, wartosc]) => (zapisane[miejsce] === wartosc ? [] : [miejsce]));
}
