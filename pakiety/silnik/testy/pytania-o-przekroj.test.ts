import { describe, expect, it } from 'vitest';
import { losowe } from './pomoc.ts';
import { najblizszaZmianaZnaku } from '../src/przekroj/zmiana-znaku.ts';
import { katRownychNaprezen, krokiRownychMomentow, momentPoZmianieOsi, przekrojKlockow, rowneMomenty, sigmaKlockow, skrecanieOdSily, zlozKlocki, type Klocek } from '../src/index.ts';

const prostokat = (id: string, b: number, h: number, x = 0, y = 0): Klocek => ({ id, ksztalt: { rodzaj: 'prostokat', b, h }, x, y, obrot: 0, odbity: false, odjety: false });

const rozsuniete = (d: number) => zlozKlocki([prostokat('a', 40, 120, -d), prostokat('b', 40, 120, d)]);

describe('kiedy oba momenty bezwładności są równe', () => {
  it('dwa prostokąty 4 na 12 cm: d² = (h² − b²)/12, więc odstęp między nimi to 2,532 cm', () => {
    const wynik = rowneMomenty(rozsuniete, 60)!;
    const d = Math.sqrt((12 ** 2 - 4 ** 2) / 12);

    expect(wynik.wartosc / 10).toBeCloseTo(d, 8);
    expect(2 * d - 4).toBeCloseTo(2.532, 3);
    expect(wynik.osieGlowne).toBe(true);
    expect(krokiRownychMomentow(wynik, true).map((k) => k.wynik)).toEqual([expect.closeTo(1152, 6), expect.closeTo(1152, 6), expect.closeTo(d, 8)]);
  });

  it('losowe teowniki: znaleziona szerokość półki naprawdę zrównuje oba momenty', () => {
    const r = losowe(5);
    let znalezione = 0;

    for (let i = 0; i < 60; i++) {
      const [bw, h, g] = [r.miedzy(10, 60), r.miedzy(80, 300), r.miedzy(10, 40)];
      const przy = (b: number) => zlozKlocki([prostokat('a', bw, h), prostokat('b', b, g, 0, (h + g) / 2)]);
      const wynik = rowneMomenty(przy, 100);

      if (!wynik) continue;

      znalezione++;
      expect(wynik.przekroj.Iy / wynik.przekroj.Ix).toBeCloseTo(1, 9);
    }

    expect(znalezione).toBeGreaterThan(50);
  });

  it('prostokąt o szerokości 70 mm zrównuje momenty dopiero jako kwadrat', () => {
    expect(rowneMomenty((h) => zlozKlocki([prostokat('a', 70, h)]), 200)!.wartosc).toBeCloseTo(70, 6);
  });
});

const zDziura = (zero: number) => (v: number) => (v > 1.02 && v < 1.03 ? null : v - zero);

describe('szukanie wymiaru, przy którym coś się zeruje', () => {
  it.each([1.005, 1.01, 1.019, 1.031, 1.04, 1.049])('po drodze przekrój się rozpada, a zero jest w %f: znajduje je, a nie brzeg dziury', (zero) => {
    expect(najblizszaZmianaZnaku(zDziura(zero), 1)?.wartosc).toBeCloseTo(zero, 12);
  });

  it('gdy zero wypada w samej dziurze, nie ma odpowiedzi', () => {
    expect(najblizszaZmianaZnaku(zDziura(1.025), 1)).toBeNull();
  });
});

describe('kąt, przy którym siła zgina tak samo w pionie i w bok', () => {
  it('prostokąt 12 na 18 cm: tg α = b/h, czyli 33,69°', () => {
    expect(katRownychNaprezen(przekrojKlockow([prostokat('a', 120, 180)])!)!.katStopnie).toBeCloseTo(33.69, 2);
  });

  it('losowe prostokąty: obie części σ w narożu są równe', () => {
    const r = losowe(9);

    for (let i = 0; i < 60; i++) {
      const [b, h] = [r.miedzy(20, 200), r.miedzy(20, 200)];
      const p = przekrojKlockow([prostokat('a', b, h)])!;
      const kat = (katRownychNaprezen(p)!.katStopnie * Math.PI) / 180;
      const wNarozu = (sily: { M: number; Mbok: number }) => Math.abs(sigmaKlockow(p, { N: 0, V: 0, Vbok: 0, ...sily })({ x: p.x + b / 2, y: p.y + h / 2 }));

      expect(wNarozu({ M: 5 * Math.cos(kat), Mbok: 0 }) / wNarozu({ M: 0, Mbok: 5 * Math.sin(kat) })).toBeCloseTo(1, 7);
    }
  });

  it('kątownik nie ma osi symetrii w pionie, więc nie ma odpowiedzi', () => {
    expect(katRownychNaprezen(przekrojKlockow([prostokat('a', 10, 100), prostokat('b', 60, 10, 35, -45)])!)).toBeNull();
  });
});

describe('moment względem innej osi', () => {
  it('A = 10 cm², I₁ = 288 cm⁴ w odległości 5 cm: przez środek 38 cm⁴, w odległości 2 cm 78 cm⁴', () => {
    expect(momentPoZmianieOsi({ poleCm2: 10, znanyCm4: 288, odZnanejCm: 5, odSzukanejCm: 2 })).toMatchObject({ srodkowyCm4: 38, szukanyCm4: 78 });
  });

  it('moment mniejszy niż A·d² nie istnieje', () => {
    expect(momentPoZmianieOsi({ poleCm2: 10, znanyCm4: 200, odZnanejCm: 5, odSzukanejCm: 2 })).toBeNull();
  });
});

describe('czy siła skręca pręt', () => {
  const ceownik = przekrojKlockow([prostokat('a', 4, 200), prostokat('b', 80, 4, 42, 98), prostokat('c', 80, 4, 42, -98)])!;

  it('dwuteownik z siłą w osi się nie skręca, a przesunięta o 30 mm daje V·e', () => {
    const p = przekrojKlockow([prostokat('a', 6, 200), prostokat('b', 100, 8, 0, 104), prostokat('c', 100, 8, 0, -104)])!;

    expect(skrecanieOdSily(p, 20, p.x)).toMatchObject({ ramieMm: 0, MsKNm: 0 });
    expect(skrecanieOdSily(p, 20, p.x + 30)!.MsKNm).toBeCloseTo(-0.6, 2);
  });

  it('cienki ceownik: środek ścinania leży za środnikiem o 3b²/(h + 6b), więc siła w środniku też skręca', () => {
    const [b, h] = [82, 196];
    const wynik = skrecanieOdSily(ceownik, 10, 0)!;

    expect(wynik.ramieMm / ((3 * b ** 2) / (h + 6 * b))).toBeCloseTo(1, 1);
    expect(wynik.MsKNm).toBeLessThan(0);
  });
});
