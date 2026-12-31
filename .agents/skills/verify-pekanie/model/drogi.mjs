import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { znajdzNarzedzia } from '../../../../narzedzia/modele/tlc.ts';

const TU = import.meta.dirname;

const KAZDY_KROK = ['Pekanie', 'Pekanie-druga'];

const KAZDY_RODZAJ_KROKU = ['Pekanie-szeroko', 'Pekanie-ciagniecie', 'Pekanie-widoki'];

const NAJWYZEJ_ZMIAN_NA_DRODZE = 2;

const NAJDLUZSZA = 60;

function wartosc(znaki) {
  const znak = znaki.shift();

  if (znak === '[') {
    const rekord = {};

    while (znaki[0] !== ']') {
      const pole = znaki.shift();
      znaki.shift();
      rekord[pole] = wartosc(znaki);

      if (znaki[0] === ',') znaki.shift();
    }

    znaki.shift();

    return rekord;
  }

  if (znak === '<<') {
    const ciag = [];

    while (znaki[0] !== '>>') {
      ciag.push(wartosc(znaki));

      if (znaki[0] === ',') znaki.shift();
    }

    znaki.shift();

    return ciag;
  }

  return znak === 'NIC' ? null : znak === 'TRUE' ? true : znak === 'FALSE' ? false : znak.replaceAll('"', '');
}

const stanZ = (etykieta) => Object.fromEntries(etykieta.split(/(?:^|\n)\/\\ /u).slice(1).map((wiersz) => {
  const [, nazwa, tresc] = /^(\w+) = ([\s\S]*)$/u.exec(wiersz);

  return [nazwa, nazwa === 'pamiec' ? null : wartosc(tresc.match(/<<|>>|\|->|"[^"]*"|\w+|[[\],]/gu))];
}));

const naEkranie = ({ belka, gest, gdzie, bezPytan, zapis: z, liczone }) => [
  belka, gest ? 'ciagnie' : '-', gdzie, bezPytan ? 'bezPytan' : '-', z.stan,
  z.stan === 'niesie' || (z.stan === 'liczy' && z.pomiar) ? 'niesie' : '-',
  z.wynik ?? '-', z.wybor ?? '-', z.film ? `${z.film.belka}:${z.film.koniec ? 'koniec' : 'film'}` : z.stan === 'bezFilmu' ? z.ruch.co : '-',
  z.stan === 'film' && z.wybor === null ? 'zgadnij' : '-',
  liczone ? `${liczone.kto === 'nosnosc' ? 'nosnosc' : liczone.etap}:${liczone.belka}${liczone.przerywane ? ':ustepuje' : ''}` : '-',
].join(' ');

const sytuacja = ({ belka, gest, gdzie, zapis: z, liczone, czekajace }) => [
  gest, gdzie === 'belka', z.stan, z.poprzednia === 'niosla', z.ruch?.co, z.film?.koniec, z.wybor !== null, z.pomiar !== null,
  liczone && [liczone.kto, liczone.etap, liczone.belka === belka, liczone.przerywane, liczone.ponowione], czekajace.length > 0,
].flat().join(' ');

function zArgumentem(akcja, po) {
  const [belka, , gdzie] = po.split(' ');

  if (['Zmien', 'Otworz', 'WrocDoTamtej', 'Ciagnij'].includes(akcja)) return `${akcja} ${belka}`;

  return akcja === 'Przejdz' ? `${akcja} ${gdzie}` : akcja;
}

function graf({ java, jar }, konfiguracja) {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-drogi-'));

  try {
    cpSync(join(TU, 'Pekanie.tla'), join(katalog, 'Pekanie.tla'));
    writeFileSync(join(katalog, 'Pekanie.cfg'), readFileSync(join(TU, `${konfiguracja}.cfg`), 'utf8').replaceAll(/^INVARIANT .*$/gmu, '').replace('NajwyzejZmian = NIC', `NajwyzejZmian = ${NAJWYZEJ_ZMIAN_NA_DRODZE}`));
    const { status, stdout } = spawnSync(java, ['-XX:+UseSerialGC', '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', '-dump', 'dot,actionlabels', 'graf', 'Pekanie'], { cwd: katalog, encoding: 'utf8', maxBuffer: 2 ** 28 });

    if (status !== 0) throw new Error(stdout);
    const [stany, przejscia, poczatki] = [new Map(), new Map(), []];

    for (const wiersz of readFileSync(join(katalog, 'graf.dot'), 'utf8').split('\n')) {
      const [, id, etykieta, styl] = /^(-?\d+) \[label="((?:[^"\\]|\\.)*)"(.*)\]/u.exec(wiersz) ?? [];
      const [, z, doStanu, akcja] = /^(-?\d+) -> (-?\d+) \[label="(\w+)"/u.exec(wiersz) ?? [];

      if (id !== undefined) {
        stany.set(id, stanZ(JSON.parse(`"${etykieta}"`)));

        if (styl.includes('filled')) poczatki.push(id);
      } else if (z !== undefined) {
        przejscia.set(z, [...(przejscia.get(z) ?? []), { akcja, doStanu }]);
      }
    }

    return { stany, przejscia, poczatki };
  } finally {
    rmSync(katalog, { recursive: true, force: true });
  }
}

function odPoczatku({ przejscia, poczatki }) {
  const skad = new Map(poczatki.map((id) => [id, null]));

  for (const id of skad.keys()) {
    for (const krok of przejscia.get(id) ?? []) {
      if (!skad.has(krok.doStanu)) skad.set(krok.doStanu, { z: id, ...krok });
    }
  }

  return skad;
}

function pokryj(g, { rodzaj, przeszlo }) {
  const [ekrany, klucze, drogi] = [new Map(), new Map(), []];
  const ekran = (id) => ekrany.get(id) ?? ekrany.set(id, naEkranie(g.stany.get(id))).get(id);
  const klucz = (id) => klucze.get(id) ?? klucze.set(id, rodzaj(id, g.stany.get(id))).get(id);
  const opisz = ({ z, akcja, doStanu }) => ({ z, doStanu, akcja: zArgumentem(akcja, ekran(doStanu)), stan: ekran(doStanu) });
  const znak = (k) => `${k.akcja}|${klucz(k.z)}`;
  const nowy = (id) => (g.przejscia.get(id) ?? []).map((k) => ({ z: id, ...k })).find((k) => !przeszlo.has(znak(k)));
  const skad = odPoczatku(g);

  for (const id of skad.keys()) {
    for (let start = nowy(id); start !== undefined; start = nowy(id)) {
      const kroki = [];

      for (let k = skad.get(id); k; k = skad.get(k.z)) kroki.unshift(k);

      for (let dalej = start; dalej !== undefined && kroki.length < NAJDLUZSZA; dalej = nowy(dalej.doStanu)) {
        kroki.push(dalej);
        przeszlo.add(znak(dalej));
      }

      drogi.push({ start: ekran(kroki[0].z), kroki: kroki.map(opisz) });
    }
  }

  return drogi;
}

function spis() {
  const pozycje = new Map();

  return { nr: (tekst) => pozycje.get(tekst) ?? pozycje.set(tekst, pozycje.size).get(tekst), wszystkie: () => [...pozycje.keys()] };
}

const narzedzia = await znajdzNarzedzia();

const rodzaje = new Set();

const drogi = [
  ...KAZDY_KROK.flatMap((k) => pokryj(graf(narzedzia, k), { rodzaj: (id) => id, przeszlo: new Set() })),
  ...KAZDY_RODZAJ_KROKU.flatMap((k) => pokryj(graf(narzedzia, k), { rodzaj: (_, stan) => sytuacja(stan), przeszlo: rodzaje })),
];

const [akcje, stany] = [spis(), spis()];

const zapisane = drogi.map(({ start, kroki }) => [stany.nr(start), ...kroki.flatMap(({ akcja, stan }) => [akcje.nr(akcja), stany.nr(stan)])]);

const model = createHash('sha256').update(readFileSync(join(TU, 'Pekanie.tla'))).digest('hex');

writeFileSync(join(TU, 'drogi.json'), `{\n"model": "${model}",\n"akcje": ${JSON.stringify(akcje.wszystkie())},\n"stany": ${JSON.stringify(stany.wszystkie())},\n"drogi": [\n${zapisane.map((d) => JSON.stringify(d)).join(',\n')}\n]\n}\n`);

console.log(`Drogi: ${drogi.length}, kroków ${drogi.reduce((n, d) => n + d.kroki.length, 0)}, różnych ekranów ${stany.wszystkie().length}.`);
