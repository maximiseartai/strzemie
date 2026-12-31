import type { Sprawdzenie } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { nowyDokument, RODZAJE_NOWEGO } from '../src/nowy.ts';
import { nieLiczy, werdykt } from '../src/wspolne.ts';
import { rozmowa } from './pomoc.ts';

const SPELNIONE: Sprawdzenie = { id: 'zginanie', nazwa: 'Zginanie', wartosc: 1, granica: 2, jednostka: 'kNm', wytezenie: 0.5, punkt: '6.1', x: 0, status: 'spelnione', opis: '', grupa: 'nosnosc' } as Sprawdzenie;

describe('spelnione', () => {
  const rachunek = { ...nieLiczy([]), sprawdzenia: [SPELNIONE] };
  it('jest prawdą tylko wtedy, gdy wszystko sprawdzono', () => expect(werdykt(rachunek).spelnione).toBe(true));
  it('to null, gdy choć jedna część jest niesprawdzona', () => expect(werdykt({ ...rachunek, niesprawdzone: ['Słup: nikt nie dobrał prętów.'] })).toMatchObject({ spelnione: null, niesprawdzone: ['Słup: nikt nie dobrał prętów.'] }));
  it('to fałsz, gdy coś jest przekroczone, także obok niesprawdzonych', () => expect(werdykt({ ...rachunek, sprawdzenia: [{ ...SPELNIONE, status: 'przekroczone', wytezenie: 1.2 }], niesprawdzone: ['Słup'] }).spelnione).toBe(false));
});

it.each(RODZAJE_NOWEGO.filter((r) => r !== 'rama_projektu' && !r.startsWith('kratownica')))('%s: werdykt mówi, czego program tu nie sprawdza', async (rodzaj) => {
  const { werdykt: w } = await rozmowa(nowyDokument(rodzaj, {}, undefined)).wolaj('stan');
  const calosc = [...w.nieObejmuje, ...w.niesprawdzone];
  expect(calosc.length, JSON.stringify(w)).toBeGreaterThan(0);
});

describe('rama', () => {
  it('ze zbrojeniem tylko w ryglu nie jest sprawdzona, a słupy są nazwane', async () => {
    const k = rozmowa(nowyDokument('rama', {}, undefined));
    const { po } = await k.zmien({ co: 'ustaw', element: 'CD', gdzie: 'przekroj.h', wartosc: 720 });
    expect(po.spelnione).toBeNull();
    expect(po.niesprawdzone).toEqual([expect.stringMatching(/^Pręty AC, BD nie mają/)]);
  });
  it('gdy wszystkie pręty są dobrane, jest sprawdzona', async () => {
    const k = rozmowa(nowyDokument('rama', {}, undefined));
    await k.zmien({ co: 'ustaw', element: 'CD', gdzie: 'przekroj.h', wartosc: 720 });

    for (const element of ['AC', 'BD']) await k.zmien({ co: 'przyjmij', propozycja: (await k.wolaj('dobierz', { czego: 'zbrojenie', element })).propozycje[0]!.propozycja });
    expect((await k.wolaj('stan')).werdykt).toMatchObject({ spelnione: true, niesprawdzone: [] });
  });
  it('siły w słupie są z tej samej obwiedni co w całej ramie, a w miejscu mieszczą się w jej granicach', async () => {
    const k = rozmowa(nowyDokument('rama_projektu', {}, undefined));
    const cala = (await k.wolaj('policz', { pytanie: { o: 'sily' } })).liczby!;
    const slup = (await k.wolaj('policz', { element: 'BE', pytanie: { o: 'sily' } })).liczby!;
    expect(slup.length).toBe(6);
    expect(cala).toEqual(expect.arrayContaining(slup));
    expect(slup.every((l) => l.zrodlo === 'obwiednia obliczeniowa (SGN)')).toBe(true);
    const wMiejscu = (await k.wolaj('policz', { element: 'BE', pytanie: { o: 'sily', x: 1 } })).liczby!;
    const M = (lista: typeof slup) => lista.filter((l) => l.co.startsWith('M ')).map((l) => l.wartosc);
    expect(Math.min(...M(wMiejscu))).toBeGreaterThanOrEqual(Math.min(...M(slup)) - 0.01);
    expect(Math.max(...M(wMiejscu))).toBeLessThanOrEqual(Math.max(...M(slup)) + 0.01);
    expect(await k.blad('policz', { element: 'BE', pytanie: { o: 'sily', x: 99 } })).toMatch(/leży poza nim/);
  });
  it('osiadanie węzła bez podpory to ostrzeżenie, a oś pojazdu poza prętem opis pojazdu, i oba dostaje agent', async () => {
    const rama = nowyDokument('rama', {}, undefined) as Uklad;
    const [pierwsze] = rama.obciazenia.filter((o) => o.rodzaj === 'liniowe');
    const wolny = wymagane(rama.wezly.find((w) => !w.podpora), 'węzeł bez podpory');
    const { id, przypadek, prety, x2 } = wymagane(pierwsze, 'obciążenie ciągłe');
    const zOsiadaniem: Uklad = { ...rama, obciazenia: [...rama.obciazenia, { id: 'osiadanie', przypadek, rodzaj: 'osiadanie', wezel: wolny.id, ruch: { y: -5 } }] };
    const zPojazdem: Uklad = { ...rama, obciazenia: rama.obciazenia.map((o) => (o === pierwsze ? { id, przypadek, rodzaj: 'pojazd', przejazd: false, prety, x: x2 - 1, osie: [{ dx: 0, P: 20 }, { dx: 3, P: 20 }] } : o)) };

    expect((await rozmowa(zOsiadaniem).wolaj('stan')).werdykt.doWyjasnienia.join(' ')).toMatch(/wymuszony ruch niczego nie zmienia/);
    const stan = await rozmowa(zPojazdem).wolaj('stan');

    expect(stan.werdykt.doWyjasnienia).toEqual([]);
    expect(JSON.stringify(stan)).toContain('oś 2 stoi poza prętem i go nie obciąża');
  });
});

it('strop bez prętów w słupie i stopie nie jest sprawdzony, choć reszta wytrzymuje', async () => {
  const k = rozmowa(nowyDokument('strop', { dlugosc: 20, szerokosc: 13, obciazenieZmienne: 2 }, undefined));
  const [dobrany] = (await k.wolaj('dobierz', { czego: 'wymiary' })).propozycje;
  expect(dobrany!.werdykt).toMatchObject({ spelnione: true, niesprawdzone: [] });
  await k.zmien({ co: 'przyjmij', propozycja: dobrany!.propozycja });
  const { po } = await k.zmien({ co: 'ustaw', element: 'slup', gdzie: 'zbrojenie', wartosc: null });
  expect(po).toMatchObject({ spelnione: null, przekroczone: [], niesprawdzone: [expect.stringMatching(/^Słup: Nikt nie dobrał/)] });
  expect((await k.wolaj('policz', { element: 'slup', pytanie: { o: 'sily' } })).liczby![0]).toMatchObject({ co: 'N, ściskanie dodatnie' });
});
