/**
 * Zamrożenie i jedyny test wersji 2.
 *   node eksperyment/wersja-2/test.ts zamroz   zapisuje skrót kodu
 *   node eksperyment/wersja-2/test.ts          losuje belki z ziarna ze skrótu, liczy je silnikiem i ocenia. Drugi raz odmawia
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fazyPrzekroju, zbudujModel } from '@strzemie/silnik';
import { LINIE_BAZOWE, policzMiary, rekordNaProjekt, WIELKOSCI, FORMATY, type Miary, type Rekord, type Wielkosc } from '@strzemie/zestaw';
import { generujZestaw, kluczPrzekroju, metodyWzorcowe } from '@strzemie/zestaw/node';
import { ALGORYTMY } from '@strzemie/uproszczony';
import { policzSzybko, betonO, type Belka, type Wynik } from '../../pakiety/uproszczony/src/szybki.ts';
import { CEL, czas, jakWPierwszymEtapie, KATALOG, naBelke, najgorszaNiebezpieczna, POLE_WYNIKU, REPO, warunkiRozszerzenia, wykonaneDzialania, zbiorPierwszegoEtapu, zlozonosc } from './miernik.ts';
import { losuj, ROZSZERZENIA, zSilnika } from './rozszerzenia.ts';

const plik = (...c: string[]): string => join(KATALOG, ...c);
const czytaj = (p: string): string => readFileSync(p, 'utf8');
const sha256 = (t: string): string => createHash('sha256').update(t).digest('hex');
const przerwij = (t: string): never => { console.error(t); process.exit(1); };

/** Zamrożony jest algorytm i to, za jakie belki odpowiada. */
const ZAMRAZANE = ['pakiety/uproszczony/src/szybki.ts', 'pakiety/uproszczony/src/zakres-szybkiego.ts'] as const;
const skroty = (): Record<string, string> => Object.fromEntries(ZAMRAZANE.map((p) => [p, sha256(czytaj(join(REPO, p)))]));
const PLAN = sha256(czytaj(plik('PLAN.md')));

if (process.argv[2] === 'zamroz') {
  if (existsSync(plik('zamrozenie.json'))) przerwij('Kod jest już zamrożony.');
  const wiersze = czytaj(plik('dziennik.tsv')).trim().split('\n').slice(1).map((l) => l.split('\t')[8]);
  const tekst = `${JSON.stringify({ data: '2026-12-30', autor: 'claude-opus-5-6 w Claude Code, z dostępem do silnika, normy i błędów', plan: PLAN, kod: skroty(), proby: { zostalo: wiersze.filter((w) => w === 'zostaje').length, wrocilo: wiersze.filter((w) => w === 'wraca').length } }, null, 2)}\n`;
  writeFileSync(plik('zamrozenie.json'), tekst);
  writeFileSync(plik('zamrozenie.sha256'), `${sha256(tekst)}\n`);
  console.log(sha256(tekst));
  process.exit(0);
}

if (existsSync(plik('wyniki', 'ocena.json'))) przerwij('Test już się odbył. Poprawiony kod to nowa wersja z nowym testem.');
if (!existsSync(plik('zamrozenie.json'))) przerwij('Najpierw: node eksperyment/wersja-2/test.ts zamroz');
const tekst = czytaj(plik('zamrozenie.json'));
const skrot = sha256(tekst);
const zamrozenie = JSON.parse(tekst) as { plan: string; kod: Record<string, string> };
if (skrot !== czytaj(plik('zamrozenie.sha256')).trim()) przerwij('zamrozenie.json zmienił się po zamrożeniu.');
if (zamrozenie.plan !== PLAN || JSON.stringify(zamrozenie.kod) !== JSON.stringify(skroty())) przerwij('Kod albo plan zmienił się po zamrożeniu.');
const plan = JSON.parse(/^```json plan\n([\s\S]*?)^```$/m.exec(czytaj(plik('PLAN.md')))![1]!) as { zbiory: Record<'testowy' | 'poza_zakresem' | 'trudny' | 'rozszerzenie', number>; przyProguProc: number };
const ziarno = Number.parseInt(skrot.slice(0, 8), 16);

const dawne = new Set(['pokazowy', 'sprawdzajacy', 'kalibracyjny', 'testowy', 'poza_zakresem', 'trudny'].flatMap(zbiorPierwszegoEtapu).map(kluczPrzekroju));
const NAZWY = ['testowy', 'poza_zakresem', 'trudny'] as const;
const zestawy = await Promise.all(NAZWY.map((zbior) => generujZestaw({
  zbior, ziarno, pomin: dawne, czesci: [{ zakres: zbior === 'testowy' ? 'podstawowy' : zbior, liczba: plan.zbiory[zbior] }],
})));

// --- Ocena ---

const KSIAZKA: Record<Wielkosc, string> = { m_rd_knm: 'zginanie-blok', v_rd_kn: 'scinanie-min', t_rd_knm: 'skrecanie-min', w_k_mm: 'rysa-06', f_mm: 'ugiecie-zeta' };
type Metoda = (r: Rekord, w: Wielkosc) => number;
const METODY: Record<string, Metoda> = {
  szybki: (r, w) => jakWPierwszymEtapie(naBelke(r))[POLE_WYNIKU[w]]!,
  kodA: (r, w) => ALGORYTMY.A(r)[w],
  ksiazka: (r, w) => LINIE_BAZOWE.find((l) => l.id === KSIAZKA[w])!.oblicz(r)[w]!,
};
/** Najgorsza belka po bezpiecznej stronie, %. */
const zapasowa = (rekordy: readonly Rekord[], w: Wielkosc, f: (r: Rekord) => number): number => rekordy.reduce((m, r) => {
  if (!(r[w] > 0)) return m;
  const q = f(r) / r[w] - 1;
  return Math.max(m, (w === 'w_k_mm' || w === 'f_mm' ? q : -q) * 100);
}, 0);
const skrocona = (m: Miary) => ({ srednia: m.mape, p95: m.p95, najgorsza: najgorszaNiebezpieczna(m), belka: m.najgorszy?.id ?? null, rysaRozpoznana: m.zgodnoscZarysowania, liczba: m.liczba });
const spelnia = (m: Miary): boolean => m.mape <= CEL.srednia && najgorszaNiebezpieczna(m) <= CEL.najgorsza;

const wiersze = zestawy.flatMap(({ rekordy }, i) => WIELKOSCI.flatMap((wielkosc) => Object.entries(METODY).map(([metoda, f]) => {
  const miary = policzMiary(rekordy, wielkosc, rekordy.map((r) => f(r, wielkosc)));
  const mm = wielkosc === 'f_mm' ? Math.max(...rekordy.map((r) => Math.abs(f(r, wielkosc) - r.f_mm))) : null;
  return { zbior: NAZWY[i]!, wielkosc, metoda, ...skrocona(miary), najgorszaBezpieczna: zapasowa(rekordy, wielkosc, (r) => f(r, wielkosc)), najwiecejMm: mm, spelnia: spelnia(miary) };
})));

const rozszerzenia = ROZSZERZENIA.map((r) => ({ r, belki: losuj(r, ziarno, plan.zbiory.rozszerzenie) }));
const wierszeRozszerzen = rozszerzenia.flatMap(({ r, belki }) => warunkiRozszerzenia(r, belki, jakWPierwszymEtapie)
  .map((w) => ({
    zbior: r, wielkosc: w.wielkosc, ...skrocona(w.miary), spelnia: spelnia(w.miary),
    najwiecejMm: w.wielkosc === 'f_mm' ? Math.max(...belki.map((b) => Math.abs(jakWPierwszymEtapie(b.belka).f! - b.silnik.f!))) : null,
  })));

// Próg zarysowania i pełzanie nieliniowe: ten sam zbiór, silnik z dzisiejszymi założeniami.
const przyProgu = zestawy.map(({ rekordy }, i) => {
  const blisko = rekordy.filter((r) => Math.abs(r.m_qp_knm / momentRysujacy(r) - 1) <= plan.przyProguProc / 100);
  return { zbior: NAZWY[i]!, belek: rekordy.length, blisko: blisko.length, zleRozpoznane: rekordy.filter((r) => (jakWPierwszymEtapie(naBelke(r)).wk > 0) !== (r.w_k_mm > 0)).length };
});
function momentRysujacy(r: Rekord): number {
  const model = zbudujModel(rekordNaProjekt(r));
  return fazyPrzekroju(model, model.sekcje[0]!, r.m_qp_knm, { rodzaj: 'liniowe', alfaE: model.stal.Es / model.beton.Ecm }).Mcr;
}
const dzisiejszy = [...zestawy.map(({ rekordy }, i) => ({ zbior: NAZWY[i] as string, belki: rekordy.map(naBelke) })), ...rozszerzenia.filter(({ r }) => r !== 'utwierdzona').map(({ r, belki }) => ({ zbior: r as string, belki: belki.map((b) => b.belka) }))].map(({ zbior, belki }) => {
  const rek = belki.map((b, i) => ({ id: String(i), l_eff_mm: b.L, f_mm: zSilnika(b, {})!.f! }) as unknown as Rekord);
  const miary = policzMiary(rek, 'f_mm', belki.map((b) => policzSzybko(b).f!));
  return { zbior, ...skrocona(miary), szybszePelzanie: belki.filter((b) => policzSzybko(b).f !== jakWPierwszymEtapie(b).f).length, spelnia: spelnia(miary) };
});

const testowe: Belka[] = zestawy[0]!.rekordy.map(naBelke);
const gotowe = new Map([20, 25, 30, 35, 40, 45, 50].map((f) => [f, betonO(f)]));
const zA = (b: Belka): Wynik => { const w = ALGORYTMY.A(zA.rekordy.get(b)!); return { MRd: w.m_rd_knm, VRd: w.v_rd_kn, TRd: w.t_rd_knm, wk: w.w_k_mm, f: w.f_mm }; };
zA.rekordy = new Map(testowe.map((b, i) => [b, zestawy[0]!.rekordy[i]!]));
const [silnik, przekroj] = metodyWzorcowe(zestawy[0]!);
const ocena = {
  zamrozenie: skrot, ziarno, cel: CEL, wiersze, rozszerzenia: wierszeRozszerzen, przyProgu, dzisiejszy,
  czas: {
    szybki: czas(testowe, jakWPierwszymEtapie).mediana, zGotowymBetonem: czas(testowe, (b) => policzSzybko(b, gotowe.get(b.fck)!, 'liniowe')).mediana,
    pelzanieNieliniowe: czas(testowe, (b) => policzSzybko(b, gotowe.get(b.fck)!)).mediana,
    silnikPrzekroj: przekroj!.opis.czas!.mediana, silnikBelka: silnik!.opis.czas!.mediana,
  },
  zlozonosc: { ...zlozonosc(), wykonane: await wykonaneDzialania(testowe) },
};
mkdirSync(plik('zbiory'), { recursive: true });
mkdirSync(plik('wyniki'), { recursive: true });
zestawy.forEach((z, i) => writeFileSync(plik('zbiory', `${NAZWY[i]}.csv`), FORMATY.csv.zapisz(z)));
for (const { r, belki } of rozszerzenia) {
  const kolumny = [...Object.keys(belki[0]!.belka), ...Object.keys(belki[0]!.silnik)];
  writeFileSync(plik('zbiory', `${r}.csv`), `${['id', ...kolumny].join(',')}\n${belki.map((b) => [b.id, ...Object.values(b.belka), ...Object.values(b.silnik)].join(',')).join('\n')}\n`);
}
writeFileSync(plik('wyniki', 'ocena.json'), `${JSON.stringify(ocena, null, 1)}\n`);
console.log(`Ziarno ${ziarno} ze skrótu ${skrot}`);
for (const w of ocena.wiersze) console.log([w.zbior, w.wielkosc, w.metoda, w.srednia.toFixed(3), w.p95.toFixed(3), w.najgorsza.toFixed(2), w.belka, w.spelnia ? 'spełnia' : 'NIE'].join('\t'));
for (const w of ocena.rozszerzenia) console.log([w.zbior, w.wielkosc, w.srednia.toFixed(3), w.p95.toFixed(3), w.najgorsza.toFixed(2), w.belka, w.spelnia ? 'spełnia' : 'NIE'].join('\t'));
console.log(JSON.stringify({ przyProgu, czas: ocena.czas, zlozonosc: ocena.zlozonosc }), JSON.stringify(dzisiejszy));
