import { describe, expect, it } from 'vitest';
import { najwiekszeCienkoscienneMPa, przekrojKlockow, skrecanieKlockow, wzorCienkoscienny, type Klocek } from '../src/index.ts';

const klocek = (id: string, ksztalt: Klocek['ksztalt'], x = 0, y = 0, odjety = false): Klocek => ({ id, ksztalt, x, y, obrot: 0, odbity: false, odjety });

const prostokat = (id: string, b: number, h: number, x = 0, y = 0, odjety = false): Klocek => klocek(id, { rodzaj: 'prostokat', b, h }, x, y, odjety);

describe('wzory cienkościenne na skręcanie', () => {
  it('skrzynka: Bredt τ = M/(2Ωt), Ω po osiach ścianek, J = 4Ω²/Σ(s/t)', () => {
    const w = wzorCienkoscienny([prostokat('a', 120, 210), prostokat('b', 100, 198, 0, 0, true)])!;
    const [szer, wys] = [110, 204];

    expect(w.rodzaj === 'zamkniety' && w.poleMm2).toBe(szer * wys);
    expect(najwiekszeCienkoscienneMPa(w, 5)).toBeCloseTo(5e6 / (2 * szer * wys * 6), 10);
    expect(w.JMm4).toBeCloseTo((4 * (szer * wys) ** 2) / ((2 * szer) / 6 + (2 * wys) / 10), 6);
  });

  it('cieniejąca rura: Bredt schodzi się z dokładnym wzorem na pierścień', () => {
    const roznice = [10, 5, 1].map((g) => {
      const [D, d] = [100, 100 - 2 * g];
      const dokladnie = (5e6 * (D / 2)) / ((Math.PI * (D ** 4 - d ** 4)) / 32);

      return dokladnie / najwiekszeCienkoscienneMPa(wzorCienkoscienny([klocek('a', { rodzaj: 'kolo', d: D }), klocek('b', { rodzaj: 'kolo', d }, 0, 0, true)])!, 5) - 1;
    });

    expect(roznice[0]).toBeGreaterThan(roznice[1]!);
    expect(roznice[1]).toBeGreaterThan(roznice[2]!);
    expect(roznice[2]).toBeLessThan(0.011);
  });

  it('teownik: J to Σbt³/3, a dokładne J z połączeniem ścianek różni się o kilka procent', () => {
    const klocki = [prostokat('a', 100, 10, 0, 5), prostokat('b', 8, 120, 0, -60)];
    const w = wzorCienkoscienny(klocki)!;

    expect(w.JMm4).toBeCloseTo((100 * 10 ** 3 + 120 * 8 ** 3) / 3, 8);
    expect(Math.abs(skrecanieKlockow(przekrojKlockow(klocki)!)!.J / w.JMm4 - 1)).toBeLessThan(0.05);
  });

  it('krępych, pojedynczych i przesuniętych kształtów wzór nie obejmuje', () => {
    expect(wzorCienkoscienny([prostokat('a', 100, 60)])).toBeNull();
    expect(wzorCienkoscienny([prostokat('a', 60, 40), prostokat('b', 40, 60, 0, 50)])).toBeNull();
    expect(wzorCienkoscienny([prostokat('a', 120, 200), prostokat('b', 100, 180, 4, 0, true)])).toBeNull();
  });
});
