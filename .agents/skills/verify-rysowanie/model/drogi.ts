import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { znajdzNarzedzia } from '../../../../narzedzia/modele/tlc.ts';

type Wartosc = string | number | boolean | { [pole: string]: Wartosc };

interface Stan {
  readonly ekran: string;
  readonly rysunek: boolean;
  readonly mysz: boolean;
  readonly narzedzie: string;
  readonly pioro: boolean;
  readonly domkniety: boolean;
  readonly wybrane: string;
  readonly reka: { readonly co: string; readonly czym: string; readonly ruszyl: boolean; readonly ciag: boolean };
  readonly kopia: boolean;
  readonly krok: boolean;
  readonly pole: { readonly co: string; readonly wpisane: boolean };
  readonly dok: { readonly prety: boolean; readonly stanelo: string; readonly agent: boolean; readonly tresc: number; readonly usunieta: boolean; readonly powielone: boolean };
}

interface Krok {
  readonly z: string;
  readonly na: string;
  readonly zdarzenie: string;
}

const naJson = (tla: string): Record<string, Wartosc> =>
  Object.fromEntries(
    tla.split(/^\/\\ /m).flatMap((wiersz) => {
      const [, nazwa, wartosc] = /^(\w+) = ([\s\S]*)$/.exec(wiersz.trim()) ?? [];

      return nazwa === undefined || wartosc === undefined ? [] : [[nazwa, JSON.parse(wartosc.replaceAll(/(\w+) \|->/g, '"$1":').replaceAll('[', '{').replaceAll(']', '}').replaceAll('TRUE', 'true').replaceAll('FALSE', 'false'))]];
    }),
  );

function graf(java: string, jar: string): string {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-drogi-'));
  const zrodlo = (plik: string): string => readFileSync(join(import.meta.dirname, plik), 'utf8');
  const konfiguracja = zrodlo('Rysowanie-szeroko.cfg').replaceAll(/^INVARIANT .*$/gm, '');
  writeFileSync(join(katalog, 'Rysowanie.tla'), zrodlo('Rysowanie.tla'));
  writeFileSync(join(katalog, 'Rysowanie.cfg'), konfiguracja);
  const w = spawnSync(java, ['-XX:+UseSerialGC', '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', '-metadir', join(katalog, 'stany'), '-dump', 'dot,actionlabels', join(katalog, 'graf.dot'), 'Rysowanie'], { cwd: katalog, encoding: 'utf8', maxBuffer: 2 ** 28 });

  if (w.status !== 0) throw new Error(w.stdout);
  const dot = readFileSync(join(katalog, 'graf.dot'), 'utf8');
  rmSync(katalog, { recursive: true, force: true });

  return dot;
}

const { java, jar } = await znajdzNarzedzia();
const dot = graf(java, jar);
const stany = new Map<string, Stan>();
const wychodza = new Map<string, Krok[]>();
const poczatki: string[] = [];

for (const wiersz of dot.split('\n')) {
  const krok = /^(-?\d+) -> (-?\d+) \[label="(\w+)"/.exec(wiersz);

  if (krok) {
    const [, z = '', na = '', zdarzenie = ''] = krok;

    if (z !== na) wychodza.set(z, [...(wychodza.get(z) ?? []), { z, na, zdarzenie }]);
    continue;
  }

  const stan = /^(-?\d+) \[label="(.*?)"(,style = filled)?\];?$/.exec(wiersz);

  if (!stan) continue;
  const [, id = '', opis = '', poczatkowy] = stan;
  stany.set(id, naJson(opis.replaceAll(String.raw`\n`, '\n').replaceAll(String.raw`\"`, '"').replaceAll(String.raw`\\`, '\\')) as never);

  if (poczatkowy !== undefined) poczatki.push(id);
}

const stan = (id: string): Stan => {
  const s = stany.get(id);

  if (!s) throw new Error(`Nie ma stanu ${id}.`);

  return s;
};

function czym({ z, na, zdarzenie }: Krok): string {
  const [przed, po] = [stan(z), stan(na)];

  if (zdarzenie === 'WybieraszNarzedzie') return po.narzedzie;

  if (zdarzenie === 'Wciskasz') return po.reka.co === 'tlo' || po.reka.co === 'obraz' ? po.reka.co : 'rzecz';

  if (zdarzenie !== 'Puszczasz' || przed.reka.co !== 'pret' || !przed.rysunek || przed.reka.ruszyl || !przed.pioro) return '';

  return po.domkniety && !przed.domkniety ? 'stojace' : po.pioro === (przed.ekran === 'sciana') && po.narzedzie === przed.narzedzie ? 'toSamo' : 'puste';
}

function gdzieWcisnac(kroki: readonly Krok[], i: number): string {
  const [krok, ...potem] = kroki.slice(i);
  const nastepny = potem.find((k) => k.zdarzenie === 'Puszczasz' || k.zdarzenie === 'Ruszasz');
  const cel = krok && czym(krok);

  return krok?.zdarzenie === 'Wciskasz' && nastepny?.zdarzenie === 'Puszczasz' && stan(krok.na).reka.co === 'pret' && czym(nastepny) !== '' ? czym(nastepny) : (cel ?? '');
}

const doPliku = process.argv[2];

const klasa = (k: Krok): string => {
  const [{ ekran, reka, mysz, rysunek, pole, pioro, domkniety, wybrane, narzedzie, dok, kopia }, po] = [stan(k.z), stan(k.na)];
  const coZdejmieEsc = k.zdarzenie === 'WciskaszEsc' && reka.co === 'nic' ? [kopia, pioro, domkniety, wybrane !== 'nic', narzedzie !== 'brak'] : [];
  const zawsze = [...coZdejmieEsc, ekran, k.zdarzenie, k.zdarzenie === 'WybieraszNarzedzie' ? '' : czym(k), reka.co, reka.ruszyl, reka.ciag, mysz && reka.co === 'nic', pole.co, po.pole.co, po.reka.co, kopia, po.kopia];

  return [...zawsze, ...(doPliku === undefined ? [] : [czym(k), pioro, wybrane, narzedzie, rysunek, dok.agent, dok.usunieta])].join();
};

const skad = new Map<string, Krok | null>(poczatki.map((id) => [id, null]));
const kolejka = [...poczatki];
const klasy = new Map<string, Krok>();

for (let id = kolejka.shift(); id !== undefined; id = kolejka.shift()) {
  for (const krok of wychodza.get(id) ?? []) {
    if (!klasy.has(klasa(krok))) klasy.set(klasa(krok), krok);

    if (skad.has(krok.na)) continue;
    skad.set(krok.na, krok);
    kolejka.push(krok.na);
  }
}

function droga(ostatni: Krok): Krok[] {
  const kroki = [ostatni];

  for (let krok = skad.get(ostatni.z); krok; krok = skad.get(krok.z)) kroki.unshift(krok);

  return kroki;
}

const widac = (id: string): Record<string, Wartosc> => {
  const { rysunek, narzedzie, pioro, domkniety, wybrane, reka, kopia, krok, pole, dok } = stan(id);

  return { rysunek, narzedzie, pioro, domkniety, wybrane, trzyma: reka.co !== 'nic', kopia, krok, pole: pole.co, ...dok };
};

const roznica = (przed: Record<string, Wartosc>, po: Record<string, Wartosc>): Record<string, Wartosc> => Object.fromEntries(Object.entries(po).filter(([k, v]) => przed[k] !== v));

const przeszlo = new Set<string>();
const drogi: string[] = [];

for (const krok of [...klasy.values()].map((k) => ({ k, kroki: droga(k) })).toSorted((a, b) => b.kroki.length - a.kroki.length)) {
  if (przeszlo.has(klasa(krok.k))) continue;

  for (const k of krok.kroki) przeszlo.add(klasa(k));
  const zmienia = (k: Krok): boolean => k.zdarzenie === 'Ruszasz' && ['rzecz', 'maluje'].includes(stan(k.z).reka.co);
  drogi.push(JSON.stringify({ ekran: stan(krok.k.z).ekran, kroki: krok.kroki.map((k, i) => [k.zdarzenie, gdzieWcisnac(krok.kroki, i), { ...roznica(widac(k.z), widac(k.na)), ...(zmienia(k) && { zmienia: true }) }]) }));
}

const skrot = createHash('sha256').update(readFileSync(join(import.meta.dirname, 'Rysowanie.tla'))).digest('hex').slice(0, 16);
writeFileSync(doPliku ?? join(import.meta.dirname, 'drogi.json'), `{\n  "model": "${skrot}",\n  "drogi": [\n    ${drogi.join(',\n    ')}\n  ]\n}\n`);
console.log(`Stanów ${stany.size}, klas ${klasy.size}, dróg ${drogi.length}, kroków ${drogi.reduce((n, d) => n + (JSON.parse(d) as { kroki: [] }).kroki.length, 0)}.`);
