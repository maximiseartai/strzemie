import { Z_MECHANIKI } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { stropHali, type Element, type Teczka } from '@strzemie/strop';
import { lukiStropu } from '../src/opis/brakuje.ts';
import { doDopisania } from '../src/opis/koniec.tsx';
import { bezPowtorzen } from '../src/opis/kroki.tsx';
import { ktoreSztuki, nazwaZrodla, opisStropu, skadSila, wykorzystaniePozycji } from '../src/opis/tresc.ts';

const zElementem = (id: string, zmien: (e: Element) => Element): Teczka => { const t = stropHali(); return { ...t, elementy: t.elementy.map((e) => (e.id === id ? zmien(e) : e)) }; };
const wszystkie = (t: Teczka) => new Set(t.elementy.map((e) => e.id));
const punkty = (t: Teczka, tytul: string): readonly string[] => doDopisania(lukiStropu(opisStropu(t), wszystkie(t))).find((d) => d.tytul === tytul)?.punkty ?? [];

describe('opis stropu', () => {
  it('ma pozycje w kolejności sił i pokazuje sztukę, która decyduje', () => {
    const { pozycje } = opisStropu(stropHali());
    expect(pozycje.map((p) => `${p.nr} ${p.nazwa}`)).toEqual(['1 Płyta stropu', '2 Żebro', '3 Podciąg', '4 Słup', '5 Stopa']);
    expect(pozycje.map((p) => p.zle)).toEqual([false, false, false, false, false]);
    expect(ktoreSztuki(pozycje[0]!)).toBe('');
    expect(ktoreSztuki(pozycje[1]!)).toContain('Najbardziej obciążona z 5 sztuk: 1 i 5.');
    expect(ktoreSztuki(pozycje[2]!)).toBe('Wszystkie sztuki, 2, są obciążone tak samo.');
  });

  it('przy każdej sile z góry mówi, z której pozycji i podpory jest', () => {
    const o = opisStropu(stropHali());
    const sila = o.pozycje[2]!.zebrane.tabele.find((t) => t.miejsce.rodzaj === 'punkty')!.wiersze[0]!.zPozycji!;
    expect([nazwaZrodla(o, sila), skadSila(o, sila)]).toEqual(['Żebro 1 i 5', 'z poz. 2, podpora B']);
    const zeSlupa = o.pozycje[4]!.zebrane.tabele[0]!.wiersze[0]!.zPozycji!;
    expect([nazwaZrodla(o, zeSlupa), skadSila(o, zeSlupa)]).toEqual(['Słup 1', 'z poz. 4, podstawa']);
  });

  it('słup bez prętów nie dostaje procentu ani słowa, że wytrzyma', () => {
    const t = zElementem('slup', (e) => { if (e.rodzaj !== 'slup') return e; const { zbrojenie: _, ...slup } = e.slup; return { ...e, slup }; });
    const slup = opisStropu(t).pozycje[3]!;
    expect(wykorzystaniePozycji(slup)).toBe('bez prętów');
    expect(slup.zdanie).toContain('Bez prętów');
    expect(punkty(t, 'Poz. 4. Słup')[0]).toContain('Nikt ich jeszcze nie dobrał');
  });

  it('przekroczona pozycja jest pierwsza na liście rzeczy do zrobienia', () => {
    const t = zElementem('plyta', (e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, grubosc: 60 } } : e));
    expect(opisStropu(t).pozycje[0]!.zle).toBe(true);
    expect(punkty(t, 'Poz. 1. Płyta stropu')[0]).toContain('przekroczony');
  });

  it('opór gruntu trzeba dopisać tylko wtedy, gdy przyjął go program', () => {
    const maOpor = (t: Teczka) => punkty(t, 'Poz. 5. Stopa').some((p) => p.startsWith('Opór gruntu'));
    expect(maOpor(stropHali())).toBe(true);
    expect(maOpor(zElementem('stopa', (e) => (e.rodzaj === 'stopa' ? { ...e, stopa: { ...e.stopa, ustawienia: { grunt: { rodzaj: 'opor', q: 300, wartosc: 'obliczeniowy', tarcie: 20 } } } } : e)))).toBe(false);
  });

  it('ten sam krok stoi w pozycji raz, a wynik każdego rachunku zawsze', () => {
    const krok = (symbol: string, wynik: number) => ({ symbol, wynik, podstawienie: String(wynik), wzor: '', opis: '', jednostka: '', ...Z_MECHANIKI });
    const nowe = bezPowtorzen();
    expect(nowe([krok('f', 1), krok('M', 2)]).map((k) => k.symbol)).toEqual(['f', 'M']);
    expect(nowe([krok('f', 1), krok('d', 3), krok('M', 2)]).map((k) => k.symbol)).toEqual(['d', 'M']);
  });
});
