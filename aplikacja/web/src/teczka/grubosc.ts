import type { Teczka } from '@strzemie/strop';
import { zJednostka } from '../format.ts';
import type { Px } from '../kamera/rzut.ts';
import type { PodpisWMiejscu } from '../ui/etykiety.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import type { Bryly } from './geometria.ts';

export interface UchwytGrubosci {
  element: string;
  grubosc: number;
  miejsce: Px;
  podpis: PodpisWMiejscu;
}

export function uchwytGrubosci(t: Teczka, b: Pick<Bryly, 'elementy'>, E: (p: Punkt) => Px): UchwytGrubosci | null {
  const plyta = b.elementy.find((q) => q.rodzaj === 'plyta');
  const e = t.elementy.find((q) => q.id === plyta?.element);

  if (!plyta || e?.rodzaj !== 'plyta') return null;
  const katy: Punkt[] = [{ x: plyta.od.x, y: plyta.do.y, z: plyta.do.z }, { x: plyta.od.x, y: plyta.do.y, z: plyta.od.z }, { x: plyta.do.x, y: plyta.do.y, z: plyta.do.z }, { x: plyta.do.x, y: plyta.do.y, z: plyta.od.z }];
  const najbardziejZLewej = katy.map(E).reduce((a, c) => (c[0] < a[0] ? c : a));
  const [x, y] = najbardziejZLewej;
  const { grubosc } = e.plyta;

  return { element: e.id, grubosc, miejsce: najbardziejZLewej, podpis: { x: x - 4, y: y + 38, tekst: zJednostka(grubosc, 'wymiar'), kotwica: 'middle' } };
}
