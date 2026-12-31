import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { znajdzNarzedzia } from '../../../../narzedzia/modele/tlc.ts';

const TU = import.meta.dirname;

const BEZ_OGRANICZENIA = 99;

const SWIATY = [
  { konfiguracja: 'Ekran-druk.cfg', krokow: 10, bez: ['word'] },
  { konfiguracja: 'Ekran.cfg', krokow: BEZ_OGRANICZENIA },
  { konfiguracja: 'Ekran-powroty.cfg', krokow: BEZ_OGRANICZENIA },
  { konfiguracja: 'Ekran-rysunek.cfg', krokow: BEZ_OGRANICZENIA },
  { konfiguracja: 'Ekran-obrona.cfg', krokow: 9 },
  { konfiguracja: 'Ekran-agent.cfg', krokow: 9 },
  { konfiguracja: 'Ekran-osobne.cfg', krokow: 11 },
];

const NAJDLUZSZA_DROGA = 16;

const POROWNYWANE = ['dok', 'strona', 'widok', 'pret', 'slup', 'stopa', 'kartki', 'doZapisania', 'pytanieO', 'skutek', 'wyszlo'];

const wczytaj = (plik) => readFileSync(join(TU, plik), 'utf8');

export const skrotModelu = () => createHash('sha256').update([ 'Ekran.tla', ...SWIATY.map((s) => s.konfiguracja)].map(wczytaj).join('\n')).digest('hex').slice(0, 16);

function graf({ java, jar }, { konfiguracja, krokow, bez = [] }) {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-drogi-'));
  const specyfikacja = wczytaj('Ekran.tla').replace('EXTENDS Naturals, Sequences', 'EXTENDS Naturals, Sequences, TLC').replace(/\n====\s*$/u, `\nPlytko == TLCGet("level") < ${krokow}\n====\n`);
  const cfg = bez.reduce((t, ruch) => t.replace(`"${ruch}", `, ''), wczytaj(konfiguracja)).replaceAll(/^INVARIANT .*$/gmu, '');
  writeFileSync(join(katalog, 'Ekran.tla'), specyfikacja);
  writeFileSync(join(katalog, 'Ekran.cfg'), `${cfg}\nCONSTRAINT Plytko\n`);
  const { status, stdout } = spawnSync(java, ['-XX:+UseSerialGC', '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', '-metadir', join(katalog, 's'), '-dump', 'dot,actionlabels', join(katalog, 'graf.dot'), 'Ekran'], { cwd: katalog, encoding: 'utf8', maxBuffer: 2 ** 28 });

  if (status !== 0) throw new Error(`${konfiguracja}:\n${stdout}`);
  const kropki = readFileSync(join(katalog, 'graf.dot'), 'utf8');
  rmSync(katalog, { recursive: true, force: true });

  return kropki;
}

function odczytajWartosc(wartosc) {
  if (wartosc === 'TRUE' || wartosc === 'FALSE') return wartosc === 'TRUE';

  if (wartosc.startsWith('<<')) return [...wartosc.matchAll(/\[/gu)].length;

  if (wartosc.startsWith('{')) return [...wartosc.matchAll(/"([^"]+)"/gu)].map(([, w]) => w).toSorted();

  return wartosc.replaceAll('"', '');
}

function stan(etykieta) {
  const pary = etykieta.replaceAll('\\\\', '\\').replaceAll('\\"', '"').split(/\\n(?=\/\\ )/u).map((w) => /^\/\\ (\w+) = (.*)$/u.exec(w.replaceAll('\\n', ' '))).filter((m) => m !== null);
  const wszystkie = Object.fromEntries(pary.map(([, nazwa, wartosc]) => [nazwa, odczytajWartosc(wartosc)]));

  return { widac: Object.fromEntries(POROWNYWANE.map((p) => [p, wszystkie[p]])), ukryte: [wszystkie.idzie, wszystkie.probaPisze, wszystkie.ruszono, wszystkie.mojaWDrodze, wszystkie.czekaja, wszystkie.budzik, wszystkie.pdf].join(' ').replaceAll(/\d/gu, '') };
}

function odczytaj(kropki) {
  const stany = new Map();
  const kroki = new Map();
  let start = null;

  for (const w of kropki.split('\n')) {
    const krawedz = /^(-?\d+) -> (-?\d+) \[label="(\w+)"/u.exec(w);
    const wezel = krawedz ? null : /^(-?\d+) \[label="(.*?)"(?:,style = filled)?\]?;?$/u.exec(w);

    if (krawedz) kroki.set(krawedz[1], [...(kroki.get(krawedz[1]) ?? []), { do: krawedz[2], akcja: krawedz[3] }]);
    else if (wezel) {
      stany.set(wezel[1], stan(wezel[2]));

      if (w.includes('style = filled')) start = wezel[1];
    }
  }

  if (start === null) throw new Error('Nie ma stanu początkowego.');

  return { stany, kroki, start };
}

const ZLE = /inn|niewidoczny|podmieniony|cudzym/u;

function wybierzDrogi({ stany, kroki, start }, przejscia) {
  const skad = new Map([[start, null]]);
  const kolejka = [start];

  for (const z of kolejka) {
    for (const k of ZLE.test(stany.get(z).widac.skutek) ? [] : kroki.get(z) ?? []) {
      if (skad.has(k.do)) continue;
      skad.set(k.do, { z, akcja: k.akcja });
      kolejka.push(k.do);
    }
  }

  const klucz = (z, k) => {
    const [a, b] = [stany.get(z).widac, stany.get(k.do).widac];

    return [k.akcja, stany.get(z).ukryte, a.dok, a.strona, a.pret, a.slup, a.stopa, a.kartki, a.doZapisania > 0, b.kartki, b.widok, b.skutek, b.wyszlo].join('|');
  };

  const doPrzejscia = new Map();

  for (const z of kolejka) for (const k of ZLE.test(stany.get(z).widac.skutek) ? [] : kroki.get(z) ?? []) if (skad.has(k.do) && !doPrzejscia.has(klucz(z, k))) doPrzejscia.set(klucz(z, k), { z, k });

  const doStanu = (id) => {
    const droga = [];

    for (let teraz = id; skad.get(teraz) !== null; teraz = skad.get(teraz).z) droga.unshift({ do: teraz, akcja: skad.get(teraz).akcja, z: skad.get(teraz).z });

    return droga;
  };

  const drogi = [];

  for (const [k0, { z, k }] of [...doPrzejscia].toReversed()) {
    if (przejscia.has(k0)) continue;
    const droga = [...doStanu(z), { ...k, z }];

    for (;;) {
      const { do: koniec } = droga.at(-1);

      if (droga.length >= NAJDLUZSZA_DROGA || ZLE.test(stany.get(koniec).widac.skutek)) break;
      const dalej = (kroki.get(koniec) ?? []).find((n) => skad.has(n.do) && !przejscia.has(klucz(koniec, n)) && !droga.some((q) => q.z === koniec && q.do === n.do));

      if (!dalej) break;
      droga.push({ ...dalej, z: koniec });
    }

    for (const q of droga) przejscia.add(klucz(q.z, q));
    drogi.push(droga);
  }

  return drogi.map((droga) => {
    let { widac } = stany.get(start);

    return droga.map((q) => {
      const nowy = stany.get(q.do).widac;
      const zmiany = Object.fromEntries(POROWNYWANE.filter((p) => (p === 'wyszlo' ? nowy[p].length > 0 : nowy[p] !== (p === 'skutek' ? 'nic' : widac[p]))).map((p) => [p, nowy[p]]));
      widac = nowy;

      return [q.akcja, zmiany];
    });
  });
}

if (import.meta.main) {
  const narzedzia = await znajdzNarzedzia();

  const przejscia = new Set();

  const drogi = SWIATY.map((swiat) => {
    const g = odczytaj(graf(narzedzia, swiat));
    const wybrane = wybierzDrogi(g, przejscia);
    console.log(`${swiat.konfiguracja}: ${g.stany.size} stanów, ${wybrane.length} dróg, ${wybrane.reduce((s, d) => s + d.length, 0)} kroków`);

    return { swiat: swiat.konfiguracja, poczatek: g.stany.get(g.start).widac, drogi: wybrane };
  });

  const wiersze = drogi.map(({ swiat, poczatek, drogi: d }) => `{"swiat":${JSON.stringify(swiat)},"poczatek":${JSON.stringify(poczatek)},"drogi":[\n${d.map((q) => JSON.stringify(q)).join(',\n')}\n]}`);
  writeFileSync(join(TU, 'drogi.json'), `{"model":"${skrotModelu()}","swiaty":[\n${wiersze.join(',\n')}\n]}\n`);
}
