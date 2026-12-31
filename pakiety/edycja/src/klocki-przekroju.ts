import { geometriaPrzekroju, ramkaCalosci, ramkaKlocka, type Klocek, type KsztaltKlocka, type Przekroj, type XY } from '@strzemie/silnik';

let ostatni = 0;

export function noweId(klocki: readonly Klocek[]): string {
  let id: string;

  do id = `k${++ostatni}`; while (klocki.some((k) => k.id === id));

  return id;
}

export const przesuniety = (k: Klocek, dx: number, dy: number): Klocek => (dx === 0 && dy === 0 ? k : { ...k, x: k.x + dx, y: k.y + dy });

export function wRogu(k: Klocek, lewo: number, dol: number): Klocek {
  const { x0, y0 } = ramkaKlocka(k);

  return przesuniety(k, lewo - x0, dol - y0);
}

export function odRogu(klocki: readonly Klocek[]): Klocek[] {
  if (klocki.length === 0) return [];
  const { x0, y0 } = ramkaCalosci(klocki);

  return klocki.map((k) => przesuniety(k, -x0, -y0));
}

export function zBelki(p: Przekroj): Klocek[] {
  const { kawalki } = geometriaPrzekroju(p);
  const klocki: Klocek[] = [];

  for (const { y0, y1, dol, gora } of kawalki) {
    const prosty = dol.od === gora.od && dol.do === gora.do;
    const odLewej: XY[] = [{ x: -dol.do, y: y0 }, { x: -dol.od, y: y0 }, { x: -gora.od, y: y1 }, { x: -gora.do, y: y1 }];
    const ksztalt: KsztaltKlocka = prosty ? { rodzaj: 'prostokat', b: dol.do - dol.od, h: y1 - y0 } : { rodzaj: 'wielokat', punkty: odLewej };
    klocki.push(wRogu({ id: noweId(klocki), ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety: false }, Math.min(...odLewej.map((q) => q.x)), y0));
  }

  return odRogu(klocki);
}
