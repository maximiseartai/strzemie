import { koduj } from '@strzemie/edycja/kod';
import { describe, expect, it } from 'vitest';
import { rozmowa } from './pomoc.ts';

describe('dokument', () => {
  it('strop 20 na 13 m, dobór całego stropu i cofnięcie', async () => {
    const k = rozmowa();
    const nowy = await k.wolaj('dokument', { wersja: await k.wersja(), zrob: { co: 'nowy', rodzaj: 'strop', wymiary: { dlugosc: 20, szerokosc: 13 } } });
    expect(nowy).toMatchObject({ rodzaj: 'strop' });
    expect((await k.wolaj('stan')).dane.rzut).toMatchObject({ dlugosc: 20, szerokosc: 13 });
    const { propozycje, wersja } = await k.wolaj('dobierz', { czego: 'wymiary' });
    const po = await k.wolaj('zmien', { wersja, dzialania: [{ co: 'przyjmij', propozycja: propozycje[0]!.propozycja }] });
    expect(po.po).toEqual(propozycje[0]!.werdykt);
    expect(po.po.spelnione).toBe(true);
    expect((await k.zmien({ co: 'cofnij' })).po.spelnione).not.toBe(true);
  });
  it('link do zadania studenta nie jest otwierany, a zwykły jest', async () => {
    const k = rozmowa();
    const zrob = async (tresc: string) => ({ wersja: await k.wersja(), zrob: { co: 'z_tresci', tresc } });
    expect(await k.blad('dokument', await zrob(`http://x/#zadanie=${await koduj({ a: 1 })}`))).toMatch(/zadania od prowadzącego/);
    const { link } = await k.wolaj('oddaj', { format: 'link' });
    expect(await k.wolaj('dokument', await zrob(link!))).toMatchObject({ rodzaj: 'belka' });
    expect(await k.blad('dokument', await zrob('#belka=abc'))).toMatch(/uszkodzony/);
    expect(await k.blad('dokument', await zrob('{"rodzaj":"uklad"}'))).toMatch(/./);
  });
});
