import { describe, expect, it } from 'vitest';
import { projektStartowy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { z } from 'zod';
import { oknoWPamieci } from '../src/index.ts';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

describe('dobór i zadanie', () => {
  it('dobory dwóch słupów ramy wchodzą jedną listą, razem z inną zmianą', async () => {
    const k = rozmowa(nowyDokument('rama', {}, undefined));
    const [a, b] = await Promise.all(['AC', 'BD'].map(async (element) => (await k.wolaj('dobierz', { czego: 'zbrojenie', element })).propozycje[0]!.propozycja));
    const w = await k.zmien({ co: 'ustaw', element: 'CD', gdzie: 'zbrojenie.otulina', wartosc: 30 }, { co: 'przyjmij', propozycja: a }, { co: 'przyjmij', propozycja: b });
    expect(w.po).toMatchObject({ spelnione: true, doWyjasnienia: expect.not.arrayContaining([expect.stringMatching(/wybranego zbrojenia/)]) });
    expect(k.okno.krokow()).toBe(1);
  });
  it('drugi układ śniegu w ramie z obwiednią wyklucza się z pierwszym, tak samo jak dodany na ekranie', async () => {
    const k = rozmowa(nowyDokument('rama_projektu', {}, undefined));
    const snieg = () => (k.okno.tresc() as Uklad).przypadki.filter((p) => p.dzialanie === 'snieg');
    const bylo = snieg().length;
    const { dodane: [doPierwszego] } = await k.zmien({ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'GH', q: 2, dzialanie: 'snieg' } });
    expect(snieg()).toHaveLength(bylo);
    expect((k.okno.tresc() as Uklad).obciazenia.find((o) => o.id === doPierwszego)?.przypadek).toBe(snieg()[0]!.id);
    await k.zmien({ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'GH', q: 3, dzialanie: 'snieg', schemat: 'nowy' } });
    expect(snieg()).toHaveLength(bylo + 1);
    expect(new Set(snieg().map((p) => p.grupa))).toEqual(new Set(['snieg']));
    expect((await k.wolaj('stan')).dane.schematy).toHaveLength((k.okno.tresc() as Uklad).przypadki.length);
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'GH', q: 3, schemat: 'nie-ma' } }] })).toMatch(/Nie ma schematu „nie-ma”/);
  });
  it('stopy pod dwoma słupami ramy: każda ma swoje siły z ramy i zmienia się osobno', async () => {
    const k = rozmowa(nowyDokument('rama', {}, undefined));
    expect((await k.zmien({ co: 'dodaj', rodzaj: 'stopa', dane: { wezel: 'A' } }, { co: 'dodaj', rodzaj: 'stopa', dane: { wezel: 'B' } })).dodane).toEqual(['stopa-A', 'stopa-B']);
    const bokA = (await k.wolaj('stan', { element: 'stopa-A' })).dane.L;
    await k.zmien({ co: 'ustaw', element: 'stopa-B', gdzie: 'L', wartosc: 4 });
    expect((await k.wolaj('stan', { element: 'stopa-B' })).dane.L).toBe(4);
    expect((await k.wolaj('stan', { element: 'stopa-A' })).dane.L).toBe(bokA);
    expect((await k.wolaj('stan')).rodzaj).toBe('konstrukcja');
    const obie = await Promise.all(['stopa-A', 'stopa-B'].map(async (element) => ({ co: 'przyjmij', propozycja: (await k.wolaj('dobierz', { czego: 'wymiary', element })).propozycje[0]!.propozycja })));
    await k.zmien(...obie);

    for (const element of ['stopa-A', 'stopa-B']) expect((await k.wolaj('stan', { element })).werdykt.spelnione, element).toBe(true);
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'dodaj', element: 'stopa-A', rodzaj: 'zestaw', dane: {} }] })).toMatch(/przychodzą z ramy/);
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'dodaj', rodzaj: 'stopa', dane: { wezel: 'C' } }] })).toMatch(/Takie są: A, B/);
    expect((await k.zmien({ co: 'usun', id: 'stopa-A' })).zmieniono).toBe(true);
  });
  it('dobór całego dokumentu po innej zmianie jest odrzucony', async () => {
    const k = rozmowa(nowyDokument('strop', {}, undefined));
    const { propozycje: [p] } = await k.wolaj('dobierz', { czego: 'zbrojenie' });
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'ustaw', gdzie: 'nazwa', wartosc: 'Inny' }, { co: 'przyjmij', propozycja: p!.propozycja }] })).toMatch(/pierwszym działaniem/);
  });
  it('klucz zadania daje różne dane i wyniki dla całej grupy w jednym wywołaniu', async () => {
    const k = rozmowa(projektStartowy(), { ...oknoWPamieci(projektStartowy(), 'okno', false), wykonaj: async (p, kto) => (p.co === 'uloz' ? { stan: 'zrobiono', wersja: 'okno.1' } : oknoWPamieci(projektStartowy(), 'okno', false).wykonaj(p, kto)) });
    const { klucz } = await k.wolaj('zadanie', { wersja: 'okno.1', zakresy: [{ pole: 'przeslo:0', od: 5, do: 8, co: 0.1 }], pytania: ['M_Ed', 'A_s1'], klucz: 30 });
    expect(new Set(z.array(z.number()).parse(klucz?.dane['Rozpiętość AB, m'])).size).toBe(30);
    expect(klucz?.wyniki.map((w) => [w.co, w.jednostka, w.kolejno.length])).toEqual([['Moment obliczeniowy, rozciągany dół', 'kNm', 30], ['Potrzebne pole prętów, pręty dolne', expect.any(String), 30]]);
    expect(JSON.stringify(klucz).length).toBeLessThan(2000);
  });
});
