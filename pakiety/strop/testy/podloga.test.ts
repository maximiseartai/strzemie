import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Warstwa } from '@strzemie/silnik';
import {
  ciezarPodlogi, dwaWarianty, jedyneObciazenie, jednaLiczba, policzSily, policzWariant, rzutTeczki, silySztuki, skrajneStyku, stropHali, teczkaZRzutu, warstwyObciazenia, wczytajDokument, zalozeniaDomyslne, zbierzObciazenia, zPodloga, zWarstwami,
  type Teczka,
} from '../src/index.ts';
import { zGruboscia } from './pomoc.ts';

const POSADZKA: readonly Warstwa[] = [
  { nazwa: 'Płytki', grubosc: 10, ciezar: 21 }, { nazwa: 'Jastrych', grubosc: 50, ciezar: 21 }, { nazwa: 'Styropian', grubosc: 30, ciezar: 0.45 }, { nazwa: 'Sufit podwieszany', g: 0.3 },
];

const POSADZKA_KNM2 = 0.21 + 1.05 + 0.0135 + 0.3;

const [RZUT] = dwaWarianty({ dlugosc: 27, szerokosc: 18, brzeg: 'sciany' });

const nowy = (warstwy = zalozeniaDomyslne().warstwy): Teczka => teczkaZRzutu(RZUT, { ...zalozeniaDomyslne(), warstwy });

function plyta(t: Teczka) {
  const e = t.elementy.find((q) => q.id === 'plyta');

  if (e?.rodzaj !== 'plyta') throw new Error('W stropie nie ma płyty.');

  return e.plyta;
}

const stale = (t: Teczka) => jedyneObciazenie(plyta(t), 'stale')!;

const wymiary = (t: Teczka): string => JSON.stringify(t.elementy.map((e) => (e.rodzaj === 'belka' ? e.projekt.przekroj : e.rodzaj === 'stopa' ? [e.stopa.B, e.stopa.wysokosc] : e.id)));

function przezZapis(tresc: Teczka): Teczka {
  const d = wczytajDokument(JSON.parse(JSON.stringify(tresc)));

  if (d.rodzaj !== 'teczka') throw new Error(`To nie jest strop, tylko ${d.rodzaj}.`);

  return d.teczka;
}

const naZebro = (t: Teczka): number => {
  const sily = policzSily(t);

  if (!sily.ok) throw new Error('Tego stropu nie da się policzyć.');

  return skrajneStyku(silySztuki(sily, 'zebro', 1)!.dostaje[0]!.sila[t.ustawienia.skladanie]).stale;
};

describe('warstwy podłogi', () => {
  it('grubość razy ciężar objętościowy daje kN/m², a żebro niesie to samo co przy jednej liczbie', () => {
    const [zWarstw, zLiczby] = [nowy(POSADZKA), nowy(jednaLiczba(POSADZKA_KNM2))];

    expect(stale(zWarstw).q1).toBeCloseTo(POSADZKA_KNM2, 12);
    expect(naZebro(zWarstw)).toBeCloseTo(naZebro(zLiczby), 9);
    expect(wymiary(zWarstw)).toBe(wymiary(zLiczby));
  });

  it('w zestawieniu obciążeń każda warstwa ma swój wiersz z działaniem w kN/m²', () => {
    const t = nowy(POSADZKA);
    const { wiersze } = zbierzObciazenia(t, policzSily(t), 'plyta')!.tabele[0]!;

    expect(wiersze.find((w) => w.nazwa === 'Jastrych')!.czynniki).toEqual([{ wartosc: 0.05, jednostka: 'm' }, { wartosc: 21, jednostka: 'kN/m³' }]);
    expect(wiersze.map((w) => w.nazwa)).toEqual(expect.arrayContaining(POSADZKA.map((w) => w.nazwa)));
  });

  it('po zapisie i odczycie zostają warstwy, a strop dalej jest wstępny', () => {
    const r = rzutTeczki(przezZapis(nowy(POSADZKA)))!;

    expect(r.zalozenia.warstwy).toEqual(POSADZKA);
    expect(r.wstepny).toBe(true);
  });

  it('plik sprzed listy warstw otwiera się bez zmian', () => {
    const plik = JSON.parse(readFileSync(new URL('strop-sprzed-pretow-slupa.json', import.meta.url), 'utf8'));
    const d = wczytajDokument(plik);

    expect(d).toMatchObject({ rodzaj: 'teczka' });
    expect('teczka' in d && plyta(d.teczka).obciazenia).toEqual(plik.elementy.find((e: { id: string }) => e.id === 'plyta').plyta.obciazenia);
  });

  it('sama liczba zostaje samą liczbą, a lista pokazuje ją jako jedną warstwę', () => {
    for (const t of [stropHali(), nowy()]) {
      expect(przezZapis(t)).toEqual(t);
      expect(stale(t)).not.toHaveProperty('zeStropu');
      expect(warstwyObciazenia(stale(t))).toEqual([{ nazwa: 'Warstwy podłogi', g: stale(t).q1 }]);
      expect(zWarstwami(stale(t), warstwyObciazenia(stale(t)))).toEqual(stale(t));
    }
  });

  it('gdy ktoś zmieni potem samą liczbę, obowiązuje ona, a nie dawne warstwy', () => {
    const zmienione = { ...stale(nowy(POSADZKA)), q1: 2, q2: 2 };

    expect(warstwyObciazenia(zmienione)).toEqual([{ nazwa: 'Warstwy podłogi', g: 2 }]);
    expect(ciezarPodlogi(warstwyObciazenia(zmienione))).toBe(2);
  });
});

describe('zmiana podłogi', () => {
  it('wymiary wstępne liczą się od nowa, więc oba warianty porównuje się pod tym samym obciążeniem', () => {
    const po = zPodloga(nowy(), { warstwy: jednaLiczba(6) })!;
    const r = rzutTeczki(po)!;

    expect(po).toEqual(nowy(jednaLiczba(6)));
    expect(wymiary(po)).not.toBe(wymiary(nowy()));
    expect(r.wstepny).toBe(true);
    expect(policzWariant(r.rzut, r.zalozenia).beton.strop).toBeCloseTo(policzWariant(RZUT, { ...zalozeniaDomyslne(), warstwy: jednaLiczba(6) }).beton.strop, 9);
  });

  it('wymiary, które ktoś wybrał, zostają, a obciążenie się zmienia', () => {
    const wybrany = zGruboscia(nowy(), 170);
    const po = zPodloga(wybrany, { warstwy: POSADZKA, q: 3 })!;

    expect(wymiary(po)).toBe(wymiary(wybrany));
    expect(plyta(po).grubosc).toBe(170);
    expect(plyta(po).obciazenia.map((o) => 'q1' in o && o.q1)).toEqual([expect.closeTo(POSADZKA_KNM2, 12), 3]);
  });

  it('przy kilku obciążeniach stałych nie zgaduje, które zmienić', () => {
    const t = nowy();
    const dwa: Teczka = { ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, obciazenia: [...e.plyta.obciazenia, { ...stale(t), id: 'g2' }] } } : e)) };

    expect(zPodloga(dwa, { warstwy: POSADZKA })).toBeNull();
    expect(zPodloga(dwa, { q: 3 })).not.toBeNull();
  });
});
