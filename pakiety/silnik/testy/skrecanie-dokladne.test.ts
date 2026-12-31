import { describe, expect, it } from 'vitest';
import { przekrojKlockow, skrecanieKlockow, type Klocek, type KsztaltKlocka, type SkrecanieKlockow, type XY } from '../src/index.ts';
import { losowe } from './pomoc.ts';

type Pole = SkrecanieKlockow['tau'];

const klocek = (id: string, ksztalt: KsztaltKlocka, odjety: boolean): Klocek => ({ id, ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety });

function skrecanie(pelny: KsztaltKlocka, otwor?: KsztaltKlocka): SkrecanieKlockow {
  const przekroj = przekrojKlockow([klocek('pelny', pelny, false), ...(otwor ? [klocek('otwor', otwor, true)] : [])]);
  const wynik = przekroj && skrecanieKlockow(przekroj);

  if (!wynik) throw new Error('Tego przekroju nie da się skręcić.');

  return wynik;
}

const srodkiPrzedzialow = (ile: number): number[] => Array.from({ length: ile }, (_, i) => (i + 0.5) / ile);

const srednio = (ile: number, f: (udzial: number) => number): number => srodkiPrzedzialow(ile).reduce((s, u) => s + f(u), 0) / ile;

interface Skrzynka {
  b: number;
  h: number;
  bok: number;
  polka: number;
}

function przeplywyWokolOtworu(tau: Pole, { b, h, bok, polka }: Skrzynka): number[] {
  return [0, 0.35, 0.7].flatMap((wzdluz) => [
    bok * srednio(12, (u) => tau({ x: b / 2 - u * bok, y: wzdluz * (h / 2 - polka) }).y),
    -polka * srednio(12, (u) => tau({ x: wzdluz * (b / 2 - bok), y: h / 2 - u * polka }).x),
  ]);
}

function krazenieWSrodkuScianek(tau: Pole, { b, h, bok, polka }: Skrzynka): number {
  const [szer, wys] = [b - bok, h - polka];
  const pionowo = wys * srednio(120, (u) => tau({ x: szer / 2, y: (u - 0.5) * wys }).y);
  const poziomo = -szer * srednio(120, (u) => tau({ x: (u - 0.5) * szer, y: wys / 2 }).x);

  return 2 * (pionowo + poziomo);
}

describe('skrzynka zamknięta: równości, które rozwiązanie dokładne spełnia przy każdej grubości ścianek', () => {
  const r = losowe(2024);

  const losowa = (): Skrzynka => {
    const [b, h] = [r.miedzy(40, 400), r.miedzy(40, 600)];

    return { b, h, bok: r.miedzy(2, Math.min(20, b / 5)), polka: r.miedzy(2, Math.min(20, h / 5)) };
  };

  const skrzynki: Skrzynka[] = [
    { b: 100, h: 200, bok: 5, polka: 5 },
    { b: 160, h: 80, bok: 4, polka: 4 },
    { b: 300, h: 600, bok: 8, polka: 12 },
    { b: 284.5, h: 417, bok: 5, polka: 18 },
    ...Array.from({ length: 24 }, losowa),
  ];

  it.each(skrzynki)('$b × $h, ścianki $bok i $polka: strumień τ stały dookoła, a krążenie τ równe 2A/J', (s) => {
    const { tau, J } = skrecanie({ rodzaj: 'prostokat', b: s.b, h: s.h }, { rodzaj: 'prostokat', b: s.b - 2 * s.bok, h: s.h - 2 * s.polka });
    const przeplywy = przeplywyWokolOtworu(tau, s);
    const sredni = przeplywy.reduce((a, v) => a + v, 0) / przeplywy.length;

    for (const przeplyw of przeplywy) expect(Math.abs(przeplyw / sredni - 1)).toBeLessThan(0.03);

    expect(Math.abs((krazenieWSrodkuScianek(tau, s) * J) / (2 * (s.b - s.bok) * (s.h - s.polka)) - 1)).toBeLessThan(0.03);
  });
});

it('rura o losowej grubości: w każdym punkcie τ = r/J prostopadle do promienia', () => {
  const r = losowe(7);

  for (let proba = 0; proba < 16; proba++) {
    const D = r.miedzy(40, 400);
    const t = r.miedzy(2, D / 5);
    const d = D - 2 * t;
    const { tau } = skrecanie({ rodzaj: 'kolo', d: D }, { rodzaj: 'kolo', d });
    const J = (Math.PI / 32) * (D ** 4 - d ** 4);

    for (let punkt = 0; punkt < 20; punkt++) {
      const [promien, kat] = [D / 2 - t * r.miedzy(0.02, 0.98), r.miedzy(0, 2 * Math.PI)];
      const nasze = tau({ x: promien * Math.cos(kat), y: promien * Math.sin(kat) });
      const blad = Math.hypot(nasze.x + (promien * Math.sin(kat)) / J, nasze.y - (promien * Math.cos(kat)) / J);

      expect(blad / (D / 2 / J), `rura ${D} × ${t}`).toBeLessThan(0.02);
    }
  }
});

function szeregSaintVenanta(b: number, h: number, J: number, { x, y }: XY): XY {
  const tau = { x: 0, y: 0 };

  for (let k = 1; k < 400; k += 2) {
    const fala = (k * Math.PI) / b;
    const wyraz = ((((k - 1) / 2) % 2 ? -1 : 1) * 8 * b) / (Math.PI * k) ** 2 / J;
    const zanik = Math.exp(fala * (Math.abs(y) - h / 2)) / (1 + Math.exp(-fala * h));
    const odbicie = Math.exp(-2 * fala * Math.abs(y));

    tau.x -= wyraz * Math.sign(y) * zanik * (1 - odbicie) * Math.cos(fala * x);
    tau.y += wyraz * (1 - zanik * (1 + odbicie)) * Math.sin(fala * x);
  }

  return tau;
}

it('pełny prostokąt, także blacha bez otworu: w głębi τ zgadza się z szeregiem Saint-Venanta', () => {
  const r = losowe(11);

  for (let proba = 0; proba < 16; proba++) {
    const [b, h] = [r.miedzy(4, 200), r.miedzy(20, 400)];
    const { tau, J } = skrecanie({ rodzaj: 'prostokat', b, h });
    const najwieksze = Math.max(szeregSaintVenanta(b, h, J, { x: 0.4999 * b, y: 0 }).y, -szeregSaintVenanta(b, h, J, { x: 0, y: 0.4999 * h }).x);

    for (let punkt = 0; punkt < 20; punkt++) {
      const q = { x: b * r.miedzy(-0.49, 0.49), y: h * r.miedzy(-0.49, 0.49) };
      const [nasze, dokladne] = [tau(q), szeregSaintVenanta(b, h, J, q)];

      expect(Math.hypot(nasze.x - dokladne.x, nasze.y - dokladne.y) / najwieksze, `prostokąt ${b} × ${h}`).toBeLessThan(0.005);
    }
  }
});
