import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { KIERUNKI_KAMERY, PIERWSZA, rzut, type Kamera } from '../src/kamera/rzut.ts';
import { dodajPret, pustyUklad, type Punkt } from '@strzemie/edycja/uklad';
import { naSlupach, podeprzyjNaDole } from '../src/uklad/podparcie.ts';
import { kadruj, polaPodpor, rozmiesc } from '../src/uklad/rozmieszczenie.ts';
import { poleNachodzi, poleTekstu } from '../src/ui/etykiety.ts';
import { rodzajWezla, ustawPodpore } from '@strzemie/edycja/podpory';
import { traf, type Warunki } from '../src/uklad/przyciaganie.ts';
import { wynikRamy } from '../src/uklad/wynik.ts';
import { naEkranieWspolrzedne, slowami, zLiczb, zLiterami } from '../src/uklad/wspolrzedne.ts';
import { zakresRysowania } from '../src/uklad/Tlo.tsx';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';

type Wspolrzedne = readonly [prawo: number, gora: number, glab?: number];

const punkt = ([x, y, glab = 0]: Wspolrzedne): Punkt => ({ x, y, z: -glab + 0 });

const narysuj = (prety: readonly (readonly [Wspolrzedne, Wspolrzedne])[], kratownica = false): Uklad => prety.reduce((u, [a, b]) => dodajPret(u, punkt(a), punkt(b), kratownica).u, pustyUklad());

const podpory = (u: Uklad) => u.wezly.flatMap((w) => (w.podpora ? [[w.x, w.y, -w.z + 0, rodzajWezla(w.podpora)]] : [])).toSorted((a, b) => Number(a[0]) - Number(b[0]) || Number(a[2]) - Number(b[2]));

const warunki = (od: Punkt | null): Warunki => ({ dotyk: false, od, blokada: null, plaszczyzna: null, poziom: { x: 0, y: 0, z: 0 } });

const stoi = (u: Uklad | null) => u !== null && ['bezObciazen', 'gotowe'].includes(wynikRamy(u).stan);

const bezPodpor = (u: Uklad): Uklad => ustawPodpore(u, new Set(u.wezly.map((w) => w.id)), null);

const PORTAL = [[[0, 0], [0, 4]], [[0, 4], [6, 4]], [[6, 4], [6, 0]]] as const;

const RZUT = [[[0, 0, 0], [5, 0, 0]], [[5, 0, 0], [10, 0, 0]], [[10, 0, 0], [10, 0, 4]], [[10, 0, 4], [5, 0, 4]], [[5, 0, 4], [0, 0, 4]], [[0, 0, 4], [0, 0, 0]], [[5, 0, 0], [5, 0, 4]]] as const;

describe('podeprzyj na dole', () => {
  it('rama portalowa staje na dwóch przegubach pod słupami', () => {
    expect(podpory(podeprzyjNaDole(narysuj(PORTAL))!)).toEqual([[0, 0, 0, 'przegubowaNieprzesuwna'], [6, 0, 0, 'przegubowaNieprzesuwna']]);
  });
  it('kratownica dostaje jedną podporę nieprzesuwną i jedną przesuwną, na końcach pasa dolnego', () => {
    const krata = narysuj([[[0, 0], [12, 0]], [[0, 0], [2, 2]], [[2, 2], [4, 0]], [[4, 0], [6, 2]], [[6, 2], [8, 0]], [[8, 0], [10, 2]], [[10, 2], [12, 0]], [[2, 2], [10, 2]]], true);

    expect(podpory(podeprzyjNaDole(krata)!)).toEqual([[0, 0, 0, 'przegubowaNieprzesuwna'], [12, 0, 0, 'przegubowaPrzesuwna']]);
  });
  it('sam słup nie stałby na przegubie, więc dostaje utwierdzenie', () => {
    expect(podpory(podeprzyjNaDole(narysuj([[[2, 0], [2, 3]]]))!)).toEqual([[2, 0, 0, 'utwierdzenie']]);
  });
  it('belka leży na końcach, a słupy różnej wysokości mają podpory na swoich poziomach', () => {
    expect(podpory(podeprzyjNaDole(narysuj([[[0, 0], [3, 0]], [[3, 0], [7, 0]]]))!)).toEqual([[0, 0, 0, 'przegubowaNieprzesuwna'], [7, 0, 0, 'przegubowaPrzesuwna']]);
    expect(podpory(podeprzyjNaDole(narysuj([[[0, 0], [0, 4]], [[0, 4], [6, 4]], [[6, 4], [6, 1.5]]]))!).map((p) => p[1])).toEqual([0, 1.5]);
  });
  it('co zaproponuje, to zawsze stoi: gotowe konstrukcje bez swoich podpór i rama w przestrzeni', () => {
    for (const id of Object.keys(ZACZATKI) as IdZaczatku[]) {
      const po = podeprzyjNaDole(bezPodpor(zbudujZaczatek(id)));

      expect(po === null || stoi(po), id).toBe(true);
    }

    expect(stoi(podeprzyjNaDole(bezPodpor(zbudujZaczatek('rama3d'))))).toBe(true);
    expect(podeprzyjNaDole(pustyUklad())).toBeNull();
  });
});

describe('postaw na słupach', () => {
  it('rzut 2 × 1 pola staje się ramą z sześcioma słupami i podporami', () => {
    const { wysokosc, postaw } = naSlupach(narysuj(RZUT))!;
    const u = postaw()!;

    expect(wysokosc).toBe(3);
    expect([u.prety.length, u.wezly.length]).toEqual([13, 12]);
    expect(podpory(u).map(([x, y, glab]) => [x, y, glab])).toEqual([[0, 0, 0], [0, 0, 4], [5, 0, 0], [5, 0, 4], [10, 0, 0], [10, 0, 4]]);
    expect(stoi(u)).toBe(true);
  });
  it('rygiel narysowany w powietrzu dostaje słupy do ziemi', () => {
    const { wysokosc, postaw } = naSlupach(narysuj([[[0, 4], [6, 4]]]))!;

    expect(wysokosc).toBe(4);
    expect(podpory(postaw()!).map(([x, y]) => [x, y])).toEqual([[0, 0], [6, 0]]);
  });
  it('rama, która ma już słupy, i kratownica nie dostają tej propozycji', () => {
    expect(naSlupach(narysuj(PORTAL))).toBeNull();
    expect(naSlupach(narysuj([[[0, 0], [4, 0]]], true))).toBeNull();
  });
});

it.each([[1040, 780, false], [390, 300, true]] as const)('w oknie %i × %i liczba wymiaru nie chowa się pod znakiem podpory', (szer, wys, telefon) => {
  const naJednymPolu = naSlupach(narysuj([[[0, 0, 0], [5, 0, 0]], [[5, 0, 0], [5, 0, 4]], [[5, 0, 4], [0, 0, 4]], [[0, 0, 4], [0, 0, 0]]]))!.postaw()!;

  for (const u of [naJednymPolu, naSlupach(narysuj(RZUT))!.postaw()!, zbudujZaczatek('rama3d')]) {
    const k = kadruj(u, { szer, wys }, KIERUNKI_KAMERY.start, { telefon, nalozone: 0, zWymiarami: true });
    const r = rozmiesc(u, k, telefon);

    for (const p of r.podpisy.filter((q) => q.cel.co === 'wymiar' && !q.ukryty)) {
      expect(polaPodpor(u, r.wezly, telefon).some((znak) => poleNachodzi(znak, poleTekstu(p))), `${p.klucz}: ${p.tekst}`).toBe(false);
    }
  }
});

describe('współrzędne', () => {
  it('czyta je tak, jak stoją na znaczniku osi: X w prawo, Y w głąb, Z w górę', () => {
    expect(naEkranieWspolrzedne(punkt([5, 3, 4]))).toBe('X\u00a05  Y\u00a04  Z\u00a03');
    expect(zLiczb(punkt([1, 1, 1]), [5, 4, 3], 'y', 'miejsce')).toEqual(punkt([5, 3, 4]));
    expect(zLiczb(punkt([1, 1, 1]), [5, 4, 3], 'y', 'przesuniecie')).toEqual(punkt([6, 4, 5]));
  });
  it('dwie liczby leżą w płaszczyźnie, w której się rysuje', () => {
    expect(zLiczb(punkt([1, 1, 1]), [2, 3], 'z', 'przesuniecie')).toEqual(punkt([3, 4, 1]));
    expect(zLiczb(punkt([1, 1, 1]), [2, 3], 'y', 'przesuniecie')).toEqual(punkt([3, 1, 4]));
    expect(zLiczb(punkt([1, 1, 1]), [2, 3], 'x', 'przesuniecie')).toEqual(punkt([1, 4, 3]));
    expect(slowami([2, -3], 'z')).toBe('2 w prawo, 3 w dół');
    expect(slowami([2, 3], 'y')).toBe('2 w prawo, 3 w głąb');
    expect(zLiterami([2, 3], 'z')).toBe('X\u00a02, Z\u00a03');
  });
});

it('siatka zostawia miejsce na następny pręt i rośnie, gdy kursor z niej wychodzi', () => {
  const slup = [punkt([0, 0]), punkt([0, 3])];

  expect(zakresRysowania(slup, null)).toEqual({ x: [-2, 6], y: [-2, 5], z: [-4, 2] });
  expect(zakresRysowania(slup, punkt([10, 0, 8]))).toEqual({ x: [-2.5, 12.5], y: [-2, 5], z: [-10, 2] });
});

describe('pióro z ukosa', () => {
  const k: Kamera = { ...PIERWSZA, ...KIERUNKI_KAMERY.start, s: 60, srodek: { x: 0, y: 0, z: 0 }, cx: 600, cy: 500 };

  it('od punktu na podłodze idzie po podłodze także na ukos, a w górę prowadzi pionowa oś', () => {
    const od = punkt([1, 0, 1]);

    expect(traf(pustyUklad(), k, rzut(k)(punkt([4, 0, 3])), warunki(od))).toMatchObject(punkt([4, 0, 3]));
    expect(traf(pustyUklad(), k, rzut(k)(punkt([1, 3, 1])), warunki(od))).toMatchObject({ ...punkt([1, 3, 1]), os: 'y' });
  });
  it('z głowicy słupa na ukos idzie w ścianie, jak krokiew', () => {
    const u = narysuj([[[0, 0], [0, 3]]]);

    expect(traf(u, k, rzut(k)(punkt([3, 5])), warunki(punkt([0, 3])))).toMatchObject(punkt([3, 5]));
  });
});
