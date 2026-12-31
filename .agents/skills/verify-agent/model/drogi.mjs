import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const FOLDER = import.meta.dirname;

const OPOWIESCI = {
  'agent zmienia rysunek, a Ty nic nie ruszasz': ['AgentZleca zapisz', 'PolecenieDochodzi', 'OdpowiedzDochodzi'],
  'klikasz Usuń, gdy agent już nie czeka': ['AgentZleca usun', 'PolecenieDochodzi', 'ListaPrzyszla', 'SerwerMaDosc', 'KlikaszUsun'],
  'serwer nie przyjął usunięcia': ['AgentZleca usun', 'PolecenieDochodzi', 'ListaPrzyszla', 'KlikaszUsun', 'ProjektNieUsuniety odmowa', 'OdpowiedzDochodzi'],
  'serwer usunął, ale odpowiedź zginęła': ['AgentZleca usun', 'PolecenieDochodzi', 'ListaPrzyszla', 'KlikaszUsun', 'ProjektNieUsuniety dotarlo', 'OdpowiedzDochodzi'],
  'otwierasz inną belkę, gdy agent robi kopię': ['AgentZleca kopia', 'OtwieraszInny', 'PolecenieDochodzi', 'InnySieOtwiera', 'KopiaZapisana', 'OdpowiedzDochodzi', 'AgentDoczytuje', 'OdczytDochodzi'],
  'zmieniasz belkę, gdy kopia agenta czeka na poprzedni zapis': ['AgentZleca kopia', 'ZapisujeSieSamo', 'PolecenieDochodzi', 'ZmieniaszCos', 'SamoSieZapisalo', 'OdpowiedzDochodzi'],
  'kopia się zapisała, ale odpowiedź zginęła': ['AgentZleca kopia', 'PolecenieDochodzi', 'KopiaNieZapisana dotarla', 'OdpowiedzDochodzi'],
  'odpowiedź o gotowej kopii ginie, a okno niczego nie powtarza': ['AgentZleca kopia', 'PolecenieDochodzi', 'KopiaZapisana', 'OdpowiedzGinie', 'SerwerMaDosc'],
  'serwer nie przyjął kopii': ['AgentZleca kopia', 'PolecenieDochodzi', 'KopiaNieZapisana odmowa', 'OdpowiedzDochodzi'],
  'odświeżasz okno, zanim agent doczyta belkę, którą właśnie otworzył': ['AgentZleca otworz', 'PolecenieDochodzi', 'PoprzedniZapisany', 'NoweGotowe', 'OdpowiedzDochodzi', 'ZamykaszAlboOdswiezasz nowe', 'AgentDoczytuje'],
  'program pada, gdy nowy proces agenta otworzył belkę': ['AgentZleca otworz', 'PolecenieDochodzi', 'PoprzedniZapisany', 'NoweGotowe', 'ProgramPada'],
  'chwytasz element, gdy agent otwiera belkę, i niczego nie zmieniasz': ['AgentZleca otworz', 'PolecenieDochodzi', 'PoprzedniZapisany', 'Chwytasz', 'NoweGotowe', 'OdpowiedzDochodzi'],
  'otwierasz pole, gdy kopia agenta czeka na poprzedni zapis': ['AgentZleca kopia', 'ZapisujeSieSamo', 'PolecenieDochodzi', 'Chwytasz', 'SamoSieZapisalo', 'OdpowiedzDochodzi'],
  'przechodzisz z jednego pola do drugiego, a agent dalej czeka': ['AgentZleca zapisz', 'Chwytasz', 'PolecenieDochodzi', 'ZmieniaszPole', 'Puszczasz', 'OdpowiedzDochodzi'],
  'zmieniasz zadanie, gdy agent je układa': ['AgentZleca uloz', 'ZmieniaszZadanie', 'PolecenieDochodzi', 'OdpowiedzDochodzi'],
};

const PRZENOSZENIE = {
  'przeniesiona praca bez odpowiedzi nie otwiera się drugi raz': ['AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'PrzenoszenieBezOdpowiedzi 1', 'AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1'],
  'druga praca wchodzi bez odpowiedzi, a powtórka zaczyna od niej i otwiera ją z listy': ['AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1', 'OknoOtwieraPrace 1', 'PrzenoszenieBezOdpowiedzi 1', 'AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1'],
  'odpowiedź ginie, agent poprawia pracę bez okna i przenosi ją jeszcze raz': ['AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1', 'OknoOtwieraPrace 1', 'PrzenoszenieBezOdpowiedzi 1', 'AgentPoprawiaBezOkna', 'AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1'],
  'odpowiedź ginie, tę samą pracę zmieniasz Ty i agent, więc zostają obie': ['AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1', 'OknoOtwieraPrace 1', 'ZmieniaszWCzasiePrzenoszenia', 'PrzenoszenieBezOdpowiedzi 1', 'AgentPoprawiaBezOkna', 'AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1'],
  'dwa równoczesne wywołania: drugie czeka i niczego nie przenosi': ['AgentWola 1', 'OknoPodajeStan 1', 'AgentWola 2', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1'],
  'zmieniasz rysunek między pierwszą a drugą pracą i obie przechodzą': ['AgentWola 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1', 'ZmieniaszWCzasiePrzenoszenia', 'OknoOtwieraPrace 1', 'KonfliktWrocil 1', 'OknoPodajeStan 1', 'StanWrocil 1', 'OknoOtwieraPrace 1', 'OtwarcieWrocilo 1'],
};

function wartosc(tekst) {
  let i = 0;
  const spacje = () => { while (/\s/.test(tekst[i] ?? '')) i++; };
  const jest = (znaki) => { spacje(); if (!tekst.startsWith(znaki, i)) return false; i += znaki.length; return true; };
  const slowo = () => { spacje(); const [s] = /^\w+/.exec(tekst.slice(i)); i += s.length; return s; };
  const lista = (koniec) => { const w = []; while (!jest(koniec)) { w.push(jedna()); jest(','); } return w; };

  const jedna = () => {
    if (jest('<<')) return lista('>>');
    if (jest('{')) return lista('}');
    if (jest('[')) {
      const r = {};
      while (!jest(']')) { const k = slowo(); jest('|->'); r[k] = jedna(); jest(','); }
      return r;
    }
    if (jest('"')) { const koniec = tekst.indexOf('"', i); const s = tekst.slice(i, koniec); i = koniec + 1; return s; }
    const s = slowo();
    return s === 'TRUE' ? true : s === 'FALSE' ? false : Number(s);
  };

  return jedna();
}

const stan = (etykieta) => Object.fromEntries(etykieta.replaceAll('\\\\', '\\').replaceAll('\\"', '"').replaceAll('\\n', '\n').split(/(?:^|\n)\/\\ /).filter(Boolean).map((w) => { const [nazwa] = w.split(' = ', 1); return [nazwa, wartosc(w.slice(nazwa.length + 3))]; }));

function narzedzia() {
  const mise = (co) => { try { return execFileSync('mise', ['where', co], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
  const java = [process.env.JAVA_HOME, mise('java@temurin-25')].filter(Boolean).map((k) => join(k, 'bin/java')).find(existsSync) ?? 'java';
  const jar = join(homedir(), '.cache/strzemie/tla2tools-1.7.4.jar');
  if (!existsSync(jar)) throw new Error('Nie ma TLC. Pobierze go pierwsze: npm run modele -- agent');
  return { java, jar };
}

async function graf(konfiguracja) {
  const { java, jar } = narzedzia();
  const katalog = mkdtempSync(join(tmpdir(), 'drogi-agenta-'));
  copyFileSync(join(FOLDER, 'Agent.tla'), join(katalog, 'Agent.tla'));
  writeFileSync(join(katalog, 'Agent.cfg'), readFileSync(join(FOLDER, konfiguracja), 'utf8').replaceAll(/^INVARIANT.*$/gm, ''));
  await promisify(execFile)(java, ['-XX:+UseSerialGC', '-cp', jar, 'tlc2.TLC', '-workers', '1', '-fp', '0', '-metadir', join(katalog, 'stany'), '-dump', 'dot,actionlabels', 'graf', 'Agent'], { cwd: katalog, maxBuffer: 2 ** 26 });
  const tekst = readFileSync(join(katalog, 'graf.dot'), 'utf8');
  rmSync(katalog, { recursive: true, force: true });
  const stany = new Map([...tekst.matchAll(/^(-?\d+) \[label="((?:[^"\\]|\\.)*)"/gm)].map(([, id, etykieta]) => [id, stan(etykieta)]));
  const kroki = new Map([...stany.keys()].map((id) => [id, []]));
  for (const [, z, d, akcja] of tekst.matchAll(/^(-?\d+) -> (-?\d+) \[label="(\w+)"/gm)) if (akcja !== 'Koniec') kroki.get(z).push({ akcja, d });
  const poczatki = [...tekst.matchAll(/^(-?\d+) \[label="(?:[^"\\]|\\.)*",style = filled\]/gm)].map(([, id]) => id);

  return { stany, kroki, poczatki };
}

const zDopiskiem = (akcja, po, przed) => {
  const rozmowa = przed.pamiec.rozmowy.findIndex((r, i) => r.krok !== 'czekaNaKolej' && JSON.stringify(r) !== JSON.stringify(po.pamiec.rozmowy[i]));
  if (rozmowa !== -1) return `${akcja} ${rozmowa + 1}`;
  if (akcja === 'AgentZleca') return `${akcja} ${po.rozmowa.co}`;
  if (akcja === 'ZamykaszAlboOdswiezasz') return `${akcja} ${po.okno.polaczenie}`;
  if (akcja === 'ProjektNieUsuniety') return `${akcja} ${po.okno.skutek > przed.okno.skutek ? 'dotarlo' : po.okno.niesie.co === 'nieUsunieto' ? 'odmowa' : 'zginelo'}`;

  if (akcja === 'PoprzedniZapisany') return po.ty.awarie > przed.ty.awarie ? `${akcja} nieudany` : akcja;

  if (akcja === 'KopiaNieZapisana') return `${akcja} ${po.okno.skutek > przed.okno.skutek ? 'dotarla' : po.okno.niesie.co === 'nieZapisanoKopii' ? 'odmowa' : 'zginela'}`;

  return akcja;
};

const klasaPolecenia = (akcja, z, d) => [akcja, d.rozmowa.co, z.okno.krok, z.okno.niesie.co, d.okno.krok, d.okno.niesie.co, d.rozmowa.slyszy].join(' ');

const klasaPrzenoszenia = (akcja, z, d) => [akcja, d.pamiec.przeniesione, ...new Set(d.pamiec.rozmowy.map((r) => r.slyszy).toSorted()), JSON.stringify([d.pamiec.otwarte, d.pamiec.twoje])].join(' ');

const obrazPolecenia = ({ rozmowa: r, okno: o, ekran: e, ty }) => [
  `agent ${r.stan === 'wie' ? r.slyszy : r.stan}`, `okno ${o.krok}`, `weszło ${o.skutek}`,
  ...(o.polaczenie === 'jest' ? [`ekran ${e.co}${e.kopia ? ' jako kopia' : ''} +${e.twoje}${e.gest ? ' w ręku' : ''}`, r.wersja === e.wersja ? 'wersja znana' : 'wersja nowsza', `zapisane ${ty.zapisane}`] : [`połączenie ${o.polaczenie}`]),
  ...(r.co === 'uloz' ? [`zadanie ${ty.zadanie}`] : []),
].join(', ');

const wpisy = (ile, twoje) => ['dawna', 'poprawiona'].flatMap((slowo, v) => (ile[v] === 0 ? [] : [`${slowo}${twoje[v] ? ' z Twoją zmianą' : ''}${ile[v] > 1 ? ` razy ${ile[v]}` : ''}`])).join(' i ') || 'brak';

const obrazPrzenoszenia = ({ pamiec: p }) => [...p.rozmowy.map((r, i) => `rozmowa ${i + 1} ${r.krok === 'wie' ? r.slyszy : r.krok}`), `w pamięci ${Math.max(0, p.otwarte.length - p.przeniesione)}`, ...p.otwarte.map((ile, i) => `praca ${i + 1} ${wpisy(ile, p.twoje[i])}`)].join(', ');

function pokrycie({ stany, kroki, poczatki }, klasa) {
  const skad = new Map(poczatki.map((id) => [id, null]));
  const kolejka = [...poczatki];
  for (const id of kolejka) for (const k of kroki.get(id)) if (!skad.has(k.d)) { skad.set(k.d, { z: id, akcja: k.akcja }); kolejka.push(k.d); }
  const klasyKroku = new Map();
  const pierwsze = new Map();
  for (const id of kolejka) for (const k of kroki.get(id)) {
    const q = klasa(k.akcja, stany.get(id), stany.get(k.d));
    klasyKroku.set(`${id} ${k.akcja} ${k.d}`, q);
    if (!pierwsze.has(q)) pierwsze.set(q, { z: id, ...k });
  }
  const zrobione = new Set();
  const drogi = [];
  for (const [q, k] of [...pierwsze].toReversed()) {
    if (zrobione.has(q)) continue;
    const droga = [{ z: k.z, akcja: k.akcja, d: k.d }];
    for (let s = skad.get(k.z), d = k.z; s; d = s.z, s = skad.get(s.z)) droga.unshift({ z: s.z, akcja: s.akcja, d });
    for (;;) {
      const { d } = droga.at(-1);
      const dalej = kroki.get(d).find((n) => !zrobione.has(klasyKroku.get(`${d} ${n.akcja} ${n.d}`)) && !droga.some((p) => p.z === n.d));
      if (!dalej || droga.length > 16) break;
      droga.push({ z: d, ...dalej });
      zrobione.add(klasyKroku.get(`${d} ${dalej.akcja} ${dalej.d}`));
    }
    for (const p of droga) zrobione.add(klasyKroku.get(`${p.z} ${p.akcja} ${p.d}`));
    drogi.push(droga);
  }

  return drogi;
}

function odszukaj({ stany, kroki, poczatki }, akcje, wybierzPoczatek) {
  const idz = (id, i) => {
    if (i === akcje.length) return [];
    for (const k of kroki.get(id)) {
      if (zDopiskiem(k.akcja, stany.get(k.d), stany.get(id)) !== akcje[i]) continue;
      const reszta = idz(k.d, i + 1);
      if (reszta) return [{ z: id, ...k }, ...reszta];
    }
    return null;
  };
  for (const id of poczatki.filter((p) => wybierzPoczatek(stany.get(p)))) {
    const droga = idz(id, 0);
    if (droga) return droga;
  }
  throw new Error(`Modelu nie da się przejść drogą: ${akcje.join(', ')}`);
}

const zapis = ({ stany }, droga, obraz) => {
  const start = stany.get(droga[0].z);

  return { start: { znaOkno: start.rozmowa.znaOkno, gest: start.ekran.gest }, kroki: droga.map((k) => `${zDopiskiem(k.akcja, stany.get(k.d), stany.get(k.z))} → ${obraz(stany.get(k.d))}`) };
};

const drzewo = (drogi) => {
  const korzen = {};
  for (const { start, kroki } of drogi) kroki.reduce((galaz, krok) => (galaz[krok] ??= {}), (korzen[JSON.stringify(start)] ??= {}));

  return korzen;
};

const [polecenia, przenoszenie] = await Promise.all(['Agent-szeroko.cfg', 'Agent-pamiec.cfg'].map(graf));
const nowyProces = (nazwa) => nazwa.includes('nowy proces');

const wynik = {
  skrot: createHash('sha256').update(['Agent.tla', 'Agent-szeroko.cfg', 'Agent-pamiec.cfg'].map((p) => readFileSync(join(FOLDER, p), 'utf8')).join('\n')).digest('hex'),
  opowiesci: Object.fromEntries(Object.entries(OPOWIESCI).map(([nazwa, akcje]) => [nazwa, zapis(polecenia, odszukaj(polecenia, akcje, (s) => !s.ekran.gest && s.rozmowa.znaOkno !== nowyProces(nazwa)), obrazPolecenia)])),
  opowiesciPrzenoszenia: Object.fromEntries(Object.entries(PRZENOSZENIE).map(([nazwa, akcje]) => [nazwa, zapis(przenoszenie, odszukaj(przenoszenie, akcje, () => true), obrazPrzenoszenia)])),
  polecenia: drzewo(pokrycie(polecenia, klasaPolecenia).map((d) => zapis(polecenia, d, obrazPolecenia))),
  przenoszenie: drzewo(pokrycie(przenoszenie, klasaPrzenoszenia).map((d) => zapis(przenoszenie, d, obrazPrzenoszenia))),
};

writeFileSync(join(FOLDER, 'drogi.json'), `${JSON.stringify(wynik, null, 1).replaceAll(/\n +/g, '\n')}\n`);
const liscie = (d) => (Object.keys(d).length === 0 ? 1 : Object.values(d).reduce((n, q) => n + liscie(q), 0));

console.log(`Drogi: ${liscie(wynik.polecenia)} przez polecenia, ${liscie(wynik.przenoszenie)} przez przenoszenie, ${Object.keys(OPOWIESCI).length + Object.keys(PRZENOSZENIE).length} opowieści.`);
