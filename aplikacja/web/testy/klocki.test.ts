import { KSZTALTY, PRZEKROJE_DOMYSLNE, geometriaPrzekroju, przekrojKlockow, ramkaKlocka, zKlocek, type Klocek, type KsztaltKlocka } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { cyfry } from '../src/klocki/liczby.ts';
import { doloz, GOTOWE, kotwica, lustrzany, nazwaKlocka, powieksz, przyklej, przyklejonyWymiar, zmienKsztalt, zWymiarem } from '../src/klocki/uklad.ts';
import { odRogu, zBelki } from '@strzemie/edycja/klocki-przekroju';

const prostokat = (b: number, h: number): KsztaltKlocka => ({ rodzaj: 'prostokat', b, h });
const ramki = (k: readonly Klocek[]) => k.map((q) => { const r = ramkaKlocka(q); return [r.x0, r.y0, r.x1, r.y1].map((v) => Math.round(v * 1e6) / 1e6 || 0); });
/** Teownik tak, jak układa się go na ekranie: środnik, a na nim półka. */
const teownik = (): Klocek[] => {
  const srodnik = doloz([], prostokat(20, 60), false, null);
  return [srodnik, doloz([srodnik], prostokat(60, 20), false, srodnik.id)];
};

describe('nowy klocek', () => {
  it('staje na górze i na środku, a wycięcie na dole', () => {
    const t = teownik();
    expect(ramki(t)).toEqual([[0, 0, 20, 60], [-20, 60, 40, 80]]);
    // Także wtedy, gdy zaznaczona jest dopiero co dołożona półka.
    expect(ramki([doloz(t, { rodzaj: 'polkole', r: 5 }, true, t[1]!.id)])).toEqual([[5, 0, 15, 5]]);
  });
  it('lustrzana kopia staje po drugiej stronie osi pozostałych', () => {
    const [plyta, c] = GOTOWE.find((g) => g.id === 'ceowniki')!.klocki() as [Klocek, Klocek];
    expect(ramki([lustrzany([plyta, c], c)])).toEqual([[125, 0, 200, 200]]);
  });
  it('odbicie zachowuje symetrię także po obrocie', () => {
    const [plyta] = GOTOWE.find((g) => g.id === 'ceowniki')!.klocki() as [Klocek];
    const l: Klocek = { id: 'l', ksztalt: { rodzaj: 'profil', nazwa: 'L 90x60x8', polowa: false }, x: 30, y: 150, obrot: -90, odbity: false, odjety: false };
    expect(przekrojKlockow([plyta, l, lustrzany([plyta, l], l)])!.Ixy).toBe(0);
  });
});

describe('zmiana wymiaru', () => {
  it('wyższy środnik trzyma się półki i zostaje na osi', () => {
    const t = teownik();
    expect(ramki(zmienKsztalt(t, t[0]!.id, prostokat(30, 100)))).toEqual([[-5, -40, 25, 60], [-20, 60, 40, 80]]);
  });
  it('grubsza półka rośnie w górę, bo dołem przylega', () => {
    const t = teownik();
    expect(kotwica(t, t[1]!.id)).toEqual({ x: 'srodek', y: 'dol' });
    expect(ramki(zmienKsztalt(t, t[1]!.id, prostokat(60, 50)))[1]).toEqual([-20, 60, 40, 110]);
  });
  it('profil między blachami rozsuwa je, a sąsiad pod tą samą blachą się nie odkleja', () => {
    const [plyta, i] = GOTOWE.find((g) => g.id === 'dwuteowniki')!.klocki() as [Klocek, Klocek];
    const pod = { ...doloz([], prostokat(90, 10), false, null), id: 'pod', x: 45, y: -5 };
    const nowe = zmienKsztalt([plyta, i, pod], i.id, { rodzaj: 'profil', nazwa: 'I 240', polowa: false });
    expect(ramki(nowe).map(([, dol, , gora]) => [dol, gora])).toEqual([[240, 260], [0, 240], [-10, 0]]);
    const [, , drugi] = GOTOWE.find((g) => g.id === 'dwuteowniki')!.klocki() as [Klocek, Klocek, Klocek];
    const obok = zmienKsztalt([plyta, i, { ...drugi, id: 'drugi' }], i.id, { rodzaj: 'profil', nazwa: 'I 240', polowa: false });
    expect(ramki(obok).map(([, dol, , gora]) => [dol, gora])).toEqual([[200, 220], [-40, 200], [0, 200]]);
  });
  it('wycięcie od spodu zostaje przy spodzie, a wycięcie od góry jedzie z górną krawędzią', () => {
    const p = doloz([], prostokat(100, 100), false, null);
    const dol = doloz([p], { rodzaj: 'polkole', r: 20 }, true, p.id);
    const gora = { ...dol, id: 'g', obrot: 180, y: 90 };
    expect(ramki(zmienKsztalt([p, dol, gora], p.id, prostokat(100, 140))).map(([, a, , b]) => [a, b])).toEqual([[0, 140], [0, 20], [120, 140]]);
  });
  it('trójkąt równoramienny zostaje równoramienny', () => {
    expect(zWymiarem({ rodzaj: 'trojkat', b: 40, h: 20, wierzcholek: 20 }, 'b', 60)).toMatchObject({ wierzcholek: 30 });
  });
});

describe('przyklejanie', () => {
  const [plyta] = GOTOWE.find((g) => g.id === 'ceowniki')!.klocki() as [Klocek];
  const luzny: Klocek = { ...doloz([], prostokat(50, 80), false, null), id: 'x' };
  it('z bliska krawędź trafia dokładnie w krawędź, a z daleka staje na milimetrze', () => {
    // Prostokąt 50 × 80 zaczyna w (0, 0), a spód blachy leży na 200.
    const blisko = przyklej(luzny, [plyta], { x: 3.3, y: 117.4 }, 5);
    expect(ramki([blisko.klocek])).toEqual([[0, 120, 50, 200]]);
    expect(blisko.prowadnice.map((p) => `${p.os}${p.w}`).sort()).toEqual(['x0', 'y200']);
    const daleko = przyklej(luzny, [plyta], { x: 30.3, y: 60.4 }, 5);
    expect(ramki([daleko.klocek])).toEqual([[30, 60, 80, 140]]);
    expect(daleko.prowadnice).toEqual([]);
  });
  it('kątownik przykleja się grzbietem do środnika dwuteownika i środkiem ciężkości do jego osi', () => {
    const i: Klocek = { id: 'i', ksztalt: { rodzaj: 'profil', nazwa: 'IPE 200', polowa: false }, x: 0, y: 0, obrot: 0, odbity: false, odjety: false };
    const l: Klocek = { id: 'l', ksztalt: { rodzaj: 'profil', nazwa: 'L 90x60x8', polowa: false }, x: 200, y: 0, obrot: 0, odbity: false, odjety: false };
    const { klocek } = przyklej(l, [i], { x: -200 + 30 + 2.8 + 0.6, y: 14 }, 2);
    expect(ramkaKlocka(klocek).x0).toBeCloseTo(2.8, 6);
    expect(przekrojKlockow([klocek])!.y).toBeCloseTo(0, 6);
  });
  it('z klawiszem Alt nie przykleja', () => {
    expect(ramki([przyklej(luzny, [plyta], { x: 0.34, y: 119.6 }, 0).klocek])).toEqual([[0.3, 119.6, 50.3, 199.6]]);
  });
  it('wymiar zatrzymuje się na cudzej krawędzi', () => {
    // Prawa krawędź na 197, a blacha kończy się na 200. Klocek rośnie w obie strony, więc szerokość zmienia się dwa razy szybciej.
    expect(przyklejonyWymiar({ wartosc: 94, krawedz: 197, znak: 0.5, os: 'x' }, [plyta], 5)).toBe(100);
    expect(przyklejonyWymiar({ wartosc: 94.3, krawedz: 170, znak: 1, os: 'x' }, [plyta], 5)).toBe(94);
  });
});

describe('gotowe układy i kształt belki', () => {
  it.each(GOTOWE.map((g) => [g.nazwa, g.klocki] as const))('%s: klocki się stykają, nie zachodzą i zaczynają w rogu', (_, klocki) => {
    const k = klocki();
    for (const q of k) expect(zKlocek.safeParse(q).success).toBe(true);
    expect(przekrojKlockow(k)!.obszar).toMatchObject({ czesci: 1, zachodza: [], wPustym: [] });
    expect(ramki(odRogu(k))).toEqual(ramki(k));
  });
  it.each(KSZTALTY)('%s z belki ma to samo pole i te same momenty', (id) => {
    const g = geometriaPrzekroju(PRZEKROJE_DOMYSLNE[id]);
    const p = przekrojKlockow(zBelki(PRZEKROJE_DOMYSLNE[id]))!;
    expect(p.A / g.A).toBeCloseTo(1, 9);
    expect(p.Ix / g.I).toBeCloseTo(1, 9);
    expect(p.Iy / g.Ibok).toBeCloseTo(1, 9);
  });
  it('powiększenie nie rusza profili z tablic', () => {
    expect(powieksz(GOTOWE.find((g) => g.id === 'ceowniki')!.klocki(), 2)).toBeNull();
    expect(przekrojKlockow(powieksz(teownik(), 2)!)!.A).toBeCloseTo(4 * 2400, 9);
  });
  it('nazwy z ekranu', () => {
    expect(nazwaKlocka({ rodzaj: 'profil', nazwa: 'L 90x60x8', polowa: false })).toBe('L 90 × 60 × 8');
    expect(nazwaKlocka(prostokat(12.5, 60))).toBe('Prostokąt 12,5 × 60');
  });
});

describe('cztery cyfry znaczące', () => {
  it.each([[9.99999999, '10,00'], [0.12345, '0,123'], [1591.4, '1\u202f591'], [-2.6964, '−2,696'], [1e-5, '0'], [Infinity, '∞']])('%s to %s', (v, tekst) => {
    expect(cyfry(v)).toBe(tekst);
  });
});
