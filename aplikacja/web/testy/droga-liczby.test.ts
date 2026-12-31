import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analizuj, droga, Liczba, nowyProjekt, type Projekt, type Warstwa } from '@strzemie/silnik';
import { policzSily, projektZSilami, silySztuki, stropHali, zPodloga, type Teczka } from '@strzemie/strop';
import { grupaPola } from '../src/dane/uwagi.ts';
import { czytajDroge, dokumentyDrogi, krokiNaDrodze, type CzytanaDroga } from '../src/droga/czytaj.ts';
import { TrescDrogi } from '../src/droga/Panel.tsx';
import { celWiersza, poleDanej, type Dokumenty } from '../src/droga/wiersze.ts';
import { krokiWarunku } from '../src/obliczenia/kroki.ts';

const POSADZKA: readonly Warstwa[] = [{ nazwa: 'Płytki', grubosc: 10, ciezar: 21 }, { nazwa: 'Jastrych', grubosc: 30, ciezar: 21 }];

interface Ekran {
  readonly kroki: ReturnType<typeof krokiWarunku>;
  readonly dokumenty: Dokumenty;
}

function ekran(projekt: Projekt, teczka: Teczka | null = null): Ekran {
  const wynik = analizuj(projekt);

  if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');

  return { kroki: krokiWarunku(wynik, 'zginanie'), dokumenty: dokumentyDrogi(wynik, teczka, teczka ? { id: 'podciag', nr: 0 } : null) };
}

function podciag(): Ekran {
  const t = zPodloga(stropHali(), { warstwy: POSADZKA })!;

  return ekran(projektZSilami(t, silySztuki(policzSily(t), 'podciag', 0)!)!, t);
}

const nrKroku = ({ kroki }: Ekran, symbol: string): number => kroki.findIndex((k) => k.symbol === symbol);

function zejdz(e: Ekran, symbol: string, ...nazwy: readonly string[]): CzytanaDroga {
  const wglab: number[] = [];

  for (const nazwa of nazwy) {
    const { wiersze } = czytajDroge(e.kroki, { krok: nrKroku(e, symbol), wglab }, e.dokumenty)!;
    const nr = wiersze.findIndex((w) => w.nazwa === nazwa || w.symbol === nazwa);

    if (nr < 0) throw new Error(`Nie ma wiersza „${nazwa}”. Są: ${wiersze.map((w) => w.symbol ?? w.nazwa).join('; ')}.`);
    wglab.push(nr);
  }

  return czytajDroge(e.kroki, { krok: nrKroku(e, symbol), wglab }, e.dokumenty)!;
}

const zapisane = ({ wiersze }: CzytanaDroga): string[] => wiersze.map((w) => `${w.symbol ?? w.nazwa}: ${w.wartosc.replaceAll('\u202f', ' ')}`);

const WYKORZYSTANIE = String.raw`\frac{M_{Ed}}{M_{Rd}}`;

const tekst = (d: CzytanaDroga): string => renderToStaticMarkup(createElement(TrescDrogi, { droga: d })).replaceAll(/<(?:math|semantics)[\s\S]*?<\/math>/gu, '').replaceAll(/<[^>]+>/gu, '|').replaceAll(/\|+/gu, '|');

const wskazane = (e: Ekran, nazwa: string, ...nazwy: readonly string[]) => celWiersza(e.dokumenty, zejdz(e, 'M_{Ed}', ...nazwy).wiersze.find((w) => w.nazwa === nazwa)!);

describe('droga liczby na ekranie', () => {
  it('od wykorzystania podciągu do grubości jastrychu, po jednym poziomie', () => {
    const e = podciag();

    expect(zapisane(zejdz(e, WYKORZYSTANIE))).toEqual(['M_{Ed}: 565,4 kNm', 'M_{Rd}: 609,3 kNm']);
    expect(zapisane(zejdz(e, WYKORZYSTANIE, 'M_{Ed}', 'Moment od obciążeń stałych, które go zwiększają'))).toContain('Moment od obciążenia „Żebro, stałe” w x = 2,25 m: 110,4 kNm');

    const zebro = ['M_{Ed}', 'Moment od obciążeń stałych, które go zwiększają', 'Moment od obciążenia „Żebro, stałe” w x = 2,25 m', 'Żebro 1 oddaje stałe'] as const;

    expect(zapisane(zejdz(e, WYKORZYSTANIE, ...zebro))).toEqual(['Z tego od obciążenia „Ciężar własny bez płyty”: 18,78 kN', 'Z tego od obciążenia „Płyta stropu, stałe”: 64,04 kN']);

    const warstwy = [...zebro, 'Z tego od obciążenia „Płyta stropu, stałe”', 'Płyta stropu oddaje stałe', 'Z tego od obciążenia „Warstwy podłogi”', 'Warstwy podłogi'] as const;

    expect(zapisane(zejdz(e, WYKORZYSTANIE, ...warstwy))).toEqual(['Warstwa podłogi „Płytki”: 0,21 kN/m²', 'Warstwa podłogi „Jastrych”: 0,63 kN/m²']);
    expect(zapisane(zejdz(e, WYKORZYSTANIE, ...warstwy, 'Warstwa podłogi „Jastrych”'))).toEqual(['Płyta stropu, Jastrych, grubość: 30 mm', 'Płyta stropu, Jastrych, ciężar objętościowy: 21 kN/m³']);
  });

  it('podpory jednego elementu to jeden wiersz z rozpiętościami, a największa część jest wyróżniona', () => {
    const wiersze = zejdz(podciag(), 'M_{Ed}', 'Moment od obciążeń stałych, które go zwiększają').wiersze;

    expect(wiersze.filter((w) => w.najwieksza).map((w) => w.nazwa)).toEqual(['Moment od obciążenia „Żebro, stałe” w x = 2,25 m']);
    expect(zapisane(zejdz(podciag(), 'M_{Ed}', 'Moment od obciążeń stałych, które go zwiększają', 'Moment od obciążenia „Żebro, stałe” w x = 2,25 m'))).toEqual(['Żebro 1 oddaje stałe: 82,82 kN', 'Rozpiętości: 2 × 6,75 m', 'Żebro 1, miejsce: 2,25 m']);
  });

  it('każda dana na drodze ma polską nazwę ze słownika, a pole belki prowadzi do swojej grupy', () => {
    for (const e of [podciag(), ekran(nowyProjekt())]) {
      const { dane, urwana } = droga(Liczba.zKroku(e.kroki.at(-1)!), e.dokumenty.skad);

      expect(urwana).toEqual([]);
      expect(dane.flatMap(({ sciezka }) => (poleDanej(sciezka) ? [] : [sciezka.join('.')]))).toEqual([]);
    }

    const e = ekran(nowyProjekt());
    const pola = e.kroki.flatMap((_, krok) => czytajDroge(e.kroki, { krok, wglab: [] }, e.dokumenty)?.wiersze.flatMap((w) => w.pole ?? []) ?? []);

    expect(pola.length).toBeGreaterThan(3);
    expect(pola.filter((pole) => grupaPola(pole) === null)).toEqual([]);
  });

  it('wiersz obciążenia wskazuje je na bryle, także to, które przyszło ze stropu', () => {
    const [belka, strop] = [ekran(nowyProjekt()), podciag()];

    expect(wskazane(belka, 'Moment od obciążenia „Użytkowe”')).toEqual({ rodzaj: 'obciazenie', id: belka.dokumenty.projekt.obciazenia.find((o) => o.nazwa === 'Użytkowe')!.id });
    expect(wskazane(strop, 'Moment od obciążenia „Żebro, stałe” w x = 2,25 m', 'Moment od obciążeń stałych, które go zwiększają')).toEqual({ rodzaj: 'obciazenie', id: strop.dokumenty.projekt.obciazenia.find((o) => o.nazwa === 'Żebro, stałe' && 'x' in o && o.x === 2.25)!.id });
  });

  it('na drodze są tylko kroki, z których liczba naprawdę wychodzi', () => {
    const e = ekran(nowyProjekt());
    const symbole = (symbol: string): string[] => [...krokiNaDrodze(e.kroki, nrKroku(e, symbol), e.dokumenty)].map((i) => e.kroki[i]!.symbol);

    expect(symbole('M_{Ed}')).toEqual(['M_{Ed}']);
    expect(symbole('M_{Rd}')).toEqual(expect.arrayContaining(['f_{cd}', 'f_{yd}', 'F_{s1}', 'z', 'M_{Rd}']));
    expect(symbole('M_{Rd}')).not.toContain('M_{Ed}');
    expect(symbole(WYKORZYSTANIE)).toEqual(expect.arrayContaining(['M_{Ed}', 'M_{Rd}']));
    expect(czytajDroge(e.kroki, { krok: nrKroku(e, String.raw`\rho_l`), wglab: [] }, e.dokumenty)).toBeNull();
  });
});

describe('pasek drogi', () => {
  it('mówi, gdzie jesteśmy, i dokąd się wraca', () => {
    const e = podciag();

    expect(tekst(zejdz(e, 'M_{Ed}'))).toMatch(/Wróć do danych\|.*565,4.kNm\|/u);
    expect(tekst(zejdz(e, 'M_{Ed}', 'Moment od obciążeń stałych, które go zwiększają', 'Moment od obciążenia „Żebro, stałe” w x = 2,25 m'))).toMatch(/Wróć: Moment od obciążeń stałych, które go zwiększają\|Moment od obciążenia „Żebro, stałe” w x = 2,25 m\|110,4.kNm\|/u);
  });

  it('gdy program nie zna źródeł, mówi to zamiast pustej listy', () => {
    const e = ekran(nowyProjekt());
    const nieznana = { ...zejdz(e, 'M_{Ed}'), liczba: Liczba.bezZrodla('Siła z ramy', 12, 'kN'), wiersze: [], opis: null, symbol: null };

    expect(tekst(nieznana)).toContain('Program nie zna jeszcze źródeł tej liczby.');
  });
});
