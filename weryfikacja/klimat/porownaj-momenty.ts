import { readFileSync } from 'node:fs';
import { cisnienieZNormy, klimatRamy, MIASTA, obciazenieGruntu, polozKlimat } from '../../pakiety/klimat/src/index.ts';
import { ramaPortalowa, ramaWKombinacjach, skrajnaNaPrecie, stanKombinacjiRamy, wykresPreta, zUklad, type RamaWKombinacjach, type TerenWiatru } from '../../pakiety/uklady/src/index.ts';

interface Hala {
  nazwa: string; miasto: string; teren: TerenWiatru; cisnienie: 'tablica' | 'wzor'; L: number; rozstaw: number; rozpietosc: number; okap: number; kalenica: number; sk: number; qp: number;
  ciezar: [number, number]; schematy: { nazwa: string; M: [number, number] }[]; obwiednia: [number, number];
}

const TOLERANCJA = 0.001;

const PUNKTOW = 160;

const hale = JSON.parse(readFileSync(new URL('./momenty.json', import.meta.url), 'utf8')) as Hala[];

const wpisy: { co: string; gdzie: string; program: number; python: number; odchylka: number }[] = [];

const niezgodne: string[] = [];

const malaLitera = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function zakresSchematu(r: RamaWKombinacjach, id: string): [number, number] {
  const nr = r.rama.model.numerPreta.get('Rygiel lewy')!;
  const { M } = wykresPreta(r.rama, stanKombinacjiRamy(r, { strona: 'prosta', mnozniki: r.opis.map((o) => Number(o.zrodlo.id === id)) }), nr, PUNKTOW).sily;

  return [Math.min(...M), Math.max(...M)];
}

for (const h of hale) {
  const miasto = MIASTA.find((m) => m.nazwa === h.miasto);

  if (!miasto) { niezgodne.push(`${h.nazwa}: nie ma miasta ${h.miasto}`); continue; }

  const rama = ramaPortalowa({ rozpietosc: h.rozpietosc, wysokosc: h.okap, kalenica: h.kalenica, podstawa: 'utwierdzona', snieg: 0, wiatr: 0 });

  const polozona = polozKlimat(rama, {
    miejscowosc: miasto.nazwa, wysokoscNpm: miasto.stacjaNpm, snieg: { strefa: miasto.snieg, teren: 'normalny' }, wiatr: { strefa: miasto.wiatr, teren: h.teren, cisnienie: h.cisnienie }, hala: { dlugosc: h.L, rozstaw: h.rozstaw },
  });

  if (!polozona.ok) { niezgodne.push(`${h.nazwa}: ${polozona.powod}`); continue; }

  const uklad = zUklad.parse(polozona.uklad);
  const k = klimatRamy(uklad, uklad.klimat!);
  const r = ramaWKombinacjach(uklad);

  if (!k.ok || !r.ok) { niezgodne.push(`${h.nazwa}: program nie liczy`); continue; }

  const skala = Math.max(...h.obwiednia.map(Math.abs));
  const dodaj = (co: string, gdzie: string, program: number, python: number, wzgledem = skala) => wpisy.push({ co, gdzie: `${h.nazwa}, ${gdzie}`, program, python, odchylka: Math.abs(program - python) / wzgledem });
  dodaj('śnieg na gruncie i ciśnienie', 's_k', obciazenieGruntu(miasto.snieg, miasto.stacjaNpm), h.sk, h.sk);
  dodaj('śnieg na gruncie i ciśnienie', 'q_p', cisnienieZNormy(k.dane), h.qp, h.qp);
  const para = (co: string, gdzie: string, program: readonly [number, number], python: readonly [number, number]) => { dodaj(co, `${gdzie}, min`, program[0], python[0]); dodaj(co, `${gdzie}, max`, program[1], python[1]); };

  para('moment od ciężaru', 'ciężar', zakresSchematu(r, 'ciezar'), h.ciezar);
  const uzyte = new Set<string>();

  for (const s of h.schematy) {
    const p = uklad.przypadki.find((q) => [s.nazwa, s.nazwa.replace('wzdłuż od dalszego szczytu', 'wzdłuż hali')].includes(malaLitera(q.nazwa)));

    if (!p) { niezgodne.push(`${h.nazwa}: program nie ma „${s.nazwa}”`); continue; }

    uzyte.add(p.id);
    para('moment w ryglu od układu', s.nazwa, zakresSchematu(r, p.id), s.M);
  }

  for (const p of uklad.przypadki) if (p.dzialanie !== 'G' && !uzyte.has(p.id)) niezgodne.push(`${h.nazwa}: tylko program ma „${p.nazwa}”`);
  const nr = r.rama.model.numerPreta.get('Rygiel lewy')!;
  para('obwiednia momentu w ryglu', '6.10a i 6.10b', [skrajnaNaPrecie(r, 'sgn', 'M', nr, -1).wartosc, skrajnaNaPrecie(r, 'sgn', 'M', nr, 1).wartosc], h.obwiednia);
}

console.log(`Od miejscowości do momentu w ryglu: ${hale.length} hal, własna metoda elementów skończonych w Pythonie`);

let zle = niezgodne.length > 0;

for (const co of new Set(wpisy.map((w) => w.co))) {
  const swoje = wpisy.filter((w) => w.co === co).toSorted((a, b) => b.odchylka - a.odchylka);
  const poza = swoje.filter((w) => !(w.odchylka <= TOLERANCJA));

  if (poza.length > 0) zle = true;
  console.log(`${co.padEnd(32)} ${String(swoje.length).padStart(5)}  największa ${(100 * swoje[0]!.odchylka).toFixed(5)}%  tolerancja ${100 * TOLERANCJA}%${poza.length > 0 ? `  POZA: ${poza.length}` : ''}`);

  for (const w of poza.slice(0, 6)) console.log(`   ${w.gdzie}: program ${w.program.toFixed(4)}, Python ${w.python.toFixed(4)}`);
}

for (const n of niezgodne.slice(0, 20)) console.log(`   ${n}`);

process.exit(zle ? 1 : 0);
