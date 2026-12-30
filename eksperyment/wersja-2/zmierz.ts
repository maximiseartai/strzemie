/**
 * Jeden pomiar wspinaczki.
 *   node eksperyment/wersja-2/zmierz.ts                                              tabela, nic nie zapisuje
 *   node eksperyment/wersja-2/zmierz.ts --zapisz <nr> <zostaje|wraca> <opis> <uwaga> to samo i wiersz w dzienniku
 * Porównuje się z ostatnią próbą, która została.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { czas, jakWPierwszymEtapie, KATALOG, naBelke, niespelnione, ocena, warunki, zbiorPierwszegoEtapu, zlozonosc } from './miernik.ts';

const DZIENNIK = join(KATALOG, 'dziennik.tsv');
const KOLUMNY = ['nr', 'opis', 'ocena_przed', 'ocena_po', 'zmiana_proc', 'niespelnione_z_30', 'dzialania', 'ns_na_belke', 'werdykt', 'uwaga', 'warunki'] as const;

const zbiory = {
  testowy: ['pokazowy', 'sprawdzajacy', 'kalibracyjny', 'testowy'].flatMap(zbiorPierwszegoEtapu),
  poza_zakresem: zbiorPierwszegoEtapu('poza_zakresem'), trudny: zbiorPierwszegoEtapu('trudny'),
};
const w = warunki(zbiory, jakWPierwszymEtapie);
const { dzialania, stale, linie } = zlozonosc();
const t = czas(zbiory.testowy.slice(0, 500).map(naBelke), jakWPierwszymEtapie);
const S = ocena(w);
console.log('| Zbiór | Wielkość | średnia % | p95 % | najgorsza niebezp. % | belka | zgodność rysy % |\n|---|---|---:|---:|---:|---|---:|');
for (const q of w) console.log(`| ${q.zbior} | ${q.wielkosc} | ${q.srednia.toFixed(3)} | ${q.miary.p95.toFixed(3)} | ${q.najgorsza.toFixed(2)} | ${q.miary.najgorszy?.id ?? ''} | ${q.miary.zgodnoscZarysowania?.toFixed(2) ?? ''} |`);
const wiersze = existsSync(DZIENNIK) ? readFileSync(DZIENNIK, 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t')) : [];
const ostatnia = wiersze.filter((l) => l[8] === 'zostaje' && !l[5]!.includes(' z ')).at(-1);
const przed = ostatnia ? Number(ostatnia[3]) : NaN;
const zmiana = (S / przed - 1) * 100;
console.log(`\nBelek: ${Object.values(zbiory).reduce((s, z) => s + z.length, 0)}. Ocena ${S.toFixed(4)} (przed ${przed}, ${zmiana.toFixed(2)}%). Niespełnionych ${niespelnione(w)} z 30. Działań ${dzialania}, stałych ${stale}, linii ${linie}. Czas ${t.mediana.toFixed(0)} ns (min ${t.minimum.toFixed(0)}, pusta pętla ${t.narzut.toFixed(0)}).`);
if (ostatnia) {
  const dawne = JSON.parse(ostatnia[10]!) as number[];
  const teraz = w.flatMap((q) => [q.srednia, q.najgorsza]);
  const gorsze = teraz.map((v, i) => ({ v, d: v - dawne[i]!, q: w[i >> 1]!, co: i % 2 ? 'najgorsza' : 'średnia' })).filter((g) => Math.abs(g.d) > 0.005);
  for (const g of gorsze) console.log(`  ${g.q.zbior} ${g.q.wielkosc} ${g.co}: ${(g.v - g.d).toFixed(3)} → ${g.v.toFixed(3)}`);
}

const [, , flaga, nr, werdykt, opis, uwaga = ''] = process.argv;
if (flaga === '--zapisz') {
  if (!nr || !opis || (werdykt !== 'zostaje' && werdykt !== 'wraca')) throw new Error('Podaj numer, werdykt, opis i uwagę.');
  if (!existsSync(DZIENNIK)) writeFileSync(DZIENNIK, `${KOLUMNY.join('\t')}\n`);
  const liczby = JSON.stringify(w.flatMap((q) => [Number(q.srednia.toFixed(4)), Number(q.najgorsza.toFixed(3))]));
  appendFileSync(DZIENNIK, `${[nr, opis, Number.isNaN(przed) ? '' : przed, S.toFixed(4), Number.isNaN(zmiana) ? '' : zmiana.toFixed(2), niespelnione(w), dzialania, t.mediana.toFixed(0), werdykt, uwaga, liczby].join('\t')}\n`);
}
