import { describe, expect, it } from 'vitest';
import { obrysObszaru, przekrojKlockow, stanBezRozciagania, stanOdSily, type Klocek, type PrzekrojKlockow } from '../src/index.ts';

const klocek = (id: string, ksztalt: Klocek['ksztalt'], x = 0, y = 0, odjety = false): Klocek => ({ id, ksztalt, x, y, obrot: 0, odbity: false, odjety });

const PROSTOKAT = przekrojKlockow([klocek('a', { rodzaj: 'prostokat', b: 200, h: 300 })])!;

const KOLO = przekrojKlockow([klocek('a', { rodzaj: 'kolo', d: 400 })])!;

const RAMKA = przekrojKlockow([klocek('a', { rodzaj: 'prostokat', b: 300, h: 400 }), klocek('b', { rodzaj: 'prostokat', b: 200, h: 300 }, 0, 0, true)])!;

const wPunkcie = (p: PrzekrojKlockow, P: number, wPrawo: number, wGore: number) => stanBezRozciagania(p.sprezysty, obrysObszaru(p.obszar), P, { y: p.sprezysty.yc + wGore, z: p.sprezysty.zc - wPrawo });

describe('przekrój, który przenosi tylko ściskanie', () => {
  it('prostokąt poza rdzeniem: trójkąt 2P/(3cb) z zerem w odległości 3c od krawędzi', () => {
    const [P, e] = [90_000, 110];
    const c = 150 - e;
    const { stan, udzial } = wPunkcie(PROSTOKAT, P, 0, e)!;

    expect(stan.min).toBeCloseTo((-2 * P) / (3 * c * 200), 8);
    expect(udzial).toBeCloseTo((3 * c) / 300, 10);
    expect(stan.max).toBe(0);
    expect(stan.os!.punkt.y).toBeCloseTo(150 - 3 * c, 7);
    expect(stan.os!.kat).toBeCloseTo(0, 9);
  });

  it('prostokąt zgięty w bok i na ukos: oś leży tam, gdzie nacisk spada do zera', () => {
    const wBok = wPunkcie(PROSTOKAT, 50_000, 70, 0)!;

    expect(Math.abs(wBok.stan.os!.kat)).toBeCloseTo(90, 9);
    expect(wBok.stan.os!.punkt.z).toBeCloseTo(-(100 - 90), 7);

    const naUkos = wPunkcie(PROSTOKAT, 50_000, 60, 110)!;
    const { punkt, kat } = naUkos.stan.os!;
    const wzdluz = { y: Math.sin((kat * Math.PI) / 180), z: Math.cos((kat * Math.PI) / 180) };
    const obok = (t: number, w: number) => naUkos.stan.sigma({ y: punkt.y + t * wzdluz.y + w * wzdluz.z, z: punkt.z + t * wzdluz.z - w * wzdluz.y });

    for (const t of [-80, 0, 80]) {
      expect(obok(t, 0)).toBeCloseTo(0, 9);
      expect(Math.min(obok(t, 1), obok(t, -1))).toBeLessThan(-1e-4);
      expect(Math.max(obok(t, 1), obok(t, -1))).toBe(0);
    }
  });

  it('koło: na brzegu rdzenia, czyli dla e = r/4, jest 2·P/A, a dla e = r/2 tablica Engessera daje 3,55·P/A', () => {
    const srednie = 1000 / (Math.PI * 200 ** 2);

    expect(-wPunkcie(KOLO, 1000, 0, 50)!.stan.min / srednie).toBeCloseTo(2, 2);
    expect(-wPunkcie(KOLO, 1000, 0, 100)!.stan.min / srednie).toBeCloseTo(3.55, 1);
  });

  it('w rdzeniu daje to samo co przekrój sprężysty, a poza otoczką nie ma równowagi', () => {
    for (const p of [PROSTOKAT, RAMKA, KOLO]) {
      const punkt = { y: p.sprezysty.yc + 10, z: p.sprezysty.zc - 8 };

      expect(wPunkcie(p, 1000, 8, 10)!.stan.min).toBeCloseTo(stanOdSily(p.sprezysty, -1000, punkt).min, 12);
      expect(wPunkcie(p, 1000, 0, 260)).toBeNull();
    }
  });

  it('ramka: suma naprężeń po polu oddaje siłę i jej miejsce', () => {
    const { stan } = wPunkcie(RAMKA, 80_000, 60, 170)!;
    let [N, wPrawo, wGore] = [0, 0, 0];

    for (let x = -149; x < 150; x += 2) {
      for (let y = -199; y < 200; y += 2) {
        const material = Math.abs(x) > 100 || Math.abs(y) > 150;
        const n = material ? -4 * stan.sigma({ y, z: -x }) : 0;
        N += n;
        wPrawo += n * x;
        wGore += n * y;
      }
    }

    expect(N / 80_000).toBeCloseTo(1, 3);
    expect(wPrawo / N).toBeCloseTo(60, 0);
    expect(wGore / N).toBeCloseTo(170, 0);
  });
});
