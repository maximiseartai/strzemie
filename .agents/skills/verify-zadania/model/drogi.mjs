import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { znajdzNarzedzia } from '../../../../narzedzia/modele/tlc.ts';

const TU = import.meta.dirname;

const ZAKRESY = ['droga', 'uklad', 'dwa okna', 'pamiec', 'agent', 'liczenie', 'obrona', 'pole', 'dwa uklady'];

const specyfikacja = readFileSync(join(TU, 'Zadania.tla'), 'utf8');

async function graf() {
  const { java, jar } = await znajdzNarzedzia();
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-drogi-'));
  cpSync(join(TU, 'Zadania.tla'), join(katalog, 'Zadania.tla'));
  writeFileSync(join(katalog, 'Zadania.cfg'), `SPECIFICATION Spec\nCHECK_DEADLOCK FALSE\nCONSTANT\n  Zakresy = {${ZAKRESY.map((z) => `"${z}"`).join(', ')}}\n`);
  const { status, stdout } = spawnSync(java, ['-XX:+UseSerialGC', `-Djava.io.tmpdir=${katalog}`, '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', '-metadir', join(katalog, 'stany'), '-dump', 'dot,actionlabels', 'graf.dot', 'Zadania'], { cwd: katalog, encoding: 'utf8' });

  if (status !== 0) throw new Error(stdout);
  const tresc = readFileSync(join(katalog, 'graf.dot'), 'utf8');
  rmSync(katalog, { recursive: true, force: true });

  return tresc;
}

const ZNAKI = { '[': '{', ']': '}', '{': '[', '}': ']', '<<': '[', '>>': ']', TRUE: 'true', FALSE: 'false' };

const wartosc = (tekst) => JSON.parse(tekst.replaceAll(/<<|>>|[[\]{}]|\bTRUE\b|\bFALSE\b/gu, (z) => ZNAKI[z]).replaceAll(/(\w+) \|->/gu, '"$1":'));

const stan = (etykieta) => Object.fromEntries(etykieta.replaceAll(String.raw`\n`, '\n').replaceAll(String.raw`\"`, '"').replaceAll('\\\\', '\\').split(/^\/\\ /mu).flatMap((wiersz) => {
  const [, nazwa, tekst] = /^(\w+) = ([\s\S]+)$/u.exec(wiersz.trim()) ?? [];

  return nazwa === undefined ? [] : [[nazwa, wartosc(tekst)]];
}));

const taSama = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const liczby = (zbior) => zbior.map((l) => l.join(' ')).toSorted();

const naglowek = ({ wersja, numer }) => (wersja === 0 ? null : { wersja, numer });

const zbiory = (z) => z.map((t) => t.toSorted()).toSorted((a, b) => a.join().localeCompare(b.join()));

const wersja = ({ tresc, rozdane }) => ({ tresc: tresc.toSorted(), rozdane: zbiory(rozdane) });

const pyta = (u) => (u.pyta.nr > 0 ? u.pyta.tresc.toSorted() : null);

function widac(s) {
  switch (s.zakres) {
    case 'liczenie': return { belka: s.belka };
    case 'dwa uklady': return {
      uklady: s.uklady.map((u) => (u.zyje ? { ...wersja(u), pyta: pyta(u) } : null)), wersje: s.wersje.map(wersja).toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))), kopie: s.kopie.tresc.toSorted(),
    };
    case 'obrona': return { rama: s.rama, element: s.element, saPytania: taSama(s.ulozone, [s.rama, s.element]), rozmowa: s.rozmowa };
    default: return {
      dane: s.dane, rozdane: s.rozdane.toSorted(), zapisany: { dane: s.zapisany.dane, rozdane: s.zapisany.rozdane.toSorted() },
      okna: s.tryb.slice(0, s.zakres === 'dwa okna' ? 2 : 1).map((tryb, o) => (tryb === 'zadanie' ? { ...naglowek(s.ekran[o]), liczby: liczby(s.ekran[o].liczby) } : null)),
      czyta: s.czyta.map((c) => c.wersja > 0).slice(0, s.zakres === 'dwa okna' ? 2 : 1), klopot: s.klopot.slice(0, s.zakres === 'dwa okna' ? 2 : 1), naglowek: naglowek(s.naglowek), pamiec: liczby(s.pamiec),
      ...(s.zakres === 'pole' && { pole: liczby(s.pole) }),
      ...(s.zakres === 'agent' && { zZadania: s.dokument[0] === 'z zadania', agentZna: s.agentZna.length > 0, zaslonil: s.zaslonil }),
    };
  }
}

const roznica = (przed, po) => Object.fromEntries(Object.entries(po).filter(([nazwa, wartosc]) => !taSama(wartosc, przed[nazwa])));

const bezNumerow = ({ zyje, zapisany, tresc, rozdane, pyta: { tresc: innaTresc, rozdane: inneRozdane } }) => [zyje, zapisany, tresc, rozdane, innaTresc, inneRozdane];

function czyjUklad(przed, po) {
  const zmieniony = [0, 1].find((i) => !taSama(bezNumerow(przed.uklady[i]), bezNumerow(po.uklady[i])));

  return zmieniony ?? przed.uklady.findIndex((u) => u.pyta.nr > 0);
}

function argumenty(krok, przed, po) {
  if (przed.zakres === 'dwa uklady') return { okno: czyjUklad(przed, po) + 1, ...(krok === 'ZmieniaUklad' && { dopisana: po.zmian }) };
  const o = [0, 1].find((i) => !taSama([przed.tryb[i], przed.ekran[i], przed.czyta[i]], [po.tryb[i], po.ekran[i], po.czyta[i]])) ?? 0;
  const nowa = po.ekran[o].liczby.find((l) => !przed.ekran[o].liczby.some((q) => taSama(l, q)));

  switch (krok) {
    case 'OtwieraLink': return { okno: o + 1, wersja: po.czyta[o].wersja, numer: po.czyta[o].numer, ...(!po.czyta[o].udany && { zlyOdczyt: true }) };
    case 'WracaDoZaczetego': return { okno: o + 1, ...(!po.czyta[o].udany && { zlyOdczyt: true }) };
    case 'PokazujeZadanie': return { okno: o + 1, ...((po.niezapisane[o].numer || po.niezapisane[o].liczby.length > 0) && { bezMiejsca: true }) };
    case 'WpisujeNumer': return { okno: o + 1, numer: po.ekran[o].numer, ...((po.niezapisane[o].numer || po.niezapisane[o].liczby.length > 0) && { bezMiejsca: true }) };
    case 'WpisujeLiczbe': return { okno: o + 1, pytanie: nowa[0], ...((po.niezapisane[o].numer || po.niezapisane[o].liczby.length > 0) && { bezMiejsca: true }) };
    case 'WychodziZZadania': case 'PiszeWPolu': case 'ZatwierdzaPole': return { okno: o + 1 };
    case 'OdswiezaOkno': case 'Oddaje': return { okno: po.oddane === przed.oddane ? o + 1 : przed.ekran.findIndex((e) => e.liczby.length > 0) + 1 };
    case 'ZmieniaDane': return { wersja: po.dane };
    default: return {};
  }
}

const okno = (s, o) => [s.tryb[o], s.ekran[o].numer > 0, s.ekran[o].liczby.length > 0, s.czyta[o].wersja > 0, taSama(s.ekran[o].liczby, s.pamiec)];

const uklad = (u) => (u.zyje ? [u.zapisany, u.pyta.nr > 0] : null);

const uklady = (s, o) => [uklad(s.uklady[o]), uklad(s.uklady[1 - o]), s.wersje.length > 1];

const ostrzega = (s) => s.rozdane.some((w) => w !== s.dane);

function cecha({ krok, przed, po }) {
  if (przed.zakres === 'dwa uklady') return JSON.stringify([krok, uklady(przed, czyjUklad(przed, po)), uklad(po.uklady[czyjUklad(przed, po)]), po.wersje.length > 1, taSama(przed.wydane, po.uklady.flatMap((u) => u.rozdane))]);
  const { okno: o, bezMiejsca, zlyOdczyt } = argumenty(krok, przed, po);
  const zmienia = (nazwa) => (taSama(przed[nazwa], po[nazwa]) ? 0 : po[nazwa]);

  return JSON.stringify([krok, przed.zakres, bezMiejsca, zlyOdczyt, o === undefined ? [ostrzega(przed), ostrzega(po)] : okno(przed, o - 1), przed.pole.length > 0 && [po.pole.length, po.ekran[0].numer !== przed.ekran[0].numer], zmienia('zginelo'), zmienia('zapomnial'), zmienia('zaslonil'), zmienia('agentZna'), przed.belka, przed.rama, taSama(przed.ulozone, [przed.rama, przed.element]), przed.rozmowa, taSama(po.ulozone, [po.rama, po.element]), krok.startsWith('Agent') && [przed.tryb[0], przed.dokument[0], przed.agent.widzial], przed.zakres === 'agent' && [po.tryb[0], po.dokument[0]]]);
}

function wczytaj(dot) {
  const stany = new Map();
  const kroki = new Map();
  const poczatki = [];

  for (const wiersz of dot.split('\n')) {
    const [, id, etykieta, reszta] = /^(-?\d+) \[label="((?:[^"\\]|\\.)*)"(.*)\]/u.exec(wiersz) ?? [];

    if (id !== undefined && !stany.has(id)) {
      stany.set(id, stan(etykieta));

      if (reszta.includes('style')) poczatki.push(id);
    }

    const [, skad, dokad, krok] = /^(-?\d+) -> (-?\d+) \[label="(\w+)"/u.exec(wiersz) ?? [];

    if (skad !== undefined && skad !== dokad) kroki.set(skad, [...(kroki.get(skad) ?? []), { krok, dokad }]);
  }

  return { stany, kroki, poczatki };
}

function wybierzDrogi({ stany, kroki, poczatki }) {
  const skad = new Map(poczatki.map((id) => [id, null]));
  const kolejka = [...poczatki];

  for (const id of kolejka) {
    for (const { krok, dokad } of kroki.get(id) ?? []) {
      if (!skad.has(dokad)) {
        skad.set(dokad, { id, krok });
        kolejka.push(dokad);
      }
    }
  }

  const cechaKroku = (z, { krok, dokad }) => cecha({ krok, przed: stany.get(z), po: stany.get(dokad) });
  const byly = new Set();
  const drogi = [];

  const doStanu = (id) => {
    const droga = [];

    for (let teraz = id; skad.get(teraz) !== null; teraz = skad.get(teraz).id) droga.unshift({ z: skad.get(teraz).id, krok: skad.get(teraz).krok, dokad: teraz });

    return droga;
  };

  for (const id of kolejka) {
    for (const wyjscie of kroki.get(id) ?? []) {
      if (byly.has(cechaKroku(id, wyjscie))) continue;
      const droga = [...doStanu(id), { z: id, ...wyjscie }];

      for (let dalej = wyjscie.dokad; ;) {
        const nowe = (kroki.get(dalej) ?? []).find((k) => !byly.has(cechaKroku(dalej, k)) && !droga.some((d) => d.z === dalej && d.dokad === k.dokad));

        if (nowe === undefined) break;
        droga.push({ z: dalej, ...nowe });
        dalej = nowe.dokad;
      }

      for (const { z, krok, dokad } of droga) byly.add(cechaKroku(z, { krok, dokad }));
      drogi.push(droga);
    }
  }

  return drogi;
}

const g = wczytaj(await graf());

const drogi = wybierzDrogi(g).map((droga) => ({
  zakres: g.stany.get(droga[0].z).zakres,
  poczatek: widac(g.stany.get(droga[0].z)),
  kroki: droga.map(({ z, krok, dokad }) => ({ krok, ...argumenty(krok, g.stany.get(z), g.stany.get(dokad)), zmiana: roznica(widac(g.stany.get(z)), widac(g.stany.get(dokad))) })),
}));

const skrot = createHash('sha256').update(specyfikacja).digest('hex').slice(0, 16);

writeFileSync(join(TU, 'drogi.json'), `{\n"model": "${skrot}",\n"drogi": [\n${drogi.map((d) => JSON.stringify(d)).join(',\n')}\n]\n}\n`);

console.log(`${g.stany.size} stanów, ${drogi.length} dróg, ${drogi.reduce((s, d) => s + d.kroki.length, 0)} kroków.`);
