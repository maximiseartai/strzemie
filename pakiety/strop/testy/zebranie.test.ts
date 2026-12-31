import { describe, expect, it } from 'vitest';
import { obciazeniaStropu, type Obciazenie, type Plyta, type Strop } from '@strzemie/silnik';
import { policzSily, pozycjeStropu, silySztuki, skrajneStyku, stropHali, zbierzObciazenia, type TabelaObciazen, type Teczka } from '../src/index.ts';
import { rowne, wroclaw, zmienElement } from './pomoc.ts';

const tabele = (t: Teczka, id: string, nr = 0): TabelaObciazen[] => zbierzObciazenia(t, policzSily(t), id, nr)!.tabele;
const zPlyta = (t: Teczka, zmien: (p: Plyta) => Plyta): Teczka => zmienElement(t, 'plyta', (e) => (e.rodzaj === 'plyta' ? { ...e, plyta: zmien(e.plyta) } : e));
const zObciazeniem = (o: Obciazenie): Teczka => zPlyta(wroclaw(), (p) => ({ ...p, obciazenia: [...p.obciazenia, o] as Plyta['obciazenia'] }));

describe('tabela obciążeń pozycji', () => {
  it('żebro z Wrocławia zaczyna od sumy płyty i mówi, z jakiej szerokości ją zbiera', () => {
    const [t] = tabele(wroclaw(), 'zebro');
    const [stale, zmienne, wlasny] = t!.wiersze;
    expect(stale!.zPozycji).toEqual({ element: 'plyta', nry: [0], podpora: 'B' });
    expect(stale!.czynniki.map((c) => c.wartosc)).toEqual([3.34, expect.closeTo(2.474, 3)]);
    expect(stale!.charakterystyczne).toBeCloseTo(8.26, 2);
    expect(stale!.zbieranie!.zPolowPrzesel).toBeCloseTo((2.225 + 2.1) / 2, 9);
    expect(zmienne!.charakterystyczne).toBeCloseTo(15.89, 2);
    expect(wlasny!.czynniki.map((c) => c.wartosc)).toEqual([0.25, 0.4, 25]);
    expect(t!.razem.stale).toBeCloseTo(8.263 + 2.5, 2);
  });

  it('każda następna pozycja bierze sumę poprzedniej, aż do gruntu', () => {
    const t = stropHali();
    const sily = policzSily(t);
    expect(pozycjeStropu(t, sily).map((p) => [p.nr, p.element.id])).toEqual([[1, 'plyta'], [2, 'zebro'], [3, 'podciag'], [4, 'slup'], [5, 'stopa']]);
    const [plyta] = tabele(t, 'plyta');
    const [zebro] = tabele(t, 'zebro');
    expect(zebro!.wiersze[0]!.czynniki[0]!.wartosc).toBeCloseTo(plyta!.razem.stale, 9);
    expect(zebro!.wiersze[1]!.czynniki[0]!.wartosc).toBeCloseTo(plyta!.razem.zmienne, 9);
    const sila = tabele(t, 'podciag').find((q) => q.miejsce.rodzaj === 'punkty')!;
    expect(sila.wiersze[0]!.czynniki[0]!.wartosc).toBeCloseTo(zebro!.razem.stale, 9);
    expect(tabele(t, 'stopa')[0]!.wiersze[0]!.charakterystyczne).toBeCloseTo(tabele(t, 'slup')[0]!.razem.stale, 9);
    const naGruncie = skrajneStyku(silySztuki(sily, 'stopa')!.przekroje!.dol.zajecia);
    expect(tabele(t, 'stopa')[0]!.razem.stale).toBeCloseTo(naGruncie.stale, 9);
  });

  it('równe siły z żeber stoją w jednej tabeli, a różne osobno', () => {
    const punkty = tabele(stropHali(), 'podciag').flatMap((q) => (q.miejsce.rodzaj === 'punkty' ? [[q.miejsce.x, q.wiersze[0]!.zPozycji!.nry]] : []));
    expect(punkty).toEqual([[[2.25, 11.25], [0, 4]], [[4.5, 9], [1, 3]], [[6.75], [2]]]);
  });

  it('przy pasmie szerokość zbierania to połowy przęseł albo ta, którą ktoś podał', () => {
    const pasmo = (szerokosc?: number): Teczka => ({ ...wroclaw(), polaczenia: wroclaw().polaczenia.map((p) => (p.id === 'p-z' ? { ...p, droga: 'pasmo', ...(szerokosc && { szerokosc }) } : p)) });
    for (const [t, m] of [[pasmo(), 2.1625], [pasmo(2.25), 2.25]] as const) {
      const [stale] = tabele(t, 'zebro')[0]!.wiersze;
      expect(stale!.zbieranie).toEqual({ zReakcji: expect.closeTo(m, 9), zPolowPrzesel: expect.closeTo(m, 9) });
    }
  });

  it('warstwy podłogi stoją osobno, każda ze swoją grubością i ciężarem', () => {
    const strop: Strop = { id: 's', nazwa: 'Podłoga', warstwy: [{ nazwa: 'Jastrych', grubosc: 50, ciezar: 21 }, { nazwa: 'Sufit', g: 0.3 }], uzytkowanie: 'B', q: 3, scianki: 0.8, rozklad: { rodzaj: 'pasmo', szerokosc: 1 } };
    const t = zPlyta(wroclaw(), (p) => ({ ...p, ciezarWlasny: true, obciazenia: obciazeniaStropu(strop, p.belka) as Plyta['obciazenia'] }));
    const [q] = tabele(t, 'plyta');
    expect(q!.wiersze.map((w) => [w.nazwa, w.charakterystyczne])).toEqual([['Ciężar płyty', 2.5], ['Jastrych', expect.closeTo(1.05, 9)], ['Sufit', 0.3], ['Podłoga, użytkowe', expect.closeTo(3.8, 9)]]);
    expect(q!.razem.charakterystyczne).toBeCloseTo(7.65, 9);
  });

  it('obciążenie na kawałku płyty i siła mają własne tabele, a żebro nie udaje wtedy, że zna szerokość zbierania', () => {
    const kawalek = zObciazeniem({ ...rowne('Regał', 'E', 4, 3), x1: 1 });
    expect(tabele(kawalek, 'plyta').map((q) => q.miejsce)).toEqual([{ rodzaj: 'calosc' }, { rodzaj: 'odcinek', od: 1, do: 3 }]);
    const [zPlyty] = tabele(kawalek, 'zebro')[0]!.wiersze;
    expect(zPlyty!.czynniki).toEqual([]);
    expect(zPlyty!.zbieranie).toBeNull();
    const sciana = zObciazeniem({ id: 'P', nazwa: 'Ściana', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 6, mimosrod: 0 });
    expect(tabele(sciana, 'plyta')[1]).toMatchObject({ miejsce: { rodzaj: 'punkty', x: [3] }, jednostka: 'kN/m', razem: { stale: 6 } });
  });

  it('to, czego nie da się zsumować, jest nazwane, a nie pominięte po cichu', () => {
    const t = zObciazeniem({ id: 't', nazwa: 'Słońce', dzialanie: 'temperatura', rodzaj: 'temperatura', roznica: 10 } as Obciazenie);
    expect(zbierzObciazenia(t, policzSily(t), 'plyta')!.pozaTabela).toEqual(['Słońce']);
  });

  it.each([[2, 1, 1], [1, 4, 1], [0.4, 0.9, 3], [6, 5, 5]])('stropodach z H = %d, śniegiem %d i wiatrem %d: gorsza z pary to suma z mnożników w wierszach', (dachu, snieg, wiatr) => {
    const [t] = tabele(zPlyta(stropHali(), (p) => ({ ...p, obciazenia: [...p.obciazenia, ...([['H', dachu], ['snieg', snieg], ['wiatr', wiatr]] as const).map(([d, q]) => rowne(d, d, q, p.belka.dlugosc))] as Plyta['obciazenia'] })), 'plyta');
    const dziala = new Set(t!.wiersze.flatMap((w) => (w.gamma > 0 ? [w.dzialanie] : [])));

    expect(t!.razem.obliczeniowe).toBeCloseTo(Math.max(...Object.values(t!.kombinacje!)), 9);
    expect(dziala.has('H') && (dziala.has('snieg') || dziala.has('wiatr'))).toBe(false);
  });

  it('przy (6.10) jest jedna kombinacja, a przy parze tabela pokazuje gorszą', () => {
    const [para] = tabele(stropHali(), 'plyta');
    expect(para!.razem.obliczeniowe).toBeCloseTo(Math.max(...Object.values(para!.kombinacje!)), 9);
    const jedna = tabele(zPlyta(stropHali(), (p) => ({ ...p, parametry: { ...p.parametry, kombinacja: '6.10' } })), 'plyta')[0]!;
    expect(jedna.kombinacje).toBeNull();
    expect(jedna.razem.obliczeniowe).toBeCloseTo(1.35 * 3.34 + 1.5 * 6, 9);
  });
});
