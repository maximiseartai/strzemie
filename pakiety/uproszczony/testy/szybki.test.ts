import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { csvNaRekordy, drugaOpinia, policzMiary, WIELKOSCI } from '@strzemie/zestaw';
import { policzSzybko, pozaZakresemSzybkiego, type Belka, type Wynik } from '../src/index.ts';
import { jakWPierwszymEtapie, naBelke, POLE_WYNIKU, STRONA } from './pomoc.ts';

const zbiorTestowy = (nazwa: string): string => readFileSync(new URL(`./dane/wersja-2/${nazwa}.csv`, import.meta.url), 'utf8');
const ocena = JSON.parse(readFileSync(new URL('wyniki/ocena.json', STRONA), 'utf8')) as {
  wiersze: { zbior: string; wielkosc: string; metoda: string; srednia: number; najgorsza: number }[];
};
const GLOWNE = ['testowy', 'poza_zakresem', 'trudny'] as const;
const rekordy = Object.fromEntries(GLOWNE.map((z) => [z, csvNaRekordy(zbiorTestowy(z))]));

/** Belki z rozszerzeń. Nazwy kolumn to pola `Belka` i `Wynik`. */
function rozszerzenie(nazwa: string): { belka: Belka; silnik: Wynik }[] {
  const [naglowek, ...wiersze] = zbiorTestowy(nazwa).trim().split('\n').map((w) => w.split(','));
  return wiersze.map((w) => {
    const pola = Object.fromEntries(naglowek!.map((n, i) => [n, n === 'schemat' || n === 'id' ? w[i]! : Number(w[i])]));
    const { MRd, VRd, TRd, wk, f, id: _, ...belka } = pola;
    return { belka: belka as unknown as Belka, silnik: { MRd, VRd, TRd, wk, f } as unknown as Wynik };
  });
}

describe('algorytm, wersja 2', () => {
  it.each(GLOWNE)('odtwarza błędy z jedynego testu: %s', (zbior) => {
    const wyniki = rekordy[zbior]!.map((r) => jakWPierwszymEtapie(naBelke(r)));
    for (const w of WIELKOSCI) {
      const miary = policzMiary(rekordy[zbior]!, w, wyniki.map((v) => v[POLE_WYNIKU[w]]!));
      const zapisane = ocena.wiersze.find((v) => v.zbior === zbior && v.wielkosc === w && v.metoda === 'szybki')!;
      // Przeglądarki i wersje Node różnią się na ostatniej cyfrze `Math.exp` i `Math.pow`.
      expect(miary.mape, w).toBeCloseTo(zapisane.srednia, 6);
      expect(Math.abs(miary.najgorszy?.odchylka ?? 0), w).toBeCloseTo(zapisane.najgorsza, 6);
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
