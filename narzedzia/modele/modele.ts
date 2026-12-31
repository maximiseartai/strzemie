import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';

import { CZASY, wierszCzasu } from '../ci/czasy.ts';
import { mojaCzesc, wczytajCzesc, zCzasem } from '../ci/podzial.ts';
import { ustapEkranowi } from '../ustap-ekranowi.ts';
import { zmienionyKod } from './deklaracje.ts';
import { regulyKonfiguracji, wczytajModele, zostawReguly, type Model } from './opis.ts';
import { PROB_NARAZ_NA_GITHUBIE, sprawdzModel, znajdzNarzedzia, type Narzedzia, type Werdykt } from './tlc.ts';
import { brakiUmiejetnosci } from './umiejetnosc.ts';

const KATALOG = join(import.meta.dirname, '../..');

const NARAZ = process.env.CI === undefined ? 2 : PROB_NARAZ_NA_GITHUBIE;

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
      const start = performance.now();
      const werdykt = await sprawdzModel(narzedzia, { ...proba, watkow: proba.spodziewane === 'trzyma' ? NARAZ : 1 });
      const dobrze = werdykt.stan === proba.spodziewane;

      if (!dobrze) zle += 1;
      console.log(`${dobrze ? 'ok ' : 'ZLE'} ${proba.opis}: ${opisWerdyktu(werdykt)}\n${wierszCzasu('modele', proba.opis, (performance.now() - start) / 1000)}`);
    }
  }));

  return zle;
}

function zDysku(plik: string): string | null {
  const sciezka = join(KATALOG, plik);

  return existsSync(sciezka) ? readFileSync(sciezka, 'utf8') : null;
}

function zCommita(commit: string): (plik: string) => string | null {
  return (plik) => {
    const { status, stdout } = spawnSync('git', ['show', `${commit}:${plik}`], { cwd: KATALOG, encoding: 'utf8', maxBuffer: 2 ** 28 });

    return status === 0 ? stdout : null;
  };
}

function potwierdz({ obszar, plikOpisu, opis }: Model): string[] {
  const zniknelo = zmienionyKod(opis.kod, zDysku, zDysku);

  if (zniknelo.length > 0) return [`${obszar}: nie potwierdzam, bo tabela kodu wskazuje coś, czego nie ma:\n  ${zniknelo.join('\n  ')}`];
  const niezapisane = execFileSync('git', ['status', '--porcelain', '--', ...Object.keys(opis.kod)], { cwd: KATALOG, encoding: 'utf8' }).trim();

  if (niezapisane !== '') return [`${obszar}: potwierdza się commit, a ten kod nie jest jeszcze zapisany:\n${niezapisane}`];
  const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: KATALOG, encoding: 'utf8' }).trim();
  writeFileSync(join(KATALOG, plikOpisu), `${JSON.stringify({ ...opis, potwierdzono: commit, skroty: undefined }, null, 2)}\n`);

  return [];
}

function rozjazdy({ obszar, opis }: Model): string[] {
  if (spawnSync('git', ['cat-file', '-e', `${opis.potwierdzono}^{commit}`], { cwd: KATALOG }).status !== 0) return [`${obszar}: potwierdzonego commita ${opis.potwierdzono || '(brak)'} nie ma w historii. Potwierdź model na zapisanym kodzie.`];
  const miejsca = zmienionyKod(opis.kod, zCommita(opis.potwierdzono), zDysku);

  return miejsca.length === 0 ? [] : [`${obszar}: od ${opis.potwierdzono} zmienił się kod, na którym stoi model:\n  ${miejsca.join('\n  ')}\n  Przeczytaj zmianę i .agents/skills/verify-${obszar}/SKILL.md. Popraw model albo potwierdź, że nadal opisuje kod: npm run modele -- ${obszar} --potwierdz`];
}

ustapEkranowi();

const { positionals, values } = parseArgs({ allowPositionals: true, options: { potwierdz: { type: 'boolean', default: false }, czesc: { type: 'string', default: '1/1' } } });

const modele = wczytajModele(KATALOG, positionals);

if (values.potwierdz) {
  if (positionals.length === 0) throw new Error('Podaj obszar, który potwierdzasz.');
  const odmowy = modele.flatMap(potwierdz);

  if (odmowy.length > 0) {
    console.error(odmowy.join('\n'));
    process.exit(1);
  }
}

const stareModele = values.potwierdz ? [] : modele.flatMap((m) => [...rozjazdy(m), ...brakiUmiejetnosci({ tresc: m.umiejetnosc, wszystkiePliki: m.wszystkiePliki, opis: m.opis }).map((brak) => `${m.obszar}: SKILL.md. ${brak}`)]);

const wszystkie = modele.flatMap(proby);

const mojeOpisy = new Set(mojaCzesc(zCzasem(wszystkie.map(({ opis }) => opis), CZASY.modele), wczytajCzesc(values.czesc), NARAZ));

const kolejka = wszystkie.filter(({ opis }) => mojeOpisy.has(opis));

const zle = await przeprowadz(await znajdzNarzedzia(), kolejka);

for (const wiersz of stareModele) console.error(wiersz);

console.log(`Modele: ${modele.length} obszarów, ${kolejka.length} prób, źle ${zle + stareModele.length}.`);

process.exitCode = zle + stareModele.length === 0 ? 0 : 1;
