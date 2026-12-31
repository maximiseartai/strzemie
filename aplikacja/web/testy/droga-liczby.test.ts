import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { analizuj, droga, Liczba, nowyProjekt, type Projekt, type Warstwa } from '@strzemie/silnik';
import { policzSily, projektZSilami, silySztuki, stropHali, zPodloga, type Teczka } from '@strzemie/strop';
import { grupaPola } from '../src/dane/uwagi.ts';
import { czytajDroge, dokumentyDrogi, krokiNaDrodze, type CzytanaDroga } from '../src/droga/czytaj.ts';
import { TrescDrogi } from '../src/droga/Panel.tsx';
import { poleDanej } from '../src/droga/pole-danej.ts';
import { celWiersza, type Dokumenty } from '../src/droga/wiersze.ts';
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
  const t = zPodloga(stropHali(), { warstwy: POSADZKA });
  const sztuka = t && silySztuki(policzSily(t), 'podciag', 0);
  const projekt = sztuka && projektZSilami(t, sztuka);

  if (!projekt) throw new Error('W stropie hali nie ma podciągu z siłami.');

  return ekran(projekt, t);
}

function belkaCiagla(zespolona: boolean): Ekran {
  const wzor = nowyProjekt();
  const [lewa, prawa] = wzor.belka.podpory;

  if (!lewa || !prawa) throw new Error('Nowa belka nie ma dwóch podpór.');

  return ekran({
    ...wzor, belka: { dlugosc: 12, podpory: [lewa, { ...prawa, id: 'S', x: 6, szerokosc: 300, zespolona }, { ...prawa, id: 'K', x: 12 }] },
    obciazenia: [{ id: 'g', nazwa: 'Ściana', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 12, q1: 20, q2: 20, mimosrod: 0 }],
    zbrojenie: { ...wzor.zbrojenie, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: polozenie === 'dol' ? 6 : 2, srednica: 16, odX: 0, doX: 12 })) },
  });
}

const nrKroku = ({ kroki }: Ekran, symbol: string): number => kroki.findIndex((k) => k.symbol === symbol);

function czytana(e: Ekran, symbol: string, wglab: readonly number[]): CzytanaDroga {
  const d = czytajDroge(e.kroki, { krok: nrKroku(e, symbol), wglab }, e.dokumenty);

  if (!d) throw new Error(`Krok ${symbol} nie ma drogi.`);

  return d;
}

function zejdz(e: Ekran, symbol: string, ...nazwy: readonly string[]): CzytanaDroga {
  const wglab: number[] = [];

  for (const nazwa of nazwy) {
    const { wiersze } = czytana(e, symbol, wglab);
    const nr = wiersze.findIndex((w) => w.nazwa === nazwa || w.symbol === nazwa);

    if (nr < 0) throw new Error(`Nie ma wiersza „${nazwa}”. Są: ${wiersze.map((w) => w.symbol ?? w.nazwa).join('; ')}.`);
    wglab.push(nr);
  }

  return czytana(e, symbol, wglab);
}

const zapisane = ({ wiersze }: CzytanaDroga): string[] => wiersze.map((w) => `${w.symbol ?? w.nazwa}: ${w.wartosc.replaceAll('\u202f', ' ')}`);

const WYKORZYSTANIE = String.raw`\frac{M_{Ed}}{M_{Rd}}`;

const html = (d: CzytanaDroga, zOpisem = true): string => renderToStaticMarkup(createElement(TrescDrogi, { droga: d, zOpisem }));

const tekst = (d: CzytanaDroga): string => html(d).replaceAll(/<(?:math|semantics)[\s\S]*?<\/math>/gu, '').replaceAll(/<[^>]+>/gu, '|').replaceAll(/\|+/gu, '|');

const wskazane = (e: Ekran, nazwa: string, ...nazwy: readonly string[]) => zejdz(e, 'M_{Ed}', ...nazwy).wiersze.flatMap((w) => (w.nazwa === nazwa ? [celWiersza(e.dokumenty, w)] : []));

const naBryle = (e: Ekran, nazwa: string, x?: number) => (e.dokumenty.projekt?.obciazenia ?? []).flatMap((o) => (o.nazwa === nazwa && (x === undefined || ('x' in o && o.x === x)) ? [{ rodzaj: 'obciazenie', id: o.id }] : []));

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
      const { dane, urwana } = droga(czytana(e, WYKORZYSTANIE, []).liczba, e.dokumenty.skad);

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

    expect(wskazane(belka, 'Moment od obciążenia „Użytkowe”')).toEqual(naBryle(belka, 'Użytkowe'));
    expect(wskazane(strop, 'Moment od obciążenia „Żebro, stałe” w x = 2,25 m', 'Moment od obciążeń stałych, które go zwiększają')).toEqual(naBryle(strop, 'Żebro, stałe', 2.25));
    expect(naBryle(strop, 'Żebro, stałe', 2.25)).toHaveLength(1);
  });

  it('nad podporą, na której belka leży, droga idzie przez moment w osi, reakcję i szerokość podpory', () => {
    const e = belkaCiagla(false);
    const NAD_PODPORA = String.raw`M_{\text{podp}}`;

    expect(zejdz(e, 'M_{Ed}').wiersze.map((w) => w.symbol)).toEqual([NAD_PODPORA]);
    expect(zejdz(e, 'M_{Ed}', NAD_PODPORA).wiersze.map((w) => w.symbol ?? w.nazwa)).toEqual([String.raw`M_{\text{oś}}`, 'Reakcja podpory S w tym samym układzie', 'Szerokość podpory S']);
    expect(zapisane(zejdz(e, 'M_{Ed}', NAD_PODPORA, 'Szerokość podpory S'))).toEqual(['Podpora S, szerokość podpory: 300 mm']);
    expect(zapisane(zejdz(e, 'M_{Ed}', NAD_PODPORA, 'Reakcja podpory S w tym samym układzie')).slice(0, 1)).toEqual(['Reakcja od obciążeń stałych, które ją zwiększają: 178,1 kN']);
  });

  it('nad słupem świeci lico i to, co w nim działa, a każda dana ma nazwę', () => {
    for (const e of [belkaCiagla(true), belkaCiagla(false)]) {
      const { dane, urwana } = droga(czytana(e, WYKORZYSTANIE, []).liczba, e.dokumenty.skad);

      expect(urwana).toEqual([]);
      expect(dane.flatMap(({ sciezka }) => (poleDanej(sciezka) ? [] : [sciezka.join('.')]))).toEqual([]);
    }

    const e = belkaCiagla(true);
    const naDrodze = krokiNaDrodze(e.kroki, nrKroku(e, 'M_{Ed}'));

    expect(e.kroki.flatMap((k, i) => (naDrodze.has(i) ? [k.symbol] : []))).toEqual([String.raw`M_{\text{lico}}`, String.raw`M_{\text{podp}}`, 'M_{Ed}']);
  });

  it('na drodze są tylko kroki, z których liczba naprawdę wychodzi', () => {
    const e = ekran(nowyProjekt());
    const symbole = (symbol: string): string[] => e.kroki.flatMap((k, i) => (krokiNaDrodze(e.kroki, nrKroku(e, symbol)).has(i) ? [k.symbol] : []));

    expect(symbole('M_{Ed}')).toEqual(['M_{Ed}']);
    expect(symbole('M_{Rd}')).toEqual(expect.arrayContaining(['f_{cd}', 'f_{yd}', 'F_{s1}', 'z', 'M_{Rd}']));
    expect(symbole('M_{Rd}')).not.toContain('M_{Ed}');
    expect(symbole(WYKORZYSTANIE)).toEqual(expect.arrayContaining(['M_{Ed}', 'M_{Rd}']));
    expect(czytajDroge(e.kroki, { krok: nrKroku(e, String.raw`\rho_l`), wglab: [] }, e.dokumenty)).toBeNull();
  });
});

describe('droga liczby w ryglu ramy', () => {
  const rygiel = rygielRamy(zbudujZaczatek('projekt'), 'DE');
  const wynik = rygiel.policz(rygiel.poczatek);

  if (!wynik.ok) throw new Error('Tego rygla nie da się policzyć.');
  const e: Ekran = { kroki: krokiWarunku(wynik, 'zginanie'), dokumenty: dokumentyDrogi(wynik, null, null) };

  it('moment rygla prowadzi do obciążeń i wymiarów ramy, a nie do pól samej belki', () => {
    expect(zapisane(zejdz(e, 'M_{Ed,y}', 'Moment od obciążenia „Użytkowe”'))).toEqual([
      'Wymiary ramy: 12 × 7,2 m', 'Przekrój prętów AD, BE, CF i dalszych: 350 × 450 mm', 'Przekrój prętów DE, EF: 350 × 600 mm', 'Przekrój prętów GH, HI: 350 × 500 mm',
      '„Użytkowe” na prętach DE, EF: 15 kN/m',
    ]);
  });

  it('dane ramy tylko się czyta, bo zmienia się je w ramie', () => {
    const { wiersze } = zejdz(e, 'M_{Ed,y}', 'Moment od obciążenia „Użytkowe”');

    expect(wiersze.flatMap((w) => [w.pole, celWiersza(e.dokumenty, w)])).toEqual(wiersze.flatMap(() => [null, null]));
  });

  it('wykorzystanie rygla przygasza kroki, z których nie wychodzi', () => {
    const naDrodze = krokiNaDrodze(e.kroki, nrKroku(e, WYKORZYSTANIE));

    expect(e.kroki.flatMap((k, i) => (naDrodze.has(i) ? [k.symbol] : []))).toEqual(expect.arrayContaining(['M_{Ed,y}', 'N_{Ed}', 'f_{cd}', 'f_{yd}', 'M_{Rd}', WYKORZYSTANIE]));
  });
});

describe('pasek drogi', () => {
  it('mówi, gdzie jesteśmy, i dokąd się wraca', () => {
    const e = podciag();

    expect(tekst(zejdz(e, 'M_{Ed}'))).toMatch(/Wróć do danych\|.*565,4.kNm\|/u);
    expect(tekst(zejdz(e, 'M_{Ed}', 'Moment od obciążeń stałych, które go zwiększają', 'Moment od obciążenia „Żebro, stałe” w x = 2,25 m'))).toMatch(/Wróć: \|Moment od obciążeń stałych, które go zwiększają\|Moment od obciążenia „Żebro, stałe” w.x.=.2,25.m\|110,4.kNm\|/u);
  });

  it('z pierwszego poziomu wraca się do symbolu kroku, a liczba w nagłówku jest zapisana tak jak w wierszu', () => {
    const e = ekran(nowyProjekt());
    const nizej = zejdz(e, 'M_{Ed}', 'Moment od obciążenia „Użytkowe”');

    expect(html(nizej)).toMatch(/Wróć: <span[^>]*>[\s\S]*?application\/x-tex">M_\{Ed\}</u);
    expect(zapisane(zejdz(e, 'M_{Ed}'))).toContain('Moment od obciążenia „Użytkowe”: 45 kNm');
    expect(tekst(nizej)).toMatch(/„Użytkowe”\|45.kNm\|/u);
  });

  it('opis kroku stoi obok bryły, a obok samych kroków się nie powtarza', () => {
    const d = zejdz(ekran(nowyProjekt()), 'M_{Ed}');

    expect(html(d, true)).toContain('Największy moment z odcinka');
    expect(html(d, false)).not.toContain('Największy moment z odcinka');
  });

  it('gdy program nie zna źródeł, mówi to zamiast pustej listy', () => {
    const e = ekran(nowyProjekt());
    const nieznana = { ...zejdz(e, 'M_{Ed}'), liczba: Liczba.bezZrodla('Siła z ramy', 12, 'kN'), wiersze: [], opis: null, symbol: null };

    expect(tekst(nieznana)).toContain('Program nie zna jeszcze źródeł tej liczby.');
  });
});
