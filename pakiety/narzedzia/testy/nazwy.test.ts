import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { describe, expect, it } from 'vitest';
import { rozmowa } from './pomoc.ts';

describe('belka rusztu z trzech prętów', () => {
  const u = zbudujZaczatek('ruszt');

  it('agent nazywa belkę tak jak ekran i liczy ją raz, a nie po odcinku', async () => {
    const { elementy } = await rozmowa(u).wolaj('stan');
    expect(elementy).toEqual(expect.arrayContaining(['BO', 'DH']));
    expect(elementy).not.toContain('FK');
    expect(new Set(elementy).size).toBe(elementy.length);

    const agent = rozmowa(u);
    await agent.zmien({ co: 'ustaw', element: 'BO', gdzie: 'zbrojenie.prety.dol-1.liczba', wartosc: 5 });
    const { warunki = [] } = await agent.wolaj('policz', { pytanie: { o: 'warunki' } });
    const nazwy = warunki.map((w) => w.nazwa);
    expect(nazwy.every((nazwa) => nazwa.startsWith('Rygiel BO: ')) && nazwy.length > 0).toBe(true);
    expect(new Set(nazwy).size).toBe(nazwy.length);
  });

  it('pytanie o odcinek i o całą belkę daje tę samą belkę', async () => {
    const agent = rozmowa(u);
    const [cala, odcinek] = [await agent.wolaj('policz', { pytanie: { o: 'sily' }, element: 'rygiel BO' }), await agent.wolaj('policz', { pytanie: { o: 'sily' }, element: 'FK' })];
    expect(odcinek.liczby).toEqual(cala.liczby);
  });

  it('siła w połowie belki BO staje na tym odcinku, na którym jest jej środek, a obciążenie ciągłe leży na całej', async () => {
    const agent = rozmowa(u);
    const L = 7;
    await agent.zmien({ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'BO', P: 10, x: L / 2 } }, { co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'Rygiel BO', q: 3 } });
    const { obciazenia } = (await agent.wolaj('stan', { calosc: true })).dane;
    expect(obciazenia).toEqual(expect.arrayContaining([
      expect.objectContaining({ rodzaj: 'sila', P: 10, prety: ['FK'] }), expect.objectContaining({ rodzaj: 'liniowe', q1: 3, q2: 3, x1: 0, x2: L, prety: ['BF', 'FK', 'KO'] }),
    ]));
  });

  it('nazwa, której nie ma na ekranie, dostaje listę nazw z ekranu', async () => {
    expect(await rozmowa(u).blad('stan', { element: 'BZ' })).toMatch(/Nie ma elementu „BZ”.*BO/);
  });

  it('zmiana, przegub i usunięcie działają na całej belce', async () => {
    const agent = rozmowa(u);
    await agent.zmien({ co: 'ustaw', gdzie: 'prety.BO.przekroj.h', wartosc: 650 }, { co: 'dodaj', rodzaj: 'przegub', dane: { pret: 'BO', koniec: 'do' } });
    const zmieniony = await agent.wolaj('stan', { calosc: true });
    const przekroje = JSON.stringify(zmieniony.dane.prety);
    expect(przekroje).toContain('"id":"KO"');
    const { dane: rygiel } = await agent.wolaj('stan', { element: 'BO' });
    expect(rygiel).toMatchObject({ element: 'BO', przekroj: { h: 650 } });
    await agent.zmien({ co: 'usun', id: 'Rygiel BO' });
    expect((await agent.wolaj('stan')).elementy).not.toContain('BO');
  });

  it('długości całej belki nie da się ustawić naraz, więc agent dostaje listę jej prętów', async () => {
    const agent = rozmowa(u);
    expect(await agent.blad('zmien', { wersja: await agent.wersja(), dzialania: [{ co: 'ustaw', gdzie: 'prety.BO.dlugosc', wartosc: 8 }] })).toMatch(/BF, FK, KO/);
  });
});
