import { describe, expect, it } from 'vitest';
import {
  krokiPunktuKlockow, KSZTALTY, nowyProjekt, poleKlockow, przekrojKlockow, PRZEKROJE_DOMYSLNE, wypadkoweTau, zbudujModel, type Klocek, type PrzekrojKlockow, type SilyKlockow, type XY,
} from '../src/index.ts';
import { poleNiezarysowane } from '../src/sgu/naprezenia-glowne.ts';
import { losowe } from './pomoc.ts';

let nr = 0;

const plyta = (x: number, y: number, b: number, h: number, odjety = false): Klocek => ({ id: `n${nr++}`, ksztalt: { rodzaj: 'prostokat', b, h }, x: x + b / 2, y: y + h / 2, obrot: 0, odbity: false, odjety });

const trojkat = (x: number, y: number, b: number, h: number, wierzcholek: number): Klocek => ({ id: `n${nr++}`, ksztalt: { rodzaj: 'trojkat', b, h, wierzcholek }, x: x + b / 2, y: y + h / 2, obrot: 0, odbity: false, odjety: false });

const PRZEKROJE: readonly { nazwa: string; klocki: Klocek[]; naroza: XY[] }[] = [
  { nazwa: 'teownik', klocki: [plyta(20, 0, 20, 60), plyta(0, 60, 60, 20)], naroza: [{ x: 20, y: 0 }, { x: 40, y: 0 }, { x: 0, y: 60 }, { x: 60, y: 60 }, { x: 0, y: 80 }, { x: 60, y: 80 }] },
  { nazwa: 'kątownik', klocki: [plyta(0, 0, 100, 10), plyta(0, 10, 10, 60)], naroza: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 10 }, { x: 0, y: 70 }, { x: 10, y: 70 }] },
  { nazwa: 'zetownik', klocki: [plyta(0, 0, 60, 10), plyta(50, 10, 10, 80), plyta(50, 90, 60, 10)], naroza: [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 60, y: 0 }, { x: 50, y: 100 }, { x: 110, y: 90 }, { x: 110, y: 100 }] },
  { nazwa: 'skrzynka', klocki: [plyta(0, 0, 100, 140), plyta(10, 10, 80, 120, true)], naroza: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 140 }, { x: 100, y: 140 }] },
  { nazwa: 'trójkąt', klocki: [trojkat(0, 0, 90, 120, 30)], naroza: [{ x: 0, y: 0 }, { x: 90, y: 0 }, { x: 30, y: 120 }] },
];

const losoweSily = (r: ReturnType<typeof losowe>, Ms: number): SilyKlockow => ({ N: 0, M: 5, Mbok: 2, V: r.miedzy(-50, 50), Vbok: r.miedzy(-50, 50), Ms });

const najwieksze = (p: PrzekrojKlockow, sily: SilyKlockow, klocki: readonly Klocek[]): number => {
  const pole = poleKlockow(p, sily);

  return Math.max(...klocki.flatMap(({ odjety, x, y }) => {
    const s = odjety ? null : pole({ x, y });

    return s ? [wypadkoweTau(s)] : [];
  }), 1e-3);
};

describe.each(PRZEKROJE)('przekrój z klocków, $nazwa', ({ klocki, naroza }) => {
  it.each([['bez skręcania', 0], ['ze skręcaniem', 0.3]] as const)('na swobodnym narożu nic nie ścina, %s', (_, Ms) => {
    const r = losowe(55);
    const p = przekrojKlockow(klocki)!;

    for (let k = 0; k < 8; k++) {
      const sily = losoweSily(r, Ms);
      const pole = poleKlockow(p, sily);

      for (const q of naroza) {
        const s = pole(q)!;
        expect([s.tau.x, s.tau.y, s.odSily.x, s.odSily.y, s.odSkrecania.x, s.odSkrecania.y].map((v) => Math.abs(v ?? 0)), `(${q.x}, ${q.y})`).toEqual([0, 0, 0, 0, 0, 0]);
        expect(najwieksze(p, sily, klocki)).toBeGreaterThan(0);
      }
    }
  });

  it('kroki dla naroża kończą się tym samym zerem', () => {
    const p = przekrojKlockow(klocki)!;
    const sily = losoweSily(losowe(3), 0);

    for (const q of naroza) for (const k of krokiPunktuKlockow(p, sily, q)!.filter((v) => v.symbol.includes('tau'))) expect(k.wynik, `(${q.x}, ${q.y}) ${k.symbol}`).toBeCloseTo(0, 12);
  });
});

it('na wolnej ściance zostaje tylko naprężenie wzdłuż niej, a w narożu wklęsłym całe', () => {
  const p = przekrojKlockow(PRZEKROJE[0]!.klocki)!;
  const pole = poleKlockow(p, { N: 0, M: 0, Mbok: 0, V: 10, Vbok: 4, Ms: 0.2 });
  const [bokSrodnika, spodPolki, wklesle] = [{ x: 20, y: 30 }, { x: 8, y: 60 }, { x: 20, y: 60 }].map((q) => pole(q)!.tau);
  expect(bokSrodnika!.x).toBe(0);
  expect(Math.abs(bokSrodnika!.y!)).toBeGreaterThan(1);
  expect(spodPolki!.y).toBe(0);
  expect(Math.abs(spodPolki!.x!)).toBeGreaterThan(0.1);
  expect(Math.min(Math.abs(wklesle!.x!), Math.abs(wklesle!.y!))).toBeGreaterThan(0.1);
});

it('teownik tuż obok naroża dalej ma naprężenie ze wzoru V·S/(I·b)', () => {
  const p = przekrojKlockow(PRZEKROJE[0]!.klocki)!;
  const s = poleKlockow(p, { N: 0, M: 0, Mbok: 0, V: 10, Vbok: 0 })({ x: 5, y: 65 })!;
  const S = 60 * 15 * (72.5 - p.y);
  expect(Math.abs(s.tau.y!)).toBeCloseTo((10e3 * S) / (p.Ix * 60), 6);
});

it('w belce naroża półek i środnika też są wolne od ścinania', () => {
  for (const id of KSZTALTY) {
    const projekt = { ...nowyProjekt(), przekroj: PRZEKROJE_DOMYSLNE[id] };
    const model = zbudujModel(projekt);
    const { obrys } = model.geometria;
    const pole = poleNiezarysowane(model, model.sekcje[0]!, { M: 20, V: 80, T: 0 }, { rodzaj: 'liniowe', alfaE: 6 });

    const pozaKatem = (i: number) => {
      const [a, b, c] = [obrys[(i + obrys.length - 1) % obrys.length]!, obrys[i]!, obrys[(i + 1) % obrys.length]!];

      return (b.z - a.z) * (c.y - b.y) - (b.y - a.y) * (c.z - b.z);
    };

    const obieg = Math.sign(obrys.reduce((s, a, i) => {
      const b = obrys[(i + 1) % obrys.length]!;

      return s + a.z * b.y - b.z * a.y;
    }, 0));

    const srodek = Math.abs(pole({ y: model.geometria.yc, z: model.geometria.srodniki[0]!.z }).tau.y);
    obrys.forEach((q, i) => {
      if (pozaKatem(i) * obieg <= 1e-6) return;
      const { tau } = pole(q);
      expect(Math.hypot(tau.y, tau.z) / srodek, `${id}, naroże (${q.z}, ${q.y})`).toBeLessThan(1e-9);
    });
  }
});
