import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';

import { ustapEkranowi } from '../ustap-ekranowi.ts';
import { regulyKonfiguracji, wczytajModele, zostawReguly, type Model } from './opis.ts';
import { policzSkroty, zmienione } from './skroty.ts';
import { sprawdzModel, znajdzNarzedzia, type Narzedzia, type Werdykt } from './tlc.ts';

const KATALOG = join(import.meta.dirname, '../..');

const NARAZ = process.env.CI === undefined ? 2 : availableParallelism();

interface Proba {
  readonly opis: string;
  readonly nazwa: string;
  readonly specyfikacja: string;
  readonly konfiguracja: string;
  readonly spodziewane: 'trzyma' | 'pada';
}

const opisWerdyktu = (w: Werdykt): string => (w.stan === 'trzyma' ? `trzyma w ${w.stanow} stanach` : w.stan === 'pada' ? `pada ${w.regula}` : `błąd modelu:\n${w.wyjscie}`);

function proby({ obszar, nazwa, specyfikacja, konfiguracje, opis }: Model): Proba[] {
  const jestZnane = (regula: string, plik: string): boolean => Object.hasOwn(opis.znane, regula) && opis.znane[regula]?.konfiguracja === basename(plik);

  const samaRegula = (regula: string, wybrana: (plik: string) => boolean): string => {
    const konfiguracja = konfiguracje.find(({ plik, tresc }) => wybrana(plik) && regulyKonfiguracji(tresc).includes(regula));

    return zostawReguly(konfiguracja?.tresc ?? '', (inna) => inna === regula);
  };

  return [
    ...konfiguracje.map(({ plik, tresc }): Proba => ({ opis: `${obszar}: obietnice z ${basename(plik)}`, nazwa, specyfikacja, konfiguracja: zostawReguly(tresc, (regula) => !jestZnane(regula, plik)), spodziewane: 'trzyma' })),
    ...Object.entries(opis.znane).map(([regula, { konfiguracja, co }]): Proba => ({ opis: `${obszar}: znane naruszenie ${regula}: ${co}`, nazwa, specyfikacja, konfiguracja: samaRegula(regula, (plik) => basename(plik) === konfiguracja), spodziewane: 'pada' })),
    ...opis.mutacje.map(({ nazwa: mutacja, zamien: [stare, nowe], lamie, konfiguracja }): Proba => ({ opis: `${obszar}: mutacja „${mutacja}” łamie ${lamie}`, nazwa, specyfikacja: specyfikacja.replace(stare, () => nowe), konfiguracja: samaRegula(lamie, (plik) => (konfiguracja === undefined ? !jestZnane(lamie, plik) : basename(plik) === konfiguracja)), spodziewane: 'pada' })),
  ];
}

async function przeprowadz(narzedzia: Narzedzia, kolejka: readonly Proba[]): Promise<number> {
  const czekaja = [...kolejka];
  let zle = 0;

  await Promise.all(Array.from({ length: NARAZ }, async () => {
    for (let proba = czekaja.shift(); proba !== undefined; proba = czekaja.shift()) {
      const werdykt = await sprawdzModel(narzedzia, proba);
      const dobrze = werdykt.stan === proba.spodziewane;

      if (!dobrze) zle += 1;
      console.log(`${dobrze ? 'ok ' : 'ZLE'} ${proba.opis}: ${opisWerdyktu(werdykt)}`);
    }
  }));

  return zle;
}

function potwierdz({ plikOpisu, opis }: Model): void {
  const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: KATALOG, encoding: 'utf8' }).trim();
  writeFileSync(join(KATALOG, plikOpisu), `${JSON.stringify({ ...opis, potwierdzono: commit, skroty: policzSkroty(KATALOG, opis.kod) }, null, 2)}\n`);
}

function rozjazdy({ obszar, opis }: Model): string[] {
  const miejsca = zmienione(opis.skroty, policzSkroty(KATALOG, opis.kod));

  return miejsca.length === 0 ? [] : [`${obszar}: od ${opis.potwierdzono} zmienił się kod, na którym stoi model:\n  ${miejsca.join('\n  ')}\n  Przeczytaj zmianę i .agents/skills/verify-${obszar}/SKILL.md. Popraw model albo potwierdź, że nadal opisuje kod: npm run modele -- ${obszar} --potwierdz`];
}

ustapEkranowi();

const { positionals, values } = parseArgs({ allowPositionals: true, options: { potwierdz: { type: 'boolean', default: false } } });

const modele = wczytajModele(KATALOG, positionals);

if (values.potwierdz) {
  if (positionals.length === 0) throw new Error('Podaj obszar, który potwierdzasz.');
  modele.forEach(potwierdz);
}

const stareModele = values.potwierdz ? [] : modele.flatMap(rozjazdy);

const kolejka = modele.flatMap(proby);

const zle = await przeprowadz(await znajdzNarzedzia(), kolejka);

for (const wiersz of stareModele) console.error(wiersz);

console.log(`Modele: ${modele.length} obszarów, ${kolejka.length} prób, źle ${zle + stareModele.length}.`);

process.exitCode = zle + stareModele.length === 0 ? 0 : 1;
