/**
 * Jak często „Porównaj z innym wynikiem” wskazuje prawdziwy powód różnicy, a jak często myli się z przekonaniem.
 * Cudze liczby daje osobny program (`roznica/cudzy.ts`), więc zgadzają się ze Strzemieniem tak jak dwa prawdziwe programy.
 *
 *   npx tsx weryfikacja/porownaj-roznica.ts
 *   npx tsx weryfikacja/porownaj-roznica.ts --belki 60 --pomylki
 *   npx tsx weryfikacja/porownaj-roznica.ts --ziarno 12345   # inne belki niż te, na których dobrano progi
 *
 * Kod wyjścia: 0 = progi dotrzymane, 1 = nie.
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { losowe, sprawdz, SPOZA_LISTY, ZNANE, type Wynik, type Zestaw } from './roznica/proba.ts';

type Grupa = 'jeden powód' | 'dwa powody' | 'powód spoza listy';
interface Zadanie { grupa: Grupa; zestaw: Zestaw; trzyCyfry: boolean; nr: number; ziarno: number }

const ZESTAWY: readonly Zestaw[] = ['jedna liczba', 'dwie liczby', 'cztery liczby'];
const PARY_BEZ = new Set(['znak', 'zaokraglenie', 'sprezyste']);

/** Losuje, aż trafi na belkę, w której ten powód cokolwiek zmienia. */
function proba({ grupa, zestaw, trzyCyfry, nr, ziarno }: Zadanie): Wynik {
  const r = losowe(ziarno + 7_000_003 * (nr + 1) + (grupa === 'dwa powody' ? 1 : grupa === 'jeden powód' ? 2 : 3));
  const znane = Object.keys(ZNANE);
  const doPar = znane.filter((p) => !PARY_BEZ.has(p));
  const spoza = Object.keys(SPOZA_LISTY);
  // Powody idą po kolei, więc każdy ma tyle samo belek. Belkę losuje się do skutku.
  const pierwszy = grupa === 'jeden powód' ? znane[nr % znane.length]! : grupa === 'powód spoza listy' ? spoza[nr % spoza.length]! : doPar[nr % doPar.length]!;
  for (let i = 0; i < 3000; i++) {
    const powody = grupa === 'dwa powody' ? [pierwszy, r.z(doPar)] : [pierwszy];
    if (powody.length === 2 && powody[0] === powody[1]) continue;
    // Nośność widać dopiero, gdy ktoś ją wpisze.
    const ile = powody.some((p) => p === 'sciskane' || p === 'metoda') ? 'cztery liczby' : zestaw;
    const w = sprawdz(Math.floor(r.los() * 1e9), powody, ile, trzyCyfry);
    if (w) return w;
  }
  throw new Error(`Powód „${pierwszy}” niczego nie zmienia w żadnej z 3000 belek.`);
}

if (!isMainThread) {
  parentPort!.on('message', (z: Zadanie) => parentPort!.postMessage({ z, w: proba(z) }));
} else {
  const opcja = (nazwa: string) => (process.argv.includes(nazwa) ? process.argv[process.argv.indexOf(nazwa) + 1] : undefined);
  const ile = Number(opcja('--belki') ?? 200);
  const ziarno = Number(opcja('--ziarno') ?? 0);
  const zadania: Zadanie[] = [];
  for (const grupa of ['jeden powód', 'dwa powody', 'powód spoza listy'] as const) for (const trzyCyfry of [false, true]) for (let nr = 0; nr < ile; nr++) {
    zadania.push({ grupa, trzyCyfry, nr, ziarno, zestaw: ZESTAWY[Math.floor(nr / Object.keys(ZNANE).length) % 3]! });
  }
  const wyniki: { z: Zadanie; w: Wynik }[] = [];
  // Niektórych belek szuka się dużo dłużej, więc wątek bierze następne zadanie dopiero, gdy skończy poprzednie.
  const watki = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));
  await Promise.all(Array.from({ length: watki }, () => new Promise<void>((gotowe, blad) => {
    const w = new Worker(new URL(import.meta.url), { execArgv: ['--import', 'tsx'] });
    const nastepne = () => { const z = zadania.pop(); if (z) w.postMessage(z); else void w.terminate().then(() => gotowe()); };
    w.on('message', (m: { z: Zadanie; w: Wynik }) => { wyniki.push(m); nastepne(); });
    w.on('error', blad);
    nastepne();
  })));

  const procent = (a: number, b: number) => `${b === 0 ? '–' : ((100 * a) / b).toFixed(1)}%`.padStart(7);
  const PEWNE = new Set(['jeden']);
  const wiersz = (nazwa: string, lista: readonly Wynik[]) => {
    const n = lista.length;
    const zle = lista.filter((w) => PEWNE.has(w.wniosek) && w.obcy);
    console.log([nazwa.padEnd(38), String(n).padStart(4), procent(lista.filter((w) => w.miejsce === 0).length, n), procent(lista.filter((w) => w.miejsce >= 0 && w.miejsce < 3).length, n),
      procent(lista.filter((w) => PEWNE.has(w.wniosek)).length, n), procent(zle.length, n), procent(lista.filter((w) => w.wniosek === 'raczej' && w.obcy).length, n), procent(lista.filter((w) => w.wniosek === 'zaden').length, n)].join(' '));
    return { n, pierwszy: lista.filter((w) => w.miejsce === 0).length / n, trzy: lista.filter((w) => w.miejsce >= 0 && w.miejsce < 3).length / n, zPrzekonaniem: zle.length / n };
  };
  console.log(`${'grupa'.padEnd(38)}    n pierwszy w trzech  pewny  mylny p. mylny r. żaden\n(mylny = wskazał powód, którego nie było: p. „prawie na pewno”, r. „najpewniej”)`);
  const wybierz = (f: (z: Zadanie) => boolean) => wyniki.filter(({ z }) => f(z)).map(({ w }) => w);
  const podsumowanie = (['jeden powód', 'dwa powody', 'powód spoza listy'] as const).flatMap((g) => [false, true].map((t) => ({ g, t, ...wiersz(`${g}, ${t ? 'trzy cyfry' : 'pełny zapis'}`, wybierz((z) => z.grupa === g && z.trzyCyfry === t)) })));
  console.log('\nJeden powód, według tego, ile liczb wpisano');
  for (const s of ZESTAWY) for (const t of [false, true]) wiersz(`${s}, ${t ? 'trzy cyfry' : 'pełny zapis'}`, wybierz((z) => z.grupa === 'jeden powód' && z.zestaw === s && z.trzyCyfry === t));
  console.log('\nJeden powód, każdy z osobna');
  for (const p of Object.keys(ZNANE)) wiersz(p, wybierz((z) => z.grupa === 'jeden powód').filter((w) => w.prawdziwe[0] === p));
  console.log('\nSpoza listy');
  for (const p of Object.keys(SPOZA_LISTY)) wiersz(p, wybierz((z) => z.grupa === 'powód spoza listy').filter((w) => w.prawdziwe[0] === p));
  if (process.argv.includes('--pomylki')) for (const { z, w } of wyniki.filter((q) => q.w.wniosek === 'jeden' && q.w.obcy)) {
    console.log(`${z.grupa}, ${z.zestaw}, ${z.trzyCyfry ? '3 cyfry' : 'pełny'}: ${w.prawdziwe.join('+')} → ${w.pierwszy} ${(100 * w.szansa).toFixed(0)}%, ziarno ${w.belka}`);
  }
  const zle = podsumowanie.filter((p) => p.zPrzekonaniem > 0.03 || (p.g === 'jeden powód' && (p.pierwszy < (p.t ? 0.7 : 0.8) || p.trzy < 0.85)));
  for (const p of zle) console.log(`POZA PROGIEM: ${p.g}, ${p.t ? 'trzy cyfry' : 'pełny zapis'}`);
  process.exit(zle.length > 0 ? 1 : 0);
}
