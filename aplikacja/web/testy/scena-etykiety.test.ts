import { describe, expect, it } from 'vitest';
import { rozstawPodpisy, WYSOKOSC, type Podpis } from '../src/scena/etykiety.ts';

/** Pasmo obciążenia na ekranie, od lewego do prawego końca. */
const pasmo = (element: number, y: number, inne: Partial<Podpis> = {}): Podpis => ({
  element, szerokosc: 66, aktywny: false, ukryty: false,
  miejsca: [{ x: 300, y, strona: 'obok' }, { x: 20, y, strona: 'obok' }, { x: 160, y: y - 10, strona: 'nad' }], ...inne,
});

describe('podpisy obciążeń na bryle', () => {
  it('stają za prawym końcem belki, poza rysunkiem obciążenia', () => {
    const [a] = rozstawPodpisy([pasmo(0, 100)], 390, 400);
    expect(a!.lewa).toBeGreaterThan(300);
  });

  it('dwa bliskie pasma na wąskim rysunku mają oba podpisy, w kolejności pasm i bez nakładania', () => {
    const [dolne, gorne] = rozstawPodpisy([pasmo(0, 118), pasmo(1, 100)], 390, 400);
    expect(dolne!.gora - gorne!.gora).toBeGreaterThanOrEqual(WYSOKOSC);
  });

  it('gdy za końcem nie ma miejsca, podpis przechodzi nad pasmo', () => {
    const [a] = rozstawPodpisy([pasmo(0, 100, { miejsca: [{ x: 380, y: 100, strona: 'obok' }, { x: -40, y: 100, strona: 'obok' }, { x: 160, y: 90, strona: 'nad' }] })], 390, 400);
    expect(a!.lewa + a!.szerokosc / 2).toBe(160);
    expect(a!.gora + WYSOKOSC).toBeLessThanOrEqual(90);
  });

  it('po obrocie kamery na drugą stronę podpis staje po lewej', () => {
    const [a] = rozstawPodpisy([pasmo(0, 100, { miejsca: [{ x: 90, y: 100, strona: 'obok' }, { x: 370, y: 100, strona: 'obok' }] })], 390, 400);
    expect(a!.lewa + a!.szerokosc).toBeLessThan(90);
  });

  it('wskazany podpis widać zawsze, a ukryty tylko wtedy, gdy jest wskazany', () => {
    const poza = [{ x: 900, y: 100, strona: 'na' as const }];
    const [aktywny, ukryty] = rozstawPodpisy([pasmo(0, 100, { miejsca: poza, aktywny: true, ukryty: true }), pasmo(1, 200, { ukryty: true })], 390, 400);
    expect(aktywny!.lewa + aktywny!.szerokosc).toBeLessThanOrEqual(390);
    expect(ukryty).toBeNull();
  });

  it('pod paskiem żaden podpis nie staje, a wskazany przysuwa się do jego brzegu', () => {
    const przyLewym = [{ x: 90, y: 100, strona: 'na' as const }];
    const [aktywny, zwykly] = rozstawPodpisy([pasmo(0, 100, { miejsca: przyLewym, aktywny: true }), pasmo(1, 200, { miejsca: [{ x: 90, y: 200, strona: 'na' }] })], 390, 400, { lewo: 80 });
    expect(aktywny!.lewa).toBe(84);
    expect(zwykly).toBeNull();
  });
});
