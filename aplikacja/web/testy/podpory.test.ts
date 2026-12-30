/** Podpory i przeguby na ekranie: znaki, zmiany belki, bryły i belka, która nie stoi. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  analizuj, nowyProjekt, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, zbudujModel, zProjekt, type IdRodzajuPodpory, type IdRodzajuPrzegubu, type Podpora, type Projekt,
} from '@strzemie/silnik';
import { dodajPrzegub, popraw, ustawPodpore, ustawPrzegub, usun, zmienDlugosc } from '../src/dane/edycja.ts';
import { nazwaPoprawki } from '../src/dane/Poprawki.tsx';
import { podzielZdania } from '../src/dane/skrot.tsx';
import { miejsceUwagi, zaznaczeniePola } from '../src/dane/uwagi.ts';
import { PRZYKLADY_ZE_STUDIOW } from '../src/przyklady/ze-studiow.ts';
import { geometriaBetonu } from '../src/scena/geometrie.ts';
import { rozstawWyposazenie } from '../src/scena/obciazenia.ts';
import { KOLUMNY, polaRuchu, probka, utworzPola, W_PRZESUWU } from '../src/scena/pola.ts';
import { pozaPrzerwami, przerwyBelki } from '../src/scena/podpory.ts';
import { odksztalc } from '../src/scena/wskazanie.ts';
import { znakPodpory, znakPrzegubu } from '../src/schemat/symbole.ts';
import { KOLYSANIE_MS, wychylenie } from '../src/stan/kolysanie.ts';

const RODZAJE = Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[];
const PRZEGUBY = Object.keys(RODZAJE_PRZEGUBOW) as IdRodzajuPrzegubu[];
const podpora = (id: string, x: number, rodzaj: IdRodzajuPodpory): Podpora => ({ ...nowyProjekt().belka.podpory[0]!, id, x, wiezy: RODZAJE_PODPOR[rodzaj].wiezy });
const przegub = (id: string, x: number, rodzaj: IdRodzajuPrzegubu = 'przegub') => ({ id, x, zwalnia: RODZAJE_PRZEGUBOW[rodzaj].zwalnia });
function belka(L: number, podpory: [number, IdRodzajuPodpory][], przeguby: [number, IdRodzajuPrzegubu][] = []): Projekt {
  const p = zmienDlugosc(nowyProjekt(), L);
  return { ...p, belka: { ...p.belka, podpory: podpory.map(([x, r], i) => podpora('ABCDEFGH'[i]!, x, r)), ...(przeguby.length > 0 && { przeguby: przeguby.map(([x, r], i) => przegub(String(i + 1), x, r)) }) } };
}
const CIAGLA = belka(12, [[0, 'przegubowaNieprzesuwna'], [6, 'przegubowaPrzesuwna'], [12, 'przegubowaPrzesuwna']]);
const mechanizm = (p: Projekt) => {
  const w = analizuj(p);
  if (w.ok || !w.mechanizm) throw new Error('Belka z testu ma nie stać.');
  return w.mechanizm;
};

describe('znaki z wykładów', () => {
  it.each([-1, 0, 1] as const)('każdy rodzaj podpory ma inny rysunek, strona %i', (strona) => {
    const rysunki = RODZAJE.map((k) => JSON.stringify(znakPodpory({ wiezy: RODZAJE_PODPOR[k].wiezy }, { x: 0, yGora: 0, yDol: 30, strona })));
    expect(new Set(rysunki).size).toBe(RODZAJE.length);
    for (const r of rysunki) expect(r).not.toMatch(/NaN|undefined/);
  });
  it('każdy rodzaj przegubu ma inny rysunek i szczelinę w belce', () => {
    const rysunki = PRZEGUBY.map((k) => znakPrzegubu(przegub('1', 0, k), { x: 0, yGora: 0, yDol: 30 }));
    expect(new Set(rysunki.map((r) => JSON.stringify(r))).size).toBe(PRZEGUBY.length);
    for (const r of rysunki) expect(r.przerwa).not.toBe('');
  });
});

describe('przegub w belce', () => {
  it('nowy staje tam, gdzie belka dalej stoi, a po usunięciu zostaje dokładnie ta sama belka', () => {
    const { projekt, id } = dodajPrzegub(CIAGLA);
    expect(analizuj(projekt).ok).toBe(true);
    expect(zProjekt.safeParse(projekt).success).toBe(true);
    expect(usun(projekt, { rodzaj: 'przegub', id })).toEqual(CIAGLA);
  });
  it('nowy staje blisko wewnętrznej podpory, więc nie robi z przęsła długiego wspornika', () => {
    // Belka na trzech podporach pod równym obciążeniem ma zero momentu w 0,75 przęsła od skrajnej podpory.
    expect(dodajPrzegub(CIAGLA).projekt.belka.przeguby![0]!.x).toBeCloseTo(4.8, 6);
    const M = (p: Projekt) => { const w = analizuj(p); if (!w.ok) throw new Error('Ma stać.'); return Math.max(...w.analiza.stany.teraz.sily.M.map(Math.abs)); };
    expect(M(dodajPrzegub(CIAGLA).projekt)).toBeLessThan(1.35 * M(CIAGLA));
    expect(dodajPrzegub(belka(6, [[0, 'utwierdzenie'], [6, 'przegubowaPrzesuwna']])).projekt.belka.przeguby![0]!.x).toBeCloseTo(1.2, 6);
  });
  it('w belce, która ma za mało podpór na przegub, i tak staje, a ekran dostaje ruch do pokazania', () => {
    const { projekt } = dodajPrzegub(nowyProjekt());
    expect(mechanizm(projekt).poprawki.length).toBeGreaterThan(0);
  });
  it('numery idą od lewej i nie mijają się przy przeciąganiu', () => {
    const { projekt, id } = dodajPrzegub(dodajPrzegub(CIAGLA, 7).projekt, 5);
    expect([id, projekt.belka.przeguby!.map((g) => [g.id, g.x])]).toEqual(['1', [['1', 5], ['2', 7]]]);
    expect(ustawPrzegub(projekt, '1', 11).belka.przeguby![0]!.x).toBe(6.9);
    expect(ustawPrzegub(projekt, '1', -3).belka.przeguby![0]!.x).toBe(0.1);
  });
  it('nad podporą, która trzyma obrót, nie staje, tylko ją przeskakuje, a nad przegubową może', () => {
    const zUtwierdzeniem = dodajPrzegub(belka(12, [[0, 'przegubowaNieprzesuwna'], [6, 'utwierdzeniePrzesuwneWzdluz'], [12, 'przegubowaPrzesuwna']]), 5).projekt;
    expect(ustawPrzegub(zUtwierdzeniem, '1', 6).belka.przeguby![0]!.x).toBe(5.95);
    expect(ustawPrzegub(zUtwierdzeniem, '1', 6.05).belka.przeguby![0]!.x).toBe(6.05);
    const zPrzegubowa = ustawPrzegub(dodajPrzegub(CIAGLA, 5).projekt, '1', 6);
    expect(zPrzegubowa.belka.przeguby![0]!.x).toBe(6);
    expect(analizuj(zPrzegubowa).ok).toBe(true);
  });
  it('podpora też omija przegub, pod którym nie może stanąć', () => {
    const p = belka(12, [[0, 'przegubowaNieprzesuwna'], [6, 'utwierdzeniePrzesuwneWzdluz'], [12, 'przegubowaPrzesuwna']], [[7, 'przegub']]);
    expect(ustawPodpore(p, 'B', 7).belka.podpory[1]!.x).toBe(6.95);
  });
  it('uwaga i błąd o przegubie prowadzą do jego wiersza', () => {
    const p = dodajPrzegub(CIAGLA).projekt;
    expect(miejsceUwagi('belka.przeguby.0')).toBe('belka.przeguby.0');
    expect(zaznaczeniePola(p, 'belka.przeguby.0')).toEqual({ rodzaj: 'przegub', id: '1' });
  });
});

describe('belka, która nie stoi', () => {
  const wiszaca = belka(8, [[0, 'przegubowaNieprzesuwna'], [5, 'przegubowaPrzesuwna']], [[6, 'przegub']]);
  it('każdy przycisk z poprawką naprawia belkę, a nowe podpory dostają litery od lewej', () => {
    const { poprawki } = mechanizm(wiszaca);
    expect(poprawki.map((z) => nazwaPoprawki(z, wiszaca.belka).nazwa.replaceAll('\u202f', ' '))).toEqual(['Podpora w 8,00 m', 'Usuń przegub w 6,00 m']);
    for (const z of poprawki) expect(analizuj(popraw(wiszaca, z)).ok).toBe(true);
    expect(popraw(wiszaca, poprawki[0]!).belka.podpory.map((s) => [s.id, s.x])).toEqual([['A', 0], ['B', 5], ['C', 8]]);
    expect(popraw(wiszaca, poprawki[1]!).belka).not.toHaveProperty('przeguby');
  });
  it('kołysze się spokojnie: od zera do pełnego wychylenia i z powrotem, bez skoków', () => {
    const w = Array.from({ length: 201 }, (_, i) => wychylenie((i / 100) * KOLYSANIE_MS));
    expect([Math.min(...w), Math.max(...w)]).toEqual([0, 1]);
    for (let i = 1; i < w.length; i++) expect(Math.abs(w[i]! - w[i - 1]!)).toBeLessThan(0.06);
    expect(w[0]).toBeCloseTo(w[100]!, 12);
  });
  it('na bryle rusza się tylko ta część, o której mówi zdanie, i tylko w tę stronę', () => {
    const model = zbudujModel(wiszaca);
    const obraz = { dane: polaRuchu(model, mechanizm(wiszaca), 0.3), skala: 1, skret: 1, rozpad: null };
    const spod = (x: number) => odksztalc({ model, obraz }, new Vector3(x, 0, 0)).y;
    expect([spod(0), spod(3), spod(5.5)]).toEqual([0, 0, 0].map((v) => expect.closeTo(v, 6)));
    expect(spod(8)).toBeCloseTo(-0.3, 3);
    expect(spod(7)).toBeCloseTo(-0.15, 3);
    const luzna = { ...belka(6, [[0, 'przegubowaPrzesuwna'], [6, 'przegubowaPrzesuwna']]), obciazenia: [{ id: 'H', nazwa: 'H', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 10, mimosrod: 0, pochylenie: 90 }] } as Projekt;
    const wzdluz = polaRuchu(zbudujModel(luzna), mechanizm(luzna), 0.3);
    expect(probka(wzdluz, 6, W_PRZESUWU, 2, 4)).toBeCloseTo(0.3, 6);
    expect(probka(wzdluz, 6, 0, 0, 4)).toBe(0);
  });
});

describe('bryła', () => {
  const zGeometria = (p: Projekt) => { const m = zbudujModel(p); return { m, w: rozstawWyposazenie(m) }; };
  /** Kształt bez obciążeń: ile czego i jakiej wielkości. */
  const odcisk = (p: Projekt) => {
    const { w } = zGeometria({ ...p, obciazenia: [] });
    return JSON.stringify((['walce', 'pudla', 'kliny', 'sprezyny', 'spirale'] as const).map((k) => w[k].map((e) => e.macierz.elements.map((v) => Math.round(v * 1000)))));
  };
  it.each([['na końcu', 0], ['w środku', 4]])('każda podpora %s wygląda inaczej', (_, x) => {
    const wszystkie = RODZAJE.map((k) => odcisk(belka(8, x === 0 ? [[0, k], [8, 'przegubowaPrzesuwna']] : [[0, 'przegubowaPrzesuwna'], [4, k]])));
    expect(new Set(wszystkie).size).toBe(RODZAJE.length);
  });
  it('sprężyna ściska się razem z belką, a jej podstawa i cokół stoją', () => {
    const { w } = zGeometria(belka(8, [[0, 'sprezysta'], [8, 'przegubowaPrzesuwna']]));
    const [s] = w.sprezyny;
    const [stoi, idzie] = s!.sciska!;
    const dol = new Vector3(0, 0, 0).applyMatrix4(s!.macierz).y;
    const gora = new Vector3(0, 1, 0).applyMatrix4(s!.macierz).y;
    expect([dol, gora]).toEqual([expect.closeTo(stoi, 9), expect.closeTo(idzie, 9)]);
    const podSprezyna = w.pudla.filter((q) => q.element === s!.element && new Vector3().setFromMatrixPosition(q.macierz).y < dol);
    expect(podSprezyna).toHaveLength(2);
    for (const q of podSprezyna) expect(q.sciska![0]).toBeGreaterThan(1000);
  });
  it('belka jest w przegubie przecięta, a szczelina szersza niż rozmycie tablicy pól', () => {
    const p = belka(12, [[0, 'utwierdzenie'], [6, 'przegubowaPrzesuwna'], [12, 'utwierdzenie']], [[3, 'przegub'], [9, 'lyzwa']]);
    const m = zbudujModel(p);
    const przerwy = przerwyBelki(m);
    for (const q of przerwy) expect(q.do - q.od).toBeGreaterThan((2 * 12) / (KOLUMNY - 1));
    const czesci = pozaPrzerwami(0, 12, przerwy);
    expect(czesci).toHaveLength(3);
    const x = Array.from(geometriaBetonu(m.geometria, 12, czesci).getAttribute('position').array).filter((_, i) => i % 3 === 0);
    for (const q of przerwy) expect(x.some((v) => v > q.od + 1e-6 && v < q.do - 1e-6)).toBe(false);
    expect(pozaPrzerwami(1, 5, [])).toEqual([[1, 5]]);
  });
  it('na belce ugięcie ma w przegubie załamanie, a w łyżwie uskok, i żadnej fałszywej rampy obok', () => {
    const p = belka(12, [[0, 'utwierdzenie'], [12, 'utwierdzenie']], [[4, 'lyzwa']]);
    const m = zbudujModel(p);
    const w = analizuj(p);
    if (!w.ok) throw new Error('Belka z testu ma stać.');
    const { ugiecie } = w.analiza.stany.teraz;
    const dane = utworzPola(m, w.analiza.stany.teraz, null);
    const [q] = przerwyBelki(m);
    const [lewa, prawa] = [q!.od, q!.do].map((x) => probka(dane, 12, 0, 0, x) * 1000) as [number, number];
    const i = m.x.indexOf(4);
    expect(Math.abs(prawa - lewa)).toBeGreaterThan(0.5 * Math.abs(ugiecie[i + 1]! - ugiecie[i]!));
    // Pochylenie obok łyżwy jest takie jak w belce, a nie jak w uskoku rozmytym na jedną kolumnę.
    const uskok = Math.abs(ugiecie[i + 1]! - ugiecie[i]!) / 1000 / (12 / (KOLUMNY - 1));
    expect(Math.max(...Array.from({ length: KOLUMNY }, (_, k) => Math.abs(dane[4 * k + 1]!)))).toBeLessThan(0.1 * uskok);
  });
  it('połączenie da się chwycić przed betonem, a każda jego część jedzie ze swoją stroną belki', () => {
    for (const k of PRZEGUBY) {
      const { w } = zGeometria(belka(12, [[0, 'utwierdzenie'], [6, 'przegubowaPrzesuwna'], [12, 'utwierdzenie']], [[4, k]]));
      const e = w.elementy.findIndex((q) => q.zaznaczenie.rodzaj === 'przegub');
      expect(w.elementy[e]).toMatchObject({ pelny: false, kx: 4 });
      const czesci = [...w.pudla, ...w.walce].filter((q) => q.element === e);
      expect(czesci.length).toBeGreaterThan(2);
      expect(czesci.every((q) => q.sztywno && q.kx !== 4)).toBe(true);
      expect(new Set(czesci.map((q) => Math.sign(q.kx - 4)))).toEqual(k === 'przegubPrzesuwny' ? new Set([-1]) : new Set([-1, 1]));
    }
  });
});

it('przykłady ze studiów stoją, spełniają normę i zapisują się bez zmian', () => {
  for (const { projekt } of PRZYKLADY_ZE_STUDIOW) {
    const w = analizuj(projekt);
    if (!w.ok) throw new Error(`${projekt.nazwa}: ${w.uwagi[0]!.tresc}`);
    expect(w.analiza.sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => `${projekt.nazwa}: ${s.id}`)).toEqual([]);
    expect(zProjekt.parse(JSON.parse(JSON.stringify(projekt)))).toEqual(projekt);
  }
});

it('połowa belki z łyżwą zgina się i ugina tak jak cała', () => {
  const polowa = PRZYKLADY_ZE_STUDIOW.find((p) => p.id === 'S3')!.projekt;
  const cala = { ...zmienDlugosc(polowa, 6), belka: { ...polowa.belka, dlugosc: 6, podpory: [podpora('A', 0, 'przegubowaPrzesuwna'), podpora('B', 6, 'przegubowaPrzesuwna')] } };
  const najwieksze = (p: Projekt) => {
    const w = analizuj(p);
    if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
    const { sily, ugiecie } = w.analiza.stany.teraz;
    return [Math.max(...sily.M), Math.max(...ugiecie)] as const;
  };
  const [a, b] = [najwieksze(polowa), najwieksze(cala)];
  expect(a[0] / b[0]).toBeCloseTo(1, 3);
  expect(a[1] / b[1]).toBeCloseTo(1, 2);
});

it('z długiej uwagi zostaje pierwsze zdanie, a liczby i punkty normy go nie urywają', () => {
  expect(podzielZdania('Przegub w x = 2,00 m puszcza. Sprawdź 10.9.5.')).toEqual(['Przegub w x = 2,00 m puszcza.', 'Sprawdź 10.9.5.']);
  expect(podzielZdania('Moment co najmniej 0.65 pełnego (5.3.2.2(3)) wystarczy.')).toEqual(['Moment co najmniej 0.65 pełnego (5.3.2.2(3)) wystarczy.', '']);
});
