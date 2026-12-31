import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { znajdzNarzedzia } from '../../../../narzedzia/modele/tlc.ts';

const TU = import.meta.dirname;
const NAJDLUZSZA_DROGA = 24;
const model = readFileSync(join(TU, 'Cofanie.tla'), 'utf8');

const WSZYSTKO = '"gest", "cofanie w gescie", "tam i z powrotem", "nazwa", "element", "ponowne otwarcie", "agent", "dymek", "drugi element", "inny dokument"';
const KROKI_W_ELEMENCIE = '"zmiana", "zmiana rysunku", "element", "ponowne otwarcie", "agent", "dymek"';

const ZAKRESY = [
  { rodzaje: '"belka", "plyta"', zdarzenia: WSZYSTKO, zmian: 2 },
  { rodzaje: '"rama"', zdarzenia: WSZYSTKO, zmian: 2 },
  { rodzaje: '"strop"', zdarzenia: WSZYSTKO, zmian: 2 },
  { rodzaje: '"rama"', zdarzenia: KROKI_W_ELEMENCIE, zmian: 3 },
  { rodzaje: '"strop"', zdarzenia: KROKI_W_ELEMENCIE, zmian: 3 },
];

const konfiguracja = ({ rodzaje, zdarzenia, zmian }) => `SPECIFICATION Spec\nCONSTANTS\n  RODZAJE = {${rodzaje}}\n  ZDARZENIA = {${zdarzenia}}\n  POPRAWKI = {}\n  NAJWIECEJ_ZMIAN = ${zmian}\n  LIMIT_HISTORII = 200\nCHECK_DEADLOCK FALSE\n`;

function wartosc(tekst) {
  let i = 0;
  const spacje = () => { while (/\s/u.test(tekst[i] ?? '')) i += 1; };
  const lista = (koniec) => {
    const w = [];
    for (spacje(); !tekst.startsWith(koniec, i); spacje()) {
      w.push(czytaj());
      spacje();
      if (tekst[i] === ',') i += 1;
    }
    i += koniec.length;
    return w;
  };
  const czytaj = () => {
    spacje();
    if (tekst.startsWith('<<', i)) { i += 2; return lista('>>'); }
    if (tekst[i] === '{') { i += 1; return lista('}'); }
    if (tekst[i] === '[') {
      i += 1;
      const pola = {};
      for (spacje(); tekst[i] !== ']'; spacje()) {
        const [caly, nazwa] = /^(\w+) \|->/u.exec(tekst.slice(i));
        i += caly.length;
        pola[nazwa] = czytaj();
        spacje();
        if (tekst[i] === ',') i += 1;
      }
      i += 1;
      return pola;
    }
    const [slowo] = /^(?:"[^"]*"|-?\w+)/u.exec(tekst.slice(i));
    i += slowo.length;
    return slowo.startsWith('"') ? slowo.slice(1, -1) : slowo === 'TRUE' ? true : slowo === 'FALSE' ? false : Number(slowo);
  };
  return czytaj();
}

const stan = (etykieta) => Object.fromEntries(etykieta.replaceAll(String.raw`\\`, '\\').replaceAll(String.raw`\"`, '"').split(/(?:^|\\n)\/\\ /u).filter(Boolean).map((wiersz) => {
  const [, nazwa, tresc] = /^(\w+) = ([\s\S]*)$/u.exec(wiersz.replaceAll('\\n', ' '));
  return [nazwa, wartosc(tresc)];
}));

const { java, jar } = await znajdzNarzedzia();

function graf(zakres) {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-drogi-'));
  writeFileSync(join(katalog, 'Cofanie.tla'), model);
  writeFileSync(join(katalog, 'Cofanie.cfg'), konfiguracja(zakres));
  const { stdout } = spawnSync(java, ['-XX:+UseSerialGC', '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', '-dump', 'dot,actionlabels', 'graf', '-metadir', join(katalog, 'stany'), 'Cofanie'], { cwd: katalog, encoding: 'utf8', maxBuffer: 2 ** 28 });
  if (!stdout.includes('No error has been found')) throw new Error(stdout);
  const wezly = new Map();
  const wychodzace = new Map();
  const start = [];
  for (const wiersz of readFileSync(join(katalog, 'graf.dot'), 'utf8').split('\n')) {
    const krawedz = /^(-?\d+) -> (-?\d+) \[label="(\w+)"/u.exec(wiersz);
    const wezel = /^(-?\d+) \[label="([\s\S]*?)"(,style = filled)?\];?$/u.exec(wiersz);
    if (krawedz) {
      const [, z, po, akcja] = krawedz;
      wychodzace.set(z, [...(wychodzace.get(z) ?? []), { akcja, po }]);
    } else if (wezel) {
      wezly.set(wezel[1], stan(wezel[2]));
      if (wezel[3]) start.push(wezel[1]);
    }
  }
  rmSync(katalog, { recursive: true, force: true });
  return { wezly, wychodzace, start };
}

const dok = (d) => [d.rysunek, d.pierwszy, d.drugi, d.nazwa].join('');

function widac(s) {
  const poza = (co) => s.el.jest && s.el[co].length === 0 && (co === 'po' ? s.dok.po.length > 0 : s.dok.przed.some((d) => dok(d) !== dok(s.el.teraz.dok)));
  const pod = (co) => poza(co) && (co === 'po' ? s.praca.doPonowienia > 0 : dok(s.el.teraz.dok) !== dok(s.praca.odOtwarcia));
  const przycisk = (co) => pod(co) || (s.el.jest ? s.el : s.dok)[co].length > 0;
  const element = s.el.jest ? `${s.el.ktory} ${s.el.przed.length} ${s.el.po.length}` : '';
  const przyciski = [przycisk('przed') && 'cofnij', przycisk('po') && 'ponow', s.dymek && 'dymek'].filter(Boolean).join(' ');
  return [dok(s.dok.teraz), s.dok.przed.map(dok).join(' '), s.dok.po.map(dok).join(' '), element, przyciski].join('|');
}

const doDwoch = (s) => Math.min(s.length, 2);
const czyJest = (s) => s.length > 0;

function podpis(z, akcja, po) {
  const miejsce = [akcja, z.rodzaj, z.el.jest && z.el.ktory];
  return JSON.stringify(po.szkoda.co === 'brak' ? [...miejsce, doDwoch(z.dok.przed), czyJest(z.dok.po), z.dok.gest, doDwoch(z.el.przed), czyJest(z.el.po), z.el.gest] : [...miejsce, po.szkoda]);
}

function drogi({ wezly, wychodzace, start }) {
  const skad = new Map(start.map((id) => [id, null]));
  const kolejka = [...start];
  for (const id of kolejka) {
    for (const k of wychodzace.get(id) ?? []) {
      if (skad.has(k.po)) continue;
      skad.set(k.po, { z: id, akcja: k.akcja });
      kolejka.push(k.po);
    }
  }
  const przejscia = kolejka.flatMap((z) => (wychodzace.get(z) ?? []).map(({ akcja, po }) => ({ z, akcja, po, znak: podpis(wezly.get(z), akcja, wezly.get(po)) })));
  const zWezla = Map.groupBy(przejscia, ({ z }) => z);
  const przebyte = new Set();
  const wynik = [];
  for (const p of przejscia) {
    if (przebyte.has(p.znak)) continue;
    const droga = [p];
    for (let s = skad.get(p.z), id = p.z; s !== null; id = s.z, s = skad.get(id)) droga.unshift({ z: s.z, akcja: s.akcja, po: id, znak: podpis(wezly.get(s.z), s.akcja, wezly.get(id)) });
    for (let nowe = p; nowe && droga.length < NAJDLUZSZA_DROGA;) {
      for (const { znak } of droga) przebyte.add(znak);
      nowe = (zWezla.get(droga.at(-1).po) ?? []).find(({ znak }) => !przebyte.has(znak));
      if (nowe) droga.push(nowe);
    }
    for (const { znak } of droga) przebyte.add(znak);
    wynik.push({ rodzaj: wezly.get(droga[0].z).rodzaj, kroki: droga.map(({ akcja, po }) => `${akcja}: ${widac(wezly.get(po))}`) });
  }
  return { wynik, rodzajow: przebyte.size };
}

const wszystkie = ZAKRESY.map((zakres) => {
  const g = graf(zakres);
  const { wynik, rodzajow } = drogi(g);
  console.log(`${zakres.rodzaje}, ${zakres.zmian} zmiany: ${g.wezly.size} stanów, ${rodzajow} rodzajów kroków, ${wynik.length} dróg, ${wynik.reduce((n, { kroki }) => n + kroki.length, 0)} kroków`);
  return wynik;
}).flat();

const model16 = createHash('sha256').update(model).digest('hex').slice(0, 16);
writeFileSync(join(TU, 'drogi.json'), `{"model":"${model16}","drogi":[\n${wszystkie.map((d) => JSON.stringify(d)).join(',\n')}\n]}\n`);
