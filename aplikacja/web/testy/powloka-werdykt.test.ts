import { describe, expect, it } from 'vitest';
import type { Sprawdzenie } from '@strzemie/silnik';
import { sprawdzeniaKafelkow, stanKafelka, werdykt, wykresSprawdzenia } from '../src/powloka/werdykt.ts';

const s = (id: string, nazwa: string, wytezenie: number, x: number | null = 3): Sprawdzenie => ({
  id, nazwa, grupa: 'nosnosc', punkt: '6.1', wartosc: wytezenie, granica: 1, warunek: 'max', jednostka: 'kNm', wytezenie, x, opis: '',
  status: wytezenie > 1 ? 'przekroczone' : wytezenie > 0.9 ? 'blisko' : 'spelnione',
});
const zapas = (mnoznik: number) => ({ mnoznik, przyczyna: 'zginanie' as const, x: 3 });

describe('werdykt belki', () => {
  it('przy spełnionych warunkach podaje zapas i to, co decyduje', () => {
    const w = werdykt({ sprawdzenia: [s('zginanie', 'Zginanie', 0.8)], zapas: zapas(1.25) });
    expect(w).toMatchObject({ stan: 'ok', tytul: 'Spełnione, zapas 25%', id: 'zginanie', x: 3 });
    expect(w.zdanie).toContain('zginanie w x = 3,00\u202fm');
  });
  it('przy przekroczeniu podaje najgorszy warunek, jego miejsce i nośność', () => {
    const w = werdykt({ sprawdzenia: [s('zginanie', 'Zginanie', 1.1), s('scinanie', 'Ścinanie', 1.6, 0.45)], zapas: zapas(0.625) });
    expect(w).toMatchObject({ stan: 'zle', tytul: 'Przekroczone: ścinanie', x: 0.45 });
    expect(w.zdanie).toContain('ścinanie, zginanie');
    expect(w.zdanie).toContain('przy 0,63 × obciążenia');
  });
  it('nie pokazuje NaN ani nieskończoności dla belki bez obciążeń', () => {
    const w = werdykt({ sprawdzenia: [s('zginanie', 'Zginanie', 0)], zapas: zapas(Number.POSITIVE_INFINITY) });
    expect(w).toMatchObject({ stan: 'ok', tytul: 'Bez obciążenia', x: null });
    expect(JSON.stringify(w)).not.toMatch(/NaN|Infinity|∞/);
  });
});

describe('kafelek', () => {
  it('skręcanie bez momentu skręcającego mówi, że go nie ma, a z momentem ma zwykły stan', () => {
    expect(stanKafelka(s('skrecanie', 'Skręcanie', 0), false)).toEqual({ stan: 'brak', slowo: 'Brak skręcania' });
    expect(stanKafelka(s('scinanieISkrecanie', 'Ścinanie i skręcanie', 1.2), true)).toEqual({ stan: 'zle', slowo: 'Przekroczone' });
  });
  it('otwiera wykres wielkości, której dotyczy', () => {
    expect(['zginanie', 'scinanie', 'skrecanie', 'scinanieISkrecanie', 'sgu-rysa', 'sgu-ugiecie-2'].map(wykresSprawdzenia))
      .toEqual(['M', 'V', 'T', 'T', 'M', 'ugiecie']);
  });
  it('z kilku przęseł pokazuje najgorsze, a sprawdzenia spoza paska pomija', () => {
    const lista = [s('sgu-ugiecie-1', 'Ugięcie, przęsło 1', 0.4), s('sgu-ugiecie-2', 'Ugięcie, przęsło 2', 0.7, 9), s('sgu-as-min-dol', 'Zbrojenie na rysy', 0.99)];
    expect(sprawdzeniaKafelkow(lista)).toEqual([{ ...lista[1], nazwa: 'Ugięcie' }]);
  });
});
