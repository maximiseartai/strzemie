import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { znajdzNarzedzia } from '../../../narzedzia/modele/tlc.ts';

const MODEL = join(import.meta.dirname, 'model');

const WYSTARCZA_DWA_PYTANIA = ['wspolna', 'przeglad', 'strop'];

const ZNAK = /\s*(<<|>>|\|->|[[\],]|"[^"]*"|\w+)/uy;

function odczytaj(tekst) {
  const znaki = [];
  ZNAK.lastIndex = 0;

  for (let z = ZNAK.exec(tekst); z !== null; z = ZNAK.exec(tekst)) znaki.push(z[1]);
  let i = 0;

  const wartosc = () => {
    const z = znaki[i++];

    if (z === '<<') return doKonca('>>', wartosc);

    if (z === '[') return Object.fromEntries(doKonca(']', () => { const pole = znaki[i]; i += 2; return [pole, wartosc()]; }));

    if (z.startsWith('"')) return z.slice(1, -1);

    return z === 'TRUE' ? true : z === 'FALSE' ? false : z === 'NIC' ? null : Number(z);
  };

  const doKonca = (koniec, element) => {
    const lista = [];

    while (znaki[i] !== koniec) {
      lista.push(element());

      if (znaki[i] === ',') i++;
    }
    i++;

    return lista;
  };

  return wartosc();
}

const stanZEtykiety = (etykieta) => Object.fromEntries(etykieta.replaceAll(String.raw`\n`, '\n').replaceAll(String.raw`\"`, '"').replaceAll('\\\\', '\\').split(/^\/\\ /mu).slice(1).map((wiersz) => {
  const rowna = wiersz.indexOf(' = ');

  return [wiersz.slice(0, rowna), odczytaj(wiersz.slice(rowna + 3))];
}));

function widac({ miejsce, pytanie, ekran, watek, wToku, porcje }) {
  const e = ekran.ty;
  const naEkranie = miejsce === 'szczyt' ? `siatki ${porcje.zebrane.map((z) => (z.co === 'liczba' ? z.nr : 0)).join('')}` : e.co === 'liczy' ? 'liczy' : `${miejsce === 'proby' ? e.co : e.co.replace('ZPamieci', '')} ${e.z}${e.reszta ? ' i liczy' : ''}`;
  const zadania = miejsce === 'przeglad' ? porcje.watki.map((p) => (p === null ? '-' : `${p.nr}/${p.z}`)) : watek === 'martwy' ? [] : wToku.map((z) => `${z.co === 'porzucony' ? 'liczba' : z.co} ${z.z}`);

  return `${pytanie.ty ?? '-'} | ${naEkranie} | ${zadania.join(', ')}`;
}

function krok(akcja, przed, po) {
  if (akcja === 'Zmieniasz') return [akcja, po.pytanie.ty];

  if (akcja !== 'PrzychodziPorcja' && akcja !== 'PorcjaSieWywraca') return [akcja, 1];
  const zmieniony = przed.porcje.watki.findIndex((p, w) => p !== null && (po.porcje.zostalo !== przed.porcje.zostalo - 1 || p.nr !== po.porcje.watki[w]?.nr));

  return [akcja, zmieniony + 1];
}

function graf(dot) {
  const stany = new Map([...dot.matchAll(/^(-?\d+) \[label="((?:[^"\\]|\\.)*)"(,style = filled)?\]/gmu)].map(([, id, etykieta, start]) => [id, { stan: stanZEtykiety(etykieta), start: start !== undefined, dalej: [] }]));

  for (const [, z, dokad, akcja] of dot.matchAll(/^(-?\d+) -> (-?\d+) \[label="(\w+)"/gmu)) {
    const { miejsce, pytanie } = stany.get(dokad).stan;

    if (z !== dokad && !(pytanie.ty === 3 && WYSTARCZA_DWA_PYTANIA.includes(miejsce))) stany.get(z).dalej.push({ akcja: krok(akcja, stany.get(z).stan, stany.get(dokad).stan), dokad });
  }

  return stany;
}

function najblizszaNowa(stany, start) {
  const skad = new Map([[start, null]]);

  for (const id of skad.keys()) {
    for (const strzalka of stany.get(id).dalej) {
      if (!strzalka.przeszla) {
        const droga = [];

        for (let w = skad.get(id); w !== null; w = skad.get(w.z)) droga.unshift(w.strzalka);

        return [...droga, strzalka];
      }

      if (!skad.has(strzalka.dokad)) skad.set(strzalka.dokad, { z: id, strzalka });
    }
  }

  return null;
}

function drogi(stany, start) {
  const wszystkie = [];

  for (let droga = najblizszaNowa(stany, start); droga !== null; droga = najblizszaNowa(stany, start)) {
    for (let nowa = droga.at(-1); nowa !== undefined; nowa = stany.get(nowa.dokad).dalej.find((s) => !s.przeszla)) {
      nowa.przeszla = true;

      if (nowa !== droga.at(-1)) droga.push(nowa);
    }
    wszystkie.push(droga);
  }

  return wszystkie;
}

const { java, jar } = await znajdzNarzedzia();

const katalog = mkdtempSync(join(tmpdir(), 'strzemie-drogi-'));

const [specyfikacja, konfiguracja] = ['Obliczenia.tla', 'Obliczenia-drogi.cfg'].map((plik) => readFileSync(join(MODEL, plik), 'utf8'));

writeFileSync(join(katalog, 'Obliczenia.tla'), specyfikacja);

writeFileSync(join(katalog, 'Obliczenia.cfg'), konfiguracja);

const { status, stdout } = spawnSync(java, [`-Djava.io.tmpdir=${katalog}`, '-XX:+UseSerialGC', '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', '-dump', 'dot,actionlabels', join(katalog, 'graf'), 'Obliczenia'], { cwd: katalog, encoding: 'utf8' });

if (status !== 0) throw new Error(stdout);

const stany = graf(readFileSync(join(katalog, 'graf.dot'), 'utf8'));

rmSync(katalog, { recursive: true, force: true });

function spis() {
  const pozycje = [];

  return {
    pozycje: () => pozycje.map((p) => JSON.parse(p)),
    numer: (pozycja) => {
      const zapis = JSON.stringify(pozycja);

      if (!pozycje.includes(zapis)) pozycje.push(zapis);

      return pozycje.indexOf(zapis);
    },
  };
}

const [akcje, naEkranie] = [spis(), spis()];

const miejsca = Object.fromEntries([...stany].flatMap(([id, { stan, start }]) => (start ? [[stan.miejsce, drogi(stany, id).map((droga) => droga.map(({ akcja, dokad }) => `${akcje.numer(akcja)}:${naEkranie.numer(widac(stany.get(dokad).stan))}`).join(' '))]] : [])));

const wynik = { model: createHash('sha256').update(specyfikacja + konfiguracja).digest('hex'), akcje: akcje.pozycje(), stany: naEkranie.pozycje(), miejsca };

writeFileSync(join(MODEL, 'drogi.json'), `{\n${Object.entries(wynik).map(([pole, wartosc]) => `${JSON.stringify(pole)}: ${JSON.stringify(wartosc)}`).join(',\n')}\n}\n`);

console.log(Object.entries(miejsca).map(([m, d]) => `${m}: ${d.length} dróg, ${d.reduce((s, droga) => s + droga.split(' ').length, 0)} kroków`).join('\n'));
