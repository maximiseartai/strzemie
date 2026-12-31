import { zObwiednia } from '@strzemie/edycja/schematy';
import { stropyWUkladzie } from '@strzemie/edycja/warstwy-rygla';
import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const JASTRYCH = { nazwa: 'Jastrych', grubosc: 50, ciezar: 21 };

const PLYTA = { nazwa: 'Płyta', grubosc: 200, ciezar: 25 };

const G_KNM2 = 0.05 * 21 + 0.2 * 25;

const Q_KNM2 = 2;

const ROZSTAW_M = 6;

async function zeStropem() {
  const k = rozmowa(zObwiednia(nowyDokument('rama', {}, undefined) as Uklad));
  const { zmiany } = await k.zmien({ co: 'dodaj', rodzaj: 'strop', dane: { rygle: ['CD'], szerokosc: ROZSTAW_M, warstwy: [JASTRYCH, PLYTA], uzytkowanie: 'A-stropy', q: Q_KNM2, scianki: 0 } });
  const uklad = () => k.okno.tresc() as Uklad;
  const naMetr = () => uklad().obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' && o.zeStropu ? [o.q1] : []));

  return { ...k, zmiany, uklad, naMetr, id: stropyWUkladzie(uklad())[0]!.id };
}

describe('warstwy stropu na ryglu', () => {
  it('kN/m² razy pasmo daje kN/m, a zmiana warstwy albo pasma przelicza rygiel', async () => {
    const { naMetr, zmien, id, wolaj } = await zeStropem();
    expect(naMetr().map((q) => q.toFixed(3))).toEqual([G_KNM2 * ROZSTAW_M, Q_KNM2 * ROZSTAW_M].map((q) => q.toFixed(3)));
    const { zmiany } = await zmien({ co: 'ustaw', gdzie: `stropy.${id}.q`, wartosc: 3 }, { co: 'ustaw', gdzie: `stropy.${id}.rozklad.szerokosc`, wartosc: 5 });
    expect(naMetr().map((q) => q.toFixed(3))).toEqual([G_KNM2 * 5, 15].map((q) => q.toFixed(3)));
    expect(zmiany).toEqual([expect.stringMatching(/obciążenie użytkowe 2 → 3 kN\/m²$/), expect.stringMatching(/6 → 5 m$/)]);
    expect((await wolaj('stan')).dane.stropy).toMatchObject([{ id, rygle: ['CD'], q: 3 }]);
  });
  it('strop zależny od rozpiętości przelicza się po zmianie długości rygla, tak jak w oknie', async () => {
    const { naMetr, zmien, id } = await zeStropem();
    await zmien({ co: 'ustaw', gdzie: `stropy.${id}.redukcja`, wartosc: true });
    const przed = naMetr();
    await zmien({ co: 'ustaw', gdzie: 'prety.CD.dlugosc', wartosc: 12 });
    expect(naMetr()[0]).toBeCloseTo(przed[0]!, 6);
    expect(naMetr()[1]).toBeLessThan(przed[1]!);
  });
  it('usunięcie jednego obciążenia ze stropu zdejmuje cały strop, a słup stropu nie przyjmuje', async () => {
    const { uklad, zmien, blad, wersja, naMetr } = await zeStropem();
    expect(await blad('zmien', { wersja: await wersja(), dzialania: [{ co: 'dodaj', rodzaj: 'strop', dane: { rygle: ['AC'] } }] })).toMatch(/Strop leży na ryglach, a AC/);
    await zmien({ co: 'usun', id: uklad().obciazenia.find((o) => o.rodzaj === 'liniowe' && o.zeStropu)!.id });
    expect(naMetr()).toEqual([]);
  });
});
