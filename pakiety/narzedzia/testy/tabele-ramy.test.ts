import type { PolaJson } from '@strzemie/edycja/json';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const NAJDLUZSZY_WYNIK = 8 * 1024;

const Q = 12;

const belkaNaDwochPodporach: PolaJson[] = [
  { co: 'ustaw', gdzie: 'ciezarWlasny', wartosc: false },
  { co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'CD', q: Q } },
];

async function zPytaniem(tabela: PolaJson, zmiany: readonly PolaJson[] = []) {
  const k = rozmowa(nowyDokument('rama', {}, undefined));

  if (zmiany.length > 0) await k.zmien(...zmiany);

  return { ...k, w: await k.wolaj('policz', { pytanie: { o: 'tabela', ...tabela } }) };
}

describe('tabela sił ramy', () => {
  it('reakcje pionowe ramy z samym q na ryglu dają w sumie q razy długość', async () => {
    const k = rozmowa(nowyDokument('rama', {}, undefined));
    const stare = (await k.wolaj('stan')).czesci.filter((c) => c.co.startsWith('obciążenie')).map((c) => ({ co: 'usun', id: c.id }));
    await k.zmien(...stare, ...belkaNaDwochPodporach);
    const dlugosc = (await k.wolaj('stan')).dane.prety as string[];
    const L = Number(/CD: [^,]+, ([\d,]+) m/.exec(dlugosc.join(' '))![1]!.replace(',', '.'));
    const { tabela } = await k.wolaj('policz', { pytanie: { o: 'tabela', jaka: 'reakcje' } });
    const nr = tabela!.kolumny.indexOf('V w górę [kN]');
    expect(tabela!.zrodlo).toBe('obciążenia bez współczynników');
    expect(tabela!.wiersze.reduce((s, w) => s + w.wartosci[nr]!, 0)).toBeCloseTo(Q * L, 1);
    const { liczby } = await k.wolaj('policz', { pytanie: { o: 'reakcje' } });
    expect(liczby!.filter((l) => l.co.endsWith('V w górę')).map((l) => l.wartosc)).toEqual(tabela!.wiersze.map((w) => w.wartosci[nr]));
  });
  it('z obwiednią kolumny mają najmniejszą i największą wartość, a sam schemat ma jedną', async () => {
    const zKlimatem = [{ co: 'dodaj', rodzaj: 'klimat', dane: { miejscowosc: 'Kraków', hala: { dlugosc: 48, rozstaw: 6 } } }];
    const { w, wolaj, blad } = await zPytaniem({ jaka: 'sily' }, zKlimatem);
    expect(w.tabela).toMatchObject({ zrodlo: 'z kombinacji obliczeniowych', kolumny: ['N min [kN]', 'N max [kN]', 'V min [kN]', 'V max [kN]', 'M min [kNm]', 'M max [kNm]'] });
    expect(JSON.stringify(w).length).toBeLessThanOrEqual(NAJDLUZSZY_WYNIK);
    const snieg = await wolaj('policz', { pytanie: { o: 'tabela', jaka: 'sily', schemat: 'SN1', id: 'CD' } });
    expect(snieg.tabela!.zrodlo).toBe('sam schemat SN1, bez współczynników');
    expect(new Set(snieg.tabela!.wiersze.map((q) => q.id))).toEqual(new Set(['CD']));
    expect(await blad('policz', { pytanie: { o: 'tabela', jaka: 'sily', schemat: 'SN9' } })).toMatch(/Nie ma schematu „SN9”/);
    expect(await blad('policz', { pytanie: { o: 'tabela', jaka: 'sily', id: 'XX' } })).toMatch(/nie ma „XX”\. Są: .*CD/);
  });
  it('kratownica nie ma tabeli ugięć przęseł, a belka tabel ramy, i oba przypadki mówią dlaczego', async () => {
    const kratownica = rozmowa(nowyDokument('kratownica', {}, undefined));
    expect(await kratownica.blad('policz', { pytanie: { o: 'tabela', jaka: 'ugiecia' } })).toMatch(/pracuje tylko osiowo/);
    const belka = rozmowa(nowyDokument('belka', {}, undefined));
    expect(await belka.blad('policz', { pytanie: { o: 'tabela', jaka: 'sily' } })).toMatch(/zapytaj przez sily i reakcje/);
  });
});
