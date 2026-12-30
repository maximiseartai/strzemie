/** Wersja 2: kod jest zamrożony, daje liczby z jedynego testu, a raport, arkusz i kartka mówią to samo co on. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { csvNaRekordy, drugaOpinia, policzMiary, WIELKOSCI } from '@strzemie/zestaw';
import { pliki, zArkusza } from '../../../eksperyment/wersja-2/arkusz.ts';
import { jakWPierwszymEtapie, najgorszaNiebezpieczna, naBelke, POLE_WYNIKU } from '../../../eksperyment/wersja-2/miernik.ts';
import { policzSzybko, pozaZakresemSzybkiego, type Belka, type Wynik } from '../src/index.ts';

const REPO = resolve(import.meta.dirname, '../../..');
const czytaj = (p: string): string => readFileSync(resolve(REPO, 'eksperyment/wersja-2', p), 'utf8');
const sha256 = (t: string): string => createHash('sha256').update(t).digest('hex');
const ocena = JSON.parse(czytaj('wyniki/ocena.json')) as {
  zamrozenie: string; wiersze: { zbior: string; wielkosc: string; metoda: string; srednia: number; p95: number; najgorsza: number }[];
  rozszerzenia: { zbior: string; wielkosc: string; srednia: number }[];
};
const GLOWNE = ['testowy', 'poza_zakresem', 'trudny'] as const;
const rekordy = Object.fromEntries(GLOWNE.map((z) => [z, csvNaRekordy(czytaj(`zbiory/${z}.csv`))]));

/** Belki z rozszerzeń. Nazwy kolumn to pola `Belka` i `Wynik`. */
function rozszerzenie(nazwa: string): { belka: Belka; silnik: Wynik }[] {
  const [naglowek, ...wiersze] = czytaj(`zbiory/${nazwa}.csv`).trim().split('\n').map((w) => w.split(','));
  return wiersze.map((w) => {
    const pola = Object.fromEntries(naglowek!.map((n, i) => [n, n === 'schemat' || n === 'id' ? w[i]! : Number(w[i])]));
    const { MRd, VRd, TRd, wk, f, id: _, ...belka } = pola;
    return { belka: belka as unknown as Belka, silnik: { MRd, VRd, TRd, wk, f } as unknown as Wynik };
  });
}

describe('zamrożony algorytm, wersja 2', () => {
  it('to ten sam kod, z którego skrótu powstały belki do testu', () => {
    const tekst = czytaj('zamrozenie.json');
    const { plan, kod } = JSON.parse(tekst) as { plan: string; kod: Record<string, string> };
    expect(sha256(tekst)).toBe(czytaj('zamrozenie.sha256').trim());
    expect(ocena.zamrozenie).toBe(sha256(tekst));
    expect(sha256(czytaj('PLAN.md'))).toBe(plan);
    for (const [plik, skrot] of Object.entries(kod)) expect(sha256(readFileSync(resolve(REPO, plik), 'utf8')), plik).toBe(skrot);
  });

  it.each(GLOWNE)('odtwarza błędy z jedynego testu: %s', (zbior) => {
    const wyniki = rekordy[zbior]!.map((r) => jakWPierwszymEtapie(naBelke(r)));
    for (const w of WIELKOSCI) {
      const miary = policzMiary(rekordy[zbior]!, w, wyniki.map((v) => v[POLE_WYNIKU[w]]!));
      const zapisane = ocena.wiersze.find((v) => v.zbior === zbior && v.wielkosc === w && v.metoda === 'szybki')!;
      // Przeglądarki i wersje Node różnią się na ostatniej cyfrze `Math.exp` i `Math.pow`.
      expect(miary.mape, w).toBeCloseTo(zapisane.srednia, 6);
      expect(najgorszaNiebezpieczna(miary), w).toBeCloseTo(zapisane.najgorsza, 6);
    }
  });

  it.each(['teowy', 'dwie_warstwy', 'wspornik', 'utwierdzona', 'szeroki'])('nośności i rysa zgadzają się z silnikiem do 0,5%%, a belka jest w zakresie: %s', (nazwa) => {
    const belki = rozszerzenie(nazwa);
    for (const { belka, silnik } of belki) {
      const w = jakWPierwszymEtapie(belka);
      for (const pole of ['MRd', 'VRd', 'TRd', 'wk'] as const) expect(Math.abs(w[pole] - silnik[pole]), `${pole} ${JSON.stringify(belka)}`).toBeLessThanOrEqual(0.005 * silnik[pole]);
      expect(w.f === null).toBe(nazwa === 'utwierdzona');
    }
    // Rozpiętość zaokrąglano do 50 mm, więc kilka krótkich belek wychodzi o włos poza granicę smukłości.
    const poza = belki.flatMap(({ belka }) => pozaZakresemSzybkiego(belka));
    expect(poza.length).toBeLessThanOrEqual(5);
    expect(poza.every((p) => p.rodzaj === 'niezmierzone' && p.cecha === 'smuklosc')).toBe(true);
  });
});

describe('zakres stosowania', () => {
  const wzor = naBelke(rekordy.testowy![0]!);
  it.each<[string, Partial<Belka>]>([
    ['beton', { fck: 55 }], ['szerokosc', { b: 1200, bf: 1200 }], ['rozstaw', { rozstaw: 450 }], ['smuklosc', { L: 60_000 }], ['obciazenie', { Mqp: 0.01 }], ['obciazenie', { Mqp: Number.NaN }],
    ['polka', { bf: 1000, hf: 120, schemat: 'wspornik' }], ['drugaWarstwa', { nDol2: 2, schemat: 'utwierdzona' }], ['wysiegPolki', { bf: wzor.b + 40, hf: 120 }],
  ])('mówi, że nie odpowiada: %s, %o', (cecha, zmiana) => {
    expect(pozaZakresemSzybkiego({ ...wzor, ...zmiana }).map((p) => (p.rodzaj === 'uklad' ? p.co : p.cecha))).toContain(cecha);
  });
});

it('szybsze pełzanie tylko zwiększa ugięcie i tylko przy mocno ściśniętym betonie', () => {
  const przyrosty = rekordy.testowy!.map(naBelke).map((b) => policzSzybko(b).f! / jakWPierwszymEtapie(b).f!);
  expect(Math.min(...przyrosty)).toBe(1);
  expect(Math.max(...rekordy.trudny!.map(naBelke).map((b) => policzSzybko(b).f! / jakWPierwszymEtapie(b).f!))).toBeGreaterThan(1.1);
});

describe('to, co powstało z algorytmu', () => {
  it('formuły arkusza dają te same liczby co kod', () => {
    for (const r of GLOWNE.flatMap((z) => rekordy[z]!.slice(0, 300))) {
      const [arkusz, kod] = [zArkusza(naBelke(r)), jakWPierwszymEtapie(naBelke(r))];
      for (const pole of ['MRd', 'VRd', 'TRd', 'wk', 'f'] as const) expect(Math.abs(arkusz[pole]! - kod[pole]!), `${r.id} ${pole}`).toBeLessThanOrEqual(1e-9 * kod[pole]!);
    }
  });

  it('arkusz, kartka i raport są aktualne', () => {
    const { arkusz, kartka } = pliki();
    expect(readFileSync(resolve(REPO, 'eksperyment/wersja-2/arkusz.xlsx')).equals(arkusz)).toBe(true);
    expect(czytaj('KARTKA.md')).toBe(kartka);
    expect(execFileSync(process.execPath, ['eksperyment/wersja-2/raport.ts', '--sprawdz'], { cwd: REPO, encoding: 'utf8' })).toContain('aktualny');
  });
});

describe('druga opinia', () => {
  const stale = (p: Projekt): Projekt => ({ ...p, obciazenia: p.obciazenia.filter((o) => o.dzialanie === 'G') });
  it('zgadza się z silnikiem dla nowego projektu, a rysę i ugięcie porównuje tylko pod obciążeniem stałym', () => {
    const p = nowyProjekt();
    expect(drugaOpinia(p)!.roznica).toMatchObject({ wk: null, f: null });
    const { roznica } = drugaOpinia(stale(p))!;
    for (const [pole, v] of Object.entries(roznica)) expect(Math.abs(v!), pole).toBeLessThan(pole === 'f' ? 0.02 : 0.001);
  });

  it('milczy, gdy belki nie zna', () => {
    const p = nowyProjekt();
    const nieznane: Projekt[] = [
      { ...p, materialy: { ...p.materialy, stalPodluzna: '34GS' } }, { ...p, parametry: { ...p.parametry, gammaC: 1.5 } }, { ...p, srodowisko: { ...p.srodowisko, wilgotnosc: 80 } },
      { ...p, przekroj: { ksztalt: 'trapezowy', bg: 360, bd: 240, h: 500 } }, { ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((s, i) => (i ? { ...s, x: 5 } : s)) } },
    ];
    for (const n of nieznane) expect(drugaOpinia(n)).toBeNull();
  });
});
