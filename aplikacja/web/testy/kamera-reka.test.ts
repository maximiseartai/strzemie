import { expect, it } from 'vitest';
import { RuchKamery } from '../src/kamera/prawo.ts';
import { RekaKamery, type ObrazPodReka, type Trzyma, type Wskaznik } from '../src/kamera/reka.ts';
import { PUSTA_KARTKA } from '../src/kamera/rownolegla.ts';

const obraz: ObrazPodReka = { clientHeight: 800, setPointerCapture: () => undefined, getBoundingClientRect: () => ({ left: 0, top: 0 }) };

const nowa = (jednymPalcem: Trzyma = 'obrot') => {
  const ruch = new RuchKamery(PUSTA_KARTKA, { szer: 1000, wys: 800, lewo: 0, prawo: 0, dol: 0 });

  return { ruch, reka: new RekaKamery(ruch, () => obraz, () => undefined, () => jednymPalcem) };
};

const w = (pointerId: number, x: number, y: number, t = 0, type = 'pointermove', pointerType = 'touch'): Wskaznik => ({ pointerId, pointerType, clientX: x, clientY: y, timeStamp: t, type });

it('zgubione puszczenie myszy nie blokuje następnego gestu', () => {
  const { ruch, reka } = nowa();
  reka.poloz(w(1, 100, 100, 0, 'pointerdown', 'mouse'), 'obrot');
  expect(reka.przyjmie(w(1, 300, 300, 0, 'pointerdown', 'mouse'))).toBe(true);
  reka.odloz();
  expect(reka.przyjmie(w(7, 300, 300, 0, 'pointerdown', 'mouse'))).toBe(true);
  reka.poloz(w(7, 300, 300, 0, 'pointerdown', 'mouse'), 'obrot');
  reka.rusz(w(7, 320, 300));
  reka.rusz(w(7, 360, 300));
  expect(ruch.katy.obrot).toBeLessThan(0);
});

it('trzeci palec i drugi przycisk myszy nie zaczynają nowego gestu', () => {
  const { reka } = nowa();
  reka.poloz(w(1, 100, 100), 'rzecz');
  expect(reka.przyjmie(w(2, 200, 100, 0, 'pointerdown', 'mouse'))).toBe(false);
  reka.poloz(w(2, 200, 100), 'rzecz');
  expect(reka.oburacz).toBe(true);
  expect(reka.przyjmie(w(3, 300, 100))).toBe(false);
});

it('rzecz w ręku nie rusza obrazu, drugi palec oddaje go kamerze, a zostawiony przejmuje bez skoku', () => {
  const { ruch, reka } = nowa();
  const { skala } = ruch.kadr();
  reka.poloz(w(1, 400, 400), 'rzecz');
  expect(reka.rusz(w(1, 460, 400))).toBe(false);
  expect(ruch.kadr().skala).toBe(skala);
  reka.poloz(w(2, 560, 400), 'rzecz');
  expect(reka.rusz(w(2, 760, 400))).toBe(true);
  expect(ruch.kadr().skala).toBeGreaterThan(2 * skala);
  reka.pusc(w(2, 760, 400, 200, 'pointerup'));
  const przed = ruch.kadr();
  expect(reka.rusz(w(1, 460, 400))).toBe(true);
  expect(ruch.kadr()).toEqual(przed);
  reka.rusz(w(1, 480, 400));
  expect(ruch.katy.obrot).toBeLessThan(0);
});

it('z piórem w ręku pozostawiony palec przesuwa obraz, a nie obraca', () => {
  const { ruch, reka } = nowa('przesuniecie');
  ruch.rysuj(1);
  reka.poloz(w(1, 400, 400), 'rzecz');
  reka.poloz(w(2, 500, 400), 'rzecz');
  reka.pusc(w(2, 500, 400, 100, 'pointerup'));
  const { px } = ruch.kadr();
  reka.rusz(w(1, 450, 400));
  expect(ruch.katy).toEqual({ obrot: 0, wzniesienie: 0 });
  expect(ruch.kadr().px.x).toBeCloseTo(px.x + 50, 3);
});
