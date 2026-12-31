import type { Teczka } from '@strzemie/strop';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const JASTRYCH = { nazwa: 'Jastrych', grubosc: 50, ciezar: 21 };

const PLYTKI = { nazwa: 'Płytki', grubosc: 10, ciezar: 21 };

function strop() {
  const k = rozmowa(nowyDokument('strop', { dlugosc: 20, szerokosc: 13 }, undefined));
  const plyta = () => (k.okno.tresc() as Teczka).elementy.flatMap((e) => (e.rodzaj === 'plyta' ? [e.plyta] : []))[0]!;

  return { ...k, plyta, naM2: () => plyta().obciazenia.map((o) => ('q1' in o ? o.q1 : null)) };
}

describe('podłoga stropu zmieniana przez agenta', () => {
  it('warstwy dają obciążenie stałe, a zmiana jednej grubości przelicza je od nowa', async () => {
    const { zmien, wolaj, naM2 } = strop();
    await zmien({ co: 'ustaw', gdzie: 'warstwyPodlogi', wartosc: [PLYTKI, JASTRYCH] });
    expect(naM2()[0]).toBeCloseTo(0.21 + 1.05, 9);
    await zmien({ co: 'ustaw', gdzie: 'warstwyPodlogi.1.grubosc', wartosc: 70 });
    expect(naM2()[0]).toBeCloseTo(0.21 + 1.47, 9);
    expect((await wolaj('stan')).dane).toMatchObject({ warstwyPodlogi: [PLYTKI, { ...JASTRYCH, grubosc: 70 }] });
  });

  it('zmiana obciążenia działa także wtedy, gdy ktoś wybrał już grubość płyty', async () => {
    const { zmien, naM2, plyta } = strop();
    await zmien({ co: 'ustaw', gdzie: 'elementy.plyta.plyta.grubosc', wartosc: 170 });
    await zmien({ co: 'ustaw', gdzie: 'obciazenieStale', wartosc: 6 }, { co: 'ustaw', gdzie: 'obciazenieZmienne', wartosc: 3 });
    expect(naM2()).toEqual([6, 3]);
    expect(plyta().grubosc).toBe(170);
  });

  it('gdy płyta ma dwa obciążenia stałe, mówi, że nie wie, które zmienić', async () => {
    const { okno, blad, wersja, plyta } = strop();
    const t = okno.tresc() as Teczka;
    const dwa = rozmowa({ ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, obciazenia: [...plyta().obciazenia, { ...plyta().obciazenia[0]!, id: 'g2' }] as typeof e.plyta.obciazenia } } : e)) });
    expect(await dwa.blad('zmien', { wersja: await dwa.wersja(), dzialania: [{ co: 'ustaw', gdzie: 'obciazenieStale', wartosc: 2 }] })).toMatch(/nie wiadomo, które zmienić/);
    expect(await blad('zmien', { wersja: await wersja(), dzialania: [{ co: 'ustaw', gdzie: 'warstwyPodlogi.0.grubosc', wartosc: -5 }] })).toMatch(/Nic nie zmieniono/);
  });
});
